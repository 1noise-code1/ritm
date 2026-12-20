"""Настройки из переменных окружения (читаются при каждом вызове — удобно для тестов)."""
import os
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]  # ritm/server


def _load_dotenv() -> None:
    """Подхватывает ritm/.env, не перетирая уже заданные переменные."""
    for candidate in (ROOT.parent / ".env", ROOT / ".env"):
        if not candidate.is_file():
            continue
        for line in candidate.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, _, value = line.partition("=")
            os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


_load_dotenv()


def _ids(raw: str) -> list[int]:
    return [int(x) for x in raw.replace(";", ",").split(",") if x.strip().lstrip("-").isdigit()]


@dataclass
class Settings:
    bot_token: str
    admin_token: str
    admin_ids: list[int]
    cors_origins: list[str]
    database_url: str
    shared_dir: Path
    timezone: str
    reminders: bool
    reminder_minutes: int
    initdata_max_age: int

    def now(self) -> datetime:
        """Текущее локальное время бизнеса (наивное)."""
        try:
            from zoneinfo import ZoneInfo

            return datetime.now(ZoneInfo(self.timezone)).replace(tzinfo=None, microsecond=0)
        except Exception:
            return datetime.now().replace(microsecond=0)


def get_settings() -> Settings:
    e = os.environ
    default_shared = ROOT.parent / "shared"
    return Settings(
        bot_token=e.get("BOT_TOKEN", ""),
        admin_token=e.get("ADMIN_TOKEN", ""),
        admin_ids=_ids(e.get("ADMIN_IDS", "")),
        cors_origins=[o.strip() for o in e.get("CORS_ORIGINS", "*").split(",") if o.strip()],
        database_url=e.get("DATABASE_URL", "sqlite:///./ritm.db"),
        shared_dir=Path(e.get("SHARED_DIR", str(default_shared))),
        timezone=e.get("TIMEZONE", "Europe/Moscow"),
        reminders=e.get("REMINDERS", "1") not in ("0", "false", "no"),
        reminder_minutes=int(e.get("REMINDER_MINUTES", "120")),
        initdata_max_age=int(e.get("INITDATA_MAX_AGE", str(24 * 3600))),
    )
