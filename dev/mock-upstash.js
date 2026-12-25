// Локальный in-memory сервер, совместимый с REST API Upstash Redis (/, /pipeline, /multi-exec).
// Нужен только для тестов: реальный клиент @upstash/redis ходит сюда так же, как в Upstash.
// Управление (только для тестов): POST /__ctl {"down":true|false} — имитация недоступности; {"flush":true}; {"set":{ключ:значение}} — записать старые данные; GET /__dump.
import http from 'node:http';

export function createMockUpstash({ token = 'test-token' } = {}) {
  const db = new Map(); // key -> {type, v, exp}
  let down = false, slow = 0;
  const now = () => Date.now();
  const get = (k) => { const e = db.get(k); if (!e) return null; if (e.exp && e.exp <= now()) { db.delete(k); return null; } return e; };
  const need = (k, type, init) => { let e = get(k); if (!e) { e = { type, v: init(), exp: 0 }; db.set(k, e); } if (e.type !== type) throw new Error('WRONGTYPE Operation against a key holding the wrong kind of value'); return e; };
  const S = (x) => (x === null || x === undefined ? null : String(x));

  const C = {
    EVAL: ([script, n, ...args]) => {
      const keys = args.slice(0, +n), vals = args.slice(+n);
      const [a,b,c,d,z] = keys, [id,data,digest,ts,kind,replay] = vals;
      if (script.startsWith('-- love-create')) {
        const prev = C.GET([a]);
        if (prev) return replay === '1' && C.GET(['ck:'+prev]) === digest && C.GET(['c:'+prev]) === data ? prev : 'duplicate';
        if (get(b)) return 'collision';
        for (let i=6;i<keys.length;i+=2) if (!get(keys[i]) || get(keys[i+1])) return keys[i];
        const useGrant = vals[6]==='PREMIUM' && vals[7]!=='admin';
        if (useGrant && C.GET([keys[5]])!=='1') return 'premium_required';
        if (useGrant) C.DEL([keys[5]]);
        C.SET([b,data]); C.SET([c,digest]); C.HSET([d,'ts',ts,'k',kind,'v',5,'plan',vals[6]]);
        C.ZADD([z,ts,id]); C.ZREMRANGEBYRANK([z,0,-1001]);
        for (let i=6;i<keys.length;i+=2) { C.SET([keys[i+1],id]); C.PERSIST([keys[i]]); }
        C.SET([a,id,'EX',600]); return id;
      }
      if (!get(a) || get(b)) return 0;
      if (script.startsWith('-- love-count')) {
        if (C.SADD([c,id])) C.HINCRBY([d,data,1]);
        return 1;
      }
      if (script.startsWith('-- love-rsvp')) {
        if ((C.HGET([c,id]) || '') !== data) return 0;
        if (!data && C.HLEN([c]) >= +ts) return -1;
        C.HSET([c,id,digest]); return 1;
      }
      throw new Error('Unknown Lua script');
    },
    PING: () => 'PONG',
    GET: ([k]) => { const e = get(k); if (!e) return null; if (e.type !== 'string') throw new Error('WRONGTYPE'); return e.v; },
    SET: ([k, v, ...o]) => {
      let nx = false, xx = false, ex = 0;
      for (let i = 0; i < o.length; i++) { const t = String(o[i]).toUpperCase(); if (t === 'NX') nx = true; else if (t === 'XX') xx = true; else if (t === 'EX') ex = Number(o[++i]) * 1000; else if (t === 'PX') ex = Number(o[++i]); }
      const cur = get(k);
      if (nx && cur) return null; if (xx && !cur) return null;
      db.set(k, { type: 'string', v: S(v), exp: ex ? now() + ex : 0 }); return 'OK';
    },
    DEL: (ks) => { let n = 0; for (const k of ks) if (get(k)) { db.delete(k); n++; } return n; },
    EXISTS: (ks) => ks.filter((k) => get(k)).length,
    INCR: ([k]) => C.INCRBY([k, 1]),
    INCRBY: ([k, by]) => { const e = need(k, 'string', () => '0'); const n = Number(e.v) + Number(by); if (!Number.isFinite(n)) throw new Error('ERR value is not an integer'); e.v = String(n); return n; },
    EXPIRE: ([k, s]) => { const e = get(k); if (!e) return 0; e.exp = now() + Number(s) * 1000; return 1; },
    PERSIST: ([k]) => { const e = get(k); if (!e || !e.exp) return 0; e.exp = 0; return 1; },
    TTL: ([k]) => { const e = get(k); if (!e) return -2; if (!e.exp) return -1; return Math.ceil((e.exp - now()) / 1000); },
    HSET: ([k, ...fv]) => { const e = need(k, 'hash', () => new Map()); let n = 0; for (let i = 0; i < fv.length; i += 2) { if (!e.v.has(fv[i])) n++; e.v.set(String(fv[i]), S(fv[i + 1])); } return n; },
    HGET: ([k, f]) => { const e = get(k); return e ? e.v.get(String(f)) ?? null : null; },
    HGETALL: ([k]) => { const e = get(k); if (!e) return []; return [...e.v].flat(); },
    HINCRBY: ([k, f, by]) => { const e = need(k, 'hash', () => new Map()); const n = Number(e.v.get(f) || 0) + Number(by); e.v.set(String(f), String(n)); return n; },
    HEXISTS: ([k, f]) => { const e = get(k); return e && e.v.has(String(f)) ? 1 : 0; },
    HLEN: ([k]) => { const e = get(k); return e ? e.v.size : 0; },
    HDEL: ([k, ...fs]) => { const e = get(k); if (!e) return 0; let n = 0; for (const f of fs) if (e.v.delete(String(f))) n++; if (!e.v.size) db.delete(k); return n; },
    LPUSH: ([k, ...vs]) => { const e = need(k, 'list', () => []); for (const v of vs) e.v.unshift(S(v)); return e.v.length; },
    RPUSH: ([k, ...vs]) => { const e = need(k, 'list', () => []); for (const v of vs) e.v.push(S(v)); return e.v.length; },
    LLEN: ([k]) => { const e = get(k); return e ? e.v.length : 0; },
    LRANGE: ([k, a, b]) => { const e = get(k); if (!e) return []; const L = e.v.length; let s = Number(a), t = Number(b); if (s < 0) s += L; if (t < 0) t += L; return e.v.slice(Math.max(0, s), t + 1); },
    LTRIM: ([k, a, b]) => { const e = get(k); if (!e) return 'OK'; e.v = C.LRANGE([k, a, b]); if (!e.v.length) db.delete(k); return 'OK'; },
    SADD: ([k, ...ms]) => { const e = need(k, 'set', () => new Set()); let n = 0; for (const m of ms) if (!e.v.has(String(m))) { e.v.add(String(m)); n++; } return n; },
    SREM: ([k, ...ms]) => { const e = get(k); if (!e) return 0; let n = 0; for (const m of ms) if (e.v.delete(String(m))) n++; if (!e.v.size) db.delete(k); return n; },
    SMEMBERS: ([k]) => { const e = get(k); return e ? [...e.v] : []; },
    SCARD: ([k]) => { const e = get(k); return e ? e.v.size : 0; },
    SISMEMBER: ([k, m]) => { const e = get(k); return e && e.v.has(String(m)) ? 1 : 0; },
    ZADD: ([k, ...a]) => { const e = need(k, 'zset', () => new Map()); let n = 0; const args = a.filter((x) => !['NX', 'XX', 'GT', 'LT', 'CH', 'INCR'].includes(String(x).toUpperCase())); for (let i = 0; i < args.length; i += 2) { if (!e.v.has(String(args[i + 1]))) n++; e.v.set(String(args[i + 1]), Number(args[i])); } return n; },
    ZREM: ([k, ...ms]) => { const e = get(k); if (!e) return 0; let n = 0; for (const m of ms) if (e.v.delete(String(m))) n++; return n; },
    ZCARD: ([k]) => { const e = get(k); return e ? e.v.size : 0; },
    ZRANGE: ([k, a, b, ...o]) => { const e = get(k); if (!e) return []; let arr = [...e.v].sort((x, y) => x[1] - y[1] || (x[0] < y[0] ? -1 : 1)).map((x) => x[0]); if (o.map((x) => String(x).toUpperCase()).includes('REV')) arr.reverse(); const L = arr.length; let s = Number(a), t = Number(b); if (s < 0) s += L; if (t < 0) t += L; return arr.slice(Math.max(0, s), t + 1); },
    ZREMRANGEBYRANK: ([k, a, b]) => { const e = get(k); if (!e) return 0; const del = C.ZRANGE([k, a, b]); for (const m of del) e.v.delete(m); return del.length; },
    FLUSHALL: () => { db.clear(); return 'OK'; },
  };
  const run = (cmd) => {
    if (!Array.isArray(cmd) || !cmd.length) throw new Error('ERR bad command');
    const name = String(cmd[0]).toUpperCase(); const f = C[name];
    if (!f) throw new Error('ERR unknown command ' + name);
    return f(cmd.slice(1).map((x) => (typeof x === 'string' ? x : x === null ? '' : String(x))));
  };
  const enc = (v, b64) => { if (!b64) return v; if (v === null || typeof v === 'number') return v; if (Array.isArray(v)) return v.map((x) => enc(x, b64)); return v === 'OK' ? 'OK' : Buffer.from(String(v)).toString('base64'); };
  const stats = { requests: 0 };

  const server = http.createServer(async (req, res) => {
    const chunks = []; for await (const c of req) chunks.push(c);
    const body = Buffer.concat(chunks).toString('utf8');
    const reply = (st, obj) => { res.writeHead(st, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };
    if (req.url === '/__ctl') { const o = JSON.parse(body || '{}'); if ('down' in o) down = !!o.down; if ('slow' in o) slow = Number(o.slow) || 0; if (o.flush) db.clear(); if (o.set) for (const [k, v] of Object.entries(o.set)) db.set(k, { type: 'string', v: String(v), exp: 0 }); return reply(200, { down, slow }); }
    if (req.url === '/__dump') return reply(200, Object.fromEntries([...db.keys()].filter((k) => get(k)).map((k) => [k, get(k).type])));
    if (down) { req.socket.destroy(); return; } // имитация обрыва соединения
    if (slow) await new Promise((r) => setTimeout(r, slow));
    if (req.headers.authorization !== 'Bearer ' + token) return reply(401, { error: 'WRONGPASS invalid token' });
    stats.requests++;
    const b64 = String(req.headers['upstash-encoding'] || '').toLowerCase() === 'base64';
    let cmd; try { cmd = JSON.parse(body); } catch { return reply(400, { error: 'ERR bad json' }); }
    const path = req.url.replace(/\?.*$/, '');
    if (path === '/pipeline' || path === '/multi-exec') {
      return reply(200, cmd.map((c) => { try { return { result: enc(run(c), b64) }; } catch (e) { return { error: e.message }; } }));
    }
    try { return reply(200, { result: enc(run(cmd), b64) }); } catch (e) { return reply(400, { error: e.message }); }
  });
  return { server, db, stats, setDown: (v) => { down = v; } };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.env.MOCK_PORT || 8079);
  createMockUpstash().server.listen(port, () => console.log('mock upstash on http://127.0.0.1:' + port));
}
