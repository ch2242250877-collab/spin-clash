import {height} from './arena.js';
import {combatTrail,trails} from './trails.js';

const clamp=x=>Math.max(0,Math.min(1,x)), tau=Math.PI*2;
const colors=['#ff4815','#b961ff','#19ffbd','#02baff','#ffa412','#51dfff','#ff278a','#ff390e'];
const highlights=['#ffdda8','#f9dbff','#ccffef','#b8f7ff','#fff5c7','#dcffff','#ffdbf4','#ffdfad'];
const frac=x=>x-Math.floor(x);
const noise=n=>frac(Math.sin(n*67.734+3.19)*42403.129);
const amber='#ff7906',sun='#ffc628',whiteGold='#fff8c4';

// Widths are per point. A continuous tapered strip avoids the bright knots
// that overlapping, additive line segments leave around tight corners.
function strip(g,pts,width,paint,alpha,shift=0){
  if(pts.length<2||alpha<.006)return;
  g.fillStyle=paint;g.globalAlpha=clamp(alpha);
  g.beginPath();
  for(const sign of [1,-1])for(let n=0;n<pts.length;n++){
    const i=sign===1?n:pts.length-1-n;
    const a=pts[Math.max(i-1,0)],p=pts[i],b=pts[Math.min(i+1,pts.length-1)];
    const dx=b[0]-a[0],dy=b[1]-a[1],r=(sign*width*p[2]+shift)/Math.max(.001,Math.hypot(dx,dy));
    g.lineTo(p[0]-r*dy,p[1]+r*dx);
  }
  g.closePath();g.fill();
}

function sample(a,t){
  const tilt=a.tilt+(a.diving?.19:0);
  const k=Math.sin(tilt),c=Math.cos(tilt);
  const nx=k*Math.sin(a.dir),nz=k*Math.cos(a.dir);
  const groundSpeed=Math.hypot(a.vx,a.vz),alt=a.alt||0;
  const vy=(a.flying||a.rising||a.diving||a.ramp||alt>.01)?a.vy||0:0;
  const speed=Math.hypot(groundSpeed,vy);
  return {t,nx,nz,c,speed,alt,dy:vy/(speed||1),flat:groundSpeed/(speed||1),
    dx:groundSpeed?a.vx/groundSpeed:1,dz:groundSpeed?a.vz/groundSpeed:0,
    x:a.x+.67*nx,z:a.z+.67*nz,y:height(a.x,a.z)+alt+.67*c+Math.max(0,.82*k-.56*c)};
}

// Follow the actual precessing blade plane rather than a horizontal ellipse.
function atRim(fx,p,dx,dz,r){
  const sy=-(dx*p.nx+dz*p.nz)/Math.max(.25,p.c);
  const scale=r/Math.sqrt(1+sy*sy);
  return fx.project(p.x+dx*scale,p.y+sy*scale,p.z+dz*scale);
}

// Emit light at the edges, leaving the cut-out for the damaged metal intact.
function filament(g,points,unit,opacity){
  strip(g,points,unit*8.4,amber,opacity*.11);
  strip(g,points,unit*3.15,sun,opacity*.32);
  strip(g,points,unit,whiteGold,opacity);
}
function glint(g,x,y,u,a){
  strip(g,[[x-u*8,y,0],[x,y,1],[x+u*8,y,0]],u*1.15,sun,a);
  strip(g,[[x+u,y-u*4,0],[x,y,1],[x-u,y+u*4,0]],u*.76,whiteGold,a);
}

export class Velocity {
  constructor(){this.clear()}
  clear(){
    this.time=0;this.clock=0;
    this.paths=[[],[]];this.spin=[.35,3.8];
    this.pulse=null;this.closing=false;this.lock=0;
    this.counters=[null,null];
  }
  hit(evt){
    if(evt.kind!=='hit')return;
    this.paths[0].length=this.paths[1].length=0;
    this.lock=.22;
    this.pulse={x:evt.x,z:evt.z,y:height(evt.x,evt.z)+(evt.alt||0)+.69,dx:evt.nx,dz:evt.nz,
      t:this.clock,power:clamp(evt.power+(evt.boost?.24:0)),glance:evt.graze||0};
  }
  draw(fx,duel,dt,step){
    if(duel.result)return;
    this.time+=step;this.clock+=dt;this.lock-=dt;
    const {g,w,h}=fx,m=fx.cam.matrixWorld.elements;
    const bodies=[duel.player,duel.enemy];
    const custom=[fx.trailId,fx.awayTrail].map(i=>trails[i]?Number(i):0);
    const pair=bodies.map((a,j)=>{
      const path=this.paths[j], p=sample(a,this.time), old=path[0];
      // Don't drag a ribbon through a wall on a bounce or across a cut.
      if(old&&((old.dx*p.dx+old.dz*p.dz)*p.flat*old.flat+p.dy*old.dy<.36||
          Math.hypot(old.x-p.x,old.y-p.y,old.z-p.z)>Math.max(2,step*p.speed*1.65)))path.length=0;
      if(!path.length||step>0){
        if(path.length>1&&p.t-path[1].t<.014)path.shift();
        path.unshift(p);
      }
      const life=custom[j]?.69:.37;
      while(path.length>1&&p.t-path.at(-1).t>life)path.pop();
      p.spin=this.spin[j]=(this.spin[j]+step*(5+19*clamp(a.rpm/10000)))%tau;
      p.rate=clamp((a.rpm-700)/7100);
      p.boost=clamp(a.boostTime*8);
      p.rush=clamp((p.speed-3.7)/11.5);
      p.charging=a.counterWindow>0;
      p.counter=a.counterTime>0;
      p.dive=a.diving;
      p.rail=a.rail;
      if(p.counter)p.boost=1;
      const tint=j?3:fx.team;
      p.color=p.counter?sun:(colors[tint]||fx.trail);p.shine=p.counter?whiteGold:(highlights[tint]||'#fff');
      [p.sx,p.sy]=fx.project(p.x,p.y,p.z);
      p.radius=Math.abs(fx.project(p.x+.86*m[0],p.y,p.z+.86*m[2])[0]-p.sx);
      return p;
    });
    const [a,b]=bodies, dx=b.x-a.x,dz=b.z-a.z, vx=b.vx-a.vx,vz=b.vz-a.vz;
    const dy=pair[1].y-pair[0].y;
    const normal=dx*vx+dz*vz, gap=Math.hypot(dx,dz);
    // A clean miss still shears the air in the narrow gap. Detect the
    // minimum separation, rather than triggering every frame in range.
    if(this.lock<=0&&this.closing&&normal>=0&&Math.abs(dy)<.6&&gap>1.72&&gap<2.92&&Math.hypot(vx,vz)>10){
      const x=(a.x+b.x)*.5,z=(a.z+b.z)*.5;
      this.pulse={x,z,y:(pair[0].y+pair[1].y)*.5,dx:dx/gap,dz:dz/gap,t:this.clock,
        power:clamp((3.22-gap)*.77),glance:1,miss:true};
      this.lock=.32;
    }
    this.closing=normal<0;
    g.save();
    g.globalCompositeOperation='lighter';
    // Cut the two actual silhouettes out of the wake so an old trail
    // crossing the other top never washes out its cap or battle damage.
    for(const p of pair){
      const x=m[0]*p.nx+m[1]*p.c+m[2]*p.nz, y=m[4]*p.nx+m[5]*p.c+m[6]*p.nz;
      const tilt=Math.sqrt(Math.max(0,1-x*x-y*y));
      g.beginPath();g.rect(-1,-1,w+2,h+2);
      g.ellipse(p.sx,p.sy,p.radius*.98,p.radius*(.18+.79*tilt),Math.atan2(x,y),0,tau);
      g.clip('evenodd');
    }
    for(let j=0;j<2;j++){
      const p=pair[j];
      if(custom[j]&&!p.counter)combatTrail(fx,custom[j],this.paths[j],this.time,p);
      else if(p.rush>.02&&!p.counter)this.wake(fx,p,j);
      if(p.dive||(p.alt>.19&&p.dy<-.26&&p.speed>10&&!p.rail))this.shear(fx,p);
      if(p.rate>.1)this.edge(fx,p,j);
      if(p.charging&&!p.counter)this.charge(fx,p,j,bodies[j].counterWindow);
      if(p.counter||this.counters[j])this.counter(fx,p,j);
    }
    if(this.pulse)this.cross(fx);
    const fast=pair[0].speed+pair[0].boost*8>pair[1].speed+pair[1].boost*8?pair[0]:pair[1];
    if(fast.speed>15||fast.boost)this.dash(fx,fast);
    g.restore();
  }
  shear(fx,p){
    // The shock cone opens opposite the complete 3D velocity. Its axis
    // still points down on a nearly vertical drop with no horizontal run.
    const g=fx.g,unit=Math.max(.62,Math.min(2.45,p.radius*.021));
    const intensity=p.dive?.91:clamp((-p.dy-.2)*1.6)*.59;
    const opacity=intensity*(p.counter?.55:1)*(.73+.27*p.rush);
    const scale=Math.min(1.5,.52+p.speed*.024);
    const pt=(a,d,r,w)=>{
      const lat=r*Math.cos(a),up=r*Math.sin(a);
      const h=d*p.flat-up*p.dy;
      const x=p.x+h*p.dx-lat*p.dz,y=p.y+d*p.dy+up*p.flat,z=p.z+h*p.dz+lat*p.dx;
      const [sx,sy]=fx.project(x,y,z);
      return [sx,sy,w];
    };
    // Broken condensation fronts expand as they slide behind the blade.
    for(let j=0;j<2;j++){
      const v=frac(this.time*5.35+j*.5),shine=Math.sin(v*Math.PI)*opacity;
      const d=.76-1.66*v*scale,r=.51+.74*v+.28*scale;
      for(let k=0;k<3;k++){
        const base=this.time*3+k*tau/3+.36*j,ring=[];
        for(let m=0;m<=10;m++){
          const f=m/10;
          ring.push(pt(base+1.72*f,d,r,Math.sin(f*Math.PI)));
        }
        strip(g,ring,unit*4.1,p.color,.18*shine);
        strip(g,ring,unit*.88,'#e4fcff',.77*shine);
      }
    }
    // Discontinuous streamlines taper out before touching the older wake.
    for(let j=0;j<10;j++){
      const a=j*2.39996+this.time*2.76,tail=[];
      const v=frac(this.time*(3+.7*noise(j+83))+.3819*j);
      for(let m=0;m<=7;m++){
        const f=m/7,l=f*(.55+.4*noise(j))+.27*v;
        const radius=.7+.91*Math.sqrt(l)+l*.22;
        tail.push(pt(a+l*.42,.82-l*3.13*scale,radius,(1-f)*Math.sin(.15+f*2.86)));
      }
      const gain=opacity*(.59+.41*Math.sin(v*Math.PI));
      strip(g,tail,unit*4.1,p.color,.21*gain);
      strip(g,tail,unit*(j%3?.96:1.38),j%3?p.shine:'#ffffff',.92*gain);
    }
  }
  charge(fx,p,j,left){
    const g=fx.g,t=this.time,unit=Math.max(.72,Math.min(2.5,p.radius*.021));
    const pressure=1-clamp(left/.8),beat=.75+.25*Math.sin(24*t+3*j);
    // Short spirals accelerate as they reach the tilted rim. The inner end
    // is white-hot, the sparse outer end retains a trace of team color.
    for(let i=0;i<18;i++){
      const id=i+j*37,cycle=t*(2.5+noise(id)*1.36)+id*.618;
      const f=frac(cycle),a=id*2.4+Math.floor(cycle)*1.72;
      const strength=clamp(f*4)*(.51+.49*f),points=[];
      for(let k=0;k<=5;k++){
        const u=k/5,v=clamp(f-(1-u)*(.11+noise(id+12)*.19));
        const angle=a-v*v*.85,rad=.89+(1-v*v)*(1.02+noise(id+41)*.82);
        const [x,y]=atRim(fx,p,Math.cos(angle),Math.sin(angle),rad);
        points.push([x,y,u*(.66+.5*f)]);
      }
      strip(g,points,unit*2.5,i%4?amber:p.color,.21*strength);
      strip(g,points,unit*(i%3?.82:1.2),i%2?whiteGold:sun,.94*strength);
      if(f>.79)glint(g,points[5][0],points[5][1],unit,.92*(f-.79)*4.7);
    }
    // Broken corona and sparks run between rim teeth. A shared time bin
    // changes the branches at 21 Hz, independent of the display frame rate.
    const frame=Math.floor(t*21)+j*409;
    for(let i=0;i<3;i++){
      const seed=frame*51+i*17,arc=[],wire=[];
      const start=-t*6.3+tau*i/3+j,span=1.05+.45*pressure;
      for(let k=0;k<=14;k++){
        const f=k/14,a=start+span*f,dx=Math.cos(a),dz=Math.sin(a);
        const w=Math.sin(f*Math.PI),r=.96+.066*beat;
        const [x,y]=atRim(fx,p,dx,dz,r);
        const [sx,sy]=atRim(fx,p,dx,dz,r+(noise(seed+k)*.26-.05)*w);
        arc.push([x,y,w]);wire.push([sx,sy,w]);
      }
      strip(g,arc,unit*6,amber,.18*beat);
      strip(g,arc,unit*1.72,sun,.75);
      filament(g,wire,unit*.83,.74+.22*beat);
      const [x,y]=wire[7],a=start+span*.61;
      const [tx,ty]=atRim(fx,p,Math.cos(a),Math.sin(a),1.19+noise(seed+6)*.35);
      strip(g,[[x,y,1],[(tx+x)*.5+unit*3,(ty+y)*.5,.7],[tx,ty,0]],unit,sun,.91);
      glint(g,x,y,unit*1.27,beat);
    }
  }
  counter(fx,p,j){
    const g=fx.g,t=this.time,unit=Math.max(.78,Math.min(2.4,p.radius*.025));
    let trail=this.counters[j];
    if(!trail)trail=this.counters[j]={origin:p,points:[],last:t};
    // Keep the last strip for a fraction of a second at the strike, even
    // when the usual contact code has already cleared the standard wake.
    const path=trail.points;
    if(p.counter){
      trail.last=t;
      if(path.length>1&&t-path[1].t<.012)path.shift();
      if(!path.length||t>path[0].t)path.unshift(p);
    }
    const fade=clamp(1-(t-trail.last)/.12);
    if(!fade){this.counters[j]=null;return}
    while(path.length>1&&t-path.at(-1).t>.368)path.pop();
    const origin=trail.origin;
    // Release rings stay behind at the launch point, following the bowl.
    for(let k=0;k<2;k++){
      const f=(t-origin.t-.052*k)/.31;
      if(f<0||f>=1)continue;
      const ring=[],r=.9+(1-(1-f)**2)*(1.75-.49*k);
      for(let i=0;i<=38;i++){
        const a=i*tau/38,x=origin.x+r*Math.cos(a),z=origin.z+r*Math.sin(a);
        const y=origin.alt>.1?origin.y:height(x,z)+.32;
        const [sx,sy]=fx.project(x,y+.28*f,z);
        ring.push([sx,sy,.72+.28*Math.sin(a*6)]);
      }
      filament(g,ring,unit*1.14,(1-f)**2*fade);
    }
    const frame=Math.floor(t*28)+j*733;
    for(const s of [-1,1]){
      const rail=[],arc=[],thread=[];
      let distance=0,prev=path[0];
      for(let i=0;i<path.length;i++){
        const q=path[i];
        distance+=Math.hypot(q.x-prev.x,q.y-prev.y,q.z-prev.z);prev=q;
        const u=Math.max(distance/6.95,(t-q.t)/.37);
        if(u>1)break;
        const d=1-u,phase=t*22+s*2+u*12;
        const width=s*(.86-.46*u+.11*Math.sin(phase)*u);
        const x=q.x-q.dz*width,z=q.z+q.dx*width;
        const y=q.y+.064*Math.sin(phase)-.13*u;
        const [px,py]=fx.project(x,y,z);
        rail.push([px,py,d]);
        const bend=s*(.09+.15*Math.sin(phase));
        const [ax,ay]=fx.project(x-q.dz*bend,y+.16*Math.cos(phase),z+q.dx*bend);
        thread.push([ax,ay,d*(.63+.32*Math.sin(phase))]);
        // A stepped lightning leader, separate from the fluid golden rail.
        const jitter=(noise(53*frame+13*s+i)-.29)*.42;
        const [bx,by]=fx.project(x-q.dz*jitter,y+jitter*.6,z+q.dx*jitter);
        arc.push([bx,by,d]);
        if(i%4===1&&noise(frame+i*s)>.47)glint(g,bx,by,unit*d,.91*fade);
      }
      strip(g,rail,unit*15,amber,.14*fade);
      filament(g,rail,unit*1.55,fade);
      strip(g,thread,unit*1.43,sun,.9*fade);
      filament(g,arc,unit*.79,.92*fade);
      if(!p.counter)continue;
      // A forked bow wave gives an immediate cue even on a very short dash.
      const bow=[];
      for(let i=0;i<=16;i++){
        const f=i/16,a=s*(.05+f*1.86),c=Math.cos(a),sn=Math.sin(a);
        const [x,y]=atRim(fx,p,p.dx*c-p.dz*sn,p.dz*c+p.dx*sn,1.04+.19*f+.08*noise(frame+i));
        bow.push([x,y,Math.sin(f*Math.PI)]);
      }
      filament(g,bow,unit*1.37,.98);
      glint(g,bow[7][0],bow[7][1],unit*1.83,.9);
    }
  }
  wake(fx,p,j){
    const g=fx.g, trail=this.paths[j],v=p.rush,b=p.boost;
    const life=.155+.092*v+.10*b+(p.rail?.11:0);
    const strength=v*(.68+.32*p.rate)*(.76+.32*b);
    const unit=Math.max(.67,Math.min(2.12,p.radius/51));
    // Paired streamlines peel off the two shoulders, then curl back into
    // the turbulent wake. The opponent's outer edge has a split silver fin.
    for(const s of [-1,1]){
      const wing=[],strand=[];
      for(const q of trail){
        const u=(p.t-q.t)/life;
        if(u>1.05)break;
        const d=clamp(1-u),phase=p.spin-q.t*6+s*1.8;
        const spread=.83-.25*u-.46*u*u+.064*Math.sin(phase+u*5)*u;
        const side=s*spread;
        const x=q.x-q.dz*side,z=q.z+q.dx*side;
        const y=q.y+.085*Math.sin(phase)-.14*u;
        const [px,py]=fx.project(x,y,z);
        wing.push([px,py,d*(.81+.18*Math.cos(phase+u*8))]);
        const drift=s*(.056+.12*u+.076*Math.sin(phase+u*7));
        const [sx,sy]=fx.project(x-q.dz*drift,y+.044*u,z+q.dx*drift);
        strand.push([sx,sy,d*(.53+.47*Math.sin(u*10-phase))]);
      }
      strip(g,wing,unit*(7+6*b),p.color,.15*strength);
      strip(g,wing,unit*(2.4+1.2*b),p.color,.47*strength);
      strip(g,wing,unit*.85,p.shine,.78*strength);
      strip(g,strand,unit*(j?1.19:.84),j?p.shine:p.color,.73*strength);
      if(j||b>.1)strip(g,strand,unit*.52,p.color,.56*strength,unit*s*3.2);
    }
    if(v<.55)return;
    const rush=clamp((v-.55)*2.24),cycle=frac(this.time*6.8+j*.42);
    for(let k=0;k<2;k++){
      const u=frac(cycle+k*.5),arc=[];
      for(let i=0;i<=16;i++){
        const a=(i/16-.5)*2.69,c=Math.cos(a),s=Math.sin(a);
        const dx=p.dx*c-p.dz*s,dz=p.dz*c+p.dx*s;
        const [x,y]=atRim(fx,p,dx,dz,.91+u*.39+s*s*.11);
        arc.push([x,y,Math.sin(i*Math.PI/16)]);
      }
      const alpha=rush*Math.sin(u*Math.PI);
      strip(g,arc,unit*2.6,p.color,.093*alpha);
      strip(g,arc,unit*.78,'#e6f8ff',(.31+.22*b)*alpha);
    }
  }
  edge(fx,p,j){
    // A short moving specular sweep rides the tilted rim at high RPM.
    for(let k=0;k<2;k++){
      const arc=[];
      for(let i=0;i<=11;i++){
        const u=i/11,a=-p.spin+k*Math.PI+u*(.46+p.rate*.95);
        const [x,y]=atRim(fx,p,Math.cos(a),Math.sin(a),.894+(j?.012:0));
        arc.push([x,y,Math.sin(Math.PI*Math.sqrt(u))]);
      }
      const unit=Math.max(.66,p.radius*.016);
      strip(fx.g,arc,unit*3.3,p.color,.19*p.rate);
      strip(fx.g,arc,unit,p.shine,.76*p.rate);
    }
  }
  cross(fx){
    const e=this.pulse,u=(this.clock-e.t)/(e.miss?.167:.135);
    if(u>=1){this.pulse=null;return}
    const k=1-(1-u)**2,strength=e.power*(1-u*u);
    const unit=Math.max(.66,fx.k);
    // Opposed, chromatically split crescent edges on the impact tangent.
    for(const sign of [-1,1]){
      const pts=[];
      for(let i=0;i<=18;i++){
        const t=i/9-1,span=t*(.88+2.65*k);
        const bend=sign*(.08+k*(e.miss?.66:1.93)-t*t*(.43+.56*k));
        const [x,y]=fx.project(e.x+e.dx*bend-e.dz*span,e.y+.08*t,e.z+e.dz*bend+e.dx*span);
        pts.push([x,y,1-t*t]);
      }
      strip(fx.g,pts,unit*1.64,'#68dfff',.41*strength,unit*2.4*sign);
      strip(fx.g,pts,unit*1.15,'#ff783b',.38*strength,-unit*1.7*sign);
      strip(fx.g,pts,unit*.92,'#f5fbff',.71*strength);
    }
  }
  dash(fx,p){
    const {g,w,h}=fx, gain=clamp((p.speed-15)*.14+.84*p.boost);
    const [x,y]=fx.project(p.x+p.dx*p.flat,p.y+p.dy,p.z+p.dz*p.flat);
    const l=Math.hypot(x-p.sx,y-p.sy)||1,dx=(x-p.sx)/l,dy=(y-p.sy)/l;
    const unit=Math.min(w,h);
    // Restrict peripheral streaks to the strip between the HUD and controls.
    g.beginPath();g.rect(0,h*.21,w,h*.565);g.clip();
    for(let i=0;i<12;i++){
      const f=frac(this.time*(2.7+(i%4)*.47)+i*.618),bias=frac(i*.38197);
      const cx=(i%2?w:0)+(i%2?-1:1)*unit*(.015+.12*bias);
      const cy=h*(.21+.55*frac(i*.776));
      const off=unit*(.5-f)*.48,len=unit*(.08+.17*bias);
      const a=cx+off*dx,b=cy+off*dy;
      const pts=[[a,b,0],[a-len*dx*.29,b-len*dy*.29,1],[a-len*dx,b-len*dy,0]];
      strip(g,pts,Math.max(.72,unit*.0016),i%3?p.shine:p.color,.33*Math.sin(f*Math.PI)*gain);
    }
  }
}
