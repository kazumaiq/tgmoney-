# CYBER SYNDICATE — Telegram Mini App + Bot (Карточная RPG)

[Запуск на Vercel с одним HTTPS-адресом](./DEPLOY_VERCEL.md)

Полноценный MVP кооперативной карточной RPG в сеттинге киберпанка/хакерских синдикатов для Telegram Mini Apps с монетизацией через **Telegram Stars (`XTR`)**, рекламой **AdsGram**, виральными рейдами по диплинкам, кланами и генератором карточек для **Telegram Stories**.

<img src="./docs/raid.png" width="300" alt="Экран рейда на мобильном устройстве" />

## Архитектура монорепозитория

- `/server` — Node.js 22 LTS, TypeScript, Fastify, `grammy` (Telegram Bot API), Prisma ORM, PostgreSQL 16, `ioredis` (кэш рейдов, таймеры, лидерборды).
- `/client` — React 18+, TypeScript, Vite, Tailwind CSS, Framer Motion, Telegram WebApp SDK, AdsGram SDK, Canvas Stories Generator.
- `docker-compose.yml` — PostgreSQL 16 (`postgres:16-alpine`) + Redis 7 (`redis:7-alpine`); профиль `prod` добавляет контейнер API и Cloudflare Tunnel.

> 🚀 **Продакшен-деплой на бесплатном тарифе Cloudflare (Pages + Tunnel):** см. [DEPLOY_CLOUDFLARE.md](./DEPLOY_CLOUDFLARE.md).

---

## Пошаговая настройка и запуск

### 1. Создание бота и Mini App в `@BotFather`

1. Откройте [@BotFather](https://t.me/BotFather) в Telegram и отправьте `/newbot`.
2. Укажите имя (например, `CYBER SYNDICATE`) и `username` (например, `CyberSyndicateGameBot`). Сохраните выданный `BOT_TOKEN`.
3. Включите **Inline-режим** (для карточек вызова в рейд через `@bot_username`):
   - `/mybots` -> выберите бота -> **Bot Settings** -> **Inline Mode** -> **Turn on**.
   - При желании задайте placeholder через **Edit Inline Placeholder** (например: `Призвать в рейд...`).
4. Создайте **Mini App** для работы диплинков `https://t.me/<BOT_USERNAME>/<APP_NAME>?startapp=raid_<code>`:
   - Отправьте `/newapp` -> выберите бота -> введите название и описание -> загрузите иконку (640x360) -> укажите HTTPS-адрес фронтенда (`WEBAPP_URL`) -> введите короткое имя приложения (`APP_NAME`, например `play`).
5. Настройте кнопку меню:
   - `/mybots` -> **Bot Settings** -> **Menu Button** -> **Configure menu button** -> укажите `WEBAPP_URL` и текст `⚡ Играть`.

### 2. Настройка Telegram Stars (`XTR`) и домена для `shareToStory`

- **Telegram Stars (`XTR`)**: дополнительный платёжный провайдер не требуется (`provider_token: ""`, `currency: "XTR"`). Бот автоматически обрабатывает `pre_checkout_query` и `successful_payment`.
- **Домен для `shareToStory`**:
  - `WebApp.shareToStory(mediaUrl)` принимает только публичный HTTPS URL изображения (data URL не подходят). Поэтому клиент рисует карточку 1080×1920 на `<canvas>`, загружает PNG на `POST /api/stories`, а Telegram скачивает её по `GET /media/stories/<id>.png` (хранится 24 часа в Redis).
  - В продакшене укажите `PUBLIC_API_URL=https://api.yourdomain.com` (HTTPS) и `WEBAPP_URL`, совпадающий с URL Mini App в `@BotFather`.
  - Вне Telegram кнопка «Поделиться в Stories» просто скачивает PNG-карточку.

### 3. Настройка Webhook или Polling

- **Локальная разработка (`polling`)**:
  - Установите `BOT_MODE=polling` и реальный `BOT_TOKEN` в `.env`. Бот запустится в режиме long-polling автоматически вместе с сервером.
  - Если у вас пока нет токена бота и вы хотите протестировать UI и API локально в браузере, установите `BOT_MODE=disabled` и `DEV_MOCK_AUTH=true`.
- **Продакшен (`webhook`)**:
  - Установите `NODE_ENV=production`, `DEV_MOCK_AUTH=false`, `BOT_MODE=webhook`, `WEBHOOK_URL=https://api.yourdomain.com/telegram/webhook`.
  - Задайте WEBHOOK_SECRET через openssl rand -hex 32. При старте сервер автоматически зарегистрирует webhook в Telegram (`POST /telegram/webhook`).

### 4. Локальный запуск через `docker-compose`

1. Скопируйте файл переменных окружения и при необходимости отредактируйте значения:
   ```bash
   cp .env.example .env
   ```
2. Поднимите PostgreSQL и Redis:
   ```bash
   docker compose up -d
   ```
3. Установите зависимости монорепозитория:
   ```bash
   npm install
   ```
4. Примените схему БД (Prisma) и заполните базу (20 карт + 15 боссов):
   ```bash
   npm run db:generate
   npm run db:migrate
   npm run db:seed
   ```
5. Запустите backend и frontend в двух терминалах:
   ```bash
   npm run dev:server
   ```
   ```bash
   npm run dev:client
   ```
6. Откройте `http://127.0.0.1:5173` в браузере. При `DEV_MOCK_AUTH=true` и `NODE_ENV=development` автоматически активируется тестовый профиль `cyber_dev` (`telegramId: 1000001`).

### 5. Проверка типов и production-сборка

```bash
npm run typecheck
npm run build
```

### 6. Проверки и обновления

Для новых установок используйте Node.js 22 и npm 10+. Запускайте команды в корне. Тесты ниже создают игроков и синдикат, используйте отдельную локальную БД, запущенный API в development и BOT_MODE=disabled.

```bash
npm run build
node server/scripts/verify-auth.mjs
node server/scripts/game.mjs
node --env-file=.env server/scripts/payments.mjs
```

Тесты проверяют подпись и срок действия initData, одновременные запросы, бой с другом, выдачу трофея, прокачку, покупку всех пяти товаров и повторное получение одного платежа. В payments.mjs ответы Telegram заменены локальным обработчиком. Stars не списываются.

Если база уже создана старой командой db push, сделайте резервную копию. Сверьте структуру с server/prisma/migrations/0001_initial/migration.sql. Только для совпадающей исходной схемы без истории миграций выполните один раз перед обновлением:

```bash
node --env-file=.env node_modules/prisma/build/index.js migrate resolve --applied 0001_initial --schema server/prisma/schema.prisma
npm run db:migrate
```

Неделя рейтинга начинается в понедельник в 00:00 UTC. Лимит рекламы обновляется в полночь UTC. Урон сверх остатка HP в рейтинг не попадает. При победе награду получают создатель и участники, нанёсшие урон. Повторно проходить открытые уровни можно через маршрут рейда. Стартовый набор доступен один раз, счётчик показывает остаток первых суток игрока.

Настройка Reward URL, домена и проверка боевого запуска описаны в [DEPLOY_CLOUDFLARE.md](./DEPLOY_CLOUDFLARE.md).
