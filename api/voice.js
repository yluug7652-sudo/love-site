import { redis, send, readBody, sameOrigin, limited, magicOk, randHex, wrap } from '../lib/server.js';

// Хранит голосовые (audio/*) и фото (image/jpeg). Адрес /api/media ведёт сюда же (см. vercel.json).
const LIMITS = { audio: 450 * 1024, image: 600 * 1024 };
const TYPES = /^(audio\/(webm|mp4|ogg|mpeg|wav)|image\/jpeg)$/;

export default wrap(async (req, res) => {
  const r = redis();

  if (req.method === 'POST') {
    if (!sameOrigin(req)) return send(res, 403, 'Forbidden');
    if (await limited(req, 'media', 40)) return send(res, 429, 'Too many requests');
    const type = String(req.headers['content-type'] || '').split(';')[0];
    if (!TYPES.test(type)) return send(res, 415, 'Unsupported type');
    const buf = await readBody(req, LIMITS[type.split('/')[0]]);
    if (!buf || !buf.length) return send(res, 413, 'Bad size');
    if (!magicOk(type, buf)) return send(res, 415, 'Bad file');
    const id = randHex(12);
    await r.set('m:' + id, JSON.stringify({ t: type, d: buf.toString('base64') }));
    return send(res, 200, { id });
  }

  if (req.method === 'GET') {
    const id = new URL(req.url, 'http://x').searchParams.get('id') || '';
    if (!/^[a-f0-9]{12}$/.test(id)) return send(res, 400, 'Bad id');
    const raw = await r.get('m:' + id);
    if (!raw) return send(res, 404, 'Not found');
    const { t, d } = JSON.parse(raw);
    return send(res, 200, Buffer.from(d, 'base64'), {
      'content-type': t,
      'x-content-type-options': 'nosniff',
      'cache-control': 'public, max-age=31536000, immutable',
    });
  }

  return send(res, 405, 'Method not allowed');
});
