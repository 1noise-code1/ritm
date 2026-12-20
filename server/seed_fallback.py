"""Запасной детерминированный сид (форма как в ТЗ §4). Используется, пока нет shared/seed.json."""
import random
from datetime import datetime, timedelta

MASTERS = [
    ("m1", "Артём Волков", "Старший барбер", "#FF6A3D", [1, 2, 3, 4, 5, 6], ("10:00", "21:00"), 4.9),
    ("m2", "Игорь Сталев", "Барбер", "#2BD9C5", [2, 3, 4, 5, 6, 7], ("10:00", "21:00"), 4.8),
    ("m3", "Денис Кедров", "Барбер", "#C8834B", [1, 2, 3, 4, 5], ("11:00", "20:00"), 4.7),
    ("m4", "Макс Орлов", "Мастер по бороде", "#7C8CF8", [1, 3, 4, 5, 6, 7], ("12:00", "21:00"), 4.9),
]
SERVICES = [
    ("s1", "Мужская стрижка", "Стрижки", 60, 1800, "Классическая или современная стрижка"),
    ("s2", "Стрижка машинкой", "Стрижки", 30, 1000, "Одна насадка, контур"),
    ("s3", "Моделирование бороды", "Борода", 30, 1200, "Форма, контур, уход"),
    ("s4", "Королевское бритьё", "Борода", 45, 1500, "Горячее полотенце, опасная бритва"),
    ("s5", "Стрижка + борода", "Комплексы", 90, 2800, "Полный образ"),
    ("s6", "Детская стрижка", "Стрижки", 45, 1300, "До 12 лет"),
    ("s7", "Укладка", "Стрижки", 15, 600, "Стайлинг с продуктами"),
    ("s8", "Камуфляж седины", "Уход", 30, 1100, "Тонирование волос и бороды"),
    ("s9", "Уход за лицом", "Уход", 30, 1400, "Чистка, маска"),
    ("s10", "Отец и сын", "Комплексы", 90, 2600, "Две стрижки подряд"),
]
PRODUCTS = [
    ("p1", "Масло для бороды", "Борода", 1200), ("p2", "Бальзам для бороды", "Борода", 1100),
    ("p3", "Воск для усов", "Борода", 700), ("p4", "Помада сильной фиксации", "Волосы", 1300),
    ("p5", "Глина матовая", "Волосы", 1400), ("p6", "Шампунь для волос", "Волосы", 900),
    ("p7", "Шампунь для бороды", "Борода", 950), ("p8", "Расчёска деревянная", "Аксессуары", 650),
    ("p9", "Щётка для бороды", "Аксессуары", 1500), ("p10", "Ножницы", "Аксессуары", 2900),
    ("p11", "Одеколон после бритья", "Уход", 1800), ("p12", "Набор для бритья", "Аксессуары", 4200),
]
FIRST = ["Алексей", "Иван", "Дмитрий", "Сергей", "Андрей", "Михаил", "Роман", "Павел", "Никита", "Егор",
         "Кирилл", "Олег", "Виктор", "Глеб", "Тимур", "Руслан", "Станислав", "Артур", "Лев", "Максим"]
LAST = ["Смирнов", "Попов", "Лебедев", "Козлов", "Новиков", "Морозов", "Петров", "Соколов", "Волков", "Зайцев"]


def _dt(d: datetime) -> str:
    return d.strftime("%Y-%m-%dT%H:%M")


def build_seed(today: datetime | None = None, seed: int = 20260101) -> dict:
    rnd = random.Random(seed)
    today = (today or datetime.now()).replace(hour=0, minute=0, second=0, microsecond=0)
    now = datetime.now() if today.date() == datetime.now().date() else today + timedelta(hours=14)

    masters = [dict(id=i, name=n, role=r, color=c, avatar="", workDays=wd,
                    hours={"start": h[0], "end": h[1]}, rating=rt)
               for i, n, r, c, wd, h, rt in MASTERS]
    services = [dict(id=i, title=t, category=c, durationMin=d, price=p, description=ds)
                for i, t, c, d, p, ds in SERVICES]
    products = [dict(id=i, title=t, category=c, price=p, stock=rnd.randint(2, 25), image="",
                     description="") for i, t, c, p in PRODUCTS]

    clients = []
    for n in range(40):
        created = today - timedelta(days=rnd.randint(0, 120))
        clients.append(dict(
            id=f"c{n + 1}", tgId=100000 + n, username=f"client{n + 1}",
            name=f"{FIRST[n % len(FIRST)]} {LAST[(n * 3) % len(LAST)]}",
            phone=f"+7 9{rnd.randint(10, 99)} {rnd.randint(100, 999)}-{rnd.randint(10, 99)}-{rnd.randint(10, 99)}",
            tags=rnd.sample(["VIP", "борода", "постоянный", "новичок"], rnd.randint(0, 2)),
            bonus=rnd.choice([0, 0, 100, 250, 500]), source=rnd.choice(["telegram", "telegram", "crm"]),
            createdAt=_dt(created), lastVisit=None, notes=""))

    by_id = {s["id"]: s for s in services}
    busy: dict[tuple[str, str], list[tuple[datetime, datetime]]] = {}
    bookings: list[dict] = []
    for off in range(-30, 8):
        day = today + timedelta(days=off)
        for _ in range(4 if off >= 0 else 3):
            if len(bookings) >= 130:
                break
            m = rnd.choice(masters)
            if day.isoweekday() not in m["workDays"]:
                continue
            svc = rnd.choice(services)
            sh, sm = map(int, m["hours"]["start"].split(":"))
            eh, em = map(int, m["hours"]["end"].split(":"))
            span = (eh * 60 + em) - (sh * 60 + sm) - svc["durationMin"]
            start = day + timedelta(minutes=sh * 60 + sm + 15 * rnd.randint(0, span // 15))
            end = start + timedelta(minutes=svc["durationMin"])
            slot = busy.setdefault((m["id"], day.date().isoformat()), [])
            if any(start < b1 and b0 < end for b0, b1 in slot):
                continue
            slot.append((start, end))
            if end <= now:
                status = rnd.choices(["done", "cancelled", "no_show"], [85, 8, 7])[0]
            else:
                status = rnd.choice(["confirmed", "confirmed", "new"])
            cl = rnd.choice(clients)
            bookings.append(dict(
                id=f"b{len(bookings) + 1:03d}", clientId=cl["id"], masterId=m["id"], serviceIds=[svc["id"]],
                start=_dt(start), end=_dt(end), price=svc["price"], status=status,
                source=rnd.choice(["telegram", "telegram", "crm"]), comment="",
                createdAt=_dt(max(start - timedelta(days=rnd.randint(0, 3), hours=3), today - timedelta(days=60)))))
            if status == "done":
                cl["lastVisit"] = max(cl["lastVisit"] or "", _dt(start))

    orders = []
    for n in range(25):
        items = [dict(productId=p["id"], qty=rnd.randint(1, 2), price=p["price"])
                 for p in rnd.sample(products, rnd.randint(1, 3))]
        created = today - timedelta(days=rnd.randint(0, 25), hours=-rnd.randint(10, 20))
        orders.append(dict(
            id=f"o{n + 1:03d}", clientId=rnd.choice(clients)["id"], items=items,
            total=sum(i["qty"] * i["price"] for i in items),
            status=rnd.choices(["done", "paid", "ready", "new", "cancelled"], [10, 4, 4, 5, 2])[0],
            pickupAt=_dt(created + timedelta(days=1)), createdAt=_dt(created)))

    return dict(masters=masters, services=services, products=products, clients=clients,
                bookings=bookings, orders=orders, broadcasts=[], botMessages=[])
