import { enterStudio, leaveStudio } from './premium/studio.js';
import { FORMATS } from './card/data.js';
import { $, el, icon, ls } from './core/dom.js';
import { call, ID_RE, MID_RE, mediaUrl } from './core/api.js';
import { decodeArr } from './core/codec.js';
import { initCommon, openModal, toast } from './core/ui.js';

initCommon();
// Legal and not-found pages reuse only the shared theme/header initialization.
if ($('login-form')) {
leaveStudio();
function openOwner(url){
  if (!enterStudio(token)) {
    status('Войдите заново и разрешите хранение данных вкладки, чтобы открыть редактор.',true);
    return;
  }
  location.assign(url);
}
const gifts=[...FORMATS,{k:'invite',n:'Приглашение',ic:'mail'}];
for(const {k,n,ic} of gifts) {
  const b=el('button',{type:'button',dataset:{format:k}},icon(ic),el('span',{text:n}));
  b.onclick=()=>{
    if(k==='invite')return openOwner('/invite');
    if(ls.get('owner-card-draft') && !confirm('Начать новый подарок вместо черновика владельца? Чтобы вернуться к черновику, нажмите «Отмена», затем «Продолжить подарок».'))return;
    openOwner('/#create-'+k);
  };
  $('owner-formats').append(b);
}
$('resume-card').onclick=()=>openOwner('/#create');
$('resume-inv').onclick=()=>openOwner('/invite');
function showDrafts(){
  $('resume-card').hidden=!ls.get('owner-card-draft');
  $('resume-inv').hidden=!ls.get('owner-inv-draft');
}
addEventListener('pageshow',e=>{
  if(e.persisted)location.reload();
});
$('copy-code').onclick=async()=>{
  const field=$('issued-code');
  field.select();
  try {
    await navigator.clipboard.writeText(field.value);
    $('code-status').textContent='Код скопирован. Передайте его автору подарка.';
  } catch {
    field.focus();field.select();
    $('code-status').textContent='Код выделен. Выберите «Копировать» на устройстве.';
  }
};
const reasons = {harass:'Оскорбления или травля',adult:'Неприличное содержимое',private:'Личные данные или фото без согласия',spam:'Спам или реклама',other:'Другое'};
const features = {voice60:'Голос до 1 минуты',photos10:'До 10 фото',cards:'Особые открытки и фоны',nosign:'Без подписи сайта',logo:'Открытка с логотипом (бизнес)'};
const prices = {p0:'Ничего',p50:'До 50 ₽',p100:'50–100 ₽',p200:'100–200 ₽',p200plus:'Больше 200 ₽'};
const titles = {metrics:'События за 7 дней · UTC',reports:'Жалобы',recent:'Последние открытки',lookup:'Поиск по ссылке',errors:'Ошибки сервера',pro:'Интерес к Pro'};
const formats = {card:'Открытка',letter:'Цифровое письмо',box:'Подарочная коробка',story:'История отношений',book:'Мини-книга'};
let token = '', view = 'reports', request = 0, pendingAction = null;
try { token = sessionStorage.getItem('adm') || ''; } catch {}
const status = (text = '', error = false) => { $('status').textContent = text; $('status').classList.toggle('err', error); };
function remember(value) { try { value ? sessionStorage.setItem('adm', value) : sessionStorage.removeItem('adm'); } catch {} }
$('issue-code').onclick = async () => {
  const button = $('issue-code'), field = $('issued-code'), session = token;
  if(field.value && !confirm('Выпустить ещё один код? Предыдущий останется действительным, но его больше не будет видно.'))return;
  button.disabled = true;
  try {
    const r = await api('', {action:'premium'});
    if (r.ok && token === session) {
      $('issued-row').hidden = false; field.value = r.data.code; field.select();
      $('code-status').textContent='Код выпущен. Скопируйте его до ухода со страницы.';
    }
  } finally { button.disabled = false; }
};
function signedIn(on) {
  if(on)showDrafts();
  else {
    leaveStudio();
    $('issued-code').value=''; $('issued-row').hidden=true; $('code-status').textContent='';
  }
   $('workspace').hidden = !on; $('login').hidden = on; $('logout').hidden = !on; }
const objectURLs = new Set();
function releaseMedia() {
  objectURLs.forEach(url=>URL.revokeObjectURL(url));
  objectURLs.clear();
}
function logout() { releaseMedia(); request++; token = ''; remember(''); signedIn(false); $('results').replaceChildren(); $('token').value = ''; status('Вы вышли. Токен удалён из этой вкладки.'); }
async function api(path = '', body) {
  const r = await call('/api/admin' + path, {method:body ? 'POST' : 'GET', body, headers:{authorization:'Bearer ' + token}});
  if (!r.ok) {
    if (r.status === 401) { remember(''); signedIn(false); token = ''; $('results').replaceChildren(); }
    const msg = r.status === 401 ? 'Неверный токен. Проверьте ADMIN_TOKEN и попробуйте снова.' :
      r.status === 429 ? 'Слишком много попыток или запросов. Подождите и попробуйте позже.' :
      r.data?.error === 'admin_off' ? 'Модерация выключена. Укажите ADMIN_TOKEN длиной не менее 12 символов в Vercel → Settings → Environment Variables и выполните Redeploy.' :
      r.data?.error === 'storage_unavailable' ? 'Хранилище временно недоступно. Повторите запрос через минуту.' : r.error;
    status(msg, true);
  }
  return r;
}
function empty(text) { return el('div',{class:'empty'},el('h3',{class:'h3',text}),el('p',{class:'small',text:'Здесь появятся данные, когда они будут доступны.'})); }
function date(ts) { return ts ? new Date(Number(ts)).toLocaleString('ru-RU') : 'Дата не сохранена (старая ссылка)'; }
function field(label, value) { return el('p',null,el('b',{text:label + ': '}),String(value ?? '') || '—'); }
function payloadText(value, depth = 0) {
  if (depth > 8 || value == null) return [];
  if (typeof value === 'string') return MID_RE.test(value) ? [] : [value];
  if (Array.isArray(value)) return value.flatMap(x => payloadText(x, depth + 1));
  if (typeof value === 'object') return Object.entries(value).filter(([k]) => !['m','photo','image','bg','color','font','decor','stickers'].includes(k)).flatMap(([,v]) => payloadText(v, depth + 1));
  return [];
}
function renderItem(it) {
  const invArr = decodeArr(it.data, 2), a = invArr || decodeArr(it.data, 1), invite = !!invArr || a?.[0] === 'inv';
  const type = invite ? 'Приглашение' : (formats[a?.[15]?.f] || 'Открытка');
  const panel = el('article',{class:'panel moderation-item' + (it.hidden ? ' is-hidden' : '')});
  panel.append(el('div',{class:'item-heading'},el('h3',{text:type}),el('span',{class:'badge',text:'Жалоб: ' + (it.n || 0)}),it.hidden && el('span',{class:'badge new',text:'Скрыто'})),el('p',{class:'item-id',text:it.id + ' · ' + date(it.ts) + ' · ' + (it.plan||'FREE')}));
  const preview = el('div',{class:'item-preview'});
  if (!a) preview.textContent = 'Не удалось прочитать содержимое. Исходная запись сохранена.';
  else if (invite) preview.append(field('Название',a[1]),field('Надпись',a[2]),field('Текст',a[3]),field('Место',a[13]),field('Адрес',a[14]),field('Начало',a[8] ? (Number.isFinite(Number(a[8])) ? date(a[8]) : a[8]) : '—'));
  else {
    preview.append(field('Кому',a[1]),field('От кого',a[13] === '*' ? 'аноним' : a[13]),field('Записка',a[8] === 1 || a[8] === 2 ? 'записка защищена кодовой фразой' : a[2]));
    if (a[15]?.p) preview.append(field('Содержание ' + type.toLowerCase(),payloadText(a[15].p).join('\n')));
  }
  panel.append(preview);
  if (a) {
    const media = el('div',{class:'item-media'});
    const photos = [...new Set([...(Array.isArray(a[10]) ? a[10] : []),...(Array.isArray(a[15]?.m) ? a[15].m : [])])].filter(x => MID_RE.test(x) && x !== a[9]);
    photos.forEach(id => media.append(el('a',{href:mediaUrl(id),target:'_blank',rel:'noopener', 'aria-label':'Открыть фото'},el('img',{src:mediaUrl(id),alt:'Фото из открытки',loading:'lazy'}))));
    if (!invite && typeof a[9] === 'string' && MID_RE.test(a[9])) media.append(el('audio',{controls:true,preload:'none',src:mediaUrl(a[9]),'aria-label':'Голосовое сообщение'}));
    if (media.childElementCount && (it.hidden || (!invite && a[7]>Date.now()))) {
      const list = [...photos, ...(!invite && MID_RE.test(a[9]) ? [a[9]] : [])];
      const button = el('button',{type:'button',class:'btn btn-secondary',text:'Открыть медиа для проверки'});
      button.onclick = async () => {
        if(field.value && !confirm('Выпустить ещё один код? Предыдущий останется действительным, но его больше не будет видно.'))return;
  button.disabled = true;
        const current = request;
        for (const id of list) {
          if (request !== current || !token) return;
          try {
            const response = await fetch(mediaUrl(id),{headers:{authorization:'Bearer '+token},cache:'no-store'});
            if (!response.ok) throw new Error('media');
            const blob = await response.blob();
            if (request !== current) return;
            const url = URL.createObjectURL(blob);
            objectURLs.add(url);
            media.append(id===a[9] ? el('audio',{controls:true,src:url}) : el('img',{src:url,alt:'Фото из открытки'}));
          } catch { media.append(el('span',{text:'Файл недоступен'})); }
        }
        button.remove();
      };
      media.replaceChildren(button);
    }
    if (media.childElementCount) panel.append(media);
  }
  panel.append(el('div',{class:'item-meta'},el('span',{text:'Открытий: ' + (it.opens || 0)}),el('span',{text:'Ответов: ' + (it.replies || 0)}),el('span',{text:'Гостей: ' + (it.guests || 0)})));
  if (it.reports?.length) panel.append(el('ul',{class:'item-reports'},it.reports.map(r => el('li',null,el('b',{text:reasons[r.r] || r.r || 'Другое'}),r.t ? ' — ' + r.t : '',el('time',{text:date(r.ts)})))));
  const actions = el('div',{class:'item-actions'},el('a',{class:'btn btn-secondary',href:(invite ? '/invite#i-' : '/#c-') + it.id,target:'_blank',rel:'noopener',text:'Открыть'}));
  [[it.hidden ? 'Показать снова' : 'Скрыть',it.hidden ? 'unhide' : 'hide'],['Отклонить жалобы','dismiss'],['Удалить навсегда','delete']].forEach(([label,action]) => actions.append(el('button',{type:'button',class:'btn ' + (action === 'delete' ? 'btn-danger' : 'btn-secondary'),text:label,onclick:() => confirmAction(action,it.id)})));
  panel.append(actions); return panel;
}
function renderPro(p = {}) {
  const root = el('div',null,el('p',{class:'lead',text:'Ответили: ' + (p.total || 0) + '. Анонимные общие счётчики.'}));
  const grid = el('div',{class:'pro-grid'});
  [['Что нужно',p.f || {},features],['Готовы платить за открытку',p.p || {},prices]].forEach(([title,map,labels]) => {
    const section = el('section',{class:'panel pro-section'},el('h3',{class:'h3',text:title}));
    Object.entries(labels).forEach(([key,label]) => {
      const count = Number(map[key]) || 0, percent = p.total ? Math.min(100,count / p.total * 100) : 0;
      section.append(el('div',{class:'poll-row'},el('div',{class:'poll-label'},el('span',{text:label}),el('b',{text:count})),el('div',{class:'poll-track',role:'meter','aria-label':label,'aria-valuemin':'0','aria-valuemax':String(Math.max(p.total || 0,1)),'aria-valuenow':String(count)},el('i',{style:{width:percent + '%'}}))));
    }); grid.append(section);
  }); root.append(grid); return root;
}
function lookupId() {
  const value = $('lookup').value.trim();
  if (ID_RE.test(value)) return value;
  try { const hash = new URL(value,location.origin).hash; const id = /^#[ci]-([A-Za-z0-9]+)(?:\.[0-9a-z]+)?$/.exec(hash)?.[1]; return ID_RE.test(id || '') ? id : null; } catch { return null; }
}
async function load() {
  releaseMedia();
  const seq = ++request, selected = view;
  $('lookup-form').hidden = selected !== 'lookup'; $('clear-errors').hidden = selected !== 'errors'; $('view-title').textContent = titles[selected];
  document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed',String(b.dataset.view === selected)));
  if (selected === 'lookup' && !$('lookup').value.trim()) { $('results').replaceChildren(empty('Вставьте ссылку или ID')); status(); return; }
  const id = selected === 'lookup' ? lookupId() : '';
  if (selected === 'lookup' && !id) { status('Не удалось распознать ID. Вставьте короткую ссылку или ID открытки.',true); return; }
  status('Загружаем…'); $('results').setAttribute('aria-busy','true');
  const r = await api('?view=' + (selected === 'pro' ? 'reports' : selected) + (id ? '&id=' + encodeURIComponent(id) : ''));
  if (seq !== request) return;
  $('results').removeAttribute('aria-busy');
  if (!r.ok) { $('results').replaceChildren(empty(r.status === 404 ? 'Ничего не найдено' : 'Не удалось загрузить данные')); return; }
  remember(token); signedIn(true); status();
  const d = r.data;
  if (d.stats) { $('stat-recent').textContent = d.stats.recent; $('stat-errors').textContent = d.stats.errors; $('stat-reports').textContent = d.items?.length || 0; }
  if (selected === 'pro') $('results').replaceChildren(renderPro(d.pro));
  else if (selected === 'metrics') {
    const labels = {visit:'Визиты',start:'Начало',format:'Формат',template:'Шаблон',occasion:'Повод',style:'Стиль',complete:'Создано',error:'Ошибка',share:'Отправка',convert:'Из получателя в редактор',rsvp:'Ответы гостей'};
    const rows = Object.entries(d.totals).sort().map(([key,count])=>{
      const [event,value] = key.split(':');
      return el('div',{class:'poll-label'},el('span',{text:labels[event]+' · '+(formats[value]||value)}),el('b',{text:count}));
    });
    $('results').replaceChildren(rows.length ? el('section',{class:'panel',style:{padding:'24px',display:'grid',gap:'10px'}},...rows) : empty('Событий пока нет'));
  }
  else if (selected === 'errors') {
    $('stat-errors').textContent = d.errors?.length || 0;
    $('results').replaceChildren(...(d.errors?.length ? d.errors.map(e => el('article',{class:'panel error-entry'},el('time',{text:date(e.ts)}),el('h3',{class:'h3',text:e.route || 'Сервер'}),el('p',{text:e.msg || 'Без описания'}))) : [empty('Ошибок в журнале нет')]));
  } else {
    const items = [...(d.items || [])]; if (selected === 'reports') items.sort((a,b) => b.n - a.n);
    $('results').replaceChildren(...(items.length ? items.map(renderItem) : [empty(selected === 'reports' ? 'Жалоб пока нет' : 'Открыток пока нет')]));
  }
}
function confirmAction(action,id) {
  const messages = {hide:'Скрыть эту открытку или приглашение? По ссылке содержимое станет недоступно.',unhide:'Снова показать содержимое всем, у кого есть ссылка?',dismiss:'Отклонить все жалобы и снова показать содержимое?',delete:'Удалить навсегда открытку, фото, голос, реакции и ответы? Отменить удаление нельзя.',clearerrors:'Очистить весь журнал ошибок? Отменить это действие нельзя.'};
  pendingAction = {action,...(id ? {id} : {})}; $('confirm-text').textContent = messages[action]; openModal($('confirm-dialog'));
}
$('confirm-action').addEventListener('click', async () => {
  if (!pendingAction) return; const body = pendingAction; pendingAction = null; $('confirm-dialog').close();
  const r = await api('',body); if (r.ok) { toast('Готово'); await load(); }
});
$('login-form').addEventListener('submit',async e => { e.preventDefault(); token = $('token').value.trim(); if (!token) return; $('login-submit').disabled = true; view = 'reports'; await load(); $('login-submit').disabled = false; $('token').value = ''; });
$('logout').addEventListener('click',logout);
document.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click',() => { view = b.dataset.view; load(); }));
$('lookup-form').addEventListener('submit',e => { e.preventDefault(); load(); });
$('refresh').addEventListener('click',load);
$('clear-errors').addEventListener('click',() => confirmAction('clearerrors'));
if (token) load();
}
