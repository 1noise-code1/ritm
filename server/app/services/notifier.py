"""Серверный нотификатор (используется планировщиком напоминаний): Bot API напрямую + запись в лог бота."""
import logging
import uuid
from datetime import datetime, timedelta

import httpx
from sqlmodel import Session, select

from ..config import get_settings
from ..events import Hub
from ..models import BotMessage, Booking, Client, Master, Reminder, Service
from .slots import parse_dt
from .texts import render

log = logging.getLogger("ritm.notifier")


async def send_telegram(chat_id: int, text: str) -> bool:
    token = get_settings().bot_token
    if not token:
        log.warning("BOT_TOKEN не задан — сообщение %s не отправлено", chat_id)
        return False
    try:
        async with httpx.AsyncClient(timeout=10) as http:
            r = await http.post(f"https://api.telegram.org/bot{token}/sendMessage",
                                json={"chat_id": chat_id, "text": text})
        return r.status_code == 200
    except httpx.HTTPError as exc:
        log.warning("sendMessage не удался: %s", exc)
        return False


async def run_reminders(session: Session, hub: Hub, now: datetime | None = None, sender=send_telegram) -> int:
    """Шлёт напоминания о записях, которые начнутся в ближайшие N минут. Возвращает число отправленных."""
    s = get_settings()
    now = now or s.now()
    horizon = now + timedelta(minutes=s.reminder_minutes)
    sent = 0
    for b in session.exec(select(Booking).where(Booking.status.in_(["new", "confirmed"]))).all():
        start = parse_dt(b.start)
        if not (now <= start <= horizon) or session.get(Reminder, b.id):
            continue
        client = session.get(Client, b.clientId)
        if not client or not client.tgId:
            continue
        master = session.get(Master, b.masterId)
        titles = ", ".join(sv.title for sv in (session.get(Service, i) for i in b.serviceIds) if sv)
        text = render("booking_reminder_client", time=start.strftime("%H:%M"),
                      master=master.name if master else "", services=titles, date=start.strftime("%d.%m"))
        ok = await sender(client.tgId, text)
        session.add(Reminder(bookingId=b.id, sentAt=now.isoformat(timespec="seconds")))
        msg = BotMessage(id="bm_" + uuid.uuid4().hex[:10], to="client", clientId=client.id, text=text,
                         buttons=[], ts=now.isoformat(timespec="seconds"))
        session.add(msg)
        session.commit()
        await hub.publish("bot.message", msg.model_dump(), "server")
        sent += 1 if ok else 0
    return sent
