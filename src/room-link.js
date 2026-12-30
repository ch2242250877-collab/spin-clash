// One guest per room. Both transports use the same ordered handshake:
// join -> offer -> accept -> ready. The host queues ready before any game
// packet, so each side can publish its loadout directly from onOpen().
const protocol='jixuan-room-v1-';
const noop=()=>{};
function nonce(){
  return Array.from(crypto.getRandomValues(new Uint32Array(3)),x=>x.toString(16).padStart(8,'0')).join('');
}
export class RoomLink{
  constructor({host,code,onOpen=noop,onData=noop,onStatus=noop,onPing=noop,onClose=noop}){
    this.rtts=[];this.onPing=onPing;this.host=!!host;this.room=protocol+code;
    this.onOpen=onOpen;this.onData=onData;this.onStatus=onStatus;this.onClose=onClose;
    this.id=nonce();this.started=Date.now();this.last=this.started;
    this.closed=false;this.live=false;this.peer=null;this.local=null;this.partner=null;
    this.failures=0;
    this.hide=()=>this.close();
    globalThis.addEventListener?.('pagehide',this.hide);
    try{
      this.local=new BroadcastChannel(this.room);
      this.local.onmessage=e=>this.receive(e.data,this.local);
    }catch{/* A cross-device WebRTC connection can still work. */}
    if(this.local&&!host)this.post(this.local,'join');
    this.heartbeat=setInterval(()=>this.tick(),1000);
    // Give local discovery a head start even when the network is offline.
    this.connectTimer=setTimeout(()=>this.connect(),this.local?(host?220:540):0);
  }
  status(s){
    if(!this.closed&&!this.partner&&s!==this.message){this.message=s;this.onStatus(s);}
  }
  post(channel,op,to,data){
    if(!channel)return false;
    const packet={op,from:this.id,to,data};
    try{
      if(channel===this.local)channel.postMessage(packet);
      else if(channel.open)channel.send(packet);
      else return false;
      return true;
    }catch{return false;}
  }
  receive(packet,channel){
    if(this.closed||!channel||!packet||typeof packet!=='object')return;
    const {op,from,to,data}=packet;
    if(typeof from!=='string'||!/^[a-f0-9]{24}$/.test(from)||from===this.id)return;
    if(to!==this.id&&!(op==='join'&&!to))return;
    const same=this.partner===from&&channel===this.channel;
    if(this.host&&op==='join'){
      if(this.partner&&!same){
        if(this.partner!==from)this.post(channel,'busy',from);
        return;
      }
      if(!this.partner)this.reserve(channel,from);
      if(!this.live)this.post(channel,'offer',from);
      return;
    }
    if(!this.host&&!this.partner){
      if(op==='busy')return this.end('房间已满，请换一个房间号');
      if(op!=='offer')return;
      this.reserve(channel,from);
      this.post(channel,'accept',from);
      return;
    }
    if(!same)return;
    this.last=Date.now();
    if(op==='leave')return this.end('对方已离开房间');
    if(!this.live){
      if(this.host?op!=='accept':op!=='ready')return;
      if(this.host&&!this.post(channel,'ready',from))return this.lost(channel);
      this.live=true;
      if(channel===this.local)this.dropPeer();
      this.onOpen(channel===this.local?'local':'online');
      this.probe=performance.now();this.post(channel,'pulse',from,this.probe);
    }else if(op==='pulse'&&Number.isFinite(data)){
      this.post(channel,'echo',from,data);
    }else if(op==='echo'&&data===this.probe&&Number.isFinite(data)){
      this.rtts.push(Math.round(performance.now()-data));
      if(this.rtts.length>3)this.rtts.shift();
      this.onPing([...this.rtts].sort((a,b)=>a-b)[this.rtts.length>>1]);
    }else if(op==='data'&&data&&typeof data==='object'&&!Array.isArray(data)){
      this.onData(data);
    }
  }
  reserve(channel,from){
    this.channel=channel;this.partner=from;this.last=Date.now();
  }
  tick(){
    if(this.closed)return;
    const now=Date.now();
    if(this.live){
      if(now-this.last>18000)return this.end('连接超时，对方可能已掉线');
      if(!this.post(this.channel,'pulse',this.partner,this.probe=performance.now()))this.end('与对方的连接已中断');
    }else if(this.partner){
      if(now-this.last>7000)this.lost(this.channel);
    }else if(!this.host){
      if(now-this.started>24000)return this.end('加入超时，请确认房间号和双方网络后重试');
      if(this.local)this.post(this.local,'join');
    }
  }
  async connect(){
    if(this.closed||this.partner||this.peer)return;
    const fallback=this.local?'，仍可在本机另一标签页对战':'，请检查网络';
    if(globalThis.navigator?.onLine===false||typeof RTCPeerConnection==='undefined'){
      this.status('跨设备连接不可用'+fallback);
      this.connectTimer=setTimeout(()=>this.connect(),8000);
      return;
    }
    this.status(this.host?'正在连接联机服务…':'正在寻找房主…');
    try{
      // PeerJS is bundled with the game. It is only initialized when a room
      // needs cross-device discovery, never during single-player battles.
      const {Peer,default:pkg}=await import('peerjs');
      if(this.closed||this.partner)return;
      const Client=Peer??pkg.Peer;
      const p=this.peer=new Client(this.host?this.room:protocol+'guest-'+this.id,{secure:true,debug:0});
      const fail=(reason)=>{
        if(this.peer!==p||this.closed||this.live)return;
        if(this.partner)return;
        this.dropPeer();
        if(reason==='unavailable-id'&&this.host)return this.end('房间号已被占用，请重新创建房间');
        if(reason==='peer-unavailable'){
          if(++this.failures>2)return this.end('没有找到房间，请确认房间号及房主是否在线');
          this.status('等待房主接入…');
          this.connectTimer=setTimeout(()=>this.connect(),1500);
        }else{
          this.status('联机服务暂不可用'+fallback);
          this.connectTimer=setTimeout(()=>this.connect(),9000);
        }
      };
      this.signalTimer=setTimeout(()=>fail('timeout'),10500);
      p.on('open',()=>{
        if(this.peer!==p||this.closed||this.partner)return;
        clearTimeout(this.signalTimer);
        if(this.host)return this.status('房间已上线，等待好友加入');
        this.status('正在与房主建立直连…');
        try{
          const conn=p.connect(this.room,{reliable:true,serialization:'json'});
          if(!conn)return fail('network');
          this.watch(conn,p);
        }catch{fail('network');}
      });
      p.on('connection',conn=>{
        if(!this.host||this.closed||this.peer!==p)return conn.close();
        this.watch(conn,p);
      });
      p.on('error',err=>fail(err.type));
      p.on('disconnected',()=>fail('disconnected'));
      p.on('close',()=>{
        if(this.peer!==p)return;
        if(this.live)this.end('联机连接已关闭');
        else fail('closed');
      });
    }catch{
      this.dropPeer();
      this.status('无法启动联机服务'+fallback);
      this.connectTimer=setTimeout(()=>this.connect(),9000);
    }
  }
  watch(conn,p){
    const alive=()=>!this.closed&&this.peer===p;
    const timeout=setTimeout(()=>{if(alive()&&this.channel!==conn)conn.close();},14500);
    const lost=()=>{
      clearTimeout(timeout);
      if(alive()&&this.channel===conn)this.lost(conn);
    };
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
    if(this.live||!this.host)return this.end('与对方的连接已中断');
    // A guest may close its tab during handshaking. Release that seat.
    this.channel=this.partner=null;
    if(channel!==this.local)channel.close();
    if(!this.peer||this.peer.disconnected){this.dropPeer();this.connect();}
    else this.status('等待好友重新加入');
  }
  send(data){
    if(!this.live||this.closed)return false;
    if(this.post(this.channel,'data',this.partner,data))return true;
    this.end('消息发送失败，连接已断开');return false;
  }
  dropPeer(){
    clearTimeout(this.signalTimer);
    const p=this.peer;this.peer=null;
    p?.destroy();
  }
  end(reason){
    if(this.closed)return;
    this.close();
    this.onClose(reason);
  }
  close(){
    if(this.closed)return;
    this.closed=true;
    if(this.partner)this.post(this.channel,'leave',this.partner);
    clearInterval(this.heartbeat);clearTimeout(this.connectTimer);
    globalThis.removeEventListener?.('pagehide',this.hide);
    this.dropPeer();this.local?.close();this.channel=this.partner=null;
  }
}
