// «Мои открытки»: список хранится только в этом браузере (localStorage 'mycards', формат v3 сохранён).
// Элемент: {id, key, name, kind, ts, inv?, fmt?, fav?, tpl?}
import { ls } from './dom.js';
const KEY = 'mycards', MAX = 60;
export const getMine = () => { const a = ls.get(KEY, []); return Array.isArray(a) ? a.filter((x) => x && typeof x.id === 'string') : []; };
export const setMine = (a) => ls.set(KEY, a.slice(0, MAX));
export function addMine(e) { const saved = setMine([e, ...getMine().filter((x) => x.id !== e.id)]); emit(); return saved; }
export function removeMine(id) { setMine(getMine().filter((x) => x.id !== id)); emit(); }
export function patchMine(id, p) { setMine(getMine().map((x) => (x.id === id ? { ...x, ...p } : x))); emit(); }
const subs = new Set();
export const onMine = (f) => { subs.add(f); return () => subs.delete(f); };
function emit() { subs.forEach((f) => { try { f(); } catch (e) { console.error(e); } }); }
addEventListener('storage', (e) => { if (e.key === KEY) emit(); });
