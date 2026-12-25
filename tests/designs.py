from playwright.sync_api import sync_playwright
import os,re
base=os.getenv('BASE','http://127.0.0.1:3000')
assert re.fullmatch(r'http://(localhost|127\.0\.0\.1):\d+',base)
with sync_playwright() as pw:
 for engine in (pw.chromium,pw.webkit):
  b=engine.launch(executable_path=os.getenv('CHROMIUM_PATH') if engine.name=='chromium' else None)
  p=b.new_page(viewport={'width':375,'height':844},has_touch=True,is_mobile=True)
  errors=[]
  p.on("pageerror",lambda e: errors.append(str(e)))
  p.goto(base+'/#create')
  checked=p.evaluate("""async()=>{
    const {premiumTemplates,weddings}=await import('/assets/js/premium/catalog.js');
    const {blank,decodeCard,encodeCard}=await import('/assets/js/card/model.js');
    const {TYPES}=await import('/assets/js/card/data.js');
    const {mountGift}=await import('/assets/js/card/viewer.js');
    const {fresh,encode,decode}=await import('/assets/js/invite/model.js');
    const {buildInvitation}=await import('/assets/js/invite/render.js');
    const {reveal}=await import('/assets/js/premium/ui.js');
    const view=document.createElement('div'); view.style.cssText='max-width:320px;margin:auto';document.body.append(view);
    const ok=[];
    for (const t of premiumTemplates){
       const m={...blank(),type:TYPES.findIndex(x=>x.k===t.k),f:t.f,t:t.id,p:t.payload?.(),bg:t.bg,font:t.font,pro:{surface:t.surface,effect:t.effect}};
       const result=decodeCard(encodeCard(m,t.text,0));
       if(result.t!==t.id||result.bg!==t.bg||result.font!==t.font||result.f!==t.f) throw Error(t.id);
       mountGift(view,result,{mode:'preview',src:()=>'',note:t.text});
       if(t.f==='box'||t.f==='letter'){
          view.querySelector('.bx,.lt-seal').click();
          await new Promise(resolve=>setTimeout(resolve,1680));
       }
       if(!view.querySelector('.atelier-fall.'+t.effect+' i') || !view.querySelector('[data-surface='+t.surface+']')) throw Error(t.id);
       if(view.scrollWidth>view.clientWidth+1)throw Error('overflow '+t.id);
       ok.push(t.id)
    }
    for (const [style] of weddings){
       const m=decode(encode({...fresh(),style,title:'Анна и Максим',pro:{surface:'gold',effect:'stars'}}));
       const card=buildInvitation(m,{prev:true});view.replaceChildren(card);reveal(card,m.pro);
       if(view.scrollWidth>view.clientWidth+1||!view.querySelector('[data-style='+style+'] .atelier-fall'))throw Error(style);
       ok.push(style)
    }
    return ok;
  }""")
  print(engine.name,len(checked),'designs and motion PASS',errors)
  assert not errors, errors
  b.close()
