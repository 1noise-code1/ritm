import uuid
from datetime import datetime

from fastapi import HTTPException
from sqlmodel import Session, select

from ..auth import Principal
from ..config import get_settings
from ..models import Client


def new_id(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:8]}"


def now_iso() -> str:
    return get_settings().now().strftime("%Y-%m-%dT%H:%M:%S")


def client_for_user(session: Session, p: Principal, create: bool = True) -> Client | None:
    """Клиент, соответствующий пользователю Telegram (по tgId); при необходимости создаётся."""
    tg = p.tg_user or {}
    client = session.exec(select(Client).where(Client.tgId == tg.get("id"))).first()
    if client or not create:
        return client
    name = " ".join(x for x in (tg.get("first_name"), tg.get("last_name")) if x) or "Клиент"
    client = Client(id=new_id("c"), tgId=tg["id"], username=tg.get("username", ""), name=name,
                    source="telegram", createdAt=now_iso())
    session.add(client)
    session.commit()
    session.refresh(client)
    return client


def must_get(session: Session, model, id_: str):
    obj = session.get(model, id_)
    if obj is None:
        raise HTTPException(404, f"{model.__name__} not found")
    return obj


def apply_fields(obj, data: dict, allowed: set[str]) -> None:
    for k, v in data.items():
        if k in allowed:
            setattr(obj, k, v)
