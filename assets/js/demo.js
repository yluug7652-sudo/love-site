import './analytics.js';
import { $, el } from './core/dom.js';
import { initCommon } from './core/ui.js';

initCommon();
const id = document.body.dataset.template;
const stage = $('example');
async function render() {
  if (id === 'wedding') {
    const [{ fresh, SAMPLE }, { envelope }] = await Promise.all([import('./invite/model.js'),import('./invite/render.js')]);
    const s = SAMPLE.wedding;
    const start = new Date(Date.now()+30*86400000);
    start.setHours(15,0,0,0);
    const m = { ...fresh(), style:'wedding', start:+start, top:s.top, title:s.ttl, text:s.txt, sign:s.sgn,
      place:s.plc, addr:s.adr, prog:s.prog, dress:s.drs, cols:s.cols };
    return envelope(m, {prev:true});
  }
  const [{ blank }, { tplById, TYPES }, { renderGift, STORY_SAMPLE, BOOK_SAMPLE }] = await Promise.all([
    import('./card/model.js'), import('./card/data.js'), import('./card/render.js')]);
  const t = tplById(id);
  const m = { ...blank(), type:TYPES.findIndex(x=>x.k===t.k), to:'Саша', from:'Леры', note:t.text,
    f:t.f, t:id, bg:t.bg, font:t.font, d:{ tc:t.tc, fr:t.fr, lay:t.lay, dc:t.dc },
    p:t.payload?.() || (t.f==='story' ? STORY_SAMPLE : t.f==='book' ? BOOK_SAMPLE : null) };
  return renderGift(m,{mode:'preview',burst:true});
}
render().then(node=>stage.replaceChildren(node)).catch(()=>{
  stage.replaceChildren(el('button',{class:'btn btn-secondary', text:'Загрузить пример ещё раз', onclick:()=>location.reload()}));
});
