// Пиксельные иллюстрации 56×56 (перенесены из v3.1 без изменений рисунка).
// Один общий таймер на все видимые холсты; невидимые не перерисовываются (экономия батареи).
/* eslint-disable */
let g, c, opened = 0;
const PAL_LIGHT = { r: '#d90429', d: '#8d0f26', p: '#ff8fa3', w: '#ffffff', l: '#2e7d5b', b: '#f3c6cc' };
const PAL_DARK = { r: '#ff3b57', d: '#a30f2b', p: '#ff9aab', w: '#fff4f5', l: '#3fa06b', b: '#4a1621' };
const R=(x,y,w,h,col)=>{g.fillStyle=col;g.fillRect(Math.round(x),Math.round(y),w,h)};
const D=(cx,cy,r,col)=>{g.fillStyle=col;for(let y=-r;y<=r;y++)for(let x=-r;x<=r;x++)if(x*x+y*y<=r*r+r*.6)g.fillRect(Math.round(cx+x),Math.round(cy+y),1,1)};
function H(cx,cy,s,a,b){for(let y=-s*1.3;y<=s*1.2;y++)for(let x=-s*1.3;x<=s*1.3;x++){const nx=x/s,ny=-y/s;if(Math.pow(nx*nx+ny*ny-1,3)-nx*nx*ny*ny*ny<0){const hl=nx<-.2&&ny>.15&&nx>-.8&&ny<.9,sh=ny<-.45||nx>.7;R(cx+x,cy+y,1,1,hl?c.p:sh?b:a)}}}
const spark=(n,t)=>{for(let i=0;i<n;i++){const x=(i*23+7)%54+1,y=(i*37+11)%54+1;if(Math.floor(t*3+i)%4==0)R(x,y,1,1,c.w)}};
const E=(cx,cy,rx,ry,col)=>{g.fillStyle=col;for(let y=-ry;y<=ry;y++)for(let x=-rx;x<=rx;x++)if(x*x/(rx*rx)+y*y/(ry*ry)<=1)g.fillRect(Math.round(cx+x),Math.round(cy+y),1,1)};
const DRAW={
 heart(t){const s=15+(Math.floor(t*5)%3==0?1:0);H(28,29,s,c.r,c.d);spark(14,t)},
 love(t){H(28,30,12,c.r,c.d);for(let i=0;i<9;i++){const x=4+(i*29)%48,y=58-((t*9+i*13)%66);H(x,y,2.2,i%2?c.p:c.w,c.r)}},
 pair(t){const a=Math.cos(t*2)*11,b=Math.sin(t*2)*5;const A=[28+a,28+b,9,c.r,c.d],B=[28-a,28-b,9,c.w,c.p];(b>0?[B,A]:[A,B]).forEach(h=>H(...h));spark(10,t)},
 ring(t){D(28,38,13,c.w);for(let y=-9;y<=9;y++)for(let x=-9;x<=9;x++)if(x*x+y*y<=81)g.clearRect(28+x,38+y,1,1);for(let i=0;i<10;i++)R(18+i*.6,46+i*.7,1,1,c.p);H(28,21,6,c.r,c.d);if(Math.floor(t*4)%3==0){R(37,11,1,5,c.w);R(35,13,5,1,c.w)}spark(8,t)},
 rose(t){const sw=Math.sin(t*2)*1;const F=[[19,20,6],[29,14,6],[38,21,6],[24,30,5],[34,31,5]];
  F.forEach(([x,y])=>{for(let i=0;i<9;i++)R(x+(28-x)*i/9,y+4+(48-y)*i/9,1,1,c.l)});
  [[22,40],[34,40],[19,34]].forEach(([x,y])=>{R(x,y,3,2,c.l);R(x+1,y-1,2,1,c.l)});
  F.forEach(([x,y,r],i)=>{x+=sw*(i%2?1:-1);D(x,y,r,c.d);D(x,y,r-1,c.r);D(x,y,2,c.d);R(x-1,y-3,2,1,c.p);R(x+1,y+1,2,1,c.p);R(x-3,y,1,2,c.p)});
  for(let y=34;y<54;y++){const w=Math.round((54-y)*.6)+(y<38?(38-y)*1.2:0);R(28-14+(y-34)*.55,y,Math.max(2,28-(y-34)*1.1),1,y%4<2?c.w:c.p)}
  R(25,44,6,3,c.r);H(28,45,3,c.r,c.d);spark(6,t)},
 letter(t){const p=opened;const f=Math.floor(p*10)/10;
  if(p>0){R(14,22-f*12,28,24,c.w);for(let i=0;i<4;i++)R(17,26-f*12+i*4,22-(i==3?8:0),1,c.b);H(28,24-f*12+16,2.5,c.r,c.d)}
  R(10,26,36,22,c.p);R(10,26,36,22,c.p);for(let i=0;i<18;i++){R(10+i,26+Math.floor(i*.8),2,1,c.r);R(45-i,26+Math.floor(i*.8),2,1,c.r)}
  R(10,46,36,2,c.d);
  if(p<.5){for(let i=0;i<18;i++){const h=Math.floor(i*.8);R(10+i*1,26,2,h+8-Math.floor(i*.4)+(i>9?0:0),c.r)}H(28,35,3.4,c.w,c.p)}
  else{for(let i=0;i<18;i++){R(10+i,26-Math.floor(i*.5),1,1,c.d);R(46-i,26-Math.floor(i*.5),1,1,c.d)}}
  if(p==0)spark(8,t)},
 cake(t){R(8,40,40,9,c.r);R(8,40,40,2,c.p);R(14,30,28,10,c.w);R(14,38,28,2,c.p);R(20,21,16,9,c.r);
  for(let x=14;x<42;x+=4)R(x,30,2,2+(x%8?2:1),c.p);for(let x=20;x<36;x+=4)R(x,21,2,2+(x%8?1:2),c.w);
  H(28,19,2.6,c.r,c.d);[23,28,33].forEach((x,i)=>{R(x,12,2,7,i==1?c.r:c.w);const fl=Math.floor(t*6+i)%2;R(x,9-fl,2,3,c.p);R(x,10,2,1,c.w)});
  [10,44].forEach(x=>H(x,36-Math.sin(t*3+x)*1.5,2.4,c.p,c.r));spark(10,t)},
 tree(t){[[10,16],[16,24],[22,32]].forEach(([y,w],i)=>{for(let k=0;k<w;k++)R(28-Math.round((k*.9)+4+i*2)+0,y+k*.9+4,Math.round(((k*.9)+4+i*2)*2),1,k%7==0?'#2d7452':c.l)});
  R(26,42,4,5,c.d);R(25,6,6,1,c.w);R(27,4,2,5,c.w);R(26,5,4,3,c.w);
  const L=[[28,14],[23,22],[33,24],[20,32],[29,31],[37,34],[16,40],[28,39],[40,41]];
  L.forEach(([x,y],i)=>{R(x,y,2,2,(Math.floor(t*3+i)%2)?c.w:(i%2?c.r:c.p))});
  R(8,44,10,7,c.r);R(12,44,2,7,c.w);R(38,46,10,5,c.w);R(42,46,2,5,c.r);R(21,48,8,3,c.p);
  for(let i=0;i<16;i++){R((i*17+Math.floor(t*4))%56,(i*13+Math.floor(t*10+i*5))%56,1,1,c.w)}}
};
Object.assign(DRAW,{
 bear(t){const B='#b97a57',L='#e8bf9a',K='#3a1a12',bl=Math.floor(t*1.6)%9==0;
  D(19,15,5,B);D(37,15,5,B);D(19,15,2,L);D(37,15,2,L);D(28,24,11,B);E(28,29,6,5,L);R(20,27,3,2,c.p);R(35,27,3,2,c.p);
  if(bl){R(23,23,3,1,K);R(31,23,3,1,K)}else{R(23,22,3,3,K);R(31,22,3,3,K)}R(26,27,4,2,K);R(27,30,2,1,K);
  D(28,43,11,B);E(28,45,7,7,L);D(17,41,3,B);D(39,41,3,B);H(28,43,5+(Math.floor(t*3)%2),c.r,c.d);spark(8,t)},
 kiss(t){const L=['......#####........#####......','...##########....##########...','.#############..#############.','##############################','.DDDDDDDDDDDDDDDDDDDDDDDDDDDD.','.############################.','.##pppppp####################.','.############################.','..##########################..','...########################...','.....####################.....','.......dddddddddddddddd.......'],M={'#':c.r,D:c.d,p:c.p,d:c.d},by=Math.round(Math.sin(t*4)*1),sq=Math.floor(t*2.2)%4==0;
  L.forEach((row,y)=>{for(let x=0;x<30;x++){const ch=row[x];if(ch!=='.')R(13+x,25+y+by+(sq&&y>3?-1:0),1,1,M[ch])}});
  for(let i=0;i<3;i++){const y=22-((t*6+i*8)%28);H(14+i*14+Math.sin(t*2+i)*3,y,2.6,i%2?c.p:c.r,c.d)}
  if(Math.floor(t*3)%2){R(10,22,1,3,c.p);R(9,23,3,1,c.p);R(46,38,1,3,c.p);R(45,39,3,1,c.p)}},
 cat(t){const G='#8e95a6',L='#d9dde6',K='#2b2b33',ear=(x0,dir)=>{for(let y=0;y<9;y++){const w=2+Math.floor(y*.7);R(dir>0?x0:x0-w+1,9+y,w,1,G)}};
  for(let i=0;i<16;i++)R(38+i*.7,48-i*.9+Math.sin(t*3+i*.35)*2,3,3,G);
  E(28,42,11,10,G);E(28,44,6,7,L);D(28,22,10,G);ear(19,1);ear(37,-1);R(21,12,2,3,c.p);R(34,12,2,3,c.p);
  if(Math.floor(t*1.3)%8==0){R(23,21,3,1,K);R(31,21,3,1,K)}else{R(24,20,2,3,K);R(32,20,2,3,K)}
  R(27,25,3,2,c.p);R(26,27,1,1,K);R(30,27,1,1,K);R(27,28,3,1,K);R(14,24,6,1,L);R(37,24,6,1,L);R(14,27,6,1,L);R(37,27,6,1,L);
  H(28,44,4+(Math.floor(t*3)%2)*.6,c.r,c.d);spark(6,t)},
 tulips(t){const sw=Math.sin(t*1.5);E(22,46,3,9,c.l);E(34,46,3,9,c.l);E(28,50,2,6,c.l);
  [[16,26,c.r,c.p],[28,18,c.p,c.r],[40,26,c.r,c.p]].forEach(([x,y,col,hi],i)=>{const o=Math.round(sw*(i-1)*1.4);
   for(let k=y+6;k<54;k++)R(x+Math.round(o*(54-k)/(54-y)),k,2,1,c.l);
   E(x+o-2,y,3,6,col);E(x+o+2,y,3,6,col);E(x+o,y-1,3,7,col);R(x+o-1,y-4,1,4,hi)});
  R(23,50,10,3,c.r);H(28,51,2.6,c.p,c.d);spark(8,t)},
 stars(t){for(let i=0;i<24;i++){const x=(i*19+5)%54+1,y=(i*29+3)%54+1;if(Math.floor(t*2.5+i)%3)R(x,y,1,1,i%2?c.p:c.r)}
  const P=[];for(let i=0;i<14;i++){const a=i/14*Math.PI*2;P.push([28+16*Math.pow(Math.sin(a),3)*1.5,27-(13*Math.cos(a)-5*Math.cos(2*a)-2*Math.cos(3*a)-Math.cos(4*a))*1.5])}
  P.forEach((p,i)=>{const q=P[(i+1)%14];for(let s=0;s<=10;s++)R(p[0]+(q[0]-p[0])*s/10,p[1]+(q[1]-p[1])*s/10,1,1,c.p)});
  P.forEach((p,i)=>{const on=Math.floor(t*3+i)%3!=0;R(p[0]-1,p[1]-1,3,3,on?c.r:c.d);R(p[0],p[1],1,1,c.w)})},
 valentine(t){const S='#7a5a4a',o=Math.sin(t*2.5)*1.5;
  for(let i=-2;i<=50;i++)R(6+i*.82+o,50-i*.82-o,2,2,S);
  H(28,29,14+(Math.floor(t*4)%3==0?1:0),c.r,c.d);
  for(let i=14;i<=36;i++)R(6+i*.82+o,50-i*.82-o,2,2,S);
  D(48+o,8-o,3,'#555');R(3+o,47-o,4,3,c.p);R(5+o,50-o,4,3,c.p);R(8+o,53-o,3,2,c.p);spark(8,t)}
});

const arts = new Set();
let timer = 0, tick = 0;
const io = 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((e) => { const a = e.target.__art; if (a) a.visible = e.isIntersecting; })) : null;
function loop() {
  tick += 0.09;
  for (const a of arts) {
    if (!a.cv.isConnected) { arts.delete(a); io && io.unobserve(a.cv); continue; }
    if (a.visible && !a.still) a.draw();
  }
  if (!arts.size) { clearInterval(timer); timer = 0; }
}
// Создаёт анимированную иллюстрацию на холсте. opts: {dark, still}
export function mountArt(cv, key, opts = {}) {
  cv.width = 56; cv.height = 56;
  const a = {
    cv, key, ctx: cv.getContext('2d'), dark: !!opts.dark, still: !!opts.still, visible: !io, opened: 0, burst: 0,
    draw() {
      if (this.key === 'letter' && this.opened > 0 && this.opened < 1) this.opened = Math.min(1, this.opened + 0.08);
      g = this.ctx; c = this.dark ? PAL_DARK : PAL_LIGHT; opened = this.opened;
      g.clearRect(0, 0, 56, 56);
      if (this.burst > 0) this.burst -= 0.1;
      g.save();
      if (this.burst > 0) { g.translate(28, 28); const z = 1 + this.burst * 0.12; g.scale(z, z); g.translate(-28, -28); }
      (DRAW[this.key] || DRAW.heart)(this.still ? 1.3 : tick);
      g.restore();
    },
  };
  cv.__art = a;
  if (a.still) { a.draw(); return a; }
  arts.add(a); io && io.observe(cv);
  a.draw();
  if (!timer) timer = setInterval(loop, 95);
  return a;
}
export const ART_KEYS = Object.keys(DRAW);
