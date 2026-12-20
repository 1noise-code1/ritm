"""Слушает WS сервера и передаёт события в Notifier; переподключается при обрыве."""
import asyncio
import json
import logging

import websockets

log = logging.getLogger("ritm.bot.ws")


async def listen(url: str, on_event, stop: asyncio.Event | None = None) -> None:
    delay = 1
    while not (stop and stop.is_set()):
        try:
            async with websockets.connect(url) as ws:
                log.info("WS подключён")
                delay = 1
                async for raw in ws:
                    try:
                        await on_event(json.loads(raw))
                    except Exception:  # noqa: BLE001
                        log.exception("плохое событие")
        except asyncio.CancelledError:
            raise
        except Exception as exc:  # noqa: BLE001
            log.warning("WS недоступен (%s), повтор через %ss", exc, delay)
        await asyncio.sleep(delay)
        delay = min(delay * 2, 30)
