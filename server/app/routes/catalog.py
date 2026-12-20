"""masters / services / products / clients / broadcasts / botmessages."""
from fastapi import APIRouter, Body, Depends, HTTPException
from sqlmodel import Session, select

from ..auth import Principal, current_principal, require_admin
from ..db import get_session
from ..events import hub
from ..models import Booking, BotMessage, Broadcast, Client, Master, Order, Product, Service
from .common import apply_fields, client_for_user, must_get, new_id, now_iso

router = APIRouter(prefix="/api")


def _crud(path: str, model, prefix: str, event: str | None = None):
    """Чтение — любому авторизованному, запись — только админу."""
    fields = {k for k in model.model_fields if k != "id"}

    @router.get(f"/{path}", response_model=list[model], name=f"list_{path}")
    def list_(session: Session = Depends(get_session), _: Principal = Depends(current_principal)):
        return session.exec(select(model)).all()

    @router.get(f"/{path}/{{id}}", response_model=model, name=f"get_{path}")
    def get_(id: str, session: Session = Depends(get_session), _: Principal = Depends(current_principal)):
        return must_get(session, model, id)

    @router.post(f"/{path}", response_model=model, status_code=201, name=f"create_{path}")
    async def create_(data: dict = Body(...), session: Session = Depends(get_session),
                      _: Principal = Depends(require_admin)):
        data = {k: v for k, v in data.items() if k in fields or k == "id"}
        obj = model.model_validate({"id": new_id(prefix), **data})
        session.add(obj)
        session.commit()
        session.refresh(obj)
        return obj

    @router.patch(f"/{path}/{{id}}", response_model=model, name=f"update_{path}")
    async def update_(id: str, data: dict = Body(...), session: Session = Depends(get_session),
                      _: Principal = Depends(require_admin)):
        obj = must_get(session, model, id)
        apply_fields(obj, data, fields)
        session.add(obj)
        session.commit()
        session.refresh(obj)
        return obj

    @router.delete(f"/{path}/{{id}}", status_code=204, name=f"delete_{path}")
    def delete_(id: str, session: Session = Depends(get_session), _: Principal = Depends(require_admin)):
        session.delete(must_get(session, model, id))
        session.commit()


_crud("masters", Master, "m")
_crud("services", Service, "s")
_crud("products", Product, "p")


# ---- clients -------------------------------------------------------------------------------------
CLIENT_FIELDS = {k for k in Client.model_fields if k != "id"}
USER_CLIENT_FIELDS = {"name", "phone", "username"}


@router.get("/me", response_model=Client)
def me(session: Session = Depends(get_session), p: Principal = Depends(current_principal)):
    if p.is_admin:
        raise HTTPException(400, "not a Telegram user")
    return client_for_user(session, p)


@router.get("/clients", response_model=list[Client])
def list_clients(session: Session = Depends(get_session), p: Principal = Depends(current_principal)):
    if not p.is_admin:
        return [client_for_user(session, p)]
    return session.exec(select(Client)).all()


@router.get("/clients/{id}", response_model=Client)
def get_client(id: str, session: Session = Depends(get_session), p: Principal = Depends(current_principal)):
    c = must_get(session, Client, id)
    if not p.is_admin and c.tgId != (p.tg_user or {}).get("id"):
        raise HTTPException(403, "forbidden")
    return c


@router.post("/clients", response_model=Client, status_code=201)
async def upsert_client(data: dict = Body(...), session: Session = Depends(get_session),
                        p: Principal = Depends(current_principal)):
    """Админ: создать клиента (или обновить по tgId). Пользователь: обновить свой профиль."""
    if not p.is_admin:
        c = client_for_user(session, p)
        apply_fields(c, data, USER_CLIENT_FIELDS)
        created = False
    else:
        c = None
        if data.get("tgId"):
            c = session.exec(select(Client).where(Client.tgId == data["tgId"])).first()
        created = c is None
        if created:
            c = Client(id=data.get("id") or new_id("c"), createdAt=now_iso())
        apply_fields(c, data, CLIENT_FIELDS)
    session.add(c)
    session.commit()
    session.refresh(c)
    await hub.publish("client.updated", c.model_dump(), p.source)
    return c


@router.patch("/clients/{id}", response_model=Client)
async def update_client(id: str, data: dict = Body(...), session: Session = Depends(get_session),
                        p: Principal = Depends(current_principal)):
    c = must_get(session, Client, id)
    if p.is_admin:
        apply_fields(c, data, CLIENT_FIELDS)
    elif c.tgId == (p.tg_user or {}).get("id"):
        apply_fields(c, data, USER_CLIENT_FIELDS)
    else:
        raise HTTPException(403, "forbidden")
    session.add(c)
    session.commit()
    session.refresh(c)
    await hub.publish("client.updated", c.model_dump(), p.source)
    return c


# ---- broadcasts ----------------------------------------------------------------------------------
def segment_clients(session: Session, segment: str) -> list[Client]:
    from datetime import timedelta

    from ..config import get_settings
    from ..services.slots import parse_dt

    clients = session.exec(select(Client)).all()
    if segment == "bonus":
        return [c for c in clients if c.bonus > 0]
    if segment == "lapsed":
        limit = get_settings().now() - timedelta(days=30)
        return [c for c in clients if not c.lastVisit or parse_dt(c.lastVisit) < limit]
    if segment.startswith("tag:"):
        return [c for c in clients if segment[4:] in (c.tags or [])]
    return clients


@router.get("/broadcasts", response_model=list[Broadcast])
def list_broadcasts(session: Session = Depends(get_session), _: Principal = Depends(require_admin)):
    return session.exec(select(Broadcast)).all()


@router.post("/broadcasts", response_model=Broadcast, status_code=201)
async def send_broadcast(data: dict = Body(...), session: Session = Depends(get_session),
                         p: Principal = Depends(require_admin)):
    segment, text = data.get("segment", "all"), (data.get("text") or "").strip()
    if not text:
        raise HTTPException(422, "text required")
    targets = segment_clients(session, segment)
    b = Broadcast(id=new_id("br"), segment=segment, text=text, sentAt=now_iso(), recipients=len(targets))
    session.add(b)
    session.commit()
    session.refresh(b)
    # tgIds нужны боту для реальной отправки
    await hub.publish("broadcast.sent", {**b.model_dump(), "tgIds": [c.tgId for c in targets if c.tgId],
                                         "clientIds": [c.id for c in targets]}, p.source)
    return b


# ---- журнал бота ---------------------------------------------------------------------------------
@router.get("/botmessages", response_model=list[BotMessage])
def list_botmessages(session: Session = Depends(get_session), _: Principal = Depends(require_admin)):
    return session.exec(select(BotMessage)).all()


@router.post("/botmessages", response_model=BotMessage, status_code=201)
async def add_botmessage(data: dict = Body(...), session: Session = Depends(get_session),
                         p: Principal = Depends(require_admin)):
    """Бот (или CRM) записывает отправленное сообщение; клиентам уходит событие bot.message."""
    m = BotMessage(id=new_id("bm"), to=data.get("to", "client"), clientId=data.get("clientId"),
                   text=data.get("text", ""), buttons=data.get("buttons", []), ts=now_iso())
    session.add(m)
    session.commit()
    session.refresh(m)
    await hub.publish("bot.message", m.model_dump(), p.source)
    return m
