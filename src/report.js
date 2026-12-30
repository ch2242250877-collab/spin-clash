const $=id=>document.getElementById(id);
const set=(id,s)=>$(id).textContent=s;
const tau=2*Math.PI;
const high={dive:'俯冲重击',air:'空中拦截',launch:'凌空挑飞'};
const names={rail:'借壁回旋',chain:'回旋追击',lock:'锁刃弹射',slip:'滑刃变向'};
const rate=x=>x>0&&x<.001?'<0.1%':(100*x).toFixed(1)+'%';

const color=['#ff723b','#39cdff'];
export class Report{
  constructor(){
    $('moment').oninput=()=>this.show(+$('moment').value);
    $('prevEvent').onclick=()=>this.show(this.index-1);
    $('nextEvent').onclick=()=>this.show(this.index+1);
  }
  start(d,angle,power){
    this.samples=[];this.events=[];this.seen=new WeakSet();
    this.count=0;this.peak=0;
    set('launchStats',[$('fieldName').textContent,'发力 '+Math.round(power*100)+'%', '倾角 '+(angle>0?'+':'')+angle+'°','总重 '+(36*d.player.spec.m).toFixed(1)+' g'].join('  /  '));
    this.record(d);
  }
  record(d){
    const {player:a,enemy:b,t}=d;
    this.peak=Math.max(this.peak,a.alt||0,b.alt||0);
    let entry;
    if(d.events.length){
      for(const evt of d.events){
        if(this.seen.has(evt))continue;
        this.seen.add(evt);
        if(evt.kind==='wall'&&!evt.glass&&!evt.finish&&!evt.special&&!(evt.dmg0||evt.dmg1))continue;
        entry={...evt,t,hp:[a.hp,b.hp],sample:this.samples.length};
        this.events.push(entry);
      }
    }
    if(this.count++%3===0||entry||d.result)this.samples.push([a.x,a.z,b.x,b.z,a.alt||0,b.alt||0]);
  }
  open(){
    const events=this.events;
    if(this.peak>.2&&!$('launchStats').textContent.includes('最高离地'))$('launchStats').textContent+='  /  最高离地 '+(this.peak*2.5).toFixed(1)+' cm';
    $('moment').max=Math.max(0,events.length-1);
    $('moment').disabled=events.length<2;
    if(!events.length)return;
    this.show(events.length-1);
  }
  show(idx){
    this.index=idx=Math.min(this.events.length-1,Math.max(idx,0));
    const e=this.events[idx];
    if(!e)return;
    $('moment').value=idx;
    $('nextEvent').disabled=idx===this.events.length-1;$('prevEvent').disabled=!idx;
    set('currentMoment',(idx+1)+' / '+this.events.length);
    set('when',e.t.toFixed(2)+' s');
    if(e.kind==='escape'){
      const f=e.flight,t=f.clearT;
      const gap=f.gap*2.5;
      const tilt=Math.atan2(f.vy,Math.hypot(f.vx,f.vz))*180/Math.PI;
      set('action',(e.victim?'对手':'我方')+'越过护罩 · 出界');
      set('joules',e.energy.toFixed(1));
      set('impactAxis','腾空 '+t.toFixed(2)+' s');
      set('slope','起飞角 '+tilt.toFixed(1)+'°');
      set('probTitle','出界判定');
      set('odds','已飞离最外圈');
      for(let i=0;i<2;i++)set('dm'+i,(i?'对手 ':'我方 ')+(e['dmg'+i]?'−'+e['dmg'+i]:'±0')+' HP · 余 '+e.hp[i]);
      set('clue','越过护罩时，陀螺底部比罩沿高 '+gap.toFixed(1)+' cm。整颗飞过虚线所示的场地外沿后，扣除剩余耐久。');
      this.map(e);
      return;
    }
    const wall=e.kind==='wall';
    const move=e.counter!=null?(e.manual?'强化反击':'极限反击'):high[e.aerial]||names[e.special]||(wall?'撞击护栏':e.boost?'突进命中':e.graze>.7?'侧向擦碰':'正面交锋');
    set('action',e.glass?'玻璃护罩回弹':move+(e.ejection!=null?(e.aerial==='launch'?'':' · 挑飞'):e.finish==='burst'?' · 解体':e.hp.includes(0)?' · 耗尽':''));
    set('joules',e.energy.toFixed(1));
    set('impactAxis',wall?'接触护栏':('迎面速度 '+e.radial.toFixed(2)+' m/s'));
    set('slope',wall?((e.actor===1?'对手':'我方')+'撞墙'):'偏角 '+e.slipAngle.toFixed(1)+'°');
    for(let i=0;i<2;i++){
      const loss=e['dmg'+i]||0;
      set('dm'+i,(i?'对手 ':'我方 ')+(loss?'−'+loss:'±0')+' HP · 余 '+e.hp[i]);
    }
    set('probTitle',wall?'护栏判定':'本次直接终结概率 · 双方合计');
    set('odds',wall?(e.ejection!=null?'向外腾空':'未越过护栏'):'击飞 '+rate(e.outChance)+'　解体 '+rate(e.burstChance));
    const clue=e.glass?'碰到玻璃轨道或护罩，速度方向改变，仍在场内。':e.blocked?'这一击未能把整颗陀螺送过护罩外圈，仍在场内。':wall?
      (e.special==='rail'?'旋转经刃口传到护栏，回弹时改变了切向速度。':'撞墙速度、倾角、质量和护栏高度共同决定能否越界。'):
      (e.special==='chain'?'借壁回旋后迅速再次命中。':e.special==='slip'?'侧向滑动使刃口错开，改变了回弹方向。':e.special==='lock'?'双方齿锋相遇，咬合后强力弹开。':e.energy<6?'低于 6 mJ，无法直接击飞或解体。':'耐久、护甲及入射角会改变终结概率。');
    const reserve=e.reserveEnergy||0;
    const extra=e.finisherDamage?'重击追加 '+e.finisherDamage+' 点伤害，计入总伤害。':'';
    const counter=e.counter!=null?(e.counter?'对手':'我方')+(e.comeback?'落后时发动反击':'发动反击')+(reserve>0?'，释放 '+reserve.toFixed(1)+' mJ 蓄能。':'。'):'';
    const breakdown=wall?'':'平移动能 '+e.translation.toFixed(1)+' mJ，旋转传递 '+Math.max(0,e.energy-e.translation-reserve).toFixed(1)+' mJ。';
    const checks=[e.chance0,e.chance1].map((p,i)=>p?(i?'对手':'我方')+'反击 '+rate(p)+(e.armed===i?'，已触发':'，未触发'):'').filter(Boolean);
    set('clue',(e.alt>.12?'碰撞离地 '+(2.5*e.alt).toFixed(1)+' cm。':'')+counter+extra+(checks.length?checks.join('。')+'。':!counter&&!extra?clue:'')+breakdown);
    this.map(e);
  }
  map(e){
    const g=$('map').getContext('2d'),scale=e.flight?19.4:32,remap=x=>360+x*scale;

    const circle=(x,y,r,c,width=0)=>{
      g.beginPath();g.arc(x,y,r,0,tau);
      if(width){g.strokeStyle=c;g.lineWidth=width;g.stroke()}
      else{g.fillStyle=c;g.fill()}
    };
    g.clearRect(0,0,720,720);
    g.save();g.translate(360,360);g.scale(scale/32,scale/32);g.translate(-360,-360);
    const bg=g.createRadialGradient(360,360,10,360,360,337);
    bg.addColorStop(0,'#243546');bg.addColorStop(.9,'#101b29');bg.addColorStop(1,'#050910');
    circle(360,360,329,bg);
    for(let i=1;i<=5;i++)circle(360,360,64*i,'#6587a149',2);
    circle(360,360,329,'#587286',4);
    g.beginPath();g.moveTo(360,39);g.lineTo(360,681);g.moveTo(39,360);g.lineTo(681,360);
    g.strokeStyle='#88a1b342';g.lineWidth=2;g.stroke();
    for(let i=0;i<72;i++){
      const x=Math.sin(i*tau/72),y=Math.cos(i*tau/72);
      const l=i%3===0?315:322;
      g.beginPath();g.moveTo(360+l*x,360+l*y);g.lineTo(360+329*x,360+329*y);
      g.strokeStyle='#8198a9ba';g.lineWidth=3;g.stroke();
    }
    g.restore();
    if(e.flight){
      g.save();g.setLineDash([11,7]);circle(360,360,e.flight.outer*scale,'#a4d8fbba',3);g.restore();
    }
    for(let j=0;j<2;j++){
      const end=e.sample,k=j*2,c=color[j];
      const point=i=>[remap(this.samples[i][k]),remap(this.samples[i][k+1])];
      const edge=this.events[this.index-1]?.sample||0;
      g.lineJoin=g.lineCap='round';
      g.beginPath();
      for(let i=0;i<=end;i++){
        const [x,y]=point(i);
        if(i===0)g.moveTo(x,y);else g.lineTo(x,y);
        if(i===edge&&edge>0){
          g.strokeStyle=c+'6a';g.lineWidth=4.4;g.stroke();g.beginPath();g.moveTo(x,y);
        }
      }
      g.strokeStyle=c+'4a';g.lineWidth=17;g.stroke();
      g.strokeStyle=c;g.lineWidth=6;g.stroke();
      for(let i=0;i<end;i+=3)if(this.samples[i][j+4]>.5)circle(...point(i),5,'#ecffff');
      circle(...point(0),9,c,4);
      circle(...point(end),28,'#152432');circle(...point(end),26,c,6);
      circle(...point(end),15,c);
      circle(...point(end),7,'#ffffff');
    }
    for(let i=0;i<this.index;i++)circle(remap(this.events[i].x),remap(this.events[i].z),5,'#ffefa3ae');
    const x=remap(e.x),y=remap(e.z);
    circle(x,y,10,'#fff');circle(x,y,44,'#ffdc77b0',3);
    g.strokeStyle='#ffeb9c';g.lineWidth=4;
    for(let i=0;i<8;i++){
      const a=tau*i/8;g.beginPath();g.moveTo(x+49*Math.sin(a),y+49*Math.cos(a));
      g.lineTo(x+60*Math.sin(a),y+60*Math.cos(a));g.stroke();
    }
  }
}
