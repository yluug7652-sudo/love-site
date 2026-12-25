import { extras } from '../premium/catalog.js';
import { $, el, ls } from '../core/dom.js';
import { call, ID_RE } from '../core/api.js';
import { openModal } from '../core/ui.js';
import { decode, decName, T } from './model.js';
import { envelope } from './render.js';

export async function initGuest(){
 document.body.classList.add('viewer');$('gft').hidden=false;
 $('stage').replaceChildren(el('p',{class:'guest-message muted',role:'status',text:'Открываем приглашение…'}));
 const h=location.hash.slice(1);let m,id='',guest='';
 if(h.startsWith('i-')){
  const parts=h.slice(2).split('.');id=parts[0];guest=parts[1]?decName(parts[1]):'';
  if(ID_RE.test(id)){
   const r=await call('/api/cards?id='+encodeURIComponent(id),{retry:1});
   if(!r.ok){showError(r.status===404?'Это приглашение удалено, или ссылка скопирована не полностью.':r.error,!r.status||r.status>=500||r.status===429);return;}
   m=decode(r.data.data);
  }
 }else m=decode(h.slice(2));
 if(!id&&m&&extras(m).length)m=null;
 if(!m){showError('Не удалось прочитать приглашение. Возможно, ссылка скопирована не полностью.');return;}
 document.body.classList.toggle('unbranded',!!m.pro?.hide);
 document.title='Для вас приглашение — LOVE CARDS';
 if(!id)$('stage').before(el('p',{class:'hint fallback-note',text:T(m,'Это резервная ссылка: ответы гостей и жалобы недоступны. Свяжитесь с организатором напрямую.','Это резервная ссылка: ответы гостей и жалобы недоступны. Свяжись с организатором напрямую.')}));
 $('stage').replaceChildren(envelope(m,{id,guest},async()=>{
  if(!id||ls.raw('op-'+id)||ls.raw('mine-'+id))return;
  const r=await call('/api/react',{method:'POST',body:{id,type:'open'},retry:1});
  if(r.ok)ls.set('op-'+id,'1');
 }));
 const report=$('rpt');report.hidden=!id;
 const sync=()=>{const done=!!ls.raw('rp-'+id);report.disabled=done;report.textContent=done?'Жалоба отправлена ✓':'Пожаловаться на приглашение';};
 sync();
 report.addEventListener('click',()=>{$('report-form').reset();$('rmsg').textContent='';openModal($('rdlg'));});
 $('report-form').addEventListener('submit',async e=>{
  e.preventDefault();if(!id||ls.raw('rp-'+id))return;
  const reason=document.querySelector('input[name="rr"]:checked')?.value;if(!reason)return;
  $('rsend').disabled=true;const r=await call('/api/report',{method:'POST',body:{id,reason,text:$('rtxt').value}});
  $('rsend').disabled=false;
  if(r.ok){ls.set('rp-'+id,'1');sync();$('rmsg').textContent='Спасибо. Мы проверим приглашение.';$('rdlg').close();}
  else $('rmsg').textContent=r.error;
 });
}
function showError(text,retry=false){$('stage').replaceChildren(el('div',{class:'panel guest-message'},el('h1',{class:'h2',text:'Приглашение недоступно'}),el('p',{class:'hint',text}),retry?el('button',{type:'button',class:'btn btn-primary',text:'Повторить',onclick:()=>location.reload()}):null,el('a',{class:'btn btn-secondary',href:'/invite',text:'Создать приглашение'})));$('rpt').hidden=true;}
