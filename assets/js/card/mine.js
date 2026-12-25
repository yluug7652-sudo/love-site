// «Мои открытки»: галерея на главной. Данные — только из localStorage этого браузера.
import { $, el, icon, qsa, fmtDate } from '../core/dom.js';
import { call } from '../core/api.js';
import { getMine, onMine, patchMine } from '../core/store.js';
import { copyText } from '../core/ui.js';
import { renderThumb } from './render.js';
import { statLine, renderReplies, deleteCard } from './builder.js';
import { FORMATS } from './data.js';

let filter = 'all';
const linkOf = (e) => location.origin + (e.inv ? '/invite#i-' : '/#c-') + e.id;

function thumb(e) {
  const box = el('div', { class: 'mi-th' + (e.inv ? ' inv' : '') });
  if (e.inv) box.appendChild(icon('mail'));
  else if (e.k) box.appendChild(renderThumb({ k: e.k, bg: e.bg || 'classic', fr: 'none' }));
  else box.appendChild(icon(((FORMATS.find((f) => f.k === e.fmt) || {}).ic) || 'card'));
  return box;
}
async function loadStat(e, st, rep) {
  const r = await call('/api/react?id=' + encodeURIComponent(e.id), { key: e.key || undefined });
  if (!r.ok) { st.textContent = r.status === 404 ? 'Не найдено — возможно, удалено' : r.error; return; }
  st.textContent = statLine(r.data);
  if (r.data.m && r.data.m.length) {
    const t = el('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: 'Ответы (' + r.data.m.length + ')' });
    t.onclick = () => { if (rep.childElementCount) rep.replaceChildren(); else renderReplies(rep, r.data.m); };
    st.parentElement.querySelector('.mi-acts').appendChild(t);
  }
  if (e.inv && e.key) {
    const g = await call('/api/rsvp?id=' + encodeURIComponent(e.id), { key: e.key });
    if (g.ok) st.textContent += ' · придут: ' + g.data.sum.yes + ' (' + g.data.sum.people + ' чел.), возможно: ' + g.data.sum.maybe + ', нет: ' + g.data.sum.no;
  }
}
export function renderMine() {
  const grid = $('mine-grid');
  if (!grid) return;
  const all = getMine();
  const list = all.filter((e) => filter === 'all' || (filter === 'inv' ? e.inv : filter === 'card' ? !e.inv : e.fav));
  grid.replaceChildren();
  if (!list.length) {
    grid.appendChild(el('div', { class: 'empty', style: { gridColumn: '1/-1' } }, icon('heart'),
      el('b', { class: 'h3', text: all.length ? 'Здесь пока пусто' : 'Ты ещё ничего не отправил(а)' }),
      el('p', { style: { margin: 0 }, text: all.length ? 'Попробуй другой фильтр.' : 'Созданные на этом устройстве открытки и приглашения появятся здесь — с открытиями, реакциями и ответами.' }),
      all.length ? null : el('a', { class: 'btn btn-primary', href: '#create', dataset: { go: 'studio' } }, 'Создать открытку')));
    return;
  }
  list.forEach((e, i) => {
    const st = el('p', { class: 'mi-stat', text: 'Загружаю…' });
    const rep = el('div', { class: 'mi-replies' });
    const fav = el('button', { type: 'button', class: 'fav', 'aria-pressed': String(!!e.fav), 'aria-label': e.fav ? 'Убрать из избранного' : 'В избранное' }, icon(e.fav ? 'starFill' : 'star'));
    fav.onclick = () => patchMine(e.id, { fav: !e.fav });
    const open = el('a', { class: 'btn btn-secondary', href: linkOf(e), target: '_blank', rel: 'noopener' }, icon('eye'), 'Открыть');
    const cp = el('button', { type: 'button', class: 'btn btn-secondary' }, icon('copy'), 'Ссылка');
    cp.onclick = () => copyText(linkOf(e), cp);
    const acts = el('div', { class: 'mi-acts' }, open, cp);
    if (e.key) { const d = el('button', { type: 'button', class: 'btn btn-danger' }, icon('trash'), 'Удалить'); d.onclick = () => deleteCard(e); acts.appendChild(d); }
    else acts.appendChild(el('span', { class: 'hint', style: { margin: 0 }, text: 'Нет ключа удаления' }));
    const card = el('article', { class: 'mi', style: { animationDelay: i * 40 + 'ms' } }, thumb(e),
      el('div', { class: 'mi-body' }, el('div', { class: 'mi-title' }, el('b', { text: e.name || (e.inv ? 'Без названия' : 'Без имени') }), fav),
        el('span', { class: 'mi-kind', text: (e.inv ? 'Приглашение' : '') + (e.inv && e.kind ? ' · ' : '') + (e.kind || '') + ' · ' + fmtDate(e.ts || Date.now(), { day: 'numeric', month: 'short', year: 'numeric' }) }), st, acts), rep);
    grid.appendChild(card);
    loadStat(e, st, rep);
  });
}
export function initMine() {
  qsa('#mine-filter button').forEach((b) => {
    b.onclick = () => { filter = b.dataset.f; qsa('#mine-filter button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); renderMine(); };
  });
  $('mine-refresh').onclick = renderMine;
  onMine(renderMine);
  renderMine();
}
