import pytest
from starlette.websockets import WebSocketDisconnect

FUTURE = "2030-03-04T12:00"  # понедельник


def _setup(client, admin):
    masters = client.get("/api/masters", headers=admin).json()
    m = next(x for x in masters if 1 in x["workDays"] and x["hours"]["start"] <= "12:00")
    return m["id"]


def test_ws_rejects_unauthorized(client):
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/ws?token=wrong") as ws:
            ws.receive_json()


def test_booking_created_event_from_miniapp(client, admin, tg_headers):
    mid = _setup(client, admin)
    with client.websocket_connect("/ws?token=admin-secret") as ws:
        r = client.post("/api/bookings", headers=tg_headers, json={
            "masterId": mid, "serviceIds": ["s1", "s3"], "start": FUTURE})
        assert r.status_code == 201, r.text
        b = r.json()
        assert b["source"] == "telegram" and b["status"] == "new" and b["price"] == 3000
        assert b["end"] == "2030-03-04T13:30"
        ev = ws.receive_json()
        assert ev["type"] == "booking.created" and ev["source"] == "app"
        assert ev["payload"]["id"] == b["id"] and "ts" in ev


def test_status_patch_event_and_client_ws_isolation(client, admin, tg_headers):
    mid = _setup(client, admin)
    b = client.post("/api/bookings", headers=tg_headers, json={
        "masterId": mid, "serviceIds": ["s2"], "start": FUTURE}).json()
    init = tg_headers["X-Telegram-Init-Data"]
    with client.websocket_connect("/ws?token=admin-secret") as adm, \
            client.websocket_connect("/ws", headers={"X-Telegram-Init-Data": init}) as usr:
        r = client.patch(f"/api/bookings/{b['id']}", headers={**admin, "X-Source": "bot"},
                         json={"status": "confirmed"})
        assert r.status_code == 200
        for ws in (adm, usr):  # владелец записи тоже видит изменение
            ev = ws.receive_json()
            assert ev["type"] == "booking.updated" and ev["source"] == "bot"
            assert ev["payload"]["status"] == "confirmed" and ev["payload"]["prevStatus"] == "new"


def test_user_cannot_touch_foreign_booking(client, admin, tg_headers):
    other = client.get("/api/bookings", headers=admin).json()[0]
    assert client.patch(f"/api/bookings/{other['id']}", headers=tg_headers, json={"status": "cancelled"}).status_code == 403
    assert client.get("/api/bookings", headers=tg_headers).json() == []


def test_order_events_and_stock(client, admin, tg_headers):
    stock = next(p for p in client.get("/api/products", headers=admin).json() if p["id"] == "p1")["stock"]
    with client.websocket_connect("/ws?token=admin-secret") as ws:
        o = client.post("/api/orders", headers=tg_headers, json={"items": [{"productId": "p1", "qty": 2}]}).json()
        assert ws.receive_json()["type"] == "order.created"
        client.patch(f"/api/orders/{o['id']}", headers=admin, json={"status": "ready"})
        assert ws.receive_json()["type"] == "order.updated"
    after = client.get("/api/products/p1", headers=admin).json()["stock"]
    assert after == stock - 2


def test_stats(client, admin):
    r = client.get("/api/stats", headers=admin, params={"from": "2020-01-01", "to": "2020-01-03"})
    assert r.status_code == 200 and r.json()["revenue"] == 0 and len(r.json()["dailyRevenue"]) == 3
    full = client.get("/api/stats", headers=admin).json()
    assert full["revenue"] > 0 and 0 <= full["masterLoadPct"] <= 100 and len(full["dailyRevenue"]) == 30


def test_reminder_sent_once(client, admin):
    import asyncio
    from datetime import datetime, timedelta

    from sqlmodel import Session

    from app import db
    from app.events import hub
    from app.services.notifier import run_reminders

    cl = client.post("/api/clients", headers=admin, json={"name": "Р", "tgId": 999}).json()
    now = datetime(2031, 5, 5, 10, 0)  # понедельник
    start = (now + timedelta(minutes=90)).strftime("%Y-%m-%dT%H:%M")
    mid = _setup(client, admin)
    client.post("/api/bookings", headers=admin, json={"clientId": cl["id"], "masterId": mid,
                                                      "serviceIds": ["s2"], "start": start})
    sent = []

    async def fake_send(chat_id, text):
        sent.append((chat_id, text))
        return True

    async def go():
        with Session(db.engine) as s:
            a = await run_reminders(s, hub, now, fake_send)
            b = await run_reminders(s, hub, now, fake_send)
        return a, b

    assert asyncio.run(go()) == (1, 0)
    assert sent[0][0] == 999 and "11:30" in sent[0][1]
