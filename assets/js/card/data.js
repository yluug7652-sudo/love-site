import { premiumTemplates } from '../premium/catalog.js';
import { winter, memories } from '../collection.js';
import { winterEnabled } from '../settings.js';
// Справочники открыток. ВАЖНО: в старых ссылках тип, шрифт, фон, мелодия и стикер хранятся по индексу/ключу —
// порядок существующих элементов менять нельзя, новые только дописываются в конец.
export const TYPES = [
  { k: 'heart', n: 'Сердечко', t: 'Это сердечко бьётся только для тебя.' },
  { k: 'love', n: 'Я люблю тебя', t: 'Я люблю тебя. Просто знай это каждый день.' },
  { k: 'rose', n: 'Букет роз', t: 'Пусть у тебя всегда будет повод улыбаться.' },
  { k: 'letter', n: 'Письмо для тебя', t: 'Слова, которые хочется сохранить: ты самое тёплое в моей жизни.' },
  { k: 'pair', n: 'Два сердца', t: 'Мы вместе, и мир становится ярче.' },
  { k: 'ring', n: 'Кольцо', t: 'Выйдешь за меня? Я хочу быть рядом с тобой всегда.' },
  { k: 'cake', n: 'С днём рождения', t: 'Пусть сбудется всё, что ты загадаешь!' },
  { k: 'tree', n: 'Новогодняя ночь', t: 'Пусть новый год принесёт тебе много тепла и счастливых дней.' },
  { k: 'bear', n: 'Мишка с сердцем', t: 'Обнимаю тебя крепко-крепко. Ты моё любимое тепло.' },
  { k: 'kiss', n: 'Поцелуй', t: 'Целую тебя. Много-много раз.' },
  { k: 'cat', n: 'Влюблённый кот', t: 'Мур! Этот кот передаёт: ты самое лучшее.' },
  { k: 'tulips', n: 'Тюльпаны', t: 'Эти тюльпаны для тебя. Пусть день будет нежным и светлым.' },
  { k: 'stars', n: 'Звёздное небо', t: 'Среди всех звёзд я выбираю тебя.' },
  { k: 'valentine', n: 'Валентинка', t: 'Моё сердце давно принадлежит тебе.' },
];
export const FONTS = [['serif', 'Классика'], ['mono', 'Код'], ['hand', 'Рукописный'], ['script', 'Каллиграфия'], ['pacifico', 'Пасифико'], ['lobster', 'Лобстер'], ['round', 'Округлый'], ['bad', 'Письмо'], ['neucha', 'Детский'], ['elegant', 'Элегантный']];
export const FF = { serif: "'Playfair Display',serif", mono: "'JetBrains Mono',monospace", hand: 'Caveat,cursive', script: "'Marck Script',cursive", pacifico: 'Pacifico,cursive', lobster: 'Lobster,cursive', round: 'Comfortaa,sans-serif', bad: "'Bad Script',cursive", neucha: 'Neucha,cursive', elegant: "'Cormorant Garamond',serif" };
// 9 фонов v3 + новые (дописаны в конец)
export const BGS = [['classic', 'Классика'], ['love', 'Любовь'], ['petals', 'Лепестки'], ['sunset', 'Закат'], ['dream', 'Облака'], ['party', 'Праздник'], ['winter', 'Зима'], ['space', 'Космос'], ['retro', 'Ретро'],
  ['powder', 'Пудра'], ['blush', 'Румянец'], ['milk', 'Молочный'], ['wine', 'Бордо'], ['rosegold', 'Розовое золото'], ['midnight', 'Полночь'], ['silk', 'Шёлк'], ['berry', 'Ягодный']];
export const DARK_BGS = new Set(['winter', 'space', 'wine', 'midnight', 'berry']);
export const MUS = [['none', 'Без музыки'], ['canon', 'Канон Пахельбеля'], ['elise', 'К Элизе'], ['green', 'Greensleeves'], ['bday', 'Happy Birthday'], ['ode', 'Ода к радости'], ['jingle', 'Jingle Bells'], ['silent', 'Тихая ночь'], ['wish', 'We Wish You a Merry Christmas']];
export const EMO = ['❤️', '💌', '🌹', '✨', '🎀', '💋', '💖', '🌸', '🦋', '🎁', '🥂', '⭐', '🧸', '🌙'];
export const PH = [['Просто скучаю', 'Просто скучаю по тебе. Очень.'], ['Люблю тебя', 'Люблю тебя. Просто знай это каждый день.'], ['Спасибо, что ты есть', 'Спасибо, что ты есть в моей жизни.'], ['Доброе утро', 'Доброе утро! Пусть сегодня всё получается, а я думаю о тебе.'], ['Спокойной ночи', 'Спокойной ночи. Пусть тебе приснится что-то очень тёплое.'], ['С днём рождения', 'С днём рождения! Пусть сбудется всё, что ты загадаешь.'], ['Будь моей Валентинкой', 'Будешь моей Валентинкой? Ты делаешь мои дни ярче.'], ['Прости меня', 'Прости меня. Мне очень важно, что ты есть в моей жизни.'], ['Ты самое лучшее', 'Ты самое лучшее, что со мной случилось.'], ['Годовщина', 'С годовщиной! Спасибо за каждый день рядом со мной.'], ['Я рядом', 'Я рядом, даже если далеко. Ты всегда можешь на меня рассчитывать.'], ['Обнимаю', 'Обнимаю тебя крепко-крепко. Всё будет хорошо.'], ['Держись', 'Держись, всё будет хорошо. Я рядом.'], ['С Новым годом!', 'С Новым годом! Пусть он будет самым тёплым.']];

// Оформление 4.0
export const TCOL = [['auto', 'Авто', ''], ['wine', 'Бордо', '#8D1838'], ['crimson', 'Малиновый', '#D92D55'], ['ink', 'Тёмный', '#3B0A1A'], ['milk', 'Молочный', '#FFF8F2'], ['gold', 'Золото', '#B8862F'], ['rose', 'Розовый', '#E94B70']];
export const FRAMES = [['none', 'Без рамки'], ['soft', 'Мягкая'], ['double', 'Двойная'], ['polaroid', 'Полароид'], ['lace', 'Кружево'], ['gold', 'Золотая']];
export const LAYOUTS = [['center', 'По центру'], ['left', 'Слева'], ['hero', 'Крупная картинка'], ['minimal', 'Акцент на тексте']];
export const DECOR = [['none', 'Без декора'], ['hearts', 'Сердечки'], ['sparkles', 'Искры'], ['petals', 'Лепестки'], ['snow', 'Снег']];
export const BOXES = [['classic', 'Красная с золотом', '#D92D55', '#F2C46B'], ['blush', 'Пудровая с белым', '#F7B8C8', '#FFFFFF'], ['wine', 'Бордо с золотом', '#8D1838', '#E9C27A'], ['milk', 'Молочная с красным', '#FFF3EA', '#D92D55']];
export const SEALS = [['wax', 'Красный сургуч', '#B3122F'], ['gold', 'Золото', '#C9973F'], ['rose', 'Розовый', '#E94B70'], ['wine', 'Бордо', '#6E0F2A']];

export const FORMATS = [
  { k: 'card', n: 'Открытка', d: 'Иллюстрация, записка, фото, голос и музыка', ic: 'card' },
  { k: 'letter', n: 'Цифровое письмо', d: 'Запечатанный конверт с печатью', ic: 'letter', nw: 1 },
  { k: 'box', n: 'Подарочная коробка', d: 'Открывается с сюрпризом внутри', ic: 'gift', nw: 1 },
  { k: 'story', n: 'Наша история', d: 'Таймлайн ваших важных моментов', ic: 'timeline', nw: 1 },
  { k: 'book', n: 'Мини-книга', d: 'До 10 страниц с перелистыванием', ic: 'book', nw: 1 },
];
export const CATS = [['all', 'Все'], ['romantic', 'Романтические'], ['beloved', 'Для любимого человека'], ['birthday', 'День рождения'], ['confess', 'Признание'], ['sorry', 'Извинение'], ['thanks', 'Благодарность'], ['just', 'Просто так'], ['dates', 'Особенные даты'], ['surprise', 'Сюрприз']];

// Галерея шаблонов: готовые сочетания иллюстрации, фона, шрифта, рамки и текста.
// id стабильные — они сохраняются в открытке (поле x.t).
const T = (id, cat, n, k, bg, font, o = {}) => ({ id, cat, n, k, bg, font, tc: 'auto', fr: 'soft', lay: 'center', dc: 'hearts', f: 'card', ...o });
export const TEMPLATES = [
  T('rom-heart', 'romantic', 'Бьющееся сердце', 'heart', 'powder', 'elegant', { text: 'Это сердечко бьётся только для тебя.' }),
  T('rom-roses', 'romantic', 'Букет роз', 'rose', 'blush', 'script', { fr: 'gold', text: 'Пусть у тебя всегда будет повод улыбаться. Эти розы — тебе.' }),
  T('rom-stars', 'romantic', 'Звёздное небо', 'stars', 'midnight', 'elegant', { tc: 'milk', dc: 'sparkles', text: 'Среди всех звёзд я выбираю тебя.' }),
  T('rom-letter', 'romantic', 'Письмо с печатью', 'letter', 'milk', 'bad', { f: 'letter', fr: 'none', text: 'Мне так много хочется тебе сказать. Начну с главного: ты — самое тёплое, что есть в моей жизни.' }),
  T('bel-pair', 'beloved', 'Два сердца', 'pair', 'love', 'serif', { text: 'Мы вместе, и мир становится ярче.' }),
  T('bel-bear', 'beloved', 'Мишка-обнимашка', 'bear', 'silk', 'round', { dc: 'hearts', text: 'Обнимаю тебя крепко-крепко. Ты моё любимое тепло.' }),
  T('bel-book', 'beloved', 'Книга о тебе', 'valentine', 'powder', 'elegant', { f: 'book', text: 'И это только начало нашей книги.' }),
  T('bel-kiss', 'beloved', 'Поцелуй', 'kiss', 'rosegold', 'pacifico', { lay: 'hero', text: 'Целую тебя. Много-много раз.' }),
  T('bd-cake', 'birthday', 'Торт со свечами', 'cake', 'party', 'lobster', { dc: 'sparkles', text: 'С днём рождения! Пусть сбудется всё, что ты загадаешь.' }),
  T('bd-box', 'birthday', 'Подарок ко дню рождения', 'cake', 'blush', 'pacifico', { f: 'box', text: 'С днём рождения! Это маленький подарок, а большой — впереди.' }),
  T('bd-sunset', 'birthday', 'Тёплый закат', 'tulips', 'sunset', 'hand', { text: 'С днём рождения! Пусть этот год будет нежным и светлым.' }),
  T('cf-ring', 'confess', 'Кольцо', 'ring', 'milk', 'elegant', { fr: 'gold', text: 'Я хочу быть рядом с тобой всегда.', ask: 'Выйдешь за меня?' }),
  T('cf-valentine', 'confess', 'Валентинка', 'valentine', 'love', 'script', { text: 'Моё сердце давно принадлежит тебе.', ask: 'Будешь моей?' }),
  T('cf-letter', 'confess', 'Признание в конверте', 'letter', 'powder', 'elegant', { f: 'letter', fr: 'none', text: 'Я давно хотел(а) сказать тебе это, но всё не находил(а) слов. Ты мне очень нравишься.' }),
  T('so-cat', 'sorry', 'Виноватый кот', 'cat', 'dream', 'neucha', { text: 'Прости меня. Мне очень важно, что ты есть в моей жизни.' }),
  T('so-tulips', 'sorry', 'Мирные тюльпаны', 'tulips', 'milk', 'bad', { fr: 'double', text: 'Прости. Давай начнём этот день заново?' }),
  T('so-letter', 'sorry', 'Письмо-извинение', 'heart', 'silk', 'hand', { f: 'letter', fr: 'none', text: 'Я был(а) неправ(а). Мне жаль, что я тебя расстроил(а). Ты для меня очень важен(на).' }),
  T('th-tulips', 'thanks', 'Спасибо-тюльпаны', 'tulips', 'blush', 'elegant', { text: 'Спасибо, что ты есть. Ты делаешь мир добрее.' }),
  T('th-bear', 'thanks', 'Тёплое спасибо', 'bear', 'retro', 'round', { fr: 'polaroid', text: 'Спасибо за заботу. Это очень много для меня значит.' }),
  T('th-stars', 'thanks', 'Ты — звезда', 'stars', 'berry', 'serif', { tc: 'milk', dc: 'sparkles', text: 'Спасибо! Ты — настоящая звезда.' }),
  T('ju-love', 'just', 'Просто люблю', 'love', 'petals', 'hand', { dc: 'petals', text: 'Просто так. Просто потому что люблю.' }),
  T('ju-cat', 'just', 'Мур-настроение', 'cat', 'powder', 'neucha', { text: 'Мур! Этот кот передаёт: ты самое лучшее.' }),
  T('ju-morning', 'just', 'Доброе утро', 'heart', 'sunset', 'pacifico', { text: 'Доброе утро! Пусть сегодня всё получается, а я думаю о тебе.' }),
  T('dt-story', 'dates', 'Наша история', 'pair', 'milk', 'elegant', { f: 'story', fr: 'none', text: 'Спасибо за каждый день нашей истории.' }),
  T('dt-anniv', 'dates', 'Годовщина', 'ring', 'rosegold', 'script', { fr: 'gold', text: 'С годовщиной! Спасибо за каждый день рядом со мной.' }),
  T('dt-ny', 'dates', 'Новогодняя ночь', 'tree', 'winter', 'elegant', { tc: 'milk', dc: 'sparkles', text: 'Пусть новый год принесёт тебе много тепла и счастливых дней.' }),
  T('su-box', 'surprise', 'Коробка-сюрприз', 'heart', 'wine', 'elegant', { f: 'box', tc: 'milk', text: 'Сюрприз! Ты заслуживаешь всего самого лучшего.' }),
  T('su-kiss', 'surprise', 'Поцелуй в коробке', 'kiss', 'blush', 'lobster', { f: 'box', text: 'Открыл(а)? Лови поцелуй!' }),
  T('su-space', 'surprise', 'Космический сюрприз', 'stars', 'space', 'mono', { tc: 'milk', dc: 'sparkles', text: 'Ты — моя вселенная.' }),
];
export const seasonal = winter.map(([,id,name,text,f,k,bg,font]) =>
  T(id,'winter',name,k,bg,font,{
    text, f, dc: id==='ny-star' ? 'sparkles' : 'snow', fr:'gold', future:id==='ny-future',
    payload: f==='story' ? memories : f==='letter' ? () => ({s:'gold'}) : f==='box' ? () => ({s:'wine'}) : null,
  }));
if (winterEnabled) {
  CATS.splice(1,0,['winter','Новый год']);
  TEMPLATES.push(...seasonal);
}
CATS.splice(1,0,['premium','✦ Premium']);
TEMPLATES.push(...premiumTemplates);
export const tplById = (id) => TEMPLATES.find((t) => t.id === id) || null;
export const has = (list, v) => list.some((x) => x[0] === v);
