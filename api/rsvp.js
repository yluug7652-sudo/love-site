import { redis, send, readBody, sameOrigin, limited, sha, toObj, wrap } from '../lib/server.js';

const ID_RE = /^[a-f0-9]{9}$/;
const KEY_RE = /^[a-f0-9]{24}$/;
const ANSWERS = ['yes', 'maybe', 'no'];
const MAX_GUESTS_PER_INVITE = 500;

const clean = (t, max) =>
  String(t ?? '').replace(/[\u0000-\u0009\u000B-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);

export default wrap(async (req, res) => {
  const r = redis();
  const u = new URL(req.url, 'http://x');

  // Гость отправляет ответ (повторный ответ с тем же именем заменяет прежний).
  if (req.method === 'POST') {
    if (!sameOrigin(req)) return send(res, 403, 'Forbidden');
    if (await limited(req, 'rsvp', 30)) return send(res, 429, 'Too many requests');
    const buf = await readBody(req, 3000);
    if (!buf) return send(res, 413, 'Too large');
    let b;
    try { b = JSON.parse(buf.toString('utf8')); } catch { return send(res, 400, 'Invalid JSON'); }
    const id = b?.id;
    const name = clean(b?.name, 40);
    const a = b?.a;
    const g = Math.min(10, Math.max(1, parseInt(b?.g, 10) || 1));
    if (typeof id !== 'string' || !ID_RE.test(id) || !name || !ANSWERS.includes(a)) return send(res, 400, 'Bad request');
    if (!(await r.exists('c:' + id))) return send(res, 404, 'Not found');
    if (await r.get('hid:' + id)) return send(res, 451, 'Hidden');
    const field = sha(name.toLowerCase()).slice(0, 12);
    if (!(await r.hexists('rv:' + id, field)) && (await r.hlen('rv:' + id)) >= MAX_GUESTS_PER_INVITE) return send(res, 409, 'Too many guests');
    await r.hset('rv:' + id, {
      [field]: JSON.stringify({ n: name, a, g: a === 'no' ? 0 : g, q: clean(b?.q, 200), c: clean(b?.c, 200), ts: Date.now() }),
    });
    return send(res, 200, { ok: true });
  }

  // Организатор читает ответы гостей (нужен секретный ключ из заголовка x-card-key).
  if (req.method === 'GET') {
    const id = u.searchParams.get('id') || '';
    const key = String(req.headers['x-card-key'] || '');
    if (!ID_RE.test(id) || !KEY_RE.test(key)) return send(res, 400, 'Bad request');
    const kh = await r.get('ck:' + id);
    if (!kh || kh !== sha(key)) return send(res, 403, 'Forbidden');
    const raw = toObj(await r.hgetall('rv:' + id));
    const items = Object.values(raw).map((v) => { try { return JSON.parse(v); } catch { return null; } }).filter(Boolean).sort((x, y) => y.ts - x.ts);
    const sum = { yes: 0, maybe: 0, no: 0, people: 0 };
    for (const it of items) {
      sum[it.a] = (sum[it.a] || 0) + 1;
      if (it.a === 'yes') sum.people += it.g || 1;
    }
    return send(res, 200, { items, sum });
  }

  return send(res, 405, 'Method not allowed');
});
