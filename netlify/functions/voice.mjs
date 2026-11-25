import { getStore } from '@netlify/blobs';

const MAX_BYTES = 600 * 1024;

export default async (req) => {
  const store = getStore('voices');

  if (req.method === 'POST') {
    const type = (req.headers.get('content-type') || '').split(';')[0];
    if (!/^audio\/(webm|mp4|ogg|mpeg|wav)$/.test(type)) {
      return new Response('Unsupported type', { status: 415 });
    }
    const buf = await req.arrayBuffer();
    if (buf.byteLength === 0 || buf.byteLength > MAX_BYTES) {
      return new Response('Bad size', { status: 413 });
    }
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
        'content-type': res.metadata?.type || 'audio/webm',
        'cache-control': 'public, max-age=31536000, immutable',
      },
    });
  }

  return new Response('Method not allowed', { status: 405 });
};

export const config = { path: '/api/voice' };
