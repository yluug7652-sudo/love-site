// Тесты API на реальном клиенте @upstash/redis против локального совместимого REST-сервера.
// Запуск: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { startDev } from '../dev/server.js';
import { encode, JPEG, WAV, put } from './helpers.js';

const sha = (s) => createHash('sha256').update(s).digest('hex');
let dev, B, ipN = 1;
const freshIp = () => '10.0.' + Math.floor(ipN / 250) + '.' + (ipN++ % 250);
let IP = freshIp();
const H = (extra = {}) => ({ 'content-type': 'application/json', origin: B, 'x-forwarded-for': IP, ...extra });
const post = (p, body, extra) => fetch(B + p, { method: 'POST', headers: H(extra), body: JSON.stringify(body) });
const get = (p, extra = {}) => fetch(B + p, { headers: { 'x-forwarded-for': IP, ...extra } });
const card = (extra = {}) => [0, 'Вика', 'Люблю тебя', 'serif', 'classic', 'none', [], 0, 0, '', [], null, 0, 'Рома', 'Будешь моей?', extra];
const keys = () => Object.keys(Object.fromEntries(dev.mock.db));

test.before(async () => { dev = await startDev(); B = dev.base; });
test.after(() => dev.close());
test.beforeEach(() => { IP = freshIp(); });

test('1. обычная открытка: создание, чтение, новые 128+-битные id и ключ', async () => {
  const r = await post('/api/cards', { data: encode(card()) });
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.match(j.id, /^[A-Za-z0-9]{22}$/);
  assert.match(j.key, /^[A-Za-z0-9]{43}$/);
  const g = await get('/api/cards?id=' + j.id);
  assert.equal(g.status, 200);
  assert.equal((await g.json()).data, encode(card()));
  assert.equal(g.headers.get('cache-control'), 'no-store');
});

test('2. фото: загрузка JPEG, привязка к открытке, отдача с безопасными заголовками', async () => {
  const up = await fetch(B + '/api/media', { method: 'POST', headers: { 'content-type': 'image/jpeg', origin: B, 'x-forwarded-for': IP }, body: JPEG });
  assert.equal(up.status, 200);
  const { id: mid } = await up.json();
  assert.match(mid, /^[A-Za-z0-9]{22}$/);
  assert.ok(dev.mock.db.get('m:' + mid).exp > 0, 'непривязанный файл имеет срок жизни');
  const c = await post('/api/cards', { data: encode([0, 'A', 'B', 'serif', 'classic', 'none', [], 0, 0, '', [mid], null, 0, '', '']) });
  assert.equal(c.status, 200);
  const { id } = await c.json();
  assert.equal(dev.mock.db.get('m:' + mid).exp, 0, 'после привязки срок снят');
  assert.equal(dev.mock.db.get('mo:' + mid).v, id);
  const f = await get('/api/media?id=' + mid);
  assert.equal(f.status, 200);
  assert.equal(f.headers.get('content-type'), 'image/jpeg');
  assert.match(f.headers.get('content-security-policy'), /sandbox/);
  assert.deepEqual(Buffer.from(await f.arrayBuffer()), JPEG);
  // повторно использовать чужой файл в другой открытке нельзя
  const c2 = await post('/api/cards', { data: encode([0, 'X', 'Y', 'serif', 'classic', 'none', [], 0, 0, '', [mid], null, 0, '', '']) });
  assert.equal(c2.status, 409);
});

test('3. голос: WAV принимается, Range-запрос (Safari) отдаёт 206', async () => {
  const up = await fetch(B + '/api/voice', { method: 'POST', headers: { 'content-type': 'audio/wav', origin: B, 'x-forwarded-for': IP }, body: WAV });
  assert.equal(up.status, 200);
  const { id } = await up.json();
  const c = await post('/api/cards', { data: encode([0, 'A', 'B', 'serif', 'classic', 'none', [], 0, 0, id, [], null, 0, '', '']) });
  assert.equal(c.status, 200);
  const rg = await get('/api/voice?id=' + id, { range: 'bytes=0-99' });
  assert.equal(rg.status, 206);
  assert.equal(rg.headers.get('content-range'), 'bytes 0-99/' + WAV.length);
  assert.equal((await rg.arrayBuffer()).byteLength, 100);
});

test('медиа: подмена MIME, исполняемый файл, повреждённый JPEG, превышение размера, чужой тип', async () => {
  const up = (type, body) => fetch(B + '/api/media', { method: 'POST', headers: { 'content-type': type, origin: B, 'x-forwarded-for': IP }, body });
  assert.equal((await up('image/jpeg', Buffer.from('MZ\x90\x00' + 'x'.repeat(100)))).status, 415, 'EXE под видом JPEG');
  assert.equal((await up('image/jpeg', JPEG.subarray(0, JPEG.length - 40))).status, 415, 'обрезанный JPEG');
  assert.equal((await up('audio/mpeg', Buffer.from('<script>alert(1)</script>' + ' '.repeat(50)))).status, 415, 'скрипт под видом mp3');
  assert.equal((await up('image/png', JPEG)).status, 415, 'неподдерживаемый тип');
  assert.equal((await up('text/html', Buffer.from('<h1>x</h1>'))).status, 415);
  assert.equal((await up('image/jpeg', Buffer.concat([JPEG, Buffer.alloc(700 * 1024)]))).status, 413, 'слишком большой');
  assert.equal((await up('image/jpeg', Buffer.alloc(0))).status, 400);
});

test('4. музыка и стикеры: поля сохраняются без изменений', async () => {
  const data = encode([1, 'A', 'B', 'hand', 'love', 'canon', [[0, 40, 40]], 0, 0, '', [], ['yt', 'dQw4w9WgXcQ'], 0, '', '']);
  const { id } = await (await post('/api/cards', { data })).json();
  assert.equal((await (await get('/api/cards?id=' + id)).json()).data, data);
});

test('5–7. вопрос «Да», реакции, ответ словами; текст ответов видит только владелец', async () => {
  const { id, key } = await (await post('/api/cards', { data: encode(card()) })).json();
  for (const type of ['open', 'open', 'yes']) assert.equal((await post('/api/react', { id, type })).status, 200);
  assert.equal((await post('/api/react', { id, type: 'react', emoji: '😍' })).status, 200);
  assert.equal((await post('/api/react', { id, type: 'react', emoji: '💩' })).status, 400);
  assert.equal((await post('/api/react', { id, type: 'msg', text: 'Да!\u202e\n\n\n\nСпасибо' })).status, 200);
  const pub = await (await get('/api/react?id=' + id)).json();
  assert.deepEqual([pub.o, pub.y, pub.r['😍'], pub.n, pub.m], [1, 1, 1, 1, undefined], 'повторное открытие с того же устройства не считается');
  const own = await (await get('/api/react?id=' + id, { 'x-card-key': key })).json();
  assert.equal(own.owner, true);
  assert.equal(own.m[0].t, 'Да!\n\nСпасибо');
  const wrong = await (await get('/api/react?id=' + id, { 'x-card-key': 'a'.repeat(43) })).json();
  assert.equal(wrong.m, undefined);
});

test('8. удаление: стирает открытку, медиа, реакции, ответы, жалобы; чужим ключом нельзя', async () => {
  const up = await fetch(B + '/api/media', { method: 'POST', headers: { 'content-type': 'image/jpeg', origin: B, 'x-forwarded-for': IP }, body: JPEG });
  const { id: mid } = await up.json();
  const { id, key } = await (await post('/api/cards', { data: encode([0, 'A', 'B', 'serif', 'classic', 'none', [], 0, 0, '', [mid], null, 0, '', '']) })).json();
  await post('/api/react', { id, type: 'open' });
  await post('/api/react', { id, type: 'msg', text: 'ответ' });
  await post('/api/report', { id, reason: 'spam' });
  assert.equal((await fetch(B + '/api/cards?id=' + id, { method: 'DELETE', headers: H({ 'x-card-key': 'b'.repeat(43) }) })).status, 403);
  const d = await fetch(B + '/api/cards?id=' + id, { method: 'DELETE', headers: H({ 'x-card-key': key }) });
  assert.equal(d.status, 200);
  const left = keys().filter((k) => k.includes(id) || k.includes(mid));
  assert.deepEqual(left, [], 'не осталось связанных ключей');
  assert.ok(!dev.mock.db.get('reported') || !dev.mock.db.get('reported').v.has(id));
  assert.equal((await get('/api/cards?id=' + id)).status, 404);
  assert.equal((await get('/api/media?id=' + mid)).status, 404);
});

test('удаление: чужие файлы, вписанные в свою открытку, не стираются', async () => {
  const up = await fetch(B + '/api/media', { method: 'POST', headers: { 'content-type': 'image/jpeg', origin: B, 'x-forwarded-for': IP }, body: JPEG });
  const { id: mid } = await up.json();
  await post('/api/cards', { data: encode([0, 'A', 'B', 'serif', 'classic', 'none', [], 0, 0, '', [mid], null, 0, '', '']) });
  // атакующий создаёт открытку в обход проверки (прямо в базе) со ссылкой на чужой файл и удаляет её
  put(dev.mock, 'c:EvilEvilEvilEvilEvil12', encode([0, 'A', 'B', 'serif', 'classic', 'none', [], 0, 0, '', [mid], null, 0, '', '']));
  put(dev.mock, 'ck:EvilEvilEvilEvilEvil12', sha('k'.repeat(43)));
  assert.equal((await fetch(B + '/api/cards?id=EvilEvilEvilEvilEvil12', { method: 'DELETE', headers: H({ 'x-card-key': 'k'.repeat(43) }) })).status, 200);
  assert.equal((await get('/api/media?id=' + mid)).status, 200, 'файл владельца на месте');
});

test('9. старая ссылка v3: 9-hex id, 24-hex ключ в ?key=, старое медиа 12-hex', async () => {
  const oldId = 'abc123def', oldKey = '0123456789abcdef01234567', oldMid = 'a1b2c3d4e5f6';
  put(dev.mock, 'm:' + oldMid, JSON.stringify({ t: 'image/jpeg', d: JPEG.toString('base64') }));
  put(dev.mock, 'c:' + oldId, encode([3, 'Оля', 'Старая открытка', 'serif', 'classic', 'none', [], 0, 0, '', [oldMid], null, 0, '', '']));
  put(dev.mock, 'ck:' + oldId, sha(oldKey));
  assert.equal((await get('/api/cards?id=' + oldId)).status, 200);
  assert.equal((await get('/api/media?id=' + oldMid)).status, 200);
  assert.equal((await get('/api/react?id=' + oldId)).status, 200);
  assert.equal((await post('/api/react', { id: oldId, type: 'open' })).status, 200);
  const own = await (await get('/api/react?id=' + oldId + '&key=' + oldKey)).json();
  assert.equal(own.owner, true, 'старый ключ в query по-прежнему принимается');
  const d = await fetch(B + '/api/cards?id=' + oldId + '&key=' + oldKey, { method: 'DELETE', headers: H() });
  assert.equal(d.status, 200);
  assert.equal((await get('/api/media?id=' + oldMid)).status, 404, 'старое фото стёрто вместе с открыткой');
});

const inv = (rsvp = [1, 0, 2, 'Меню?', '@org']) => encode(['inv', 'Анна & Максим', 'Свадьба', 'Текст', 'Подпись', 'Дорогая {имя}!', 'classic', 'script', Date.now() + 864e5, '', [], null, 0, 'Место', 'Адрес', [['15:00', 'Сбор']], 'Пастель', ['#e8d5c4'], rsvp, 'wedding', 'vy'], 2);

test('10–13. приглашение, RSVP, ответы организатору, защита от подмены чужого ответа, персональные ссылки', async () => {
  const { id, key } = await (await post('/api/cards', { data: inv() })).json();
  const a1 = await post('/api/rsvp', { id, name: 'Анна', a: 'yes', g: 5, q: 'вегетарианское', c: 'ура' });
  assert.equal(a1.status, 200);
  const { t } = await a1.json();
  assert.match(t, /^[A-Za-z0-9]{22}$/);
  // кто-то другой пытается переписать ответ «Анны»
  const IP0 = IP; IP = freshIp();
  assert.equal((await post('/api/rsvp', { id, name: 'анна', a: 'no' })).status, 409);
  IP = IP0;
  // сама Анна со своим токеном меняет ответ
  assert.equal((await post('/api/rsvp', { id, name: 'Анна', a: 'maybe', t })).status, 200);
  await post('/api/rsvp', { id, name: 'Игорь', a: 'yes', g: 2 });
  assert.equal((await get('/api/rsvp?id=' + id)).status, 403, 'без ключа ответы не видны');
  const g = await (await get('/api/rsvp?id=' + id, { 'x-card-key': key })).json();
  assert.deepEqual(g.sum, { yes: 1, maybe: 1, no: 0, people: 2 }, 'число гостей ограничено max=2 из приглашения');
  assert.equal(g.items.find((x) => x.n === 'Анна').th, undefined, 'хэш токена не отдаётся');
});

test('RSVP: дедлайн на сервере и выключенные ответы', async () => {
  const closed = await (await post('/api/cards', { data: inv([1, Date.now() - 3 * 864e5, 2, '', '']) })).json();
  assert.equal((await post('/api/rsvp', { id: closed.id, name: 'A', a: 'yes' })).status, 410);
  const off = await (await post('/api/cards', { data: inv([0, 0, 2, '', '']) })).json();
  assert.equal((await post('/api/rsvp', { id: off.id, name: 'A', a: 'yes' })).status, 403);
});

test('16. временная недоступность Redis: понятный 503 с Retry-After, после восстановления работает', async () => {
  dev.mock.setDown(true);
  const t0 = Date.now();
  const r = await post('/api/cards', { data: encode(card()) });
  assert.equal(r.status, 503);
  assert.equal(r.headers.get('retry-after'), '30');
  assert.equal((await r.json()).error, 'storage_unavailable');
  assert.ok(Date.now() - t0 < 8000, 'ответ быстрый, без зависания');
  for (const p of ['/api/cards?id=abc123def', '/api/react?id=abc123def', '/api/media?id=a1b2c3d4e5f6']) assert.equal((await get(p)).status, 503, p);
  assert.equal((await post('/api/report', { id: 'abc123def', reason: 'spam' })).status, 503, 'жалоба не проходит «молча»');
  assert.equal((await fetch(B + '/api/admin', { headers: { authorization: 'Bearer admin-token-for-local-tests-123', 'x-forwarded-for': IP } })).status, 503, 'админка закрыта, а не открыта');
  assert.equal((await get('/api/health')).status, 503);
  dev.mock.setDown(false);
  assert.equal((await post('/api/cards', { data: encode(card()) })).status, 200);
  assert.equal((await get('/api/health')).status, 200);
});

test('17. ошибки API: валидация, CSRF, content-type, размеры, лимиты', async () => {
  assert.equal((await post('/api/cards', { data: 'ABC!' })).status, 400);
  assert.equal((await post('/api/cards', { data: encode({ x: 1 }) })).status, 400, 'не массив');
  assert.equal((await post('/api/cards', { data: encode(['<script>', 1]) })).status, 400, 'не похоже на открытку');
  assert.equal((await post('/api/cards', { data: 'a'.repeat(30000) })).status, 400, 'длиннее лимита данных');
  assert.equal((await post('/api/cards', { data: 'a'.repeat(50000) })).status, 413, 'тело больше 40 КБ');
  assert.equal((await post('/api/cards', { data: encode(card()) }, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await post('/api/cards', { data: encode(card()) }, { origin: undefined, 'sec-fetch-site': 'cross-site' })).status, 403);
  assert.equal((await fetch(B + '/api/cards', { method: 'POST', headers: { 'content-type': 'text/plain', origin: B, 'x-forwarded-for': IP }, body: JSON.stringify({ data: encode(card()) }) })).status, 415);
  assert.equal((await get('/api/cards?id=../../etc')).status, 400);
  assert.equal((await get('/api/cards?id=zzzzzzzzz')).status, 400);
  assert.equal((await fetch(B + '/api/cards', { method: 'PUT', headers: H() })).status, 405);
  // повтор той же формы (двойное нажатие) не создаёт дубликат
  const rid = 'r'.repeat(22);
  assert.equal((await post('/api/cards', { data: encode(card()), rid })).status, 200);
  assert.equal((await post('/api/cards', { data: encode(card()), rid })).status, 409);
  // перебор ссылок: после 60 промахов IP получает 429 даже на существующие открытки
  const { id } = await (await post('/api/cards', { data: encode(card()) })).json();
  for (let i = 0; i < 60; i++) await get('/api/cards?id=' + (i.toString(16).padStart(9, '0')));
  assert.equal((await get('/api/cards?id=' + id)).status, 429);
  // лимит создания: 20 в час
  IP = freshIp();
  let last;
  for (let i = 0; i < 21; i++) last = await post('/api/cards', { data: encode(card()) });
  assert.equal(last.status, 429);
});

test('жалобы: три разных человека скрывают открытку, повтор от одного не считается', async () => {
  const { id } = await (await post('/api/cards', { data: encode(card()) })).json();
  await post('/api/report', { id, reason: 'spam' });
  await post('/api/report', { id, reason: 'spam' });
  assert.equal((await get('/api/cards?id=' + id)).status, 200);
  IP = freshIp(); await post('/api/report', { id, reason: 'adult', text: 'x' });
  IP = freshIp(); await post('/api/report', { id, reason: 'other' });
  assert.equal((await get('/api/cards?id=' + id)).status, 451);
  assert.equal((await post('/api/react', { id, type: 'msg', text: 'hi' })).status, 451);
});

test('18. админка: токен, подбор, жалобы, поиск, скрытие, удаление, журнал ошибок', async () => {
  const A = (t) => ({ authorization: 'Bearer ' + t, 'x-forwarded-for': IP, 'content-type': 'application/json', origin: B });
  assert.equal((await fetch(B + '/api/admin', { headers: A('wrong-token-000') })).status, 401);
  const ok = await fetch(B + '/api/admin', { headers: A('admin-token-for-local-tests-123') });
  assert.equal(ok.status, 200);
  const j = await ok.json();
  assert.ok(Array.isArray(j.items) && j.stats);
  const { id } = await (await post('/api/cards', { data: encode(card()) })).json();
  const lk = await (await fetch(B + '/api/admin?view=lookup&id=' + id, { headers: A('admin-token-for-local-tests-123') })).json();
  assert.equal(lk.items[0].id, id);
  const rec = await (await fetch(B + '/api/admin?view=recent', { headers: A('admin-token-for-local-tests-123') })).json();
  assert.ok(rec.items.some((x) => x.id === id));
  const act = (action) => fetch(B + '/api/admin', { method: 'POST', headers: A('admin-token-for-local-tests-123'), body: JSON.stringify({ id, action }) });
  assert.equal((await act('hide')).status, 200);
  assert.equal((await get('/api/cards?id=' + id)).status, 451);
  assert.equal((await act('unhide')).status, 200);
  assert.equal((await get('/api/cards?id=' + id)).status, 200);
  assert.equal((await act('delete')).status, 200);
  assert.equal((await get('/api/cards?id=' + id)).status, 404);
  const er = await (await fetch(B + '/api/admin?view=errors', { headers: A('admin-token-for-local-tests-123') })).json();
  assert.ok(Array.isArray(er.errors));
  // подбор токена: 10 неудач → дальше 429 даже с верным токеном
  IP = freshIp();
  for (let i = 0; i < 10; i++) await fetch(B + '/api/admin', { headers: A('guess-' + i + '-xxxxxx') });
  assert.equal((await fetch(B + '/api/admin', { headers: A('admin-token-for-local-tests-123') })).status, 429);
});

test('голосование Pro и health', async () => {
  assert.equal((await post('/api/vote', { f: ['logo', 'bad'], p: 'p50' })).status, 200);
  assert.equal((await post('/api/vote', { f: [] })).status, 400);
  const h = await (await get('/api/health')).json();
  assert.equal(h.storage, 'ok');
});

test('статика: cleanUrls, заголовки безопасности, закрытые служебные файлы', async () => {
  const r = await fetch(B + '/invite');
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.equal((await fetch(B + '/privacy.html', { redirect: 'manual' })).status, 308);
  assert.equal((await fetch(B + '/lib/server.js')).status, 404);
});

test('v5: повтор запроса после потери ответа возвращает исходный ключ и ссылку',async()=>{
  const rid='U'.repeat(43), data=encode(card());
  const results=await Promise.all([1,2,3].map(()=>post('/api/cards',{data,rid}).then(r=>r.json())));
  assert.equal(results[0].key,rid);
  assert.ok(results.every(x=>x.id===results[0].id));
  const a=card(); a[1]='Другое имя';
  assert.equal((await post('/api/cards',{data:encode(a),rid})).status,409);
  assert.ok(!keys().some(k=>k.includes(rid)));
  assert.equal(dev.mock.db.get('cmeta:'+results[0].id).v.get('plan'),'FREE');
});

test('v5: дата открытия защищена сервером, включая медиа и реакции',async()=>{
  const res=await fetch(B+'/api/media',{method:'POST',headers:H({'content-type':'image/jpeg'}),body:JPEG});
  const mid=(await res.json()).id;
  const a=card(); a[7]=Date.now()+60000; a[10]=[mid];
  const {id}=await (await post('/api/cards',{data:encode(a)})).json();
  const gate=await (await get('/api/cards?id='+id)).json();
  assert.deepEqual(Object.keys(gate).sort(),['now','when']);
  assert.equal(gate.when,a[7]);
  assert.equal((await get('/api/media?id='+mid)).status,404);
  assert.equal((await post('/api/react',{id,type:'open'})).status,404);
  a[7]=Date.now()-1; put(dev.mock,'c:'+id,encode(a));
  assert.equal((await get('/api/media?id='+mid)).status,200);
  assert.equal((await (await get('/api/cards?id='+id)).json()).data,encode(a));
  put(dev.mock,'hid:'+id,'1');
  assert.equal((await get('/api/media?id='+mid)).status,404);
  assert.equal((await get('/api/media?id='+mid,{authorization:'Bearer admin-token-for-local-tests-123'})).status,200);
});

test('v5: медиа страниц сверяются с перечнем и не делятся между двумя подарками',async()=>{
  const res=await fetch(B+'/api/media',{method:'POST',headers:H({'content-type':'image/jpeg'}),body:JPEG});
  const mid=(await res.json()).id;
  const a=card({f:'book',p:[['Глава','Строка',mid,'']]});
  assert.equal((await post('/api/cards',{data:encode(a)})).status,400);
  a[15].m=[mid];
  const results=await Promise.all([1,2].map(()=>post('/api/cards',{data:encode(a)})));
  assert.deepEqual(results.map(x=>x.status).sort(),[200,409]);
  for(const [i,v] of [[0,80],[2,'x'.repeat(501)],[7,'завтра'],[15,{f:'story',p:Array(9).fill(['','x','y',''])}]]){
    const bad=card();bad[i]=v;
    assert.equal((await post('/api/cards',{data:encode(bad)})).status,400);
  }
});

test('v5: конкурентные реакции и первые ответы RSVP',async()=>{
  const {id}=await (await post('/api/cards',{data:inv()})).json();
  const votes=await Promise.all(['yes','no'].map(a=>post('/api/rsvp',{id,name:'Таня',a})));
  assert.deepEqual(votes.map(x=>x.status).sort(),[200,409]);
  await Promise.all(Array.from({length:6},()=>post('/api/react',{id,type:'open'})));
  assert.equal((await (await get('/api/react?id='+id)).json()).o,1);
});

test('v5: события принимают только разрешённую пару, сводка доступна администратору',async()=>{
  const event={event:'template',value:'rom-heart'};
  for (const body of [{...event,note:'текст'},{event:'template',value:'аноним'},{event:'__proto__',value:'x'},{event:'visit',value:'#c-abc123def'}])
    assert.equal((await post('/api/events',body)).status,400);
  assert.equal((await post('/api/events',event)).status,204);
  assert.equal((await get('/api/admin?view=metrics')).status,401);
  const data=await (await get('/api/admin?view=metrics',{authorization:'Bearer admin-token-for-local-tests-123'})).json();
  assert.equal(data.totals['template:rom-heart'],1);
  const key=keys().find(k=>k.startsWith('metrics:'));
  assert.ok(dev.mock.db.get(key).exp>Date.now());
});

test('v5: тарифы бесплатны при создании, оплата не активна',async()=>{
  const {plans,quote,creationPlan}=await import('../lib/plans.js');
  assert.ok(plans.FREE.features.every(k=>plans.PREMIUM.features.includes(k)));
  assert.equal(quote('PREMIUM').amount,14900);
  assert.equal(quote('PREMIUM').checkoutEnabled,false);
  assert.equal(creationPlan().amount,0);
});

test('v5: публичные URL и метаданные без личных ссылок',async()=>{
  const xml=await (await get('/sitemap.xml')).text();
  assert.doesNotMatch(xml,/#|admin|api\//);
  const urls=[...xml.matchAll(/<loc>https:\/\/love-justforu.vercel.app([^<]+)<\/loc>/g)];
  assert.ok(urls.length===16||urls.length===9);
  for (const [,url] of urls) {
    const page=await get(url); assert.equal(page.status,200);
    const text=await page.text(); assert.match(text,/<title>.+<\/title>/);
    assert.match(text,/name="description"/);
    if(url!=='/privacy')assert.match(text,/og:image/);
  }
});

const issue = async () => {
  const r=await post('/api/admin',{action:'premium'},{authorization:'Bearer admin-token-for-local-tests-123'});
  assert.equal(r.status,200);
  const {code}=await r.json(); assert.match(code,/^[a-zA-Z0-9]{24}$/);
  return code;
};
test('Premium · concurrent redemption, privacy and safe replay',async()=>{
  assert.equal((await post('/api/admin',{action:'premium'})).status,401);
  const data=encode(card({t:'atelier-nocturne'}));
  for (const code of ['', 'z'.repeat(24)]) assert.equal((await post('/api/cards',{data,code,plan:'FREE'})).status,402);
  const code=await issue();
  assert.ok(keys().includes('grant:'+sha(code)));
  assert.ok(!JSON.stringify([...dev.mock.db]).includes(code));
  const attempts=['H','K'].map(c=>({rid:c.repeat(43),data,code}));
  const results=await Promise.all(attempts.map(body=>post('/api/cards',body)));
  assert.deepEqual(results.map(r=>r.status).sort(),[200,402]);
  const i=results.findIndex(r=>r.ok), gift=await results[i].json();
  assert.deepEqual(await (await post('/api/cards',attempts[i])).json(),gift);
  assert.equal(dev.mock.db.get('cmeta:'+gift.id).v.get('plan'),'PREMIUM');
  assert.deepEqual(await (await get('/api/cards?id='+gift.id)).json(),{data});
  assert.ok(!keys().includes('grant:'+sha(code)));
});
test('Premium · gallery limit, failed uploads and FREE leave the grant intact',async()=>{
  const code=await issue(),a=card();
  const free=await (await post('/api/cards',{data:encode(a),code,plan:'PREMIUM'})).json();
  assert.equal(dev.mock.db.get('cmeta:'+free.id).v.get('plan'),'FREE');
  a[10]=Array.from({length:11},(_,i)=>String(i).padStart(22,'M'));
  assert.equal((await post('/api/cards',{data:encode(a),code})).status,400);
  a[10].pop();
  assert.equal((await post('/api/cards',{data:encode(a),code})).status,409);
  a[10].forEach(mid=>put(dev.mock,'m:'+mid,'{}'));
  assert.equal((await post('/api/cards',{data:encode(a)})).status,402);
  assert.equal((await post('/api/cards',{data:encode(a),code})).status,200);
});
test('Premium · options, invitations and catalog',async()=>{
  const {premiumTemplates,weddings,requiresPremium}=await import('../assets/js/premium/catalog.js');
  const {fresh,encode:encodeInvite,decode}=await import('../assets/js/invite/model.js');
  assert.equal(new Set(premiumTemplates.map(t=>t.id)).size,15);
  for (const t of premiumTemplates) assert.ok(requiresPremium(card({t:t.id})));
  for(const [style] of weddings){
    const data=encodeInvite({...fresh(),style,title:'Свадьба'});
    assert.equal(decode(data).style,style);
    assert.equal((await post('/api/cards',{data})).status,402);
    assert.equal((await post('/api/cards',{data,code:await issue()})).status,200);
  }
  for(const pro of [{hide:true},{surface:'glass'},{surface:'liquid'},{effect:'stars'},{long:true}]){
    const a=card({pro});
    if(pro.long){a[9]='v'.repeat(22);put(dev.mock,'m:'+a[9],'{}');}
    assert.equal((await post('/api/cards',{data:encode(a)})).status,402);
  }
});
test('Premium · expired code is refused, maximum book keeps all 21 media',async()=>{
  const expired=await issue();
  dev.mock.db.get('grant:'+sha(expired)).exp=Date.now()-1;
  assert.equal((await post('/api/cards',{data:encode(card({pro:{hide:true}})),code:expired})).status,402);
  const mid=Array.from({length:21},(_,i)=>String(i).padStart(22,'N'));
  mid.forEach(id=>put(dev.mock,'m:'+id,'{}'));
  const m=mid.slice(11);
  const a=card({f:'book',p:m.map((id,i)=>['Глава '+i,'Текст',id,'']),m,pro:{long:true}});
  a[9]=mid[0]; a[10]=mid.slice(1,11);
  const r=await post('/api/cards',{data:encode(a),code:await issue()});
  assert.equal(r.status,200);
  const {id,key}=await r.json();
  mid.forEach(k=>assert.equal(dev.mock.db.get('mo:'+k).v,id));
  const deleted=await fetch(B+'/api/cards?id='+id,{method:'DELETE',headers:H({'x-card-key':key})});
  assert.equal(deleted.status,200);
  mid.forEach(k=>assert.ok(!dev.mock.db.has('mo:'+k)&&!dev.mock.db.has('m:'+k)));
});

test('Admin studio · server authorization, no grants spent and replay safe',async()=>{
  const data=encode(card({t:'atelier-nocturne',pro:{surface:'liquid',hide:true}}));
  const owner={authorization:'Bearer admin-token-for-local-tests-123'};
  const path='/api/admin?view=create';
  const code=await issue();
  assert.equal((await post(path,{data})).status,401);
  assert.equal((await post(path,{data},{authorization:'Bearer invalid'})).status,401);
  assert.equal((await post(path,{data},{...owner,origin:'https://example.com'})).status,403);
  assert.equal((await post('/api/cards',{data,owner:true,role:'admin',plan:'FREE'})).status,402);
  assert.equal((await post('/api/cards?view=create',{data},owner)).status,402);
  assert.equal((await post(path,{data:'bad'},owner)).status,400);
  const a=card({pro:{hide:true}});a[10]=['k'.repeat(22)];
  assert.equal((await post(path,{data:encode(a)},owner)).status,409);
  const body={data,rid:'B'.repeat(43)};
  const r=await post(path,body,owner);
  assert.equal(r.status,200);
  const created=await r.json();
  assert.deepEqual(await (await post(path,body,owner)).json(),created);
  assert.equal(dev.mock.db.get('cmeta:'+created.id).v.get('plan'),'PREMIUM');
  assert.deepEqual(await (await get('/api/cards?id='+created.id)).json(),{data});
  assert.equal((await post(path,{data,code},owner)).status,200);
  assert.ok(keys().includes('grant:'+sha(code)));
  assert.equal((await post('/api/cards',{data,code})).status,200);
  assert.equal((await post('/api/cards',{data,code})).status,402);
});
test('Admin studio · invitation free and premium, public policy unchanged',async()=>{
  const {fresh,encode:encodeInvite}=await import('../assets/js/invite/model.js');
  const owner={authorization:'Bearer admin-token-for-local-tests-123'};
  for(const style of ['classic','palace']){
    const data=encodeInvite({...fresh(),style,title:'Свадьба'});
    const r=await post('/api/admin?view=create',{data},owner);
    assert.equal(r.status,200);
    const {id}=await r.json();
    assert.equal(dev.mock.db.get('cmeta:'+id).v.get('plan'),style==='classic'?'FREE':'PREMIUM');
    assert.equal((await post('/api/cards',{data})).status,style==='classic'?200:402);
  }
});
