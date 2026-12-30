import {SKY,bowlY,gravity} from './airfield.js';

// World-space sections of the visible bowl, acrylic track, shield and
// machinery. Expand each annulus by the entire leaning shell, not the tip.
// Each triple is [inside radius, outside radius, highest solid surface].
const base=[9.925,14,2.10];
const guards=[
  [base],[base],[base],
  [[SKY.deckInner,9.79,SKY.deckLip],[SKY.screen,10.1,SKY.crown],[9.91,11.08,3.86],base],
  [base,[11.2,13.72,3.43]],
  [base,[10.42,13.9,3.56]],
  [base,[11.10,13.93,3.25]],
  [base,[11.04,13.95,3.58]],
  [base,[11.02,13.94,3.51]]
];
const radius=1.18;
const clamp=(v,l,h)=>Math.min(h,Math.max(l,v));
const yAt=(f,t)=>f.y+t*(f.vy-.5*f.g*t);

// Exact sweep over the full life of an attempted launch. At a cylindrical
// boundary the horizontal motion has a quadratic radial distance. On each
// overlapping time interval the *minimum* of a ballistic arc is at one of
// those two ends. This also catches descents onto the far lip between ticks.
export function testClearance(arena,x,y,z,vx,vy,vz) {
  const speed=Math.hypot(vx,vz);
  if(!(speed>0&&vy>0)||!Number.isFinite(speed+x+y+z+vy)||Math.hypot(x,z)>9.42)return null;
  const along=(vx*x+vz*z)/speed,lateral=(vx*z-vz*x)/speed;
  const half=r=>Math.sqrt(Math.max(0,r*r-lateral*lateral));
  const rings=guards[arena];
  const outer=14,roof=rings.reduce((top,ring)=>Math.max(top,ring[2]),0);
  const clearT=(half(outer+radius+.04)-along)/speed;
  const f={x,y,z,vx,vy,vz,g:gravity,t:0,clearT,outer,roof,radius};
  for(const [inner,edge,h] of rings){
    const r=inner-radius;
    // A top that starts under the gantry may not emerge through its floor.
    // Above it, only an inward move across the remaining shoulder is valid.
    const beginsInBand=Math.hypot(x,z)>r;
    if(beginsInBand){
      const seated=inner===SKY.deckInner&&y>=SKY.y-.03;
      if(y<h&&!seated)return null;
    }
    const enter=beginsInBand?0:(half(r)-along)/speed;
    const exit=(half(edge+radius)-along)/speed;
    if(enter>0&&yAt(f,enter)<h+.025)return null;
    if(yAt(f,exit)<h+.025)return null;
  }
  if(yAt(f,clearT)<bowlY(outer+radius+.04,0)+.03)return null;
  // Measure the bottom of the body when the spindle passes the screen.
  const screen=arena===3?SKY.screen:9.925;
  const atScreen=(half(screen)-along)/speed;
  f.gap=yAt(f,atScreen)-(arena===3?SKY.crown:base[2]);
  return f;
}

// Only a fraction of the spring/rim energy adds to the outgoing body's
// kinetic energy. Keep its post-contact direction, blending in the actual
// blade impulse. Neither the camera nor an intended exit point participates.
export function throwPath(a,event,ix,iz,spinEnergy){
  const speed=Math.hypot(a.vx,a.vz),mass=a.spec.m;
  if(speed<9||a.vx*ix+a.vz*iz<speed*.16)return null;
  const dx=a.vx+.22*speed*ix,dz=a.vz+.22*speed*iz;
  const work=(.84*event.energy+.0125*spinEnergy)*(1-.57*event.graze**2);
  const v=Math.sqrt(speed*speed+work/(.01125*mass));
  const grip=.045*Math.cos(a.phase*a.spec.teeth-a.dir);
  const pitch=clamp((event.arena===3?.895:.675)+.22*a.tilt+grip+.007*a.vy-.17*event.graze,.44,1.13);
  const y=bowlY(a.x,a.z)+a.alt;
  // Potential energy already gained climbing the deck counts against the
  // vertical launch budget. A high interception cannot multiply its lift.
  const liftLimit=Math.sqrt(2*gravity*Math.max(0,11.8-y));
  const planar=clamp(v*Math.cos(pitch),0,51),vy=clamp(v*Math.sin(pitch),0,Math.min(43,liftLimit));
  const k=planar/Math.hypot(dx,dz);
  return testClearance(event.arena,a.x,y,a.z,dx*k,vy,dz*k);
}

export function beginThrow(duel,a,event,victim,path) {
  path.victim=victim;
  // Preserve an immutable takeoff and create fresh state for every tick.
  // Replay snapshots are shallow copies and must keep their own timing.
  duel.launch=a.eject=event.flight=path;
  event.ejection=victim;
  a.rail=a.rising=a.diving=a.ramp=false;a.flying=true;
  a.vx=path.vx;a.vy=path.vy;a.vz=path.vz;
  a.counterWindow=0;
  // Reserve one point of durability for the exit itself when the same
  // strike would also have knocked the body down on the spot.
  const key=victim?'dmg1':'dmg0';
  if(a.hp===0&&event[key]){a.hp=1;event[key]--;}
  duel._launchHit=event;
}

export function advanceThrow(duel,body,dt){
  const f=duel.launch,t=Math.min(f.clearT,f.t+dt);
  const q=duel.launch=body.eject={...f,t};
  body.phase+=dt*body.rpm*Math.PI/30;
  body.x=f.x+t*f.vx;
  body.z=f.z+t*f.vz;
  body.vy=f.vy-f.g*t;
  body.alt=yAt(f,t)-bowlY(body.x,body.z);
  body.tilt+=dt*(.29-body.tilt)*7;
  body.dir+=dt*2.1;
  if(t<f.clearT||Math.hypot(body.x,body.z)<=f.outer+f.radius)return false;
  const source=duel._launchHit,speed=Math.hypot(f.vx,f.vz);
  const terminal={...source,kind:'escape',finish:'out',victim:f.victim,
    fx:f.vx/speed,fz:f.vz/speed,x:body.x,z:body.z,alt:body.alt,flight:q,
    dmg0:0,dmg1:0,finisherDamage:body.hp};
  delete terminal.ejection;
  terminal[f.victim?'dmg1':'dmg0']=body.hp;
  body.hp=0;body.out=true;
  duel.events.push(terminal);
  duel.result={winner:f.victim?'player':'enemy',reason:'out'};
  return true;
}
