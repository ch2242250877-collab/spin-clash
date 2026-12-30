import {SKY,bowlY,gravity} from './airfield.js';
import {rampHeight} from './airmotion.js';
import {bridgeHeight} from './course-motion.js';
import {springHeight} from './skyspring.js';

// Host owns all game decisions. The guest renders motion in the same world,
// swapping only player/opponent indices and retaining every authoritative tick.
const fields='x z vx vz rpm tilt dir lean shock boostTime phase hp out broken counterWindow counterTime counterUsed counterManual reserve alt vy rail rising diving flying ramp onSpring liftT'.split(' ');
const nums=(p,keys)=>Object.fromEntries(keys.filter(k=>Number.isFinite(p?.[k])&&Math.abs(p[k])<1e7).map(k=>[k,p[k]]));
const fp='x y z vx vy vz g t clearT outer roof radius gap'.split(' ');
function invertFlight(f){
 if(!f)return null;
 const clean=nums(f,fp);
 if(fp.some(k=>k!=='gap'&&clean[k]===undefined)||!(clean.clearT>0))throw Error('flight');
 return {...clean,victim:1-f.victim};
}
function pack(a){
 const data=fields.map(k=>typeof a[k]==='number'?Math.round(a[k]*10000)/10000:a[k]);
 data.push(a.padMotion?nums(a.padMotion,['t','amp','first','last']):null);
 return data;
}
function unpack(data){
 if(!Array.isArray(data)||data.length!==fields.length+1)throw Error('body');
 const a={};
 for(let i=0;i<fields.length;i++){
   const v=data[i];
   if(typeof v!=='boolean'&&!(Number.isFinite(v)&&Math.abs(v)<1e7))throw Error('value');
   a[fields[i]]=v;
 }
 const p=data.at(-1);
 if(p&&!(Number.isInteger(p.first)&&Number.isInteger(p.last)&&p.first>=-12&&p.last<=24&&p.last>=p.first&&p.last-p.first<=12&&Number.isFinite(p.t)&&p.amp>=0&&p.amp<=5))throw Error('pad');
 a.padMotion=p?nums(p,['t','amp','first','last']):null;
 return a;
}
export function packet(d){
 return {kind:'sync',t:d.t,a:pack(d.player),b:pack(d.enemy),cool:d.remoteCooldown,
   launch:d.launch,events:d.events.slice(),air:d.airEvents.slice(),result:d.result};
}
function flipEvent(e){
 if(!e||typeof e!=='object'||!Number.isFinite(e.x)||!Number.isFinite(e.z))throw Error('event');
 const o={};
 for(const k of Object.keys(e)){
   if(!/^[A-Za-z][A-Za-z0-9]{0,25}$/.test(k)||k==='constructor')continue;
   const v=e[k];
   if(typeof v==='boolean'||(Number.isFinite(v)&&Math.abs(v)<1e7)||typeof v==='string'&&/^[a-zA-Z0-9-]{1,32}$/.test(v))o[k]=v;
 }
 for(const k of ['victim','ejection','actor','counter','armed','diver','attacker'])if(o[k]===0||o[k]===1)o[k]=1-o[k];
 for(const k of ['dmg','chance'])if(k+'0' in o||k+'1' in o)[o[k+'0'],o[k+'1']]=[o[k+'1'],o[k+'0']];
 if(e.flight)o.flight=invertFlight(e.flight);
 if(o.kind==='escape'&&!o.flight)throw Error('flight');
 return o;
}
// Predict one 30 Hz interval at speed, then coast to a stop over the next.
// At most 50 ms of travel, without advancing the clock, cooldown or outcome.
const horizon=1/30,wall=10-.86,diameter=2*.86;
function project(a,p,t,arena){
 const {x,z,vx,vz,alt}=a;
 p.x=x;p.z=z;p.alt=alt;
 if(!t||a.rising||a.onSpring||a.broken||a.out)return;
 let dx=vx*t,dz=vz*t;
 const ratio=Math.min(1,1.05/Math.max(.001,Math.hypot(dx,dz)));
 dx*=ratio;dz*=ratio;
 if(a.rail){
   const theta=Math.atan2(x,z)+(z*dx-x*dz)/(SKY.radius*SKY.radius);
   p.x=Math.sin(theta)*SKY.radius;p.z=Math.cos(theta)*SKY.radius;
   return;
 }
 // Stop at the wall. Never predict a reflection or move through glass.
 if(Math.hypot(x+dx,z+dz)>wall){
   const remaining=wall*wall-x*x-z*z;
   if(remaining<=0||!(dx||dz))return;
   const dot=x*dx+z*dz,len=dx*dx+dz*dz;
   const fraction=(Math.sqrt(dot*dot+remaining*len)-dot)/len;
   dx*=fraction;dz*=fraction;t*=fraction;
 }
 const nx=x+dx,nz=z+dz,r=Math.hypot(nx,nz);
 const y=bowlY(nx,nz),py=bowlY(x,z)+alt;
 const floor=arena===3?springHeight(nx,nz):arena===4?rampHeight(nx,nz):arena===7?bridgeHeight(nx,nz):0;
 const next=a.flying?Math.max(y+floor,py+t*(a.vy-.5*gravity*t)):y+floor;
 if(arena===3){
   if(Math.max(r,Math.hypot(x,z))>=SKY.deckInner-.94&&Math.max(py,next)>SKY.deckBottom-1.3&&Math.min(py,next)<SKY.y+.02)return;
   if(r>SKY.screen-.86&&next>SKY.deckBottom-1.3&&next<SKY.crown)return;
 }
 p.x=nx;p.z=nz;p.alt=next-y;
}
function clearPath(d,s,t){
 const a=d.player,b=d.enemy;
 project(s.a,a,t,d.arena);project(s.b,b,t,d.arena);
 // Same oblate contact shape as Duel.collide. Test the full relative segment,
 // including vertical movement when one top is directly above the other.
 const x=s.a.x-s.b.x,z=s.a.z-s.b.z;
 const dx=a.x-b.x-x,dz=a.z-b.z-z;
 const lifted=s.a.alt||s.b.alt||a.alt||b.alt;
 const y=lifted?gap(s.a,s.b):0,dy=lifted?gap(a,b)-y:0;
 const dot=x*dx+y*dy+z*dz;
 if(dot>=0)return true;
 const u=Math.min(1,-dot/(dx*dx+dy*dy+dz*dz));
 return Math.hypot(x+u*dx,y+u*dy,z+u*dz)>=diameter;
}
function gap(a,b){
 return (bowlY(a.x,a.z)+a.alt-bowlY(b.x,b.z)-b.alt)*(diameter/.89);
}
function predict(d,s,t){
 if(!s||d.launch||d.result||clearPath(d,s,t))return;
 // Limit both blades to the last safe fraction of the predicted path.
 let from=0,to=t;
 for(let i=0;i<5;i++){
   const mid=.5*(from+to);
   if(clearPath(d,s,mid))from=mid;else to=mid;
 }
 clearPath(d,s,from);
}
export class Receiver{
 constructor(){this.queue=[];this.at=0;this.last=-1;this.prev=null;this.age=0}
 accept(m){
   if(!Number.isFinite(m.t)||m.t<=this.last||m.t>31||!(m.cool>=0&&m.cool<=4)||!Array.isArray(m.events)||!Array.isArray(m.air)||m.events.length+m.air.length>80)return;
   const launch=invertFlight(m.launch);
   const result=m.result?{winner:({player:'enemy',enemy:'player',draw:'draw'})[m.result.winner],reason:m.result.reason}:null;
   if(result&&(!['player','enemy','draw'].includes(result.winner)||!['stop','time','out','burst'].includes(result.reason)))throw Error('result');
   const a=unpack(m.b),b=unpack(m.a);
   a.eject=launch?.victim===0?launch:null;b.eject=launch?.victim===1?launch:null;
   this.queue.push({a,b,launch,t:m.t,cool:+m.cool,result,events:m.events.map(flipEvent),air:m.air.map(flipEvent)});
   this.last=m.t;
   if(this.queue.length>1600)throw Error('buffer');
 }
 apply(d,dt){
   const q=this.queue;
   if(!q.length){
     // Preserve the elapsed time between packets. Losing it permanently adds
     // a frame of latency every time a packet arrives slightly late.
     this.age=Math.min(2*horizon,this.age+dt);
     const excess=Math.max(0,this.age-horizon);
     predict(d,this.prev,this.age-excess*excess/(2*horizon));
     return;
   }
   if(!this.prev){this.prev={t:0,a:{...d.player},b:{...d.enemy}}}
   const next=this.at+dt+Math.min(this.age,horizon);
   this.age=0;
   // Drain long stalls in order over several frames instead of teleporting
   // across the bowl. Small fluctuations never delay an impact or dash.
   const urgent=q.some(s=>s.result||s.launch||s.events.length||s.air.length||
      s.cool>d.cooldown+.1||s.b.boostTime>d.enemy.boostTime+.01);
   const newest=q.at(-1);
   if(this.last-next>.05&&q.length>1&&
      (far(d.player,newest.a)||far(d.enemy,newest.b)))this.at=Math.max(this.last-.17,(this.last+next)/2);
   else if(next>=this.last-1e-6||urgent)this.at=this.last;
   else this.at=Math.max(this.last-.05,next);
   while(q.length&&q[0].t<=this.at+1e-6){
     const s=this.prev=q.shift();
     Object.assign(d.player,s.a);Object.assign(d.enemy,s.b);
     d.cooldown=s.cool;d.t=s.t;d.result=s.result;d.launch=s.launch;
     d.events.push(...s.events);d.airEvents.push(...s.air);d.onTick?.(d);
     if(d.result)return;
   }
   if(q.length){
     const f=this.prev,n=q[0],k=Math.max(0,(this.at-f.t)/(n.t-f.t));
     for(const [p,id] of [[d.player,'a'],[d.enemy,'b']]){
       for(const key of ['x','z','alt','tilt','rpm'])p[key]=f[id][key]+k*(n[id][key]-f[id][key]);
     }
     d.t=this.at;
   }else if(!urgent&&next>this.last+1e-6){
     this.age=Math.min(horizon*.5,next-this.last);
     predict(d,this.prev,this.age);
   }
 }
}
function far(a,b){
 return Math.hypot(a.x-b.x,a.z-b.z,a.alt-b.alt)>5;
}
