import {SpringDeck} from './skyspring.js';
import {LiftCue} from './aircue.js';
import * as T from 'three';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {makeTop,prepareDamage} from './tops.js';
import {FinishShot} from './finish.js';
import {lightRig,lights,buildArena,height,shadow} from './arena.js';
import {Effects} from './fx.js';
import {SkyCam} from './airshot.js';
import {Velocity} from './velocity.js';

const $=id=>document.getElementById(id);
const mix=(a,b,t)=>a+(b-a)*t,clamp=t=>Math.max(0,Math.min(1,t)),smooth=x=>clamp(x)**2*(3-2*clamp(x));
const DEG=Math.PI/180;
const px=new T.Vector3();
const shadowNormal=new T.Vector3(0,0,1);
const mobileViewport=()=>Math.min(innerWidth,innerHeight)<=600||matchMedia('(pointer: coarse)').matches;
const quality=[1,.86,.74,.65];
import {Delivery} from './delivery.js';

// Isolate the collection camera from the live workshop's exploded layers.
// Sharing the renderer keeps environment maps and model buffers on one GPU.
function portraitStudio(renderer,env){
  const w=400,h=300,scene=new T.Scene(),rig=new T.Group();
  lights(scene,env,true);
  scene.add(rig);rig.rotation.set(.67,0,-.19,'ZXY');
  const cam=new T.PerspectiveCamera(17.3,w/h,.1,30);
  cam.position.z=6;
  const gl=renderer.getContext(),hdr=renderer.extensions.has('EXT_color_buffer_float');
  // A phone can support HDR targets without supporting 4x MSAA on them.
  const rates=gl.getInternalformatParameter(gl.RENDERBUFFER,hdr?gl.RGBA16F:gl.RGBA8,gl.SAMPLES);
  const samples=rates?.find(n=>n<=4)||0;
  const source=new T.WebGLRenderTarget(w,h,{type:hdr?T.HalfFloatType:T.UnsignedByteType,samples});
  const output=new T.WebGLRenderTarget(w,h,{depthBuffer:false}),pass=new OutputPass();
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d'),frame=ctx.createImageData(w,h),pixels=new Uint8Array(w*h*4);
  const stride=w*4;
  return model=>{
    const previous=renderer.getRenderTarget();
    rig.add(model);model.position.y=-.72;model.rotation.y=-.28;
    try{
      renderer.setRenderTarget(source);renderer.clear();renderer.render(scene,cam);
      // Offscreen render targets are linear, so apply the main ACES transform.
      pass.render(renderer,output,source);
      renderer.readRenderTargetPixels(output,0,0,w,h,pixels);
    }finally{
      rig.remove(model);renderer.setRenderTarget(previous);
    }
    for(let y=0;y<h;y++)frame.data.set(pixels.subarray(y*stride,(y+1)*stride),(h-1-y)*stride);
    ctx.putImageData(frame,0,0);
    return canvas.toDataURL('image/webp',.95);
  };
}
export class Display {
  constructor(){
    this.mobile=mobileViewport();
    this.reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
    // Use the mobile pixel budget on detail, avoiding a second multisampled
    // depth and color buffer for the entire screen. DOM text stays native.
    const renderer=this.renderer=new T.WebGLRenderer({canvas:$('world'),alpha:true,antialias:!this.mobile,powerPreference:'high-performance'});
    renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;
    renderer.autoClear=false;renderer.setClearColor(0x000000,0);
    const env=lightRig(renderer);
    this.arenaScene=new T.Scene();this.heroScene=new T.Scene();
    lights(this.arenaScene,env);lights(this.heroScene,env,true);
    this.arena=buildArena(this.arenaScene,this.mobile);this.spring=new SpringDeck(this.arenaScene);
    this.sky=new SkyCam(this);this.liftCue=new LiftCue(this.arenaScene);
    this.cam=new T.PerspectiveCamera(40,1,.15,140);
    this.heroCam=new T.PerspectiveCamera(28,1,.1,30);
    this.heroCam.position.z=6;
    this.pivot=new T.Group();this.heroScene.add(this.pivot);
    this.hands=new Delivery(this);
    this.cast=shadow();this.arenaScene.add(this.cast);
    this.fighters=[0,1].map(i=>{
      const rig=new T.Group(),floorShadow=shadow();this.arenaScene.add(rig,floorShadow);
      return {rig,floorShadow,spin:i?3:0};
    });
    this.speedFx=new Velocity();this.fx=new Effects($('vfx'),this.cam);
    this.thumbs=[];this.rooms=[];this.portraits=new Map();
    this.scale=1;this.level=0;this.fastWindows=0;
    this.t=0;this.turn=0;this.dragY=0;this.swipe=0;this.focus=0;
    this.bobX=0;this.bobY=0;this.mx=0;this.my=0;
    this.type=0;this.arenaIndex=0;
    this.frameHero(0);
    this.resize();
  }
  resize(){
    let w=this.w=innerWidth,h=this.h=innerHeight;
    const mobile=mobileViewport();
    if(mobile!==this.mobile){
      this.level=0;this.scale=1;this.statsStage=null;
      this.mobile=mobile;
    }
    this.portrait=w/h<=.90;
    this.cam.aspect=this.heroCam.aspect=w/h;
    this.cam.updateProjectionMatrix();this.heroCam.updateProjectionMatrix();
    const budget=this.mobile?1150000:2700000;
    const ratio=Math.min(devicePixelRatio,this.mobile?1.4:1.66,Math.sqrt(budget/(w*h)))*this.scale;
    this.renderer.setDrawingBufferSize(w,h,ratio);
    this.fx.resize(w,h,this.mobile,this.scale);
  }
  measureFrame(delta,stage){
    // Measure foreground frame intervals, never the simulation timestep. Do
    // not punish loading, tab switches, single hitches or cinematic pauses.
    const fighting=stage==='fight'||stage==='flight';
    if(stage!==this.statsStage||this.shot||this.sky.frozen){
      this.longFrames=0;
      this.statsStage=stage;
      this.samples=this.elapsed=this.slow=this.fastWindows=0;
      if(this.mobile){
        const scale=fighting?quality[this.level]:1;
        if(this.scale!==scale){this.scale=scale;this.resize()}
      }
      return;
    }
    if(!(delta>0)||this.t<=.35||(this.mobile&&stage!=='fight'))return;
    // Ignore an isolated hitch but adapt if the device cannot draw even
    // five frames per second. A slow device must not get stuck at full scale.
    this.longFrames=delta>.2?(this.longFrames||0)+1:0;
    if(this.longFrames){
      if(this.longFrames===3&&fighting&&this.scale>.65){
        if(this.mobile)this.level=quality.length-1;
        this.scale=.65;this.resize();
      }
      return;
    }
    this.elapsed+=this.mobile?Math.min(delta,.09):delta;
    this.samples++;
    if(delta>.035)this.slow++;
    if(this.mobile?this.elapsed<.65||this.samples<8:this.samples<33)return;
    const mean=this.elapsed/this.samples,slow=this.slow/this.samples;
    this.samples=this.elapsed=this.slow=0;
    if(!this.mobile){
      if(mean>.039&&this.w*this.h>=700000&&this.scale>.67){
        this.scale=Math.max(.65,this.scale*.82);this.resize();
      }
      return;
    }
    // On a stable 30 Hz display allow one reduction, then require actual
    // missed frames. Recover much more slowly to avoid resolution cycling.
    this.fastWindows=mean<.0185&&slow<.04?this.fastWindows+1:0;
    if(mean>.027&&(!this.level||slow>.18)&&this.level<quality.length-1)this.level++;
    else if(this.fastWindows>=6&&this.level>0)this.level--;
    else return;
    this.fastWindows=0;
    this.scale=quality[this.level];this.resize();
  }
  frameHero(type,bit=type,skin=0,weight=0,mods={}){
    this.mods=mods;
    this.type=type;
    this.pivot.clear();
    this.bit=bit;this.skin=skin;this.weight=weight;
    this.fx.setTeam(skin>=5?3:skin?3+skin:type,mods.colors?.[3]||([null,null,null,null,null,'#35e6ff','#ff8633','#ffbb55','#ff339f','#42dfff','#35ffd5'][skin]));
    this.hero=makeTop(type,false,bit,skin,weight,mods);
    this.pivot.add(this.hero);
    this.hero.position.y=-.75;
    if(!this.pinned)this.turn=-.34;
    this.swipe=0;if(!this.pinned)this.dragY=0;
    this.arena.glows[0].color.set(this.fx.trail||[0xff2906,0xb94aff,0x14ffb2,0x00ccff,0xff9c0b,0x72eeff,0xff259f,0xff3506][this.fx.team]);
  }
  portraitOf(build,enemy=false){
    if(build.human)enemy=false;
    const {type,bit=type,skin=0,weight=0,core=0,plate=0,colors=[]}=build;
    const key=[+enemy,type,bit,skin,weight,core,plate,...colors].join('/');
    const cache=this.portraits;
    let src=cache.get(key);
    if(src)cache.delete(key);
    else{
      this.studio??=portraitStudio(this.renderer,this.heroScene.environment);
      src=this.studio(makeTop(type,enemy,bit,skin,weight,build));
      if(cache.size>=48)cache.delete(cache.keys().next().value);
    }
    cache.set(key,src);
    return src;
  }
  previewPaints(p,bit,weight,mods){
    const r=this.renderer,c=this.heroCam;
    r.setPixelRatio(1);r.setSize(252,214,false);
    c.clearViewOffset();c.aspect=252/214;c.fov=17.65;c.updateProjectionMatrix();
    const pics=[];
    for(let i=1;i<=4;i++){
      this.frameHero(p,bit,i,weight,mods);
      this.pivot.rotation.set(.72,0,-.18,'ZXY');this.hero.rotation.y=-.21;
      r.clear();r.render(this.heroScene,c);
      pics.push(r.domElement.toDataURL());
    }
    this.resize();
    return pics;
  }
  setArena(type){
    this.arenaIndex=type;
    this.arena.set(type);this.spring.frame(null,type,this.t);document.body.dataset.map=type;
    $('factory').style.filter=type>=3?'none':['none','hue-rotate(22deg) saturate(1.13)','hue-rotate(-20deg) saturate(.64) brightness(1.26)','hue-rotate(164deg) saturate(.68) brightness(1.24)','saturate(1.42) brightness(.83)','hue-rotate(249deg) saturate(1.28)'][type];
  }
  preview(){
    const r=this.renderer,c=this.heroCam;
    r.setPixelRatio(1);r.setSize(280,236,false);
    c.clearViewOffset();c.aspect=280/236;c.fov=17.8;c.updateProjectionMatrix();
    for(let i=0;i<3;i++){
      this.frameHero(i);this.pivot.rotation.set(.57,0,-.16,'ZXY');
      this.hero.rotation.y=-.12;
      r.clear();r.render(this.heroScene,c);
      this.thumbs.push(r.domElement.toDataURL());
    }
    this.frameHero(0);
    this.cast.visible=false;
    this.arena.glows.forEach(l=>l.intensity=0);
    this.cam.aspect=1.64;
    r.setSize(368,224,false);
    for(let i=0;i<9;i++){
      this.aim(3.2,i===3?16:19,i===3?21:18,0,i===3?1.47:.68,0,43);
      this.arena.set(i);this.spring.frame(null,i,0);this.arena.tick?.(0);
      r.clear();r.render(this.arenaScene,this.cam);
      this.rooms.push(r.domElement.toDataURL('image/webp',.92));
    }
    this.setArena(0);this.resize();
  }
  aim(x,y,z,tx,ty,tz,fov=40){
    this.cam.fov=fov;this.cam.position.set(x,y,z);this.cam.lookAt(tx,ty,tz);
    this.cam.updateProjectionMatrix();this.cam.updateMatrixWorld();
  }
  tick(dt){
    this.t+=dt;this.arena.tick?.(this.t);this.liftCue.tick(this.t);
    const k=1-Math.exp(-6*dt);
    this.bobX=mix(this.bobX,this.mx,k);this.bobY=mix(this.bobY,this.my,k);
  }
  prop(x,y,d,cx,cz,spin,pivot=.75) {
    const c=this.heroCam;this.hero.position.y=-pivot;
    this.hero.rotation.y=spin;
    this.pivot.rotation.set(cx,0,cz,'ZXY');
    c.fov=2*Math.atan(this.h/d/6)/DEG;
    c.setViewOffset(this.w,this.h,this.w/2-x,this.h/2-y,this.w,this.h);
    c.updateProjectionMatrix();
    this.renderer.clearDepth();
    this.renderer.render(this.heroScene,c);
  }
  renderBase(){
    this.renderer.clear();this.renderer.render(this.arenaScene,this.cam);
  }
  hideFighters(){
    this.spring?.frame(null,this.arenaIndex,this.t);
    if(this.liftCue.on.length)this.liftCue.clear();
    this.sky.hide();
    this.arena.glows.forEach(l=>l.intensity=0);
    this.fighters.forEach(({rig,floorShadow})=>rig.visible=floorShadow.visible=false);
  }
  lobby(dt,drag,tune=false){
    this.hideFighters();
    const {w,h,t,bobX,bobY,portrait}=this;
    let d=portrait?Math.min(w*.74,h*.53):Math.min(w*.415,h*.739);
    let x=w*(portrait?.52:.659)+bobX*d*.014;
    let y=h*(portrait?.302:.431)+d*(.009*Math.sin(t*1.82)+bobY*.009);
    if(this.pinned){x=w*(portrait?.52:.659);y=h*(portrait?.302:.431)}
    let a=this.cam;
    if(this.arenaIndex>=3)this.aim(-.19*bobX,(this.arenaIndex===3?4.8:4.2)-bobY*.13,9.35,0,portrait?1.65:2.25,0,portrait?55:38);
    else this.aim(-.19*bobX,3.12-bobY*.13,9.35,0,portrait?1.75:2.89,0,portrait?55:38);
    const v=px.set(2*(x-d*.13)/w-1,1-2*(y+.347*d)/h,.1).unproject(a).sub(a.position).normalize();
    let dist=(-a.position.y)/Math.min(-.01,v.y);
    let sx=a.position.x+v.x*dist,sz=a.position.z+v.z*dist;
    this.cast.visible=true;
    this.cast.position.set(sx,height(sx,sz)+.055,sz);this.cast.scale.setScalar(1.53);
    this.cast.material.opacity=.79;
    this.arena.glows[0].intensity=6.5+Math.sin(t*2);
    this.arena.glows[0].position.set(sx,.8+height(sx,sz),sz);
    this.arena.flash.intensity=0;
    this.renderBase();
    if(!drag&&!this.pinned){
      this.turn+=dt*(.29+this.swipe);this.swipe*=Math.exp(-4*dt);
      this.dragY*=Math.exp(-1.1*dt);
    }
    this.prop(x,y,d,.315+this.dragY+(this.pinned?0:.041*Math.sin(t*.94)+.07*bobY),-.34+(this.pinned?0:.05*bobX),this.turn, .75);
    this.fx.menu(t,x,y,d,this.fx.team,tune||Math.abs(this.dragY)>.24);
  }
  arm(angle,power){
    this.hideFighters();this.cast.visible=false;
    const {portrait,bobY}=this;
    this.aim(0,portrait?10.4:7.3,14,0,portrait?1.8:1.54,0,portrait?57:42);
    this.arena.flash.intensity=0;
    this.renderBase();
    const hand=this.hands.setup(angle,power);
    const {x,y,d,theta}=hand;
    this.hands.frame(hand);
    this.fx.menu(this.t,x-d*.21*Math.sin(theta),y+d*.23,d,this.fx.team,true,power);
  }
  start(duel,angle,power){
    this.clearShot();
    this.liftCue.clear();this.sky.reset();
    this.fx.awayTrail=duel.pvp?duel.rival.trail:0;
    this.drop=this.hands.setup(angle,power);this.fx.clear();this.speedFx.clear();
    this.shake=0;this.focus=0;this.flash=0;this.camX=0;this.camZ=0;this.camD=23;this.finishT=0;
    this.fighters.forEach((f,i)=>{
      const a=i?duel.enemy:duel.player;
      const gear=i?(duel.rival||a):this.mods;
      f.damage?.dispose();f.rig.clear();
      f.disc=makeTop(a.type,!!i&&!duel.pvp,a.bit,i?gear.skin:this.skin,a.weight,gear,this.mobile);
      f.damage=prepareDamage(f.disc);
      f.rig.add(f.disc);f.rig.scale.setScalar(.86);
    });
  }
  clearShot(){
    this.shot?.reset();this.shot=null;
  }
  beginShot(duel,evt,replay=false){
    this.clearShot();
    this.sky.hide();
    this.shot=new FinishShot(this,duel,evt,replay);
    this.shot.draw(0);
  }
  pan(a){
    const screenX=this.fx.project(a.x,height(a.x,a.z)+.6+(a.alt||0),a.z)[0];
    return clamp(screenX/this.w)*1.5-.75;
  }
  hit(evt,replay=false){
    const {x,z,power:p,kind,graze=0,boost=false}=evt;
    const wall=kind==='wall';
    this.fx.impact(x,z,evt.finish?1:p,wall,false,{...evt,boost:boost||!!evt.finish,replay});
    const weight=(boost?1.2:1)*(1-.36*graze);
    this.arena.flash.color.set(evt.arena===2&&wall?0x80dfff:boost?0xffc45e:0xff7120);
    this.arena.flash.position.set(x,height(x,z)+1.41+(evt.alt||0),z);
    this.flash=(wall?15:85)*p*weight;
    if(!replay)this.speedFx.hit(evt);
    this.shake=Math.max(this.shake,(wall?.108:.29)*p*weight);
    if(!wall)this.focus=Math.max(this.focus,.38+.58*p);
    this.knockX=evt.nx||0;this.knockZ=evt.nz||0;
  }
  actor(i,a,step,drop=0,ending=0){
    let {rig,disc,floorShadow}=this.fighters[i],gl=this.arena.glows[i];
    this.fighters[i].damage.wear(a.hp);
    const end=clamp(ending/.76),out=a.out?end:0;
    const x=a.x+a.vx*out*.32,z=a.z+a.vz*out*.32;
    const alt=(a.alt||0)*(1-smooth(ending/.56));
    let y=height(x,z)+alt+drop+(4.4-5*out)*out;
    let til=a.tilt+out*2.4+(a.diving?.19:0);
    if(a.rpm===0)til=mix(til,1.1,smooth(end*2.5));
    rig.visible=true;
    floorShadow.visible=!a.out&&Math.hypot(x,z)<9.86;
    rig.position.set(x,y+Math.max(0,.82*Math.sin(til)-.56*Math.cos(til)),z);
    rig.rotation.set(til, a.dir,0,'YXZ');
    // Render a stroboscopic fraction of real rotation so the decorated rim stays legible.
    const speed=Math.min(1,a.rpm/3400)*(10+a.rpm*.00165);
    this.fighters[i].spin+=Math.min(.97,step*speed);
    disc.rotation.y=this.fighters[i].spin;
    floorShadow.position.set(x,height(x,z)+.018,z);
    floorShadow.quaternion.setFromUnitVectors(shadowNormal,px.set(-.025*x,1,-.025*z).normalize());
    floorShadow.scale.setScalar(.93+drop*.13+alt*.086);
    floorShadow.material.opacity=.97/(1+drop*.29+alt*.27);
    if(a.ramp||a.onSpring){floorShadow.position.y+=alt+.06;floorShadow.scale.setScalar(.71);}
    if(a.rail&&alt>1.5){floorShadow.position.y+=alt+.03;floorShadow.rotation.set(-Math.PI/2,0,0);floorShadow.scale.setScalar(.59);floorShadow.material.opacity=.52;}
    gl.position.set(x,y+.46,z);
    gl.intensity=(a.boostTime>0?7:2.45)*Math.min(1,a.rpm/3900);
  }
  flight(duel,f,dt){
    this.spring?.frame(duel,this.arenaIndex,this.t);
    const {portrait}=this;
    const s=smooth(f),s2=smooth((f-.12)*1.26);
    const destD=portrait?26:23;
    this.aim(0,mix(portrait?10.4:7.3,destD*.81,s2),mix(14,destD*.5864,s2),0,mix(portrait?1.8:1.54,.39,s2),0,mix(portrait?57:42,43,s2));
    this.camD=destD;
    this.actor(1,duel.enemy,dt,2.55*(1-s*s));
    this.fighters[0].rig.visible=false;
    this.fighters[0].floorShadow.visible=false;
    this.renderBase();
    const a=duel.player,base=height(a.x,a.z);
    const [x,y]=this.fx.project(a.x,base,a.z);
    const d=(this.fx.project(a.x+.86,base,a.z)[0]-x)*2;
    const axis=this.cam.quaternion.clone().invert().multiply(new T.Quaternion().setFromEuler(new T.Euler(a.tilt,a.dir,0,'YXZ')));
    this.hands.frame(this.drop,.65*f,{x,y,d,axis});
    this.fx.begin();
  }
  replay(s,dt){
    this.spring?.frame(s,this.arenaIndex,this.t);
    const {player:a,enemy:b,after,progress}=s;
    this.sky.hide();
    const tx=(a.x+b.x)*.5,tz=(a.z+b.z)*.5,ty=(height(a.x,a.z)+height(b.x,b.z)+(a.alt||0)+(b.alt||0))*.5+.68;
    let range=Math.hypot(a.x-b.x,a.z-b.z,(a.alt||0)-(b.alt||0)),wide=this.w/this.h;
    const proximity=smooth(1-Math.min(1,Math.abs(after)*.94));
    const yaw=s.yaw+.59*(progress-.5);
    const pitch=s.launching?.62:(this.portrait?.84:.70)-proximity*.41;
    const d=Math.max(4.4,(range+2.78)*1.46/wide,(range+1.8)*.92,s.launching?1.88*(range+2.12)*Math.max(1,1/wide):0);
    const j=()=>this.shake*(Math.random()-.5)*.67;
    this.aim(tx+d*Math.sin(yaw)*Math.cos(pitch)+j(),ty+d*Math.sin(pitch)+j(),tz+d*Math.cos(yaw)*Math.cos(pitch)+j(),tx,ty,tz,40);
    this.actor(0,a,s.dt);this.actor(1,b,s.dt);
    this.arena.flash.intensity=this.flash;this.flash*=Math.exp(-dt*7.1);this.shake*=Math.exp(-dt*8);
    this.renderBase();
    this.fx.battle(dt*mix(.72,.20,proximity),s,s.dt,true);
  }
  stillDuel(duel,dt){
    // The lens keeps moving. Simulation, light pulses, particles and the
    // recorded spin angle all use the last displayed tick.
    this.sky.track(duel,dt,0,0,()=>0);
    this.renderBase();
    this.fx.battle(0,duel,0,true);
    this.speedFx.draw(this.fx,duel,0,0);
  }
  battle(duel,dt,step,ending=0){
    this.spring?.frame(duel,this.arenaIndex,this.t);
    const {player:a,enemy:b}=duel,{w,h,portrait}=this;

    const shake=this.shake*(this.reducedMotion.matches?.2:1);
    const j=()=>shake*(Math.random()-.5);
    const recoil=shake*Math.sin(this.t*104);
    this.sky.track(duel,dt,shake,recoil,j);
    this.focus*=Math.exp(-dt*10.5);this.shake*=Math.exp(-dt*15.9);
    this.arena.flash.intensity=this.flash;this.flash*=Math.exp(-dt*12.5);
    this.actor(0,a,step,0,ending);this.actor(1,b,step,0,ending);
    this.renderBase();
    this.fx.battle(dt,duel,step,ending===0);
    if(!ending)this.speedFx.draw(this.fx,duel,dt,step);
  }
}
