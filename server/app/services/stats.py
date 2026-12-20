from datetime import date, datetime, timedelta

from sqlmodel import Session, select

from ..models import Booking, Client, Master, Order
from .slots import parse_dt

REVENUE_BOOKING = {"done", "confirmed"}
REVENUE_ORDER = {"paid", "ready", "done"}


def _day(s: str) -> date:
    return parse_dt(s).date() if "T" in s else date.fromisoformat(s)


def _minutes(hours: dict) -> int:
    sh, sm = map(int, hours["start"].split(":"))
    eh, em = map(int, hours["end"].split(":"))
    return (eh * 60 + em) - (sh * 60 + sm)


def compute_stats(session: Session, d_from: date, d_to: date) -> dict:
    days = [d_from + timedelta(days=i) for i in range((d_to - d_from).days + 1)]
    daily = {d.isoformat(): 0 for d in days}

    bookings = [b for b in session.exec(select(Booking)).all() if d_from <= _day(b.start) <= d_to]
    rev_bookings = [b for b in bookings if b.status in REVENUE_BOOKING]
    for b in rev_bookings:
        daily[_day(b.start).isoformat()] += b.price

    orders = [o for o in session.exec(select(Order)).all()
              if o.createdAt and d_from <= _day(o.createdAt) <= d_to and o.status in REVENUE_ORDER]
    orders_revenue = sum(o.total for o in orders)
    for o in orders:
        daily[_day(o.createdAt).isoformat()] += o.total

    revenue = sum(b.price for b in rev_bookings)
    active = [b for b in bookings if b.status != "cancelled"]

    load: dict[str, float] = {}
    total_booked = total_avail = 0
    for m in session.exec(select(Master)).all():
        avail = sum(_minutes(m.hours) for d in days if d.isoweekday() in m.workDays)
        booked = sum(
            (parse_dt(b.end) - parse_dt(b.start)).seconds // 60
            for b in bookings if b.masterId == m.id and b.status not in ("cancelled", "no_show")
        )
        load[m.id] = round(100 * booked / avail, 1) if avail else 0.0
        total_booked += booked
        total_avail += avail

    new_clients = sum(
        1 for c in session.exec(select(Client)).all()
        if c.createdAt and d_from <= _day(c.createdAt) <= d_to
    )
    return {
        "from": d_from.isoformat(),
        "to": d_to.isoformat(),
        "revenue": revenue,
        "ordersRevenue": orders_revenue,
        "bookingsCount": len(active),
        "avgCheck": round(revenue / len(rev_bookings)) if rev_bookings else 0,
        "masterLoadPct": round(100 * total_booked / total_avail, 1) if total_avail else 0.0,
        "masterLoad": load,
        "newClients": new_clients,
        "dailyRevenue": [{"date": k, "revenue": v} for k, v in daily.items()],
    }
