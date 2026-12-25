import { TEMPLATES, FORMATS } from './card/data.js';
import { OCC, STY } from './invite/model.js';

const formats = [...FORMATS.map(f=>f.k),'invite'];
const choices = {
  visit: ['home','editor','invite','recipient','guest','example','privacy'],
  start: ['gift','invite'],
  format: formats,
  template: TEMPLATES.map(t=>t.id),
  occasion: OCC.map(x=>x[0]),
  style: STY.map(x=>x[0]),
  complete: formats,
  error: ['network','server','limit','media','data','client'],
  share: ['copy','native','tg','wa','vk','sms','qr','personal'],
  convert: ['gift','invite'],
  rsvp: ['sent'],
};
export const allowed = (event, value) => typeof event==='string' && Object.hasOwn(choices,event) && choices[event].includes(value);
