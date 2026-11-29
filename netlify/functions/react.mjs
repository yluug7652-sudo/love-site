import { getStore } from '@netlify/blobs';
import { sameOrigin, limited, deny } from '../lib/guard.mjs';

const ID_RE = /^[a-f0-9]{9}$/;
const EMOJI = ['❤️', '😍', '🥹', '🔥', '🎉'];
const MAX = 100000;

export default async (req, context) => {
  const store = getStore('reactions');

  if (req.method === 'GET') {
    const id = new URL(req.url).searchParams.get('id') || '';
    if (!ID_RE.test(id)) return deny(400, 'Bad id');
    const data = (await store.get(id, { type: 'json' })) || { o: 0, r: {} };
    return Response.json(data, { headers: { 'cache-control': 'no-store' } });
  }

  if (req.method === 'POST') {
    if (!sameOrigin(req)) return deny(403, 'Forbidden');
    if (await limited(req, context, 'react', 200)) return deny(429, 'Too many requests');
    let body;
    try { body = await req.json(); } catch { return deny(400, 'Invalid JSON'); }
    const { id, type, emoji } = body || {};
    const okType = type === 'open' || type === 'yes' || (type === 'react' && EMOJI.includes(emoji));
    if (typeof id !== 'string' || !ID_RE.test(id) || !okType) return deny(400, 'Bad request');
    if (!(await getStore('cards').get(id))) return deny(404, 'Not found');

    const cur = (await store.get(id, { type: 'json' })) || { o: 0, r: {} };
    if (type === 'open') cur.o = Math.min(MAX, (cur.o || 0) + 1);
    else if (type === 'yes') cur.y = Math.min(MAX, (cur.y || 0) + 1);
    else cur.r[emoji] = Math.min(MAX, (cur.r[emoji] || 0) + 1);
    await store.setJSON(id, cur);
    return Response.json({ ok: true }, { headers: { 'cache-control': 'no-store' } });
  }

  return deny(405, 'Method not allowed');
};

export const config = { path: '/api/react' };
