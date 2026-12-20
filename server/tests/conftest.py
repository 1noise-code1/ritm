import hashlib
import hmac
import json
import sys
import time
from pathlib import Path
from urllib.parse import urlencode

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

def _patch_socketpair() -> None:
    """На машинах, где перехватчик loopback (VPN/прокси) подменяет порты, socket.socketpair() падает
    с «Unexpected peer connection» и asyncio не стартует. Подставляем вариант без сверки адресов."""
    import socket

    try:
        a, b = socket.socketpair()
        a.close(); b.close()
        return
    except ConnectionError:
        pass

    def pair(family=socket.AF_INET, type=socket.SOCK_STREAM, proto=0):
        ls = socket.socket(family, type, proto)
        try:
            ls.bind(("127.0.0.1", 0))
            ls.listen()
            c = socket.socket(family, type, proto)
            c.connect(ls.getsockname())
            s, _ = ls.accept()
        finally:
            ls.close()
        return s, c

    socket.socketpair = pair


_patch_socketpair()

BOT_TOKEN = "123456:TEST-TOKEN"
ADMIN = "admin-secret"


def sign_init_data(user: dict, token: str = BOT_TOKEN, auth_date: int | None = None) -> str:
    fields = {"auth_date": str(auth_date if auth_date is not None else int(time.time())),
              "query_id": "AAH", "user": json.dumps(user, separators=(",", ":"), ensure_ascii=False)}
    check = "\n".join(f"{k}={v}" for k, v in sorted(fields.items()))
    secret = hmac.new(b"WebAppData", token.encode(), hashlib.sha256).digest()
    fields["hash"] = hmac.new(secret, check.encode(), hashlib.sha256).hexdigest()
    return urlencode(fields)


@pytest.fixture
def client(tmp_path, monkeypatch):
    from fastapi.testclient import TestClient

    monkeypatch.setenv("BOT_TOKEN", BOT_TOKEN)
    monkeypatch.setenv("ADMIN_TOKEN", ADMIN)
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path / 'test.db'}")
    monkeypatch.setenv("SHARED_DIR", str(tmp_path / "no-shared"))
    monkeypatch.setenv("REMINDERS", "0")
    from app.main import create_app

    with TestClient(create_app()) as c:
        yield c


@pytest.fixture
def admin():
    return {"Authorization": f"Bearer {ADMIN}"}


@pytest.fixture
def tg_headers():
    user = {"id": 777001, "first_name": "Тест", "username": "tester"}
    return {"X-Telegram-Init-Data": sign_init_data(user)}
