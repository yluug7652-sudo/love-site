import { creationPlan } from '../lib/plans.js';
import { CREATE } from '../lib/atomic.js';
import { TYPES, FORMATS } from '../assets/js/card/data.js';
// Открытки и приглашения: создание (POST), чтение (GET), удаление (DELETE).
import {
  redis, send, fail, readJson, sameOrigin, limited, overMisses, addMiss, tooMany, sha, wrap, wipeCard,
  isId, newId, newKey, cardKey, keyOk, decodeData, mediaIdsOf, MID_NEW, KEY_NEW, opensAt,
} from '../lib/server.js';

const MAX_DATA = 24000; // символов base36 (≈15 КБ JSON): хватает на мини-книгу из 10 страниц
const MAX_MEDIA = 21; // голос + фото открытки/таймлайна/книги

// Базовая проверка структуры: то, что не похоже на открытку или приглашение, не сохраняем.
function validDoc(d) {
  const a = d.a;
  const text = (v, n) => typeof v === 'string' && v.length <= n && !/[\u0000\u202a-\u202e\u2066-\u2069]/u.test(v);
  const mid = v => typeof v === 'string' && MID_NEW.test(v);
  const list = (v, n, check) => Array.isArray(v) && v.length <= n && v.every(check);
  const time = t => Number.isSafeInteger(t) && t >= 0 && t < 4e12;
  if (!list(a[10] ?? [], 10, mid)) return false;
  if (d.kind === 'inv') {
    const rs = a[18];
    return a.length <= 22 && a[0] === 'inv' && text(a[1], 80) && !!a[1].trim() &&
      text(a[2], 60) && text(a[3], 1000) && time(a[8]) && !a[9] &&
      [4,5,13,14,16].every(i => text(a[i], i === 14 ? 120 : 80)) &&
      list(a[15], 10, row => Array.isArray(row) && text(row[0], 8) && text(row[1], 100)) &&
      list(a[17], 5, c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)) &&
      Array.isArray(rs) && [0,1].includes(rs[0]) && time(rs[1]) && [1,2,3,4,6].includes(rs[2]) &&
      text(rs[3],100) && text(rs[4],80);
  }
  if (a.length > 16 || !Number.isInteger(a[0]) || !TYPES[a[0]] || !text(a[1],30) ||
      !text(a[2],a[8] ? 4000 : 500) || ![0,1,2].includes(a[8] ?? 0) ||
      !time(a[7] ?? 0) || (a[9] && !mid(a[9])) || !text(a[13] ?? '',30) || !text(a[14] ?? '',60) ||
      !list(a[6] ?? [], 8, row => Array.isArray(row) && row.length === 3 && row.every(Number.isFinite))) return false;
  const x = a[15] ?? {};
  if (typeof x !== 'object' || Array.isArray(x) || (x.f && !FORMATS.some(f => f.k === x.f))) return false;
  const story = x.f === 'story', files = [];
  if (story || x.f === 'book') {
    if (!list(x.p, story ? 8 : 10, row => {
      if (!Array.isArray(row) || !text(row[story ? 1 : 0],60) || !text(row[story ? 2 : 1], story ? 280 : 400)) return false;
      const photo = row[story ? 3 : 2];
      if (photo) files.push(photo);
      return !photo || mid(photo);
    })) return false;
  }
  return JSON.stringify(files) === JSON.stringify(x.m ?? []);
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

    const plan = creationPlan(doc.a).plan;
    const grant = plan === 'PREMIUM' && typeof body.code==='string' && /^[a-zA-Z0-9]{24}$/.test(body.code)
      ? 'grant:'+sha(body.code) : 'grant:none';
    const media = mediaIdsOf(doc.a);
    if (media.length > MAX_MEDIA) return fail(res, 400, 'too_many_media', 'Слишком много файлов');
    // v5 uses a client-generated 256-bit secret for safe retries. Only its hash is stored.
    const replay = typeof body.rid === 'string' && KEY_NEW.test(body.rid);
    const key = replay ? body.rid : newKey();
    const rid = replay || (typeof body.rid === 'string' && /^[A-Za-z0-9]{16,40}$/.test(body.rid)) ? body.rid : key;
    const reqKey = 'rq:' + sha(rid).slice(0, 32);
    for (let i = 0; i < 4; i++) {
      const id = newId();
      const result = await r.eval(CREATE, [reqKey, 'c:'+id, 'ck:'+id, 'cmeta:'+id, 'recent', grant,
        ...media.flatMap(m => ['m:'+m, 'mo:'+m])], [id, data, sha(key), Date.now(), doc.kind, replay ? '1' : '0', plan]);
      if (result === 'premium_required') return fail(res,402,'premium_required','Нужен действующий код Premium. Проверьте код или вернитесь к бесплатным настройкам.');
      if (result === 'collision') continue;
      if (result === 'duplicate') return fail(res, 409, 'duplicate', 'Эта открытка уже создана');
      if (result.startsWith('m:')) return send(res,409,{error:'media_missing', message:'Файл недоступен. Добавьте его заново.', ids:[result.slice(2)]});
      if (!isId(result)) throw new Error('invalid_result');
      return send(res, 200, { id: result, key });
    }
    return fail(res, 503, 'no_id', 'Не удалось выделить адрес, попробуйте ещё раз');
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
