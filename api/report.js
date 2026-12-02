// Жалобы на открытки и приглашения. Три жалобы от разных людей скрывают открытку до проверки.
import { redis, send, fail, readJson, sameOrigin, limited, sha, clientIp, wrap, isId, cleanText } from '../lib/server.js';

const REASONS = ['harass', 'spam', 'adult', 'private', 'other'];
const AUTO_HIDE = 3;
const KEEP = 90 * 24 * 3600; // жалобы хранятся 90 дней

export default wrap(async (req, res) => {
  if (req.method !== 'POST') return fail(res, 405, 'method', 'Method not allowed');
  if (!sameOrigin(req)) return fail(res, 403, 'forbidden', 'Запрос с другого сайта');
  if (await limited(req, 'report', 10)) return fail(res, 429, 'rate_limited', 'Слишком много жалоб. Попробуйте позже.');
  const body = await readJson(req, res, 3000);
  if (body === undefined) return;
  const { id, reason, text } = body;
  if (!isId(id) || !REASONS.includes(reason)) return fail(res, 400, 'bad_request', 'Выберите причину');
  const r = redis();
  if (!Number(await r.exists('c:' + id))) return fail(res, 404, 'not_found', 'Открытка не найдена');
  // Один человек (по хэшу IP) может пожаловаться на открытку один раз.
  const added = await r.sadd('rs:' + id, sha(clientIp(req) + '|' + id).slice(0, 16));
  if (added) {
    await r.lpush('rp:' + id, JSON.stringify({ r: reason, t: cleanText(text, 300), ts: Date.now() }));
    await r.ltrim('rp:' + id, 0, 49);
    await r.sadd('reported', id);
    await r.expire('rs:' + id, KEEP);
    await r.expire('rp:' + id, KEEP);
    if ((await r.scard('rs:' + id)) >= AUTO_HIDE) await r.set('hid:' + id, '1');
  }
  return send(res, 200, { ok: true });
}, 'report');
