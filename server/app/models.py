"""Модели строго по ТЗ §4 — имена полей camelCase и в БД, и в JSON."""
from sqlalchemy import JSON, Column
from sqlmodel import Field, SQLModel

BOOKING_STATUSES = {"new", "confirmed", "done", "cancelled", "no_show"}
ORDER_STATUSES = {"new", "paid", "ready", "done", "cancelled"}


class Master(SQLModel, table=True):
    id: str = Field(primary_key=True)
    name: str
    role: str = ""
    color: str = "#FF6A3D"
    avatar: str = ""
    workDays: list[int] = Field(default_factory=lambda: [1, 2, 3, 4, 5, 6], sa_column=Column(JSON))
    hours: dict = Field(default_factory=lambda: {"start": "10:00", "end": "21:00"}, sa_column=Column(JSON))
    rating: float = 5.0


class Service(SQLModel, table=True):
    id: str = Field(primary_key=True)
    title: str
    category: str = ""
    durationMin: int = 30
    price: int = 0
    description: str = ""


class Product(SQLModel, table=True):
    id: str = Field(primary_key=True)
    title: str
    category: str = ""
    price: int = 0
    stock: int = 0
    image: str = ""
    description: str = ""


class Client(SQLModel, table=True):
    id: str = Field(primary_key=True)
    tgId: int | None = Field(default=None, index=True)
    username: str = ""
    name: str = ""
    phone: str = ""
    tags: list[str] = Field(default_factory=list, sa_column=Column(JSON))
    bonus: int = 0
    source: str = "crm"  # telegram | crm
    createdAt: str = ""
    lastVisit: str | None = None
    notes: str = ""


class Booking(SQLModel, table=True):
    id: str = Field(primary_key=True)
    clientId: str = Field(index=True)
    masterId: str = Field(index=True)
    serviceIds: list[str] = Field(default_factory=list, sa_column=Column(JSON))
    start: str = Field(index=True)  # "YYYY-MM-DDTHH:MM"
    end: str = ""
    price: int = 0
    status: str = "new"  # new|confirmed|done|cancelled|no_show
    source: str = "crm"  # telegram | crm
    comment: str = ""
    createdAt: str = ""


class Order(SQLModel, table=True):
    id: str = Field(primary_key=True)
    clientId: str = Field(index=True)
    items: list[dict] = Field(default_factory=list, sa_column=Column(JSON))  # {productId, qty, price}
    total: int = 0
    status: str = "new"  # new|paid|ready|done|cancelled
    pickupAt: str | None = None
    createdAt: str = ""


class Broadcast(SQLModel, table=True):
    id: str = Field(primary_key=True)
    segment: str = "all"
    text: str = ""
    sentAt: str = ""
    recipients: int = 0


class BotMessage(SQLModel, table=True):
    id: str = Field(primary_key=True)
    to: str = "client"  # client | owner
    clientId: str | None = None
    text: str = ""
    buttons: list = Field(default_factory=list, sa_column=Column(JSON))
    ts: str = ""


class Reminder(SQLModel, table=True):
    """Служебная таблица: по каким записям напоминание уже отправлено."""

    bookingId: str = Field(primary_key=True)
    sentAt: str = ""
