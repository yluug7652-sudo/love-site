LOVE CARDS v2.2 — Netlify + Vercel

Этот архив рассчитан на один GitHub-репозиторий, который одновременно подключён к Netlify и Vercel.
Обе публикации используют одни и те же Netlify Blobs stores (cards и voices), поэтому короткие ссылки, фотографии и голосовые сообщения общие для обоих адресов.

ЧТО ДОБАВЛЕНО
- api/cards.js — API коротких ссылок для Vercel.
- api/voice.js и api/media.js — API голосовых сообщений и фотографий для Vercel.
- lib/blob-store.js — общий доступ к Netlify Blobs: автоматическая авторизация на Netlify и защищённые переменные на Vercel.
- Netlify Functions в netlify/functions оставлены без изменений.
- Старые ссылки #g-... продолжают открываться; новые короткие ссылки #c-... создаются через /api/cards.

НАСТРОЙКА NETLIFY
1. Оставь существующий сайт Netlify и его хранилище Blobs.
2. В Netlify Functions хранилище cards и voices создаётся/используется автоматически.
3. Не удаляй Netlify site и его Blobs stores — там лежат данные открыток, фото и аудио.

НАСТРОЙКА VERCEL (ОБЯЗАТЕЛЬНО)
1. Открой проект Vercel, который подключён к этому же GitHub-репозиторию.
2. Создай/используй переменную NETLIFY_SITE_ID — это Project ID сайта в Netlify: Project configuration → General → Project information.
3. Создай Netlify Personal Access Token с доступом к Blobs этого сайта и добавь в Vercel переменную NETLIFY_BLOBS_TOKEN.
4. Добавь обе переменные для Production и Preview (если хочешь тестировать Preview).
5. Сохрани переменные и сделай Redeploy в Vercel.

ВАЖНО О БЕЗОПАСНОСТИ
- NETLIFY_BLOBS_TOKEN — секрет. Не вставляй его в index.html, GitHub, README, сообщения или публичные переменные с префиксом NEXT_PUBLIC/VITE_PUBLIC.
- Добавляй токен только в Vercel → Settings → Environment Variables.
- Не присылай токен в чат.

ПРОВЕРКА
1. Открой сайт на Netlify и создай открытку. Должна появиться ссылка #c-<9 символов>.
2. Открой эту ссылку на Vercel-домене — открытка должна загрузиться.
3. Создай открытку на Vercel и открой её на Netlify.
4. Повтори проверку для фото и голосового сообщения.

ОГРАНИЧЕНИЯ
- Если Netlify Blobs недоступен или Vercel env vars не заданы, создание короткой ссылки не пройдёт; фронтенд оставит длинную резервную ссылку.
- Общие данные хранятся в Netlify Blobs, а не отдельно в Vercel. Это сделано намеренно, чтобы обе публикации видели один и тот же набор открыток.


Дополнительные функции v2.2 описаны в README-FEATURES-2.2.txt.
