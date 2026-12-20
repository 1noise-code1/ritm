from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, WebSocket, WebSocketDisconnect
from sqlmodel import Session

from ..auth import Principal, authenticate, require_admin
from ..config import get_settings
from ..db import get_session
from ..events import hub
from ..services.stats import compute_stats
from .common import client_for_user

router = APIRouter()


@router.get("/api/health")
def health():
    return {"ok": True}


@router.get("/api/stats")
def stats(date_from: str | None = Query(None, alias="from"), date_to: str | None = Query(None, alias="to"),
          session: Session = Depends(get_session), _: Principal = Depends(require_admin)):
    today = get_settings().now().date()
    try:
        d_to = date.fromisoformat(date_to[:10]) if date_to else today
        d_from = date.fromisoformat(date_from[:10]) if date_from else d_to - timedelta(days=29)
    except ValueError:
        raise HTTPException(422, "from/to must be YYYY-MM-DD")
    if d_from > d_to or (d_to - d_from).days > 366:
        raise HTTPException(422, "bad range")
    return compute_stats(session, d_from, d_to)


@router.websocket("/ws")
async def ws_endpoint(ws: WebSocket, token: str | None = None, initData: str | None = None):
    p = authenticate(f"Bearer {token}" if token else None, initData or ws.headers.get("x-telegram-init-data"))
    if p is None:
        await ws.close(code=4401)
        return
    client_id = None
    if not p.is_admin:
        from ..db import engine

        with Session(engine) as s:
            client_id = client_for_user(s, p).id
    await hub.connect(ws, client_id)
    try:
        while True:
            await ws.receive_text()  # клиенты ничего не шлют; держим соединение
    except WebSocketDisconnect:
        pass
    finally:
        hub.disconnect(ws)
