// Открытки и приглашения: создание (POST), чтение (GET), удаление (DELETE).
import {
  redis, send, fail, readJson, sameOrigin, limited, overMisses, addMiss, tooMany, sha, wrap, wipeCard,
  isId, newId, newKey, cardKey, keyOk, decodeData, mediaIdsOf, MID_NEW,
} from '../lib/server.js';

const MAX_DATA = 24000; // символов base36 (≈15 КБ JSON): хватает на мини-книгу из 10 страниц
const MAX_MEDIA = 14; // голос + фото открытки/таймлайна/книги

// Базовая проверка структуры: то, что не похоже на открытку или приглашение, не сохраняем.
function validDoc(d) {
  const a = d.a;
  if (a.length > 40) return false;
  if (d.kind === 'card') {
    if (!Number.isInteger(a[0]) || a[0] < 0 || a[0] > 255) return false;
    if (typeof a[1] !== 'string' || a[1].length > 40) return false;
    if (typeof a[2] !== 'string' || a[2].length > 4000) return false;
  } else {
    if (a[0] !== 'inv' || typeof a[1] !== 'string' || a[1].length > 120) return false;
  }
  return true;
}

export default wrap(async (req, res) => {
  const u = new URL(req.url, 'http://x');

  if (req.method === 'POST') {
    if (!sameOrigin(req)) return fail(res, 403, 'forbidden', 'Запрос с другого сайта');
    if (await limited(req, 'cards', 20)) return tooMany(res);
    const body = await readJson(req, res, 40000);
    if (body === undefined) return;
    const data = body.data;
    if (typeof data !== 'string' || data.length < 2 || data.length > MAX_DATA || !/^[0-9a-z]+$/.test(data)) return fail(res, 400, 'bad_data', 'Некорректные данные открытки');
    const doc = decodeData(data);
    if (!doc || !validDoc(doc)) return fail(res, 400, 'bad_data', 'Некорректные данные открытки');
    const r = redis();

    // Повторная отправка той же формы (двойное нажатие, повтор после обрыва связи) не создаёт дубликат.
    if (typeof body.rid === 'string' && /^[A-Za-z0-9]{16,40}$/.test(body.rid)) {
      const fresh = await r.set('rq:' + sha(body.rid).slice(0, 32), '1', { nx: true, ex: 600 });
      if (!fresh) return fail(res, 409, 'duplicate', 'Эта открытка уже создаётся');
    }

    // Медиа новой открытки: только загруженные в 4.0, существующие и ещё никому не принадлежащие.
    const media = mediaIdsOf(doc.a);
    if (media.length > MAX_MEDIA) return fail(res, 400, 'too_many_media', 'Слишком много файлов');
    if (media.some((m) => !MID_NEW.test(m))) return fail(res, 400, 'bad_media', 'Некорректная ссылка на файл');
    if (media.length) {
      const checks = await Promise.all(media.map((m) => Promise.all([r.exists('m:' + m), r.exists('mo:' + m)])));
      const missing = media.filter((m, i) => !Number(checks[i][0]) || Number(checks[i][1]));
      if (missing.length) return send(res, 409, { error: 'media_missing', message: 'Некоторые файлы устарели — загрузите их заново', ids: missing });
    }

    let id = null;
    for (let i = 0; i < 4 && !id; i++) {
      const t = newId();
      if (await r.set('c:' + t, data, { nx: true })) id = t;
    }
    if (!id) return fail(res, 503, 'no_id', 'Не удалось выделить адрес, попробуйте ещё раз');
    // Ключ удаления знает только создатель; на сервере хранится лишь его хэш.
    const key = newKey();
    const ts = Date.now();
    await Promise.all([
      r.set('ck:' + id, sha(key)),
      r.hset('cmeta:' + id, { ts, k: doc.kind, v: 4 }),
      r.zadd('recent', { score: ts, member: id }),
    ]);
    await r.zremrangebyrank('recent', 0, -1001);
    for (const m of media) {
      if (!(await r.set('mo:' + m, id, { nx: true }))) { await wipeCard(r, id, data); return send(res, 409, { error: 'media_missing', ids: [m] }); }
      await r.persist('m:' + m);
    }
    return send(res, 200, { id, key });
  }

  if (req.method === 'GET') {
    const id = u.searchParams.get('id') || '';
    if (!isId(id)) return fail(res, 400, 'bad_id', 'Некорректная ссылка');
    if (await overMisses(req, 'miss', 60)) return tooMany(res);
    if (await limited(req, 'read', 900)) return tooMany(res);
    const r = redis();
    const [data, hid] = await Promise.all([r.get('c:' + id), r.get('hid:' + id)]);
    if (!data) { await addMiss(req, 'miss'); return fail(res, 404, 'not_found', 'Открытка не найдена'); }
    // Открытка скрыта после жалоб и ждёт проверки модератора.
    if (hid) return fail(res, 451, 'hidden', 'Скрыто после жалоб');
    return send(res, 200, { data });
  }

  if (req.method === 'DELETE') {
    if (!sameOrigin(req)) return fail(res, 403, 'forbidden', 'Запрос с другого сайта');
    if (await limited(req, 'delete', 30)) return tooMany(res);
    if (await overMisses(req, 'keybad', 20)) return tooMany(res);
    const id = u.searchParams.get('id') || '';
    const key = cardKey(req, u);
    if (!isId(id)) return fail(res, 400, 'bad_id', 'Некорректная ссылка');
    const r = redis();
    const data = await r.get('c:' + id);
    if (!data) return fail(res, 404, 'not_found', 'Уже удалено');
    if (!(await keyOk(r, id, key))) { await addMiss(req, 'keybad'); return fail(res, 403, 'bad_key', 'Нет прав на удаление'); }
    await wipeCard(r, id, data);
    return send(res, 200, { ok: true });
  }

  return fail(res, 405, 'method', 'Method not allowed');
}, 'cards');
