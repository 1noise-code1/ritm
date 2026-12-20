import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlmodel import Session

from . import db
from .config import get_settings
from .events import hub
from .routes import bookings, catalog, misc, orders
from .services.notifier import run_reminders
from .services.seed import import_seed_if_empty

log = logging.getLogger("ritm")


async def reminder_loop() -> None:
    while True:
        try:
            with Session(db.engine) as s:
                n = await run_reminders(s, hub)
                if n:
                    log.info("напоминаний отправлено: %s", n)
        except Exception:  # noqa: BLE001
            log.exception("reminder loop")
        await asyncio.sleep(60)


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    db.init_engine(settings.database_url)
    with Session(db.engine) as s:
        import_seed_if_empty(s)
    if not settings.admin_token:
        log.warning("ADMIN_TOKEN не задан — CRM и бот не смогут авторизоваться")
    task = asyncio.create_task(reminder_loop()) if settings.reminders else None
    yield
    if task:
        task.cancel()


def create_app() -> FastAPI:
    app = FastAPI(title="Ритм API", version="1.0", lifespan=lifespan)
    origins = get_settings().cors_origins
    app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["*"], allow_headers=["*"],
                       allow_credentials=origins != ["*"])
    for r in (misc.router, catalog.router, bookings.router, orders.router):
        app.include_router(r)
    return app


app = create_app()
