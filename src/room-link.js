import {iceConfig,makePeer,routeOf} from './network.js';

const protocol='jixuan-room-v2-';
const noop=()=>{};
const grace=30000, stale=5500, joinLimit=25000;
const nonce=()=>Array.from(crypto.getRandomValues(new Uint32Array(3)),x=>x.toString(16).padStart(8,'0')).join('');

// One ordered session, possibly several successive WebRTC connections.
// Sequence numbers cover control messages AND physics packets. Replaying only
// the unacknowledged suffix preserves one-shot inputs and the final result.
export class RoomLink{
  constructor({host,code,onOpen=noop,onData=noop,onStatus=noop,onClose=noop,onHealth=noop,createPeer=makePeer}){
    Object.assign(this,{host,room:protocol+code,onOpen,onData,onStatus,onClose,onHealth,createPeer});
    this.id=nonce();this.started=this.last=Date.now();
    this.pending=new Map();this.probes=this.sent=this.received=this.version=this.failures=0;
    this.closed=this.live=this.recovering=false;
    this.peer=this.local=this.channel=this.partner=null;
    this.relay='';this.route='联机';this.diagnostic='';this.rtt=null;
    this.hide=e=>{if(!e.persisted)this.close()};
    this.wake=()=>{if(this.live&&Date.now()-this.last>stale)this.recover()};
    globalThis.addEventListener?.('pagehide',this.hide);
    globalThis.addEventListener?.('pageshow',this.wake);
    try{
      this.local=new BroadcastChannel(this.room);
      this.local.onmessage=e=>this.receive(e.data,this.local);
    }catch{/* WebRTC still works without local discovery. */}
    if(this.local&&!host)this.post(this.local,'join');
    this.heartbeat=setInterval(()=>this.tick(),1000);
    this.schedule(this.local?(host?220:540):0);
  }
  health(){
    if(this.closed)return;
    const left=this.recovering?Math.max(0,Math.ceil((this.deadline-Date.now())/1000)):0;
    this.onHealth({live:this.live,recovering:this.recovering,left,route:this.route,
      rtt:this.rtt,relay:this.relay,diagnostic:this.diagnostic});
  }
  status(s){
    if(this.closed)return;
    this.diagnostic=s;
    if(!this.live)this.onStatus(s);
    this.health();
  }
  post(channel,op,to,data,seq){
    if(!channel||this.closed)return false;
    const packet={op,from:this.id,to,data,seq,ack:this.received};
    try{
      if(channel===this.local)channel.postMessage(packet);
      else if(channel.open)channel.send(packet);
      else return false;
      return true;
    }catch{return false}
  }
  acknowledge(n){
    if(!Number.isSafeInteger(n)||n<0||n>this.sent)return;
    for(const i of this.pending.keys()){
      if(i>n)break;
      this.pending.delete(i);
    }
  }
  receive(packet,channel){
    if(this.closed||!channel||!packet||typeof packet!=='object')return;
    const {op,from,to,data,seq,ack}=packet;
    if(typeof from!=='string'||!/^[a-f0-9]{24}$/.test(from)||from===this.id)return;
    if(to!==this.id&&!(op==='join'&&!to))return;
    if(this.host&&op==='join'){
      if(this.partner&&this.partner!==from){this.post(channel,'busy',from);return}
      if(this.live&&this.channel===channel&&channel!==this.local)return;
      if(this.live&&this.channel===this.local&&!this.recovering&&!data?.resume)return;
      if(this.live&&!this.recovering)this.suspend();
      const old=this.channel;
      this.reserve(channel,from);
      if(old&&old!==channel&&old!==this.local)old.close();
      this.post(channel,'offer',from);
      return;
    }
    if(!this.host&&(!this.live||this.recovering)){
      if(op==='busy')return this.end('房间已满或对方已重新开房，请核对邀请。');
      if(op==='offer'){
        if(this.partner&&this.partner!==from)return this.end('原房间已结束，请重新加入。');
        this.reserve(channel,from);
        this.post(channel,'accept',from);
        return;
      }
    }
    if(this.channel!==channel||this.partner!==from)return;
    if(op==='leave')return this.end('对方已离开房间');
    if(!this.live||this.recovering){
      if(op!==(this.host?'accept':'ready'))return;
      if(this.host&&!this.post(channel,'ready',from))return this.lost(channel);
      this.acknowledge(ack);
      this.established(channel);
      return;
    }
    this.last=Date.now();
    this.acknowledge(ack);
    if(op==='ping')this.post(channel,'pong',from,data);
    if(op==='pong'&&Number.isFinite(data)&&data>this.lastPong&&data<=this.last){
      this.lastPong=data;this.rtt=this.last-data;this.health();
    }
    if(op==='data'&&Number.isSafeInteger(seq)&&seq>this.received&&data&&typeof data==='object'&&!Array.isArray(data)){
      if(seq!==this.received+1)return this.recover();
      this.received=seq;this.onData(data);
    }
  }
  reserve(channel,from){
    this.channel=channel;this.partner=from;this.last=Date.now();
  }
  established(channel){
    const resumed=this.live;
    this.live=true;this.recovering=false;this.last=this.lastPong=Date.now();
    this.rtt=null;this.failures=0;this.diagnostic='';
    clearTimeout(this.connectTimer);
    if(channel===this.local){this.route='本机';this.relay='';this.dropPeer()}
    else{this.route='联机';this.routeCheck(channel)}
    for(const [seq,data] of this.pending){
      if(!this.post(channel,'data',this.partner,data,seq))return this.recover();
    }
    this.health();
    if(!resumed)this.onOpen(channel===this.local?'local':'online');
  }
  async routeCheck(channel){
    const route=await routeOf(channel.peerConnection);
    if(this.channel===channel&&!this.recovering){this.route=route;this.health()}
  }
  suspend(){
    if(this.recovering)return;
    this.recovering=true;this.deadline=Date.now()+grace;this.rtt=null;
    this.status('正在恢复对局');
  }
  recover(){
    if(this.closed||!this.live)return;
    this.suspend();
    const old=this.channel;this.channel=null;
    if(old&&old!==this.local)old.close();
    if(this.route==='本机'){
      if(!this.host)this.post(this.local,'join',this.partner,{resume:true});
    }else if(!this.host||!this.peer||this.peer.disconnected||this.peer.destroyed||Date.now()-this.fetchedAt>25*60*1000){
      this.dropPeer();this.schedule(250);
    }
  }
  tick(){
    if(this.closed)return;
    const now=Date.now();
    if(this.recovering){
      if(now>=this.deadline)return this.end('30 秒内未能恢复对局，请双方重新开房。');
      if(this.channel&&now-this.last>4500)this.recover();
      if(!this.host&&this.route==='本机'&&!this.channel)this.post(this.local,'join',this.partner,{resume:true});
      this.health();return;
    }
    if(this.live){
      if(now-this.last>stale||now-this.lastPong>stale||!this.post(this.channel,'ping',this.partner,now))return this.recover();
      if(this.route!=='本机'&&++this.probes%5===0)this.routeCheck(this.channel);
      return;
    }
    if(!this.host&&now-this.started>=joinLimit)return this.end(this.joinError||'加入超时，请检查网络与房间码。');
    if(this.channel){
      if(now-this.last>7000)this.lost(this.channel);
    }else if(!this.host&&this.local)this.post(this.local,'join');
  }
  schedule(ms){
    clearTimeout(this.connectTimer);
    if(!this.closed)this.connectTimer=setTimeout(()=>this.connect(),ms);
  }
  async connect(){
    if(this.closed||this.peer||this.channel||this.route==='本机')return;
    const version=++this.version;
    const fallback=this.local?'，可在本机另一标签页对战':'，请检查网络';
    if(globalThis.navigator?.onLine===false||typeof RTCPeerConnection==='undefined'){
      this.joinError=(globalThis.navigator?.onLine===false?'设备离线':'浏览器不支持 WebRTC')+fallback;
      this.status(this.joinError);this.schedule(3000);return;
    }
    this.status('正在连接联机服务…');
    try{
      const {config,relay}=await iceConfig();
      if(version!==this.version||this.closed||this.channel)return;
      this.relay=relay;this.fetchedAt=Date.now();this.health();
      const p=await this.createPeer(this.host?this.room:protocol+'guest-'+nonce(),config);
      if(version!==this.version||this.closed||this.channel)return p.destroy();
      this.peer=p;
      const fail=reason=>{
        if(this.peer!==p||this.closed||this.channel)return;
        this.dropPeer();
        if(reason==='unavailable-id'&&this.host&&!this.live)return this.end('房间号已被占用，请重新创建房间。');
        if(reason==='peer-unavailable'){
          if(!this.live&&++this.failures>=3)return this.end('没有找到房间，请核对房间码并确认双方已刷新到新版。');
          this.status('等待房主接入…');
        }else if(reason==='direct'){
          this.joinError='与房主的连接未建立，建议双方切换网络后再试。'+this.relay;
          this.status('连接未建立，正在重试 · '+this.relay);
        }else{
          this.joinError='无法连接联机服务，请检查网络后重试。';
          this.status('联机服务暂不可用'+fallback);
        }
        this.schedule(this.recovering?1100:1800);
      };
      this.signalTimer=setTimeout(()=>fail('timeout'),8500);
      p.on('open',()=>{
        if(this.peer!==p||this.closed||this.channel)return;
        clearTimeout(this.signalTimer);
        if(this.host){
          // Renew an idle host's short-lived ICE credentials before they expire.
          if(config.iceServers.length>1)this.refreshTimer=setTimeout(()=>{
            if(this.peer===p&&!this.channel){this.dropPeer();this.schedule(300)}
          },25*60*1000);
          return this.status(this.recovering?'房间已恢复，等待好友重新接入':'房间已上线，等待好友加入');
        }
        this.status('联机服务已连接，正在与房主建立连接…');
        this.joinError='与房主的连接超时，请双方切换网络后再试。'+this.relay;
        try{
          const conn=p.connect(this.room,{reliable:true,serialization:'json'});
          if(!conn)return fail('direct');
          this.watch(conn,p,fail);
        }catch{fail('direct')}
      });
      p.on('connection',conn=>{
        if(!this.host||this.closed||this.peer!==p)return conn.close();
        this.watch(conn,p,fail);
      });
      p.on('error',err=>fail(err.type));
      p.on('disconnected',()=>fail('disconnected'));
      p.on('close',()=>{
        if(this.peer!==p)return;
        if(this.channel)this.lost(this.channel);
        else fail('closed');
      });
    }catch{
      if(this.closed||version!==this.version||this.channel)return;
      this.dropPeer();this.status('无法启动联机服务'+fallback);this.schedule(3000);
    }
  }
  watch(conn,p,fail){
    const alive=()=>!this.closed&&this.peer===p;
    const lost=()=>{
      clearTimeout(timeout);
      if(!alive())return;
      if(this.channel===conn)this.lost(conn);
      else if(!this.host&&!this.channel)fail('direct');
    };
    const timeout=setTimeout(()=>{
      if(alive()&&this.channel!==conn){conn.close();lost()}
    },10500);
    conn.on('close',lost);conn.on('error',lost);
    conn.on('open',()=>{
      if(!alive())return conn.close();
      if(!this.host)this.post(conn,'join');
    });
    conn.on('data',msg=>{
      if(!alive())return;
      this.receive(msg,conn);
      if(this.channel===conn)clearTimeout(timeout);
    });
  }
  lost(channel){
    if(this.closed||this.channel!==channel)return;
    if(this.live)return this.recover();
    this.channel=this.partner=null;
    if(!this.host||!this.peer||this.peer.disconnected){this.dropPeer();this.schedule(500)}
    else this.status('等待好友重新加入');
    if(channel!==this.local)channel.close();
  }
  send(data){
    if(!this.live||this.closed)return false;
    if(this.pending.size>=512){this.end('未确认的数据过多，请重新加入房间。');return false}
    const seq=++this.sent;
    this.pending.set(seq,JSON.parse(JSON.stringify(data)));
    if(!this.recovering&&!this.post(this.channel,'data',this.partner,data,seq))this.recover();
    return true;
  }
  dropPeer(){
    ++this.version;clearTimeout(this.signalTimer);clearTimeout(this.refreshTimer);
    const p=this.peer;this.peer=null;p?.destroy();
  }
  end(reason){
    if(this.closed)return;
    this.close();this.onClose(reason);
  }
  close(){
    if(this.closed)return;
    if(this.partner)this.post(this.channel,'leave',this.partner);
    this.closed=true;
    clearInterval(this.heartbeat);clearTimeout(this.connectTimer);
    globalThis.removeEventListener?.('pagehide',this.hide);
    globalThis.removeEventListener?.('pageshow',this.wake);
    this.dropPeer();this.local?.close();this.channel=this.partner=null;
    this.pending.clear();
  }
}
