import {bridgeHeight} from './course-motion.js';
import * as T from 'three';
import {height} from './arena.js';
import {rampHeight} from './airmotion.js';

const sat=t=>Math.min(1,Math.max(0,t));
const blend=(a,b,f)=>a+(b-a)*f;
const smooth=t=>sat(t)**2*(3-2*sat(t));
const Y=new T.Vector3(0,1,0),Z=new T.Vector3(0,0,1),v3=(...a)=>new T.Vector3(...a);
const overlay=document.getElementById('finisher');
// First hold contact, then ease out of the slow-motion close-up.
// The same clock drives gravity, flying parts, the rim light and the replay.
const timeAt=t=>.026*Math.min(t,.13)+.17*Math.max(0,t-.13)+.48*Math.max(0,t-1.30)**2;
const quake=document.getElementById('quake');
const quiet=matchMedia('(prefers-reduced-motion: reduce)');
export const duration=reason=>reason==='out'?1.68:2.52;
const normal=(x,z)=>v3(-x*.025,1,-z*.025).normalize();
const floor=(x,z,arena)=>Math.hypot(x,z)<10?height(x,z)+(arena===4?rampHeight(x,z):arena===7?bridgeHeight(x,z):0):Math.hypot(x,z)<12?2:Math.hypot(x,z)<14?1.52:-2.7;
const baseY=a=>height(a.x,a.z)+(a.alt||0);
function aimAxis(fx,fz,angle){
  const x=fx*Math.sin(angle)+fz*Math.cos(angle);
  const z=fz*Math.sin(angle)-fx*Math.cos(angle);
  return Math.atan2(x,z);
}
const stamp=(o)=>({pos:o.position.clone(),q:o.quaternion.clone(),s:o.scale.clone()});
// Keep each original mesh, including this player's selected finish, bit and weights.
export class FinishShot{
 constructor(view,duel,event,replay){
   this.v=view;this.e=event;
   this.arena=event.arena??duel.arena;
   this.index=event.victim;
   this.length=duration(event.finish);
   this.burst=event.finish==='burst';
   this.replay=replay;
   this.t=0;this.u=0;this.bodies=[duel.player,duel.enemy];
   this.loser=this.bodies[this.index];this.winner=this.bodies[1-this.index];
   const a=this.loser,b=this.winner;
   const f=this.f=view.fighters[this.index];
   this.parts=[];this.bits=[];this.sim=0;
   const vec=v3(event.fx,0,event.fz).normalize();
   this.dir=vec;this.right=v3(-vec.z,0,vec.x);
   this.cam0=view.cam.position.clone();
   this.fwd=view.cam.getWorldDirection(v3());
   const startDist=this.cam0.distanceTo(v3(a.x,baseY(a)+.56,a.z));
   this.aim0=this.cam0.clone().addScaledVector(this.fwd,startDist);
   this.fov0=view.cam.fov;
   const x=a.x,z=a.z,side=x*vec.x+z*vec.z;
   // Distance from actual contact to the first intersection with the circular rail.
   const edge=-side+Math.sqrt(Math.max(0,100-x*x-z*z+side*side));
   this.edge=Math.max(0,edge);

   this.screenSign=(vec.x<0?1:-1)*(replay?-1:1);
   this.arc=4.3+1.2*sat(event.energy/80);
   this.strength=.84+.32*sat((event.energy-7)/66);
   this.base=v3(x,baseY(a)+.58,z);
   this.drop=Math.max(0,this.base.y-floor(x,z,this.arena)-.58);
   this.driftY=Math.max(-6,Math.min(5,(a.vy||0)*.36));
   this.yaw=aimAxis(vec.x,vec.z,0);
   this.drift=Math.sign(this.base.dot(this.right))||1;
   this.win={...b};
   this.winSpeed=Math.max(1,Math.hypot(b.vx,b.vz));
   view.actor(this.index,a,0);view.actor(1-this.index,b,0);
   // The spin at separation is kept constant across repeated viewings.
   if(this.burst){
     f.disc.rotation.y=(a.phase*.031)%6.2831853;
     view.fighters[1-this.index].spin=(b.phase*.031)%6.2831853;
   }
   f.rig.updateWorldMatrix(true,true);
   this.center=v3(0,.65,0).applyMatrix4(f.rig.matrixWorld);
   if(!this.burst)this.planFlight();
   this.rot=f.rig.quaternion.clone();
   this.turn=f.disc.rotation.y;
   if(this.burst)this.separate();
   this.glow=view.arena.glows[this.index];
   this.previousColor=this.glow.color.clone();
   this.glow.color.set(this.burst?0xff7831:0xffae53);
   this.tag=overlay.querySelector('section');
   overlay.hidden=false;
   overlay.classList.toggle('air',!this.burst);
   overlay.classList.toggle('alignRight',!this.burst&&this.screenSign<0);
   overlay.classList.toggle('lost',!this.index);
   overlay.querySelector('strong').textContent=this.burst?'爆裂解体':'击飞出界';
   const clutch=event.counter!=null&&event.comeback&&event.counter!==this.index;
   overlay.classList.toggle('reversal',!!clutch);
   const airTitle=event.aerial==='dive'?'俯冲重击  /  DIVE':event.aerial==='air'?'空中拦截  /  AIR HIT':null;
   overlay.querySelector('small').textContent=clutch?(this.index?'极限翻盘  /  COMEBACK':'对手逆转  /  COMEBACK'):airTitle||(this.burst?'BURST FINISH':'RING OUT');
   document.getElementById('lastBlow').textContent=(event['dmg'+this.index]||0)+' → 0 HP';
   overlay.querySelector('b').textContent=Math.max(1,Math.round(event.energy));
   overlay.querySelector('em').textContent=this.index?'对手':'我方';
   overlay.dataset.phase=this.burst?'burst':'flight';
   document.body.classList.add(this.burst?'cinematic':'launchOut');
 }
 separate(){
   const {v,f,dir,right,center}=this;
   let s=(Math.imul((Math.abs(this.loser.phase)*1000|0)+1,23719)^(this.e.energy*999|0))>>>0;
   const rand=()=>((s=Math.imul(1664525,s)+1013904223>>>0)>>>0)/4294967296;
   let k=0;
   const bladeCount=f.damage.parts.filter(p=>p.userData.kind==='blade').length;
   let blade=0;
   for(const mesh of f.damage.parts){
     const init=stamp(mesh);
     v.arenaScene.attach(mesh);
     const {kind,radius}=mesh.userData;
     const pos=mesh.position.clone();
     const r=radius*.86;
     const h={blade:.114,cap:.10,ring:.13,core:.17,tip:.14,chip:.046}[kind]||.095;
     const phi=2.39996*(k++)+rand()*.45;
     const axis=v3(rand()-.5,rand()-.4,rand()-.5).normalize();
     const rad=pos.clone().sub(center);rad.y=0;
     const velocity=dir.clone().multiplyScalar(3.46+rand()*.75);
     let lift=4,rotation=13;
     if(kind==='blade'){
       const tangent=v3(rad.z,0,-rad.x).normalize();
       const bladePhase=blade++/bladeCount*Math.PI*2;
       velocity.addScaledVector(rad.normalize(),6.5+rand()*3.3).addScaledVector(tangent,3.8);
       lift=5.8+2.2*Math.sin(bladePhase)+rand()*3;
       rotation=12+rand()*15;
     }else if(kind==='cap'){
       velocity.addScaledVector(right,-2.0).addScaledVector(dir,2.8);
       lift=11.4;rotation=15;
     }else if(kind==='ring'){
       velocity.addScaledVector(dir,-5.7).addScaledVector(right,2.25);
       lift=7.85;rotation=10;
     }else if(kind==='tip'){
       velocity.addScaledVector(dir,5.4).addScaledVector(right,1.2);
       lift=3.2;rotation=19;
     }else if(kind==='core'){
       velocity.addScaledVector(right,-1.55).addScaledVector(dir,-1.58);
       lift=4.92;rotation=9;
     }else{
       velocity.addScaledVector(right,Math.cos(phi)*11).addScaledVector(dir,Math.sin(phi)*13);
       lift=3+rand()*10;rotation=18+rand()*27;
     }
     velocity.multiplyScalar(this.strength);velocity.y=lift*this.strength+this.driftY;
     // Reuse the arena contact-shadow geometry and alpha map.
     const spot=f.floorShadow.clone();
     spot.material=f.floorShadow.material.clone();
     v.arenaScene.add(spot);
     this.parts.push({mesh,init,pos,velocity,axis,rotation,spot,r,h,kind,bounces:0,nextGlow:rand()*.04+.034});
   }
   f.rig.visible=false;f.floorShadow.visible=false;
 }
 shards(now){
   const H=1/240;
   while(this.sim+H<=now+1e-8){
     this.sim+=H;
     for(const p of this.parts){
       const {mesh,pos,velocity:vel}=p;
       if(p.kind!=='chip'&&this.sim>p.nextGlow&&this.sim<.49&&p.bounces===0){
         this.v.fx.hotDust(pos,vel,p.r);
         p.nextGlow+=.027+.068*this.sim;
       }
       vel.y-=36*H;
       pos.addScaledVector(vel,H);
       const ground=floor(pos.x,pos.z,this.arena);
       mesh.rotateOnWorldAxis(p.axis,p.rotation*H);
       const tilt=Y.clone().applyQuaternion(mesh.quaternion);
       if(p.bounces>1&&ground>-1&&p.r>.105){
         const n=ground<1.26?normal(pos.x,pos.z):Y.clone();
         if(tilt.dot(n)<0)n.negate();
         const relax=new T.Quaternion().setFromUnitVectors(tilt,n);
         mesh.quaternion.premultiply(new T.Quaternion().slerp(relax,.061));
         tilt.copy(Y).applyQuaternion(mesh.quaternion);
       }
       const clear=p.h+(Math.min(p.r,.55)-p.h)*Math.sqrt(Math.max(0,1-tilt.y**2))*.8;
       if(pos.y<ground+clear&&vel.y<0){
         pos.y=ground+clear;
         const bounce=vel.y<-1.05;
         if(bounce){
           if(p.bounces===0&&ground<1.26&&p.r>.09)this.v.fx.chip(pos.x,ground+.01,pos.z,Math.abs(vel.y));
           const n=ground<1.26?normal(pos.x,pos.z):Y;
           vel.addScaledVector(n,-1.37*vel.dot(n));
           vel.multiplyScalar(.79);
           p.rotation*=-.51;p.bounces++;
         }else{
           vel.y=0;vel.multiplyScalar(.934);p.rotation*=.935;
         }
       }
     }
   }
   for(const p of this.parts){
     const {pos,mesh,spot,r}=p,{x,y,z}=pos,g=floor(x,z,this.arena);
     mesh.position.copy(pos);
     mesh.visible=y>-2.2;
     spot.visible=g>=0;spot.position.set(x,g+.022,z);
     spot.quaternion.setFromUnitVectors(Z,g<1.26?normal(x,z):Y);
     spot.scale.setScalar(Math.min(r,.68)*(.83+Math.max(0,y-g)*.22));
     spot.material.opacity=.87/(1+Math.max(0,y-g)*1.8);
   }
   this.glow.position.copy(this.center).addScaledVector(this.dir,now*3);
   this.glow.position.y+=.45+now*4;
   this.glow.intensity=12*Math.exp(-now*8);
 }
 planFlight(){
   const {v,center,dir}=this;
   // Continue from the arena camera without cutting on contact. The replay
   // gets its own angle. The top may leave through any of the four edges.
   this.centreRay=this.fwd.clone();
   this.radius=1.23;
   // Never let recoil carry the surviving top off a narrow screen too.
   const w=this.winner;
   this.recoil=Math.min(4.78,this.winSpeed*.74);
   for(let j=0;j<18;j++){
     const x=w.x+w.vx*this.recoil/this.winSpeed,z=w.z+w.vz*this.recoil/this.winSpeed;
     const projected=v3(x,Math.max(floor(x,z,this.arena),baseY(w))+.6,z).project(v.cam);
     if(Math.abs(projected.x)<.59&&Math.abs(projected.y)<.62)break;
     this.recoil*=.82;
   }
   this.origin=center.clone().project(v.cam);
   this.frustum=new T.Frustum();
   this.escapedAt=null;this.blastAt=null;this.played=false;
   this.matrix=new T.Matrix4();
   this.path=this.e.flight;
 }
 eject(t){
   const {v,rot,center,f,path}=this;
   const cam=v.cam;
   if(this.escapedAt===null){
     // Continue the exact world-space trajectory beyond the guard.
     // A gentle playback ramp changes time only, never the launch vector.
     const u=t+1.25*t*t;
     const p=center.clone().add(v3(path.vx*u,(path.vy-path.g*(path.t+.5*u))*u,path.vz*u));
     const turn=new T.Quaternion().setFromAxisAngle(this.right,u*(5+2.6*sat(this.e.energy/65))).multiply(rot);
     f.rig.position.copy(p).addScaledVector(Y.clone().applyQuaternion(turn),-.559);
     f.rig.quaternion.copy(turn);f.disc.rotation.y=this.turn+t*33;
     f.floorShadow.visible=false;
     this.glow.position.copy(p);this.glow.intensity=2.45*Math.exp(-u*7);
     this.fly=p;
     this.origin=center.clone().project(cam);
     this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
     // Test the entire spinning body against the actual view planes. A rim
     // crossing or a centre outside the viewport alone cannot trigger a KO.
     const planes=this.frustum.planes;
     if(Math.hypot(p.x,p.z)>path.outer+path.radius&&planes.some(plane=>plane.distanceToPoint(p)<-this.radius)){
       const dot=p.clone().sub(cam.position).dot(this.centreRay);
       const out=(dot>0?p:center.clone().lerp(p,.65)).clone().project(cam);
       const a=this.origin;
       const vx=out.x-a.x,vy=out.y-a.y;
       const hx=Math.abs(vx)>.0001?((vx<0?-1:1)-a.x)/vx:Infinity;
       const hy=Math.abs(vy)>.0001?((vy<0?-1:1)-a.y)/vy:Infinity;
       const hit=Math.max(.001,Math.min(hx,hy));
       this.screen={x:sat(.5+.5*(a.x+vx*hit)),y:sat(.5-.5*(a.y+vy*hit)),vx,vy:-vy};
       this.escapedAt=t;this.screenSign=vx>0?-1:1;
       this.pan=2*this.screen.x-1;
       f.rig.visible=f.floorShadow.visible=false;
       this.glow.intensity=0;
       overlay.dataset.phase='clear';
       overlay.classList.toggle('alignRight',this.screen.x>.5);
     }
   }else if(this.blastAt===null&&t-this.escapedAt>=.062){
     this.blastAt=t;overlay.dataset.phase='blast';
     document.body.classList.add('cinematic');
     document.body.classList.remove('launchOut');
   }
 }
 kick(elapsed){
   if(elapsed<0||elapsed>.65){quake.style.transform='';return}
   const k=quiet.matches?.09:1;
   const s=elapsed;
   const mag=k*(Math.exp(-s*6.9)+.47*Math.exp(-Math.abs(s-.157)*18))*(1-smooth((s-.45)/.2));
   const xx=(.031*Math.cos(85*s+.48)+.010*Math.sin(148*s))*mag;
   const yy=(.042*Math.sin(100*s+1.22)+.009*Math.cos(157*s))*mag;
   const r=mag*(1.73*Math.cos(76*s)+.47*Math.cos(43*s));
   const zoom=1+mag*.165;
   quake.style.transform='translate3d('+xx*100+'%,'+yy*100+'%,0) rotate('+r+'deg) scale('+zoom+')';
 }
 recover(s){
   const {v,win}=this;
   const blendBack=smooth((s-.23)/.8);
   const champ=v3(win.x,baseY(win)+.52,win.z);
   const target=this.aim0.clone().lerp(champ,blendBack);
   const dest=champ.clone().add(v3(2.35,5.95,8.5).multiplyScalar(v.portrait?1.44:1));
   const from=this.cam0.clone().lerp(dest,blendBack);
   v.aim(from.x,from.y,from.z,target.x,target.y,target.z,blend(this.fov0,39,blendBack));
   this.kick(s);
 }
 shoot(t,u){
   const {v,dir,base,burst}=this;
   const wide=v.w/v.h;
   const zoom=1-(1-sat(t/.185))**3;
   const travel=smooth((t-.42)/1.82);
   let target=base.clone(),d,pitch,yaw;
   const arc=(this.replay?-.62:.49)*this.drift;
   if(burst){
     target.addScaledVector(dir,-.41+Math.min(u,.55)*3.3);
     target.y+=.13+Math.min(1,5.35*u)*1.07*(1-smooth((u-.21)/.35));
     // Start at the actual height of the clash. As the parts descend, keep
     // the lens close to the ballistic centre of the debris, not the deck.
     target.y+=Math.max(-this.drop,this.driftY*u-18*u*u*smooth((u-.15)/.4));
     const spread=Math.min(u,.49);
     d=Math.max((3.93+spread*15.4),(5.12+spread*25)/wide)+3.4*smooth((u-.3)/.5);
     pitch=.205+.47*travel+.16*(1-smooth(t/.35));
     yaw=this.yaw+arc*(.56-1.9*travel)-.26;
   }
   const from=target.clone().add(v3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)).multiplyScalar(d));
   const j=.054*(Math.exp(-t*9)+.68*Math.exp(-Math.abs(t-.205)*16));
   from.x+=j*Math.sin(121*t);from.y+=j*Math.cos(78*t);
   target.lerp(this.aim0,1-zoom);from.lerp(this.cam0,1-zoom);
   v.aim(from.x,from.y,from.z,target.x,target.y,target.z,blend(this.fov0,38.5,zoom));
   v.cam.rotateZ((this.replay?1:-1)*(.061+.042*Math.sin(t*2.65))*zoom*(1-.58*travel));
   v.cam.updateMatrixWorld();
 }
 draw(t){
   const {v,win,winner:b,winSpeed,burst}=this;
   const u=burst?timeAt(t):t,du=u-this.u;
   const step=t-this.t;
   const shift=(this.recoil??Math.min(4.78,winSpeed*.74))*Math.tanh(u*3.35);
   win.x=b.x+b.vx*shift/winSpeed;win.z=b.z+b.vz*shift/winSpeed;
   const r=Math.hypot(win.x,win.z);
   if(r>9.05){win.x*=9.05/r;win.z*=9.05/r}
   if(b.alt||b.flying||b.ramp){
     const support=this.arena===4?rampHeight(win.x,win.z):this.arena===7?bridgeHeight(win.x,win.z):0;
     // Don't freeze an airborne winner after simulation stops. Carry the
     // launch impulse until the first landing, including during a replay.
     const arc=baseY(b)+(b.vy||0)*u-46*u*u-height(win.x,win.z);
     if(arc<=support&&u>0&&(b.vy||0)<=92*u)this.landed=true;
     win.alt=this.landed?support:Math.max(support,arc);
     win.vy=this.landed?0:(b.vy||0)-92*u;
     win.rail=win.rising=false;win.flying=!this.landed;
     win.ramp=this.landed&&support>0;
   }
   win.dir=b.dir+u*1.41;win.tilt=b.tilt*Math.exp(-1.9*u)+.095;
   v.actor(1-this.index,win,du);
   if(burst){this.shards(u);this.shoot(t,u)}
   else this.eject(t);
   const pulse=this.blastAt==null?-1:t-this.blastAt;
   v.arena.flash.intensity=burst?86*Math.exp(-t*7.4)+21*Math.exp(-Math.abs(t-.21)*17):v.flash*Math.exp(-t*19);
   if(pulse>=0){
     this.recover(pulse);
     const lamp=v.arena.flash;
     lamp.color.set(this.index?0x00bfff:0xff384a);
     lamp.position.copy(this.center).addScaledVector(this.dir,Math.min(this.edge,5));lamp.position.y=Math.max(3.2,this.center.y);
     lamp.intensity=258*Math.exp(-pulse*7.7);
   }
   v.renderBase();
   v.fx.battle(Math.max(0,du+step*.105),{player:this.bodies[0],enemy:this.bodies[1]},du,false);
   if(!burst&&this.escapedAt===null)v.fx.flightTrail(this.fly,this.center,t,this.index);
   if(pulse>=0)v.fx.ringOut(this.screen,this.index,pulse);
   overlay.style.setProperty('--cut',smooth((burst?t:pulse)/.125));
   const show=burst?smooth((t-.39)/.23):smooth((pulse-.104)/.14);
   this.tag.style.opacity=show;
   this.tag.style.transform='translateX('+((this.burst?-48:-48*this.screenSign)*(1-show))+'px) skewX(-9deg)';
   this.t=t;this.u=u;
 }
 reset(){
   const {v,f}=this;
   for(const {mesh,init,spot} of this.parts){
     f.disc.add(mesh);mesh.visible=true;
     mesh.position.copy(init.pos);mesh.quaternion.copy(init.q);mesh.scale.copy(init.s);
     spot.removeFromParent();spot.material.dispose();
   }
   this.parts=[];
   this.glow.color.copy(this.previousColor);
   f.rig.visible=f.floorShadow.visible=true;
   v.arena.flash.intensity=v.flash=v.shake=0;
   quake.style.transform='';
   document.body.classList.remove('cinematic','launchOut');
   overlay.hidden=true;
 }
}
