import { draftName, studioBanner } from '../premium/studio.js';
import { options, PHOTO_MAX, weddingDesign } from '../premium/catalog.js';
import { controls, showPlan } from '../premium/ui.js';
import { setupSteps } from './steps.js';
import { $, el, icon, qsa, ls, debounce } from '../core/dom.js';
import { upload, mediaUrl, MID_RE } from '../core/api.js';
import { openModal, toast } from '../core/ui.js';
import { fresh, OCC, STY, FNT, SAMPLE, parseExt, localDate } from './model.js';
import { buildInvitation, envelope } from './render.js';

const FIELDS=['ttl','top','txt','sgn','grt','sdt','edt','plc','adr','drs','rby','rmx','rq','rct','ext','fnt','frm'];
export function initEditor(onCreate) {
 const DRAFT=draftName('inv-draft');
 studioBanner(document.querySelector('.invite-main'));
 const m=fresh();let photos=[],busy=false;
 const pressed=(id,v)=>qsa('button[data-v]',$ (id)).forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===v)));
 const read=()=>{
  [['title','ttl'],['top','top'],['text','txt'],['sign','sgn'],['greet','grt'],['place','plc'],['addr','adr'],['dress','drs']].forEach(([k,id])=>m[k]=$(id).value.trim());
  m.start=$('sdt').value?new Date($('sdt').value).getTime():0;m.end=0;
  if(m.start&&$('edt').value){const d=new Date(m.start),[h,min]=$('edt').value.split(':');d.setHours(+h,+min,0,0);if(d.getTime()<=m.start)d.setDate(d.getDate()+1);m.end=d.getTime();}
  m.font=FNT.some(x=>x[0]===$('fnt').value)?$('fnt').value:'script';m.formal=$('frm').value==='ty'?'ty':'vy';
  m.prog=qsa('.program-row',$('prog')).map(r=>[r.querySelector('.pt').value.trim(),r.querySelector('.px').value.trim()]).filter(p=>p[1]);
  m.rsvp={on:$('rsv').checked,by:$('rby').value?new Date($('rby').value+'T23:59:59').getTime():0,max:+$('rmx').value||1,q:$('rq').value.trim(),contact:$('rct').value.trim()};
  m.ext=parseExt($('ext').value);m.photos=photos.filter(p=>p.id).map(p=>p.id);
  $('txc').textContent=$('txt').value.length+' / 1000';$('rsvf').hidden=!m.rsvp.on;
  $('es').textContent=$('ext').value.trim()?(m.ext?'Плеер добавлен ✓':'Не похоже на ссылку Spotify, SoundCloud или YouTube.'):'';
  $('es').classList.toggle('err',!!$('ext').value.trim()&&!m.ext);
  showPlan(m,()=>{
    if(weddingDesign(m.style)){m.style='wedding';pressed('sty',m.style);}
    m.pro={};syncPremium();refresh(true);
    $('note').textContent=m.photos.length>3?'Оставьте до трёх фото для Free.':'Базовое оформление выбрано. Посмотрите результат перед отправкой.';
  });return m;
 };
 const save=()=>{const d={f:{},pro:m.pro,photos:m.photos,rsv:$('rsv').checked,occ:m.occ,sty:m.style,cols:m.cols,prog:qsa('.program-row',$('prog')).map(r=>[r.querySelector('.pt').value,r.querySelector('.px').value])};FIELDS.forEach(k=>d.f[k]=$(k).value);return ls.set(DRAFT,d);};
 const render=()=>{$('stage').replaceChildren(buildInvitation(read(),{prev:true,urls:photos.filter(p=>p.url).map(p=>p.url)}));};
 const later=debounce(render,150);
 const refresh=(now=false)=>{read();const saved=save();if(!saved)$('note').textContent='Не удалось сохранить черновик в этом браузере. Не закрывайте страницу до создания ссылки.';if(now)render();else later();};
 const setPh=()=>{const s=SAMPLE[m.occ];[['ttl','ttl'],['top','top'],['txt','txt'],['sgn','sgn'],['grt','grt'],['plc','plc'],['adr','adr'],['drs','drs']].forEach(([id,k])=>$(id).placeholder=s[k]||'');$('lvocc').textContent=OCC.find(x=>x[0]===m.occ)[1].toLowerCase();};
 const fontSync=()=>{pressed('fntp',$('fnt').value);pressed('fntx',$('fnt').value);if(FNT.findIndex(f=>f[0]===$('fnt').value)>=3)$('fntx').hidden=false;$('fmore').textContent=$('fntx').hidden?'Ещё шрифты +':'Скрыть шрифты −';$('fmore').setAttribute('aria-expanded',String(!$('fntx').hidden));};
 OCC.forEach(([k,n,ic])=>$('occ').append(el('button',{type:'button',dataset:{v:k},onclick:()=>{m.occ=k;pressed('occ',k);setPh();refresh(true);}},icon(ic),el('span',{text:n}))));
 const syncPremium=controls(()=>m,()=>refresh(true));
 STY.forEach(([k,n])=>{
  if(weddingDesign(k)) n+=' ✦ Premium';const sw=el('span',{class:'template-swatch',dataset:{style:k}},el('span',{text:'А & М'}),el('small',{text:'ПРИГЛАШЕНИЕ'}));$('sty').append(el('button',{type:'button',class:'template-option',dataset:{v:k},'aria-label':n,onclick:()=>{m.style=k;
  const preset={palace:['gold','stars'],lagoon:['glass','stars'],camellia:['gold','petals']}[k]||['',''];
  m.pro={...options(m.pro),surface:preset[0],effect:preset[1]};syncPremium();pressed('sty',k);refresh(true);}},sw,el('span',{text:n})));});
 FNT.forEach(([k,n,font],i)=>$(i<3?'fntp':'fntx').append(el('button',{type:'button',class:'chip',text:n,dataset:{v:k},style:{fontFamily:font},onclick:()=>{$('fnt').value=k;fontSync();refresh(true);}})));
 $('fntp').append(el('button',{type:'button',class:'chip',id:'fmore','aria-controls':'fntx',onclick:()=>{$('fntx').hidden=!$('fntx').hidden;$('fmore').textContent=$('fntx').hidden?'Ещё шрифты +':'Скрыть шрифты −';$('fmore').setAttribute('aria-expanded',String(!$('fntx').hidden));}}));
 qsa('button',$('frmp')).forEach(b=>b.addEventListener('click',()=>{$('frm').value=b.dataset.v;pressed('frmp',b.dataset.v);refresh(true);}));
 function addProg(t='',x='') {
  if($('prog').childElementCount>=10){toast('В программе может быть не больше 10 пунктов.');return;}
  const time=el('input',{class:'input pt',maxlength:8,placeholder:'15:00','aria-label':'Время пункта программы'}),text=el('input',{class:'input px',maxlength:100,placeholder:'Что будет происходить','aria-label':'Пункт программы'});
  time.value=t;text.value=x;
  const row=el('div',{class:'program-row'},time,text,el('button',{type:'button',class:'btn btn-ghost btn-icon','aria-label':'Убрать пункт программы',onclick:()=>{row.remove();refresh();}},icon('x')));
  time.addEventListener('input',()=>refresh());text.addEventListener('input',()=>refresh());$('prog').append(row);
 }
 function renderCols(){
  $('cols').replaceChildren(...m.cols.map((col,i)=>{const inp=el('input',{type:'color',value:col,'aria-label':'Цвет праздника '+(i+1),oninput:()=>{m.cols[i]=inp.value;refresh();}});return el('div',{class:'color-wrap'},inp,el('button',{type:'button','aria-label':'Убрать цвет '+(i+1),text:'×',onclick:()=>{m.cols.splice(i,1);renderCols();refresh();}}));}));
  if(m.cols.length<5)$('cols').append(el('button',{type:'button',class:'btn btn-secondary',text:'＋ Цвет',onclick:()=>{m.cols.push('#E94B70');renderCols();refresh();}}));
 }
 function renderThumbs(){
  $('thumbs').replaceChildren(...photos.filter(p=>p.url).map((p,i)=>el('div',{class:'photo-thumb'},el('img',{src:p.url,alt:'Фото '+(i+1)}),el('button',{type:'button','aria-label':'Убрать фото '+(i+1),text:'×',onclick:()=>{photos=photos.filter(x=>x!==p);URL.revokeObjectURL(p.url);renderThumbs();refresh(true);}}),el('small',{text:p.id?'Загружено':p.error?'Ошибка загрузки':'Загрузка…'}))));
  $('pb').disabled=busy||photos.length>=PHOTO_MAX;
 }
 $('pb').addEventListener('click',()=>$('pf').click());
 $('pf').addEventListener('change',async e=>{
  const all=[...e.target.files];e.target.value='';
  const room=PHOTO_MAX-photos.length;if(!room){$('ps').textContent='Можно добавить максимум 10 фото. Удалите одно, чтобы выбрать другое.';return;}
  const messages=[];if(all.length>room)messages.push('Можно добавить только 10 фото. Лишние файлы не выбраны.');
  busy=true;$('pb').disabled=true;$('mk').disabled=true;$('photo-progress').hidden=false;
  for(const f of all.slice(0,room)){
   if(!/^image\/(jpeg|png|webp|heic|heif)$/i.test(f.type)){messages.push('Файл «'+f.name+'» не подходит. Выберите JPEG, PNG, WebP или HEIC.');continue;}
   if(f.size>20*1024*1024){messages.push('Фото «'+f.name+'» больше 20 МБ. Уменьшите его перед загрузкой.');continue;}
   let p;
   try{
    const blob=await shrink(f);p={id:'',url:URL.createObjectURL(blob)};photos.push(p);renderThumbs();render();
    $('ps').textContent='Загружаем «'+f.name+'»…';$('photo-progress-bar').style.setProperty('--p','0%');
    const r=await upload(blob,'image/jpeg',progress=>$('photo-progress-bar').style.setProperty('--p',Math.round(progress*100)+'%'));
    if(!r.ok){p.error=true;messages.push(r.error+' Удалите фото и добавьте его заново.');}
    else p.id=r.id;
   }catch{messages.push('Не удалось открыть «'+f.name+'». Возможно, формат не поддерживается браузером. Сохраните фото как JPEG и попробуйте снова.');}
   renderThumbs();read();save();
  }
  busy=false;$('mk').disabled=false;$('photo-progress').hidden=true;renderThumbs();refresh(true);
  $('ps').textContent=messages.join(' ')||'Фото загружены и готовы к отправке ✓';$('ps').classList.toggle('err',!!messages.length);
 });
 $('addp').addEventListener('click',()=>{addProg();refresh();});
 $('exp').addEventListener('click',()=>{$('prog').replaceChildren();const ps=SAMPLE[m.occ].prog;ps.length?ps.forEach(p=>addProg(...p)):addProg();refresh(true);});
 $('fill').addEventListener('click',()=>{
  const s=SAMPLE[m.occ];[['top','top'],['ttl','ttl'],['txt','txt'],['sgn','sgn'],['grt','grt'],['plc','plc'],['adr','adr'],['drs','drs']].forEach(([id,k])=>$(id).value=s[k]);
  const d=new Date(Date.now()+30*86400000);d.setHours(s.prog.length?+s.prog[0][0].slice(0,2):16,0,0,0);$('sdt').value=localDate(d);$('edt').value='23:00';m.cols=[...s.cols];renderCols();$('prog').replaceChildren();s.prog.forEach(p=>addProg(...p));$('rsv').checked=true;refresh(true);toast('Пример добавлен. Сделайте его своим.');
 });
 $('clear').addEventListener('click',()=>{
  if(!confirm('Очистить всё приглашение и сохранённый черновик?'))return;
  FIELDS.forEach(k=>$(k).value='');$('fnt').value='script';$('frm').value='vy';$('rmx').value='2';$('rsv').checked=true;
  photos.forEach(p=>URL.revokeObjectURL(p.url));photos=[];m.cols=[];m.style='classic';pressed('sty',m.style);m.pro={};syncPremium();$('prog').replaceChildren();renderCols();renderThumbs();fontSync();pressed('frmp','vy');$('ps').textContent='';refresh(true);ls.del(DRAFT);
 });
 const showPreview=()=>{$('preview-stage').replaceChildren(envelope(read(),{prev:true,urls:photos.filter(p=>p.url).map(p=>p.url)}));openModal($('preview-dialog'));};
 $('pv').addEventListener('click',showPreview);$('preview-top').addEventListener('click',showPreview);
 FIELDS.forEach(k=>{$(k).addEventListener('input',()=>refresh());$(k).addEventListener('change',()=>refresh());});$('rsv').addEventListener('change',()=>refresh());
 $('invite-form').addEventListener('submit',async e=>{
  e.preventDefault();read();if(busy||$('mk').disabled)return;
  if(photos.some(p=>!p.id)){$('note').textContent='Не все фото загрузились. Удалите их и добавьте заново перед созданием ссылки.';return;}
  if($('ext').value.trim()&&!m.ext){$('ext').focus();$('note').textContent='Проверьте ссылку на песню или очистите поле.';return;}
  $('invite-form').inert=true;$('mk').disabled=true;$('mk').classList.add('is-loading');$('note').textContent='Бережно собираем приглашение…';
  try{if(await onCreate(JSON.parse(JSON.stringify(m)))) {
    ls.del(DRAFT);
    if(photos.length){
      photos.forEach(p=>URL.revokeObjectURL(p.url)); photos=[]; renderThumbs();render();
      $('ps').textContent='Фотографии сохранены в приглашении. Для следующей ссылки выберите фото заново.';
    }
  }}catch{$('note').textContent='Не удалось создать приглашение. Черновик сохранён, попробуйте ещё раз.';}
  finally{$('invite-form').inert=false;$('mk').disabled=false;$('mk').classList.remove('is-loading');}
 });
 const d=ls.get(DRAFT);
 if(d&&typeof d==='object'){
  m.pro=options(d.pro);photos=(Array.isArray(d.photos)?d.photos:[]).filter(id=>MID_RE.test(id)).slice(0,PHOTO_MAX).map(id=>({id,url:mediaUrl(id)}));
  renderThumbs();
  FIELDS.forEach(k=>{if(typeof d.f?.[k]==='string')$(k).value=d.f[k];});
  if(/T\d\d:\d\d$/.test(d.f?.edt||''))$('edt').value=d.f.edt.slice(-5);
  if(!FNT.some(f=>f[0]===$('fnt').value))$('fnt').value='script';
  $('rsv').checked=d.rsv!==false;
  if(OCC.some(x=>x[0]===d.occ))m.occ=d.occ;if(STY.some(x=>x[0]===d.sty))m.style=d.sty;
  m.cols=(Array.isArray(d.cols)?d.cols:[]).filter(x=>/^#[0-9a-f]{6}$/i.test(x)).slice(0,5);
  (Array.isArray(d.prog)?d.prog:[]).slice(0,10).filter(Array.isArray).forEach(p=>addProg(String(p[0]||'').slice(0,8),String(p[1]||'').slice(0,100)));
 }
 pressed('occ',m.occ);pressed('sty',m.style);pressed('frmp',$('frm').value);fontSync();renderCols();setPh();syncPremium();render();setupSteps();
 if(location.hash==='#wedding'){
   history.replaceState(null,'',location.pathname);
   if(!d || confirm('Заменить черновик свадебным примером?')){
     photos=[];renderThumbs();
     FIELDS.forEach(k=>$(k).value='');
     $('frm').value='vy'; $('rmx').value='2'; $('fnt').value='script'; fontSync(); pressed('frmp','vy');
     $('occ').querySelector('[data-v=wedding]').click();
     $('sty').querySelector('[data-v=wedding]').click(); $('fill').click();
   }
 }
 return {read};
}
async function shrink(file) {
 const url=URL.createObjectURL(file),im=new Image();
 try{
  await new Promise((resolve,reject)=>{im.onload=resolve;im.onerror=reject;im.src=url;});
  if(!im.naturalWidth||im.naturalWidth*im.naturalHeight>100000000)throw new Error('size');
  const k=Math.min(1,900/Math.max(im.width,im.height)),cv=document.createElement('canvas');cv.width=Math.max(1,Math.round(im.width*k));cv.height=Math.max(1,Math.round(im.height*k));
  const cx=cv.getContext('2d');cx.fillStyle='#fff';cx.fillRect(0,0,cv.width,cv.height);cx.drawImage(im,0,0,cv.width,cv.height);
  for(const q of [.82,.67,.52,.4]){const b=await new Promise(resolve=>cv.toBlob(resolve,'image/jpeg',q));if(b&&b.size<=500*1024)return b;}
  throw new Error('size');
 }finally{URL.revokeObjectURL(url);}
}
