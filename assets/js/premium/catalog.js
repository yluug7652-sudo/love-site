// Shared by the two editors, viewers and the server. Legacy fields stay in place.
export const PRICE = 14900;
export const PHOTO_MAX = 10;
const designs = [
  ['nocturne','Ноктюрн','card','stars','midnight','serif','gold','stars','Ночью я ищу в окне твой свет. Даже когда ты в соседней комнате.'],
  ['cherry','Вишнёвый шёлк','card','rose','wine','script','gold','petals','Хочу ещё тысячу воскресений с тобой. С кофе в постели и без будильника.'],
  ['dew','Первая роса','card','tulips','dream','hand','glass','petals','Оставляю тебе утро, полное света. И поцелуй на кончике носа.'],
  ['paris','После полуночи','letter','letter','berry','script','gold','stars','Уже за полночь. Я всё ещё помню, как ты смотришь на меня через столик у окна.'],
  ['mist','Окно в июле','letter','kiss','blush','elegant','glass','petals','Весь город пахнет липой. Открываю окно и мысленно возвращаюсь в наш июль.'],
  ['post','Почта звёзд','letter','stars','space','hand','glass','stars','Когда увидишь первую звезду, знай, что я тоже смотрю на неё.'],
  ['ruby','Рубиновый бант','box','ring','wine','elegant','gold','petals','В этой коробочке одно обещание. Всегда держать тебя за руку.'],
  ['pearl','Жемчужина','box','cake','silk','serif','glass','stars','Загадай желание. Я уже готовлюсь помочь ему сбыться!'],
  ['amber','Медовый свет','box','bear','sunset','script','gold','stars','Дарю тебе целый вечер без планов. Только мы, плед и старое кино.'],
  ['orbit','Наша орбита','story','pair','space','serif','gold','stars','Какая удача, что однажды наши маршруты пересеклись.'],
  ['film','Плёнка на двоих','story','kiss','retro','hand','gold','petals','Немного смазанные кадры. Зато я помню каждый звук и каждый твой смешок.'],
  ['coast','У моря','story','heart','dream','script','glass','stars','Море стирало наши следы на песке, а я запоминал каждую минуту.'],
  ['folio','Золотой обрез','book','rose','milk','elegant','gold','stars','Если бы можно было перечитать нашу жизнь, я бы снова начал с первой страницы.'],
  ['iris','Атлас нежности','book','tulips','powder','script','glass','petals','У нежности есть свой язык. Вот мой маленький словарь.'],
  ['velvet','Бархатная ночь','book','love','midnight','serif','gold','petals','Эта книга про нас. Пусть у неё всегда будет следующая глава.'],
];
const chapters = {
  orbit:['Случайная встреча','Мы опоздали на один и тот же поезд.','Свой маршрут','Теперь мы вместе выбираем, куда отправиться.'],
  film:['Кадр первый','Ты смеёшься, и камера дрожит у меня в руках.','Кадр второй','Мы вдвоём в отражении витрины.'],
  coast:['Рассвет','Шли босиком по прохладному песку.','Закат','Считали огни кораблей на горизонте.'],
  folio:['Пролог','Мы познакомились на последней остановке.','Первая глава','На следующий день я проехал весь город ради ещё одной встречи.'],
  iris:['Забота','Оставить тебе самую сладкую клубнику.','Близость','Молчать рядом и точно знать, что меня понимают.'],
  velvet:['Когда город засыпает','Мы шепчемся на кухне до двух ночи.','Ещё пять минут','Ты ставишь чайник, и я придвигаюсь ближе.'],
};
export const premiumTemplates = designs.map(([slug,n,f,k,bg,font,surface,effect,text])=>{
  const c=chapters[slug];
  const payload = {
    story:()=>[['',c[0],c[1],''],['',c[2],c[3],'']],
    book:()=>[[c[0],c[1],'',''],[c[2],c[3],'','']],
    box:()=>({s:({ruby:'wine',pearl:'blush',amber:'milk'})[slug]}),
    letter:()=>({s:({paris:'gold',mist:'rose',post:'wine'})[slug]}),
  }[f];
  return {id:'atelier-'+slug,cat:'premium',n,f,k,bg,font,text,tc:'auto',lay:'center',
    fr:'none',dc:'none',surface,effect,payload};
});
export const weddings = [
  ['palace','Версаль','#381727','#f3d599'],
  ['lagoon','Лагуна','#e2f0ef','#245d60'],
  ['camellia','Камелия','#fff4ed','#9b4d51'],
];
export const weddingDesign = key => weddings.some(([id])=>id===key);
export function options(p) {
  return {surface:['glass','gold','liquid'].includes(p?.surface)?p.surface:'',
    effect:['stars','petals'].includes(p?.effect)?p.effect:'',hide:p?.hide===true,long:p?.long===true};
}
export function extras(m) {
  const p=options(m.pro), reasons=[];
  if (premiumTemplates.some(t=>t.id===m.t) || weddingDesign(m.style)) reasons.push('шаблон Premium');
  if (p.surface) reasons.push(p.surface==='gold'?'золотая отделка':p.surface==='liquid'?'жидкое стекло':'матовое стекло');
  if (p.effect) reasons.push('эффект открытия');
  if (p.hide) reasons.push('без подписи сайта');
  if (m.photos?.length>3) reasons.push('больше трёх фото');
  if (m.voice && p.long) reasons.push('голос дольше 15 секунд');
  return reasons;
}
export function requiresPremium(a) {
  const m=a[0]==='inv'?{style:a[6],pro:a[21]}:{t:a[15]?.t,pro:a[15]?.pro,voice:a[9]};
  return extras({...m,photos:a[10]}).length>0;
}
