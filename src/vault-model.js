const types = [0, 1, 2];
const parts = ['bit', 'weight', 'core', 'plate'];
const indexIn = (v, length) => Number.isInteger(v) && v >= 0 && v < length;
export const ownsSkin = (garage, id) => indexIn(id, garage.owned.length) && garage.owned[id] === true;
const validColor = v => v === null || (typeof v === 'string' && /^#[a-f0-9]{6}$/i.test(v));

function cleanName(raw) {
  if (typeof raw !== 'string' || !raw.replace(/[\s\u200b-\u200f\u2060]/gu, '')) {
    throw new Error('请给陀螺取个名字');
  }
  if (/[\r\n\u2028\u2029]/u.test(raw)) throw new Error('名字里不能换行');
  const name = raw.trim();
  if (Array.from(name).length > 12) throw new Error('名字最多可以用 12 个字符');
  return name;
}

// Snapshot only the equipped components. Never share a mutable color array
// with the workbench or include a player's balance, arena or purchases.
function snapshot(build, garage) {
  const {type, skin, colors, bit, weight, core, plate} = build;
  if (!types.includes(type) || !ownsSkin(garage, skin) ||
      !Array.isArray(colors) || colors.length !== 4 || !Array.from(colors).every(validColor) ||
      !parts.every(k => indexIn(build[k], 6))) {
    throw new Error('配装数据不完整，请检查零件和涂装');
  }
  const trail = indexIn(build.trail,garage.unlocks?.trail?.length) && garage.unlocks.trail[build.trail] ? build.trail : 0;
  return {type, skin, colors: [...colors], bit, weight, core, plate, trail};
}

export class VaultModel {
  constructor(garage) {
    this.garage = garage;
    const ids = new Set(), names = new Set(), valid = [];
    for (const raw of Array.isArray(garage.vault) ? garage.vault : []) {
      if (typeof raw?.id !== 'string' || !/^[A-Za-z0-9]{1,32}$/.test(raw.id) || ids.has(raw.id)) continue;
      try {
        const name = cleanName(raw.name);
        if (names.has(name)) continue;
        valid.push({id: raw.id, name, ...snapshot(raw, garage)});
        ids.add(raw.id);
        names.add(name);
      } catch {
        // A bad item must not prevent recovery of other saved builds.
      }
    }
    garage.vault = valid;
    const old = Array.isArray(garage.picked) ? garage.picked : [];
    garage.picked = types.map(t => valid.find(v => v.type === t && v.id === old[t])?.id ?? null);
    this.nextId = Date.now();
  }

  get items() { return this.garage.vault; }

  current(type = this.garage.type) {
    const g = this.garage;
    return snapshot({type, trail: g.trailIds?.[type] || 0, skin: g.paints[type], colors: g.colors[type],
      bit: g.bits[type], weight: g.weights[type], core: g.cores[type], plate: g.plates[type]}, g);
  }

  selected(type = this.garage.type) {
    return this.items.find(v => v.id === this.garage.picked[type] && v.type === type) ?? null;
  }

  changed(type = this.garage.type) {
    const saved = this.selected(type);
    if (!saved) return false;
    const now = this.current(type);
    return saved.trail !== now.trail || saved.skin !== now.skin || parts.some(k => saved[k] !== now[k]) ||
      saved.colors.some((c, i) => c?.toLowerCase() !== now.colors[i]?.toLowerCase());
  }

  find(id) {
    const item = this.items.find(v => v.id === id);
    if (!item) throw new Error('找不到这套配装，请重新选择');
    return item;
  }

  uniqueName(raw, except) {
    const name = cleanName(raw);
    if (this.items.some(v => v.id !== except && v.name === name)) {
      throw new Error('收藏柜里已有同名陀螺，请换个名字');
    }
    return name;
  }

  add(raw) {
    const name = this.uniqueName(raw), build = this.current();
    let id;
    do { id = (this.nextId++).toString(36); } while (this.items.some(v => v.id === id));
    const item = {id, name, ...build};
    this.items.unshift(item);
    this.garage.picked[item.type] = id;
    return item;
  }

  replace(id, raw) {
    const item = this.find(id), name = this.uniqueName(raw, id), build = this.current();
    if (this.garage.picked[item.type] === id) this.garage.picked[item.type] = null;
    Object.assign(item, build, {name});
    this.garage.picked[item.type] = id;
    return item;
  }

  rename(id, raw) {
    const item = this.find(id);
    item.name = this.uniqueName(raw, id);
    return item;
  }

  equip(id) {
    const item = this.find(id), g = this.garage;
    const build = snapshot(item, g), t = build.type;
    g.type = t;
    g.paints[t] = build.skin;
    if(g.trailIds) g.trailIds[t] = build.trail;
    g.colors[t] = build.colors;
    for (const part of parts) g[part + 's'][t] = build[part];
    g.picked[t] = id;
    return item;
  }

  remove(id) {
    const item = this.find(id);
    this.items.splice(this.items.indexOf(item), 1);
    if (this.garage.picked[item.type] === id) this.garage.picked[item.type] = null;
    return item;
  }
}
