import { getStore } from '@netlify/blobs';

// Запрос должен прийти с этого же сайта (а не со стороннего).
export function sameOrigin(req) {
  const origin = req.headers.get('origin');
  if (!origin) return true;
  try { return new URL(origin).host === new URL(req.url).host; } catch { return false; }
}

// Ограничение частоты: не больше `max` запросов с одного IP за окно (по умолчанию час).
export async function limited(req, context, scope, max, windowSec = 3600) {
  try {
    const ip = context?.ip
      || req.headers.get('x-nf-client-connection-ip')
      || (req.headers.get('x-forwarded-for') || '').split(',')[0].trim()
      || 'unknown';
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip + '|' + scope));
    const hash = [...new Uint8Array(digest)].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
    const store = getStore('limits');
    const key = `${scope}-${hash}`;
    const bucket = Math.floor(Date.now() / 1000 / windowSec);
    const cur = await store.get(key, { type: 'json' });
    const n = cur && cur.b === bucket ? cur.n + 1 : 1;
    if (n > max) return true;
    await store.setJSON(key, { b: bucket, n });
    return false;
  } catch {
    return false; // если счётчик недоступен, не блокируем людей
  }
}

export const deny = (status, msg) =>
  new Response(msg, { status, headers: { 'cache-control': 'no-store' } });

// Проверка, что файл действительно того типа, который заявлен.
export function magicOk(type, buf) {
  const b = new Uint8Array(buf.slice(0, 12));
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
