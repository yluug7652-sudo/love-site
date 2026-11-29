import { redis, send, readBody, sameOrigin, limited, wrap } from '../lib/server.js';

const ID_RE = /^[a-f0-9]{9}$/;
const EMOJI = ['❤️', '😍', '🥹', '🔥', '🎉'];

export default wrap(async (req, res) => {
  const r = redis();

  if (req.method === 'GET') {
    const id = new URL(req.url, 'http://x').searchParams.get('id') || '';
    if (!ID_RE.test(id)) return send(res, 400, 'Bad id');
    // При отключённом авторазборе клиент Upstash отдаёт HGETALL плоским списком [поле, значение, ...].
    const raw = (await r.hgetall('r:' + id)) || {};
    const h = Array.isArray(raw)
      ? Object.fromEntries(Array.from({ length: raw.length / 2 }, (_, i) => [raw[i * 2], raw[i * 2 + 1]]))
      : raw;
    const out = { o: Number(h.o) || 0, y: Number(h.y) || 0, r: {} };
    for (const [k, v] of Object.entries(h)) if (k.startsWith('e:')) out.r[k.slice(2)] = Number(v) || 0;
    return send(res, 200, out);
  }

  if (req.method === 'POST') {
    if (!sameOrigin(req)) return send(res, 403, 'Forbidden');
    if (await limited(req, 'react', 200)) return send(res, 429, 'Too many requests');
    const buf = await readBody(req, 2000);
    if (!buf) return send(res, 413, 'Too large');
    let body;
    try { body = JSON.parse(buf.toString('utf8')); } catch { return send(res, 400, 'Invalid JSON'); }
    const { id, type, emoji } = body || {};
    const okType = type === 'open' || type === 'yes' || (type === 'react' && EMOJI.includes(emoji));
    if (typeof id !== 'string' || !ID_RE.test(id) || !okType) return send(res, 400, 'Bad request');
    if (!(await r.exists('c:' + id))) return send(res, 404, 'Not found');
    const field = type === 'open' ? 'o' : type === 'yes' ? 'y' : 'e:' + emoji;
    await r.hincrby('r:' + id, field, 1);
    return send(res, 200, { ok: true });
  }

  return send(res, 405, 'Method not allowed');
});
