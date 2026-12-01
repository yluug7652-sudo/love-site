import { Redis } from '@upstash/redis';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

let client;
export function redis() {
  if (client) return client;
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (!url || !token) throw new Error('NO_STORAGE');
  // Значения храним как есть, без автоматического разбора JSON.
  client = new Redis({ url, token, automaticDeserialization: false });
  return client;
}

export function send(res, status, body, headers = {}) {
  res.statusCode = status;
  res.setHeader('cache-control', 'no-store');
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  if (body === undefined || body === null) return res.end();
  if (Buffer.isBuffer(body)) return res.end(body);
  if (typeof body === 'object') {
    res.setHeader('content-type', 'application/json; charset=utf-8');
    return res.end(JSON.stringify(body));
  }
  res.setHeader('content-type', 'text/plain; charset=utf-8');
  return res.end(String(body));
}

// Читает тело запроса; возвращает null, если оно больше max байт.
export async function readBody(req, max) {
  const chunks = [];
  let n = 0;
  for await (const c of req) {
    n += c.length;
    if (n > max) return null;
    chunks.push(c);
  }
  let buf = Buffer.concat(chunks);
  if (!buf.length && req.method === 'POST' && Number(req.headers['content-length'] || 0) > 0 && req.body) {
    buf = Buffer.isBuffer(req.body) ? req.body : Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body));
  }
  return buf;
}

export const sha = (s) => createHash('sha256').update(s).digest('hex');
export const randHex = (n) => randomBytes(Math.ceil(n / 2)).toString('hex').slice(0, n);

// Запрос должен прийти с этого же сайта.
export function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try { return new URL(origin).host === req.headers.host; } catch { return false; }
}

// Не больше max запросов с одного IP за окно (по умолчанию час).
export async function limited(req, scope, max, windowSec = 3600) {
  try {
    const ip = String(req.headers['x-vercel-forwarded-for'] || req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
    const bucket = Math.floor(Date.now() / 1000 / windowSec);
    const key = `l:${scope}:${sha(ip + '|' + scope).slice(0, 16)}:${bucket}`;
    const r = redis();
    const n = await r.incr(key);
    if (n === 1) await r.expire(key, windowSec);
    return n > max;
  } catch {
    return false; // если счётчик недоступен, людей не блокируем
  }
}

// Проверка, что файл действительно того типа, который заявлен.
export function magicOk(type, b) {
  const has = (i, t) => [...t].every((ch, k) => b[i + k] === ch.charCodeAt(0));
  switch (type) {
    case 'image/jpeg': return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    case 'audio/webm': return b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3;
    case 'audio/mp4': return has(4, 'ftyp');
    case 'audio/ogg': return has(0, 'OggS');
    case 'audio/wav': return has(0, 'RIFF');
    case 'audio/mpeg': return has(0, 'ID3') || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0);
    default: return false;
  }
}

export const wrap = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (e) {
    if (e && e.message === 'NO_STORAGE') return send(res, 503, 'Storage is not configured');
    console.error(e);
    send(res, 500, 'Server error');
  }
};

export function clientIp(req) {
  return String(req.headers['x-vercel-forwarded-for'] || req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
}

const MEDIA_RE = /^[a-f0-9]{12}$/;

// Достаёт id фото и голоса из закодированной открытки, чтобы стереть их вместе с ней.
export function mediaIds(data) {
  try {
    let n = 0n;
    for (const ch of data) n = n * 36n + BigInt(parseInt(ch, 36));
    let h = n.toString(16);
    if (h.length % 2) h = '0' + h;
    const a = JSON.parse(Buffer.from(h, 'hex').subarray(1).toString('utf8'));
    return [a[9], ...(Array.isArray(a[10]) ? a[10] : [])].filter((x) => typeof x === 'string' && MEDIA_RE.test(x));
  } catch {
    return [];
  }
}

// Полностью стирает открытку: сама открытка, фото, голос, реакции, ответы и жалобы.
export async function wipeCard(r, id, data) {
  const keys = [...mediaIds(data || '').map((m) => 'm:' + m), 'r:' + id, 'rm:' + id, 'c:' + id, 'ck:' + id, 'hid:' + id, 'rp:' + id, 'rs:' + id, 'rv:' + id];
  await r.del(...keys);
  await r.srem('reported', id);
}

// Проверка токена модератора (переменная окружения ADMIN_TOKEN, не короче 12 символов).
export function adminAuth(req) {
  const token = process.env.ADMIN_TOKEN || '';
  if (token.length < 12) return 'off';
  const h = String(req.headers.authorization || '');
  const given = h.startsWith('Bearer ') ? h.slice(7) : '';
  return timingSafeEqual(Buffer.from(sha(given)), Buffer.from(sha(token))) ? 'ok' : 'bad';
}

// Клиент Upstash отдаёт HGETALL плоским списком [поле, значение, ...]; превращаем в объект.
export function toObj(h) {
  if (!h) return {};
  if (Array.isArray(h)) {
    const o = {};
    for (let i = 0; i + 1 < h.length; i += 2) o[h[i]] = h[i + 1];
    return o;
  }
  return h;
}
