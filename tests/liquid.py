"""Local end-to-end tests for the Liquid Glass finish. No external payments."""
import os,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=os.getenv('BASE','http://127.0.0.1:3000')
assert re.fullmatch(r'http://(localhost|127\.0\.0\.1):\d+',base)
errors=[]
def mobile(b,ip,reduce=False):
    c=b.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,
      reduced_motion='reduce' if reduce else 'no-preference',extra_http_headers={'x-forwarded-for':'192.0.2.'+str(ip)})
    p=c.new_page()
    p.set_default_timeout(13000)
    p.on('pageerror',lambda e:errors.append(str(e)))
    return p

def issue(p):
    r=p.request.post(base+'/api/admin',headers={'authorization':'Bearer admin-token-for-local-tests-123','origin':base},data={'action':'premium'})
    assert r.ok
    return r.json()['code']

def redeem(p):
    expect(p.locator('#atelier-plan')).to_contain_text('жидкое стекло')
    expect(p.locator('.atelier-dialog')).to_contain_text('жидкое стекло')
    p.fill('#atelier-code',issue(p))
    p.click('.atelier-dialog .atelier-btn')

def check(b):
    p=mobile(b,202)
    q=mobile(b,203,True)
    p.goto(base+'/#create-rom-heart')
    p.fill('#f-to','Моей любимой')
    p.fill('#f-note','Хочу ещё тысячу воскресений с тобой. С кофе в постели и без будильника.')
    p.click('#stepper [data-s="4"]')
    sample=p.locator('.liquid-sample')
    sample.tap()
    expect(sample).to_have_attribute('aria-pressed','true')
    expect(p.locator('#atelier-settings select').first).to_have_value('liquid')
    p.wait_for_function("document.querySelector('.liquid-sample .liquid-optics').style.getPropertyValue('--beam-x')!==''")
    p.wait_for_timeout(600)
    p.reload()
    expect(sample).to_have_attribute('aria-pressed','true')
    p.click('#stepper [data-s="5"]')
    expect(p.locator('#pv-screen .lc[data-surface=liquid] .liquid-optics')).to_be_visible()
    p.click('#next-btn')
    p.click('#create-btn')
    redeem(p)
    expect(p.locator('#link-out')).to_be_visible()
    q.goto(p.input_value('#link-out'))
    article=q.locator('#gift-stage article[data-surface=liquid]')
    expect(article).to_contain_text('тысячу воскресений')
    assert article.locator('.liquid-optics').evaluate("el=>getComputedStyle(el,'::before').animationName")=='none'
    assert q.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    if b.browser_type.name=='chromium':
        Path('tests/out').mkdir(exist_ok=True)
        article.screenshot(path='tests/out/liquid-card.png')
    q.click('.rx-emo button:first-child')
    expect(q.locator('.rx-emo button.on')).to_have_count(1)
    print('PASS interactive reflection, draft, preview, code, reduced motion, reaction')
    p.goto(base+'/invite#wedding')
    p.locator('#atelier-settings select').first.select_option('liquid')
    expect(sample).to_have_attribute('aria-pressed','true')
    p.reload()
    expect(sample).to_have_attribute('aria-pressed','true')
    for _ in range(2):p.click('.invite-move button:last-child')
    p.click('#mk')
    redeem(p)
    expect(p.locator('#lk')).to_be_visible()
    q.goto(p.input_value('#lk'))
    expect(q.locator('#stage .envelope-scene .liquid-optics')).to_be_visible()
    q.click('#stage .envelope-seal')
    expect(q.locator('#stage .inv-paper .liquid-optics')).to_be_visible()
    if b.browser_type.name=='chromium':
        q.wait_for_timeout(300)
        q.screenshot(path='tests/out/liquid-invite.png')
    q.fill('.inv-rsvp input[autocomplete=name]','Гость')
    q.click('.inv-rsvp [data-a=yes]')
    q.click('.inv-rsvp button[type=submit]')
    expect(q.locator('.inv-rsvp .hint.ok')).to_be_visible()
    print('PASS invitation, envelope, code, RSVP')
    # Render every gift type through the same mobile preview entry point.
    q.goto(base+'/')
    for fmt in ['letter','box','story','book']:
        q.goto(base+'/#create-'+fmt)
        q.click('#stepper [data-s="4"]')
        q.click('.liquid-sample')
        q.click('#stepper [data-s="5"]')
        if fmt in ['letter','box']:q.click('#pv-screen '+('.bx' if fmt=='box' else '.lt-seal'))
        expect(q.locator('#pv-screen .lc .liquid-optics:visible').first).to_be_visible()
        assert q.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        if fmt=='book':q.click('#pv-screen .bk-nav .btn-primary')
    assert not errors,errors
    print('PASS letter, box, story and book')
with sync_playwright() as pw:
    for engine in (pw.chromium,pw.webkit):
        b=engine.launch(executable_path=os.getenv('CHROMIUM_PATH') if engine.name=='chromium' else None)
        print(engine.name,b.version)
        check(b)
        b.close()
