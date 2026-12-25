"""Targeted fault and recovery checks. Use a local dev server."""
import os, re
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base = os.getenv('BASE','http://127.0.0.1:3000')
assert re.fullmatch(r'http://(localhost|127\.0\.0\.1):\d+',base)

def check(engine):
    b=engine.launch(executable_path=os.getenv('CHROMIUM_PATH') if engine.name=='chromium' else None)
    p=b.new_page(viewport={'width':375,'height':812},is_mobile=True,has_touch=True,reduced_motion='reduce')
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.set_default_timeout(12000)
    p.goto(base+'/#create')
    p.click('#stepper [data-s="2"]')
    p.fill('#f-note','После полуночи')
    p.click('#stepper [data-s="3"]')
    p.set_input_files('#photo-input',Path(__file__).with_name('fixture.jpg'))
    p.wait_for_selector('.pslot.ok')
    p.click('#stepper [data-s="6"]')
    p.route('**/api/cards',lambda r:r.fulfill(status=503,json={'error':'storage_unavailable'}))
    p.click('#create-btn')
    expect(p.locator('#create-hint')).to_contain_text('повтори')
    expect(p.locator('#link-out')).not_to_be_visible()
    p.unroute('**/api/cards')
    attempts=[]
    def lose_first(route):
        attempts.append(route.request.post_data_json)
        if len(attempts)==1:
            result=route.fetch()
            assert result.ok
            route.abort()
        else:route.continue_()
    p.route('**/api/cards',lose_first)
    p.click('#create-btn')
    expect(p.locator('#link-out')).to_be_visible()
    assert len(attempts)==2 and attempts[0]==attempts[1]
    assert '#c-' in p.input_value('#link-out')
    print('PASS',engine.name,'media survives outage, response loss and retry')
    p.unroute('**/api/cards')
    p.goto(base+'/invite')
    p.click('#fill')
    p.click('.invite-steps button:last-child')
    p.set_input_files('#pf',Path(__file__).with_name('fixture.jpg'))
    expect(p.locator('#ps')).to_contain_text('Фото загружены')
    p.reload()
    p.click('.invite-steps button:last-child')
    expect(p.locator('#thumbs img')).to_be_visible()
    p.click('#mk')
    expect(p.locator('#lk')).to_be_visible()
    assert '#i-' in p.input_value('#lk')
    print('PASS',engine.name,'invitation draft and photo')
    p.goto(base+'/')
    gift=p.evaluate("""async () => {
        const {blank,encodeCard} = await import('/assets/js/card/model.js');
        const data=encodeCard({...blank(),when:Date.now()+4000},'Открылось вовремя',0);
        const response=await fetch('/api/cards',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({data})});
        return response.json();
    }""")
    p.goto(base+'/#c-'+gift['id'])
    expect(p.locator('.gate .cd')).to_be_visible()
    assert 'Открылось вовремя' not in p.inner_text('#gift-stage')
    expect(p.locator('#gift-stage .lc-note')).to_contain_text('Открылось вовремя',timeout=9500)
    print('PASS',engine.name,'server countdown, refetch and open')
    assert not errors,errors
    b.close()
with sync_playwright() as pw:
    for e in (pw.chromium,pw.webkit):check(e)
