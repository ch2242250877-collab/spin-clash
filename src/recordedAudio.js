import {tracks,offsets} from './recordings.js';
const random=(a,b)=>a+Math.random()*(b-a);
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
function unpack(ctx){
  // Short, edited PCM clips can start on the user's very first gesture,
  // even on file:// URLs. No deferred fetching or codec dependency.
  const bin=atob(tracks),samples={};
  for(const [name,[start,n,rate]] of Object.entries(offsets)){
    const b=ctx.createBuffer(1,n,rate),f=b.getChannelData(0);
    for(let i=0,o=start*2;i<n;i++,o+=2)
      f[i]=(((bin.charCodeAt(o)+256*bin.charCodeAt(o+1))<<16)>>16)/32768;
    samples[name]=b;
  }
  return samples;
}
export class AudioEngine {
  constructor(){
    this.muted=false;this.ctx=null;this.tooth=-1;
    this.voices=[];this.prev={};this.lastHit=[-2,-2];this.shots=0;
  }
  unlock(){
    const Context=window.AudioContext||window.webkitAudioContext;
    if(!Context||this.disabled)return;
    if(!this.ctx){
      try{
        const c=this.ctx=new Context({latencyHint:'interactive'});
        this.mix=c.createGain();this.spinBus=c.createGain();
        this.spinBus.connect(this.mix);
        this.master=c.createGain();
        const limiter=c.createDynamicsCompressor();
        limiter.threshold.value=-8.7;limiter.knee.value=7;
        limiter.ratio.value=12;limiter.attack.value=.0018;limiter.release.value=.129;
        this.mix.connect(limiter);limiter.connect(this.master);
        this.master.gain.value=this.muted?0:.88;this.master.connect(c.destination);
        // Two subtle early reflections from opposite sides of the steel enclosure.
        if(c.createStereoPanner){
          for(const [delay,position,level] of [[.021,-.86,.087],[.038,.81,.061],[.064,-.34,.039]]){
            const d=c.createDelay(.1),p=c.createStereoPanner(),f=c.createBiquadFilter(),g=c.createGain();
            d.delayTime.value=delay;p.pan.value=position;g.gain.value=level;
            f.type='lowpass';f.frequency.value=5500;
            this.mix.connect(d);d.connect(f);f.connect(g);g.connect(p);p.connect(limiter);
          }
        }
        this.bank=unpack(c);
      }catch(e){
        console.error(e);this.disabled=true;this.ctx?.close().catch(()=>{});this.ctx=null;return;
      }
    }
    if(this.ctx.state!=='running')this.ctx.resume().catch(()=>{});
  }
  setMuted(value){
    this.muted=!!value;
    if(this.ctx)this.master.gain.setTargetAtTime(this.muted?0:.88,this.ctx.currentTime,.01);
    if(this.muted)this.stop();
  }
  choose(group,names){
    const choices=names.filter(n=>n!==this.prev[group]);
    return this.prev[group]=choices[Math.floor(Math.random()*choices.length)]||names[0];
  }
  sound(name,gain,rate=1,delay=0,pan=0,loop=false,bus=null){
    const c=this.ctx;
    if(!c||this.muted)return;
    const s=c.createBufferSource(),g=c.createGain();
    s.buffer=this.bank[name];s.loop=loop;s.playbackRate.value=rate;
    const at=c.currentTime+delay;
    g.gain.value=gain;s.connect(g);
    const dest=bus||(loop?this.spinBus:this.mix);
    const p=c.createStereoPanner?.();
    if(p){p.pan.value=clamp(pan,-1,1);g.connect(p);p.connect(dest)}
    else g.connect(dest);
    s.start(at);
    return {s,g,p};
  }
  click(){this.sound(this.choose('ui',['snap','lock','click4']),.25,random(1.06,1.19))}
  cock(){this.sound('load',.44,1.12,0,.16);this.sound('tap',.23,1.16,.19,.16)}
  pull(power){
    if(!this.ctx||this.muted)return;
    const p=clamp(power),i=Math.floor(p*22);
    if(i===this.tooth)return;
    const jump=Math.abs(i-this.tooth);
    const take=()=>this.choose('teeth',['click0','click1','click2','click3','click4']);
    this.sound(take(),.29+.075*p,random(.81,1.04)+.24*p,0,.14);
    if(jump>1&&this.tooth>=0)this.sound(take(),.18,.95,.014,.2);
    if(i===22&&this.tooth!==22)this.sound('lock',.39,.87,.006,.17);
    this.tooth=i;
  }
  release(power){
    this.tooth=-1;this.shots=0;
    const p=clamp(power);
    this.sound('rip',.54+p*.24,.84+.29*p,0,.18);
    this.sound('gear',.36+.19*p,1.21+.41*p,.018,.22);
    this.sound('air',.19+.11*p,1.49,.006,-.11);
    this.sound('snap',.42,.86,.063,.01);
  }
  land(arena=0){
    this.sound('drop',.52,.88,0,-.14);
    this.sound('catch1',.57,1.1,.045,.22);
    if(arena!==1)this.sound(arena===2?'platePing':'clank2',.36,.86,.013,-.15);
    else this.sound('thump',.16,1.25,.017);
  }
  vertical(e,pan,replay=false){
    const c=this.ctx;
    if(!c||this.muted||this.finishMix)return;
    const k=clamp(e.power)*(replay?.58:1),side=clamp(pan,-.82,.82);
    if(e.kind==='land'){
      this.sound('thump',.29*k,random(1.06,1.24),0,side);
      this.sound(e.arena===4?'clank2':'snap',.28*k,random(.88,1.11),.006,side);
      return;
    }
    if(e.kind==='rail'){
      this.sound('lock',.32*k,1.32,0,side);
      this.sound('platePing',.19*k,1.45,.033,side*.86);
      return;
    }
    const dive=e.kind==='dive',span=dive?.29:.40;
    const wind=this.sound(dive?'whip':'air',(dive?.48:.32)*k,dive?1.76:1.45,0,side);
    const t=c.currentTime;
    wind.s.playbackRate.setValueAtTime(wind.s.playbackRate.value,t);
    wind.s.playbackRate.exponentialRampToValueAtTime(dive?.84:2.48,t+span);
    if(wind.p)wind.p.pan.linearRampToValueAtTime(-side*.18,t+span);
    if(!dive)this.sound('tap',.15*k,1.32,.005,side);
  }
  update(r0,r1,speed,pa=-.24,pb=.24,scale=1,duel=null){
    if(!this.ctx||this.muted)return;
    const t=this.ctx.currentTime,move=clamp(speed/20);
    if(!this.voices.length){
      this.voices=['spin1','spin2','tread'].map((k,i)=>this.sound(k,0,.8,0,i===0?pa:i===1?pb:0,true));
    }
    const a=duel?.player,b=duel?.enemy;
    const rail=a?.rail||b?.rail;
    const lift=(Number(!!a?.flying)+Number(!!b?.flying))*.5;
    for(let i=0;i<3;i++){
      const {s,g,p}=this.voices[i];
      const rpm=clamp((i===0?r0:i===1?r1:(r0+r1)*.5)/10000);
      const track=i===2;
      const shift=track?(rail?1.57:.55+.56*move):.41+rpm*(i?.84:.82);
      const level=track?(rail?.255:(.018+move*.138)*(1-.95*lift)):(.078+move*.058)*(i?.87:1);
      s.playbackRate.setTargetAtTime(shift*(.6+.4*scale),t,.061);
      g.gain.setTargetAtTime(level*Math.sqrt(rpm)*(.7+.3*scale),t,.056);
      if(p)p.pan.setTargetAtTime(clamp(i===0?pa:i===1?pb:rail?(a?.rail?pa:pb):(pa+pb)*.5,-.79,.79),t,.071);
    }
  }
  duck(amount,hold){
    const t=this.ctx.currentTime,g=this.spinBus.gain;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(amount,t,.005);
    g.setTargetAtTime(1,t+hold,.079);
  }
  impact(evt,pan=0,replay=false){
    if(!this.ctx||this.muted)return;
    const wall=evt.kind==='wall',t=this.ctx.currentTime,slot=wall?1:0;
    if(!replay&&t-this.lastHit[slot]<(wall?.056:.035))return;
    this.lastHit[slot]=t;
    const p=clamp(evt.power),slide=clamp(evt.graze||0),charge=evt.boost;
    const side=clamp(pan,-.73,.73),k=replay?.66:1,spread=random(.24,.43)*(Math.random()>.5?1:-1);
    const strike=(name,amount,rate=1,after=0,panDiff=0)=>this.sound(name,amount,rate*k,after/k,side+panDiff);
    if(wall){
      const rubber=evt.arena===1,ice=evt.arena===2;
      strike(this.choose('rail',['catch1','catch2','drop']),.23+.41*p,random(.74,.99));
      if(!rubber)strike(this.choose('wall',ice?['platePing','clip']:['clank1','clank2','tap']),.17+.34*p,random(.7,1.02),.012,spread*.29);
      if(p>.5)strike(rubber?'thump':'plate',p*.22,random(.75,1.02),.003);
      return;
    }
    const hard=charge||replay||p>.68,glance=slide>.65&&!charge;
    this.duck(hard?.21:.55,hard?.135:.074);
    // Fast rim contact -> weight of the impact -> ringing metal -> scattered chips.
    const first=this.shots++===0;
    const edge=first&&!replay?'plate':this.choose('edge',glance?['shear','clip','cross','tap']:['plate','glint','cross','shear','clip']);
    this.prev.edge=edge;
    const energy=.34+.57*p;
    const extra={glint:1.46,tap:1.27,shear:.76,clip:1.08}[edge]||1;
    strike(edge,energy*extra,random(.87,1.11)-(charge?.09:0));
    strike(this.choose('tooth',['catch1','catch2','tap']),.23+p*.23,random(.91,1.22),.009,-spread*.56);
    if(hard){
      strike(this.choose('body',['hangar','slam']),(.19+.265*p)*(glance?.64:1),random(.82,1.08),.005,-.34*side);
      strike('thump',charge?.61:.48,charge?.87:1.11,.002,-.78*side);
      if(charge||replay)strike('alloy',replay?.4:.29,random(.87,.98),.021,spread*.25);
    }else{
      strike('thump',.075+.29*p,random(1.03,1.28),.006);
    }
    const bell=first?'glint':this.choose('bell',hard?['ring1','ring2','glint']:['clank1','clank2','platePing']);
    if(edge!==bell)strike(bell,bell==='glint'?.67:hard?.39:.23,random(.71,.99),.013,spread*.52);
    if(first&&!replay)strike('cross',.335,1.055,.008,-spread*.49);
    if(slide>.32||charge||replay){
      strike(this.choose('rub',['scrape1','scrape2','draw']),.095+slide*.195+(charge?.07:0),random(.91,1.3),.037,-spread);
    }
    if(p>.42||charge){
      strike(this.choose('chips',['sliver1','sliver2','sliver3']),.1+p*.14,random(1.03,1.37),random(.079,.123),spread*1.51);
      if(hard)strike('platePing',.185,random(.91,1.38),random(.154,.211),-spread*1.62);
    }
  }
  boost(side=0){
    this.sound('whip',.42,1.07,0,side);
    this.sound('dash',.33,1.51,0,side);
    this.sound('draw',.22,1.65,.013,side*.71);
  }
  counter(pan=0,launch=false){
    const c=this.ctx;
    if(!c||this.muted||this.finishMix)return;
    const side=clamp(pan,-.78,.78);
    if(!launch){
      // The pawl closes between the impact attack and its ringing tail.
      this.sound('click0',.26,1.16,.012,side);
      this.sound('lock',.21,2.04,.031,side*.76);
      this.sound('click3',.24,1.42,.084,side*.52);
      return;
    }
    // The taut cord snaps first. Both gusts peak before the earliest hit,
    // then recede toward the centre as the attacker closes the gap.
    const t=c.currentTime;
    this.sound('rip',.43,1.54,0,side);
    this.sound('thump',.23,1.64,.011,side*.31);
    const wind=this.sound('air',.35,2.5,0,side);
    const pass=this.sound('whip',.53,1.62,.021,side*.86);
    for(const {s,p,g} of [wind,pass]){
      s.playbackRate.setValueAtTime(s.playbackRate.value,t+.078);
      s.playbackRate.exponentialRampToValueAtTime(s.playbackRate.value*.66,t+.232);
      g.gain.setValueAtTime(g.gain.value,t+.148);
      g.gain.linearRampToValueAtTime(0,t+.326);
      if(p){
        p.pan.setValueAtTime(p.pan.value,t+.028);
        p.pan.linearRampToValueAtTime(-side*.47,t+.246);
      }
    }
  }
  skim(pan=0,amount=1){
    const c=this.ctx,k=clamp(amount);
    if(!c||this.muted||!k||this.finishMix)return;
    const t=c.currentTime;
    if(t-(this.lastSkim??-1)<.115)return;
    this.lastSkim=t;
    const side=clamp(pan,-.82,.82),sign=side<0?-1:1;
    const short=Math.random()<.68,rate=(short?1.39:2.72)*random(.94,1.1)*(1+.24*k);
    const span=.16-.042*k;
    const {s,p}=this.sound(short?'whip':'air',(.085+.24*k)*(short?1:.78),rate,0,side*.38);
    s.playbackRate.setValueAtTime(rate,t);
    s.playbackRate.exponentialRampToValueAtTime(rate*.69,t+span);
    if(p){
      p.pan.setValueAtTime(side*.38,t);
      p.pan.linearRampToValueAtTime(clamp(side+.3*sign,-1,1),t+span);
    }
  }
  endSpin(side=0,out=false){
    this.stop();
    this.sound(out?'knock':'spinout',.47,out?.84:1,0,side);
    if(out)this.sound('slam',.43,1.17,.077,side);
  }
  finishLayers(start,side,replay){
    const {bus,sources}=this.finishMix;
    return (delay,name,gain,rate,from=side,to=from,span=0,endRate=rate)=>{
      const pitch=replay?.90:1,at=start+delay;
      const {s,p}=this.sound(name,gain,rate*pitch,delay,from,false,bus);
      sources.push(s);
      if(span){
        s.playbackRate.setValueAtTime(rate*pitch,at);
        s.playbackRate.exponentialRampToValueAtTime(endRate*pitch,at+span);
        if(p){
          p.pan.setValueAtTime(from,at);
          p.pan.linearRampToValueAtTime(to,at+span);
        }
      }
    };
  }
  finisher(reason,pan=0,replay=false){
    if(reason!=='burst'&&reason!=='out')return;
    this.stop();
    const c=this.ctx;
    if(!c||this.muted)return;
    // The original blade impact has a separate route and rings out naturally.
    const start=c.currentTime,bus=c.createGain();
    const side=clamp(pan,-.68,.68),dir=side<0?-1:1;
    this.finishMix={bus,sources:[],reason,side,replay,blasted:false};
    bus.connect(this.mix);
    const layer=this.finishLayers(start,side,replay);
    if(reason==='burst'){
      bus.gain.setValueAtTime(1,start+2.21);
      bus.gain.linearRampToValueAtTime(0,start+2.47);
      layer(.015,'air',.24,.61,-side*.5,side,.68,.41);
      layer(.196,'thump',.49,.75,side*.26,0,.32,.41);
      layer(.178,'lock',.39,.72);
      layer(.204,'shear',.55,.77,side,-dir*.38,.39,.42);
      layer(.232,'alloy',.33,.59,side*.36);
      layer(.255,'scrape2',.29,.61,side,dir*.86,.72,.37);
      // Distinct trajectories for the broken teeth, weight ring and cap.
      layer(.321,'sliver1',.31,.79,side,-dir*.9,.44,.53);
      layer(.409,'sliver2',.32,.52,side,dir*.92,.67,.34);
      layer(.521,'whip',.25,.51,dir*.12,-dir*.95,.52,.35);
      layer(.773,'glint',.38,1.18,-dir*.52,-dir*.9,.52,.82);
      layer(.945,'air',.25,.65,-dir*.44,dir*.76,.66,1.21);
      // Weighty pieces land first. Stagger the small ricochets so each
      // is audible in the gap left by the previous transient.
      layer(1.462,'drop',.46,.82,dir*.26);
      layer(1.475,'clank2',.48,.83,dir*.26);
      layer(1.563,'sliver3',.39,1.06,-dir*.72);
      layer(1.654,'sliver2',.34,1.14,dir*.82);
      layer(1.763,'catch2',.38,1.21,dir*.38);
      layer(1.847,'sliver1',.28,1.31,-dir*.35);
      layer(2.073,'platePing',.15,1.36,dir*.68);
    }else{
      // Only the flyby is timed from contact. The renderer calls outBlast
      // when the entire spinning rim has actually cleared the frame.
      layer(.008,'air',.42,1.17,-dir*.23,dir*.88,.37,2.1);
      layer(.061,'dash',.18,1.47,side,dir*.94,.33,1.96);
      layer(.143,'whip',.36,1.08,side*.6,dir,.25,1.76);
    }
  }
  outBlast(pan,replay){
    const mix=this.finishMix;
    if(!mix||mix.reason!=='out'||mix.blasted||this.muted)return;
    mix.blasted=true;
    const start=this.ctx.currentTime,side=clamp(pan??mix.side,-.92,.92);
    const dir=side<0?-1:1,layer=this.finishLayers(start,side,replay??mix.replay);
    mix.bus.gain.setValueAtTime(1,start+.77);
    mix.bus.gain.linearRampToValueAtTime(0,start+1.07);
    // Anchor the bass near centre. Sharp rim cracks and fragments fan back
    // in from the exit edge as the camera recoils.
    layer(0,'thump',.81,.83,side*.13,0,.28,.53);
    layer(.003,'plate',.53,.91,side*.77);
    layer(.007,'slam',.66,.78,side*.41,side*.22,.48,.57);
    layer(.014,'hangar',.44,.71,side*.21);
    layer(.022,'shear',.38,1.16,side,side*.46,.36,.86);
    layer(.042,'air',.42,1.46,dir*.83,-dir*.38,.53,.63);
    layer(.055,'glint',.49,1.59,dir*.73);
    layer(.093,'sliver2',.26,1.26,dir*.85,-dir*.51,.36,.88);
    layer(.183,'platePing',.26,1.22,dir*.49);
    layer(.317,'sliver1',.17,1.52,-dir*.53);
  }
  cancelFinisher(){
    if(!this.finishMix)return;
    const {bus,sources}=this.finishMix,t=this.ctx.currentTime;
    this.finishMix=null;
    if(bus.gain.cancelAndHoldAtTime)bus.gain.cancelAndHoldAtTime(t);
    else bus.gain.cancelScheduledValues(t);
    bus.gain.setTargetAtTime(0,t,.004);
    for(const s of sources)s.stop(t+.024);
  }
  stop(){
    this.cancelFinisher();
    this.tooth=-1;
    if(!this.ctx)return;
    const t=this.ctx.currentTime;
    for(const {s,g} of this.voices){
      g.gain.setTargetAtTime(0,t,.02);s.stop(t+.13);
    }
    this.voices.length=0;
  }
  reward(){
    this.sound('load',.24,1.23);this.sound('glint',.46,1.15,.157);this.sound('lock',.21,.91,.13);
  }
  result(won){
    this.stop();
    this.sound('air',.22,1.17);
    if(won){
      this.sound('rasp',.24,1.26,.009,-.18);
      this.sound('glint',.58,1.06,.32,.08);
      this.sound('knock',.22,.95,.06);
    }else{
      this.sound('thump',.39,.67,.12);
      this.sound('clank1',.27,.49,.173);
    }
  }
}
