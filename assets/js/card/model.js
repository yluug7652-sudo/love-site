import { options, PHOTO_MAX } from '../premium/catalog.js';
// Модель открытки ↔ массив данных (формат v3 + объект-расширение 4.0 в поле 15).
// Поля 0–14 как в v3, поэтому новые открытки корректно открываются и старым кодом (как обычная открытка).
// Поле 15: { f: формат, p: данные формата, d: {tc, fr, lay, dc}, t: id шаблона, m: [id медиа формата] }.
import { TYPES, FONTS, BGS, MUS, EMO, TCOL, FRAMES, LAYOUTS, DECOR, BOXES, SEALS, FORMATS, has } from './data.js';
import { encodeArr, decodeArr } from '../core/codec.js';
import { MID_RE } from '../core/api.js';

export const LIMITS = { to: 30, from: 30, note: 500, ask: 60, story: 8, storyTitle: 60, storyText: 280, book: 10, bookTitle: 60, bookText: 400, photos: PHOTO_MAX };
export function blank() {
  return { type: 0, to: '', note: '', font: 'serif', bg: 'classic', mu: 'none', stk: [], when: 0, lk: 0, voice: '', photos: [], ext: null, since: 0, from: '', ask: '',
    f: 'card', p: null, d: { tc: 'auto', fr: 'soft', lay: 'center', dc: 'hearts' }, t: '' };
}
export function okExt(x) {
  if (!Array.isArray(x)) return null;
  const R = { sp: /^(track|album|playlist)\/[A-Za-z0-9]{22}$/, yt: /^[\w-]{11}$/, sc: /^[\w.-]+\/(sets\/)?[\w.-]+$/ };
  return Object.hasOwn(R, x[0]) && typeof x[1] === 'string' && R[x[0]].test(x[1]) ? [x[0], x[1]] : null;
}
export function parseExt(u) {
  u = (u || '').trim(); let m;
  if ((m = u.match(/open\.spotify\.com\/(?:intl-[a-z]+\/)?(track|album|playlist)\/([A-Za-z0-9]{22})/))) return ['sp', m[1] + '/' + m[2]];
  if ((m = u.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|embed\/))([\w-]{11})/))) return ['yt', m[1]];
  if ((m = u.match(/^https?:\/\/(?:www\.|m\.)?soundcloud\.com\/([\w.-]+\/(?:sets\/)?[\w.-]+)/))) return ['sc', m[1]];
  return null;
}
const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
const mid = (v) => (typeof v === 'string' && MID_RE.test(v) ? v : '');
const dateStr = (v) => (typeof v === 'string' && /^\d{4}-\d{2}(-\d{2})?$/.test(v) ? v : '');

// Данные формата: валидируем, обрезаем — то, что пришло из ссылки, никогда не доверяем.
export function cleanPayload(f, p) {
  if (f === 'story') return (Array.isArray(p) ? p : []).slice(0, LIMITS.story).map((e) => Array.isArray(e) ? [dateStr(e[0]), str(e[1], LIMITS.storyTitle), str(e[2], LIMITS.storyText), mid(e[3])] : null).filter((e) => e && (e[1] || e[2] || e[3]));
  if (f === 'book') return (Array.isArray(p) ? p : []).slice(0, LIMITS.book).map((e) => Array.isArray(e) ? [str(e[0], LIMITS.bookTitle), str(e[1], LIMITS.bookText), mid(e[2]), has(BGS, e[3]) ? e[3] : ''] : null).filter((e) => e && (e[0] || e[1] || e[2]));
  if (f === 'box') return { s: p && has(BOXES, p.s) ? p.s : 'classic' };
  if (f === 'letter') return { s: p && has(SEALS, p.s) ? p.s : 'wax' };
  return null;
}
export function formatMedia(f, p) {
  if (f === 'story') return p.map((e) => e[3]).filter(Boolean);
  if (f === 'book') return p.map((e) => e[2]).filter(Boolean);
  return [];
}

export function toArr(M, note, lk) {
  const arr = [M.type, M.to.trim().slice(0, LIMITS.to), note, M.font, M.bg, M.ext ? 'none' : M.mu,
    M.stk.map((s) => [s[0], Math.round(s[1]), Math.round(s[2])]), M.when || 0, lk, M.voice || '', M.photos.slice(0, LIMITS.photos), M.ext, M.since || 0,
    M.from, M.ask.trim().slice(0, LIMITS.ask)];
  const p = cleanPayload(M.f, M.p);
  const x = { f: M.f, d: { tc: M.d.tc, fr: M.d.fr, lay: M.d.lay, dc: M.d.dc } };
  if (p) x.p = p;
  if (M.pro) x.pro = options(M.pro);
  if (M.t) x.t = M.t;
  const m = p ? formatMedia(M.f, p) : [];
  if (m.length) x.m = m;
  arr.push(x);
  return arr;
}
export const encodeCard = (M, note, lk) => encodeArr(toArr(M, note, lk), 1);

// Разбор открытки из ссылки (v2.x–v4). Возвращает модель или null.
export function decodeCard(s) {
  const a = decodeArr(s, 1);
  if (!a || !TYPES[a[0]] || typeof a[1] !== 'string' || typeof a[2] !== 'string') return null;
  const M = blank();
  const x = a[15] && typeof a[15] === 'object' && !Array.isArray(a[15]) ? a[15] : {};
  Object.assign(M, {
    type: a[0], to: a[1].slice(0, LIMITS.to), note: a[2].slice(0, 4000),
    font: has(FONTS, a[3]) ? a[3] : 'serif', bg: has(BGS, a[4]) ? a[4] : 'classic', mu: has(MUS, a[5]) ? a[5] : 'none',
    stk: (Array.isArray(a[6]) ? a[6] : []).slice(0, 8).filter((q) => Array.isArray(q) && EMO[q[0]] && +q[1] >= 0 && +q[2] >= 0).map((q) => [+q[0], Math.min(90, +q[1]), Math.min(88, +q[2])]),
    when: +a[7] > 0 && +a[7] < 4e12 ? +a[7] : 0, lk: a[8] === 1 || a[8] === 2 ? a[8] : 0,
    voice: mid(a[9]), photos: (Array.isArray(a[10]) ? a[10] : []).map(mid).filter(Boolean).slice(0, LIMITS.photos), ext: okExt(a[11]),
    since: +a[12] > 0 && +a[12] < 4e12 ? +a[12] : 0, from: str(a[13], 30), ask: str(a[14], 60),
  });
  M.f = FORMATS.some((f) => f.k === x.f) ? x.f : 'card';
  M.p = cleanPayload(M.f, x.p);
  const d = x.d || {};
  M.d = { tc: has(TCOL, d.tc) ? d.tc : 'auto', fr: has(FRAMES, d.fr) ? d.fr : (x.f ? 'soft' : 'none'), lay: has(LAYOUTS, d.lay) ? d.lay : 'center', dc: has(DECOR, d.dc) ? d.dc : (x.f ? 'hearts' : 'none') };
  M.pro = options(x.pro);
  M.t = typeof x.t === 'string' ? x.t.slice(0, 40) : '';
  return M;
}
