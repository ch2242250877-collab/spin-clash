// node --test work/stream-check.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import {Duel} from './physics.js';
import {packet,Receiver} from './stream.js';

const wire=x=>JSON.parse(JSON.stringify(x));
const reverse={player:'enemy',enemy:'player',draw:'draw'};
const swappedResult=r=>r&&{winner:reverse[r.winner],reason:r.reason};
const swappedFlight=f=>f&&{...f,victim:1-f.victim};
const actors=['actor','armed','counter','attacker','diver','victim','ejection'];
const floats='x z vx vz alt vy rpm tilt dir lean shock phase boostTime counterWindow counterTime reserve liftT'.split(' ');
const exact='type bit weight core plate side hp broken out counterUsed counterManual rail rising diving flying ramp onSpring'.split(' ');

function pair(arena,i){
  const local={power:.88+(i%5)*.025,angle:(i*13)%51-25,type:i%3,bit:i%6,weight:(i+1)%6,core:(i*5)%6,plate:(i+2)%6};
  const remote={power:.84+(i%4)*.045,angle:(i*5)%55-27,type:(i+1)%3,bit:(i+4)%6,weight:(i+3)%6,core:(i+1)%6,plate:(i+5)%6};
  const opts={arena,seed:i,round:2};
  const host=new Duel({...opts,...local,rival:remote,remote});
  const guest=new Duel({...opts,...remote,rival:local,remote:local});
  // As at launch in main.js, guest begins at the far end of the shared bowl.
  for(const body of [guest.player,guest.enemy])for(const key of ['side','z','vx','vz','dir'])body[key]*=-1;
  return {host,guest,rx:new Receiver()};
}

function bodyMatches(received,source){
  for(const k of exact)assert.equal(received[k],source[k],k);
  for(const k of floats)assert(Math.abs(received[k]-source[k])<=.00005001,k);
  if(source.padMotion){
    for(const k of ['t','amp','first','last'])assert.equal(received.padMotion[k],source.padMotion[k],k);
  }else assert.equal(received.padMotion,null);
}

function eventMatches(event,source){
  // Only owner indices and paired stats swap. Positions, travel direction,
  // surface normals, energy, cause, and timing remain in world coordinates.
  const expected={...source};
  for(const key of actors)if(key in source)expected[key]=1-source[key];
  for(const stat of ['dmg','chance']){
    if(stat+'0' in source){
      expected[stat+'0']=source[stat+'1'];
      expected[stat+'1']=source[stat+'0'];
    }
  }
  if(source.flight)expected.flight=swappedFlight(source.flight);
  assert.deepEqual(event,expected);
}

function simulate(arena,seed,coverage){
  const {host,guest,rx}=pair(arena,seed);
  const pending=[],sent=[],ground=[],air=[];
  let transmitted=0,consumed=0,last=0,prevTime=0,finals=0;
  const damage=[0,0];
  // The receiver can present several authoritative samples in one display
  // frame. Verify each replay callback and then drain events once per frame.
  guest.onTick=d=>{
    const s=pending.shift();
    assert(s&&s.t===d.t&&d.t>prevTime);
    prevTime=d.t;consumed++;
    bodyMatches(d.player,s.enemy);
    bodyMatches(d.enemy,s.player);
    assert.equal(d.cooldown,s.cool);
    assert.deepEqual(d.result,swappedResult(s.result));
    assert.deepEqual(d.launch,swappedFlight(s.launch));
    if(s.launch){
      const target=d.launch.victim===0?d.player:d.enemy;
      assert.equal(target.eject,d.launch);
      if(!s.result){
        assert(!target.out&&target.hp>0&&d.launch.t<d.launch.clearT);
        assert(!d.ready);
        coverage.add('flight'+d.launch.victim);
      }
    }
    if(s.result)finals++;
    if(d.player.onSpring||d.enemy.onSpring)coverage.add('spring');
    ground.push(...s.events);air.push(...s.air);
  };
  function render(dt){
    const before=consumed,t=guest.t;
    rx.apply(guest,dt);
    assert(guest.t>=t&&guest.t<=host.t+.000001);
    if(consumed>before+1)coverage.add('batch');
    assert.equal(guest.events.length,ground.length);
    assert.equal(guest.airEvents.length,air.length);
    for(const e of guest.events.splice(0)){
      eventMatches(e,ground.shift());
      damage[0]+=e.dmg0;damage[1]+=e.dmg1;
      coverage.add(e.kind);
      for(const k of ['armed','counter','diver','ejection'])if(k in e)coverage.add(k);
      if(e.kind==='escape'){
        assert.equal(guest.result?.reason,'out');
        assert.equal(e.flight.t,e.flight.clearT);
        assert(Math.hypot(e.x,e.z)>e.flight.outer+e.flight.radius);
        assert.equal(e.victim,e.flight.victim);
      }
    }
    for(const e of guest.airEvents.splice(0)){
      eventMatches(e,air.shift());
      coverage.add(e.feature||e.source||e.kind);
    }
    assert.equal(guest.player.hp,100-damage[0]);
    assert.equal(guest.enemy.hp,100-damage[1]);
  }
  function deliver(){
    for(const p of sent.splice(0)){
      rx.accept(p);
      // Retransmission must not cause a second callback or deal damage twice.
      rx.accept(wire(p));
    }
  }
  for(let i=0;i<1900&&!host.result;i++){
    if([5,272,523,882].includes(i)||host.player.counterWindow>0)host.boost();
    if([14,298,628,923].includes(i)||host.enemy.counterWindow>0)host.rivalBoost();
    host.step(1/60);
    if(host.result||host.events.length||host.airEvents.length||host.t-last>=1/30-1e-6){
      const msg=wire(packet(host));
      assert.equal(msg.kind,'sync');
      sent.push(msg);
      // Retain separate state to detect changes to either side of the wire.
      pending.push({t:host.t,player:{...host.player},enemy:{...host.enemy},cool:host.remoteCooldown,
        launch:host.launch,result:host.result,events:wire(host.events),air:wire(host.airEvents)});
      last=host.t;transmitted++;
    }
    host.events.length=host.airEvents.length=0;
    // Mix display frame times, including short stalls and grouped delivery.
    if(i%17===0||i%17===4||i%17===6)deliver();
    render([1/120,1/90,1/30,1/144,1/48][i%5]);
  }
  assert(host.result);
  deliver();render(.35);render(.35);
  assert.equal(consumed,transmitted);
  assert.equal(finals,1);
  assert.equal(rx.queue.length,0);
  assert.equal(guest.t,host.t);
  assert.deepEqual(guest.result,swappedResult(host.result));
  coverage.add(host.result.reason);
}

test('nine arenas keep damage, riders, airborne finishers, and results in sync across JSON frames',()=>{
  const seen=new Set();
  for(let arena=0;arena<9;arena++){
    const cases=arena===0?[1,2,5,6,7]:[1,6];
    for(const seed of cases)simulate(arena,seed,seen);
  }
  for(const k of ['stop','time','out','burst','hit','wall','escape','flight0','flight1','batch',
    'spring','rail','ramp','eye','coil','bridge','jet','armed','counter','diver','ejection']){
    assert(seen.has(k),'missing coverage of '+k);
  }
});

test('independent dash cooldowns, local control, and manual counter override',()=>{
  const {host,guest,rx}=pair(6,8);
  function flush(){
    host.step(1/180);
    rx.accept(wire(packet(host)));rx.apply(guest,1/180);
    assert.equal(guest.cooldown,host.remoteCooldown);
    bodyMatches(guest.player,host.enemy);
    bodyMatches(guest.enemy,host.player);
  }
  assert(host.boost());assert(!host.boost());
  flush();assert(guest.ready);assert.equal(guest.player.boostTime,0);
  assert(host.rivalBoost());assert(!host.rivalBoost());
  flush();assert(!guest.ready);assert(guest.player.boostTime>guest.enemy.boostTime);
  host.enemy.counterWindow=.5;host.enemy.hp=19;
  flush();assert(guest.ready);
  assert(host.rivalBoost());assert(!host.rivalBoost());
  flush();assert(guest.player.counterManual&&guest.player.counterUsed&&!guest.ready);
  assert(!guest.enemy.counterUsed);
});

test('partial display frames interpolate motion only and reject old snapshots',()=>{
  const {host,guest,rx}=pair(2,4);
  const first=wire(packet(host));
  rx.accept(first);rx.apply(guest,0);
  host.step(1/15);host.enemy.hp=91;
  const last=wire(packet(host));
  rx.accept(last);rx.accept(first);
  const pos=guest.player.z;
  rx.apply(guest,host.t*.25);
  assert(Math.abs(guest.player.z-(pos*.75+host.enemy.z*.25))<.000051);
  assert.equal(guest.player.hp,100);
  rx.apply(guest,host.t*.75);
  assert.equal(guest.player.hp,91);
  assert.equal(guest.t,host.t);
  rx.accept(first);rx.apply(guest,.25);
  assert.equal(guest.player.hp,91);
  assert.equal(guest.t,host.t);
});

test('a simultaneous stop stays a draw on both peers',()=>{
  const {host,guest,rx}=pair(0,1);
  host.player.hp=host.enemy.hp=0;
  host.step(1/180);rx.accept(wire(packet(host)));rx.apply(guest,.1);
  assert.deepEqual(guest.result,{winner:'draw',reason:'stop'});
  assert.deepEqual(host.result,guest.result);
  assert(!guest.ready&&!host.rivalBoost()&&!host.boost());
});
