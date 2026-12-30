import * as T from 'three';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {makeReel} from './reel.js';
import {glovePrint} from './gauntlet.js';

const V=(...p)=>new T.Vector3(...p),D=Math.PI/180;
const mix=(a,b,t)=>a+(b-a)*t,clamp=(x,l=0,h=1)=>Math.min(h,Math.max(l,x)),ease=x=>clamp(x)**2*(3-2*clamp(x));
const around=(x,y,z)=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z,'ZXY'));
const socket=1.213,near=8.7;
// The attachment point of the claws is the origin for the entire assembly.
// Only the forearm compensates for tilt. The chuck, glove and top share one axis.
export class Delivery{
 constructor(v){
   this.v=v;this.mount=new T.Group();v.heroScene.add(this.mount);this.mount.visible=false;
   this.lens=new T.PerspectiveCamera(30,1,.2,42);this.lens.position.z=near;
   this.art=document.getElementById('handArt');this.drives=new Map();this.live=[0,0,0];
   this.thela=new T.PointLight(0xffecd8,1.9,7,2);this.thela.position.set(-1.7,2.8,3.5);
   this.thela.visible=false;
   v.heroScene.add(this.thela);
   this.reset();
 }
 reset(){this.last=null;this.theta=0;this.velocity=0;this.lastP=0;this.torque=0;}
 outfit(ids){
   const [g,l,c]=ids,key=l+'-'+c;
   if(this.key===g+'/'+key)return;
   if(!this.drives.has(key))this.drives.set(key,makeReel(l,c));
   this.reel=this.drives.get(key);
   this.drives.delete(key);this.drives.set(key,this.reel);
   if(this.drives.size>10){
     const [k,old]=this.drives.entries().next().value;
     this.drives.delete(k);old.root.traverse(o=>{o.geometry?.dispose();o.material?.dispose?.()});
   }this.id=g;this.key=g+'/'+key;
   this.mount.clear();this.mount.add(this.reel.root);
 }
 setup(angle,power){
   const {w,h,t,bobX,bobY,portrait}=this.v;
   const dest=angle*D,dt=clamp(t-(this.last??t),0,.075);
   if(this.last==null||t-this.last>.15){this.theta=dest;this.velocity=0}
   if(dt>0){
     // Exact critically damped wrist response for any frame rate.
     const a=this.theta-dest,b=this.velocity+31*a,k=Math.exp(-31*dt);
     this.theta=dest+(a+b*dt)*k;this.velocity=(this.velocity-31*b*dt)*k;
     this.torque=mix(this.torque,clamp((power-this.lastP)/dt,-2,4),1-Math.exp(-21*dt));
   }
   this.last=t;this.lastP=power;
   const theta=this.theta,p=power,stress=ease(p),wobble=.0018*Math.sin(t*111)*stress;
   const d=portrait?Math.min(.406*w,.265*h):Math.min(.253*w,.385*h);
   const x=(portrait?.357:.544)*w+d*(.012*bobX+.042*stress-.018*Math.sin(theta)+wobble);
   // A negative tilt raises the cuff. Drop the elbow to keep both
   // the knuckles and the T-grip clear of the top of the display.
   const elbow=ease(clamp(-theta/(30*D)))*(portrait?.41:.275);
   const y=(portrait?.291:.425)*h+d*(.007*Math.sin(t*1.81)+.009*bobY+.038*stress-.053*Math.sin(theta)+wobble+elbow);
   const sway=.007*Math.sin(t*1.52);
   const roll=-theta-.014*stress+.005*this.velocity+sway*.7;
   const pitch=.139+theta*.146-.07*stress+.041*bobY+sway;
   const yaw=-.235+.21*theta-.098*stress+.061*bobX;
   return {x,y,d,p,theta,roll,pitch,yaw,w,h,spin:-.42+.42*p,ids:this.live};
 }
 // All force curves are measured in seconds from the release edge, independent
 // of the simulation. The cable returns ahead of the wrist's second oscillation.
 pose(data,seconds=-1){
   const {p,theta,pitch,yaw,roll}=data;
   this.outfit(data.ids);
   const t=Math.max(0,seconds),release=seconds>=0,force=.19+.81*p;
   const travel=ease((t-.278)/.365);
   const wind=p*(1-ease((t-.018)/.148));
   const snap=force*Math.sin(t*31)*Math.exp(-9.9*t);
   const stretch=force*Math.sin(t*22)*Math.exp(-8.6*t);
   const action=force*ease(t/.078);
   const grip=clamp(.09+.84*p*(1-ease((t-.078)/.21))+.12*action+.12*Math.max(0,snap));
   const pitchNow=pitch+.238*stretch-.073*action+.26*travel;
   const yawNow=yaw+.12*action-.2*snap-.28*travel;
   const tilt=roll+.088*action-.314*snap-.32*travel;
   const q=around(pitchNow,yawNow,tilt);
   this.mount.quaternion.copy(q);
   // Small upward cut under load, then the hand checks back against the forearm.
   this.mount.position.set(.22*action-.41*stretch+3.48*travel,.27*action-.28*snap+.41*stretch+3.42*travel,-.325*stretch+.16*action-.64*travel);
   this.grip=grip;this.check=stretch;
   const {eye}=this.reel,target=eye.clone().add(V(0,.335,0));
   const vec=V(-1,.18,.115);
   if(data.preview)vec.set(data.clip&&data.bare===false&&!data.top?-.65:-1.21,.28,.10);
   else{
     const unit=data.d*.5;
     const edge=(this.v.portrait?.104:.356)*data.w;
     // Pull toward the player's free hand. Compensate for launcher tilt so
     // the T-grip is still clear of the HUD at both +/-30 degrees.
     const eyeInView=eye.clone().applyQuaternion(q);
     const depth=eyeInView.z+.84;
     const k=(near-depth)/near;
     const horizontal=clamp(k*(data.x-edge)/unit+eyeInView.x,.9,2.8);
     vec.set(-horizontal,clamp(k*(data.y-.174*data.h)/unit-eyeInView.y,-.31,.72),.84);
   }
   vec.applyQuaternion(q.clone().invert());
   vec.y=Math.max(data.preview?.09:-1.32,vec.y);vec.z=Math.max(.23,vec.z);
   target.lerp(eye.clone().add(vec),wind);
   const check=force*Math.sin((t-.166)*67)*Math.exp(-24*Math.max(0,t-.166));
   if(release&&t>.166)target.y+=.098*check;
   const spin=wind*11.35+action*3.3+snap*.4;
   this.reel.pose(wind,target,ease(t/.05)*(1-ease((t-.195)/.15)),spin);
   return q;
 }
 hand(data,cam,show){
   const a=this.art,{w,h}=this.v,ratio=Math.min(1.5,devicePixelRatio||1);
   const width=Math.round(w*ratio),height=Math.round(h*ratio);
   if(a.width!==width||a.height!==height){a.width=width;a.height=height}
   const c=a.getContext('2d');
   c.setTransform(ratio,0,0,ratio,0,0);c.clearRect(0,0,w,h);
   if(!show||data.bare)return;
   const glove=glovePrint(this.id);if(!glove)return;
   const {x,y,ppu,sheet}=glove;
   // Register the unlit two-dimensional drawing to the projected handle.
   // Only the launcher, spool, pull tab, cable and top enter the 3D scene.
   const point=(u,v)=>V(u,v,.25).applyMatrix4(this.mount.matrixWorld).project(cam);
   const p=point(1.336,.757),q=point(1.8,.757);
   const roll=Math.atan2(-(q.y-p.y)*h,(q.x-p.x)*w);
   const unit=(data.d/2)*near/(near-this.mount.position.z)/ppu;
   c.save();
   const r=data.clip;
   if(r){c.beginPath();c.rect(r.left,r.top,r.width,r.height);c.clip()}
   c.translate((p.x+1)*w*.5,(1-p.y)*h*.5);
   c.rotate(roll-.015*this.grip+.032*this.check);
   c.scale(unit*(1-.018*this.grip),unit*(1-.054*this.grip));
   c.translate(-x-ppu*.016*this.grip,-y+ppu*.013*this.grip);
   c.imageSmoothingQuality='high';
   // Roll the cuff slightly later than the fist and carry the sleeve
   // through the screen edge on wide monitors.
   const split=sheet.width-Math.round(.47*ppu),band=sheet.width-split;
   c.drawImage(sheet,0,0,split+1,sheet.height,0,0,split+1,sheet.height);
   c.translate(split,0);
   c.transform(1,-.043*roll+.045*this.check,0,1,0,0);
   c.drawImage(sheet,split,0,band,sheet.height,0,0,band*1.21,sheet.height);
   for(let j=0;j<7;j++){
     const length=band*1.21;
     c.save();c.translate(length*(j+1+(j%2?0:1))-.5,0);c.scale(j%2?1:-1,1);
     c.drawImage(sheet,split,0,band,sheet.height,-1,0,length+2,sheet.height);
     c.restore();
   }
   c.restore();
 }
 frame(data,seconds=-1,land=null){
   const v=this.v,c=this.lens,{x,y,d}=data;
   const q=this.pose(data,seconds);
   const show=seconds<.625;
   this.mount.visible=show;this.thela.visible=show;
   c.position.z=near;c.fov=2*Math.atan(v.h/d/near)/D;
   c.setViewOffset(v.w,v.h,v.w*.5-x,v.h*.5-y,v.w,v.h);c.updateProjectionMatrix();
   const top=v.pivot;
   top.visible=data.top!==false;
   top.position.set(0,0,0);top.scale.setScalar(1);top.quaternion.copy(q);
   v.hero.rotation.y=data.spin;v.hero.position.y=-socket;
   if(land){
     const force=.28+.72*data.p;
     const u=clamp((seconds-.025)/.625),s=ease(u),snap=ease(seconds/.035);
     const g=around(data.pitch,data.yaw,data.roll);
     top.quaternion.slerp(g,snap);
     top.quaternion.slerp(land.axis,s);
     const speed=26+force*25;
     v.hero.rotation.y=data.spin+speed*(seconds+.031*(Math.exp(-seconds*32)-1));
     const size=mix(1,land.d/d,s);
     const dx=(land.x-x)*2/d,dy=(y-land.y)*2/d;
     const fall=clamp(.75*u+.25*u*u),advance=1-Math.pow(1-u,1.7);
     const start=V(0,-socket,0).applyQuaternion(g);
     const offset=V(-.15*force*Math.sin(data.theta),-.105,.01).multiplyScalar(snap*(1-s));
     const bottom=V(mix(start.x,dx,advance)-Math.sin(u*Math.PI)*.36*Math.sin(data.theta),mix(start.y,dy,fall)-.19*force*Math.sin(Math.PI*u),start.z*(1-s));
     top.scale.setScalar(size);
     const hold=V(0,socket*size,0).applyQuaternion(top.quaternion);
     top.position.copy(bottom).add(hold).add(offset);
     if(seconds<.035)top.position.lerp(this.mount.position,1-snap);
   }
   v.renderer.clearDepth();v.renderer.render(v.heroScene,c);
   this.hand(data,c,show);
   this.mount.visible=false;this.thela.visible=false;top.visible=true;
   top.scale.setScalar(1);top.position.set(0,0,0);
 }
 preview(ids,r,kind,t,turn,tilt){
   const {renderer,w,h}=this.v,group=kind==='set',glove=kind==='glove',wide=r.width/r.height;
   const u=(t%4.5);
   const p=.58*ease((u-.96)/.89)*(1-ease((u-1.99)/.234));
   const bare=!(glove||group);
   const d=group?Math.min(r.width*.429,r.height*.51):glove?Math.min(r.width*.514,r.height*.63):Math.min(r.width*.526,r.height*.664);
   const x=r.left+r.width*(glove?.163:group?.29:.247),y=r.top+r.height*(group?.55:glove?.653:.733);
   const theta=.045*Math.sin(t*.93)+(bare?0:tilt*.32+turn*.14);
   const pose={x,y,d,w,h,p,roll:-theta,pitch:.176+.06*Math.cos(.79*t)+(bare?tilt:.08*tilt),yaw:-.22+.132*Math.sin(.89*t)+(bare?turn:.14*turn),theta,ids,preview:true,clip:r,bare,top:group,spin:-.41+t*.38};
   renderer.clear();renderer.setScissorTest(true);renderer.setScissor(r.left,h-r.bottom,r.width,r.height);
   this.frame(pose);renderer.setScissorTest(false);
 }
 still(ids,glove){
   const {renderer:r,heroScene,pivot}=this.v;
   const w=286,h=194;
   if(glove){
     const pic=glovePrint(ids[0]),canvas=document.createElement('canvas');
     canvas.width=w;canvas.height=h;
     if(pic){
       const {sheet,x,y,ppu}=pic;
       const ctx=canvas.getContext('2d'),f=72/ppu;
       ctx.imageSmoothingQuality='high';
       ctx.drawImage(sheet,55-f*x,85-f*y,f*sheet.width,f*sheet.height);
     }
     return canvas;
   }
   if(!this.studio){
     const out=new T.WebGLRenderTarget(w,h),base=new T.WebGLRenderTarget(w,h,{type:r.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType});
     const c=document.createElement('canvas');c.width=w;c.height=h;
     this.studio={c,out,base,pass:new OutputPass(),raw:new Uint8Array(w*h*4)};
   }
   const {c,out,base,pass,raw}=this.studio;
   const ctx=c.getContext('2d'),im=ctx.createImageData(w,h),old=r.getRenderTarget();
   this.pose({p:0,roll:.07,pitch:.17,yaw:-.23,theta:0,ids,preview:true});
   const radius=1.38,cam=new T.OrthographicCamera(-radius,radius,radius*h/w,-radius*h/w,.1,21);
   cam.position.set(.57,.935,7);
   this.mount.visible=this.thela.visible=true;pivot.visible=false;
   try{
     r.setRenderTarget(base);r.clear();r.render(heroScene,cam);pass.render(r,out,base);
     r.readRenderTargetPixels(out,0,0,w,h,raw);
   }finally{
     r.setRenderTarget(old);pivot.visible=true;this.mount.visible=this.thela.visible=false;
   }
   for(let i=0;i<h;i++)im.data.set(raw.subarray((h-1-i)*w*4,(h-i)*w*4),i*w*4);
   ctx.putImageData(im,0,0);
   return c;
 }
}
