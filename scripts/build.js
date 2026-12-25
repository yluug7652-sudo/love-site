import { readFileSync, writeFileSync, existsSync, unlinkSync } from 'node:fs';
import { gallery, winter } from '../assets/js/collection.js';

const origin = 'https://love-justforu.vercel.app';
const enabled = !['0','false','off'].includes((process.env.LOVE_WINTER || '').toLowerCase());
const write = (file, text) => writeFileSync(file,text.trimEnd()+'\n');
write('assets/js/settings.js', 'export const winterEnabled = '+enabled+';\nexport const analyticsEnabled = '+(process.env.LOVE_ANALYTICS !== 'off')+';');
const examples = enabled ? [...gallery,...winter] : gallery;
const home = readFileSync('index.html','utf8');
const header = home.match(/<a class="logo".*?<\/a>/)[0];
const icon = name => `<svg class="i" aria-hidden="true"><use href="/assets/img/icons.svg#i-${name}"/></svg>`;
const link = ([slug,id,name], i) => `<a href="/${slug}" class="demo-cover" data-demo="${id}">
  <span class="still" aria-hidden="true"><span class="keepsake">${id==='wedding'?'А & М':icon(id.startsWith('ny-') ? ['letter','sparkle','gift','moon','star','timeline','clock'][i] : ['heartFill','heartFill','gift','timeline','book'][i] || (id==='ny-star'?'star':'sparkle'))}</span></span>
  <span class="demo-label">${name}${icon('arrowR')}</span></a>`;
const grid = `<section class="section container" id="gallery" aria-labelledby="gallery-title">
  <div class="section-head"><div><p class="eyebrow">Галерея подарков</p><h2 class="h2" id="gallery-title">Открой и попробуй</h2></div>
  <p class="lead">Примеры можно открыть без регистрации. Выбери понравившийся и подставь свои слова.</p></div>
  <div class="demo-grid">${gallery.map(link).join('\n')}</div>
</section>`;
const snow = `<section id="winter" class="container" aria-labelledby="winter-title">
  <div class="winter-inner"><p class="eyebrow">Зимняя коллекция · 07</p>
  <h2 class="h2" id="winter-title">Пока за окном идёт снег</h2>
  <div class="winter-list">${winter.map(link).join('\n')}</div></div>
</section>`;
const collection = '<!-- collection:start -->\n'+grid+(enabled?'\n'+snow:'')+'\n  <!-- collection:end -->';
if (!home.includes('<!-- collection:start -->')) throw Error('Missing home section');
write('index.html',home.replace(/<!-- collection:start -->[\s\S]*?<!-- collection:end -->/,collection));
for (const [slug,id,name,intro,how] of examples) {
  const invite = id==='wedding';
  const isWinter = id.startsWith('ny-');
  const href = invite ? '/invite#wedding' : '/#create-'+id;
  const desc = isWinter ? name+' онлайн. Открой пример, измени текст и отправь близким по ссылке или QR-коду.' : intro;
  const body = isWinter ? (id==='ny-future' ? 'В редакторе уже выбрана полночь первого января. Измени дату на свою. В примере письмо можно открыть сразу.' : id==='ny-globe' ? 'Коснись стекла, чтобы поднять снежную метель. Добавь своё пожелание и отправь этот маленький зимний мир близкому человеку.' : 'Добавь своё поздравление, фотографию или запись голоса. Время открытия можно назначить заранее на шаге «Слова».') : how;
  const title = name+' онлайн — LOVE CARDS';
  write(slug+'.html',`<!doctype html>
<html lang="ru"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${title}</title><meta name="description" content="${desc}">
<link rel="canonical" href="${origin}/${slug}"><link rel="icon" href="/favicon.svg">
<meta property="og:type" content="website"><meta property="og:locale" content="ru_RU"><meta property="og:site_name" content="LOVE CARDS">
<meta property="og:title" content="${title}"><meta property="og:description" content="${desc}">
<meta property="og:url" content="${origin}/${slug}"><meta property="og:image" content="${origin}/assets/img/og-${invite?'invite':'image'}.png">
<meta name="twitter:card" content="summary_large_image">
<script src="/assets/js/theme-init.js"></script><script type="module" src="/assets/js/demo.js"></script>
<link rel="stylesheet" href="/assets/css/fonts.css"><link rel="stylesheet" href="/assets/css/base.css">
<link rel="stylesheet" href="/assets/css/${invite?'invite':'card'}.css"><link rel="stylesheet" href="/assets/css/gallery.css">
</head><body data-template="${id}">
<header class="site-header"><div class="container bar">${header}<a href="/#gallery" class="btn btn-ghost btn-sm">Все примеры</a></div></header>
<main class="container example" itemscope itemtype="https://schema.org/WebPage">
  <article><p class="eyebrow">${isWinter?'Зимняя коллекция':'Галерея подарков'}</p>
    <h1 class="h1" itemprop="name">${name}</h1><p class="lead" itemprop="description">${isWinter?desc:intro}</p>
    <p>${body}</p>
    <a class="btn btn-primary btn-lg" id="make" href="${href}">${invite?'Создать своё приглашение':'Создать свой подарок'} ${icon('arrowR')}</a>
  </article>
  <div id="example" aria-label="Интерактивный пример"><p role="status">Открываем пример…</p></div>
</main>
<footer class="site-footer"><div class="container"><span>LOVE CARDS</span><nav><a href="/#templates">Шаблоны</a><a href="/privacy">Конфиденциальность</a></nav></div></footer>
</body></html>`);
}
if (!enabled) for (const [slug] of winter) if (existsSync(slug+'.html')) unlinkSync(slug+'.html');
const contact = (process.env.LOVE_CONTACT_EMAIL || 'yluug54@gmail.com').trim();
if (!/^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(contact)) throw Error('Invalid LOVE_CONTACT_EMAIL');
const privacy = readFileSync('privacy.html','utf8');
write('privacy.html', privacy.replace(/<a id="owner-email"[^>]*>[^<]*<\/a>/, `<a id="owner-email" href="mailto:${contact}">${contact}</a>`));
const paths = ['', 'invite', 'privacy', ...examples.map(x=>x[0])];
write('sitemap.xml',`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map(p=>'  <url><loc>'+origin+'/'+p+'</loc></url>').join('\n')}
</urlset>`);
console.log('LOVE CARDS 5.2 · '+paths.length+' public URLs · winter '+enabled);

// Only static public files are served. Vercel bundles api/ independently.
const { mkdirSync, cpSync } = await import('node:fs');
mkdirSync('public',{recursive:true});
for (const file of ['assets','qrcode.js','robots.txt','sitemap.xml','site.webmanifest','favicon.svg','404.html','admin.html',
  ...paths.map(p=>(p || 'index')+'.html')]) cpSync(file,'public/'+file,{recursive:true});
if (!enabled) for (const [slug] of winter) {
  const file = 'public/'+slug+'.html';
  if (existsSync(file)) unlinkSync(file);
}
