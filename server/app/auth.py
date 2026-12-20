"""Авторизация: Bearer ADMIN_TOKEN (CRM, бот) или Telegram initData (Mini App)."""
import hashlib
import hmac
import json
import time
from dataclasses import dataclass
from urllib.parse import parse_qsl

from fastapi import Depends, Header, HTTPException

from .config import get_settings


class InitDataError(ValueError):
    pass


def validate_init_data(init_data: str, bot_token: str, max_age: int = 24 * 3600, now: float | None = None) -> dict:
    """Проверка подписи Telegram WebApp. Возвращает dict с полем user (dict) и auth_date."""
    if not init_data or not bot_token:
        raise InitDataError("empty")
    pairs = dict(parse_qsl(init_data, keep_blank_values=True))
    received = pairs.pop("hash", None)
    if not received:
        raise InitDataError("no hash")
    check = "\n".join(f"{k}={v}" for k, v in sorted(pairs.items()))
    secret = hmac.new(b"WebAppData", bot_token.encode(), hashlib.sha256).digest()
    calc = hmac.new(secret, check.encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(calc, received):
        raise InitDataError("bad hash")
    try:
        auth_date = int(pairs.get("auth_date", "0"))
    except ValueError:
        raise InitDataError("bad auth_date")
    t = now if now is not None else time.time()
    if auth_date <= 0 or t - auth_date > max_age or auth_date - t > 300:
        raise InitDataError("expired")
    out: dict = dict(pairs)
    if "user" in pairs:
        try:
            out["user"] = json.loads(pairs["user"])
        except json.JSONDecodeError:
            raise InitDataError("bad user")
    out["auth_date"] = auth_date
    return out


@dataclass
class Principal:
    role: str  # admin | user
    tg_user: dict | None = None
    source: str = "crm"

    @property
    def is_admin(self) -> bool:
        return self.role == "admin"


def authenticate(authorization: str | None, init_data: str | None, source: str | None = None) -> Principal | None:
    s = get_settings()
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization[7:].strip()
        if s.admin_token and hmac.compare_digest(token, s.admin_token):
            return Principal("admin", None, source or "crm")
        return None
    if init_data:
        try:
            data = validate_init_data(init_data, s.bot_token, s.initdata_max_age)
        except InitDataError:
            return None
        user = data.get("user")
        if isinstance(user, dict) and user.get("id"):
            return Principal("user", user, "app")
    return None


def current_principal(
    authorization: str | None = Header(default=None),
    x_telegram_init_data: str | None = Header(default=None),
    x_source: str | None = Header(default=None),
) -> Principal:
    p = authenticate(authorization, x_telegram_init_data, x_source)
    if p is None:
        raise HTTPException(401, "unauthorized")
    return p


def require_admin(p: Principal = Depends(current_principal)) -> Principal:
    if not p.is_admin:
        raise HTTPException(403, "admin only")
    return p
