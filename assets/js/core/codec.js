// Кодирование данных открытки/приглашения (совместимо с v2–v3): JSON → UTF-8 → байт-префикс → BigInt → base36.
// Байт-префикс: 1 — открытка, 2 — приглашение.
export function toB36(bytes, first) {
  // Собираем BigInt кусками по 48 бит — заметно быстрее побайтового сдвига на больших открытках.
  let n = BigInt(first), i = 0;
  for (; i + 6 <= bytes.length; i += 6) {
    let chunk = 0;
    for (let k = 0; k < 6; k++) chunk = chunk * 256 + bytes[i + k];
    n = (n << 48n) | BigInt(chunk);
  }
  for (; i < bytes.length; i++) n = (n << 8n) | BigInt(bytes[i]);
  return n.toString(36);
}
export function fromB36(s, first) {
  if (typeof s !== 'string' || s.length > 40000 || !/^[0-9a-z]+$/.test(s)) return null;
  let n = 0n;
  // По 10 символов за шаг (36^10 < 2^53).
  for (let i = 0; i < s.length; i += 10) {
    const part = s.slice(i, i + 10);
    n = n * (36n ** BigInt(part.length)) + BigInt(parseInt(part, 36));
  }
  let h = n.toString(16);
  if (h.length % 2) h = '0' + h;
  const b = new Uint8Array(h.length / 2);
  for (let i = 0; i < b.length; i++) b[i] = parseInt(h.substr(i * 2, 2), 16);
  return b[0] === first ? b.slice(1) : null;
}
export const encodeArr = (arr, first) => toB36(new TextEncoder().encode(JSON.stringify(arr)), first);
export function decodeArr(s, first) {
  try { const b = fromB36(s, first); if (!b) return null; const a = JSON.parse(new TextDecoder().decode(b)); return Array.isArray(a) ? a : null; } catch { return null; }
}
