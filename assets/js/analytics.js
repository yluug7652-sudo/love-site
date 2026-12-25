import { analyticsEnabled } from './settings.js';
import { allowed } from './events.js';

// Only enumerated values. No URL, cookies, referrer, form values or persistent client ID.
export function track(event, value) {
  if (!analyticsEnabled || !allowed(event,value) || navigator.doNotTrack === '1' || navigator.globalPrivacyControl || !navigator.onLine) return;
  fetch('/api/events', {
    method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({event,value}),
    credentials:'omit', referrerPolicy:'no-referrer', keepalive:true,
  }).catch(()=>{});
}
export function creationError(status) {
  track('error', status===0?'network':status===429?'limit':status>=500?'server':status===409?'media':'data');
}
const h = location.hash;
const page = document.body.dataset.template ? 'example' : /^#[ij]-/.test(h) ? 'guest' :
  /^#[cg]-/.test(h) ? 'recipient' : location.pathname==='/invite' ? 'invite' :
  location.pathname==='/privacy' ? 'privacy' : h.startsWith('#create') ? 'editor' : 'home';
track('visit',page);
document.addEventListener('click', e=>{
  const a = e.target.closest('a,button');
  if(!a)return;
  if (document.body.classList.contains('viewer') && a.matches('a[href^="/#create"],#gft a[href="/invite"]')) {
    track('convert',a.closest('#gft')?'invite':'gift');
  }
  if (a.matches('#link-copy,#cp,.mi-acts button.btn-secondary,#mine button.btn-secondary')) track('share','copy');
  if (a.matches('#link-share,#sh')) track('share','native');
  if (a.matches('#pmk,#plist button')) track('share','personal');
  if (a.matches('#qr-box a,#qr a')) track('share','qr');
  for (const k of ['tg','wa','vk','sms']) if(a.classList.contains('share-'+k)) track('share',k);
  if (a.closest('#occ')) track('occasion',a.dataset.v);
  if (a.closest('#sty')) track('style',a.dataset.v);
});
