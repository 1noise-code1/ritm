from fastapi import APIRouter, Body, Depends, HTTPException
from sqlmodel import Session, select

from ..auth import Principal, current_principal
from ..db import get_session
from ..events import hub
from ..models import ORDER_STATUSES, Client, Order, Product
from .common import client_for_user, must_get, new_id, now_iso

router = APIRouter(prefix="/api")


def _own(session: Session, id_: str, p: Principal) -> Order:
    o = must_get(session, Order, id_)
    if not p.is_admin:
        c = client_for_user(session, p, create=False)
        if c is None or o.clientId != c.id:
            raise HTTPException(403, "forbidden")
    return o


def _restock(session: Session, o: Order, sign: int) -> None:
    for it in o.items:
        pr = session.get(Product, it["productId"])
        if pr:
            pr.stock += sign * int(it["qty"])
            session.add(pr)


@router.get("/orders", response_model=list[Order])
def list_orders(status: str | None = None, clientId: str | None = None,
                session: Session = Depends(get_session), p: Principal = Depends(current_principal)):
    q = select(Order)
    if not p.is_admin:
        c = client_for_user(session, p, create=False)
        clientId = c.id if c else "__none__"
    if status:
        q = q.where(Order.status == status)
    if clientId:
        q = q.where(Order.clientId == clientId)
    return sorted(session.exec(q).all(), key=lambda o: o.createdAt, reverse=True)


@router.get("/orders/{id}", response_model=Order)
def get_order(id: str, session: Session = Depends(get_session), p: Principal = Depends(current_principal)):
    return _own(session, id, p)


@router.post("/orders", response_model=Order, status_code=201)
async def create_order(data: dict = Body(...), session: Session = Depends(get_session),
                       p: Principal = Depends(current_principal)):
    if p.is_admin:
        client_id = data.get("clientId")
        if not client_id or session.get(Client, client_id) is None:
            raise HTTPException(422, "unknown clientId")
    else:
        client_id = client_for_user(session, p).id
    items = []
    for raw in data.get("items") or []:
        pr = session.get(Product, raw.get("productId"))
        qty = int(raw.get("qty", 1))
        if pr is None or qty < 1:
            raise HTTPException(422, "bad item")
        if pr.stock < qty:
            raise HTTPException(409, f"not enough stock: {pr.title}")
        items.append({"productId": pr.id, "qty": qty, "price": pr.price})
    if not items:
        raise HTTPException(422, "items required")
    o = Order(id=new_id("o"), clientId=client_id, items=items, total=sum(i["qty"] * i["price"] for i in items),
              status="new", pickupAt=data.get("pickupAt"), createdAt=now_iso())
    session.add(o)
    _restock(session, o, -1)
    session.commit()
    session.refresh(o)
    await hub.publish("order.created", o.model_dump(), p.source)
    return o


@router.patch("/orders/{id}", response_model=Order)
async def update_order(id: str, data: dict = Body(...), session: Session = Depends(get_session),
                       p: Principal = Depends(current_principal)):
    o = _own(session, id, p)
    prev = o.status
    status = data.get("status")
    if not p.is_admin and (status != "cancelled" or set(data) - {"status"}):
        raise HTTPException(403, "clients can only cancel")
    if status is not None:
        if status not in ORDER_STATUSES:
            raise HTTPException(422, "bad status")
        if status == "cancelled" and prev != "cancelled":
            _restock(session, o, +1)
        elif prev == "cancelled" and status != "cancelled":
            _restock(session, o, -1)
        o.status = status
    if p.is_admin and "pickupAt" in data:
        o.pickupAt = data["pickupAt"]
    session.add(o)
    session.commit()
    session.refresh(o)
    await hub.publish("order.updated", {**o.model_dump(), "prevStatus": prev}, p.source)
    return o
