import test from 'node:test';
import assert from 'node:assert/strict';
import {MatchClock} from './match-clock.js';
import {Online} from './online.js';
import {Duel} from './physics.js';

function fixture(arena=3){
  const sent=[];
  const opts={seed:9517,arena,remote:{angle:4,power:.91}};
  const duel=new Duel(opts);
  const room={duel,host:true,peerPredict:true,round:1,ack:0,last:0,step:Online.prototype.step,
    link:{send(data){sent.push(structuredClone(data));return true}}};
  return {sent,duel,room,opts,clock:new MatchClock(room,duel,650)};
}

test('a dive just before a paint is transmitted and drawn exactly once',()=>{
  for(const host of [true,false]){
    const {clock,duel,room,sent}=fixture();
    clock.advance(690);
    Object.assign(host?duel.player:duel.enemy,{flying:true,alt:2});
    if(host)assert(Online.prototype.boost.call(room,duel));
    else Online.prototype.receive.call({...room,phase:'battle'},{round:1,kind:'dash',id:1});
    clock.draw(691);
    assert.equal(clock.air.length,0);
    assert.equal(duel.airEvents.length,1);
    clock.advance(718);clock.draw(719);
    assert.equal(clock.air.splice(0).filter(e=>e.kind==='dive').length,1);
    clock.draw(720);clock.draw(790);
    assert(!clock.air.some(e=>e.kind==='dive'));
    assert.equal(sent.flatMap(m=>m.air).filter(e=>e.kind==='dive').length,1);
  }
});
test('irregular paints and overlapping timer callbacks never advance twice or lose events',()=>{
  for(let arena=0;arena<9;arena++){
    const {clock,duel,opts,sent}=fixture(arena);
    const reference=new Duel(opts);
    const hits=[],air=[];
    clock.advance(610);clock.draw(650);
    assert.equal(duel._ticks,0);
    let finishes=0;
    for(let now=674;now<33000;now+=24){
      clock.advance(now);
      if(now%504===674%504||duel.result){
        if(clock.draw(now))finishes++;
        assert.equal(clock.draw(now),false);
        hits.push(...clock.hits.splice(0));air.push(...clock.air.splice(0));
        if(duel.result)break;
      }
    }
    reference.step(32);
    assert.equal(finishes,1);
    assert.deepEqual(duel.result,reference.result);
    assert.equal(duel._ticks,reference._ticks);
    assert.deepEqual(hits,reference.events);
    assert.deepEqual(air,reference.airEvents);
    assert.deepEqual(sent.flatMap(m=>m.events),hits);
    assert.deepEqual(sent.flatMap(m=>m.air),air);
    assert.equal(sent.filter(m=>m.result).length,1);
  }
});
