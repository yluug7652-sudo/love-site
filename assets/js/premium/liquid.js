import { el, reduceMotion } from '../core/dom.js';

// Keep the optics independent of the text, photos and the interactive elements.
// Only the decorative layer repaints. No sensor permissions or global listeners.
export function liquid(host) {
  if(host.dataset.surface!=='liquid') return;
  const layer=el('span',{class:'liquid-optics','aria-hidden':true},
    el('i',{class:'liquid-ribbon'}),el('i',{class:'liquid-water'}),
    el('i',{class:'liquid-bead'}),el('i',{class:'liquid-bead small'}));
  host.prepend(layer);
  if(reduceMotion())return;
  let frame=0,x,y;
  function paint(){
    frame=0;
    if(!host.isConnected)return;
    const r=host.getBoundingClientRect();
    if(!r.width || !r.height)return;
    const unit=n=>Math.min(1,Math.max(0,n));
    const u=unit((x-r.left)/r.width), v=unit((y-r.top)/r.height);
    layer.style.setProperty('--beam-x', (100*u).toFixed(1)+'%');
    layer.style.setProperty('--beam-y', (100*v).toFixed(1)+'%');
    layer.style.setProperty('--drift-x', ((u-.5)*26).toFixed(1)+'px');
    layer.style.setProperty('--drift-y', ((v-.5)*18).toFixed(1)+'px');
  }
  function move(e) {
    if(!e.isPrimary||reduceMotion()||e.target.closest('[data-surface="liquid"]')!==host)return;
    x=e.clientX;y=e.clientY;
    if(!frame)frame=requestAnimationFrame(paint);
  }
  host.addEventListener('pointermove',move,{passive:true});
  host.addEventListener('pointerdown',move,{passive:true});
}
