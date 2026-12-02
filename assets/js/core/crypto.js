// Шифрование секретной записки в браузере (Web Crypto). Кодовая фраза и ключ никогда не уходят на сервер.
// v2 (LOVE CARDS 4.0): PBKDF2-SHA256, 310 000 итераций, случайная соль 16 байт, IV 12 байт, AES-GCM-256
//   (GCM проверяет целостность: изменённый шифртекст не расшифруется). Формат: "v2." + base64(соль|IV|шифртекст).
// v1 (v2.x–v3.x): статическая соль 'otkr-salt', 100 000 итераций, base64(IV|шифртекст) — только для чтения старых открыток.
const te = new TextEncoder(), td = new TextDecoder();
export const ITER_V2 = 310000;
const norm = (pw) => String(pw || '').trim().toLowerCase();
const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function derive(pw, salt, iterations) {
  const base = await crypto.subtle.importKey('raw', te.encode(pw), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function seal(text, pw) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await derive(norm(pw), salt, ITER_V2), te.encode(text)));
  const o = new Uint8Array(28 + ct.length); o.set(salt); o.set(iv, 16); o.set(ct, 28);
  return 'v2.' + b64(o);
}
export async function unseal(s, pw) {
  const p = norm(pw);
  if (typeof s === 'string' && s.startsWith('v2.')) {
    const o = unb64(s.slice(3));
    return td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: o.slice(16, 28) }, await derive(p, o.slice(0, 16), ITER_V2), o.slice(28)));
  }
  const o = unb64(s);
  return td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: o.slice(0, 12) }, await derive(p, te.encode('otkr-salt'), 100000), o.slice(12)));
}
