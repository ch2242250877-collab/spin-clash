// Pages serves only the public URL. Static files must never contain TURN secrets.
const fallback=[{urls:['stun:stun.l.google.com:19302','stun:stun.cloudflare.com:3478']}];
async function json(url,signal){
  const res=await fetch(url,{signal,credentials:'omit',cache:'no-store',redirect:'error'});
  if(!res.ok)throw Error('HTTP '+res.status);
  return res.json();
}
export async function iceConfig(){
  const direct={config:{iceServers:fallback},relay:'未配置中继'};
  if(globalThis.location?.protocol==='file:')return direct;
  const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),3600);
  try{
    const {endpoint}=await json('./relay.json',abort.signal);
    if(!endpoint)return direct;
    const url=new URL(endpoint);
    if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)throw Error('endpoint');
    const {iceServers}=await json(url.href,abort.signal);
    const turn=[];
    for(const server of iceServers){
      if(typeof server?.username!=='string'||!server.username||typeof server.credential!=='string'||!server.credential)continue;
      const urls=[server.urls].flat().filter(u=>typeof u==='string'&&/^turns?:[\w.\-\[\]:]+(\?transport=(udp|tcp))?$/i.test(u)&&!/:53(\?|$)/.test(u));
      if(urls.length)turn.push({urls,username:server.username,credential:server.credential});
    }
    if(!turn.length)throw Error('empty');
    const config={iceServers:[...fallback,...turn]};
    if(typeof RTCPeerConnection!=='undefined'){
      const probe=new RTCPeerConnection(config);
      probe.close();
    }
    return {config,relay:'已获取中继凭证'};
  }catch{
    return {...direct,relay:'中继配置不可用，仅尝试直连'};
  }finally{clearTimeout(timer)}
}
export async function routeOf(pc){
  try{
    const stats=await pc.getStats();
    const rows=[...stats.values()];
    const transport=rows.find(r=>r.type==='transport'&&r.selectedCandidatePairId);
    const pair=stats.get(transport?.selectedCandidatePairId)||rows.find(r=>r.type==='candidate-pair'&&r.nominated&&r.state==='succeeded');
    if(pair){
      const kinds=[pair.localCandidateId,pair.remoteCandidateId].map(id=>stats.get(id)?.candidateType);
      if(kinds.includes('relay'))return '中继';
      if(kinds.every(Boolean))return '直连';
    }
  }catch{/* Some browsers do not expose candidate pairs. */}
  return '联机';
}
export async function makePeer(id,config){
  const {Peer,default:pkg}=await import('peerjs');
  const Client=Peer??pkg.Peer;
  return new Client(id,{secure:true,debug:0,config});
}

// A successful registration verifies signaling only. Never report it as a
// successful connection to another device.
export async function checkNetwork(signal){
  if(globalThis.navigator?.onLine===false)return '设备已离线，请检查网络。';
  if(typeof RTCPeerConnection==='undefined')return '当前浏览器不支持 WebRTC，请换用新版浏览器。';
  const {config,relay}=await iceConfig();
  if(signal.aborted)return;
  let peer,timer;
  try{
    const id=Array.from(crypto.getRandomValues(new Uint32Array(3)),n=>n.toString(16)).join('-');
    peer=await makePeer('jixuan-check-'+id,config);
    if(signal.aborted)return;
    const ok=await new Promise(resolve=>{
      timer=setTimeout(()=>resolve(false),8500);
      signal.addEventListener('abort',()=>resolve(false),{once:true});
      peer.on('open',()=>resolve(true));
      for(const name of ['error','close','disconnected'])peer.on(name,()=>resolve(false));
    });
    return (ok?'联机服务正常，需好友加入后才能确认对战连接。':'联机服务连接失败，请切换网络后重试。')+relay;
  }catch{return '联机服务启动失败，请检查浏览器和网络。'}
  finally{clearTimeout(timer);peer?.destroy()}
}
