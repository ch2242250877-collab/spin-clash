import assert from 'node:assert/strict';
import test from 'node:test';
import {setImmediate as tick} from 'node:timers/promises';
import {webcrypto} from 'node:crypto';
import {Online} from '../src/online.js';
import {Duel} from '../src/physics.js';
import {packet,Receiver} from '../src/stream.js';
import {iceConfig,routeOf} from '../src/network.js';
import worker from '../relay/worker.mjs';

globalThis.crypto??=webcrypto;
globalThis.location={hash:'',protocol:'file:'};
const elements=new Map();
globalThis.document={body:{classList:{add(){},remove(){}}},getElementById(id){
  if(!elements.has(id))elements.set(id,{dataset:{},querySelector:()=>({})});
  return elements.get(id);
}};
function client(type){
  const build={name:'test'+type,human:true,type,skin:0,trail:0,colors:[null,null,null,null],bit:type,core:0,weight:0,plate:0};
  const c=new Online({build:()=>build,map:()=>3,mapName:String,rooms:[],portrait(){},show(){},home(){},arm(){},hold(){},
    start:o=>new Duel({...build,arena:c.map,...o,...c.mine})});
  c.open();return c;
}
async function until(f){
  for(let i=0;i<200;i++){await tick();if(f())return}
  assert.fail('Missing state: '+f);
}
function drain(d){d.events.length=d.airEvents.length=0}
function check(h,g){
  assert.ok(h.result&&g.result);
  assert.equal(h.result.reason,g.result.reason);
  assert.equal(h.result.winner,({player:'enemy',enemy:'player',draw:'draw'})[g.result.winner]);
  assert.equal(h.t,g.t);
}
test('Join, full room, reconnect mid-round, finish, rematch, leave',async t=>{
  const a=client(0),b=client(1),extra=client(2);
  t.after(()=>{a.close();b.close();extra.close()});
  a.connect(true,'TESTABCD');b.connect(false,'TESTABCD');
  await until(()=>a.foe&&b.foe);
  assert.equal(b.mode,'local');
  extra.connect(false,'TESTABCD');await until(()=>!extra.active);
  assert.match(elements.get('roomStatus').textContent,/已满/);
  a.ready();b.ready();
  for(let r=1;r<=2;r++){
    await until(()=>a.phase==='arm'&&b.phase==='arm');
    a.fire(.93,13);b.fire(.85,-12);
    await until(()=>a.duel&&b.duel);
    for(let i=0;i<1950&&!b.duel.result;i++){
      if(i===60){
        const time=a.duel.t,partner=a.link.partner;
        a.link.recover();b.link.recover();
        assert.ok(a.recovering&&b.recovering);
        a.step(a.duel,.2);assert.equal(a.duel.t,time);
        await until(()=>!a.recovering&&!b.recovering);
        assert.equal(a.link.partner,partner);assert.equal(a.duel.t,time);
      }
      if(!a.duel.result)a.step(a.duel,1/60);
      await tick();b.step(b.duel,1/60);drain(a.duel);drain(b.duel);
    }
    check(a.duel,b.duel);
    if(r===1){a.rematch();b.rematch()}
  }
  b.leave();await until(()=>!a.active);
});
test('Duplicate input, missing heartbeat, grace deadline and join timeout',async t=>{
  const a=client(0),b=client(1);t.after(()=>{a.close();b.close()});
  a.connect(true,'ROOMTEST');b.connect(false,'ROOMTEST');await until(()=>a.foe&&b.foe);
  let actions=0;a.link.onData=()=>actions++;
  const event={op:'data',seq:a.link.received+1,data:{kind:'dash'},from:b.link.id,to:a.link.id};
  a.link.receive(event,a.link.channel);a.link.receive(event,a.link.channel);assert.equal(actions,1);
  a.link.lastPong-=6000;a.link.tick();assert.ok(a.recovering);
  a.link.deadline=Date.now()-1;a.link.tick();assert.ok(!a.active);
  assert.match(elements.get('roomStatus').textContent,/30 秒/);
  b.close();a.connect(false,'ROOMTEST');a.link.started-=26000;a.link.tick();assert.ok(!a.active);
});
test('Nine arenas, twelve loadouts per arena, JSON packet round trip',()=>{
  for(let arena=0;arena<9;arena++)for(let n=0;n<12;n++){
    const rival={type:n%3,bit:n%6,weight:(n+2)%6,core:(n+3)%6,plate:(n+4)%6,human:true,name:'test'};
    const opt={arena,seed:199*n+arena+1,type:(n+1)%3,rival,power:.5+n*.045,angle:5*n-25,remote:{power:.99-.03*n,angle:30-5*n}};
    const h=new Duel(opt),g=new Duel(opt),rec=new Receiver();let last=0;
    for(let i=0;i<2100&&!h.result;i++){
      if(i%240===42)h.boost();if(i%260===50)h.rivalBoost();
      h.step(1/60);
      if(h.result||h.events.length||h.airEvents.length||h.t-last>=1/30-1e-6){
        last=h.t;rec.accept(JSON.parse(JSON.stringify(packet(h))));
      }
      rec.apply(g,1/60);drain(h);drain(g);
    }
    for(let i=0;i<10;i++)rec.apply(g,1/60);
    check(h,g);
  }
});
test('TURN credentials, fallback, candidate type, rate limit and origin',async t=>{
  const original=globalThis.fetch;
  t.after(()=>{globalThis.fetch=original;location.protocol='file:'});
  location.protocol='https:';
  const env={ORIGIN:'https://example.org',TURN_KEY_ID:'demo',TURN_KEY_API_TOKEN:'server-only',LIMITER:{limit:async()=>({success:true})}};
  const url='https://example.net/ice';
  const req=new Request(url,{headers:{Origin:env.ORIGIN}});
  globalThis.fetch=async resource=>{
    if(resource==='./relay.json')return Response.json({endpoint:url});
    if(resource===url)return worker.fetch(req,env);
    return Response.json({iceServers:[{urls:['turn:x.test:53','turns:x.test:443?transport=tcp'],username:'temp',credential:'temporary'}]});
  };
  const active=await iceConfig();assert.equal(active.config.iceServers.length,2);
  assert.deepEqual(active.config.iceServers[1].urls,['turns:x.test:443?transport=tcp']);
  assert.ok(!JSON.stringify(active).includes(env.TURN_KEY_API_TOKEN));
  assert.equal((await worker.fetch(new Request(url),env)).status,403);
  env.LIMITER.limit=async()=>({success:false});
  assert.equal((await worker.fetch(req,env)).status,429);
  assert.equal((await iceConfig()).config.iceServers.length,1);
  const stats=new Map([['s',{type:'transport',selectedCandidatePairId:'p'}],['p',{localCandidateId:'l',remoteCandidateId:'r'}],['l',{candidateType:'host'}],['r',{candidateType:'relay'}]]);
  const pc={getStats:async()=>stats};
  assert.equal(await routeOf(pc),'中继');stats.get('r').candidateType='srflx';assert.equal(await routeOf(pc),'直连');
});
