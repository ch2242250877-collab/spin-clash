import * as T from 'three';

let scars;
// Planar transfer mask for the entire assembled top. All pieces share one
// projection, so a fracture crossing a bevel continues on the adjacent part
// and the broken pattern remains attached when that part is ejected.
function distress(){
  const n=512, rgba=new Uint8Array(4*n*n);
  let seed=0x39ad91;
  const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  const jitter=()=>rand()-.5;
  // R soot/dents, G exposed bare metal, B fractured lacquer, A hot seam.
  function brush(x,y,width,channel,intensity,noise=0){
    const r=width+.5;
    for(let j=Math.max(0,Math.floor(y-r));j<=Math.min(n-1,y+r);j++)
      for(let i=Math.max(0,Math.floor(x-r));i<=Math.min(n-1,x+r);i++){
        const d=(x-i)**2+(y-j)**2;
        if(d>r*r) continue;
        const k=(j*n+i)*4+channel;
        const value=Math.min(1,(r*r-d)/r/r*2.2)*intensity*(1-noise*rand());
        rgba[k]=Math.max(rgba[k],Math.min(255,255*value));
      }
  }
  // A gouge has a recessed face and a fine raised, reflective lip.
  for(let i=0;i<100;i++){
    const a=rand()*6.2832, r=56+191*Math.sqrt(rand());
    const cx=256+Math.cos(a)*r, cy=256+Math.sin(a)*r;
    const dir=a+jitter()*2.45, c=Math.cos(dir), s=Math.sin(dir);
    const size=rand()**3;
    for(let j=0;j<3+5*size;j++){
      const d=jitter()*(9+32*size), off=jitter()*42;
      const l=4+rand()*(26+63*size);
      const w=.38+rand()**4*(.7+2.9*size);
      for(let k=0;k<l;k++){
        const x=cx+c*(off+k)-s*d, y=cy+s*(off+k)+c*d;
        const width=w*Math.sin(k/l*Math.PI);
        brush(x,y,width*1.26,0,.96,.19);
        brush(x-s*w,y+c*w,width*.83,1,.92,.41);
      }
    }
  }
  function crack(x,y,a,len,width,bifurcate){
    let segment=0, dx=0,dy=0, turn=0;
    for(let i=0;i<len;i++){
      if(segment--<=0){
        segment=2+rand()*13;
        turn=.34*turn+jitter()*1.75;
        dx=Math.cos(a+turn);dy=Math.sin(a+turn);
        if(bifurcate && rand()<.24)
          crack(x,y,a+(rand()<.5?-1:1)*(.42+rand()*.79),len*(.12+.28*rand()),width*.45,false);
      }
      x+=dx; y+=dy;
      const w=width*(1-.78*i/len)*(.77+.33*rand());
      brush(x,y,w*3.1,0,.64,.49);
      brush(x+dy*w,y-dx*w,w*.87,1,.9,.25);
      brush(x,y,w,2,1,.02);
      brush(x,y,w*.44,3,.97,.18);
    }
  }
  for(const [a,len,w] of [[.16,228,4.9],[1.15,108,2.5],[1.94,188,4.3],[3.5,302,5.4],[4.68,142,3.2],[5.34,112,2.2]]){
    const c=Math.cos(a),s=Math.sin(a);
    // Rough divots and torn paint at each point of contact.
    for(let j=0;j<102;j++){
      const depth=rand()**1.76*78, flank=jitter()*(77-depth*.57);
      const x=256+c*(237-depth)-s*flank, y=256+s*(237-depth)+c*flank;
      const size=(.25+rand()**2*w*1.29)*(1-depth*.008);
      brush(x,y,size*1.8,0,.94,.25);
      brush(x-s*.8,y+c*.8,size*.96,1,.89,.47);
    }
    crack(256+247*c,256+247*s,a+Math.PI+jitter()*.51,len,w,true);
  }
  const map=new T.DataTexture(rgba,n,n);
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return map;
}

// Each detachable part uses one draw, even when it has many coatings. The
// original die-cast metal, rubber and emissive inserts are baked per vertex.
function coated(alloy,loss){
  scars??=distress();
  const mat=new T.MeshStandardMaterial({
    vertexColors:true,roughnessMap:alloy,metalness:1,
    aoMap:alloy,aoMapIntensity:.77,bumpMap:alloy,bumpScale:.0021
  });
  mat.name='Distressed alloy';
  mat.onBeforeCompile=shader=>{
    shader.uniforms.hpLoss=loss;
    shader.uniforms.scars={value:scars};
    const common=`
      uniform float hpLoss;
      varying vec3 vStamp;
      varying vec2 vFinish;
      varying vec3 vInsert;
    `;
    shader.vertexShader=common+`
      attribute vec2 finishRM;
      attribute vec3 insertRGB;
      attribute vec4 stamp;
      attribute vec3 impactDent;
    `+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vFinish=finishRM;
      vInsert=insertRGB;
      vStamp=stamp.xyw;
      transformed += impactDent * smoothstep(stamp.z, 1.0, hpLoss);
    `);
    shader.fragmentShader=common+'uniform sampler2D scars;\n'+shader.fragmentShader
      .replace('#include <metalnessmap_fragment>',`
        #include <metalnessmap_fragment>
        vec4 mark=texture2D(scars,vStamp.xy)*vStamp.z;
        float rim=smoothstep(.20,.455,length(vStamp.xy-.5));
        float damage=hpLoss*(.75+.25*rim);
        float abrasion=smoothstep(.0,.67,damage);
        float split=smoothstep(.24,.91,hpLoss);
        float soot=mark.r*abrasion;
        float raw=mark.g*abrasion*(.49+.36*hpLoss);
        float cut=mark.b*split;
        float hot=mark.a*smoothstep(.56,1.,hpLoss);
        diffuseColor.rgb*=1.-.48*damage-.39*damage*rim;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.018,.014,.012),soot*.95);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.81,.84,.88),raw*.91);
        diffuseColor.rgb*=1.-cut*.98;
        roughnessFactor=mix(roughnessFactor*vFinish.x,.67,damage*.48+soot*.48);
        roughnessFactor=mix(roughnessFactor,.30,raw);
        metalnessFactor=mix(vFinish.y,.78,raw)*(1.-.7*cut);
        totalEmissiveRadiance=vInsert*(1.-.87*hpLoss)*(1.-cut);
        totalEmissiveRadiance+=vec3(.078,.087,.094)*raw;
        totalEmissiveRadiance+=vec3(4.7,.31,.011)*hot + vec3(.34,.014,.001)*hot*soot;
      `);
  };
  return mat;
}

function kind(id){
  return id<5 ? ['tip','ring','core','cap','ring'][id] : id<13 ? 'blade' : 'chip';
}

export function prepareDamage(disc){
  const source=disc.children.slice();
  const slots=[];
  // Count first to keep this allocation bounded even on mobile.
  for(const {geometry:g} of source){
    const ids=g.userData.assembly;
    for(let i=0;i<ids.length;i++){
      const slot=slots[ids[i]]??={n:0,m:0,at:0,offset:0};
      slot.n++;
    }
    for(const i of g.index.array) slots[ids[i]].m++;
  }
  const loss={value:0};
  const material=coated(source[0].material.roughnessMap,loss);
  for(const slot of slots) if(slot){
    const g=slot.g=new T.BufferGeometry();
    for(const [key,size] of [['position',3],['normal',3],['color',3],['uv',2],['finishRM',2],['insertRGB',3],['stamp',4],['impactDent',3]]){
      slot[key]=new Float32Array(size*slot.n);
      g.setAttribute(key,new T.BufferAttribute(slot[key],size));
    }
    slot.idx=new Uint16Array(slot.m);
    g.setIndex(new T.BufferAttribute(slot.idx,1));
  }
  const angle=disc.userData.type*1.3+(disc.userData.enemy?2.9:0);
  const c=Math.cos(angle),s=Math.sin(angle);
  for(const {geometry:g,material:m} of source){
    const ids=g.userData.assembly;
    const p=g.attributes.position.array,normal=g.attributes.normal.array;
    const uv=g.attributes.uv?.array,tint=g.attributes.color?.array;
    const remap=new Uint16Array(ids.length);
    for(let i=0;i<ids.length;i++){
      const slot=slots[ids[i]], j=remap[i]=slot.at++, a=j*3, b=i*3;
      const x=p[b],y=p[b+1],z=p[b+2];
      slot.position[a]=x;slot.position[a+1]=y;slot.position[a+2]=z;
      slot.normal[a]=normal[b];slot.normal[a+1]=normal[b+1];slot.normal[a+2]=normal[b+2];
      slot.uv[j*2]=uv?uv[i*2]:x;
      slot.uv[j*2+1]=uv?uv[i*2+1]:z;
      const shadow=tint?tint[b]:1;
      slot.color[a]=m.color.r*shadow;slot.color[a+1]=m.color.g*shadow;slot.color[a+2]=m.color.b*shadow;
      slot.finishRM[j*2]=m.roughness;slot.finishRM[j*2+1]=m.metalness;
      const brightness=m.emissiveIntensity*(m.toneMapped?1:2);
      slot.insertRGB[a]=m.emissive.r*brightness;
      slot.insertRGB[a+1]=m.emissive.g*brightness;
      slot.insertRGB[a+2]=m.emissive.b*brightness;
      const u=c*x-s*z, v=s*x+c*z;
      slot.stamp[j*4]=.5+.46*u+.042*(y-.77);
      slot.stamp[j*4+1]=.5+.46*v-.073*(y-.77);
      slot.stamp[j*4+3]=.17+.83*Math.min(1,Math.max(0,(y-.425)*3.87));
      // Compress the striking edge near several dents as the rotor weakens.
      // Coincident vertices get the same displacement across material joins.
      const first=Math.max(0,1-(((u-.97)**2+(v-.16)**2)*17));
      const second=Math.max(0,1-(((u+.895)**2+(v+.336)**2)*25));
      const third=Math.max(0,1-(((u+.34)**2+(v-.88)**2)*19));
      const crush=.139*first+.16*second+.093*third;
      slot.stamp[j*4+2]=first>0?.21:second>0?.44:.57;
      slot.impactDent[a]=-x*crush;
      slot.impactDent[a+1]=-.084*first+.094*second-.069*third;
      slot.impactDent[a+2]=-z*crush;
    }
    for(const i of g.index.array){
      const slot=slots[ids[i]];
      slot.idx[slot.offset++]=remap[i];
    }
  }
  const parts=[];
  disc.clear();
  slots.forEach(({g},id)=>{
    g.computeBoundingBox();
    const part=new T.Mesh(g,material);
    g.boundingBox.getCenter(part.position);
    g.translate(-part.position.x,-part.position.y,-part.position.z);
    g.computeBoundingSphere();
    part.userData={kind:kind(id),radius:g.boundingSphere.radius,assembly:id};
    part.name=kind(id)+'-'+id;
    parts.push(part);
    disc.add(part);
  });
  return {
    parts,
    wear(hp=100){loss.value=Math.min(1,Math.max(0,1-hp*.01))},
    dispose(){
      for(const part of parts)part.geometry.dispose();
      material.dispose();
    }
  };
}
