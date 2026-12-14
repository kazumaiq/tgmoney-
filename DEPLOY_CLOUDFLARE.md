# Деплой CYBER SYNDICATE на Cloudflare (бесплатный тариф)

## Что и где будет работать

| Часть | Где | Стоимость |
|---|---|---|
| Фронтенд (React Mini App) | **Cloudflare Pages** | $0 |
| HTTPS-домен для API и вебхука бота | **Cloudflare Tunnel** (Zero Trust Free) | $0 |
| API (Fastify) + бот (grammy) + PostgreSQL + Redis | Docker на **любой своей машине**: домашний ПК, старый ноутбук, Raspberry Pi, бесплатная VM (Oracle Cloud Always Free, Google Cloud e2-micro) | $0 |

> [!IMPORTANT]
> **Почему бэкенд не на Cloudflare Workers.** Workers — это не Node.js-сервер: там нет постоянного процесса и TCP-подключений к PostgreSQL/Redis, а бесплатный лимит CPU — 10 мс на запрос. Fastify + Prisma + ioredis + бот на long-polling там не запустятся без полного переписывания на D1/KV/Durable Objects. Поэтому Cloudflare даёт хостинг фронтенда, HTTPS, домен и защиту, а сам бэкенд работает в Docker и выходит в интернет через туннель. Ни белый IP, ни открытые порты, ни свой SSL-сертификат не нужны.

Схема:

```
Telegram ──HTTPS──► app.<домен> (Cloudflare Pages: статика React)
     │                    │ fetch /api/*
     │                    ▼
     └─webhook──► api.<домен> ──Cloudflare Tunnel──► cloudflared ──► api:3001 ──► postgres / redis
```

---

## Шаг 0. Что понадобится

1. Аккаунт Cloudflare (бесплатный).
2. **Домен, добавленный в Cloudflare.** Для именованного туннеля со стабильным адресом он обязателен. Подойдёт любой дешёвый домен: перенесите его NS-записи на Cloudflare (Dashboard → *Add a site* → тариф **Free**).
   - Без домена фронтенд всё равно будет на `*.pages.dev`, но API придётся запускать через быстрый туннель `trycloudflare.com`. Его адрес меняется при каждом перезапуске, поэтому этот вариант подходит только для теста (см. [Приложение А](#приложение-а-быстрый-тест-без-домена)).
3. Машина с Docker, которая работает 24/7 (Linux, macOS или Windows + WSL2), минимум 1 ГБ RAM.
4. Бот, созданный в `@BotFather`, и его `BOT_TOKEN` (см. README, раздел 1).

---

## Шаг 1. Создать туннель Cloudflare для API

1. Откройте **Cloudflare Dashboard → Zero Trust** (при первом входе выберите план **Free**; карта может потребоваться, но списаний не будет).
2. **Networks → Tunnels → Create a tunnel** → тип **Cloudflared** → имя, например `cyber-syndicate`.
3. На экране установки выберите **Docker** и скопируйте токен — длинную строку после `--token`. Это `CLOUDFLARE_TUNNEL_TOKEN`.
4. Вкладка **Public Hostname → Add a public hostname**:
   - **Subdomain:** `api`  **Domain:** `ваш-домен.com`
   - **Service:** `HTTP`  **URL:** `api:3001`

   (`api` — имя сервиса в `docker-compose.yml`; cloudflared работает в той же Docker-сети.)
5. Сохраните. DNS-запись `api.ваш-домен.com` Cloudflare создаст сам.

---

## Шаг 2. Запустить бэкенд в Docker

На сервере или ПК:

```bash
git clone https://github.com/kazumaiq/tgmoney-.git cyber-syndicate
cd cyber-syndicate
cp .env.example .env
```

Отредактируйте `.env`:

```dotenv
NODE_ENV=production
DEV_MOCK_AUTH=false
PORT=3001

BOT_TOKEN=1234567890:ВАШ_РЕАЛЬНЫЙ_ТОКЕН
BOT_USERNAME=ИмяВашегоБота        # без @
APP_NAME=play                     # short name из /newapp в BotFather

# URL фронтенда на Cloudflare Pages (шаг 3)
WEBAPP_URL=https://app.ваш-домен.com

# Бот принимает обновления через вебхук на туннель
BOT_MODE=webhook
WEBHOOK_URL=https://api.ваш-домен.com/api/telegram/webhook
WEBHOOK_SECRET=придумайте_длинную_случайную_строку   # openssl rand -hex 32

# Публичный адрес API — нужен для картинок Stories
PUBLIC_API_URL=https://api.ваш-домен.com

# Пароль Postgres (используется docker-compose)
POSTGRES_PASSWORD=сложный_пароль

# Токен туннеля из шага 1
CLOUDFLARE_TUNNEL_TOKEN=eyJhIjoi...
```

> `DATABASE_URL` и `REDIS_URL` в `.env` можно не менять: для контейнера `api` они переопределяются в `docker-compose.yml` (хосты `postgres` и `redis`).

Запуск всего стека (Postgres + Redis + API + туннель):

```bash
docker compose --profile prod up -d --build
```

При старте контейнер `api` сам выполнит `prisma db push`, загрузит 20 карт и 15 боссов (seed идемпотентный) и зарегистрирует вебхук в Telegram с секретным токеном.

Проверка:

```bash
curl https://api.ваш-домен.com/api/health
# {"status":"ok","service":"cyber-syndicate-api","env":"production","devMockAuth":false,...}

docker compose logs -f api        # должно быть: [Bot] Webhook configured: https://api.../api/telegram/webhook
```

---

## Шаг 3. Задеплоить фронтенд на Cloudflare Pages

1. **Dashboard → Workers & Pages → Create → Pages → Connect to Git** → выберите репозиторий `kazumaiq/tgmoney-`.
2. Настройки сборки:

   | Поле | Значение |
   |---|---|
   | Framework preset | `Vite` (или None) |
   | **Root directory** | `client` |
   | **Build command** | `npm install && npm run build` |
   | **Build output directory** | `dist` |

3. **Environment variables (Production):**

   | Переменная | Значение |
   |---|---|
   | `NODE_VERSION` | `20` |
   | `VITE_API_URL` | `https://api.ваш-домен.com` |
   | `VITE_DEV_MOCK_AUTH` | `false` |
   | `VITE_BOT_USERNAME` | `ИмяВашегоБота` |
   | `VITE_APP_NAME` | `play` |
   | `VITE_ADSGRAM_BLOCK_ID` | ID блока из кабинета AdsGram (например `1234` или `int-1234`) |

4. **Save and Deploy.** Сайт появится на `https://<проект>.pages.dev`.
5. Свой поддомен: **проект → Custom domains → Set up a custom domain** → `app.ваш-домен.com`.

После этого каждый `git push` в `main` будет пересобирать фронтенд автоматически.

> Если вы сменили `VITE_*` переменные — сделайте **Retry deployment**: Vite встраивает их в бандл на этапе сборки.

---

## Шаг 4. Привязать Mini App в @BotFather

1. `/mybots` → бот → **Bot Settings → Configure Mini App → Edit Mini App URL** → `https://app.ваш-домен.com`.
2. Если Mini App ещё не создан: `/newapp` → выберите бота → URL `https://app.ваш-домен.com` → short name = значение `APP_NAME` (например `play`).
   Тогда заработают диплинки рейдов: `https://t.me/<BOT_USERNAME>/play?startapp=raid_XXXXXXXX`.
3. **Bot Settings → Menu Button** → URL `https://app.ваш-домен.com`, текст `⚡ Играть`.
4. **Bot Settings → Inline Mode → Turn on** — для карточек вызова через `@бот` в любом чате.
5. Telegram Stars дополнительно настраивать не нужно (`currency: XTR`, `provider_token: ""`).

---

## Шаг 5. AdsGram

1. Зарегистрируйтесь на [partner.adsgram.ai](https://partner.adsgram.ai), добавьте платформу и укажите URL Mini App `https://app.ваш-домен.com`.
2. Создайте блок **Rewarded video** и скопируйте `blockId` в переменную `VITE_ADSGRAM_BLOCK_ID` на Pages → Retry deployment.
3. Награду (+30 энергии, максимум 5 раз в сутки) начисляет сервер через `POST /api/ads/reward`.

---

## Шаг 6. Проверка в Telegram

1. Откройте бота → `/start` → кнопка **⚡ ВОЙТИ В CYBER SYNDICATE**.
2. Начните рейд → «Пригласить в чат» → откройте ссылку со второго аккаунта: должен появиться «Удар союзника», а первому аккаунту — прийти сообщение от бота.
3. Магазин → любой товар → откроется оплата Telegram Stars.
4. Победите босса → «Поделиться в Stories»: картинка загрузится на `api.ваш-домен.com/api/stories/<id>.png` и откроется редактор Stories.

---

## Обслуживание

```bash
# Обновить бэкенд после git push
git pull && docker compose --profile prod up -d --build api

# Логи
docker compose logs -f api cloudflared

# Бэкап базы
docker compose exec -T postgres pg_dump -U cyber cyber_syndicate > backup_$(date +%F).sql

# Восстановление
docker compose exec -T postgres psql -U cyber cyber_syndicate < backup.sql
```

Еженедельный сброс рейтинга кланов (cron на хосте, понедельник 00:00):

```bash
0 0 * * 1 cd /path/to/cyber-syndicate && docker compose exec -T postgres psql -U cyber cyber_syndicate -c 'UPDATE "Clan" SET "totalWeeklyDamage" = 0;' && docker compose exec -T redis redis-cli DEL leaderboard:clans leaderboard:clans:top10
```

### Безопасность (рекомендуется)

- Порты Postgres, Redis и API в `docker-compose.yml` привязаны к `127.0.0.1` — снаружи доступен только туннель.
- В Cloudflare → **Security → WAF → Rate limiting rules** (на Free доступно 1 правило): например, лимит 60 запросов за 10 секунд на `api.ваш-домен.com/api/*`.
- `DEV_MOCK_AUTH` в production игнорируется (работает только при `NODE_ENV=development`), но всё равно держите его `false`.

### Частые проблемы

| Симптом | Причина / решение |
|---|---|
| В Mini App «Authorization required» | Открыли сайт в обычном браузере, а не в Telegram. В production так и должно быть. |
| «Invalid or expired Telegram initData» | `BOT_TOKEN` на сервере не совпадает с ботом, через которого открыт Mini App. |
| `Failed to fetch` во фронтенде | На Pages неверный `VITE_API_URL` или туннель не запущен (`docker compose logs cloudflared`). |
| Бот не отвечает на `/start` | Проверьте `docker compose logs api` и `https://api.telegram.org/bot<TOKEN>/getWebhookInfo`. |
| Stories не открываются | Не задан `PUBLIC_API_URL`, или старая версия Telegram (shareToStory доступен с Bot API 7.8). |

---

## Приложение А. Быстрый тест без домена

Без своего домена можно проверить всё через временный туннель:

```bash
# в .env: BOT_MODE=polling (вебхук на меняющийся адрес не нужен), остальное как в шаге 2
docker compose up -d postgres redis
docker compose --profile prod up -d --build api
docker run --rm --network host cloudflare/cloudflared:latest tunnel --url http://localhost:3001
# в выводе появится https://xxxx-xxxx.trycloudflare.com
```

Укажите этот адрес в `PUBLIC_API_URL` (`.env`, затем `docker compose --profile prod up -d api`) и в `VITE_API_URL` на Pages (Retry deployment). Фронтенд — на `https://<проект>.pages.dev`, этот же URL пропишите в BotFather. После перезапуска `cloudflared` адрес изменится, поэтому для постоянной работы нужен именованный туннель с доменом.

## Приложение Б. Полностью облачный вариант без своей машины

Если держать машину включённой 24/7 неудобно, можно заменить отдельные части на бесплатные managed-сервисы. Код менять не нужно, достаточно переменных окружения:

- PostgreSQL → **Neon** или **Supabase** (free): `DATABASE_URL=postgresql://...?sslmode=require`
- Redis → **Upstash** (free): `REDIS_URL=rediss://default:<pass>@<host>:6379`
- Node-процесс API → бесплатная VM (Oracle Cloud Always Free / Google Cloud e2-micro) с тем же `docker compose --profile prod up -d --build api cloudflared`.

Cloudflare (Pages + Tunnel) при этом остаётся без изменений.
