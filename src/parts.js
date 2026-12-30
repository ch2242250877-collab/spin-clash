// Each row pairs the garage description with its actual coefficient deltas.
// The three factory tips are already included in their respective tops.
const slots = {
  plate: [
    ['原厂战刃', '保留原机的齿形与攻防特性', {}],
    ['破甲锯刃', '咬合更强，刃口更易受损', {bite:.12, armor:-.05, drag:.04, teeth:9, edge:.052}],
    ['玄甲护翼', '加厚护翼，抵御冲击但减速', {m:.04, armor:.092, drive:-.06, bite:-.05, teeth:6, edge:-.03}],
    ['流线弧刃', '减少转速损耗，削弱咬合', {drag:-.08, bite:-.073, drive:.028, teeth:4, edge:-.03}],
    ['逆鳞钩刃', '刃尖命中更强，侧擦较弱', {bite:.04, edge:.17, drag:.04, armor:-.018, teeth:3}],
    ['双锋飞翼', '提速抢攻，受撞后更易弹开', {drive:.086, bite:.04, armor:-.03, m:-.05, teeth:2, edge:.07}]
  ],
  core: [
    ['原厂卡盘', '均衡传动，保留原厂性能', {}],
    ['强攻卡盘', '加快突进，牺牲部分防御', {surge:.12, bite:.07, armor:-.056, drag:.03}],
    ['防御卡盘', '抵消部分撞伤，降低攻击力', {armor:.104, bite:-.064, drive:-.045}],
    ['蓄能卡盘', '储存更多撞击能量用于反击', {spring:.42, drag:-.045, drive:-.04}],
    ['反震卡盘', '撞墙回弹更快，转速损耗增加', {wall:.16, armor:.047, drag:.04}],
    ['平衡卡盘', '弥补防御和续航，稍降速度', {armor:.039, drag:-.04, drive:-.037, bite:-.02}]
  ],
  weight: [
    ['标准平衡环', '维持原机的重量与平衡', {}],
    ['轻量镂空环', '减重加速，降低抗冲击能力', {m:-.065, drive:.09, bite:.060, armor:-.060, drag:-.020}],
    ['重型合金环', '增重抗撞，起步速度较慢', {m:.085, drive:-.09, bite:-.055, armor:.062, drag:.025}],
    ['偏心凸轮环', '增大弧线摆幅，增强刃尖冲击', {offset:.31, edge:.094, bite:.026, drag:.04, armor:-.024}],
    ['惯性飞轮环', '增加惯性保转，起步略慢', {m:.05, drag:-.09, drive:-.068, armor:-.016}],
    ['缓冲胶环', '减少冲击损伤，减弱反弹', {armor:.073, wall:-.17, bite:-.042, drag:.025}]
  ],
  bit: [
    ['加速平轴', '提升抓地与速度，损耗较高', {grip:.14, drive:.1, bite:.09, armor:-.01, drag:.08}],
    ['定心针轴', '提高抗撞稳定性，机动较弱', {grip:-.10, drive:-.05, bite:-.04, armor:.07, drag:0}],
    ['配重球轴', '延缓转速衰减，防守较弱', {grip:-.03, drive:0, bite:-.04, armor:-.05, drag:-.10}],
    ['抓地胶轴', '增强抓地与转向，损耗更快', {grip:.32, drive:.05, bite:.054, armor:.026, drag:.135}],
    ['螺旋棘轴', '突进加速，普通滑行较慢', {grip:.09, drive:-.034, bite:.045, armor:-.017, drag:.033, surge:.18}],
    ['悬浮磁轴', '低摩擦长滑，削弱转向能力', {grip:-.25, drive:.02, bite:-.055, armor:-.033, drag:-.125}]
  ]
};
export const choices = Object.fromEntries(Object.entries(slots).map(([slot,rows]) =>
  [slot,rows.map(([name,desc])=>({name,desc}))]));

const bonuses = [
  ['破阵', {plate:1, core:1}, '咬合力 +8%，突进 +5%', {bite:1.08, surge:1.05}],
  ['铁壁', {plate:2, core:2}, '抗撞 +8%', {armor:1.08}],
  ['长驱', {plate:3, weight:4}, '转速损耗 −9%', {drag:.91}],
  ['逆袭', {plate:4, core:3}, '反击储能 +25%', {spring:1.25}],
  ['疾风', {plate:5, weight:1}, '起速 +6%，咬合力 +4%', {drive:1.06, bite:1.04}],
  ['蓄势', {core:3, bit:2}, '储能 +15%，损耗 −5%', {spring:1.15, drag:.95}],
  ['弹射', {core:4, weight:2}, '墙面回弹 +10%', {wall:1.10}],
  ['回旋', {weight:3, bit:3}, '抓地力 +9%，咬合力 +6%', {grip:1.09, bite:1.06}],
  ['磐石', {weight:5, bit:1}, '抗撞 +7%，损耗 −4%', {armor:1.07, drag:.96}],
  ['冲锋', {core:1, bit:4}, '突进 +9%', {surge:1.09}],
  ['巡航', {core:5, bit:5}, '起速 +5%，损耗 −5%', {drive:1.05, drag:.95}],
  ['锁刃', {plate:4, bit:0}, '咬合力 +7%，抓地力 +5%', {bite:1.07, grip:1.05}]
];
export const links = bonuses.map(([name,pair,desc])=>({name,desc,pair}));
export function assemble(stock,type,bit,weight,core,plate) {
  const ids = {bit,weight,core,plate};
  const spec = {...stock, surge:1, wall:1, spring:1, offset:0};
  const adjust = (mods,sign=1) => {
    for (const [k,v] of Object.entries(mods)) {
      if (k==='teeth') spec.teeth=v;
      else spec[k] += sign*v;
    }
  };
  if (bit!==type) {
    adjust(slots.bit[type][2],-1);
    adjust(slots.bit[bit][2]);
  }
  for (const k of ['weight','core','plate']) adjust(slots[k][ids[k]][2]);
  for (const [,pair,,boost] of bonuses) {
    if (Object.keys(pair).every(k=>pair[k]===ids[k])) {
      for (const [k,v] of Object.entries(boost)) spec[k] *= v;
    }
  }
  return spec;
}
