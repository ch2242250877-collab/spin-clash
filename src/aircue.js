import * as T from 'three';
import {VOLCANO,STORM,bowlY,rampY} from './airfield.js';

// Two pools, one per fighter. Only the mechanical element that actually
// applied a launch impulse answers it. Pure camera turns reuse the meshes.
function ribbon(color,extent,point){
  const g=new T.PlaneGeometry(1,1,32,3),p=g.attributes.position;
  const colors=[];
  for(let i=0;i<p.count;i++){
    const u=i%33/32,v=(i/33|0)/3;
    const [a,r,h]=point(u,v);
    p.setXYZ(i,Math.sin(a)*r,h+extent*v,Math.cos(a)*r);
    const k=Math.sin(u*Math.PI)**.54*(v===0||v===1?.04:1);
    colors.push(k,k,k);
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const m=new T.MeshBasicMaterial({color,side:T.DoubleSide,toneMapped:false,transparent:true,
    vertexColors:true,blending:T.AdditiveBlending,depthWrite:false});
  m.forceSinglePass=true;
  const band=new T.Mesh(g,m);band.renderOrder=5;
  return band;
}
function build(source){
  const node=new T.Group();
  if(source==='ramp'){
    for(const edge of [0,1]){
      node.add(ribbon(0xff9b44,.02,(u,v)=>{
        const a=(u-.5)*.555,r=VOLCANO.inner+(v*(edge?.57:.48))*(edge?1:-1);
        return [a,r,bowlY(r,0)+rampY(r,Math.abs(a))+.092];
      }));
    }
  }else{
    const radius=source==='eye'?STORM.eye-.15:(STORM.inner+STORM.outer)*.5;
    node.add(ribbon(0x64ffef,.015,(u,v)=>{
      const a=(u-.5)*2.68/radius,r=radius+(v-.5)*.73;
      return [a,r,bowlY(r,0)+.21];
    }));
    for(let j=0;j<3;j++){
      const m=ribbon(0xb1faf5,.07,(u,v)=>{
        const a=(j-1)*.72/radius+(source==='eye'?1:-1)*u*1.1/radius;
        const r=radius-.48*u+.23*Math.sin(Math.PI*u);
        return [a,r,bowlY(radius,0)+.2+u*u*(j===1?1.48:1.16)];
      });
      node.add(m);
    }
  }
  return node;
}
export class LiftCue{
  constructor(scene){this.scene=scene;this.cache=new Map();this.on=[]}
  clear(){for(const q of this.on)q.node.visible=false;this.on=[]}
  fire(event,now){
    const {source,x,z,actor}=event;
    if(!source)return;
    const key=actor+source;
    if(!this.cache.has(key)){
      const node=build(source);this.scene.add(node);this.cache.set(key,node);
    }
    const node=this.cache.get(key);
    const phase=Math.atan2(x,z),hot=source==='ramp';
    const angle=hot?Math.PI*.5*(.5+Math.floor(phase*2/Math.PI)):phase;
    this.on=this.on.filter(q=>q.node!==node);
    this.on.push({node,angle,hot,start:now});
    this.tick(now);
  }
  tick(now){
    for(let i=this.on.length-1;i>=0;i--){
      const {node,hot,angle,start}=this.on[i],u=(now-start)/(hot?.32:.44);
      node.visible=u<1;
      if(!node.visible){this.on.splice(i,1);continue}
      node.rotation.y=angle+(hot?0:u*.085);
      node.children.forEach((m,j)=>{
        const air=!hot&&j>0;
        m.material.opacity=(air?.8:1.15)*(1-u)**1.58;
        m.position.y=air?u*1.28:0;
      });
    }
  }
}
