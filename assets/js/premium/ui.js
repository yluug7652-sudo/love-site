import { isStudioOwner } from './studio.js';
import { liquid } from './liquid.js';
import { $, el, reduceMotion } from '../core/dom.js';
import { extras, options, PRICE } from './catalog.js';
const price = PRICE/100+' ₽';
const button=(text,onclick,cls='btn-secondary')=>el('button',{type:'button',class:'btn '+cls,text,onclick});
function panel(title,subtitle) {
  const d=el('dialog',{class:'modal atelier-dialog','aria-labelledby':'atelier-title'});
  const close=button('×',()=>d.close(),'atelier-x');
  close.setAttribute('aria-label','Закрыть');
  const content=el('div',{class:'atelier-content'});
  d.append(el('div',{class:'atelier-head'},close,el('small',{text:'✦   L O V E   C A R D S   ✦'}),
    el('h2',{id:'atelier-title',text:title}),el('p',{text:subtitle})),content);
  d.addEventListener('close',()=>d.remove(),{once:true});
  d.addEventListener('click',e=>{ if(e.target===d && (e.clientX<d.getBoundingClientRect().left || e.clientY<d.getBoundingClientRect().top || e.clientX>d.getBoundingClientRect().right || e.clientY>d.getBoundingClientRect().bottom)) d.close(); });
  document.body.append(d);
  return {d,content};
}
export function compare(go) {
  const {d,content}=panel('Premium','Один подарок · '+price+' · без подписки');
  const rows=[
    ['','Free','Premium'],['Цена за подарок','0 ₽',price],['Шаблоны','Базовые','+15 авторских'],
    ['Фото в галерее','До 3','До 10'],['Голос в подарке','15 секунд','60 секунд'],
    ['Приглашения','8 стилей','+3 свадебных'],['Отделка','Стандартная','+ золото и два вида стекла'],
    ['Эффекты открытия','Базовые','+ звёзды и лепестки'],['Подпись сайта','Есть','Можно скрыть']
  ];
  content.append(el('table',{'aria-label':'Сравнение тарифов'},el('tbody',{},...rows.map((row,i)=>el('tr',{},...row.map((text,j)=>el(i&&j?'td':'th',{text,scope:i&&!j?'row':!i?'col':null})))))),
    el('p',{class:'hint',text:'Короткая ссылка, QR-код, реакции и ответы гостей бесплатны. Предпросмотр доступен всем. Для публикации Premium нужен код. Владелец может создать ссылку через админку. Оплата отключена.'}),
    button(go?'Выбрать шаблон Premium':'Вернуться в редактор',()=>{d.close();go?.();},'atelier-btn'));
  d.showModal();
}
export function controls(model,changed) {
  const host=$('atelier-settings');
  const choices=(label,key,list)=>{
    const select=el('select',{class:'input',onchange:()=>update(key,select.value)},list.map(([value,text])=>el('option',{value,text})));
    host.append(el('label',{},label,select));
    return select;
  };
  function update(key,value) {
    const m=model();
    m.pro={...options(m.pro),[key]:value};
    sync();changed();
  }
  host.append(el('div',{class:'atelier-top'},el('strong',{text:'✦ Premium'}),button('Сравнить тарифы',()=>compare(),'btn-ghost btn-sm')));
  const sample=el('button',{type:'button',class:'liquid-sample',dataset:{surface:'liquid'},
    onclick:()=>update('surface',model().pro?.surface==='liquid'?'':'liquid')},
    el('span',{class:'liquid-sample-name',text:'Жидкое стекло'}),
    el('span',{class:'liquid-sample-state'}));
  liquid(sample);
  host.append(sample);
  const surface=choices('Отделка','surface',[['','Обычная'],['gold','Сусальное золото'],['glass','Матовое стекло'],['liquid','Жидкое стекло']]);
  const effect=choices('При открытии','effect',[['','Обычный эффект'],['stars','Звёздный дождь'],['petals','Вальс лепестков']]);
  const hide=el('input',{type:'checkbox',id:'hide-brand',onchange:()=>update('hide',hide.checked)});
  host.append(el('label',{class:'atelier-check'},hide,'Скрыть подпись LOVE CARDS'),
    el('small',{class:'hint',text:isStudioOwner?'Для вас все варианты доступны без кода.':'Примерка бесплатна. Для ссылки с дополнительными опциями нужен код Premium.'}));
  function sync(){
    const p=options(model().pro);
    const active=p.surface==='liquid';
    sample.setAttribute('aria-pressed',String(active));
    sample.querySelector('.liquid-sample-state').textContent=active?'✓ Выбрано':'Примерить';
    surface.value=p.surface; effect.value=p.effect;hide.checked=p.hide;
  }
  return sync;
}
export function showPlan(m,reset) {
  const reasons=extras(m), box=$('atelier-plan');
  if(isStudioOwner){
    box.hidden=false;
    box.textContent=reasons.length ? '✦ Premium без кода · '+reasons.join(', ')+'.' : 'Базовое оформление · доступен весь Premium.';
    return;
  }
  box.hidden=!reasons.length;
  box.textContent=reasons.length?'✦ Premium · '+price+' за подарок. Для ссылки нужен код. Выбрано — '+reasons.join(', ')+'.':'';
  if (!reasons.length) return;
  const media=(m.photos?.length>3 || (m.voice && m.pro?.long));
  if (media) box.append(el('span',{class:'atelier-free',text:'Для Free оставьте до 3 фото в галерее и до 15 секунд голоса.'}));
  if (extras({...m,photos:[],voice:''}).length) {
    box.append(button(media?'Убрать оформление Premium':'Вернуться на Free',()=>{
      if(confirm('Перейти на базовое оформление с подписью LOVE CARDS? Текст и медиа сохранятся.')) reset();
    },'btn-secondary btn-sm atelier-free'));
  }
}
export function authorize(m,body) {
  const selected=extras(m);
  if (isStudioOwner || !selected.length || body.code) return true;
  return new Promise(resolve=>{
    const {d,content}=panel('Сохранить с Premium',price+' за одну ссылку · без подписки');
    const code=el('input',{class:'input',id:'atelier-code',autocomplete:'off',autocapitalize:'none',spellcheck:'false',required:true,placeholder:'Вставьте код из 24 символов'});
    const form=el('form',{},el('p',{text:'В подарке — '+selected.join(', ')+'.'}),
      el('p',{class:'hint',text:'Оплата пока отключена. Для публикации введите одноразовый код от команды LOVE CARDS. Деньги не списываются.'}),
      el('label',{},'Код Premium',code),el('button',{class:'btn atelier-btn',type:'submit',text:'Активировать и получить ссылку'}),
      button('Вернуться к редактированию',()=>d.close(),'btn-ghost'));
    code.oninput=()=>code.setCustomValidity('');
    form.onsubmit=e=>{
      e.preventDefault();
      if(!/^[A-Za-z0-9]{24}$/.test(code.value.trim())){
        code.setCustomValidity('Проверьте код. В нём 24 латинские буквы и цифры.');
        code.reportValidity();return;
      }
      body.code=code.value.trim();code.value='';d.close();
    };
    content.append(form,el('p',{class:'hint',text:'Для бесплатной ссылки выберите базовый шаблон, обычные эффекты и подпись сайта. Оставьте до 3 фото в галерее и до 15 секунд голоса.'}));
    d.addEventListener('close',()=>resolve(!!body.code),{once:true});
    d.showModal();
  });
}
export function reveal(host,p) {
  const effect=options(p).effect;
  if (!effect||reduceMotion()) return;
  const layer=el('div',{class:'atelier-fall '+effect,'aria-hidden':true});
  for(let i=0;i<24;i++) {
    const node=el('i',{text:effect==='stars'?'✦':''});
    node.style.cssText='left:'+((i*37)%99)+'%;animation-delay:'+((i*53)%100)/100+'s;font-size:'+(13+i%4*5)+'px';
    layer.append(node);
  }
  host.append(layer);setTimeout(()=>layer.remove(),3700);
}
