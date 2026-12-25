// Обращения к серверу. Возвращают {ok, status, data, error}; сеть/сервер недоступны → status 0 или 503.
const MSG = {
  0: 'Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.',
  413: 'Слишком большой файл или текст.',
  415: 'Этот файл не подходит.',
  429: 'Слишком много запросов. Подождите немного и попробуйте снова.',
  451: 'Скрыто после жалоб и ждёт проверки.',
  503: 'Сервер временно недоступен. Попробуйте через минуту.',
};
export async function call(path, { method = 'GET', body, key, headers = {}, raw, timeout = 20000, retry = 0 } = {}) {
  const h = { ...headers };
  if (key) h['x-card-key'] = key;
  let payload = body;
  if (body !== undefined && !raw) { h['content-type'] = 'application/json'; payload = JSON.stringify(body); }
  for (let attempt = 0; ; attempt++) {
    let res;
    try {
      res = await fetch(path, { method, headers: h, body: payload, cache: 'no-store', signal: AbortSignal.timeout ? AbortSignal.timeout(timeout) : undefined });
    } catch {
      if (attempt < retry) { await new Promise((r) => setTimeout(r, 800 * (attempt + 1))); continue; }
      return { ok: false, status: 0, error: MSG[0] };
    }
    // 503 — хранилище недоступно: для идемпотентных запросов пробуем ещё раз с паузой
    if (res.status === 503 && attempt < retry) { await new Promise((r) => setTimeout(r, 1200 * (attempt + 1))); continue; }
    let data = null;
    try { data = (res.headers.get('content-type') || '').includes('json') ? await res.json() : await res.text(); } catch { /* пусто */ }
    if (res.ok && (!data || typeof data !== 'object' || Array.isArray(data))) return { ok: false, status: 502, error: 'Ответ сервера неполный. Попробуйте ещё раз.' };
    if (res.ok) return { ok: true, status: res.status, data };
    const msg = (data && typeof data === 'object' && data.message) || MSG[res.status] || 'Что-то пошло не так (' + res.status + ').';
    return { ok: false, status: res.status, data, error: msg };
  }
}
export const ID_RE = /^([a-f0-9]{9}|[A-Za-z0-9]{22})$/;
export const KEY_RE = /^([a-f0-9]{24}|[A-Za-z0-9]{43})$/;
export const MID_RE = /^([a-f0-9]{12}|[A-Za-z0-9]{22})$/;
export const mediaUrl = (id) => '/api/media?id=' + encodeURIComponent(id);

// Загрузка файла с прогрессом (XHR умеет upload.onprogress, fetch — нет).
export function upload(blob, type, onProgress) {
  return new Promise((resolve) => {
    const x = new XMLHttpRequest();
    x.open('POST', '/api/media');
    x.setRequestHeader('content-type', type);
    x.timeout = 60000;
    x.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total); };
    x.onload = () => {
      let d = null; try { d = JSON.parse(x.responseText); } catch { /* */ }
      if (x.status === 200 && d && MID_RE.test(d.id)) resolve({ ok: true, id: d.id });
      else resolve({ ok: false, status: x.status, error: (d && d.message) || MSG[x.status] || 'Не удалось загрузить файл' });
    };
    x.onerror = x.ontimeout = () => resolve({ ok: false, status: 0, error: MSG[0] });
    x.send(blob);
  });
}
