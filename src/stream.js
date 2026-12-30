// Authoritative snapshots are decoded once, including for replay and effects.
// Swap seats, never world coordinates. Keep the original format for older peers.
const fields='x z vx vz rpm tilt dir lean shock boostTime phase hp out broken counterWindow counterTime counterUsed counterManual reserve alt vy rail rising diving flying ramp onSpring liftT'.split(' ');
const nums=(p,keys)=>Object.fromEntries(keys.filter(k=>Number.isFinite(p?.[k])&&Math.abs(p[k])<1e7).map(k=>[k,p[k]]));
const fp='x y z vx vy vz g t clearT outer roof radius gap'.split(' ');
function invertFlight(f){
 if(!f)return null;
 const clean=nums(f,fp);
 if(fp.some(k=>k!=='gap'&&clean[k]===undefined)||!(clean.clearT>0))throw Error('flight');
 return {...clean,victim:1-f.victim};
}
const padFields='t amp first last room decay u target v y'.split(' ');
const extra='skid eccentric railTime airLock skyEntry orbit ascentY ascentR entryV entryRadial railV exitT pitch diveUntil lastSky'.split(' ');
function pack(a,precise){
 const data=fields.map(k=>!precise&&typeof a[k]==='number'?Math.round(a[k]*10000)/10000:a[k]);
 data.push(a.padMotion?nums(a.padMotion,precise?padFields:padFields.slice(0,4)):null);
 return data;
}
function unpack(data,more){
 if(!Array.isArray(data)||data.length!==fields.length+1)throw Error('body');
 const a={};
 for(let i=0;i<fields.length;i++){
   const v=data[i];
   if(typeof v!=='boolean'&&!(Number.isFinite(v)&&Math.abs(v)<1e7))throw Error('value');
   a[fields[i]]=v;
 }
 const p=data.at(-1);
 if(p&&!(Number.isInteger(p.first)&&Number.isInteger(p.last)&&p.first>=-12&&p.last<=24&&p.last>=p.first&&p.last-p.first<=12&&Number.isFinite(p.t)&&p.amp>=0&&p.amp<=5))throw Error('pad');
 a.padMotion=p?nums(p,more?padFields:padFields.slice(0,4)):null;
 if(more){
   if(!Array.isArray(more)||more.length!==extra.length||more.some(x=>!Number.isFinite(x)||Math.abs(x)>1e6))throw Error('body state');
   for(let i=0;i<extra.length;i++)a[extra[i]]=more[i];
   if(p&&(padFields.some(k=>!Number.isFinite(a.padMotion[k]))||p.decay<0||p.room<0||p.room>10))throw Error('spring state');
   if(a.rising&&!a.padMotion||a.rpm<0||a.rpm>50000||a.hp<0||a.hp>100||Math.abs(a.x)>100||Math.abs(a.z)>100)throw Error('physics limits');
 }
 return a;
}
export function packet(d,ack){
 const precise=ack!==undefined;
 const m={kind:'sync',t:d.t,a:pack(d.player,precise),b:pack(d.enemy,precise),cool:d.remoteCooldown,
   launch:d.launch,events:d.events.slice(),air:d.airEvents.slice(),result:d.result};
 if(precise)m.state={ack,tick:d._ticks,seed:d._seed,clash:d._lastClash,release:d._releaseAt,
   cd:d.cooldown,a:extra.map(k=>d.player[k]),b:extra.map(k=>d.enemy[k])};
 return m;
}
function flipEvent(e){
 if(!e||typeof e!=='object'||!Number.isFinite(e.x)||!Number.isFinite(e.z))throw Error('event');
 const o={};
 for(const k of Object.keys(e)){
   if(!/^[A-Za-z][A-Za-z0-9]{0,25}$/.test(k)||k==='constructor')continue;
   const v=e[k];
   if(typeof v==='boolean'||(Number.isFinite(v)&&Math.abs(v)<1e7)||typeof v==='string'&&/^[a-zA-Z0-9-]{1,32}$/.test(v))o[k]=v;
 }
 for(const k of ['victim','ejection','actor','counter','armed','diver','attacker'])if(o[k]===0||o[k]===1)o[k]=1-o[k];
 for(const k of ['dmg','chance'])if(k+'0' in o||k+'1' in o)[o[k+'0'],o[k+'1']]=[o[k+'1'],o[k+'0']];
 if(e.flight)o.flight=invertFlight(e.flight);
 if(o.kind==='escape'&&!o.flight)throw Error('flight');
 return o;
}
export class Receiver{
 constructor(){this.queue=[];this.at=0;this.last=-1;this.prev=null}
 accept(m){
   if(!Number.isFinite(m.t)||m.t<=this.last||m.t>31||!(m.cool>=0&&m.cool<=4)||!Array.isArray(m.events)||!Array.isArray(m.air)||m.events.length+m.air.length>80)return;
   const launch=invertFlight(m.launch);
   const result=m.result?{winner:({player:'enemy',enemy:'player',draw:'draw'})[m.result.winner],reason:m.result.reason}:null;
   if(result&&(!['player','enemy','draw'].includes(result.winner)||!['stop','time','out','burst'].includes(result.reason)))throw Error('result');
   const state=m.state;
   if(state&&(!Number.isSafeInteger(state.tick)||Math.abs(state.tick/180-m.t)>1e-6||
     !Number.isSafeInteger(state.ack)||state.ack<0||!Number.isInteger(state.seed)||state.seed<0||state.seed>4294967295||
     ![state.clash,state.release,state.cd].every(n=>Number.isFinite(n)&&n>=0&&n<=32)||!state.a||!state.b))throw Error('checkpoint');
   const a=unpack(m.b,state?.b),b=unpack(m.a,state?.a);
   a.eject=launch?.victim===0?launch:null;b.eject=launch?.victim===1?launch:null;
   this.queue.push({a,b,launch,state,t:m.t,cool:+m.cool,result,events:m.events.map(flipEvent),air:m.air.map(flipEvent)});
   this.last=m.t;
   if(this.queue.length>1600)throw Error('buffer');
 }
 apply(d,dt){
   const q=this.queue;if(!q.length)return;
   if(!this.prev){this.prev={t:0,a:{...d.player},b:{...d.enemy}}}
   this.at=Math.min(this.last,Math.max(this.last-.11,this.at+dt));
   while(q.length&&q[0].t<=this.at+1e-6){
     const s=this.prev=q.shift();
     Object.assign(d.player,s.a);Object.assign(d.enemy,s.b);
     d.cooldown=s.cool;d.t=s.t;d.result=s.result;d.launch=s.launch;
     d.events.push(...s.events);d.airEvents.push(...s.air);d.onTick?.(d);
     if(d.result)return;
   }
   if(q.length){
     const f=this.prev,n=q[0],k=(this.at-f.t)/(n.t-f.t);
     for(const [p,id] of [[d.player,'a'],[d.enemy,'b']]){
       for(const key of ['x','z','alt','tilt','rpm'])p[key]=f[id][key]+k*(n[id][key]-f[id][key]);
     }
     d.t=this.at;
   }
 }
}
