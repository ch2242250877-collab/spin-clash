import {Duel} from './physics.js';

const hz=180, clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const motion='x z alt vx vz vy phase dir tilt lean shock rpm boostTime flying diving rail ramp onSpring rising liftT padMotion'.split(' ');

// Run a separate world in the host's seat order, even on the guest. This
// preserves the order of random draws, contact normals and spring ownership.
// Neither speculative contacts nor replayed inputs can emit audiovisual events.
export class Predictor{
 constructor(options,rtt){
   this.sim=new Duel(options);
   this.rtt=rtt||0;
   this.clock=0;this.confirmed=0;this.seq=0;this.pending=null;
   this.offsets=[{x:0,z:0},{x:0,z:0}];
   this.rewinds=0;
 }
 get maxLead(){
   // Up to 250 ms in normal play. On a jittery long path, bridge a single
   // retransmission as well, but never run more than 450 ms unconfirmed.
   return clamp(Math.ceil(27+this.rtt*.24),45,81);
 }
 press(d){
   const s=this.sim;
   if(this.pending||!d.ready||s.result||s.launch||!s.rivalBoost())return null;
   this.pending={id:++this.seq,tick:s._ticks};
   this.present(d,0);
   return this.pending;
 }
 restore(frame){
   const s=this.sim,k=frame.state;
   if(!k)throw Error('Missing physics checkpoint');
   if(this.pending&&this.pending.id<=k.ack)this.pending=null;
   if(s._ticks>k.tick)this.rewinds++;
   Object.assign(s.player,frame.b);
   Object.assign(s.enemy,frame.a);
   s.t=frame.t;s._ticks=k.tick;s._left=0;s._seed=k.seed;
   s._lastClash=k.clash;s._releaseAt=k.release;
   s.cooldown=k.cd;s.remoteCooldown=frame.cool;
   s.launch=null;s.result=null;s.events.length=0;s.airEvents.length=0;
   this.confirmed=k.tick;
 }
 advance(to){
   const s=this.sim;
   if(to>s._ticks&&!s.result&&!s.launch)s.step((to-s._ticks)/hz);
   s.events.length=0;s.airEvents.length=0;
 }
 reconcile(frame,previous){
   const s=this.sim;
   this.restore(frame);
   const target=Math.max(this.confirmed,Math.min(previous,this.confirmed+this.maxLead));
   if(this.pending){
     this.advance(Math.min(target,this.pending.tick));
     s.rivalBoost();
   }
   this.advance(target);
 }
 present(d,dt){
   const s=this.sim;
   // Only confirmed frames may change health, trigger counter cues, award
   // a finisher, show ejection or write to the replay and match report.
   if(s.launch||s.result)return;
   d.cooldown=s.remoteCooldown;d.t=s.t;
   const decay=Math.exp(-dt*27);
   for(let i=0;i<2;i++){
     const out=i?d.enemy:d.player,body=i?s.player:s.enemy,offset=this.offsets[i];
     for(const key of motion)out[key]=body[key];
     offset.x*=decay;offset.z*=decay;
     out.x+=offset.x;out.z+=offset.z;
   }
   // Offsets live only in the displayed pose. Never smooth through a blade
   // or across the edge of the bowl, rail, spring or landing surface.
   const a=d.player,b=d.enemy;
   if(Math.hypot(a.x-b.x,a.z-b.z)<1.72||[a,b].some(p=>Math.hypot(p.x,p.z)>9.14||p.rail||p.rising||p.onSpring)){
     a.x=s.enemy.x;a.z=s.enemy.z;b.x=s.player.x;b.z=s.player.z;
     for(const v of this.offsets)v.x=v.z=0;
   }
 }
 step(d,dt,receiver){
   if(this.terminal)return receiver.apply(d,dt);
   const q=receiver.queue,sim=this.sim,previous=sim._ticks;
   const shown=d.t;
   let latest=null,poses;
   if(q.length){
     // Record each accepted frame once, even when a stalled channel delivers
     // several at once. The catch-up simulation has no onTick callback.
     poses=[d.player,d.enemy].map(b=>motion.map(k=>b[k]));
     for(const f of q){
       Object.assign(d.player,f.a);Object.assign(d.enemy,f.b);
       d.cooldown=f.cool;d.t=f.t;d.result=f.result;d.launch=f.launch;
       d.events.push(...f.events);d.airEvents.push(...f.air);
       d.onTick?.(d);
       latest=f;
     }
     q.length=0;
     if(latest.result||latest.launch){
       this.terminal=true;this.pending=null;
       receiver.prev=latest;receiver.at=latest.t;
       return;
     }
     this.reconcile(latest,previous);
     for(let i=0;i<2;i++){
       const p=i?sim.player:sim.enemy,o=this.offsets[i];
       const dx=poses[i][0]-p.x,dz=poses[i][1]-p.z;
       const smooth=previous>=this.confirmed&&!d.events.length&&!d.airEvents.length&&Math.hypot(dx,dz)<1.45;
       o.x=smooth?dx:0;o.z=smooth?dz:0;
     }
   }
   // Follow a continuous local clock, nudged toward the estimated host time.
   // Cap the replay window when a background tab or bad link stalls.
   this.clock+=Math.min(dt,.12)*hz;
   if(latest){
     const drift=this.confirmed+clamp(this.rtt*.0005,0,.20)*hz-this.clock;
     if(Math.abs(drift)>4)this.clock+=clamp(.12*drift,-1,2);
   }
   this.clock=clamp(this.clock,this.confirmed,this.confirmed+this.maxLead);
   this.advance(Math.round(this.clock));
   if((sim.result||sim.launch)&&poses&&d.t<shown){
     // A speculative knockout is not a verdict. Keep the last displayed
     // pose until the authoritative frame catches up or disproves it.
     d.t=shown;
     for(const [i,p] of [d.player,d.enemy].entries()){
       for(let j=0;j<motion.length;j++)p[motion[j]]=poses[i][j];
     }
   }
   this.present(d,dt);
 }
}
