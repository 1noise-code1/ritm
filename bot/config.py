import os
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]  # ritm/


def _load_dotenv() -> None:
    p = ROOT / ".env"
    if p.is_file():
        for line in p.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, _, v = line.partition("=")
                os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


_load_dotenv()


@dataclass
class Config:
    bot_token: str
    admin_ids: list[int]
    admin_token: str
    webapp_url: str
    server_url: str
    shared_dir: Path


def load_config() -> Config:
    e = os.environ
    return Config(
        bot_token=e.get("BOT_TOKEN", ""),
        admin_ids=[int(x) for x in e.get("ADMIN_IDS", "").replace(";", ",").split(",") if x.strip().lstrip("-").isdigit()],
        admin_token=e.get("ADMIN_TOKEN", ""),
        webapp_url=e.get("WEBAPP_URL", ""),
        server_url=e.get("SERVER_URL", "http://localhost:8000").rstrip("/"),
        shared_dir=Path(e.get("SHARED_DIR", str(ROOT / "shared"))),
    )
