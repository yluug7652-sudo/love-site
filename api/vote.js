import { redis, send, readBody, sameOrigin, limited, wrap } from '../lib/server.js';

// Анонимный опрос про Pro-набор: храним только общие счётчики, без привязки к человеку.
const FEATURES = ['voice60', 'photos10', 'cards', 'nosign', 'logo'];
const PRICES = ['p0', 'p50', 'p100', 'p200', 'p200plus'];

export default wrap(async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, 'Method not allowed');
  if (!sameOrigin(req)) return send(res, 403, 'Forbidden');
  if (await limited(req, 'vote', 5)) return send(res, 429, 'Too many requests');
  const buf = await readBody(req, 1000);
  if (!buf) return send(res, 413, 'Too large');
  let body;
  try { body = JSON.parse(buf.toString('utf8')); } catch { return send(res, 400, 'Invalid JSON'); }
  const f = [...new Set(Array.isArray(body?.f) ? body.f : [])].filter((x) => FEATURES.includes(x));
  const p = PRICES.includes(body?.p) ? body.p : '';
  if (!f.length && !p) return send(res, 400, 'Bad request');
  const r = redis();
  await r.hincrby('pro:n', 'total', 1);
  for (const k of f) await r.hincrby('pro:f', k, 1);
  if (p) await r.hincrby('pro:p', p, 1);
  return send(res, 200, { ok: true });
});
