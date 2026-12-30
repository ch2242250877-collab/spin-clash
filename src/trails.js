// Preview and combat use the same painter. Only the source of the path differs.
export const trails=[
  {name:'原厂流光',price:0,ink:'#ff693b',desc:'轻盈双线，随灯带颜色变化'},
  {name:'烈焰余烬',price:320,ink:'#ff5218',desc:'赤焰翻滚，火星向两侧迸射'},
  {name:'雷霆分岔',price:460,ink:'#4ecaff',desc:'冰蓝闪电沿轨迹分岔炸开'},
  {name:'寒月双刃',price:580,ink:'#35ffd0',desc:'双重弧刃掠过，碎晶飞散'},
  {name:'幻蝶星海',price:760,ink:'#fe75db',desc:'星尘交织，幻蝶振翅而起'},
  {name:'黯星奇点',price:920,ink:'#b275ff',desc:'暗核吞噬星光，紫焰缠绕'},
  {name:'金龙逆鳞',price:1180,ink:'#ffbf35',desc:'鎏金龙脊蜿蜒，鳞光流转'},
  {name:'离子航迹',price:680,ink:'#28e9ff',desc:'蓝白离子束撕开紫红辉光'},
  {name:'锈尘飞火',price:720,ink:'#ff863b',desc:'灼热铁屑穿过翻卷的锈尘'},
  {name:'铜炉蒸汽',price:860,ink:'#a4f1dd',desc:'青白蒸汽裹着炉火的金光'}
];
const tau=Math.PI*2,{sin,cos,abs,sqrt,pow}=Math;
const clip=x=>Math.min(1,Math.max(0,x)),mix=(x,y,t)=>x+(y-x)*t;
const frac=x=>x-Math.floor(x),hash=i=>frac(sin(19.463*i+34.357)*43510.117);
const sprites=new Map();
function halo(g,p,r,c,a) {
  if(r<.65||a<.005)return;
  let img=sprites.get(c);
  if(!img){
    img=document.createElement('canvas');img.width=img.height=96;
    const ctx=img.getContext('2d'),grad=ctx.createRadialGradient(48,48,0,48,48,48);
    for(const [u,k] of [[0,'ff'],[.14,'99'],[.35,'43'],[.65,'10'],[1,'00']])grad.addColorStop(u,c+k);
    ctx.fillStyle=grad;ctx.fillRect(0,0,96,96);sprites.set(c,img);
  }
  g.globalAlpha=clip(a);g.drawImage(img,p.x-r,p.y-r,2*r,2*r);
}
function polygon(g,points,c,a) {
  if(a<.005)return;
  g.globalAlpha=clip(a);g.fillStyle=c;g.beginPath();
  for(let i=0;i<points.length;i++){
    const p=points[i];
    if(i===0)g.moveTo(p.x,p.y);else g.lineTo(p.x,p.y);
  }
  g.closePath();g.fill();
}
function stroke(g,pts,w,c,a){
  if(a<.005)return;
  g.globalAlpha=clip(a);g.strokeStyle=c;g.lineWidth=Math.max(w,.36);
  g.beginPath();
  for(let i=0;i<pts.length;i++){
    if(i===0)g.moveTo(pts[i].x,pts[i].y);else g.lineTo(pts[i].x,pts[i].y);
  }
  g.stroke();
}
function star(g,p,r,c,a,s=.75){
  if(a<.01||r<.38)return;
  halo(g,p,r*2.3,c,a*.71);
  const {x,y}=p;
  g.save();g.globalAlpha=clip(a);g.translate(x,y);g.rotate(.23);
  g.scale(r,r*s);g.fillStyle=c;g.beginPath();g.moveTo(1,0);
  for(let i=0;i<4;i++){g.quadraticCurveTo(.07,.07,0,1);g.rotate(Math.PI/2)}
  g.fill();g.restore();
}
// Uniform distance, not frame index: detail stays stable even when a frame
// spans several metres of the track. Interpolate the local cutting plane.
function makeCurve(path,limit){
  let length=0,end=0;
  path[0].d=0;
  for(let i=1;i<path.length;i++){
    const a=path[end],b=path[i],dx=a.x-b.x,dy=a.y-b.y;
    const d=Math.hypot(dx,dy);
    if(d<.18)continue;
    const k=1/d,lx=dx*k,ly=dy*k;
    if(end&&lx*a.tx+ly*a.ty<-.22)break;
    if(!end){a.tx=lx;a.ty=ly}
    else {a.tx=.5*(a.tx+lx);a.ty=.5*(a.ty+ly)}
    b.tx=lx;b.ty=ly;length+=d;b.d=length;path[++end]=b;
    if(length>=limit)break;
  }
  if(end<1||length<1)return;
  length=Math.min(length,limit);
  const table=[];
  for(let i=0,j=1;i<=48;i++){
    const d=length*i/48;
    while(j<end&&d>path[j].d)j++;
    const a=path[j-1],b=path[j],v=clip((d-a.d)/(b.d-a.d));
    const tx=mix(a.tx,b.tx,v),ty=mix(a.ty,b.ty,v),s=1/Math.max(.05,Math.hypot(tx,ty));
    table.push({x:mix(a.x,b.x,v),y:mix(a.y,b.y,v),r:mix(a.r,b.r,v),tx:tx*s,ty:ty*s});
  }
  const at=(u,offset=0)=>{
    const z=48*clip(u),i=Math.min(z|0,47),a=table[i],b=table[i+1],v=z-i;
    const r=mix(a.r,b.r,v),tx=mix(a.tx,b.tx,v),ty=mix(a.ty,b.ty,v);
    // Keep the root inside the spinner even at a low camera angle.
    const neck=clip(u*length/(1.3*r));
    offset*=.31+.69*neck*(2-neck);
    return {x:mix(a.x,b.x,v)-ty*r*offset,y:mix(a.y,b.y,v)+tx*r*offset,r,tx,ty};
  };
  return {at,r:path[0].r,length};
}
function draw(g,id,path,t,opacity,preview=false){
  const p=makeCurve(path,path[0].r*(preview?11:9.4));
  if(!p)return;
  const {at,r,length}=p;
  const gain=opacity*clip((length/r-.48)/1.75);
  if(gain<.015)return;
  g.save();g.globalCompositeOperation='lighter';g.lineJoin='round';g.lineCap='round';
  const strip=(center,width,c,a,from=0,to=1,n=29)=>{
    const pts=new Array((n+1)*2);
    for(let i=0;i<=n;i++){
      const f=i/n,u=mix(from,to,f),v=center(u,f),w=width(u,f);
      pts[i]=at(u,v+w);pts[pts.length-i-1]=at(u,v-w);
    }
    polygon(g,pts,c,gain*a);
  };
  const glint=(u,v,w,c,a,s)=>star(g,at(u,v),w*r,c,gain*a,s);
  const glow=(u,v,w,c,a)=>halo(g,at(u,v),w*r,c,gain*a);
  const flakes=(n,col,width=1,scale=1,glitter=false)=>{
    for(let j=0;j<n;j++){
      const u=frac(t*(.61+hash(j+41)*.42)+j*.618);
      const a=Math.sin(u*Math.PI),sign=j%2?1:-1,v=(.24+hash(j)*.86+u*.54)*width*sign;
      const c=col[j%col.length],s=scale*(.016+.026*hash(j+67));
      const point=at(u,v);
      if(glitter&&j%3===0){glint(u,v,s*4,c,.96*a,1.25);continue}
      const h=s*(.67+hash(j+11)*1.2);
      polygon(g,[at(u-.2*h,v-h*.58),point,at(u-.16*h,v+h*.41),at(u-h*1.5,v-sign*.09)],c,a*gain);
      halo(g,point,r*h*3.3,c,a*gain*.57);
    }
  };
  const zero=()=>0,decay=u=>1-u;
  // Base glow leaves space for the silhouette stencil used in combat.
  const tint=trails[id].ink;
  const glyph={g,t,r,length,at,strip,glow,glint,flakes,gain,zero,decay,tint};
  paints[id](glyph);
  g.restore();
}
export function combatTrail(fx,id,path,t,p) {
  if(!trails[id]||!id||path.length<2||p.speed<1)return;
  const m=fx.cam.matrixWorld.elements,points=[];
  for(const q of path){
    if(t-q.t>.46+.16*p.rush+.06*p.boost)break;
    const [x,y]=fx.project(q.x,q.y,q.z);
    const r=abs(fx.project(q.x+.86*m[0],q.y+.86*m[1],q.z+.86*m[2])[0]-x);
    if(!isFinite(r)||r>p.radius*2.4||r<.4*p.radius)break;
    points.push({x,y,r});
  }
  if(points.length<2)return;
  draw(fx.g,id,points,t,(.53+.31*p.rush+.13*p.boost)*(.71+.29*p.rate));
}
export function previewTrail(g,id,t) {
  g.save();g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,900,530);
  const path=[];
  for(let i=0;i<=68;i++){
    const a=t*1.43+.11-i*.034;
    path.push({x:450+309*cos(a),y:265+128*sin(a)-31*cos(a),r:55+5*sin(a)});
  }
  const {x,y}=path[0],angle=Math.atan2(y-path[1].y,x-path[1].x);
  draw(g,trails[id]?id:0,path,t,1,true);
  g.restore();
  return {x,y,angle};
}
function standard({t,strip,glow}){
  for(const s of [-1,1]){
    const v=u=>s*(.7-.3*u-.36*u*u+sin(13*u-t*6)*.042);
    strip(v,u=>.17*(1-u),'#ff5c13',.32);
    strip(v,u=>.045*(1-u),'#ff823e',.86);
    strip(v,u=>.015*(1-u),'#fff3c8',.91);
    glow(.11,s*.62,.47,'#ff4517',.57);
  }
}
function fire({strip,t,glow,flakes}){
  const wave=u=>.095*sin(15*u-13*t)+.06*sin(24*u-21*t);
  strip(wave,u=>(1-u)*(.95+.15*sin(19*u-17*t)),'#ef1904',.57);
  for(const s of [-1,1]){
    for(let j=0;j<6;j++){
      const f=frac(j*.618+t*.93+(s+1)*.26),a=.02+f*.62,z=Math.min(1,a+.36+.12*hash(j+s));
      const plume=(u,v)=>wave(u)+s*((.38+.39*hash(j+8*s))*(1-u)+.28*sin(v*6+f*4)*v+.71*v);
      const w=(u,v)=>.32*sqrt(v)*(1-v)*(2.15-f);
      strip(plume,w,'#ff2e04',.71*sin(f*Math.PI),a,z,12);
      strip(plume,(u,v)=>w(u,v)*.39,'#ff9413',.9*sin(f*Math.PI),a,z,12);
    }
    const edge=u=>wave(u)+s*(.25+.14*sin(t*13-12*u+s))*(1-u);
    strip(edge,u=>.24*pow(1-u,1.6),'#ff6d09',.98);
    strip(edge,u=>.09*pow(1-u,2),'#ffeb63',.91);
    glow(.18,s*.5,.88,'#ff6200',.83);
  }
  strip(wave,u=>.47*(1-u)**2,'#ff6005',.83);
  strip(wave,u=>.18*(1-u)**3,'#ffe388',.92);
  for(let j=0;j<12;j++){
    const f=frac(t*.94+j*.383),off=sin(j*5.52)*sqrt(f)*.75;
    glow(f,off,.27+.35*(1-f),'#ff4108',.78*(1-f));
  }
  flakes(47,['#ffaa26','#ff5112','#fff6a4'],1.06,1.08);
}
function lightning({g,strip,t,r,gain,glow,glint,at}){
  const clock=Math.floor(t*16);
  const bolt=(pts,w,k)=>{
    stroke(g,pts,6.8*w,'#2959ff',gain*.23*k);
    stroke(g,pts,2.7*w,'#189bff',gain*.65*k);
    stroke(g,pts,w,'#edffff',gain*.97*k);
  };
  for(let j=0;j<3;j++){
    const s=j-1,a=clock*97+39*j,pts=[],offset=[];
    const curve=u=>.61*s*(1-u)+.24*sin(16*u-t*12+j*3);
    strip(curve,u=>.27*(1-u),'#2d56ff',.25);
    const n=28,reach=j===1?1:.67+.29*hash(a);
    for(let i=0;i<=n;i++){
      const u=i/n*reach;
      const v=curve(u)+.45*(hash(a+i)-.5)+.22*(hash(a+Math.floor(i/4))-.5);
      offset.push(v);pts.push(at(u,v));
    }
    const w=Math.max(.83,r*(j===1?.044:.023));
    bolt(pts.slice(0,17),w,.94);
    bolt(pts.slice(16,23),w*.78,.73);
    bolt(pts.slice(22),w*.41,.54);
    for(let k=0;k<4;k++){
      const index=4+Math.floor(16*hash(a+13*k)),u=index/n*reach;
      const z=s||(k%2?1:-1),v=offset[index],pts2=[pts[index]];
      for(let i=1;i<8;i++){
        const f=i/7;
        pts2.push(at(u+f*.22+(hash(a+k*11+i)-.5)*.068,
          v+z*(.44+.45*hash(a+k))*f+.31*(hash(a-k*71-i)-.5)));
      }
      bolt(pts2,w*(s?.49:.65),.65);
      if(k%2===1)glint(u,v,.23,'#b1fbff',.81);
    }
    glow(.18,s*.57,.95,'#00adff',.79);
  }
}
function blades({strip,t,glow,flakes,gain,g,at,glint}){
  for(const s of [-1,1]){
    const center=u=>s*(.86-.18*u-.63*u*u+.025*sin(t*4-u*5));
    const bladeWidth=u=>.25*pow(1-u,.76);
    strip(center,u=>bladeWidth(u)*1.95,'#00bba5',.16);
    strip(center,bladeWidth,'#019d76',.68);
    strip(u=>center(u)-.103*s*(1-u),u=>bladeWidth(u)*.51,'#02f6c8',.72);
    strip(u=>center(u)+.195*s*(1-u),u=>.034*(1-u),'#faffff',.97);
    strip(u=>center(u)-.235*s*(1-u),u=>.018*(1-u),'#c2ffff',.84);
    strip(u=>center(u)+s*(.3-.11*u),u=>.019*(1-u),'#07edfe',.89,.07,.83);
    for(let i=0;i<6;i++){
      const f=frac(t*1.36+i/6),u=.13+f*.79,sg=s*(1-f*.4);
      const a=at(u,center(u)),b=at(u+.025,center(u)+.12*sg);
      const c=at(u+.183,center(u+.06)+.44*sg),d=at(u+.087,center(u+.04)+.1*sg);
      polygon(g,[a,b,c,d],'#fffdf4',.83*gain*(1-f));
      polygon(g,[b,c,at(u+.13,center(u)+.47*sg)],'#1cefe8',.67*gain*(1-f));
    }
    for(let i=0;i<3;i++){
      const f=frac(t*.94+i/3),u=.13+f*.85;
      glint(u,center(u),.24*(1-f),'#d4ffff',1);
      glow(u,center(u),.46,'#07d8ff',.69*(1-f));
    }
  }
  strip(()=>0,u=>.022*(1-u),'#dafff1',.62);
  flakes(23,['#cdfffe','#3affc9','#80f6ff'],1.06,1.2);
}
function butterflies({g,t,strip,at,r,gain,glow,flakes,glint}){
  const spiral=u=>sin(u*13-t*6.3)*(.63-.39*u);
  for(const s of [-1,1]){
    const color=s>0?'#ff45ce':'#5eefff';
    const ray=u=>s*spiral(u);
    strip(ray,u=>.36*(1-u),color,.18);
    strip(ray,u=>.092*(1-u),color,.62);
    strip(ray,u=>.022*(1-u),'#ffe6ff',.87);
    strip(u=>s*(spiral(u)+.3*cos(u*11-t*6)),u=>.017*(1-u),color,.74);
    glow(.19,s*.38,.73,color,.63);
  }
  // Wings open about a shared body with alternating upper/lower phases.
  for(let i=0;i<8;i++){
    const f=frac(t*.63+i*.618),s=i%2?1:-1;
    const u=.078+f*.9,v=s*(.21+sin(f*3.17)*(.26+.92*hash(i+6)))+.31*sin(i+f*8);
    const p=at(u,v),c=i%3?'#ff61be':'#65e7ff',wing=i%3?'#ffc4f7':'#f5feff';
    const phase=.35+.65*abs(sin(13.7*t+i*1.04));
    const size=r*(.2+.27*hash(i+11))*(.6+.4*phase);
    const alpha=pow(clip(sin(f*Math.PI)),.6)*gain;
    halo(g,p,size*2.55,c,alpha*.86);
    g.save();g.translate(p.x,p.y);g.rotate(Math.atan2(p.ty,p.tx)+s*.52+.31*sin(f*12));
    g.scale(size,size*phase);
    for(let j=0;j<2;j++){
      g.scale(1,-1);
      g.globalAlpha=.85*alpha;g.fillStyle=c;
      g.beginPath();g.moveTo(0,.03);
      g.bezierCurveTo(.04,.32,.57,1.09,1.04,1.04);
      g.bezierCurveTo(.92,.44,.68,.12,0,.03);g.fill();
      g.fillStyle=wing;g.beginPath();g.moveTo(0,.05);
      g.bezierCurveTo(.19,.14,.78,.43,.94,.95);
      g.quadraticCurveTo(.72,.65,.36,.59);g.closePath();g.fill();
      g.globalAlpha=.81*alpha;g.beginPath();g.moveTo(-.03,.05);
      g.bezierCurveTo(.08,.56,-.33,1,-.57,.53);
      g.quadraticCurveTo(-.54,.23,-.03,.05);g.fill();
    }
    stroke(g,[{x:-.43,y:0},{x:.47,y:0}],.089,'#fcf1ff',alpha);
    g.restore();
    glint(u,v,.135,'#fff3ff',alpha);
  }
  flakes(58,['#ffe4f8','#f773ff','#80faff','#ff55b0'],1.14,1.08,true);
}
function eclipse({g,t,r,strip,glow,at,gain,glint,flakes,length}){
  const vortex=u=>.083*sin(12*u-t*9);
  g.globalCompositeOperation='source-over';
  strip(vortex,u=>.58*pow(1-u,.7),'#09021c',.91);
  g.globalCompositeOperation='lighter';
  for(const s of [-1,1]){
    const fg=(u)=>s*(.63+.063*sin(27*u-t*12))*(1-u);
    strip(fg,u=>.44*(1-u),'#741cff',.43);
    strip(fg,u=>.075*(1-u),'#be49ff',.95);
    strip(fg,u=>.023*(1-u),'#f3ceff',.94);
    for(let i=0;i<5;i++){
      const f=frac(t*.84+.2*i+s*.19),a=.61*f+.045;
      const w=(u,v)=>fg(u)+s*sqrt(v)*(.82+.21*sin(v*7+i*4+3*s));
      strip(w,(u,v)=>.168*sqrt(v)*(1-v)*2.35,'#8b24ff',.84*sin(f*Math.PI),a,a+.29,12);
      strip(w,(u,v)=>.032*(1-v),'#d676ff',.79*sin(f*Math.PI),a,a+.29,12);
    }
    glow(.17,s*.43,1,'#a119ff',.69);
  }
  // Inclined accretion disc with a dark centre and a bright foreground lip.
  const u=.33+.037*sin(t*5),p=at(u,vortex(u)),s=r*.52*clip(length/(r*5.6));
  g.save();g.translate(p.x,p.y);g.rotate(Math.atan2(p.ty,p.tx)-.36+.17*sin(t*5));
  g.scale(s,s);
  const arc=(a,b,x,y,c,w,opacity)=>{
    g.lineWidth=w;g.globalAlpha=gain*opacity;g.strokeStyle=c;
    g.beginPath();g.ellipse(0,0,x,y,0,a,b);g.stroke();
  };
  for(let j=0;j<6;j++)arc(0,tau,2.06+.32*j,.48+.08*j,'#8138ff',.16,.41-.047*j);
  g.globalCompositeOperation='source-over';
  g.fillStyle='#050011';g.globalAlpha=clip(1.22*gain);g.beginPath();g.arc(0,0,.98,0,tau);g.fill();
  g.globalCompositeOperation='lighter';
  arc(0,tau,1,1,'#8239ff',.25,.9);
  arc(0,tau,1,1,'#fee2ff',.063,1);
  for(let j=0;j<5;j++){
    const a=2.4*j-t*7,b=a+.77;
    arc(a,b,1.2,1.07,'#ff6bff',.11,.61);
  }
  arc(0,Math.PI,2.35,.47,'#c76fff',.22,.65);
  arc(0,Math.PI,2.45,.53,'#ffdbff',.048,.89);
  g.restore();
  glint(u,.48,.28,'#fee5ff',.91);
  flakes(32,['#c28aff','#ff9afb','#f5dcff'],1.11,.91,true);
}
function dragon({g,t,strip,at,gain,glow,glint,flakes,length,r}){
  const spine=u=>.29*sin(11*u-5.6*t)*(.68+.49*u);
  const size=u=>.53*pow(1-u,.72);
  strip(spine,u=>size(u)*1.76,'#ff7e06',.21);
  g.globalCompositeOperation='source-over';
  strip(spine,size,'#813611',gain*.9);
  g.globalCompositeOperation='lighter';
  const n=Math.max(4,Math.min(14,Math.round(length/r*1.22)));
  for(const sign of [-1,1]){
    const line=u=>spine(u)+sign*size(u);
    strip(line,u=>size(u)*.24,'#ff8508',.63);
    strip(line,u=>size(u)*.066,'#fff5ad',.86);
    const whisker=u=>spine(u)+sign*(size(u)+.21+sin(15*u-t*6.35)*.22);
    strip(whisker,u=>.038*(1-u),'#ffcc50',.79);
    strip(u=>whisker(u)+sign*.077,u=>.012*(1-u),'#fffade',.97);
  }
  const point=(u,h)=>at(u,spine(u)+h*size(clip(u)));
  // Each segment has an amber back, two faceted scales, an edge highlight
  // and tapered horns. The whole chain follows the turns of the actual path.
  for(let j=n-1;j>=0;j--){
    const f=(j+frac(t*3.53))/n,u=.055+.87*f,d=.98/n;
    const gleam=clip(.58+.42*cos(26*u-t*8.8)),a=gain*(1-f*.39);
    for(const s of [-1,1]){
      const root=point(u,0),edge=point(u-.33*d,.72*s),tail=point(u+.59*d,.92*s);
      const end=point(u+.78*d,.06*s),horn=point(u+.7*d,1.79*s);
      g.globalCompositeOperation='source-over';
      polygon(g,[root,edge,tail,end],s>0?'#b65509':'#de8a1a',.97*a);
      g.globalCompositeOperation='lighter';
      polygon(g,[root,edge,end],'#ffc632',(.28+.27*gleam)*a);
      polygon(g,[edge,horn,tail],'#f9a514',.79*a);
      polygon(g,[edge,horn,point(u+.31*d,1.23*s)],'#fffcd7',.85*a);
      stroke(g,[tail,edge,root],.027*r*(1-.51*f),'#fff59c',.89*a);
    }
    if(j%3===1)glint(u,spine(u),.33,'#fffac2',.96*gleam);
  }
  strip(spine,u=>.094*size(u),'#ffd042',.82);
  strip(spine,u=>.034*size(u),'#fff8be',.92);
  glow(.116,spine(.116),.93,'#ffa916',.67);
  flakes(37,['#f9b430','#ffeb94','#ff7608'],1.03,1.08,true);
}
// Cache small, lit noise textures. Scatter and rotate them along the projected
// wake rather than recomputing a separate noise field for every frame.
const fogCache=[];
function mistTexture(kind){
  if(fogCache[kind])return fogCache[kind];
  const c=document.createElement('canvas'),n=88;
  c.width=c.height=n;
  const ctx=c.getContext('2d'),im=ctx.createImageData(n,n);
  const samples=Float32Array.from({length:4096},(_,i)=>hash(i+580*kind)-.5);
  const smooth=k=>k*k*(3-2*k);
  const noise=(x,y)=>{
    const j=(x|0)+64*(y|0),a=smooth(frac(x)),b=smooth(frac(y));
    return mix(mix(samples[j],samples[j+1],a),mix(samples[j+64],samples[j+65],a),b);
  };
  const field=new Float32Array(n*n);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const u=x/n,v=y/n,d=(2*u-1)**2+(2*v-1)**2;
    const density=.55-d+noise(u*5,v*5)*.7+noise(u*13,v*13)*.39+
      noise(u*28,v*28)*.2+noise(u*56,v*56)*.13;
    field[x+n*y]=clip(density*1.8)*smooth(clip(2-2*d));
  }
  const [low,high]=[
    [[0,41,133],[77,245,255]], [[52,33,27],[222,159,99]], [[58,109,123],[247,255,252]]
  ][kind];
  for(let j=n;j<n*(n-1);j++){
    const k=field[j],light=clip(.32+.27*k+1.44*(k-field[j-n+1]));
    for(let b=0;b<3;b++)im.data[j*4+b]=mix(low[b],high[b],light);
    im.data[j*4+3]=255*k;
  }
  ctx.putImageData(im,0,0);fogCache[kind]=c;
  return c;
}
function mist(g,img,p,w,h,angle,a){
  if(a<.01)return;
  g.save();g.translate(p.x,p.y);g.rotate(angle);
  g.globalAlpha=clip(a);g.drawImage(img,-p.r*w,-p.r*h,2*p.r*w,2*p.r*h);
  g.restore();
}
function ions({g,t,r,at,strip,glow,gain}){
  const gas=mistTexture(0);
  const core=u=>.08*sin(8*u-5*t)*u;
  for(let j=0;j<17;j++){
    const u=frac(t*1.5+j/17),p=at(u,core(u)+.29*sin(9*j+t*5)*u);
    mist(g,gas,p,1.68,.83+.62*u,Math.atan2(p.ty,p.tx),gain*.19*(1-u));
  }
  for(const side of [-1,1]){
    const edge=u=>core(u)+side*(.44+.17*u+.19*u*sin(12*u-7*t+side));
    const color=side===1?'#fe1689':'#2929ff';
    strip(edge,u=>.23*(1-u),color,.23);
    strip(edge,u=>.036*(1-u),color,.97);
    glow(.16,edge(.16),1.14,color,.8);
    for(let j=0;j<13;j++){
      const f=frac(j*.716+t*(.95+hash(j)*.86)),u=.025+.83*f;
      const v=side*(.12+hash(8*j+side)*.81)*(.58+u*.53);
      const line=k=>core(k)+v+.063*sin(13*k-j+t*3.1);
      strip(line,(_,z)=>.013*(1-z),j%3===0?color:'#5efcff',.84*sin(f*Math.PI),
        u,Math.min(1,u+.045+.19*hash(j+2)),7);
    }
  }
  // Bright pressure peaks sit in the narrow accelerating jet.
  strip(core,u=>.35*(1-u),'#0055ff',.44);
  strip(core,u=>.14*(1-u)*(1+.22*sin(68*u-29*t)),'#00caff',.8);
  strip(core,u=>.057*(1-u),'#ceffff',.96);
  for(let i=0;i<7;i++){
    const u=.088+i*.085+.007*sin(t*11+i);
    glow(u,core(u),.62-.052*i,'#12dfff',.92-.12*i);
  }
  for(let j=0;j<32;j++){
    const u=frac(t*(1.7+hash(j))+.618*j),s=j%2?1:-1;
    const v=s*(.26+.54*hash(j)+.56*u),p=at(u,v);
    stroke(g,[p,at(u+.012+.023*hash(j+1),v+s*.022)],r*.016,
      s>0?'#ff65ae':'#acfaff',gain*.88*sin(Math.PI*u));
  }
}
function rust({g,t,r,at,strip,glow,gain}){
  const dust=mistTexture(1);
  g.globalCompositeOperation='source-over';
  for(let j=0;j<42;j++){
    const u=frac(j/42+1.17*t),s=j%2?1:-1;
    const v=s*((.29+.81*u)*hash(j)+.24*u*sin(13*u+t*3));
    const p=at(u,v),w=(.45+.5*hash(j+4))*(.76+.94*u);
    mist(g,dust,p,1.45*w,w,t*s*2+4*j,gain*.71*pow(1-u,1.17));
  }
  g.globalCompositeOperation='lighter';
  glow(.2,0,1.53,'#ff5612',.81);
  for(const s of [-1,1]){
    const flow=u=>s*(.46+.18*sin(u*21-t*13)*u+.36*u);
    strip(flow,(u,f)=>.14*(1-f)**2,'#ff3705',.51,0,.62);
    strip(flow,(u,f)=>.035*(1-f)**2,'#ffca4f',.84,0,.43);
  }
  // Fast incandescent chips fan out faster than the heavier, tumbling grit.
  for(let j=0;j<98;j++){
    const s=j%2?1:-1,hot=j%3!==1;
    const u=frac(.618*j+t*(.78+.79*hash(j+4)+(hot?.42:0)));
    const spread=s*(.05+hash(j+1)*1.82),v=.22*s+spread*u;
    const p=at(u,v),k=gain*clip(u*12)*clip(1.44-1.52*u);
    if(hot){
      const d=(.024+.115*hash(j+54))*(1-.59*u);
      const q=at(u+d,v+spread*d),col=j%3?'#ffaa26':'#fe4a0c';
      stroke(g,[p,q],.051*r,col,k*.82);
      stroke(g,[p,at(u+.54*d,v+.54*spread*d)],.021*r,'#ffefb3',k);
      halo(g,p,.23*r,col,.94*k);
    }else{
      const rad=r*(.018+.047*hash(j+55)),tilt=18*t+3*j;
      const x=rad*cos(tilt),y=rad*sin(tilt);
      const a={x:p.x+x,y:p.y+y},b={x:p.x-x,y:p.y-y};
      const c={x:p.x-.5*y,y:p.y+.5*x};
      g.globalCompositeOperation='source-over';
      polygon(g,[a,c,b,{x:p.x+.51*x+.43*y,y:p.y+.51*y-.43*x}],'#37231f',.95*k);
      g.globalCompositeOperation='lighter';
      stroke(g,[a,c],r*.021,'#ffda8b',k*(.62+.36*sin(tilt)));
    }
  }
}
function copper({g,t,at,strip,glow,gain}){
  const steam=mistTexture(2);
  // Paired exhausts expand in intermittent pressure pulses. Cooler vapour
  // drifts up in screen space as it leaves the warm core.
  g.globalCompositeOperation='source-over';
  for(let j=0;j<48;j++){
    const s=j%2?1:-1,u=frac(j/48+1.1*t);
    const pulse=.5+.5*cos(24*u-20*t+s);
    const v=s*(.35+.82*u+.16*sin(4*j+2*t)+.2*pulse);
    const p=at(u,v),w=(.33+.79*u+.36*pulse)*(.72+.47*hash(j+41));
    p.y-=u*u*p.r*.64;
    mist(g,steam,p,1.33*w,w,.94*j+s*t*2.74,gain*(.74+.25*pulse)*(1-u));
  }
  g.globalCompositeOperation='lighter';
  for(const s of [-1,1]){
    const nozzle=u=>s*(.44+.42*u+.11*sin(24*u-20*t+s));
    strip(nozzle,(u,f)=>.24*(1-f)*(1-f),'#71fff0',.49,0,.6);
    strip(nozzle,(u,f)=>.036*(1-f),'#d5fffa',.88,0,.36);
    glow(.18,nozzle(.18),.65,'#96fff5',.65);
    glow(.31,nozzle(.31),1.12,'#14bfa9',.58);
    const ember=u=>s*(.23+.08*sin(19*u-t*12))*(1-u);
    strip(ember,u=>.19*(1-u)**2,'#ff6810',.6);
    strip(ember,u=>.045*(1-u)**2,'#ffdf6c',.86);
  }
  for(let j=0;j<7;j++){
    const u=frac(j/7+t*1.14);
    glow(u,0,.96,'#ffb030',.82*(1-u)**2);
  }
  for(let j=0;j<35;j++){
    const u=frac(.618*j+t*(1.05+.74*hash(9*j)));
    const v=(hash(j+76)-.5)*(.67+.86*u),p=at(u,v);
    const q=at(u+.015+.041*hash(j+1),v*1.05);
    stroke(g,[p,q],p.r*.021,j%3?'#ffe49b':'#ffa927',gain*(1-u));
    halo(g,p,p.r*.18,'#ffac24',.73*gain*(1-u));
  }
}
const paints=[standard,fire,lightning,blades,butterflies,eclipse,dragon,ions,rust,copper];
