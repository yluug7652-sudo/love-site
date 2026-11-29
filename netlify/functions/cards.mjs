import { getStore } from '@netlify/blobs';
import { sameOrigin, limited, deny } from '../lib/guard.mjs';

const ID_RE = /^[a-f0-9]{9}$/;
const KEY_RE = /^[a-f0-9]{24}$/;
const MEDIA_RE = /^[a-f0-9]{12}$/;
const MAX_DATA = 12000;

const sha = async (s) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))]
    .map((b) => b.toString(16).padStart(2, '0')).join('');

// Достаёт id фото и голоса из закодированной открытки, чтобы стереть их вместе с ней.
function mediaIds(data) {
  try {
    let n = 0n;
    for (const ch of data) n = n * 36n + BigInt(parseInt(ch, 36));
    let h = n.toString(16);
    if (h.length % 2) h = '0' + h;
    const bytes = Uint8Array.from(h.match(/../g).map((x) => parseInt(x, 16)));
    const a = JSON.parse(new TextDecoder().decode(bytes.slice(1)));
    return [a[9], ...(Array.isArray(a[10]) ? a[10] : [])].filter((x) => typeof x === 'string' && MEDIA_RE.test(x));
  } catch {
    return [];
  }
}

export default async (req, context) => {
  const store = getStore('cards');

  if (req.method === 'POST') {
    if (!sameOrigin(req)) return deny(403, 'Forbidden');
    if (await limited(req, context, 'cards', 20)) return deny(429, 'Too many requests');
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
    // Ключ удаления знает только создатель; на сервере хранится лишь его хэш.
    const key = [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
    await store.set(id, body.data, { metadata: { kh: await sha(key) } });
    return Response.json({ id, key }, { headers: { 'cache-control': 'no-store' } });
  }

  if (req.method === 'GET') {
    const id = new URL(req.url).searchParams.get('id') || '';
    if (!ID_RE.test(id)) return new Response('Bad id', { status: 400 });
    const data = await store.get(id);
    if (!data) return new Response('Not found', { status: 404 });
    return Response.json({ data }, { headers: { 'cache-control': 'public, max-age=3600' } });
  }

  if (req.method === 'DELETE') {
    if (!sameOrigin(req)) return deny(403, 'Forbidden');
    if (await limited(req, context, 'delete', 30)) return deny(429, 'Too many requests');
    const u = new URL(req.url);
    const id = u.searchParams.get('id') || '';
    const key = u.searchParams.get('key') || '';
    if (!ID_RE.test(id) || !KEY_RE.test(key)) return deny(400, 'Bad request');
    const res = await store.getWithMetadata(id);
    if (!res) return deny(404, 'Not found');
    if (!res.metadata?.kh || res.metadata.kh !== (await sha(key))) return deny(403, 'Forbidden');
    const voices = getStore('voices');
    await Promise.all(mediaIds(res.data).map((m) => voices.delete(m).catch(() => {})));
    await getStore('reactions').delete(id).catch(() => {});
    await store.delete(id);
    return Response.json({ ok: true }, { headers: { 'cache-control': 'no-store' } });
  }

  return new Response('Method not allowed', { status: 405 });
};

export const config = { path: '/api/cards' };
