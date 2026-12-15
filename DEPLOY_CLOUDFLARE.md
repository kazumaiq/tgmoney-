# CYBER SYNDICATE на Cloudflare Free

Cloudflare Pages отдаёт собранный React-клиент. Cloudflare Tunnel связывает публичный HTTPS-адрес с Fastify. Бот, API, PostgreSQL и Redis работают в Docker на вашем ПК или сервере. Для постоянной игры эта машина должна оставаться включённой, с доступом в интернет. В Windows установите Docker Desktop с Linux-контейнерами и отключите сон при работе от сети.

Без своей DNS-зоны можно протестировать игру через временный адрес. Для постоянного варианта нужен домен в Cloudflare. Домен и аренда сервера могут стоить денег. Порты роутера открывать не требуется.

## 1. Подготовьте проект

В терминале на машине с Docker выполните команды. В Windows можно использовать Git Bash.

```bash
git clone https://github.com/kazumaiq/tgmoney-.git
cd tgmoney-
cp .env.example .env
docker compose version
```

Через [@BotFather](https://t.me/BotFather) создайте бота командой /newbot. Сохраните токен в .env. Включите inline через /setinline. Выберите короткое имя Mini App, например play.

## 2. Создайте Pages

Откройте [панель Cloudflare](https://dash.cloudflare.com/), Workers & Pages, создание приложения, Pages, подключение Git. Разрешите доступ к kazumaiq/tgmoney- и выберите этот репозиторий. Если проект получает другой адрес, скопируйте фактический URL из панели.

| Настройка | Значение |
| --- | --- |
| Production branch | main |
| Root directory | корень репозитория, оставить пустым |
| Framework preset | None |
| Build command | npm ci --workspace=client --include=dev && npm run build --workspace=client |
| Build output directory | client/dist |
| NODE_VERSION | 22 |
| SKIP_DEPENDENCY_INSTALL | true |
| VITE_API_URL | https://api.example.com |
| VITE_BOT_USERNAME | имя бота без @ |
| VITE_APP_NAME | play |
| VITE_DEV_MOCK_AUTH | false |
| VITE_ADSGRAM_BLOCK_ID | идентификатор Rewarded из AdsGram, можно добавить позже |

Замените example.com своим доменом. Для временного запуска можно пока оставить VITE_API_URL пустым. После каждой правки VITE_* повторите сборку в Deployments. Не добавляйте токены, секреты или пароль базы в Pages. Все VITE_* видны пользователям.

## 3. Настройте сервер

Для постоянного адреса откройте в Cloudflare раздел Networking / Tunnels или Zero Trust / Networks / Connectors. Создайте Cloudflared Tunnel, выберите Docker и скопируйте только токен из команды установки. В опубликованных приложениях (Published application routes) добавьте hostname api.example.com, тип HTTP, сервис api:3001. Имя api соответствует контейнеру в общей сети Compose. Не ставьте интерактивную авторизацию Access перед этим адресом.

В .env замените значения. WEBAPP_URL должен точно совпадать с адресом Pages, без пути и последнего слеша. Сгенерируйте три разных значения командой openssl rand -hex 32 для пароля БД и двух секретов. Пароль задайте до первого создания тома БД.

```dotenv
NODE_ENV=production
DEV_MOCK_AUTH=false
VITE_DEV_MOCK_AUTH=false
BOT_TOKEN=токен_из_BotFather
BOT_USERNAME=имя_бота_без_собаки
APP_NAME=play
BOT_MODE=webhook
WEBAPP_URL=https://your-game.pages.dev
PUBLIC_API_URL=https://api.example.com
WEBHOOK_URL=https://api.example.com/telegram/webhook
WEBHOOK_SECRET=первый_секрет
ADSGRAM_SECRET=второй_секрет
POSTGRES_PASSWORD=случайный_пароль_hex
CLOUDFLARE_TUNNEL_TOKEN=токен_туннеля
```

Compose подставляет DATABASE_URL и REDIS_URL для контейнера API. При прямом запуске Node.js с хоста синхронизируйте пароль в DATABASE_URL вручную. Для базы предыдущей версии без миграций сначала смотрите раздел 6 README.

```bash
docker compose --profile prod up -d --build
docker compose --profile prod ps
docker compose --profile prod logs --tail=80 api cloudflared
curl https://api.example.com/health
```

При первом запуске API применяет миграции и заполняет справочники. Проверьте status=ok, env=production, devMockAuth=false. Обычный GET /api/profile без Telegram должен вернуть 401. Для polling выставьте BOT_MODE=polling и перезапустите api. Одновременно запускайте один процесс polling.

## Вариант без домена для теста

Установите [cloudflared](https://developers.cloudflare.com/tunnel/downloads/). Задайте BOT_MODE=polling. В .env оставьте PUBLIC_API_URL и CLOUDFLARE_TUNNEL_TOKEN пустыми. Запустите только API с зависимостями, а затем временный туннель на хосте.

```bash
docker compose --profile prod up -d --build api
cloudflared tunnel --url http://127.0.0.1:3001
```

Оставьте терминал открытым. Скопируйте выданный адрес https://...trycloudflare.com в PUBLIC_API_URL локального .env и VITE_API_URL на Pages. В другом терминале выполните docker compose --profile prod up -d api и повторите деплой Pages. Проверьте /health. После перезапуска временного туннеля обновите оба URL и адрес AdsGram. Этот вариант предназначен для тестов.

## 4. Подключите игру и монетизацию

1. В BotFather отправьте /newapp, выберите бота, заполните описание и укажите HTTPS-адрес Pages. Short name должен совпадать с APP_NAME и VITE_APP_NAME. Для существующего приложения используйте /myapps. Через /setmenubutton назначьте тот же URL.
2. Откройте https://t.me/USERNAME/play в Telegram. Проверьте /start, запуск рейда и переход друга по приглашению. Новый союзник и создатель получают по 500 CR и 20 энергии. Бесплатный удар должен сработать один раз.
3. Для Stories укажите доступный извне PUBLIC_API_URL. Проверьте, что GET /media/stories/UUID.png доступен Telegram без авторизации после создания изображения. Ссылка живёт до 24 часов. Авторизованный клиент отправляет изображение на POST /api/stories.
4. В [AdsGram](https://partner.adsgram.ai/) создайте блок Rewarded, добавьте его ID на Pages и настройте Reward URL вида `https://api.example.com/adsgram/reward?key=SECRET&userid=[userId]`. Подставьте ADSGRAM_SECRET вместо SECRET, оставьте [userId] буквально. Не публикуйте URL с секретом и исключите его из логов прокси. Без подтверждения сервера награда в production не выдаётся. Лимит составляет пять просмотров в сутки.
5. Stars используют XTR и пустой provider_token. Проверьте на тестовом боте открытие инвойса, отмену, выдачу товара и получение сообщения от бота. Не используйте DEV_MOCK_AUTH для публичных тестов. В боевой среде подтверждение покупки списывает настоящие Stars.

## Обновление

После git pull выполните docker compose --profile prod up -d --build. При временном туннеле добавьте api в конец команды. Pages при подключённом Git автоматически пересобирает main. Перед миграциями сохраняйте резервную копию БД. Команда docker compose down -v удаляет данные.

Если клиент показывает ошибку подключения, сопоставьте VITE_API_URL с адресом туннеля, WEBAPP_URL с текущим origin Pages и проверьте /health. При 401 заново откройте Mini App в Telegram. Подпись действительна 24 часа. Если бот не отвечает, проверьте BOT_MODE, токен, WEBHOOK_SECRET, URL и логи api.

[Cloudflare Pages](https://developers.cloudflare.com/pages/configuration/build-configuration/) · [Tunnel](https://developers.cloudflare.com/tunnel/get-started/) · [Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) · [Telegram Mini Apps](https://core.telegram.org/bots/webapps) · [Stars](https://core.telegram.org/bots/payments-stars)
