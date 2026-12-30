// node direct-check.mjs [repeats per link, FPS pair and arena] [--compare=./path/to/older/online.js]
// Deterministic foreground WebRTC simulation. All writes stay in direct-results.json.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {mock} from 'node:test';
import {isDeepStrictEqual} from 'node:util';
import {Online} from './online.js';
import {Duel} from './physics.js';
import {makeRival} from './rivals.js';

const compare = process.argv.slice(2).find(x=>x.startsWith('--compare='))?.slice(10);
const previous = compare ? (await import(compare)).Online : null;
const repeats = Number(process.argv.slice(2).find(x=>!x.startsWith('--compare=')) || 2);
assert(Number.isInteger(repeats) && repeats>=1 && repeats<=12);
const profiles = [
  {id:'stable40',    rtt:40, jitter:4,  spikeRate:0,   spike:0},
  {id:'variable100', rtt:100,jitter:15, spikeRate:.01, spike:120},
  {id:'rough220',    rtt:220,jitter:45, spikeRate:.03, spike:300}
];
const fpsPairs = [[60,30],[30,60],[60,60],[30,30]];
const errors = [], loadouts = new Set();
const mirror = {player:'enemy',enemy:'player',draw:'draw'};
let now=0, seed=1;
function rng(s) {
  return () => (s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296;
}
const round2 = x => Math.round(100*x)/100;
function stats(samples) {
  if(!samples.length) return {n:0};
  samples.sort((a,b)=>a-b);
  const quantile = p => round2(samples[Math.ceil(p*samples.length)-1]);
  return {n:samples.length,median:quantile(.5),p95:quantile(.95),max:quantile(1)};
}
function group() {
  return {
    rounds:0, predictorRounds:0, resultsMatched:0, eventsMatched:0, syncRoundsMatched:0,
    packets:{}, endings:{}, extraDelays:0, syncConfirmed:0, contacts:0, hits:0, air:0,
    hostPresses:0, hostImmediate:0, guestPresses:0, guestImmediate:0, guestAccepted:0,
    guestConfirmed:0, guestRejected:{}, observations:0, hpDifferences:0, guestAhead:0,
    clockStalls:0, poseStalls:0, gameplayClockStalls:0, gameplayPoseStalls:0,
    roundsWithGameplayStalls:0, backwards:0, terminalRewinds:0, rewindCauses:{}, stallCauses:{}, stampsMatched:0,
    raw:Object.fromEntries([
      'goTransitMs','startGapMs','guestInputToHostMs','guestInputToConfirmedMs',
      'eventGapMs','clockGapMs','poseGapCm','resultGapMs','guestClockIntervalMs',
      'guestPoseIntervalMs','guestFinalIntervalMs','guestClockJumpMs','clockRewindMs'
    ].map(key=>[key,[]]))
  };
}
function report({raw,...counts}) {
  return {...counts,
    temporaryHpDifferencePercent:round2(100*counts.hpDifferences/counts.observations),
    ...Object.fromEntries(Object.entries(raw).map(([k,v])=>[k,stats(v)]))};
}

function simulate(profile,arena,index,hfps,gfps,groups,Implementation) {
  seed=6871+197*arena+index;
  now=0;
  const tag={version:Implementation===Online?'current':'baseline',profile:profile.id,arena,index,seed,hfps,gfps};
  const fail=(reason,details)=>errors.push({...tag,reason,details});
  const add=(key,n=1)=>{for(const g of groups)g[key]+=n};
  const count=(key,id)=>{for(const g of groups)g[key][id]=(g[key][id]||0)+1};
  const sample=(key,n)=>{for(const g of groups)g.raw[key].push(n)};
  add('rounds');
  // Keep builds, launch angles and frame offsets fixed across link profiles.
  const random=rng(seed*65537+hfps*31+gfps);
  const build=s=>({...makeRival(s),human:true,trail:s%10});
  const a=build(seed),b=build(seed*421);
  for(const p of [a,b])loadouts.add([p.type,p.bit,p.weight,p.plate,p.core].join('/'));
  const shotA={power:.81+.03*(seed%7),angle:(seed*13)%61-30};
  const shotB={power:.97-.025*(seed%6),angle:(seed*17)%59-29};
  const expected=[], accepted=[];
  let guestInput=null, syncProblem=false, sawPredictor=false, stall=false;
  let observation=650+random()*1000/60;
  function confirm(d) {
    const frame=expected.shift();
    add('syncConfirmed');
    if(!frame || Math.abs(frame.t-d.t)>1e-8 || frame.own!==d.player.hp || frame.foe!==d.enemy.hp) {
      if(!syncProblem) fail('incorrect authoritative tick',{frame,actual:[d.t,d.player.hp,d.enemy.hp]});
      syncProblem=true;
    }
    for(const pressed of frame?.inputs||[]){
      add('guestConfirmed');
      sample('guestInputToConfirmedMs',now-pressed);
    }
  }
  function endpoint(host,fps,self,mine,foe) {
    const client = {
      host,dt:1000/fps,offset:random()*1000/fps,next:Infinity,done:null,
      events:[],air:[],queue:[],boostAt:host ? .93 : .55
    };
    const jitter=rng(seed*9829+hfps*19+gfps+(host?1:2));
    function send(message) {
      const m=JSON.parse(JSON.stringify(message));
      let lag=profile.rtt/2+(2*jitter()-1)*profile.jitter;
      if(jitter()<profile.spikeRate){lag+=profile.spike;add('extraDelays')}
      // Ordered data channels can bunch up behind a delayed packet.
      const at=Math.max(now+lag,client.queue.at(-1)?.at??0);
      client.queue.push({at,m,sent:now});
      count('packets',m.kind);
      if(m.kind==='sync'){
        const d=client.d;
        expected.push({t:m.t,own:d.enemy.hp,foe:d.player.hp,inputs:accepted.splice(0)});
      }
      return true;
    }
    client.room=Object.assign(Object.create(Implementation.prototype),{
      host,round:1,phase:'arm',self,foe,map:arena,mine,theirs:host?shotB:null,
      mode:'online',peerPredict:true,rtt:profile.rtt,link:{send},
      report(){},fail(reason){throw new Error(JSON.stringify({...tag,reason}))},
      ops:{start(options){
        const d=client.d=new Duel({...self,...mine,...options,arena});
        if(host){
          const apply=d.rivalBoost.bind(d);
          d.rivalBoost=()=>{
            const ok=apply();
            if(ok && guestInput){
              accepted.push(guestInput.sent);
              guestInput.accepted=true;
              add('guestAccepted');
              sample('guestInputToHostMs',now-guestInput.sent);
            }
            return ok;
          };
        }else{
          for(const body of [d.player,d.enemy])for(const key of ['side','z','vx','vz','dir'])body[key]*=-1;
          d.onTick=confirm;
        }
        return d;
      }}
    });
    return client;
  }
  const h=endpoint(true,hfps,a,shotA,b),g=endpoint(false,gfps,b,shotB,a);
  function schedule(c) {
    const lead=c.host?0:1000*(c.room.flightLead||0);
    c.start=c.changed=c.moved=now+650-lead+c.offset;
    c.next=c.start+c.dt;
    assert(c.start>=now);
  }
  function receive(from,to) {
    const message=from.queue.shift(),m=message.m;
    if(m.kind==='dash')guestInput=message;
    to.room.receive(m);
    if(m.kind==='go'){
      assert(g.d);
      schedule(g);
      sample('goTransitMs',now-message.sent);
      sample('startGapMs',Math.abs(g.start-h.start));
    }
    if(guestInput){
      const d=h.d;
      if(!guestInput.accepted) count('guestRejected',d.result||d.launch?'finishedOrFlyingOut':
        d.remoteCooldown>0?'cooldown':d.enemy.rpm<=1000?'rpm':'other');
      guestInput=null;
    }
  }
  function record(c) {
    const d=c.d;
    // Normalize player indices to host order. The two event streams are
    // consumed separately, matching the game's rendering loop.
    const side=n=>!c.host&&(n===0||n===1)?1-n:n;
    for(const [src,dest] of [[d.events,c.events],[d.airEvents,c.air]]){
      for(const e of src.splice(0)){
        dest.push({at:now,key:[
          e.kind,e.t,e.x,e.z,e.alt,e.source,e.special,e.finish,e.energy,
          side(e.actor),side(e.victim),side(e.armed),side(e.counter),side(e.ejection),
          c.host?e.dmg0:e.dmg1,c.host?e.dmg1:e.dmg0
        ]});
      }
    }
  }
  function tick(c) {
    const {room,d}=c;
    const before=d.t;
    const prior=c.room.predictor?.sim;
    const wasWaiting=prior?.launch||prior?.result;
    const wasCapped=prior && prior._ticks-c.room.predictor.confirmed>=c.room.predictor.maxLead;
    const pose=[d.player,d.enemy].map(({x,z,alt})=>[x,z,alt]);
    room.step(d,c.dt/1000);
    const bodies=[d.player,d.enemy];
    assert(Number.isFinite(d.t)&&bodies.every(x=>Number.isFinite(x.x+x.z+x.alt)));
    if(!c.host){
      if(d.t<before-1e-9){
        add('backwards');
        if(d.launch||d.result)add('terminalRewinds');
        count('rewindCauses',d.launch||d.result?'confirmedFinish':
          prior?.launch||prior?.result?'speculativeFinish':wasWaiting?'recovered':'other');
        sample('clockRewindMs',1000*(before-d.t));
      }
      if(d.t>before+1e-9){
        const interval=now-c.changed;
        sample('guestClockIntervalMs',interval);
        sample('guestClockJumpMs',1000*(d.t-before));
        if(d.result)sample('guestFinalIntervalMs',interval);
        if(interval>100.00001){
          add('clockStalls');
          if(!d.result){add('gameplayClockStalls');stall=true}
        }
        c.changed=now;
      }
      if(bodies.some(({x,z,alt},i)=>Math.hypot(x-pose[i][0],z-pose[i][1],alt-pose[i][2])>1e-7)){
        const interval=now-c.moved;
        sample('guestPoseIntervalMs',interval);
        if(interval>100.00001){
          add('poseStalls');
          count('stallCauses',wasWaiting?'speculativeFinish':wasCapped?'capped':
            d.launch||d.result?'confirmedFinish':'other');
          if(!d.result){add('gameplayPoseStalls');stall=true}
        }
        c.moved=now;
      }
    }
    record(c);
    if(d.result){c.done=now;c.next=Infinity;room.summary?.(d);return}
    if(!d.launch && (d.t>=c.boostAt||d.player.counterWindow>0)){
      const cd=d.cooldown,active=d.player.boostTime;
      if(room.boost(d)){
        c.boostAt=d.t+4.67;
        add(c.host?'hostPresses':'guestPresses');
        if(d.cooldown>cd || d.player.boostTime>active)add(c.host?'hostImmediate':'guestImmediate');
      }
    }
    c.next+=c.dt;
  }
  h.room.start();
  assert(h.d);
  schedule(h);
  while(h.done===null||g.done===null||h.queue.length||g.queue.length){
    const toGuest=h.queue[0]?.at??Infinity,toHost=g.queue[0]?.at??Infinity;
    now=Math.min(toGuest,toHost,h.next,g.next,observation);
    assert(now<45000,JSON.stringify({...tag,reason:'timeout',host:h.d.t,guest:g.d?.t}));
    if(now===toGuest)receive(h,g);
    else if(now===toHost)receive(g,h);
    else if(now===h.next)tick(h);
    else if(now===g.next)tick(g);
    else{
      if(g.d && now>=Math.max(h.start,g.start) && h.done===null && g.done===null){
        const left=h.d,right=g.d;
        add('observations');
        sample('clockGapMs',1000*Math.abs(left.t-right.t));
        if(right.t>left.t+1e-8)add('guestAhead');
        if(left.player.hp!==right.enemy.hp||left.enemy.hp!==right.player.hp)add('hpDifferences');
        const dist=(x,y)=>2.5*Math.hypot(x.x-y.x,x.z-y.z,x.alt-y.alt);
        sample('poseGapCm',Math.max(dist(left.player,right.enemy),dist(left.enemy,right.player)));
      }
      observation+=1000/60;
    }
    sawPredictor ||= !!g.room.predictor;
  }
  if(sawPredictor)add('predictorRounds');
  if(Implementation===Online){
    if(!sawPredictor)fail('predictor missing');
    const stamp=h.room.mineEnd;
    if(stamp&&[g.room.mineEnd,g.room.peerEnd,h.room.peerEnd].every(v=>v===stamp))add('stampsMatched');
    else fail('endCheck mismatch');
  }
  if(stall)add('roundsWithGameplayStalls');
  add('contacts',h.events.length);
  add('hits',h.events.filter(e=>e.key[0]==='hit').length);
  add('air',h.air.length);
  count('endings',h.d.result.reason);
  sample('resultGapMs',Math.abs(g.done-h.done));
  if(expected.length||accepted.length)fail('unconfirmed frames or inputs',[expected.length,accepted.length]);
  else if(!syncProblem)add('syncRoundsMatched');
  const outcome=d=>[d.result.winner,d.result.reason,d.player.hp,d.enemy.hp,d.t];
  const [winner,reason,hp,enemy,t]=outcome(h.d);
  if(isDeepStrictEqual(outcome(g.d),[mirror[winner],reason,enemy,hp,t]))add('resultsMatched');
  else fail('result mismatch',[outcome(h.d),outcome(g.d)]);
  let match=true;
  for(const stream of ['events','air']){
    const left=h[stream],right=g[stream];
    for(let i=0;i<Math.max(left.length,right.length);i++){
      if(!isDeepStrictEqual(left[i]?.key,right[i]?.key)){
        match=false;
        fail('different '+stream,{i,counts:[left.length,right.length],a:left[i],b:right[i]});
        break;
      }
      sample('eventGapMs',Math.abs(left[i].at-right[i].at));
    }
  }
  if(match)add('eventsMatched');
}

const output={
  repeats,profiles,fpsPairs,arenas:9,
  scope:[
    'Offline deterministic WebRTC ordered-channel model. No room discovery, NAT, radio, real devices, packet loss, background tabs, GPU, rendering or audio.',
    'Online.start, receive, step, boost, Duel and the guest receiver run unmodified apart from passive instrumentation. Peer RTT is set to the profile baseline.',
    'Each packet delay is RTT/2 plus uniform jitter and an independent chance of one extra spike. Later packets cannot overtake it. Each side has a random initial frame offset.',
    'Immediate counts local boost/cooldown increases in the input call. Input latency samples include accepted guest commands only. Confirmation is the first host state carrying the input applied by guest onTick.',
    'Clock gap and larger center offset of the two tops (2.5 cm per world unit) are absolute differences sampled at 60 Hz while both fights are active. HP differences can be temporary.',
    'Guest clock/pose intervals are wall time between successive changes, including a normal frame interval. Stalls exceed 100 ms. Gameplay excludes the final interval. Clock jumps are game-time advances.',
    'Hit and airborne event sequences are compared separately by event kind, coordinates, participants, damage and other key fields. Times are milliseconds. Percentiles use nearest rank.'
  ],
  details:[],summary:[],baseline:compare?{source:compare,details:[],summary:[]}:null
};
try{
  mock.method(performance,'now',()=>now);
  mock.method(crypto,'getRandomValues',array=>array.fill(seed));
  for(const [Implementation,target] of [[Online,output],[previous,output.baseline]])if(Implementation)for(const profile of profiles){
    const total=group();
    for(const [hfps,gfps] of fpsPairs){
      const current=group();
      for(let arena=0;arena<9;arena++)for(let id=0;id<repeats;id++){
        simulate(profile,arena,id,hfps,gfps,[current,total],Implementation);
      }
      target.details.push({id:profile.id,hfps,gfps,...report(current)});
    }
    const summary={id:profile.id,...report(total)};
    target.summary.push(summary);
    console.log(JSON.stringify({version:Implementation===Online?'current':'baseline',...summary}));
    if(total.guestAccepted!==total.guestConfirmed || total.guestPresses!==total.packets.dash ||
       !total.hits || !total.air || !total.guestAccepted || !total.hostPresses){
      errors.push({id:profile.id,reason:'missing test coverage or lost input confirmation'});
    }
  }
}finally{
  mock.restoreAll();
}
output.builds=loadouts.size;
output.failures=errors;
writeFileSync(new URL('./direct-results.json',import.meta.url),JSON.stringify(output,null,2)+'\n');
if(errors.length)console.error(JSON.stringify(errors.slice(0,3)));
assert.equal(errors.length,0,'See direct-results.json for failing seeds');
