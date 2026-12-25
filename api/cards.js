import { createCard } from '../lib/create.js';
import {
  redis, send, fail, sameOrigin, limited, overMisses, addMiss, tooMany, wrap, wipeCard,
  isId, cardKey, keyOk, opensAt,
} from '../lib/server.js';

export default wrap(async (req, res) => {
  const u = new URL(req.url, 'http://x');

  if (req.method === 'POST') {
    if (!sameOrigin(req)) return fail(res, 403, 'forbidden', 'Запрос с другого сайта');
    if (await limited(req, 'cards', 20)) return tooMany(res);
    return createCard(req, res);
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
    const when = opensAt(data);
    if (when) return send(res, 200, { when, now: Date.now() });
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
