# CYBER SYNDICATE — Telegram Mini App + Bot (Карточная RPG)

Полноценный MVP кооперативной карточной RPG в сеттинге киберпанка/хакерских синдикатов для Telegram Mini Apps с монетизацией через **Telegram Stars (`XTR`)**, рекламой **AdsGram**, виральными рейдами по диплинкам, кланами и генератором карточек для **Telegram Stories**.

## Архитектура монорепозитория

- `/server` — Node.js 20+, TypeScript, Fastify, `grammy` (Telegram Bot API), Prisma ORM, PostgreSQL 16, `ioredis` (кэш рейдов, таймеры, лидерборды).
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
  - `WebApp.shareToStory(mediaUrl)` принимает только публичный HTTPS URL изображения (data URL не подходят). Поэтому клиент рисует карточку 1080×1920 на `<canvas>`, загружает PNG на `POST /api/stories`, а Telegram скачивает её по `GET /api/stories/<id>.png` (хранится 24 часа в Redis).
  - В продакшене укажите `PUBLIC_API_URL=https://api.yourdomain.com` (HTTPS) и `WEBAPP_URL`, совпадающий с URL Mini App в `@BotFather`.
  - Вне Telegram кнопка «Поделиться в Stories» просто скачивает PNG-карточку.

### 3. Настройка Webhook или Polling

- **Локальная разработка (`polling`)**:
  - Установите `BOT_MODE=polling` и реальный `BOT_TOKEN` в `.env`. Бот запустится в режиме long-polling автоматически вместе с сервером.
  - Если у вас пока нет токена бота и вы хотите протестировать UI и API локально в браузере, установите `BOT_MODE=disabled` и `DEV_MOCK_AUTH=true`.
- **Продакшен (`webhook`)**:
  - Установите `NODE_ENV=production`, `DEV_MOCK_AUTH=false`, `BOT_MODE=webhook`, `WEBHOOK_URL=https://api.yourdomain.com/api/telegram/webhook`.
  - При старте сервер автоматически зарегистрирует webhook в Telegram (`POST /api/telegram/webhook`).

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
   npm run db:push
   npm run db:seed
   ```
5. Запустите backend и frontend в двух терминалах:
   ```bash
   npm run dev:server
   ```
   ```bash
   npm run dev:client
   ```
6. Откройте `http://localhost:5173` в браузере. При `DEV_MOCK_AUTH=true` и `NODE_ENV=development` автоматически активируется тестовый профиль `cyber_dev` (`telegramId: 1000001`).

### 5. Проверка типов и production-сборка

```bash
npm run typecheck
npm run build
```
