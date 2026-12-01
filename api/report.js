import { redis, send, readBody, sameOrigin, limited, sha, clientIp, wrap } from '../lib/server.js';

const ID_RE = /^[a-f0-9]{9}$/;
const REASONS = ['harass', 'spam', 'adult', 'private', 'other'];
const AUTO_HIDE = 3; // столько разных людей должны пожаловаться, чтобы открытка скрылась до проверки
const KEEP = 90 * 24 * 3600; // жалобы хранятся 90 дней

const clean = (t) =>
  String(t || '').replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim().slice(0, 300);

export default wrap(async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, 'Method not allowed');
  if (!sameOrigin(req)) return send(res, 403, 'Forbidden');
  if (await limited(req, 'report', 10)) return send(res, 429, 'Too many requests');
  const buf = await readBody(req, 3000);
  if (!buf) return send(res, 413, 'Too large');
  let body;
  try { body = JSON.parse(buf.toString('utf8')); } catch { return send(res, 400, 'Invalid JSON'); }
  const { id, reason, text } = body || {};
  if (typeof id !== 'string' || !ID_RE.test(id) || !REASONS.includes(reason)) return send(res, 400, 'Bad request');

  const r = redis();
  if (!(await r.exists('c:' + id))) return send(res, 404, 'Not found');

  // Один человек (по хэшу IP) может пожаловаться на открытку один раз.
  const added = await r.sadd('rs:' + id, sha(clientIp(req) + '|' + id).slice(0, 16));
  if (added) {
    await r.lpush('rp:' + id, JSON.stringify({ r: reason, t: clean(text), ts: Date.now() }));
    await r.ltrim('rp:' + id, 0, 49);
    await r.sadd('reported', id);
    await r.expire('rs:' + id, KEEP);
    await r.expire('rp:' + id, KEEP);
    if ((await r.scard('rs:' + id)) >= AUTO_HIDE) await r.set('hid:' + id, '1');
  }
  return send(res, 200, { ok: true });
});
