"""Первичное наполнение БД: shared/seed.json, иначе seed_fallback.py."""
import json
import logging
import sys
from pathlib import Path

from sqlmodel import Session, select

from .. import models
from ..config import ROOT, get_settings

log = logging.getLogger("ritm.seed")

COLLECTIONS = [
    ("masters", models.Master), ("services", models.Service), ("products", models.Product),
    ("clients", models.Client), ("bookings", models.Booking), ("orders", models.Order),
    ("broadcasts", models.Broadcast), ("botMessages", models.BotMessage),
]


def load_seed() -> dict:
    path = get_settings().shared_dir / "seed.json"
    if path.is_file():
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            log.info("сид: %s", path)
            return data
        except Exception as exc:  # noqa: BLE001
            log.warning("seed.json не прочитан (%s), берём запасной сид", exc)
    if str(ROOT) not in sys.path:
        sys.path.insert(0, str(ROOT))
    from seed_fallback import build_seed

    log.info("сид: seed_fallback.py")
    return build_seed()


def import_seed_if_empty(session: Session) -> bool:
    if session.exec(select(models.Master)).first() is not None:
        return False
    data = load_seed()
    for key, model in COLLECTIONS:
        for row in data.get(key, []) or []:
            session.add(model.model_validate(row))
    session.commit()
    return True
