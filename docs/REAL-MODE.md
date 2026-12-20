# Реальный режим: сервер + бот

Демо на GitHub Pages работает без сервера (данные в браузере). Реальный режим подключает настоящий Telegram: Mini App и CRM ходят в `server/`, а `bot/` слушает события сервера и пишет людям.

## Запуск за 3 команды

```bash
cp .env.example .env        # 1. впишите BOT_TOKEN, ADMIN_IDS, ADMIN_TOKEN, WEBAPP_URL
docker compose up -d --build  # 2. сервер на :8000 + бот
curl localhost:8000/api/health  # 3. {"ok":true}
```

Без Docker:

```bash
cd server && python -m venv .venv && .venv/bin/pip install -r requirements.txt   # Windows: .venv\Scripts\
.venv/bin/uvicorn app.main:app --port 8000          # сервер (читает ../.env)
cd .. && pip install -r bot/requirements.txt && SERVER_URL=http://localhost:8000 python -m bot.main
```

При первом запуске БД заполняется из `shared/seed.json`, а если файла нет — из `server/seed_fallback.py`. Тексты бота берутся из `shared/bot-texts.json` (плоский объект `{ключ: шаблон}`, ключи см. в `bot/texts.py`), иначе используются запасные.

Сервер должен быть доступен по HTTPS (Mini App не откроется с http). Для разработки подойдёт `cloudflared tunnel --url http://localhost:8000`; полученный адрес пропишите в `PUBLIC_API_URL`.

## Как получить BOT_TOKEN

1. Откройте в Telegram [@BotFather](https://t.me/BotFather), отправьте `/newbot`.
2. Задайте имя и username (должен заканчиваться на `bot`).
3. BotFather пришлёт токен вида `123456:ABC-DEF…` — это `BOT_TOKEN`. Никому его не показывайте и не коммитьте `.env`.
4. Свой Telegram ID для `ADMIN_IDS` можно узнать у [@userinfobot](https://t.me/userinfobot).

## Как указать адрес Mini App

1. Опубликуйте `app/` (например, `https://<user>.github.io/ritm/app/`) и впишите адрес в `WEBAPP_URL`: бот покажет кнопку «Открыть запись» в `/start`.
2. Чтобы Mini App открывался и из меню чата: @BotFather → `/mybots` → ваш бот → **Bot Settings → Menu Button → Configure menu button** → отправьте тот же URL и название кнопки.
3. Отдельная ссылка-приложение: `/newapp` в @BotFather → выберите бота → укажите URL.
4. Mini App и CRM подключаются к серверу через `?api=<PUBLIC_API_URL>` (или `config.js`). CRM авторизуется как `Bearer ADMIN_TOKEN`, Mini App отправляет заголовок `X-Telegram-Init-Data` — сервер проверяет его подпись по `BOT_TOKEN`.

## API кратко

| Что | Как |
|---|---|
| Авторизация CRM / бота | `Authorization: Bearer ADMIN_TOKEN` (заголовок `X-Source: crm\|bot` — источник события) |
| Авторизация Mini App | `X-Telegram-Init-Data: <initData>`, действует 24 ч |
| REST | `/api/{masters,services,products,clients,bookings,orders,broadcasts,botmessages}`, `GET /api/slots?date&serviceIds[&masterId]`, `GET /api/stats?from&to`, `GET /api/me`, `GET /api/health` |
| WebSocket | `/ws?token=ADMIN_TOKEN` или `/ws?initData=…` (Mini App видит только события своего клиента) |
| События | `{type, payload, ts, source}`: `booking.created\|updated`, `order.created\|updated`, `client.updated`, `broadcast.sent`, `bot.message`. В `*.updated` у записи и заказа в payload есть `prevStatus` |

Рассылка: `POST /api/broadcasts {segment: all|lapsed|bonus|tag:<имя>, text}`; бот доставляет её клиентам. Сообщение из CRM клиенту: `POST /api/botmessages {to:"client", clientId, text}` с `X-Source: crm`, бот отправит его в Telegram.

## Тесты

```bash
cd server && python -m venv .venv && .venv/bin/pip install -r requirements-dev.txt aiogram
.venv/bin/python -m pytest tests          # сервер: слоты, initData, события
.venv/bin/python -m pytest ../bot/tests   # бот: хэндлеры и уведомления без сети
```
Наборы запускаются раздельно.
