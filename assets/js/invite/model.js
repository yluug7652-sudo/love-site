import { options, PHOTO_MAX, weddings } from '../premium/catalog.js';
import { encodeArr, decodeArr, toB36, fromB36 } from '../core/codec.js';
import { MID_RE } from '../core/api.js';

export const OCC = [['wedding','Свадьба','heart'],['birthday','День рождения','gift'],['anniv','Юбилей','star'],['party','Вечеринка','music'],['corp','Корпоратив','users'],['grad','Выпускной','sparkle'],['kids','Детский праздник','sticker'],['other','Другое','mail']];
export const STY = [['classic','Классический','#f7f2ea','#9c6b3c'],['wedding','Свадебный','#fffaf2','#b29560'],['minimal','Минимализм','#fafaf8','#161616'],['party','Праздничный','#fff5e6','#dd4b35'],['rose','Романтичный','#fcf0f0','#bf4a5e'],['modern','Современный','#f4e8e7','#893c49'],['garden','Сад','#eef2e8','#4f7342'],['night','Ночь','#141a2e','#d6b56d']];
STY.push(...weddings);
export const FNT = [['script','Каллиграфия',"'Marck Script',cursive"],['elegant','Классический',"'Cormorant Garamond',serif"],['modern','Современный','Unbounded,sans-serif'],['serif','Плейфэр',"'Playfair Display',serif"],['hand','Рукописный','Caveat,cursive'],['pacifico','Пасифико','Pacifico,cursive'],['lobster','Лобстер','Lobster,cursive'],['round','Округлый','Comfortaa,sans-serif'],['bad','Письмо',"'Bad Script',cursive"],['neucha','Детский','Neucha,cursive']];
export const SAMPLE = {
 wedding:{top:'Приглашение на свадьбу',ttl:'Анна & Максим',txt:'Дорогие наши! Мы решили связать наши судьбы и будем счастливы разделить этот день с самыми близкими людьми. Приходите — без вас праздник будет неполным.',sgn:'С любовью, Анна и Максим',grt:'',plc:'Усадьба «Липовый сад»',adr:'Москва, Липовая аллея, 12',drs:'Пастельные оттенки, без белого',cols:['#e8d5c4','#b9c7a8','#c9a27e'],prog:[['15:00','Сбор гостей и фуршет'],['15:30','Церемония'],['17:00','Праздничный ужин'],['21:00','Торт и первый танец']]},
 birthday:{top:'Приглашаем на праздник',ttl:'День рождения Вики',txt:'Будет вкусно, весело и по-домашнему. Приходи, без тебя не получится!',sgn:'Вика',grt:'{имя}, ждём тебя!',plc:'Дома у Вики',adr:'Москва, ул. Ленина, 5',drs:'Любая яркая одежда',cols:['#d90429','#ff8fa3'],prog:[['18:00','Встреча гостей'],['19:00','Праздничный ужин'],['21:00','Торт и музыка']]},
 anniv:{top:'Приглашаем на юбилей',ttl:'Юбилей Ивана Петровича',txt:'Будем рады разделить этот важный день с родными и друзьями.',sgn:'С уважением, семья Петровых',grt:'Дорогие гости!',plc:'Банкетный зал «Заря»',adr:'Москва, Садовая ул., 7',drs:'Вечерний стиль',cols:['#d90429','#ffffff'],prog:[['17:00','Встреча гостей'],['18:00','Поздравления'],['19:30','Ужин и музыка']]},
 grad:{top:'Приглашаем на выпускной',ttl:'Выпускной 11 «А»',txt:'Вспомним школьные годы и отметим начало новой жизни.',sgn:'Выпускники и классный руководитель',grt:'Дорогие друзья!',plc:'Школа №1',adr:'Москва, Школьная ул., 1',drs:'Парадная одежда',cols:['#d90429','#ffffff'],prog:[['18:00','Торжественная часть'],['19:30','Праздничный ужин'],['22:00','Дискотека']]},
 corp:{top:'Приглашаем на корпоратив',ttl:'Новый год в нашей компании',txt:'Подведём итоги года, повеселимся и зарядимся настроением на следующий.',sgn:'Команда организаторов',grt:'Коллеги, привет!',plc:'Ресторан «Мельница»',adr:'Москва, Тверская ул., 20',drs:'Праздничный дресс-код',cols:['#d90429','#ffffff'],prog:[['19:00','Сбор гостей'],['20:00','Ужин и конкурсы'],['23:00','Танцы']]},
 party:{top:'Вечеринка!',ttl:'Вечеринка у Ромы',txt:'Музыка, друзья и хорошее настроение. Приходи!',sgn:'Рома',grt:'{имя}, ты с нами?',plc:'Лофт «Точка»',adr:'Москва, ул. Новая, 3',drs:'Яркие образы приветствуются',cols:['#d90429','#ff8fa3','#ffffff'],prog:[['20:00','Сбор гостей'],['21:00','Вечер начинается'],['00:00','Праздничный тост']]},
 kids:{top:'Приглашаем на детский праздник',ttl:'Мише 5 лет!',txt:'Будут шарики, торт, игры и много веселья. Приходите всей семьёй!',sgn:'Миша и родители',grt:'{имя}, ждём тебя!',plc:'Детское кафе «Карусель»',adr:'Москва, ул. Радужная, 8',drs:'Удобная одежда для игр',cols:['#ff8fa3','#7ec8e3','#ffd166'],prog:[['12:00','Сбор гостей'],['12:30','Аниматор и игры'],['14:00','Торт и подарки']]},
 other:{top:'Приглашаем',ttl:'Приглашение на встречу',txt:'Будем рады видеть вас!',sgn:'',grt:'Дорогие друзья!',plc:'',adr:'',drs:'',cols:['#d90429'],prog:[]}
};
export const fresh = () => ({occ:'wedding',style:'classic',font:'script',formal:'vy',cols:[],photos:[],ext:null,rsvp:{on:true,by:0,max:2,q:'',contact:''},title:'',top:'',text:'',sign:'',greet:'',start:0,end:0,place:'',addr:'',dress:'',prog:[]});
export const T = (m, formal, informal) => m.formal === 'vy' ? formal : informal;
export const encName = n => toB36(new TextEncoder().encode(n.slice(0,40)),1);
export function decName(s) { try { const b=fromB36(s,1); return b ? new TextDecoder().decode(b).replace(/[-\u0000-\u001f]/g,'').slice(0,40) : ''; } catch { return ''; } }
export const encode = m => encodeArr(['inv',m.title,m.top,m.text,m.sign,m.greet,m.style,m.font,m.start,'',m.photos,m.ext,m.end,m.place,m.addr,m.prog,m.dress,m.cols,[m.rsvp.on?1:0,m.rsvp.by,m.rsvp.max,m.rsvp.q,m.rsvp.contact],m.occ,m.formal,...(m.pro?[options(m.pro)]:[])],2);
export function decode(s) {
 const a=decodeArr(s,2); if(!a||a[0]!=='inv')return null;
 const str=(v,n)=>typeof v==='string'?v.slice(0,n):'', num=v=>+v>0&&+v<4e12?+v:0, has=(l,v)=>l.some(x=>x[0]===v), r=Array.isArray(a[18])?a[18]:[];
 return {pro:options(a[21]),title:str(a[1],80),top:str(a[2],60),text:str(a[3],1000),sign:str(a[4],80),greet:str(a[5],80),style:has(STY,a[6])?a[6]:'classic',font:has(FNT,a[7])?a[7]:'serif',start:num(a[8]),photos:(Array.isArray(a[10])?a[10]:[]).filter(x=>typeof x==='string'&&MID_RE.test(x)).slice(0,PHOTO_MAX),ext:okExt(a[11]),end:num(a[12]),place:str(a[13],80),addr:str(a[14],120),prog:(Array.isArray(a[15])?a[15]:[]).slice(0,10).filter(Array.isArray).map(p=>[str(p[0],8),str(p[1],100)]).filter(p=>p[1]),dress:str(a[16],80),cols:(Array.isArray(a[17])?a[17]:[]).filter(c=>/^#[0-9a-f]{6}$/i.test(c)).slice(0,5),rsvp:{on:r[0]===1,by:num(r[1]),max:[1,2,3,4,6].includes(+r[2])?+r[2]:1,q:str(r[3],100),contact:str(r[4],80)},occ:has(OCC,a[19])?a[19]:'other',formal:a[20]==='vy'?'vy':'ty'};
}
export function parseExt(u) {
 let m; u=(u||'').trim();
 if((m=u.match(/^https?:\/\/open\.spotify\.com\/(?:intl-[a-z]+\/)?(track|album|playlist)\/([A-Za-z0-9]{22})/)))return ['sp',m[1]+'/'+m[2]];
 if((m=u.match(/^https?:\/\/(?:www\.|m\.)?(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|embed\/))([\w-]{11})/)))return ['yt',m[1]];
 if((m=u.match(/^https?:\/\/(?:www\.|m\.)?soundcloud\.com\/([\w.-]+\/(?:sets\/)?[\w.-]+)/)))return ['sc',m[1]];
 return null;
}
export function okExt(x) { const R={sp:/^(track|album|playlist)\/[A-Za-z0-9]{22}$/,yt:/^[\w-]{11}$/,sc:/^[\w.-]+\/(sets\/)?[\w.-]+$/}; return Array.isArray(x)&&Object.hasOwn(R,x[0])&&typeof x[1]==='string'&&R[x[0]].test(x[1])?[x[0],x[1]]:null; }
export function localDate(ts) { const d=new Date(ts),p=n=>String(n).padStart(2,'0'); return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; }
