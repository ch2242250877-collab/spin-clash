import * as T from 'three';
import {height} from './arena.js';
const abs=Math.abs,clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const smooth=(a,b,k,dt)=>a+(b-a)*(1-Math.exp(-k*dt));
const normal=new T.Vector3(0,0,1),slope=new T.Vector3();
function footprint(scene,color){
  const g=new T.Group(),m=new T.MeshBasicMaterial({color,side:T.DoubleSide,toneMapped:false,transparent:true,opacity:.72,depthWrite:false});
  for(let j=0;j<4;j++){
    const geom=new T.RingGeometry(.82,.858,21,1,j*Math.PI*.5,.97);
    g.add(new T.Mesh(geom,m));
    g.add(new T.Mesh(new T.RingGeometry(.545,.625,5,1,j*Math.PI*.5+.428,.114),m));
  }
  scene.add(g);g.visible=false;return {g,m};
}
export class SkyCam{
  constructor(view){
    this.v=view;this.mode=0;
    this.rings=[0xff883f,0x68ecff].map(c=>footprint(view.arenaScene,c));
    this.reset();
  }
  reset(){
    if(this.manual)this.mode=0;
    this.manual=false;this.zoom=1;this.zoomGoal=1;this.frozen=false;
    this.hide();this.air=0;this.pitch=.945;this.y=.39;this.yaw=0;this.peak=0;
  }
  lock(){
    if(this.manual)return;
    this.targetYaw=this.yaw;this.targetPitch=this.pitch;
    this.manual=true;
  }
  turnBy(dx,dy){
    if(!Number.isFinite(dx+dy)||!(dx||dy))return;
    this.lock();
    this.targetYaw-=dx*2*Math.PI/Math.max(600,this.v.w);
    this.targetPitch=clamp(this.targetPitch+dy*2.05/Math.max(395,this.v.h),.345,1.51);
  }
  zoomBy(delta){
    if(!Number.isFinite(delta)||!delta)return;
    this.lock();
    this.zoomGoal=clamp(this.zoomGoal*Math.exp(delta*.00138),.61,this.v.portrait?3.75:2.14);
  }
  returnAuto(){
    this.mode=0;this.manual=false;this.zoomGoal=1;
    this.yaw=Math.atan2(Math.sin(this.yaw),Math.cos(this.yaw));
  }
  hide(){for(const f of this.rings)f.g.visible=false;}
  mark(i,a){
    const {g,m}=this.rings[i],alt=a.alt||0;
    g.visible=alt>.26&&!a.ramp&&!a.broken&&!a.out&&!a.eject&&Math.hypot(a.x,a.z)<9.48;
    if(!g.visible)return;
    g.position.set(a.x,height(a.x,a.z)+.043,a.z);
    g.quaternion.setFromUnitVectors(normal,slope.set(-.025*a.x,1,-.025*a.z).normalize());
    g.rotateZ(this.v.t*(a.diving?5.6:1.18));
    m.opacity=Math.min(.78,alt*.64);
    g.scale.setScalar(.94+Math.min(.28,alt*.07));
  }
  track(duel,dt,shake,recoil,j){
    const {player:a,enemy:b}=duel,v=this.v;
    const tall=v.portrait,ratio=v.w/v.h,sky=duel.arena>=3;
    const ay=height(a.x,a.z)+(a.alt||0)+.58,by=height(b.x,b.z)+(b.alt||0)+.58;
    const alt=Math.max(a.alt||0,b.alt||0);
    this.peak=Math.max(this.peak,alt);
    const lift=clamp((alt-.05)/2.25,0,1);
    this.air=smooth(this.air,lift,this.air<lift?9.2:3.2,dt);
    const edge=tall?.12:0;
    const open=duel.arena===4||duel.arena===5;
    const auto=(open?1.01:sky?.855:.95)+edge-this.air*(open?.226:sky?.336:.401);
    const h=this.mode===2?1.32:this.mode===1?.337+edge*.56:auto;
    this.pitch=smooth(this.pitch,this.manual?this.targetPitch:h+.017*Math.sin(duel.t),this.manual?25:7,dt);
    this.zoom=smooth(this.zoom,this.zoomGoal,12,dt);
    const aRail=a.rail||b.rail;
    const yawGoal=Math.sin(duel.t*.83)*(this.mode===1?.24:.085+this.air*.106);
    const goal=this.manual?this.targetYaw:yawGoal;
    // Keep the unwrapped yaw while dragging so a full swipe can cross ±π.
    this.yaw=smooth(this.yaw,goal,this.manual?27:5.2,dt);
    const yaw=this.yaw,p=this.pitch,cp=Math.cos(p),sp=Math.sin(p),sx=Math.sin(yaw),cz=Math.cos(yaw);
    const lead=this.frozen?0:.029+.012*this.air;
    const mx=(a.x+b.x)*.5, mz=(a.z+b.z)*.5;
    const center=1-clamp((this.zoom-1)*.91,0,1);
    v.camX=smooth(v.camX,(mx+lead*(a.vx+b.vx))*center,aRail?10:8.9,dt);
    v.camZ=smooth(v.camZ,(mz+lead*(a.vz+b.vz))*center,aRail?10:8.9,dt);
    this.y=smooth(this.y,(ay+by)*.5+.16+this.air*.24,11,dt);
    const tx=v.camX+j()+recoil*(v.knockX||0),tz=v.camZ+j()+recoil*(v.knockZ||0),ty=this.y;
    // Fit each body to the useful rectangle between the meters and controls.
    // Depth comes from the full three-axis displacement, including altitude.
    const distance=(body,y,dt0)=>{
      const dx=body.x+body.vx*dt0-tx,dz=body.z+body.vz*dt0-tz;
      const dy=y-ty+clamp((body.vy||0)*dt0,-.54,.54);
      const across=cz*dx-sx*dz,forward=sx*dx+cz*dz;
      const up=cp*dy-sp*forward,near=sp*dy+cp*forward;
      return near+Math.max((abs(across)+1.23)/(.344*ratio),(abs(up)+1.1)/(up>0?.258:.283));
    };
    const fit=Math.max(distance(a,ay,0),distance(b,by,0));
    const anticipate=Math.max(distance(a,ay,.078),distance(b,by,.078));
    const floorDist=(sky?16.4:15.9)+this.air*1.5;
    const safe=this.frozen?fit:Math.max(fit,Math.min(anticipate,fit+2.6));
    const aim=Math.max(floorDist*this.zoom,safe);
    v.camD=smooth(v.camD,aim,aim>v.camD?10:this.frozen?11:this.manual?4.8:2.4,dt);
    const dist=Math.max(v.camD,fit*(this.manual?1:.94));
    v.aim(tx+dist*sx*cp+j(),ty+dist*sp+j(),tz+dist*cz*cp+j(),tx,ty,tz,43+v.focus*1.42);
    v.cam.rotateZ(recoil*.058);v.cam.updateMatrixWorld();
    this.mark(0,a);this.mark(1,b);
  }
}
