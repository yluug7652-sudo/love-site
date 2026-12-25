from playwright.sync_api import sync_playwright,expect
import os,re
base=os.getenv('BASE','http://127.0.0.1:3000')
assert re.fullmatch(r'http://(localhost|127\.0\.0\.1):\d+',base)
with sync_playwright() as pw:
 for engine in (pw.chromium,pw.webkit):
  b=engine.launch(executable_path=os.getenv('CHROMIUM_PATH') if engine.name=='chromium' else None)
  p=b.new_page(viewport={'width':320,'height':734},reduced_motion="reduce",is_mobile=True,has_touch=True)
  errors=[]
  p.on("pageerror",lambda e: errors.append(str(e)))
  p.on("dialog",lambda d:d.accept())
  p.set_default_timeout(12000)
  p.goto(base+'/#create-atelier-iris')
  p.fill('#f-to','Юля')
  p.fill('#f-note','Глава вторая')
  p.click('#stepper [data-s="6"]')
  p.click('#atelier-plan button')
  p.click('#next-btn')
  expect(p.locator('#atelier-plan')).to_be_hidden()
  p.click('#create-btn')
  expect(p.locator('#link-out')).to_be_visible(timeout=13000)
  p.goto(p.input_value('#link-out'))
  expect(p.locator('#gift-stage .lc-to')).to_contain_text('Юля')
  p.goto(base+'/invite#wedding')
  p.click('#sty [data-v=camellia]')
  for _ in range(2):p.click('.invite-move button:last-child')
  p.click('#atelier-plan button')
  expect(p.locator('#atelier-plan')).to_be_hidden()
  p.click('#mk')
  expect(p.locator('#lk')).to_be_visible()
  print(engine.name,'PASS premium → Free, book + invitation')
  p.goto(base+'/')
  p.click('.atelier-links a[href="#premium"]')
  p.click('#atelier-compare')
  assert p.evaluate("document.querySelector('.atelier-dialog').scrollWidth<=innerWidth")
  p.click('.atelier-dialog .atelier-btn')
  assert p.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
  result=p.evaluate("""async()=>{
    const {compactVoice}=await import('/assets/js/premium/voice.js');
    const rate=16000, n=rate*60, wav=new Uint8Array(44+n), v=new DataView(wav.buffer);
    for(const [offset,str] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']]) wav.set(new TextEncoder().encode(str),offset);
    for(const [pos,num] of [[4,36+n],[16,16],[24,rate],[28,rate],[40,n]]) v.setUint32(pos,num,true);
    for(const [pos,num] of [[20,1],[22,1],[32,1],[34,8]]) v.setUint16(pos,num,true);
    wav.fill(128,44);
    const out=await compactVoice(new Blob([wav],{type:'audio/wav'}));
    const a=await new OfflineAudioContext(1,1,16000).decodeAudioData(await out.arrayBuffer());
    return [out.size,a.duration]
  }""")
  assert result[0]<450*1024 and abs(result[1]-60)<0.05, result
  print(engine.name,'PASS narrow view, minute recompression', result)
  assert not errors,errors
  b.close()
