import { liquid } from '../premium/liquid.js';
import { reveal } from '../premium/ui.js';
import { el, icon } from '../core/dom.js';
import { mediaUrl } from '../core/api.js';
import { FNT, SAMPLE, T, okExt } from './model.js';
import { buildRsvp } from './rsvp.js';

export function downloadIcs(m,id='') {
 const pad=n=>String(n).padStart(2,'0'),f=t=>{const d=new Date(t);return d.getUTCFullYear()+pad(d.getUTCMonth()+1)+pad(d.getUTCDate())+'T'+pad(d.getUTCHours())+pad(d.getUTCMinutes())+'00Z';},esc=t=>String(t||'').replace(/([\\;,])/g,'\\$1').replace(/\r?\n/g,'\\n');
 const txt=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//LOVE CARDS//RU','BEGIN:VEVENT','UID:'+(id||'draft'+m.start)+'@love-cards','DTSTAMP:'+f(Date.now()),'DTSTART:'+f(m.start),'DTEND:'+f(m.end||m.start+10800000),'SUMMARY:'+esc(m.title),'LOCATION:'+esc([m.place,m.addr].filter(Boolean).join(', ')),'DESCRIPTION:'+esc([m.text,m.dress?'Дресс-код: '+m.dress:''].filter(Boolean).join('\n')),'END:VEVENT','END:VCALENDAR'].join('\r\n');
 const u=URL.createObjectURL(new Blob([txt],{type:'text/calendar;charset=utf-8'})),a=el('a',{href:u,download:'priglashenie.ics'});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000);
}
function music(x) {
 const e=okExt(x);if(!e)return null;
 const f=el('iframe',{title:'Музыка праздника',loading:'lazy',allow:'autoplay; encrypted-media; clipboard-write',referrerpolicy:'strict-origin-when-cross-origin'});
 if(e[0]==='sp'){f.src='https://open.spotify.com/embed/'+e[1]+'?theme=0';f.height=e[1].startsWith('track')?152:352;}
 else if(e[0]==='yt'){f.src='https://www.youtube-nocookie.com/embed/'+e[1];f.allowFullscreen=true;f.style.aspectRatio='16/9';}
 else{f.src='https://w.soundcloud.com/player/?url='+encodeURIComponent('https://soundcloud.com/'+e[1])+'&color=%23d92d55&auto_play=false&hide_related=true&show_comments=false';f.height=166;}
 return f;
}
export function buildInvitation(m,o={}) {
 const c=el('article',{class:'inv-paper',dataset:{style:m.style,font:m.font,surface:m.pro?.surface||''}});
 liquid(c);
 c.style.setProperty('--hf',(FNT.find(f=>f[0]===m.font)||FNT[0])[2]);
 const sm=SAMPLE[m.occ]||SAMPLE.other;
 const put=(tag,cls,value,placeholder)=>{if(value||o.prev&&placeholder){const e=el(tag,{class:cls+(!value?' placeholder':''),text:value||placeholder});c.append(e);return e;}};
 const sec=text=>c.append(el('h3',{class:'paper-section',text}));
 put('p','paper-top',m.top,sm.top);put('h2','paper-title',m.title,sm.ttl);
 c.append(el('div',{class:'paper-ornament','aria-hidden':true},el('span'),icon(m.style==='wedding'?'heart':'sparkle'),el('span')));
 if(o.guest)c.append(el('p',{class:'paper-for',text:'Для: '+o.guest}));
 if(m.start){
  const d=new Date(m.start),tm=t=>new Date(t).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
  c.append(el('div',{class:'paper-date'},el('span',{text:d.toLocaleDateString('ru-RU',{weekday:'long'})}),el('b',{text:d.getDate()}),el('span',{text:tm(m.start)})),el('p',{class:'paper-month',text:d.toLocaleDateString('ru-RU',{month:'long',year:'numeric'})}));
  if(m.end)c.append(el('p',{class:'paper-end',text:'до '+(new Date(m.end).toDateString()===d.toDateString()?'':new Date(m.end).toLocaleDateString('ru-RU',{day:'numeric',month:'long'})+', ')+tm(m.end)}));
  const countdown=el('div',{class:'countdown'}),state=el('p',{class:'paper-top'});
  const vals=['дней','часов','минут','секунд'].map(text=>{const n=el('b',{text:'0'});countdown.append(el('div',{},n,el('small',{text})));return n;});
  const tick=()=>{const s=Math.max(0,Math.floor((m.start-Date.now())/1000));countdown.hidden=!s;state.hidden=!!s;state.textContent=Date.now()>(m.end||m.start+10800000)?'Праздник уже прошёл':'Праздник уже идёт!';[Math.floor(s/86400),Math.floor(s%86400/3600),Math.floor(s%3600/60),s%60].forEach((v,i)=>vals[i].textContent=v);};
  tick();const timer=setInterval(()=>{if(!c.isConnected){clearInterval(timer);return;}tick();},1000);
  c.append(countdown,state,el('div',{class:'paper-buttons'},el('button',{type:'button',class:'btn btn-secondary',text:'Добавить в календарь',onclick:()=>downloadIcs(m,o.id)})));
 }else put('p','paper-date-placeholder','','Дата и время появятся здесь');
 const greeting=(m.greet||'').split('{имя}').join(o.guest||T(m,'гость','друг'));
 if(greeting)c.append(el('p',{class:'paper-greeting',text:greeting}));
 put('p','paper-text',m.text,sm.txt);
 if(m.place||m.addr||o.prev){
  sec('Место');put('p','paper-place',m.place,sm.plc||'Место праздника');put('p','paper-address',m.addr,sm.adr||'Адрес появится здесь');
  if(m.addr||m.place){const q=encodeURIComponent(m.addr||m.place);c.append(el('div',{class:'paper-buttons'},...([['Яндекс Карты','https://yandex.ru/maps/?text='+q],['Google Maps','https://www.google.com/maps/search/?api=1&query='+q]].map(([text,href])=>el('a',{class:'btn btn-secondary',text,href,target:'_blank',rel:'noopener'})))));}
 }
 if(m.prog.length){sec('Программа');c.append(el('ul',{class:'paper-program'},...m.prog.map(p=>el('li',{},el('time',{text:p[0]||'•'}),el('span',{text:p[1]})))));}
 if(m.dress||m.cols.length){sec('Дресс-код');put('p','paper-dress',m.dress);c.append(el('div',{class:'paper-colors'},...m.cols.map(col=>el('span',{style:{backgroundColor:col},role:'img','aria-label':'Цвет '+col}))));}
 const urls=o.urls||m.photos.map(mediaUrl);
 if(urls.length)c.append(el('div',{class:'paper-photos'},...urls.map((src,i)=>el('img',{src,alt:'Фото праздника '+(i+1),loading:'lazy'}))));
 if(m.ext){const player=music(m.ext);if(player)c.append(player);}
 if(m.rsvp.on)c.append(buildRsvp(m,o));
 if(m.rsvp.contact)c.append(el('p',{class:'paper-contact',text:'Организатор: '+m.rsvp.contact}));
 put('p','paper-sign',m.sign,sm.sgn);
 return c;
}
export function envelope(m,o,onOpen) {
 const shell=el('div',{class:'envelope-scene',dataset:{style:m.style,surface:m.pro?.surface||''}});
 liquid(shell);
 const name=o.guest?o.guest+', ':'';
 shell.append(el('p',{class:'envelope-intro',text:name+T(m,'для вас приглашение','для тебя приглашение')}));
 const env=el('div',{class:'envelope','aria-hidden':true},el('div',{class:'envelope-lining'}),el('div',{class:'envelope-letter',text:m.title||'Приглашение'}),el('div',{class:'envelope-fold'}),el('div',{class:'envelope-flap'}));
 const seal=el('button',{class:'envelope-seal',type:'button','aria-label':'Открыть конверт'},icon('heart'));
 seal.addEventListener('click',()=>{seal.disabled=true;shell.classList.add('is-open');onOpen?.();setTimeout(()=>{const paper=buildInvitation(m,o);shell.replaceWith(paper);reveal(paper,m.pro);},matchMedia('(prefers-reduced-motion: reduce)').matches?0:650);});
 env.append(seal);env.removeAttribute('aria-hidden');shell.append(env,el('p',{class:'hint',text:T(m,'Нажмите на печать, чтобы открыть','Нажми на печать, чтобы открыть')}));
 return shell;
}
