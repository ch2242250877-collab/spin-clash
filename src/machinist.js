import * as T from 'three';

const rad=Math.PI/180;
const coordinate=(a,r)=>[r*Math.cos(a*rad),-r*Math.sin(a*rad)];

// Nonuniform patina over the existing brushed normal/roughness map.
// All swatches are neutral enough to accept paint from the custom picker.
function stain(kind) {
  const size=512, pixels=new Uint8Array(size*size*4);
  let seed=[195713,23708,93051][kind];
  const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  const field=Float32Array.from({length:65536},rand);
  const noise=(x,y,step)=>{
    x/=step;y/=step;
    const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j,mask=size/step-1;
    const a=(i&mask),b=(i+1&mask),c=(j&mask)<<8,d=(j+1&mask)<<8;
    return ((1-u)*field[c+a]+u*field[c+b])*(1-v)+((1-u)*field[d+a]+u*field[d+b])*v;
  };
  const clamp=x=>Math.min(255,Math.max(0,Math.floor(x)));
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const n=noise(x,y,16)*.24+noise(x,y,8)*.28+noise(x,y,4)*.29+rand()*.19;
    const i=(y*size+x)*4;
    let r,g,b;
    if(kind===2){
      const vein=noise(x,y,64)*.62+noise(x,y,32)*.38;
      const ripple=2*Math.PI*y/size*62+vein*13+n*1.7;
      const cut=1-((1+Math.sin(ripple))*.5)**7;
      r=137+46*cut+72*n;g=r-8;b=r-17;
    }else{
      const oxide=Math.min(1,Math.max(0,(n-.61)*6.5));
      const level=153+rand()*27+n*72;
      r=level-oxide*(kind?179:58);
      g=level-oxide*(kind?62:146);
      b=level-oxide*(kind?-10:154);
      if(n<.263){r=250;g=244;b=230;}
    }
    pixels[i]=clamp(r);pixels[i+1]=clamp(g);pixels[i+2]=clamp(b);pixels[i+3]=255;
  }
  if(!kind)for(let j=0;j<620;j++){
    const length=1+rand()**4*42;
    const a=rand()*Math.PI*2,x=rand()*size,y=rand()*size;
    for(let i=0;i<length;i++){
      if(rand()<.21)continue;
      const px=(x+i*Math.cos(a))&511,py=(y+i*Math.sin(a))&511;
      pixels.set([252,250,236],4*((py<<9)+px));
      pixels.set([61,52,43],4*(((py+1&511)<<9)+px));
    }
  }
  const tex=new T.DataTexture(pixels,size,size);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
  tex.generateMipmaps=true;tex.needsUpdate=true;
  return tex;
}
let chips,oxide,walnut;
export function foundryFinish(skin,{red,gold,silver,steel}) {
  if(skin===6){
    chips??=stain(0);
    for(const m of [red,gold,steel,silver])m.material.map=chips;
  }else{
    oxide??=stain(1);walnut??=stain(2);
    for(const m of [gold,silver,steel])m.material.map=oxide;
    red.material.map=walnut;
  }
}

function rivet({ring,black,silver},a,r,y,s=.025,head=silver) {
  const [x,z]=coordinate(a,r);
  ring(black,[[s*1.24,y-.011],[s*1.24,y+.001],[s,y+.003]],10,0,360,false,x,z);
  ring(head,[[s,y],[s,y+.006],[s*.74,y+.012],[0,y+.014]],9,a,360,false,x,z);
}
function conduit(ring,m,r,y,w,segments,start,sweep){
  const path=[];
  for(let i=0;i<=8;i++){
    const a=i*Math.PI/4;
    path.push([r+w*Math.cos(a),y+w*Math.sin(a)]);
  }
  ring(m,path,segments,start,sweep);
}

// All shoulders originate on their own interchangeable blade. The first
// four numbers per mount are bolt count, angular offset, lean and slope.
const mounts=[
  [3, -8, 15, .218], [6, 0,0,.212], [8,-4,30,.228],
  [6,-10,13,.202], [4,0,0,.202], [6,-9,24,.202],
  [4,-18,6,.202], [2,-23,17,.202]
];
export function bladeKit(skin,rim,type,kit,assign) {
  const {ring,plate,red,black,gold,steel,carbon,light,silver}=kit;
  const [count,phase,lean,slope]=mounts[rim?rim+2:type];
  const arc=(a,r)=>phase+a+lean*(r-.44)/.36;
  const piece=(m,coords,y,h,b=.003)=>plate(m,count,coords.map(([a,r])=>[arc(a,r),r]),y,h,b,slope);
  const stud=(a,r,y,w,m)=>{
    for(let i=0;i<count;i++){
      assign(5+i);
      rivet(kit,arc(a,r)+360*i/count,r,y+slope*(.94-r),w,m);
    }
  };
  if(skin===5){
    // Forked titanium power buses. Split the conductors around a recessed
    // insulator so the cyan line stays narrow against the polished bevels.
    piece(carbon,[[-10,.413],[-12,.58],[-8,.697],[0,.797],[9,.722],[11,.549],[7,.448]],.813,.045,.006);
    piece(steel,[[-10,.43],[-10,.564],[-6,.667],[0,.778],[8,.706],[9,.57],[5,.45]],.859,.012);
    piece(black,[[-6,.448],[-7,.59],[0,.745],[5,.655],[6,.485]],.874,.009);
    piece(silver,[[-9,.448],[-9,.554],[-5,.646],[-4,.607],[-6,.51],[-5,.459]],.874,.011);
    piece(light,[[-4,.472],[-4,.58],[0,.705],[1,.636],[-1,.575],[-1,.471]],.885,.004,.001);
    piece(light,[[2,.473],[2,.557],[3,.588],[4,.501],[4,.473]],.885,.004,.001);
    for(let i=0;i<3;i++){
      const r=.51+.042*i;
      piece(silver,[[6,r],[6,r+.013],[9,r+.025],[9,r+.012]],.875,.005,.001);
    }
  } else if(skin===6){
    // Thick welded wear shoes, exposed bolt heads, ragged paint chips and
    // a stencilled hazard bar. The shoes travel with their blade in a burst.
    const flank=[[-11,.425],[-14,.53],[-10,.719],[-6,.786],[7,.777],[11,.7],[13,.55],[8,.445]];
    piece(carbon,flank,.811,.05,.008);
    piece(silver,[[-10,.43],[-13,.54],[-9,.71],[-5,.782],[6,.77],[10,.691],[12,.551],[7,.45]],.86,.009,.005);
    piece(red,[[-10,.437],[-12,.535],[-8,.701],[-5,.772],[5,.763],[9,.687],[11,.554],[6,.458]],.869,.01,.004);
    piece(gold,[[-12,.535],[-9,.661],[10,.639],[11,.554],[6,.558]],.883,.003,.001);
    for(let j=0;j<3;j++){
      const a=5.7*j-10;
      piece(black,[[a,.551],[a+4,.642],[a+6.3,.639],[a+2.8,.554]],.887,.003,.001);
    }
    piece(silver,[[-8,.703],[-3.7,.694],[-6,.701],[-4,.714],[-5.1,.727],[-4.8,.744],[-1,.77],[-5,.776]],.884,.002,0);
    piece(steel,[[8,.469],[8,.502],[6.3,.48],[5,.496],[4,.474],[.9,.454],[6,.454]],.884,.002,0);
    stud(-6,.49,.885,.02);stud(4,.496,.885,.02);
    stud(0,.707,.886,.036);
  } else {
    // Cast copper pipe saddles and brass couplers around exposed flywheels.
    piece(carbon,[[-10,.418],[-13,.574],[-11,.667],[-4,.728],[5,.733],[10,.644],[10,.511],[6,.444]],.81,.043,.008);
    piece(gold,[[-10,.437],[-11,.586],[-8,.659],[-2,.71],[4,.711],[9,.631],[8,.51],[4,.446]],.856,.011,.005);
    piece(red,[[-8,.448],[-9,.576],[-6,.643],[-1,.695],[3,.697],[7,.62],[6,.524],[2,.461]],.869,.004);
    for(let j=0;j<count;j++){
      assign(5+j);
      const start=arc(0,.575)+360*j/count;
      const y=.881+slope*(.94-.575);
      conduit(ring,silver,.575,y,.023,10,start-20,38);
      for(const k of [-16,11])conduit(ring,gold,.575,y,.029,2,start+k,4);
      if(count<=4)conduit(ring,steel,.635,y-.019,.016,9,start-15,33);
    }
    stud(0,.487,.878,.021,gold);stud(1,.656,.88,.025,gold);
  }
}

// A genuine open escapement. Teeth, band, spokes and axle are independent
// extrusions. Off-axis gears use local coordinates for their pitch circles.
function gear(kit,x,z,y,r,teeth,material,phase){
  const {ring,plate,black,steel,gold,light}=kit;
  const extrude=(n,outline,b,h,bevel)=>{
    const from=material.p.length;
    plate(material,n,outline.map(([a,d])=>[a,d*r]),y+b,h,bevel,0,true,phase);
    for(let j=from;j<material.p.length;j+=3){
      material.p[j]+=x;material.p[j+2]+=z;
    }
  };
  const shaft=(m,profile,n=32)=>ring(m,profile.map(([d,h])=>[d*r,y+h]),n,phase,360,false,x,z);
  shaft(material,[[.86,-.005],[.86,.013],[.83,.017],[.658,.017],[.624,.013],[.624,-.005]],teeth*2);
  shaft(steel,[[.817,.017],[.813,.018],[.78,.018],[.778,.017]],teeth*2);
  const da=360/teeth;
  extrude(teeth,[[-da*.29,.817],[-da*.19,.99],[da*.16,.99],[da*.27,.817]],-.004,.016,.0017);
  extrude(5,[[-14,.19],[-4,.49],[0,.675],[10,.68],[6,.4],[13,.19]],-.004,.014,.002);
  shaft(material,[[.265,-.004],[.265,.014],[.22,.019],[0,.019]],16);
  shaft(black,[[.17,.019],[.15,.021],[0,.021]],12);
  shaft(gold,[[.114,.021],[.108,.024],[0,.025]],10);
  if(r>.12)shaft(light,[[.065,.025],[.055,.027],[0,.027]],12);
}

export function machineCrown(skin,type,kit){
  const {ring,plate,steel,black,carbon,silver,red,gold,dark,light,lens}=kit;
  const h=[1.13,1.135,1.12][type];
  // All three faces seat on the same bayonet and end at the stock height.
  ring(carbon,[[.345,.957],[.394,.972],[.416,.985],[.41,1.004],[.367,1.018],[0,1.018]],48);
  if(skin===5){
    ring(red,[[.398,.973],[.426,.984],[.425,1.009],[.386,1.04],[.309,1.058],[.28,1.043]],12,15,360,true);
    ring(silver,[[.422,.997],[.428,1.004],[.402,1.025],[.389,1.032]],12,15,360,true);
    ring(steel,[[.349,1.02],[.361,1.047],[.332,1.065],[.29,1.068],[.274,1.04]],48);
    ring(dark,[[.294,1.013],[.292,1.051],[.274,1.059],[0,1.059]],64);
    ring(black,[[.283,1.05],[.289,1.061],[.276,1.065],[.218,1.066],[.213,1.058]],64);
    ring(light,[[.283,1.063],[.283,1.066],[.275,1.068],[.268,1.067]],64);
    for(let j=0;j<3;j++){
      const a=120*j;
      ring(carbon,[[.335,1.024],[.391,1.019],[.39,1.038],[.361,1.064],[.32,1.074],[.305,1.055]],6,a-24,48);
      ring(light,[[.384,1.038],[.361,1.065],[.351,1.068],[.347,1.061]],5,a-13,26);
      ring(silver,[[.387,1.027],[.393,1.04],[.376,1.053],[.357,1.054]],5,a+31,54);
      ring(light,[[.214,1.06],[.218,1.069],[.207,1.071],[.197,1.065]],12,a+5,86);
      ring(gold,[[.181,1.061],[.181,1.064],[.169,1.067],[.167,1.062]],8,a-28,75);
    }
    plate(silver,24,[[-1.25,.231],[-1.25,.255],[1.25,.255],[1.25,.231]],1.066,.003,0);
    ring(steel,[[.145,1.052],[.156,1.065],[.153,1.081],[.128,1.095],[.088,1.095]],6,0,360,true);
    ring(black,[[.128,1.087],[.128,1.092],[.118,1.097],[0,1.097]],6,0,360,true);
    ring(light,[[.103,1.097],[.102,1.102],[.079,1.103],[.075,1.098]],6,0,360,true);
    ring(dark,[[.063,1.093],[.061,1.105],[.053,1.109],[0,1.109]],6,0,360,true);
    ring(light,[[.036,1.107],[.031,1.111],[0,1.113]],6,0,360,true);
    ring(lens,[[.288,1.065],[.28,1.08],[.253,1.092],[.15,h-.006],[0,h]],64);
  } else if(skin===6){
    ring(steel,[[.388,.976],[.426,.989],[.416,1.018],[.369,1.035],[.319,1.039],[.298,1.02]],20,9,360,true);
    ring(black,[[.321,1.01],[.317,1.032],[.297,1.038],[0,1.04]],32);
    // Four mismatched skid plates sit above a grilled air inlet.
    for(let i=0;i<4;i++){
      const a=i*90+11;
      ring(i===2?gold:red,[[.291,1.015],[.393,1.016],[.389,1.039],[.347,1.064],[.286,1.065],[.269,1.047],[.268,1.016]],6,a,83,true);
      ring(silver,[[.391,1.021],[.395,1.03],[.387,1.044],[.375,1.049]],6,a+1,81,true);
      for(const b of [14,69])rivet(kit,a+b,.314,1.065,.023);
      for(let k=0;k<3;k++)ring(black,[[.358,1.054],[.348,1.065],[.307,1.066],[.294,1.063]],1,a+31+k*8,4);
    }
    ring(silver,[[.24,1.033],[.269,1.05],[.264,1.072],[.245,1.077],[.219,1.07],[.216,1.042]],8,22.5,360,true);
    ring(gold,[[.213,1.041],[.208,1.052],[0,1.052]],24);
    ring(black,[[.193,1.05],[.189,1.054],[0,1.054]],24);
    for(let i=-3;i<=3;i++){
      const y=i*.048, l=Math.sqrt(.046-y*y);
      plate(i===-2||i===2?light:steel,1,[[-l,y-.012],[l,y-.012],[l,y+.012],[-l,y+.012]],1.055,.017,.003,0,false,26);
    }
    ring(carbon,[[.134,1.055],[.149,1.079],[.137,1.087],[0,1.087]],6,0,360,true);
    ring(gold,[[.124,1.082],[.13,1.095],[.116,1.101],[.076,1.101],[.075,1.089]],6,0,360,true);
    ring(silver,[[.078,1.088],[.078,h-.009],[.062,h],[.034,h],[.028,h-.01]],6,30,360,true);
    ring(black,[[.028,h-.013],[.031,h-.009],[0,h-.009]],6,30,360,true);
  } else {
    ring(steel,[[.372,.962],[.416,.983],[.417,1.011],[.401,1.028],[.326,1.037],[.303,1.019]],48);
    ring(gold,[[.411,.996],[.427,1.003],[.426,1.014],[.417,1.019]],72);
    ring(red,[[.353,1.015],[.393,1.027],[.382,1.048],[.36,1.062],[.3,1.065],[.287,1.024]],48);
    ring(black,[[.296,1.006],[.296,1.025],[0,1.026]],48);
    ring(silver,[[.289,1.039],[.314,1.055],[.312,1.084],[.303,1.094],[.28,1.094],[.271,1.083],[.271,1.018]],64);
    ring(gold,[[.304,1.09],[.303,1.098],[.295,1.102],[.28,1.1],[.276,1.093]],64);
    plate(gold,12,[[-2,.315],[-1,.356],[1,.356],[2,.315]],1.064,.006,.001);
    plate(silver,24,[[-.75,.316],[-.75,.339],[.75,.339],[.75,.316]],1.065,.003,0,0,true,7.5);
    for(let i=0;i<6;i++){
      const a=i*60;
      conduit(ring,silver,.384,1.045,.017,9,a+6,48);
      rivet(kit,a,.369,1.055,.024,gold);
    }
    gear(kit,-.09,.026,1.046,.174,19,gold,6);
    gear(kit,.145,-.074,1.046,.103,12,silver,10);
    gear(kit,.125,.119,1.036,.079,9,gold,4);
    // Blued steel hands and a counterweight cross above the escapement.
    plate(black,1,[[-.048,-.021],[.184,-.021],[.235,0],[.184,.021],[-.048,.021]],1.078,.006,.002,0,false,38);
    plate(light,1,[[-.021,-.005],[.198,-.006],[.22,0],[.198,.006],[-.021,.005]],1.087,.003,0,0,false,38);
    plate(gold,1,[[-.057,-.015],[.133,-.021],[.174,0],[.133,.021],[-.057,.015]],1.092,.006,.002,0,false,131);
    ring(steel,[[.048,1.075],[.051,h-.015],[.04,h-.01],[0,h-.01]],16);
    ring(gold,[[.032,h-.01],[.032,h-.004],[.024,h],[0,h]],16);
  }
}
