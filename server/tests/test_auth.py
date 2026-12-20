import time

import pytest

from app.auth import InitDataError, validate_init_data
from conftest import BOT_TOKEN, sign_init_data

USER = {"id": 42, "first_name": "Аня"}


def test_valid():
    data = validate_init_data(sign_init_data(USER), BOT_TOKEN)
    assert data["user"]["id"] == 42


def test_tampered_payload():
    bad = sign_init_data(USER).replace("%D0%90", "%D0%91", 1)
    assert bad != sign_init_data(USER)
    with pytest.raises(InitDataError):
        validate_init_data(bad, BOT_TOKEN)


def test_wrong_token_and_missing_hash():
    with pytest.raises(InitDataError):
        validate_init_data(sign_init_data(USER, token="1:OTHER"), BOT_TOKEN)
    with pytest.raises(InitDataError):
        validate_init_data("auth_date=1&user=%7B%7D", BOT_TOKEN)


def test_expired():
    old = sign_init_data(USER, auth_date=int(time.time()) - 25 * 3600)
    with pytest.raises(InitDataError):
        validate_init_data(old, BOT_TOKEN)
    # свежее проходит
    validate_init_data(sign_init_data(USER, auth_date=int(time.time()) - 23 * 3600), BOT_TOKEN)


def test_http_auth(client, admin, tg_headers):
    assert client.get("/api/services").status_code == 401
    assert client.get("/api/services", headers={"Authorization": "Bearer nope"}).status_code == 401
    assert client.get("/api/services", headers={"X-Telegram-Init-Data": "hash=bad"}).status_code == 401
    assert client.get("/api/services", headers=tg_headers).status_code == 200
    assert client.get("/api/services", headers=admin).status_code == 200
    assert client.get("/api/stats", headers=tg_headers).status_code == 403
    assert client.post("/api/services", headers=tg_headers, json={"title": "x"}).status_code == 403
