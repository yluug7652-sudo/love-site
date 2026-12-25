// LOVE CARDS 4.0 — общий серверный код для Vercel Functions.
// Хранилище: Upstash Redis (REST). Переменные окружения: UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN
// или KV_REST_API_URL / KV_REST_API_TOKEN (их добавляет интеграция Vercel → Storage), ADMIN_TOKEN.
import { Redis } from '@upstash/redis';
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

// ---------- хранилище ----------
let client;
export class StorageDown extends Error { constructor(m) { super(m || 'STORAGE_DOWN'); this.code = 'STORAGE_DOWN'; } }

export function redis() {
  if (client) return client;
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (!url || !token) throw new Error('NO_STORAGE');
  client = new Redis({
    url, token,
    automaticDeserialization: false, // значения храним как есть (строки), без автоматического разбора JSON
    // Короткие повторы и общий таймаут: если Redis недоступен, функция быстро отвечает 503, а не висит до лимита Vercel.
    retry: { retries: 2, backoff: (n) => 120 * (n + 1) },
    signal: () => AbortSignal.timeout(Number(process.env.REDIS_TIMEOUT_MS) || 4000),
  });
  return client;
}
// Только для локальных тестов: сбросить клиент (например, после смены адреса хранилища).
export function _resetClient() { client = undefined; }

// ---------- ответы ----------
export function send(res, status, body, headers = {}) {
  res.statusCode = status;
  res.setHeader('cache-control', 'no-store');
  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('x-robots-tag', 'noindex, nofollow');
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
// Ошибка в едином формате: { error: 'код', message: 'текст для человека' }.
export const fail = (res, status, error, message, headers) => send(res, status, { error, message: message || error }, headers);

// Читает тело запроса; null, если оно больше max байт.
export async function readBody(req, max) {
  const declared = Number(req.headers['content-length'] || 0);
  if (declared > max) return null;
  if (req.body !== undefined && req.body !== null && (Buffer.isBuffer(req.body) || typeof req.body === 'string')) {
    const b = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body);
    return b.length > max ? null : b;
  }
  const chunks = [];
  let n = 0;
  for await (const c of req) {
    n += c.length;
    if (n > max) return null;
    chunks.push(c);
  }
  let buf = Buffer.concat(chunks);
  // Vercel мог уже разобрать JSON в req.body — восстанавливаем исходные байты.
  if (!buf.length && req.body && typeof req.body === 'object') buf = Buffer.from(JSON.stringify(req.body));
  return buf.length > max ? null : buf;
}

// JSON-тело: только application/json (обычная HTML-форма с чужого сайта такой заголовок поставить не может).
export async function readJson(req, res, max) {
  const ct = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (ct !== 'application/json') { fail(res, 415, 'bad_content_type', 'Ожидается application/json'); return undefined; }
  const buf = await readBody(req, max);
  if (!buf) { fail(res, 413, 'too_large', 'Слишком большой запрос'); return undefined; }
  try {
    const v = JSON.parse(buf.toString('utf8'));
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw 0;
    return v;
  } catch { fail(res, 400, 'bad_json', 'Некорректный JSON'); return undefined; }
}

// ---------- криптография и идентификаторы ----------
export const sha = (s) => createHash('sha256').update(s).digest('hex');
export const randHex = (n) => randomBytes(Math.ceil(n / 2)).toString('hex').slice(0, n);
const B62 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
// Криптослучайная строка base62 без смещения (randomInt использует отбраковку).
export const rand62 = (n) => Array.from({ length: n }, () => B62[randomInt(62)]).join('');

// Открытки и приглашения: старые 9 hex (36 бит) читаются как раньше; новые — 22 символа base62 (≈131 бит).
export const ID_OLD = /^[a-f0-9]{9}$/;
export const ID_NEW = /^[A-Za-z0-9]{22}$/;
export const isId = (x) => typeof x === 'string' && (ID_OLD.test(x) || ID_NEW.test(x));
export const newId = () => rand62(22);
// Ключ удаления/доступа: старые 24 hex (96 бит), новые 43 символа base62 (≈256 бит).
export const KEY_OLD = /^[a-f0-9]{24}$/;
export const KEY_NEW = /^[A-Za-z0-9]{43}$/;
export const isKey = (x) => typeof x === 'string' && (KEY_OLD.test(x) || KEY_NEW.test(x));
export const newKey = () => rand62(43);
// Медиа: старые 12 hex, новые 22 base62.
export const MID_OLD = /^[a-f0-9]{12}$/;
export const MID_NEW = /^[A-Za-z0-9]{22}$/;
export const isMid = (x) => typeof x === 'string' && (MID_OLD.test(x) || MID_NEW.test(x));

export function safeEq(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

// Секретный ключ создателя: заголовок x-card-key (новый способ) или ?key= (старые вкладки v3.x).
export function cardKey(req, u) {
  const h = String(req.headers['x-card-key'] || '');
  if (h) return h;
  return u ? u.searchParams.get('key') || '' : '';
}
// Проверяет ключ создателя по хэшу, сохранённому при создании.
export async function keyOk(r, id, key) {
  if (!isKey(key)) return false;
  const kh = await r.get('ck:' + id);
  return !!kh && safeEq(kh, sha(key));
}

// ---------- запрос ----------
export function clientIp(req) {
  return String(req.headers['x-vercel-forwarded-for'] || req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
}

// Защита от межсайтовых запросов (CSRF) для POST/DELETE. Origin — не аутентификация:
// права на удаление и чтение ответов даёт только секретный ключ. Здесь мы лишь не даём чужому сайту
// отправлять запросы от имени браузера посетителя.
export function sameOrigin(req) {
  const host = String(req.headers.host || req.headers['x-forwarded-host'] || '').split(',')[0].trim().toLowerCase();
  const origin = req.headers.origin;
  if (origin) {
    if (origin === 'null') return false;
    try {
      const u = new URL(origin);
      return ['http:', 'https:'].includes(u.protocol) && u.host.toLowerCase() === host &&
        (process.env.VERCEL !== '1' || u.protocol === 'https:' || process.env.VERCEL_ENV === 'development');
    } catch { return false; }
  }
  const sfs = String(req.headers['sec-fetch-site'] || '');
  if (sfs) return sfs === 'same-origin' || sfs === 'none';
  return true; // не браузер (curl, сервер): CSRF невозможен, ограничения и ключи всё равно действуют
}

// ---------- ограничение частоты ----------
// Не больше max запросов с одного IP за окно. Если Redis недоступен — бросает StorageDown:
// защита не обходится «молча», запрос получает понятный 503 и может быть повторён.
export async function limited(req, scope, max, windowSec = 3600) {
  const ip = clientIp(req);
  const bucket = Math.floor(Date.now() / 1000 / windowSec);
  const key = `l:${scope}:${sha(ip + '|' + scope).slice(0, 16)}:${bucket}`;
  let n;
  try {
    const r = redis();
    [n] = await r.multi().incr(key).expire(key, windowSec).exec();
  } catch (e) {
    if (e && e.message === 'NO_STORAGE') throw e;
    throw new StorageDown();
  }
  return n > max;
}
// Счётчик «промахов» (несуществующие id, неверные ключи): срабатывает только при ошибке, а проверяется до запроса.
export async function overMisses(req, scope, max, windowSec = 3600) {
  const ip = clientIp(req);
  const bucket = Math.floor(Date.now() / 1000 / windowSec);
  const key = `l:${scope}:${sha(ip + '|' + scope).slice(0, 16)}:${bucket}`;
  try { const v = await redis().get(key); return Number(v || 0) >= max; } catch (e) { if (e && e.message === 'NO_STORAGE') throw e; throw new StorageDown(); }
}
export async function addMiss(req, scope, windowSec = 3600) {
  const ip = clientIp(req);
  const bucket = Math.floor(Date.now() / 1000 / windowSec);
  const key = `l:${scope}:${sha(ip + '|' + scope).slice(0, 16)}:${bucket}`;
  try { const r = redis(); await r.multi().incr(key).expire(key, windowSec).exec(); } catch { /* не критично */ }
}
export const tooMany = (res) => fail(res, 429, 'rate_limited', 'Слишком много запросов. Попробуйте позже.', { 'retry-after': '600' });

// ---------- проверка файлов ----------
// Проверка, что файл действительно того типа, который заявлен (по сигнатуре, а не по заголовку).
export function magicOk(type, b) {
  if (!b || b.length < 12) return false;
  const has = (i, t) => [...t].every((ch, k) => b[i + k] === ch.charCodeAt(0));
  switch (type) {
    // JPEG: начало FFD8FF и маркер конца FFD9 (у обрезанных/повреждённых файлов его нет).
    case 'image/jpeg': return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff && jpegEnd(b);
    case 'audio/webm': return b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3;
    case 'audio/mp4': return has(4, 'ftyp');
    case 'audio/ogg': return has(0, 'OggS');
    case 'audio/wav': return has(0, 'RIFF') && has(8, 'WAVE');
    case 'audio/mpeg': return has(0, 'ID3') || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0);
    default: return false;
  }
}
function jpegEnd(b) {
  // Допускаем несколько нулевых байт после FFD9 (так пишут некоторые кодеры).
  for (let i = b.length - 1, k = 0; i > 0 && k < 32; i--, k++) if (b[i - 1] === 0xff && b[i] === 0xd9) return true;
  return false;
}
// Явно отвергаем исполняемые файлы и скрипты, даже если кто-то подделал заголовок.
export function looksExecutable(b) {
  if (!b || b.length < 4) return false;
  const s = b.subarray(0, 4).toString('latin1');
  return s.startsWith('MZ') || s === '\x7fELF' || s.startsWith('#!') || s === 'PK\x03\x04' || /^\s*<(\?php|script|html|svg)/i.test(b.subarray(0, 64).toString('latin1'));
}

// ---------- данные открытки ----------
// Формат (как в v2–v3): JSON-массив → UTF-8 → байт-префикс (1 открытка, 2 приглашение) → BigInt → base36.
export function decodeData(data) {
  try {
    if (typeof data !== 'string' || !/^[0-9a-z]+$/.test(data)) return null;
    let n = 0n;
    for (let i = 0; i < data.length; i += 10) {
      const part = data.slice(i, i + 10);
      n = n * 36n ** BigInt(part.length) + BigInt(parseInt(part, 36));
    }
    let h = n.toString(16);
    if (h.length % 2) h = '0' + h;
    const buf = Buffer.from(h, 'hex');
    const kind = buf[0];
    if (kind !== 1 && kind !== 2) return null;
    const a = JSON.parse(buf.subarray(1).toString('utf8'));
    if (!Array.isArray(a) || (kind === 2) !== (a[0] === 'inv')) return null;
    return { kind: kind === 2 || a[0] === 'inv' ? 'inv' : 'card', a };
  } catch {
    return null;
  }
}

// Все id медиа, на которые ссылается открытка: голос (9), фото (10) и список m в объекте-расширении 4.0.
export function mediaIdsOf(a) {
  if (!Array.isArray(a)) return [];
  const out = [];
  if (typeof a[9] === 'string') out.push(a[9]);
  if (Array.isArray(a[10])) out.push(...a[10]);
  const x = a[15];
  if (x && Array.isArray(x.m)) out.push(...x.m);
  if (['story', 'book'].includes(x?.f) && Array.isArray(x.p)) {
    for (const row of x.p) if (Array.isArray(row)) out.push(row[x.f === 'story' ? 3 : 2]);
  }
  return [...new Set(out.filter(isMid))];
}
export function opensAt(data) {
  const d = decodeData(data);
  const ts = d?.kind === 'card' ? Number(d.a[7]) : 0;
  return ts > Date.now() && ts < 4e12 ? ts : 0;
}
export function mediaIds(data) { const d = decodeData(data || ''); return d ? mediaIdsOf(d.a) : []; }

// Полностью стирает открытку/приглашение: данные, фото, голос, реакции, ответы, ответы гостей и жалобы.
export async function wipeCard(r, id, data) {
  const del = [];
  for (const m of mediaIds(data || '')) {
    if (MID_OLD.test(m)) del.push('m:' + m); // старые медиа: как в v3 (принадлежность не записывалась)
    else {
      const owner = await r.get('mo:' + m); // новые: стираем только свои, чужие не трогаем
      if (owner === id) del.push('m:' + m, 'mo:' + m);
    }
  }
  del.push('c:' + id, 'ck:' + id, 'cmeta:' + id, 'r:' + id, 'rm:' + id, 'ro:' + id, 're:' + id, 'ry:' + id,
    'hid:' + id, 'rp:' + id, 'rs:' + id, 'rv:' + id, 'rvt:' + id);
  await r.del(...del);
  await r.srem('reported', id);
  await r.zrem('recent', id);
}

// ---------- модератор ----------
// ADMIN_TOKEN — переменная окружения (не короче 12 символов, лучше 32+). Во frontend её нет.
export function adminAuth(req) {
  const token = process.env.ADMIN_TOKEN || '';
  if (token.length < 12) return 'off';
  const h = String(req.headers.authorization || '');
  const given = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!given) return 'bad';
  return timingSafeEqual(Buffer.from(sha(given)), Buffer.from(sha(token))) ? 'ok' : 'bad';
}

// Клиент Upstash может отдать HGETALL плоским списком [поле, значение, ...]; превращаем в объект.
export function toObj(h) {
  if (!h) return {};
  if (Array.isArray(h)) {
    const o = {};
    for (let i = 0; i + 1 < h.length; i += 2) o[h[i]] = h[i + 1];
    return o;
  }
  return h;
}

// Убирает управляющие и «невидимые» символы направления текста (кроме переноса строки).
export function cleanText(t, max, keepLines = false) {
  let s = String(t ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000B-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, '');
  s = keepLines ? s.replace(/\n{3,}/g, '\n\n') : s.replace(/\s+/g, ' ');
  return s.trim().slice(0, max);
}

// ---------- журнал ошибок (виден модератору в /admin) ----------
async function logError(route, e) {
  try {
    const r = redis();
    await r.lpush('errlog', JSON.stringify({ ts: Date.now(), route, msg: e instanceof TypeError ? 'TypeError' : 'server_error' }));
    await r.ltrim('errlog', 0, 99);
  } catch { /* если хранилище недоступно, ошибка остаётся только в логах Vercel */ }
}

export const wrap = (fn, route = '') => async (req, res) => {
  try {
    await fn(req, res);
  } catch (e) {
    if (e && e.message === 'NO_STORAGE') return fail(res, 503, 'storage_not_configured', 'Хранилище не подключено: добавьте Upstash Redis в настройках Vercel и сделайте Redeploy.');
    const down = e instanceof StorageDown || /fetch failed|ECONNREFUSED|ENOTFOUND|aborted|timeout|UpstashError|Exhausted/i.test(String(e?.name) + ' ' + String(e?.message));
    if (down) {
      console.error('[storage]', route);
      return fail(res, 503, 'storage_unavailable', 'Хранилище временно недоступно. Попробуйте ещё раз через минуту.', { 'retry-after': '30' });
    }
    console.error(route, 'server_error');
    await logError(route, e);
    return fail(res, 500, 'server_error', 'Ошибка сервера');
  }
};
