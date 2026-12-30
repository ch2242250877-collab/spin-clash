// One seamless pair of small textures per course. The same corrosion mask drives
// albedo, surface relief (R), roughness (G) and exposed metal (B).
import * as T from 'three';
const sheets=[];
const clamp=v=>Math.max(0,Math.min(1,v));
const smooth=t=>t*t*(3-2*t);
function tile(source,color){
  const t=new T.CanvasTexture(source);
  t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=2;
  if(color)t.colorSpace=T.SRGBColorSpace;
  return t;
}
export function surface(type){
  if(sheets[type])return sheets[type];
  const size=256,mask=new Float32Array(size*size);
  let seed=1531*type;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  // Periodic value noise, from mill scale up to patches of oxide.
  for(const [cells,gain] of [[4,.44],[8,.26],[16,.20],[32,.19],[64,.18],[128,.15]]){
    const field=Float32Array.from({length:cells*cells},()=>random()-.5);
    for(let j=0;j<size;j++){
      const v=cells*j/size,y=v|0,b=smooth(v-y),p=y*cells,q=((y+1)%cells)*cells;
      for(let i=0;i<size;i++){
        const u=cells*i/size,x=u|0,a=smooth(u-x),z=(x+1)%cells;
        mask[j*size+i]+=gain*((field[p+x]*(1-a)+field[p+z]*a)*(1-b)+(field[q+x]*(1-a)+field[q+z]*a)*b);
      }
    }
  }
  function blank(){
    const c=document.createElement('canvas');c.width=c.height=size;
    return c.getContext('2d');
  }
  const coat=blank(),orm=blank(),a=coat.createImageData(size,size),b=orm.createImageData(size,size);
  const clean=type===3||type===6||type===7,rusted=type===4;
  const oxide=rusted?[203,87,37]:[62,182,159];
  for(let y=0;y<size;y++){
    const lathe=(random()-.5)*(clean?22:11);
    for(let x=0;x<size;x++){
      const i=y*size+x,p=4*i,grain=random()-.5;
      const noise=mask[i]+grain*(clean?.09:.22);
      const pit=clean?0:smooth(clamp((noise-(rusted?.048:.105))*6.2));
      const light=232+lathe+noise*(clean?50:124)+grain*(clean?18:42);
      for(let k=0;k<3;k++)a.data[p+k]=light+(oxide[k]-light)*pit;
      b.data[p]=135+noise*(clean?18:87)+lathe-pit*46;
      b.data[p+1]=(clean?154:rusted?204:167)+noise*119+lathe+pit*38;
      b.data[p+2]=250-pit*155;
      a.data[p+3]=b.data[p+3]=255;
    }
  }
  coat.putImageData(a,0,0);orm.putImageData(b,0,0);
  for(let i=0;i<(clean?68:160);i++){
    const x=random()*size,y=random()*size,dx=(random()-.5)*63,dy=(random()-.5)*23;
    for(const ctx of [coat,orm]){
      ctx.lineWidth=.35+random()*.9;
      ctx.strokeStyle=ctx===coat?(i%3?'#ffffffb3':'#34241567'):'#5d6aff91';
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+dx,y+dy);ctx.stroke();
    }
  }
  const map=tile(coat.canvas,true),ormMap=tile(orm.canvas,false);
  const floor=ormMap.clone();floor.repeat.set(5,5);
  return sheets[type]={map,orm:ormMap,floor};
}

// Reproject lathed rings and tiny fasteners at the same physical scale.
// A slanted projection also gives the vertical edges a grain.
export function mill(g){
  const {position:p,uv}=g.attributes;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    uv.setXY(i,(x+y*.67)*.46,(z+y*.74)*.46);
  }
  return g;
}
export function finishMetal(m,type){
  const detail=type>=3?surface(type):null;
  if(!!m.map!==!!detail)m.needsUpdate=true;
  m.map=detail?.map??null;
  m.roughnessMap=m.metalnessMap=detail?.orm??null;
  return m;
}
