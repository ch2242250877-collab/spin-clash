// The 20-unit combat surface is unwrapped at a hundred drafting units per
// world unit. Lighting, metallic edge wear and moving elements are in 3D.
import * as T from 'three';
import {SKY, VOLCANO, STORM} from './airfield.js';
import {surface} from './airmetal.js';
import {paintExtra} from './course-art.js';
const turn=2*Math.PI;

function brush(context){
  const c=context;
  function arc(r,col,w=1,a=0,b=turn,x=0,y=0){
    c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.arc(x,y,r,a,b);c.stroke();
  }
  function poly(points,col){
    c.fillStyle=col;c.beginPath();for(const p of points)c.lineTo(...p);c.closePath();c.fill();
  }
  function box(x,y,w,h,col){c.fillStyle=col;c.fillRect(x,y,w,h)}
  function round(n,callback,offset=0){
    c.save();c.rotate(offset);
    for(let i=0;i<n;i++){callback(i,turn/n);c.rotate(turn/n)}
    c.restore();
  }
  function gradient(rows,r=1000){
    const g=c.createRadialGradient(0,0,0,0,0,r);
    for(const [at,col] of rows)g.addColorStop(at,col);
    box(-r,-r,2*r,2*r,g);
  }
  function mark(words,y,col,size){
    c.font='italic 900 '+size+'px Arial';c.textAlign='center';c.fillStyle=col;c.fillText(words,0,y);
  }
  return {arc,poly,box,round,gradient,mark,c};
}
function sky(p){
  const {arc,poly,box,round,gradient,mark}=p,navy='#101c2a',ice='#dbf8ff',cyan='#10ebff',flame='#ffa747';
  gradient([[0,'#1b3546'],[.24,'#354957'],[.38,'#577082'],[.58,'#40586a'],[.72,'#233844'],[.82,'#071723'],[.94,'#254356'],[1,'#162332']]);
  const zone=SKY.approach*100;
  arc(878,'#061222c2',195);
  for(const r of [221,243,570,654,zone,zone+8,753,976]){
    arc(r,'#07121fba',r===zone?9:3.4);arc(r+3,'#a7d5e089',1.7);
  }
  arc(zone,cyan,3);
  round(24,(i,a)=>{
    arc(525,i%2?'#bbd8fc0e':'#030e1c10',251,.003,a-.003);
    box(-2,405,4,248,'#020c1b88');
    box(2,405,1,248,'#ffffff72');
    for(const x of [-13,13])for(const y of [414,557]){
      arc(4,'#071422',6,0,turn,x,y);arc(3,'#abcae2',2,.95,3.71,x,y);
    }
    for(let j=0;j<5;j++)arc(698,'#03111cbd',12,.023+j*.015,.031+j*.015);
    arc(698,i%3===0?cyan:'#a4c5d887',4,.12,a-.01);
  });
  round(12,(i,a)=>{
    const major=i%3===0;
    box(-1,246,2,160,'#020a1488');
    box(1,246,2,160,'#ffffff49');
    arc(498,'#bccfdc4b',2,.018,a-.018);
    arc(651,major?ice:'#ccecff76',7,.02,a-.02);
    arc(800,major?cyan:ice,8,.016,a-.016);
    arc(902,major?'#407691':'#162e41',58,.016,a-.016);
    arc(951,'#4edbfc',5,.018,a-.018);
    arc(888,major?ice:cyan,12,.026,a-.027);
    for(let k=0;k<6;k++){
      arc(742,major?flame:'#bcd8e1',17,.049+.017*k,.058+.017*k);
    }
    for(let k=0;k<3;k++){
      const y=681-k*36;
      poly([[-64,y-23],[0,y],[64,y-23],[23,y-23],[0,y-13],[-23,y-23]],major?cyan:'#b4cede99');
    }
  },turn/24);
  round(216,i=>box(-1.2,758,2.4,i%6?9:19,ice));
  round(4,()=>{
    arc(280,navy,10,.07,.47);arc(282,navy,3,.5,1.28);
    arc(292,cyan,4,.07,.47);
    mark('A E R O    /    0 1',-532,ice,24);
    arc(405,'#ffffff94',2,.15,1.42);
    for(let i=-2;i<=2;i++)box(i*7-1,378,2,i===0?35:18,'#b4edeab0');
  });
  // A polished avionics cover with an inset flight badge.
  arc(105,navy,208);arc(207,cyan,11);arc(191,'#9dd9ef',3);
  arc(168,'#6bbace6b',1.8);
  round(3,()=>arc(187,ice,6,.08,.59));
  poly([[0,-134],[100,69],[0,16],[-100,69]],ice);
  poly([[-79,81],[0,36],[77,81],[0,65]],cyan);
  poly([[0,-75],[26,9],[0,-1],[-26,9]],flame);
  mark('S K Y',125,ice,28);
}
// A single continuous metal playing surface. The four ramps or the two
// pressure zones carry the only strong lines inside the guard.
function satin(p,rnd,bronze){
  const {arc,gradient,round}=p;
  gradient(bronze?[[0,'#283537'],[.4,'#364142'],[.67,'#283638'],[1,'#1d282c']]:
    [[0,'#414144'],[.38,'#393737'],[.77,'#29292d'],[1,'#211f22']]);
  for(let i=0;i<2350;i++){
    let a=rnd()*turn;
    arc(965*Math.sqrt(rnd()),rnd()>.5?'#fce1b410':'#0c0a080d',.6+rnd(),a,a+.5*rnd());
  }
  arc(925,'#0d111780',24);arc(945,bronze?'#907454':'#a16143',4);
  round(12,(i,b)=>{
    arc(946,'#161b21',36,b-.009,b+.009);
    arc(930,'#dec9ac67',2,.014,b-.014);
  });
}
function fastener(p,x,y,r,metal){
  const {arc,poly}=p;
  arc(r,'#121619d6',r,0,turn,x,y);
  arc(r,metal,r,.14,2.9,x,y);
  poly(Array.from({length:6},(_,i)=>[x+r*Math.cos(i*turn/6)*.82,y+r*Math.sin(i*turn/6)*.82]),metal);
  arc(.27*r,'#161818c2',.29*r,0,turn,x,y);
}
function lava(p,rnd){
  satin(p,rnd,false);
  const {arc,round,poly,box,c}=p;
  // An inlaid furnace hatch. A hot core, a cool cast lid and a few short
  // cooling slots leave most of the middle clear for orange / blue trails.
  const lid=c.createRadialGradient(0,0,12,0,0,350);
  lid.addColorStop(0,'#392925');lid.addColorStop(.59,'#242225');lid.addColorStop(.61,'#121619');
  lid.addColorStop(.8,'#302c2a');lid.addColorStop(1,'#242224');
  arc(172,lid,336);
  arc(194,'#915d40',3);
  arc(235,'#181617',56);arc(239,'#8c5a40',4);arc(268,'#0c0d10a8',7);
  arc(332,'#524138',5);arc(338,'#100f12',4);
  // Cast mountain insignia, split by a vein of hot metal.
  poly([[-129,60],[-50,-45],[-26,-15],[13,-97],[71,-8],[85,-25],[129,60]],'#151516');
  poly([[-122,54],[-50,-40],[-29,-11],[-44,12],[-52,-2],[-83,37],[-60,37],[-71,54]],'#91583a');
  poly([[-60,54],[14,-90],[60,-19],[43,2],[12,-48],[-20,19],[1,19],[-17,54]],'#d77b3d');
  poly([[4,54],[84,-18],[121,54],[58,54],[76,37],[88,37],[79,17],[40,54]],'#ad6336');
  poly([[-29,75],[3,22],[-10,22],[24,-21],[14,7],[31,7]],'#f39446');
  round(8,(_,step)=>{
    arc(233,'#642912',21,.09,step-.09);
    arc(232,'#bf4b20',10,.095,step-.095);
    arc(229,'#ed8e3b',2.5,.11,step-.105);
    fastener(p,0,232,10,'#97755c');
    box(-1.8,270,3.6,64,'#15161a');
    for(const x of [-14,14])fastener(p,x,313,5,'#856956');
  });
  round(4,(_,step)=>{
    // A recessed seam between the four interchangeable ramp modules.
    for(const side of [-1,1]){
      c.save();c.rotate(side*.31);
      box(-3,341,5,561,'#16141592');box(2,341,2,561,'#c3a49235');
      for(const r of [391,706,871])fastener(p,side*13,r,5.8,'#736258');
      c.restore();
    }
    arc(745,'#170f0ca8',26,.46,1.11);
    arc(742,'#b65024',6,.46,1.11);
    arc(800,'#87553b',3,-.44,.44);
    arc(808,'#a9744a',1.46,-.44,.44);
    arc(846,'#100e0f96',71,step-.197,step+.197);
    arc(848,'#433531',61,step-.189,step+.189);
    for(let i=-6;i<=6;i++){
      c.save();c.rotate(i*.027);c.transform(1,0,-.26,1,220,0);
      box(-7,822,14,48,'#181819');box(-6,826,6,40,'#924725');box(6,823,2,45,'#98775b');
      c.restore();
    }
  });
}
function storm(p,rnd){
  satin(p,rnd,true);
  const {arc,round,box}=p;
  const r0=STORM.inner*100,r1=STORM.outer*100;
  arc((r0+r1)/2,'#172425',r1-r0);
  arc(STORM.eye*50,'#0c120f',STORM.eye*100);
  arc(329,'#886c4c',3);arc(337,'#18282a',4);
  // Shallow swept grooves echo the curvature of the turbine. The two
  // active zones keep their straight, easily identifiable brass edges.
  const c=p.c;
  round(8,(_,step)=>{
    c.save();c.rotate(.154);
    c.beginPath();c.moveTo(0,340);c.bezierCurveTo(84,391,108,512,247,557);
    c.lineWidth=6;c.strokeStyle='#0c171883';c.stroke();
    c.translate(3,0);c.lineWidth=2.6;c.strokeStyle='#bd97674f';c.stroke();
    c.restore();
    fastener(p,-8,366,6.4,'#917754');
    fastener(p,113,582,7.6,'#9f8156');
    arc(585,'#8c77504e',3,.022,step-.19);
  });
  arc(373,'#748e791d',27);
  round(4,(_,step)=>{
    arc(891,'#152325',47,step+.482,step+1.089);
    arc(892,'#594c37',38,step+.484,step+1.087);
    arc(891,'#2e4643',29,step+.491,step+1.08);
    for(let i=0;i<15;i++){
      c.save();c.rotate((i-7)*.037+step*.5);
      box(-2,879,4,i%3?11:22,i%3?'#927c55':'#c19a5c');
      c.restore();
    }
    c.save();c.rotate(.7854);
    p.poly([[-22,849],[0,816],[22,849],[0,836]],'#bc945f');
    c.restore();
  });
  round(12,(_,b)=>{
    arc(831,'#a78054',4,.026,b-.026);
    box(-5,-875,10,43,'#a0754d');
    box(-3,-872,6,12,'#d9b075');
    arc(506,'#b69d7429',2,.02,b-.02);
  });
}
export function runway(type,wear,size=1536){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
  const c=canvas.getContext('2d');c.scale(size/2000,size/2000);c.translate(1000,1000);
  let seed=type*34913;
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  if(type>=6)paintExtra(brush(c),rnd,type);
  else [sky,lava,storm][type-3](brush(c),rnd);
  c.globalCompositeOperation='multiply';c.globalAlpha=type===3?.3:.23;
  const coat=surface(type).map.image;
  for(let j=-1000;j<1000;j+=400)for(let i=-1000;i<1000;i+=400)c.drawImage(coat,i,j,400,400);
  c.globalCompositeOperation='overlay';c.globalAlpha=type===3?.32:.15;c.drawImage(wear,-1000,-1000,2000,2000);
  c.globalAlpha=1;c.globalCompositeOperation='source-over';
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return map;
}
