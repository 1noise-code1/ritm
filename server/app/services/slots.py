"""Расчёт свободных слотов: шаг 15 мин, рабочие часы, пересечения, длительность, прошедшее время."""
from datetime import date, datetime, timedelta

STEP_MIN = 15
FMT = "%Y-%m-%dT%H:%M"


def parse_dt(value: str) -> datetime:
    """ISO-строка -> наивный datetime (tz отбрасывается без пересчёта)."""
    dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    return dt.replace(tzinfo=None, second=0, microsecond=0)


def fmt_dt(dt: datetime) -> str:
    return dt.strftime(FMT)


def _hm(s: str) -> tuple[int, int]:
    h, m = s.split(":")
    return int(h), int(m)


def overlaps(a_start: datetime, a_end: datetime, b_start: datetime, b_end: datetime) -> bool:
    return a_start < b_end and b_start < a_end


def compute_slots(
    work_days: list[int],
    hours: dict,
    day: date,
    duration_min: int,
    busy: list[tuple[datetime, datetime]],
    now: datetime | None = None,
    step: int = STEP_MIN,
) -> list[datetime]:
    if duration_min <= 0 or day.isoweekday() not in work_days:
        return []
    sh, sm = _hm(hours["start"])
    eh, em = _hm(hours["end"])
    open_ = datetime(day.year, day.month, day.day, sh, sm)
    close = datetime(day.year, day.month, day.day, eh, em)
    delta = timedelta(minutes=duration_min)
    out: list[datetime] = []
    cur = open_
    while cur + delta <= close:
        if (now is None or cur >= now) and not any(overlaps(cur, cur + delta, b0, b1) for b0, b1 in busy):
            out.append(cur)
        cur += timedelta(minutes=step)
    return out
