import fs from 'node:fs';
// Кодирование данных открытки так же, как во frontend (assets/js/core/codec.js).
export function encode(arr, first = 1) {
  const b = Buffer.from(JSON.stringify(arr), 'utf8');
  let n = BigInt(first);
  for (const x of b) n = (n << 8n) | BigInt(x);
  return n.toString(36);
}
export const JPEG = fs.readFileSync(new URL('./fixture.jpg', import.meta.url));
export const WAV = fs.readFileSync(new URL('./fixture.wav', import.meta.url));
export const put = (mock, k, v) => mock.db.set(k, { type: 'string', v, exp: 0 });
