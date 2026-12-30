const errors={
 busy:'房间已满或房间码已占用，请重新开房。',
 missing:'房间不存在或已失效，请确认房主仍在房间内。',
 timeout:'连接超时，房间已释放。请重新开房。',
 left:'对方已离开房间。',replaced:'当前座位已在另一条连接上恢复。',
 invalid:'对战消息不兼容，请双方刷新游戏后重试。',
 overload:'中继暂时繁忙，请稍后再试。'
};
const now=()=>performance.now();
export class RelayLink{
 constructor(opts){
   this.ops=opts;
   this.token=Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
   this.start=now();this.deadline=this.start+100000;
   this.pending=new Map();this.sent=0;this.received=0;
   this.opened=false;this.paired=false;this.seated=false;this.held=false;
   this.attempts=0;this.rtts=[];this.probes=new Set();
   this.timer=setInterval(()=>this.tick(),1000);
   queueMicrotask(()=>this.connect());
 }
 connect(){
   if(this.closed)return;
   const {url,host,code}=this.ops;
   if(!url)return this.fail('中继还未上线，可切换到好友直连。');
   let ws;
   try{ws=new WebSocket(url)}catch{return this.fail('浏览器无法连接中继，请检查网络。')}
   this.socket=ws;
   const current=()=>!this.closed&&this.socket===ws;
   this.watch=setTimeout(()=>{if(current())this.retry()},this.seated?5500:18000);
   ws.onopen=()=>{
     if(current())this.control({op:'enter',host,code,token:this.token,ack:this.received,resume:this.seated});
   };
   ws.onmessage=e=>{
     if(!current())return;
     let msg;
     try{msg=JSON.parse(e.data)}catch{return this.fail(errors.invalid)}
     this.message(msg);
   };
   ws.onclose=ws.onerror=()=>{if(current())this.retry()};
 }
 hold(value){
   if(value===this.held)return;
   this.held=value;
   this.ops.onHold?.(value);
 }
 suspend(){
   this.paired=false;this.probes.clear();this.rtts.length=0;
   if(this.opened)this.hold(true);
 }
 retry(){
   clearTimeout(this.watch);
   const ws=this.socket;this.socket=null;ws?.close();
   this.suspend();
   if(this.seated&&!this.deadline)this.deadline=now()+24000;
   this.ops.onStatus?.(this.seated?'网络中断，正在恢复房间…':'正在连接中继，首次启动可能需要约一分钟…');
   this.retryTimer=setTimeout(()=>this.connect(),Math.min(this.seated?2300:5500,400*2**this.attempts++));
 }
 tick(){
   const t=now();
   if(this.deadline&&t>this.deadline)return this.fail(this.seated?errors.timeout:'中继连接超时，请检查网络或试试好友直连。');
   if(!this.seated&&t-this.start>3200)this.ops.onStatus?.('正在唤醒中继 · 已等待 '+Math.floor((t-this.start)/1000)+' 秒，首次启动约需一分钟');
   if(!this.paired)return;
   if(t-this.lastIn>8000)return this.retry();
   this.ping();
 }
 ping(){
   const id=now();this.probes.add(id);
   if(this.probes.size>10)this.probes.delete(this.probes.values().next().value);
   this.control({op:'ping',id});
 }
 control(msg){
   if(this.socket?.readyState===1)this.socket.send(JSON.stringify(msg));
 }
 confirm(ack){
   if(!Number.isSafeInteger(ack)||ack<0||ack>this.sent)return false;
   for(const n of this.pending.keys()){if(n>ack)break;this.pending.delete(n)}
   return true;
 }
 message(m){
   if(!m||typeof m.op!=='string')return this.fail(errors.invalid);
   this.lastIn=now();
   if(m.op==='end')return this.fail(errors[m.reason]||errors.invalid);
   if(m.op==='seat'){
     clearTimeout(this.watch);this.seated=true;this.deadline=0;this.attempts=0;
     this.ops.onSeat?.();
     this.ops.onStatus?.(m.paired?'正在同步配装…':this.opened?'等待对方恢复连接…':'中继房间已上线，复制邀请发给好友。');
     return;
   }
   if(m.op==='away'){
     this.suspend();this.ops.onStatus?.('对方暂时离线，等待重连…');return;
   }
   if(m.op==='ping')return this.control({op:'pong',id:m.id});
   if(m.op==='pong'){
     if(!this.probes.delete(m.id))return;
     this.rtts.push(now()-m.id);
     if(this.rtts.length>3)this.rtts.shift();
     this.ops.onPing?.(Math.round([...this.rtts].sort((a,b)=>a-b)[this.rtts.length>>1]));return;
   }
   if(!this.confirm(m.ack))return this.fail(errors.invalid);
   if(m.op==='paired'){
     this.paired=true;
     for(const raw of this.pending.values())this.socket.send(raw);
     this.ping();
     if(!this.opened){this.opened=true;this.ops.onOpen('relay')}
     this.hold(false);return;
   }
   if(m.op==='ack')return;
   if(m.op!=='data'||!Number.isSafeInteger(m.n)||m.n<1||m.n>this.received+1)return this.fail(errors.invalid);
   if(!this.ackTimer)this.ackTimer=setTimeout(()=>{
     this.ackTimer=null;if(this.paired)this.control({op:'ack',ack:this.received});
   },95);
   if(m.n<=this.received)return;
   this.received=m.n;this.ops.onData(m.data);
 }
 send(data){
   if(this.closed||!this.opened)return false;
   if(this.pending.size>=420){this.fail(errors.overload);return false}
   // Freeze each packet before the next physics tick mutates the world.
   const raw=JSON.stringify({op:'data',n:++this.sent,ack:this.received,data});
   this.pending.set(this.sent,raw);
   clearTimeout(this.ackTimer);this.ackTimer=null;
   if(this.paired&&this.socket?.readyState===1)this.socket.send(raw);
   return true;
 }
 fail(reason){
   if(this.closed)return;
   this.close();this.ops.onClose(reason);
 }
 close(){
   if(this.closed)return;
   this.closed=true;this.paired=false;
   clearInterval(this.timer);clearTimeout(this.ackTimer);
   clearTimeout(this.watch);clearTimeout(this.retryTimer);
   this.control({op:'leave'});this.socket?.close();this.socket=null;
   this.pending.clear();this.probes.clear();
 }
}
