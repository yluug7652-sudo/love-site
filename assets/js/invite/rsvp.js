import { track } from '../analytics.js';
import { el, ls, plural } from '../core/dom.js';
import { call } from '../core/api.js';
import { T } from './model.js';

export function buildRsvp(m,o) {
 const w=el('form',{class:'inv-rsvp'}), status=el('p',{class:'hint',role:'status','aria-live':'polite'});
 w.append(el('h3',{text:T(m,'Вы придёте?','Ты придёшь?')}));
 const closed=!!m.rsvp.by&&Date.now()>m.rsvp.by;
 if(m.rsvp.by)w.append(el('p',{class:'hint',text:closed?'Приём ответов закончился.':T(m,'Пожалуйста, ответьте до ','Ответь, пожалуйста, до ')+new Date(m.rsvp.by).toLocaleDateString('ru-RU')}));
 if(!o.id&&!o.prev){w.append(el('p',{text:T(m,'Ответы по этой ссылке недоступны. Свяжитесь с организатором.','Ответы по этой ссылке недоступны. Свяжись с организатором.')}));return w;}
 const prev=ls.get('rv-'+o.id,{})||{};
 let ans=['yes','maybe','no'].includes(prev.a)?prev.a:'';
 const field=(text,input)=>{const l=el('label',{class:'field'},el('span',{class:'label',text}),input);w.append(l);return input;};
 const nm=field(T(m,'Ваше имя','Твоё имя'),el('input',{class:'input',maxlength:40,autocomplete:'name',required:true,'aria-label':T(m,'Ваше имя','Твоё имя')}));
 nm.value=o.guest||prev.n||'';
 const choices=el('div',{class:'rsvp-choices',role:'group','aria-label':'Ответ на приглашение'});
 const gs=el('select',{class:'select','aria-label':'Сколько человек придёт'});
 for(let i=1;i<=m.rsvp.max;i++)gs.append(el('option',{value:i,text:i===1?'Только я':i+' '+plural(i,['человек','человека','человек'])}));
 const gw=el('label',{class:'field'},el('span',{class:'label',text:'Сколько человек придёт'}),gs);
 const sync=()=>{[...choices.children].forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.a===ans)));gw.hidden=!(m.rsvp.max>1&&ans&&ans!=='no');};
 [['yes','С радостью!'],['maybe','Ещё не знаю'],['no','Не получится']].forEach(([a,text])=>choices.append(el('button',{type:'button',class:'btn',text,dataset:{a},onclick:()=>{ans=a;sync();}})));
 w.append(choices,gw);sync();
 const qi=m.rsvp.q?field(m.rsvp.q,el('input',{class:'input',maxlength:200,'aria-label':m.rsvp.q})):null;
 const cm=field('Комментарий',el('textarea',{class:'textarea',maxlength:200,placeholder:'Необязательно','aria-label':'Комментарий'}));
 const send=el('button',{class:'btn btn-primary btn-block',type:'submit',text:'Отправить ответ',disabled:closed});
 if(prev.a)status.textContent=T(m,'Вы уже ответили. Можно изменить ответ.','Ты уже ответил(а). Можно изменить ответ.');
 w.append(send,status);
 w.addEventListener('submit',async e=>{
  e.preventDefault();
  if(o.prev){status.textContent='В предпросмотре ответы не отправляются.';return;}
  if(!nm.value.trim()){status.textContent=T(m,'Напишите, пожалуйста, ваше имя.','Напиши, пожалуйста, своё имя.');nm.focus();return;}
  if(!ans){status.textContent=T(m,'Выберите ответ.','Выбери ответ.');return;}
  send.disabled=true;
  const latest=ls.get('rv-'+o.id,{})||{};
  const r=await call('/api/rsvp',{method:'POST',body:{id:o.id,name:nm.value.trim(),a:ans,g:ans==='no'?1:+gs.value,q:qi?.value||'',c:cm.value,t:latest.t||undefined}});
  send.disabled=false;
  if(!r.ok){
   const errors={name_taken:'С этим именем уже ответили с другого устройства. '+T(m,'Используйте другое имя или свяжитесь с организатором.','Используй другое имя или свяжись с организатором.'),closed:'Приём ответов закончился.',rsvp_off:'Организатор выключил приём ответов.',full:T(m,'Список гостей переполнен. Свяжитесь с организатором.','Список гостей переполнен. Свяжись с организатором.')};
   status.textContent=errors[r.data?.error]||r.error;
   if([403,410,451].includes(r.status))send.disabled=true;
   status.className='hint err';return;
  }
  track('rsvp','sent');
  ls.set('rv-'+o.id,{n:nm.value.trim(),a:ans,t:r.data.t});
  status.className='hint ok'; status.textContent=ans==='no'?'Спасибо за ответ. Жаль, что не получится.':T(m,'Ответ отправлен. Ждём вас!','Ответ отправлен. Ждём тебя!');
 });
 return w;
}
