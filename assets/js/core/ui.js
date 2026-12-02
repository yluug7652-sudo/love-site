// Общие элементы интерфейса: иконки, тема, шапка, уведомления, сердечки, модальные окна, шаринг.
import { el, icon, qsa, reduceMotion, ls } from './dom.js';

// Иконки лежат в /assets/img/icons.svg (спрайт <symbol id="i-имя">), подключаются через <use href="/assets/img/icons.svg#i-имя">.
export function injectIcons() {}

// ---------- тема ----------
export function initTheme() {
  const root = document.documentElement;
  qsa('[data-theme-toggle]').forEach((b) => {
    const upd = () => b.setAttribute('aria-label', root.dataset.theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему');
    upd();
    b.addEventListener('click', () => {
      const n = root.dataset.theme === 'dark' ? 'light' : 'dark';
      root.dataset.theme = n; ls.set('theme', n); upd();
      document.dispatchEvent(new CustomEvent('themechange'));
    });
  });
}
// ---------- шапка ----------
export function initHeader() {
  const h = document.querySelector('.site-header');
  if (!h) return;
  const on = () => h.classList.toggle('scrolled', scrollY > 6);
  addEventListener('scroll', on, { passive: true }); on();
  if (document.querySelector('.site-header nav.segmented')) document.body.classList.add('has-bottom-nav');
}
// ---------- уведомления ----------
let box;
export function toast(text, type = '') {
  if (!box) { box = el('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' }); document.body.appendChild(box); }
  const t = el('div', { class: 'toast ' + type }, icon(type === 'err' ? 'info' : 'check'), el('span', { text }));
  box.appendChild(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, type === 'err' ? 4800 : 2600);
}
// ---------- сердечки ----------
export function rain(n = 24) {
  if (reduceMotion()) return;
  let r = document.querySelector('.hearts-rain');
  if (!r) { r = el('div', { class: 'hearts-rain', 'aria-hidden': 'true' }); document.body.appendChild(r); }
  for (let i = 0; i < n; i++) {
    const s = el('span', { text: i % 4 ? '♥' : '❤️' });
    s.style.cssText = `left:${Math.random() * 100}vw;font-size:${12 + Math.random() * 22}px;animation-duration:${2.2 + Math.random() * 2.4}s;animation-delay:${Math.random() * 0.7}s;--dx:${(Math.random() - 0.5) * 120}px;--rot:${(Math.random() - 0.5) * 120}deg;opacity:${0.6 + Math.random() * 0.4}`;
    r.appendChild(s); setTimeout(() => s.remove(), 5600);
  }
}
export function floatHearts(host, n = 10) {
  if (reduceMotion()) return;
  const w = el('div', { class: 'float-hearts', 'aria-hidden': 'true' });
  for (let i = 0; i < n; i++) {
    const h = el('i');
    h.style.cssText = `left:${Math.random() * 100}%;--s:${8 + Math.random() * 16}px;--d:${7 + Math.random() * 8}s;--del:${-Math.random() * 12}s;--dx:${(Math.random() - 0.5) * 80}px`;
    w.appendChild(h);
  }
  host.appendChild(w);
}
// ---------- появление ----------
export function initReveal(root = document) {
  const items = qsa('.reveal:not(.in)', root);
  if (!('IntersectionObserver' in window) || reduceMotion()) { items.forEach((x) => x.classList.add('in')); return; }
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  items.forEach((x) => io.observe(x));
}
// ---------- модальные окна ----------
export function openModal(d) {
  if (!d) return;
  if (d.showModal) { if (!d.open) d.showModal(); } else d.setAttribute('open', '');
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); }, { once: true });
}
export function bindModalClose(root = document) {
  qsa('[data-close]', root).forEach((b) => b.addEventListener('click', () => b.closest('dialog')?.close()));
}
// ---------- копирование и шаринг ----------
export async function copyText(text, btn) {
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch {
    const t = el('textarea', { style: { position: 'fixed', opacity: '0' } }); t.value = text; document.body.appendChild(t); t.select();
    try { ok = document.execCommand('copy'); } catch { ok = false; } t.remove();
  }
  if (ok) { toast('Ссылка скопирована'); if (btn) { const o = btn.dataset.label || btn.textContent; btn.dataset.label = o; btn.classList.add('copied'); setTimeout(() => btn.classList.remove('copied'), 1600); } }
  else prompt('Скопируйте ссылку', text);
  return ok;
}
export function shareLinks(url, text) {
  const u = encodeURIComponent(url), t = encodeURIComponent(text);
  return [
    ['Telegram', 'https://t.me/share/url?url=' + u + '&text=' + t, 'tg'],
    ['WhatsApp', 'https://wa.me/?text=' + t + '%20' + u, 'wa'],
    ['ВКонтакте', 'https://vk.com/share.php?url=' + u + '&title=' + t, 'vk'],
    ['SMS', 'sms:?&body=' + t + '%20' + u, 'sms'],
  ].map(([n, h, k]) => el('a', { class: 'share-btn share-' + k, href: h, target: h.startsWith('sms') ? null : '_blank', rel: 'noopener' }, n));
}
// Шрифты для открыток подгружаются только когда нужны (экономим трафик на главной).
let cardFonts = false;
export function loadCardFonts() {
  if (cardFonts) return; cardFonts = true;
  const l = el('link', { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,600;1,500&family=JetBrains+Mono:wght@400;700&family=Caveat:wght@500;700&family=Marck+Script&family=Pacifico&family=Lobster&family=Comfortaa:wght@500;700&family=Bad+Script&family=Neucha&family=Unbounded:wght@600;700&display=swap' });
  document.head.appendChild(l);
}
export function initCommon() { injectIcons(); initTheme(); initHeader(); bindModalClose(); initReveal(); }
