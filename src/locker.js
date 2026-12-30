import {trails} from './trails.js';
import {VaultModel} from './vault-model.js';
import {garage,save,catalog,toast} from './shop.js';
import {gearStats,gearSpec} from './physics.js';
import {factoryColors} from './tops.js';
import {makeRival} from './rivals.js';
import {choices,links} from './parts.js';
import {icon} from './icons.js';

const $=id=>document.getElementById(id);
const ico=k=>'<i>'+icon(k)+'</i>';
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const close='<button class="icon exitVault" aria-label="关闭">'+ico('close')+'</button>';
const rows=(a,f)=>a.map(f).join('');
const keys=['plate','core','weight','bit'],cats=['外刃','卡盘','配重','轴尖'];
const match=b=>links.filter(l=>Object.entries(l.pair).every(([k,id])=>b[k]===id));
const args=b=>[b.type,b.bit,b.weight,b.core,b.plate];
const hue=b=>b.colors[0]||factoryColors(b.type,b.skin)[0];
const nPerPage=6;
const matchKeys=['cabinet','inscribe','intel'];
export class Locker{
 constructor(v,ops){
   this.view=v;this.ops=ops;this.m=new VaultModel(garage);
   this.rival=null;this.last=null;this.page=0;this.currentId=null;
   const on=(id,fn)=>$(id).onclick=e=>{e.currentTarget.blur();ops.sound();fn()};
   for(const k of ['locker','benchShelf','lineup'])on(k,()=>this.open());
   on('shelve',()=>this.form('add'));
   on('scout',()=>this.compare(false));
   on('reviewKits',()=>this.compare(true));
   for(const k of matchKeys)$(k).addEventListener('click',e=>{
     const b=e.target.closest('button');
     if(!b||b.disabled||b.type==='submit'&&b.form)return;
     this.ops.sound();
     if(b.classList.contains('exitVault'))return this.back(k);
     if(b.dataset.slotId){this.currentId=b.dataset.slotId;this.render();return;}
     if(b.dataset.dir){this.turn(+b.dataset.dir);return;}
     if(b.id==='useBuild'){
       this.m.equip(this.currentId);ops.dismiss();this.update();toast('已装备 · '+this.title());
     }else if(b.id==='addCurrent'||b.classList.contains('freebay'))this.form('add',true);
     else if(b.id==='renameKit')this.form('rename',true);
     else if(b.id==='deleteKit')this.form('remove',true);
     else if(b.id==='reviseKit')this.form('replace',this.inCabinet);
     else if(b.id==='pickInstead')this.open();
   });
 }
 title(){
   const skin=this.trial?.skin??garage.paints[garage.type];
   return this.trial?catalog[skin][0]:this.m.selected()?.name||(skin>=5?catalog[skin][0]:this.ops.tops[garage.type][0]);
 }
 head(){
    const n=this.m.items.length;
    $('lockerCount').hidden=!n;$('lockerCount').textContent=n;
    const isEdited=this.m.changed();
    $('shelve').title=isEdited?'另存新配装，或更新当前收藏':'命名并保存一套独立配装';
    const length=Array.from(this.title()).length;
    $('name').textContent=this.title();$('name').title=this.title();
    $('name').style.setProperty('--fit',Math.max(length,4));
    $('name').classList.toggle('wideName',length>4);
    $('bn').style.setProperty('--fit',Math.max(length,4));
    $('classID').textContent=this.m.selected()?(isEdited?'改装中':'已收藏')+'  /  '+this.ops.tops[garage.type][0]:this.ops.tops[garage.type][2];
    if(this.ops.stage()==='arm'&&this.rival)this.ready();
 }
 update(){
   this.ops.equip(garage.type,false);
   if(this.ops.stage()==='arm')this.ops.redraw();
 }
 preflight(round){
   this.seed=Math.floor(Math.random()*4294967296)>>>0;
   const playerPaint=hue(this.snapshot());
   this.rival=makeRival(this.seed,round,this.last,playerPaint);
   const theme=this.view.arenaIndex;
   if(theme>=3&&catalog[theme+2]&&(this.seed%10)<6){
     const b=this.rival;
     b.skin=theme+2;
     // Show the arena's signature finish when the two tops are easy to
     // tell apart. For a mirror match keep the contrasting random paint.
     if(b.skin>=8&&b.plate===0){
       const paint=factoryColors(b.type,b.skin)[0];
       const channel=(c,i)=>parseInt(c.slice(i,i+2),16);
       const distance=Math.hypot(...[1,3,5].map(i=>channel(paint,i)-channel(playerPaint,i)));
       if(distance>112&&this.title()!==catalog[b.skin][0]){
         b.colors=[null,null,null,null];
         b.name=catalog[b.skin][0];
       }
     }
   }
   this.ready();
 }
 commit(){this.last=this.rival;return {seed:this.seed,rival:this.rival};}
 snapshot(){return {...this.m.current(),name:this.title(),...(this.trial?{skin:this.trial.skin,trail:this.trial.trail,colors:[]}:{} )};}
 img(b,rival=false){return '<img alt="" draggable="false" src="'+this.view.portraitOf(b,rival)+'">';}
 ready(){
   for(const [i,b] of [this.snapshot(),this.rival].entries()){
     const info=i?'查看配装':this.trial?'套装试战':'更换出战';
     const side=i?'对手':'我方';
     const el=$(i?'scout':'lineup');
     el.title=side+' · '+b.name+'  '+info;
     el.innerHTML=this.img(b,!!i)+'<div><small>'+side+' / '+this.ops.tops[b.type][1]+'</small><strong>'+escape(b.name)+'</strong><span>'+info+ico(i?'trace':'swap')+'</span></div>';
   }
 }
 details(b,rival=false){
   const ratings=gearStats(...args(b)), perks=match(b);
   const top=this.ops.tops[b.type],mass=(gearSpec(...args(b)).m*36).toFixed(1);
   return '<div class="kitPlate" style="--paint:'+hue(b)+'">'+this.img(b,rival)+'</div>'+
    '<div class="kitLegend"><b>'+top[1]+'</b><span>'+top[0]+'</span><em>'+mass+' g</em></div>'+
    '<h3 class="kitName">'+escape(b.name)+'</h3>'+
    '<div class="triStats">'+rows(ratings,(v,i)=>'<span>'+ico(['sword','shield','spin'][i])+['攻击','防御','持久'][i]+'<b>'+v+'</b></span>')+'</div>'+
    '<div class="blueprint">'+rows(keys,(k,i)=>'<div><small>'+cats[i]+'</small>'+choices[k][b[k]].name+'</div>')+'</div>'+
    '<div class="kitBonuses">'+(perks.length?rows(perks,l=>'<span title="'+l.desc+'">'+ico('power')+l.name+'</span>'):'<small>基础性能叠加</small>')+'<small>'+(rival&&b.skin>=8?catalog[b.skin][0]:rival?'对手定制':b.trail?trails[b.trail].name:catalog[b.skin][0])+'</small></div>';
 }
 compare(after){
   this.after=after;
   $('intel').innerHTML='<div class="drawerTop"><span class="speed"></span><h2>双方配装</h2>'+close+'</div><div id="duo">'+
   rows([this.snapshot(),this.rival],(b,i)=>'<article><b class="teamID">'+(i?'对手':'我方')+'</b>'+this.details(b,!!i)+'</article>')+'</div>'+
   (after?'<button class="exitVault secondary">返回结算</button>':'<button id="pickInstead" class="secondary">'+ico('cabinet')+'从收藏柜更换出战陀螺</button>');
   this.ops.openPane('intel');
 }
 open(){
   const m=this.m;
   this.currentId=m.selected()?.id||m.items[0]?.id;
   this.page=Math.max(0,Math.floor(m.items.findIndex(b=>b.id===this.currentId)/nPerPage));
   this.render();this.ops.openPane('cabinet');
 }
 turn(dir){
   const start=(this.page+dir)*nPerPage,next=this.m.items[start];
   if(next){this.page+=dir;this.currentId=next.id;this.render();}
 }
 render(){
   const {items}=this.m,n=items.length;
   this.page=Math.max(0,Math.min(this.page,Math.ceil(n/nPerPage)-1));
   const list=items.slice(this.page*nPerPage,(this.page+1)*nPerPage),sel=list.find(b=>b.id===this.currentId)||list[0];
   this.currentId=sel?.id;
   const active=this.m.changed()?null:this.m.selected()?.id;
   const cap='<div class="drawerTop"><span class="speed"></span><h2>陀螺收藏柜</h2><span id="totalSaved">'+n+' 套</span>'+
     (n?'<button id="addCurrent">'+ico('addtop')+'存入当前配装</button>':'')+close+'</div>';
   const pane=$('cabinet');pane.classList.toggle('emptyShelf',!n);
   if(!n){
     const b=this.snapshot();
     pane.innerHTML=cap+'<div class="welcome">'+this.details(b).split('<div class="kitLegend">')[0]+'<h3>收藏你的第一枚陀螺</h3><p>给「'+escape(b.name)+'」取个名字，把这套配件和颜色一起保存。<br>下次发射前，就能直接选它出战。</p><button id="addCurrent" class="primary">'+ico('addtop')+'命名并收藏</button></div>';
     return;
   }
   const cards=rows(list,(b,j)=>{
     const i=this.page*nPerPage+j,serial=String(n-i).padStart(2,'0');
     return '<button class="plinth" data-slot-id="'+b.id+'" aria-pressed="'+(b===sel)+'" style="--paint:'+hue(b)+'">'+
       '<div><em>NO. '+serial+'</em><small>'+(b.id===active?'<strong>出战中</strong>':this.ops.tops[b.type][1])+'</small></div>'+
       '<div class="shelfArt">'+this.img(b)+'</div><b>'+escape(b.name)+'</b></button>';
   });
   const page='<div class="pages"><button data-dir="-1" aria-label="上一页" '+(!this.page?'disabled':'')+'>'+ico('left')+'</button><span>'+(this.page+1)+' / '+Math.ceil(n/nPerPage)+'</span><button data-dir="1" aria-label="下一页" '+((this.page+1)*nPerPage>=n?'disabled':'')+'>'+ico('left')+'</button></div>';
   const kit=this.ops.stage()==='arm'?'选它出战':'装备这套';
   pane.innerHTML=cap+'<div class="vaultSpread"><section><div id="shelves">'+cards+
     rows(Array(nPerPage-list.length).fill(0),()=>'<button class="freebay" title="存入当前配装" aria-label="存入当前配装"></button>')+'</div>'+
     '<div class="footlocker"><span>仅保存在当前浏览器</span>'+(n>nPerPage?page:'')+'</div></section>'+
     '<article id="featured">'+this.details(sel)+'<div class="kitActions"><button id="renameKit">'+ico('edit')+'改名</button><button id="deleteKit">'+ico('trash')+'删除</button>'+
     '<button id="useBuild" class="primary">'+(active===sel.id?'继续使用':kit)+'</button></div></article></div>';
 }
 form(mode,inCabinet=false){
   const fromShelf=mode==='rename'||mode==='remove';
   const b=fromShelf?this.m.find(this.currentId):this.snapshot();
   const removing=mode==='remove',replacing=mode==='replace',record=this.m.selected();
   this.inCabinet=inCabinet;
   const heading={add:'命名并收藏',rename:'修改名字',replace:'更新原配装',remove:'删除收藏'}[mode];
   const action={add:'存入收藏柜',rename:'保存名字',replace:'确认更新',remove:'确认删除'}[mode];
   const dialog=$('inscribe');
   const desc=removing?'只删除这套收藏，当前装备和已购涂装都会保留。':replacing?'用当前配装覆盖「'+escape(record.name)+'」的原有配件与配色。':'';
   dialog.innerHTML='<div class="drawerTop"><span class="speed"></span><h2>'+heading+'</h2>'+close+'</div>'+
      '<div class="nameKit" style="--paint:'+hue(b)+'">'+this.img(b)+'<div><strong>'+escape(b.name)+'</strong><small>'+this.ops.tops[b.type][1]+' · '+(b.trail?trails[b.trail].name:catalog[b.skin][0])+'</small><p>'+keys.map(k=>choices[k][b[k]].name).join(' / ')+'</p></div></div>'+
      '<form id="nameForm">'+(desc?'<p>'+desc+'</p>':'')+(removing?'':'<label for="kitName">陀螺名字<span id="nameLen"></span></label><input id="kitName" placeholder="输入 1 至 12 个字" type="text" autocomplete="off" enterkeyhint="done" spellcheck="false">')+
      '<div id="badName" role="alert"></div><div class="formActions"><button type="button" class="exitVault secondary">取消</button><button type="submit" class="primary" id="submitKit">'+action+'</button></div></form>'+
      (mode==='add'&&this.m.changed()?'<button id="reviseKit">更新原收藏「'+escape(record.name)+'」</button>':'');
   this.ops.openPane('inscribe');
   if(!removing){
      const field=$('kitName');
      field.value=mode==='add'?'':b.name;
      field.oninput=()=>{
        const len=Array.from(field.value.trim()).length;$('nameLen').textContent=len+' / 12';
        $('badName').textContent=len>12?'名字最多 12 个字':'';
      };
      field.oninput();field.focus();field.select();
   }
   $('nameForm').onsubmit=e=>{
     e.preventDefault();const raw=$('kitName')?.value;
     let out;
     try{
       if(mode==='add')out=this.m.add(raw);
       else if(replacing)out=this.m.replace(record.id,raw);
       else if(removing)out=this.m.remove(b.id);
       else out=this.m.rename(b.id,raw);
     }catch(err){$('badName').textContent=err.message;$('kitName')?.focus();return;}
     const stored=save();this.ops.chime();this.update();
     if(inCabinet){
       if(mode==='add'){this.page=0;this.currentId=out.id;}
       this.render();this.ops.openPane('cabinet');
     }else this.ops.dismiss();
     toast(stored?({add:'已收藏',rename:'已改名',remove:'已删除',replace:'已更新'}[mode]+' · '+out.name):'存储空间不可用，本次修改仅在当前页面有效');
   };
 }
 back(k){
   if(k==='inscribe'&&this.inCabinet)this.ops.openPane('cabinet');
   else if(k==='intel'&&this.after)this.ops.openPane('finish');
   else this.ops.dismiss();
 }
 key(e,popup){
   if(!matchKeys.includes(popup))return false;
   if(!e.isComposing&&e.code==='Escape'&&!e.repeat){e.preventDefault();this.back(popup);}
   if(popup==='cabinet'&&['ArrowLeft','ArrowRight'].includes(e.code)){e.preventDefault();this.turn(e.code==='ArrowLeft'?-1:1);}
   return true;
 }
}
