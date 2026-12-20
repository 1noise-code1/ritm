"""События сервера -> сообщения в Telegram. Каждое отправленное сообщение пишется в журнал бота (CRM)."""
import logging
from datetime import datetime

from aiogram import Bot
from aiogram.types import InlineKeyboardMarkup

from .api import ServerAPI
from .config import Config
from .handlers import owner_keyboard
from .texts import Texts

log = logging.getLogger("ritm.bot.notifier")

CLIENT_STATUS_KEY = {"confirmed": "booking_confirmed_client", "cancelled": "booking_cancelled_client",
                     "done": "booking_done_client", "no_show": "booking_no_show_client"}
ORDER_STATUS_KEY = {"paid": "order_paid_client", "ready": "order_ready_client", "cancelled": "order_cancelled_client"}


class Notifier:
    def __init__(self, bot: Bot, api: ServerAPI, cfg: Config, texts: Texts):
        self.bot, self.api, self.cfg, self.texts = bot, api, cfg, texts

    # -- отправка ------------------------------------------------------------------------------
    async def _send(self, chat_id: int, text: str, kb: InlineKeyboardMarkup | None = None) -> bool:
        try:
            await self.bot.send_message(chat_id, text, reply_markup=kb)
            return True
        except Exception as exc:  # noqa: BLE001 (заблокирован бот, чат не найден и т.п.)
            log.warning("не доставлено %s: %s", chat_id, exc)
            return False

    async def _log(self, to: str, client_id: str | None, text: str, buttons: list | None = None) -> None:
        try:
            await self.api.post("/api/botmessages", {"to": to, "clientId": client_id, "text": text,
                                                    "buttons": buttons or []})
        except Exception as exc:  # noqa: BLE001
            log.warning("журнал бота недоступен: %s", exc)

    async def to_client(self, client: dict, text: str) -> None:
        if client.get("tgId") and await self._send(client["tgId"], text):
            await self._log("client", client["id"], text)

    async def to_owners(self, text: str, kb: InlineKeyboardMarkup | None, client_id: str | None) -> None:
        buttons = [b.text for row in kb.inline_keyboard for b in row] if kb else []
        for admin in self.cfg.admin_ids:
            await self._send(admin, text, kb)
        if self.cfg.admin_ids:
            await self._log("owner", client_id, text, buttons)

    # -- контекст ------------------------------------------------------------------------------
    async def _booking_vars(self, b: dict) -> dict:
        masters = {m["id"]: m["name"] for m in await self.api.get("/api/masters")}
        services = {s["id"]: s["title"] for s in await self.api.get("/api/services")}
        client = await self.api.get(f"/api/clients/{b['clientId']}")
        start = datetime.fromisoformat(b["start"])
        return dict(client=client["name"], phone=client.get("phone", ""), date=start.strftime("%d.%m"),
                    time=start.strftime("%H:%M"), master=masters.get(b["masterId"], ""),
                    services=", ".join(services.get(i, i) for i in b["serviceIds"]), price=b["price"],
                    _client=client)

    async def _order_vars(self, o: dict) -> dict:
        products = {p["id"]: p["title"] for p in await self.api.get("/api/products")}
        client = await self.api.get(f"/api/clients/{o['clientId']}")
        items = "\n".join(f"• {products.get(i['productId'], i['productId'])} × {i['qty']}" for i in o["items"])
        return dict(id=o["id"], client=client["name"], phone=client.get("phone", ""), items=items,
                    total=o["total"], _client=client)

    # -- события -------------------------------------------------------------------------------
    async def handle(self, event: dict) -> None:
        try:
            await self._handle(event)
        except Exception:  # noqa: BLE001
            log.exception("ошибка обработки события %s", event.get("type"))

    async def _handle(self, event: dict) -> None:
        t, p, src = event.get("type"), event.get("payload", {}), event.get("source")
        t_ = self.texts
        if t == "booking.created":
            v = await self._booking_vars(p)
            client = v.pop("_client")
            await self.to_client(client, t_("booking_created_client", **v))
            if p.get("source") == "telegram":  # из CRM владелец запись создал сам
                kb = owner_keyboard("bk", p["id"], t_) if p["status"] == "new" else None
                await self.to_owners(t_("booking_new_owner", **v), kb, client["id"])
        elif t == "booking.updated":
            prev = p.get("prevStatus")
            if prev == p["status"]:
                return  # перенос/правка без смены статуса
            key = CLIENT_STATUS_KEY.get(p["status"])
            if key:
                v = await self._booking_vars(p)
                await self.to_client(v.pop("_client"), t_(key, **v))
        elif t == "order.created":
            v = await self._order_vars(p)
            client = v.pop("_client")
            if src != "crm":
                await self.to_owners(t_("order_new_owner", **v), owner_keyboard("ord", p["id"], t_), client["id"])
        elif t == "order.updated":
            key = ORDER_STATUS_KEY.get(p["status"])
            if key and p.get("prevStatus") != p["status"]:
                v = await self._order_vars(p)
                await self.to_client(v.pop("_client"), t_(key, **v))
        elif t == "broadcast.sent":
            for tg_id in p.get("tgIds", []):
                await self._send(tg_id, p["text"])
            await self._log("client", None, p["text"])
        elif t == "bot.message":
            # сообщение, написанное из CRM клиенту («написать в Telegram»); свои же записи (source=bot) пропускаем
            if src == "crm" and p.get("to") == "client" and p.get("clientId"):
                client = await self.api.get(f"/api/clients/{p['clientId']}")
                if client.get("tgId"):
                    await self._send(client["tgId"], p["text"])
