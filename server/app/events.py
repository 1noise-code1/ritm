"""Хаб событий: рассылка {type, payload, ts, source} по WebSocket."""
import json
import logging
from datetime import datetime, timezone

from fastapi import WebSocket

log = logging.getLogger("ritm.events")

EVENT_TYPES = {
    "booking.created", "booking.updated", "order.created", "order.updated",
    "client.updated", "broadcast.sent", "bot.message",
}


class Hub:
    def __init__(self) -> None:
        # соединение -> clientId (None = админ, видит всё)
        self.conns: dict[WebSocket, str | None] = {}

    async def connect(self, ws: WebSocket, client_id: str | None) -> None:
        await ws.accept()
        self.conns[ws] = client_id

    def disconnect(self, ws: WebSocket) -> None:
        self.conns.pop(ws, None)

    async def publish(self, type_: str, payload: dict, source: str = "server") -> dict:
        event = {
            "type": type_,
            "payload": payload,
            "ts": datetime.now(timezone.utc).isoformat(timespec="milliseconds"),
            "source": source,
        }
        text = json.dumps(event, ensure_ascii=False)
        for ws, cid in list(self.conns.items()):
            if cid is not None and (payload.get("clientId") != cid or payload.get("to") == "owner"):
                continue
            try:
                await ws.send_text(text)
            except Exception:  # соединение умерло
                self.conns.pop(ws, None)
        return event


hub = Hub()
