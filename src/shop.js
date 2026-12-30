import {icon} from './icons.js';
import {ownsSkin} from './vault-model.js';
const $=id=>document.getElementById(id);
export const catalog=[
 ['原厂涂装',0,'','#c2c8d1','#272c38'],
 ['黑金日蚀',420,'日蚀徽章 · 曜石黑与熔金尾焰','#ffbf31','#855112'],
 ['极地脉冲',540,'冰晶星芒 · 珍珠白与冰蓝尾焰','#94f1fe','#236882'],
 ['霓虹幻影',780,'幻影面甲 · 碳纤黑与霓虹尾焰','#ff53cd','#84265f'],
 ['赤金天穹',1080,'赤玉王冠 · 鎏金甲与赤红尾焰','#fe4015','#8a270e'],
 ['零界机芯',560,'赛博朋克 · 拉丝钛甲与冰蓝光缝','#4deaff','#14283a'],
 ['荒原铆钉',480,'废土朋克 · 旧钢护板与锈蚀铆钉','#ff942c','#515136'],
 ['黄铜时计',600,'蒸汽朋克 · 黄铜齿轮与铜管仪表','#edba6e','#5f3624'],
 ['磁暴雷隼',0,'超导磁环 · 三翼后掠刃与玫红隼眼','#ff339f','#6523c8'],
 ['霜脊巨盾',0,'霜脊冰桥 · 六面盾甲与冰晶徽章','#ebf9ff','#174ad6'],
 ['潮汐龙卷',0,'深海潮汐 · 八叶涡轮与橙色配平环','#ff701d','#008980']
];
// Keep the saved IDs stable while displaying the free shells together.
export const skinOrder=catalog.map((_,i)=>i).sort((a,b)=>Number(catalog[a][1]>0)-Number(catalog[b][1]>0));
const initial={cores:[0,0,0],plates:[0,0,0],colors:Array.from({length:3},()=>Array(4).fill(null)),bits:[0,1,2],weights:[0,0,0],paints:[0,0,0],owned:catalog.map(([,price])=>price===0),gold:600,type:0,arena:3,airVersion:1};
const KEY='spin-clash-garage-1';
export let garage=JSON.parse(JSON.stringify(initial));
let persistent=true;
try{
 const old=JSON.parse(localStorage.getItem(KEY));
 if(old&&Array.isArray(old.owned)&&[5,8,catalog.length].includes(old.owned.length)&&old.owned[0]&&
  ['bits','paints','weights'].every(k=>Array.isArray(old[k])&&old[k].length===3&&old[k].every(v=>Number.isInteger(v)&&v>=0&&v<(k==='paints'?catalog.length:6)))&&
  old.paints.every(i=>initial.owned[i]||ownsSkin(old,i))&&[0,1,2].includes(old.type)&&Number.isInteger(old.arena)&&old.arena>=0&&old.arena<=8&&Number.isSafeInteger(old.gold)&&old.gold>=0){
   garage={...garage,...old,owned:initial.owned.map((free,i)=>free||ownsSkin(old,i))};
   if(!old.airVersion&&old.arena===0)garage.arena=3;garage.airVersion=1;
   for(const k of ['cores','plates'])if(!Array.isArray(old[k])||old[k].length!==3||!old[k].every(v=>Number.isInteger(v)&&v>=0&&v<6))garage[k]=[0,0,0];
   const safeColor=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)?v:null;
   garage.colors=initial.colors.map((row,i)=>row.map((_,j)=>safeColor(old.colors?.[i]?.[j])));
 }
}catch{persistent=false}
export const modsFor=t=>({core:garage.cores[t],plate:garage.plates[t],colors:garage.colors[t].slice()});
let toastEnd;
export function toast(t){
 clearTimeout(toastEnd);$('toast').textContent=t;$('toast').hidden=false;toastEnd=setTimeout(()=>$('toast').hidden=true,2100);
}
export function save(){
 $('money').textContent=garage.gold<10000?garage.gold.toLocaleString('en-US'):Math.floor(garage.gold/1000)+'k';
 $('money').title=garage.gold+' 枚金币';
 try{localStorage.setItem(KEY,JSON.stringify(garage));return true}catch{
   if(persistent)toast('浏览器不允许存档，本次配置仅在当前页面保留');
   persistent=false;return false;
 }
}
import {gloves,launchers,tints} from './gauntlet.js';
import {trails,previewTrail} from './trails.js';
export const palettes=[
 ['极光','21fac0','7719ff','b8dfff','3cffee'],['熔核','ff4914','161723','ff9717','ff480d'],
 ['赤雪','edf6ff','f71138','788ba3','ff173f'],['暗潮','192438','00daff','3370a1','00ddff'],
 ['紫电','812aff','ff4597','6b579f','dd5bff'],['猎蜂','ffd021','272734','52576a','ffbb18']
];
const groups={set:'风格套装',launcher:'发射器',tint:'发射器配色',glove:'手套',trail:'战斗拖尾',palette:'整机配色',skin:'主题涂装'};
const codes={set:'SERIES',launcher:'LAUNCHER',tint:'FINISH',glove:'GLOVE',trail:'TRAIL',palette:'COLOR',skin:'LIVERY'};
const combo=i=>palettes[i].slice(1).map(c=>'#'+c);
const bundled=i=>({skin:5+i,launcher:4+i,glove:5+i,trail:7+i});
const missing=i=>Object.entries(bundled(i)).filter(([part,id])=>!unlocked(part,id));
const section={
 set:['赛博朋克','废土朋克','蒸汽朋克'].map((name,i)=>({
    name,ink:['#27d7ff','#eb8128','#edb25d'][i],
    desc:['零界机芯 · 碳纤护甲与离子航迹','荒原铆钉 · 旧牛皮与锈尘飞火','黄铜时计 · 红棕皮革与铜炉蒸汽'][i],
    get price(){return missing(i).reduce((sum,[part,id])=>sum+section[part][id].price,0)}
 })),
 launcher:launchers,tint:tints,glove:gloves,trail:trails,
 palette:palettes.map(([name,ink],i)=>({name,ink:'#'+ink,price:[260,240,320,360,420,440][i],desc:['薄荷极光配电紫环刃','熔岩橙配火金刃口','冷白外壳与鲜红脉冲','深海舰甲与冰蓝灯带','紫电装甲与玫红边锋','竞速黄与深灰合金'][i]})),
 skin:catalog.map(([name,price,desc,ink])=>({name,price,desc:desc.replace('尾焰','灯带')||'还原当前机体的原厂徽章与涂装',ink}))
};
const belongs=(k,i)=>Number.isInteger(i)&&i>=0&&i<section[k].length;
const unlockedList=Object.fromEntries(['glove','launcher','tint','trail','palette'].map(k=>[k,section[k].map((_,i)=>i===0&&k!=='palette'||garage.unlocks?.[k]?.[i]===true)]));
garage.unlocks=unlockedList;
export const unlocked=(k,i)=>belongs(k,i)&&(k==='set'?!missing(i).length:k==='skin'?ownsSkin(garage,i):garage.unlocks[k][i]);
garage.wear=Object.fromEntries(['glove','launcher','tint'].map(k=>[k,unlocked(k,garage.wear?.[k])?garage.wear[k]:0]));
garage.trailIds=[0,1,2].map(t=>unlocked('trail',garage.trailIds?.[t])?garage.trailIds[t]:0);
function activeItem(k){
 const t=garage.type;
 if(k==='set')return section.set.findIndex((_,i)=>garage.wear.tint===0&&Object.entries(bundled(i)).every(([part,id])=>activeItem(part)===id));
 if(k==='skin')return garage.colors[t].some(Boolean)?-1:garage.paints[t];
 if(k==='palette')return palettes.findIndex((_,i)=>unlocked(k,i)&&combo(i).every((c,j)=>garage.colors[t][j]===c));
 if(k==='trail')return garage.trailIds[t];
 return garage.wear[k];
}
function build(k,i){
 const t=garage.type;
 return {type:t,bit:garage.bits[t],weight:garage.weights[t],skin:k==='skin'?i:garage.paints[t],
  ...modsFor(t),...(k==='palette'?{colors:combo(i)}:k==='skin'?{colors:[]}:{})};
}
function canvas(w,h){
 const c=document.createElement('canvas');c.width=w;c.height=h;return c;
}
function parts(k,i){
 const w=k==='set'?{...bundled(i),tint:0}:{...garage.wear,[k]:i};
 return [w.glove,w.launcher,w.tint];
}
const coin='<i>'+icon('coin')+'</i>';
export class Store{
 constructor(view,ops){
   this.view=view;this.ops=ops;this.active=false;this.selected=0;this.time=0;this.pic=new Image();
   this.turn=0;this.tilt=0;
   const stage=$('gripSample');
   stage.onpointerdown=e=>{stage.setPointerCapture(e.pointerId);this.grab={id:e.pointerId,x:e.clientX,y:e.clientY}};
   stage.onpointermove=e=>{
     if(!this.grab||e.pointerId!==this.grab.id)return;
     this.turn=Math.max(-.83,Math.min(1.02,this.turn+(e.clientX-this.grab.x)*.008));
     this.tilt=Math.max(-.96,Math.min(.98,this.tilt+(e.clientY-this.grab.y)*.008));
     this.grab.x=e.clientX;this.grab.y=e.clientY;
   };
   stage.onpointerup=stage.onlostpointercapture=()=>this.grab=null;
   stage.ondblclick=()=>{this.turn=0;this.tilt=0};
   $('tryGear').onclick=()=>{
     if(this.kind!=='set'||!this.active)return;
     const i=this.selected;this.ops.sound();this.close();
     this.demo={id:i,...bundled(i),tint:0};this.sync();this.ops.trySet(this.demo);
   };
   this.icons=new Map();
   this.sync();
   for(const [k,name] of Object.entries(groups)){
     const b=document.createElement('button');b.dataset.kind=k;b.textContent=name;
     b.onclick=()=>{this.ops.sound();this.tab(k)};$('supplyTabs').append(b);
   }
 }
 sync(){
   const {glove,launcher,tint}=this.demo||garage.wear;
   if(this.view.hands)this.view.hands.live=[glove,launcher,tint];
 }
 open(id,kind=id==null?'set':'skin'){
   if(this.active)return;
   this.active=true;this.turn=0;this.tilt=0;this.ops.enterShop();this.view.fx.clear();
   this.backText=$('back').lastChild.nodeValue;
   this.fromBench=document.body.classList.contains('editing');
   $('back').lastChild.nodeValue=$('back').ariaLabel=this.fromBench?'返回改装':'返回大厅';
   document.body.classList.add('shopping');
   this.tab(kind,id);
 }
 tab(k,i){
   this.kind=k;
   $('supply').dataset.kind=k;
   for(const b of $('supplyTabs').children)b.setAttribute('aria-pressed',b.dataset.kind===k);
   this.paint=k==='skin'||k==='palette'||k==='set';this.hand=k in garage.wear||k==='set';
   $('tryGear').hidden=k!=='set';
   $('gripSample').hidden=!this.hand;$('swipeTrail').hidden=k!=='trail';
   document.body.classList.toggle('showCoat',this.paint||this.hand);
   const box=$('collection');box.replaceChildren();
   for(const j of k==='skin'?skinOrder:section[k].keys()){
     const {name,ink}=section[k][j];
     const b=document.createElement('button');b.style.setProperty('--ink',ink);b.dataset.item=j;
     b.innerHTML='<img alt=""><strong>'+name+'<span class="price"></span></strong>';
     b.firstChild.src=this.thumbnail(k,j);
     if(k==='set'){b.dataset.series=j;b.title=Object.entries(bundled(j)).map(([p,n])=>section[p][n].name).join(' · ')}
     b.onclick=()=>{this.ops.sound();this.select(j)};
     box.append(b);
   }
   const same=activeItem(k);
   this.select(i??(same>0?same:k==='palette'||k==='set'?0:k==='launcher'?4:k==='glove'?5:k==='skin'?8+garage.type:1));
 }
 thumbnail(k,i){
   if(k==='set')return this.view.portraitOf(build('skin',5+i));
   if(this.paint)return this.view.portraitOf(build(k,i));

   const partsNow=parts(k,i);
   const key=k+'-'+(k==='trail'?i:partsNow.join('/'));
   if(this.icons.has(key))return this.icons.get(key);
   const out=canvas(286,194),ctx=out.getContext('2d');
   ctx.imageSmoothingQuality='high';
   if(k==='trail'){
     const temp=canvas(900,530);previewTrail(temp.getContext('2d'),i,1.58);
     ctx.drawImage(temp,52,205,788,267,0,42,286,116);
   }else{
     if(!this.view.hands?.still)return '';
     ctx.drawImage(this.view.hands.still(partsNow,k==='glove'),0,0);
     ctx.globalCompositeOperation='destination-in';const fade=ctx.createLinearGradient(223,0,275,0);
     fade.addColorStop(0,'white');fade.addColorStop(1,'transparent');ctx.fillStyle=fade;ctx.fillRect(0,0,286,194);
   }
   const uri=out.toDataURL('image/webp',.91);this.icons.set(key,uri);return uri;
 }
 step(n){const len=section[this.kind].length;this.select((this.selected+n+len)%len)}
 select(i){
   const k=this.kind;if(!belongs(k,i))return;
   this.selected=i;this.time=0;
   if(k==='set')$('supply').dataset.series=i;else delete $('supply').dataset.series;this.ordering=null;
   const {name,price,desc,ink}=section[k][i],owned=unlocked(k,i),same=activeItem(k);
   $('supply').style.setProperty('--ink',ink);
   $('skinName').textContent=name;$('paintDesc').textContent=desc;
   $('article').textContent=codes[k]+'  /  '+String(i+1).padStart(2,'0');
   $('offerType').textContent=k==='tint'?'发射器配色':groups[k];
   Array.from($('collection').children).forEach(b=>{
     const j=+b.dataset.item;
     b.setAttribute('aria-pressed',j===i);
     b.querySelector('.price').innerHTML=j===same?'<em>已装备</em>':unlocked(k,j)?'<small>已拥有</small>':coin+section[k][j].price;
   });
   const buy=$('purchase'),poor=!owned&&garage.gold<price;
   $('balanceNote').textContent=poor?'还差 '+(price-garage.gold)+' 金币，完成对战即可赚取':this.hand?'所有机体共用，外观不影响发射性能':k==='trail'?'装备至当前机体，可随配装一起存入收藏柜':k==='palette'?'应用四个区域的配色，保留当前徽章':'切换主题会一并还原分区配色';
   if(k==='skin'&&i>=8)$('balanceNote').textContent=garage.plates[garage.type]?'免费外观 · 在改装中换回原厂战刃，即可展示专属刃形':'免费外观 · 保留当前配件，切换时还原分区配色';
   buy.disabled=same===i||poor;
   buy.innerHTML=owned?'<span>'+(same===i?'已装备':'立即装备')+'</span>':poor?'<span>金币不足</span>':'<span>购买并装备</span>'+coin+'<b>'+price+'</b>';
   if(k==='set'){
     const place=['云轨天穹','熔岩跳台','风暴之眼'][i];
     $('balanceNote').textContent=place+' · '+(owned?'四件已集齐，可随时混搭':(4-missing(i).length)+'/4 已拥有，仅补齐缺少的单品');
     if(poor)buy.innerHTML='<span>还差 '+(price-garage.gold)+' 金币</span>';
   }
   if(this.paint){
     const b=k==='set'?build('skin',5+i):build(k,i);
     this.view.frameHero(b.type,b.bit,b.skin,b.weight,b);
     this.rect=$('carousel').getBoundingClientRect();
   }
   if(this.hand){
     this.held=parts(k,i);
     this.rect=$('carousel').getBoundingClientRect();
   }else if(k==='trail')this.pic.src=this.view.portraitOf(build(k,i));
   this.draw(0);
 }
 draw(dt){
   const k=this.kind,i=this.selected,v=this.view,t=this.time+=dt;
   if(this.paint||this.hand){
     if(this.width!==v.w||this.height!==v.h){this.rect=$('carousel').getBoundingClientRect();this.width=v.w;this.height=v.h;}
     const r=this.rect;
     if(this.hand)v.hands?.preview?.(this.held,r,k,t,this.turn,this.tilt);
     else{
       v.renderer.clear();
       v.prop(r.left+r.width*.5,r.top+r.height*.50,Math.min(.82*r.width,.99*r.height),.50+.082*Math.sin(t),-.22,.43*t-.48);
     }
   }else if(k==='trail'){
     const c=$('swipeTrail').getContext('2d');
     const {x,y,angle}=previewTrail(c,i,t+1.58);
     if(this.pic.naturalWidth){
       c.save();c.translate(x,y);c.rotate(.24*Math.sin(angle*2));
       c.drawImage(this.pic,-83,-62,166,124);c.restore();
     }
   }
 }
 order(){
   const k=this.kind,i=this.selected,{name,price}=section[k][i];
   if(!this.active||i===activeItem(k))return;
   if(unlocked(k,i))return this.wear(i);
   if(garage.gold<price)return;
   this.ordering={k,i};
   $('orderName').textContent=name;
   $('orderText').textContent='花费 '+price+' 枚游戏金币，购买后余额为 '+(garage.gold-price)+' 枚。所有机体都可使用。';
   if(k==='set')$('orderText').textContent='花费 '+price+' 枚游戏金币补齐'+missing(i).map(([p,j])=>section[p][j].name).join('、')+'。装备后选用'+['云轨天穹','熔岩跳台','风暴之眼'][i]+'，可随时换场。';
   this.ops.openPane('confirm');
 }
 buy(){
   const k=this.kind,i=this.selected,price=section[k][i].price;
   if(!this.active||unlocked(k,i)||garage.gold<price||this.ordering?.k!==k||this.ordering.i!==i)return;
   this.ordering=null;this.ops.dismiss();
   for(const [p,j] of (k==='set'?missing(i):[[k,i]]))(p==='skin'?garage.owned:garage.unlocks[p])[j]=true;
   garage.gold-=price;this.wear(i);
 }
 wear(i){
   const k=this.kind,t=garage.type;
   if(!unlocked(k,i))return;
   if(k==='set'){
     const {skin,glove,launcher,trail}=bundled(i);
     garage.wear={glove,launcher,tint:0};garage.paints[t]=skin;garage.colors[t].fill(null);
     garage.trailIds[t]=trail;this.sync();this.ops.field(i+3);
   }else if(k==='skin'){garage.paints[t]=i;garage.colors[t].fill(null)}
   else if(k==='palette')garage.colors[t]=combo(i);
   else if(k==='trail')garage.trailIds[t]=i;
   else {garage.wear[k]=i;this.sync()}
   save();this.ops.chime();toast('已装备  ·  '+section[k][i].name);
   if(this.fromBench)this.close();else this.select(i);
 }
 close(){
   $('back').lastChild.nodeValue=$('back').ariaLabel=this.backText;
   this.active=false;this.ordering=null;$('toast').hidden=true;
   document.body.classList.remove('shopping','showCoat');this.ops.refresh();
 }
}
