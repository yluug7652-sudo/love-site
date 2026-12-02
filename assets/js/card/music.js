// Встроенные мелодии (синтезатор WebAudio из v3.1, без внешних файлов).
/* eslint-disable */
let ac, mt, mg, rvb, on = false;
const CH={lofi:[[53,57,60,64],[52,55,59,62],[50,53,57,60],[48,52,55,59]],jazz:[[50,53,57,60,64],[43,53,57,59,64],[48,52,55,59,62],[45,49,55,59,64]]};
const hz=n=>440*Math.pow(2,(n-69)/12);
const tone=(f,d,ty,v)=>{const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime;o.type=ty;o.frequency.value=f;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+.02);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g);g.connect(mg);o.start();o.stop(t+d+.05)};
const noise=(d,v,hp)=>{const n=Math.floor(ac.sampleRate*d),b=ac.createBuffer(1,n,ac.sampleRate),a=b.getChannelData(0);for(let i=0;i<n;i++)a[i]=Math.random()*2-1;const s=ac.createBufferSource(),f=ac.createBiquadFilter(),g=ac.createGain();s.buffer=b;f.type='highpass';f.frequency.value=hp;g.gain.value=v;s.connect(f);f.connect(g);g.connect(mg);s.start()};
const CN=[[62,66,69],[57,61,64],[59,62,66],[54,57,61],[55,59,62],[62,66,69],[55,59,62],[57,61,64]],BS=[50,45,47,42,43,38,43,45].map(n=>[n,4]),ARP=CN.flatMap(c=>[c[0],c[1],c[2],c[1]].map(n=>[n+12,1]));
const SG={
 jingle:{ms:230,v:[.11],t:[[[64,2],[64,2],[64,4],[64,2],[64,2],[64,4],[64,2],[67,2],[60,3],[62,1],[64,8],[65,2],[65,2],[65,3],[65,1],[65,2],[64,2],[64,2],[64,1],[64,1],[67,2],[67,2],[65,2],[62,2],[60,8]]]},
 silent:{ms:300,v:[.1],t:[[[67,3],[69,1],[67,2],[64,6],[67,3],[69,1],[67,2],[64,6],[74,4],[74,2],[71,6],[72,4],[72,2],[67,6],[69,4],[69,2],[72,3],[71,1],[69,2],[67,3],[69,1],[67,2],[64,6],[69,4],[69,2],[72,3],[71,1],[69,2],[67,3],[69,1],[67,2],[64,6],[74,4],[74,2],[77,3],[74,1],[71,2],[72,6],[76,6],[72,3],[67,2],[64,1],[67,3],[65,1],[62,2],[60,6]]]},
 wish:{ms:200,v:[.11],t:[[[62,2],[67,2],[67,1],[69,1],[67,1],[66,1],[64,2],[64,2],[64,2],[69,2],[69,1],[71,1],[69,1],[67,1],[66,2],[62,2],[62,2],[71,2],[71,1],[72,1],[71,1],[69,1],[67,2],[64,2],[62,1],[62,1],[64,2],[69,2],[66,2],[67,6]]]},
 canon:{ms:280,v:[.09,.08],t:[[[78,4],[76,4],[74,4],[73,4],[71,4],[69,4],[71,4],[73,4]].concat(ARP),BS.concat(BS)]},
 green:{ms:190,v:[.1],t:[[[69,2],[72,4],[74,2],[76,3],[77,1],[76,2],[74,4],[71,2],[67,3],[69,1],[71,2],[72,4],[69,2],[69,3],[68,1],[69,2],[71,4],[68,2],[64,6],[69,2],[72,4],[74,2],[76,3],[77,1],[76,2],[74,4],[71,2],[67,3],[69,1],[71,2],[72,3],[71,1],[69,2],[68,3],[66,1],[68,2],[69,6]]]}
};
const play=(n,l,ms,v)=>{if(!n||!mg)return;const d=Math.min(3,l*ms/1000*1.6+.5),f=hz(n);tone(f,d,'triangle',v);tone(f*2,d*.6,'sine',v*.35);tone(f*3,d*.3,'sine',v*.12)};
function stopMusic(){clearInterval(mt);mt=0;if(mg){try{mg.gain.cancelScheduledValues(0);mg.gain.value=0;mg.disconnect()}catch(e){}mg=null}if(ac){try{ac.suspend()}catch(e){}}}
function sched(tr){let p=0;const o={};tr.forEach(([n,l])=>{(o[p]=o[p]||[]).push([n,l]);p+=l});return{o,len:p+4}}
function setMusic(m){stopMusic();if(m==='none'||!on)return;try{ac=ac||new(window.AudioContext||window.webkitAudioContext)();ac.resume()}catch(e){return}mg=ac.createGain();mg.gain.value=.6;mg.connect(ac.destination);wet();let i=0,ms=380,step;
 if(m==='box'){step=()=>{if(Math.random()<.55)play([72,74,76,79,81,84][Math.floor(Math.random()*6)],2,380,.09)}}
 else if(m==='warm'){ms=430;step=()=>{const c=CH.lofi[Math.floor(i/4)%4];if(i%4==0)c.forEach(n=>tone(hz(n),2.2,'sine',.07));if(i%2)noise(.05,.05,7000);if(Math.random()<.5)tone(hz(c[Math.floor(Math.random()*4)]+12),.9,'triangle',.05);i++}}
 else if(SG[m]){const s=SG[m],tr=s.t.map(sched);ms=s.ms;step=()=>{tr.forEach((t,k)=>{const e=t.o[i%t.len];if(e)e.forEach(([n,l])=>play(n,l,ms,s.v[k]))});i++}}
 else return;
 step();mt=setInterval(step,ms)}
function wet(){if(!rvb){const n=Math.floor(ac.sampleRate*2.2),b=ac.createBuffer(2,n,ac.sampleRate);for(let c=0;c<2;c++){const d=b.getChannelData(c);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/n,2.5)}rvb=ac.createConvolver();rvb.buffer=b;const g=ac.createGain();g.gain.value=.35;rvb.connect(g);g.connect(ac.destination)}mg.connect(rvb)}
SG.elise={ms:150,v:[.1],t:[[[76,1],[75,1],[76,1],[75,1],[76,1],[71,1],[74,1],[72,1],[69,3],[60,1],[64,1],[69,1],[71,3],[64,1],[68,1],[71,1],[72,3],[64,1],[76,1],[75,1],[76,1],[75,1],[76,1],[71,1],[74,1],[72,1],[69,3],[60,1],[64,1],[69,1],[71,3],[64,1],[72,1],[71,1],[69,6]]]};
SG.bday={ms:260,v:[.11],t:[[[60,1],[60,1],[62,2],[60,2],[65,2],[64,4],[60,1],[60,1],[62,2],[60,2],[67,2],[65,4],[60,1],[60,1],[72,2],[69,2],[65,2],[64,2],[62,2],[70,1],[70,1],[69,2],[65,2],[67,2],[65,6]]]};
SG.ode={ms:250,v:[.11],t:[[[64,2],[64,2],[65,2],[67,2],[67,2],[65,2],[64,2],[62,2],[60,2],[60,2],[62,2],[64,2],[64,3],[62,1],[62,4],[64,2],[64,2],[65,2],[67,2],[67,2],[65,2],[64,2],[62,2],[60,2],[60,2],[62,2],[64,2],[62,3],[60,1],[60,4]]]};
SG.jingle.t.push([[48,4],[43,4],[48,4],[43,4],[48,4],[43,4],[48,4],[43,4],[53,4],[53,4],[48,4],[48,4],[43,4],[43,4],[48,8]]);SG.jingle.v.push(.07);
// Включает мелодию m (ключ из MUS) или выключает при m='none'. Возвращает true, если играет.
export function playMelody(m) { on = m && m !== 'none'; setMusic(m); return !!mt; }
export function stopMelody() { on = false; stopMusic(); }
export const isPlaying = () => !!mt;
