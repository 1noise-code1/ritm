"""Запуск: python -m bot.main (из каталога, содержащего пакет bot)."""
import asyncio
import logging

from aiogram import Bot, Dispatcher

from .api import ServerAPI
from .config import load_config
from .handlers import make_router
from .listener import listen
from .notifier import Notifier
from .texts import Texts


async def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s")
    cfg = load_config()
    if not cfg.bot_token:
        raise SystemExit("BOT_TOKEN не задан (см. .env.example)")
    if not cfg.admin_token:
        raise SystemExit("ADMIN_TOKEN не задан (см. .env.example)")
    texts = Texts(cfg.shared_dir)
    api = ServerAPI(cfg.server_url, cfg.admin_token)
    bot = Bot(cfg.bot_token)
    dp = Dispatcher()
    dp.include_router(make_router(cfg, api, texts))
    notifier = Notifier(bot, api, cfg, texts)
    ws_task = asyncio.create_task(listen(api.ws_url(), notifier.handle))
    try:
        await dp.start_polling(bot)
    finally:
        ws_task.cancel()
        await api.close()
        await bot.session.close()


if __name__ == "__main__":
    asyncio.run(main())
