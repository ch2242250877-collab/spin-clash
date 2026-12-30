import {Vector3,Matrix4} from 'three';
import {height} from './arena.js';
const tau=2*Math.PI, R=Math.random;
const clamp=x=>Math.min(1,Math.max(0,x));
const V=new Vector3();
function glow(stops){
  const c=document.createElement('canvas');c.width=c.height=128;
  const g=c.getContext('2d'),gradient=g.createRadialGradient(64,64,0,64,64,64);
  for(const [u,color] of stops)gradient.addColorStop(u,color);
  g.fillStyle=gradient;g.fillRect(0,0,128,128);
  return c;
}
const light=glow([[0,'#ffffff'],[.14,'#fff6bd'],[.31,'#ff9c28c4'],[.49,'#ff4d0072'],[.8,'#ff370017'],[1,'#ff330000']]);
const ember=glow([[0,'#ffb746'],[.2,'#ff6507dd'],[.5,'#ff33004d'],[1,'#ff230000']]);
const plume=glow([[0,'#ffe5b0'],[.035,'#ff9906ed'],[.14,'#fe5200ae'],[.44,'#ff46004c'],[1,'#ff170000']]);
const colors=['#ff4b15','#bf5dff','#15ffbf','#00cfff','#ff9c0b','#72eeff','#ff259f','#ff3506'];
const haloFor=c=>glow([[0,c],[.26,c+'b0'],[.55,c+'44'],[1,c+'00']]);
const halos=colors.map(haloFor);
// Bake the hot filament, its incandescent bead and the outer glow together.
// A single affine blit per filament leaves headroom for the secondary spray.
function filament(hot,mid,outer){
  const c=document.createElement('canvas');c.width=160;c.height=32;
  const g=c.getContext('2d');
  for(const [w,color,alpha] of [[14,outer,.12],[8,outer,.27],[4,mid,.62],[1.75,hot,1]]){
    const grad=g.createLinearGradient(0,0,144,0);
    grad.addColorStop(0,color+'00');grad.addColorStop(.36,color+'82');grad.addColorStop(.9,color);grad.addColorStop(1,hot);
    g.fillStyle=grad;g.globalAlpha=alpha;
    g.beginPath();g.moveTo(0,16);g.lineTo(144,16-w);g.arc(144,16,w,-Math.PI/2,Math.PI/2);g.closePath();g.fill();
  }
  return c;
}
const trails=[
  filament('#ff8123','#ff3c05','#cf2004'),
  filament('#fff0a3','#ff8113','#ff3900'),
  filament('#ffffff','#fff5ba','#ff951f'),
  filament('#f6ffff','#90eeff','#309aff')
];
const glare=glow([[0,'#ffffff'],[.14,'#fff8de'],[.3,'#ffce6a9e'],[.56,'#ff781733'],[1,'#ff260000']]);
const cool=glow([[0,'#ffffff'],[.1,'#d8f7ff'],[.25,'#80e7ff96'],[.52,'#40bcff28'],[1,'#0aaaff00']]);
const glints=[ember,light,glare,cool];
// A narrow filament and its glowing tip normally take two draw calls. Bake
// both into one mobile atlas, with six aspect ratios to keep the tip round.
// Larger sparks and all metal fragments still get a true circular highlight.
let sparkAtlas;
function bakeSparks(){
  const canvas=document.createElement('canvas');
  canvas.width=600;canvas.height=36*48;
  const g=canvas.getContext('2d');
  g.globalCompositeOperation='lighter';
  const frames=[];
  for(let i=0;i<48;i++){
    const tiny=i>=24,shade=Math.floor(i/6)%4,length=2**(1+i%6);
    const radius=tiny?2.64:4.08,rx=radius*144/length,ry=radius/.3;
    const x=Math.ceil(Math.max(144,rx)),y=i*36+2,w=Math.ceil(x+Math.max(16,rx));
    g.globalAlpha=1;g.drawImage(trails[shade],x-144,y);
    g.globalAlpha=tiny?.65:.9;
    g.drawImage(glints[shade],x-rx,y+16-ry,2*rx,2*ry);
    frames.push({x,y,w});
  }
  return {canvas,frames};
}
// A few octaves of noise advected through a soft edge give the hot metal
// vapor structure at close range. Generate once, never read back the game.
function vaporTexture(){
  const c=document.createElement('canvas'),n=192;c.width=c.height=n;
  const g=c.getContext('2d'),img=g.createImageData(n,n);
  const lut=Float32Array.from({length:16384},()=>R()-.5);
  const f=(x,y)=>lut[(x&127)+((y&127)<<7)];
  const noise=(x,y)=>{
    let a=Math.floor(x),b=Math.floor(y),u=x-a,v=y-b;
    u*=u*(3-2*u);v*=v*(3-2*v);
    return (1-v)*(f(a,b)*(1-u)+f(a+1,b)*u)+v*(f(a,b+1)*(1-u)+f(a+1,b+1)*u);
  };
  for(let i=0;i<n*n;i++){
    const x=(i%n-n/2)*2/n,y=(Math.floor(i/n)-n/2)*2/n;
    let u=4*x+7,v=4*y+11;
    u+=1.24*noise(u+7,v-4);v+=1.2*noise(u+22,v+8);
    let density=.32;
    for(let j=0,amp=1;j<6;j++,amp*=.64){
      density+=noise(u,v)*amp;u=u*2.04+4;v=v*2.04-8;
    }
    const edge=clamp(1-x*x-y*y);
    img.data.set([226,204,178,255*clamp(density)*edge*edge],i*4);
  }
  g.putImageData(img,0,0);return c;
}
const vapor=vaporTexture();
const between=(lo,hi)=>lo+R()*(hi-lo);
const scatter=()=>R()+R()-1;
const sprite=(g,map,x,y,r,a,alpha)=>{
  const c=Math.cos(a),s=Math.sin(a);g.save();
  g.globalAlpha=clamp(alpha);g.transform(c,s,-s,c,x,y);g.drawImage(map,-r,-r,2*r,2*r);g.restore();
};
export class Effects{
  setTeam(stock,custom){
    this.team=stock;
    this.trail=custom;
    if(!custom)return;
    if(colors[8]!==custom){colors[8]=custom;halos[8]=haloFor(custom);}
    this.team=8;
  }
  constructor(canvas,camera){
    this.c=canvas;this.g=canvas.getContext('2d');this.cam=camera;
    this.clip=new Matrix4();
    this.dust=Array.from({length:121},()=>({x:R(),y:R(),s:.26+R()**2*1.8,k:R()*29}));
    this.clear();
  }
  clear(){this.sparks=[];this.bursts=[];this.scuffs=[];this.shocks=[];this.heated=null;this.tail=[[],[]];this.clock=0}
  resize(w,h,mobile=false,scale=1){
    this.w=w;this.h=h;this.k=Math.min(h/810,w/1090);
    this.mobile=mobile;
    this.low=mobile&&scale<.8;
    if(mobile)sparkAtlas??=bakeSparks();
    // Keep thin streaks sharp even when the 3D resolution has fallen.
    const cap=mobile?Math.min(Math.max(1,1.25*scale),Math.sqrt(950000/(w*h))):1.5;
    const r=this.pixelRatio=Math.min(cap,devicePixelRatio);
    const width=Math.floor(w*r),height=Math.floor(h*r);
    if(this.c.width!==width)this.c.width=width;
    if(this.c.height!==height)this.c.height=height;
    this.g.setTransform(r,0,0,r,0,0);
  }
  project(x,y,z){
    V.set(x,y,z).project(this.cam);
    return [(V.x+1)*this.w*.5,(1-V.y)*this.h*.5];
  }
  begin(){
    let g=this.g;g.globalCompositeOperation='source-over';g.clearRect(0,0,this.w,this.h);
    g.globalCompositeOperation='lighter';g.globalAlpha=1;
  }
  bloom(map,x,y,w,h=w,a=1){
    this.g.globalAlpha=clamp(a);if(w>0&&h>0)this.g.drawImage(map,x-w,y-h,2*w,2*h);
  }
  line(x,y,tx,ty,color,width,a){
    const g=this.g;g.globalAlpha=clamp(a);g.lineWidth=width;g.strokeStyle=color;
    g.beginPath();g.moveTo(x,y);g.lineTo(tx,ty);g.stroke();
  }
  menu(t,x,y,d,type,loading=false,power=0){
    this.begin();
    const g=this.g,k=this.k;
    if(!loading){
      const X=x-.123*d,Y=y+.343*d;
      this.bloom(halos[type],X,Y,d*.38,d*.055,.44);
      this.bloom(light,X,Y,d*.185,d*.009,.92);
      this.bloom(ember,X,Y,d*.057,d*.026,.84);
      // Glancing arcs and hot fragments skimming the floor beneath the driver.
      g.save();g.translate(X,Y);g.scale(d,d);g.rotate(-.045);
      for(let i=0;i<26;i++){
        let r=.095+.013*i,u=i*2.38-t*(i%3===1?1.7:1.1);
        g.strokeStyle=i%3?colors[type]:'#fff2b7';g.lineWidth=(i%6===1?.002:.0009);
        g.globalAlpha=(1-i/29)*(.4+.2*Math.sin(u));g.beginPath();g.ellipse(0,0,r,r*.144,0,u,u+.4+i%4*.63);g.stroke();
      }
      g.restore();
      for(let i=0;i<91;i++){
        const s=(t*(.48+.39*(i%7)/7)+.778*i)%1;
        const b=Math.sin(i*331.573);
        let a=X+s*d*(b+.12)*.64,f=Y-d*s*((i%13)*.016+.064)*(1.51-s)+(i%4)*2;
        this.line(a,f,a+d*.017*b,f-d*.003*(1-s),i%3?colors[type]:'#ffcf80',k*(.66+i%4*.53),1.24*(1-s));
        if(i%2)this.bloom(halos[type],a,f,5*k,4*k,.7*(1-s));
      }
    }else if(power>.03){
      this.bloom(halos[type],x,y+d*.22,d*.65,d*.33,.6*power);
      for(let i=0;i<power*42;i++){
        let u=i*9.74+t*15;
        let z=Math.cos(u)*d*.53,f=Math.sin(u)*d*.16;
        this.line(x+z,y+f,x+z-f*.37,y+f+.034*z,colors[type],k*(1+i%3),power*.77);
      }
    }
    for(let {x:b,y:f,s,k:u} of this.dust){
      let a=(b*1.35+Math.sin(t*.21+u)*.052+t*.013)%1.35;
      let h=1-(f+t*(.027+s*.032))%1;
      let opacity=(.42+.3*Math.sin(t*2+u))*Math.sin(h*3.14)*clamp((a-.2)*5);
      let px=this.w*a,py=this.h*h;
      const r=s*k;
      this.bloom(ember,px,py,5*r,5*r,opacity*.85);
      this.line(px,py,px+r*.8,py-2.5*r,'#ff9b45',Math.max(.6,r),opacity);
    }
  }
  airEvent(e){
    const {x,z,actor,kind}=e;
    const land=kind==='land',dive=kind==='dive',rail=kind==='rail';
    const force=clamp(e.power??.6),alt=e.alt||0;
    const y=height(x,z)+alt+(dive?.48:.03);
    const hue=actor?3:this.team,seed=R()*tau;
    const life=land?.24+.13*force:rail?.18:.23;
    this.shocks.push({x,y,z,age:0,life,force,hue,seed,land,dive,rail,flat:alt>.05||rail||dive});
    if(this.shocks.length>8)this.shocks.shift();
    // Friction at a takeoff lip or a landing throws a handful of real
    // ballistic flecks. In open air the only visible disturbance is vapor.
    if(!dive&&(rail||land||alt<.42)){
      const count=Math.ceil((land?21:12)*(.35+.65*force));
      for(let j=0;j<count;j++){
        const a=seed+j*2.39996;
        const s=between(2.3,9.2)*(.73+.57*force);
        this.sparks.push({
          x:x+.14*Math.sin(a),y:y+.025,z:z+.14*Math.cos(a),
          vx:s*Math.sin(a),vy:between(.52,3.4),vz:s*Math.cos(a),chip:false,
          shade:rail||j%3===0?3:1,tiny:true,t:0,life:between(.125,.285),
          size:between(.66,1.28),tail:between(.012,.048),bounced:1,seed:R(),spin:0,drag:3.16
        });
      }
    }
  }
  airShock(b,dt){
    b.age+=dt;
    const u=clamp(b.age/b.life),fade=(1-u)**1.64;
    if(!fade)return;
    const {g}=this,{x,y,z,land,rail,dive,hue,force,flat}=b;
    const [cx,cy]=this.project(x,y,z);
    if(V.z<0||V.z>1)return;
    const side=this.cam.matrixWorld.elements;
    const px=Math.min(this.w*.12,Math.abs(this.project(x+side[0],y,z+side[2])[0]-cx));
    const width=Math.max(.64,Math.min(2.55,px*.024));
    const ramp=(1-(1-u)**2)*(.54+.46*force);
    const r=land?.29+2.65*ramp:rail?.48+1.18*ramp:.48+1.76*ramp;
    const tint=land?'#ffb45f':rail?'#8df6ff':colors[hue];
    g.save();
    // Project the ring point by point against the bowl or elevated rail.
    // A screen-aligned ellipse would drift away from the tip at low pitch.
    const point=(a,r,lift=0)=>{
      const xx=x+Math.cos(a)*r,zz=z+Math.sin(a)*r;
      return this.project(xx,(flat?y:height(xx,zz)+.042)+lift,zz);
    };
    g.beginPath();
    for(let j=0;j<=40;j++){
      const p=point(j*tau/40,r);
      if(j===0)g.moveTo(...p);else g.lineTo(...p);
    }
    g.strokeStyle=tint;g.lineWidth=width*6.4;g.globalAlpha=.19*fade;g.stroke();
    g.lineWidth=width*1.67;g.globalAlpha=.79*fade;g.stroke();
    for(let j=0;j<(land?13:8);j++){
      const a=b.seed+j*2.4+.13*u,fr=r*(1+.12*Math.sin(j*39+b.seed));
      const lift=(dive?-.23:1)*u*(.14+.13*Math.sin(j*5));
      const start=point(a,fr,lift);
      if(land&&j%2===0){
        const span=px*(.23+.36*u);
        sprite(g,vapor,...start,span,a+.74*u,.34*fade);
      }
      g.strokeStyle=j%3?tint:'#ffffff';g.lineWidth=width*(j%2?.84:1.55);
      g.globalAlpha=fade*.86;g.beginPath();g.moveTo(...start);
      for(let k=1;k<5;k++)g.lineTo(...point(a+k*(j%2?.13:.067),fr,lift));
      g.stroke();
    }
    if(!dive){
      this.bloom(halos[hue],cx,cy,px*1.25,px*.42,.32*fade);
      this.bloom(land?glare:cool,cx,cy,px*1.4,px*.055,.75*fade);
    }
    g.restore();
  }
  impact(x,z,p,wall=false,touch=false,detail={}){
    const alt=detail.alt||0;
    const y=height(x,z)+alt+(touch?.035:.67),graze=clamp(detail.graze||0);
    const boost=!!detail.boost,icy=detail.arena===2,replay=!!detail.replay;
    const power=clamp(p*(boost?1.2:1)),energy=wall?(.08+.57*power):touch?.3:power;
    const force=energy*(1-.29*graze);
    const normal=wall?Math.atan2(z,x):Math.atan2(detail.nz||0,detail.nx||0);
    const tangent=normal+Math.PI*.5,base=touch?R()*tau:tangent;
    const heavy=!wall&&!touch&&(boost||force>.54);
    const flare=icy&&(wall||touch)?cool:glare;
    if(heavy)this.heated={phase:normal,age:0,force:Math.max(.72,force),boost,replay};
    const start=R()*tau;
    const arcCount=heavy?29:wall?4:9;
    const arcs=Array.from({length:arcCount},(_,i)=>({
      angle:normal+(wall?Math.PI+scatter()*1.42:start+i*2.39996),span:between(.05,.74),width:between(.3,2.6),
      speed:between(.69,1.14),drift:between(-.15,.62),white:i%5===0,
    }));
    const wisps=Array.from({length:heavy?12:wall?3:5},(_,i)=>{
      const a=base+(i%2?Math.PI:0)+scatter()*1.2;
      const speed=between(1.3,8.2)*(.6+force*.56);
      return {x:Math.cos(a)*speed,z:Math.sin(a)*speed,y:between(.3,3.1),
        grow:between(.47,1.09),turn:scatter()*3.2,phase:R()*tau};
    });
    this.bursts.push({x,y,z,alt,age:0,base,arcs,wisps,force,wall,touch,heavy,boost,replay,icy,flare});
    if(this.bursts.length>7)this.bursts.shift();
    // Eject two fans at the tangents of the spinning rims. Grazes produce a
    // tighter, one-sided shower. At a wall aim back into the bowl.
    const jets=[base+scatter()*.24,base+Math.PI+scatter()*.24,
      normal+scatter()*.65,normal+Math.PI+scatter()*.65];
    const jetsY=[between(1.4,6),between(1.5,5.5),between(5,12),between(6,14)];
    const n=touch?43:wall?Math.floor(24+88*power):Math.floor(95+236*energy+(boost?45:0));
    for(let i=0;i<n;i++){
      const tiny=i%3===1,chip=!touch&&i%14===0;
      const spray=R()<.62+.26*graze;
      const which=R()<.74+.23*graze?(R()<.5+.39*graze?0:1):(R()<.5?2:3);
      const fan=which<2;
      let a=spray?jets[which]+scatter()*(fan?.42:.91)*(1-.68*graze):R()*tau;
      if(wall)a=normal+Math.PI+(i%6===0?1:-1)*between(.82,1.51);
      if(touch)a=R()*tau;
      const rate=R(),speed=(2.2+Math.pow(rate,1.34)*18.2)*(.55+force*.93)*(chip?.68:1);
      const vy=touch?R()*3:wall?scatter()*6+2.5:!spray?between(-8,11):
        tiny?between(-8,3.1):jetsY[which]*(.24+rate)+scatter()*(fan?4:7);
      const lat=scatter()*.115;
      const frost=icy&&(wall||touch||i%5===0),shade=frost?3:tiny&&i%2?0:i%4?1:2;
      this.sparks.push({
        x:x+lat*Math.cos(base),z:z+lat*Math.sin(base),y:y+(touch?0:scatter()*.048),
        vx:Math.cos(a)*speed,vy,vz:Math.sin(a)*speed,chip,shade,tiny,
        t:i%6===0?0:-(R()**2)*(graze*.095+.043),life:chip?between(.42,.89):between(.147,.61+energy*.28),
        size:chip?between(1.16,2.67):tiny?between(.46,1.22):.77+R()**2*1.96,
        tail:(tiny?.006:chip?.005:.015)+R()**2*(tiny?.023:chip?.006:.047),
        bounced:0,seed:R(),spin:between(-29,29),drag:chip?1.24:between(1.48,3.26)
      });
    }
    if(this.sparks.length>640)this.sparks.splice(0,this.sparks.length-640);
  }
  hotDust(p,v,r){
    const x=p.x+scatter()*r*.64,y=p.y+scatter()*.108,z=p.z+scatter()*r*.64;
    for(let i=0;i<2;i++){
      this.sparks.push({x,y,z,vx:v.x*.5+scatter()*2.4,vy:v.y*.57+scatter()*2.9,vz:v.z*.5+scatter()*2.4,
        chip:false,shade:i?1:0,tiny:true,t:0,life:between(.096,.31),
        size:between(.69,1.65),tail:between(.015,.06),bounced:0,seed:R(),spin:0,drag:3.4});
    }
  }
  chip(x,y,z,speed){
    const n=Math.min(24,6+Math.floor(speed));
    for(let i=0;i<n;i++){
      const a=R()*tau,v=between(1,6);
      this.sparks.push({x,y,z,vx:v*Math.sin(a),vz:v*Math.cos(a),vy:between(.7,4.2),
        chip:false,shade:i%4?1:2,tiny:true,t:0,life:between(.12,.35),
        size:between(.44,1.47),tail:between(.016,.048),bounced:1,seed:R(),spin:0,drag:2.9});
    }
  }
  flightTrail(p,start,t,side){
    const [x,y]=this.project(p.x,p.y,p.z);
    const v=p.clone().lerp(start,.58);
    const [a,b]=this.project(v.x,v.y,v.z);
    const dx=x-a,dy=y-b,d=Math.hypot(dx,dy);
    if(d<2)return;
    const unit=Math.min(this.w,this.h),tint=side?3:this.team;
    const fade=clamp(t*17);
    const r=Math.min(.062*unit,d*.39);
    for(let i=-4;i<=4;i++){
      const off=i*.19*r;
      const reach=.52+.29*Math.sin(i*57+30*t);
      const ex=x-dx*.16-dy*off/d,ey=y-dy*.16+dx*off/d;
      this.line(ex,ey,ex-dx*reach,ey-dy*reach,colors[tint],.19*r,fade*.18);
      this.line(ex,ey,ex-dx*reach,ey-dy*reach,i%3?colors[tint]:'#fff9f2',.035*r,fade*.64);
    }
    this.g.globalAlpha=1;
  }
  ringOut(screen,side,t){
    const {g,w,h}=this;
    const len=Math.hypot(screen.vx*w,screen.vy*h)||1;
    const dx=screen.vx*w/len,dy=screen.vy*h/len;
    const reach=Math.min(w,h)*.398;
    // Work inward from the measured exit pixel. The edge flashes first,
    // then the pressure rings run back down the departing flight path.
    const x0=screen.x*w-dx*reach,y0=screen.y*h-dy*reach;
    const color=side?'#1abaff':'#ff3549',deep=side?'#4e23ff':'#e70048';
    const border=side?'#05f8ff':'#ffa015',pale=side?'#b5ffff':'#fff49e';
    const flare=side?cool:light,halo=side?halos[3]:halos[0];
    const unit=Math.min(w,h);
    const noise=i=>{let n=Math.sin((i+13.2)*783.19)*41253.55;return n-Math.floor(n)};
    const randomTint=i=>[border,'#ff5498','#ffc044','#36faff','#fffddd',pale][i%6];
    const fade=clamp((1.12-t)*2.35);
    if(fade<=0)return;
    g.save();
    const head=1;
    const blast=Math.exp(-4.7*Math.max(0,t-.067));
    const charge=(1-clamp((t-.115)/.5))**1.35;
    const pulse=Math.exp(-t*22);
    const rad=unit*(.088+.034*blast)*charge;
    const edge=reach*1.7;
    const behind=unit*.44*(1-clamp((t-.112)*3.45));
    g.globalCompositeOperation='source-over';
    g.fillStyle=side?'#010821':'#22020c';g.globalAlpha=charge*.39;
    g.fillRect(0,0,w,h);
    g.globalCompositeOperation='lighter';
    g.translate(x0,y0);g.rotate(Math.atan2(dy,dx));
    if(charge>.002){
      // Fan of tapered prismatic shards around the white-hot core.
      g.globalCompositeOperation='source-over';
      for(let i=0;i<35;i++){
        const s=i%2===0?-1:1,j=noise(i);
        const u=rad*s*(.47+j*1.92),a=(.54+noise(i+25)*.74)*edge;
        const b=rad*s*(.14+noise(i+93)*.53);
        g.fillStyle=i%9===0?randomTint(i):i%3===0?deep:color;
        g.globalAlpha=(.42+noise(i+125)*.41)*charge;
        g.beginPath();g.moveTo(-behind*noise(i+19),0);g.lineTo(a,u);
        g.lineTo(a*.57,u*.56-b);g.lineTo(-unit*.026,0);g.fill();
      }
      for(const [width,col,opacity] of [[1.26,deep,.92],[1.13,side?'#286dff':'#fc242f',1],[.92,color,1],[.75,border,1],[.51,pale,1],[.36,'#ffffff',1]]){
        const b=width*rad;
        g.globalAlpha=opacity*Math.min(1,charge*1.7);
        g.fillStyle=col;
        g.beginPath();g.moveTo(-behind,0);
        g.bezierCurveTo(0,-b*.39,edge*.58,-b*.96,edge,-b*1.46);
        g.lineTo(edge,b*1.46);g.bezierCurveTo(edge*.54,b*.96,0,b*.39,-behind,0);
        g.fill();
      }
      g.globalCompositeOperation='lighter';
      this.bloom(halo,edge*.54,0,edge*.99,rad*2.35,.31*charge);
      this.bloom(glare,edge*.49,0,edge*.96,rad*.61,.52*charge);
      for(let i=0;i<16;i++){
        let spread=(i%2===1?1:-1)*(.71+noise(i+108)*2.9)*rad;
        const a=(noise(i+11)-.76)*behind;
        const b=.38+noise(i+90)*.73;
        this.line(a,spread*.14,b*edge,spread*1.7,i%3===1?randomTint(i):border,unit*(.0018+.004*noise(i)),.8*charge);
      }
      for(let i=0;i<46;i++){
        const lat=(i%2===1?1:-1)*(.28+noise(i+230)*2.54)*rad;
        const speed=(noise(i+52)+t*(2+noise(i)*1.24))%1;
        const x2=edge*speed*1.35,x3=x2-edge*(.16+noise(i+40)*.63);
        const k=lat/edge;
        this.line(x3,x3*k,x2,x2*k,i%3?randomTint(i):'#ffffff',unit*(.00094+.0052*noise(i+71)),charge*.95);
      }
    }
    // Swept elliptical pressure rings, angled sections rupture as they expand.
    for(let j=0;j<3;j++){
      const v=clamp((t-.063-j*.065)/.46);
      if(v<=0||v>=1)continue;
      const radius=unit*(.023+(.26+.047*j)*(1-(1-v)**3));
      const k=1-v;
      g.save();g.translate(reach*(.82-j*.44)-v*unit*.27,0);
      g.rotate(-.147+.16*j);g.scale(.34,1);
      for(const [c,thick,alpha] of [[color,.026,.51],[border,.011,.86],['#fffdf2',.004,1]]){
        g.globalAlpha=k*alpha;g.strokeStyle=c;g.lineWidth=unit*thick*k;
        g.beginPath();g.arc(0,0,radius,0,tau);g.stroke();
      }
      for(let i=0;i<10;i++){
        let a=2.4*i+v*.5;
        g.globalAlpha=k;g.lineWidth=unit*.007*k;g.strokeStyle=randomTint(i);
        g.beginPath();g.arc(0,0,radius*(1+noise(i)*.19),a,a+noise(51+i)*.4);g.stroke();
      }
      g.restore();
    }
    for(let i=0;i<76;i++){
      const s=clamp((t-.092*noise(i+20))/(.23+.6*noise(i)));
      if(s<=0||s>=1)continue;
      const a=(noise(i+117)-.5)*6.28;
      const r=unit*(.07+.49*noise(i+71))*(1-(1-s)**2);
      const px=Math.cos(a)*r,py=Math.sin(a)*r;
      const q=.33+.64*s;
      this.line(px*q,py*q,px,py,randomTint(i),unit*(.00094+.004*noise(133+i))*(1-s),1-s);
      this.bloom(i%3?flare:glare,px,py,unit*.014,unit*.008,1-s);
    }
    const star=(u,v,r,rotation,c,a)=>{
      if(a<=0||r<.05)return;
      g.save();g.translate(u,v);g.rotate(rotation);
      this.bloom(halo,0,0,r*2.3,r*2.3,.65*a);
      g.fillStyle=c;g.globalAlpha=clamp(a);
      g.beginPath();g.moveTo(r*1.3,0);
      for(let i=0;i<4;i++){
        g.quadraticCurveTo(r*.055,r*.053,0,r*1.3);
        g.rotate(Math.PI*.5);
      }
      g.fill();g.restore();
    };
    star(-behind*.53,0,unit*(.066*charge+.021*blast),.36+t*.74,'#ffffff',charge*1.4);
    this.bloom(flare,-behind*.53,0,unit*.24,unit*.24,Math.max(charge,blast)*.6);
    const marker=reach*head;
    this.bloom(halo,marker,0,unit*.36,unit*.36,blast*.42);
    this.bloom(flare,marker,0,unit*.32,unit*.34,blast*.76);
    star(marker,0,unit*(.052+.073*blast),.73+t*1.18,'#fffbe9',Math.min(1,blast*2.4));
    g.restore();
    // Bits of coloured foil have a longer hang time than the flash.
    g.save();
    if(pulse>.008){
      g.globalAlpha=pulse*.27;g.fillStyle='#f4fcff';g.fillRect(0,0,w,h);
    }
    const originX=x0+dx*reach,originY=y0+dy*reach;
    if(t>.102){
      const alive=t-.102;
      this.bloom(flare,originX,originY,unit*.56,unit*.047,blast);
      this.bloom(glare,originX,originY,unit*.024,unit*.32,blast);
      for(let i=0;i<126;i++){
        const k=clamp((alive-.11*noise(i+33))/(.53+.73*noise(i+88)));
        if(!k||k>=1)continue;
        const a=noise(i+182)*tau;
        const speed=(.09+noise(i+77)*.84)*(1-(1-k)**2);
        const x=originX+w*(Math.cos(a)*speed*.65-dx*k*.19);
        const y=originY+h*(Math.sin(a)*speed*.41+k*k*.57);
        const r=unit*(.0028+noise(i)*.0055);
        const spin=13*k+i*.77;
        const opacity=fade*clamp((1-k)*3);
        if(i%6===0){
          star(x,y,r*3*(.68+.48*Math.cos(spin)),spin*.5,'#fffbd6',opacity);
        }else{
          g.save();g.translate(x,y);g.rotate(spin);
          g.globalCompositeOperation='source-over';g.globalAlpha=opacity;
          g.fillStyle=randomTint(i);g.fillRect(-r,-.55*r* Math.sin(spin),r*2,1.1*r*Math.sin(spin));
          g.restore();
        }
      }
    }
    g.restore();
  }
  pressure(b,dt){
    b.age+=dt;
    const {x:wx,y:wy,z:wz,age,heavy,boost,wall,touch,force,replay,icy}=b;
    const [x,y]=this.project(wx,wy,wz),g=this.g;
    const side=this.cam.matrixWorld.elements;
    const scale=Math.abs(this.project(wx+side[0],wy,wz+side[2])[0]-x);
    const k=Math.max(.56,this.k);
    const span=Math.min(this.h*.47,this.w*.35);
    const r=Math.min(span,Math.max(scale*1.43,span*.38))*(.62+force*.73)*(touch?.56:wall?.72:1);
    const u=clamp(age/(heavy?.33:.18)),v=clamp(age/(heavy?.58:.31));
    const punch=(1-u)**2,after=(1-v)**1.8;
    const hot=icy&&(wall||touch)?cool:ember;
    // Scattered dust rises through the contact region before cooling.
    if(age>.017){
      const time=1-Math.exp(-3*age);
      const opacity=(1-clamp(age/.77))**2*(1-Math.exp(-47*age));
      for(const puff of b.wisps){
        if(this.low&&opacity*(heavy?.225:.147)<.008)break;
        const [xx,yy]=this.project(wx+puff.x*time*.33,wy+puff.y*age,wz+puff.z*time*.33);
        const rad=scale*(.15+time*1.06)*puff.grow;
        if(xx<-rad||xx>this.w+rad||yy<-rad||yy>this.h+rad)continue;
        sprite(g,vapor,xx,yy,rad,puff.phase+puff.turn*time,opacity*(heavy?.225:.147));
        if(punch>.06)this.bloom(hot,xx,yy,rad,rad,.17*punch*force);
      }
    }
    if(!after)return;
    // A broken ripple travels across the curved floor, then dissipates.
    // The screen-space flare is independent of camera pitch.
    const [fx,fy]=this.project(wx,b.alt>.16?wy:height(wx,wz)+.036,wz);
    const floorSquash=Math.max(b.alt>.16?.58:.18,Math.abs(side[9]));
    this.bloom(hot,fx,fy,r*1.14,r*.61*floorSquash,after*(heavy?.86:.53));
    if(!wall&&!touch){
      const reach=scale*(.46+3.7*Math.sqrt(v))*(.67+force*.52);
      g.save();g.translate(fx,fy);g.scale(1,floorSquash);
      if(heavy){
        // Twin edges and a short, turbulent skirt of compressed powder.
        const strength=.92*after;
        for(let i=0;i<3;i++){
          g.lineWidth=k*(i===0?21:i===1?3:1);
          g.strokeStyle=i===0?'#ff5914':i===1?'#ffe491':'#fff6ef';
          g.globalAlpha=strength*(i===0?.14:i===1?.51:.77);
          g.beginPath();g.arc(0,0,reach*(1-i*.021),0,tau);g.stroke();
        }
        for(let i=0;i<b.arcs.length;i+=2){
          const a=b.arcs[i].angle;
          const radius=reach*(.6+.42*b.arcs[i].speed);
          sprite(g,vapor,Math.cos(a)*radius,Math.sin(a)*radius,reach*.27,a+v*.4,.32*after);
        }
      }
      for(const arc of b.arcs){
        const a=arc.angle+arc.drift*v;
        g.strokeStyle=arc.white?'#ffffff':boost?colors[this.team]:'#ffb73d';
        g.globalAlpha=after*.71;
        g.lineWidth=k*arc.width;
        g.beginPath();g.arc(0,0,reach*arc.speed,a,a+arc.span*(1-v));g.stroke();
      }
      g.restore();
    }
    if(!punch)return;
    // Hot white core, amber halo, anamorphic glint and inclined spokes.
    this.bloom(plume,x,y,r*1.34,r*1.05,punch*(heavy?.84:.6));
    this.bloom(b.flare,x,y,r*.44,r*.44,punch*.88);
    this.bloom(light,x,y,r*.31,r*.22,punch*.75);
    this.bloom(b.flare,x,y,r*2.31,r*.019,punch*.91);
    this.bloom(hot,x,y,r*1.51,r*.064,punch*.54);
    if(heavy){
      const [ax,ay]=this.project(wx+Math.cos(b.base),wy,wz+Math.sin(b.base));
      g.save();g.translate(x,y);g.rotate(Math.atan2(ay-y,ax-x));
      this.bloom(glare,0,0,r*.97,r*.034,punch*.8);
      this.bloom(cool,0,0,r*.69,r*.012,punch*.77);
      g.rotate(.87);
      this.bloom(glare,0,0,r*.79,r*.017,punch*.92);
      g.restore();
      if(age<.185){
        // Short torn tongues are clustered in loose jets instead of a wheel
        // of evenly spaced rays. Their tips detach as the shower opens.
        g.save();g.translate(x,y);
        for(let i=0;i<20;i++){
          const a=b.arcs[i],ang=a.angle,cs=Math.cos(ang),sn=Math.sin(ang);
          const end=r*(.51+a.width*.24)*(.82+u*.61);
          const tip=clamp(age/.185);
          const w=k*(replay?1.8:1.2)*a.width;
          const from=end*tip;
          g.fillStyle=i%4?'#ffaf43':'#fffde8';g.globalAlpha=(1-tip)**2*.84;
          g.beginPath();g.moveTo(cs*from+sn*w,sn*from-cs*w);g.lineTo(cs*end,sn*end);
          g.lineTo(cs*from-sn*w,sn*from+cs*w);g.fill();
        }
        g.restore();
      }
    }
  }
  debris(dt){
    const g=this.g,k=Math.max(.56,this.k),dpr=this.pixelRatio;
    const n=this.sparks.length;
    if(n)this.clip.multiplyMatrices(this.cam.projectionMatrix,this.cam.matrixWorldInverse);
    for(let i=0;i<n;i++){
      const s=this.sparks[i];
      s.t+=dt;if(s.t<0||s.t>=s.life)continue;
      const step=Math.min(s.t,dt);
      s.x+=s.vx*step;s.z+=s.vz*step;s.y+=s.vy*step;
      const floor=height(s.x,s.z)+.02;
      if(s.y<floor&&s.vy<0){
        s.y=floor;
        const hit=-s.vy;
        if(s.bounced===0&&hit>2.2&&s.size>1.44&&this.sparks.length<600){
          const a=Math.atan2(s.vz,s.vx),len=between(.13,.58);
          if(this.scuffs.length<42)this.scuffs.push({x:s.x,z:s.z,u:s.x+len*Math.cos(a),v:s.z+len*Math.sin(a),age:0,frost:s.shade===3});
          if(s.chip||s.seed<.37){
            // A brittle chip shatters on first bounce. Move children only
            // on the next frame so that they leave from the exact contact.
            for(let j=0;j<3;j++){
              const theta=a+scatter()*1.51,speed=between(1.2,7.2);
              this.sparks.push({
                x:s.x,y:floor,z:s.z,vx:Math.cos(theta)*speed,vz:Math.sin(theta)*speed,vy:R()*3.6,
                chip:false,shade:s.shade===3?3:1,tiny:true,t:0,life:between(.09,.28),
                size:between(.41,1.16),tail:between(.01,.041),bounced:1,seed:R(),spin:0,drag:3.31
              });
            }
          }
        }
        s.bounced++;
        s.vy=hit*(s.chip?.43:.36);
        s.vx*=.72;s.vz*=.72;
        if(s.bounced>3)s.life=Math.min(s.life,s.t+.055);
      }
      s.vy-=step*(s.chip?26:19.7);
      const friction=Math.exp(-step*s.drag);
      s.vx*=friction;s.vz*=friction;
      const f=clamp(1-s.t/s.life);
      // Project directly in the hot loop, avoiding two temporary arrays per
      // spark per frame on top of the canvas calls.
      V.set(s.x,s.y,s.z).applyMatrix4(this.clip);
      const x=(V.x+1)*this.w*.5,y=(1-V.y)*this.h*.5;
      if(V.z>1||V.z<0||x<-55||x>this.w+55||y<-55||y>this.h+55)continue;
      const shutter=Math.min(s.t+.003,s.tail*(s.bounced?.49:1)*(.56+.63*f));
      V.set(s.x-s.vx*shutter,s.y-s.vy*shutter,s.z-s.vz*shutter).applyMatrix4(this.clip);
      const tx=(V.x+1)*this.w*.5,ty=(1-V.y)*this.h*.5;
      const width=k*s.size*(.5+f*.71);
      const flicker=Math.sin(s.t*41+s.seed*54);
      const alpha=clamp(f*2.26)*(.86+.14*flicker);
      const shade=s.shade===3?3:f<.38?0:s.shade;
      const dx=x-tx,dy=y-ty,length=Math.max(.1,Math.hypot(dx,dy));
      const l=Math.min(this.w*.21,Math.max(width*2,length));
      const a=dx/length,b=dy/length;
      const sx=dpr*l/144,sy=dpr*width*.3;
      if(length>1){
        g.globalAlpha=alpha;
        g.setTransform(sx*a,sx*b,-sy*b,sy*a,dpr*x,dpr*y);
        if(this.mobile&&!s.chip&&width*dpr<(this.low?1.7:1.05)&&l<width*90){
          const bin=Math.max(0,Math.min(5,Math.round(Math.log2(l/width))-1));
          const tile=sparkAtlas.frames[(s.tiny?24:0)+6*shade+bin];
          g.drawImage(sparkAtlas.canvas,0,tile.y,tile.w,32,-tile.x,-16,tile.w,32);
          g.setTransform(dpr,0,0,dpr,0,0);
          continue;
        }
        g.drawImage(trails[shade],-144,-16);
        g.setTransform(dpr,0,0,dpr,0,0);
      }
      const glint=glints[shade];
      const radius=width*(s.tiny?2.64:4.08);
      this.bloom(glint,x,y,radius,radius,alpha*(s.tiny?.65:.9));
      if(s.chip){
        const angle=s.seed*46+s.t*s.spin;
        const face=Math.sin(angle*1.72);
        const size=(1.74+1.1*Math.abs(face))*width;
        g.save();g.translate(x,y);g.rotate(angle);
        // Reflecting metal flecks have one cool face and a heated edge.
        g.globalAlpha=alpha*.88*clamp((s.t-.065)*11);g.globalCompositeOperation='source-over';
        g.fillStyle=face>.6?'#ebf6ff':face>.12?'#978676':'#3b3030';
        g.beginPath();g.moveTo(-size,.2*size);g.lineTo(size*.91,-size*.49);
        g.lineTo(size*.45,size*.45);g.lineTo(-.76*size,.57*size);g.fill();
        g.globalCompositeOperation='lighter';
        this.line(-size,.21*size,size*.91,-size*.49,shade===3?'#c1f9ff':'#ff9c48',.68*width,alpha);
        g.restore();
        if(face>.86)this.bloom(glare,x,y,width*9,width*.89,alpha);
      }
    }
    for(const m of this.scuffs){
      m.age+=dt;const alpha=(1-clamp(m.age/.37))**2;
      const [x,y]=this.project(m.x,height(m.x,m.z)+.025,m.z);
      const [u,v]=this.project(m.u,height(m.u,m.v)+.025,m.v);
      if(V.z>=1)continue;
      this.line(x,y,u,v,m.frost?'#65e2ff':'#fd5a15',k*3.7,.35*alpha);
      this.line(x,y,u,v,m.frost?'#eaffff':'#ffc267',k,alpha);
      this.bloom(m.frost?cool:glare,x,y,12*k,4*k,alpha);
    }
    if(this.scuffs.length)this.scuffs=this.scuffs.filter(m=>m.age<.37);
    let kept=0;
    for(const s of this.sparks)if(s.t<s.life)this.sparks[kept++]=s;
    this.sparks.length=kept;
  }
  rimFire(a,j,cl,rr){
    // Trace the ribbon on the plane of the tilted blade. Its trailing
    // edge breaks apart when the two assemblies move away from contact.
    const h=this.heated,t=h.age,hot=clamp(1-t/(h.boost?.53:.37));
    if(!hot)return;
    const heat=h.force*hot*clamp(t*31);
    const tilt=a.tilt+(a.diving?.19:0);
    const s=Math.sin(a.dir),c=Math.cos(a.dir),sa=Math.sin(tilt),ca=Math.cos(tilt);
    const x=a.x+.67*s*sa,z=a.z+.67*c*sa;
    const y=height(a.x,a.z)+(a.alt||0)+.67*ca+Math.max(0,.82*sa-.56*ca);
    const spin=h.phase+j*Math.PI+a.dir-t*(h.replay?9.9:15.2);
    const g=this.g;
    for(let arc=0;arc<(h.boost?3:2);arc++){
      const extent=arc===0?1.64:arc===1?.94:.61;
      const start=spin+arc*2.17;
      const radius=.868+.035*arc;
      let prev=null;
      for(let i=0;i<=15;i++){
        const value=i/15;
        const angle=start+(1-value)*extent;
        const u=radius*Math.cos(angle),v=radius*Math.sin(angle);
        const wx=x+c*u+s*v*ca,wy=y-v*sa,wz=z-s*u+c*v*ca;
        const [px,py]=this.project(wx,wy,wz);
        const k=heat*(.2+.8*value);
        if(prev){
          const width=Math.max(.7,rr*.019)*(.36+.8*value);
          this.line(...prev,px,py,colors[cl],width*5.8,.21*k);
          this.line(...prev,px,py,j?'#87e9ff':'#ff9326',width*2.14,.63*k);
          this.line(...prev,px,py,'#fff4d4',width,.84*k);
        }
        if(i===15){
          this.bloom(halos[cl],px,py,rr*.49,rr*.32,k);
          this.bloom(j?cool:glare,px,py,rr*.28,rr*.082,k);
          if(arc===0)this.bloom(j?cool:glare,px,py,rr*.85,rr*.024,k);
        }
        prev=[px,py];
      }
    }
  }
  battle(dt,duel,step,drawTrails=true){
    this.begin();
    this.clock+=dt;
    const g=this.g,k=this.k;
    for(const b of this.shocks)this.airShock(b,dt);
    if(this.shocks.length)this.shocks=this.shocks.filter(b=>b.age<b.life);
    for(let j=0;j<2;j++){
      const a=j===0?duel.player:duel.enemy,cl=j===0?this.team:3;
      const {x,z}=a,y=height(x,z)+(a.alt||0)+.5,boost=a.boostTime>0;
      const [sx,sy]=this.project(x,y,z);
      const side=this.cam.matrixWorld.elements;
      const rr=Math.abs(this.project(x+.84*side[0],y,z+.84*side[2])[0]-sx);
      if(!drawTrails)continue;
      if(this.heated)this.rimFire(a,j,cl,rr);
      let q=clamp(a.rpm/8000);
      this.bloom(halos[cl],sx,sy+rr*.13,rr*1.83,rr*1.16,boost?.65:.31*q);
      for(let i=0;i<10;i++){
        let r=rr*(1+(i%5)*.042),u=i*2.54-this.clock*(i%3?9:15);
        g.strokeStyle=i%4?colors[cl]:'#fffde1';
        g.globalAlpha=q*(i%2?.42:.23);g.lineWidth=rr*(i%3?.011:.024);
        g.beginPath();g.ellipse(sx,sy-rr*.12,r,r*Math.max(.23,Math.abs(side[9])),0,u,u+.6+(i%4)*.66);g.stroke();
      }
    }
    if(this.heated){
      this.heated.age+=dt;
      if(this.heated.age>.53)this.heated=null;
    }
    for(const b of this.bursts)this.pressure(b,dt);
    if(this.bursts.length)this.bursts=this.bursts.filter(b=>b.age<.77);
    this.debris(dt);
    g.globalAlpha=1;
  }
}
