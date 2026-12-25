import { liquid } from '../premium/liquid.js';
import { reveal } from '../premium/ui.js';
// Отрисовка открытки во всех форматах. Одна и та же функция используется в живом предпросмотре,
// в полном предпросмотре «как увидит получатель» и у самого получателя — поэтому расхождений нет.
import { el, icon, plural, reduceMotion, fmtDate } from '../core/dom.js';
import { TYPES, EMO, DARK_BGS, TCOL, BOXES, SEALS, FF } from './data.js';
import { mountArt } from './pixel.js';
import { rain } from '../core/ui.js';

const timers = new Set();
// Интервалы сами останавливаются, когда элемент убран со страницы.
function every(node, ms, f) {
  f();
  const t = setInterval(() => { if (!node.isConnected) { clearInterval(t); timers.delete(t); return; } f(); }, ms);
  timers.add(t);
}
export const isDarkBg = (M) => DARK_BGS.has(M.bg) || (M.bg === 'classic' && document.documentElement.dataset.theme === 'dark');

// ---------- общие части ----------
function sinceLine(M) {
  if (!M.since) return null;
  const p = el('p', { class: 'lc-tog' });
  every(p, 1000, () => {
    const ms = Date.now() - M.since, a = Math.abs(ms), d = Math.floor(a / 864e5), h = Math.floor((a % 864e5) / 36e5), m = Math.floor((a % 36e5) / 6e4), s = Math.floor((a % 6e4) / 1e3);
    p.textContent = (ms < 0 ? 'До встречи: ' : 'Мы вместе: ') + d + ' ' + plural(d, ['день', 'дня', 'дней']) + ' ' + h + ' ч ' + m + ' мин ' + s + ' с';
  });
  return p;
}
const fromLine = (M) => (M.from ? el('p', { class: 'lc-from', text: M.from === '*' ? 'От тайного поклонника ♥' : 'От ' + M.from + ' ♥' }) : null);

function noteEl(text, o) {
  const p = el('p', { class: 'lc-note' });
  if (o.typing && !reduceMotion() && text) {
    let i = 0;
    const letters = Array.from(text);
    const step = Math.max(12, Math.min(35, 7000 / text.length));
    const t = setInterval(() => { if (!p.isConnected && i > 0) return clearInterval(t); p.textContent += letters[i++]; if (i >= letters.length) clearInterval(t); }, step);
  } else p.textContent = text;
  return p;
}

function gallery(ids, o, cls = 'lc-gal') {
  if (!ids || !ids.length) return null;
  const g = el('div', { class: cls });
  ids.forEach((id, i) => {
    const src = o.src(id);
    if (!src) return;
    const img = el('img', { src, alt: 'Фото ' + (i + 1), loading: 'lazy', decoding: 'async' });
    img.onerror = () => img.closest('.ph')?.classList.add('broken');
    g.appendChild(el('figure', { class: 'ph' }, img));
  });
  return g.childElementCount ? g : null;
}

export function embedEl(e) {
  if (!e) return null;
  const f = el('iframe', { allow: 'autoplay; encrypted-media; clipboard-write', loading: 'lazy', title: 'Музыка', referrerpolicy: 'strict-origin-when-cross-origin' });
  if (e[0] === 'sp') { f.src = 'https://open.spotify.com/embed/' + e[1] + '?theme=0'; f.height = e[1].startsWith('track') ? 152 : 352; }
  else if (e[0] === 'yt') { f.src = 'https://www.youtube-nocookie.com/embed/' + e[1]; f.allowFullscreen = true; f.style.aspectRatio = '16/9'; }
  else { f.src = 'https://w.soundcloud.com/player/?url=' + encodeURIComponent('https://soundcloud.com/' + e[1]) + '&color=%23d92d55&auto_play=false&hide_related=true&show_comments=false'; f.height = 166; }
  return el('div', { class: 'lc-embed' }, f);
}

// Вопрос «Да / Нет»: кнопка «Нет» убегает, «Да» запускает сердечки.
function askBox(M, o) {
  if (!M.ask) return null;
  const box = el('div', { class: 'lc-ask' });
  const q = el('p', { class: 'lc-q', text: M.ask });
  const yes = el('button', { type: 'button', class: 'btn btn-primary', text: 'Да ♥' });
  const no = el('button', { type: 'button', class: 'btn btn-secondary lc-no', text: 'Нет' });
  const ab = el('div', { class: 'lc-ab' }, yes, no);
  box.append(q, ab);
  if (o.answered) { ab.hidden = true; q.textContent = 'Ответ «Да» уже отправлен ♥'; return box; }
  const TX = ['Нет', 'Подумай ещё', 'Точно?', 'Ну пожалуйста', 'Не вариант'];
  let n = 0;
  const dodge = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    n++; no.textContent = TX[Math.min(n, TX.length - 1)];
    const w = Math.max(0, ab.clientWidth - no.offsetWidth - 8);
    no.style.transform = 'translate(' + (Math.random() - 0.5) * Math.min(w, 260) + 'px,' + (Math.random() - 0.5) * 70 + 'px)';
  };
  no.addEventListener('pointerenter', dodge); no.addEventListener('pointerdown', dodge); no.addEventListener('click', dodge);
  yes.addEventListener('click', async () => {
    yes.disabled = true;
    const error = await o.onYes?.();
    yes.disabled = false;
    if (error) { q.textContent = M.ask + ' ' + error; return; }
    ab.hidden = true;
    q.textContent = o.mode === 'gift' ? (o.cid ? 'Ура! Отправитель уже знает ♥' : 'Ура! ♥') : 'Ура! Так получатель ответит «Да» ♥';
    rain(); rain();

  });
  return box;
}

function decorLayer(dc) {
  if (!dc || dc === 'none' || reduceMotion()) return null;
  const w = el('div', { class: 'lc-decor', dataset: { dc }, 'aria-hidden': 'true' });
  const n = dc === 'sparkles' ? 14 : 10;
  for (let i = 0; i < n; i++) {
    const s = el('i');
    s.style.cssText = `left:${(i * 37 + 11) % 100}%;--d:${7 + ((i * 13) % 7)}s;--del:${-((i * 7) % 11)}s;--s:${8 + ((i * 5) % 12)}px;--dx:${((i % 5) - 2) * 18}px;top:${(i * 53) % 100}%`;
    w.appendChild(s);
  }
  return w;
}

// Иллюстрация + стикеры. В конструкторе стикеры можно перетаскивать (onStickerMove).
function artBlock(M, o) {
  const type = TYPES[M.type] || TYPES[0];
  const cv = el('canvas', { class: 'lc-cv', width: 56, height: 56, role: 'img', 'aria-label': 'Иллюстрация: ' + type.n });
  const wrap = el('div', { class: 'lc-art' }, cv);
  const art = mountArt(cv, type.k, { dark: isDarkBg(M), still: o.still });
  if (o.burst) art.burst = 1;
  if (M.t === 'ny-globe') {
    wrap.classList.add('snow-globe');
    wrap.append(decorLayer('snow') || '');
    const shake = el('button', { type:'button', class:'globe-shake', 'aria-label':'Встряхнуть снежный шар' });
    shake.onclick = () => {
      art.burst = 1;
      if (!reduceMotion()) {
        wrap.animate?.([{transform:'rotate(-8deg)'},{transform:'rotate(8deg)'},{transform:'rotate(0)'}], {duration:450});
        wrap.querySelectorAll('i').forEach(flake => {
          flake.animate?.([{transform:'translateY(0)'},{transform:'translateY(-80px)'},{transform:'translateY(60px)'}], {duration:1300});
        });
      }
    };
    wrap.append(shake);
  }
  if (type.k === 'letter') {
    const b = el('button', { type: 'button', class: 'lc-open', text: 'Открыть письмо' });
    b.onclick = () => { if (art.opened > 0) { art.opened = 0; b.textContent = 'Открыть письмо'; } else { art.opened = 0.01; b.textContent = 'Закрыть письмо'; } };
    wrap.appendChild(b);
  }
  M.stk.forEach((s, idx) => {
    const e = el('span', { class: 'lc-stk', text: EMO[s[0]] || '❤️', 'aria-hidden': 'true' });
    e.style.left = s[1] + '%'; e.style.top = s[2] + '%';
    if (o.onStickerMove) {
      e.classList.add('drag');
      e.onpointerdown = (ev) => {
        ev.preventDefault();
        const r = wrap.getBoundingClientRect();
        const mv = (m) => { s[1] = Math.max(0, Math.min(90, ((m.clientX - r.left) / r.width) * 100 - 5)); s[2] = Math.max(0, Math.min(88, ((m.clientY - r.top) / r.height) * 100 - 5)); e.style.left = s[1] + '%'; e.style.top = s[2] + '%'; };
        const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); o.onStickerMove(idx, s); };
        addEventListener('pointermove', mv); addEventListener('pointerup', up);
      };
    }
    wrap.appendChild(e);
  });
  return wrap;
}

function shell(M, cls) {
  const tc = TCOL.find((x) => x[0] === M.d.tc);
  const c = el('article', { class: 'lc ' + cls, dataset: { surface:M.pro?.surface||'', bg: M.bg, font: M.font, fr: M.d.fr, lay: M.d.lay, dark: isDarkBg(M) ? '1' : '0' } });
  liquid(c);
  if (tc && tc[2]) c.style.setProperty('--tc', tc[2]);
  c.style.setProperty('--ff', FF[M.font] || FF.serif);
  return c;
}

// ---------- форматы ----------
function cardBody(M, o, note) {
  const to = el('h2', { class: 'lc-to', text: M.to || 'Для тебя' });
  const body = el('div', { class: 'lc-body' }, to, noteEl(note, o), sinceLine(M), fromLine(M), askBox(M, o));
  return body;
}

function renderPlain(M, o) {
  const c = shell(M, 'lc-card');
  const paper = el('div', { class: 'lc-paper' }, artBlock(M, o), gallery(M.photos, o), cardBody(M, o, o.note), embedEl(M.ext));
  c.append(decorLayer(M.d.dc) || '', paper);
  return c;
}

function renderLetter(M, o) {
  const seal = SEALS.find((s) => s[0] === (M.p && M.p.s)) || SEALS[0];
  const c = shell(M, 'lc-letter');
  c.style.setProperty('--seal', seal[2]);
  const paper = el('div', { class: 'lt-paper' },
    M.t === 'ny-tree' ? artBlock(M,o) : null,
    el('p', { class: 'lt-date', text: fmtDate(o.date || Date.now()) }),
    el('h2', { class: 'lc-to', text: (M.to ? M.to : 'Дорогой человек') + ',' }),
    noteEl(o.note, o), gallery(M.photos, o, 'lc-gal lt-gal'), sinceLine(M), fromLine(M) || el('p', { class: 'lc-from', text: 'С любовью ♥' }), askBox(M, o), embedEl(M.ext));
  if (o.mode === 'live') { c.classList.add('is-open', 'no-env'); c.append(paper); return c; }
  const btn = el('button', { type: 'button', class: 'lt-seal', 'aria-label': 'Снять печать и открыть письмо' }, icon('heartFill'));
  const env = el('div', { class: 'lt-env' },
    el('div', { class: 'lt-back' }), el('div', { class: 'lt-front' }), el('div', { class: 'lt-flap' }), btn,
    el('p', { class: 'lt-to', text: M.to ? 'Кому: ' + M.to : 'Тебе ♥' }));
  const hint = el('p', { class: 'lt-hint', text: 'Нажми на печать, чтобы открыть' });
  c.append(decorLayer(M.d.dc) || '', el('div', { class: 'lt-stage' }, env, hint), paper);
  paper.hidden = true;
  btn.onclick = () => {
    btn.disabled = true; c.classList.add('opening'); hint.hidden = true;
    const t = reduceMotion() ? 0 : 1400;
    setTimeout(() => { paper.hidden = false; c.classList.add('is-open'); o.onOpen && o.onOpen(); if(M.pro?.effect) reveal(c,M.pro); else rain(18); }, t);
  };
  return c;
}

function renderBox(M, o) {
  const st = BOXES.find((s) => s[0] === (M.p && M.p.s)) || BOXES[0];
  const c = shell(M, 'lc-boxwrap');
  c.style.setProperty('--box', st[2]); c.style.setProperty('--ribbon', st[3]);
  const inner = renderPlain(M, o);
  inner.classList.add('bx-inner');
  if (o.mode === 'live') { c.classList.add('is-open', 'no-box'); c.append(inner); return c; }
  const box = el('button', { type: 'button', class: 'bx', 'aria-label': 'Открыть подарок' },
    el('span', { class: 'bx-glow' }), el('span', { class: 'bx-body' }, el('span', { class: 'bx-rib-v' })), el('span', { class: 'bx-lid' }, el('span', { class: 'bx-rib-v' }), el('span', { class: 'bx-bow' }, el('i'), el('i'))));
  const hint = el('p', { class: 'bx-hint', text: 'Тебе подарок! Нажми, чтобы открыть' });
  const stage = el('div', { class: 'bx-stage' }, box, hint);
  c.append(stage, inner);
  inner.hidden = true;
  box.onclick = () => {
    if (c.classList.contains('opening')) return;
    c.classList.add('opening'); hint.hidden = true;
    const t = reduceMotion() ? 0 : 1500;
    if (!M.pro?.effect) setTimeout(() => { rain(30); }, reduceMotion() ? 0 : 700);
    setTimeout(() => { stage.hidden = true; inner.hidden = false; reveal(c,M.pro); c.classList.add('is-open'); o.onOpen && o.onOpen(); }, t);
  };
  return c;
}

export const STORY_SAMPLE = [['', 'Знакомство', 'Тот самый день, когда всё началось.', ''], ['', 'Первая встреча', 'Помню каждую минуту.', ''], ['', 'Первое путешествие', 'Дорога, смех и самые красивые закаты.', ''], ['', 'Особенный момент', 'Тот момент, когда я понял(а): это ты.', '']];
function fmtEv(d) {
  if (!d) return '';
  const [y, m, dd] = d.split('-').map(Number);
  if (!dd) return new Date(y, m - 1, 1).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
  return new Date(y, m - 1, dd).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
}
function renderStory(M, o) {
  const c = shell(M, 'lc-story');
  const ev = M.p || [];
  const head = el('header', { class: 'st-head' }, el('p', { class: 'eyebrow', text: 'Наша история' }), el('h2', { class: 'lc-to', text: M.to || 'Для тебя' }));
  const ol = el('ol', { class: 'st-line' });
  ev.forEach((e, i) => {
    const ph = e[3] ? gallery([e[3]], o, 'st-ph') : null;
    ol.appendChild(el('li', { class: 'st-ev', style: { '--i': i } }, el('span', { class: 'st-dot', 'aria-hidden': 'true' }),
      el('div', { class: 'st-card' }, e[0] ? el('time', { class: 'st-date', text: fmtEv(e[0]) }) : null, ph, e[1] ? el('h3', { class: 'st-title', text: e[1] }) : null, e[2] ? el('p', { class: 'st-text', text: e[2] }) : null)));
  });
  ol.appendChild(el('li', { class: 'st-ev st-today', style: { '--i': ev.length } }, el('span', { class: 'st-dot', 'aria-hidden': 'true' }),
    el('div', { class: 'st-card' }, el('time', { class: 'st-date', text: 'Сегодня · ' + fmtDate(Date.now()) }), el('h3', { class: 'st-title', text: 'И это только начало' }), sinceLine(M), noteEl(o.note, o))));
  c.append(decorLayer(M.d.dc) || '', el('div', { class: 'lc-paper' }, head, el('div', { class: 'st-art' }, artBlock(M, o)), gallery(M.photos, o), ol, el('div', { class: 'lc-body' }, fromLine(M), askBox(M, o)), embedEl(M.ext)));
  // анимированное появление событий при прокрутке
  if ('IntersectionObserver' in window && !reduceMotion() && o.mode !== 'live') {
    const io = new IntersectionObserver((es) => es.forEach((x) => { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } }), { threshold: 0.2 });
    requestAnimationFrame(() => ol.querySelectorAll('.st-ev').forEach((li) => io.observe(li)));
  } else ol.querySelectorAll('.st-ev').forEach((li) => li.classList.add('in'));
  return c;
}

export const BOOK_SAMPLE = [['Глава 1. Мы', 'Мы хотели выпить по чашке кофе. Потом закрылась кофейня, и мы ещё три часа шли пешком.', '', ''], ['Глава 2. Ты', 'Ты всегда отдаёшь мне самую хрустящую корочку. Даже когда думаешь, что я не замечаю.', '', '']];
function renderBook(M, o) {
  const c = shell(M, 'lc-book');
  const pagesData = M.p || [];
  const pages = [];
  pages.push(el('section', { class: 'bk-page bk-cover' }, el('p', { class: 'eyebrow', text: 'Книга для тебя' }), el('h2', { class: 'lc-to', text: M.to || 'Для тебя' }), artBlock(M, o), el('p', { class: 'bk-tip', text: 'Листай →' })));
  pagesData.forEach((p, i) => {
    const pg = el('section', { class: 'bk-page', dataset: p[3] ? { bg: p[3] } : {} }, el('p', { class: 'bk-num', text: String(i + 1) }), p[0] ? el('h3', { class: 'bk-title', text: p[0] }) : null, p[2] ? gallery([p[2]], o, 'bk-ph') : null, p[1] ? el('p', { class: 'bk-text', text: p[1] }) : null);
    pages.push(pg);
  });
  pages.push(el('section', { class: 'bk-page bk-end' }, gallery(M.photos, o), noteEl(o.note, { ...o, typing: false }), sinceLine(M), fromLine(M), askBox(M, o)));
  const track = el('div', { class: 'bk-pages' }, ...pages);
  let cur = 0;
  const num = el('span', { class: 'bk-pos' });
  const prev = el('button', { type: 'button', class: 'btn btn-secondary btn-icon', 'aria-label': 'Предыдущая страница' }, icon('arrowL'));
  const next = el('button', { type: 'button', class: 'btn btn-primary btn-icon', 'aria-label': 'Следующая страница' }, icon('arrowR'));
  const go = (n, dir) => {
    n = Math.max(0, Math.min(pages.length - 1, n));
    if (n === cur && dir) return;
    pages.forEach((p, i) => { p.classList.toggle('on', i === n); p.classList.toggle('past', i < n); p.setAttribute('aria-hidden', i === n ? 'false' : 'true'); });
    if (dir) { pages[n].classList.remove('flip-l', 'flip-r'); void pages[n].offsetWidth; pages[n].classList.add(dir > 0 ? 'flip-r' : 'flip-l'); }
    cur = n; num.textContent = n + 1 + ' / ' + pages.length; prev.disabled = n === 0; next.disabled = n === pages.length - 1;
    if (n === pages.length - 1 && dir && o.mode !== 'live') rain(14);
  };
  prev.onclick = () => go(cur - 1, -1); next.onclick = () => go(cur + 1, 1);
  let sx = null;
  track.addEventListener('pointerdown', (e) => { sx = e.clientX; });
  track.addEventListener('pointerup', (e) => { if (sx === null) return; const dx = e.clientX - sx; sx = null; if (Math.abs(dx) > 40) go(cur + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1); });
  c.tabIndex = 0;
  c.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') go(cur + 1, 1); else if (e.key === 'ArrowLeft') go(cur - 1, -1); });
  c.append(decorLayer(M.d.dc) || '', el('div', { class: 'lc-paper' }, track, el('nav', { class: 'bk-nav', 'aria-label': 'Страницы' }, prev, num, next)), embedEl(M.ext) || '');
  go(o.page || 0);
  c.goPage = (n) => go(n, n > cur ? 1 : -1);
  return c;
}

// o: { mode: 'live'|'preview'|'gift', src(id)→url, note (расшифрованный текст), typing, onYes, onOpen, onStickerMove, answered, still }
export function renderGift(M, o) {
  o = { mode: 'live', src: () => '', note: M.note, ...o };
  if (M.f === 'letter') return renderLetter(M, o);
  if (M.f === 'box') return renderBox(M, o);
  if (M.f === 'story') return renderStory(M, o);
  if (M.f === 'book') return renderBook(M, o);
  return renderPlain(M, o);
}

// Миниатюра шаблона для галереи: статичный кадр иллюстрации на фоне.
export function renderThumb(tpl) {
  const t = TYPES.findIndex((x) => x.k === tpl.k);
  const cv = el('canvas', { class: 'lc-cv', width: 56, height: 56, 'aria-hidden': 'true' });
  const box = el('div', { class: 'tpl-thumb lc', dataset: { surface:tpl.surface||'', bg: tpl.bg, fr: tpl.fr, dark: DARK_BGS.has(tpl.bg) ? '1' : '0' } }, el('div', { class: 'lc-art' }, cv));
  if (tpl.id === 'ny-globe') box.firstChild.classList.add('snow-globe');
  mountArt(cv, TYPES[t < 0 ? 0 : t].k, { dark: DARK_BGS.has(tpl.bg), still: true });
  return box;
}
