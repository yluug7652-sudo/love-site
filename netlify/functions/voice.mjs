import { getStore } from '@netlify/blobs';
import { sameOrigin, limited, deny, magicOk } from '../lib/guard.mjs';

// Хранит голосовые (audio/*) и фото (image/jpeg) для открыток.
const LIMITS = { audio: 600 * 1024, image: 900 * 1024 };
const TYPES = /^(audio\/(webm|mp4|ogg|mpeg|wav)|image\/jpeg)$/;

export default async (req, context) => {
  const store = getStore('voices');

  if (req.method === 'POST') {
    if (!sameOrigin(req)) return deny(403, 'Forbidden');
    if (await limited(req, context, 'media', 40)) return deny(429, 'Too many requests');
    const type = (req.headers.get('content-type') || '').split(';')[0];
    if (!TYPES.test(type)) return new Response('Unsupported type', { status: 415 });
    const buf = await req.arrayBuffer();
    const max = LIMITS[type.split('/')[0]];
    if (buf.byteLength === 0 || buf.byteLength > max) {
      return new Response('Bad size', { status: 413 });
    }
    if (!magicOk(type, buf)) return new Response('Bad file', { status: 415 });
    const id = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
    await store.set(id, buf, { metadata: { type } });
    return Response.json({ id });
  }

  if (req.method === 'GET') {
    const id = new URL(req.url).searchParams.get('id') || '';
    if (!/^[a-f0-9]{12}$/.test(id)) return new Response('Bad id', { status: 400 });
    const res = await store.getWithMetadata(id, { type: 'arrayBuffer' });
    if (!res) return new Response('Not found', { status: 404 });
    return new Response(res.data, {
      headers: {
        'content-type': res.metadata?.type || 'application/octet-stream',
        'x-content-type-options': 'nosniff',
        'cache-control': 'public, max-age=31536000, immutable',
      },
    });
  }

  return new Response('Method not allowed', { status: 405 });
};

export const config = { path: ['/api/voice', '/api/media'] };
