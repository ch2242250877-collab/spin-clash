// Keep only the lead-in and the strongest collision, even in a long round.
const SPAN = .42, LENGTH = 3.4;
const lerp = (a, b, k) => a + (b - a) * k;

// Integrate a smooth speed ramp analytically. This keeps the slowest 800 ms
// at 6% speed and lands on the same physics tick at every display frame rate.
function travel(elapsed, length, span) {
  const speed = Math.min(.06, span / length);
  const u = Math.min(1, Math.max(0, (elapsed - .4) / (length - .4)));
  return elapsed * speed + (span - speed * length) * u ** 3 * (2 - u);
}

function interpolate(a, b, k) {
  const body = {...a};
  for (const key of ['x','z','alt','vy','tilt','rpm','vx','vz','lean','shock','phase','boostTime']) {
    if (typeof a[key] === 'number' && typeof b[key] === 'number') body[key] = lerp(a[key], b[key], k);
  }
  // A boost resets the heading to atan2, possibly across the ±π seam.
  const delta = b.dir - a.dir;
  body.dir += Math.atan2(Math.sin(delta), Math.cos(delta)) * k;
  return body;
}

export class Replay {
  constructor() {
    this.history = [];
    this.clip = [];
    this.seen = new WeakSet();
    this.airSeen = new WeakSet();
    this.hit = null;
    this.elapsed = null;
  }

  record(duel) {
    const {t, player, enemy} = duel;
    const frame = {t, arena:duel.arena, player:{...player}, enemy:{...enemy}};
    // Several physics substeps may see the same event before a display
    // frame drains the queue. Keep it on the exact tick that produced it.
    for (const e of duel.airEvents || []) {
      if (this.airSeen.has(e)) continue;
      this.airSeen.add(e);
      (frame.airEvents ??= []).push({...e});
    }
    const history = this.history;
    history.push(frame);
    while (history.length > 1 && history[1].t < t - SPAN - 1.4) history.shift();
    if (this.hit && this.clip.at(-1).t < this.hit.t + SPAN) this.clip.push(frame);
    // An event remains in the queue across multiple substeps, until the
    // renderer drains it. Never edit or drain the live simulation queue.
    for (const e of duel.events) {
      if ((!e.finish && e.ejection==null && e.kind !== 'hit') || this.seen.has(e)) continue;
      this.seen.add(e);
      if(e.ejection!=null)this.takeoff={event:{...e},t};
      if (this.hit && (this.hit.event.finish || (!e.finish && (this.hit.event.energy ?? this.hit.event.power) >= (e.energy ?? e.power)))) continue;
      const yaw = Math.atan2(player.z - enemy.z, enemy.x - player.x);
      const track=e.kind==='escape'&&this.takeoff;
      this.hit = {t, event:{...e}, yaw:track?Math.atan2(-e.flight.vz,e.flight.vx):yaw};
      this.clip = history.slice();
    }
  }

  get ready() { return this.hit !== null; }

  restart() {
    if (!this.ready) return;
    this.launching=this.hit.event.kind==='escape'&&!!this.takeoff;
    this.flown=this.launching?this.hit.t-this.takeoff.t:0;
    this.launched=false;
    this.before = Math.min(SPAN+this.flown, this.hit.t - this.clip[0].t);
    this.beyond = Math.min(SPAN, this.clip.at(-1).t - this.hit.t);
    // A knockout on the contact tick has no subsequent simulation.
    // Let the approach play longer and leave a short hold for the debris.
    this.contact = this.launching ? 1.08+this.flown*1.6 : this.hit.event.finish ? 1.36 : 1.6 + .66 * Math.max(0, 1 - this.beyond / .15);
    this.length = this.hit.event.finish ? this.contact + (this.hit.event.finish==='out'?1.68:2.52) : LENGTH;
    this.elapsed = 0;
    this.time = this.hit.t - this.before;
    this.index = 0;
    this.airIndex = 0;
    while(this.airIndex<this.clip.length&&this.clip[this.airIndex].t<this.time-1e-6)++this.airIndex;
    this.fired = false;
  }

  step(dt = 0) {
    if (!this.ready) return null;
    if (this.elapsed === null) this.restart();
    const length=this.length;
    if (Number.isFinite(dt)) this.elapsed = Math.min(length, this.elapsed + Math.max(0, dt));
    if (length - this.elapsed < 1e-9) this.elapsed = length;
    let after = this.elapsed - this.contact;
    if (Math.abs(after) < 1e-9) after = 0;
    // On ring-outs keep the collision, ascent and crossing as three
    // continuous phases of the same recorded trajectory.
    let t = this.hit.t + (after < 0
      ? -travel(-after, this.contact, this.before)
      : travel(after, length - this.contact, this.beyond));
    if(this.launching&&after<0){
      const delta=this.elapsed-1.08;
      const u=Math.max(0,delta/(this.flown*1.6));
      t=this.takeoff.t+(delta<0?-travel(-delta,1.08,this.before-this.flown):
        this.flown*u*u*(1.4-.4*u));
    }
    const launchEvent=this.launching&&!this.launched&&t>=this.takeoff.t?{...this.takeoff.event}:null;
    if(launchEvent)this.launched=true;
    const step = Math.max(0, t - this.time);
    this.time = t;
    while (this.index + 1 < this.clip.length && this.clip[this.index + 1].t <= t) ++this.index;
    const a = this.clip[this.index], b = this.clip[this.index + 1] || a;
    const k = b.t > a.t ? Math.max(0, (t - a.t) / (b.t - a.t)) : 0;
    const event = !this.fired && after >= 0 ? {...this.hit.event} : null;
    if (event) this.fired = true;
    const airEvents=[];
    while(this.airIndex<=this.index) {
      const q=this.clip[this.airIndex++].airEvents;
      if(q) airEvents.push(...q);
    }
    return {
      player: interpolate(a.player, b.player, k),
      enemy: interpolate(a.enemy, b.enemy, k),
      event, launchEvent, launching:this.launching, airEvents, arena:a.arena, t, dt:step, progress:this.elapsed / length,
      yaw:this.hit.yaw, done:this.elapsed === length, after
    };
  }
}
