import { redis, send, readBody, sameOrigin, limited, sha, randHex, wrap } from '../lib/server.js';

const ID_RE = /^[a-f0-9]{9}$/;
const KEY_RE = /^[a-f0-9]{24}$/;
const MEDIA_RE = /^[a-f0-9]{12}$/;
const MAX_DATA = 12000;

// Достаёт id фото и голоса из закодированной открытки, чтобы стереть их вместе с ней.
function mediaIds(data) {
  try {
    let n = 0n;
    for (const ch of data) n = n * 36n + BigInt(parseInt(ch, 36));
    let h = n.toString(16);
    if (h.length % 2) h = '0' + h;
    const bytes = Buffer.from(h, 'hex');
    const a = JSON.parse(bytes.subarray(1).toString('utf8'));
    return [a[9], ...(Array.isArray(a[10]) ? a[10] : [])].filter((x) => typeof x === 'string' && MEDIA_RE.test(x));
  } catch {
    return [];
  }
}

export default wrap(async (req, res) => {
  const r = redis();
  const u = new URL(req.url, 'http://x');

  if (req.method === 'POST') {
    if (!sameOrigin(req)) return send(res, 403, 'Forbidden');
    if (await limited(req, 'cards', 20)) return send(res, 429, 'Too many requests');
    const buf = await readBody(req, 20000);
    if (!buf) return send(res, 413, 'Too large');
    let body;
    try { body = JSON.parse(buf.toString('utf8')); } catch { return send(res, 400, 'Invalid JSON'); }
    if (!body || typeof body.data !== 'string' || body.data.length < 2 || body.data.length > MAX_DATA || !/^[0-9a-z]+$/.test(body.data)) {
      return send(res, 400, 'Invalid card data');
    }
    let id = null;
    for (let i = 0; i < 4 && !id; i++) {
      const t = randHex(9);
      if (await r.set('c:' + t, body.data, { nx: true })) id = t;
    }
    if (!id) return send(res, 503, 'Could not allocate id');
    // Ключ удаления знает только создатель; на сервере хранится лишь его хэш.
    const key = randHex(24);
    await r.set('ck:' + id, sha(key));
    return send(res, 200, { id, key });
  }

  if (req.method === 'GET') {
    const id = u.searchParams.get('id') || '';
    if (!ID_RE.test(id)) return send(res, 400, 'Bad id');
    const data = await r.get('c:' + id);
    if (!data) return send(res, 404, 'Not found');
    return send(res, 200, { data }, { 'cache-control': 'public, max-age=3600' });
  }

  if (req.method === 'DELETE') {
    if (!sameOrigin(req)) return send(res, 403, 'Forbidden');
    if (await limited(req, 'delete', 30)) return send(res, 429, 'Too many requests');
    const id = u.searchParams.get('id') || '';
    const key = u.searchParams.get('key') || '';
    if (!ID_RE.test(id) || !KEY_RE.test(key)) return send(res, 400, 'Bad request');
    const data = await r.get('c:' + id);
    if (!data) return send(res, 404, 'Not found');
    const kh = await r.get('ck:' + id);
    if (!kh || kh !== sha(key)) return send(res, 403, 'Forbidden');
    const keys = [...mediaIds(data).map((m) => 'm:' + m), 'r:' + id, 'rm:' + id, 'c:' + id, 'ck:' + id];
    await r.del(...keys);
    return send(res, 200, { ok: true });
  }

  return send(res, 405, 'Method not allowed');
});
