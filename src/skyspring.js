import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {SKY,bowlY,gravity} from './airfield.js';

// The same cam profile drives both the spindle tip and the piston heads.
// Lock / release are integer physics ticks. Rendering only samples those
// times, including when looking back in a replay or moving a paused camera.
const seats=12,span=Math.PI*2/seats,half=span*.5;
const rest=.185,pressed=.065,catchR=6.26;
const sink=10/180,stroke=15/180,fire=sink+stroke;
const end=90/180,crossAt=.288,damp=.026;
const free=end-fire;
const clamp=(v,l=0,h=1)=>Math.max(l,Math.min(h,v));
const curve=x=>x*x*(3-2*x);
const faceIn=5.19,faceOut=6.31;
const rampInner=4.61,rampOuter=6.81;
const slope=r=>Math.min((r-rampInner)/(faceIn-rampInner),(rampOuter-r)/(rampOuter-faceOut));
export function springHeight(x,z){
  return rest*curve(clamp(slope(Math.hypot(x,z))));
}
function heightAt(t,amp){
  if(t<sink)return pressed+(rest-pressed)*.5*(1+Math.cos(Math.PI*t/sink));
  if(t<fire)return pressed+amp*(1-Math.cos(Math.PI*.5*(t-sink)/stroke));
  // A passive travel stop catches the unloaded plate, followed by a
  // slower hydraulic return. Only the plate follows this part of the cam.
  const stop=.023,q=clamp((t-fire)/stop);
  const peak=amp*Math.PI*.25*stop/stroke;
  const coast=clamp((t-fire-stop-.042)/.242);
  return rest+(pressed+amp+peak*q*(2-q)-rest)*(1-curve(coast));
}
function liveHeight(a,now){
  const p=a.padMotion,t=now-p.t;
  // If the rider gets knocked off during compression, remove the load
  // without completing a spurious launch behind its back.
  const delta=a.liftT-p.t;
  if(!a.rising&&delta>=0&&delta<fire&&t>=delta)
    return rest+(heightAt(delta,p.amp)-rest)*(1-curve(clamp((t-delta)/.105)));
  return heightAt(t,p.amp);
}
const contains=(p,j)=>(j-p.first+2*seats)%seats<=p.last-p.first;
function otherRider(duel,a){
  const mate=a===duel.player?duel.enemy:duel.player;
  return mate?.padMotion&&duel.t-mate.padMotion.t<end?mate:null;
}
// The other top can land on a returning plate. A high step encountered
// from the side instead acts as a bumper, reflecting the normal component.
export function sharedPad(duel,a,r){
  if(r<faceIn||r>faceOut)return null;
  const mate=otherRider(duel,a);
  if(!mate)return null;
  const p=mate.padMotion,theta=Math.atan2(a.x,a.z);
  if(!contains(p,Math.floor(theta/span)))return null;
  const h=liveHeight(mate,duel.t);
  if(h<=a.alt+.207){
    if(!a.flying)a.vy=(h-a.alt)*180;
    return h;
  }
  const width=(p.last-p.first+1)*span;
  const delta=(theta-p.first*span+Math.PI*4)%(Math.PI*2);
  let distance=Math.min(r-faceIn,faceOut-r);
  const sign=r<hub?-1:1;
  let nx=sign*a.x/r,nz=sign*a.z/r;
  if(Math.min(delta,width-delta)*r<distance){
    const s=delta<width*.5?-1:1,edge=s<0?p.first*span:(p.last+1)*span;
    nx=s*Math.cos(edge);nz=-s*Math.sin(edge);
    distance=Math.abs(nx*a.x+nz*a.z);
  }
  const v=Math.min(0,a.vx*nx+a.vz*nz);
  a.x+=nx*(distance+.004);a.z+=nz*(distance+.004);
  a.vx-=nx*1.57*v;a.vz-=nz*1.57*v;
  return springHeight(a.x,a.z);
}
function loadV(t,amp){
  if(t<sink)return -(rest-pressed)*Math.PI*.5/sink*Math.sin(Math.PI*t/sink);
  return amp*Math.PI*.5/stroke*Math.sin(Math.PI*.5*(t-sink)/stroke);
}
const radialAt=(p,t)=>catchR-p.room*Math.exp(-p.decay*t);
const tangentAt=(p,t)=>p.u+(p.target-p.u)*curve(clamp(t/end));

export function startRail(duel,a,r,radial,sideways){
  // A shallow lead-in allows ordinary tips to roll across a bay even if
  // the pinion doesn't catch. Only a loaded outward pass trips the latch.
  const x=slope(r),k=clamp(x);
  a.vy=(x>0&&x<1?rest*6*k*(1-k)*radial*(r<faceIn?1/(faceIn-rampInner):-1/(rampOuter-faceOut)):0);
  const busy=sharedPad(duel,a,r);
  a.alt=busy??rest*curve(k);
  a.ramp=a.alt>.015;a.onSpring=false;
  if(busy!==null)return;
  if(duel.t<a.airLock||r<SKY.approach||r>5.94||radial<=0||a.rpm<1300||a.counterTime)return;
  if(a.lastSky>duel.t-3.55||duel.t-a.skyEntry<.38)return;
  a.skyEntry=duel.t;
  const opening=duel.t<1.9;
  const load=Math.abs(sideways)*.064+radial*.025+.33*a.rpm/10000+
    (opening?.99*a.pitch:.14*a.tilt)+.19*Math.cos(a.phase*a.spec.teeth);
  if(load<(opening?.91:.82))return;
  const dir=Math.sign(sideways)||a.side;
  const target=dir*clamp((22+.19*radial+.23*Math.abs(sideways)+10*a.rpm/10000)*
    Math.sqrt(a.spec.grip/a.spec.m),23,40);
  const angle=Math.atan2(a.x,a.z),room=catchR-r;
  const p={t:duel.t,room,decay:radial/room,u:sideways,target};
  const rFire=radialAt(p,fire),vBase=.025*rFire*radial*Math.exp(-p.decay*fire);
  // The preloaded spring accelerates as a quarter sine. Solve its stroke
  // for the exact ballistic gap to the receiver, including the bank's rise.
  const integral=stroke*2/Math.PI;
  p.v=(SKY.y-bowlY(rFire,0)-pressed+.5*gravity*free*free+vBase*integral)/(free+integral);
  p.amp=(p.v-vBase)*integral;
  p.y=bowlY(rFire,0)+pressed+p.amp;
  // Latch adjacent plates together only if the moving tip crosses a seam.
  let limit=angle,previous=sideways/r;
  for(let j=1;j<=25;j++){
    const t=j/180,v=tangentAt(p,t)/radialAt(p,t);
    limit+=(v+previous)/360;previous=v;
  }
  p.first=Math.floor((Math.min(angle,limit)-.011)/span);
  p.last=Math.floor((Math.max(angle,limit)+.011)/span);
  const mate=otherRider(duel,a);
  if(mate)for(let j=p.first;j<=p.last;j++)if(contains(mate.padMotion,j))return;
  a.padMotion=p;
  a.onSpring=a.rising=true;a.ramp=false;
  a.lastSky=duel.t;a.orbit=angle;
  a.ascentR=r;a.ascentY=bowlY(a.x,a.z)+rest;a.vy=.025*r*radial;
  a.entryV=sideways;a.entryRadial=radial;a.railV=target;
  a.exitT=duel.t+end+1.28+.28*Math.sin(a.eccentric*3+a.phase);
  a.lean=Math.max(.13,a.lean);a.skid=0;
}

export function orbit(duel,a,dt,notice,dive){
  const m=a.padMotion,t=clamp(duel.t-m.t,0,end);
  const t0=clamp(duel.t-dt-m.t,0,end);
  // Keep radial and signed tangential momentum at first contact. The
  // curve stays on the inside of the rail until the whole body clears it.
  const baseR=radialAt(m,t),u=clamp((t-crossAt)/(end-crossAt));
  const radius=baseR+(SKY.radius-baseR)*curve(u);
  const dr=m.decay*(catchR-baseR)*(1-curve(u))+
    (SKY.radius-baseR)*6*u*(1-u)/(end-crossAt);
  const before=Math.hypot(a.x,a.z),speed=tangentAt(m,t);
  a.orbit+=dt*.5*(tangentAt(m,t0)/Math.max(.01,before)+speed/radius);
  const sa=Math.sin(a.orbit),ca=Math.cos(a.orbit);
  a.x=radius*sa;a.z=radius*ca;
  a.vx=speed*ca+sa*dr;a.vz=-speed*sa+ca*dr;
  if(t+1e-10<fire){
    a.alt=heightAt(t,m.amp);
    a.vy=.025*radius*dr+loadV(t,m.amp);
  }else{
    const f=t-fire;
    let y=m.y+f*(m.v-.5*gravity*f),vy=m.v-gravity*f;
    // A short cubic roll-in absorbs the landing impulse without bouncing
    // back through the acrylic lip or snapping the heading to a new angle.
    const s=clamp((t-end+damp)/damp),terminal=m.v-gravity*free;
    y-=terminal*damp*s*s*(s-1);
    vy-=terminal*s*(3*s-2);
    a.alt=y-bowlY(a.x,a.z);a.vy=vy;
    if(a.onSpring){
      a.onSpring=false;
      notice(duel,a,'takeoff',clamp(m.v/25));
    }
  }
  const heading=a.orbit+Math.PI-a.dir;
  a.dir+=Math.atan2(Math.sin(heading),Math.cos(heading))*clamp(dt*16);
  if(t+1e-10>=end&&a.rising){
    a.rising=false;a.rail=true;a.vy=0;
    notice(duel,a,'rail',Math.abs(a.railV)/40);
  }
  if(duel.t>=a.exitT)dive(duel,a,a===duel.player?duel.enemy:duel.player);
}

// One sector, instanced around the bowl. World Y of the landing plate is
// exactly bowlY + h, even at the left and right ends of the sector.
const hub=5.75,level=bowlY(hub,0);
function buildDeck(root){
  const frame=[],tray=[],glow=[],jack=[],levers=[];
  const base=0x122033,shadow=0x08131d,alloy=0x678899,polish=0xd3e8ef;
  const gold=0xffab3c,red=0x90491f,white=0xffffff;
  const rim=half-.0035;
  function put(batch,g,hex){
    const c=new T.Color(hex),n=g.attributes.position.count;
    const attr=new T.BufferAttribute(new Float32Array(n*3),3);
    for(let i=0;i<n;i++)attr.setXYZ(i,c.r,c.g,c.b);
    g.setAttribute('color',attr);
    batch.push(g);
  }
  function sheet(batch,col,verts,rows,point){
    const g=new T.PlaneGeometry(1,1,verts,rows),p=g.attributes.position;
    for(let j=0;j<=rows;j++)for(let i=0;i<=verts;i++){
      const [a,r,h]=point(i/verts,j/rows);
      p.setXYZ(j*(verts+1)+i,r*Math.sin(a),bowlY(r,0)+h,r*Math.cos(a));
    }
    g.computeVertexNormals();
    put(batch,g,col);
  }
  const arc=(batch,col,ra,rb,h,k=h,from=-rim,to=rim)=>
    sheet(batch,col,Math.ceil(25*(to-from)),1,
      (u,v)=>[from+(to-from)*u,ra+(rb-ra)*v,h+(k-h)*v]);
  const drum=(batch,col,r,height,y,angle,n=12)=>
    put(batch,new T.CylinderGeometry(r,r,height,n).translate(0,y,hub).rotateY(angle),col);

  // Low approach wedges flank a recessed seat. Dark gaps between them
  // leave a legible outline of every moving assembly at normal play zoom.
  for(const [r0,r1] of [[rampInner,faceIn],[faceOut,rampOuter]]){
    sheet(frame,0x345468,14,6,(u,v)=>{
      const r=r0+(r1-r0)*v;
      return [(u*2-1)*rim,r,springHeight(r,0)+.005];
    });
    const edge=r0===rampInner?faceIn:faceOut,d=r0===rampInner?-1:1;
    arc(frame,base,edge,edge,.005,rest+.005);
    arc(frame,polish,edge,edge+.044*d,rest+.011,rest+.009);
  }
  arc(frame,shadow,faceIn,faceOut,.008);
  // Inset inspection ports expose the brass springs and steel plungers.
  arc(tray,alloy,faceIn,5.49,-.004);
  arc(tray,alloy,6.01,faceOut,-.004);
  arc(tray,alloy,5.49,6.01,-.004,-.004,-.111,.111);
  for(const r of [faceIn,faceOut]){
    const d=r===faceIn?1:-1;
    arc(tray,base,r,r,-.077,-.004);
    arc(tray,polish,r,r+.042*d,-.004,.002);
    arc(tray,base,r+.042*d,r+.108*d,.002);
    arc(glow,white,r+.056*d,r+.093*d,.005,.005,-.19,.19);
  }
  arc(tray,base,5.33,6.17,.002,.002,-.101,.101);
  for(const s of [-1,1]){
    const a=s*.159;
    const side=(lo,hi)=>s===1?[lo,hi]:[-hi,-lo];
    arc(tray,alloy,5.49,6.01,-.004,-.004,...side(.207,rim));
    arc(tray,polish,5.34,6.16,.001,.001,...side(.219,.234));
    sheet(tray,base,2,1,(u,v)=>[rim*s,faceIn+(faceOut-faceIn)*u,-.004-v*.073]);
    for(const offset of [0,.298]){
      sheet(glow,white,3,1,(u,v)=>[s*u*.077,5.682+offset-.194*u+.086*v,.011]);
    }
    // Retainers, fixed socket and telescopic damper.
    drum(frame,base,.322,.029,level+.018,a);
    drum(frame,red,.231,.035,level+.037,a);
    drum(jack,alloy,.104,.98,.5,a,10);
    drum(jack,polish,.139,.43,.218,a,10);
    drum(jack,base,.151,.059,.43,a,10);
    drum(tray,polish,.155,.06,level-.033,a);
    drum(tray,base,.105,.024,level-.001,a,6);
    drum(tray,polish,.066,.018,level+.014,a,6);
    const turn=5.25*Math.PI*2;
    const helix=new T.CatmullRomCurve3(Array.from({length:64},(_,i)=>{
      const u=i/63;
      return new T.Vector3(.196*Math.cos(turn*u),.05+.90*u,.196*Math.sin(turn*u));
    }));
    put(jack,new T.TubeGeometry(helix,54,.041,5).translate(0,0,hub).rotateY(a),gold);
    // Cross pins and hinge ears hide the sliding ends of the linkage.
    put(tray,new T.CylinderGeometry(.069,.069,.205,8).rotateX(Math.PI/2)
      .translate(s*.51,level-.053,hub),polish);
    put(tray,new T.BoxGeometry(.17,.065,.136).translate(s*.51,level-.035,hub),base);
  }
  put(frame,new T.CylinderGeometry(.064,.064,.21,8).rotateX(Math.PI/2)
    .translate(0,level+.053,hub),alloy);
  put(levers,new T.BoxGeometry(1,.086,.087).translate(.5,0,0),polish);
  put(levers,new T.BoxGeometry(.75,.041,.092).translate(.47,0,0),base);

  const steel=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,
    metalness:.61,roughness:.38});
  const led=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false});
  function make(batch,name,material=steel,n=seats){
    const g=mergeGeometries(batch);
    for(const geo of batch)geo.dispose();
    const body=new T.InstancedMesh(g,material,n);
    body.name='SpringDeck / '+name;
    body.frustumCulled=false;
    if(batch!==frame)body.instanceMatrix.setUsage(T.DynamicDrawUsage);
    root.add(body);
    return body;
  }
  const bed=make(frame,'fixed');
  const matrix=new T.Matrix4();
  for(let i=0;i<seats;i++)bed.setMatrixAt(i,matrix.makeRotationY((i+.5)*span));
  return {tray:make(tray,'plate'),glow:make(glow,'status',led),jack:make(jack,'spring'),
    levers:make(levers,'linkage',steel,seats*2)};
}

export class SpringDeck{
  constructor(scene){
    this.scene=scene;
    this.matrix=new T.Matrix4();
    this.turn=new T.Matrix4();
    this.scale=new T.Vector3();
    this.tint=new T.Color();
    this.prev=new Float64Array(seats).fill(-1);
    this.heights=new Float64Array(seats);
  }
  frame(duel,arenaIndex,time){
    if(arenaIndex!==3){
      if(this.group)this.group.visible=false;
      return;
    }
    if(!this.group){
      this.group=new T.Group();
      this.group.name='SpringDeck';
      this.parts=buildDeck(this.group);
      this.scene.add(this.group);
    }
    this.group.visible=true;
    const {parts,heights,prev,matrix,turn,scale,tint}=this;
    heights.fill(rest);
    if(duel){
      const now=duel.t??time;
      for(const a of [duel.player,duel.enemy]){
        const p=a?.padMotion;
        if(!p)continue;
        const t=now-p.t;
        if(t<0||t>=end)continue;
        const h=liveHeight(a,now);
        for(let j=p.first;j<=p.last;j++)heights[(seats+j)%seats]=h;
      }
    }
    let changed=false;
    for(let i=0;i<seats;i++){
      const h=heights[i];
      if(h===prev[i])continue;
      changed=true;prev[i]=h;
      const angle=(i+.5)*span;
      matrix.makeRotationY(angle).setPosition(0,h,0);
      parts.tray.setMatrixAt(i,matrix);
      parts.glow.setMatrixAt(i,matrix);
      tint.set(0x59c8da);
      if(h<rest)tint.lerp(new T.Color(0xff781a),clamp((rest-h)/.095));
      else tint.lerp(new T.Color(0xeaffff),clamp((h-rest)*1.55));
      parts.glow.setColorAt(i,tint);
      matrix.scale(scale.set(1,h-.048,1)).setPosition(0,level+.032,0);
      parts.jack.setMatrixAt(i,matrix);
      const dy=h-.106;
      for(let j=0;j<2;j++){
        const x=j?.51:-.51;
        matrix.makeRotationY(angle).multiply(turn.makeRotationZ(Math.atan2(dy,x)));
        matrix.scale(scale.set(Math.hypot(x,dy),1,1));
        matrix.setPosition(hub*Math.sin(angle),level+.053,hub*Math.cos(angle));
        parts.levers.setMatrixAt(i*2+j,matrix);
      }
    }
    if(changed){
      for(const part of Object.values(parts))part.instanceMatrix.needsUpdate=true;
      parts.glow.instanceColor.needsUpdate=true;
    }
  }
}
