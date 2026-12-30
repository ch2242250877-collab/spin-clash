import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const PI=Math.PI, TAU=2*PI, V=(x,y,z)=>new T.Vector3(x,y,z);
const steel=0xa3adb5,chrome=0xd3dce3,titanium=0x647182,iron=0x30343a,
      oil=0x12161c,foil=0x090b10,bronze=0xb87332,gold=0xefbc6e;
const factory=[
 [0xb5b7bb,0xb4201f,0xed5422], [0xcf111d,0xe6e8ea,0xff6833],
 [0xf39228,0x303339,0xffc74b], [0x293d5a,0x7098ac,0x44ecff],
 [0x516072,0xbfc5ce,0x36edff], [0x747447,0xe5731c,0xff9c36],
 [0xa76c38,0xe6b669,0xe7ab32]
];
const refinish=[null,[0x382f2b,0xf6b632,0xffbc44],[0x1559ce,0xc3daff,0x46bfff],
 [0x039788,0x0c4952,0x2cffca],[0x7a32c5,0xe154a5,0xff75fa],
 [0xe6e5dd,0xbc2136,0xff4d57],[0xbf5831,0x392523,0xff8a45]];

// A shallow, directional mill pattern, oxidised brass and worn enamel. The
// red channel drives surface relief independently of the specular roughness.
let skins;
function surface(kind){
 const n=256, rgb=new Uint8Array(n*n*4),relief=new Uint8Array(rgb.length);
 let seed=14751;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const noise=Float32Array.from({length:n*n},rand);
 const sample=(x,y,size)=>{
   x/=size;y/=size;
   const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j,m=n/size-1;
   const a=i&m,b=(i+1)&m,c=(j&m)<<8,d=((j+1)&m)<<8;
   return (noise[c+a]*(1-u)+noise[c+b]*u)*(1-v)+(noise[d+a]*(1-u)+noise[d+b]*u)*v;
 };
 for(let y=0;y<n;y++){
   const cut=rand();
   for(let x=0;x<n;x++){
     const i=(y*n+x)*4,f=rand(),grain=f*.57+cut*.43;
     const dirt=sample(x,y,16)*.28+sample(x,y,8)*.31+sample(x,y,4)*.17+sample(x,y,2)*.1+f*.14;
     const oxide=Math.max(0,Math.min(1,(dirt-.555)*7.4));
     const l=215+39*grain;
     let r=l,g=l,b=l,depth=140+40*grain;
     if(kind===1){
       r-=oxide*102;g-=oxide*173;b-=oxide*181;depth-=oxide*80;
       if(dirt<.275){r=146;g=151;b=154;depth-=50}
     }else if(kind===2){r-=oxide*149;g-=oxide*59;b-=oxide*29;depth-=oxide*41;}
     else if(kind===3){
       // Moulded rubber diamonds break up the light on the grip ribs.
       const seam=((x+y)&7)<2||((x-y)&7)<2;
       r=g=b=(seam?149:204)+50*f;depth=(seam?75:159)+67*f;
     }
     rgb.set([r,g,b,255],i);relief.set([depth,Math.min(255,126+80*grain+oxide*60),255,255],i);
   }
 }
 for(let k=0;k<(kind===1?550:kind===0?248:105);k++){
   const j=rand()*n,h=rand()*n,theta=rand()*TAU,len=rand()**3*28;
   for(let f=0;f<len;f++){
     const i=4*((((h+Math.sin(theta)*f)&255)<<8)+((j+Math.cos(theta)*f)&255));
     if(rand()<.17)continue;
     relief[i]=75;relief[i+1]=245;
     rgb.set(kind===1?[77,54,35,255]:[159,159,159,255],i);
     if(kind===0){
       const next=(i+4*n)%rgb.length;
       relief[next]=227;relief[next+1]=74;
       rgb.set([247,248,250,255],next);
     }
   }
 }
 const map=data=>{
   const m=new T.DataTexture(data,n,n);
   m.generateMipmaps=true;m.magFilter=T.LinearFilter;m.minFilter=T.LinearMipMapLinearFilter;
   m.wrapS=m.wrapT=T.RepeatWrapping;m.needsUpdate=true;return m;
 };
 return {map:map(rgb),bumpMap:map(relief)};
}
function materials(id,ink){
 skins??=[0,1,2,3].map(surface);
 const stock=(metalness,roughness,index=0,bumpScale=.0018)=>{
   const t=skins[index];
   return new T.MeshStandardMaterial({...t,vertexColors:true,metalness,roughness,
     bumpScale,roughnessMap:t.bumpMap});
 };
 const glow=new T.MeshStandardMaterial({vertexColors:true,metalness:.06,roughness:.22,emissive:ink,emissiveIntensity:1.25});
 glow.toneMapped=false;
 return {alloy:stock(.83,.43),gun:stock(.65,.62),rubber:stock(.12,.88,3,.0037),glow,
   coat:stock([.77,.43,.68,.65,.81,.49,.78][id],[.47,.27,.42,.34,.38,.81,.51][id],
     id===5?1:id===6?2:0,id===5?.005:.0016)};
}

// Weld each rigid subassembly into a handful of indexed draw calls. Project
// brushed grain along the dominant face so bevels and end caps are textured.
function batch(parent,name,mats){
 const node=new T.Group();node.name=name;parent.add(node);
 const bins=new Map(),c=new T.Color();
 function add(g,color,finish='alloy'){
   if(!bins.has(finish))bins.set(finish,{p:[],n:[],u:[],c:[],i:[]});
   const b=bins.get(finish),p=g.attributes.position,n=g.attributes.normal,first=b.p.length/3;
   c.setHex(color);
   for(let k=0;k<p.count;k++){
     const x=p.getX(k),y=p.getY(k),z=p.getZ(k),a=n.getX(k),v=n.getY(k),w=n.getZ(k);
     b.p.push(x,y,z);b.n.push(a,v,w);b.c.push(c.r,c.g,c.b);
     if(Math.abs(v)>.72)b.u.push(.81*x,.81*z);
     else b.u.push(.81*(Math.abs(a)>.72?z:x),.81*y);
   }
   if(g.index)for(const i of g.index.array)b.i.push(i+first);
   else for(let k=0;k<p.count;k++)b.i.push(k+first);
   g.dispose();
 }
 function flush(){
   for(const [key,b] of bins){
     const g=new T.BufferGeometry();
     for(const [k,s,n] of [['position','p',3],['normal','n',3],['color','c',3],['uv','u',2]])
        g.setAttribute(k,new T.Float32BufferAttribute(b[s],n));
     g.setIndex(b.i);
     const m=new T.Mesh(g,mats[key]);m.name=name+'-'+key;node.add(m);
   }
   bins.clear();
   return node;
 }
 function box(x,y,z,w,h,d,color,r=0,angle=0,finish='alloy'){
   const g=r?new RoundedBoxGeometry(w,h,d,1,Math.min(r,w*.48,h*.48,d*.48)):new T.BoxGeometry(w,h,d);
   add(g.rotateZ(angle).translate(x,y,z),color,finish);
 }
 function plate(points,z,d,color,bevel=.012,finish='alloy',openings=[]){
   const poly=points=>points.map(([x,y])=>new T.Vector2(x,y));
   const s=new T.Shape(poly(points));
   for(const h of openings)s.holes.push(new T.Path(poly(h)));
   const g=new T.ExtrudeGeometry(s,{depth:d,bevelEnabled:!!bevel,bevelSize:bevel,bevelThickness:bevel,bevelSegments:1,curveSegments:2});
   add(g.translate(0,0,z-d*.5),color,finish);
 }
 function disc(x,y,z,r,d,color,n=24,axis='z',finish='alloy',taper=r){
   const g=new T.CylinderGeometry(taper,r,d,n);
   if(axis==='z')g.rotateX(PI*.5);
   if(axis==='x')g.rotateZ(-PI*.5);
   add(g.translate(x,y,z),color,finish);
 }
 function ring(x,y,z,r,wire,color,axis='z',n=32,finish='alloy'){
   const g=new T.TorusGeometry(r,wire,6,n);
   if(axis==='y')g.rotateX(PI*.5);
   if(axis==='x')g.rotateY(PI*.5);
   add(g.translate(x,y,z),color,finish);
 }
 function line(x0,y0,x1,y1,z,w,d,color,finish='alloy',r=0){
   box((x0+x1)*.5,(y0+y1)*.5,z,Math.hypot(x1-x0,y1-y0),w,d,color,r,Math.atan2(y1-y0,x1-x0),finish);
 }
 function pipe(p,r,color,finish='alloy'){
   const curve=new T.CatmullRomCurve3(p.map(t=>V(...t)));
   const g=new T.TubeGeometry(curve,Math.max(12,p.length*4),r,8,false);
   add(g,color,finish);
 }
 function bolt(x,y,z,r=.043,color=steel){
   disc(x,y,z,r*1.32,.018,oil,12,'z','gun');
   disc(x,y,z+.011,r*1.12,.023,color,14,'z','alloy',r*.94);
   disc(x,y,z+.024,r*.58,.004,foil,6,'z','gun');
   disc(x,y,z+.027,r*.42,.002,iron,6,'z','gun');
 }
 return {node,add,flush,plate,box,disc,ring,bolt,line,pipe};
}

function casing(m,id,paint,stripe,led){
 const {plate,box,disc,ring,bolt,line,pipe}=m;
 const steam=id===6,weather=id===5;
 const outlines=[
   [[-.56,.51],[-.56,.85],[-.35,1.065],[.76,1.065],[1.14,.93],[1.14,.55],[.79,.34],[-.36,.34]],
   [[-.585,.52],[-.54,.69],[-.32,.99],[.65,1.04],[1.16,.96],[1.16,.61],[.82,.34],[-.33,.34]],
   [[-.56,.48],[-.56,.92],[-.4,1.07],[.81,1.07],[1.15,.96],[1.15,.57],[.83,.35],[-.33,.35]],
   [[-.55,.53],[-.55,.82],[-.34,1.06],[.67,1.06],[.91,.93],[1.16,.92],[1.16,.54],[.9,.49],[.79,.34],[-.39,.34]],
   [[-.55,.55],[-.54,.86],[-.37,1.04],[.75,1.04],[1.13,.94],[1.13,.58],[.8,.34],[-.32,.34]],
   [[-.55,.5],[-.55,.86],[-.34,1.055],[.75,1.055],[1.18,.97],[1.16,.57],[.73,.35],[-.41,.35]],
   [[-.555,.51],[-.555,.88],[-.385,1.05],[.71,1.05],[1.13,.95],[1.13,.57],[.76,.35],[-.38,.35]]
 ];
 const hull=outlines[id];
 plate(hull,0,.72,steam?0x412919:oil,.043,'gun');
 plate(hull,-.353,.11,paint,.03,'coat');
 // The nose and case split remain visible as the wrist rolls outwards.
 plate(hull,0,.024,steam?bronze:iron,.047,'gun');
 if(id!==1){
   const x=hull[0][0]-.043;
   for(const sign of [-1,1]){
     box(x,.685,.19*sign,.033,.217,.247,oil,.01,0,'rubber');
     for(let j=0;j<4;j++)
       box(x-.015,.613+j*.048,.19*sign,.025,.023,.208,steam?bronze:titanium,.007);
   }
 }
 box(1.913,.716,0,1.872,.60,.62,oil,.095,0,'rubber');
 box(1.23,.716,0,.11,.64,.68,steam?bronze:iron,.04,0,'gun');
 for(let i=0;i<9;i++)box(1.37+.15*i,.716,0,.07,.622,.635,0x202326,.028,0,'rubber');
 // Captive butt plate, gasket, side lock and a shallow recessed grip spine.
 // All geometry remains within the original hand and case dimensions.
 const rim=steam?bronze:titanium;
 box(2.655,.716,0,.039,.616,.637,rim,.015);
 box(2.694,.716,0,.047,.619,.639,stripe,.012,0,'coat');
 box(2.777,.716,0,.142,.641,.65,iron,.047,0,'gun');
 disc(2.847,.715,0,.191,.015,oil,20,'x','gun');
 ring(2.854,.715,0,.155,.012,rim,'x',20);
 disc(2.857,.715,0,.062,.012,steel,6,'x');
 disc(2.866,.715,0,.035,.008,foil,6,'x','gun');
 plate([[1.341,.759],[1.438,.847],[2.546,.847],[2.626,.752],[2.516,.617],[1.422,.617]],.314,.02,iron,.009,'gun');
 plate([[1.371,.753],[1.451,.816],[2.536,.816],[2.589,.752],[2.501,.647],[1.436,.647]],.332,.012,oil,.005,'rubber');
 for(let i=0;i<13;i++){
   const x=1.584+i*.061;
   line(x,.685,x+.068,.778,.344,.022,.008,i<2?stripe:titanium,'gun');
 }
 bolt(1.472,.735,.342,.037,rim);bolt(2.46,.735,.342,.037,rim);
 bolt(2.769,.715,.327,.033,steel);
 // A captive vertical bearing and two-piece bayonet housing.
 disc(0,.34,0,.412,.118,iron,32,'y','gun',.435);
 disc(0,.27,0,.382,.062,steam?gold:titanium,40,'y','alloy',.413);
 disc(0,.213,0,.366,.066,chrome,40,'y');
 ring(0,.219,0,.36,.011,oil,'y');
 disc(0,.167,0,.36,.027,oil,36,'y','gun');
 // Scalloped front cover with real inset openings.
 const slant=(x,y,w,h,s)=>[[x,y],[x+s,y+h],[x+w+s,y+h],[x+w,y]];
 const hex=(x,y,w,h,r)=>[[x+r,y],[x+w-r,y],[x+w,y+r],[x+w,y+h-r],[x+w-r,y+h],[x+r,y+h],[x,y+h-r],[x,y+r]];
 // A machined return has a narrow shadow and a specular lip. Keep both
 // inside the face, well away from the silhouette.
 const joint=(a,b,c,d,z,metal=steel)=>{
   line(a,b,c,d,z,.014,.008,iron,'gun');
   line(a,b-.009,c,d-.009,z+.002,.005,.006,metal);
 };
 if(id===0){
   const port=[[ -.42,.551],[-.235,.815],[.391,.815],[.21,.532],[-.377,.532]];
   plate(hull,.377,.109,paint,.023,'coat',[port]);
   plate(port,.377,.021,foil,.003,'gun');
   for(let i=0;i<3;i++)line(-.365+i*.061,.582+i*.086,.224+i*.058,.582+i*.086,.418,.035,.069,steel,'alloy',.012);
   plate([[.33,.424],[.544,.784],[.963,.784],[.967,.57],[.765,.424]],.457,.027,oil,.011,'rubber');
   for(let i=0;i<2;i++){
     const k=.114*i;
     plate(slant(.112+k,.836,i?.048:.09,.22,.143),.456,.006,stripe,0,'coat');
     plate(slant(-.179+k,.348,i?.048:.09,.16,.103),.456,.006,stripe,0,'coat');
   }
   for(const x of [-.35,.522,.785])bolt(x,x<0?.923:.679,.486,.041,chrome);
   for(let j=0;j<2;j++)box(.703,.895+.067*j,.458,.37,.04,.034,oil,.009,0,'gun');
   line(-.51,.625,-.45,.766,.456,.066,.02,iron,'gun');
   plate([[-.243,.882],[-.149,1.014],[.148,1.014],[.062,.883]],.457,.008,titanium,.009);
   plate([[-.205,.902],[-.141,.988],[.104,.988],[.046,.902]],.47,.008,iron,.004,'gun');
   for(let j=0;j<6;j++)line(-.159+j*.033,.917,-.126+j*.033,.974,.477,.012,.008,steel);
   joint(.251,.38,.522,.826,.459,chrome);
   joint(.522,.826,.934,.826,.459,chrome);
   joint(.934,.826,1.066,.705,.459,chrome);
   joint(-.412,.489,-.334,.413,.459,chrome);
   for(let j=0;j<2;j++)line(.551,.879+j*.067,.857,.879+j*.067,.477,.009,.009,steel);
   line(.563,.475,.749,.475,.486,.018,.008,titanium);
   for(let j=0;j<6;j++)box(.575+.03*j,.502,.485,.011,.027,.006,iron);
   bolt(.15,.438,.457,.028,titanium);
   bolt(1.042,.628,.456,.033,steel);
 } else if(id===1){
   const port=[[-.37,.611],[-.201,.713],[.427,.867],[.334,.711],[-.149,.576]];
   plate(hull,.357,.103,paint,.033,'coat',[port]);
   plate(port,.37,.02,foil,.002,'gun');
   for(let i=0;i<15;i++)line(-.238+i*.035,.598+i*.009,-.208+i*.035,.689+i*.009,.402,.009,.021,iron,'gun');
   const wing=[[-.564,.57],[-.514,.686],[-.191,.889],[.76,1.053],[1.109,.968],[.093,.825]];
   plate(wing,.449,.049,paint,.014,'coat');
   plate([[.46,.748],[.681,.894],[1.107,.952],[.892,.798]],.461,.047,stripe,.014);
   plate([[-.355,.416],[.357,.615],[.167,.435],[-.197,.365]],.448,.024,paint,.009,'coat');
   line(-.3,.428,.226,.582,.478,.018,.014,chrome);
   for(let j=0;j<3;j++){
     const x=.344+.143*j;
     plate(slant(x,.402,.088,.203,.145),.45,.021,iron,.01,'gun');
     line(x,.415,x+.137,.60,.478,.021,.043,chrome);
   }
   bolt(-.489,.608,.488,.055);bolt(-.24,.909,.48,.046);bolt(.63,.958,.488,.046);bolt(.956,.651,.451);
 } else if(id===2){
   const port=hex(-.484,.547,.406,.365,.067);
   plate(hull,.378,.088,paint,.032,'coat',[port]);
   plate(port,.389,.021,oil,.005,'gun');
   for(let j=-1;j<6;j++){
     const x=-.472+j*.064;
     line(x,.587,x+.121,.859,.404,.017,.013,iron,'gun');
   }
   disc(.413,.684,.454,.372,.088,iron,36,'z','gun');
   ring(.413,.684,.51,.321,.044,steel);
   ring(.413,.684,.512,.266,.021,oil);
   disc(.413,.684,.503,.267,.026,foil,32,'z','gun');
   for(let j=0;j<12;j++)bolt(.413+.322*Math.cos(j*PI/6),.684+.322*Math.sin(j*PI/6),.551,.021,chrome);
   pipe([[.246,1.002,.498],[.356,1.092,.535],[.639,1.072,.52],[.767,.94,.501],[.84,.783,.49],[1.06,.772,.43]],.039,steel);
   disc(.888,.777,.484,.066,.126,iron,14,'x','gun');
   for(let j=0;j<5;j++)ring(.848+j*.022,.777,.484,.062,.007,stripe,'x',12);
   bolt(-.441,.965,.457,.047);bolt(-.449,.495,.456,.047);bolt(.94,.923,.457,.046);
   line(-.274,.438,.071,.438,.463,.042,.036,stripe);
 } else if(id===3){
   plate(hull,.36,.08,paint,.028,'coat');
   plate(hex(-.468,.471,1.484,.48,.12),.43,.056,oil,.023,'gun');
   for(let j=0;j<2;j++){
     const y=.559+j*.277;
     disc(.295,y,.498,.084,1.281,titanium,14,'x');
     disc(.295,y,.504,.069,1.04,led,14,'x','glow');
     line(-.21,y,.78,y,.579,.033,.012,led,'glow');
     for(const x of [-.236,.84]){
       disc(x,y,.514,.103,.113,iron,12,'x','gun');
       ring(x-.046,y,.514,.092,.016,stripe,'x',12);
       ring(x+.046,y,.514,.092,.016,steel,'x',12);
     }
   }
   disc(.281,.70,.536,.341,.12,paint,10,'z','coat');
   ring(.281,.70,.613,.291,.028,stripe);
   disc(.281,.70,.613,.261,.038,foil,28,'z','gun');
   ring(.281,.70,.634,.201,.018,led,'z',24,'glow');
   disc(.281,.70,.63,.145,.045,steel,12);
   disc(.281,.70,.662,.08,.035,led,8,'z','glow');
   for(const x of [-.429,.992])bolt(x,.693,.475,.042);
 } else if(id===4){
   const port=[[-.423,.526],[-.302,.715],[.089,.715],[.014,.529]];
   plate(hull,.365,.105,paint,.035,'coat',[port]);
   plate(port,.397,.013,foil,.003,'gun');
   for(let i=0;i<2;i++)line(-.335+i*.04,.576+i*.079,.014+i*.038,.576+i*.079,.435,.022,.048,iron);
   plate([[.064,.475],[.217,.823],[.688,.823],[.489,.475]],.453,.033,stripe,.016);
   for(let j=0;j<2;j++){
     const x=.184+j*.055,y=.577+j*.143;
     plate(slant(x,y,.242,.063,.042),.484,.018,iron,.009,'gun');
     line(x+.052,y+.031,x+.237,y+.031,.506,.027,.012,led,'glow',.005);
   }
   plate([[.516,.477],[.706,.809],[.999,.818],[.947,.687],[.674,.48]],.444,.025,oil,.016,'gun');
   for(let i=0;i<3;i++)line(.616+i*.09,.553+i*.061,.753+i*.058,.763,.479,.028,.043,titanium);
   plate([[-.151,.851],[.174,.912],[.371,.979],[.742,1.017],[.84,.89]],.439,.033,steel,.01);
   bolt(-.323,.902,.457,.054);bolt(.683,.943,.469,.041);
   joint(-.493,.799,-.153,.799,.457);
   joint(-.153,.799,.02,.974,.457);
   joint(.02,.974,.239,.974,.457);
   joint(.077,.406,.623,.406,.457);
   joint(.623,.406,.73,.466,.457);
   plate([[-.345,.44],[-.303,.39],[-.062,.39],[-.023,.44]],.457,.01,iron,.005,'gun');
   for(let j=0;j<6;j++)box(-.274+.034*j,.418,.471,.017,.025,.007,j===0?led:titanium,0,-.21,j===0?'glow':'alloy');
   line(.31,.916,.538,.933,.47,.016,.01,iron,'gun');
   line(.365,.916,.524,.928,.478,.007,.008,led,'glow');
   bolt(-.465,.566,.455,.026,titanium);
   bolt(.876,.91,.455,.035,chrome);
 } else if(weather){
   const port=hex(.114,.49,.644,.338,.072);
   plate(hull,.362,.119,paint,.031,'coat',[port]);
   plate(port,.378,.028,foil,.006,'gun');
   for(let j=0;j<3;j++)line(.179,.55+j*.106,.68,.55+j*.106,.419,.044,.06,iron,'gun',.016);
   plate([[-.523,.522],[-.517,.821],[-.335,1.026],[.283,1.023],[-.17,.388],[-.384,.391]],.457,.01,stripe,.002,'coat');
   for(let j=0;j<2;j++)plate(slant(-.369+j*.16,.486,.047,.319,.206),.47,.006,0x302f22,0,'gun');
   for(const [x,y] of [[-.412,.774],[-.165,.543],[.573,.942],[.938,.732]]){
     disc(x,y,.468,.101,.034,oil,14,'z','gun');
     disc(x,y,.498,.084,.051,titanium,6,'z','gun');
     disc(x,y,.527,.052,.01,foil,12,'z','gun');
     box(x,y,.538,.063,.015,.008,steel,0,x*2);
   }
   for(let j=0;j<5;j++)box(.058+.076*j,.395,.451,.039,.063,.015,0xd8aa6b,0,.48,'coat');
 } else {
   const port=hex(-.43,.446,1.27,.509,.123);
   plate(hull,.361,.119,0x514235,.034,'gun',[port]);
   plate(port,.355,.035,oil,.008,'gun');
   const rail=[[-.518,.594,.47],[-.428,.962,.47],[-.145,1.034,.47],[.344,1.01,.47],[.937,.914,.469]];
   pipe(rail,.035,paint,'coat');
   pipe([[-.49,.619,.458],[-.352,.404,.466],[-.027,.399,.47],[.492,.401,.484],[.81,.49,.47]],.042,stripe);
   pipe([[-.343,.571,.421],[.051,.56,.429],[.344,.599,.439],[.906,.605,.419]],.029,bronze);
   for(const x of [.542,.736,.911])disc(x,.59,.465,.066,.078,paint,10,'x','coat');
   for(const [x,y] of [[-.418,.915],[-.343,.435],[.411,.991],[.965,.877]])bolt(x,y,.51,.041,stripe);
   disc(.763,.776,.493,.194,.103,iron,36,'z','gun');
   disc(.763,.776,.548,.171,.032,0xf9e4b9,32,'z','rubber');
   ring(.763,.776,.56,.172,.022,paint,'z',36,'coat');
   for(let j=-10;j<=10;j++){
     const a=j*.235,x=.763+.133*Math.sin(a),y=.776+.133*Math.cos(a);
     box(x,y,.567,j%5?.006:.012,j%5?.024:.041,.004,j>6?0xb5180f:oil,0,-a,'gun');
   }
   disc(.763,.776,.585,.023,.018,gold,12);
   disc(-.532,.618,.405,.082,.089,bronze,10,'x');
   disc(-.586,.618,.405,.067,.029,gold,12,'x');
 }
}


function transmission(m,id,paint,stripe){
 const {box,disc,ring,bolt}=m;
 disc(.22,1.106,.04,.417,.096,oil,40,'y','gun');
 disc(.22,1.155,.04,.403,.081,id===6?bronze:steel,40,'y');
 ring(.22,1.12,.04,.404,.014,stripe,'y');
 disc(.22,1.188,.04,.371,.051,iron,40,'y','gun');
 disc(.22,1.223,.04,.156,.067,oil,24,'y','gun');
 disc(.22,1.261,.04,.133,.053,id===6?gold:titanium,24,'y','alloy',.112);
 disc(.22,1.291,.04,.089,.015,oil,24,'y','gun');
 ring(.22,1.296,.04,.084,.011,chrome,'y');
 for(const x of [-.281,.721])for(const z of [-.243,.234]){
   disc(x,1.107,z,.062,.027,iron,14,'y','gun');
   disc(x,1.124,z,.052,.026,steel,6,'y');
   disc(x,1.141,z,.027,.009,oil,6,'y','gun');
 }
}
function cog(m,r,n,metal){
 const {disc,ring,plate,box}=m;
 const p=[];
 for(let j=0;j<n;j++)for(const [t,h] of [[-.44,r*.93],[-.27,r*1.059],[.21,r*1.059],[.38,r*.93]]){
   const w=(j+t)*TAU/n;
   p.push([h*Math.cos(w),h*Math.sin(w)]);
 }
 const holes=Array.from({length:6},(_,i)=>{
   const angle=i*PI/3,h=[];
   for(const s of [-1,1])for(const u of s<0?[.36,.766]:[.766,.36]){
     const a=angle+s*(u>.5?.408:.312);
     h.push([r*u*Math.cos(a),r*u*Math.sin(a)]);
   }
   return h;
 });
 plate(p,0,.041,metal,.002,'alloy',holes);
 ring(0,0,.021,r*.821,r*.026,gold,'z',26);
 disc(0,0,.018,r*.295,.041,bronze,14);
 disc(0,0,.044,r*.192,.024,chrome,8);
 box(0,0,.057,r*.22,.008,.004,iron,0,.59);
}
function cableModel(root){
 const count=18,n=8,g=new T.BufferGeometry(),p=new Float32Array((count+1)*n*3),u=new Float32Array((count+1)*n*2);
 const index=[],colors=[];
 for(let i=0;i<=count;i++)for(let j=0;j<n;j++){
   const a=i*n+j,b=i*n+(j+1)%n;
   if(i<count)index.push(a,b,a+n,b,b+n,a+n);
   u.set([j/n,i/count],a*2);
   const yarn=(j+i)%4===0?.16:(j+i)%4===1?.58:1;
   colors.push(yarn,yarn*.87,yarn*.69);
 }
 g.setAttribute('position',new T.BufferAttribute(p,3).setUsage(T.DynamicDrawUsage));
 g.setAttribute('uv',new T.BufferAttribute(u,2));g.setIndex(index);
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 const m=new T.MeshStandardMaterial({color:0xfff5e3,roughness:.58,metalness:.16,vertexColors:true});
 const c=new T.Mesh(g,m);c.frustumCulled=false;c.name='Braided cord';root.add(c);
 const side=V(),other=V(),v=V(),mid=V(),a=V(),b=V();
 const t0=V(0,0,1),ax=V(0,1,0);
 return (start,end,force)=>{
   const len=end.distanceTo(start),sag=Math.min(.057,len*.087)*(1-force);
   v.subVectors(end,start).normalize();
   side.crossVectors(v,Math.abs(v.z)>.88?ax:t0).normalize();
   other.crossVectors(v,side);
   for(let i=0;i<=count;i++){
     const f=i/count;
     mid.lerpVectors(start,end,f);mid.y-=4*f*(1-f)*sag;
     for(let j=0;j<n;j++){
       const q=TAU*j/n+.24*i,r=.014*(1+.056*Math.sin(q*3));
       a.copy(side).multiplyScalar(Math.cos(q)*r);
       b.copy(other).multiplyScalar(Math.sin(q)*r);
       a.add(b).add(mid).toArray(p,3*(i*n+j));
     }
   }
   g.attributes.position.needsUpdate=true;g.computeVertexNormals();
 };
}

export function makeReel(id=0,tint=0){
 const root=new T.Group();root.name='String launcher '+id;
 const eye=V(.22,1.31,.04),[paint,stripe,led]=refinish[tint]||factory[id]||factory[0];
 const mats=materials(id,led);
 const body=batch(root,'Receiver',mats);
 casing(body,id,paint,stripe,led);transmission(body,id,paint,stripe);body.flush();
 const reel=batch(root,'Spring reel',mats);
 reel.disc(0,0,0,.361,.055,id===6?gold:steel,40,'y');
 reel.disc(0,.03,0,.326,.015,paint,40,'y','alloy');
 reel.ring(0,.037,0,.312,.008,chrome,'y');
 reel.ring(0,.037,0,.184,.011,oil,'y');
 for(let i=0;i<24;i++){
   const a=i*TAU/24;
   const g=new T.BoxGeometry(.036,.009,i%3?.043:.087).translate(0,.043,.251).rotateY(a);
   reel.add(g,i%3?iron:stripe);
 }
 const spool=reel.flush();spool.position.set(.22,1.198,.04);
 const spindle=batch(root,'Slipper clutch',mats);
 spindle.disc(0,0,0,.349,.073,id===6?gold:steel,32,'y');
 spindle.disc(0,-.037,0,.284,.037,iron,32,'y');
 spindle.disc(0,-.063,0,.174,.032,chrome,24,'y');
 for(let i=0;i<22;i++)spindle.add(new T.BoxGeometry(.037,.054,.046).translate(0,0,.344).rotateY(i*TAU/22),i%4===0?stripe:titanium);
 const base=spindle.flush();base.position.y=.12;
 const jaws=[-1,1].map(s=>{
   const l=batch(base,'Retracting dog',mats);
   l.plate([[s*.055,.021],[s*.055,-.155],[s*.015,-.209],[-s*.102,-.209],[-s*.121,-.16],[-s*.047,-.151],[-s*.047,.021]],0,.117,steel,.009);
   l.box(0,-.055,.074,.06,.108,.019,id===6?gold:iron,.008);
   l.disc(0,-.043,.088,.028,.018,chrome,12);
   l.disc(0,-.043,.099,.015,.008,oil,6);
   const joint=l.flush();joint.position.set(s*.282,-.032,0);return joint;
 });
 let gearA,gearB,needle;
 if(id===6){
   const a=batch(root,'Driven wheel',mats),b=batch(root,'Pinion',mats);
   cog(a,.222,24,stripe);cog(b,.128,14,paint);
   gearA=a.flush();gearB=b.flush();
   gearA.position.set(.142,.707,.491);gearB.position.set(-.196,.63,.49);
   const n=batch(root,'Gauge',mats);
   n.box(0,.044,.002,.012,.163,.01,0xa10d02,0);
   n.disc(0,0,.004,.021,.01,iron,10);
   needle=n.flush();needle.position.set(.763,.776,.597);
 }else if(id===2||id===3){
   const a=batch(root,'Cooling fan',mats);
   for(let j=0;j<12;j++){
     const t=j*PI/6;
     if(id===2){
       const blade=[[.081,-.027],[.168,-.016],[.231,.052],[.235,.103],[.166,.041],[.063,.021]];
       a.plate(blade.map(([x,y])=>[x*Math.cos(t)-y*Math.sin(t),x*Math.sin(t)+y*Math.cos(t)]),0,.027,j%2?steel:titanium,.003);
     }else a.box(.164*Math.cos(t),.164*Math.sin(t),0,.028,.019,.016,j%2?stripe:steel,0,t);
   }
   if(id===2){a.disc(0,0,.018,.091,.048,steel,16);a.ring(0,0,.037,.064,.011,chrome);a.disc(0,0,.047,.048,.012,titanium,16);}
   gearA=a.flush();
   if(id===2)gearA.position.set(.413,.684,.541);
   else gearA.position.set(.281,.70,.64);
 }
 const h=batch(root,'Rip tab',mats),gripColor=!id&&!tint?stripe:paint;
 h.plate([[-.1,-.041],[.1,-.041],[.069,-.196],[-.069,-.196]],0,.104,iron,.013);
 h.box(0,-.159,.065,.081,.041,.016,stripe,.008);
 h.disc(0,-.213,0,.053,.053,titanium,14,'y');
 h.box(0,0,0,.724,.171,.181,gripColor,.043);
 h.box(0,0,.088,.489,.121,.042,oil,.019);
 for(let j=-5;j<=5;j++)h.box(j*.041,0,.111,.018,.095,.019,iron,.004,.08);
 for(const sign of [-1,1]){
   h.disc(sign*.288,0,.087,.047,.016,iron,14);
   h.disc(sign*.288,0,.101,.031,.017,chrome,10);
   h.disc(sign*.288,0,.111,.015,.005,foil,6);
 }
 const handle=h.flush(),wire=cableModel(root);
 const yAxis=V(0,1,0),direction=V(),contact=V(),stop=eye.clone().addScaledVector(yAxis,.335);
 function pose(pull=0,target=stop,unlock=0,turn=0){
   handle.position.copy(target);
   direction.subVectors(target,eye);
   const len=direction.length();
   if(len<1e-6)direction.copy(yAxis);else direction.multiplyScalar(1/len);
   handle.quaternion.setFromUnitVectors(yAxis,direction);
   contact.copy(target).addScaledVector(direction,-Math.min(len*.88,.229));
   wire(eye,contact,pull);
   spool.rotation.y=turn;
   base.rotation.y=-.23+.15*turn;
   base.position.y=.12+.049*unlock;
   for(let i=0;i<2;i++){
     jaws[i].rotation.z=(i?1:-1)*unlock*.98;
     jaws[i].position.x=(i?1:-1)*(.282+.071*unlock);
   }
   if(gearA)gearA.rotation.z=turn*(id===2?1.38:-.64);
   if(gearB)gearB.rotation.z=turn*.64*24/14+.141;
   if(needle)needle.rotation.z=2.24-4.48*pull;
   mats.glow.emissiveIntensity=.93+2.54*pull;
 }
 pose();
 return {root,eye,pose};
}

