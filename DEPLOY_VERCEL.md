# Запуск на Vercel

[Импортировать репозиторий](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fkazumaiq%2Ftgmoney-)

Если проект уже подключён, открой его в Vercel и используй существующий Production-домен. При первом импорте выбери репозиторий kazumaiq/tgmoney-, ветку main, корень ./ и Framework Preset Other. Оставь команды сборки из vercel.json и нажми Deploy. Vercel выдаст HTTPS-адрес. Собственный домен, Docker и постоянно включённый компьютер не нужны.

## Что открывается по ссылке

В обычном браузере можно пройти 15 тренировочных боёв. Последний открытый уровень хранится в браузере. Тренировка изолирована от экономики и учётных записей Telegram. Без настройки сервера Mini App тоже запускает тренировку. На /health в этом режиме приходит {"status":"practice"}.

## Подключение Telegram

1. Создай отдельного бота в [BotFather](https://t.me/BotFather) через /newbot. В /newapp укажи Production URL и короткое имя play. Назначь тот же адрес через /setmenubutton. Для inline включи /setinline. Для существующего бота проверь, что он не обслуживает другой проект. Игра зарегистрирует собственный webhook.
2. В Vercel открой Storage и подключи отдельную PostgreSQL, например Neon. При подключении выбери проект игры. Для существующей БД проверь миграции по README. Не подключай базы других проектов.
3. В Settings → Environment Variables задай переменные для Production. Не помещай токен и строки подключения в Git или переменные VITE_*.

| Переменная | Значение |
|---|---|
| DATABASE_URL | Строка PostgreSQL из подключённой базы, желательно pooled с SSL |
| BOT_TOKEN | Токен из BotFather |
| BOT_USERNAME | Имя бота без @ |
| APP_NAME | Необязательно, по умолчанию play |
| DIRECT_URL | Прямое подключение к той же БД для миграций, если используется пулер |
| WEBAPP_URL | Необязательно, полный https:// адрес без последнего слеша, если используешь свой домен |
| REDIS_URL | Необязательный кеш. Без него рейтинг и Stories работают через PostgreSQL |

4. Выполни Deployments → Redeploy для main. Сборка production применит миграции и заполнит 20 карт и 15 боссов. Проверь /health, ожидается status=ok. На Vercel оставь включёнными системные переменные окружения. Не задавай VITE_API_URL, DEV_MOCK_AUTH, BOT_MODE или WEBHOOK_URL.
5. Первый раз войди **через кнопку меню в Telegram** или по ссылке https://t.me/USERNAME/play. Первый подписанный вход подключит webhook по адресу /telegram/webhook. После этого проверь /start и приглашение друга. Для Telegram нужен доступный без входа в Vercel Production URL. Не используй адрес защищённого Preview.

Для коммерческого использования выбери подходящий [тариф Vercel](https://vercel.com/legal/terms). Hobby рассчитан на личное или некоммерческое использование. Для AdsGram добавь VITE_ADSGRAM_BLOCK_ID и ADSGRAM_SECRET, задай Reward URL по инструкции в DEPLOY_CLOUDFLARE.md с доменом Vercel и повтори деплой. В тренировке нет покупок и рекламы.
