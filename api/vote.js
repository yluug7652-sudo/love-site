// Анонимный опрос про Pro-набор: храним только общие счётчики, без привязки к человеку.
import { redis, send, fail, readJson, sameOrigin, limited, tooMany, wrap } from '../lib/server.js';

const FEATURES = ['voice60', 'photos10', 'cards', 'nosign', 'logo'];
const PRICES = ['p0', 'p50', 'p100', 'p200', 'p200plus'];

export default wrap(async (req, res) => {
  if (req.method !== 'POST') return fail(res, 405, 'method', 'Method not allowed');
  if (!sameOrigin(req)) return fail(res, 403, 'forbidden', 'Запрос с другого сайта');
  if (await limited(req, 'vote', 5)) return tooMany(res);
  const body = await readJson(req, res, 1000);
  if (body === undefined) return;
  const f = [...new Set(Array.isArray(body.f) ? body.f : [])].filter((x) => FEATURES.includes(x));
  const p = PRICES.includes(body.p) ? body.p : '';
  if (!f.length && !p) return fail(res, 400, 'bad_request', 'Выберите хотя бы один вариант');
  const r = redis();
  await r.hincrby('pro:n', 'total', 1);
  for (const k of f) await r.hincrby('pro:f', k, 1);
  if (p) await r.hincrby('pro:p', p, 1);
  return send(res, 200, { ok: true });
}, 'vote');
