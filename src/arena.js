import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {runway} from './airpaint.js';
import {buildCourse} from './airdrome.js';
import {surface,mill,finishMetal} from './airmetal.js';
const TAU = Math.PI*2;
export const paints = ['#ff5115','#ffae17','#27d6ff','#13e6ff','#ff5a14','#ffad44','#ed65b4','#81cfff','#65dfce'];
export const height = (x,z) => .0125*(x*x+z*z);
function canvas(n,h=n) {
  const c = document.createElement('canvas'); c.width=n;c.height=h;
  return c.getContext('2d');
}
function tex(ctx,color=true) {
  const m=new T.CanvasTexture(ctx.canvas);
  if(color)m.colorSpace=T.SRGBColorSpace;
  m.anisotropy=4;
  return m;
}
export function lightRig(renderer){
  // HDR studio panorama with narrow lamps reflected on the bevels.
  const W=512,H=256,data=new Float32Array(W*H*4);
  for(let j=0;j<H;j++) for(let i=0;i<W;i++){
    let u=i/W,v=j/H;
    let q=.011+.038*v+.085*Math.max(0,v-.57);
    const idx=4*(j*W+i);
    let red=q*.83,green=q,blue=q*1.34;
    function bar(x,y,w,h,r,g,b){
      const dx=Math.abs(u-x)/w,dy=Math.abs(v-y)/h;
      if(dx>1||dy>1)return;
      const a=Math.min(1,10*(1-Math.max(dx,dy)));
      red+=a*r;green+=a*g;blue+=a*b;
    }
    bar(.82,.696,.052,.095,3.9,4.9,6);
    bar(.91,.55,.012,.27,5,5.2,5.8);
    bar(.638,.60,.023,.15,2.6,3.05,4.1);
    bar(.76,.468,.18,.0065,1,1.4,2);
    bar(.615,.327,.028,.09,2,.48,.24);
    bar(.27,.83,.29,.036,2.1,2.1,2.2);
    bar(.45,.625,.04,.14,4,6,8);
    bar(.26,.54,.1,.017,3,.39,.13);
    bar(.104,.51,.04,.2,2.4,3.1,4.1);
    bar(.97,.448,.022,.119,4,.41,.05);
    bar(.882,.307,.06,.016,2.4,2.1,1.9);
    bar(.75,.31,.014,.104,1.2,1.6,2.4);
    data[idx]=red;data[idx+1]=green;data[idx+2]=blue;data[idx+3]=1;
  }
  const hdr=new T.DataTexture(data,W,H,T.RGBAFormat,T.FloatType);
  hdr.mapping=T.EquirectangularReflectionMapping;hdr.needsUpdate=true;
  const pm=new T.PMREMGenerator(renderer);
  const e=pm.fromEquirectangular(hdr).texture;
  hdr.dispose();pm.dispose();
  return e;
}
export function lights(scene,env,hero=false){
  scene.environment=env;
  scene.environmentIntensity=hero ? .85:.65;
  function key(color,intensity,x,y,z){
    const l=new T.DirectionalLight(color,intensity);
    l.position.set(x,y,z);scene.add(l);return l;
  }
  const sun=key(0xfff3e6,hero?1.85:1.75,-5,8,4);
  const fill=key(0xcee8ff,hero?3.7:1.55,4.4,4,-5);
  const edge=key(0xff4d0b,hero?2.6:1.2,-6,-.8,-3);
  const sky=new T.HemisphereLight(0xc1d9ff,0xffbfa4,hero?.35:.45);scene.add(sky);
  if(!hero)scene.userData.courseLight=(type)=>{
    const [a,b,c,d,e,k]=[
      [0xfff3e6,0xcee8ff,0xff4d0b,0xc1d9ff,0xffbfa4,.65],
      [0xe4f5ff,0x91edff,0x26baff,0xa9ceff,0x67e8fa,.86],
      [0xffdbad,0xd0daeb,0xff4905,0xf6d3bb,0xc27038,.65],
      [0xffe0af,0xace6e1,0xff8d38,0xe5fff5,0xc6a681,.66],
      [0xffebff,0x9fbcff,0xf23a88,0xbabaff,0xbd82ef,.73],
      [0xe7f4ff,0x9fd4ff,0x417fee,0xd1f6ff,0x94bada,.8],
      [0xffedd9,0xb8edff,0x45dfcb,0xb9ebf1,0x5c97a1,.67]
    ][Math.max(0,type-2)];
    sun.color.set(a);fill.color.set(b);edge.color.set(c);
    sky.color.set(d);sky.groundColor.set(e);scene.environmentIntensity=k;
  };
}

let seed=31797;
const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
let wear;
function scratches(){
  const size=1536,ctx=canvas(size),px=ctx.createImageData(size,size);
  for(let j=0;j<px.data.length;j+=4){
    let k=100+rand()*130;
    px.data[j]=px.data[j+1]=px.data[j+2]=k;px.data[j+3]=255;
  }
  ctx.putImageData(px,0,0);
  ctx.translate(768,768);
  for(let j=0;j<18500;j++){
    ctx.strokeStyle=rand()<.57?'#181818':'#ffffff';
    ctx.globalAlpha=rand()*.46+.04;
    let r=rand()*760,t=rand()*TAU;
    ctx.lineWidth=.32+rand()*1.2;
    ctx.beginPath();
    if(j<3500)ctx.arc((rand()-.5)*15,(rand()-.5)*12,r,t,t+.5*rand());
    else {
      let x=r*Math.cos(t),y=r*Math.sin(t);
      ctx.moveTo(x,y);
      ctx.lineTo(x+(rand()-.5)*135,y+(rand()-.5)*135);
    }
    ctx.stroke();
  }
  return ctx;
}
const desktopMaps=[],mobileMaps=[];
function bowlMaps(type,compact) {
  const textureSets=compact?mobileMaps:desktopMaps;
  const size=compact?1024:1536;
  if(textureSets[type])return textureSets[type];
  if(type>=3){
    wear??=scratches();
    const {floor}=surface(type);
    return textureSets[type]={map:runway(type,wear.canvas,size),roughnessMap:floor,metalnessMap:floor,bumpMap:floor};
  }
  const ct=canvas(size),c=paints[type];
  ct.scale(size/2000,size/2000);ct.translate(1000,1000);
  const circle=(r,color,width=1,from=0,to=TAU)=>{
    ct.beginPath();ct.arc(0,0,r,from,to);ct.lineWidth=width;ct.strokeStyle=color;ct.stroke();
  }
  const gradient=ct.createRadialGradient(0,0,0,0,0,1000);
  const vals=[['#4b5360','#3e4956','#27313c','#10151c'],['#483f47','#3d363b','#2c2831','#17141c'],['#96c6d7','#658ea7','#32526a','#0c1e31']][type];
  [0,.56,.91,1].forEach((x,i)=>gradient.addColorStop(x,vals[i]));
  ct.fillStyle=gradient;ct.fillRect(-1000,-1000,2000,2000);
  const mark=type===2?'#c8f3ff':'#bdc2c8';
  for(let i=0;i<12;i++){
    ct.rotate(TAU/12);
    ct.fillStyle='#090c1422';ct.fillRect(-.95,264,1.9,729);
    ct.fillStyle='#ffffff0c';ct.fillRect(1,264,1.9,729);
    circle(800,'#080e16a6',33,.022,.5);
    circle(800,i%3===0?c:mark+'92',3,.02,.5);
    for(let k=0;k<4;k++)circle(800,i%3===0?c:mark+'ab',17,.035+.017*k,.043+.017*k);
    for(let k=0;k<26;k++){
      ct.rotate(TAU/312);ct.fillStyle=mark+'98';
      ct.fillRect(-1.4,852,2.8,k%13===0?22:7);
    }
    ct.rotate(-TAU/12);
    circle(461,'#cbd5d740',2,.04,.484);
    circle(319,'#1119215a',7,.05,.474);
    for(let k=0;k<3;k++){
      ct.beginPath();ct.moveTo(-62,677+k*29);ct.lineTo(0,652+k*29);ct.lineTo(62,677+k*29);ct.lineTo(0,667+k*29);
      ct.closePath();ct.fillStyle=i%3===0?c+'cc':'#bac5d352';ct.fill();
    }
  }
  for(const r of [193,205,456,621,629,775,825,845,907,951,977]){
    circle(r,'#0c1520ae',r===907?10:3);circle(r+3,'#ecf5ff4a',1.5);
  }
  for(let i=0;i<4;i++){
    ct.rotate(TAU/4);
    circle(222,'#101a27aa',16,.05,1.52);
    circle(222,c+'dc',8,.054,1.515);
    circle(610,'#e0e7e866',6,.1,1.475);
    circle(908,mark+'97',5,.035,1.535);
    circle(936,c,9,.082,1.49);
    circle(946,c+'91',2,.082,1.48);
    ct.fillStyle='#0e1720ac';
    ct.fillRect(-7,178,14,93);
    ct.fillStyle=mark+'80';ct.fillRect(-2,180,4,85);
    ct.save();ct.translate(0,-569);
    ct.fillStyle='#e0e8f0a6';ct.font='900 italic 33px Arial';
    ct.textAlign='center';ct.fillText('S P I N   /   C L A S H',0,0);
    ct.restore();
  }
  ct.fillStyle='#111c27c9';ct.beginPath();ct.arc(0,0,179,0,TAU);ct.fill();
  ct.save();ct.transform(1,0,-.4,1,0,0);
  for(let k=-1;k<2;k++){
    ct.fillStyle=k===0?c+'a9':'#dbe5ef70';ct.fillRect(k*60-21,-80,42,160);
  }
  ct.restore();
  const gl=ct.createRadialGradient(0,0,840,0,0,1000);gl.addColorStop(0,c+'00');gl.addColorStop(.88,c+'30');gl.addColorStop(1,c+'a0');
  ct.fillStyle=gl;ct.fillRect(-1000,-1000,2000,2000);
  if(type===1){
    ct.globalAlpha=.21;ct.fillStyle='#0b090b';
    for(let y=-1000;y<1000;y+=10)for(let x=-1000;x<1000;x+=10)ct.fillRect(x+(y%20?0:5),y,5,3);
    ct.globalAlpha=1;
  }
  wear??=scratches();
  ct.globalCompositeOperation='overlay';ct.globalAlpha=type===2?.22:.49;
  ct.drawImage(wear.canvas,-1000,-1000,2000,2000);ct.globalAlpha=1;
  ct.globalCompositeOperation='source-over';
  for(let i=0;i<1050;i++){
    let a=rand()*TAU,r=rand()*965;
    ct.globalAlpha=.026+rand()*.12;
    ct.lineWidth=rand()*2+.38;
    ct.strokeStyle=rand()<.5?'#11151b':'#cbd9e8';ct.beginPath();
    ct.arc(Math.sin(a)*r,Math.cos(a)*r,50+rand()*600,a,a+rand()*.54);ct.stroke();
  }
  ct.globalAlpha=1;
  const rough=canvas(768);rough.fillStyle=['#a2a2a2','#eaeaea','#575757'][type];rough.fillRect(0,0,768,768);
  rough.globalAlpha=.38;rough.drawImage(wear.canvas,0,0,768,768);
  return textureSets[type]={map:tex(ct),roughnessMap:tex(rough,false)};
}

export function shadow(){
  const c=canvas(128),g=c.createRadialGradient(64,64,1,64,64,64);
  for(const [at,alpha] of [[0,1],[.17,.88],[.61,.49],[1,0]])g.addColorStop(at,'rgba(0,0,0,'+alpha+')');
  c.fillStyle=g;c.fillRect(0,0,128,128);
  const obj=new T.Mesh(new T.PlaneGeometry(2.8,2.8),new T.MeshBasicMaterial({map:tex(c),transparent:true,depthWrite:false,opacity:.86}));
  obj.rotation.x=-Math.PI/2;
  return obj;
}

export function buildArena(scene,compact=false) {
  const group=new T.Group();scene.add(group);
  const floorGeo=new T.PlaneGeometry(20.02,20.02,80,80).rotateX(-Math.PI/2);
  const pos=floorGeo.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i);pos.setY(i,height(x,z));
  }
  // Restrict the parabolic membrane to the circular inner wall.
  const ix=floorGeo.index.array,kept=[];
  for(let i=0;i<ix.length;i+=3){
    const k=ix[i],j=ix[i+1],l=ix[i+2];
    const x=(pos.getX(k)+pos.getX(j)+pos.getX(l))/3,z=(pos.getZ(k)+pos.getZ(j)+pos.getZ(l))/3;
    if(x*x+z*z<106)kept.push(k,j,l);
  }
  floorGeo.setIndex(kept);
  floorGeo.computeVertexNormals();
  const ground=new T.MeshStandardMaterial({metalness:.51,roughness:.67,...bowlMaps(0,compact)});
  const floor=new T.Mesh(floorGeo,ground);group.add(floor);
  let steel=new T.MeshStandardMaterial({color:0x363e49,metalness:.8,roughness:.36});
  let coal=new T.MeshStandardMaterial({color:0x14171e,metalness:.53,roughness:.46});
  let silver=new T.MeshStandardMaterial({color:0x9da2a9,metalness:.84,roughness:.23});
  let accent=new T.MeshStandardMaterial({color:0xff4e09,metalness:.55,roughness:.3});
  const lamp=new T.MeshBasicMaterial({color:0xff6521,toneMapped:false});
  const warm=new T.MeshBasicMaterial({color:0xffecb9,toneMapped:false});
  const bin=new Map();
  function add(g,m){
    if(!bin.has(m))bin.set(m,[]);
    bin.get(m).push(g);
  }
  function rim(m,pts,repeat=1,slice=1,offset=0) {
    const vectors=pts.map(([r,y])=>new T.Vector2(r,y));
    for(let i=0;i<repeat;i++)add(new T.LatheGeometry(vectors,Math.max(2,Math.round(192/repeat*slice)),TAU*(i+offset)/repeat,TAU*slice/repeat),m);
  }
  // From outside around the cap and down the inside face.
  rim(coal,[[14,-.8],[14,1.31],[12,1.43],[11.96,1.66],[11.86,1.76],[10.22,1.76],[10,1.69],[10,1.17]]);
  rim(steel,[[12.3,1.36],[12,1.8],[11.93,1.89],[11.12,1.89],[10.78,2],[10.2,2],[9.99,1.8],[9.99,1.27]],24,.981);
  rim(silver,[[10.72,2.006],[10.61,2.02],[10.55,2.015]],24,.98);
  rim(silver,[[10.075,1.9],[9.974,1.805],[9.972,1.74]]);
  rim(coal,[[9.988,1.72],[9.95,1.62],[9.95,1.36],[9.99,1.28]]);
  rim(accent,[[9.947,1.58],[9.935,1.52],[9.935,1.32],[9.99,1.285]],24,.978);
  rim(lamp,[[9.934,1.49],[9.93,1.397]],24,.88,.05);
  rim(warm,[[9.928,1.466],[9.928,1.421]],24,.61,.18);
  rim(accent,[[10.38,2.005],[10.19,2.015],[10.085,1.91]],12,.36,.32);
  rim(lamp,[[11.01,1.955],[10.91,1.986]],24,.88,.04);
  rim(coal,[[11.87,1.892],[11.72,1.92],[11.42,1.92],[11.29,1.896]],24,.89,.04);
  rim(coal,[[13.85,1.34],[13.82,1.54],[12.36,1.54],[12.3,1.34]],40,.987);
  for(let i=0;i<48;i++){
    const rot=(i+.5)*TAU/48;
    function bolt(r,y,s=1){
      add(new T.CylinderGeometry(.134*s,.16*s,.046,12).translate(0,y,r).rotateY(rot),coal);
      add(new T.CylinderGeometry(.095*s,.113*s,.077,6).translate(0,y+.021,r).rotateY(rot),silver);
      add(new T.CylinderGeometry(.052*s,.052*s,.02,6).translate(0,y+.052,r).rotateY(rot),coal);
    }
    bolt(10.455,2.008,.63);bolt(11.575,1.93);
    for(let j=-2;j<=2;j++){
      add(new T.BoxGeometry(.073,.023,.43).rotateY(-.45).translate(j*.186,1.54,12.8).rotateY(rot),i%2?steel:accent);
    }
  }
  for(const [mat,list] of bin){
    const g=mergeGeometries(list);group.add(new T.Mesh(mat.isMeshStandardMaterial?mill(g):g,mat));
    list.forEach(it=>it.dispose());
  }
  bin.clear();
  const flash=new T.PointLight(0xff7120,0,9,1.75);scene.add(flash);
  const glows=[0xff2b02,0x0baaff].map(c=>{const l=new T.PointLight(c,3.5,4,1.65);scene.add(l);return l});
  let active=null;
  const courses=[];
  function set(type){
    // Hidden children still get matrix updates. Keep the inactive courses
    // cached outside the scene graph after generating their thumbnails.
    const next=type>=3?(courses[type]??=buildCourse(type,group)):null;
    if(active!==next){
      if(active)group.remove(active.group);
      if(next&&next.group.parent!==group)group.add(next.group);
      active=next;
    }
    scene.userData.courseLight?.(type);
    if(!!ground.bumpMap!==(type>=3))ground.needsUpdate=true;
    Object.assign(ground,{bumpMap:null,metalnessMap:null},bowlMaps(type,compact),{
      metalness:[.51,.14,.26,.54,.31,.52,.52,.19,.43][type],roughness:[.78,.92,.65,.68,.95,.77,.65,.58,.7][type],
      bumpScale:[0,0,0,.017,.017,.014,.011,.008,.013][type]});
    for(const m of [steel,coal,silver,accent])finishMetal(m,type);
    steel.color.set([0x363e49,0x363e49,0x363e49,0x7993a4,0x574d44,0x7c5a3b,0x615675,0x557592,0x476e71][type]);
    steel.roughness=type<3?.36:type===4?.87:.55;
    silver.color.set([0x9da2a9,0x9da2a9,0x9da2a9,0xd8f7ff,0x837266,0xb88e5e,0xc2bbd1,0xd4edff,0x94bbb5][type]);
    silver.roughness=type<3?.23:type===4?.69:.42;
    coal.color.set([0x14171e,0x14171e,0x14171e,0x172332,0x31281f,0x233e39,0x1c1628,0x122e4b,0x162d36][type]);
    accent.color.set([0xff5115,0xffae17,0x27d6ff,0x83dbef,0x965837,0x39635e,0x9751ab,0x3576ac,0x338580][type]);
    lamp.color.set(type===4?'#bb4e29':type===5?'#64908c':paints[type]);warm.color.set([0xffdf9b,0xffdf9b,0xc7fcff,0xeaffff,0xcb8455,0xbaa17e,0xffbcda,0xe4fcff,0xffac5c][type]);
  }
  return {set,flash,glows,group,fire(e,now){active?.fire?.(e,now)},tick(t){active?.tick(t)}};
}
