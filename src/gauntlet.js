// Player equipment is composed in source-space; the coupling is at (205,610).
export const gloves=[
 {name:'原厂手套',desc:'酒红皮革与手缝防滑指节',price:0,ink:'#af503d'},
 {name:'荒野骑手',desc:'马鞍棕植鞣革与黄铜铆钉',price:280,ink:'#ce8145'},
 {name:'极昼装甲',desc:'象牙白护甲与透气皮革',price:480,ink:'#e0e8ea'},
 {name:'黑曜先锋',desc:'玄金皮革与碳纤指节护甲',price:680,ink:'#f8ad34'},
 {name:'脉冲游侠',desc:'紫钛模块与冰蓝能量核心',price:820,ink:'#ae76ff'},
 {name:'冷锋碳纤',desc:'碳纤硬壳与青蓝双线缝合',price:360,ink:'#4fbcd4'},
 {name:'行者牛皮',desc:'蜂窝透气孔与砂砾磨痕',price:300,ink:'#ca9e68'},
 {name:'工坊匠人',desc:'红棕植鞣革与双道黄铜扣',price:420,ink:'#c49464'}
];
export const launchers=[
 {name:'原厂卷线器',desc:'回卷线盘与双爪咬合轴',price:0,ink:'#ae4439'},
 {name:'赤隼疾引',desc:'低风阻楔形进气口与烤漆护翼',price:380,ink:'#f73e2c'},
 {name:'巨岩重载',desc:'外露涡轮与重型六角装甲壳',price:620,ink:'#ff9b24'},
 {name:'电弧驱动',desc:'磁轨双导管与发光蓄能舱',price:880,ink:'#33deff'},
 {name:'极夜脉冲',desc:'赛博朋克 · 铣削机身与双道冷光槽',price:470,ink:'#35ebff'},
 {name:'铁锈猎手',desc:'废土朋克 · 斑驳旧漆与重型螺栓',price:420,ink:'#fd933c'},
 {name:'蒸汽擒纵',desc:'蒸汽朋克 · 铜制传动齿轮与压力表',price:540,ink:'#d29643'}
];
export const tints=[
 {name:'原厂色',desc:'保留所选机匣的出厂颜色',price:0,ink:'#8995a5'},
 {name:'曜金',desc:'黑金机身与琥珀嵌线',price:160,ink:'#ffb332'},
 {name:'钴蓝',desc:'深钴蓝漆与冰银镶边',price:160,ink:'#2976ff'},
 {name:'极光',desc:'青绿外壳与深海合金',price:160,ink:'#12deb1'},
 {name:'幻紫',desc:'电紫镀层与粉色灯带',price:180,ink:'#a465fa'},
 {name:'霜白',desc:'珍珠白陶瓷与红色嵌条',price:180,ink:'#eaf2fb'},
 {name:'赤铜',desc:'锻造红铜与黑铬结构',price:180,ink:'#df652e'}
];
const W=1536,H=1024;
const steel='#8395a7',gun='#354257',night='#19212c',jet='#0b111c',brass='#c77f34';
const finish=[
 [gun,'#982418','#ff9928'],
 ['#353238','#e69525','#ffad21'],
 ['#1056c8','#b9daff','#42dbff'],
 ['#03a989','#053746','#21ffcd'],
 ['#7123ae','#ee45aa','#f76cff'],
 ['#d4e2ea','#c01929','#ff3824'],
 ['#b44921','#70322c','#ff621b']
];
const tau=Math.PI*2, path=a=>typeof a==='string'?new Path2D(a):a;
const colors=new Map();
function mod(color,l,h=0){
  const key=color+l+':'+h;
  if(!colors.has(key)){
    const n=parseInt(color.slice(1),16);
    const c=shift=>Math.min(255,Math.max(0,Math.round(((n>>shift)&255)*l+h)));
    colors.set(key,'rgb('+c(16)+','+c(8)+','+c(0)+')');
  }
  return colors.get(key);
}
let grain,weave,hide;
function swatches(ctx){
  if(!grain){
    let state=689007;
    const r=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
    const texture=(n,render)=>{
      const c=document.createElement('canvas');c.width=c.height=n;
      const p=c.getContext('2d');render(p,n);return c;
    };
    grain=texture(384,(g,n)=>{
      const pixels=g.createImageData(n,n);
      for(let i=0;i<pixels.data.length;i+=4){
        let k=Math.max(0,Math.min(255,128+(r()+r()+r()-1.5)*126));
        pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=k;pixels.data[i+3]=255;
      }
      g.putImageData(pixels,0,0);
      for(let i=0;i<2800;i++){
        const x=n*r(),y=n*r(),len=r()**5*63+r()*2.4;
        g.globalAlpha=.13+r()*.57;
        g.strokeStyle=r()<.43?'white':'black';g.lineWidth=r()*1.1+.26;
        g.beginPath();g.moveTo(x,y);g.lineTo(x+r()*len,y+(r()-.5)*len);g.stroke();
      }
    });
    weave=texture(24,(g,n)=>{
      g.fillStyle='#080a10';g.fillRect(0,0,n,n);
      for(let i=-2;i<6;i++)for(let j=-2;j<6;j++){
        g.save();g.translate(i*6+3,j*6+3);
        if((i+j)%2)g.rotate(Math.PI/2);
        const grad=g.createLinearGradient(-3,0,3,0);grad.addColorStop(0,'#12151f');grad.addColorStop(.58,'#5e6162');grad.addColorStop(1,'#262935');
        g.fillStyle=grad;g.fillRect(-3,-2.5,6,5);
        g.fillStyle='#ffffff22';g.fillRect(-3,-.5,6,1);g.restore();
      }
    });
    hide=texture(256,(g,n)=>{
      g.fillStyle='#777';g.fillRect(0,0,n,n);
      for(let i=0;i<6200;i++){
        g.save();g.translate(n*r(),n*r());g.rotate(r()*.8-.4);
        const l=1+r()*4;g.globalAlpha=.33+r()*.7;g.fillStyle='#cfcfcf';g.fillRect(0,0,l,1);
        g.fillStyle='#2e2e2e';g.fillRect(0,1,l,1);g.restore();
      }
    });
  }
  return [grain,weave,hide].map(c=>ctx.createPattern(c,'repeat'));
}

function workshop(ctx){
  const [dust,carbon,leather]=swatches(ctx);
  function grad(x,y,w,h,stops){
    const g=ctx.createLinearGradient(x,y,x+w,y+h);
    for(const [t,c] of stops)g.addColorStop(t,c);
    return g;
  }
  const fill=(shape,color)=>{ctx.fillStyle=color;ctx.fill(path(shape))};
  const stroke=(shape,color,width=1)=>{ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke(path(shape))};
  const cut=(shape,fn)=>{ctx.save();ctx.clip(path(shape));fn();ctx.restore()};
  const ellipse=(x,y,r,h=r)=>{const p=new Path2D();p.ellipse(x,y,r,h,0,0,tau);return p};
  const box=(x,y,w,h,r=0)=>{const p=new Path2D();p.roundRect(x,y,w,h,r);return p};
  const line=(x1,y1,x2,y2)=>'M'+x1+' '+y1+'L'+x2+' '+y2;
  const at=(x,y,a,fn)=>{ctx.save();ctx.translate(x,y);ctx.rotate(a);fn();ctx.restore()};
  const material=(ink,x,y,w,h,soft=false)=>grad(x,y,w,h,soft?
    [[0,mod(ink,.78,11)],[.26,mod(ink,1.2,12)],[.54,ink],[.78,mod(ink,.73)],[1,mod(ink,.44)]]:
    [[0,mod(ink,.8,18)],[.085,mod(ink,1.14,35)],[.16,mod(ink,1.02,12)],[.43,ink],[.48,mod(ink,1.06)],[.51,mod(ink,.76)],[.94,mod(ink,.43)],[1,mod(ink,.88,27)]]);
  const highlight=grad(145,217,1165,580,[[0,'#fff2dc'],[.24,'#798595'],[.48,'#c3ccd9'],[.63,'#6b7078'],[.87,'#b8c1cc'],[1,'#3c444e']]);
  function pat(shape,pattern=dust,a=.36){
    ctx.save();ctx.globalAlpha=a;ctx.globalCompositeOperation='overlay';fill(shape,pattern);ctx.restore();
  }
  function shadow(shape,offset=5){
    ctx.save();ctx.shadowColor='#040305d9';ctx.shadowBlur=offset*2;
    ctx.shadowOffsetX=offset*.42;ctx.shadowOffsetY=offset;
    fill(shape,'#0d0e15');ctx.restore();
  }
  function panel(shape,ink,x,y,w,h,depth=4,texture='metal'){
    const p=path(shape);const soft=texture==='leather';
    const edge=grad(x,y,w*.34,h,[[0,'#fbf2e2'],[.3,mod(ink,1.3,52)],[.57,mod(ink,.44,32)],[1,'#08090a']]);
    if(depth>1)shadow(p,depth+1);
    ctx.save();ctx.translate(0,depth);
    stroke(p,'#070912',depth+2);fill(p,mod(ink,.36));ctx.restore();
    stroke(p,'#0e0d11',depth+3);
    fill(p,material(ink,x,y,w,h,soft));
    if(texture==='carbon'){
      ctx.save();ctx.globalAlpha=.51;fill(p,carbon);ctx.restore();
    }
    stroke(p,edge,Math.max(1.3,depth*.83));
    cut(p,()=>{
      ctx.translate(-1.5,-1.5);stroke(p,'#040507bb',depth*.78);
      ctx.translate(3,3);stroke(p,soft?'#e0c59477':'#feeee777',1.3);
      pat(p,soft?leather:dust,soft?.66:.49);
    });
  }
  function bolt(x,y,r=8){
    at(x,y,0,()=>{
      const ring=(k,c)=>fill(ellipse(0,0,k*r),c);
      ring(1.24,material(steel,0,r,0,-2*r));ring(1.06,'#08090d');ring(.8,material('#b6b6b4',-r,-r,2*r,2*r));
      const nut=new Path2D();
      for(let i=0;i<6;i++)nut.lineTo(Math.cos(i*tau/6)*r*.41,Math.sin(i*tau/6)*r*.41);
      nut.closePath();stroke(nut,'#decebf9a',1.6);fill(nut,'#181513');
      stroke('M-'+r*.36+' 0 L0 '+r*.34+' L'+r*.36+' 0','#524f4d',1.8);
    });
  }
  function diode(shape,color,w=6,level=1){
    ctx.save();ctx.shadowBlur=w*2.28;ctx.shadowColor=color;ctx.globalAlpha=level;
    stroke(shape,color,w);ctx.shadowBlur=0;stroke(shape,'#fffcee',w*.29);ctx.restore();
  }
  function engraving(str,x,y,size,col='#e4e8e9'){
    ctx.font='italic 900 '+size+'px Arial';ctx.fillStyle=col;ctx.fillText(str,x,y);
  }
  function stitches(shape,w=16){
    cut(shape,()=>{
      ctx.setLineDash([8,4]);stroke(shape,'#160b06ba',w+1);
      ctx.translate(0,1);stroke(shape,'#edc492cc',w-3);
      ctx.setLineDash([]);stroke(shape,'#1c130eb0',w-6);
    });
  }
  return {ctx,fill,stroke,cut,ellipse,box,line,at,material,highlight,pat,shadow,panel,bolt,diode,engraving,stitches,grad};
}

export function drawGear(canvas,source,gloveId=0,launcherId=0,tintId=0,omitCord=false){
  if(canvas.width!==W)canvas.width=W;if(canvas.height!==H)canvas.height=H;
  const ctx=canvas.getContext('2d');
  ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,W,H);
  ctx.lineCap='round';ctx.lineJoin='round';ctx.drawImage(source,0,0,W,H);
  const kit=workshop(ctx);
  const atlas=document.getElementById('kitSource');
  const sport=document.getElementById('sportSource');
  const cap=[3,4,5,-1,0,1,2][launcherId],hand=[3,-1,4,5,-1,0,1,2][gloveId];
  const photo=atlas?.naturalWidth&&sport?.naturalWidth;
  if(photo&&(cap>=0||hand>=0)){
    const step=[0,514,1012],dy=[11,-724,-1478,50,-733,-1264],pitch=[1.5,1.5,1.5,1.3,1.49,1.3];
    const stamp=i=>{
      const j=i%3,y=step[j],h=(step[j+1]||1536)-y;
      ctx.drawImage(i>=3?sport:atlas,0,y,1024,h,0,dy[i]+y*pitch[i],1536,h*pitch[i]);
    };
    const oldGrip='M418 0 L423 301 Q426 351 513 360 L630 358 L682 410 Q484 560 424 582 L401 658 V1024 H1560 V0 Z';
    const newGrip='M508 0 L516 272 Q525 318 585 321 L634 321 L645 429 L496 520 L471 566 V1024 H1550 V0 Z';
    if(cap>=0){
      ctx.clearRect(0,0,W,H);
      ctx.save();ctx.clip(new Path2D('M0 0 H511 L531 288 L565 322 H666 V423 L504 535 L462 555 H358 V691 H0 Z'));
      stamp(cap);
      if(tintId){
        // Keep the machined edges, contact shadows and alpha. Restrict the
        // new enamel to the cover below the spool and above the bayonet.
        const frame=ctx.getImageData(0,170,658,445),p=frame.data;
        const swatch=[null,[255,173,42],[46,112,255],[29,221,183],[168,89,254],[244,248,255],[232,101,44]][tintId];
        const top=[268,261,255,273,246,224][cap],bottom=[518,509,528,533,500,504][cap];
        for(let y=0;y<445;y++)for(let x=0;x<658;x++){
          const a=4*(y*658+x);if(!p[a+3])continue;
          const b=y+170,plate=Math.min(1, (b-top-5)/34,(bottom+47-b)/32,(646-x)/52);
          if(plate<=0)continue;
          const r=p[a],g=p[a+1],blue=p[a+2],luma=.288*r+.59*g+.122*blue;
          const sat=Math.max(r,g,blue)-Math.min(r,g,blue);
          let mix=plate*Math.min(1,Math.max(0,(luma-16)/27))*Math.min(1,Math.max(0,(233-luma)/60));
          if(luma<40||sat<14&&luma<65)mix*=.34;
          const shade=Math.min(1,.10+luma/158),reflect=Math.max(0,luma-159);
          for(let j=0;j<3;j++)p[a+j]=p[a+j]*(1-mix)+(swatch[j]*shade+reflect)*mix;
        }
        ctx.putImageData(frame,0,170);
      }
      ctx.restore();
      const {panel,material,bolt,fill}=kit;
      for(const x of [128,261]){
        const lf=x===128;
        panel('M'+x+' 579 h28 v38 h'+(lf?15:-15)+' v18 h'+(lf?-43: -13)+' Z',steel,x,575,28,5,2.5);
        bolt(x+14,591,6.4);
      }
      ctx.save();ctx.clip(new Path2D(hand>=0?newGrip:oldGrip));
      if(hand>=0)stamp(hand);else ctx.drawImage(source,0,0,W,H);
      ctx.restore();
    }else{
      ctx.clearRect(0,0,W,H);
      ctx.save();ctx.clip(new Path2D(newGrip));stamp(hand);ctx.restore();
      launcher(kit,launcherId,tintId);clutches(kit,launcherId,tintId);
    }
  }else{
    launcher(kit,launcherId%4,tintId);
    clutches(kit,launcherId%4,tintId);
  }
  if(!omitCord)cords(kit,launcherId,tintId,0);
  if(gloveId&&gloveId<5&&(!photo||hand<0))gauntlet(kit,gloveId);
  ctx.restore();return canvas;
}
const defaults=[['#979fac','#ab231e','#ff7621'],['#be211c','#c6cfdb','#ff6532'],['#be6d0a','#31282b','#ffaf29'],['#264c76','#76dff5','#37e3ff'],['#425264','#63dce6','#3aefff'],['#825826','#fd8410','#ff8941'],['#a07640','#e3b33b','#ecc453']];
const gunBounds='M0 100 H416 L423 300 C426 372 512 363 604 355 L644 378 L678 411 C608 469 545 538 429 577 L404 587 H330 L312 557 L91 544 L65 573 H0 Z';
function clutches(k,id,tint){
  const {ctx,ellipse,fill,at,stroke,box,bolt,panel,pat,material,grad,cut}=k;
  const [main,trim,light]=tint?finish[tint]:defaults[id];
  const chrome=grad(68,0,280,0,[[0,'#12171c'],[.14,'#777979'],[.21,'#eeeeef'],[.32,'#92969d'],[.4,'#404852'],[.62,'#0d101a'],[.89,'#586777'],[.94,'#d5d7d7'],[1,'#343237']]);
  ctx.clearRect(0,546,324,102);
  panel('M95 517 Q207 503 311 525 L308 556 Q194 575 98 554 Z',night,111,511,0,45,4);
  fill('M82 548 Q202 520 328 549 V576 Q200 610 82 575 Z',chrome);
  const p='M77 543 Q201 531 331 545 L329 564 Q200 541 76 564 Z';
  fill(p,material(main,69,537,244,0));stroke(p,'#0c1019',3.5);pat(p);
  stroke('M78 547 Q197 526 329 547','#d1d5de93',2);
  stroke('M81 571 Q200 599 326 571','#0e141c',6);
  for(let j=0;j<16;j++){
    const x=92+j*15,y=569-8*((x-209)/111)**2;
    fill(box(x,y,8,11,2),'#10131a');
  }
  const clip='M102 577 C154 568 267 568 312 579 V603 Q205 629 102 603 Z';
  fill(clip,chrome);pat(clip);stroke(clip,'#070b11',2.8);
  fill(ellipse(207,603,105,16),'#0f1723');
  stroke(ellipse(207,604,79,11),'#677384',3.5);
  fill(ellipse(207,606,50,9),chrome);
  for(const j of [-1,1]){
    at(j<0?116:293,583,0,()=>{
      ctx.scale(-j,1);
      panel('M-13 0 L18 3 L20 39 H47 L37 62 L-4 57 L-13 39 Z',metalClaw(id),12,-3,14,65,3);
      fill('M-10 0 L13 3 L13 38 L-8 38 Z',material(trim,-11,0,22,0));
      bolt(1,14,7);
      stroke('M-6 45 H31 L38 43','#fffcf089',2);
    });
  }
  function metalClaw(i){return i===1||i===3?steel:gun;}
  // Transverse housed winding wheel visible above the rectangular body.
  const cy=[313,323,278,296][id];
  const underside='M93 '+cy+'h259v31 q-103 41 -259 0z';
  fill(underside,chrome);
  fill(ellipse(220,cy+18,130,41),chrome);
  for(let j=0;j<3;j++){
    stroke(ellipse(220,cy+18-j*6,129,39),'#0f1420',4);
    stroke(ellipse(220,cy+16-j*6,129,39),trim,2.4);
  }
  at(219,cy,0,()=>{
    ctx.scale(1,.386);
    const hull=ellipse(0,0,136);
    fill(hull,material(main,-70,-170,132,285));
    stroke(hull,'#0a0d11',6.5);stroke(ellipse(0,0,124),'#e1e6e6',3.5);
    fill(ellipse(0,0,108),'#090e18');fill(ellipse(0,0,98),chrome);
    for(let j=0;j<24;j++)at(0,0,j*tau/24,()=>{
      fill(box(-8,-112,16,34,2),j%4?steel:trim);
      stroke(box(-8,-112,16,34,2),'#080b12',2);
    });
    fill(ellipse(0,0,74),material(gun,0,-100,0,200));
    for(let j=0;j<6;j++)at(0,0,j*tau/6,()=>fill(box(-9,-66,18,24,3),trim));
    fill(ellipse(0,0,41),trim);bolt(0,0,25);
    pat(hull);
  });
  panel('M96 '+(cy-24)+' l54 3 8 37 -51 -5z',gun,93,cy-23,0,37,2);
  fill(ellipse(122,cy-9,16,8),'#070912');
  stroke(ellipse(122,cy-9,16,8),'#c8c5bc',2);
}
let handles=new Map();
function cords(k,id,tint,power,pose){
  const [main,trim,light]=tint?finish[tint]:defaults[id];
  const {ctx,stroke}=k;
  const mouth=id!==3?312:122;
  const eye=[273,246,224,286,268,261,255][id],start=id!==3?eye-85:196;
  let x=mouth-5-power*572,y=start-power*(start-131),angle=-.19-.94*power;
  if(pose&&power>0){
    // Transform the clearance for the moving pull grip back into the tilted hand's space.
    const {x:cx,y:cy,size,theta,w,h,portrait}=pose;
    const c=Math.cos(theta),s=Math.sin(theta),unit=1536/size;
    const dx=Math.max((portrait?.102:.355)*w-cx,-size*.399)*unit,dy=((portrait?.155:.157)*h-cy)*unit;
    const px=205+dx*c+dy*s,py=Math.max(123,610-dx*s+dy*c);
    x=mouth-5+(px-mouth+5)*power;y=start+(py-start)*power;
    const a=Math.atan2(x-mouth,eye-y);
    angle=-.19+(a+.19)*Math.min(1,power*3.5);
  }
  const path='M'+mouth+' '+eye+' Q'+((x+mouth)*.5+6)+' '+((y+eye)*.5+4*(1-power))+' '+x+' '+y;
  stroke(path,'#090c10',12);stroke(path,'#edd2a1',8);
  ctx.save();ctx.setLineDash([3,4]);stroke(path,'#3d322c',7);ctx.restore();
  stroke(path,'#faf3ea88',2);
  if(power>.015&&id>=4){
    ctx.save();
    ctx.globalAlpha=power;
    if(id===6){
      ctx.translate(523,368);ctx.rotate(-2.32+4.44*power);
      stroke('M0 6 L0 -30','#250e04',5);
      stroke('M0 3 L0 -28','#b1210d',2.5);
      ctx.fillStyle='#58472d';ctx.beginPath();ctx.arc(0,0,4,0,Math.PI*2);ctx.fill();
    }else{
      ctx.globalCompositeOperation='lighter';
      ctx.shadowBlur=18;ctx.shadowColor=id===4?'#30dfff':'#ff8714';
      const hot=id===4?'#49b9ff':'#ff6816';
      for(let j=0;j<2;j++){
        const x=359-j*12,y=(id===4?424:404)+26*j;
        stroke('M'+x+' '+y+'h'+(65*power),hot,5);
      }
    }
    ctx.restore();
  }
  const key=id*10+tint;
  if(!handles.has(key)){
    const c=document.createElement('canvas');c.width=248;c.height=167;
    const g=c.getContext('2d');g.translate(124,46);g.lineJoin='round';g.lineCap='round';
    const {box,fill,material,panel,bolt,stroke,pat}=workshop(g);
    const primary=id===0&&!tint?trim:main;
    panel('M-37 12 L33 12 L26 55 L16 68 L-18 68 L-27 58 Z',gun,0,12,0,60,3);
    panel('M-104 -13 L-90 -25 L90 -25 L105 -13 L101 19 L70 27 H-75 L-104 15 Z',primary,0,-30,0,58,3);
    fill(box(-69,-16,138,32,7),material(night,0,-17,0,29));
    for(let j=0;j<11;j++)fill(box(-61+j*12,-14,5,28,2),gun);
    bolt(85,-1,8);bolt(-85,-1,8);
    stroke('M-93 -17 H90','#f9f4e69e',2.5);
    fill('M-16 34 H15 L12 58 H-12Z',primary);pat(box(-91,-20,176,40));
    handles.set(key,c);
  }
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);
  ctx.drawImage(handles.get(key),-124,-46);ctx.restore();
}
export function drawCord(canvas,launcherId=0,tintId=0,power=0,pose){
  if(canvas.width!==2304)canvas.width=2304;if(canvas.height!==1024)canvas.height=1024;
  const ctx=canvas.getContext('2d');
  ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,1480,1024);ctx.translate(768,0);
  ctx.lineJoin='round';ctx.lineCap='round';
  cords({ctx,stroke:(s,color,w)=>{ctx.strokeStyle=color;ctx.lineWidth=w;ctx.stroke(path(s))}},launcherId,tintId,Math.max(0,Math.min(1,power)),pose);ctx.restore();
}
function launcher(k,id,tint){
  const {ctx,fill,stroke,cut,ellipse,box,line,at,material,pat,panel,bolt,diode,engraving,grad}=k;
  const [main,trim,light]=tint?finish[tint]:defaults[id];
  const beam=(x,y,r,l,color)=>{
    panel(box(x,y,r,l,8),color,x,y,0,l,3);
    stroke(line(x+4,y+5,x+r-4,y+5),'#ffeacb8f',1);
  };
  const rotation=(x,y,r,outline,core,steps,letters)=>{
    at(x,y,0,()=>{
      const cover=(scale,ink,a=1)=>fill(ellipse(0,0,r*scale),material(ink,-a*r,-a*r,1.45*a*r,2*a*r));
      panel(ellipse(0,0,r),night,0,-r,0,r*2,6);
      cover(.985,outline);cover(.94,night);cover(.88,jet,-1);cover(.83,core);
      for(let j=0;j<steps;j++)at(0,0,j*tau/steps,()=>{
        const w=4.2*r/steps;
        fill(box(-w/2,-r*.954,w,r*.114,1.5),j%4?outline:'#eae9e4');
        if(j%4===0)stroke(line(0,-r*.82,0,-r*.754),light,2);
      });
      cover(.739,night);
      for(let j=0;j<12;j++)at(0,0,j*tau/12,()=>{
        const vane='M'+(-r*.06)+' '+(-r*.66)+'l'+r*.22+' 0L'+r*.17+' '+(-r*.31)+'L0 '+(-r*.38)+'Z';
        fill(vane,material(j%3?steel:outline,0,-r*.68,r*.06,r*.34));stroke(vane,'#0e1422',1.5);
      });
      cover(.44,outline);cover(.396,jet);cover(.351,core);pat(ellipse(0,0,r));
      if(letters)engraving(letters,-r*.251,r*.089,r*.235,'#fefefe');
      else bolt(0,0,r*.214);
    });
  };
  // Retain the thumb and every finger in front of the housing.
  cut(gunBounds,()=>{
    {
      ctx.clearRect(0,100,695,483);
      // The ferrous receiver and original chuck remain coaxial with the top.
      panel('M91 413 H575 L597 502 L528 540 L440 568 H332 L308 540 L90 524 Z',gun,111,414,0,121,5);
      fill('M93 507 Q201 480 326 524 L327 555 Q211 513 95 542 Z',material(steel,86,0,241,0));
      stroke('M93 536 Q217 503 319 551','#080a0dbe',6);
    }
    if(id===0){
      panel('M39 351 L97 291 H349 L415 320 L473 346 H646 L683 431 L543 515 L493 534 L432 561 L83 529 L38 484 Z',gun,246,296,10,232,7);
      panel('M377 360 L512 346 H647 L679 414 L548 510 L433 529 H370 Z',trim,431,351,22,151,5);
      panel('M72 319 L109 291 L343 285 L397 304 L446 374 L392 406 L47 394 L35 348 Z',steel,178,287,5,117,4);
      panel('M39 373 L81 352 H374 L415 376 L415 479 L368 524 H87 L38 485 Z',main,185,346,-8,191,6);
      panel('M61 418 L113 373 H333 L377 410 V469 L351 498 H96 L61 470 Z',night,171,363,11,144,4);
      panel('M70 419 L112 385 L190 385 L218 411 L218 466 L175 486 L103 486 L71 465 Z',trim,136,385,10,99,2);
      panel(box(98,403,94,66,9),gun,98,404,0,62,3.7);
      for(let i=0;i<3;i++)beam(111,410+i*18,68,13,night);
      rotation(302,435,64,steel,trim,24,'R');
      bolt(69,385,9);bolt(380,386,9);bolt(366,493,9);bolt(83,491,9);
      for(let i=0;i<7;i++)at(438+i*25,403,i*.01+.29,()=>beam(-6,-42,14,113,main));
      panel(box(427,413,122,37,6),night,437,416,0,33,3);
      engraving('S P I N   /   R',433,437,15);
    }
    if(id===1){
      panel('M28 400 L151 318 L361 283 L422 315 L477 333 L663 348 L666 423 L491 522 L126 515 L13 461 Z',gun,280,266,49,249,9);
      panel('M53 393 L167 317 L353 291 L402 317 L279 336 L237 384 L119 402 L24 444 Z',main,138,299,17,128,5);
      panel('M15 456 L118 412 L222 391 L306 400 L380 444 L333 510 L112 504 Z',main,88,380,15,143,6);
      panel('M250 378 L297 331 L387 319 L531 342 L516 377 L344 382 L324 398 Z',trim,320,314,11,85,4);
      for(let i=0;i<4;i++)at(311+29*i,347-i*2,-.64,()=>beam(-16,-4,47,11,night));
      panel('M53 444 L116 421 L174 422 L148 477 L87 477 Z',night,88,407,35,71,3);
      for(let i=0;i<3;i++)stroke(line(84+14*i,453+6*i,146,431+8*i),i===1?trim:steel,3.7);
      panel('M264 494 L321 401 L475 384 L643 380 L622 439 L539 474 L445 505 Z',main,424,375,16,139,6);
      panel('M271 499 L339 432 L623 401 L601 433 L385 477 L353 507 Z',trim,340,427,10,62,3);
      panel('M327 486 L382 444 L577 422 L512 459 L393 492 Z',night,357,440,0,62,3);
      diode('M343 483 L391 455 L553 432',light,5);
      rotation(236,438,76,trim,main,24,'01');
      bolt(65,408,9);bolt(359,408,7);bolt(541,396,8);bolt(121,489,6);
      engraving('VX  /  01',163,360,13,'#fff7e8');
      stroke('M26 448 L120 407 L193 396','#e4edfb9e',2);
    }
    if(id===2){
      panel('M40 322 L93 263 H273 L305 302 L406 304 L481 342 L608 348 L673 414 L564 519 L438 562 L290 534 L80 523 L29 488 Z',trim,240,272,10,263,7);
      panel('M44 333 L88 283 L258 279 L294 309 L289 367 L55 367 Z',main,116,277,0,92,4);
      for(let i=0;i<6;i++)beam(100+i*27,291,18,49,gun);
      panel('M34 379 L63 360 L290 364 L334 436 L284 526 L80 515 L31 486 Z',main,130,351,-6,169,8);
      panel('M55 394 L86 381 L211 383 L251 425 L219 490 L83 482 L55 464 Z',night,80,367,18,117,4);
      for(let i=0;i<4;i++)beam(82,395+i*21,122+((i+1)%3)*5,13,steel);
      for(let i=0;i<4;i++)at(124+i*35,504,.68,()=>fill(box(-10,-4,16,17),trim));
      panel('M314 314 H419 L496 345 L582 350 L601 441 L551 514 L504 526 L478 540 L332 531 L274 479 V358 Z',main,337,319,17,215,7);
      panel('M479 373 H622 L599 437 L544 479 L483 478 Z',trim,483,358,39,149,4);
      for(let i=0;i<3;i++)diode(line(508,399+15*i,577,399+15*i),light,6);
      rotation(393,421,101,steel,main,32,'HX');
      for(const [x,y] of [[69,335],[273,341],[71,495],[250,392],[251,478],[501,358],[484,491],[99,277]])bolt(x,y,9.4);
      fill(box(98,351,140,27,3),trim);engraving('H / 2   TORQUE',109,371,15);
    }
    if(id===3){
      panel('M49 354 L115 295 L328 279 L435 304 L633 350 L685 415 L538 510 L426 540 L241 522 L67 512 L29 459 Z',gun,83,273,48,242,9);
      panel('M51 362 L119 300 L325 290 L447 313 L417 367 L177 350 L84 393 Z',main,83,287,11,79,3);
      panel('M318 340 L332 284 L387 254 L408 267 L411 310 L489 362 Z',trim,347,255,12,106,4);
      stroke('M349 314 L389 281 L397 285','#0c1928',5);
      panel('M29 394 L87 344 L232 329 H430 L551 360 L608 446 L507 516 L193 535 L79 506 L29 461 Z',main,258,320,40,233,7);
      panel('M117 362 L197 343 H446 L543 387 L537 456 L478 490 L226 505 L121 481 Z',night,284,344,19,171,5);
      for(let i=0;i<2;i++){
        const y=361+i*63;
        beam(175,y,317,56,steel);
        beam(190,y+6,286,44,gun);
        fill(box(200,y+12,266,33,11),grad(175,y+8,0,40,[[0,'#05080b'],[.17,light],[.29,'#fffbf4'],[.45,light],[.9,mod(light,.39)],[1,'#06080f']]));
        diode(line(210,y+23,459,y+23),light,8,.77);
      }
      for(const x of [231,268,398,435]){
        panel(box(x,347,20,145,7),steel,x,347,20,0,2.6);
        stroke(line(x+14,365,x+13,472),'#080910',3);
      }
      rotation(333,419,92,main,trim,28);
      fill(ellipse(333,417,37),material(gun,302,376,32,80));
      diode(ellipse(333,417,29),light,8);fill(ellipse(333,417,14),light);
      diode(line(322,418,344,418),light,12);fill(ellipse(326,410,5),'white');
      for(let i=0;i<4;i++)panel('M'+(57+i*22)+' 374 l11 -9 9 105 -13 -5 Z',i===1?trim:gun,46,368,18,113,3);
      panel('M117 498 L176 485 L299 508 L311 526 L184 523 Z',trim,197,476,6,57,2);
      for(const [x,y] of [[57,473],[179,375],[162,460],[510,399],[516,439],[367,312]])bolt(x,y,8);
    }
    // Contact shadows just below the index and raised thumb.
    ctx.save();ctx.globalCompositeOperation='source-atop';
    fill('M414 293 H683 V468 L598 422 L470 399 Q407 387 414 293',grad(0,351,0,62,[[0,'#09070aee'],[1,'#08071000']]));
    ctx.restore();
    ctx.save();ctx.shadowColor='#000';ctx.shadowBlur=22;
    stroke('M434 572 Q575 539 694 377','#060509bb',15);ctx.restore();
  });
}
function gauntlet(k,id){
  const {ctx,fill,stroke,ellipse,box,line,at,cut,material,pat,panel,bolt,diode,engraving,stitches}=k;
  const leather=id===1,cyber=id===4;
  const [outer,back,edge]=[null,['#a15c32','#623922','#ebb877'],['#d8e0e3','#596574','#fa2f1d'],['#292c39','#161925','#eba734'],['#642eae','#302453','#48f4ff']][id];
  const armor=(p,x,y,w,h,color=outer,s=5)=>{
    panel(p,color,x,y,w,h,s,leather?'leather':id===3&&color===outer?'carbon':'metal');
    if(leather)stitches(p,14);
  };
  // Reinforcement pads follow the curved silhouettes of the individual digits.
  const fingers=[
    [633,531,-.476,.99],[673,646,-.505,.91],[730,741,-.52,.74],[785,803,-.55,.52]
  ];
  for(const [x,y,a,q] of fingers)at(x,y,a,()=>{
    ctx.scale(q,q);
    const p='M-17 -8 Q-1 -12 20 -6 L22 71 L15 82 Q-2 88 -20 84 L-24 70 Z';
    armor(p,0,-3,0,92,outer,2.3);
    if(!leather){
      stroke('M-12 6 H11 M-13 15 H12 M-14 23 H12',back,4);
      stroke('M-15 64 H11',edge,4.5);
    }
  });
  const cover='M788 297 Q835 212 896 187 Q984 205 1097 283 Q1038 318 1005 411 Q903 376 788 313 Z';
  armor(cover,858,208,75,187,back,4);
  const knuckles=[
    'M802 303 Q848 218 895 194 Q927 191 962 220 Q897 237 860 333 L810 317Z',
    'M872 335 Q905 244 964 228 Q991 227 1027 257 Q968 283 941 366 L884 350 Z',
    'M953 369 Q986 282 1034 266 Q1056 267 1081 285 Q1028 319 997 394 L966 381 Z'
  ];
  knuckles.forEach((p,i)=>{
    armor(p,873+62*i,181+36*i,52,122,outer,6);
    if(!leather)cut(p,()=>{
      const x=831+i*73,y=298+i*29;
      stroke('M'+x+' '+y+' q26 -60 71 -84',back,9);
      diode('M'+x+' '+y+' q21 -52 48 -67',edge,4.5);
    });
  });
  const trim='M719 302 Q761 211 814 174 L856 183 Q798 226 757 316 Z';
  armor(trim,765,176,7,129,leather?outer:back,2.6);
  if(!leather)diode('M737 298 Q781 208 826 182',edge,6);
  // Palm brace, shaped around the stitched flex joint at the base of the thumb.
  const under='M722 511 L754 471 L901 425 L973 459 L1003 494 L1070 535 L1112 586 L1111 661 L1086 696 L948 624 Q884 579 828 600 Q713 626 712 553 Z';
  armor(under,861,431,14,244,back,9);
  const thumb='M740 517 Q765 482 893 448 L969 493 Q972 555 923 581 Q891 564 831 586 Q715 610 731 539Z';
  const wrist='M977 496 L1072 553 L1096 590 L1091 665 L949 580 Z';
  if(leather){
    const patch='M739 518 Q795 487 897 446 L1088 573 L1097 657 L907 570 Q878 562 830 582 Q727 607 726 551 Z';
    armor(patch,844,439,33,206,outer,4);
    for(let n=0;n<2;n++)stroke('M763 '+(529+19*n)+' Q805 '+(516+17*n)+' 902 '+(480+18*n)+' L1077 '+(591+20*n),n?'#73462b':edge,8);
    bolt(753,548,9);bolt(1077,624,9);
  }else{
    armor(thumb,802,439,39,149,outer,7);
    armor(wrist,997,505,26,162,outer,6);
    if(cyber){
      panel(ellipse(844,522,63,50),back,824,473,12,97,5);
      diode(ellipse(844,521,46,36),edge,7);
      fill(ellipse(844,519,28,21),'#3b4488');diode('M824 520 L848 503 L841 519 H866 L840 538',edge,7);
      diode('M957 516 L1056 584 L1078 633',edge,6);
    }else{
      const bevel='M765 530 L887 476 L935 498 L907 539 L784 562 L748 547 Z';
      panel(bevel,back,871,468,17,95,3.5);
      for(let i=0;i<3;i++)at(816+28*i,532-10*i,-.32,()=>fill('M-11 -14 H8 L-2 13 H-21 Z',edge));
      for(let i=0;i<3;i++)stroke(line(990+i*23,540+i*14,975+i*23,572+i*14),back,12);
      diode('M980 588 L1074 642',edge,5);
    }
    bolt(761,524,6);bolt(916,488,7);bolt(1064,576,7);
  }
  const strap='M1107 384 L1215 377 L1243 405 L1260 636 L1243 663 L1124 673 L1094 639 L1084 429 Z';
  armor(strap,1103,393,32,285,outer,6);
  const guard='M1113 421 L1209 413 L1236 434 L1244 610 L1226 636 L1125 642 L1111 628 L1100 442 Z';
  armor(guard,1116,432,42,175,back,4);
  if(leather){
    for(let i=0;i<2;i++)at(1171,497+i*61,-.063,()=>{
      fill('M-42 -23 L0 4 L42 -23 V4 L0 34 L-42 4 Z','#ebc795');pat('M-42 -23 L0 4 L42 -23 V4 L0 34 L-42 4 Z');
    });
  }else{
    for(let i=0;i<3;i++)at(1170,477+i*43,-.062,()=>{
      const shape='M-43 -20 L0 2 L43 -20 V-1 L0 24 L-43 0 Z';
      fill(shape,material(edge,0,-20,0,40));diode('M-34 -8 L0 11 L32 -7',edge,5);
    });
    engraving(cyber?'ARC':'VX',1151,610,20);
  }
  for(const [x,y] of [[1112,415],[1211,405],[1133,650],[1234,641]])bolt(x,y,7);
  if(!leather){
    // Two wraparound articulated plates on the right, behind the buckle.
    const slab='M1365 299 Q1401 246 1505 233 L1555 217 V818 L1514 792 L1390 747 Q1322 678 1347 591 Q1377 448 1365 299 Z';
    armor(slab,1364,276,16,479,back,8);
    const cap='M1388 335 L1418 276 L1548 240 L1548 471 L1462 517 L1386 487 Z';
    armor(cap,1383,274,0,207,outer,7);
    const mid='M1389 510 L1462 542 L1547 498 L1547 771 L1395 717 L1369 656 Z';
    armor(mid,1377,499,0,196,outer,6);
    diode('M1394 492 L1463 528 L1539 484',edge,9);
    bolt(1413,331,12);bolt(1418,684,10);
  }
}
// Vintage glove artwork only. Trace the seams along the thumb and index
// finger so the real, moving receiver and its rubber grip show through.
const hands=[
 ['sport',425,243,191,'M335 0V162 Q339 209 417 208 L507 202 525 214 347 342 Q330 361 329 388 V512 H1024 V0Z'],
 ['classic',622,429,296,'M423 0V304 Q430 372 561 358 L646 355 677 381 679 404 Q531 540 444 565 Q421 580 419 607 V1024 H1536 V0Z'],
 ['sport',434,729,190,'M337 522V644 Q333 693 424 694 L516 686 529 698 367 808 Q338 833 333 862 V1005 H1024 V522Z'],
 ['sport',422,1224,193,'M338 1024V1143 Q341 1191 415 1191 L515 1187 529 1198 358 1320 Q319 1342 317 1367 V1536 H1024 V1024Z'],
 null,
 ['kit',420,248,191,'M341 0V168 Q344 212 421 210 L508 203 526 207 348 332 Q320 350 317 371 V508 H1024 V0Z'],
 ['kit',420,724,188,'M344 523 V650 Q353 699 434 693 L511 688 528 702 376 794 Q333 818 331 849 V1008 H1024 V523Z'],
 ['kit',415,1228,193,'M343 1027 V1159 Q352 1195 427 1191 L506 1187 516 1198 354 1310 Q320 1346 320 1365 V1536 H1024 V1027Z']
];
hands[4]=hands[1];
const portraits=new Map();
export function glovePrint(id){
  if(portraits.has(id))return portraits.get(id);
  const [page,x,y,ppu,cut]=hands[id];
  const src=document.getElementById(page==='classic'?'gloveSource':page+'Source');
  if(!src.naturalWidth)return null;
  const sheet=document.createElement('canvas');
  const x0=page==='classic'?396:309,y0=page==='classic'?95:y<500?0:y<1000?520:1024;
  sheet.width=src.naturalWidth-x0;sheet.height=page==='classic'?810:510;
  const c=sheet.getContext('2d');
  c.translate(-x0,-y0);
  c.clip(new Path2D(cut));
  c.drawImage(src,0,0);
  if(page==='classic'){c.lineCap='round';c.lineJoin='round';gauntlet(workshop(c),id)}
  const photo={sheet,ppu,x:x-x0,y:y-y0};
  portraits.set(id,photo);
  return photo;
}
