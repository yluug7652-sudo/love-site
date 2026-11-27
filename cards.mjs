import { getStore } from '@netlify/blobs';
import { recordCardEvent } from '../../lib/abuse.js';
const ID_RE = /^[a-f0-9]{9}$/;
const MAX_DATA = 12000;
export default async (req) => {
  const store = getStore('cards');
  if (req.method === 'POST') {
    let body; try { body = await req.json(); } catch { return new Response('Invalid JSON', { status: 400 }); }
    if (body?.action === 'opened' || body?.action === 'reaction') {
      if (!ID_RE.test(String(body.id || ''))) return new Response('Bad id', { status: 400 });
      if (!(await store.get(body.id))) return new Response('Card not found', { status: 404 });
      if (body.action === 'reaction' && !['heart', 'wow', 'tears'].includes(body.reaction)) return new Response('Bad reaction', { status: 400 });
      await recordCardEvent(body.id, body.action, body.reaction, req.headers);
      return Response.json({ ok: true });
    }
    if (!body || typeof body.data !== 'string' || body.data.length < 2 || body.data.length > MAX_DATA || !/^[0-9a-z]+$/.test(body.data)) return new Response('Invalid card data', { status: 400 });
    let id;
    for (let attempt = 0; attempt < 4; attempt++) { id = crypto.randomUUID().replace(/-/g, '').slice(0, 9); if (!(await store.get(id))) break; id = null; }
    if (!id) return new Response('Could not allocate id', { status: 503 });
    await store.set(id, body.data);
    return Response.json({ id }, { headers: { 'cache-control': 'no-store' } });
  }
  if (req.method === 'GET') {
    const url = new URL(req.url), feedbackId = url.searchParams.get('feedback') || '';
    if (feedbackId) {
      if (!ID_RE.test(feedbackId)) return new Response('Bad id', { status: 400 });
      let feedback = { opens: 0, reactions: { heart: 0, wow: 0, tears: 0 } };
      try { feedback = { ...feedback, ...JSON.parse((await getStore('card-feedback').get(feedbackId)) || '{}') }; } catch {}
      return Response.json(feedback, { headers: { 'cache-control': 'no-store' } });
    }
    const id = url.searchParams.get('id') || '';
    if (!ID_RE.test(id)) return new Response('Bad id', { status: 400 });
    const data = await store.get(id);
    if (!data) return new Response('Not found', { status: 404 });
    return Response.json({ data }, { headers: { 'cache-control': 'public, max-age=31536000, immutable' } });
  }
  return new Response('Method not allowed', { status: 405 });
};
export const config = { path: '/api/cards' };
