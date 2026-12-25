"""LOVE CARDS v5. Run only against a fresh local test server (see README)."""
import os, re, json
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base = os.getenv('BASE','http://127.0.0.1:3000')
assert re.fullmatch(r'http://(localhost|127\.0\.0\.1):\d+',base)
examples = ['romantic-card','love-letter','gift-box','our-story','mini-book','wedding','tree-letter','snow-globe','new-year-box','snowfall','christmas','year-together','future-letter']
opens = {'love-letter':'.lt-seal','gift-box':'.bx','wedding':'.envelope-seal','tree-letter':'.lt-seal','new-year-box':'.bx','future-letter':'.lt-seal'}
events,errors = [],[]
def watch(page):
    page.set_default_timeout(9000)
    page.on('pageerror', lambda e:errors.append(str(e)))
    def req(r):
        if r.url.endswith('/api/events'):
            events.append((r.post_data_json, r.headers.get('referer')))
    page.on('request',req)
def mobile(b,width):
    c=b.new_context(viewport={'width':width,'height':844},is_mobile=True,has_touch=True,reduced_motion='reduce',locale='ru-RU')
    # Distinct addresses on the isolated local server keep test traffic from sharing one quota.
    c.set_extra_http_headers({'x-forwarded-for':'192.0.2.10' if b.browser_type.name=='chromium' else '192.0.2.11'})
    p=c.new_page()
    watch(p)
    return p
def fits(p):
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth+1'),p.url
def test_examples(b):
    p=mobile(b,375)
    p.goto(base+'/')
    expect(p.locator('#gallery .demo-cover')).to_have_count(6)
    fits(p)
    for slug in examples:
        p.goto(base+'/'+slug)
        expect(p.locator('#example > :not(p):not(button)')).to_be_visible()
        if slug in opens:
            p.click('#example '+opens[slug])
            expect(p.locator('#example .inv-paper, #example .lt-paper, #example .bx-inner')).to_be_visible()
        if slug=='mini-book':
            p.click('.bk-nav .btn-primary')
            expect(p.locator('.bk-page.on')).to_contain_text('Глава')
        if slug=='snow-globe':p.click('.globe-shake')
        fits(p)
        p.evaluate('localStorage.clear()')
        p.click('#make')
        if slug=='wedding':
            expect(p.locator('#sty [data-v=wedding]')).to_have_attribute('aria-pressed','true')
            assert p.input_value('#ttl')
        else:
            expect(p.locator('#f-note')).to_be_visible()
            assert p.input_value('#f-note')
            if slug=='future-letter':assert p.input_value('#f-when')
        fits(p)
    print('PASS gallery and winter · 13 demos and editor links')
    p.context.close()

def pair(b,slug):
    p=mobile(b,390)
    q=mobile(b,360)
    p.goto(base+'/'+slug)
    p.click('#make')
    if slug=='wedding':
        p.click('.invite-move button:last-child')
        p.fill('#ttl','Инна и Никита')
        p.click('.invite-move button:last-child')
        expect(p.locator('#mk')).to_be_visible()
        p.click('#pv')
        p.click('#preview-stage .envelope-seal')
        expect(p.locator('#preview-stage .inv-paper')).to_contain_text('Инна и Никита')
        p.click('#preview-dialog [data-close]')
        p.click('#mk')
        expect(p.locator('#lk')).to_be_visible()
        link=p.input_value('#lk')
        assert '#i-' in link,link[:45]
        q.goto(link)
        q.click('#stage .envelope-seal')
        q.fill('.inv-rsvp input[autocomplete=name]','Гость')
        q.click('.inv-rsvp [data-a=yes]')
        q.click('.inv-rsvp button[type=submit]')
        expect(q.locator('.inv-rsvp .hint.ok')).to_be_visible()
        p.reload()
        p.click('#mysum')
        p.locator('#mine button',has_text='Гости').click()
        expect(p.locator('#mine .guest-list')).to_contain_text('Гость')
        q.click('#gft a')
    else:
        p.fill('#f-to','Никита')
        p.fill('#f-note','Тайный маяк')
        p.click('#next-btn')
        if slug=='romantic-card':
            p.set_input_files('#photo-input',Path(__file__).with_name('fixture.jpg'))
            p.wait_for_selector('.pslot.ok')
            p.reload()
            expect(p.locator('.pslot img')).to_be_visible()
            assert p.input_value('#f-note')=='Тайный маяк'
        p.click('#next-btn')
        p.click('#next-btn')
        expect(p.locator('#pv-screen .lc').first).to_be_visible()
        p.click('#next-btn')
        p.click('#create-btn')
        expect(p.locator('#link-out')).to_be_visible()
        link=p.input_value('#link-out')
        assert '#c-' in link,link[:50]
        assert not p.evaluate("localStorage.getItem('card-draft')")
        q.goto(link)
        if slug in opens:q.click('#gift-stage '+opens[slug])
        expect(q.locator('#gift-stage .lc-to').first).to_contain_text('Никита')
        assert 'Никита' not in q.title()
        assert 'noindex' in q.locator('meta[name=robots]').get_attribute('content')
        btn='#gift-stage .rx-emo button:first-child'
        if slug=='romantic-card':
            q.route('**/api/react',lambda route:route.fulfill(status=429,json={'message':'Повторите'}))
            q.click(btn)
            expect(q.locator('.rx > p')).to_contain_text('Повторите')
            assert not q.locator(btn+'.on').count()
            q.unroute('**/api/react')
        q.click(btn)
        expect(q.locator(btn+'.on')).to_be_visible()
        q.fill('.rx-form textarea','Спасибо за подарок')
        q.click('.rx-form button')
        expect(q.locator('.rx-form .ok')).to_be_visible()
        fits(q)
        p.goto(base+'/#my')
        expect(p.locator('.mi-stat')).to_contain_text('Открыли 1')
        expect(p.locator('.mi-stat')).to_contain_text('❤️ 1')
        p.locator('.mi-acts button',has_text='Ответы').click()
        expect(p.locator('.mi-replies')).to_contain_text('Спасибо за подарок')
        q.click('.make-own a')
    fits(p)
    p.context.close()
    q.context.close()
    print('PASS author → preview → guest → owner',slug)

def privacy(b):
    p=mobile(b,390)
    p.goto(base+'/')
    p.click('#tpl-grid [data-tpl=rom-heart]')
    p.fill('#f-note','Очень личная записка')
    p.click('#more-opts summary')
    p.fill('#f-lock','маяк')
    p.reload()
    expect(p.locator('#f-lock')).to_be_visible()
    assert p.input_value('#f-note')==p.input_value('#f-lock')==''
    p.click('#stepper [data-s="6"]')
    p.click('#create-btn')
    expect(p.locator('#f-lock')).to_be_visible()
    p.context.close()
    print('PASS secret draft and template navigation')

with sync_playwright() as pw:
    for engine in (pw.chromium,pw.webkit):
        browser=engine.launch(executable_path=os.getenv('CHROMIUM_PATH') if engine.name=='chromium' else None)
        print(engine.name, browser.version)
        test_examples(browser)
        privacy(browser)
        for slug in examples[:6]: pair(browser,slug)
        browser.close()
assert not errors,errors
assert events
for body,ref in events:
    assert not ref and set(body)=={'event','value'}
    assert re.fullmatch('[a-z0-9-]+',body['value'])
assert {'visit','format','template','start','complete','rsvp','convert'} <= {d['event'] for d,_ in events}
print('PASS event privacy, page exceptions',len(events))
