# LOVE CARDS 4.0 — заметки для разработки (не публикуются: папка dev в .vercelignore)

## Стек
Чистые HTML/CSS/JS без сборки. JS — ES-модули (`<script type="module" src="/assets/js/...">`).
CSP в vercel.json: `script-src 'self'` → НИКАКИХ inline-скриптов и inline-обработчиков (onclick=…). Стили inline допустимы.
В `<head>` каждой страницы (порядок важен):
```html
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<script src="/assets/js/theme-init.js"></script>
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500;1,600&display=swap">
<link rel="stylesheet" href="/assets/css/base.css">
```
Шрифты открыток/приглашений (Playfair, Caveat, Marck Script, Pacifico, Lobster, Comfortaa, Bad Script, Neucha, JetBrains Mono, Unbounded) — `loadCardFonts()` из `core/ui.js`.

## Модули ядра (assets/js/core)
- `dom.js`: `$ qs qsa el(tag, attrs, ...kids) icon(name) plural ls rand62 fmtDate debounce reduceMotion`. Пользовательский текст — только через `text`/textContent.
- `api.js`: `call(path,{method,body,key,retry})` → `{ok,status,data,error}` (error — готовый русский текст; status 0 = нет сети, 503 = хранилище недоступно); `upload(blob,type,onProgress)`; `ID_RE KEY_RE MID_RE mediaUrl(id)`.
  Ключ создателя передаётся `key:` → заголовок `x-card-key` (НЕ в URL).
- `codec.js`: `encodeArr(arr, first) decodeArr(s, first)` (1 — открытка, 2 — приглашение), `toB36/fromB36`.
- `store.js`: «Мои открытки» (localStorage `mycards`): `getMine addMine removeMine patchMine onMine`. Элемент `{id,key,name,kind,ts,inv?:true,fmt?,fav?}`.
- `qr.js`: `qrCanvas(text)` (нужен `<script src="/qrcode.js"></script>` до модулей).
- `ui.js`: `initCommon()` (тема, шапка, закрытие модалок `[data-close]`, появление `.reveal`), `toast(text,'err'?)`, `rain(n)`, `floatHearts(host)`, `openModal(dialog)`, `copyText(text)`, `shareLinks(url,text)` → массив `<a class="share-btn">`, `loadCardFonts()`.

## Иконки
`<svg class="i"><use href="/assets/img/icons.svg#i-heart"/></svg>`; в JS `icon('heart')`. Список: heart heartFill card mail letter gift timeline book image mic music palette eye link copy check x plus trash star starFill sun moon info arrowR arrowL phone desktop lock clock qr share chat flag sparkle play pause refresh users calendar shield bolt wand sticker frame type layout.

## Компоненты base.css
Кнопки `.btn .btn-primary|.btn-secondary|.btn-ghost|.btn-danger` + `.btn-sm|.btn-lg|.btn-block|.btn-icon`, `.is-loading` (спиннер). Поля `.field > label + .input|.textarea|.select`, `.hint(.err|.ok)`, `.counter`, `.row2`. Переключатель:
`<label class="switch"><input type="checkbox"><span class="track"></span>Текст</label>`. Сегменты `.segmented`. Чипы `.chips(.scroll) > .chip[aria-pressed]`. Поверхности `.surface .panel .tile(.ico)`, `.badge(.new)`. Модалки `<dialog class="modal"><div class="modal-in">…</div></dialog>` (на мобильном — шторка снизу). `.empty`, `.skeleton`, `.progress > i` (--p), `.reveal`. Типографика `.display .h1 .h2 .h3 .eyebrow .lead .muted .small`. `.container .section .section-head`.
Токены: `--accent #D92D55, --accent-2 #E94B70, --deep #8D1838, --rose-50/100/200, --grad, --surface, --line, --shadow-1/2/3, --r/--r-lg/--r-xl, --f-ui (Manrope), --f-display (Cormorant Garamond)`. Тёмная тема — `:root[data-theme=dark]`.

## Шапка и подвал (одинаковые на всех страницах)
```html
<header class="site-header"><div class="container bar">
  <a class="logo" href="/" aria-label="LOVE CARDS — на главную"><span class="heart"><svg class="i"><use href="/assets/img/icons.svg#i-heartFill"/></svg></span><span class="word">LOVE CARDS</span></a>
  <nav class="segmented" aria-label="Раздел"><a href="/#create">Открытки</a><a href="/invite" aria-current="page">Приглашения</a></nav>
  <div class="header-actions">
    <a class="btn btn-ghost btn-sm hide-m" href="/#my">Мои открытки</a>
    <a class="btn btn-ghost btn-icon" href="/#about" aria-label="О проекте"><svg class="i"><use href="/assets/img/icons.svg#i-info"/></svg></a>
    <button class="btn btn-ghost btn-icon theme-btn" type="button" data-theme-toggle aria-label="Сменить тему"><svg class="i sun"><use href="/assets/img/icons.svg#i-sun"/></svg><svg class="i moon"><use href="/assets/img/icons.svg#i-moon"/></svg></button>
  </div>
</div></header>
...
<footer class="site-footer"><div class="container">
  <span>LOVE CARDS · сделано с любовью ♥</span>
  <nav><a href="/">Открытки</a><a href="/invite">Приглашения</a><a href="/#my">Мои открытки</a><a href="/privacy">Конфиденциальность и правила</a></nav>
</div></footer>
```
На мобильном `.segmented` из шапки становится плавающей нижней навигацией (body получает `.has-bottom-nav`).
Для страниц получателя/гостя добавлять на `<body>` класс `viewer` — тогда навигацию скрывать (`body.viewer .site-header nav.segmented{display:none}`).

## API (все ответы об ошибках: `{error:'код', message:'текст'}`)
- `POST /api/cards {data, rid}` → `{id, key}`; 409 `duplicate` (повтор rid), 409 `media_missing` `{ids}` (файлы устарели — загрузить заново), 429, 503.
- `GET /api/cards?id=` → `{data}`; 404; 451 скрыто; 429 перебор; 503.
- `DELETE /api/cards?id=` + заголовок `x-card-key`.
- `POST /api/media` (тело — файл, content-type image/jpeg или audio/webm|mp4|ogg|mpeg|wav; фото ≤600 КБ, голос ≤450 КБ) → `{id}`; 413, 415.
- `GET /api/react?id=` (+`x-card-key` → `m` тексты ответов, `owner:true`) → `{o,y,r,n,m?}`; `POST /api/react {id,type:'open'|'yes'|'react'|'msg',emoji,text}`.
- `POST /api/rsvp {id,name,a:'yes'|'maybe'|'no',g,q,c,t}` → `{ok,t}` (t — токен гостя, сохранить в localStorage `rv-<id>` вместе с именем и ответом и отправлять при изменении ответа); 409 `name_taken`, 409 `full`, 410 `closed`, 403 `rsvp_off`, 451.
- `GET /api/rsvp?id=` + `x-card-key` → `{items:[{n,a,g,q,c,ts}], sum:{yes,maybe,no,people}}`.
- `POST /api/report {id,reason:'harass'|'spam'|'adult'|'private'|'other',text}`.
- `GET /api/admin?view=reports|recent|errors|lookup&id=` (Bearer ADMIN_TOKEN) → reports: `{items,pro,stats}`, item: `{id,data,n,hidden,ts,reports:[{r,t,ts}],opens,replies,guests}`; `POST /api/admin {id,action:'hide'|'unhide'|'dismiss'|'delete'}` / `{action:'clearerrors'}`. 401 неверный токен, 429 после 10 неудачных попыток/час, 503 `admin_off`.
- Id: старые `[a-f0-9]{9}`, новые `[A-Za-z0-9]{22}`. Ключи: `[a-f0-9]{24}` или `[A-Za-z0-9]{43}`.

## Локальный запуск и тесты
`npm install && npm run dev` → http://127.0.0.1:3000 (in-memory Upstash, ADMIN_TOKEN = `admin-token-for-local-tests-123`). `npm test` — тесты API.
