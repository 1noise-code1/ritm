from datetime import date, datetime

from app.services.slots import compute_slots

DAY = date(2030, 1, 7)  # понедельник
HOURS = {"start": "10:00", "end": "12:00"}
ALL = [1, 2, 3, 4, 5, 6, 7]


def hm(slots):
    return [s.strftime("%H:%M") for s in slots]


def dt(h, m=0):
    return datetime(2030, 1, 7, h, m)


def test_working_hours_and_step():
    s = hm(compute_slots(ALL, HOURS, DAY, 30, []))
    assert s[0] == "10:00" and s[-1] == "11:30"
    assert len(s) == 7  # 10:00..11:30 шаг 15
    assert "11:45" not in s  # 11:45 + 30 мин выходит за конец дня


def test_duration_limits_last_slot():
    s = hm(compute_slots(ALL, HOURS, DAY, 90, []))
    assert s == ["10:00", "10:15", "10:30"]


def test_busy_overlap_removed():
    s = hm(compute_slots(ALL, HOURS, DAY, 30, [(dt(10, 30), dt(11, 0))]))
    assert "10:15" not in s and "10:30" not in s and "10:45" not in s  # пересекают занятое
    assert "10:00" in s and "11:00" in s  # впритык — можно


def test_day_off():
    assert compute_slots([2, 3], HOURS, DAY, 30, []) == []


def test_past_times_excluded():
    s = hm(compute_slots(ALL, HOURS, DAY, 30, [], now=dt(10, 40)))
    assert s[0] == "10:45"


def test_api_slots_respect_bookings(client, admin):
    client.post("/api/masters", headers=admin, json={
        "id": "mt", "name": "Тест", "workDays": [1, 2, 3, 4, 5, 6, 7], "hours": {"start": "10:00", "end": "12:00"}})
    client.post("/api/services", headers=admin, json={"id": "st", "title": "T", "durationMin": 60, "price": 100})
    client.post("/api/clients", headers=admin, json={"id": "ct", "name": "К"})
    r = client.post("/api/bookings", headers=admin, json={
        "clientId": "ct", "masterId": "mt", "serviceIds": ["st"], "start": "2030-01-07T10:30"})
    assert r.status_code == 201 and r.json()["end"] == "2030-01-07T11:30"
    slots = client.get("/api/slots", headers=admin,
                       params={"masterId": "mt", "date": "2030-01-07", "serviceIds": "st"}).json()["slots"]
    assert [s["start"][11:] for s in slots] == []  # 10:00-11:00 пересекает, 11:30+60 > 12:00
    # пересечение при создании — 409
    r = client.post("/api/bookings", headers=admin, json={
        "clientId": "ct", "masterId": "mt", "serviceIds": ["st"], "start": "2030-01-07T11:00"})
    assert r.status_code == 409
    # отменённая запись слот освобождает
    bid = client.get("/api/bookings", headers=admin, params={"masterId": "mt"}).json()[0]["id"]
    client.patch(f"/api/bookings/{bid}", headers=admin, json={"status": "cancelled"})
    slots = client.get("/api/slots", headers=admin,
                       params={"masterId": "mt", "date": "2030-01-07", "serviceIds": "st"}).json()["slots"]
    assert slots[0]["start"] == "2030-01-07T10:00" and slots[-1]["start"] == "2030-01-07T11:00"
