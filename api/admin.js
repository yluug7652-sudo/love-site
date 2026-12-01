import { redis, send, readBody, sameOrigin, limited, wipeCard, adminAuth, toObj, wrap } from '../lib/server.js';

const ID_RE = /^[a-f0-9]{9}$/;

const parse = (s) => {
  try { const o = JSON.parse(s); return o && typeof o === 'object' ? o : null; } catch { return null; }
};

export default wrap(async (req, res) => {
  if (!sameOrigin(req)) return send(res, 403, 'Forbidden');
  const auth = adminAuth(req);
  if (auth === 'off') return send(res, 503, 'Admin is disabled: set ADMIN_TOKEN (12+ characters)');
  if (await limited(req, 'admin', 300)) return send(res, 429, 'Too many requests');
  if (auth !== 'ok') return send(res, 401, 'Unauthorized');
  const r = redis();

  if (req.method === 'GET') {
    const ids = ((await r.smembers('reported')) || []).filter((x) => ID_RE.test(x)).slice(0, 100);
    const items = [];
    for (const id of ids) {
      const [n, hid, rep, data] = await Promise.all([r.scard('rs:' + id), r.get('hid:' + id), r.lrange('rp:' + id, 0, 9), r.get('c:' + id)]);
      if (!data) { await r.srem('reported', id); continue; }
      items.push({ id, n: Number(n) || 0, hidden: !!hid, data, reports: (rep || []).map(parse).filter(Boolean) });
    }
    items.sort((a, b) => b.n - a.n);
    const num = (o) => Object.fromEntries(Object.entries(toObj(o)).map(([k, v]) => [k, Number(v) || 0]));
    const [vf, vp, vn] = await Promise.all([r.hgetall('pro:f'), r.hgetall('pro:p'), r.hgetall('pro:n')]);
    return send(res, 200, { items, pro: { total: num(vn).total || 0, f: num(vf), p: num(vp) } });
  }

  if (req.method === 'POST') {
    const buf = await readBody(req, 2000);
    if (!buf) return send(res, 413, 'Too large');
    let body;
    try { body = JSON.parse(buf.toString('utf8')); } catch { return send(res, 400, 'Invalid JSON'); }
    const { id, action } = body || {};
    if (typeof id !== 'string' || !ID_RE.test(id)) return send(res, 400, 'Bad request');
    if (action === 'hide') await r.set('hid:' + id, '1');
    else if (action === 'unhide') await r.del('hid:' + id);
    else if (action === 'dismiss') { await r.del('hid:' + id, 'rp:' + id, 'rs:' + id); await r.srem('reported', id); }
    else if (action === 'delete') await wipeCard(r, id, await r.get('c:' + id));
    else return send(res, 400, 'Bad action');
    return send(res, 200, { ok: true });
  }

  return send(res, 405, 'Method not allowed');
});
