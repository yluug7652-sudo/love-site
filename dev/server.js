// Локальный сервер разработки, повторяющий поведение Vercel для этого проекта:
// статика с cleanUrls, rewrites и headers из vercel.json, /api/<имя> → default-экспорт api/<имя>.js.
// Запуск: npm run dev   (по умолчанию поднимает и mock Upstash, если UPSTASH_REDIS_REST_URL не задан).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createMockUpstash } from './mock-upstash.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
const TYPES = { '.woff2':'font/woff2', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon' };
const PRIVATE = /^\/(dev|tests|node_modules|lib|api\/.*\.js$)|^\/(\.|package|README|AUDIT)/;

function matchHeaders(p) {
  const out = {};
  for (const h of cfg.headers || []) {
    const re = new RegExp('^' + h.source.replace(/\(\.\*\)/g, '.*').replace(/:path\*/g, '.*') + '$');
    if (re.test(p)) for (const { key, value } of h.headers) out[key.toLowerCase()] = value;
  }
  return out;
}

export async function startDev({ port = 0, upstashUrl, upstashToken, adminToken = 'admin-token-for-local-tests-123' } = {}) {
  let mock = null;
  if (!upstashUrl) {
    mock = createMockUpstash({ token: 'test-token' });
    await new Promise((r) => mock.server.listen(0, '127.0.0.1', r));
    upstashUrl = 'http://127.0.0.1:' + mock.server.address().port;
    upstashToken = 'test-token';
  }
  process.env.UPSTASH_REDIS_REST_URL = upstashUrl;
  process.env.UPSTASH_REDIS_REST_TOKEN = upstashToken;
  process.env.ADMIN_TOKEN = adminToken;
  process.env.REDIS_TIMEOUT_MS = process.env.REDIS_TIMEOUT_MS || '1500';
  const handlers = {};
  const server = http.createServer(async (req, res) => {
    let u = new URL(req.url, 'http://localhost');
    let p = decodeURIComponent(u.pathname);
    for (const rw of cfg.rewrites || []) if (rw.source === p) p = rw.destination;
    const hdr = matchHeaders(u.pathname);
    for (const [k, v] of Object.entries(hdr)) res.setHeader(k, v);
    if (p.startsWith('/api/')) {
      const name = p.slice(5).replace(/\/$/, '');
      if (!/^[a-z]+$/.test(name) || !fs.existsSync(path.join(ROOT, 'api', name + '.js'))) { res.statusCode = 404; return res.end('Not found'); }
      try {
        handlers[name] = handlers[name] || (await import(pathToFileURL(path.join(ROOT, 'api', name + '.js')).href)).default;
        req.url = p + u.search;
        return await handlers[name](req, res);
      } catch (e) { console.error(e); res.statusCode = 500; return res.end('dev server error'); }
    }
    if (PRIVATE.test(p)) { res.statusCode = 404; return res.end('Not found'); }
    // cleanUrls: /invite → invite.html, /privacy.html → 308 /privacy
    if (cfg.cleanUrls && p.endsWith('.html')) { res.statusCode = 308; res.setHeader('location', p.replace(/(index)?\.html$/, '') + u.search); return res.end(); }
    let file = path.join(ROOT, p);
    if (p.endsWith('/')) file = path.join(file, 'index.html');
    else if (!path.extname(p) && fs.existsSync(file + '.html')) file += '.html';
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.statusCode = 404; res.setHeader('content-type', 'text/html; charset=utf-8');
      const nf = path.join(ROOT, '404.html');
      return res.end(fs.existsSync(nf) ? fs.readFileSync(nf) : 'Not found');
    }
    res.setHeader('content-type', TYPES[path.extname(file)] || 'application/octet-stream');
    res.end(fs.readFileSync(file));
  });
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  return { server, mock, base, close: () => { server.close(); mock && mock.server.close(); } };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  startDev({ port: Number(process.env.PORT || 3000), upstashUrl: process.env.UPSTASH_REDIS_REST_URL, upstashToken: process.env.UPSTASH_REDIS_REST_TOKEN, adminToken: process.env.ADMIN_TOKEN || undefined })
    .then(({ base, mock }) => console.log('LOVE CARDS dev: ' + base + (mock ? ' (in-memory Upstash mock: ' + process.env.UPSTASH_REDIS_REST_URL + ', управление: POST ' + process.env.UPSTASH_REDIS_REST_URL + '/__ctl {"down":true})' : ' (real Upstash)')));
}
