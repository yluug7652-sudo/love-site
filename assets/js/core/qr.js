// QR-код: библиотека qrcode-generator (qrcode.js, MIT) подключена локально, без CDN.
export function qrCanvas(text, { k = 8, margin = 3, color = '#5a0a18' } = {}) {
  const q = window.qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(), sz = (n + 2 * margin) * k, cv = document.createElement('canvas');
  cv.width = cv.height = sz;
  const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, sz, sz); x.fillStyle = color;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) x.fillRect((c + margin) * k, (r + margin) * k, k, k);
  return cv;
}
