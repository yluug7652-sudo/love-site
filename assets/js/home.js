import { compare } from './premium/ui.js';
// Точка входа главной страницы: маршруты (главная / конструктор / получатель), секции главной.
import { $, el, icon, qsa, ls } from './core/dom.js';
import { initReveal, initCommon, openModal, toast, floatHearts } from './core/ui.js';
import { call } from './core/api.js';
import { FORMATS, CATS, TEMPLATES, tplById } from './card/data.js';
import { renderGift } from './card/render.js';
import { blank } from './card/model.js';
import { openStudio, fillTplGrid } from './card/builder.js';
import { openGift, leaveGift } from './card/viewer.js';
import { initMine, renderMine } from './card/mine.js';


// ===== НАСТРОЙКИ: ссылка для донатов и e-mail для «Для бизнеса» (пусто — кнопки скрыты) =====
const CFG = { support: '', email: '' };

initCommon();
const robots = document.querySelector('meta[name=robots]') || el('meta', { name: 'robots', content: 'index,follow' });
document.head.appendChild(robots);

function setView(v) {
  document.body.classList.remove('unbranded');
  document.body.dataset.view = v;
  ['home', 'studio', 'gift'].forEach((k) => { $(k).hidden = k !== v; });
  document.body.classList.toggle('viewer', v === 'gift');
  // персональные открытки не индексируются
  robots.content = v === 'gift' ? 'noindex,nofollow' : 'index,follow';
  qsa('.site-header nav a').forEach((a) => { if (a.dataset.go === 'studio') a.setAttribute('aria-current', 'page'); });
  if (v !== 'gift') { leaveGift(); document.title = 'LOVE CARDS — открытки, письма и цифровые подарки'; }
}

async function route() {
  const h = location.hash.slice(1);
  if (/^[ij]-/.test(h)) { location.replace('/invite#' + h); return; }
  if (/^[cg]-/.test(h)) { setView('gift'); scrollTo(0, 0); await openGift($('gift-stage'), h); return; }
  if (h === 'create' || h.startsWith('create-') || h === 'studio') {
    setView('studio');
    const fmt = h.startsWith('create-') ? h.slice(7) : '';
    openStudio(FORMATS.some((f) => f.k === fmt) ? { fmt } : tplById(fmt) ? { tpl: fmt } : {});
    scrollTo(0, 0);
    return;
  }
  const firstHome = !$('formats').childElementCount;
  if (firstHome) {
    buildHome(); initReveal($('formats')); initMine();
    import('./card/magic.js');
  }
  setView('home');
  if (h === 'about') openModal($('about-dlg'));
  if (h && h !== 'about') { const t = document.getElementById(h); if (t) setTimeout(() => t.scrollIntoView({ behavior: 'smooth' }), 30); }
  if (!firstHome && h === 'my') renderMine();
}

// ----- секции главной -----
function buildHome() {
  const fm = $('formats');
  FORMATS.forEach((f, i) => {
    fm.appendChild(el('a', { class: 'fmt reveal' + (i ? ' reveal-d' + Math.min(3, i) : ''), href: '#create-' + f.k },
      el('span', { class: 'ico' }, icon(f.ic)), f.nw ? el('span', { class: 'badge new', text: 'Новое' }) : null, el('b', { text: f.n }), el('p', { text: f.d }), el('span', { class: 'go' }, 'Создать', icon('arrowR'))));
  });
  const cats = $('tpl-cats');
  CATS.forEach(([k, n]) => {
    const b = el('button', { type: 'button', class: 'chip', 'aria-pressed': String(k === 'all'), dataset: { v: k }, text: n });
    b.onclick = () => { qsa('button', cats).forEach((x) => x.setAttribute('aria-pressed', String(x === b))); fillTplGrid($('tpl-grid'), k, false); };
    cats.appendChild(b);
  });
  fillTplGrid($('tpl-grid'), 'all', false);
  const collection=()=>{
    cats.querySelector('[data-v=premium]').click();
    cats.scrollIntoView({block:'center'});
  };
  $('atelier-open').onclick=collection;
  $('atelier-compare').onclick=()=>compare(collection);
  // демо-открытка в hero
  const demo = { ...blank(), type: 0, to: 'Для тебя', note: 'Это сердечко бьётся только для тебя ♥', bg: 'powder', font: 'elegant', d: { tc: 'auto', fr: 'soft', lay: 'center', dc: 'hearts' }, stk: [[6, 12, 14], [7, 74, 70]] };
  
  $('hero-demo').appendChild(renderGift(demo, { mode: 'live' }));
  floatHearts(document.querySelector('.hero'), 12);
}

// ----- подвал: опрос Pro, поддержка -----
function buildFooter() {
  if (CFG.support) { $('sup').href = CFG.support; $('sup').hidden = false; }
  if (CFG.email) { $('biz').href = 'mailto:' + CFG.email + '?subject=' + encodeURIComponent('Открытки для бизнеса'); $('biz').hidden = false; }
  $('pro-btn').onclick = () => { const done = !!ls.raw('pro-vote'); $('pro-msg').textContent = done ? 'Ты уже ответил(а), спасибо!' : ''; $('pro-send').disabled = done; openModal($('pro-dlg')); };
  $('pro-send').onclick = async () => {
    const f = qsa('input[name=pf]:checked').map((x) => x.value), p = (document.querySelector('input[name=pp]:checked') || {}).value || '';
    if (!f.length && !p) { $('pro-msg').textContent = 'Выбери хотя бы один вариант'; return; }
    $('pro-send').classList.add('is-loading');
    const r = await call('/api/vote', { method: 'POST', body: { f, p } });
    $('pro-send').classList.remove('is-loading');
    if (!r.ok) { $('pro-msg').textContent = r.error; return; }
    ls.set('pro-vote', '1'); $('pro-msg').textContent = 'Спасибо! Это поможет решить, что делать дальше.'; $('pro-send').disabled = true;
    setTimeout(() => $('pro-dlg').close(), 1500);
  };
  qsa('[data-about]').forEach((b) => { b.onclick = () => openModal($('about-dlg')); });
}

// Кнопки с data-go работают без перезагрузки.
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-go]');
  if (!a) return;
  const go = a.dataset.go;
  if (go === 'studio') { e.preventDefault(); if (location.hash === '#create') route(); else location.hash = 'create'; }
  else if (go === 'home') { e.preventDefault(); history.pushState(null, '', '/'); route(); scrollTo({ top: 0, behavior: 'smooth' }); }
  else if (go === 'my') { e.preventDefault(); if (location.hash === '#my') route(); else location.hash = 'my'; }
});

// пасхалка из v2: набери «love» или «люблю»
let kb = '';
addEventListener('keydown', (e) => { if (/INPUT|TEXTAREA/.test(e.target.tagName)) return; kb = (kb + e.key.toLowerCase()).slice(-6); if (/love$|люблю$/.test(kb)) { import('./core/ui.js').then((m) => m.rain()); } });
console.log('%c♥ Если ты это читаешь: я люблю тебя.', 'color:#D92D55;font-size:16px');

buildFooter();
addEventListener('hashchange', route);

route();
