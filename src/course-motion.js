// Numeric dimensions are shared by the meshes, collision plane and all peers.
// Angles are measured clockwise from +z as in Three's lathe geometry.
const tau=2*Math.PI;
const clamp=(v,low=0,high=1)=>Math.max(low,Math.min(v,high));
const smooth=t=>t*t*(3-2*t);
export const MAG={radius:6.31,width:1.52,count:8,start:tau/16,pad:.73};
export const ICE={lane:3.43,half:1.83,run:5.67,crest:1.17};
export const TIDE={turbine:3.41,radius:5.78,jet:1.09,count:6,start:tau/12};
export const station=(device,i)=>device.start+i*tau/device.count;
export function closest(device,x,z){
  const a=Math.atan2(x,z);
  return (device.count+Math.round((a-device.start)*device.count/tau))%device.count;
}
export function bridgeHeight(x,z){
  const u=Math.abs(Math.abs(x)-ICE.lane),k=Math.abs(z);
  if(u>=ICE.half||k>=ICE.run)return 0;
  // The thin outside edges feather into the ice. Sides are never vertical.
  const flank=smooth(clamp((ICE.half-u)/.82));
  return ICE.crest*Math.pow(1-k/ICE.run,1.45)*flank;
}

function magnet(d,a,dt,r,radial,tangent,lift){
  const range=Math.abs(r-MAG.radius);
  if(range>MAG.width*.5||d.t<a.airLock||d.t<=.55||a.rpm<1300)return;
  const nx=a.x/r,nz=a.z/r,weight=a.spec.m;
  // The feed motor adds velocity parallel to the rail, preserving either
  // direction of entry. Radial force only ever pulls towards the rail.
  const influence=Math.min(1,(MAG.width*.5-range)/.25);
  const steer=(MAG.radius-r)*39-radial*1.3;
  const motor=Math.tanh(tangent*.35)*(28-Math.abs(tangent))*2.35;
  const gain=dt*influence/weight;
  a.vx+=gain*(steer*nx+motor*nz);a.vz+=gain*(steer*nz-motor*nx);
  if(range>MAG.pad)return;
  const i=closest(MAG,a.x,a.z),p=station(MAG,i);
  if((a.x-MAG.radius*Math.sin(p))**2+(a.z-MAG.radius*Math.cos(p))**2>MAG.pad**2)return;
  const load=Math.hypot(tangent,radial);
  if(load<8.2)return;
  // The tilted stator drives the top inwards, retaining the approach tangent.
  const drive=clamp(load*.82+4,16,22);
  a.vx=.19*nz*tangent-drive*nx;a.vz=-.19*nx*tangent-drive*nz;
  lift(clamp(11+.32*load+1.75*a.rpm/10000,12,23)/Math.sqrt(weight),'coil');
  a.airLock=d.t+2.34;
}
function bridge(d,a,dt,lift){
  const h=bridgeHeight(a.x,a.z),z0=a.z-a.vz*dt;
  const delta=h-a.alt;
  a.alt=h;a.ramp=h>0;
  if(!h)return;
  // A small part of translation is stored as height while climbing.
  const vv=a.vx*a.vx+a.vz*a.vz;
  if(vv>1){
    const gain=Math.sqrt(clamp(1-19*delta/vv,.96,1.034));
    a.vx*=gain;a.vz*=gain;
  }
  if(d.t<a.airLock||z0*a.z>0||h<.28||Math.abs(a.vz)<4.4)return;
  const rise=h/ICE.crest,forward=Math.abs(a.vz);
  // The two bowed runways share a spring-steel nose. The convex lip
  // releases its stored load at z=0 and leaves the horizontal bearing intact.
  const kick=(9.2+.46*forward)*Math.sqrt(rise/a.spec.m);
  a.vx*=.96;a.vz*=.91;
  lift(clamp(kick,8.6,23.4),'bridge');
  a.airLock=d.t+1.77;
}
function current(d,a,dt,r,radial,tangent,lift){
  const nx=a.x/Math.max(.01,r),nz=a.z/Math.max(.01,r);
  if(r<TIDE.turbine){
    // Plate and painted vanes share a clockwise angular velocity.
    const grip=Math.min(1,r/.7,(TIDE.turbine-r)/.61)*dt*.9/a.spec.m;
    const drive=(r*3.42-tangent)*grip;
    a.vx+=nz*drive;a.vz-=nx*drive;
  }
  if(d.t<a.airLock||d.t<.49||Math.abs(r-TIDE.radius)>TIDE.jet)return;
  const p=station(TIDE,closest(TIDE,a.x,a.z)),dx=a.x-TIDE.radius*Math.sin(p),dz=a.z-TIDE.radius*Math.cos(p);
  const offset=Math.hypot(dx,dz)/TIDE.jet;
  if(offset>1||Math.hypot(a.vx,a.vz)<3.5)return;
  const j=(16.4+3.6*(1-offset)+1.2*Math.sin(d.t*3.2+2*p))/Math.sqrt(a.spec.m);
  // Angled nozzles thrust towards the centre of the pressure turbine.
  const flow=clamp(.37*radial-j*.81,-21,-11),side=tangent*.31+1;
  a.vx=nx*flow+nz*side;a.vz=nz*flow-nx*side;
  lift(j,'jet');a.airLock=d.t+2.17;
}
export function machineStep(d,a,dt,r,radial,side,fly){
  const lift=(vy,feature)=>{
    fly(d,a,vy,false);
    const ev=d.airEvents.at(-1);
    if(ev&&ev.kind==='takeoff'&&ev.t===d.t)ev.feature=feature;
  };
  if(d.arena===6)magnet(d,a,dt,r,radial,side,lift);
  if(d.arena===7)bridge(d,a,dt,lift);
  if(d.arena===8)current(d,a,dt,r,radial,side,lift);
}
