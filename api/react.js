import { COUNT } from '../lib/atomic.js';
// Реакции, ответ «Да», счётчик открытий и ответы словами.
import { redis, send, fail, readJson, sameOrigin, limited, overMisses, addMiss, tooMany, sha, clientIp, wrap, isId, cardKey, keyOk, cleanText, toObj, opensAt } from '../lib/server.js';

const EMOJI = ['❤️', '😍', '😘', '🥰', '🤗', '😊', '🥹', '🔥'];
const MAX_TEXT = 500; // длина ответа словами
const MAX_REPLIES = 30; // сколько последних ответов хранится у открытки

function parseReplies(list) {
  return (Array.isArray(list) ? list : [])
    .map((s) => {
      try {
        const o = typeof s === 'string' ? JSON.parse(s) : s;
        return o && typeof o.t === 'string' ? { t: o.t.slice(0, MAX_TEXT), ts: Number(o.ts) || 0 } : null;
      } catch { return null; }
    })
    .filter(Boolean);
}
// Один человек (хэш IP + браузера) учитывается один раз: открытие, «Да», каждая реакция.
const who = (req, id) => sha(clientIp(req) + '|' + String(req.headers['user-agent'] || '').slice(0, 200) + '|' + id).slice(0, 16);

export default wrap(async (req, res) => {
  const r = redis();
  const u = new URL(req.url, 'http://x');

  if (req.method === 'GET') {
    const id = u.searchParams.get('id') || '';
    if (!isId(id)) return fail(res, 400, 'bad_id', 'Некорректная ссылка');
    if (await overMisses(req, 'miss', 60)) return tooMany(res);
    if (await limited(req, 'rget', 1500)) return tooMany(res);
    const key = cardKey(req, u);
    if (key && await overMisses(req, 'keybad', 20)) return tooMany(res);
    const [exists, raw, n] = await Promise.all([r.exists('c:' + id), r.hgetall('r:' + id), r.llen('rm:' + id)]);
    if (!Number(exists)) { await addMiss(req, 'miss'); return fail(res, 404, 'not_found', 'Открытка не найдена'); }
    const h = toObj(raw);
    const out = { o: Number(h.o) || 0, y: Number(h.y) || 0, r: {}, n: Number(n) || 0 };
    for (const [k, v] of Object.entries(h)) if (k.startsWith('e:')) out.r[k.slice(2)] = Number(v) || 0;
    // Текст ответов видит только создатель открытки — у него есть ключ, выданный при создании.
    if (key) {
      if (await keyOk(r, id, key)) { out.owner = true; if (out.n) out.m = parseReplies(await r.lrange('rm:' + id, 0, MAX_REPLIES - 1)); }
      else await addMiss(req, 'keybad');
    }
    return send(res, 200, out);
  }

  if (req.method === 'POST') {
    if (!sameOrigin(req)) return fail(res, 403, 'forbidden', 'Запрос с другого сайта');
    if (await limited(req, 'react', 200)) return tooMany(res);
    const body = await readJson(req, res, 6000);
    if (body === undefined) return;
    const { id, type, emoji, text } = body;
    if (!isId(id)) return fail(res, 400, 'bad_id', 'Некорректная ссылка');

    if (type === 'msg') {
      if (typeof text !== 'string') return fail(res, 400, 'bad_text', 'Пустой ответ');
      const t = cleanText(text, MAX_TEXT + 1, true);
      if (!t || t.length > MAX_TEXT) return fail(res, 400, 'bad_text', 'Ответ пустой или длиннее 500 символов');
      if (await limited(req, 'reply', 20)) return tooMany(res);
      const [ex, hid] = await Promise.all([r.get('c:' + id), r.get('hid:' + id)]);
      if (!ex || opensAt(ex)) return fail(res, 404, 'not_found', 'Открытка не найдена');
      if (hid) return fail(res, 451, 'hidden', 'Скрыто после жалоб');
      await r.lpush('rm:' + id, JSON.stringify({ t, ts: Date.now() }));
      await r.ltrim('rm:' + id, 0, MAX_REPLIES - 1);
      return send(res, 200, { ok: true });
    }

    const okType = type === 'open' || type === 'yes' || (type === 'react' && EMOJI.includes(emoji));
    if (!okType) return fail(res, 400, 'bad_type', 'Неизвестная реакция');
    const [ex, hid] = await Promise.all([r.get('c:' + id), r.get('hid:' + id)]);
    if (!ex || opensAt(ex)) return fail(res, 404, 'not_found', 'Открытка не найдена');
    if (hid) return fail(res, 451, 'hidden', 'Скрыто после жалоб');
    const w = who(req, id);
    const [set, member, field] = type === 'open' ? ['ro:', w, 'o'] : type === 'yes' ? ['ry:', w, 'y'] : ['re:', w + emoji, 'e:' + emoji];
    if (!await r.eval(COUNT, ['c:'+id, 'hid:'+id, set+id, 'r:'+id], [member,field])) return fail(res,404,'not_found','Подарок недоступен');
    return send(res, 200, { ok: true });
  }

  return fail(res, 405, 'method', 'Method not allowed');
}, 'react');
