import { draftName, isStudioOwner, publish, studioBanner } from '../premium/studio.js';
import { options, extras } from '../premium/catalog.js';
import { controls, authorize, showPlan } from '../premium/ui.js';
import { compactVoice } from '../premium/voice.js';
// Конструктор открыток: 6 этапов (выбор → слова → медиа → оформление → предпросмотр → ссылка).
import { $, el, icon, qsa, ls, debounce, plural, rand62 } from '../core/dom.js';
import { track, creationError } from '../analytics.js';
import { call, upload, mediaUrl, MID_RE, ID_RE, KEY_RE } from '../core/api.js';
import { seal } from '../core/crypto.js';
import { toast, rain, copyText, shareLinks, openModal } from '../core/ui.js';
import { qrCanvas } from '../core/qr.js';
import { addMine, getMine, removeMine } from '../core/store.js';
import { TYPES, FONTS, FF, BGS, MUS, EMO, PH, TCOL, FRAMES, LAYOUTS, DECOR, BOXES, SEALS, FORMATS, CATS, TEMPLATES, tplById, DARK_BGS } from './data.js';
import { blank, encodeCard, parseExt, LIMITS } from './model.js';
import { renderGift, renderThumb, STORY_SAMPLE, BOOK_SAMPLE } from './render.js';
import { mountGift, stopAll } from './viewer.js';
import { mountArt } from './pixel.js';
import { playMelody, stopMelody } from './music.js';

const STEPS = ['Выбор', 'Слова', 'Медиа', 'Оформление', 'Превью', 'Ссылка'];
const DRAFT = draftName('card-draft');
let M = blank(), step = 1, lock = '', created = null, pollT = 0, inited = false;
const MEDIA = new Map(); // ключ → {url, id, state:'up'|'ok'|'err', p, blob, type, up}
let decoding = 0, mediaSeq = 0, tplCat = 'all';

// ---------- медиа ----------
const src = (k) => { const m = MEDIA.get(k); if (m) return m.url; return /^[A-Za-z0-9]{12,22}$/.test(k) ? mediaUrl(k) : ''; };
const MAX_IN = 25 * 1024 * 1024;
function shrink(file) {
  return new Promise((ok, no) => {
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      URL.revokeObjectURL(url);
      if (!im.naturalWidth || im.naturalWidth * im.naturalHeight > 100000000) return no(new Error('size'));
      const k = Math.min(1, 1080 / Math.max(im.width, im.height)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
      const g = c.getContext('2d'); if (!g) return no(new Error('memory')); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
      const go = (q) => c.toBlob((b) => { if (!b) return no(new Error('encode')); if (b.size > 540 * 1024 && q > 0.4) return go(q - 0.12); if (b.size > 590 * 1024) return no(new Error('big')); ok(b); }, 'image/jpeg', q);
      go(0.85);
    };
    im.onerror = () => { URL.revokeObjectURL(url); no(new Error('decode')); };
    im.src = url;
  });
}
// Принимает файл, сжимает, загружает. Возвращает ключ (или null) и сообщает об ошибках.
async function addPhoto(file, onChange) {
  if (!file.type.startsWith('image/')) { toast('«' + file.name + '» — не картинка', 'err'); return null; }
  if (file.size > MAX_IN) { toast('Фото больше 25 МБ — выбери поменьше', 'err'); return null; }
  let blob; const owner = M; decoding++;
  try { blob = await shrink(file); } catch { toast(/heic|heif/i.test(file.type + file.name) ? 'Этот браузер не умеет открывать HEIC. Сохрани фото как JPEG.' : 'Не получилось открыть это фото — возможно, файл повреждён', 'err'); return null; }
  finally { decoding--; }
  if (owner !== M) return null;
  const key = 'L' + ++mediaSeq;
  const m = { url: URL.createObjectURL(blob), id: '', state: 'up', p: 0, blob, type: 'image/jpeg' };
  MEDIA.set(key, m);
  startUpload(key, onChange);
  return key;
}
function startUpload(key, onChange) {
  const m = MEDIA.get(key); if (!m) return;
  m.state = 'up'; m.p = 0; onChange && onChange();
  m.up = upload(m.blob, m.type, (p) => { m.p = p; onChange && onChange(true); }).then((r) => {
    if (!MEDIA.has(key)) return;
    if (r.ok) { m.id = r.id; m.state = 'ok'; } else { m.state = 'err'; m.err = r.error; toast(r.error, 'err'); }
    onChange && onChange(); saveDraft();
  });
}
const pendingUploads = () => [...MEDIA.values()].filter((m) => m.state === 'up').map((m) => m.up);

// ---------- черновик ----------
let dirty = false, restoreSecret = false, pendingRequest = null;
const fileId = k => MEDIA.get(k)?.id || (MID_RE.test(k) ? k : '');
function snapshot() {
  const d = JSON.parse(JSON.stringify(M));
  d.photos = M.photos.map(fileId).filter(Boolean);
  d.voice = fileId(M.voice);
  const i = M.f === 'story' ? 3 : 2;
  if (Array.isArray(d.p)) d.p.forEach(row => { row[i] = fileId(row[i]); });
  return d;
}
function flushDraft() {
  if (!dirty || created?.id) return;
  const d = snapshot();
  d.step = step;
  d.secret = !!lock.trim() || restoreSecret;
  if (d.secret) d.note = '';
  const saved = ls.set(DRAFT, d);
  dirty = !saved;
  $('draft-state').textContent = !saved ? 'Не удалось сохранить черновик. Не закрывай вкладку.' :
    d.secret ? 'Черновик без секретного текста и фразы' : pendingUploads().length ? 'Файлы загружаются…' : 'Черновик на этом устройстве';
}
const laterSave = debounce(flushDraft, 350);
function saveDraft() { dirty = true; laterSave(); }
function clearMedia() {
  MEDIA.forEach(m => { if (m.blob) URL.revokeObjectURL(m.url); });
  MEDIA.clear();
  if (vAudio) vAudio.pause();
  if (rec?.state==='recording') rec.stop();
  restoreSecret = false; pendingRequest = null;
  $('f-ext').value = ''; $('ext-hint').textContent = '';
}
function loadDraft() {
  const d = ls.get(DRAFT);
  if (!d || !FORMATS.some(f => f.k === d.f) || typeof d.to !== 'string' || typeof d.note !== 'string' || !TYPES[d.type]) return false;
  clearMedia();
  M = { ...blank(), ...d, d: { ...blank().d, ...d.d }, stk: Array.isArray(d.stk) ? d.stk.filter(Array.isArray) : [] };
  M.photos = (Array.isArray(d.photos) ? d.photos : []).filter(k => MID_RE.test(k)).slice(0,LIMITS.photos);
  M.voice = MID_RE.test(d.voice) ? d.voice : '';
  if (['story','book'].includes(M.f)) M.p = Array.isArray(d.p) ? d.p.filter(Array.isArray) : [];
  if (M.voice) MEDIA.set(M.voice, { url: mediaUrl(M.voice), id:M.voice, state:'ok' });
  if (M.ext) $('f-ext').value = ({sp:'https://open.spotify.com/',yt:'https://youtu.be/',sc:'https://soundcloud.com/'})[M.ext[0]] + M.ext[1];
  restoreSecret = !!d.secret;
  if (restoreSecret) { M.step = 2; $('more-opts').open = true; toast('Введи секретную записку и кодовую фразу заново.'); }
  return true;
}

// ---------- живой предпросмотр ----------
const renderLive = debounce(() => {
  const opts = { mode: 'live', src, still: false, onStickerMove: () => saveDraft() };
  $('live').replaceChildren(renderGift(M, opts));
  if ($('live-sheet').open) $('live-sheet-in').replaceChildren(renderGift(M, opts));
}, 90);
function changed() { renderLive(); saveDraft(); updTitle(); }
function updTitle() { const f = FORMATS.find((x) => x.k === M.f); $('studio-title').textContent = (f ? f.n : 'Открытка') + (M.to.trim() ? ' для ' + M.to.trim() : ''); }

// ---------- общие кнопки-варианты ----------
function chips(host, list, get, set, render) {
  host.replaceChildren();
  list.forEach((it) => {
    const v = it[0];
    const b = el('button', { type: 'button', class: 'chip', 'aria-pressed': String(get() === v), dataset: { v } }, render ? render(it) : it[1]);
    b.onclick = () => { set(v); qsa('button', host).forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.v === v))); changed(); };
    host.appendChild(b);
  });
}
const press = (host, v) => qsa('button', host).forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.v === String(v))));

// ---------- этап 1: формат и шаблон ----------
function buildStep1() {
  const fp = $('fmt-pick');
  FORMATS.forEach((f) => {
    const b = el('button', { type: 'button', class: 'fmt-opt', role: 'radio', 'aria-checked': 'false', dataset: { f: f.k } },
      el('span', { class: 'ico' }, icon(f.ic)), el('span', null, el('b', { text: f.n }), el('br'), el('small', { text: f.d })), f.nw ? el('span', { class: 'badge new', style: { position: 'absolute', top: '10px', right: '10px' }, text: 'new' }) : null);
    b.onclick = () => { setFormat(f.k); syncAll(); changed(); };
    fp.appendChild(b);
  });
  const cats = $('s1-cats');
  CATS.forEach(([k, n]) => {
    const b = el('button', { type: 'button', class: 'chip', 'aria-pressed': String(k === 'all'), dataset: { v: k }, text: n });
    b.onclick = () => { tplCat = k; press(cats, k); fillTplGrid($('s1-grid'), tplCat, true); };
    cats.appendChild(b);
  });
  fillTplGrid($('s1-grid'), 'all', true);
}
export function fillTplGrid(grid, cat, inStudio) {
  grid.replaceChildren();
  const list = TEMPLATES.filter((t) => cat === 'all' || t.cat === cat);
  list.forEach((t, i) => {
    const catName = (CATS.find((c) => c[0] === t.cat) || ['', ''])[1];
    const fmt = FORMATS.find((f) => f.k === t.f);
    const b = el('button', { type: 'button', class: 'tpl', style: { '--i': i }, dataset: { tpl: t.id }, 'aria-pressed': inStudio ? String(M.t === t.id) : null, 'aria-label': t.n + ', ' + catName },
      el('div', { class: 'tpl-wrap' }, renderThumb(t), t.f !== 'card' ? el('span', { class: 'badge new', text: fmt.n }) : null),
      el('div', { class: 'tpl-meta' }, el('b', { text: t.n }), el('small', { text: catName })));
    b.onclick = () => {
      if (inStudio) { applyTemplate(t); syncAll(); changed(); press(grid, ''); b.setAttribute('aria-pressed', 'true'); toast('Шаблон «' + t.n + '» применён'); }
      else location.hash = 'create-' + t.id;
    };
    grid.appendChild(b);
  });
}
function setFormat(f) {
  if (M.f !== f && tplById(M.t)?.cat==='premium') M.pro={...options(M.pro),surface:'',effect:''};
  if (M.f !== f) { M.p = null; M.t = ''; }
  M.f = f; track('format',f);
  if (f === 'story' && !(Array.isArray(M.p) && M.p.length)) M.p = STORY_SAMPLE.map((e) => e.slice());
  else if (f === 'book' && !(Array.isArray(M.p) && M.p.length)) M.p = BOOK_SAMPLE.map((e) => e.slice());
  else if (f === 'box' && !(M.p && M.p.s)) M.p = { s: 'classic' };
  else if (f === 'letter' && !(M.p && M.p.s)) M.p = { s: 'wax' };
  else if (f === 'card') M.p = null;
  if ((f === 'story' || f === 'book') && !Array.isArray(M.p)) M.p = [];
  if ((f === 'box' || f === 'letter') && (Array.isArray(M.p) || !M.p)) M.p = { s: f === 'box' ? 'classic' : 'wax' };
}
function applyTemplate(t) {
  track('template',t.id);
  const prevTpl = tplById(M.t);
  if (prevTpl?.future && !t.future) M.when = 0;
  const idx = TYPES.findIndex((x) => x.k === t.k);
  M.type = idx < 0 ? 0 : idx; M.bg = t.bg; M.font = t.font; M.d = { tc: t.tc, fr: t.fr, lay: t.lay, dc: t.dc }; M.t = t.id;
  if (!M.note.trim() || (prevTpl && M.note === prevTpl.text) || TYPES.some((x) => x.t === M.note) || PH.some((p) => p[1] === M.note)) M.note = t.text || '';
  if (t.ask && !M.ask) M.ask = t.ask;
  const newFormat=M.f!==t.f;
  const original=prevTpl?.payload?.() || (M.f==='story'?STORY_SAMPLE:BOOK_SAMPLE);
  const untouched=JSON.stringify(original)===JSON.stringify(M.p);
  if (newFormat) setFormat(t.f);
  M.t = t.id;
  M.pro={...options(M.pro),surface:t.surface||'',effect:t.effect||''};
  if (t.payload && (newFormat || !['story','book'].includes(M.f) || untouched)) M.p = t.payload();
  if (t.future) M.when = new Date(new Date().getFullYear()+1, 0, 1, 0, 0).getTime();
}

// ---------- этап 2: слова ----------
function buildStep2() {
  const to = $('f-to'), from = $('f-from'), anon = $('f-anon'), note = $('f-note'), ask = $('f-ask'), since = $('f-since'), when = $('f-when'), lk = $('f-lock');
  to.oninput = () => { M.to = to.value; $('c-to').textContent = to.value.length ? to.value.length + ' / 30' : ''; changed(); };
  from.oninput = () => { if (!anon.checked) { M.from = from.value.trim().slice(0, 30); changed(); } };
  anon.onchange = () => { from.disabled = anon.checked; M.from = anon.checked ? '*' : from.value.trim().slice(0, 30); changed(); };
  note.oninput = () => { M.note = note.value.slice(0, 500); $('c-note').textContent = note.value.length + ' / 500'; changed(); };
  ask.oninput = () => { M.ask = ask.value; changed(); };
  since.oninput = since.onchange = () => { M.since = since.value ? new Date(since.value + 'T00:00:00').getTime() : 0; changed(); };
  when.oninput = when.onchange = () => { M.when = when.value ? new Date(when.value).getTime() : 0; changed(); };
  lk.oninput = () => { lock = lk.value; dirty = true; flushDraft(); };
  PH.forEach(([n, t]) => {
    const b = el('button', { type: 'button', class: 'chip', text: n });
    b.onclick = () => { note.value = t; note.oninput(); };
    $('phrases').appendChild(b);
  });
}
function renderFmtEditor() {
  const host = $('fmt-editor');
  $('note-label').textContent = M.f === 'letter' ? 'Текст письма' : M.f === 'book' ? 'Последняя страница — главные слова' : M.f === 'story' ? 'Слова на «Сегодня»' : 'Записка';
  if (M.f !== 'story' && M.f !== 'book') { host.replaceChildren(); return; }
  const isStory = M.f === 'story', max = isStory ? LIMITS.story : LIMITS.book;
  const list = el('div', { class: 'fmt-editor' });
  const head = el('div', { class: 'fe-head' }, el('div', { class: 'label', style: { margin: 0 } }, el('span', { text: isStory ? 'События истории' : 'Страницы книги' }), el('span', { class: 'opt', text: ' до ' + max })));
  list.appendChild(head);
  M.p.forEach((e, i) => {
    const item = el('div', { class: 'fe-item' });
    const x = el('button', { type: 'button', class: 'btn btn-ghost btn-icon fe-x', 'aria-label': 'Удалить' }, icon('trash'));
    x.onclick = () => { M.p.splice(i, 1); renderFmtEditor(); changed(); };
    item.append(el('span', { class: 'fe-n', text: (isStory ? 'Момент ' : 'Страница ') + (i + 1) }), x);
    const titleI = el('input', { class: 'input', maxlength: isStory ? LIMITS.storyTitle : LIMITS.bookTitle, placeholder: isStory ? 'Например, Первая встреча' : 'Заголовок страницы', 'aria-label': 'Заголовок' });
    const textI = el('textarea', { class: 'textarea', maxlength: isStory ? LIMITS.storyText : LIMITS.bookText, placeholder: isStory ? 'Пара слов об этом моменте' : 'Текст страницы', 'aria-label': 'Текст', style: { minHeight: '90px' } });
    const ti = isStory ? 1 : 0, xi = isStory ? 2 : 1, pi = isStory ? 3 : 2;
    titleI.value = e[ti] || ''; textI.value = e[xi] || '';
    titleI.oninput = () => { e[ti] = titleI.value; changed(); };
    textI.oninput = () => { e[xi] = textI.value; changed(); };
    if (isStory) {
      const d = el('input', { class: 'input', type: 'date', 'aria-label': 'Дата' }); d.value = e[0] || '';
      d.onchange = d.oninput = () => { e[0] = d.value; changed(); };
      item.append(d);
    }
    item.append(titleI, textI);
    if (!isStory) {
      const bgSel = el('select', { class: 'select', 'aria-label': 'Фон страницы' }, el('option', { value: '', text: 'Фон: бумага' }), ...BGS.map(([k, n]) => el('option', { value: k, text: 'Фон: ' + n })));
      bgSel.value = e[3] || ''; bgSel.onchange = () => { e[3] = bgSel.value; changed(); };
      item.append(bgSel);
    }
    const ph = el('div', { class: 'fe-photo' });
    const fileI = el('input', { type: 'file', accept: 'image/*', hidden: true });
    const drawPh = () => {
      ph.replaceChildren();
      const k = e[pi], m = k && MEDIA.get(k);
      if (k) {
        ph.append(el('img', { src: src(k), alt: '' }), el('span', { class: 'hint', style: { margin: 0 }, text: m ? (m.state === 'up' ? 'Загружаю… ' + Math.round(m.p * 100) + '%' : m.state === 'err' ? 'Ошибка загрузки' : 'Фото сохранено ✓') : 'Фото' }));
        if (m && m.state === 'err') { const r = el('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: 'Повторить' }); r.onclick = () => startUpload(k, drawPh); ph.append(r); }
        const rm = el('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: 'Убрать' }); rm.onclick = () => { e[pi] = ''; drawPh(); changed(); }; ph.append(rm);
      } else {
        const add = el('button', { type: 'button', class: 'btn btn-secondary btn-sm' }, icon('image'), 'Добавить фото'); add.onclick = () => fileI.click(); ph.append(add);
      }
    };
    fileI.onchange = async () => { const f = fileI.files[0]; fileI.value = ''; if (!f) return; const k = await addPhoto(f, (soft) => { drawPh(); if (!soft) changed(); }); if (k) { e[pi] = k; drawPh(); changed(); } };
    drawPh();
    item.append(ph, fileI);
    list.appendChild(item);
  });
  if (M.p.length < max) {
    const add = el('button', { type: 'button', class: 'btn btn-secondary' }, icon('plus'), isStory ? 'Добавить момент' : 'Добавить страницу');
    add.onclick = () => { M.p.push(isStory ? ['', '', '', ''] : ['', '', '', '']); renderFmtEditor(); changed(); };
    list.appendChild(add);
  }
  host.replaceChildren(list);
}

// ---------- этап 3: медиа ----------
function renderPhotos() {
  const row = $('photo-row'); row.replaceChildren();
  M.photos.forEach((k, i) => {
    const m = MEDIA.get(k);
    const slot = el('div', { class: 'pslot' + (m && m.state === 'err' ? ' err' : m && m.state === 'ok' ? ' ok' : '') }, el('img', { src: src(k), alt: 'Фото ' + (i + 1) }));
    const x = el('button', { type: 'button', class: 'px', 'aria-label': 'Удалить фото ' + (i + 1) }, icon('x'));
    x.onclick = () => { M.photos.splice(i, 1); renderPhotos(); changed(); };
    slot.appendChild(x);
    if (m && m.state === 'up') { const pr = el('div', { class: 'progress pp' }, el('i')); pr.firstChild.style.setProperty('--p', Math.round(m.p * 100) + '%'); slot.appendChild(pr); }
    if (m && m.state === 'err') { slot.title = m.err || 'Ошибка'; slot.onclick = (ev) => { if (ev.target.closest('.px')) return; startUpload(k, onPhotoChange); }; }
    row.appendChild(slot);
  });
  if (M.photos.length < LIMITS.photos) {
    const add = el('button', { type: 'button', class: 'pslot add', 'aria-label': 'Добавить фото' }, el('span', null, icon('plus'), 'Фото'));
    add.onclick = () => $('photo-input').click();
    row.appendChild(add);
  }
  const st = M.photos.map((k) => MEDIA.get(k)).filter(Boolean);
  const up = st.filter((m) => m.state === 'up').length, er = st.filter((m) => m.state === 'err').length;
  $('photo-hint').className = 'hint' + (er ? ' err' : '');
  $('photo-hint').textContent = up ? 'Загружаю фото…' : er ? 'Не удалось загрузить ' + er + ' фото — нажми на него, чтобы повторить, или удали.' : st.length ? 'Фото сохранены ✓' + (st.length>3&&!isStudioOwner?' · Для ссылки нужен Premium':'') : '';
}
function onPhotoChange(soft) { renderPhotos(); if (!soft) changed(); }

let syncPremium;
let rec = null, vTimer = 0, vAudio = null;
function setVoiceUi() {
  const k = M.voice, m = k && MEDIA.get(k);
  $('v-play').hidden = !m; $('v-del').hidden = !m;
  $('v-rec-t').textContent = rec && rec.state === 'recording' ? $('v-rec-t').textContent : m ? 'Записать заново' : 'Записать голос';
  $('v-prog').hidden = !(m && m.state === 'up');
  if (m && m.state === 'up') $('v-prog').firstChild.style.setProperty('--p', Math.round(m.p * 100) + '%');
  $('v-hint').className = 'hint' + (m && m.state === 'err' ? ' err' : m && m.state === 'ok' ? ' ok' : '');
  $('v-hint').textContent = m ? (m.state === 'up' ? 'Загружаю…' : m.state === 'err' ? (m.err || 'Не удалось сохранить голос') + ' — запиши ещё раз.' : 'Голос сохранён ✓'+(M.pro?.long?' · Premium':'')) : '';
}
function buildStep3() {
  $('photo-input').onchange = async (e) => {
    const files = [...e.target.files]; e.target.value = '';
    const room = LIMITS.photos - M.photos.length;
    if (files.length > room) toast('Можно не больше 10 фото', 'err');
    const owner=M;
    for (const f of files.slice(0, room)) {
      if(owner!==M || M.photos.length>=LIMITS.photos) break;
      const k = await addPhoto(f, onPhotoChange);
      if (k && owner===M && M.photos.length<LIMITS.photos) { M.photos.push(k); onPhotoChange(); }
    }
  };
  $('v-rec').onclick = async () => {
    if (rec && rec.state === 'recording') { rec.stop(); return; }
    if (rec?.state === 'paused') { rec.stop(); return; }
    if (!navigator.mediaDevices || !window.MediaRecorder) { $('v-hint').textContent = 'Этот браузер не умеет записывать звук'; return; }
    let st; const recordingFor = M; $('v-rec').disabled = true;
    try { st = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { $('v-hint').textContent = 'Нет доступа к микрофону. Разреши его в настройках браузера.'; $('v-hint').className = 'hint err'; return; }
    finally { $('v-rec').disabled = false; }
    if (M !== recordingFor || step !== 3 || document.body.dataset.view !== 'studio') { st.getTracks().forEach(t=>t.stop()); return; }
    try {
    const mt = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'].find((t) => MediaRecorder.isTypeSupported?.(t));
    rec = new MediaRecorder(st, mt ? { mimeType: mt, audioBitsPerSecond: 24000 } : { audioBitsPerSecond: 24000 });
    const ch = [];
    rec.ondataavailable = (e) => ch.push(e.data);
    const limit=$('voice-minute').checked?60:15;
    const start=performance.now();
    rec.onstop = async () => {
      const elapsed=performance.now()-start;
      $('voice-minute').disabled=false;
      clearInterval(vTimer); st.getTracks().forEach((t) => t.stop()); $('voice').classList.remove('recording');
      if (M !== recordingFor) return;
      let type = (ch[0]?.type || rec.mimeType || mt || 'audio/webm').split(';')[0];
      let vBlob;
      decoding++; $('v-rec').disabled=true;
      try { vBlob=await compactVoice(new Blob(ch,{type}));type=vBlob.type; }
      catch { $('v-hint').textContent='Не удалось обработать запись. Попробуй записать короче.'; return; }
      finally { decoding--; $('v-rec').disabled=false; }
      if(M!==recordingFor)return;
      M.pro={...options(M.pro),long:limit===60 && elapsed>15000};
      const key = 'V' + ++mediaSeq;
      MEDIA.set(key, { url: URL.createObjectURL(vBlob), id: '', state: 'up', p: 0, blob: vBlob, type });
      M.voice = key; startUpload(key, setVoiceUi); setVoiceUi(); changed();
    };
    rec.onerror = () => { $('voice-minute').disabled=false; st.getTracks().forEach(t => t.stop()); clearInterval(vTimer); $('voice').classList.remove('recording'); $('v-hint').textContent = 'Запись прервалась. Попробуй ещё раз.'; };
    rec.start(); $('voice').classList.add('recording');
    $('voice-minute').disabled=true;
    let n=limit; $('v-rec-t').textContent = 'Стоп ('+limit+')'; $('v-hint').textContent = 'Идёт запись…'; $('v-hint').className = 'hint';
    vTimer = setInterval(() => { n=Math.max(0,limit-Math.floor((performance.now()-start)/1000)); $('v-rec-t').textContent = 'Стоп (' + n + ')'; if (n <= 0 && rec.state === 'recording') rec.stop(); }, 1000);
    } catch {
      st.getTracks().forEach(t => t.stop());
      $('v-hint').textContent = 'Запись недоступна в этом браузере. Проверь разрешения микрофона.';
    }
  };
  $('v-play').onclick = () => { const m = MEDIA.get(M.voice); if (!m) return; if (vAudio) vAudio.pause(); vAudio = new Audio(m.url); vAudio.play().catch(() => {}); };
  $('v-del').onclick = () => { M.voice = ''; M.pro={...options(M.pro),long:false}; if (vAudio) vAudio.pause(); setVoiceUi(); changed(); };
  chips($('mus-chips'), MUS, () => M.mu, (v) => { M.mu = v; stopMelody(); if (v !== 'none') { playMelody(v); setTimeout(stopMelody, 6000); } });
  const ext = $('f-ext');
  ext.oninput = () => { const v = ext.value.trim(); M.ext = parseExt(v); $('ext-hint').className = 'hint' + (v && !M.ext ? ' err' : M.ext ? ' ok' : ''); $('ext-hint').textContent = M.ext ? 'Плеер добавлен ✓ Встроенная мелодия отключена.' : v ? 'Не похоже на ссылку Spotify, SoundCloud или YouTube' : ''; changed(); };
  const sh = $('stk-chips');
  EMO.forEach((e, i) => { const b = el('button', { type: 'button', class: 'chip', text: e, 'aria-label': 'Стикер ' + e, style: { fontSize: '20px' } }); b.onclick = () => { if (M.stk.length >= 8) { toast('Не больше 8 стикеров', 'err'); return; } M.stk.push([i, 30 + Math.random() * 40, 30 + Math.random() * 40]); changed(); }; sh.appendChild(b); });
  const clr = el('button', { type: 'button', class: 'chip', text: 'Убрать все' }); clr.onclick = () => { M.stk = []; changed(); }; sh.appendChild(clr);
}

// ---------- этап 4: оформление ----------
function buildStep4() {
  const ag = $('art-grid');
  TYPES.forEach((t, i) => {
    const cv = el('canvas', { width: 56, height: 56, 'aria-hidden': 'true' });
    const b = el('button', { type: 'button', class: 'art-opt', 'aria-pressed': String(M.type === i), dataset: { v: String(i) } }, cv, t.n);
    b.onclick = () => { M.type = i; press(ag, i); changed(); };
    ag.appendChild(b);
    mountArt(cv, t.k, { still: true });
  });
  const bg = $('bg-grid');
  BGS.forEach(([k, n]) => {
    const b = el('button', { type: 'button', class: 'sw-opt', 'aria-pressed': String(M.bg === k), dataset: { v: k } }, el('span', { class: 'lc', dataset: { bg: k } }), n);
    b.onclick = () => { M.bg = k; press(bg, k); if (DARK_BGS.has(k) && M.d.tc !== 'auto' && ['ink', 'wine'].includes(M.d.tc)) { M.d.tc = 'auto'; press($('tc-chips'), 'auto'); } changed(); };
    bg.appendChild(b);
  });
  chips($('font-chips'), FONTS, () => M.font, (v) => { M.font = v; }, ([k, n]) => el('span', { style: { fontFamily: FF[k], fontSize: '16px' }, text: n }));
  chips($('tc-chips'), TCOL, () => M.d.tc, (v) => { M.d.tc = v; }, ([, n, c]) => [el('i', { class: 'sw', style: { background: c || 'conic-gradient(#8D1838,#D92D55,#FFF8F2,#8D1838)' } }), n]);
  chips($('fr-chips'), FRAMES, () => M.d.fr, (v) => { M.d.fr = v; });
  chips($('lay-chips'), LAYOUTS, () => M.d.lay, (v) => { M.d.lay = v; });
  chips($('dc-chips'), DECOR, () => M.d.dc, (v) => { M.d.dc = v; });
  chips($('box-chips'), BOXES, () => M.p && M.p.s, (v) => { M.p = { s: v }; }, ([, n, a, b]) => [el('i', { class: 'sw', style: { background: `linear-gradient(90deg,${a} 60%,${b} 60%)` } }), n]);
  chips($('seal-chips'), SEALS, () => M.p && M.p.s, (v) => { M.p = { s: v }; }, ([, n, c]) => [el('i', { class: 'sw', style: { background: c } }), n]);
}

// Привести все элементы управления к текущей модели (после шаблона/черновика).
function syncAll() {
  syncPremium();
  $('voice-minute').checked=!!M.pro?.long;
  qsa('#fmt-pick .fmt-opt').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.f === M.f)));
  qsa('#s1-grid .tpl').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tpl === M.t)));
  $('f-to').value = M.to; $('c-to').textContent = M.to.length ? M.to.length + ' / 30' : '';
  $('f-anon').checked = M.from === '*'; $('f-from').disabled = M.from === '*'; $('f-from').value = M.from === '*' ? '' : M.from;
  $('f-note').value = M.note; $('c-note').textContent = M.note.length + ' / 500';
  $('f-ask').value = M.ask;
  const p = (n) => String(n).padStart(2, '0');
  $('f-since').value = M.since ? (() => { const d = new Date(M.since); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); })() : '';
  $('f-when').value = M.when ? (() => { const d = new Date(M.when); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes()); })() : '';
  if (M.ask || M.since || M.when || lock) $('more-opts').open = true;
  press($('mus-chips'), M.mu); press($('art-grid'), M.type); press($('bg-grid'), M.bg); press($('font-chips'), M.font);
  press($('tc-chips'), M.d.tc); press($('fr-chips'), M.d.fr); press($('lay-chips'), M.d.lay); press($('dc-chips'), M.d.dc);
  $('box-style-block').hidden = M.f !== 'box'; $('seal-style-block').hidden = M.f !== 'letter';
  press($('box-chips'), M.p && M.p.s); press($('seal-chips'), M.p && M.p.s);
  renderFmtEditor(); renderPhotos(); setVoiceUi();
}

// ---------- навигация по этапам ----------
function buildStepper() {
  const s = $('stepper');
  STEPS.forEach((n, i) => {
    const b = el('button', { type: 'button', dataset: { s: String(i + 1) } }, el('span', { class: 'n', text: String(i + 1) }), el('span', { class: 't', text: n }));
    b.onclick = () => goStep(i + 1);
    s.appendChild(b);
  });
  $('prev-btn').onclick = () => goStep(step - 1);
  $('next-btn').onclick = () => goStep(step + 1);
}
function goStep(n) {
  n = Math.max(1, Math.min(6, n));
  if (decoding) { toast('Подожди, пока файл обработается.'); return; }
  if (rec?.state === 'recording' && n !== 3) { rec.stop(); toast('Сохраняю запись. Перейди дальше, когда она загрузится.'); return; }
  if (n !== 6 && created) resetCreated();
  step = n; document.body.dataset.step = String(n);
  qsa('.step').forEach((s) => { s.hidden = s.dataset.step !== String(n); });
  qsa('#stepper button').forEach((b) => { const k = +b.dataset.s; b.toggleAttribute('aria-current', k === n); if (k === n) b.setAttribute('aria-current', 'step'); b.classList.toggle('done', k < n); });
  $('step-progress').style.width = ((n - 1) / 5) * 100 + '%';
  $('prev-btn').style.visibility = n === 1 ? 'hidden' : '';
  $('next-btn').hidden = n === 6;
  $('next-btn').lastChild.previousSibling && ($('next-btn').firstChild.textContent = n === 5 ? 'Создать ссылку' : 'Далее');
  $('step-nav').hidden = n === 6 && !!created;
  if (n === 4) syncAll();
  if (n === 5) playPreview(); else stopAll();
  if (n === 6) prepareCreate();
  saveDraft();
  const top = document.querySelector('.view-studio');
  if (top && scrollY > top.offsetTop) scrollTo({ top: top.offsetTop - 10, behavior: 'smooth' });
}
function playPreview() {
  const scr = $('pv-screen');
  const stage = el('div', { class: 'gift-stage' });
  scr.replaceChildren(stage);
  const voice = M.voice && MEDIA.get(M.voice);
  mountGift(stage, M, { mode: 'preview', src, voiceSrc: voice ? voice.url : '', note: M.note });
}

// ---------- этап 6: создание ссылки ----------
function prepareCreate() {
  if (created) return;
  showPlan(M,()=>{
    if(tplById(M.t)?.cat==='premium') M.t='';
    M.pro={long:!!M.pro?.long};
    pendingRequest=null;
    syncAll();changed();goStep(M.photos.length>3||M.pro.long?3:5);
  });
  const ul = $('checklist'); ul.replaceChildren();
  const ok = (t, warn) => ul.appendChild(el('li', { class: warn ? 'warn' : '' }, icon(warn ? 'info' : 'check'), el('span', { text: t })));
  const f = FORMATS.find((x) => x.k === M.f);
  ok('Формат: ' + f.n + (M.t && tplById(M.t) ? ' · шаблон «' + tplById(M.t).n + '»' : ''));
  ok(M.to.trim() ? 'Для: ' + M.to.trim() : 'Имя получателя не указано — будет «Для тебя»', !M.to.trim());
  ok(M.note.trim() ? 'Записка: ' + M.note.trim().length + ' ' + plural(M.note.trim().length, ['символ', 'символа', 'символов']) : 'Записка пустая', !M.note.trim());
  const ph = M.photos.length + (Array.isArray(M.p) ? M.p.filter((e) => e[M.f === 'story' ? 3 : 2]).length : 0);
  if (ph) ok('Фото: ' + ph);
  if (M.voice) ok('Голосовое сообщение');
  if (lock.trim()) ok('Записка зашифрована кодовой фразой — не забудь сообщить её получателю', true);
  if (M.when) ok('Откроется ' + new Date(M.when).toLocaleString('ru-RU', { dateStyle: 'long', timeStyle: 'short' }));
  $('create-hint').textContent = '';
}
function resetCreated() { created = null; clearInterval(pollT); $('s6-ready').hidden = false; $('s6-done').hidden = true; $('step-nav').hidden = false; }

async function createLink() {
  const btn = $('create-btn');
  if (btn.classList.contains('is-loading')) return;
  if (restoreSecret && (!lock.trim() || !M.note.trim())) {
    goStep(2); $('more-opts').open = true; toast('Введи заново секретный текст и фразу или начни новую открытку.', 'err'); return;
  }
  if (M.when && (M.when <= Date.now() || M.when >= 4e12)) {
    goStep(2); $('more-opts').open = true; $('f-when').focus(); toast('Выбери будущую дату до 2096 года или очисти поле.', 'err'); return;
  }
  $('studio').setAttribute('aria-busy','true');
  $('stepper').inert = $('step-nav').inert = $('reset-draft').disabled = true;
  btn.classList.add('is-loading'); $('create-hint').textContent = 'Сохраняю…'; $('create-hint').className = 'hint';
  try {
    await Promise.all(pendingUploads());
    const usedKeys = [...M.photos, M.voice, ...(Array.isArray(M.p) ? M.p.map((e) => e[M.f === 'story' ? 3 : 2]) : [])].filter(Boolean);
    const bad = usedKeys.filter((k) => MEDIA.get(k) && MEDIA.get(k).state !== 'ok');
    if (bad.length) { track('error','media'); $('create-hint').textContent = 'Не все файлы загрузились. Повтори загрузку или удали их на шаге «Медиа».'; $('create-hint').className = 'hint err'; return; }
    const M2 = snapshot();
    const signature = JSON.stringify([M2,lock]);
    if (pendingRequest?.signature !== signature) {
      const locked = !!lock.trim();
      const note = locked ? await seal(M2.note, lock) : M2.note;
      pendingRequest = { signature, body: { data: encodeCard(M2, note, locked ? 2 : 0), rid: rand62(43) } };
    }
    if (!await authorize(M2,pendingRequest.body)) { $('create-hint').textContent='Можно продолжить редактирование.';return; }
    const r = await publish(pendingRequest.body);
    if(r.status===402) delete pendingRequest.body.code;
    if (!r.ok) creationError(r.status);
    let link = '', id = '', key = '';
    if (r.ok && ID_RE.test(r.data?.id) && KEY_RE.test(r.data?.key)) { id = r.data.id; key = r.data.key; link = location.origin + '/#c-' + id; }
    else if (r.status === 409 && r.data && r.data.error === 'media_missing') {
      const ids = r.data.ids || [];
      for (const [k, m] of MEDIA) if (ids.includes(m.id) && m.blob) { m.state = 'err'; m.err = 'Файл устарел'; }
      syncAll(); $('create-hint').textContent = 'Некоторые файлы устарели — загрузите их заново на шаге «Медиа».'; $('create-hint').className = 'hint err'; return;
    } else if (r.status === 0 || r.status >= 500) {
      if (isStudioOwner) { $('create-hint').textContent=r.error+' Повторите сохранение.';$('create-hint').className='hint err';return; }
      if (extras(M2).length) { $('create-hint').textContent=r.error+' Повтори сохранение с тем же кодом.';$('create-hint').className='hint err';return; }
      if (M.when || usedKeys.length) {
        $('create-hint').textContent = r.error + ' Чтобы сохранить файлы и дату открытия, повтори создание короткой ссылки.';
        $('create-hint').className = 'hint err'; return;
      }
      link = location.origin + '/#g-' + pendingRequest.body.data;
    } else { $('create-hint').textContent = r.error || 'Не удалось подтвердить ссылку. Повтори сохранение.'; $('create-hint').className = 'hint err'; return; }
    created = { id, key, link };
    if (id) {
      track('complete',M.f);
      ls.set('mine-' + id, '1');
      const f = FORMATS.find((x) => x.k === M.f), tp = tplById(M.t);
      created.saved = addMine({ id, key, name: M.to.trim() || 'Без имени', kind: f.n + (tp ? ' · ' + tp.n : ''), ts: Date.now(), fmt: M.f, k: TYPES[M.type].k, bg: M.bg });
    }
    showDone();
    if (id) { dirty = false; pendingRequest = null; ls.del(DRAFT); $('draft-state').textContent = ''; } else { dirty = true; flushDraft(); }
  } catch (e) {
    track('error','client');
    $('create-hint').textContent = 'Не получилось создать открытку. Попробуй ещё раз.'; $('create-hint').className = 'hint err';
  } finally {
    $('studio').removeAttribute('aria-busy');
    $('stepper').inert = $('step-nav').inert = $('reset-draft').disabled = false;
    btn.classList.remove('is-loading');
  }
}
function showDone() {
  const { id, key, link } = created;
  $('s6-ready').hidden = true; $('s6-done').hidden = false; $('step-nav').hidden = true;
  $('link-out').value = link;
  $('fallback-note').hidden = !!id;
  $('done-sub').textContent = id ? 'Отправь ссылку — и жди реакцию. Ссылка сохранена в «Моих открытках».' : 'Ссылка создана, но без сервера.';
  if (id && !created.saved) $('done-sub').textContent = 'Подарок создан. Браузер не сохранил ключ. Статистика и удаление доступны только до закрытия этой вкладки.';
  $('share-grid').replaceChildren(...shareLinks(link, M.to.trim() ? M.to.trim() + ', это для тебя ♥' : 'Это для тебя ♥'));
  $('link-share').hidden = !navigator.share;
  const qb = $('qr-box'); qb.replaceChildren();
  try {
    const cv = qrCanvas(link);
    const a = el('a', { class: 'btn btn-ghost btn-sm', download: 'love-cards-qr.png', href: cv.toDataURL('image/png') }, icon('qr'), 'Скачать QR-код');
    qb.append(cv, a);
  } catch { qb.append(el('p', { class: 'hint', text: 'Ссылка слишком длинная для QR-кода.' })); }
  $('del-btn').hidden = !key;
  $('stats').hidden = !id;
  clearInterval(pollT);
  if (id) { const poll = () => pollStats(id, key); poll(); pollT = setInterval(() => { if (!document.hidden && document.body.dataset.view === 'studio' && step === 6) poll(); }, 20000); }
  rain(30);
}
export async function pollStats(id, key, tEl = $('stats-t'), rEl = $('stats-replies')) {
  const r = await call('/api/react?id=' + encodeURIComponent(id), { key });
  if (!r.ok) { tEl.textContent = r.status === 404 ? 'Открытка удалена' : r.error; return null; }
  const j = r.data;
  tEl.textContent = statLine(j);
  if (rEl) renderReplies(rEl, j.m);
  return j;
}
export function statLine(j) {
  const rs = Object.entries(j.r || {}).filter(([, n]) => n).map(([e, n]) => e + ' ' + n).join(' · ');
  const parts = [j.o ? 'Открыли ' + j.o + ' ' + plural(j.o, ['раз', 'раза', 'раз']) : 'Пока не открывали'];
  if (rs) parts.push(rs); if (j.y) parts.push('Ответили «Да» ♥'); if (j.n) parts.push('Ответов словами: ' + j.n);
  return parts.join(' · ');
}
export function renderReplies(box, list) {
  box.replaceChildren();
  (Array.isArray(list) ? list : []).forEach((x) => {
    if (!x || typeof x.t !== 'string') return;
    box.appendChild(el('div', { class: 'reply' }, x.t, x.ts ? el('small', { text: new Date(x.ts).toLocaleString('ru-RU', { dateStyle: 'medium', timeStyle: 'short' }) }) : null));
  });
}
export async function deleteCard(e) {
  if (!confirm('Удалить «' + (e.name || 'без имени') + '»? Ссылка перестанет открываться, фото, голос и ответы будут стёрты.')) return false;
  const r = await call('/api/cards?id=' + encodeURIComponent(e.id), { method: 'DELETE', key: e.key });
  if (r.ok || r.status === 404) { removeMine(e.id); toast('Удалено'); return true; }
  toast(r.error, 'err'); return false;
}

// ---------- запуск ----------
function initStudio() {
  if (inited) return; inited = true;
  
  studioBanner(document.querySelector('.studio-main'));
  syncPremium=controls(()=>M,changed);
  buildStepper(); buildStep1(); buildStep2(); buildStep3(); buildStep4();
  $('create-btn').onclick = createLink;
  $('link-copy').onclick = () => copyText(created.link, $('link-copy'));
  $('link-out').onfocus = () => $('link-out').select();
  $('link-share').onclick = () => navigator.share({ title: 'Это для тебя ♥', url: created.link }).catch(() => {});
  $('again-btn').onclick = () => { clearMedia(); M = blank(); lock = ''; $('f-lock').value = ''; resetCreated(); syncAll(); changed(); goStep(1); };
  $('del-btn').onclick = async () => { const e = getMine().find((x) => x.id === created.id) || { id: created.id, key: created.key, name: M.to }; if (await deleteCard(e)) { $('del-btn').hidden = true; $('stats-t').textContent = 'Открытка удалена'; clearInterval(pollT); } };
  $('reset-draft').onclick = () => { if (!confirm('Начать открытку заново? Текущий черновик будет очищен.')) return; ls.del(DRAFT); clearMedia(); M = blank(); lock = ''; $('f-lock').value = ''; resetCreated(); syncAll(); changed(); goStep(1); };
  qsa('#pv-device button').forEach((b) => { b.onclick = () => { press($('pv-device'), b.dataset.d); qsa('#pv-device button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); $('pv-frame').dataset.d = b.dataset.d; }; b.dataset.v = b.dataset.d; });
  $('pv-replay').onclick = playPreview;
  $('fab-preview').onclick = () => { openModal($('live-sheet')); $('live-sheet-in').replaceChildren(renderGift(M, { mode: 'live', src, onStickerMove: () => saveDraft() })); };
  addEventListener('pagehide', flushDraft);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flushDraft(); });
  addEventListener('beforeunload', (e) => { if (decoding || pendingUploads().length || rec?.state === 'recording') { e.preventDefault(); e.returnValue = ''; } });
}
// Открыть конструктор. opts: {fmt, tpl} — свежий подарок по формату/шаблону; без них — продолжить черновик.
export function openStudio(opts = {}) {
  initStudio(); track('start','gift');
  if ($('studio').hasAttribute('aria-busy')) return;
  if (opts.tpl || opts.fmt) {
    clearMedia(); resetCreated(); M = blank(); lock = ''; $('f-lock').value = '';
    const t = tplById(opts.tpl);
    if (opts.fmt) setFormat(opts.fmt);
    if (t) applyTemplate(t);
    syncAll(); changed(); goStep(t ? 2 : 1);
  } else if (!created && step === 1 && !dirty && loadDraft()) { syncAll(); changed(); goStep(Math.min(5, Math.max(1, +M.step || 1))); }
  else { syncAll(); changed(); goStep(step); }
  if (location.hash !== '#create') history.replaceState(null, '', '#create');
}
export const studioActive = () => inited;
