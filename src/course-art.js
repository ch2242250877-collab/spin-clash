import * as T from 'three';
import {bowlY} from './airfield.js';
import {MAG,ICE,TIDE,closest,station,bridgeHeight} from './course-motion.js';

const tau=2*Math.PI;
const polar=(a,r,h)=>[r*Math.sin(a),h,r*Math.cos(a)];
const surface=(r,h=0)=>[r,bowlY(0,r)+h];

// Textured inserts just below the raised machinery. The fine lines here
// are deliberately darker than the world-space light sources and trails.
export function paintExtra(p,rnd,type){
  const {c,arc,round,gradient,box,poly}=p;
  const n=type-6;
  const inks=[
    ['#463356','#231f36','#12131f','#9f81b3','#db70cc'],
    ['#769cb3','#415f7b','#18394e','#b2dcfa','#82f2ff'],
    ['#254052','#153647','#0d2229','#549b99','#f1a453']
  ][n];
  gradient([[0,inks[0]],[.44,inks[1]],[1,inks[2]]]);
  for(let i=0;i<1400;i++){
    const a=rnd()*tau;
    arc(994*Math.sqrt(rnd()),i%2?'#a2cfff0d':'#20273913',.6+rnd()*1.4,a,a+.76*rnd());
  }
  if(n===1){
    // Sealed microfissures in laminated ice below the steel runners.
    for(let i=0;i<68;i++){
      const a=rnd()*tau,r=738+rnd()*260;
      let x=Math.sin(a)*r,y=Math.cos(a)*r;
      c.beginPath();c.moveTo(x,y);
      for(let j=0;j<4;j++){
        const b=a+1.8*(rnd()-.5),length=7+57*rnd();
        x-=length*Math.sin(b);y-=length*Math.cos(b);c.lineTo(x,y);
      }
      c.lineWidth=.9+rnd()*2.3;c.strokeStyle='#b7ecff4a';c.stroke();
    }
  }
  arc(941,'#0e1522c4',55);arc(967,inks[3],4);
  round(n===2?12:16,(i,step)=>{
    arc(924,inks[3]+'98',4,.04,step-.04);
    arc(945,inks[4],8,0,.046);
    for(const y of [881,908]){
      arc(6,'#091320',5,0,tau,0,y);arc(4,inks[3],3,0,3,0,y);
    }
    box(-1.7,693,3.4,175,'#111a2dad');box(2,693,2,175,'#c7d8f13b');
  });
  if(n===0){
    round(8,(_,step)=>{
      arc(384,'#c4c8fb27',2,.023,step-.023);
      arc(479,'#906dae69',3,.007,step-.007);
      box(-2,196,4,355,'#10152188');
      poly([[0,746],[41,778],[0,763],[-41,778]],'#af99cf8c');
      arc(794,'#9284ac3d',2,.08,step-.08);
    });
    arc(96,'#121221',186);arc(168,'#93628f',5);arc(188,'#db99ff87',2.5);
    round(3,()=>{
      poly([[0,-125],[86,-21],[42,-30],[-8,-84],[-52,-26],[-103,-22]],'#ccaef1');
      poly([[0,-67],[31,-29],[-26,-32]],'#d476d7');
    });
  }else if(n===1){
    arc(102,'#152e48c0',184);arc(186,'#89bdd2',5);
    round(6,(_,step)=>{
      arc(157,'#bdeeff',3,.04,step-.04);
      poly([[0,19],[7,45],[42,72],[38,84],[9,66],[8,116],[-8,116],[-9,66],[-38,84],[-42,72],[-7,45]],'#badfee');
      poly([[0,148],[14,122],[-14,122]],'#5ccdf7');
    });
    round(4,(_,step)=>{
      arc(748,'#19324e92',12,.054,step-.054);
      arc(763,'#bddcef85',4,.08,step-.08);
      for(const x of [-81,81])box(x,520,3,210,'#91c1d8aa');
    });
  }else{
    arc(357,'#528583',9);arc(374,'#70ae994f',3);
    round(6,(_,step)=>{
      arc(763,'#68a59b6b',3,.09,step-.09);
      c.beginPath();c.moveTo(0,385);c.bezierCurveTo(207,545,267,580,175,836);
      c.lineWidth=6;c.strokeStyle='#11212f';c.stroke();
      c.translate(-5,1);c.lineWidth=3;c.strokeStyle='#acdcdb60';c.stroke();
      c.translate(5,-1);
      box(-24,733,48,12,'#bc8741');box(-17,715,34,6,'#dcc896');
    });
  }
}

function meshBand(kit,material,u,v,point){
  const g=new T.PlaneGeometry(1,1,u,v),p=g.attributes.position;
  for(let j=0;j<=v;j++)for(let i=0;i<=u;i++)p.setXYZ(j*(u+1)+i,...point(i/u,j/v));
  g.computeVertexNormals();kit.put(material,g);
}
function ring(kit,m,a,r,y,major,minor,tilt=0,x=0,segments=30){
  kit.put(m,new T.TorusGeometry(major,minor,6,segments)
    .rotateX(tilt-Math.PI/2).translate(x,y,r).rotateY(a));
}
// Localised discharges share two particle banks. A bank belongs to one
// player, so two simultaneous launches cannot erase each other's feedback.
function pulse(kit,type,ink){
  const N=38,bank=new T.BufferGeometry(),p=new T.BufferAttribute(new Float32Array(N*6),3);
  const col=new T.BufferAttribute(new Float32Array(N*8),4);
  bank.setAttribute('position',p);bank.setAttribute('color',col);
  const mat=new T.PointsMaterial({size:type===7?.076:.098,vertexColors:true,toneMapped:false,
    transparent:true,depthWrite:false,blending:T.AdditiveBlending});
  const obj=new T.Points(bank,mat);obj.frustumCulled=false;obj.visible=false;kit.group.add(obj);
  const rgb=new T.Color(ink),slots=[null,null];
  kit.fire=(e,t)=>{
    if(!e.feature||e.arena!==type)return;
    const module=type===6?MAG:TIDE;
    const phi=station(module,closest(module,e.x,e.z));
    const [x,,z]=type===7?[e.x,0,0]:polar(phi,module.radius,0);
    slots[e.actor]={x,z,t};
    obj.visible=true;
  };
  kit.rotations.push(t=>{
    if(!obj.visible)return;
    let active=false;
    for(let i=0;i<2;i++){
      const slot=slots[i];
      if(!slot)continue;
      const {x,z}=slot,u=(t-slot.t)/(type===8?.46:.36);
      if(u>=1)slots[i]=null;else active=true;
      for(let j=0;j<N;j++){
        const a=j*2.39996,w=(j*19%37)/37,k=j+N*i;
        const r=type===6?.62+.27*u:type===7?u*w*1.55:.15+w*(.46+.36*u);
        let h=type===6?u*(1.6+.65*w):u*(2.7+2*w)*(1-.91*u);
        p.setXYZ(k,x+Math.sin(a)*r,bowlY(x,z)+.144+h+(type===7?bridgeHeight(x,0):0),z+Math.cos(a)*r);
        col.setXYZW(k,rgb.r,rgb.g,rgb.b,Math.max(0,1-u*u)*(.48+.45*w));
      }
    }
    p.needsUpdate=col.needsUpdate=true;obj.visible=active;
  });
}

export function maglev(k){
  const {lip,drum,block,metal,led,float}=k;
  const steel=metal(0x887fa2,1,.73,.45),dark=metal(0x211e33,1,.65,.64),carbon=metal(0x34304c,1,.53,.63);
  const alloy=metal(0xccc6d5,1,.77,.39),coil=metal(0xbc694f,1,.68,.48);
  const rose=led(0xff54ae),uv=led(0x9279ec),bright=led(0xe7ceff);
  const runner=float(led(0xf6c5fb),1.53),{count,radius:r,width}=MAG;
  lip(carbon,[surface(r-width*.5,.018),surface(r,.018),surface(r+width*.5,.018)],32,.993);
  for(const s of [-1,1]){
    const edge=r+s*width*.5;
    lip(steel,[surface(edge-.085,.041),surface(edge,.07),surface(edge+.085,.041)]);
    lip(uv,[surface(edge-.024,.074),surface(edge+.024,.074)]);
    lip(runner,[surface(edge-.037,.087),surface(edge+.037,.087)],5,.099);
    lip(rose,[surface(r+.35*s,.038),surface(r+.39*s,.038)],8,.63,-.315);
  }
  lip(steel,[[11.38,1.79],[11.67,2.14],[12.27,2.14],[12.46,1.73]],24,.976);
  lip(uv,[[11.409,1.918],[11.529,2.071]],24,.87,.062);
  lip(rose,[[13.49,1.59],[13.51,1.884]],8,.53,.235);
  for(let i=0;i<count;i++){
    const a=station(MAG,i),h=bowlY(r,0),tilt=-Math.atan(r*.025);
    drum(dark,a,r,h+.027,1.47,.059,tilt,0,28);
    ring(k,steel,a,r,h+.061,.69,.046,tilt);
    for(let j=0;j<3;j++)ring(k,j===1?rose:coil,a,r,h+.071,.57-.105*j,.033,tilt);
    drum(carbon,a,r,h+.073,.582,.05,tilt,0,8);
    ring(k,uv,a,r,h+.104,.22,.023,tilt,0,14);
    for(const sign of [-1,1]){
      const b=a+sign*.092;
      block(dark,[.69,.42,1.69],b,12.24,2.12);
      block(alloy,[.47,.11,1.48],b,12.26,2.37,-.16);
      block(rose,[.07,.045,1.18],b,12.28,2.466,-.16);
    }
    // Horizontal copper windings in slotted yokes, with a captive busbar.
    block(dark,[2.97,.3,2.22],a,12.63,1.9);
    block(carbon,[1.72,.96,1.69],a,12.48,2.433);
    block(dark,[2.37,.73,.57],a,11.56,2.468);
    block(rose,[1.87,.127,.033],a,11.256,2.5);
    block(alloy,[1.77,.116,.396],a,11.61,2.914);
    for(let j=-3;j<=3;j++){
      k.put(coil,new T.TorusGeometry(.451,.063,6,18).rotateY(Math.PI*.5).translate(j*.212,2.632,12.49).rotateY(a));
    }
    for(const side of [-1,1]){
      block(steel,[.3,.91,1.49],a,12.493,2.663,0,0,side*.847);
      block(uv,[.133,.044,1.2],a,12.493,3.133,0,0,side*.847);
    }
    block(bright,[.266,.038,.134],a,11.61,2.981);
  }
  pulse(k,6,0xff9cff);
}

export function iceBridge(k){
  const {lip,drum,block,metal,led}=k;
  const chrome=metal(0x9ebbcf,1,.76,.37),navy=metal(0x163650,1,.58,.56);
  const ice=metal(0x8fb8cd,1,.23,.31),flake=metal(0xbedef4,1,.25,.26);
  const blue=metal(0x356098,1,.47,.41),cyan=led(0x88e8ff),white=led(0xd7faff);
  const {lane,half,run}=ICE;
  const deck=(x,z,h)=>[x,bowlY(x,z)+bridgeHeight(x,z)+h,z];
  for(const laneSide of [-1,1]){
    const x=lane*laneSide;
    for(const sign of [-1,1]){
      const strip=(mat,offset,width,h,steps=2)=>{
        meshBand(k,mat,steps,20,(u,v)=>deck(x+offset+sign*(u-.5)*width,sign*v*run,h));
      };
      strip(ice,0,2*half,.013,32);
      strip(flake,0,1.85,.022,8);
      for(const s of [-1,1]){
        strip(navy,s*1.095,.29,.04,4);
        strip(chrome,s*1.222,.063,.062);
        strip(cyan,s*1.057,.067,.058);
        strip(blue,s*1.648,.25,.045,4);
        strip(chrome,s*1.56,.062,.061);
        for(let j=0;j<3;j++){
          meshBand(k,blue,6,1,(u,v)=>deck(x+sign*s*u*.67,sign*(.61+j*1.48+u*.45+s*v*.15),.044));
        }
        for(let j=0;j<7;j++){
          const z=sign*(.32+.78*j);
          const [px,h,pz]=deck(x+s*.82,z,.027);
          drum(chrome,0,pz,h,.084,.037,0,px,6);
        }
      }
      meshBand(k,navy,12,1,(u,v)=>deck(x+sign*(u-.5)*1.96,sign*v*.216,.061));
      meshBand(k,white,12,1,(u,v)=>deck(x+sign*(u-.5)*1.84,sign*(.112+v*.061),.083));
    }
    // Serrated steel at the summit marks the actual takeoff line.
    for(let i=-3;i<=3;i++){
      const [cx,y]=deck(x+i*.252,0,.062);
      block(i%2?blue:chrome,[.217,.045,.127],0,0,y,0,0,cx);
    }
  }
  lip(navy,[[11.17,1.72],[11.52,2.24],[12.87,2.24],[13.58,1.8]],24,.984);
  lip(chrome,[[11.15,1.77],[11.38,2.17],[11.52,2.27]],24,.92,.04);
  lip(cyan,[[11.23,1.941],[11.29,2.049]],12,.75,.125);
  lip(blue,[[13.4,1.8],[13.66,1.97],[13.74,1.75]],12,.96,.02);
  // Machined prismatic shields alternate with short facets of frosted glass.
  for(let i=0;i<12;i++){
    const a=i*tau/12;
    block(navy,[3.44,.34,1.52],a,12.44,2.32);
    for(let j=-2;j<=2;j++){
      const height=1.06-.232*Math.abs(j);
      const g=new T.CylinderGeometry(.188,.507,height,5,1,false);
      const p=g.attributes.position;
      for(let id=0;id<p.count;id++)if(p.getY(id)>0)
        p.setXYZ(id,p.getX(id)+j*.112,p.getY(id)+p.getZ(id)*.53,p.getZ(id)+.26);
      g.computeVertexNormals();
      k.put(j===0?flake:Math.abs(j)===1?ice:blue,g.translate(j*.633,2.385+.5*height,12.455).rotateY(a));
    }
    block(blue,[3.49,.41,.33],a,11.66,2.424);
    block(chrome,[3.52,.07,.36],a,11.66,2.644);
    for(const s of [-1,1]){
      block(white,[.68,.079,.043],a,11.491,2.452,0,0,s*.933);
      block(chrome,[.3,.35,1.38],a,12.467,2.447,0,0,s*1.64);
    }
    drum(navy,a+tau/24,12.35,2.31,1.39,.33,0,0,8);
    drum(chrome,a+tau/24,12.35,2.54,1.12,.164,0,0,8);
    ring(k,cyan,a+tau/24,12.35,2.633,.357,.047,0,0,8);
  }
  pulse(k,7,0xc3edff);
}

export function tidal(k){
  const {lip,drum,block,metal,led,float,pipe}=k;
  const steel=metal(0x7a979b,1,.72,.49),deep=metal(0x142d39,1,.56,.66),teal=metal(0x266260,1,.47,.53);
  const orange=metal(0xdb6a22,1,.33,.6),foam=led(0x81e7da),amber=led(0xffb653);
  const paddles=float(metal(0x398888,1,.57,.46),3.42),rims=float(metal(0x99c6c4,1,.72,.44),3.42);
  const {radius:r,turbine,count}=TIDE;
  lip(deep,[surface(.001,.021),surface(1,.021),surface(2,.021),surface(turbine,.021)]);
  lip(steel,[surface(turbine-.18,.036),surface(turbine-.09,.097),surface(turbine,.04)]);
  lip(foam,[surface(turbine-.077,.101),surface(turbine-.026,.071)],24,.54);
  for(let i=0;i<8;i++){
    const vane=(m,begin,span,height)=>meshBand(k,m,5,18,(u,v)=>{
      const rad=.74+2.33*v;
      return polar(i*tau/8-.91*v+begin+span*u,rad,bowlY(0,rad)+height+.022*Math.sin(u*Math.PI));
    });
    vane(paddles,0,.57,.054);vane(rims,.516,.054,.094);
  }
  drum(steel,0,0,.07,1.94,.116,0,0,32);
  drum(teal,0,0,.145,1.53,.055,0,0,24);
  ring(k,foam,0,0,.17,.572,.039);
  drum(orange,0,0,.187,.68,.077,0,0,6);
  lip(deep,[[11.21,1.81],[11.65,2.37],[12.61,2.37],[13.29,1.71]],24,.96,.02);
  lip(steel,[[11.16,1.79],[11.49,2.29],[11.67,2.37]],12,.93,.035);
  lip(teal,[[13.28,1.6],[13.44,2.04],[13.71,1.79]],12,.96,.02);
  lip(amber,[[11.23,1.96],[11.316,2.08]],24,.61,.195);
  for(let i=0;i<count;i++){
    const a=station(TIDE,i),h=bowlY(r,0),tilt=-Math.atan(r*.025);
    drum(deep,a,r,h+.047,2*TIDE.jet,.084,tilt,0,32);
    ring(k,steel,a,r,h+.074,1.012,.073,tilt);
    ring(k,orange,a,r,h+.083,.891,.044,tilt);
    ring(k,foam,a,r,h+.11,.562,.044,tilt);
    drum(teal,a,r,h+.084,.875,.106,tilt,0,12);
    for(let j=-2;j<=2;j++)block(steel,[.067,.053,.665-j*j*.062],a,r,h+.148,tilt,0,j*.137);
    for(let j=0;j<8;j++){
      const phi=j*tau/8,u=Math.sin(phi)*.745,v=Math.cos(phi)*.745;
      drum(steel,a,r+v,h+.112-v*tilt,.116,.041,tilt,u,6);
    }
    // A pressure drum and the two return hoses sit directly behind each jet.
    drum(deep,a,12.467,2.41,2.612,.61,0,0,24);
    drum(orange,a,12.467,2.748,2.293,.35,0,0,16);
    drum(steel,a,12.467,3.038,2.109,.289,0,0,16);
    ring(k,deep,a,12.467,3.191,.782,.083);
    drum(teal,a,12.467,3.196,1.333,.093,0,0,16);
    ring(k,foam,a,12.467,3.252,.46,.043,0,0,24);
    for(const s of [-1,1]){
      for(const q of [-1,1]){
        const line=[[.078,2.63],[.14,2.94],[.228,2.91],[.274,2.39]]
          .map(([da,y])=>new T.Vector3(...polar(a+s*da,12.34+q*.3,y)));
        pipe(q===1?teal:steel,line,.386,14);
      }
      block(deep,[.33,.62,1.717],a+s*.188,12.37,2.659);
      block(orange,[.261,.114,1.56],a+s*.188,12.37,3.102);
    }
    for(let j=-2;j<=2;j++){
      const b=a+tau/(2*count)+.078*j;
      block(teal,[.79,.419,1.217],b,12.343,2.477,.183);
      block(steel,[.68,.114,1.19],b,12.343,2.719,.183);
      block(foam,[.44,.07,.064],b,11.722,2.62);
    }
  }
  pulse(k,8,0x84fffb);
}
