import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {SKY, VOLCANO, STORM, rampY, bowlY} from './airfield.js';
import {mill,finishMetal} from './airmetal.js';
import {maglev,iceBridge,tidal} from './course-art.js';
const tau=Math.PI*2;
export function buildCourse(type,parent){
  const group=new T.Group();parent.add(group);
  const queue=new Map(),movement=[],ghost=type===3;
  function put(material,geometry){
    if(!queue.has(material))queue.set(material,[]);
    queue.get(material).push(geometry);
  }
  const lip=(material,pts,count=1,fraction=1,shift=0)=>{
    const line=pts.map(p=>new T.Vector2(...p));
    const n=Math.max(2,Math.round(200*fraction/count));
    for(let j=0;j<count;j++)put(material,new T.LatheGeometry(line,n,tau*(j+shift)/count,tau*fraction/count));
  };
  const block=(material,size,a,r,y,tilt=0,yaw=0,x=0)=>{
    put(material,new T.BoxGeometry(...size).rotateX(tilt).rotateY(yaw).translate(x,y,r).rotateY(a));
  };
  const drum=(material,a,r,y,diam,h,tilt=0,x=0,n=12)=>{
    put(material,new T.CylinderGeometry(diam/2,diam/2,h,n).rotateX(tilt).translate(x,y,r).rotateY(a));
  };
  const pipe=(material,path,diam,steps=20)=>{
    const spline=new T.CatmullRomCurve3(path);
    put(material,new T.TubeGeometry(spline,steps,diam/2,10));
  };
  const params={side:T.DoubleSide,transparent:ghost,depthWrite:!ghost};
  const metal=(color,opacity=1,metalness=.65,roughness=.36)=>new T.MeshStandardMaterial({color,...params,opacity,metalness,roughness});
  const led=(color,opacity=1)=>new T.MeshBasicMaterial({color,...params,opacity,transparent:ghost||opacity<1,depthWrite:!ghost&&opacity===1,toneMapped:false});
  const float=(material,rate)=>{
    movement.push((mesh)=>{if(mesh.material===material)rotations.push(t=>mesh.rotation.y=rate*t)});
    return material;
  };
  const rotations=[];
  const kit={put,lip,block,drum,pipe,metal,led,float,group,rotations};
  [viaduct,foundry,vortex,maglev,iceBridge,tidal][type-3](kit);
  for(const [m,batch] of queue){
    if(ghost)fadeNearEdge(m);
    const body=new T.Mesh(mergeGeometries(batch),m);
    if(m.isMeshStandardMaterial&&m.opacity>.5){
      finishMetal(m,type);mill(body.geometry);
    }
    if(m.transparent){m.forceSinglePass=true;body.renderOrder=m.isMeshBasicMaterial?4:m.opacity<.65?2:3}
    group.add(body);batch.forEach(g=>g.dispose());
    for(const attach of movement)attach(body);
  }
  queue.clear();
  movement.length=0;
  return {group,fire:kit.fire,tick(t){for(const fn of rotations)fn(t)}};
}

function fadeNearEdge(m){
  // Fade the near arch fragment by fragment. The rail remains visible on
  // the opposite side even during a low, orbiting finish shot.
  m.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 vArch;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nvArch=(modelMatrix*vec4(transformed,1.0)).xyz;');
    shader.fragmentShader='varying vec3 vArch;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float front=dot(normalize(vArch.xz),normalize(cameraPosition.xz+vec2(.0001)));
      float high=smoothstep(6.0,18.0,cameraPosition.y);
      float distFade=smoothstep(1.3,7.0,length(cameraPosition-vArch));
      diffuseColor.a *= distFade*(1.0-smoothstep(.09,.95,front)*mix(.94,.64,high));
      #include <opaque_fragment>`);
  };
}

function viaduct(kit){
  const {lip,block,drum,metal,led,float}=kit;
  const navy=metal(0x284155,.96,.67,.54),white=metal(0xc8e5f5,.94,.56,.48),glass=metal(0x73e4ff,.24,.15,.18);
  const ice=led(0xe4faff,.86),cyan=led(0x0bf3ff,.92),copper=led(0xffad47,.93);
  const beam=float(led(0xefffff,.95),-.78),t=SKY.y,r=SKY.radius;
  const a=r-1.05,b=r+1.09;
  // Acrylic track, inner chamfer, shoulder, raised transparent safety screen.
  lip(glass,[[a,t+.22],[a+.11,t+.12],[r-.6,t+.035],[r,t],[r+.65,t+.03],[b-.14,t+.16],[b,t+.4],[b+.13,t+.96],[b+.09,t+1.035],[b+.03,t+1.06]]);
  lip(glass,[[a,t+.2],[a-.04,t+.09],[a+.04,t-.055],[a+.48,t-.14],[b-.25,t-.16],[b+.13,t],[b+.19,t+.23],[b+.2,t+.97]]);
  lip(ice,[[b+.18,t+1.03],[b+.12,t+1.1],[b+.038,t+1.06]],12,.978);
  lip(cyan,[[b+.182,t+.9],[b+.17,t+.82]],12,.96);
  lip(white,[[a+.09,t+.16],[a+.02,t+.25],[a-.06,t+.19],[a-.04,t+.115]]);
  lip(cyan,[[a-.05,t+.117],[a+.014,t-.015]]);
  lip(ice,[[r-.7,t+.066],[r-.665,t+.066]]);
  lip(ice,[[r+.66,t+.066],[r+.69,t+.066]]);
  lip(navy,[[b+.15,t+.23],[b-.12,t+.155],[b-.23,t+.092],[b-.185,t-.061],[b+.08,t-.103]],36,.976);
  lip(cyan,[[b-.178,t+.117],[b-.228,t+.077]],36,.78,.11);
  lip(beam,[[b-.194,t+.132],[b-.245,t+.062]],4,.27,.28);
  lip(beam,[[a+.021,t+.266],[a-.081,t+.186]],4,.145,.13);
  lip(copper,[[b+.14,t+.265],[b-.06,t+.21]],12,.156,.422);
  lip(white,[[b+.12,t+.235],[b+.26,t+.12],[b+.14,t-.081],[b+.05,t-.111]],24,.932);
  lip(navy,[[b+.24,t+.11],[b+.29,t-.12],[b+.14,t-.23],[b-.23,t-.17]],24,.955);
  lip(ice,[[b+.28,t-.078],[b+.26,t-.136]],24,.79,.08);
  lip(cyan,[[a+.01,t-.08],[a+.185,t-.109]],36,.76,.13);
  lip(navy,[[a-.075,t+.113],[a-.077,t-.005],[a+.13,t-.121],[a+.38,t-.125]],36,.98);
  lip(ice,[[a-.079,t+.063],[a-.079,t+.017]],36,.74,.13);
  // Outriggers, tension beams and lateral joints. Open spans give a clear
  // view of both the lower bowl and the dedicated upper lane.
  for(let j=0;j<12;j++){
    const phi=tau*(j+.5)/12;
    block(navy,[.58,.17,1.39],phi,10.91,2.07);
    block(white,[.36,2.33,.38],phi,10.36,3,-.523);
    block(navy,[.19,2.3,.26],phi,10.22,2.94,-.54);
    block(cyan,[.079,1.81,.052],phi,10.06,2.89,-.54);
    block(white,[.218,.16,1.68],phi,9.59,3.79,-.145);
    block(navy,[.38,.15,2.05],phi,9.01,3.65,-.105);
    for(const side of [-1,1]){
      drum(white,phi,10.63,2.58,.119,1.27,-.515,.264*side,8);
      drum(navy,phi,10.12,3.47,.155,1.08,-.515,.264*side,8);
      drum(ice,phi,10.29,3.19,.171,.096,-.515,.264*side,8);
      block(navy,[.083,.13,1.72],phi,9.92,3.71,-.044,.63*side,.78*side);
      block(cyan,[.044,.025,1.68],phi,9.92,3.635,-.044,.63*side,.78*side);
      block(navy,[.168,.115,1.05],phi,11,2.06,0,0,side*.489);
      block(ice,[.068,.022,.885],phi,11,2.12,0,0,side*.489);
    }
    block(navy,[.25,1.12,.17],phi,b+.09,4.48,.13);
    block(copper,[.134,.5,.055],phi,b-.003,4.4,.13);
    block(ice,[.225,.095,.25],phi,b+.185,5.043);
    for(let i=-1;i<=1;i++){
      const z=i*.19,mark=j%3===0?cyan:ice;
      block(mark,[.099,.016,.42],phi,r+.157,t+.043,0,-.54,z);
      block(mark,[.099,.016,.42],phi,r-.157,t+.043,0,.54,z);
    }
  }
  // Optical distortion from the curved shoulder connecting both decks.
  lip(glass,[[9.93,1.49],[10.06,1.72],[10.21,2.28],[10.13,2.83],[9.95,3.21],[9.35,3.88]],6,.35,.33);
  lip(ice,[[9.967,3.2],[9.9,3.27]],6,.27,.368);
  lip(copper,[[9.98,2.44],[9.982,2.578]],6,.21,.39);
  // Runway lights just above the launch line and the floor badge.
  lip(cyan,[[7.24,.68],[7.186,.669]],12,.88,.06);
  lip(ice,[[2.102,.077],[2.067,.077]],12,.89,.05);
  lip(beam,[[7.28,.691],[7.19,.69]],4,.17,.09);
  glowRings(kit,[[2.09,.036,.43],[7.22,.05,.62],[9.41,.072,.56]],0x0acbff,.16,3.6);
}

function strip(kit,material,cols,rows,point){
  const g=new T.PlaneGeometry(1,1,cols,rows),pos=g.attributes.position;
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++)pos.setXYZ(j*(cols+1)+i,...point(i/cols,j/rows));
  g.computeVertexNormals();
  kit.put(material,g);
}

function glowRings(kit,stations,col,intensity,frequency){
  // A very soft wash on adjacent floor panels. All rings share one draw.
  const mat=kit.led(col,.36);mat.blending=T.AdditiveBlending;
  mat.vertexColors=true;
  for(const [radius,y,half] of stations){
    const line=Array.from({length:15},(_,j)=>{
      const r=radius+half*(j/7-1);
      return new T.Vector2(r,bowlY(0,r)+y);
    });
    const gl=new T.LatheGeometry(line,128),a=new Float32Array(gl.attributes.position.count*3);
    for(let i=0;i<a.length/3;i++){
      const k=Math.max(0,1-Math.abs(i%15-7)/7)**2;
      a.fill(k,i*3,i*3+3);
    }
    gl.setAttribute('color',new T.BufferAttribute(a,3));
    kit.put(mat,gl);
  }
  kit.rotations.push(t=>mat.opacity=intensity*(.8+.2*Math.sin(t*frequency)));
}

function foundry(kit){
  const {lip,block,drum,metal,led,rotations}=kit;
  const basalt=metal(0x392f2b,1,.47,.88),tungsten=metal(0x706861,1,.76,.64);
  const ferrous=metal(0x545049,1,.47,.83),dark=metal(0x211a15,1,.76,.67),ochre=metal(0xc88449,1,.21,.83);
  const red=led(0x84361f),gold=led(0xf29451),melt=led(0xc65826),hot=led(0xfeb36b);
  const {toe,inner,outer,spread,angles}=VOLCANO;
  rotations.push(t=>melt.color.setRGB(.50,.093+.016*Math.sin(t*2.8),.016));
  const polar=(a,r,h)=>[r*Math.sin(a),bowlY(0,r)+rampY(r,Math.abs(a-local))+h,r*Math.cos(a)];
  let local=0;
  // Every profile samples the same slope and edge taper as the integrator.
  function band(col,lo,hi,la,ra,h=.013,n=32,m=1){
    strip(kit,col,n,m,(u,v)=>polar(local+la+(ra-la)*u,lo+(hi-lo)*v,h));
  }
  for(const a of angles){
    local=a;
    for(const [lo,hi,steps] of [[toe,inner,3],[inner,outer,12]]){
      band(dark,lo,hi,-spread,spread,.008,42,steps);
      for(const sign of [-1,1]){
        band(tungsten,lo,hi,sign*.25,sign*.267,.031,2,steps);
        band(melt,lo,hi,sign*.286,sign*.307,.027,2,steps);
        band(red,lo,hi,sign*.384,sign*.399,.021,2,steps);
      }
    }
    // Keep a broad, clear arrow on the tread. The shallow steel inserts
    // follow the same radial slope as the active surface under the tip.
    band(ferrous,inner,outer,-.25,.25,.021,28,16);
    band(basalt,toe,inner,-.25,.25,.021,24,4);
    // Raised takeoff cap wraps both sides of the crest. A single strip
    // across this change of gradient would cut into the underlying plate.
    for(const [r,s] of [[inner-.052,inner],[inner,inner+.064]]){
      band(gold,r,s,-.267,.267,.042);
      band(hot,r,s,-.173,.173,.053);
    }
    // Cast pockets in the vertical risers reveal the hot core behind
    // the cooling fins, keeping the strongest light below the raceway.
    band(dark,3.49,3.88,-.212,.212,.036,22,3);
    band(tungsten,3.87,3.90,-.216,.216,.042,22);
    for(let j=-3;j<=3;j++){
      const offset=j*.055;
      band(red,3.53,3.85,offset-.018,offset+.018,.052,2);
      band(melt,3.58,3.82,offset-.011,offset+.011,.068,2);
      band(tungsten,3.51,3.86,offset+.017,offset+.024,.07,1);
    }
    for(const sign of [-1,1]){
      const stripe=(col,h,w)=>strip(kit,col,14,1,(u,v)=>polar(a+.175*u*sign,4.86+.4*u+w*v,h));
      stripe(dark,.045,.28);stripe(ochre,.06,.16);
      // The edge cassettes frame the usable takeoff width. Fasteners sit
      // perpendicular to the incline, with their heads inside the bezels.
      const rim=(m,l,r,lo,hi,y)=>band(m,l,r,sign*lo,sign*hi,y,2,9);
      rim(dark,4.08,7.05,.184,.247,.034);
      rim(tungsten,4.12,7.01,.191,.241,.045);
      rim(dark,4.59,6.51,.198,.234,.056);
      for(const r of [4.66,5.29,5.92]){
        rim(melt,r,r+.47,.207,.225,.068);
      }
      for(const r of [4.32,6.79]){
        const at=a+sign*.216,tilt=Math.atan(VOLCANO.height/(outer-inner)-.025*r);
        const h=polar(at,r,.045)[1];
        drum(dark,at,r,h,.173,.034,tilt,0,10);
        drum(ochre,at,r,h+.025,.116,.036,tilt,0,6);
        drum(dark,at,r,h+.044,.054,.014,tilt,0,6);
      }
    }
    // Recessed traction grooves taper at each end; the centre stays free
    // of racing stripes so a fast approach reads as one motion.
    band(basalt,5.99,6.94,-.168,.168,.031,20,5);
    for(let k=0;k<4;k++){
      const r=6.085+.212*k,w=.15-k*.004;
      strip(kit,dark,16,1,(u,v)=>polar(a+w*(u*2-1),r+.106*v+.042*Math.abs(2*u-1),.045));
      strip(kit,tungsten,16,1,(u,v)=>polar(a+w*(u*2-1),r+.037*v+.042*Math.abs(2*u-1),.059-.01*v));
    }
  }
  // Bolted heat shields and four pressure relief stacks around the ring.
  lip(basalt,[[12.27,1.53],[12.44,1.94],[13.45,2.08],[13.61,1.43]],32,.89);
  lip(melt,[[12.56,1.83],[12.44,1.67]],32,.944);
  lip(red,[[13.62,1.47],[13.58,1.9]],8,.78);
  for(let i=0;i<4;i++){
    const a=i*tau/4;
    for(let j=-1;j<=1;j++){
      const p=a+.065*j;
      const h=.6+.76*(1-.3*Math.abs(j));
      block(dark,[.53,h,.74],p,12.12,1.9+h*.49,-.17);
      block(ferrous,[.61,.33,.79],p,12.05,2.08);
      block(melt,[.21,h*.73,.08],p,11.75,1.79+h*.49,-.17);
      block(tungsten,[.57,.13,.82],p,12-.12*h,1.92+h,-.17);
      for(let k=0;k<3;k++){
        block(dark,[.071,.038,.51],p,12-.12*h,2.001+h,-.17,0,(k-1)*.14);
      }
    }
    for(const d of [-1,1]){
      // Plated exhaust mufflers, black recesses and a hot inner throat.
      const p=a+.221*d;
      drum(ferrous,p,12.46,2.18,.85,1.19);
      drum(tungsten,p,12.46,2.75,.935,.175);
      drum(dark,p,12.46,2.847,.77,.029);
      drum(melt,p,12.46,2.865,.477,.023);
      drum(dark,p,12.46,2.884,.382,.028);
      for(let k=-1;k<=1;k++)drum(basalt,p,12.46,2.21+k*.181,.91,.075);
      block(ochre,[.88,.085,.81],p,11.39,1.998);
      for(let k=-1;k<=1;k++)block(dark,[.143,.024,.859],p,11.39,2.057,0,.33,k*.29);
    }
  }
  // Segmented scrap armour. Each buttress lands on the ring beyond the bowl.
  for(let i=0;i<32;i++){
    const p=(i+.5)*tau/32;
    block(ferrous,[1.43,.21,.97],p,12.93,2.022,-.157);
    for(const d of [-1,1])drum(tungsten,p,12.63,2.112,.161,.092,-.12,d*.485,6);
    if(i%4!==0)continue;
    block(ochre,[.52,.066,.87],p,12.92,2.166,-.157,.26);
  }
  lip(melt,[[9.87,1.35],[9.83,1.73]],16,.139,.35);
  lip(red,[[9.92,1.78],[9.89,1.88]],8,.55);
  lip(melt,[[2.39,.107],[2.33,.102]],4,.75,.125);
  glowRings(kit,[[2.34,.1,.35],[9.53,.08,.46]],0xff620a,.10,2);
  vapour(kit,true);
}

// A profiled pitch circle with swept flanks and bevels, not flat decals.
function gear({put},m,inside,r,teeth,y,thickness,depth){
  const h=thickness*.34;
  const profile=[[inside,y-h],[inside,y+h],[inside+.03,y+thickness],[r-.03,y+thickness],[r,y+h],[r,y-h],[r-.03,y-thickness]];
  const g=new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),teeth*6);
  const p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    if(i%profile.length<3)continue;
    const j=Math.floor(i/profile.length)%6;
    const k=j>1&&j<5?1+depth/r:1;
    p.setXYZ(i,p.getX(i)*k,p.getY(i),p.getZ(i)*k);
  }
  g.computeVertexNormals();put(m,g);
}

function vortex(kit){
  const {lip,block,metal,led,float,drum,pipe}=kit;
  const dark=metal(0x1d2627,1,.56,.84),chrome=metal(0xb38356,1,.67,.68),copper=metal(0x815136,1,.66,.72);
  const patina=metal(0x335754,1,.53,.78),amber=led(0xa77c4e),cool=led(0x558880),white=led(0xa8977a);
  const hub=float(metal(0x796044,1,.68,.81),-.39),wisp=float(led(0xffdc8d,.21),-.39);
  const glint=float(led(0xffe8a4,.29),.61);
  const {eye,inner,outer}=STORM;
  lip(dark,[[eye+.28,.12],[eye-.21,.13],[eye-.29,.085],[.02,.02]]);
  lip(chrome,[[eye+.095,.12],[eye+.062,.16],[eye-.014,.156],[eye-.08,.12]],16,.965);
  lip(amber,[[eye-.092,.153],[eye-.19,.146]]);
  lip(cool,[[eye-.188,.154],[eye-.216,.151]]);
  lip(white,[[.72,.145],[.61,.162]]);
  lip(dark,[[.61,.143],[0,.16]]);
  // Brass intake wheel, cut-through steam slots, separate toothed race.
  const crown=float(metal(0x805936,1,.74,.73),.16);
  gear(kit,crown,2.82,3.016,36,.171,.044,.176);
  gear(kit,hub,.216,.491,12,.203,.052,.125);
  drum(chrome,0,0,.246,.384,.097,0,0,8);
  // A fixed bearing race sits just above the rotating pinion. Reveal the
  // teeth and blade roots through the two gaps around the brass retainers.
  lip(dark,[[.63,.159],[.633,.235],[.69,.256],[.835,.225],[.86,.177]]);
  lip(chrome,[[.652,.237],[.685,.268],[.798,.251],[.823,.223]]);
  lip(patina,[[.309,.255],[.32,.269],[.388,.268],[.392,.255]]);
  lip(copper,[[.213,.21],[.207,.269],[.174,.287]]);
  drum(dark,0,0,.296,.238,.021,0,0,12);
  drum(chrome,0,0,.31,.17,.019,0,0,6);
  block(dark,[.112,.012,.033],0,0,.319);
  lip(copper,[[2.428,.151],[2.444,.217],[2.503,.232],[2.541,.163]]);
  lip(white,[[2.494,.235],[2.507,.232],[2.516,.211]],12,.59,.205);
  for(let i=0;i<8;i++){
    const p=i*tau/8;
    drum(dark,p,.733,.258,.091,.02,0,0,10);
    drum(chrome,p,.733,.266,.057,.024,0,0,6);
  }
  for(let i=0;i<12;i++){
    const p=i*tau/12;
    for(const [mat,thick,h] of [[hub,.38,.148],[wisp,.023,.164]]){
      strip(kit,mat,3,16,(u,v)=>{
        const r=.726+1.7*v,a=p+.783*v*v+thick*u;
        return [r*Math.sin(a),h+.068*u,r*Math.cos(a)];
      });
    }
    drum(crown,p,2.924,.221,.087,.045,0,0,6);
    block(hub,[.073,.032,.44],p,.788,.196);
  }
  function raised(r,h=.06){return [r,bowlY(0,r)+h]}
  for(const r of [inner,outer]){
    lip(dark,[raised(r+.119),raised(r+.04,.14),raised(r-.076,.115),raised(r-.123,.05)]);
    lip(amber,[raised(r+.05,.149),raised(r-.042,.14)]);
    lip(glint,[raised(r+.049,.16),raised(r-.065,.143)],6,.257);
  }
  lip(patina,[raised(inner+.16,.052),raised(6.93,.046),raised(outer-.16,.052)],12,.993);
  // Twelve short, curved inlet grilles fit between the brass guide
  // rings. The raised swaged edge and angled louvers share the slope.
  const grille=(m,r0,r1,h,arc,start,lean=0,bevel=0)=>{
    strip(kit,m,6,1,(u,v)=>{
      const r=r0+(r1-r0)*v,a=start+arc*u+lean*(v-.5);
      return [r*Math.sin(a),bowlY(0,r)+h+bevel*u,r*Math.cos(a)];
    });
  };
  for(let j=0;j<12;j++){
    const a=tau*(j+.5)/12;
    grille(copper,6.59,7.31,.071,.202,a-.101);
    grille(dark,6.642,7.258,.085,.18,a-.09);
    for(let i=-1;i<=1;i++){
      const p=a+.05*i;
      grille(cool,6.697,7.20,.097,.013,p-.018,.026);
      grille(patina,6.658,7.242,.1,.026,p-.004,.026,.035);
      grille(chrome,6.657,7.243,.134,.005,p+.022,.026,-.016);
    }
    const r=6.95,h=bowlY(0,r)+.084;
    for(const d of [-1,1])drum(chrome,a+d*.096,r,h,.091,.047,-.17,0,6);
  }
  lip(dark,[[13.82,1.43],[13.65,2.02],[13.46,2.18],[13.21,2.18],[13.1,2.01],[13.09,1.7]],16,.984);
  lip(chrome,[[13.52,2.144],[13.44,2.202],[13.31,2.202]],16,.96,.007);
  lip(amber,[[13.21,2.19],[13.12,2.109]],16,.92,.04);
  lip(copper,[[11.7,1.98],[11.94,2.25],[12.23,2.28],[12.245,1.97]],16,.69,.12);
  lip(cool,[[11.91,2.22],[11.85,2.15]],16,.57,.182);
  lip(glint,[[9.882,1.72],[9.853,1.6]],6,.19);
  // Exterior mains are outside the racing surface. Eight goosenecks
  // connect opposing pressure vessels, with collars, a stem and a handwheel.
  for(let i=0;i<8;i++){
    const a=i*tau/8;
    const arc=(x,r,y)=>new T.Vector3(x,y,r).applyAxisAngle(up,a);
    pipe(copper,[arc(-2.76,12.13,1.74),arc(-2.76,12.13,2.52),arc(-2.51,12.13,2.89),
      arc(-1.92,12.17,3.02),arc(0,12.32,3.02),arc(1.92,12.17,3.02),arc(2.51,12.13,2.89),
      arc(2.76,12.13,2.52),arc(2.76,12.13,1.74)],.473,21);
    for(const d of [-1,1]){
      drum(chrome,a,12.13,2.38,.68,.168,0,d*2.76);
      drum(patina,a,12.13,2.11,.59,.39,0,d*2.76);
      for(const x of [1.05,1.86]){
        kit.put(chrome,new T.CylinderGeometry(.31,.31,.122,10).rotateZ(Math.PI/2).translate(x*d,3.02,12.32-.042*x*x).rotateY(a));
      }
    }
    drum(patina,a,11.53,2.28,.941,.618);
    drum(copper,a,11.53,2.61,1.07,.16);
    drum(dark,a,11.53,2.7,.895,.046);
    drum(chrome,a,11.53,2.88,.208,.389);
    const spokes=6;
    for(let k=0;k<spokes;k++){
      kit.put(chrome,new T.BoxGeometry(.083,.112,.589).translate(0,0,.313)
        .rotateY(k*tau/spokes).translate(0,3.079,11.53).rotateY(a));
    }
    kit.put(chrome,new T.TorusGeometry(.58,.088,6,24).rotateX(Math.PI/2).translate(0,3.079,11.53).rotateY(a));
  }
  // Updraft filaments trace the swirl without obscuring the fighters.
  for(const [speed,count,start,rise,extent,tone] of [[-1.86,5,1.51,3.1,.74,0xffdb91],[1.08,12,6.95,1.59,.34,0x91ded4]]){
    const mat=float(led(tone,.135),speed*.66);
    mat.blending=T.AdditiveBlending;
    for(let i=0;i<count;i++){
      strip(kit,mat,24,1,(u,v)=>{
        const r=start+.4*u,a=i*tau/count-u*extent;
        return [r*Math.sin(a),bowlY(0,r)+.15+rise*u*u+v*.042*Math.sin(u*Math.PI),r*Math.cos(a)];
      });
    }
  }
  glowRings(kit,[[eye-.12,.16,.45],[inner,.17,.36],[outer,.18,.34]],0xeab468,.086,2.1);

  vapour(kit,false);
}
const up=new T.Vector3(0,1,0);
let plume;
function fogTexture(){
  if(plume)return plume;
  const canvas=document.createElement('canvas');canvas.width=canvas.height=96;
  const c=canvas.getContext('2d');
  for(let i=0;i<48;i++){
    const a=i*2.39996,k=24*Math.sin(i*.414);
    const x=48+k*Math.cos(a),y=48+k*Math.sin(a),radius=11+8*Math.cos(i*3);
    const g=c.createRadialGradient(x,y,0,x,y,radius);
    g.addColorStop(0,'#ffffffbb');g.addColorStop(1,'#ffffff00');
    c.fillStyle=g;c.fillRect(0,0,96,96);
  }
  return plume=new T.CanvasTexture(canvas);
}

// Billboarded density puffs, all pressure vents share one draw call. The
// outer exhaust rises vertically, while the intake carries vapour in a helix.
function vapour({group,rotations},fire){
  const n=fire?56:162,g=new T.BufferGeometry();
  const p=new T.Float32BufferAttribute(new Float32Array(3*n),3);
  const rgba=new T.Float32BufferAttribute(new Float32Array(4*n),4);
  g.setAttribute('position',p);g.setAttribute('color',rgba);
  const mat=new T.PointsMaterial({size:fire?1.88:2.31,map:fogTexture(),vertexColors:true,
    transparent:true,depthWrite:false,toneMapped:false});
  const cloud=new T.Points(g,mat);cloud.frustumCulled=false;group.add(cloud);
  const step=t=>{
    for(let i=0;i<n;i++){
      const j=i%8,lift=!fire&&i>=56,eye=lift&&i<112;
      const seed=(.5+.5*Math.sin(i*7.362)),u=(i*.6864+t*(.32+.31*seed))%1;
      const y=eye?4.11:lift?2.47:2.66;
      const r=(fire?12.46:eye?1.93:lift?6.91:11.53)+u*(.7*seed+.13);
      const a=(fire?Math.floor(j/2)*tau/4+(j%2?1:-1)*.221:j*tau/8)+
        (eye?-1.47:lift?.57:.011)*u+.021*Math.sin(t*1.72+i);
      const h=(fire?2.95:lift?bowlY(0,r)+.15:3.1)+u*y;
      const density=(1-u)*Math.min(1,u*8)*(.45+.12*Math.cos(t*2+j));
      p.setXYZ(i,r*Math.sin(a),h,r*Math.cos(a));
      if(fire)rgba.setXYZW(i,.21,.133,.089,.39*density);
      else rgba.setXYZW(i,.94,.96,.9,(lift?.116:.26)*density);
    }
    p.needsUpdate=rgba.needsUpdate=true;
  };
  step(0);rotations.push(step);
}

function specks({group,rotations},fire){
  const n=fire?123:136,origin=[];
  for(let i=0;i<n;i++){
    const seed=(Math.sin(i*3221.12)+1)*.5;
    origin.push({r:fire?10.3+seed*1.6:i%2?1.7+seed*.77:6.41+seed*.9,a:i*2.39996,s:.14+seed*.4,t:(i*.69335)%1});
  }
  const geometry=new T.BufferGeometry(),pos=new T.Float32BufferAttribute(new Float32Array(3*n),3),rgb=pos.clone();
  geometry.setAttribute('position',pos);geometry.setAttribute('color',rgb);
  const tone=new T.Color(fire?0xff761a:0x67f1ff);
  const mat=new T.PointsMaterial({size:fire?.069:.048,transparent:true,depthWrite:false,vertexColors:true,toneMapped:false,blending:T.AdditiveBlending});
  const dust=new T.Points(geometry,mat);group.add(dust);dust.frustumCulled=false;
  const step=t=>{
    for(let j=0;j<n;j++){
      const p=origin[j],u=(p.t+t*p.s)%1;
      const a=p.a+(fire?.05*Math.sin(t):u*(j%2?-1:.72));
      const r=p.r+(fire?.38:.73)*u;
      const y=fire?1.85+u*3:bowlY(0,p.r)+u*(j%2?3.8:2.1);
      const k=Math.pow(Math.sin(u*Math.PI),.68);
      pos.setXYZ(j,r*Math.sin(a),y,r*Math.cos(a));
      rgb.setXYZ(j,k*tone.r,k*tone.g,k*tone.b);
    }
    pos.needsUpdate=rgb.needsUpdate=true;
  };
  step(0);rotations.push(step);
}
