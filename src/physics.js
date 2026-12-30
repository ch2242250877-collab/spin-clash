import {assemble} from './parts.js';
import {makeRival} from './rivals.js';
import {airState,airStep,groundFeatures,dive,altitude,recoil,constrainSeparation} from './airmotion.js';
import {throwPath,beginThrow,advanceThrow} from './containment.js';

// 1 world unit = radius of the unscaled art. The arena surface is
// y = 1.25 (r / 10)^2, so the horizontal force of gravity is nearly
// linear in r. Use scaled gravity for the tabletop time scale.
const LIMIT = 10 - .86, CONTACT = .86 * 2;
const H = 1 / 180, PACE = 1.3, G = 148 * .025 * PACE ** 2, DEG = Math.PI / 180;
const MAX_TIME = 30, CRITICAL = 25, IDLE = 940;
// Kinetic scale for the damage model. A unit top weighs 36 g, a world
// unit spans 25 mm, and the effective inertia is 0.55 m r². With mass in
// grams, lengths in metres and time in seconds these energies are in mJ.
const UNIT = .025, GRAMS = 36, BLADE_RADIUS = UNIT * CONTACT / 2;
const MIN_FINISH_ENERGY = 6; // mJ at the lock; excludes slipping over the rim
const spinEnergy = a => .5 * .55 * GRAMS * a.spec.m * (BLADE_RADIUS * a.rpm * Math.PI / 30) ** 2;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(x, b));
const tops = [
  // mass, rim bite, armor, bearing resistance, launch speed, tip traction, blade pattern
  {m: 1.00, bite: 1.28, armor: .95,  drag: 1.09, drive: 1.1,  grip: 1.12, teeth: 3, edge: .26},
  {m: 1.10, bite: .91,  armor: 1.22, drag: 1.13, drive: .93,  grip: .87,  teeth: 6, edge: .12},
  {m: .96,  bite: .88,  armor: .93,  drag: .72,  drive: .90,  grip: .94,  teeth: 8, edge: .05}
];
export function gearSpec(type, bit = type, weight = 0, core = 0, plate = 0) {
  return assemble(tops[type],type,bit,weight,core,plate);
}

// Map the same physical coefficients used in combat to 0–100 garage scales.
// Keep the stock machines near 90 in their specialty. Leave extra room
// for cooperating parts, especially armor, whose stacked range is wider.
function rating(v,stat) {
  if (v>80) {
    const headroom=stat===1 ? 44 : 31;
    v=v<=95 ? 80+2*(v-80)/3 : 90+10*(v-95)/headroom;
  }
  return Math.round(clamp(v,0,100));
}

export function gearStats(type, bit = type, weight = 0, core = 0, plate = 0) {
  const s = gearSpec(type,bit,weight,core,plate);
  return [
    70 * s.bite + 32 * s.drive - 30 + 18*(s.surge-1) + 7*(s.spring-1) + 10*(s.wall-1),
    152 * s.armor - 89,
    166 - 95 * s.drag
  ].map(rating);
}

const surfaces = [
  // tip traction, rolling friction, spin load, wall restitution, rim-out speed
  {grip: 1,    rolling: .36, drag: 1,    bounce: .73, lip: 12.6},
  {grip: 1.33, rolling: .57, drag: 1.21, bounce: .53, lip: 13.2},
  {grip: .59,  rolling: .22, drag: .87,  bounce: .88, lip: 11.4},
  {grip: .95,  rolling: .32, drag: .93,  bounce: .78, lip: 12.3},
  {grip: 1.16, rolling: .41, drag: 1.05, bounce: .69, lip: 12.8, wear:1.10},
  {grip: .83,  rolling: .33, drag: .88,  bounce: .81, lip: 12.3, wear:1.10},
  {grip:1.03,rolling:.33,drag:.98,bounce:.77,lip:12.5,wear:1.05},
  {grip:.69,rolling:.26,drag:.91,bounce:.84,lip:11.9,wear:1.08},
  {grip:1.12,rolling:.39,drag:.96,bounce:.74,lip:12.6,wear:1.08}
];
function launch(power, angle, type, side, floor, bit = type, weight = 0, core = 0, plate = 0) {
  const spec = gearSpec(type,bit,weight,core,plate), a = angle * DEG, lean = Math.abs(a);
  const speed = (5.7 + 6.8 * power) * spec.drive * PACE;
  const heading = a * .79 * floor.grip * spec.grip;
  return {
    type, bit, weight, core, plate, spec, side, x: 0, z: side * 6.4,
    vx: side * speed * Math.sin(heading), vz: -side * speed * Math.cos(heading),
    rpm: (2300 + 7700 * power) * (1 - .34 * lean * lean),
    tilt: lean, dir: side * (a < 0 ? -1 : 1) * Math.PI / 2,
    lean, shock: 0, boostTime: 0, phase: 0, hp: 100, out: false, broken: false,
    skid: 0, eccentric: 0, railTime: 0,
    counterWindow: 0, counterTime: 0, counterUsed: false, counterManual: false, reserve: 0,
    ...airState(lean)
  };
}

// A burst trades angular momentum for tip traction. Aim once, with a short
// intercept lead. Everything after the push is governed by the bowl and rims.
function push(a, b, duel, counter = false, manual = false) {
  const floor=duel._floor;
  const air=a.rail||a.flying||a.rising;
  const dx = b.x - a.x, dz = b.z - a.z;
  const v = (counter ? (manual ? 26 : 23) + a.reserve * .07 : 11.4 + 3.4 * a.rpm / 10000) *
    a.spec.drive * a.spec.surge * (.74 + .26 * floor.grip) * PACE;
  const lead = Math.min(counter ? .46 : .34, Math.max(0, Math.hypot(dx, dz) - CONTACT) / v);
  const tx = dx * (1 - .5 * G * lead * lead) + (b.vx - .12 * a.vx) * lead;
  const tz = dz * (1 - .5 * G * lead * lead) + (b.vz - .12 * a.vz) * lead;
  const scale = v / Math.max(.01, Math.hypot(tx, tz));
  if (air) dive(duel,a,b,manual,counter);
  else {
    a.vx = .12 * a.vx + scale * tx;
    a.vz = .12 * a.vz + scale * tz;
  }
  if (counter) {
    a.counterUsed = true;
    a.counterManual = manual;
    a.counterWindow = 0;
    a.counterTime = a.boostTime = .78;
    a.skid *= .05;
  } else {
    a.rpm -= 440;
    a.boostTime = .60;
  }
  if(!air)a.dir = Math.atan2(tx, tz);
  a.lean = Math.max(.19, a.lean);
}

// A clash can trip a damaged spring. Low durability by itself never
// triggers a counter. Only the next damaging contact gets another roll.
function counterChance(a, b, damage, impact) {
  if (!damage || a.hp > CRITICAL || !a.hp || a.counterUsed) return 0;
  const danger = 1 - a.hp / CRITICAL;
  const deficit = clamp((b.hp - a.hp) / 18, -1, 1);
  const severity = clamp(damage / 10);
  return (.025 + .17 * danger + .055 * impact + .08 * Math.max(0,deficit)) *
    (1 + .73 * Math.min(0,deficit)) * (.42 + .58 * severity);
}

function tryCounter(duel,a,b,event) {
  if (a.counterWindow || b.counterWindow) return;
  const impact = clamp(event.energy / 32) * (1 - .66 * event.graze ** 2);
  const p = event.chance0 = counterChance(a,b,event.dmg0,impact);
  const q = event.chance1 = counterChance(b,a,event.dmg1,impact);
  if (!p && !q) return;
  // The two non-overlapping ranges give each side its exact probability
  // without favoring either. One hit cannot prime both counters.
  const draw = duel._random();
  if (draw >= p+q) return;
  event.armed = draw < p ? 0 : 1;
  const top = event.armed ? b : a;
  top.counterWindow = 1.25 + .16 * Math.sin(top.eccentric);
}

function autoCounter(a, b, duel) {
  if (a.counterWindow <= 0) return false;
  a.counterWindow -= H;
  if (a.counterWindow > 1e-9) return false;
  push(a,b,duel,true);
  return true;
}

function coast(a, loss) {
  // RPM is a performance stat. Only zero durability can topple a body.
  a.rpm = Math.max(Math.min(a.rpm, IDLE), a.rpm - loss);
}

function advance(a, duel) {
  const f = duel._floor;
  const v2 = (a.vx * a.vx + a.vz * a.vz) / PACE ** 2, v = Math.sqrt(v2);
  const rpm = a.rpm / 10000, spec = a.spec;
  a.phase += H * a.rpm * Math.PI / 30;
  a.boostTime = Math.max(0, a.boostTime - H);
  a.counterTime = Math.max(0, a.counterTime - H);
  a.railTime = Math.max(0, a.railTime - H);
  a.lean *= 1 - .51 * H * f.grip * PACE;
  a.shock *= 1 - 2.7 * H * PACE;
  a.skid *= 1 - H * (4 + 1.4 * f.grip);
  // Faster precession as spin runs down. A tilted tip moves laterally
  // against the surface, converting spin into an arcing approach.
  a.dir += H * PACE * (.58 + .37 / Math.max(.07, rpm) + .026 * v);
  const wobble = Math.pow(clamp(1 - rpm / .33), 2);
  const wear = 1 - a.hp / 100;
  const target = Math.min(.86, .015 + a.lean + a.shock + .00024 * v2 + .094 * wear * wear +
    wobble * (.56 + .16 * Math.cos(2 * a.dir)));
  a.tilt += (target - a.tilt) * (H * 11);
  if(a.flying||a.rail||a.rising){
    airStep(duel,a,H);
    coast(a,H*spec.drag*(a.rail||a.rising?225:68));
    if(a.rail||a.rising)return;
    return boundary(a,duel,v,rpm,spec,wear);
  }
  // Surface polishing varies in broad patches. Both tips sample exactly
  // the same spatial field; no frame-dependent rolls or random steering.
  const patch = Math.sin(.65 * a.x + .27 * a.z + duel._grainX) *
    Math.cos(.81 * a.z - .21 * a.x + duel._grainZ);
  const track = 1 + patch * (.36 - .12 * f.grip);
  const eccentricity = Math.sin(a.dir * 2 + a.eccentric) * (.12 + .14 * wear + spec.offset);
  const grip = f.grip * spec.grip * track;
  const thrust = PACE ** 2 * grip * (rpm * (15 * a.lean + 3.1) + 10 * a.shock + 6 * wobble);
  const drag = PACE * f.rolling * track * spec.grip * (1 + .55 * a.tilt);
  // The skid term rotates velocity rather than adding speed. Its sign is
  // set by the initial tip offset or the last loaded blade flank.
  const curve = PACE * (.7 * grip + .3) * Math.sqrt(rpm) *
    (.45 + .52 * clamp(1 - v / 16) + .85 * a.lean + a.shock + eccentricity) + a.skid;
  const ax = -G * a.x - drag * a.vx + curve * a.vz + thrust * Math.sin(a.dir);
  const az = -G * a.z - drag * a.vz - curve * a.vx + thrust * Math.cos(a.dir);
  a.vx += H * ax;
  a.vz += H * az;
  a.x += H * a.vx;
  a.z += H * a.vz;
  coast(a, H * PACE * f.drag * spec.drag * (50 + 31 * rpm + .05 * v2 + 130 * a.tilt * a.tilt + 12 * wear));
  if(duel.arena>=3)groundFeatures(duel,a,H);
  return boundary(a,duel,v,rpm,spec,wear);
}
function boundary(a,duel,v,rpm,spec,wear){
  const f=duel._floor;
  if (a.x * a.x + a.z * a.z < LIMIT * LIMIT) return;
  const r = Math.hypot(a.x, a.z), nx = a.x / r, nz = a.z / r;
  const speed = (a.vx * nx + a.vz * nz) / PACE;
  const slide = (a.vx * nz - a.vz * nx) / PACE;
  a.x = nx * LIMIT;
  a.z = nz * LIMIT;
  if (speed <= 0) return;
  const rail = rpm > .31 && speed > 4.8 && slide < 4.4 &&
    Math.cos(spec.teeth * (a.phase - Math.atan2(nx,nz))) > -.26;
  if (speed > 1) {
    const energy = .5 * GRAMS * spec.m * (speed * PACE * UNIT) ** 2 + .0014 * spinEnergy(a) * clamp(speed / 15);
    const damage = duel.launch?0:Math.min(a.hp, Math.round(energy * .52 / spec.armor));
    a.hp -= damage;
    const ev = {kind: 'wall', x: nx * 9.8, z: nz * 9.8, nx, nz,
      graze:clamp(Math.abs(slide)/(v+.01)), arena:duel.arena, actor:a.side===1 ? 0 : 1,
      power: clamp(speed / 13), energy, dmg0:a.side === 1 ? damage : 0, dmg1:a.side === -1 ? damage : 0,
      finisherDamage:0};
    if(a.alt>0)ev.alt=a.alt;
    duel.events.push(ev);
    // Speeds alone cannot decide a ring out. A hit *on* the glass is a
    // bounce (or a last point lost), however hard it hits the inner face.
    if (rail && a.hp) ev.special = 'rail';
  }
  // Lose some speed to the rubber lining. A spinning rim also provides
  // a small sideways impulse at contact.
  // When a tooth catches against the liner it trades extra spin for a
  // fast, curved return. The ordinary rebound still dissipates energy.
  const vt = slide * .86 - (rail ? 11.4 : 3.1) * rpm;
  const bounce = speed * f.bounce * spec.wall + (rail ? 7.1 * rpm : 0);
  a.vx = PACE * (-bounce * nx + vt * nz);
  a.vz = PACE * (-bounce * nz - vt * nx);
  if (rail) {
    a.skid = -3.5 * rpm;
    a.railTime = .94;
  }
  coast(a, (40 + 13 * speed + (rail ? 60 : 0)) / spec.armor);
  a.shock += .012 * speed;
}

function strike(a, facing, brace) {
  // Moderate tilt brings the leading edge of the blade into contact.
  const edge = 1 + .23 * Math.sin(Math.min(Math.PI, a.lean * 6.1));
  // A direct blade tip hit transfers more energy than a smooth flank.
  const contact = 1 + a.spec.edge * Math.cos(a.spec.teeth * (a.phase - facing));
  return a.spec.bite * Math.sqrt(Math.max(0, a.rpm) / 10000) * edge * contact *
    (1 + .90 * brace);
}
function takeHit(a, force, speed, brace, burst) {
  const loss = ((135 + 10.7 * speed + 273 * force) * (.50 + .50 * force) +
    320 * burst) * (1 + .7 * a.tilt * a.tilt) * (1 - .27 * brace) / a.spec.armor;
  coast(a, loss * .285);
  a.shock = Math.min(.5, a.shock + loss * .00022);
  a.boostTime = a.counterTime = 0;
}

// Resolve ordinary wear independently of the chance of a broken lock.
// Even an unremarkable tap can take the final point of durability.
function loadOn(a, attacker, incoming, recoil, brace, vn, graze, floor, flankLoad) {
  const counter = attacker.counterTime > 0;
  const load = (.90 * incoming + .10 * recoil) * (1 - .25 * brace) *
    (1 + .42 * a.tilt * a.tilt) / a.spec.armor;
  const stressFactor=floor.wear ? floor.wear * (a.flying||attacker.flying ? 1.18 : 1) : 1;
  const raw = (1.45 + .063 * vn + 1.63 * Math.sqrt(load)) * flankLoad * stressFactor *
    (counter ? (attacker.counterManual ? 1.36 : .82) : 1) *
    (a.counterWindow ? .85 : a.counterTime ? (a.counterManual ? .34 : .56) : 1);
  const damage = Math.max(1, Math.round(raw));
  if (!a.counterUsed) a.reserve = Math.min(30*a.spec.spring,a.reserve + .18 * incoming * a.spec.spring);
  const direct = clamp((vn - 6) / 11) * (1 - graze ** 2);
  const stress = clamp((load - 3) / 14);
  const exposure = counter ? clamp((50 - a.hp) / 24) * (attacker.counterManual ? .53 : .22) :
    clamp(((a.counterWindow ? 15 : CRITICAL) - a.hp) / 17) * .66;
  const fail = direct * stress * exposure * (1 - .75 * brace);
  const lift = clamp((12.6 / floor.lip) ** 2 *
    clamp((Math.hypot(a.vx,a.vz) / PACE - 6) / 9) * (.67 + .28 * a.tilt) / a.spec.m, 0, .82);
  const rupture = fail * (1-lift), launch = fail * lift;
  return {damage, rupture, launch, lift, raw};
}

function finishDamage(a, event, victim) {
  event.finisherDamage = a.hp;
  event[victim ? 'dmg1' : 'dmg0'] += a.hp;
  a.hp = 0;
}

function collide(a, b, duel) {
  const dx = b.x - a.x, dz = b.z - a.z;
  if (dx * dx + dz * dz >= CONTACT * CONTACT) return;
  const d = Math.hypot(dx, dz);
  const lifted=!!(a.alt||b.alt||a.flying||b.flying||a.rising||b.rising);
  // A pair of oblate shells can pass over and under each other. The
  // ellipsoid is widest at the blade ring and tapers to the support tip.
  const dy=lifted?altitude(b)-altitude(a):0;
  const ry=clamp(dy/.89,-1,1);
  const reach=lifted ? CONTACT*Math.sqrt(1-ry*ry) : CONTACT;
  if(d>=reach)return;
  const nx = d ? dx / d : 1, nz = d ? dz / d : 0;
  // During the first 0.2s of a burst a planted tip resists recoil.
  // Triggering too early spends the charge before the rims meet.
  const ba = clamp((a.boostTime - .16) / .24), bb = clamp((b.boostTime - .16) / .24);
  const ia = (1 - .11 * ba) / a.spec.m, ib = (1 - .11 * bb) / b.spec.m;
  const sep = (reach - d + 1e-5) / (ia + ib);
  a.x -= ia * nx * sep; a.z -= ia * nz * sep;
  b.x += ib * nx * sep; b.z += ib * nz * sep;
  if(duel.arena===3&&lifted){constrainSeparation(a);constrainSeparation(b);}
  const planar = ((a.vx - b.vx) * nx + (a.vz - b.vz) * nz) / PACE;
  const vertical=(a.vy-b.vy)/PACE;
  const ny=lifted?clamp(ry*1.22,-.975,.975):0;
  const horizontal=lifted?Math.sqrt(1-ny*ny):1;
  const vn=planar*horizontal+ny*vertical;
  if (vn <= 0||duel.t<duel._releaseAt) return;
  duel._lastClash = duel.t;
  if(lifted)duel._releaseAt=duel.t+.105;
  const lateral=((a.vx-b.vx)*nz-(a.vz-b.vz)*nx)/PACE;
  const graze=Math.abs(lateral)/Math.hypot(lateral,vn);
  const boost=a.boostTime>0||b.boostTime>0;
  const heading = Math.atan2(nx, nz);
  const fa = strike(a, heading, ba), fb = strike(b, heading + Math.PI, bb);
  // Only the approach on the contact normal and a small, engagement-dependent
  // share of rim rotation can load the locks. A fast sideways skim transfers
  // very little, even if both tops are near their maximum RPM.
  const reduced = GRAMS * a.spec.m * b.spec.m / (a.spec.m + b.spec.m);
  const translation = .5 * reduced * (UNIT * vn * PACE) ** 2;
  const bite = .0067 * clamp(vn / 18) * (1 - .80 * graze * graze);
  const discharge = body => body.counterTime ?
    body.reserve * (body.counterManual ? 1 : .84) * clamp(vn/16) * (1-graze**2) : 0;
  const ra = discharge(a), rb = discharge(b);
  const diveA=a.diveUntil>=duel.t,diveB=b.diveUntil>=duel.t;
  const accent=(diveA===diveB?0:diveA?.22:-.22);
  const ea = translation * (.5+accent) + spinEnergy(a) * fa * bite + ra;
  const eb = translation * (.5-accent) + spinEnergy(b) * fb * bite + rb;
  // Restitution + interlocking blade impulse, plus a tangential impulse
  // from the two spinning surfaces sliding in opposite directions.
  const faceA = (a.phase - heading) * a.spec.teeth;
  const faceB = (b.phase - heading - Math.PI) * b.spec.teeth;
  // Impact on the edge of a blade carries load differently from impact
  // in the slot behind it. Also account for which mass drove into contact.
  const travel = ((a.vx + b.vx) * nx + (a.vz + b.vz) * nz) / PACE;
  const leverage = .18 * (Math.cos(faceA) - Math.cos(faceB)) +
    .13 * clamp(travel / 11, -1, 1);
  const flank = .5 * (Math.sin(faceA) + Math.sin(faceB));
  const lock = vn > 13 && graze < .6 && Math.cos(faceA) + Math.cos(faceB) > 1;
  const slip = graze > .79 && Math.abs(lateral) > 11;
  const normal = (1.67 * vn - .22 * Math.max(0, vn - 24) +
    (lock ? 8.3 : 7.45) * (fa / (1 + .92 * ba) + fb / (1 + .92 * bb))) / (ia + ib);
  const tangent = Math.min(.45 * normal, (2.05 + 1.4 * flank) * (fa + fb)) +
    (slip ? .19 * lateral : lock ? 3.1 * flank : 0);
  const jx = PACE * (normal * horizontal * nx + tangent * nz), jz = PACE * (normal * horizontal * nz - tangent * nx);
  a.vx -= ia * jx; a.vz -= ia * jz;
  b.vx += ib * jx; b.vz += ib * jz;
  const scrub = slip ? 3.5 : lock ? 2.05 : .98;
  a.skid = scrub * Math.sin(faceA) / a.spec.m;
  b.skid = scrub * Math.sin(faceB) / b.spec.m;
  const left = loadOn(a, b, eb, ea, ba, vn, graze, duel._floor, 1-leverage);
  const right = loadOn(b, a, ea, eb, bb, vn, graze, duel._floor, 1+leverage);
  if (left.damage >= a.hp && right.damage >= b.hp) {
    // Both locks could fail in a full contact. Once the first gives,
    // pressure vents and the other only takes the elapsed load.
    const ta = a.hp / left.raw, tb = b.hp / right.raw;
    if (ta+.005 < tb) right.damage = Math.floor(right.raw*ta);
    if (tb+.005 < ta) left.damage = Math.floor(left.raw*tb);
  }
  left.damage = Math.min(a.hp,left.damage);
  right.damage = Math.min(b.hp,right.damage);
  const event = {kind: 'hit', nx, nz, graze, boost, arena:duel.arena,
    x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, power: clamp(normal / 34),
    energy: ea + eb, radial:vn*PACE*UNIT, slipAngle:Math.asin(graze)*180/Math.PI,
    translation, reserveEnergy:ra+rb, dmg0:left.damage, dmg1:right.damage,
    burstChance:0,outChance:0,finisherDamage:0,chance0:0,chance1:0};
  if(duel.arena>=3) {
    event.alt=(a.alt+b.alt)*.5;
    const midair=Math.max(a.alt,b.alt)>1.12;
    const rush=diveA||diveB;
    const launch=vn>14&&event.energy>21&&graze<.68&&(rush||lock||Math.cos(faceA-faceB)>.63);
    const pop=launch?clamp(5+vn*.43,10,19):0;
    const upA=diveA===diveB?eb>ea:diveB;
    if(rush)event.aerial='dive';
    else if(midair)event.aerial='air';
    else if(pop)event.aerial='launch';
    else if(lifted)event.aerial='air';
    if(rush)event.diver=diveA?0:1;
    event.verticalSpeed=Math.abs(vertical)*PACE*UNIT;
    recoil(duel,a,-ia*ny*normal*PACE,upA?pop:0);
    recoil(duel,b,ib*ny*normal*PACE,upA?0:pop);
  }
  if (a.counterTime || b.counterTime) {
    const useA = a.counterTime && (!b.counterTime || ea >= eb);
    const source = useA ? a : b;
    event.counter = useA ? 0 : 1;
    event.manual = source.counterManual;
    event.comeback = source.hp < (useA ? b.hp : a.hp);
  }
  if (a.railTime || b.railTime) event.special = 'chain';
  else if (lock) event.special = 'lock';
  else if (slip) event.special = 'slip';
  a.railTime = b.railTime = 0;
  duel.events.push(event);
  a.hp -= left.damage;
  b.hp -= right.damage;
  takeHit(a, fb, vn, ba, bb);
  takeHit(b, fa, vn, bb, ba);
  // Competing failure modes share a single seeded draw. This keeps the
  // probabilities symmetric and ensures one cinematic subject per contact.
  if (event.energy < MIN_FINISH_ENERGY || (!a.hp && !b.hp)) return;
  let victim, burst;
  if (!a.hp || !b.hp) {
    // A spent lock can still come apart on a forceful last impact.
    // Gentle final scrapes exhaust HP and end with a normal spin-down.
    victim = !a.hp ? 0 : 1;
    const final = clamp((vn - 6) / 7) * clamp((event.energy - 5) / 7) * (1 - .6 * graze ** 2);
    event.outChance = final * (victim ? right.lift : left.lift);
    event.burstChance = final - event.outChance;
    const sample = duel._random();
    if (sample >= final) return;
    burst = sample < event.burstChance;
  } else {
    const l = left.rupture + left.launch, r = right.rupture + right.launch;
    if (l + r === 0) return;
    const divisor=Math.max(1,(l+r)/.92);
    event.outChance=(left.launch+right.launch)/divisor;
    event.burstChance=(left.rupture+right.rupture)/divisor;
    const sample = duel._random() * divisor;
    if (sample >= l + r) return;
    victim = sample < l ? 0 : 1;
    burst = victim ? sample - l < right.rupture : sample < left.rupture;
  }
  const body = victim ? b : a;
  const len = Math.hypot(jx,jz);
  const scale = (victim ? 1 : -1) / len;
  if (burst) {
    Object.assign(event, {finish:'burst', victim, fx:jx*scale, fz:jz*scale});
    finishDamage(body,event,victim);
    body.broken = true;
    body.rpm = 0;
  } else {
    const path=throwPath(body,event,jx*scale,jz*scale,spinEnergy(body));
    if(path)beginThrow(duel,body,event,victim,path);
    else event.blocked=true;
  }
}

export class Duel {
  constructor({power = .8, angle = 0, type = 0, bit = type, weight = 0, core = 0, plate = 0, arena = 0, round = 1, seed = 1, rival = null, remote = null} = {}) {
    this.t = 0;
    this.pvp=!!remote;this.remoteCooldown=0;
    this.cooldown = 0;
    this.events = [];
    this.airEvents = [];
    this.result = null;
    this.launch = null;
    this._left = 0;
    this._ticks = 0;
    this._lastClash = 0;
    this._releaseAt = 0;
    this._seed = (seed ^ Math.imul(round, 0x9e3779b1)) >>> 0;
    this._floor = surfaces[arena];this.arena=arena;
    this.player = launch(clamp(power), clamp(angle, -30, 30), type, 1, this._floor, bit, weight, core, plate);
    const level = clamp((round - 1) / 4);
    const opponent = this.rival = rival ?? makeRival(seed,round);
    this.enemy = launch(remote?clamp(remote.power):.63 + .16 * level + (.32 - .12 * level) * this._random(),
      remote?clamp(remote.angle,-30,30):this._random() * 40 - 20, opponent.type, -1, this._floor,
      opponent.bit, opponent.weight, opponent.core, opponent.plate);
    this._next = !remote&&round > 1 ? 4.5 + this._random() * 4 : Infinity;
    this._interval = Math.max(6, 13 - round);
    this._grainX = 2 * Math.PI * this._random();
    this._grainZ = 2 * Math.PI * this._random();
    this.enemy.x = remote ? 0 : (this._random() - .5) * 2.7;
    for (const a of [this.player,this.enemy]) {
      a.phase = 2 * Math.PI * this._random();
      a.eccentric = 2 * Math.PI * this._random();
      a.skid = (this._random() - .5) * (remote||a === this.player ? 1.22 : 2.85);
    }
  }
  _random() {
    let n = this._seed = (this._seed + 0x6d2b79f5) >>> 0;
    n = Math.imul(n ^ (n >>> 15), 1 | n);
    n ^= n + Math.imul(n ^ (n >>> 7), 61 | n);
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  }
  get ready() { return !this.result && !this.launch && (this.player.counterWindow > 0 ||
    (this.cooldown === 0 && this.player.rpm > 1000)); }
  boost() {
    if (!this.ready) return false;
    push(this.player, this.enemy, this, this.player.counterWindow>0, true);
    this.cooldown = 4;
    return true;
  }
  rivalBoost(){
    const a=this.enemy;
    if(!this.pvp||this.result||this.launch||!(a.counterWindow>0||this.remoteCooldown===0&&a.rpm>1000))return false;
    push(a,this.player,this,a.counterWindow>0,true);this.remoteCooldown=4;
    return true;
  }
  step(dt) {
    if (this.result || !Number.isFinite(dt) || dt <= 0) return this.result;
    this._left += dt;
    const a = this.player, b = this.enemy;
    while (!this.result && this._left >= H - 1e-10) {
      this._left -= H;
      this.t = ++this._ticks * H;
      this.cooldown = this.cooldown > H + 1e-10 ? this.cooldown - H : 0;
      this.remoteCooldown=Math.max(0,this.remoteCooldown-H);if(this.remoteCooldown<1e-9)this.remoteCooldown=0;
      if(this.launch) {
        // Momentum is locked in after separation. Keep the surviving top
        // moving; score the exit only after the *whole* body clears.
        const victim=this.launch.victim;
        advance(victim?a:b,this);
        advanceThrow(this,victim?b:a,H);
        if(this.onTick)this.onTick(this);
        continue;
      }
      if (autoCounter(a,b,this)) this.cooldown = 4;
      if (autoCounter(b,a,this)){if(this.pvp)this.remoteCooldown=4;else this._next = Math.max(this._next,this.t+4);}
      if (!this.pvp && !b.counterWindow && this.t >= this._next && b.rpm > 2000 && Math.hypot(a.x - b.x, a.z - b.z) < 8) {
        push(b, a, this);
        this._next += this._interval;
      }
      // Matched orbits can otherwise coast past one another indefinitely.
      // As a long chase develops, radial grooves bleed tangential speed
      // from both tips, pulling them back down the slope toward the bowl.
      const chase = clamp((this.t-this._lastClash-1.65)/.90);
      if (chase) for (const c of [a,b]) {
        if(c.rail||c.flying||c.rising)continue;
        const r2 = c.x*c.x+c.z*c.z;
        const vt = (c.vx*c.z - c.vz*c.x)/(r2+.4);
        const grip = H * chase * (.8 + .2 * c.spec.grip);
        c.vx -= grip * (2.8 * vt * c.z + 2.6 * c.x);
        c.vz -= grip * (2.6 * c.z - 2.8 * vt * c.x);
      }
      advance(a, this);
      advance(b, this);
      if(a.hp&&b.hp)collide(a,b,this);
      if (a.broken || b.broken) {
        this.result = {winner:a.broken ? 'enemy' : 'player', reason:'burst'};
      } else if (!a.hp || !b.hp) {
        if (!a.hp) a.rpm = 0;
        if (!b.hp) b.rpm = 0;
        this.result = {winner: a.hp === b.hp ? 'draw' : a.hp ? 'player' : 'enemy', reason: 'stop'};
      } else if (!this.launch&&this.t >= MAX_TIME) {
        const diff = a.hp - b.hp || a.rpm - b.rpm;
        this.result = {winner: diff === 0 ? 'draw' : diff > 0 ? 'player' : 'enemy', reason: 'time'};
      } else if (!this.launch&&this._lastClash === this.t) {
        tryCounter(this,a,b,this.events.at(-1));
      }
      if (this.onTick) this.onTick(this);
    }
    return this.result;
  }
}
