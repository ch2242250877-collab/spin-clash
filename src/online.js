import {RelayLink} from './relay-client.js';
import {relayURL} from './relay-config.js';
import {RoomLink} from './room-link.js';
import {packet,Receiver} from './stream.js';
const $=id=>document.getElementById(id);
const set=(id,t)=>$(id).textContent=t;
const index=(v,n)=>Number.isInteger(v)&&v>=0&&v<n;
const validCode=s=>/^[A-Z2-9]{8}$/.test(s);
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const code8=()=>[...crypto.getRandomValues(new Uint8Array(8))].map(n=>alphabet[n%32]).join('');
const cleanBuild=b=>{
 if(!index(b?.type,3)||!index(b.skin,11)||!index(b.trail,10)||!Array.isArray(b.colors)||b.colors.length!==4)return null;
 const out={human:true,type:b.type,skin:b.skin,trail:b.trail,colors:b.colors.map(c=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c)?c:null)};
 for(const k of ['bit','weight','core','plate']){if(!index(b[k],6))return null;out[k]=b[k]}
 out.name=typeof b.name==='string'?Array.from(b.name.replace(/[<>\u0000-\u001f\u202a-\u202e]/gu,'')).slice(0,12).join(''):'';
 if(!out.name)out.name='神秘陀螺';
 return out;
};
const validShot=s=>Number.isFinite(s?.power)&&s.power>=.045&&s.power<=1&&Number.isInteger(s.angle)&&Math.abs(s.angle)<=30;
export class Online{
 constructor(ops){
   this.ops=ops;this.phase='idle';
   $('online').onclick=()=>this.open();
   $('roomExit').onclick=()=>this.leave();
   $('relayMode').disabled=!relayURL;
   $('directMode').checked=!relayURL;
   $('relayMode').checked=!!relayURL;
   $('hostRoom').onclick=()=>this.connect(true,($('relayMode').checked?'R':'D')+code8().slice(1));
   $('roomReady').onclick=()=>this.ready();
   $('roomCopy').onclick=()=>this.copy();
   $('roomForm').onsubmit=e=>{
     e.preventDefault();
     const code=$('roomInput').value.trim().replace(/[\s-]/g,'').toUpperCase();
     if(!validCode(code))return set('roomStatus','请输入好友分享的 8 位房间码');
     this.connect(false,code);
   };
   const code=location.hash.replace(/^#room=/,'').toUpperCase();
   if(validCode(code)){
     $('roomInput').value=code;
     queueMicrotask(()=>this.open('已填入好友的房间码，点「加入房间」即可连接。'));
   }
 }
 get active(){return !!this.link}
 get locked(){return this.active&&(this.holding||!!this.mine)}
 async copy(){
   const link=location.protocol==='https:'?location.href.split('#')[0]+'#room='+this.code:this.code;
   try{
     await navigator.clipboard.writeText(link);
     set('roomStatus',link===this.code?'已复制房间码，请发给好友。':'已复制邀请链接，好友打开后可直接加入。');
   }catch{
     const r=document.createRange();r.selectNodeContents($('roomCode'));const s=getSelection();s.removeAllRanges();s.addRange(r);
     set('roomStatus','已选中房间码，长按或按 Ctrl+C 复制。');
   }
 }
 open(message){
   this.ops.show();this.phase='menu';
   this.self=this.ops.build();this.map=this.ops.map();
   this.foe=null;this.mode=null;this.localReady=this.remoteReady=false;
   this.render();set('roomStatus',message||'开房使用大厅当前战场。加入好友时，自动切换到房主的战场。');
 }
 leave(){
   this.close();this.ops.home();
 }
 close(){
   this.link?.close();this.link=null;this.phase='idle';this.mine=this.theirs=null;
   this.duel=null;this.receiver=null;
   this.holding=false;$('netHold').hidden=true;this.ping(null);
   document.body.classList.remove('duelRoom');
   for(const id of ['lineup','scout','angle','charge'])$(id).disabled=false;
 }
 fail(reason){
   const done=this.duel?.result;
   this.close();
   if(done){$('next').querySelector('span').textContent='返回大厅';return}
   this.ops.home();this.open(reason);
 }
 summary(d){
   const {winner,reason}=d.result;
   const left=this.host?[d.player.hp,d.enemy.hp]:[d.enemy.hp,d.player.hp];
   const side=winner==='draw'?2:(winner==='player')===!!this.host?0:1;
   this.mineEnd=JSON.stringify([side,reason,...left,Math.round(d.t*1000)]);
   this.link?.send({kind:'endCheck',round:this.round,stamp:this.mineEnd});
   this.report();
 }
 report(){
   if(!this.mineEnd)return;
   const verdict=!this.peerEnd?'等待对方结算':this.mineEnd===this.peerEnd?'双方结算一致':'结算有差异';
   const samples=[...this.samples].sort((a,b)=>a-b);
   const latency=samples.length?'往返中位 '+samples[samples.length>>1]+' ms · ':'';
   set('netReport',latency+verdict);
   $('netReport').hidden=false;
 }
 ping(ms){
   if(ms!=null&&this.phase==='battle'&&!this.duel?.result&&this.samples.length<500)this.samples.push(ms);
   for(const id of ['netPing','roomPing']){
     const el=$(id);el.hidden=ms==null;
     el.textContent=ms==null?'':ms+' ms';
     el.dataset.quality=ms>220?'bad':ms>120?'fair':'good';
   }
 }
 hold(flag){
   this.holding=flag;this.ops.hold?.(flag);
   if(flag)this.ping(null);
   $('netHold').hidden=!flag||this.phase==='waiting';
   if(this.phase==='waiting')this.render();
   if(this.phase==='arm')$('angle').disabled=$('charge').disabled=flag||!!this.mine;
 }
 connect(host,code){
   if(this.active||this.phase!=='menu')return;
   this.code=code;this.host=host;this.phase='waiting';this.round=1;
   this.mine=this.theirs=null;
   this.holding=false;
   const useRelay=code.startsWith('R'),Transport=useRelay?RelayLink:RoomLink;
   $('roomCopy').disabled=useRelay;
   this.link=new Transport({host,code,url:relayURL,
     onSeat:()=>{$('roomCopy').disabled=false},
     onHold:flag=>this.hold(flag),
     onPing:ms=>this.ping(ms),
     onStatus:s=>set('roomStatus',s),
     onOpen:mode=>{this.mode=mode;this.link.send({kind:'hello',build:this.self,map:this.map})},
     onData:m=>{try{this.receive(m)}catch(e){console.warn('房间数据异常',e);this.fail('双方游戏版本可能不同，请刷新后重试。')}},
     onClose:s=>this.fail(s)});
   this.render();set('roomStatus',useRelay?'正在连接对战中继…':host?'正在创建房间…':'正在寻找房主…');
 }
 render(){
   const {self,foe,host,active}=this, o=this.ops;
   $('roomSetup').hidden=active;$('roomWait').hidden=!active;
   set('roomMapLabel',active?(host?'房主  /  我方':'房主  /  对手'):'当前战场');
   set('roomArena',active&&!host&&!foe?'等待房主':o.mapName(this.map));
   $('roomMap').src=o.rooms[this.map];$('roomHero').src=o.portrait(self);
   set('roomName',self.name);set('roomOpponent',foe?.name||'等待入场');
   $('roomRival').hidden=!foe;if(foe)$('roomRival').src=o.portrait(foe,true);
   set('blueSide','我方'+(this.localReady?'  ·  已准备':''));set('redSide','对手'+(this.remoteReady?'  ·  已准备':''));
   if(!active)return;
   set('roomCode',this.code);
   $('roomReady').disabled=this.holding||!foe||this.localReady;
   $('roomReady').querySelector('span').textContent=!foe?'等待对手':this.localReady?'已准备':this.round===1?'准备对战':'准备再战';
   if(this.holding)return set('roomStatus','网络中断，等待重新连接…');
   if(foe)set('roomStatus',(this.mode==='relay'?'在线中继':this.mode==='local'?'本机直连':'好友直连')+'  ·  '+(this.localReady?'等待对手准备':this.remoteReady?'对手已就绪，等你准备':'双方准备后进入发射台'));
 }
 ready(){
   if(this.holding||!this.foe||this.phase!=='waiting'||this.localReady)return;
   this.localReady=true;this.render();
   this.link.send({kind:'ready',round:this.round});
   this.arm();
 }
 arm(){
   if(!this.localReady||!this.remoteReady||this.phase!=='waiting')return;
   this.phase='arm';this.mine=this.theirs=null;this.duel=null;this.localReady=this.remoteReady=false;
   document.body.classList.add('duelRoom');
   $('lineup').disabled=$('scout').disabled=true;
   $('angle').disabled=$('charge').disabled=false;
   this.ops.arm(this.foe,this.map,this.round);
 }
 receive(m){
   if(m.kind==='hello'&&this.phase==='waiting'&&!this.foe){
     this.foe=cleanBuild(m.build);
     if(!this.foe||!index(m.map,9))return this.fail('双方配装版本不兼容，请更新游戏。');
     if(!this.host)this.map=m.map;
     this.render();return;
   }
   if(m.kind==='ready'&&this.foe){
     if(this.phase==='battle'&&m.round===this.round+1){this.rematchReady=true;return}
     if(this.phase==='waiting'&&m.round===this.round){this.remoteReady=true;this.render();this.arm()}
     return;
   }
   if(m.round!==this.round)return;
   if(m.kind==='endCheck'&&this.phase==='battle'&&typeof m.stamp==='string'&&m.stamp.length<=180){
     this.peerEnd=m.stamp;this.report();return;
   }
   if(this.host){
     if(m.kind==='shot'&&this.phase==='arm'&&!this.theirs&&validShot(m.shot)){
       this.theirs=m.shot;this.start();
     }else if(m.kind==='dash'&&this.phase==='battle'&&this.duel&&!this.duel.result){if(this.duel.rivalBoost())this.forceSync=true}
   }else{
     if(m.kind==='go'&&this.phase==='arm'&&this.mine&&validShot(m.shot)&&index(m.seed,4294967296)){
       this.theirs=m.shot;this.run(m.seed);
     }else if(this.phase==='battle'&&m.kind==='sync'&&!this.duel?.result)this.receiver.accept(m);
   }
 }
 fire(power,angle){
   if(this.holding||this.phase!=='arm'||this.mine)return;
   this.mine={power,angle};
   $('angle').disabled=$('charge').disabled=true;
   $('charge').querySelector('span').textContent='已锁定';
   set('tip','已锁定发射力度和角度，等待对手松手…');
   if(!this.host)this.link.send({kind:'shot',shot:this.mine,round:this.round});
   else this.start();
 }
 start(){
   if(!this.mine||!this.theirs||this.phase!=='arm')return;
   const seed=crypto.getRandomValues(new Uint32Array(1))[0];
   if(this.link.send({kind:'go',shot:this.mine,seed,round:this.round}))this.run(seed);
 }
 run(seed){
   this.samples=[];this.mineEnd=this.peerEnd=null;
   this.phase='battle';this.forceSync=false;this.last=0;this.lastDash=-1;this.rematchReady=false;
   this.receiver=this.host?null:new Receiver();
   this.duel=this.ops.start({remote:this.theirs,seed,rival:this.foe,round:this.round});
 }
 boost(d){
   if(this.holding)return false;
   if(this.host){const ok=d.boost();if(ok)this.forceSync=true;return ok}
   if(!d.ready||d.t-this.lastDash<.25)return false;
   this.lastDash=d.t;
   return this.link.send({kind:'dash',round:this.round});
 }
 step(d,dt){
   if(this.holding)return;
   if(!this.host)return this.receiver.apply(d,dt);
   d.step(dt);
   if(this.forceSync||d.result||d.events.length||d.airEvents.length||d.t-this.last>=1/30-1e-6){
     this.forceSync=false;this.last=d.t;this.link.send({...packet(d),round:this.round});
   }
 }
 rematch(){
   this.phase='waiting';this.round++;$('netHold').hidden=true;
   this.mine=this.theirs=null;this.duel=null;
   this.localReady=false;this.remoteReady=!!this.rematchReady;this.rematchReady=false;
   this.ops.show();this.render();this.ready();
 }
}
