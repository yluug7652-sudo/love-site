import { createCard } from '../lib/create.js';
// Панель модератора: жалобы, поиск открытки по ссылке, последние открытки, ошибки сервера.
import { rand62, sha, redis, send, fail, readJson, sameOrigin, limited, overMisses, addMiss, tooMany, wipeCard, adminAuth, toObj, wrap, isId } from '../lib/server.js';

const parse = (s) => { try { const o = typeof s === 'string' ? JSON.parse(s) : s; return o && typeof o === 'object' ? o : null; } catch { return null; } };
const num = (o) => Object.fromEntries(Object.entries(toObj(o)).map(([k, v]) => [k, Number(v) || 0]));

async function item(r, id) {
  const [data, n, hid, rep, meta, rx, nm, rv] = await Promise.all([
    r.get('c:' + id), r.scard('rs:' + id), r.get('hid:' + id), r.lrange('rp:' + id, 0, 9), r.hgetall('cmeta:' + id),
    r.hgetall('r:' + id), r.llen('rm:' + id), r.hlen('rv:' + id),
  ]);
  if (!data) return null;
  const m = toObj(meta), x = num(rx);
  return { id, plan:m.plan || "FREE", data, n: Number(n) || 0, hidden: !!hid, ts: Number(m.ts) || 0, reports: (rep || []).map(parse).filter(Boolean), opens: x.o || 0, replies: Number(nm) || 0, guests: Number(rv) || 0 };
}

export default wrap(async (req, res) => {
  if (!sameOrigin(req)) return fail(res, 403, 'forbidden', 'Запрос с другого сайта');
  const auth = adminAuth(req);
  if (auth === 'off') return fail(res, 503, 'admin_off', 'Модерация выключена: задайте ADMIN_TOKEN (12+ символов) в Vercel и сделайте Redeploy');
  // Подбор токена: не больше 10 неудачных попыток в час с одного IP (при недоступном Redis вход закрыт).
  if (await overMisses(req, 'admbad', 10)) return tooMany(res);
  if (auth !== 'ok') { await addMiss(req, 'admbad'); return fail(res, 401, 'unauthorized', 'Неверный токен'); }
  if (await limited(req, 'admin', 600)) return tooMany(res);
  const r = redis();
  const u = new URL(req.url, 'http://x');

  if (req.method === 'GET') {
    const view = u.searchParams.get('view') || 'reports';
    if (view === 'metrics') {
      const days = Array.from({length:7}, (_,i)=>new Date(Date.now()-86400000*i).toISOString().slice(0,10));
      const pipe = r.pipeline();
      days.forEach(d=>pipe.hgetall('metrics:'+d));
      const totals = {};
      for (const day of await pipe.exec()) {
        for (const [name,value] of Object.entries(num(day))) totals[name] = (totals[name] || 0) + value;
      }
      return send(res,200,{totals,days});
    }
    if (view === 'lookup') {
      const id = u.searchParams.get('id') || '';
      if (!isId(id)) return fail(res, 400, 'bad_id', 'Некорректный id');
      const it = await item(r, id);
      return it ? send(res, 200, { items: [it] }) : fail(res, 404, 'not_found', 'Не найдено');
    }
    if (view === 'recent') {
      const ids = ((await r.zrange('recent', 0, 49, { rev: true })) || []).filter(isId);
      const items = (await Promise.all(ids.map((id) => item(r, id)))).filter(Boolean);
      return send(res, 200, { items });
    }
    if (view === 'errors') {
      const list = ((await r.lrange('errlog', 0, 99)) || []).map(parse).filter(Boolean);
      return send(res, 200, { errors: list });
    }
    // жалобы + сводка
    const ids = ((await r.smembers('reported')) || []).filter(isId).slice(0, 100);
    const all = await Promise.all(ids.map((id) => item(r, id)));
    const gone = ids.filter((id, i) => !all[i]);
    if (gone.length) await r.srem('reported', ...gone);
    const items = all.filter(Boolean).sort((a, b) => b.n - a.n);
    const [vf, vp, vn, total, errs] = await Promise.all([r.hgetall('pro:f'), r.hgetall('pro:p'), r.hgetall('pro:n'), r.zcard('recent'), r.llen('errlog')]);
    return send(res, 200, { items, pro: { total: num(vn).total || 0, f: num(vf), p: num(vp) }, stats: { recent: Number(total) || 0, errors: Number(errs) || 0 } });
  }

  if (req.method === 'POST') {
    if (u.searchParams.get('view') === 'create') return createCard(req, res, true);
    const body = await readJson(req, res, 2000);
    if (body === undefined) return;
    const { id, action } = body;
    if (action === 'premium') {
      if (await limited(req, 'premium-issue', 60)) return tooMany(res);
      const code = rand62(24);
      const ok = await r.set('grant:'+sha(code),'1',{nx:true,ex:30*86400});
      if (!ok) return fail(res,503,'retry','Не удалось выпустить код. Повторите попытку.');
      return send(res,200,{code});
    }
    if (action === 'clearerrors') { await r.del('errlog'); return send(res, 200, { ok: true }); }
    if (!isId(id)) return fail(res, 400, 'bad_id', 'Некорректный id');
    if (action === 'hide') await r.set('hid:' + id, '1');
    else if (action === 'unhide') await r.del('hid:' + id);
    else if (action === 'dismiss') { await r.del('hid:' + id, 'rp:' + id, 'rs:' + id); await r.srem('reported', id); }
    else if (action === 'delete') await wipeCard(r, id, await r.get('c:' + id));
    else return fail(res, 400, 'bad_action', 'Неизвестное действие');
    return send(res, 200, { ok: true });
  }

  return fail(res, 405, 'method', 'Method not allowed');
}, 'admin');
