import {Online} from './online.js';
import {MatchClock} from './match-clock.js';
let room,matchClock,soloRound=1,wasOnline=false;
import {mountOrbit} from './orbit.js';
import {icon} from './icons.js';
import {Store,garage,save,modsFor} from './shop.js';
import {Locker} from './locker.js';
import {Bench} from './bench.js';
import {Replay} from './replay.js';
import {AudioEngine} from './recordedAudio.js';
import {Display} from './display.js';
import {Duel,gearStats} from './physics.js';
import {Score} from './score.js';
import {Report} from './report.js';
import {resetCounter,counterHUD,counters,counterWin,reasonText} from './clutch.js';
const $=id=>document.getElementById(id);
const all=q=>Array.from(document.querySelectorAll(q));
const text=(id,t)=>$(id).textContent=t;
const minmax=(x,l,h)=>Math.min(h,Math.max(l,x));
const pad=n=>String(n).padStart(2,'0');
const tops=[
  ['赤焰狂刃','攻击型','ATK – 01','attack',[95,55,65]],
  ['玄甲壁垒','防御型','DEF – 02','shield',[64,96,58]],
  ['流光飓风','持久型','STA – 03','spin',[60,52,98]]
];
let locker;
const audio=new AudioEngine();
const music=new Score(audio);
const report=new Report();
const meters=all('.meter');
let peakEnergy=0,ringTime=0,finalEvt=null;
const {bits,weights,paints,cores,plates}=garage;
let shop,film,bench,tuning=false,pauseOnLand=false;
function tune(flag){
  tuning=flag;drag=null;
  document.body.classList.toggle('editing',flag);
  if(flag)bench.enter();
  else bench.exit();
  $('back').lastChild.nodeValue=flag?'返回大厅':'返回装配';
  $('back').ariaLabel=$('back').lastChild.nodeValue;
}
function drawLobby(dt){
  if(shop.active)shop.draw(dt);
  else if(tuning)bench.draw(dt);
  else view.lobby(dt,!!drag);
}
let view,stage='lobby',popup=null,round=1,type=0,arena=0,angle=10,power=0,drag,pull=null;
let flightAt=0,duel=null,flight=0,hits=0,ending=0,closing=false;
const airText={air:'空中拦截',dive:'俯冲重击',launch:'凌空挑飞'};
const liftTags=meters.map(m=>{const tag=document.createElement('div');tag.className='flightTag';tag.hidden=true;m.append(tag);return tag;});
function airCue(e,replay=false){
  view.arena.fire?.(e,view.t);view.liftCue.fire(e,view.t);view.fx.airEvent(e);audio.vertical(e,view.pan(e),replay);
  if(!replay&&e.kind==='land')view.shake=Math.max(view.shake,.083*e.power);
}
let orbit;
function stillFrame(on){
  if(room?.active||stage!=='fight'||duel?.result||on===view.sky.frozen)return;
  orbit.cancel();
  view.sky.frozen=on;
  document.body.classList.toggle('stillFrame',on);
  if(on){
    audio.stop();
    text('freezeStamp',$('fieldName').textContent+'  /  '+duel.t.toFixed(2)+' s');
  }
  music.switchTo(1,on?.24:.62);
  frameT=performance.now();
}
const specialText={chain:'回旋追击',lock:'锁刃弹射',rail:'借壁回旋',slip:'滑刃变向'};
let frameT=performance.now(),lastMeter=0,locked=false;
const slots=all('.slot'),fields=all('.field-list button');
function listen(id,fn){
 $(id).addEventListener('click',e=>{audio.unlock();audio.click();fn(e);e.currentTarget.blur()});
}
function transition(s){
  orbit?.cancel();
  if(view?.sky.frozen)stillFrame(false);
  if(s==='flight')orbit?.status();
  document.body.classList.toggle('toss',s==='flight');
  stage=s;document.body.dataset.stage=s==='flight'?'fight':s;
  if(s==='arm')view.hands.reset();
  $('back').title=room?.active?'退出房间':'';
  $('pause').disabled=s==='flight';
  $('boost').disabled=s==='flight';
  $('boost').style.visibility=s==='flight'?'hidden':'visible';
  $('cost').style.visibility=s==='flight'?'hidden':'visible';
  drag=null;pull=null;frameT=performance.now();
}
function equip(n,sound=true){
  type=n;garage.type=n;save();
  if(sound){audio.unlock();audio.click()}
  const [name,cls,serial,symbol]=tops[n],values=gearStats(n,bits[n],weights[n],cores[n],plates[n]);
  $('tune').title='查看爆炸图、调整配件与外观';
  $('classIcon').innerHTML=icon(symbol);text('name',name);text('className',cls);text('classID',serial);
  all('.loadout .track b').forEach((b,i)=>{b.style.width=values[i]+'%';b.parentNode.nextElementSibling.textContent=values[i]});
  slots.forEach((b,i)=>b.setAttribute('aria-pressed',i===n));
  view.frameHero(n,bits[n],paints[n],weights[n],modsFor(n));
  if(tuning)bench.refresh();else locker.head();
}
function field(n,temporary=false){
  arena=n;if(!temporary){garage.arena=n;save()}view.setArena(n);
  $('preview').src=view.rooms[n];text('fieldName',fields[n].querySelector('h3').textContent);
  text('launchVenue',fields[n].querySelector('h3').textContent);
  $('field').querySelector('small').textContent=n>=3?'立体战场':'对战场地';
  fields.forEach((b,i)=>b.classList.toggle('active',n===i));
}
function gauge(n){
  power=minmax(n,0,1);
  $('fill').style.width=100*power+'%';text('powerTxt',Math.round(power*100)+'%');
  $('powerTxt').style.color=power>=.9?'#ffb045':'';
}
function tilt(a){
  angle=Math.round(minmax(a,-30,30));$('angle').value=angle;text('angleTxt',(angle>0?'+':'')+angle+'°');
}
function cancel(){
  if(!pull)return;
  pull=null;gauge(0);audio.stop();
  $('charge').querySelector('span').textContent='按住蓄力';
  text('tip','按住蓄力，接近满格时松开发射');
}
function openPane(id){
  orbit?.cancel();
  cancel();audio.stop();drag=null;
  if(id==='paused')music.switchTo(1,.24);
  if(id==='finish'){music.clear();music.switchTo(1,.32)}
  if(popup)$(popup).hidden=true;
  popup=id;$('modal').hidden=false;$(id).hidden=false;
  for(const el of all('#game > :not(#modal)'))el.inert=true;
}
function dismiss(){
  if(popup==='paused')music.switchTo(1,.62);
  if(popup)$(popup).hidden=true;popup=null;$('modal').hidden=true;
  for(const el of all('#game > :not(#modal)'))el.inert=false;
  frameT=performance.now();
}
function home(){
  if(room?.active||wasOnline){
    room.close();matchClock=null;round=soloRound;wasOnline=false;field(garage.arena,true);locker.rival=null;
  }
  const demo=shop.demo;
  if(demo){shop.demo=null;locker.trial=null;$('lineup').disabled=false;locker.head();shop.sync();field(garage.arena,true);}
  view.clearShot();music.clear();music.switchTo(0,.72);
  dismiss();audio.stop();view.fx.clear();view.frameHero(type,bits[type],paints[type],weights[type],modsFor(type));transition('lobby');view.lobby(0,false);
  if(demo)shop.open(demo.id,'set');
}
function prepare(){
  if(wasOnline&&popup==='finish'){
    if(room.active)room.rematch();else home();
    return;
  }
  if(shop.demo&&duel?.result&&popup==='finish'){home();return;}
  view.clearShot();music.clear();
  tune(false);dismiss();audio.stop();view.fx.clear();$('toast').hidden=true;transition('arm');if(room?.active){
    locker.rival=room.foe;locker.ready();
    for(const id of ['lineup','scout']){
      const n=$(id);n.querySelector('span').textContent=id==='lineup'?'已锁定':'真人对手';n.title=(id==='lineup'?'我方':'对手')+' · '+n.querySelector('strong').textContent;
    }
    $('back').lastChild.nodeValue=$('back').ariaLabel='退出房间';
  }else locker.preflight(round);view.arm(angle,0);audio.cock();
  music.switchTo(1,.6);
  gauge(0);text('round',pad(round));tilt(angle);
  if(shop.demo){$('back').lastChild.nodeValue=$('back').ariaLabel='返回试装';}
  $('charge').querySelector('span').textContent='按住蓄力';
  text('tip',arena===3?'大倾角压下弹簧踏板，登上高轨后按空格俯冲':arena===4?'斜向切入跳台，越过坡顶后按空格俯冲':arena===5?'穿过风眼起跳，空中按空格俯冲':arena===6?'沿磁轨加速，切入线圈后按空格俯冲':arena===7?'沿冰桥滑上高坡，飞越桥顶后按空格俯冲':arena===8?'借旋流变向，压上喷口后按空格俯冲':'按住蓄力，接近满格时松开发射');
}
function startPull(e,key=false){
  if(stage!=='arm'||room?.locked||popup||pull||(!key&&e.button!==0))return;
  audio.unlock();
  if(!key){e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId)}
  pull={id:key?'key':e.pointerId,t:performance.now(),x:e.clientX,y:e.clientY,initial:angle,drag:false,hand:!key&&e.currentTarget.id==='arm'};
  $('charge').querySelector('span').textContent='松开发射';
  text('tip',pull.hand?'向下猛拉可加速，左右拖动调倾角':'力度会来回变化，松开即可发射');
  audio.pull(0);
}
function sample(now,e){
  if(!pull)return;
  const elapsed=Math.max(.005,(now-pull.t)*.001);
  if(e&&pull.hand&&e.pointerId===pull.id){
    const delta=e.clientY-pull.y;
    const dx=e.clientX-pull.x;
    if(Math.abs(dx)>9)pull.slide=true;
    if(pull.slide)tilt(pull.initial+dx*70/Math.min(innerWidth,900));
    if(delta>Math.min(35,innerHeight*.055))pull.drag=true;
    if(pull.drag){
      const distance=delta/Math.min(innerHeight*.265,235);
      gauge(Math.max(0,distance)*.81+Math.min(.25,Math.max(0,distance/elapsed)*.082));
    }
  }
  if(!pull.drag){
    const f=elapsed%1.95;
    gauge(f<.93?f/.93:f<1.045?1:1-(f-1.045)/.905);
  }
  audio.pull(power);
}
function release(e,key=false){
  if(!pull||pull.id!==(key?'key':e.pointerId))return;
  sample(performance.now(),e);
  if(power<.045){cancel();text('tip','按住一会儿再松开，也可以向下拉动手套');return}
  pull=null;
  if(room.active){audio.stop();room.fire(power,angle);return;}
  launchDuel();
}
function launchDuel(network){
  fpsTime=frames=elapsedFrames=elapsedSeconds=0;
  $('netStats').hidden=!network;text('netFps','');
  audio.release(power);
  pauseOnLand=false;
  duel=new Duel({angle,power,type,bit:bits[type],weight:weights[type],core:cores[type],plate:plates[type],arena,round,...(network||locker.commit())});
  if(network&&!room.host){
    // The guest launches from the far end of the same arena.
    for(const body of [duel.player,duel.enemy]){body.side*=-1;body.z*=-1;body.vx*=-1;body.vz*=-1;body.dir*=-1;}
  }
  report.start(duel,angle,power);
  resetCounter();
  film=new Replay();duel.onTick=d=>{film.record(d);report.record(d)};
  finalEvt=null;peakEnergy=0;ringTime=0;$('impactMeter').hidden=true;
  for(const node of all('.rpm span')){node.getAnimations().forEach(a=>a.cancel());node.textContent=''}
  music.switchTo(1,.64);
  hits=0;flight=0;flightAt=performance.now()-(network?room.flightLead:0)*1000;ending=0;closing=false;
  matchClock=network?new MatchClock(room,duel,flightAt+650):null;
  text('rText','ROUND '+pad(round));text('me',locker.title());text('them',duel.rival.name);
  view.fx.trailId=shop.demo?.trail??garage.trailIds[type];view.start(duel,angle,power);transition('flight');view.flight(duel,0,0);meter();return duel;
}
function meter(){
  const a=duel.player,b=duel.enemy;
  text('timer',pad(Math.max(0,Math.ceil(30-duel.t))));
  [a,b].forEach((body,i)=>{
    $('hp'+i).style.transform='scaleX('+minmax(body.hp/100,0,1)+')';
    text('hpText'+i,Math.round(body.hp));
    meters[i].classList.toggle('critical',body.hp<=25);
    const el=liftTags[i],alta=body.alt||0;
    el.hidden=!!duel.result||(alta<.20&&!body.onSpring)||!!body.counterWindow||body.counterTime>0;
    if(!el.hidden){
      const state=body.eject?'击飞中':body.rail?'高架疾驰':body.onSpring?'弹簧蓄力':body.rising?'弹射上轨':body.diving?'俯冲':body.ramp?'跳台':body.vy>0?'腾空':'下落';
      el.textContent=state+'  '+(2.5*alta).toFixed(1)+' cm';
      el.classList.toggle('fall',body.diving);
    }
    text('r'+i,Math.max(0,Math.round(body.rpm)).toLocaleString('en-US'));
  });
  counterHUD(duel,!!room.predictor?.pending);
}
function burst(){
  if(view.sky.frozen||popup||stage!=='fight'||duel.result||duel.launch)return;
  const powerMove=duel.player.counterWindow>0;
  if(!(room.active?room.boost(duel):duel.boost()))return;
  if(powerMove)counters(duel,view,audio);
  else{
    audio.boost(view.pan(duel.player));
    view.fx.impact(duel.player.x,duel.player.z,.31,false,true,{arena,boost:true,alt:duel.player.alt||0});
  }
  meter();
}
function result(){
  const {winner,reason}=duel.result,won=winner==='player',draw=winner==='draw';
  audio.result(won);
  $('netReport').hidden=true;
  if(room.active)room.summary(duel);
  text('verdict','ROUND  '+pad(round)+'   /   '+(won?'VICTORY':draw?'DRAW':'DEFEAT'));
  const clutch=!!counterWin(finalEvt);
  $('finish').classList.toggle('comeback',clutch&&won);
  text('result',clutch?(won?'极限翻盘':'对手翻盘'):won?'对战胜利':draw?'势均力敌':'对战失利');
  text('why',reasonText(duel,finalEvt));
  text('hits',hits);text('elapsed',duel.t.toFixed(1)+'s');text('energyRecord',Math.round(peakEnergy));
  text('myLeft','我方 '+duel.player.hp+' HP');text('theirLeft','对手 '+duel.enemy.hp+' HP');
  $('replay').lastChild.textContent=finalEvt?'终结回放':'重击回放';
  document.querySelector('.replayLabel').lastChild.textContent=finalEvt?'终结回放':'重击回放';
  $('next').querySelector('span').textContent=wasOnline?(room.active?'再战一局':'返回大厅'):shop.demo?'返回试装':won?'挑战下一轮':'再战一局';
  $('replay').hidden=!film.ready;
  $('inspect').hidden=!report.events.length;
  const award=(won?220:draw?150:90)+Math.min(80,hits*10);
  garage.gold+=award;save();text('award','+'+award);
  if(won&&!wasOnline)round++;
  openPane('finish');
}
function exitReplay(){
  audio.stop();transition('fight');view.fx.clear();
  if(finalEvt){
    if(!view.shot)view.beginShot(duel,finalEvt);
    if(!view.shot.burst&&!view.shot.played){
      if(view.shot.escapedAt===null)view.shot.draw(.72);
      if(view.shot.blastAt===null)view.shot.draw(.84);
    }
    view.shot.draw(view.shot.length);
  }else view.battle(duel,.01,0,ending);
  openPane('finish');
}
function shotFrame(time){
  const shot=view.shot;
  shot.draw(time);
  if(shot.blastAt!=null&&!shot.played){
    shot.played=true;
    audio.outBlast(shot.pan,shot.replay);
    music.hit(true,80);
    if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches)navigator.vibrate?.([54,18,35]);
  }
}
function replayFilm(dt){
  const s=film.step(dt);
  if(!s||s.done){exitReplay();return}
  for(const e of s.airEvents||[])airCue(e,true);
  if(s.launchEvent){
    view.hit(s.launchEvent,true);audio.impact(s.launchEvent,0,true);music.hit(true,s.launchEvent.energy);
  }
  if(s.event){
    if(s.event.kind!=='escape'){
      view.hit(s.event,true);audio.impact(s.event,0,true);music.hit(!!s.event.finish,s.event.energy);
    }
    if(s.event.finish){
      audio.finisher(s.event.finish,s.event.finish==='out'?(s.event.fx<0?.35:-.35):0,true);
      if(s.event.flight)view.replay(s,dt);
      view.beginShot(s,s.event,true);
    }
  }
  if(view.shot)shotFrame(Math.max(0,s.after));
  else{
    audio.update(s.player.rpm*.64,s.enemy.rpm*.64,6.7,-.48,.48,.22);
    view.replay(s,dt);
  }
  $('playline').style.setProperty('--progress',s.progress*100+'%');
}
function showImpact(evt){
  peakEnergy=Math.max(peakEnergy,evt.energy||0);
  if(evt.kind==='hit'||evt.finish||evt.special){
    const box=$('impactMeter');
    const label=evt.counter!=null?(evt.manual?'强化反击':'极限反击'):airText[evt.aerial]||(evt.finish?null:specialText[evt.special]);
    text('moveLabel',label||(evt.boost?'突进命中':'碰撞动能'));
    box.classList.toggle('signature',!!label||evt.boost);
    if(evt.special==='rail'||evt.special==='slip')audio.skim(view.pan(evt),evt.special==='rail'?1:.68);
    text('impactValue',evt.energy<1?'<1':Math.round(evt.energy));
    ringTime=label?1.12:.77;box.hidden=false;
    box.style.opacity=1;
    box.animate([{translate:'-1.8rem 0',opacity:.25},{translate:'0 0',opacity:1}],{duration:155,easing:'ease-out'});
    music.hit(!!evt.finish,evt.energy);
  }
  for(let i=0;i<2;i++){
    const amount=evt['dmg'+i];if(!amount)continue;
    const mark=$('dmg'+i);
    mark.textContent='−'+amount+' HP';
    mark.getAnimations().forEach(a=>a.cancel());
    mark.animate([{opacity:1,transform:'translateY(-.38em) scale(1.27)'},{opacity:1,transform:'none',offset:.24},{opacity:1,offset:.67},{opacity:0,transform:'translateY(.38em)'}],{duration:815,easing:'ease-out'});
  }
}
function play(dt){
  if(view.shot){
    ending=Math.min(view.shot.length,ending+dt);
    shotFrame(ending);
    if(ending>=view.shot.length)result();
    return;
  }
  if(ringTime>0){
    ringTime-=dt;$('impactMeter').style.opacity=minmax(ringTime/.25,0,1);
    $('impactMeter').hidden=ringTime<=0;
  }
  // Keep the arena clock live through every non-terminal hit.
  const step=dt;
  const done=!!duel.result;
  if(matchClock){
    const first=matchClock.draw(performance.now());
    if(stage!=='fight')return;
    if(done&&!first)ending+=dt;
  }else if(!done)duel.step(step);
  else ending+=dt;
  if(!ending)counters(duel,view,audio);
  for(const e of (matchClock?matchClock.air:duel.airEvents).splice(0))airCue(e);
  for(const evt of (matchClock?matchClock.hits:duel.events).splice(0)){
    if(evt.kind==='escape'){finalEvt=evt;continue;}
    const wall=evt.kind==='wall';
    view.hit(evt);audio.impact(evt,view.pan(evt));
    showImpact(evt);
    if(evt.finish)finalEvt=evt;
    if(!wall)hits++;
  }
  const a=duel.player,b=duel.enemy;
  if(finalEvt){
    orbit.cancel();
    if(finalEvt.flight)view.battle(duel,dt,step,0);
    meter();audio.finisher(finalEvt.finish,finalEvt.finish==='out'?(finalEvt.fx<0?-.35:.35):view.pan(finalEvt));
    view.beginShot(duel,finalEvt);return;
  }
  if(!duel.result){
    const dx=a.x-b.x,dz=a.z-b.z,relX=a.vx-b.vx,relZ=a.vz-b.vz;
    const speed=Math.hypot(relX,relZ);
    const near=Math.abs(a.alt-b.alt)<1.35&&dx*dx+dz*dz<11.6&&dx*relX+dz*relZ<0;
    if(!closing&&near&&speed>17)audio.skim(view.pan({x:(a.x+b.x)*.5,z:(a.z+b.z)*.5}),minmax((speed-12)/29,.15,.86));
    closing=near;
    audio.update(a.rpm,b.rpm,(Math.hypot(a.vx,a.vz)+Math.hypot(b.vx,b.vz))*.5,view.pan(a),view.pan(b),1,duel);
  }
  else if(ending===0){
    if(duel.result.reason!=='time')audio.endSpin(view.pan(duel.result.winner==='player'?b:a),duel.result.reason==='out');
    else audio.stop();
  }
  if(duel.result&&ending===0)meter();
  view.battle(duel,dt,step,ending);
  lastMeter+=dt;if(lastMeter>.035||duel.result){meter();lastMeter=0}
  if(ending>.94)result();
}
let frames=0,fpsTime=0,elapsedFrames=0,elapsedSeconds=0;
function ping(ms){
  for(const id of ['roomPing','netPing']){
    const node=$(id);
    node.hidden=ms==null;node.textContent=ms==null?'':ms+' ms';
    node.dataset.quality=ms>220?'bad':ms>120?'fair':'good';
  }
}
function netReport(message){
  const avg=elapsedSeconds>.5?' · '+Math.round(elapsedFrames/elapsedSeconds)+' FPS':'';
  text('netReport',message+avg);$('netReport').hidden=false;
}
function frame(now,background=false){
  if(locked)return;
  const delta=(now-frameT)*.001;
  const dt=minmax(delta,.00001,room.active&&stage==='fight'?1.5:room.active&&stage==='flight'?.65:.078);
  frameT=now;
  if(!popup&&(!document.hidden||room.active)){
    if(!background&&!document.hidden){
      view.measureFrame(delta,stage);
      if(room.active&&stage==='fight'&&!duel.result&&delta>0){
        frames++;fpsTime+=delta;elapsedFrames++;elapsedSeconds+=delta;
        if(fpsTime>=.55){
          text('netFps',Math.round(frames/fpsTime)+' FPS');
          frames=fpsTime=0;
        }
      }
    }
    if(stage==='fight'&&view.sky.frozen){
      view.stillDuel(duel,dt);
      requestAnimationFrame(frame);return;
    }
    view.tick(dt);
    if(stage==='lobby')drawLobby(dt);
    else if(stage==='replay')replayFilm(dt);
    else if(stage==='arm'){sample(now);view.arm(angle,power)}
    else if(stage==='flight'){
      flight+=room.active?Math.max(dt,(now-flightAt)*.001-flight):dt;
      if(flight<.65)view.flight(duel,flight/.65,dt);
      else{
        transition('fight');audio.land(arena);
        for(const a of [duel.player,duel.enemy])view.fx.impact(a.x,a.z,.44,false,true,{arena});
        view.shake=.1;view.battle(duel,dt,0);meter();
        if(pauseOnLand)openPane('paused');
      }
    }else if(stage==='fight')play(dt);
  }
  if(!background)requestAnimationFrame(frame);
}
function soundUI(){
  $('sound').firstElementChild.innerHTML=icon(audio.muted?'mute':'sound');
  $('sound').title=audio.muted?'开启声音':'关闭声音';$('sound').ariaLabel=$('sound').title;
  const playing=music.on&&music.volume>0&&!audio.muted&&music.ctx?.state==='running';
  const btn=$('music');
  btn.title=btn.ariaLabel=playing?'关闭背景音乐':'播放背景音乐';
  btn.setAttribute('aria-pressed',String(!!playing));btn.classList.toggle('live',!!playing);
  btn.firstElementChild.innerHTML=icon(music.on&&!audio.muted?'music':'nomusic');
  $('volume').value=music.on?Math.round(music.volume*100):0;text('volText',$('volume').value+'%');
}
function controls(){
  shop=new Store(view,{field,trySet(outfit){
    field(outfit.id+3,true);
    locker.trial=outfit;$('lineup').disabled=true;
    view.frameHero(type,bits[type],outfit.skin,weights[type],{...modsFor(type),colors:[]});
    prepare();
  },enterShop(){if(tuning)bench.suspend()},sound(){audio.unlock();audio.click()},chime(){audio.reward()},refresh(){equip(type,false)},openPane,dismiss});
  bench=new Bench(view,{tops,title:()=>locker.title(),head:()=>locker.head(),shop,openPane,dismiss,equip,done:()=>tune(false),sound:()=>{audio.unlock();audio.click()},chime:()=>audio.reward()});
  locker=new Locker(view,{tops,equip,openPane,dismiss,stage:()=>stage,redraw:()=>view.arm(angle,0),sound:()=>{audio.unlock();audio.click()},chime:()=>audio.reward()});
  room=new Online({
    build:()=>locker.snapshot(),map:()=>arena,mapName:i=>fields[i].querySelector('h3').textContent,
    rooms:view.rooms,portrait:(b,r)=>view.portraitOf(b,r),
    show:()=>{audio.unlock();audio.click();if(!wasOnline)soloRound=round;openPane('room')},
    home,arm:(foe,map,n)=>{wasOnline=true;round=n;field(map,true);prepare()},
    ping,report:netReport,start:launchDuel
  });
  setInterval(()=>{
    if(!room.active||!matchClock||popup||!['fight','flight'].includes(stage))return;
    const now=performance.now();
    if(now-matchClock.at>32)matchClock.advance(now);
    if(document.hidden&&now-frameT>100)frame(now,true);
  },24);
  listen('unpin',()=>{view.pinned=false;view.turn=-.34;view.dragY=0;view.swipe=0;$('unpin').hidden=true;});
  orbit=mountOrbit($('fight'),$('viewMode'),view.sky,()=>stage==='fight'&&!popup&&!duel?.result);
  listen('viewMode',orbit.cycle);
  listen('orbitPause',()=>{dismiss();stillFrame(true)});
  listen('resumeFrame',()=>stillFrame(false));
  listen('shop',()=>shop.open());
  listen('purchase',()=>shop.order());
  listen('buy',()=>shop.buy());
  listen('replay',()=>{
    if(!film?.ready)return;
    dismiss();transition('replay');view.clearShot();view.liftCue.clear();view.fx.clear();music.switchTo(1,.54);film.restart();replayFilm(0);
  });
  listen('quitReplay',exitReplay);
  listen('inspect',()=>{openPane('report');report.open()});
  for(const id of ['backToResult','doneReport'])listen(id,()=>openPane('finish'));
  listen('tune',()=>tune(!tuning));
  slots.forEach((b,i)=>{b.firstElementChild.src=view.thumbs[i];b.onclick=()=>{equip(i);b.blur()}});
  fields.forEach((b,i)=>{b.firstElementChild.src=view.rooms[i];b.onclick=()=>{audio.click();field(i);dismiss()}});
  listen('start',prepare);listen('back',()=>{if(shop.active){shop.close();$('back').lastChild.nodeValue=tuning?'返回大厅':'返回装配';}else if(tuning)tune(false);else home()});listen('field',()=>openPane('fields'));
  const activate=e=>{
    if(e.target?.closest?.('#music')||music.ctx?.state==='running')return;
    music.unlock();soundUI();
    if(music.ctx)music.ctx.onstatechange=soundUI;
  };
  window.addEventListener('pointerdown',activate,true);
  window.addEventListener('keydown',activate,true);
  window.addEventListener('click',activate,true);
  $('music').onclick=e=>{
    const wasPlaying=music.ctx?.state==='running'&&music.on&&music.volume>0&&!audio.muted;
    music.unlock();
    if(audio.muted){audio.setMuted(false);try{localStorage.setItem('sc-mute','false')}catch{}}
    music.edit(!wasPlaying,music.volume||.72);soundUI();e.currentTarget.blur();
    if(music.ctx)music.ctx.onstatechange=soundUI;
  };
  $('volume').oninput=e=>{
    const amount=+e.target.value;
    if(amount&&audio.muted){audio.setMuted(false);try{localStorage.setItem('sc-mute','false')}catch{}}
    music.edit(amount>0,amount*.01);soundUI();
  };
  listen('sound',()=>{audio.setMuted(!audio.muted);soundUI();try{localStorage.setItem('sc-mute',String(audio.muted))}catch{}});
  listen('help',()=>openPane('how'));listen('pause',()=>{if(!duel?.result)openPane('paused')});
  listen('resume',dismiss);listen('retry',prepare);listen('next',prepare);
  if(!document.fullscreenEnabled)$('fs').hidden=true;
  listen('fs',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{}});
  all('.close').forEach(b=>b.onclick=()=>{audio.click();dismiss()});
  all('.home').forEach(b=>b.onclick=()=>{audio.click();home()});
  $('modal').onclick=e=>{if(e.target===$('modal')){if(['fields','how','synergies'].includes(popup))dismiss();else if(['intel','cabinet'].includes(popup))locker.back(popup);}};
  $('angle').oninput=e=>tilt(+e.target.value);
  $('charge').onpointerdown=e=>startPull(e);
  $('arm').onpointerdown=e=>{if(e.target===$('arm'))startPull(e)};
  // Act on touch-down. A synthesized click must not spend a second dash.
  $('boost').onpointerdown=e=>{
    if(e.button!==0||!e.isPrimary)return;
    e.preventDefault();burst();$('boost').blur();
  };
  $('boost').onclick=e=>{if(!e.detail||!window.PointerEvent)burst();$('boost').blur()};
  $('drag').onpointerdown=e=>{
    if(e.button!==0)return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,id:e.pointerId};view.swipe=0;
  };
  window.addEventListener('pointermove',e=>{
    if(e.pointerType!=='touch'){view.mx=e.clientX/innerWidth-.5;view.my=e.clientY/innerHeight-.5}
    if(e.pointerId===drag?.id){
      let d=(e.clientX-drag.x)*.012;
      view.pinned=true;$('unpin').hidden=false;
      view.turn+=d;view.swipe=minmax(d*29,-7,7);view.dragY=minmax(view.dragY+(e.clientY-drag.y)*.006,-1.65,1.13);
      drag.x=e.clientX;drag.y=e.clientY;
    }
    if(pull)sample(performance.now(),e);
  });
  window.addEventListener('pointerup',e=>{if(e.pointerId===drag?.id)drag=null;release(e)});
  window.addEventListener('pointercancel',e=>{if(e.pointerId===drag?.id)drag=null;if(e.pointerId===pull?.id)cancel()});
  window.addEventListener('keydown',e=>{
    if(e.altKey||e.metaKey||e.ctrlKey)return;
    if(popup==='room'){
      if(e.code==='Escape'&&!e.repeat){e.preventDefault();room.leave()}
      return;
    }
    if(locker.key(e,popup))return;
    const key=e.code;
    if(stage==='fight'&&!duel.result&&!popup){
      if(orbit.key(key)){e.preventDefault();return}
      if(key==='KeyF'){e.preventDefault();if(!e.repeat)stillFrame(!view.sky.frozen);return}
      if(key==='KeyC'){e.preventDefault();if(!e.repeat)orbit.cycle();return}
      if(view.sky.frozen){
        if(key==='Escape'&&!e.repeat){stillFrame(false);openPane('paused')}
        if(key==='Space'){e.preventDefault();if(!e.repeat)stillFrame(false)}
        return;
      }
    }
    if(key==='Escape'&&!e.repeat){
      if(popup==='report')openPane('finish');
      else if(popup&&popup!=='finish')dismiss();
      else if(stage==='replay')exitReplay();
      else if(shop.active)shop.close();
      else if(stage==='lobby'&&tuning)tune(false);
      else if(stage==='fight'&&!room.active&&!duel?.result)openPane('paused');
      else if(stage==='arm'){if(pull)cancel();else home()}
      return;
    }
    if(popup){
      if(key==='Enter'&&!e.repeat&&popup!=='confirm'&&document.activeElement?.tagName!=='BUTTON'){
        if(popup==='finish')prepare();else if(popup==='report')openPane('finish');else dismiss();
      }
      return;
    }
    if(shop.active){
      if(key==='ArrowLeft'||key==='ArrowRight')shop.step(key==='ArrowLeft'?-1:1);
      return;
    }
    if(tuning){bench.key(e);return;}

    if(key==='Space'){
      e.preventDefault();if(e.repeat)return;
      if(stage==='arm')startPull(e,true);else if(stage==='fight')burst();
      else if(stage==='lobby'){audio.unlock();audio.click();prepare()}
      return;
    }
    if(stage==='arm'&&!room.locked&&['KeyA','KeyD','ArrowLeft','ArrowRight'].includes(key)){
      e.preventDefault();tilt(angle+(['KeyA','ArrowLeft'].includes(key)?-1:1));
    }
    if(stage==='lobby'&&!e.repeat){
      if(key==='Enter'&&document.activeElement?.tagName!=='BUTTON'){audio.unlock();prepare()}
      if(key==='ArrowLeft'||key==='ArrowRight')equip((type+(key==='ArrowLeft'?2:1))%3);
      if(/^Digit[123]$/.test(key))equip(+key.at(-1)-1);
    }
  });
  window.addEventListener('keyup',e=>{if(e.code==='Space')release(e,true)});
  window.addEventListener('resize',()=>{
    view.resize();
    if(popup){
      if(stage==='lobby')drawLobby(0);
      else if(stage==='arm')view.arm(angle,0);
      else if(stage==='fight'){if(view.shot)view.shot.draw(ending);else view.battle(duel,0,0,ending)}
    }
  });
  function blur(){
    drag=null;cancel();
    if(room.active)return;
    if(stage==='flight')pauseOnLand=true;
    if(!popup&&stage==='fight'&&!duel?.result&&!view.sky.frozen)openPane('paused');
  }
  window.addEventListener('blur',blur);
  document.addEventListener('visibilitychange',()=>{if(document.hidden){blur();audio.stop()}music.volumeChange();frameT=performance.now()});
  window.addEventListener('contextmenu',e=>e.preventDefault());
}
function init(){
  try {
    view=new Display();
    view.preview();
    try{audio.setMuted(localStorage.getItem('sc-mute')==='true')}catch{}
    controls();soundUI();equip(garage.type,false);field(garage.arena);view.lobby(0,false);
    $('load').hidden=true;$('game').hidden=false;
    frameT=performance.now();requestAnimationFrame(frame);
  }catch(e){
    console.error(e);
    $('load').querySelector('small').textContent='3D 场景无法启动，请使用开启硬件加速的新版 Edge 或 Chrome。';
  }
}
init();
