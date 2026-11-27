import { getStore } from '@netlify/blobs';

const ID_RE = /^[a-f0-9]{9}$/;
const MAX_DATA = 12000;

export default async (req) => {
  const store = getStore('cards');

  if (req.method === 'POST') {
    let body;
    try { body = await req.json(); } catch { return new Response('Invalid JSON', { status: 400 }); }
    if (!body || typeof body.data !== 'string' || body.data.length < 2 || body.data.length > MAX_DATA || !/^[0-9a-z]+$/.test(body.data)) {
      return new Response('Invalid card data', { status: 400 });
    }
    let id;
    for (let attempt = 0; attempt < 4; attempt++) {
      id = crypto.randomUUID().replace(/-/g, '').slice(0, 9);
      if (!(await store.get(id))) break;
      id = null;
    }
    if (!id) return new Response('Could not allocate id', { status: 503 });
    await store.set(id, body.data);
    return Response.json({ id }, { headers: { 'cache-control': 'no-store' } });
  }

  if (req.method === 'GET') {
    const id = new URL(req.url).searchParams.get('id') || '';
    if (!ID_RE.test(id)) return new Response('Bad id', { status: 400 });
    const data = await store.get(id);
    if (!data) return new Response('Not found', { status: 404 });
    return Response.json({ data }, { headers: { 'cache-control': 'public, max-age=31536000, immutable' } });
  }

  return new Response('Method not allowed', { status: 405 });
};

export const config = { path: '/api/cards' };
