"""Хэндлеры aiogram: /start, /today, inline-кнопки владельца."""
import html
from datetime import datetime

from aiogram import F, Router
from aiogram.filters import Command, CommandStart
from aiogram.types import CallbackQuery, InlineKeyboardButton, InlineKeyboardMarkup, Message, WebAppInfo

from .api import ServerAPI
from .config import Config
from .texts import Texts

STATUS_RU = {"new": "новая", "confirmed": "подтверждена", "done": "выполнена",
             "cancelled": "отменена", "no_show": "не пришёл"}


ACTIONS = {"bk": {"confirm": "confirmed", "cancel": "cancelled"},
           "ord": {"confirm": "paid", "cancel": "cancelled", "ready": "ready"}}
DONE = {"confirm": "owner_done_confirmed", "cancel": "owner_done_cancelled", "ready": "owner_done_ready"}


def owner_keyboard(kind: str, id_: str, texts: Texts, status: str = "new") -> InlineKeyboardMarkup:
    """kind: bk (запись) или ord (заказ). Callback: '<kind>:<action>:<id>'."""
    if kind == "ord" and status == "paid":
        row = [InlineKeyboardButton(text=texts("btn_ready"), callback_data=f"ord:ready:{id_}")]
    else:
        row = [InlineKeyboardButton(text=texts("btn_confirm"), callback_data=f"{kind}:confirm:{id_}"),
               InlineKeyboardButton(text=texts("btn_cancel"), callback_data=f"{kind}:cancel:{id_}")]
    return InlineKeyboardMarkup(inline_keyboard=[row])


def make_router(cfg: Config, api: ServerAPI, texts: Texts) -> Router:
    router = Router()

    def is_owner(user_id: int) -> bool:
        return user_id in cfg.admin_ids

    @router.message(CommandStart())
    async def start(message: Message):
        name = html.escape(message.from_user.first_name if message.from_user else "")
        if not cfg.webapp_url:
            await message.answer(texts("start_greeting", name=name) + "\n\n" + texts("start_no_webapp"))
            return
        kb = InlineKeyboardMarkup(inline_keyboard=[[InlineKeyboardButton(
            text=texts("open_button"), web_app=WebAppInfo(url=cfg.webapp_url))]])
        await message.answer(texts("start_greeting", name=name), reply_markup=kb)

    @router.message(Command("today"))
    async def today(message: Message):
        if not message.from_user or not is_owner(message.from_user.id):
            await message.answer(texts("no_access"))
            return
        day = datetime.now().strftime("%Y-%m-%d")
        try:
            bookings = await api.get("/api/bookings", **{"from": day, "to": day})
            masters = {m["id"]: m["name"] for m in await api.get("/api/masters")}
            services = {s["id"]: s["title"] for s in await api.get("/api/services")}
            clients = {c["id"]: c["name"] for c in await api.get("/api/clients")}
        except Exception:  # noqa: BLE001
            await message.answer(texts("server_error"))
            return
        bookings = [b for b in bookings if b["status"] != "cancelled"]
        if not bookings:
            await message.answer(texts("today_empty"))
            return
        lines = [texts("today_header", date=datetime.now().strftime("%d.%m"))]
        for b in bookings:
            lines.append(texts("today_line", time=b["start"][11:16], client=clients.get(b["clientId"], "?"),
                               services=", ".join(services.get(i, i) for i in b["serviceIds"]),
                               master=masters.get(b["masterId"], "?"), status=STATUS_RU.get(b["status"], b["status"])))
        await message.answer("\n".join(lines))

    @router.callback_query(F.data.regexp(r"^(bk|ord):(confirm|cancel|ready):"))
    async def owner_action(cb: CallbackQuery):
        if not is_owner(cb.from_user.id):
            await cb.answer(texts("no_access"), show_alert=True)
            return
        kind, action, id_ = cb.data.split(":", 2)
        status = ACTIONS[kind].get(action)
        if not status:
            await cb.answer()
            return
        path = f"/api/{'bookings' if kind == 'bk' else 'orders'}/{id_}"
        done_key = DONE[action]
        try:
            updated = await api.patch(path, {"status": status})
        except Exception:  # noqa: BLE001
            await cb.answer(texts("server_error"), show_alert=True)
            return
        await cb.answer(texts(done_key))
        if cb.message:
            if kind == "ord" and status == "paid":
                await cb.message.edit_reply_markup(reply_markup=owner_keyboard("ord", id_, texts, "paid"))
            else:
                await cb.message.edit_text(f"{cb.message.text}\n\n— {texts(done_key)}", reply_markup=None)
        return updated

    return router
