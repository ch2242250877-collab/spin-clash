const $=id=>document.getElementById(id);
const panels=[...document.querySelectorAll('.meter')];
const btn=$('boost'),key=btn.querySelector('b'),area=btn.parentNode;
const pending=[null,null];
const tags=panels.map((panel,i)=>{
  const tag=document.createElement('div');
  tag.className='clutch';tag.id='clutch'+i;tag.hidden=true;
  tag.innerHTML='<svg viewBox="0 0 20 24"><path fill="currentColor" d="M9 1h10L10 10h8L3 24l4-11H1Z"/></svg><b></b><span></span><i></i>';
  panel.append(tag);return tag;
});
export function resetCounter(){
  tags.forEach((tag,i)=>{
    tag.hidden=true;
    panels[i].classList.remove('broken','primed','fired','critical');
    pending[i]={armed:false,used:false,flashEnd:-1,limit:0};
  });
  area.classList.remove('standby','spent','diveReady');area.hidden=false;
  $('fight').classList.remove('settling');
}
export function counters(d,view,audio){
  const actors=[d.player,d.enemy];
  for(let i=0;i<2;i++){
    const body=actors[i],p=pending[i];
    if(body.counterWindow>0&&!p.armed&&!d.result){
      p.armed=true;p.limit=body.counterWindow;
      audio.counter(view.pan(body),false);
    }
    if((body.counterTime>0||body.counterUsed)&&!p.used){
      p.used=true;p.flashEnd=d.t+.63;
      if(!d.result){
        audio.counter(view.pan(body),true);
        view.fx.impact(body.x,body.z,.5,false,true,{arena:d.arena,boost:true,alt:body.alt||0});
      }
    }
  }
}
export function counterHUD(d,awaiting=false){
  const p=d.player;
  for(const [i,a] of [p,d.enemy].entries()){
    const state=pending[i],tag=tags[i];
    const active=!d.result&&a.counterWindow>0;
    const launched=!d.result&&(state.flashEnd>d.t||a.counterTime>0);
    const meter=panels[i];
    meter.classList.toggle('broken',a.hp<=0);
    meter.classList.toggle('primed',active);
    meter.classList.toggle('fired',launched);
    tag.hidden=!active&&!launched;
    if(tag.hidden)continue;
    tag.querySelector('b').textContent=launched?'极限反击':i?'对手蓄势':'反击就绪';
    tag.querySelector('span').textContent=launched?'':Math.max(.1,Math.ceil(a.counterWindow*10)/10).toFixed(1)+'s';
    tag.querySelector('i').style.transform='scaleX('+(launched?1:Math.min(1,a.counterWindow/(state.limit||1)))+')';
  }
  area.hidden=!!d.result||!!d.launch;
  $('fight').classList.toggle('settling',!!d.result);
  btn.disabled=awaiting||!d.ready;
  const active=p.counterWindow>0&&!d.result,spent=p.counterTime>0;
  area.classList.toggle('standby',active);
  area.classList.toggle('spent',spent&&!active);
  const dive=!!(d.ready&&!active&&!spent&&(p.rail||p.flying));
  area.classList.toggle('diveReady',dive);
  const seconds=Math.ceil(d.cooldown*10)/10;
  key.textContent=active&&awaiting?'已出招':active?'极限反击':spent?'反击中':dive?'俯冲':d.ready?'突进':p.rpm<=1000?'低转速':seconds.toFixed(1)+'s';
  $('count').style.transform='scaleX('+(active?Math.min(1,p.counterWindow/(pending[0].limit||1)):Math.max(0,1-d.cooldown/4))+')';
  $('cost').textContent=active&&awaiting?'反击指令已发出':active?'立即强化 · 超时自动反击':spent?'反击不消耗转速':dive?'瞄准对手 · 440 RPM':d.ready?'消耗 440 RPM':p.rpm<=1000?'转速不足':'突进冷却中';
}
export function counterWin(e){
  return e&&e.counter!=null&&e.comeback&&e.finish&&e.counter!==e.victim;
}
export function reasonText(d,e){
  const {winner,reason}=d.result;
  const a=d.player,b=d.enemy,won=winner==='player',draw=winner==='draw';
  if(reason==='time'){
    if(draw)return '时间到，双方耐久和转速相同';
    return '时间到，'+(won?'我方':'对手')+(a.hp===b.hp?'在耐久相同时转速更高':'剩余耐久更高');
  }
  if(draw)return '双方耐久同时归零';
  const victim=won?'对手':'我方';
  if(e?.finish){
    const kind=e.finish==='out'?'击飞出界':'爆裂解体';
    const side=won?1:0;
    const before=e['dmg'+side]||0;
    return kind+' · '+victim+' '+before+' → 0 HP';
  }
  return victim+'耐久耗尽，陀螺停转';
}
