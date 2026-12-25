"""Run only on the local dev server with the default test token."""
from pathlib import Path
import os,re
from playwright.sync_api import sync_playwright,expect
base=os.getenv('BASE','http://127.0.0.1:3000')
assert re.fullmatch(r'http://(localhost|127\.0\.0\.1):\d+',base)
token='admin-token-for-local-tests-123'
out=Path('tests/out')
out.mkdir(exist_ok=True)
def check(b):
    errors=[]
    def page(ip):
        p=b.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,reduced_motion='reduce',extra_http_headers={'x-forwarded-for':'192.0.2.'+str(ip)})
        p.set_default_timeout(12000)
        p.on('pageerror',lambda e: errors.append(str(e)))
        def audit(r):
            if token in r.url or token in (r.post_data or ''): errors.append('secret in body or url')
            if 'authorization' in r.headers and not r.url.startswith(base+'/api/admin'):errors.append('unexpected header')
        p.on('request',audit)
        return p
    p=page(161);q=page(162)
    p.goto(base+'/admin')
    expect(p.locator('#owner-formats')).to_be_hidden()
    p.fill('#token',token)
    p.click('#login-submit')
    expect(p.locator('#owner-formats button')).to_have_count(6)
    expect(p.locator('#owner-formats')).to_be_visible()
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
    if b.browser_type.name=='chromium':
        p.set_viewport_size({'width':1180,'height':830})
        p.screenshot(path=out/'admin-home.png')
        p.set_viewport_size({'width':390,'height':844})
        p.screenshot(path=out/'admin-mobile.png')
    p.click('.owner-codes summary')
    p.click('#issue-code')
    expect(p.locator('#issued-code')).to_be_visible()
    code=p.input_value('#issued-code')
    assert len(code)==24 and token!=code
    p.evaluate("localStorage.setItem('card-draft',JSON.stringify({note:'original'}))")
    for fmt in ['card','letter','box','story','book']:
        p.click('#owner-formats [data-format='+fmt+']')
        expect(p.locator('.owner-banner')).to_be_visible()
        expect(p.locator('#fmt-pick [data-f='+fmt+']')).to_have_attribute('aria-checked','true')
        p.click('#stepper [data-s="2"]')
        p.fill('#f-to','Юля')
        p.fill('#f-note','Тёплый привет')
        if fmt=='card':
            p.wait_for_timeout(600)
            p.click('.owner-banner a')
            p.click('#resume-card')
            expect(p.locator('#f-note')).to_have_value('Тёплый привет')
        p.click('#stepper [data-s="4"]')
        p.click('.liquid-sample')
        p.click('#stepper [data-s="5"]')
        expect(p.locator('#pv-screen [data-surface=liquid]').first).to_be_visible()
        p.click('#stepper [data-s="6"]')
        expect(p.locator('#atelier-plan')).to_contain_text('без кода')
        p.click('#create-btn')
        expect(p.locator('#link-out')).to_be_visible()
        link=p.input_value('#link-out')
        assert '#c-' in link and token not in link and code not in link
        q.goto(link)
        expect(q.locator('#gift-stage [data-surface=liquid]').first).to_be_visible()
        expect(q.locator('.owner-banner')).to_have_count(0)
        if fmt=='card':
            q.click('.rx-emo button:first-child')
            expect(q.locator('.rx-emo button.on')).to_have_count(1)
        p.click('.owner-banner a')
        print('PASS owner',fmt,'→ recipient')
    p.click('[data-format=invite]')
    p.click('#fill')
    p.click('#sty [data-v=palace]')
    p.click('.owner-banner a')
    p.click('#resume-inv')
    expect(p.locator('#sty [data-v=palace]')).to_have_attribute('aria-pressed','true')
    for _ in range(2):p.click('.invite-move button:last-child')
    p.click('#mk')
    expect(p.locator('#lk')).to_be_visible()
    q.goto(p.input_value('#lk'))
    q.click('.envelope-seal')
    expect(q.locator('#stage [data-style=palace]')).to_be_visible()
    print('PASS invitation, resume draft, wedding design')
    p.click('.owner-banner a')
    p.click('#logout')
    assert p.evaluate("!sessionStorage.getItem('adm') && !sessionStorage.getItem('lc-studio')")
    assert p.evaluate("JSON.parse(localStorage.getItem('card-draft')).note")=='original'
    assert token not in p.evaluate("JSON.stringify(localStorage)") and code not in p.evaluate("JSON.stringify(localStorage)")
    p.goto(base+'/#create-atelier-nocturne')
    p.click('#stepper [data-s="6"]')
    p.click('#create-btn')
    expect(p.locator('#atelier-code')).to_be_visible()
    p.fill('#atelier-code',code)
    p.click('.atelier-dialog .atelier-btn')
    expect(p.locator('#link-out')).to_be_visible()
    print('PASS logout restores public checkout, original code valid')
    assert not errors,errors
with sync_playwright() as pw:
    for engine in (pw.chromium,pw.webkit):
        b=engine.launch(executable_path=os.getenv('CHROMIUM_PATH') if engine.name=='chromium' else None)
        print(engine.name,b.version)
        check(b)
        b.close()
