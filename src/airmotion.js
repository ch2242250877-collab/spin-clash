import { SKY, VOLCANO, STORM, bowlY, rampY, gravity as g } from './airfield.js';
import { machineStep, bridgeHeight } from './course-motion.js';
import { startRail, orbit, springHeight, sharedPad } from './skyspring.js';

// World units and seconds throughout. The visible body's support point is
// ground Y + alt. vy always measures *world* velocity, even over the bowl.
const tau = Math.PI*2, corner = tau/4;
const clamp=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x));
export const altitude=a=>bowlY(a.x,a.z)+a.alt;
const other=(duel,a)=>a.side===1 ? duel.enemy : duel.player;
export const airState=lean=>({
  alt:0, vy:0, rail:false, rising:false, diving:false, flying:false, ramp:false,
  onSpring:false, padMotion:null,
  airLock:0, skyEntry:0, orbit:0, ascentY:0, ascentR:0, entryV:0,
  entryRadial:0,railV:0, exitT:0, liftT:0, pitch:lean, diveUntil:-1, lastSky:-10
});
function notice(duel,a,kind,power,source) {
  duel.airEvents.push({kind,source,t:duel.t,arena:duel.arena,actor:a.side===1?0:1,
    x:a.x,z:a.z,alt:a.alt,power:clamp(power,.1,1)});
}
function fly(duel,a,vy,diving=false,source) {
  const wasUp=a.flying;
  a.onSpring=a.rising=a.rail=a.ramp=false;a.flying=true;a.diving=diving;
  a.liftT=duel.t;a.vy=vy;
  a.airLock=Math.max(a.airLock,duel.t+.72);
  if(!wasUp||diving)notice(duel,a,diving?'dive':'takeoff',diving?.92:vy/24,source);
}

// Estimate one intercept at release. The projectile is never teleported
// or slaved to the target; a dash or a wall bounce can clear its line.
export function dive(duel,a,b,manual=false,counter=false) {
  const x=a.x,z=a.z,y=altitude(a);
  const speed=(manual?33:28)*Math.sqrt(a.spec.drive*a.spec.surge/a.spec.m)*
    (.85+.18*a.rpm/10000)*(counter?1.22:1);
  // Clear the acrylic lip on a shallow upward parabola before the dive.
  const t0=a.rail?.357:.135;
  let t=clamp((Math.hypot(x-b.x,z-b.z)-.68)/speed,t0,.49),tx=0,tz=0;
  for(let j=0;j<4;j++) {
    const decel=b.flying||b.rail?1:Math.cos(2.48*t);
    const lead=t*(b.flying||b.rail?1:.85-.39*t);
    tx=decel*b.x+lead*b.vx-x;tz=decel*b.z+lead*b.vz-z;
    const next=clamp((Math.hypot(tx,tz)-.79)/speed,t0,.51);
    t=.36*t+.64*next;
  }
  const targetY=b.rail?SKY.y:bowlY(tx+x,tz+z)+
    (b.flying?Math.max(0,b.alt+b.vy*t-g*t*t*.5):0);
  const vy=clamp((targetY-y)/t+.5*g*t,-28,12);
  const distance=Math.max(.01,Math.hypot(tx,tz));
  const norm=(a.rail?clamp((distance-.78)/t,10,speed*1.06):speed)/distance;
  const drift=(manual?.022:.078)*Math.sin(a.phase+a.eccentric);
  a.vx=norm*(tx-drift*tz);a.vz=norm*(tz+drift*tx);
  a.dir=Math.atan2(a.vx,a.vz);
  a.lean=Math.max(.25,a.lean);a.skid*=.08;
  a.diveUntil=duel.t+t+.16;
  fly(duel,a,vy,true);
}
export function rampHeight(x,z) {
  const r=Math.sqrt(x*x+z*z);
  if(r>VOLCANO.outer)return 0;
  const d=Math.abs(((Math.atan2(x,z)+tau)%corner)-corner*.5);
  return rampY(r,d);
}
// Ground has already advanced one step. Keep the original bowl and the
// displayed wedge in the very same coordinates throughout the ride.
export function groundFeatures(duel,a,dt) {
  const r=Math.hypot(a.x,a.z);
  const radial=(a.vx*a.x+a.vz*a.z)/Math.max(.01,r);
  const side=(a.vx*a.z-a.vz*a.x)/Math.max(.01,r);
  if(duel.arena>=6)return machineStep(duel,a,dt,r,radial,side,fly);
  if(duel.arena===3){
    startRail(duel,a,r,radial,side);
  }else if(duel.arena===4){
    const h=rampHeight(a.x,a.z);
    if(a.ramp&&a.alt>.25&&r<VOLCANO.inner&&radial< -2.5&&a.airLock<duel.t) {
      const speed=clamp(10+Math.abs(radial)*.38+5*a.alt+2*a.rpm/10000,12,26);
      fly(duel,a,speed/Math.sqrt(a.spec.m),false,'ramp');
      // The inclined launcher redirects velocity inwards and spends some
      // horizontal momentum lifting heavier builds.
      a.vx=a.vx*.81-4*a.x/r;
      a.vz=a.vz*.81-4*a.z/r;
      a.airLock=duel.t+2.12;
      return;
    }
    a.alt=h;a.ramp=h>0;
  }else if(duel.arena===5&&duel.t>a.airLock) {
    const eye=r<=STORM.eye&&radial<0;
    const outer=r>=STORM.inner&&r<STORM.outer&&radial>2.5;
    if(eye||outer){
      const kick=(eye?17.2:13.8)+3*a.rpm/10000+1.2*Math.sin(a.eccentric+a.phase);
      fly(duel,a,kick/Math.sqrt(a.spec.m),false,eye?'eye':'vent');
      a.airLock=duel.t+(eye?3.06:2.74);
      if(outer){
        a.vx-=a.x/r*(radial+7.6);
        a.vz-=a.z/r*(radial+7.6);
      }
    }
  }
}

// Treat the annular floor as a solid shelf with an underside, an inner
// face, and an outer pane. Ordinary jumps, including interrupted dives,
// can rebound below the deck or above it without passing through it.
const inner=SKY.deckInner-.94,under=SKY.deckBottom-1.3,fence=SKY.screen-.86;
export function constrainSeparation(a){
  // Contact correction can move a top sideways after this tick's wall
  // sweep. Do not let a second top push the first into an acrylic edge.
  const y=altitude(a);
  if(y<=under||y>=SKY.crown)return;
  const limit=y<SKY.y-.035?inner-.002:fence-.002;
  const r=Math.hypot(a.x,a.z);
  if(r<=limit)return;
  a.x*=limit/r;a.z*=limit/r;
  a.alt=y-bowlY(a.x,a.z);
}
function glassContact(duel,a,y0,y,r0){
  const r=Math.hypot(a.x,a.z);
  if(r<inner)return y;
  const upper=SKY.y+.02;
  const nx=a.x/r,nz=a.z/r;
  const speed=a.vx*nx+a.vz*nz;
  const deflect=(inward,at)=>{
    a.x=nx*at;a.z=nz*at;
    a.vx-=nx*(speed+inward);a.vz-=nz*(speed+inward);
  };
  const impact=(speed,radius,h)=>{
    if(speed<3)return;
    const world=Math.max(h,bowlY(radius,0));
    duel.events.push({kind:'wall',glass:true,actor:a.side===1?0:1,arena:3,
      nx,nz,x:nx*radius,z:nz*radius,alt:world-bowlY(radius,0),
      power:clamp(speed/28,.15,.87),energy:.01125*a.spec.m*speed*speed,
      graze:0,dmg0:0,dmg1:0,finisherDamage:0});
    a.shock=Math.min(.51,a.shock+.006*speed);
  };
  const crosses=r0<=inner&&r>r0;
  const atEntry=crosses?y0+(y-y0)*(inner-r0)/(r-r0):y0;
  if(atEntry<=under){
    if(y>under){
      impact(a.vy,r,SKY.deckBottom);
      a.vy=-.58*Math.abs(a.vy);y=under;
    }
    return y;
  }
  if(atEntry<SKY.y-.035){
    impact(speed,SKY.deckInner,Math.min(upper,y+.5));
    deflect(Math.max(.3,speed*.61),inner-.002);
    return y;
  }
  if(r>=fence&&y<SKY.crown){
    impact(speed,SKY.screen,y+.44);
    deflect(Math.max(.4,speed*.7),fence-.002);
  }
  if(y<upper&&a.vy<0){
    // A descending top can skip off the upper surface and head back into
    // the bowl. The guide rolls it off the outer shoulder toward the hole.
    impact(-a.vy,Math.min(r,fence),upper);
    const inward=a.vx*nx+a.vz*nz;
    if(inward>-10){a.vx-=nx*(inward+10);a.vz-=nz*(inward+10);}
    a.vy=clamp(6.6-.33*a.vy,9.1,14.8);
    y=upper;
  }
  return y;
}
export function airStep(duel,a,dt) {
  if(a.rail||a.rising){orbit(duel,a,dt,notice,dive);return;}
  const y=altitude(a);
  const r0=duel.arena===3?Math.hypot(a.x,a.z):0;
  const storm=duel.arena===5&&!a.diving;
  const spin=storm?.78:0,drag=storm?.29:.064;
  const vx=a.vx,vz=a.vz;
  a.vx+=dt*(spin*vz-drag*vx);a.vz+=dt*(-spin*vx-drag*vz);
  a.x+=dt*a.vx;a.z+=dt*a.vz;
  const down=g-(storm?clamp(1-(a.x*a.x+a.z*a.z)/17)*24/a.spec.m:0);
  let nextY=y+dt*(a.vy-.5*down*dt);
  a.vy-=dt*down;
  if(duel.arena===3)nextY=glassContact(duel,a,y,nextY,r0);
  const support=duel.arena===3?sharedPad(duel,a,Math.hypot(a.x,a.z))??springHeight(a.x,a.z):
    duel.arena===4?rampHeight(a.x,a.z):
    duel.arena===7?bridgeHeight(a.x,a.z):0;
  a.alt=nextY-bowlY(a.x,a.z);
  if(a.alt<=support){
    a.alt=support;a.ramp=support>0;
    const impact=Math.max(0,-a.vy);
    if(a.diving)a.diveUntil=duel.t+.13;
    a.vy=0;a.flying=a.diving=false;
    a.shock=clamp(a.shock+impact*.008,0,.53);
    a.vx*=.94;a.vz*=.94;
    notice(duel,a,'land',impact/25);
  }
}
// Only the perpendicular component of the vertical strike adds to the
// closure speed. Once the bodies part, gravity takes over again.
export function recoil(duel,a,delta,loft) {
  a.diveUntil=-1;
  if(a.rising||a.rail) {
    fly(duel,a,clamp(a.vy+delta+5,-19,13));
    a.airLock=duel.t+1.2;
  } else if(a.flying){
    a.diving=false;
    a.vy=clamp(a.vy+delta,-26,17);
  } else if(loft>0){
    fly(duel,a,clamp(delta+loft,8.4,22));
    a.airLock=duel.t+.94;
  }
}
