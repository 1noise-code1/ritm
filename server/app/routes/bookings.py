from datetime import timedelta

from fastapi import APIRouter, Body, Depends, HTTPException, Query
from sqlmodel import Session, select

from ..auth import Principal, current_principal
from ..config import get_settings
from ..db import get_session
from ..events import hub
from ..models import BOOKING_STATUSES, Booking, Client, Master, Service
from ..services.slots import compute_slots, fmt_dt, overlaps, parse_dt
from .common import apply_fields, client_for_user, must_get, new_id, now_iso

router = APIRouter(prefix="/api")

ADMIN_FIELDS = {"clientId", "masterId", "serviceIds", "start", "end", "price", "status", "comment"}
USER_FIELDS = {"masterId", "start", "serviceIds", "comment"}


def busy_for(session: Session, master_id: str, exclude: str | None = None) -> list[tuple]:
    rows = session.exec(select(Booking).where(Booking.masterId == master_id, Booking.status != "cancelled")).all()
    return [(parse_dt(b.start), parse_dt(b.end)) for b in rows if b.id != exclude]


def services_of(session: Session, ids: list[str]) -> list[Service]:
    out = [session.get(Service, i) for i in ids]
    if not ids or any(s is None for s in out):
        raise HTTPException(422, "unknown or empty serviceIds")
    return out  # type: ignore[return-value]


def free_master(session: Session, start, end, exclude: str | None = None) -> str | None:
    for m in session.exec(select(Master)).all():
        if start.isoweekday() not in m.workDays:
            continue
        if any(overlaps(start, end, b0, b1) for b0, b1 in busy_for(session, m.id, exclude)):
            continue
        sh, sm = map(int, m.hours["start"].split(":"))
        eh, em = map(int, m.hours["end"].split(":"))
        if start.replace(hour=sh, minute=sm) <= start and end <= end.replace(hour=eh, minute=em):
            return m.id
    return None


def check_free(session: Session, master_id: str, start, end, exclude: str | None = None) -> None:
    if any(overlaps(start, end, b0, b1) for b0, b1 in busy_for(session, master_id, exclude)):
        raise HTTPException(409, "slot is not available")


def own_booking(session: Session, id_: str, p: Principal) -> Booking:
    b = must_get(session, Booking, id_)
    if not p.is_admin:
        c = client_for_user(session, p, create=False)
        if c is None or b.clientId != c.id:
            raise HTTPException(403, "forbidden")
    return b


@router.get("/bookings", response_model=list[Booking])
def list_bookings(status: str | None = None, masterId: str | None = None, clientId: str | None = None,
                  date_from: str | None = Query(None, alias="from"), date_to: str | None = Query(None, alias="to"),
                  session: Session = Depends(get_session), p: Principal = Depends(current_principal)):
    q = select(Booking)
    if not p.is_admin:
        c = client_for_user(session, p, create=False)
        clientId = c.id if c else "__none__"
    if status:
        q = q.where(Booking.status == status)
    if masterId:
        q = q.where(Booking.masterId == masterId)
    if clientId:
        q = q.where(Booking.clientId == clientId)
    rows = session.exec(q).all()
    if date_from:
        rows = [b for b in rows if b.start[:10] >= date_from[:10]]
    if date_to:
        rows = [b for b in rows if b.start[:10] <= date_to[:10]]
    return sorted(rows, key=lambda b: b.start)


@router.get("/bookings/{id}", response_model=Booking)
def get_booking(id: str, session: Session = Depends(get_session), p: Principal = Depends(current_principal)):
    return own_booking(session, id, p)


@router.post("/bookings", response_model=Booking, status_code=201)
async def create_booking(data: dict = Body(...), session: Session = Depends(get_session),
                         p: Principal = Depends(current_principal)):
    services = services_of(session, data.get("serviceIds") or [])
    try:
        start = parse_dt(data["start"])
    except (KeyError, ValueError):
        raise HTTPException(422, "start required (ISO)")
    end = start + timedelta(minutes=sum(s.durationMin for s in services))

    if p.is_admin:
        client_id = data.get("clientId")
        if not client_id or session.get(Client, client_id) is None:
            raise HTTPException(422, "unknown clientId")
        source = data.get("source", "crm")
    else:
        client_id = client_for_user(session, p).id
        source = "telegram"

    master_id = data.get("masterId")
    if master_id in (None, "", "any"):
        master_id = free_master(session, start, end)
        if master_id is None:
            raise HTTPException(409, "no free master")
    else:
        must_get(session, Master, master_id)
        check_free(session, master_id, start, end)

    status = data.get("status", "new") if p.is_admin else "new"
    if status not in BOOKING_STATUSES:
        raise HTTPException(422, "bad status")
    price = data.get("price") if p.is_admin and data.get("price") is not None else sum(s.price for s in services)
    b = Booking(id=new_id("b"), clientId=client_id, masterId=master_id, serviceIds=[s.id for s in services],
                start=fmt_dt(start), end=fmt_dt(end), price=price, status=status, source=source,
                comment=data.get("comment", ""), createdAt=now_iso())
    session.add(b)
    session.commit()
    session.refresh(b)
    await hub.publish("booking.created", b.model_dump(), p.source)
    return b


@router.patch("/bookings/{id}", response_model=Booking)
async def update_booking(id: str, data: dict = Body(...), session: Session = Depends(get_session),
                         p: Principal = Depends(current_principal)):
    b = own_booking(session, id, p)
    prev_status = b.status
    if not p.is_admin:
        if data.get("status") not in (None, "cancelled"):
            raise HTTPException(403, "clients can only cancel")
        if data.get("status") == "cancelled" and len(data) == 1 and b.status in ("done", "no_show"):
            raise HTTPException(409, "booking is closed")
    if "status" in data and data["status"] not in BOOKING_STATUSES:
        raise HTTPException(422, "bad status")

    resched = any(k in data for k in ("masterId", "start", "serviceIds"))
    allowed = ADMIN_FIELDS if p.is_admin else USER_FIELDS | {"status"}
    apply_fields(b, data, allowed)
    if resched:
        services = services_of(session, b.serviceIds)
        start = parse_dt(b.start)
        end = start + timedelta(minutes=sum(s.durationMin for s in services))
        b.start, b.end = fmt_dt(start), fmt_dt(end)
        if "price" not in data or not p.is_admin:
            b.price = sum(s.price for s in services)
        must_get(session, Master, b.masterId)
        if b.status != "cancelled":
            check_free(session, b.masterId, start, end, exclude=b.id)
        if not p.is_admin and "status" not in data:
            b.status = "new"
    if b.status == "done" and prev_status != "done":
        c = session.get(Client, b.clientId)
        if c:
            c.lastVisit = b.start
            session.add(c)
    session.add(b)
    session.commit()
    session.refresh(b)
    await hub.publish("booking.updated", {**b.model_dump(), "prevStatus": prev_status}, p.source)
    return b


@router.get("/slots")
def get_slots(date: str, serviceIds: str, masterId: str | None = None,
              session: Session = Depends(get_session), _: Principal = Depends(current_principal)):
    """Свободные слоты. masterId пустой/any — по всем мастерам (одинаковое время объединяется)."""
    from datetime import date as d_

    try:
        day = d_.fromisoformat(date)
    except ValueError:
        raise HTTPException(422, "date must be YYYY-MM-DD")
    ids = [x for x in serviceIds.split(",") if x]
    duration = sum(s.durationMin for s in services_of(session, ids))
    if masterId in (None, "", "any"):
        masters = session.exec(select(Master)).all()
    else:
        masters = [must_get(session, Master, masterId)]
    now = get_settings().now()
    result: dict[str, dict] = {}
    for m in masters:
        for s in compute_slots(m.workDays, m.hours, day, duration, busy_for(session, m.id), now):
            key = fmt_dt(s)
            if key not in result:
                result[key] = {"start": key, "end": fmt_dt(s + timedelta(minutes=duration)), "masterId": m.id}
    return {"date": date, "durationMin": duration, "slots": sorted(result.values(), key=lambda x: x["start"])}
