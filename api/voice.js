// Фото (image/jpeg) и голосовые (audio/*). Адрес /api/media ведёт сюда же (см. vercel.json).
import { redis, send, fail, readBody, sameOrigin, limited, overMisses, addMiss, tooMany, magicOk, looksExecutable, wrap, isMid, rand62, opensAt, adminAuth } from '../lib/server.js';

// Бесплатный Upstash принимает запрос до 1 МБ, а файл хранится в base64 (+33%), отсюда лимиты.
const LIMITS = { audio: 450 * 1024, image: 600 * 1024 };
const TYPES = /^(audio\/(webm|mp4|ogg|mpeg|wav)|image\/jpeg)$/;
const UNCLAIMED_TTL = 2 * 86400; // файл без открытки живёт 2 суток; при создании открытки срок снимается

export default wrap(async (req, res) => {
  if (req.method === 'POST') {
    if (!sameOrigin(req)) return fail(res, 403, 'forbidden', 'Запрос с другого сайта');
    if (await limited(req, 'media', 40)) return tooMany(res);
    const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    if (!TYPES.test(type)) return fail(res, 415, 'bad_type', 'Этот тип файла не поддерживается');
    const max = LIMITS[type.split('/')[0]];
    const buf = await readBody(req, max);
    if (!buf) return fail(res, 413, 'too_large', 'Файл слишком большой');
    if (!buf.length) return fail(res, 400, 'empty', 'Пустой файл');
    if (looksExecutable(buf) || !magicOk(type, buf)) return fail(res, 415, 'bad_file', 'Файл повреждён или не соответствует типу');
    const id = rand62(22);
    await redis().set('m:' + id, JSON.stringify({ t: type, d: buf.toString('base64'), ts: Date.now() }), { ex: UNCLAIMED_TTL });
    return send(res, 200, { id });
  }

  if (req.method === 'GET' || req.method === 'HEAD') {
    const id = new URL(req.url, 'http://x').searchParams.get('id') || '';
    if (!isMid(id)) return fail(res, 400, 'bad_id', 'Некорректная ссылка на файл');
    if (await overMisses(req, 'miss', 60)) return tooMany(res);
    if (await limited(req, 'mget', 2000)) return tooMany(res);
    const r = redis();
    const owner = await r.get('mo:' + id);
    if (owner) {
      const [data, hidden] = await Promise.all([r.get('c:' + owner), r.get('hid:' + owner)]);
      if (!data || hidden || opensAt(data)) {
        if (!req.headers.authorization || !sameOrigin(req) || await overMisses(req,'admbad',10)) return fail(res,404,'not_found','Файл недоступен');
        if (adminAuth(req) !== 'ok') {
          await addMiss(req,'admbad');
          return fail(res,404,'not_found','Файл недоступен');
        }
      }
    }
    const raw = await r.get('m:' + id);
    if (!raw) { await addMiss(req, 'miss'); return fail(res, 404, 'not_found', 'Файл не найден'); }
    let t, d;
    try { ({ t, d } = JSON.parse(raw)); } catch { return fail(res, 500, 'broken', 'Файл повреждён'); }
    if (!TYPES.test(t)) return fail(res, 500, 'broken', 'Файл повреждён');
    const file = Buffer.from(d, 'base64');
    const headers = {
      'content-type': t,
      'content-security-policy': "default-src 'none'; sandbox",
      'content-disposition': 'inline',
      'accept-ranges': 'bytes',
      // Приватный кэш: после удаления открытки файл не остаётся в общем CDN-кэше.
      'cache-control': 'private, no-store',
    };
    // Safari запрашивает аудио по частям (Range) — отвечаем 206.
    const m = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || ''));
    if (m && (m[1] || m[2])) {
      let start = m[1] ? Number(m[1]) : Math.max(0, file.length - Number(m[2]));
      let end = m[1] && m[2] ? Math.min(Number(m[2]), file.length - 1) : file.length - 1;
      if (start >= file.length || start > end) return send(res, 416, null, { ...headers, 'content-range': `bytes */${file.length}` });
      return send(res, 206, req.method === 'HEAD' ? null : file.subarray(start, end + 1), { ...headers, 'content-range': `bytes ${start}-${end}/${file.length}`, 'content-length': String(end - start + 1) });
    }
    return send(res, 200, req.method === 'HEAD' ? null : file, { ...headers, 'content-length': String(file.length) });
  }

  return fail(res, 405, 'method', 'Method not allowed');
}, 'media');
