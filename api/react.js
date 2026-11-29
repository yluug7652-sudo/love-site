import { redis, send, readBody, sameOrigin, limited, sha, wrap } from '../lib/server.js';

const ID_RE = /^[a-f0-9]{9}$/;
const KEY_RE = /^[a-f0-9]{24}$/;
const EMOJI = ['❤️', '😍', '😘', '🥰', '🤗', '😊', '🥹', '🔥'];
const MAX_TEXT = 500; // длина ответа словами
const MAX_REPLIES = 30; // сколько последних ответов хранится у открытки

// Убирает управляющие символы (кроме переноса строки) и лишние пустые строки.
function cleanText(t) {
  return t
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F​-‏‪-‮⁦-⁩]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function parseReplies(list) {
  return (Array.isArray(list) ? list : [])
    .map((s) => {
      try {
        const o = typeof s === 'string' ? JSON.parse(s) : s;
        return o && typeof o.t === 'string' ? { t: o.t.slice(0, MAX_TEXT), ts: Number(o.ts) || 0 } : null;
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

export default wrap(async (req, res) => {
  const r = redis();

  if (req.method === 'GET') {
    const u = new URL(req.url, 'http://x');
    const id = u.searchParams.get('id') || '';
    const key = u.searchParams.get('key') || '';
    if (!ID_RE.test(id)) return send(res, 400, 'Bad id');
    // При отключённом авторазборе клиент Upstash отдаёт HGETALL плоским списком [поле, значение, ...].
    const [raw, n, kh] = await Promise.all([r.hgetall('r:' + id), r.llen('rm:' + id), KEY_RE.test(key) ? r.get('ck:' + id) : null]);
    const src = raw || {};
    const h = Array.isArray(src)
      ? Object.fromEntries(Array.from({ length: src.length / 2 }, (_, i) => [src[i * 2], src[i * 2 + 1]]))
      : src;
    const out = { o: Number(h.o) || 0, y: Number(h.y) || 0, r: {}, n: Number(n) || 0 };
    // Текст ответов видит только создатель открытки — у него есть ключ, выданный при создании.
    if (out.n && kh && kh === sha(key)) out.m = parseReplies(await r.lrange('rm:' + id, 0, MAX_REPLIES - 1));
    for (const [k, v] of Object.entries(h)) if (k.startsWith('e:')) out.r[k.slice(2)] = Number(v) || 0;
    return send(res, 200, out);
  }

  if (req.method === 'POST') {
    if (!sameOrigin(req)) return send(res, 403, 'Forbidden');
    if (await limited(req, 'react', 200)) return send(res, 429, 'Too many requests');
    const buf = await readBody(req, 6000);
    if (!buf) return send(res, 413, 'Too large');
    let body;
    try { body = JSON.parse(buf.toString('utf8')); } catch { return send(res, 400, 'Invalid JSON'); }
    const { id, type, emoji, text } = body || {};
    if (typeof id !== 'string' || !ID_RE.test(id)) return send(res, 400, 'Bad request');

    // Ответ словами.
    if (type === 'msg') {
      if (typeof text !== 'string') return send(res, 400, 'Bad request');
      const t = cleanText(text);
      if (!t || t.length > MAX_TEXT) return send(res, 400, 'Bad text');
      if (await limited(req, 'reply', 20)) return send(res, 429, 'Too many requests');
      if (!(await r.exists('c:' + id))) return send(res, 404, 'Not found');
      await r.lpush('rm:' + id, JSON.stringify({ t, ts: Date.now() }));
      await r.ltrim('rm:' + id, 0, MAX_REPLIES - 1);
      return send(res, 200, { ok: true });
    }

    const okType = type === 'open' || type === 'yes' || (type === 'react' && EMOJI.includes(emoji));
    if (!okType) return send(res, 400, 'Bad request');
    if (!(await r.exists('c:' + id))) return send(res, 404, 'Not found');
    const field = type === 'open' ? 'o' : type === 'yes' ? 'y' : 'e:' + emoji;
    await r.hincrby('r:' + id, field, 1);
    return send(res, 200, { ok: true });
  }

  return send(res, 405, 'Method not allowed');
});
