import asyncio
import json
from datetime import datetime
from pathlib import Path
from unittest.mock import AsyncMock

import httpx
from aiogram import Bot, Dispatcher
from aiogram.client.session.base import BaseSession
from aiogram.types import CallbackQuery, Chat, Message, Update, User

from bot.api import ServerAPI
from bot.config import Config
from bot.handlers import make_router
from bot.notifier import Notifier
from bot.texts import Texts

OWNER, GUEST = 1001, 2002


class RecordingSession(BaseSession):
    """Сессия без сети: запоминает вызовы Bot API."""

    def __init__(self):
        super().__init__()
        self.calls = []

    async def close(self): ...

    async def stream_content(self, *a, **kw):
        yield b""

    async def make_request(self, bot, method, timeout=None):
        self.calls.append(method)
        name = type(method).__name__
        if name in ("SendMessage", "EditMessageText"):
            return Message(message_id=1, date=datetime.now(), chat=Chat(id=1, type="private"), text="x")
        return True


class FakeServer:
    def __init__(self):
        self.requests = []
        today = datetime.now().strftime("%Y-%m-%dT10:00")
        self.data = {
            "/api/masters": [{"id": "m1", "name": "Артём"}],
            "/api/services": [{"id": "s1", "title": "Стрижка"}],
            "/api/products": [{"id": "p1", "title": "Масло"}],
            "/api/clients": [{"id": "c1", "name": "Иван", "phone": "+7 900", "tgId": 555}],
            "/api/clients/c1": {"id": "c1", "name": "Иван", "phone": "+7 900", "tgId": 555},
            "/api/bookings": [{"id": "b1", "clientId": "c1", "masterId": "m1", "serviceIds": ["s1"],
                               "start": today, "status": "new", "price": 1800}],
        }

    def handler(self, request: httpx.Request) -> httpx.Response:
        self.requests.append((request.method, request.url.path, request.content.decode() if request.content else ""))
        assert request.headers["authorization"] == "Bearer adm"
        if request.method == "GET":
            return httpx.Response(200, json=self.data[request.url.path])
        body = json.loads(request.content)
        return httpx.Response(200, json={"id": "x", **body})


def build(webapp="https://app.example"):
    srv = FakeServer()
    cfg = Config("1:T", [OWNER], "adm", webapp, "http://s", Path("nonexistent"))
    api = ServerAPI("http://s", "adm", transport=httpx.MockTransport(srv.handler))
    texts = Texts(None)
    bot = Bot("1:T", session=RecordingSession())
    dp = Dispatcher()
    dp.include_router(make_router(cfg, api, texts))
    return srv, cfg, api, texts, bot, dp


def msg_update(uid, text):
    m = Message(message_id=1, date=datetime.now(), chat=Chat(id=uid, type="private"),
                from_user=User(id=uid, is_bot=False, first_name="Аня"), text=text,
                entities=[{"type": "bot_command", "offset": 0, "length": len(text.split()[0])}])
    return Update(update_id=1, message=m)


def cb_update(uid, data):
    base = Message(message_id=5, date=datetime.now(), chat=Chat(id=uid, type="private"), text="Новая запись")
    cb = CallbackQuery(id="1", from_user=User(id=uid, is_bot=False, first_name="O"), chat_instance="c",
                       data=data, message=base)
    return Update(update_id=2, callback_query=cb)


def run(coro):
    return asyncio.run(coro)


def test_start_has_webapp_button():
    srv, cfg, api, texts, bot, dp = build()
    run(dp.feed_update(bot, msg_update(GUEST, "/start")))
    call = bot.session.calls[0]
    assert "Аня" in call.text
    assert call.reply_markup.inline_keyboard[0][0].web_app.url == "https://app.example"


def test_today_owner_only():
    srv, cfg, api, texts, bot, dp = build()
    run(dp.feed_update(bot, msg_update(GUEST, "/today")))
    assert bot.session.calls[0].text == texts("no_access")
    run(dp.feed_update(bot, msg_update(OWNER, "/today")))
    out = bot.session.calls[1].text
    assert "Иван" in out and "Стрижка" in out and "10:00" in out


def test_owner_button_patches_server():
    srv, cfg, api, texts, bot, dp = build()
    run(dp.feed_update(bot, cb_update(OWNER, "bk:confirm:b1")))
    assert ("PATCH", "/api/bookings/b1", '{"status":"confirmed"}') in [(m, p, b.replace(" ", "")) for m, p, b in srv.requests]
    s, cfg, api, texts, bot, dp = build()
    run(dp.feed_update(bot, cb_update(GUEST, "bk:confirm:b1")))
    assert not [r for r in s.requests if r[0] == "PATCH"]


def test_notifier_booking_created_and_status_change():
    srv, cfg, api, texts, _bot, _dp = build()
    bot = AsyncMock()
    n = Notifier(bot, api, cfg, texts)
    b = {"id": "b1", "clientId": "c1", "masterId": "m1", "serviceIds": ["s1"], "start": "2030-03-04T12:00",
         "price": 1800, "status": "new", "source": "telegram"}
    run(n.handle({"type": "booking.created", "payload": b, "source": "app"}))
    sent = {c.args[0]: c for c in bot.send_message.await_args_list}
    assert 555 in sent and OWNER in sent  # клиенту и владельцу
    kb = sent[OWNER].kwargs["reply_markup"]
    assert [x.callback_data for x in kb.inline_keyboard[0]] == ["bk:confirm:b1", "bk:cancel:b1"]
    logged = [r for r in srv.requests if r[0] == "POST" and r[1] == "/api/botmessages"]
    assert len(logged) == 2  # оба сообщения попали в журнал бота

    bot.send_message.reset_mock()
    run(n.handle({"type": "booking.updated", "payload": {**b, "status": "confirmed", "prevStatus": "new"}, "source": "bot"}))
    assert bot.send_message.await_args.args[0] == 555 and "подтверждена" in bot.send_message.await_args.args[1]
    bot.send_message.reset_mock()
    run(n.handle({"type": "booking.updated", "payload": {**b, "status": "new", "prevStatus": "new"}, "source": "crm"}))
    bot.send_message.assert_not_awaited()


def test_notifier_order_ready():
    srv, cfg, api, texts, *_ = build()
    bot = AsyncMock()
    n = Notifier(bot, api, cfg, texts)
    o = {"id": "o1", "clientId": "c1", "items": [{"productId": "p1", "qty": 2, "price": 100}], "total": 200,
         "status": "ready", "prevStatus": "paid"}
    run(n.handle({"type": "order.updated", "payload": o, "source": "crm"}))
    assert "готов" in bot.send_message.await_args.args[1]
