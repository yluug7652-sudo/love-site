import { isStudioOwner, publish } from '../premium/studio.js';
import { extras } from '../premium/catalog.js';
import { authorize } from '../premium/ui.js';
import { track, creationError } from '../analytics.js';
import { $, el, ls, rand62 } from '../core/dom.js';
import { call, ID_RE, KEY_RE } from '../core/api.js';
import { getMine, addMine, removeMine, onMine } from '../core/store.js';
import { copyText, shareLinks, toast } from '../core/ui.js';
import { qrCanvas } from '../core/qr.js';
import { OCC, encode, encName } from './model.js';

const urlFor=id=>location.origin+'/invite#i-'+id;
const AL={yes:'придёт',maybe:'возможно',no:'не сможет'};
function guestText(j){return 'Придут: '+j.sum.yes+' ('+j.sum.people+' чел.), возможно: '+j.sum.maybe+', не смогут: '+j.sum.no+'\n'+j.items.map(it=>it.n+' — '+(AL[it.a]||it.a)+(it.a==='yes'&&it.g>1?' ('+it.g+' чел.)':'')+(it.q?' | '+it.q:'')+(it.c?' | '+it.c:'')).join('\n');}
function drawGuests(j,sum,list){
 sum.replaceChildren(...['Придут: '+j.sum.yes+' ('+j.sum.people+' чел.)','Возможно: '+j.sum.maybe,'Не смогут: '+j.sum.no].map(text=>el('span',{text})));
 list.replaceChildren(...j.items.map(it=>{const li=el('li',{text:it.n+' — '+(AL[it.a]||it.a)+(it.a==='yes'&&it.g>1?' ('+it.g+' чел.)':'')});const ex=[it.q?'Ответ на вопрос: '+it.q:'',it.c?'Комментарий: '+it.c:''].filter(Boolean).join(' · ');if(ex)li.append(el('small',{text:ex}));return li;}));
 if(!j.items.length)list.append(el('li',{text:'Пока никто не ответил. Первое «С радостью!» ещё впереди.'}));
}
export function initOrganizer(){
 let pending=null,cur=null,lastGuests=null,poll=0,personal=[];
 const refresh=async()=>{
  if(!cur?.id||document.hidden)return;
  const snapshot=cur;
  const [react,guests]=await Promise.all([call('/api/react?id='+cur.id,{key:cur.key}),call('/api/rsvp?id='+cur.id,{key:cur.key})]);
  if(cur!==snapshot)return;
  $('rxs').textContent=react.ok?'Открытий приглашения: '+react.data.o:react.error;
  if(guests.ok){lastGuests=guests.data;drawGuests(guests.data,$('gsum'),$('glist'));$('guest-error').textContent='';}
  else $('guest-error').textContent=guests.error;
 };
 async function deleteInvite(e) {
  if(!confirm('Удалить приглашение «'+(e.name||'без названия')+'»? Ссылка перестанет открываться, фото и ответы гостей будут стёрты.'))return false;
  const r=await call('/api/cards?id='+encodeURIComponent(e.id),{method:'DELETE',key:e.key});
  if(r.ok||r.status===404){removeMine(e.id);if(cur?.id===e.id){cur=null;clearInterval(poll);$('share').hidden=true;}toast('Приглашение удалено.');return true;}
  toast(r.error,'err');return false;
 }
 function renderMine(){
  const items=getMine().filter(e=>e.inv);$('mysum').textContent='Мои приглашения ('+items.length+')';$('mine').replaceChildren();
  if(!items.length){$('mine').append(el('p',{class:'hint',text:'Здесь появятся созданные на этом устройстве приглашения.'}));return;}
  items.forEach(e=>{
   const row=el('div',{class:'mine-row'}),detail=el('div',{hidden:true}),sum=el('div',{class:'guest-summary'}),list=el('ul',{class:'guest-list'}),err=el('p',{class:'hint',role:'status'});
   detail.append(sum,list,err);row.append(el('strong',{text:e.name||'Без названия'}),el('small',{text:(e.kind||'Приглашение')+' · '+new Date(e.ts).toLocaleDateString('ru-RU')}));
   const actions=el('div',{class:'mine-actions'},el('a',{class:'btn btn-secondary',href:urlFor(e.id),target:'_blank',rel:'noopener',text:'Открыть'}),el('button',{class:'btn btn-secondary',type:'button',text:'Копировать',onclick:()=>copyText(urlFor(e.id))}));
   if(e.key){
    let timer=0;
    const load=async()=>{if(detail.hidden||document.hidden||!detail.isConnected)return;const r=await call('/api/rsvp?id='+encodeURIComponent(e.id),{key:e.key});if(r.ok){drawGuests(r.data,sum,list);err.textContent='';}else err.textContent=r.error;};
    actions.append(el('button',{class:'btn btn-secondary',type:'button',text:'Гости',onclick:()=>{detail.hidden=!detail.hidden;clearInterval(timer);if(!detail.hidden){load();timer=setInterval(()=>{if(!detail.isConnected)clearInterval(timer);else load();},20000);}}}),el('button',{class:'btn btn-danger',type:'button',text:'Удалить',onclick:()=>deleteInvite(e)}));
   }
   row.append(actions,detail);$('mine').append(row);
  });
 }
 $('cp').addEventListener('click',()=>cur&&copyText(cur.link,$('cp')));
 $('lk').addEventListener('focus',()=>$('lk').select());
 if(navigator.share){$('sh').hidden=false;$('sh').addEventListener('click',()=>cur&&navigator.share({title:cur.title,url:cur.link}).catch(()=>{}));}
 $('gcopy').addEventListener('click',()=>lastGuests?copyText(guestText(lastGuests)):toast('Пока нет загруженного списка гостей.'));
 $('pmk').addEventListener('click',()=>{
  if(!cur?.id)return;
  const names=[...new Set($('pnames').value.split('\n').map(s=>s.trim().replace(/\s+/g,' ').slice(0,40)).filter(Boolean))].slice(0,100);
  personal=names.map(n=>[n,cur.link+'.'+encName(n)]);
  $('plist').replaceChildren(...personal.map(([n,u])=>el('li',{},el('span',{text:n}),el('button',{class:'btn btn-secondary',type:'button',text:'Копировать',onclick:()=>copyText(u)}))));
  if(!names.length)toast('Добавьте хотя бы одно имя.');
 });
 $('pall').addEventListener('click',()=>{if(!personal.length)$('pmk').click();if(personal.length)copyText(personal.map(([n,u])=>n+': '+u).join('\n'));});
 $('del').addEventListener('click',()=>cur?.id&&deleteInvite({...cur,name:cur.title}));
 onMine(renderMine);renderMine();
 addEventListener('pagehide',()=>clearInterval(poll));
 return async function create(m){
  const data=encode(m);
  if(pending?.data!==data)pending={data,rid:rand62(43)};
  if(!await authorize(m,pending)){$('note').textContent='Создание отменено. Можно продолжить редактирование.';return;}
  const r=await publish(pending);
  if(r.status===402)delete pending.code;
  if(!r.ok)creationError(r.status);
  let id='',key='';
  if(r.ok&&ID_RE.test(r.data?.id)&&KEY_RE.test(r.data?.key)){id=r.data.id;key=r.data.key;}
  else if(isStudioOwner || extras(m).length || m.photos.length || (r.status!==0&&r.status!==503)){
   $('note').textContent=r.data?.error==='media_missing'?'Некоторые фото уже недоступны. Удалите их из приглашения и добавьте заново.':r.error||'Сервер вернул неполный ответ. Попробуйте ещё раз.';
   toast($('note').textContent,'err');return;
  }
  clearInterval(poll);lastGuests=null;personal=[];$('plist').replaceChildren();$('pnames').value='';$('gsum').replaceChildren();$('glist').replaceChildren();
  const link=id?urlFor(id):location.origin+'/invite#j-'+data;
  cur={id,key,link,title:m.title};$('lk').value=link;$('open-link').href=link;$('share').hidden=false;$('nolink').hidden=!!id;
  $('note').textContent=id?'Готово! Отправьте приглашение гостям.':r.error+' Создана резервная ссылка без ответов гостей и жалоб.';
  $('shr').replaceChildren(...shareLinks(link,m.title+': приглашение'));
  $('gbox').hidden=!id;$('pers').hidden=!id;$('del').hidden=!id;$('rxs').hidden=!id;$('qr').replaceChildren();
  try{const cv=qrCanvas(link);$('qr').append(cv,el('a',{href:cv.toDataURL('image/png'),download:'qr-priglashenie.png',text:'Скачать QR-код · PNG'}));}
  catch{$('qr').append(el('p',{class:'hint',text:'Ссылка слишком длинная для QR-кода. Скопируйте её целиком.'}));}
  if(id){ls.set('mine-'+id,'1');const saved=addMine({id,key,name:m.title,kind:OCC.find(x=>x[0]===m.occ)?.[1]||'Приглашение',ts:Date.now(),inv:true});if(!saved)$('note').textContent='Ссылка создана, но ключ не сохранился. Для доступа к ответам оставьте вкладку открытой.';refresh();poll=setInterval(refresh,20000);}
  $('share').scrollIntoView({behavior:'smooth',block:'start'});
  if(id){pending=null;track('complete','invite');}
  return !!id;
 };
}
