"""Браузерные сквозные тесты LOVE CARDS 4.0 (Playwright, Chromium).
Запуск: npm run dev (в другом окне) и  BASE=http://127.0.0.1:3000 python3 tests/e2e.py
Скриншоты: tests/out/. Выход с кодом 1, если хоть один тест упал или в консоли были ошибки."""
import asyncio, os, sys, json, re, traceback
from playwright.async_api import async_playwright

BASE = os.environ.get('BASE', 'http://127.0.0.1:3000')
OUT = os.path.join(os.path.dirname(__file__), 'out')
FIX = os.path.dirname(__file__)
os.makedirs(OUT, exist_ok=True)
RESULTS = []
VIEWPORTS = {'iphone': dict(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True),
             'android': dict(viewport={'width': 412, 'height': 915}, device_scale_factor=2, is_mobile=True, has_touch=True),
             'desktop': dict(viewport={'width': 1440, 'height': 900})}

class Ctx:
    def __init__(self, browser, kind='desktop', name=''):
        self.browser, self.kind, self.name, self.errors = browser, kind, name, []
    async def __aenter__(self):
        self.ctx = await self.browser.new_context(**VIEWPORTS[self.kind], permissions=['clipboard-read', 'clipboard-write'])
        self.page = await self.ctx.new_page()
        self.page.on('console', lambda m: self.errors.append(m.text) if m.type == 'error' else None)
        self.page.on('pageerror', lambda e: self.errors.append('pageerror: ' + str(e)))
        return self
    async def __aexit__(self, *a):
        await self.ctx.close()

async def shot(page, name, full=False):
    await page.screenshot(path=os.path.join(OUT, name + '.png'), full_page=full)

def ok(name, cond, info=''):
    RESULTS.append((name, bool(cond), info))
    print(('PASS ' if cond else 'FAIL ') + name + (' — ' + info if info else ''))

async def next_step(p):
    await p.click('#next-btn')
    await p.wait_for_timeout(350)

async def build_card(p, fmt='card', to='Вика', note='Ты самое тёплое в моей жизни', photo=True, ask='Будешь моей?', lock='', extra=None):
    await p.goto(BASE + '/#create-' + fmt, wait_until='domcontentloaded')
    await p.wait_for_selector('#stepper button')
    await p.wait_for_timeout(400)
    if await p.is_visible('#s1h'):
        await next_step(p)
    await p.fill('#f-to', to)
    await p.fill('#f-from', 'Рома')
    await p.fill('#f-note', note)
    if ask or lock:
        await p.click('#more-opts summary')
        if ask: await p.fill('#f-ask', ask)
        if lock: await p.fill('#f-lock', lock)
    if extra: await extra(p)
    await next_step(p)  # медиа
    if photo:
        await p.set_input_files('#photo-input', os.path.join(FIX, 'fixture.jpg'))
        await p.wait_for_selector('.pslot.ok', timeout=10000)
    await next_step(p)  # оформление
    await next_step(p)  # превью
    await next_step(p)  # ссылка
    await p.click('#create-btn')
    await p.wait_for_selector('#s6-done:not([hidden])', timeout=15000)
    return await p.input_value('#link-out')

async def t_home(browser):
    for kind in ('desktop', 'iphone', 'android'):
        async with Ctx(browser, kind) as c:
            p = c.page
            r = await p.goto(BASE + '/', wait_until='networkidle')
            await p.wait_for_timeout(700)
            ok(f'[{kind}] главная загружается', r.status == 200 and await p.is_visible('.hero .display'))
            await shot(p, f'home-{kind}')
            await shot(p, f'home-{kind}-full', full=True)
            n = await p.locator('#tpl-grid .tpl').count()
            ok(f'[{kind}] галерея шаблонов', n >= 27, f'{n} шаблонов')
            await p.click('#tpl-cats .chip:has-text("Извинение")')
            ok(f'[{kind}] фильтр категорий', await p.locator('#tpl-grid .tpl').count() == 3)
            sw = await p.evaluate('document.documentElement.scrollWidth - innerWidth')
            ok(f'[{kind}] нет горизонтальной прокрутки', sw <= 1, f'лишние {sw}px')
            ok(f'[{kind}] нет ошибок в консоли', not c.errors, '; '.join(c.errors[:3]))

async def t_card_full(browser):
    async with Ctx(browser, 'desktop') as c:
        p = c.page
        await p.goto(BASE + '/#create-card', wait_until='networkidle')
        await shot(p, 'builder-1-desktop')
        await next_step(p)
        await p.fill('#f-to', 'Вика'); await p.fill('#f-from', 'Рома')
        await p.click('#phrases .chip:has-text("Ты самое лучшее")')
        await p.click('#more-opts summary'); await p.fill('#f-ask', 'Будешь моей?')
        await p.fill('#f-since', '2023-02-14')
        await shot(p, 'builder-2-desktop')
        await next_step(p)
        await p.set_input_files('#photo-input', [os.path.join(FIX, 'fixture.jpg')] * 2)
        await p.locator(".pslot.ok").nth(1).wait_for(timeout=10000)
        ok('фото: превью и загрузка двух фото', await p.locator('.pslot.ok').count() == 2)
        await p.click('#photo-row .pslot >> nth=1 >> .px')
        ok('фото: удаление отдельного фото', await p.locator('#photo-row .pslot:not(.add)').count() == 1)
        await p.click('#mus-chips .chip:has-text("Канон")')
        await p.fill('#f-ext', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ')
        ok('музыка: распознана ссылка YouTube', 'Плеер добавлен' in await p.inner_text('#ext-hint'))
        await p.fill('#f-ext', '')
        await p.click('#stk-chips .chip >> nth=0'); await p.click('#stk-chips .chip >> nth=6')
        await shot(p, 'builder-3-desktop')
        await next_step(p)
        await p.click('#bg-grid .sw-opt[data-v="blush"]'); await p.click('#fr-chips .chip[data-v="gold"]'); await p.click('#font-chips .chip[data-v="elegant"]')
        await shot(p, 'builder-4-desktop')
        await next_step(p)
        await p.wait_for_timeout(600)
        ok('предпросмотр показывает имя и вопрос', await p.locator('#pv-screen .lc-to').inner_text() == 'Вика' and await p.is_visible('#pv-screen .lc-ask'))
        await shot(p, 'builder-5-preview-desktop')
        await p.click('#pv-device button[data-d="desktop"]')
        await next_step(p)
        await p.click('#create-btn')
        await p.wait_for_selector('#s6-done:not([hidden])', timeout=15000)
        link = await p.input_value('#link-out')
        ok('1. обычная открытка: короткая ссылка с новым id', re.search(r'/#c-[A-Za-z0-9]{22}$', link), link)
        ok('14. QR-код нарисован', await p.locator('#qr-box canvas').count() == 1)
        ok('6. кнопки Telegram/WhatsApp/ВК/SMS', await p.locator('#share-grid a').count() == 4)
        await shot(p, 'builder-6-success-desktop')
        ok('конструктор без ошибок в консоли', not c.errors, '; '.join(c.errors[:3]))
        mine = await p.evaluate("JSON.parse(localStorage.getItem('mycards'))")
        key = mine[0]['key']
    # получатель на телефоне
    async with Ctx(browser, 'iphone') as r:
        q = r.page
        await q.goto(link, wait_until='networkidle'); await q.wait_for_timeout(1500)
        ok('2. получатель видит фото', await q.locator('#gift-stage .lc-gal img').count() == 1)
        ok('получатель: имя, записка', await q.locator('#gift-stage .lc-to').inner_text() == 'Вика')
        await shot(q, 'recipient-card-iphone')
        await q.click('#gift-stage .rx-emo button >> nth=1')
        await q.fill('#gift-stage .rx-form textarea', 'Да! Я тоже тебя люблю')
        await q.click('#gift-stage .rx-form .btn')
        await q.wait_for_selector('#gift-stage .hint.ok', timeout=8000)
        await q.click('#gift-stage .lc-ab .btn-primary')
        await q.wait_for_timeout(600)
        ok('6. вопрос Да/Нет: ответ «Да» принят', 'Ура' in await q.inner_text('#gift-stage .lc-q'))
        ok('получатель: нет ошибок в консоли', not r.errors, '; '.join(r.errors[:3]))
        await shot(q, 'recipient-card-iphone-answered', full=True)
    # отправитель видит ответы
    async with Ctx(browser, 'desktop') as c:
        p = c.page
        await p.goto(BASE + '/', wait_until='networkidle')
        await p.evaluate("([k,v]) => localStorage.setItem(k, v)", ['mycards', json.dumps(mine)])
        await p.goto(BASE + '/#my', wait_until='networkidle'); await p.wait_for_timeout(1500)
        st = await p.inner_text('#mine-grid .mi >> nth=0 >> .mi-stat')
        ok('7. отправитель видит открытие, реакцию, «Да», ответ', 'Открыли 1' in st and '😍 1' in st and '«Да»' in st and 'Ответов словами: 1' in st, st)
        await p.click('#mine-grid .mi >> nth=0 >> button:has-text("Ответы")')
        ok('7. текст ответа виден владельцу', 'Я тоже тебя люблю' in await p.inner_text('#mine-grid .mi-replies'))
        await shot(p, 'my-cards-desktop')
        p.once('dialog', lambda d: asyncio.ensure_future(d.accept()))
        await p.click('#mine-grid .mi >> nth=0 >> .btn-danger')
        await p.wait_for_timeout(1200)
        ok('8. удаление из «Моих открыток»', await p.locator('#mine-grid .mi').count() == 0)
        r2 = await p.request.get(BASE + '/api/cards?id=' + link.split('#c-')[1])
        ok('8. после удаления ссылка отдаёт 404', r2.status == 404)
        ok('«Мои открытки» без ошибок в консоли', not [e for e in c.errors if '404' not in e], '; '.join(c.errors[:3]))

async def t_secret(browser):
    async with Ctx(browser, 'android') as c:
        link = await build_card(c.page, note='Секрет: встречаемся в 19:00', photo=False, ask='', lock='Наша Песня')
        ok('5. секретная записка: ссылка создана', '#c-' in link)
    async with Ctx(browser, 'android') as r:
        q = r.page
        await q.goto(link, wait_until='networkidle'); await q.wait_for_timeout(800)
        ok('5. без фразы записка скрыта', await q.is_visible('.gate .unlock') and 'Секрет' not in await q.inner_text('#gift-stage'))
        await shot(q, 'recipient-locked-android')
        await q.fill('.unlock input', 'неверно'); await q.click('.unlock .btn'); await q.wait_for_timeout(2500)
        ok('5. неверная фраза не подходит', 'Не подошло' in await q.inner_text('#gift-stage'))
        await q.fill('.unlock input', '  наша песня '); await q.click('.unlock .btn')
        await q.wait_for_selector('#gift-stage .lc-note', timeout=8000); await q.wait_for_timeout(2500)
        ok('5. верная фраза (без учёта регистра) открывает', 'встречаемся' in await q.inner_text('#gift-stage .lc-note'))
        ok('секретная записка: нет ошибок в консоли', not r.errors, '; '.join(r.errors[:3]))

async def t_formats(browser):
    async def story(p):
        await p.fill('.fe-item >> nth=0 >> input[type=date]', '2022-06-01')
    for fmt, extra in (('letter', None), ('box', None), ('story', story), ('book', None)):
        async with Ctx(browser, 'iphone') as c:
            link = await build_card(c.page, fmt=fmt, photo=(fmt != 'letter'), ask='', extra=extra)
            ok(f'формат {fmt}: ссылка создана', '#c-' in link)
            ok(f'формат {fmt}: конструктор без ошибок', not c.errors, '; '.join(c.errors[:3]))
        async with Ctx(browser, 'iphone') as r:
            q = r.page
            await q.goto(link, wait_until='networkidle'); await q.wait_for_timeout(900)
            await shot(q, f'recipient-{fmt}-iphone-closed')
            if fmt == 'letter':
                await q.click('.lt-seal'); await q.wait_for_timeout(2200)
                ok('письмо: печать снимается, письмо раскрывается', await q.is_visible('.lt-paper'))
            elif fmt == 'box':
                await q.click('.bx', force=True); await q.wait_for_timeout(2200)
                ok('коробка: открывается, внутри открытка', await q.is_visible('.bx-inner .lc-to'))
            elif fmt == 'story':
                n = await q.locator('.st-ev').count()
                ok('история: таймлайн из событий', n >= 5, f'{n} событий')
                await q.evaluate("document.querySelector('.st-today').scrollIntoView()"); await q.wait_for_timeout(1200)
            elif fmt == 'book':
                await q.click('.bk-nav .btn-primary'); await q.wait_for_timeout(800)
                ok('книга: перелистывание', '2 /' in await q.inner_text('.bk-pos'))
                await q.click('.bk-nav .btn-primary'); await q.click('.bk-nav .btn-primary'); await q.wait_for_timeout(900)
            await shot(q, f'recipient-{fmt}-iphone-open', full=True)
            ok(f'формат {fmt}: получатель без ошибок', not r.errors, '; '.join(r.errors[:3]))

async def t_legacy(browser):
    # Старая ссылка v3.1: данные кладём через API (9-hex id создать нельзя, поэтому проверяем #g- и формат данных v3)
    async with Ctx(browser, 'desktop') as c:
        p = c.page
        await p.goto(BASE + '/', wait_until='networkidle')
        enc = await p.evaluate("""async () => { const m = await import('/assets/js/core/codec.js');
          return m.encodeArr([3,'Оля','Старая открытка v3',"hand","love","canon",[[0,40,40]],0,0,"",[],null,0,"*","Будешь моей?"],1); }""")
        await p.goto(BASE + '/#g-' + enc, wait_until='networkidle'); await p.wait_for_timeout(1500)
        txt = await p.inner_text('#gift-stage')
        ok('9. старая резервная ссылка #g- (формат v3) открывается', 'Оля' in txt and 'тайного поклонника' in txt and 'Будешь моей?' in txt)
        await shot(p, 'recipient-legacy-g')
        ok('старая ссылка: нет ошибок в консоли', not c.errors, '; '.join(c.errors[:3]))

async def t_legacy_short(browser):
    """Старая короткая ссылка v3.1 (#c-<9 hex>) с запиской, зашифрованной старым способом (соль 'otkr-salt'), и старым фото 12-hex."""
    ctl = os.environ.get('MOCK_CTL')
    if not ctl:
        ok('9. старая короткая ссылка — пропущено: нет MOCK_CTL', True, 'skip'); return
    async with Ctx(browser, 'iphone') as c:
        p = c.page
        await p.goto(BASE + '/privacy', wait_until='networkidle')
        data = await p.evaluate("""async () => {
          const te = new TextEncoder();
          const m = await crypto.subtle.importKey('raw', te.encode('секрет'), 'PBKDF2', false, ['deriveKey']);
          const k = await crypto.subtle.deriveKey({name:'PBKDF2', salt: te.encode('otkr-salt'), iterations:100000, hash:'SHA-256'}, m, {name:'AES-GCM', length:256}, false, ['encrypt']);
          const iv = crypto.getRandomValues(new Uint8Array(12));
          const ct = new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM', iv}, k, te.encode('Старая тайная записка')));
          const o = new Uint8Array(12 + ct.length); o.set(iv); o.set(ct, 12);
          const cipher = btoa(String.fromCharCode(...o));
          const codec = await import('/assets/js/core/codec.js');
          return codec.encodeArr([4,'Маша',cipher,'serif','classic','none',[],0,1,'',['a1b2c3d4e5f6'],null,0,'Петя',''],1); }""")
        import base64
        jpg = base64.b64encode(open(os.path.join(FIX, 'fixture.jpg'), 'rb').read()).decode()
        await p.request.post(ctl, data=json.dumps({'set': {'c:abc123def': data, 'm:a1b2c3d4e5f6': json.dumps({'t': 'image/jpeg', 'd': jpg})}}))
        await p.goto(BASE + '/#c-abc123def', wait_until='networkidle'); await p.wait_for_timeout(800)
        ok('9. старая короткая ссылка #c-<9 hex> открывается', await p.is_visible('.gate .unlock'))
        await p.fill('.unlock input', 'СЕКРЕТ'); await p.click('.unlock .btn')
        await p.wait_for_selector('#gift-stage .lc-note', timeout=8000); await p.wait_for_timeout(1800)
        ok('5/9. старая зашифрованная записка (v1) расшифровывается', 'Старая тайная записка' in await p.inner_text('#gift-stage .lc-note'))
        ok('9. старое фото 12-hex показывается', await p.locator('#gift-stage .lc-gal img').count() == 1)
        await shot(p, 'recipient-legacy-c-iphone')
        await p.goto(BASE + '/#i-abc123def', wait_until='domcontentloaded')
        await p.wait_for_url('**/invite#i-abc123def',wait_until='domcontentloaded',timeout=10000)
        ok('старая ссылка приглашения на главной (#i-) переходит на /invite', '/invite#i-abc123def' in p.url)
        ok('старая короткая ссылка: без ошибок в консоли', not c.errors, '; '.join(c.errors[:3]))

async def t_dark(browser):
    async with Ctx(browser, 'iphone') as c:
        p = c.page
        await p.goto(BASE + '/', wait_until='networkidle')
        await p.click('[data-theme-toggle]'); await p.wait_for_timeout(500)
        ok('тёмная тема включается', await p.evaluate("document.documentElement.dataset.theme") == 'dark')
        await shot(p, 'home-iphone-dark')
        await p.goto(BASE + '/#create-letter', wait_until='networkidle'); await p.wait_for_timeout(600)
        await shot(p, 'builder-1-iphone-dark')
        ok('тёмная тема: без ошибок', not c.errors, '; '.join(c.errors[:3]))

async def t_mobile_builder(browser):
    async with Ctx(browser, 'android') as c:
        p = c.page
        await p.goto(BASE + '/#create-story', wait_until='networkidle'); await p.wait_for_timeout(500)
        await shot(p, 'builder-1-android')
        await next_step(p); await shot(p, 'builder-2-android-story')
        await p.click('#fab-preview'); await p.wait_for_timeout(700)
        ok('15. мобильный: превью открывается шторкой', await p.is_visible('#live-sheet .lc-to'))
        await shot(p, 'builder-live-sheet-android')
        await p.click('#live-sheet [data-close]')
        sw = await p.evaluate('document.documentElement.scrollWidth - innerWidth')
        ok('15. мобильный конструктор без горизонтальной прокрутки', sw <= 1, f'{sw}px')
        size = await p.evaluate("(() => { const r = document.querySelector('#next-btn').getBoundingClientRect(); return [r.width, r.height]; })()")
        ok('15. кнопки удобны пальцу (≥44px)', size[1] >= 44, str(size))
        ok('мобильный конструктор: без ошибок', not c.errors, '; '.join(c.errors[:3]))

async def t_invite(browser):
    async with Ctx(browser, 'desktop') as c:
        p = c.page
        await p.goto(BASE + '/invite', wait_until='networkidle'); await p.wait_for_timeout(500)
        await shot(p, 'invite-editor-desktop')
        await p.click('#fill'); await p.wait_for_timeout(400)
        await p.click('.invite-move button:last-child'); await p.click('.invite-move button:last-child')
        await p.set_input_files('#pf', os.path.join(FIX, 'fixture.jpg')); await p.wait_for_timeout(2500)
        await p.click('#mk')
        await p.wait_for_selector('#share:not([hidden])', timeout=15000); await p.wait_for_timeout(800)
        link = await p.input_value('#lk')
        ok('10. приглашение создано с новым id', re.search(r'/invite#i-[A-Za-z0-9]{22}$', link), link)
        ok('14. QR приглашения', await p.locator('#qr canvas').count() == 1)
        await p.fill('#pnames', 'Елена\nИгорь Петров'); await p.click('#pmk'); await p.wait_for_timeout(400)
        n = await p.locator('#plist li').count()
        ok('13. персональные ссылки для гостей', n == 2, f'{n}')
        plink = await p.evaluate("(async()=>{const m=await import('/assets/js/core/codec.js');return location.origin})()")
        mine = await p.evaluate("JSON.parse(localStorage.getItem('mycards'))")
        ok('приглашение: конструктор без ошибок', not c.errors, '; '.join(c.errors[:3]))
    async with Ctx(browser, 'iphone') as g:
        q = g.page
        enc = await q.evaluate("(()=>{let n=1n;for(const x of new TextEncoder().encode('Елена'))n=(n<<8n)|BigInt(x);return n.toString(36)})()") if False else None
        await q.goto(link, wait_until='networkidle'); await q.wait_for_timeout(800)
        await shot(q, 'invite-guest-envelope-iphone')
        await q.click('.envelope-seal', force=True); await q.wait_for_timeout(1800)
        ok('10. гость открывает конверт', await q.is_visible('.inv-paper'))
        await q.fill('.inv-rsvp input[autocomplete=name]', 'Елена')
        await q.click('.inv-rsvp .rsvp-choices button[data-a=yes]')
        await q.click('.inv-rsvp button[type=submit]'); await q.wait_for_timeout(1200)
        ok('11. RSVP отправлен', 'Ответ отправлен' in await q.inner_text('.inv-rsvp'))
        await shot(q, 'invite-guest-rsvp-iphone', full=True)
        ok('приглашение: гость без ошибок', not g.errors, '; '.join(g.errors[:3]))
    async with Ctx(browser, 'desktop') as c:
        p = c.page
        await p.goto(BASE + '/', wait_until='networkidle')
        await p.evaluate("([k,v]) => localStorage.setItem(k, v)", ['mycards', json.dumps(mine)])
        await p.goto(BASE + '/#my', wait_until='networkidle'); await p.wait_for_timeout(2000)
        st = await p.inner_text('#mine-grid .mi >> nth=0 >> .mi-stat')
        ok('12. организатор видит ответ гостя в «Моих открытках»', 'придут: 1' in st, st)
        r = await p.request.get(BASE + '/api/rsvp?id=' + mine[0]['id'], headers={'x-card-key': mine[0]['key']})
        j = await r.json()
        ok('12. API: список ответов организатору', j['items'][0]['n'] == 'Елена', str(j['sum']))
        await p.click('#mine-filter button[data-f=inv]')
        await shot(p, 'my-cards-invites-desktop')

async def t_legacy_invite(browser):
    ctl = os.environ.get('MOCK_CTL')
    if not ctl: ok('старое приглашение — пропущено: нет MOCK_CTL', True, 'skip'); return
    async with Ctx(browser, 'android') as c:
        p = c.page
        await p.goto(BASE + '/privacy', wait_until='networkidle')
        data = await p.evaluate("""async () => { const m = await import('/assets/js/core/codec.js');
          return m.encodeArr(['inv','Юбилей бабушки','Приглашаем','Ждём всех!','Семья','Дорогая {имя}!','rose','bad',Date.now()+5*864e5,'',[],null,0,'Кафе «Заря»','Москва, Садовая 7',[['17:00','Сбор']],'Вечерний',['#d90429'],[1,0,2,'',''],'anniv'],2); }""")
        await p.request.post(ctl, data=json.dumps({'set': {'c:0a0b0c0d0': data}}))
        await p.goto(BASE + '/invite#i-0a0b0c0d0.' + await p.evaluate("(()=>{let n=1n;for(const x of new TextEncoder().encode('Нина'))n=(n<<8n)|BigInt(x);return n.toString(36)})()"), wait_until='networkidle')
        await p.wait_for_timeout(800)
        intro = await p.inner_text('#stage')
        ok('9. старое приглашение v3.1 (#i-<9 hex>.<имя>) открывается на «ты»', 'Нина' in intro and 'тебя' in intro, intro[:80])
        await p.click('.envelope-seal', force=True); await p.wait_for_timeout(1800)
        txt = await p.inner_text('.inv-paper')
        ok('старое приглашение: имя гостя подставлено, стиль rose', 'Дорогая Нина!' in txt and await p.locator('.inv-paper[data-style=rose]').count() == 1)
        await shot(p, 'invite-legacy-android', full=True)
        ok('старое приглашение: без ошибок', not c.errors, '; '.join(c.errors[:3]))

async def t_admin(browser):
    async with Ctx(browser, 'desktop') as c:
        p = c.page
        await p.goto(BASE + '/admin', wait_until='networkidle')
        await p.fill('#token', 'admin-token-for-local-tests-123'); await p.click('#login-submit'); await p.wait_for_timeout(1500)
        ok('18. админка: вход по ADMIN_TOKEN', await p.is_visible('#workspace'))
        await shot(p, 'admin-desktop')
        await p.click('[data-view=metrics]')
        await p.wait_for_selector('#results .poll-label')
        ok('5.0. сводка аналитики доступна модератору', 'Визиты' in await p.inner_text('#results'))
        ok('18. админка без ошибок', not c.errors, '; '.join(c.errors[:3]))

async def t_voice(browser):
    """3. Голос: запись через MediaRecorder с виртуальным микрофоном Chromium (--use-fake-device-for-media-stream)."""
    pw = browser._voice_pw
    b2 = await pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'])
    try:
        ctx = await b2.new_context(viewport={'width': 390, 'height': 844}, permissions=['microphone'])
        p = await ctx.new_page(); errs = []
        p.on('pageerror', lambda e: errs.append(str(e)))
        async def rec(pg):
            pass
        await p.goto(BASE + '/#create-card', wait_until='networkidle'); await p.wait_for_timeout(400)
        await next_step(p); await p.fill('#f-to', 'Голос'); await next_step(p)
        await p.click('#v-rec'); await p.wait_for_timeout(2500); await p.click('#v-rec')
        await p.wait_for_function('1', timeout=1000) if False else None
        for _ in range(30):
            t = await p.inner_text('#v-hint')
            if 'сохранён' in t or 'Не удалось' in t: break
            await p.wait_for_timeout(300)
        ok('3. голос: запись и загрузка', 'сохранён' in t, t)
        for _ in range(3): await next_step(p)
        await p.click('#create-btn'); await p.wait_for_selector('#s6-done:not([hidden])', timeout=15000)
        link = await p.input_value('#link-out')
        await p.goto(link, wait_until='networkidle'); await p.wait_for_timeout(900)
        await shot(p, 'recipient-voice-iphone')
        ok('3. получатель видит кнопку голосового', await p.locator('#gift-stage button:has-text("Послушать голосовое")').count() == 1, (await p.inner_text('#gift-stage'))[:120])
        mid = await p.evaluate("(async()=>{const r=await fetch('/api/cards?id='+location.hash.slice(3));const j=await r.json();const m=await import('/assets/js/card/model.js');return m.decodeCard(j.data).voice})()")
        r = await p.request.get(BASE + '/api/media?id=' + mid)
        ok('3. голосовой файл отдаётся сервером', r.status == 200 and r.headers['content-type'].startswith('audio/'), r.headers.get('content-type'))
        ok('голос: без ошибок', not errs, '; '.join(errs[:3]))
    finally:
        await b2.close()

async def t_redis_down(browser):
    async with Ctx(browser, 'iphone') as c:
        p = c.page
        await p.request.post(os.environ.get('MOCK_CTL', ''), data=json.dumps({'down': True})) if os.environ.get('MOCK_CTL') else None
        if not os.environ.get('MOCK_CTL'):
            ok('16. недоступность Redis (браузер) — пропущено: нет MOCK_CTL', True, 'skip'); return
        try:
            link = await build_card(p, photo=False, ask='')
            ok('16. Redis недоступен: создана резервная ссылка #g-', '#g-' in link and await p.is_visible('#fallback-note'))
            await shot(p, 'builder-fallback-redis-down')
            await p.goto(BASE + '/#c-abc123def', wait_until='domcontentloaded'); await p.wait_for_selector('#gift-stage .btn-secondary',timeout=16000)
            ok('16. получатель видит понятное сообщение и кнопку повтора', 'недоступен' in await p.inner_text('#gift-stage') and await p.is_visible('#gift-stage .btn-secondary'))
            await shot(p, 'recipient-redis-down')
        finally:
            await p.request.post(os.environ['MOCK_CTL'], data=json.dumps({'down': False}))

async def main():
    tests = [t_home, t_card_full, t_secret, t_formats, t_legacy, t_legacy_short, t_dark, t_mobile_builder, t_invite, t_legacy_invite, t_admin, t_voice, t_redis_down]
    only = sys.argv[1:]
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), )
        browser._voice_pw = pw
        for t in tests:
            if only and t.__name__ not in only: continue
            try: await t(browser)
            except Exception as e:
                traceback.print_exc(); ok(t.__name__ + ' (исключение)', False, str(e)[:300])
        await browser.close()
    failed = [r for r in RESULTS if not r[1]]
    print(f'\n{len(RESULTS) - len(failed)}/{len(RESULTS)} passed')
    with open(os.path.join(OUT, 'e2e-results.json'), 'w') as f: json.dump(RESULTS, f, ensure_ascii=False, indent=1)
    sys.exit(1 if failed else 0)

asyncio.run(main())
