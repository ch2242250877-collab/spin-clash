const clips=['LOBBY_AUDIO_MP3','FIGHT_AUDIO_MP3'];
const clamp=x=>Math.min(1,Math.max(0,x));
function bytes(b64){
  const str=atob(b64),out=new Uint8Array(str.length);
  for(let i=0;i<str.length;i++)out[i]=str.charCodeAt(i);
  return out.buffer;
}
export class Score{
 constructor(audio){
   this.audio=audio;this.tracks=[null,null];this.sources=[null,null];
   this.index=0;this.loudness=.72;this.volume=.72;this.on=true;
   try{
     this.on=localStorage.getItem('sc-music')!=='off';
     const amount=localStorage.getItem('sc-music-vol');
     if(amount!==null&&Number.isFinite(+amount))this.volume=clamp(+amount);
   }catch{}
 }
 unlock(){
   this.audio.unlock();
   if(this.ctx||!this.audio.ctx)return;
   const c=this.ctx=this.audio.ctx;
   this.level=c.createGain();this.duck=c.createGain();this.duck.connect(this.level);
   this.level.gain.value=0;
   this.level.connect(this.audio.mix);
   this.volumeChange();
   this.loaded=Promise.all(clips.map(async(s,i)=>{
     try{
       this.tracks[i]=await c.decodeAudioData(bytes(s));
       if(i===this.index)this.switchTo(i);
     }catch(e){console.warn('本机无法解码配乐',i,e.message)}
   }));
 }
 switchTo(i,level){
   const c=this.ctx;
   if(level!=null)this.loudness=level;
   this.index=i;
   if(!c)return;
   this.volumeChange();
   if(!this.tracks[i]||this.sources[i])return;
   const now=c.currentTime;
   const old=this.sources[1-i];
   if(old){
     old.fade.gain.cancelScheduledValues(now);
     old.fade.gain.setTargetAtTime(0,now,.076);
     old.source.stop(now+.52);this.sources[1-i]=null;
   }
   const source=c.createBufferSource(),fade=c.createGain();
   source.buffer=this.tracks[i];source.loop=true;source.loopEnd=source.buffer.duration;
   fade.gain.value=0;source.connect(fade);fade.connect(this.duck);
   fade.gain.setTargetAtTime(1,now,i?.032:.107);
   source.start(now);
   this.sources[i]={source,fade};
 }
 volumeChange(){
   if(!this.ctx)return;
   const now=this.ctx.currentTime;
   const g=this.level.gain;
   g.cancelScheduledValues(now);
   const v=this.on&&!document.hidden?this.volume*this.loudness:0;
   g.setTargetAtTime(v,now,v?.085:.024);
 }
 edit(enabled,volume=this.volume){
   this.on=enabled;this.volume=clamp(volume);
   try{localStorage.setItem('sc-music',this.on?'on':'off');localStorage.setItem('sc-music-vol',this.volume)}catch{}
   this.volumeChange();
 }
 hit(finisher=false,energy=0){
   if(!this.ctx)return;
   const g=this.duck.gain,t=this.ctx.currentTime;
   g.cancelScheduledValues(t);
   g.setTargetAtTime(finisher?.17:.69-.31*clamp(energy/38),t,.012);
   g.setTargetAtTime(1,t+(finisher?1.28:.128),finisher?.49:.133);
 }
 clear(){
   if(this.ctx){
     const g=this.duck.gain,t=this.ctx.currentTime;
     g.cancelScheduledValues(t);
     g.setTargetAtTime(1,t,.124);
   }
 }
}
