"""Шаблоны сообщений. Берутся из shared/bot-texts.json (плоский {ключ: шаблон}), иначе — запасные."""
import json
import logging

from ..config import get_settings

log = logging.getLogger("ritm.texts")

FALLBACK = {
    "booking_reminder_client": "Напоминаем: сегодня в {time} вас ждёт {master} — {services}. Адрес: «Кедр и Сталь».",
}


class _Safe(dict):
    def __missing__(self, key):
        return ""


def render(key: str, **vars) -> str:
    templates = dict(FALLBACK)
    path = get_settings().shared_dir / "bot-texts.json"
    if path.is_file():
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            templates.update({k: v for k, v in data.items() if isinstance(v, str)})
        except Exception as exc:  # noqa: BLE001
            log.warning("bot-texts.json не прочитан: %s", exc)
    return templates.get(key, "").format_map(_Safe(vars))
