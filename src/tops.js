import * as THREE from 'three';
import {machineCrown,bladeKit,foundryFinish} from './machinist.js';
import {series,seriesRim,seriesAdapters,seriesCrown} from './series.js';
import {prepareDamage as prepareMetal} from './wear.js';

// The damage pass merges opaque alloys. Keep the watch glass a separate
// translucent draw, parented to its detachable cap even after a burst.
export function prepareDamage(disc) {
  const lens=disc.children.find(p=>p.name==='Sapphire crystal');
  if(lens)disc.remove(lens);
  const state=prepareMetal(disc);
  if(lens){
    const cap=state.parts.find(p=>p.userData.kind==='cap');
    lens.position.copy(cap.position).negate();
    cap.add(lens);
  }
  return state;
}

// All dimensions are in units of the collision radius.  The origin is the
// lowest point on the interchangeable driver, so wobble pivots at the floor.
const rad = Math.PI / 180;
const templates = new Map();
const parts = new Map(), finishes = new Map();
const limit=12;
let alloy;

// Packed finish map. Short scratches and irregular brushing break up the
// specular response, especially on the nearly vertical striking faces.
function mill() {
  const w=512, data = new Uint8Array(4*w*w);
  let seed=98122;
  function noise() {
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    return seed/4294967296;
  }
  for(let y=0;y<w;y++) {
    const row=noise();
    for(let x=0;x<w;x++){
      const grain=noise(), stain=noise()**6, i=4*(y*w+x);
      data[i]=Math.floor(205+grain*30+row*17-121*stain);
      data[i+1]=Math.min(255,46+grain*112+row*54+stain*68);
      data[i+2]=255;
      data[i+3]=255;
    }
  }
  for(let k=0;k<1220;k++) {
    const length=2+63*noise()**3, a=noise()*Math.PI;
    const x=noise()*w,y=noise()*w;
    for(let j=0;j<length;j++){
      const ix=Math.floor(x+j*Math.cos(a))&511, iy=Math.floor(y+j*Math.sin(a))&511;
      const i=(iy*w+ix)*4;
      data[i]=Math.floor(35+noise()*120);
      data[i+1]=noise()>.2?247:35;
    }
  }
  const texture=new THREE.DataTexture(data,w,w);
  texture.magFilter=THREE.LinearFilter;
  texture.minFilter=THREE.LinearMipMapLinearFilter;
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.generateMipmaps=true;
  texture.needsUpdate=true;
  return texture;
}

function palette(variant,skin) {
  if(series[skin])return series[skin].palette;
  return [
    [[0xe40717,0x8026ee,0x00b891,0x007afc][variant],0x101118,0xeeffff,0xff087f,0xffb222,0x394459,0x858754,0x8e4227][skin],
    [[0xffa611,0xe2d7ff,0xffb627,0x56dfff][variant],0xffbb28,0x0049dc,0xb343ff,0xa50321,0x98bada,0xea6417,0xffc465][skin],
    [0xc6d0d9,0xffb133,0xdbf4ff,0x464861,0xffc652,0xb9cadb,0xbcb8ab,0xd29454][skin],
    [[0xff6104,0xba79ff,0x1dffbf,0x00caff][variant],0xff5c00,0x00ceff,0xff50ee,0xff2538,0x23d7ff,0xff6711,0x55ffd2][skin]
  ];
}
export function factoryColors(type=0,skin=0) {
  return palette(type,skin).map(v=>'#'+v.toString(16).padStart(6,'0'));
}
function build(type, enemy, bit, skin, weight, core, rim, compact) {
  const root = new THREE.Group();
  root.name = ['Striker', 'Bastion', 'Cyclone'][type];
  root.userData={type,enemy,bit,skin,weight,core,plate:rim};
  let lift=0;
  alloy ??= mill();
  const sets = [];
  function finish(name, color, metalness, roughness, emissive = 0, emissiveIntensity = 1) {
    const id=[name,color,metalness,roughness,emissive,emissiveIntensity].join('/');
    if(!finishes.has(id)){
      const mat=new THREE.MeshStandardMaterial({color,metalness,roughness,emissive,emissiveIntensity});
      mat.name=name;
      finishes.set(id,mat);
    }
    const material=finishes.get(id);
    const data = {material, p: [], n: [], idx: [], cuts: []};
    sets.push(data);
    return data;
  }
  const variant=enemy?3:type;
  const design=series[skin];
  const [paint,trim,edge,glow]=palette(variant,skin);
  const black = finish('Rubber',0x0e111a,.18,.54);
  const carbon = finish('Gunmetal',design?.carbon??[0x293342,0x201b15,0x10295f,0x211834,0x4c141c,0x19212f,0x332d29,0x312524][skin],.74,.32);
  const steel = finish('Forged titanium',design?.steel??[0x56657a,0xb76e20,0x153da2,0x402154,0x9e4f11,0x626f80,0x6b655d,0x98522d][skin],.84,skin===6?.395:.29);
  const silver = finish('Machined edge',edge,skin?.82:.91,skin===6?.335:.195);
  const gold = finish('Anodised trim',trim,skin===4||skin===6?.45:.74,skin===6?.38:.23);
  const red = design?finish('Lacquer',paint,design.metal,design.roughness,design.reflect,.35):finish('Lacquer',paint,
    [.51,.82,.28,.48,.75,.84,.37,.25][skin],[.18,.138,.218,.168,.155,.247,.415,.29][skin],[[0x520002,0x20004c,0x003625,0x001761][variant],0x030403,0x0a2640,0x900033,0x803100,0x040811,0x090501,0x1b0601][skin],.35);
  const dark = finish('Inlaid enamel',design?.enamel??[[0x6b0610,0x360968,0x00483e,0x001b6e][variant],0x7a3608,0x143cbd,0x54018e,0x710416,0x112636,0x3d4124,0x492118][skin],.52,.27);
  const light = finish('Light pipe',design?.pipe??[enemy ? 0xb5ffff : 0xffefbc,0xff5d07,0x008bc4,0xdd30fb,0xff2131,0x176da0,0x9f380e,0x07574c][skin],.15,.25,
    glow,skin===6||skin===7?.84:skin?1.45:2.6);
  if(skin) light.material.toneMapped=false;
  const cuff = finish('Balance ring',weight===1?0xe99724:skin===6?0xa29b8d:skin===7?0xcf8041:0xe4ebff,.79,.206);
  for(const part of [black,carbon,steel,silver,gold,red,dark,cuff]){
    const m=part.material;
    if(m.vertexColors) continue;
    m.roughnessMap=m.aoMap=m.bumpMap=alloy;
    m.aoMapIntensity=part===red?.52:.83;
    m.bumpScale=part===red?.0012:.0025;
    m.roughness=Math.min(1,m.roughness*1.84);
    m.vertexColors=true;
  }

  const lens=skin===5?finish('Sapphire crystal',0x63cdff,.44,.105):null;
  if(lens)Object.assign(lens.material,{transparent:true,opacity:.24,depthWrite:false});
  const kit={ring,plate,black,carbon,steel,silver,gold,red,dark,light,cuff,lens};
  if(skin===6||skin===7)foundryFinish(skin,kit);

  // Build each independent component once. Combine the chosen shapes by
  // finish so a skinned model costs the same number of draws as a stock one.
  // Remember which part owns each complete extrusion. This preserves the
  // bevels and side walls when the assembly comes apart in a fight.
  // 0 shaft, 1 weight, 2 rotor, 3 cap, 4 hoop, 5–12 blades, 13–19 fasteners.
  let body=0, blades=-1;
  const mark=(m,id=body)=>m.cuts.push(m.p.length/3,id);
  const selected=[];
  function section(key, stamp) {
    if(compact)key='compact/'+key;
    if(!parts.has(key)){
      stamp();
      const data=sets.map(bucket=>{
        const {p,n,idx,material,cuts}=bucket;
        bucket.p=[];bucket.n=[];bucket.idx=[];bucket.cuts=[];
        if(!idx.length) return null;
        let radius=0;
        const uv=material.vertexColors?new Float32Array(p.length*2/3):null;
        const tint=material.vertexColors?new Float32Array(p.length):null;
        for(let i=0,j=0;i<p.length;i+=3){
          const x=p[i],y=p[i+1],z=p[i+2],r=Math.hypot(x,z);
          radius=Math.max(radius,r);
          if(!uv)continue;
          uv[j++]=.5+.45*x+.27*y;uv[j++]=.5+.45*z+.62*y;
          const skirt=Math.max(0,1-Math.abs(y-.642)/.225);
          const overlap=Math.min(1,Math.max(0,(.97-r)*3.1));
          tint[i]=tint[i+1]=tint[i+2]=(1-.65*skirt*overlap)*(1-.34*Math.max(0,-n[i+1]))*(1-.28*Math.max(0,1-Math.abs(y-.86)/.117)*overlap);
        }
        return {p:new Float32Array(p),n:new Float32Array(n),idx:new Uint16Array(idx),uv,tint,radius,cuts};
      });
      parts.set(key,data);
    }
    selected.push(parts.get(key));
  }

  // Cut a cross-section along the lathe. Separate normal strips keep the
  // machining steps sharp. Open arcs also close both ends of their profile.
  function ring(mat, path, segments=72, phase=0, sweep=360, flat=false, x=0, z=0) {
    // A fighting top covers only a few dozen mobile pixels. Keep every flat
    // facet, partial arc and fitting. Only smooth circular rings need fewer cuts.
    if(compact&&!flat&&sweep===360&&segments>36)segments=36;
    function put(r, y, a, c, nr, ny) {
      mat.p.push(x + r * Math.cos(a), y+lift, z - r * Math.sin(a));
      mat.n.push(nr * Math.cos(c), ny, -nr * Math.sin(c));
    }
    const step = sweep * rad / segments;
    for (let k=1; k<path.length; k++) {
      const [r0,y0]=path[k-1], [r1,y1]=path[k];
      const length = Math.hypot(r1-r0,y1-y0);
      const nr = (y1-y0)/length, ny=(r0-r1)/length;
      for(let i=0; i<=segments; i++) {
        const a=phase*rad+i*step, b=flat ? a+.5*step : a;
        if(flat && i===segments) break;
        const v=mat.p.length/3;
        put(r0,y0,a,b,nr,ny); put(r1,y1,a,b,nr,ny);
        if(flat) {put(r0,y0,a+step,b,nr,ny); put(r1,y1,a+step,b,nr,ny);}
        if(i<segments && r0!==0) mat.idx.push(v,v+2,v+1);
        if(i<segments && r1!==0) mat.idx.push(v+2,v+3,v+1);
      }
    }
    if(sweep<360){
      const ends = THREE.ShapeUtils.triangulateShape(path.map(([r,y])=>new THREE.Vector2(r,y)),[]);
      for(const side of [-1,1]) {
        const start = mat.p.length/3;
        const a=(phase + (side===1?sweep:0))*rad;
        for(const [r,y] of path) put(r,y,a,a+Math.PI/2,side,0);
        for(const [a,b,c] of ends) {
          if(side===-1) mat.idx.push(start+a,start+b,start+c);
          else mat.idx.push(start+c,start+b,start+a);
        }
      }
    }
    mark(mat);
  }

  // Extruded planar parts can be bent over the conical shoulder of the top.
  // The same set of parts is punched at regular intervals around its axis.
  function plate(mat, count, coords, base, height, bevel, slope=0, polar=true, first=0, face=null) {
    const outline=coords.map(([a,b])=> polar ? new THREE.Vector2(b*Math.cos(a*rad),b*Math.sin(a*rad)) : new THREE.Vector2(a,b));
    const shape=new THREE.Shape(outline);
    const geo=new THREE.ExtrudeGeometry(shape,{depth:height, bevelEnabled:bevel>0, bevelSize:bevel, bevelThickness:bevel, bevelSegments:compact?1:2,steps:1});
    const attr=geo.attributes.position;
    for(let i=0; i<attr.count; i++) {
      const x=attr.getX(i), z=-attr.getY(i);
      const y=base+attr.getZ(i)+slope*(.94-Math.hypot(x,z));
      if(face) {
        const [cx,cz,tx,tz,cy]=face;
        attr.setXYZ(i,cx+tx*x-tz*y,cy-z,cz+tz*x+tx*y);
      } else attr.setXYZ(i,x,y,z);
    }
    geo.computeVertexNormals();
    const n=geo.attributes.normal;
    for(let j=0;j<count;j++) {
      const a=2*Math.PI*j/count+first*rad, c=Math.cos(a), s=Math.sin(a);
      const start=mat.p.length/3;
      for(let i=0; i<attr.count; i++) {
        const x=attr.getX(i), z=attr.getZ(i), nx=n.getX(i), nz=n.getZ(i);
        mat.p.push(c*x+s*z,attr.getY(i)+lift,c*z-s*x);
        mat.n.push(c*nx+s*nz,n.getY(i),c*nz-s*nx);
        mat.idx.push(start+i);
      }
      mark(mat,blades<0 ? body : blades+j);
    }
    geo.dispose();
  }
  function inset(n,a,r,b,R,y,trim) {
    const x1=r*Math.cos(a*rad),z1=-r*Math.sin(a*rad);
    const x2=R*Math.cos(b*rad),z2=-R*Math.sin(b*rad);
    const length=Math.hypot(x2-x1,z2-z1);
    const face=[.5*(x1+x2),.5*(z1+z2),(x2-x1)/length,(z2-z1)/length,y];
    const d=.425*length;
    const cut=(m,coords,z,h)=>plate(m,n,coords,z,h,.002,0,false,0,face);
    cut(carbon,[[-d,-.034],[-d+.029,.034],[d,.034],[d-.029,-.034]],.023,.006);
    cut(black,[[-d+.009,-.024],[-d+.033,.024],[d-.01,.024],[d-.034,-.024]],.03,.003);
    cut(trim,[[-d+.016,-.014],[-d+.033,.014],[d-.016,.014],[d-.033,-.014]],.034,.004);
    if(trim===red) {
      for(let j=-1;j<=1;j++){
        const q=j*.031;
        cut(gold,[[q-.01,-.018],[q+.004,.018],[q+.015,.018],[q+.001,-.018]],.039,.002);
      }
    }
  }
  function bolts(n,angle,r,y,scale=1) {
    const save=body;
    for(let i=0;i<n;i++) {
      body=blades===17||n>3&&i%2 ? blades+i : 13+(n<=3?i:i/2);
      const a=(angle+360*i/n)*rad, x=r*Math.cos(a), z=-r*Math.sin(a);
      const head=(mat,path,s,f=false)=>ring(mat,path.map(([d,h])=>[d*scale,y+h*scale]),s,a/rad,360,f,x,z);
      head(black,[[.053,-.018],[.053,.001],[.045,.007],[.029,.006]],14);
      head(silver,[[.042,.004],[.042,.012],[.034,.018],[.02,.018]],10,true);
      head(steel,[[.023,.0185],[.015,.011]],6,true);
      head(black,[[.0155,.011],[0,.011]],6,true);
      head(steel,[[0,-.127],[.017,-.127],[.025,-.121],[.025,-.048],[.046,-.042],[.045,-.013]],10,true);
    }
    body=save;
  }

  // Interchangeable bit. All shafts share a seat at y=.308 and
  // terminate at the floor, so changing tips preserves the pivot point.
  section('bit'+bit,()=>{
  if(bit===0){
    // Flat elastomer contact patch in a serrated, close-fitting ferrule.
    ring(black,[[0,0],[.105,0],[.122,.009],[.13,.021],[.13,.061],[.122,.068]],48);
    ring(red,[[.118,.052],[.141,.062],[.149,.077],[.149,.097],[.137,.107]],36);
    ring(gold,[[.139,.073],[.154,.078],[.155,.09],[.143,.095]],36);
    ring(steel,[[.132,.094],[.177,.104],[.182,.115],[.18,.129]],48);
  } else if(bit===1){
    // Hardened pin with a visibly tapered shoulder and deep socket.
    ring(silver,[[0,0],[.009,.001],[.018,.007],[.068,.101],[.071,.125]],36);
    ring(carbon,[[.065,.1],[.082,.109],[.091,.131],[.098,.143]],24);
    ring(gold,[[.087,.123],[.103,.129],[.103,.141],[.096,.145]],36);
    ring(red,[[.095,.14],[.117,.148],[.13,.167],[.129,.185]],36);
  } else if(bit===2){
    // Ball in a shallow metal cup, surrounded by a thin stabilizer disk.
    const ball=[];
    for(let i=0;i<=11;i++){
      const a=9*i*rad;
      ball.push([.119*Math.sin(a),.119*(1-Math.cos(a))]);
    }
    ring(silver,ball,48);
    ring(black,[[.117,.129],[.132,.132],[.139,.143],[.152,.153]],48);
    ring(red,[[.134,.143],[.16,.147],[.168,.16],[.26,.165],[.289,.171],[.289,.196],[.151,.206]],64);
    ring(gold,[[.286,.17],[.302,.171],[.308,.178],[.308,.19],[.302,.196],[.276,.198]],64);
    ring(silver,[[.159,.15],[.205,.151],[.218,.161],[.252,.162],[.262,.166]],64);
  } else if(bit===3){
    // Gripping driver: annular tread with eight raised rubber blocks.
    ring(black,[[0,.021],[.092,.019],[.118,.001],[.153,0],[.185,.015],[.194,.049],[.193,.113],[.159,.148]],48);
    for(let j=0;j<8;j++){
      ring(black,[[.182,.013],[.199,.021],[.216,.049],[.213,.089],[.188,.102],[.177,.069]],4,j*45,36);
      ring(red,[[.188,.044],[.199,.052],[.199,.082],[.188,.088]],2,j*45+36,9);
    }
    ring(gold,[[.184,.103],[.218,.097],[.23,.11],[.23,.121],[.209,.132],[.155,.133]],48);
    ring(silver,[[.168,.124],[.208,.13],[.208,.145],[.166,.16]],16,0,360,true);
  } else if(bit===4){
    // Ratchet tip. A hardened conical pin with six swept drive flutes.
    ring(silver,[[0,0],[.038,0],[.046,.008],[.073,.071],[.091,.082],[.095,.146]],32);
    ring(steel,[[.064,.06],[.103,.065],[.115,.074],[.115,.171]],32);
    ring(gold,[[.073,.062],[.109,.062],[.123,.072],[.123,.085],[.098,.086]],32);
    plate(red,6,[[-22,.097],[-16,.176],[-5,.217],[3,.21],[16,.147],[32,.11],[13,.09]],.089,.08,.007,.016);
    plate(gold,6,[[-15,.174],[-4,.213],[3,.209],[8,.193],[2,.182]],.116,.024,.003,.013);
    ring(carbon,[[.11,.15],[.164,.165],[.172,.189],[.15,.21]],24);
  } else {
    // Magnet driver: rounded ceramic nose in a recessed induction coil.
    ring(black,[[0,0],[.034,.004],[.066,.02],[.089,.046],[.094,.091]],40);
    ring(silver,[[.079,.036],[.11,.049],[.127,.082],[.132,.19]],40);
    ring(carbon,[[.12,.099],[.202,.099],[.217,.115],[.224,.18],[.213,.198],[.132,.206]],48);
    ring(light,[[.128,.102],[.131,.089],[.167,.083],[.228,.086],[.255,.113],[.253,.144],[.209,.156]],64);
    ring(steel,[[.185,.084],[.21,.07],[.242,.072],[.262,.087],[.263,.11],[.231,.112]],48);
    ring(silver,[[.197,.153],[.277,.137],[.279,.167],[.257,.18],[.218,.188]],48);
    for(let j=0;j<6;j++){
      ring(red,[[.25,.09],[.278,.102],[.285,.128],[.281,.146],[.265,.167],[.245,.147]],3,j*60,22);
      ring(gold,[[.258,.088],[.273,.11],[.273,.129],[.255,.147]],2,j*60+28,8);
    }
  }
  // Trapezoidal splines around the neck, with channels between the teeth.
  const [teeth,rootR,toothR,y0]=[[12,.176,.253,.124],[8,.118,.171,.179],[10,.144,.205,.212],
    [8,.183,.245,.154],[6,.169,.217,.169],[12,.147,.201,.205]][bit];
  const step=360/teeth;
  ring(dark,[[rootR*.83,y0-.013],[rootR,y0-.006],[rootR,.279],[.148,.29]],teeth*4);
  const key=[[-.36*step,rootR*.97],[-.195*step,toothR],[.195*step,toothR],[.36*step,rootR*.97]];
  plate(bit===1?silver:red,teeth,key,y0,.272-y0,.007);
  ring(black,[[.13,.277],[.177,.282],[.177,.313]],36);
  ring(gold,[[.17,.285],[.189,.29],[.189,.305],[.182,.311]],48);
  ring(steel,[[.174,.307],[.236,.307],[.253,.323],[.253,.343]],48);
  ring(silver,[[.223,.307],[.252,.31],[.268,.323],[.268,.333],[.255,.339]],48);
  ring(carbon,[[.255,.339],[.17,.342],[.145,.35],[.145,.393],[.126,.409],[0,.409]],16,0,360,true);
  });

  // Radially slotted bayonet collar. The metallic stops alternate with
  // molded colored locking tabs, leaving a dark band below the blade.
  const lugs=[6,6,8][type], pitch=360/lugs;
  section('collar'+(weight===0?lugs:weight),()=>{
  body=1;
  ring(carbon,[[.47,.519],[.496,.531],[.471,.547],[.165,.547],[.147,.526],[.147,.342],[.17,.334],[.247,.334]],48);
  ring(black,[[.244,.333],[.312,.333],[.385,.351],[.462,.395],[.489,.42],[.489,.515],[.473,.53]],48);
  ring(red,[[.273,.333],[.314,.335],[.326,.344],[.325,.364]],36);
  if(weight===1){
    // Recessed bronze cage. Paired rails and thick ribs frame open slots.
    ring(carbon,[[.313,.344],[.394,.347],[.493,.377],[.512,.393],[.512,.511],[.467,.527]],48);
    ring(cuff,[[.339,.347],[.4,.336],[.521,.372],[.558,.392],[.558,.412],[.531,.423],[.499,.421]],48);
    ring(cuff,[[.504,.493],[.571,.493],[.585,.505],[.585,.523],[.55,.536],[.496,.53]],48);
    for(let i=0;i<12;i++){
      const a=i*30;
      ring(cuff,[[.503,.393],[.553,.394],[.586,.431],[.586,.498],[.565,.518],[.502,.509]],2,a,12);
      ring(black,[[.507,.42],[.526,.429],[.526,.486],[.51,.493]],3,a+12,18);
      ring(light,[[.523,.446],[.531,.448],[.531,.465],[.523,.469]],3,a+14,14);
    }
  } else if(weight===2) {
    // Wide, continuous platinum mass ring with recessed racing stripes.
    ring(steel,[[.318,.344],[.417,.346],[.532,.376],[.572,.389],[.572,.532],[.511,.538]],64);
    ring(cuff,[[.357,.341],[.43,.342],[.56,.368],[.602,.385],[.652,.411],[.668,.436],[.668,.472],[.652,.484],[.568,.486]],72);
    ring(black,[[.558,.473],[.645,.474],[.653,.489],[.654,.507],[.615,.52],[.565,.508]],72);
    ring(cuff,[[.615,.498],[.66,.501],[.669,.514],[.663,.534],[.636,.545],[.584,.552],[.549,.535]],72);
    for(let i=0;i<8;i++){
      ring(red,[[.646,.48],[.657,.485],[.658,.496],[.647,.505]],6,i*45,36);
      ring(black,[[.641,.431],[.671,.439],[.671,.469],[.647,.471]],2,i*45+36,9);
      ring(light,[[.663,.446],[.673,.448],[.673,.46],[.667,.462]],2,i*45+38,5);
    }
  } else if(weight===3) {
    // Intentional offset. The hub stays on the spindle while the brass
    // sector sets a single heavy spot on the eccentric outer race.
    const cam=(mat,path,phase=0,sweep=360)=>ring(mat,path,Math.ceil(sweep/6),phase,sweep,false,.091,0);
    cam(steel,[[.33,.361],[.46,.347],[.568,.38],[.593,.409],[.593,.522],[.566,.548],[.36,.538]]);
    cam(dark,[[.548,.384],[.606,.405],[.61,.491],[.571,.514]]);
    cam(cuff,[[.514,.519],[.597,.501],[.613,.511],[.605,.536],[.589,.545],[.471,.542]]);
    cam(cuff,[[.445,.351],[.526,.35],[.601,.384],[.609,.404],[.585,.423]]);
    cam(gold,[[.566,.349],[.633,.376],[.661,.405],[.66,.47],[.632,.523],[.581,.539],[.512,.512]],-62,124);
    for(let i=0;i<4;i++){
      const a=-52+27*i;
      cam(black,[[.627,.388],[.661,.409],[.666,.473],[.641,.505]],a,17);
      cam(light,[[.66,.415],[.669,.417],[.67,.449],[.663,.457]],a+3,11);
    }
    cam(red,[[.584,.415],[.615,.419],[.615,.494],[.575,.497]],68,224);
  } else if(weight===4) {
    // Wide, polished flywheel. A pair of opposed rails flank the bearing.
    ring(steel,[[.309,.357],[.44,.353],[.715,.407],[.722,.52],[.456,.543]],72);
    ring(carbon,[[.62,.404],[.733,.4],[.733,.53],[.63,.532]],72);
    ring(cuff,[[.435,.365],[.663,.355],[.741,.381],[.771,.403],[.771,.424],[.749,.442],[.685,.442]],80);
    ring(cuff,[[.694,.492],[.753,.487],[.773,.5],[.771,.524],[.739,.543],[.663,.551],[.485,.531]],80);
    ring(red,[[.725,.442],[.743,.443],[.743,.486],[.72,.488]],80);
    ring(light,[[.738,.457],[.747,.457],[.747,.476],[.737,.477]],80);
    for(let i=0;i<10;i++){
      ring(gold,[[.695,.53],[.727,.537],[.705,.552],[.6,.552],[.552,.536]],5,i*36,21);
      ring(black,[[.744,.443],[.753,.447],[.753,.486],[.74,.486]],3,i*36+20,12);
    }
  } else if(weight===5) {
    // Ribbed shock damper trapped between two cast retaining plates.
    ring(steel,[[.31,.345],[.513,.347],[.622,.381],[.624,.411],[.5,.416]],48);
    ring(black,[[.462,.394],[.61,.392],[.631,.431],[.63,.498],[.537,.53],[.471,.53]],64);
    ring(cuff,[[.528,.49],[.637,.507],[.644,.527],[.63,.539],[.58,.544],[.458,.54]],48);
    for(let i=0;i<10;i++){
      const a=36*i;
      ring(black,[[.557,.36],[.621,.359],[.666,.396],[.678,.42],[.678,.494],[.642,.533],[.611,.532],[.573,.42]],6,a,30);
      ring(red,[[.601,.392],[.63,.396],[.646,.42],[.646,.495],[.593,.519]],2,a+30,6);
      ring(gold,[[.637,.415],[.653,.439],[.653,.477],[.64,.486]],2,a+31,4);
      ring(steel,[[.67,.417],[.681,.428],[.681,.44],[.67,.449]],4,a+4,22);
    }
  } else {
  ring(dark,[[.323,.342],[.431,.36],[.531,.413],[.535,.51],[.505,.521]],48);
  ring(steel,[[.469,.507],[.549,.515],[.555,.534],[.543,.543]],48);
  for(let i=0;i<lugs;i++){
    const a=pitch*i;
    ring(red,[[.328,.352],[.392,.337],[.478,.356],[.57,.395],[.594,.417],[.594,.502],[.569,.52],[.531,.511],[.51,.423],[.416,.379]],7,a,pitch*.76);
    ring(silver,[[.36,.343],[.423,.337],[.47,.353],[.447,.36],[.364,.349]],3,a+.14*pitch,pitch*.18);
    ring(dark,[[.588,.416],[.599,.427],[.599,.492],[.587,.502]],5,a+.125*pitch,pitch*.51);
    for(let j=0;j<3;j++){
      const p=a+(.16+.16*j)*pitch;
      ring(red,[[.594,.421],[.607,.426],[.617,.443],[.617,.475],[.605,.49],[.594,.496]],2,p,pitch*.104);
      ring(gold,[[.608,.443],[.62,.444],[.62,.469],[.61,.471]],1,p+.022*pitch,pitch*.06);
    }
    ring(carbon,[[.422,.369],[.537,.398],[.558,.42],[.558,.5],[.531,.504],[.519,.42]],3,a+.785*pitch,pitch*.19);
    ring(silver,[[.443,.374],[.541,.399],[.567,.416],[.567,.455],[.552,.469],[.537,.413]],2,a+.814*pitch,pitch*.134);
  }
  ring(black,[[.502,.517],[.57,.52],[.575,.539],[.551,.546]],64);
  }
  // Raised keys on the upper face are visible once the clutch comes off.
  ring(steel,[[.162,.54],[.199,.561],[.287,.561],[.294,.539]],32);
  ring(gold,[[.172,.546],[.163,.559],[.169,.573],[.196,.573],[.207,.555]],12,0,360,true);
  for(let i=0;i<3;i++){
    ring(red,[[.274,.541],[.436,.54],[.461,.557],[.454,.571],[.34,.571],[.318,.553],[.274,.553]],6,i*120,63);
    ring(black,[[.321,.54],[.431,.54],[.444,.551],[.408,.561],[.336,.561]],5,i*120+69,42);
  }
  });
  // Splined clutch. The socket, carrier, keys and retainer form a complete
  // replaceable assembly, including the two surfaces hidden by the rotor.
  section('clutch'+core,()=>{
  body=2;
  blades=-1;
  ring(steel,[[.17,.579],[.234,.546],[.389,.538],[.478,.546],[.491,.569],[.488,.662],[.451,.689],[.269,.686],[.242,.659],[.163,.659],[.163,.579]],48);
  ring(carbon,[[.395,.655],[.393,.681],[.355,.701],[.288,.701],[.253,.683],[.247,.667]],48);
  ring(gold,[[.332,.69],[.346,.702],[.34,.713],[.282,.713],[.277,.694]],24);
  ring(steel,[[.197,.672],[.239,.663],[.258,.689],[.258,.773],[.242,.798],[.217,.813],[.174,.813],[.159,.798],[.159,.649],[.197,.649]],12,0,360,true);
  ring(red,[[.193,.8],[.215,.813],[.207,.828],[.168,.828],[.157,.801]],12,0,360,true);
  ring(black,[[.174,.68],[.157,.68],[.157,.598],[.173,.587]],16,0,360,true);
  for(let i=0;i<6;i++){
    ring(dark,[[.223,.688],[.273,.693],[.284,.72],[.284,.777],[.258,.798],[.224,.788]],2,i*60,27);
    ring(silver,[[.276,.711],[.292,.728],[.292,.758],[.277,.786],[.267,.78]],2,i*60+4,19);
  }
  if(core===0) {
    // Six locking pawls with bright plating on their leading edges.
    ring(red,[[.43,.546],[.501,.536],[.566,.56],[.566,.647],[.538,.668],[.457,.68]],36);
    for(let i=0;i<6;i++){
      const a=60*i;
      ring(silver,[[.497,.54],[.586,.544],[.619,.564],[.619,.647],[.579,.682],[.463,.691],[.435,.668],[.483,.584]],4,a,39);
      ring(steel,[[.61,.572],[.624,.575],[.626,.628],[.612,.637]],3,a+4,31);
      ring(light,[[.612,.59],[.63,.593],[.63,.613],[.62,.616]],3,a+10,19);
      ring(carbon,[[.405,.667],[.536,.666],[.544,.682],[.491,.701],[.437,.701],[.401,.686]],3,a+40,18);
    }
  }else if(core===1){
    // Three knuckles ride on short, forward-raked teeth.
    ring(black,[[.443,.548],[.492,.548],[.53,.578],[.53,.647],[.455,.665]],32);
    plate(red,3,[[-62,.421],[-22,.496],[5,.649],[23,.662],[47,.551],[52,.46],[21,.362],[-29,.34]],.553,.117,.013);
    plate(silver,3,[[-24,.482],[2,.65],[20,.675],[29,.632],[12,.609],[0,.545]],.572,.098,.01);
    plate(gold,3,[[-35,.392],[4,.512],[16,.61],[25,.512],[5,.426],[-9,.392]],.667,.019,.006);
    plate(light,3,[[-12,.411],[7,.498],[16,.566],[13,.487]],.687,.007,.003);
  }else if(core===2){
    // Captive octagonal shields around a hard isolation band.
    ring(black,[[.438,.548],[.53,.542],[.582,.561],[.582,.646],[.485,.689],[.395,.684]],32);
    for(let i=0;i<8;i++){
      const a=45*i;
      ring(silver,[[.472,.542],[.578,.531],[.638,.565],[.652,.638],[.581,.684],[.45,.689],[.424,.654]],2,a,41,true);
      ring(carbon,[[.623,.561],[.659,.58],[.659,.637],[.605,.67]],2,a+3,35,true);
      ring(gold,[[.651,.587],[.666,.594],[.666,.614],[.649,.618]],2,a+6,29,true);
      ring(red,[[.487,.661],[.569,.67],[.553,.697],[.477,.698],[.434,.692]],2,a+4,32,true);
    }
  }else if(core===3){
    // A laminated stator surrounds the collar with paired copper windings.
    ring(dark,[[.452,.538],[.548,.53],[.594,.573],[.593,.648],[.492,.685],[.4,.686]],64);
    ring(light,[[.578,.553],[.604,.563],[.604,.661],[.551,.685],[.502,.686],[.494,.672]],64);
    ring(silver,[[.482,.645],[.503,.685],[.465,.706],[.39,.707],[.369,.698]],48);
    for(let i=0;i<12;i++){
      const a=30*i;
      ring(carbon,[[.507,.543],[.59,.534],[.62,.559],[.623,.671],[.598,.694],[.508,.697],[.481,.656]],3,a,21);
      for(let j=0;j<2;j++)ring(gold,[[.588,.537],[.631,.548],[.64,.575],[.64,.653],[.613,.694],[.518,.705],[.502,.676]],2,a+3+j*9,6);
    }
  }else if(core===4){
    // Floating stops and serrated recoil springs between each pair.
    ring(black,[[.389,.542],[.508,.532],[.55,.55],[.552,.656],[.484,.675],[.424,.686]],40);
    for(let i=0;i<4;i++){
      const a=90*i;
      ring(red,[[.469,.535],[.606,.532],[.639,.567],[.639,.65],[.61,.678],[.46,.686],[.404,.672]],4,a,47);
      ring(silver,[[.53,.551],[.641,.551],[.657,.578],[.657,.628],[.646,.66],[.559,.696],[.412,.696],[.388,.677]],4,a+6,35);
      ring(light,[[.64,.581],[.659,.585],[.659,.619],[.644,.622]],4,a+10,26);
      for(let j=0;j<4;j++)ring(gold,[[.541,.565],[.595,.565],[.608,.579],[.608,.649],[.589,.67],[.498,.675],[.476,.649]],2,a+50+10*j,5);
    }
  }else{
    // A gimbal track with exposed chrome bearing balls.
    ring(dark,[[.443,.536],[.567,.535],[.602,.587],[.572,.674],[.439,.68]],48);
    ring(silver,[[.471,.533],[.559,.527],[.622,.535],[.636,.555],[.636,.574],[.613,.583],[.536,.572]],48);
    ring(gold,[[.547,.639],[.628,.64],[.636,.653],[.618,.683],[.538,.697],[.45,.687]],48);
    const ball=Array.from({length:8},(_,j)=>[.049*Math.sin(j*Math.PI/7),.611-.049*Math.cos(j*Math.PI/7)]);
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6;
      ring(i%3?silver:light,ball,10,0,360,false,.602*Math.sin(a),.602*Math.cos(a));
      ring(red,[[.381,.674],[.54,.675],[.552,.699],[.415,.702],[.38,.695]],4,i*30,21);
    }
  }
  });
  lift=.14;
  section('blade'+(rim?'mod'+rim:design?'series'+skin:type),()=>{
  body=4;
  blades=-1;
  ring(carbon,[[.348,.815],[.304,.792],[.291,.742],[.291,.538],[.316,.489],[.499,.444],[.548,.396]],48);
  ring(steel,[[.262,.756],[.317,.776],[.32,.834],[.284,.851],[.25,.851],[.229,.821],[.228,.786]],12,0,360,true);
  ring(gold,[[.293,.68],[.293,.702],[.264,.713],[.262,.695],[.276,.681]],12,0,360,true);
  ring(steel,[[.548,.396],[.641,.419],[.688,.453],[.688,.47]],64);
  ring(silver,[[.605,.413],[.668,.428],[.689,.443],[.69,.452],[.68,.457]],64);
  ring(black,[[.619,.445],[.701,.466],[.74,.498],[.74,.665],[.686,.713],[.328,.723]]);
  ring(gold,[[.674,.463],[.722,.473],[.734,.49],[.734,.509]]);
  ring(carbon,[[.713,.489],[.757,.516],[.771,.564],[.765,.673],[.702,.713],[.383,.756]],36,0,360,true);
  ring(dark,[[.733,.513],[.777,.532],[.793,.564],[.794,.623],[.76,.64]],48);
  ring(red,[[.786,.545],[.8,.567],[.8,.603],[.787,.613]],48);
  ring(gold,[[.757,.645],[.781,.665],[.779,.675],[.741,.695],[.635,.711]],48);
  ring(black,[[.537,.705],[.687,.722],[.665,.754],[.453,.79],[.306,.84]],48);

  // The front and back of each interchangeable impactor share a fastener,
  // but keep the separate metal, paint, inlays and light guides. Their
  // IDs remain intact for the shattering sequence.
  if(rim){
    const n=[0,6,4,6,4,2][rim];
    blades=5;
    const strike=shape=>{
      plate(steel,n,shape,.502,.052,.014,.12);
      plate(silver,n,shape,.571,.125,.018,.115);
    };
    const shell=shape=>{
      plate(dark,n,shape,.702,.038,.014,.202);
      plate(red,n,shape,.748,.058,.012,.202);
    };
    const trace=(mat,shape,h=.820,w=.009)=>plate(mat,n,shape,h,w,.004,.202);
    const accent=shape=>{
      trace(carbon,shape,.814,.008);
      trace(gold,shape,.825,.014);
    };
    const bolt=(angle,r)=>bolts(n,angle,r,.824+.202*(.94-r),.84);
    if(rim===1){
      // Stepped steel saw teeth with a second hook machined into each back.
      strike([[-31,.442],[-28,.704],[-21,.809],[-15,.815],[-8,.978],[4,.973],[12,.904],[15,.853],[23,.91],[36,.811],[20,.778],[29,.693],[17,.511],[2,.431]]);
      inset(n,-8,.978,4,.973,.641,light);
      inset(n,23,.91,36,.811,.642,red);
      plate(steel,n,[[-15,.813],[-7,.96],[3,.958],[-1,.939],[-5,.845]],.713,.018,.006,.111);
      plate(gold,n,[[14,.769],[23,.892],[30,.836],[22,.816]],.707,.016,.006,.12);
      shell([[-32,.424],[-18,.664],[-8,.714],[-.5,.914],[8,.847],[13,.78],[23,.717],[29,.632],[17,.65],[9,.606],[1,.432],[-8,.384]]);
      accent([[-25,.442],[-13,.624],[-3,.688],[1,.824],[6,.735],[5,.664],[-9,.47]]);
      trace(light,[[-19,.469],[-11,.6],[-3,.667],[.5,.715],[-1,.642]],.845);
      trace(steel,[[7,.579],[14,.653],[19,.674],[27,.648],[15,.673],[10,.57]],.817);
      bolt(-6,.532);
    }else if(rim===2){
      // A square castellated cage. Rubber stops isolate each steel panel.
      ring(carbon,[[.643,.53],[.844,.552],[.873,.599],[.869,.704],[.789,.766],[.573,.778]],32);
      ring(red,[[.824,.61],[.884,.615],[.884,.655],[.856,.67]],32);
      strike([[-43,.58],[-41,.798],[-31,.921],[-19,.978],[0,.978],[19,.978],[31,.921],[41,.798],[43,.58],[21,.53],[-21,.53]]);
      inset(n,-19,.978,0,.978,.638,red);inset(n,0,.978,19,.978,.638,red);
      inset(n,19,.978,31,.921,.649,light);
      plate(black,n,[[-36,.729],[-28,.87],[-14,.922],[14,.922],[28,.87],[36,.729],[22,.633],[-22,.633]],.691,.044,.01,.133);
      shell([[-41,.444],[-36,.637],[-28,.757],[-10,.861],[10,.861],[28,.757],[36,.637],[41,.444],[15,.391],[-15,.391]]);
      trace(dark,[[-31,.512],[-27,.667],[-12,.786],[12,.786],[27,.667],[31,.512],[15,.574],[0,.548],[-15,.574]]);
      accent([[-28,.591],[-12,.693],[12,.693],[28,.591],[13,.746],[-13,.746]]);
      trace(light,[[-14,.704],[14,.704],[11,.734],[-11,.734]],.844);
      plate(silver,n,[[34,.524],[35,.708],[45,.852],[55,.708],[56,.524],[45,.463]],.769,.046,.01,.196);
      trace(carbon,[[39,.581],[45,.76],[51,.581],[45,.516]],.827);
      trace(light,[[43,.572],[45,.703],[47,.572],[45,.557]],.841);
      bolt(0,.59);
    }else if(rim===3){
      // A swept foil runs from the central bearing to a continuous rim.
      ring(steel,[[.571,.55],[.808,.505],[.94,.538],[.989,.586],[.996,.649],[.965,.697],[.881,.735],[.622,.782]],96);
      ring(silver,[[.866,.518],[.953,.544],[.998,.59],[.998,.638],[.989,.648]],96);
      ring(dark,[[.981,.626],[1,.635],[.996,.658],[.953,.691]],96);
      ring(gold,[[.943,.676],[.991,.669],[.962,.71],[.847,.753]],96);
      for(let i=0;i<n;i++)ring(light,[[.994,.643],[1.002,.645],[1.002,.657],[.984,.66]],12,60*i,46);
      shell([[-48,.398],[-23,.633],[-11,.731],[8,.825],[24,.895],[48,.923],[64,.919],[45,.873],[34,.812],[19,.666],[22,.501],[9,.429],[-16,.378]]);
      trace(dark,[[-33,.437],[-20,.609],[4,.771],[26,.86],[43,.882],[24,.803],[12,.674],[3,.521],[-7,.464]]);
      accent([[-34,.449],[-18,.598],[4,.741],[28,.837],[44,.881],[24,.853],[1,.772],[-20,.611]]);
      trace(light,[[-13,.527],[2,.671],[18,.775],[10,.665],[1,.561]],.841);
      plate(silver,n,[[19,.538],[25,.67],[35,.772],[51,.837],[69,.859],[60,.798],[45,.68],[39,.569]],.73,.054,.009,.197);
      plate(carbon,n,[[27,.62],[37,.751],[50,.802],[42,.72]],.793,.01,.004,.197);
      bolt(9,.558);
    }else if(rim===4){
      // Reverse-facing hooked jaws. The cut-out behind each point is open.
      strike([[-53,.513],[-27,.708],[-48,.784],[-35,.874],[-13,.964],[6,.978],[22,.944],[37,.861],[47,.784],[29,.806],[18,.77],[8,.68],[9,.517],[-15,.462]]);
      inset(n,-13,.964,6,.978,.642,red);
      inset(n,6,.978,22,.944,.648,light);
      plate(steel,n,[[-46,.787],[-34,.863],[-14,.947],[6,.956],[-10,.906],[-24,.822]],.696,.036,.009,.123);
      shell([[-49,.41],[-19,.67],[-33,.774],[-10,.872],[8,.891],[24,.865],[35,.831],[17,.825],[3,.729],[25,.604],[36,.495],[26,.425],[6,.387]]);
      accent([[-29,.77],[-9,.861],[5,.875],[15,.851],[0,.833],[-15,.753]]);
      trace(light,[[-23,.781],[-9,.845],[5,.863],[-7,.825]],.844);
      accent([[-44,.425],[-22,.654],[-6,.735],[-8,.637],[-23,.55]]);
      trace(carbon,[[1,.453],[-4,.603],[4,.661],[23,.563],[29,.474],[23,.485],[7,.51]],.82);
      trace(silver,[[6,.59],[29,.487],[13,.597],[3,.621]],.834);
      plate(silver,n,[[34,.447],[20,.701],[40,.677],[61,.584],[68,.487],[51,.521]],.734,.038,.01,.176);
      bolt(-6,.541);
    }else{
      // Two opposed wing spars with a deep notch and slotted trailing fins.
      strike([[-84,.476],[-51,.59],[-45,.78],[-31,.895],[-16,.957],[2,.977],[16,.967],[28,.94],[36,.9],[52,.773],[71,.687],[82,.539],[44,.62],[30,.581],[8,.463]]);
      inset(n,-16,.957,2,.977,.647,light);
      inset(n,2,.977,16,.967,.641,red);
      inset(n,16,.967,28,.94,.647,red);
      plate(steel,n,[[-46,.752],[-29,.877],[-14,.935],[8,.965],[-12,.89],[-25,.823]],.707,.025,.008,.12);
      shell([[-77,.427],[-38,.565],[-39,.74],[-21,.83],[-4,.886],[19,.89],[39,.819],[55,.729],[75,.615],[55,.663],[27,.717],[14,.649],[35,.57],[54,.543],[74,.424],[25,.392],[-33,.39]]);
      trace(dark,[[-59,.432],[-33,.608],[-35,.71],[-13,.739],[5,.84],[29,.851],[46,.775],[63,.692],[30,.763],[16,.727],[-4,.566],[-26,.489]]);
      accent([[-33,.578],[-21,.74],[-1,.825],[24,.833],[47,.767],[22,.869],[-1,.862],[-25,.791]]);
      trace(light,[[-17,.778],[1,.85],[17,.857],[-4,.81]],.843);
      trace(silver,[[-58,.437],[-17,.521],[7,.717],[16,.728],[6,.631],[22,.539],[-7,.563]],.833,.028);
      trace(gold,[[17,.591],[39,.503],[65,.439],[45,.519]],.822);
      plate(silver,n,[[44,.61],[82,.534],[109,.411],[87,.627],[56,.719]],.732,.046,.009,.19);
      bolt(-8,.659);
      blades=17;
      bolts(2,55,.459,.91,.68);
    }
  }else if(design){
    blades=5;
    seriesRim(skin,kit,inset,bolts);
  }else if(type===0) {
    // Offset knuckles and swept, three-piece striking faces.
    blades=5;
    const blade=[[-42,.46],[-19,.714],[-26,.775],[-15,.926],[-11,.976],[4,.968],[8,.894],[20,.945],[30,.922],[43,.88],[54,.83],[65,.774],[77,.666],[59,.665],[41,.574],[18,.484],[4,.412]];
    plate(steel,3,blade,.498,.055,.019,.104);
    plate(silver,3,blade,.56,.124,.024,.094);
    inset(3,-11,.976,4,.968,.644,light);
    inset(3,20,.945,30,.922,.641,red);
    inset(3,30,.922,43,.88,.647,red);
    plate(silver,3,[[-25,.78],[-15,.923],[-11,.965],[3,.957],[-7,.895],[-15,.782]],.7,.028,.012,.094);
    plate(steel,3,[[14,.881],[21,.927],[31,.9],[43,.856],[55,.801],[74,.68],[56,.688],[26,.79]],.704,.019,.008,.118);
    plate(dark,3,[[-44,.441],[-28,.616],[-23,.668],[-29,.71],[-18,.803],[-4,.875],[13,.9],[28,.887],[47,.829],[68,.703],[61,.672],[30,.635],[15,.546],[9,.443]],.709,.024,.017,.192);
    const wing=[[-42,.435],[-26,.616],[-15,.685],[-22,.723],[-13,.81],[-1,.87],[15,.883],[29,.865],[43,.815],[59,.728],[39,.746],[28,.715],[3,.678],[11,.621],[43,.612],[62,.572],[35,.474],[14,.412],[-4,.396]];
    plate(red,3,wing,.741,.059,.016,.218);
    plate(dark,3,[[-16,.714],[-11,.782],[1,.835],[16,.852],[36,.814],[26,.805],[13,.806],[5,.784]],.812,.005,.004,.218);
    plate(gold,3,[[-10,.763],[2,.83],[16,.846],[34,.818],[18,.826],[7,.814]],.82,.005,.003,.218);
    plate(carbon,3,[[-35,.437],[-19,.594],[-10,.621],[-3,.61],[13,.537],[34,.536],[21,.474],[7,.43]],.814,.006,.005,.218);
    plate(silver,3,[[-32,.441],[-18,.567],[-12,.59],[-5,.577],[7,.527],[19,.513],[4,.494],[-14,.506]],.823,.024,.007,.218);
    plate(gold,3,[[3,.68],[14,.628],[39,.637],[53,.654],[33,.672],[22,.667]],.766,.034,.007,.187);
    plate(light,3,[[10,.669],[17,.642],[37,.649],[24,.655]],.806,.007,.004,.187);
    for(let i=0;i<3;i++) {
      const a=i*4.8;
      plate(black,3,[[19+a,.763],[22+a,.789],[24.5+a,.786],[21.5+a,.757]],.813,.004,.004,.218);
    }
    plate(red,3,[[-28,.794],[-18,.92],[-13,.939],[-15,.952],[-23,.891],[-30,.82]],.529,.043,.008,.095);
    bolts(3,-4,.724,.866,.92);
    blades=17;
    plate(steel,3,[[47,.461],[59,.573],[76,.707],[87,.757],[91,.663],[72,.548],[57,.462]],.706,.029,.009,.156);
    plate(carbon,3,[[54,.482],[70,.58],[79,.674],[86,.693],[82,.644],[73,.552]],.742,.009,.005,.156);
    plate(light,3,[[60,.505],[72,.575],[81,.668],[75,.577]],.755,.006,.003,.156);
    bolts(3,72,.505,.829,.65);
  } else if(type===1) {
    // Broad impact shoulders, deep castellated cheeks, independent shrouds.
    body=4;
    ring(carbon,[[.621,.771],[.614,.751],[.614,.499],[.639,.471],[.692,.471]],36,0,360,true);
    ring(steel,[[.692,.471],[.847,.505],[.905,.558],[.918,.604],[.917,.674],[.86,.739],[.621,.771]],36,0,360,true);
    ring(silver,[[.852,.51],[.892,.53],[.917,.562],[.916,.583],[.904,.596]],36,0,360,true);
    ring(black,[[.903,.589],[.923,.604],[.921,.677],[.86,.741],[.692,.751]],36,0,360,true);
    ring(gold,[[.911,.621],[.927,.631],[.926,.654],[.917,.66]],48);
    const cheek=[[-28,.612],[-28,.843],[-20,.963],[-7,.976],[7,.976],[20,.963],[28,.843],[28,.612],[16,.558],[-16,.558]];
    blades=5;
    plate(steel,6,cheek,.495,.043,.022,.137);
    plate(black,6,cheek,.536,.039,.026,.137);
    plate(silver,6,cheek,.588,.113,.024,.137);
    inset(6,-7,.976,7,.976,.657,red);
    inset(6,7,.976,20,.963,.657,light);
    plate(carbon,6,[[-24,.72],[-24,.83],[-18,.929],[-6,.941],[6,.941],[18,.929],[24,.83],[24,.72],[18,.677],[-18,.677]],.726,.016,.012,.16);
    plate(red,6,[[-25,.46],[-26,.635],[-20,.786],[-11,.892],[11,.892],[20,.786],[26,.635],[25,.46],[11,.405],[-11,.405]],.744,.066,.018,.212);
    plate(dark,6,[[-22,.535],[-19,.674],[-9,.824],[9,.824],[19,.674],[22,.535],[0,.608]],.827,.004,.006,.212);
    plate(gold,6,[[-20,.555],[-9,.714],[9,.714],[20,.555],[9,.652],[-9,.652]],.834,.014,.006,.212);
    plate(carbon,6,[[-18,.451],[-12,.537],[0,.606],[12,.537],[18,.451],[0,.426]],.828,.022,.009,.212);
    plate(silver,6,[[23,.593],[24,.751],[30,.863],[36,.751],[37,.593],[30,.545]],.756,.042,.01,.12);
    plate(black,6,[[27,.7],[30,.818],[33,.7],[30,.62]],.804,.006,.005,.12);
    plate(light,6,[[28,.694],[30,.793],[32,.694],[30,.665]],.814,.006,.004,.12);
    bolts(6,0,.765,.88,.89);
  } else {
    // A thin flywheel rim carries eight overlapping turbine vanes.
    body=4;
    ring(carbon,[[.414,.812],[.402,.793],[.402,.527],[.424,.512],[.713,.489]],64);
    ring(steel,[[.713,.489],[.858,.508],[.929,.538],[.976,.58],[.98,.635],[.953,.69],[.849,.737],[.713,.754]],96);
    ring(silver,[[.785,.493],[.865,.506],[.945,.536],[.987,.574],[.997,.598],[.997,.645],[.981,.672]],96);
    ring(black,[[.985,.638],[.999,.646],[.999,.673],[.975,.69]],96);
    ring(red,[[.998,.649],[1,.653],[1,.667],[.998,.669]],96);
    ring(silver,[[.967,.675],[.991,.678],[.973,.7],[.934,.726],[.868,.744]],96);
    ring(gold,[[.963,.707],[.956,.719],[.911,.74],[.891,.74]],96);
    ring(carbon,[[.927,.72],[.894,.742],[.831,.769],[.77,.789],[.414,.812]],96);
    for(let i=0;i<8;i++) ring(light,[[.814,.771],[.838,.772],[.834,.781],[.806,.79]],6,45*i,26);
    const vane=[[-21,.425],[-12,.581],[-2,.689],[12,.79],[26,.849],[44,.864],[31,.81],[20,.726],[12,.612],[9,.448],[1,.39]];
    blades=5;
    plate(dark,8,vane,.722,.057,.016,.232);
    plate(red,8,vane,.77,.052,.012,.228);
    plate(gold,8,[[-14,.457],[-6,.579],[6,.7],[20,.779],[32,.821],[22,.759],[11,.666],[1,.543],[0,.49]],.835,.012,.004,.228);
    plate(carbon,8,[[-6,.44],[3,.56],[7,.617],[7,.493],[2,.441]],.835,.008,.005,.228);
    plate(silver,8,[[12,.501],[17,.618],[25,.727],[39,.785],[28,.688],[21,.547],[16,.485]],.785,.033,.007,.192);
    bolts(8,18,.597,.887,.65);
  }

  });
  if(design&&rim)section('adapter'+skin+'-'+rim,()=>{
    blades=5;
    seriesAdapters(skin,rim,kit);
  });
  if(skin>=5&&!design)section('armor'+skin+'-'+(rim?'mod'+rim:type),()=>{
    body=4;blades=5;
    bladeKit(skin,rim,type,kit,(idx)=>{body=idx;});
  });
  section(skin>=5?'machine-base':'cap'+type,()=>{
  // Captive center plate and engraved speed marks.
  body=3;
  blades=-1;
  ring(steel,[[0,.738],[.198,.738],[.211,.747],[.257,.747],[.283,.759],[.381,.763]],24,0,360,true);
  ring(carbon,[[0,.702],[.071,.702],[.083,.684],[.103,.671],[.153,.671],[.174,.69],[.174,.743]],8,0,360,true);
  ring(gold,[[.155,.683],[.171,.683],[.178,.691],[.178,.701],[.161,.706]],8,0,360,true);
  ring(black,[[.38,.763],[.447,.819],[.458,.892],[.437,.935],[.352,.961],[.12,.965]],18,10,360,true);
  ring(steel,[[.431,.878],[.457,.89],[.459,.916],[.416,.954],[.382,.966]],12,15,360,true);
  ring(silver,[[.447,.907],[.458,.925],[.425,.96],[.386,.979],[.355,.978]],12,15,360,true);
  if(skin>=5)return;
  ring(dark,[[.374,.947],[.398,.976],[.386,.985],[.355,.998],[.265,1.003]],24);
  ring(red,[[.353,.962],[.372,.984],[.369,1.01],[.344,1.032],[.27,1.042]],24);
  ring(black,[[.296,.993],[.322,1.01],[.325,1.035],[.289,1.055],[0,1.058]],72);
  ring(gold,[[.302,1.03],[.32,1.036],[.309,1.055],[.298,1.065],[.275,1.065],[.269,1.054]],12,15,360,true);
  ring(carbon,[[.269,1.042],[.272,1.063],[.259,1.072],[.243,1.075],[0,1.075]],64);
  ring(black,[[.25,1.07],[.243,1.077],[0,1.078]],72);
  const lockCount=type===2?4:3;
  for(let i=0;i<lockCount;i++){
    const angle=i*360/lockCount-20;
    ring(carbon,[[.319,1.013],[.36,.988],[.398,.992],[.393,1.014],[.36,1.04],[.319,1.04]],5,angle,40);
    ring(light,[[.336,1.036],[.368,1.033],[.36,1.045],[.337,1.045]],5,angle+4,32);
    for(let j=0;j<3;j++) ring(silver,[[.33,1.012],[.375,.999],[.367,1.016],[.335,1.038]],1,angle+52+j*6,2.4,true);
  }
  });
  if(skin&&skin<5) section('lightguide'+(rim?'mod':type),()=>{
    // Narrow luminous inserts follow the shape of the strike face itself.
    body=3;
    blades=5;
    ring(light,[[.258,1.07],[.262,1.074],[.256,1.078],[.247,1.078],[.246,1.074]],64);
    if(rim)return;
    if(type===0) {
      plate(light,3,[[-9,.767],[2,.827],[16,.84],[31,.819],[18,.829],[7,.812]],.828,.004,.002,.218);
      plate(light,3,[[-29,.445],[-17,.56],[-12,.581],[-6,.575],[-13,.558]],.853,.006,.002,.218);
      plate(light,3,[[-15,.915],[-11,.947],[-2,.939],[-8,.918]],.738,.005,.003,.094);
    } else if(type===1) {
      plate(light,6,[[-14,.608],[-8,.708],[8,.708],[14,.608],[8,.681],[-8,.681]],.852,.005,.002,.212);
      plate(light,6,[[-16,.839],[-11,.88],[11,.88],[16,.839],[11,.853],[-11,.853]],.826,.007,.003,.212);
    } else {
      plate(light,8,[[-8,.526],[5,.678],[19,.768],[28,.801],[21,.769],[8,.663]],.853,.004,.002,.228);
      body=4;
      for(let i=0;i<8;i++)ring(light,[[.925,.73],[.933,.739],[.91,.745],[.901,.745]],6,45*i+3,34);
    }
  });
  section(skin?'medallion'+skin+'-'+type:'crest'+type,()=>{
  body=3;
  blades=-1;
  if(design){
    seriesCrown(skin,type,kit);
  } else if(skin>=5) {
    machineCrown(skin,type,kit);
  } else if(skin===1) {
    // Eclipse. An offset obsidian lens cuts a crescent into the radiant disk.
    plate(gold,8,[[-18,.15],[-9,.18],[8,.223],[12,.173],[23,.148]],1.078,.016,.004,0,true,3);
    ring(gold,[[.14,1.079],[.178,1.091],[.176,1.1],[.159,1.104],[0,1.104]],48);
    ring(light,[[.154,1.103],[.155,1.107],[.147,1.111],[0,1.111]],48);
    ring(black,[[.136,1.107],[.143,1.111],[.135,1.116],[0,1.117]],48,0,360,false,.047,-.026);
    plate(light,1,[[-.047,-.083],[.007,.016],[.091,.054],[.04,-.022]],1.117,.002,.001,0,false);
  } else if(skin===2) {
    // Six cut ice crystals, inlaid with a smaller cyan star.
    plate(red,6,[[-21,.05],[-13,.117],[-17,.196],[0,.229],[12,.137],[19,.062],[0,.088]],1.078,.02,.004);
    plate(gold,6,[[0,.084],[0,.226],[9,.14],[11,.068]],1.101,.005,.003);
    plate(light,6,[[0,.186],[-8,.113],[-20,.062],[0,.044],[10,.08]],1.107,.006,.002);
    ring(silver,[[.063,1.091],[.071,1.109],[.045,1.115],[0,1.118]],6,0,360,true);
  } else if(skin===3) {
    // Two swept cheek pieces and a violet forehead jewel create a fox mask.
    for(const s of [-1,1]) {
      const mirror=(m,path,y,h)=>plate(m,1,path.map(([x,z])=>[x*s,z]),y,h,.003,0,false);
      mirror(gold,[[.008,.088],[.08,.072],[.171,.147],[.154,.008],[.212,-.041],[.124,-.066],[.143,-.119],[.02,-.192]],1.078,.019);
      mirror(red,[[.015,.064],[.081,.045],[.151,.123],[.126,-.01],[.179,-.04],[.095,-.055],[.111,-.107],[.023,-.174]],1.098,.008);
      mirror(black,[[.021,-.02],[.148,.046],[.086,-.072],[.026,-.095]],1.107,.004);
      mirror(light,[[.119,.014],[.068,-.056],[.037,-.064],[.049,-.027]],1.113,.003);
    }
    plate(gold,1,[[0,.159],[-.05,.09],[0,-.036],[.05,.09]],1.103,.01,.003,0,false);
  } else if(skin===4) {
    // Gilded three-point crown with a faceted ruby centerpiece.
    plate(red,1,[[-.211,.092],[-.084,.022],[0,.199],[.084,.022],[.211,.092],[.129,-.103],[0,-.142],[-.129,-.103]],1.078,.022,.005,0,false);
    plate(silver,1,[[-.206,.09],[-.084,.022],[0,.193],[.084,.022],[.206,.09],[.087,-.032],[0,.119],[-.087,-.032]],1.102,.007,.003,0,false);
    plate(gold,1,[[0,.106],[-.075,-.002],[0,-.102],[.075,-.002]],1.104,.008,.002,0,false);
    plate(light,1,[[0,.089],[-.055,-.006],[0,-.073],[-.023,-.001]],1.115,.003,.001,0,false);
    plate(red,1,[[-.129,-.126],[0,-.16],[.129,-.126],[.089,-.17],[0,-.197],[-.089,-.17]],1.079,.015,.004,0,false);
  } else if(type===0) {
    // Broken lightning spear.
    plate(gold,1,[[.133,.186],[-.022,.186],[-.16,-.033],[-.028,-.033],[-.113,-.203],[.165,.049],[.025,.049]],1.079,.045,.006,0,false);
    plate(silver,2,[[.087,-.17],[.222,-.02],[.202,-.12],[.158,-.159]],1.079,.026,.005,0,false);
  } else if(type===1){
    plate(gold,1,[[-.207,.116],[0,.203],[.207,.116],[.175,-.049],[0,-.219],[-.175,-.049]],1.079,.019,.008,0,false);
    plate(dark,1,[[-.157,.089],[0,.151],[.157,.089],[.127,-.026],[0,-.149],[-.127,-.026]],1.103,.009,.005,0,false);
    plate(silver,1,[[-.115,.071],[.115,.071],[0,-.091]],1.115,.016,.004,0,false);
  } else {
    plate(gold,3,[[0,.22],[34,.227],[67,.195],[99,.132],[120,.086],[91,.047],[68,.098],[34,.176]],1.079,.035,.006);
    ring(light,[[.042,1.076],[.04,1.103],[0,1.11]],24);
  }
  // Match the stock cap's launcher seat and final clearance for each blade.
  if(skin&&skin<5) {
    const factor=[.052,.057,.042][type]/[0,.042,.04,.041,.041][skin];
    const seat=lift+1.078;
    for(const {p,n} of sets) for(let i=0;i<p.length;i+=3){
      p[i+1]=seat+(p[i+1]-seat)*factor;
      n[i+1]/=factor;
      const inv=1/Math.hypot(n[i],n[i+1],n[i+2]);
      n[i]*=inv;n[i+1]*=inv;n[i+2]*=inv;
    }
  }
  });

  const maxRadius=Math.max(...selected.flat().filter(Boolean).map(a=>a.radius));
  for(let i=0;i<sets.length;i++){
    const {material}=sets[i];
    const blocks=selected.map(s=>s[i]).filter(Boolean);
    if(!blocks.length) continue;
    const length=blocks.reduce((sum,g)=>sum+g.p.length,0);
    const p=new Float32Array(length),n=new Float32Array(length);
    const ids=new Uint8Array(length/3);
    const idx=new Uint16Array(blocks.reduce((sum,g)=>sum+g.idx.length,0));
    const uv=material.vertexColors?new Float32Array(length*2/3):null;
    const tint=material.vertexColors?new Float32Array(length):null;
    let base=0,at=0;
    for(const g of blocks) {
      p.set(g.p,base);n.set(g.n,base);
      const first=base/3;
      for(let j=0;j<g.cuts.length;j+=2)
        ids.fill(g.cuts[j+1],first+(j?g.cuts[j-2]:0),first+g.cuts[j]);
      if(uv){uv.set(g.uv,base*2/3);tint.set(g.tint,base);}
      for(let j=0;j<g.idx.length;j++)idx[at++]=g.idx[j]+base/3;
      base+=g.p.length;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.userData.assembly=ids;
    if(uv){
      geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));
      geometry.setAttribute('color',new THREE.BufferAttribute(tint,3));
    }
    geometry.setAttribute('position',new THREE.BufferAttribute(p,3));
    geometry.setAttribute('normal',new THREE.BufferAttribute(n,3));
    geometry.setIndex(new THREE.BufferAttribute(idx,1));
    geometry.scale(1/maxRadius,1,1/maxRadius);
    geometry.computeBoundingSphere();
    const part=new THREE.Mesh(geometry,material);
    part.name=material.name;
    part.castShadow=!material.transparent;
    part.receiveShadow=true;
    root.add(part);
  }
  return root;
}

// Coatings never change a vertex or require rebuilding the plate. Bound the
// material cache so dragging a live RGB control doesn't accumulate GPU state.
const coats=new Map();
function coating(source,key,apply) {
  const id=source.id+'/'+key;
  let m=coats.get(id);
  if(m) coats.delete(id);
  else {
    m=source.clone();
    apply(m);
    if(coats.size>=112){
      const oldest=coats.keys().next().value;
      coats.get(oldest).dispose();coats.delete(oldest);
    }
  }
  coats.set(id,m);
  return m;
}
const channels={'Lacquer':0,'Inlaid enamel':0,'Anodised trim':1,'Machined edge':2,'Balance ring':2,'Light pipe':3};
function tintModel(model,colors) {
  for(const part of model.children){
    const source=part.material, name=source.name, channel=channels[name], color=colors[channel];
    if(typeof color!=='string'||!/^#[\da-f]{6}$/i.test(color))continue;
    part.material=coating(source,color,m=>{
      m.color.set(color);
      if(name==='Inlaid enamel')m.color.multiplyScalar(.21);
      else if(name==='Lacquer'){
        m.emissive.copy(m.color);m.emissiveIntensity=.057;
      }else if(channel===3){
        m.emissive.copy(m.color);m.emissiveIntensity=1.8;m.toneMapped=false;
      }
    });
  }
}
const layers=new WeakMap(), bench=new WeakMap();
// Keep vertices shared with the battle mesh. Only the triangle index list
// needs to be split for independent picking and movement in the workshop.
function split(g){
  if(layers.has(g))return layers.get(g);
  const index=g.index.array, ids=g.userData.assembly;
  const faces=Array.from({length:5},()=>[]);
  for(let i=0;i<index.length;i+=3){
    const id=ids[index[i]];
    const layer=id===0?4:id===1?3:id===2?2:id===3?0:1;
    faces[layer].push(index[i],index[i+1],index[i+2]);
  }
  const out=[];
  faces.forEach((indices,layer)=>{
    if(!indices.length)return;
    const part=new THREE.BufferGeometry();
    for(const [key,attr] of Object.entries(g.attributes))part.setAttribute(key,attr);
    part.setIndex(indices);
    part.boundingSphere=g.boundingSphere.clone();
    out.push({part,layer});
  });
  layers.set(g,out);
  return out;
}
const centerY=[1.086,.86,.639,.445,.197],travel=[1.64,.83,0,-.77,-1.398];
export function layerY(index,amount=1){
  return centerY[index]+amount*travel[index];
}
export function explodeTop(model,amount,active=-1){
  const open=Math.min(1,Math.max(0,amount));
  let state=bench.get(model);
  if(!state&&!open)return model;
  if(!state){
    state={stock:model.children.slice(),parts:[],open:0,active:-1};
    for(const original of state.stock){
      const mat=original.material;
      for(const {layer,part} of split(original.geometry)){
        const mesh=new THREE.Mesh(part,mat);
        mesh.name=original.name;mesh.userData.layer=layer;
        state.parts.push({mesh,layer,mat});
      }
    }
    bench.set(model,state);
  }
  if(!open) {
    if(state.open){
      model.clear();model.add(...state.stock);state.open=0;
    }
    return model;
  }
  if(!state.open){
    model.clear();
    for(const {mesh} of state.parts)model.add(mesh);
  }
  if(open===state.open&&active===state.active)return model;
  for(const {mesh,mat,layer} of state.parts){
    mesh.position.y=travel[layer]*open;
    if(active!==state.active){
      mesh.material=active===layer?coating(mat,'active',m=>{
        // A warm inspection light preserves the paint and machining.
        if(m.name==='Light pipe'){m.emissiveIntensity*=1.2;return}
        m.emissive.multiplyScalar(m.emissiveIntensity);
        m.color.multiplyScalar(1.12);m.envMapIntensity=1.2;
        m.emissive.add(new THREE.Color(.041,.022,.008));m.emissiveIntensity=1;
      }):mat;
    }
  }
  state.active=active;state.open=open;
  return model;
}

export function makeTop(type=0,enemy=false,bit=type,skin=0,weight=0,mods={},compact=false) {
  const core=mods?.core||0, rim=mods?.plate||0;
  const key=[type,Number(enemy),bit,skin,weight,core,rim,+compact].join('/');
  let model=templates.get(key);
  if(model) templates.delete(key);
  else model=build(type,enemy,bit,skin,weight,core,rim,compact);
  templates.set(key,model);
  // Evict only combined GPU buffers. Shared finishes and source shapes stay
  // live, and active clones retain their CPU buffers for automatic re-upload.
  if(templates.size>limit){
    const oldest=templates.keys().next().value;
    for(const mesh of templates.get(oldest).children){
      for(const {part} of layers.get(mesh.geometry)||[])part.dispose();
      mesh.geometry.dispose();
    }
    templates.delete(oldest);
  }
  const copy=model.clone();
  if(mods?.colors)tintModel(copy,mods.colors);
  return copy;
}
