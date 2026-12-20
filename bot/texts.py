"""Шаблоны сообщений. shared/bot-texts.json (плоский {ключ: шаблон}) перекрывает запасные тексты."""
import json
import logging
from pathlib import Path

log = logging.getLogger("ritm.bot.texts")

FALLBACK = {
    "start_greeting": "Привет, {name}! Это «Кедр и Сталь» — барбершоп. Записывайтесь и заказывайте уход за бородой прямо здесь.",
    "open_button": "Открыть запись",
    "start_no_webapp": "Мини-приложение пока не подключено (WEBAPP_URL не задан).",
    "booking_created_client": "Заявка принята: {date} в {time}, мастер {master}.\n{services}\nСумма: {price} ₽. Мы подтвердим запись.",
    "booking_confirmed_client": "Запись подтверждена: {date} в {time}, мастер {master}. Ждём вас!",
    "booking_cancelled_client": "Запись на {date} в {time} отменена. Можно записаться на другое время.",
    "booking_done_client": "Спасибо, что были у нас! Будем рады видеть снова.",
    "booking_no_show_client": "Мы не дождались вас на записи {date} в {time}. Запишитесь на новое время, когда будет удобно.",
    "booking_updated_client": "Запись изменена: {date} в {time}, мастер {master}.",
    "booking_reminder_client": "Напоминаем: сегодня в {time} вас ждёт {master} — {services}.",
    "booking_new_owner": "Новая запись\n{client} ({phone})\n{date} в {time}, мастер {master}\n{services}\n{price} ₽",
    "order_new_owner": "Новый заказ {id}\n{client} ({phone})\n{items}\nИтого: {total} ₽",
    "order_paid_client": "Заказ {id} принят и оплачен. Сообщим, когда он будет готов.",
    "order_ready_client": "Заказ {id} готов к выдаче. Ждём вас в барбершопе!",
    "order_cancelled_client": "Заказ {id} отменён.",
    "btn_confirm": "Подтвердить",
    "btn_cancel": "Отменить",
    "btn_ready": "Готов к выдаче",
    "owner_done_confirmed": "Подтверждено",
    "owner_done_cancelled": "Отменено",
    "owner_done_ready": "Отмечен готовым",
    "today_header": "Записи на сегодня ({date}):",
    "today_empty": "На сегодня записей нет.",
    "today_line": "{time} — {client}, {services} ({master}) [{status}]",
    "no_access": "Команда доступна только владельцу.",
    "server_error": "Сервер недоступен, попробуйте позже.",
    "broadcast_prefix": "",
}


class _Safe(dict):
    def __missing__(self, key):
        return ""


class Texts:
    def __init__(self, shared_dir: Path | None = None):
        self.data = dict(FALLBACK)
        if shared_dir and (shared_dir / "bot-texts.json").is_file():
            try:
                loaded = json.loads((shared_dir / "bot-texts.json").read_text(encoding="utf-8"))
                self.data.update({k: v for k, v in loaded.items() if isinstance(v, str)})
            except Exception as exc:  # noqa: BLE001
                log.warning("bot-texts.json не прочитан: %s", exc)

    def __call__(self, key: str, **vars) -> str:
        return self.data.get(key, key).format_map(_Safe(vars))
