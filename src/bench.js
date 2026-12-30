import * as T from 'three';
import {garage, catalog, skinOrder, toast, palettes, unlocked} from './shop.js';
import {gearStats,gearSpec} from './physics.js';
import {choices,links} from './parts.js';
import {partIcon} from './particons.js';
import {icon} from './icons.js';
import {explodeTop,layerY,factoryColors} from './tops.js';
const $=id=>document.getElementById(id);
const types=['coat','plate','core','weight','bit'], labels=['外观','外刃','卡盘','配重','轴尖'];
const zones=['主漆','副漆','金属','灯带'];
const paints=[['赤焰红','e40717'],['玄甲紫','8026ee'],['翡翠绿','00b891'],['熔岩金','ffa611'],['月银','c6d0d9']];
const statsFor=(type,o)=>gearStats(type,o.bit,o.weight,o.core,o.plate);
const model=()=>Object.fromEntries(types.slice(1).map(k=>[k,garage[k+'s'][garage.type]]));
const matches=(l,o)=>Object.entries(l.pair).every(([k,v])=>o[k]===v);
const active=o=>links.filter(l=>matches(l,o));
const badge=(i,css='')=>'<i class="'+css+'">'+icon(i)+'</i>';
const label=(l)=>Object.entries(l.pair).map(([k,v])=>choices[k][v].name).join(' + ');
const set=(b,yes)=>b.setAttribute('aria-pressed',!!yes);
const row=(arr,f)=>arr.map(f).join('');
const intersect=new T.Raycaster(),cursor=new T.Vector2();
const point=new T.Vector3(),clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const inline=(d)=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+d+'"/></svg>';
const connect=inline('M10 7L12 5a5 5 0 017 7l-3 3M14 17l-2 2a5 5 0 01-7-7L8 9M9 15l6-6');
const layers=inline('M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5');
const reset=inline('M3 4v6h6M3 10a9 9 0 111 7');
const plus=inline('M12 4v16M4 12h16'),minus=inline('M4 12h16');
const caret=inline('M9 6l6 6-6 6');
const markup=()=>`
  <aside class="profile">
    <div class="chassis"><span class="speed"></span><b id="series"></b><small id="serial"></small></div>
    <div class="modelname"><h2 id="bn"></h2><span id="mass"></span></div>
    <div id="bodies"></div>
    <div class="rating">${row(['攻击','防御','持久'],(v,i)=>'<div>'+badge(['sword','shield','spin'][i])+v+'<u><b></b></u><em></em><small></small></div>')}</div>
    <section class="linked">
      <button id="linkbook"><i>${connect}</i>组合图鉴<span id="linkCount"></span><i>${caret}</i></button>
      <div id="linkList"></div>
    </section>
  </aside>
  <div id="viewer">
    <div class="stage3d" id="bed" tabindex="0" role="application" aria-label="拖动旋转，滚轮缩放，点选爆炸图中的部件">
      <svg id="leads" aria-hidden="true"></svg>
      <div id="callouts"></div>
    </div>
    <div id="pose"><button id="fold"><i>${layers}</i><span>合体预览</span></button>
    <button id="zero"><i>${reset}</i>重置视角</button>
    <div><button id="less" aria-label="缩小">${minus}</button><b id="zoomPct">100%</b><button id="more" aria-label="放大">${plus}</button></div></div>
    <div id="gesture">拖动旋转　·　滚轮缩放　·　点选部件</div>
  </div>
  <aside id="custom">
    <div id="tabbar" aria-label="装配位置">${row(labels,(t,j)=>'<button data-slot="'+j+'">'+t+'</button>')}</div>
    <div id="partshelf"></div>
    <div class="forgeActions"><button id="shelve">${badge('addtop')}存入收藏</button><button class="primary" id="wearNow"><span>完成改装</span>${badge('check')}</button></div>
  </aside>`;
export class Bench{
 constructor(view,ops){
  this.v=view;this.ops=ops;
  this.cam=new T.OrthographicCamera(-1,1,1,-1,.1,60);
  this.cam.position.z=12; this.cam.updateMatrixWorld();
  this.slot=0;this.zone=0;this.amount=0;this.split=true;this.drag=null;
  this.inputs=new Map();this.reset();
  $('bench').innerHTML=markup();
  $('bodies').innerHTML=row(view.thumbs,(src,i)=>'<button title="'+ops.tops[i][0]+'" data-body="'+i+'"><img src="'+src+'" alt="'+ops.tops[i][0]+'"><b>'+ops.tops[i][1]+'</b></button>');
  $('leads').innerHTML=row(labels,()=>'<g><path/><circle r="3"/></g>');
  $('callouts').innerHTML=row(labels,(name,j)=>'<button data-slot="'+j+'"><b>'+name+'</b><span></span></button>');
  $('bench').addEventListener('click',e=>this.action(e));
  this.bindView();
 }
 reset(){this.yaw=-.45;this.pitch=.345;this.zoom=1;this.shiftX=0;this.shiftY=0;this.dirty=true;}
 enter(){
   this.v.fx.clear();this.v.hideFighters();this.amount=0;this.split=true;this.slot=0;
   this.refresh();
 }
 suspend(){
   this.inputs.clear();this.drag=null;this.v.fx.clear();
   explodeTop(this.v.hero,0);
 }
 exit(){
   this.suspend();this.v.hero.position.y=-.75;
   this.v.hero.rotation.y=this.v.turn;
 }
 key(e){
  
  if(e.code==='KeyR'){this.reset();return;}
  if(!e.code.startsWith('Arrow'))return;
  e.preventDefault();
  if(e.code==='ArrowLeft')this.yaw-=.15;if(e.code==='ArrowRight')this.yaw+=.15;
  if(e.code==='ArrowUp')this.pitch-=.1;if(e.code==='ArrowDown')this.pitch+=.1;
  this.dirty=true;
 }
 bindView(){
  const el=$('bed');
  el.addEventListener('wheel',e=>{e.preventDefault();this.scale(Math.exp(-e.deltaY*.0012));},{passive:false});
  el.onpointerdown=e=>{
    if(e.button||e.target.closest('button'))return;
    el.setPointerCapture(e.pointerId);const p={x:e.clientX,y:e.clientY};
    this.inputs.set(e.pointerId,p);
    this.drag={...p,moved:this.inputs.size>1,id:e.pointerId};
  };
  el.onpointermove=e=>{
    const p=this.inputs.get(e.pointerId);if(!p||!this.drag)return;
    const x=e.clientX,y=e.clientY;
    if(Math.hypot(x-this.drag.x,y-this.drag.y)>4)this.drag.moved=true;
    if(!this.drag.moved)return;
    const other=[...this.inputs.values()].find(t=>t!==p);
    if(other){
      const dist=(a,b)=>Math.hypot(a-other.x,b-other.y);
      this.scale(dist(x,y)/Math.max(2,dist(p.x,p.y)));
      this.shiftX+=.5*(x-p.x);this.shiftY+=.5*(y-p.y);
    }else if(e.shiftKey||this.panMode){
      this.shiftX+=x-p.x;this.shiftY+=y-p.y;
    }else{
      this.yaw+=(x-p.x)*.013;this.pitch+=(y-p.y)*.009;
    }
    this.dirty=true;p.x=x;p.y=y;
  };
  el.onpointerup=e=>{
    if(!this.inputs.delete(e.pointerId))return;
    if(this.drag&&!this.drag.moved&&this.split){
      const rect=el.getBoundingClientRect();
      cursor.set(e.clientX/this.v.w*2-1,1-e.clientY/this.v.h*2);
      intersect.setFromCamera(cursor,this.cam);
      const hit=intersect.intersectObject(this.v.hero,true).find(h=>h.object.userData.layer!=null);
      if(hit&&rect.width){this.ops.sound();this.choose(hit.object.userData.layer);}
    }
    if(!this.inputs.size)this.drag=null;
  };
  el.onlostpointercapture=el.onpointercancel=e=>{this.inputs.delete(e.pointerId);if(!this.inputs.size)this.drag=null;};
  window.addEventListener('blur',()=>{this.inputs.clear();this.drag=null});
  window.addEventListener('resize',()=>{this.dirty=true;});
 }
 scale(v){this.zoom=clamp(this.zoom*v,.7,2.1);this.dirty=true;}
 choose(i){
   this.slot=i;
   if(i>0&&!this.split)this.split=true;
   this.refresh();
 }
 equip(data){
   for(const [k,v] of Object.entries(data))garage[k+'s'][garage.type]=v;
   this.ops.equip(garage.type,false);
 }
 action(e){
  const b=e.target.closest('button');if(!b||b.disabled||b.id==='shelve')return;
  this.ops.sound();
  const a=b.dataset,t=garage.type;
  if(a.body!=null)this.ops.equip(+a.body,false);
  if(a.slot!=null)this.choose(+a.slot);
  if(a.item!=null){
    const old=active(model());
    this.equip({[types[this.slot]]:+a.item});
    const fresh=active(model()).filter(l=>!old.includes(l));
    if(fresh.length){toast('激活组合 · '+fresh.map(l=>l.name).join(' + '));this.ops.chime();}
  }
  if(a.skin!=null){
    const v=+a.skin;
    if(!unlocked('skin',v))return this.ops.shop.open(v);
    garage.paints[t]=v;garage.colors[t].fill(null);this.equip({});
  }
  if(a.zone!=null){this.zone=+a.zone;this.refresh()}
  if(a.ink){garage.colors[t][this.zone]=a.ink==='base'?null:a.ink;this.equip({});}
  if(a.palette!=null){if(!unlocked("palette",+a.palette))return this.ops.shop.open(+a.palette,"palette");garage.colors[t]=palettes[+a.palette].slice(1).map(c=>'#'+c);this.equip({});}
  if(b.id==='stockColor'){garage.colors[t].fill(null);this.equip({})}
  if(b.id==='fold'){this.split=!this.split;this.dirty=true;this.updatePose();}
  if(b.id==='less')this.scale(1/1.13);
  if(b.id==='more')this.scale(1.13);
  if(b.id==='zero')this.reset();
  if(b.id==='wearNow')this.ops.done();
  if(b.id==='linkbook'||b.dataset.combo!=null)this.guide();
  b.blur();
 }
 updatePose(){
    $('fold').querySelector('span').textContent=this.split?'合体预览':'爆炸图';
    set($('fold'),this.split);
 }
 refresh(){
   const t=garage.type,g=model(),linksOn=active(g),[name,cls,serial]=this.ops.tops[t];
   $('bn').textContent=this.ops.title()||name;$('bn').title=$('bn').textContent;$('bn').classList.toggle('wideName',[...$('bn').textContent].length>4);$('series').textContent=cls;$('serial').textContent=serial;
   $('mass').textContent=(gearSpec(t,g.bit,g.weight,g.core,g.plate).m*36).toFixed(1)+' g';
   [...$('bodies').children].forEach((b,i)=>set(b,i===t));
   document.querySelectorAll('#bench [data-slot]').forEach(b=>set(b,+b.dataset.slot===this.slot));
   [...$('callouts').children].forEach((b,i)=>{
     b.lastChild.textContent=i?choices[types[i]][g[types[i]]].name:catalog[garage.paints[t]][0];
   });
   this.updatePose();
   this.ops.head();
   this.stats=statsFor(t,g);
   document.querySelectorAll('.rating>div').forEach((el,i)=>{
     el.querySelector('b').style.width=this.stats[i]+'%';el.querySelector('em').textContent=this.stats[i];el.lastChild.textContent='';
   });
   $('linkCount').textContent=linksOn.length?'已激活 '+linksOn.length:'共 '+links.length+' 组';
   $('linkList').innerHTML=linksOn.length?row(linksOn,l=>'<button data-combo><b>'+l.name+'</b><span>'+l.desc+'</span></button>'):
    '<button data-combo class="empty"><strong>试试 '+links[t].name+' 组合</strong><span>'+label(links[t])+'</span></button>';
   if(this.slot===0)this.look(t);else this.parts(t,g);
   this.dirty=true;
 }
 delta(g){
   const n=statsFor(garage.type,g);
   document.querySelectorAll('.rating small').forEach((s,i)=>{
     const d=n[i]-this.stats[i];
     s.textContent=d?(d>0?'+':'')+d:'';
     s.style.color=d>0?'#61efcf':'#ff916d';
   });
 }
 parts(t,g){
   const k=types[this.slot],list=$('partshelf');
   list.className='mechanics';
   list.innerHTML=row(choices[k],({name,desc},i)=>{
     const on=g[k]===i,candidate={...g,[k]:i};
     const pair=active(candidate).filter(l=>l.pair[k]===i);
     return '<button data-item="'+i+'" aria-pressed="'+on+'"><i class="art">'+partIcon(k,i)+'</i><div><b>'+name+'</b>'+
        (pair.length?'<em>'+pair.map(l=>l.name).join(' · ')+'</em>':'')+'<small>'+desc+'</small></div>'+(on?badge('check'):'')+'</button>';
   });
   [...list.children].forEach((b,i)=>{
     b.onpointerenter=()=>this.delta({...g,[k]:i});b.onpointerleave=()=>this.delta(g);
   });
 }
 look(t){
   const skin=garage.paints[t],colors=garage.colors[t],z=this.zone;
   const defaults=factoryColors(t,skin),actual=defaults.map((v,i)=>colors[i]||v);
   const list=$('partshelf');list.className='pigment';
   const tip=skin>=8&&garage.plates[t]?'原厂战刃显示专属刃形':'切换外观会还原配色';
   list.innerHTML='<div class="subhead"><strong>机体外观</strong><small>'+tip+'</small></div>'+
   '<div class="paintBase" style="grid-template-columns:repeat(6,minmax(0,1fr))">'+row(skinOrder,i=>{
     const [name,,desc,fore,back]=catalog[i];
     return '<button data-skin="'+i+'" aria-label="'+name+'" title="'+name+(desc?' · '+desc:'')+'" aria-pressed="'+(skin===i)+'" style="--c:'+fore+';--b:'+back+'"><i></i><b>'+(i?name.slice(0,2):'原厂')+'</b>'+(!unlocked('skin',i)?badge('shop'):'')+'</button>';
   })+'</div>'+
   '<div class="subhead"><strong>分区配色</strong><button id="stockColor">还原配色</button></div>'+
   '<div class="zones">'+row(zones,(name,i)=>'<button data-zone="'+i+'" aria-pressed="'+(i===z)+'"><i style="background:'+actual[i]+'"></i>'+name+'</button>')+'</div>'+
   '<div class="swatches">'+row(paints,([name,c])=>'<button title="'+name+'" aria-label="'+name+'" aria-pressed="'+(actual[z].toLowerCase()==='#'+c)+'" data-ink="#'+c+'" style="background-color:#'+c+'"></button>')+'</div>'+
   '<div class="pick"><small>基础色 · 5 种</small><button data-ink="base">还原'+zones[z]+'</button></div>'+
   '<div class="subhead"><strong>整机配色</strong><small>点击未拥有的配色试装</small></div><div class="palettes">'+row(palettes,([name,a,b,c,d],i)=>'<button data-palette="'+i+'" title="'+name+'" style="--c:linear-gradient(114deg,#'+a+' 44%,#'+b+' 44% 70%,#'+c+' 70% 86%,#'+d+' 86%)" aria-pressed="'+(unlocked("palette",i)&&colors.every((v,k)=>v==="#"+palettes[i][k+1]))+'"><i></i>'+name+(!unlocked('palette',i)?'<span class="lockPaint">'+icon('shop')+'</span>':'')+'</button>')+'</div>';
 }
 draw(dt){
   const v=this.v,cam=this.cam,hero=v.hero;
   const goal=this.split?1:0;
   if(this.amount!==goal){
      const u=clamp(dt*2.42,0,1);
      this.amount+=Math.sign(goal-this.amount)*Math.min(Math.abs(goal-this.amount),u);
      this.dirty=true;
   }
   if(this.dirty||this.lastW!==v.w||this.lastH!==v.h){
     const r=$('bed').getBoundingClientRect(),q=this.amount**2*(3-2*this.amount);
     const small=v.w/v.h<1.05;
     const fit=Math.min(r.height/4.54, r.width/(small?3.5:3.85));
     const solid=Math.min(r.width/2.46,r.height/2.45);
     const px=(solid*(1-q)+fit*q)*this.zoom;
     const x=r.left+r.width*(.5-q*(small?.095:.103))+clamp(this.shiftX,-r.width*.35,r.width*.35);
     const y=r.top+r.height*(.5+.012*q)+clamp(this.shiftY,-r.height*.35,r.height*.35);
     Object.assign(cam,{left:-x/px,right:(v.w-x)/px,top:y/px,bottom:(y-v.h)/px});
     cam.updateProjectionMatrix();
     hero.position.y=-(.66+.073*q);hero.rotation.y=this.yaw;
     v.pivot.rotation.set(this.pitch,0,-.156,'ZXY');
     explodeTop(hero,q,q>.4&&this.slot!==0?this.slot:-1);
     hero.updateWorldMatrix(true,true);
     const visible=q>.61&&this.zoom<1.37&&Math.abs(Math.cos(this.pitch))>.49;
     $('leads').style.opacity=$('callouts').style.opacity=visible?Math.min(1,(q-.61)*4):0;
     $('callouts').inert=!visible;
     if(visible){
       const direction=Math.sign(Math.cos(this.pitch));
       const lineGroup=$('leads').children;
       [...$('callouts').children].forEach((btn,i)=>{
          const edge=[.4,.91,.55,.53,.23][i];
          hero.localToWorld(point.set(0,layerY(i,q),0));
          const x0=x+px*(point.x+edge)-r.left;
          const y0=y-px*point.y-r.top;
          const lx=Math.max(x0+.035*r.width,r.width*(small?.715:.749));
          const ly=clamp(.5*r.height*(1+direction*(i-2)*.393),16,r.height-16);
          const g=lineGroup[i];
          btn.style.transform='translate3d('+lx+'px,'+ly+'px,0) translateY(-50%)';
          g.setAttribute('class',i===this.slot?'selected':'');
          g.children[0].setAttribute('d','M'+x0+' '+y0+' H'+(x0+(lx-x0)*.37)+' L'+(lx-4)+' '+ly);
          g.children[1].setAttribute('cx',x0);g.children[1].setAttribute('cy',y0);
       });
     }
     $('zoomPct').textContent=Math.round(100*this.zoom)+'%';
     this.lastW=v.w;this.lastH=v.h;this.dirty=false;
   }
   v.renderer.clear();v.renderer.render(v.heroScene,cam);
 }
 guide(){
   const wrap=$('synergies'),g=model();
   wrap.innerHTML='<div class="bookTitle"><h2>组合图鉴</h2><button class="icon" id="exitBook" aria-label="关闭">'+badge('close')+'</button></div><p>普通配件的性能可以叠加。以下两件一起装备，还能获得额外加成。点击组合即可装上这两件。</p><div id="pairs">'+
   row(links,(l,j)=>'<button data-pair="'+j+'" aria-pressed="'+matches(l,g)+'"><div><strong>'+l.name+'</strong><span>'+label(l)+'</span></div><small>'+l.desc+'</small><i>'+(matches(l,g)?icon('check'):plus)+'</i></button>')+'</div>';
   $('exitBook').onclick=()=>this.ops.dismiss();
   [...$('pairs').children].forEach((btn,j)=>{
     btn.onclick=()=>{
       this.ops.dismiss();
       const l=links[j];this.slot=types.indexOf(Object.keys(l.pair)[0]);this.split=true;
       this.equip(l.pair);this.ops.chime();toast('已装备 · '+l.name+'组合');
     };
   });
   this.ops.openPane('synergies');
 }
}
