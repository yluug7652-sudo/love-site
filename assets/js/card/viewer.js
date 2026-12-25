import { extras } from '../premium/catalog.js';
import { reveal } from '../premium/ui.js';
// Экран получателя и полный предпросмотр «как увидит получатель».
import { $, el, icon, ls, plural, reduceMotion } from '../core/dom.js';
import { call, mediaUrl, ID_RE } from '../core/api.js';
import { unseal } from '../core/crypto.js';
import { rain, toast, openModal } from '../core/ui.js';
import { renderGift } from './render.js';
import { decodeCard } from './model.js';
import { playMelody, stopMelody, isPlaying } from './music.js';
import { MUS, tplById } from './data.js';

const RX = ['❤️', '😍', '😘', '🥰', '🤗', '😊', '🥹', '🔥'];
let audio = null;
export function stopAll() { stopMelody(); if (audio) { audio.pause(); audio = null; } }

function actions(M, o) {
  const box = el('div', { class: 'gift-actions' });
  const row = el('div', { class: 'ga-row' });
  if (M.voice && o.voiceSrc) {
    const b = el('button', { type: 'button', class: 'btn btn-secondary' }, icon('mic'), el('span', { text: 'Послушать голосовое' }));
    const lab = b.querySelector('span');
    b.onclick = () => {
      if (audio && !audio.paused) { audio.pause(); lab.textContent = 'Послушать голосовое'; return; }
      if (!audio) { audio = new Audio(o.voiceSrc); audio.onended = () => { lab.textContent = 'Послушать голосовое'; }; }
      audio.play().then(() => { lab.textContent = 'Пауза'; }).catch(() => { lab.textContent = 'Не удалось проиграть'; });
    };
    row.appendChild(b);
  }
  if (M.mu && M.mu !== 'none' && !M.ext) {
    const name = (MUS.find((m) => m[0] === M.mu) || ['', ''])[1];
    const b = el('button', { type: 'button', class: 'btn btn-secondary' }, icon('music'), el('span', { text: 'Включить музыку' }));
    const lab = b.querySelector('span');
    b.title = name;
    b.onclick = () => { if (isPlaying()) { stopMelody(); lab.textContent = 'Включить музыку'; } else { playMelody(M.mu); lab.textContent = 'Выключить музыку'; } };
    row.appendChild(b);
  }
  if (row.childElementCount) box.appendChild(row);
  if (o.mode === 'gift' && o.cid) box.appendChild(reactions(o.cid));
  if (o.mode === 'preview') box.appendChild(el('p', { class: 'hint', style: { textAlign: 'center' }, text: 'Здесь получатель сможет поставить реакцию и ответить словами — ответы увидишь в «Моих открытках».' }));
  if (o.mode === 'gift') {
    box.appendChild(el('div', { class: 'make-own' }, el('p', { class: 'h3', text: 'Хочешь сделать такую же?' }),
      el('a', { class: 'btn btn-primary', href: '/#create-' + (tplById(M.t)?.id || M.f) }, icon('heart'), 'Сделать свою открытку')));
    if (o.cid) {
      const done = !!ls.raw('rp-' + o.cid);
      const r = el('button', { type: 'button', class: 'link-btn', style: { justifySelf: 'center' }, text: done ? 'Жалоба отправлена ✓' : 'Пожаловаться на открытку' });
      r.disabled = done;
      r.onclick = () => openReport(o.cid, r);
      box.appendChild(r);
    }
  }
  return box;
}

function reactions(id) {
  const w = el('div', { class: 'rx' });
  const sent = ls.get('rx-' + id, []);
  const m = el('p', { class: 'muted small', style: { margin: 0 }, text: 'Ответь реакцией или словами — отправитель увидит' });
  const emo = el('div', { class: 'rx-emo' });
  RX.forEach((e) => {
    const b = el('button', { type: 'button', 'aria-label': 'Реакция ' + e, text: e });
    if (sent.includes(e)) b.classList.add('on');
    b.onclick = async () => {
      if (b.classList.contains('on')) return;
      b.disabled = true;
      const r = await call('/api/react', { method: 'POST', body: { id, type: 'react', emoji: e }, retry: 1 });
      b.disabled = false;
      if (r.ok) { b.classList.add('on'); sent.push(e); ls.set('rx-' + id, sent); rain(12); }
      m.textContent = r.ok ? 'Отправлено ♥' : r.error;
    };
    emo.appendChild(b);
  });
  const ta = el('textarea', { class: 'textarea', maxlength: 500, placeholder: 'Или напиши ответ словами…', 'aria-label': 'Ответ отправителю', style: { minHeight: '90px' } });
  const cn = el('span', { class: 'counter', text: '0 / 500' });
  const sb = el('button', { type: 'button', class: 'btn btn-primary btn-sm', text: 'Отправить ответ', disabled: true });
  const st = el('p', { class: 'hint', style: { margin: 0 } });
  ta.oninput = () => { cn.textContent = ta.value.length + ' / 500'; sb.disabled = !ta.value.trim(); };
  sb.onclick = async () => {
    const t = ta.value.trim().slice(0, 500); if (!t) return;
    if (sb.classList.contains('is-loading')) return; sb.classList.add('is-loading'); st.textContent = '';
    const r = await call('/api/react', { method: 'POST', body: { id, type: 'msg', text: t } });
    sb.classList.remove('is-loading');
    if (r.ok) { ta.value = ''; ta.oninput(); st.textContent = 'Ответ отправлен ♥ Можно написать ещё.'; st.className = 'hint ok'; rain(); }
    else { st.textContent = r.error; st.className = 'hint err'; }
  };
  w.append(m, emo, el('div', { class: 'rx-form' }, ta, el('div', { class: 'row' }, cn, sb), st));
  return w;
}

function openReport(id, btn) {
  const d = $('report-dlg');
  $('rep-msg').textContent = ''; $('rep-text').value = '';
  d.querySelectorAll('input[name=rr]').forEach((x) => { x.checked = false; });
  $('rep-send').onclick = async () => {
    const rs = d.querySelector('input[name=rr]:checked');
    if (!rs) { $('rep-msg').textContent = 'Выбери причину'; return; }
    $('rep-send').classList.add('is-loading');
    const r = await call('/api/report', { method: 'POST', body: { id, reason: rs.value, text: $('rep-text').value.slice(0, 300) } });
    $('rep-send').classList.remove('is-loading');
    if (!r.ok) { $('rep-msg').textContent = r.error; return; }
    ls.set('rp-' + id, '1'); $('rep-msg').textContent = 'Спасибо. Мы проверим открытку.';
    btn.textContent = 'Жалоба отправлена ✓'; btn.disabled = true;
    setTimeout(() => d.close(), 1200);
  };
  openModal(d);
}

// Рисует открытку и кнопки под ней. o: {mode, cid, src, voiceSrc, note}
export function mountGift(stage, M, o) {
  stopAll();
  
  const id = o.cid;
  const answered = id ? !!ls.raw('yes-' + id) : false;
  const card = renderGift(M, {
    mode: o.mode, cid: id, src: o.src, note: o.note ?? M.note, typing: true, burst: true, answered,
    onYes: async () => {
      if (o.mode !== 'gift' || !id) return;
      const r = await call('/api/react', { method: 'POST', body: { id, type: 'yes' }, retry: 1 });
      if (!r.ok) return r.error;
      ls.set('yes-' + id, '1');
    },
    onOpen: o.onOpen,
  });
  stage.replaceChildren(card, actions(M, o));
  if(!['letter','box'].includes(M.f)) reveal(card,M.pro);
  if (!M.pro?.effect && o.mode === 'gift' && M.f !== 'box' && M.f !== 'letter') rain();
  return card;
}

// ---------- маршрут получателя: #c-<id> или #g-<данные> ----------
function stateMsg(stage, ico, title, text, btn) {
  stage.replaceChildren(el('div', { class: 'state-msg' }, el('span', { class: 'ico' }, icon(ico)), el('h2', { class: 'h2', text: title }), el('p', { class: 'muted', style: { margin: 0 }, text }), btn || '',
    el('a', { class: 'btn btn-primary', href: '/#create' }, icon('heart'), 'Сделать свою открытку')));
}

let gateT = 0, sequence = 0;
export function leaveGift() { sequence++; clearInterval(gateT); stopAll(); }
function countdown(stage, when, now, finish) {
  const cells = ['дней', 'часов', 'минут', 'секунд'].map(u => {
    const b = el('b', { text: '0' });
    return [el('div', null, b, el('small', { text: u })), b];
  });
  stage.replaceChildren(el('div', { class: 'gate' },
    el('p', { class: 'eyebrow', text: 'Ещё немного терпения' }),
    el('h2', { class: 'big', text: 'Твой подарок откроется' }),
    el('p', { class: 'muted', text: new Date(when).toLocaleString('ru-RU', { dateStyle: 'long', timeStyle: 'short' }) }),
    el('div', { class: 'cd' }, cells.map(c => c[0]))));
  const deadline = Date.now() + when - now;
  function tick() {
    const s = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60].forEach((v, i) => { cells[i][1].textContent = v; });
    if (!s) { clearInterval(gateT); finish(); }
  }
  gateT = setInterval(tick, 1000);
  tick();
}
export async function openGift(stage, hash) {
  leaveGift();
  const current = sequence;
  document.title = 'Для тебя подарок ♥ — LOVE CARDS';
  stage.replaceChildren(el('div', { class: 'skeleton gift-skel', 'aria-label': 'Загрузка открытки' }));
  let M = null, cid = '';
  if (hash.startsWith('g-')) M = decodeCard(hash.slice(2));
  else {
    cid = hash.slice(2);
    if (!ID_RE.test(cid)) return stateMsg(stage, 'link', 'Ссылка повреждена', 'Похоже, ссылка скопирована не полностью. Попроси отправить её ещё раз.');
    const r = await call('/api/cards?id=' + encodeURIComponent(cid), { retry: 2 });
    if (current !== sequence) return;
    if (r.ok && r.data.when) return countdown(stage, r.data.when, r.data.now, () => openGift(stage, hash));
    if (r.ok && r.data && typeof r.data.data === 'string') M = decodeCard(r.data.data);
    else if (r.status === 404) return stateMsg(stage, 'trash', 'Открытка не найдена', 'Её удалили, или ссылка скопирована не полностью.');
    else if (r.status === 451) return stateMsg(stage, 'flag', 'Открытка скрыта', 'Эта открытка скрыта после жалоб и ждёт проверки модератора.');
    else {
      const retry = el('button', { type: 'button', class: 'btn btn-secondary' }, icon('refresh'), 'Попробовать ещё раз');
      retry.onclick = () => openGift(stage, hash);
      return stateMsg(stage, 'clock', r.status === 429 ? 'Слишком много запросов' : 'Сервер ненадолго недоступен', r.error + ' Открытка никуда не делась.', retry);
    }
  }
  if (!cid && M && extras(M).length) M=null;
  document.body.classList.toggle('unbranded',!!M?.pro?.hide);
  if (!M) return stateMsg(stage, 'link', 'Ссылка повреждена', 'Эта открытка не открылась: ссылка повреждена или скопирована не полностью.');

  const o = { mode: 'gift', cid, src: (mid) => mediaUrl(mid), voiceSrc: M.voice ? mediaUrl(M.voice) : '' };
  // счётчик открытий: один раз с устройства, свои открытия не считаем
  o.onOpen = async () => {
    if (current !== sequence || !cid || ls.raw('op-' + cid) || ls.raw('mine-' + cid)) return;
    const r = await call('/api/react', { method: 'POST', body: { id: cid, type: 'open' }, retry: 1 });
    if (r.ok) ls.set('op-' + cid, '1');
  };
  const show = (note) => {
    if (current !== sequence) return;
    mountGift(stage, M, { ...o, note });
    if (!['letter','box'].includes(M.f)) o.onOpen();
  };
  const unlock = () => {
    if (!M.lk) return show(M.note);
    const inp = el('input', { class: 'input', type: 'password', placeholder: 'Кодовая фраза', autocomplete: 'off', 'aria-label': 'Кодовая фраза' });
    const b = el('button', { type: 'button', class: 'btn btn-primary' }, 'Открыть');
    const msg = el('p', { class: 'hint', style: { margin: 0 } });
    const go = async () => {
      if (!inp.value.trim()) { inp.focus(); return; }
      b.classList.add('is-loading');
      try { const t = await unseal(M.note, inp.value); show(t); }
      catch { inp.value = ''; inp.setAttribute('aria-invalid', 'true'); msg.textContent = 'Не подошло, попробуй ещё'; msg.className = 'hint err'; }
      b.classList.remove('is-loading');
    };
    b.onclick = go; inp.onkeydown = (e) => { if (e.key === 'Enter') go(); };
    stage.replaceChildren(el('div', { class: 'gate' }, el('span', { class: 'ico state-msg-ico' }, icon('lock')), el('p', { class: 'eyebrow', text: 'Секретная записка' }),
      el('h2', { class: 'big', text: (M.to ? M.to + ', з' : 'З') + 'аписка спрятана' }), el('p', { class: 'muted', style: { margin: 0 }, text: 'Введи кодовую фразу, которую тебе сказал отправитель.' }),
      el('div', { class: 'unlock' }, inp, b), msg));
    setTimeout(() => inp.focus({ preventScroll: true }), 50);
  };
  if (!cid && M.when > Date.now()) return countdown(stage, M.when, Date.now(), unlock);
  unlock();
}
