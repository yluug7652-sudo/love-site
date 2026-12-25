import { RSVP } from '../lib/atomic.js';
// Ответы гостей на приглашение (RSVP).
import { redis, send, fail, readJson, sameOrigin, limited, overMisses, addMiss, tooMany, sha, toObj, wrap, isId, cardKey, keyOk, cleanText, decodeData, rand62 } from '../lib/server.js';

const ANSWERS = ['yes', 'maybe', 'no'];
const MAX_GUESTS_PER_INVITE = 500;
const GRACE = 36 * 3600 * 1000; // «Ответить до» считается в часовом поясе гостя, даём запас

export default wrap(async (req, res) => {
  const r = redis();
  const u = new URL(req.url, 'http://x');

  // Гость отправляет ответ. Повторный ответ с тем же именем заменяет прежний, только если он
  // пришёл с того же устройства (у гостя есть токен ответа) — чужой ответ подменить нельзя.
  if (req.method === 'POST') {
    if (!sameOrigin(req)) return fail(res, 403, 'forbidden', 'Запрос с другого сайта');
    if (await limited(req, 'rsvp', 30)) return tooMany(res);
    const b = await readJson(req, res, 3000);
    if (b === undefined) return;
    const id = b.id;
    const name = typeof b.name === 'string' ? cleanText(b.name, 40) : '';
    const a = b.a;
    if (!isId(id) || !name || !ANSWERS.includes(a)) return fail(res, 400, 'bad_request', 'Заполните имя и выберите ответ');
    const [data, hid] = await Promise.all([r.get('c:' + id), r.get('hid:' + id)]);
    if (!data) return fail(res, 404, 'not_found', 'Приглашение не найдено');
    if (hid) return fail(res, 451, 'hidden', 'Скрыто после жалоб');
    const doc = decodeData(data);
    if (!doc || doc.kind !== 'inv') return fail(res, 400, 'not_invite', 'Это не приглашение');
    const rs = Array.isArray(doc.a[18]) ? doc.a[18] : [];
    if (rs[0] !== 1) return fail(res, 403, 'rsvp_off', 'Организатор не собирает ответы');
    const by = Number(rs[1]) || 0;
    if (by && Date.now() > by + GRACE) return fail(res, 410, 'closed', 'Приём ответов закончился');
    const max = Math.min(10, Math.max(1, Number(rs[2]) || 10));
    const g = Math.min(max, Math.max(1, parseInt(b.g, 10) || 1));
    const field = sha(name.toLowerCase()).slice(0, 12);
    const token = typeof b.t === 'string' && /^[A-Za-z0-9]{22}$/.test(b.t) ? b.t : '';
    const old = await r.hget('rv:' + id, field);
    if (old) {
      let o = null; try { o = JSON.parse(old); } catch { /* повреждённая запись — перезапишем */ }
      if (o && o.th && (!token || o.th !== sha(token))) return fail(res, 409, 'name_taken', 'С этим именем уже ответили с другого устройства. Добавьте фамилию или напишите организатору.');
    } else if ((await r.hlen('rv:' + id)) >= MAX_GUESTS_PER_INVITE) return fail(res, 409, 'full', 'Список гостей переполнен');
    const t = token || rand62(22);
    const value = JSON.stringify({ n: name, a, g: a === 'no' ? 0 : g, q: cleanText(b.q, 200), c: cleanText(b.c, 200), ts: Date.now(), th: sha(t) });
    const stored = await r.eval(RSVP, ['c:'+id, 'hid:'+id, 'rv:'+id], [field, old || '', value, MAX_GUESTS_PER_INVITE]);
    if (stored !== 1) return fail(res,409,'conflict','Ответ не записан. Обновите страницу и проверьте имя.');
    return send(res, 200, { ok: true, t });
  }

  // Организатор читает ответы гостей (секретный ключ — в заголовке x-card-key).
  if (req.method === 'GET') {
    const id = u.searchParams.get('id') || '';
    if (!isId(id)) return fail(res, 400, 'bad_id', 'Некорректная ссылка');
    if (await overMisses(req, 'keybad', 20)) return tooMany(res);
    if (await limited(req, 'rget', 1500)) return tooMany(res);
    if (!(await keyOk(r, id, cardKey(req, null)))) { await addMiss(req, 'keybad'); return fail(res, 403, 'bad_key', 'Нет доступа'); }
    const raw = toObj(await r.hgetall('rv:' + id));
    const items = Object.values(raw)
      .map((v) => { try { const o = typeof v === 'string' ? JSON.parse(v) : v; return o ? { n: o.n, a: o.a, g: o.g, q: o.q, c: o.c, ts: o.ts } : null; } catch { return null; } })
      .filter((x) => x && ANSWERS.includes(x.a))
      .sort((x, y) => y.ts - x.ts);
    const sum = { yes: 0, maybe: 0, no: 0, people: 0 };
    for (const it of items) { sum[it.a] += 1; if (it.a === 'yes') sum.people += it.g || 1; }
    return send(res, 200, { items, sum });
  }

  return fail(res, 405, 'method', 'Method not allowed');
}, 'rsvp');
