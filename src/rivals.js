import {choices,links} from './parts.js';

// The first word comes from the paint, the last from the actual blade.
// Bright contrasting inlays stay visible when a blade is spinning at speed.
const liveries = [
  ['苍蓝','#1053ed','#dfedff','#8cabe1','#1edfff'],
  ['冰川','#e8ffff','#0665ef','#81b5db','#24d2ff'],
  ['深海','#102258','#16f6e1','#8ba5cc','#00eaff'],
  ['流星','#10a8fb','#151e55','#e7f0ff','#5affff'],
  ['霜月','#becdf7','#45388c','#6575c0','#a8f7ff'],
  ['幻夜','#4d24ba','#49fcff','#969ce2','#85edff'],
  ['翡翠','#00ab89','#ffe989','#81b9bc','#5fffdf'],
  ['紫电','#883aff','#fbd2ff','#576993','#db9bff'],
  ['天琴','#3bdfff','#eb4d9b','#d9e5ff','#81fcff'],
  ['猎星','#2b3c55','#ceff18','#b5ccdc','#bcff50'],
  ['极光','#59fbc2','#3d25bd','#aedbfb','#24fafd'],
  ['黑曜','#15192b','#f2ce60','#687d9e','#68abff'],
  ['银翼','#b3bcca','#075aec','#425b82','#24baff'],
  ['雷霆','#0946a7','#ffe03a','#b5cded','#42cdff'],
  ['海雾','#578ea5','#c5fafc','#bed4eb','#cafffa']
];
const names = [
  ['战鹰','铁卫','飞轮'],
  ['裂齿','狼牙','锯轮'],
  ['战隼','重盾','羽翼'],
  ['逐风','游侠','疾风'],
  ['猎爪','龙鳞','逆锋'],
  ['双刃','双斧','燕尾']
];
const keys = ['plate','core','weight','bit'];
function distinct(a,b) {
  if(!b) return true;
  const rgb = c => [1,3,5].map(i=>parseInt(c.slice(i,i+2),16));
  const [r,g,z]=rgb(a),[rr,gg,zz]=rgb(b);
  return Math.hypot(r-rr,g-gg,z-zz)>112;
}

// A separate random stream makes changing a name or a colour harmless to
// launch angle, recoil and clutch rolls. Calling with the same inputs is
// deterministic even when the loadout is previewed before launch.
export function makeRival(seed,round=1,previous=null,playerColor=null){
  let state=(seed ^ Math.imul(round,0x85ebca6b) ^ 0x6d2b79f5)>>>0;
  const random=()=>{
    let n=state=(state+0x9e3779b9)>>>0;
    n=Math.imul(n^(n>>>16),0x21f0aaad);
    n=Math.imul(n^(n>>>15),0x735a2d97);
    return ((n^(n>>>15))>>>0)/4294967296;
  };
  const pick=list=>list[Math.floor(random()*list.length)];
  const type=pick([0,1,2].filter(id=>id!==previous?.type));
  let pair={};
  // Mix free builds with themed duos. Even with no guaranteed pair,
  // independent choices can activate any bonus or stack two of them.
  if(random()<.25+.04*Math.min(5,Math.max(0,round-1))){
    const duo=pick(links.filter(({pair})=>
      !previous || (pair.plate!==previous.plate &&
        Object.keys(pair).some(k=>pair[k]!==previous[k]))));
    pair=duo.pair;
  }
  const parts={...pair};
  for(const k of keys){
    if(parts[k]!=null)continue;
    const options=choices[k].map((_,i)=>i);
    parts[k]=pick(k==='plate'?options.filter(v=>v!==previous?.plate):options);
  }
  // A different chassis and blade are guaranteed. If only the blade
  // changed, also replace a free internal module, preserving the duo.
  if(previous && ['core','weight','bit'].every(k=>parts[k]===previous[k])){
    const key=pick(['core','weight','bit'].filter(k=>!(k in pair)));
    parts[key]=(parts[key]+1+Math.floor(random()*5))%6;
  }
  const ending=names[parts.plate][type];
  const pool=liveries.filter(([prefix,paint])=>
    paint!==previous?.colors?.[0]&&prefix+ending!==previous?.name);
  const contrast=pool.filter(([,paint])=>distinct(paint,playerColor));
  const [prefix,...colors]=pick(contrast.length?contrast:pool);
  return {type,...parts,colors,skin:0,name:prefix+ending};
}
