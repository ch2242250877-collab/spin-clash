// Each pointer is captured by the court itself. UI buttons retain their own
// click targets, and the lobby and launcher have independent gesture handlers.
const names=['自动跟拍','侧视追踪','高空俯视'];
export function mountOrbit(field,button,sky,available){
  const contacts=new Map();
  const active=()=>available()&&!document.hidden;
  let pivot=null;
  function status(){
    const name=sky.manual?'自由视角':names[sky.mode];
    const action=sky.manual?'恢复自动跟拍':'切换至'+names[(sky.mode+1)%names.length];
    button.querySelector('b').textContent=name;
    button.querySelector('span').textContent=sky.manual?'恢复跟拍':'右键环视';
    button.classList.toggle('isFree',sky.manual);
    button.title=action+' (C) · 右键拖动环视，滚轮缩放 · F 定格';
    button.setAttribute('aria-label',sky.manual?'恢复自动跟拍':'切换战斗视角');
  }
  function cancel(){
    pivot=null;
    const ids=[...contacts.keys()];contacts.clear();
    for(const id of ids)if(field.hasPointerCapture(id))field.releasePointerCapture(id);
    field.classList.remove('orienting');
  }
  function cycle(){
    if(!active())return;
    cancel();
    if(sky.manual)sky.returnAuto();
    else sky.mode=(sky.mode+1)%names.length;
    status();
  }
  function gesture(){
    const [a,b]=contacts.values();
    if(!a)return null;
    if(!b)return {...a,d:0};
    return {x:(a.x+b.x)*.5,y:(a.y+b.y)*.5,d:Math.hypot(a.x-b.x,a.y-b.y)};
  }
  function turn(dx,dy,delta=0){
    const was=sky.manual;
    if(dx||dy)sky.turnBy(dx,dy);
    if(delta)sky.zoomBy(delta);
    if(was!==sky.manual)status();
  }
  field.addEventListener('pointerdown',e=>{
    if(!active()||e.target.closest('button,input,a')||contacts.size===2)return;
    if(e.button!==0&&e.button!==2)return;
    e.preventDefault();
    contacts.set(e.pointerId,{x:e.clientX,y:e.clientY});
    field.setPointerCapture(e.pointerId);
    field.classList.add('orienting');pivot=gesture();
  });
  const move=e=>{
    if(!contacts.has(e.pointerId))return;
    if(!active()){cancel();return}
    contacts.set(e.pointerId,{x:e.clientX,y:e.clientY});
    const next=gesture();
    const wheel=Math.min(pivot.d,next.d)>12?Math.log(pivot.d/next.d)/.00138:0;
    turn(next.x-pivot.x,next.y-pivot.y,wheel);
    pivot=next;
  };
  field.addEventListener('pointermove',move);
  const drop=e=>{
    if(!contacts.has(e.pointerId))return;
    if(e.type==='pointerup')move(e);
    contacts.delete(e.pointerId);
    pivot=gesture();
    if(!pivot)field.classList.remove('orienting');
  };
  for(const key of ['pointerup','pointercancel','lostpointercapture'])field.addEventListener(key,drop);
  field.addEventListener('wheel',e=>{
    if(!active()||e.target.closest('button')||e.ctrlKey||e.metaKey)return;
    e.preventDefault();
    const scale=e.deltaMode===1?19:e.deltaMode===2?360:1;
    turn(0,0,Math.max(-240,Math.min(240,e.deltaY*scale)));
  },{passive:false});
  function key(code){
    if(!active())return false;
    const w=Math.max(600,field.clientWidth),h=Math.max(395,field.clientHeight);
    switch(code){
      case 'ArrowRight':turn(w/24,0);break;
      case 'ArrowLeft':turn(-w/24,0);break;
      case 'ArrowUp':turn(0,h/19);break;
      case 'ArrowDown':turn(0,-h/19);break;
      case 'NumpadAdd':case 'Equal':turn(0,0,-120);break;
      case 'NumpadSubtract':case 'Minus':turn(0,0,120);break;
      default:return false;
    }
    return true;
  }
  window.addEventListener('blur',cancel);
  status();
  return {cancel,cycle,status,key};
}
