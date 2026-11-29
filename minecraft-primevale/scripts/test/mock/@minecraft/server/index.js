// Imitation minimale de @minecraft/server pour tester le script hors du jeu.
export const calls = { intervals: [], jobs: [], timeouts: [], subs: {}, startup: [] };
const anySignal = (name) => ({ subscribe(cb) { (calls.subs[name] ||= []).push(cb); return cb; }, unsubscribe() {} });
const signals = (prefix) => new Proxy({}, { get: (_, k) => anySignal(prefix + String(k)) });
export const system = {
  beforeEvents: { startup: { subscribe(cb) { calls.startup.push(cb); } }, shutdown: anySignal('shutdown') },
  afterEvents: signals('sys.'),
  runInterval(f, t) { calls.intervals.push([f, t]); return calls.intervals.length; },
  runTimeout(f, t) { calls.timeouts.push([f, t]); return 0; },
  run(f) { calls.timeouts.push([f, 0]); return 0; },
  runJob(g) { calls.jobs.push(g); return 0; },
  clearRun() {},
  currentTick: 0,
};
// --- monde factice : un seul bloc stocké par position
export const blocks = new Map();
const key = (v) => `${Math.floor(v.x)},${Math.floor(v.y)},${Math.floor(v.z)}`;
export class BlockPermutation {
  constructor(id, states) { this.type = { id }; this.states = states || {}; }
  static resolve(id, states) { return new BlockPermutation(id, states); }
  getState(k) { return this.states[k]; }
  withState(k, v) { return new BlockPermutation(this.type.id, { ...this.states, [k]: v }); }
}
export class BlockVolume { constructor(from, to) { this.from = from; this.to = to; } }
function makeBlock(dim, loc) {
  const p = blocks.get(key(loc));
  const b = {
    x: Math.floor(loc.x), y: Math.floor(loc.y), z: Math.floor(loc.z), location: loc, dimension: dim, isValid: true,
    get typeId() { return blocks.get(key(loc))?.type.id ?? 'minecraft:air'; },
    get permutation() { return blocks.get(key(loc)) ?? new BlockPermutation('minecraft:air'); },
    get isAir() { return !blocks.get(key(loc)); },
    get isLiquid() { return ['minecraft:water', 'minecraft:lava'].includes(b.typeId); },
    setPermutation(p) { if (p.type.id === 'minecraft:air') blocks.delete(key(loc)); else blocks.set(key(loc), p); },
    setType(id) { b.setPermutation(new BlockPermutation(id)); },
    hasTag(t) { return t === 'stone' && /stone|ore|deepslate/.test(b.typeId); },
    below() { return makeBlock(dim, { x: loc.x, y: loc.y - 1, z: loc.z }); },
    above() { return makeBlock(dim, { x: loc.x, y: loc.y + 1, z: loc.z }); },
  };
  void p;
  return b;
}
export const placed = [];
export const particles = [];
export const spawned = [];
const dimension = {
  id: 'pv:primevale',
  isChunkLoaded() { return true; },
  getBlock(loc) { return makeBlock(dimension, loc); },
  fillBlocks(vol, perm, opts) {
    const inc = opts?.blockFilter?.includeTypes;
    for (let x = vol.from.x; x <= vol.to.x; x++) for (let y = vol.from.y; y <= vol.to.y; y++) for (let z = vol.from.z; z <= vol.to.z; z++) {
      const k = key({ x, y, z });
      if (inc && !inc.includes(blocks.get(k)?.type.id ?? 'minecraft:air')) continue;
      if (perm.type.id === 'minecraft:air') blocks.delete(k); else blocks.set(k, perm);
    }
  },
  heightRange: { min: -64, max: 320 },
  getBlocks(vol, filter) {
    const inc = filter?.includeTypes ?? [];
    const out = [];
    for (const [k, v] of blocks) {
      const [x, y, z] = k.split(',').map(Number);
      if (x >= vol.from.x && x <= vol.to.x && y >= vol.from.y && y <= vol.to.y && z >= vol.from.z && z <= vol.to.z && inc.includes(v.type.id)) out.push({ x, y, z });
    }
    return { getBlockLocationIterator: () => out[Symbol.iterator]() };
  },
  getPlayers() { return []; }, getEntities() { return []; },
  spawnEntity(id, loc) { spawned.push(id); const e = { id, typeId: id, location: loc, isValid: true, triggerEvent() {}, getComponent() {}, teleport(p) { e.location = p; }, remove() { e.isValid = false; }, rot: { x: 0, y: 0 }, props: {}, setRotation(r) { e.rot = r; }, getRotation() { return e.rot; }, setProperty(k, v) { e.props[k] = v; }, getProperty(k) { return e.props[k]; }, get dimension() { return dimension; } }; return e; },
  getTopmostBlock(v) { return { y: 70, typeId: 'minecraft:grass_block' }; },
  playSound() {}, spawnParticle(id) { particles.push(id); },
};
export const world = {
  afterEvents: signals('world.'), beforeEvents: signals('worldb.'),
  getDimension() { return dimension; },
  getAllPlayers() { return []; },
  getDynamicProperty() { return undefined; }, setDynamicProperty() {},
  structureManager: { place(id, dim, loc) { placed.push(id); } },
  tickingAreaManager: { async createTickingArea() {}, removeTickingArea() {} },
  getTimeOfDay() { return 6000; }, getAbsoluteTime() { return 30000; },
  getDefaultSpawnLocation() { return { x: 0, y: 64, z: 0 }; },
};
export class Player {}
export class ItemStack {
  constructor(id, n = 1) { this.typeId = id; this.amount = n; this.lore = []; this.tags = []; }
  getLore() { return [...this.lore]; } setLore(l) { this.lore = l || []; } hasTag(t) { return this.tags.includes(t); }
  getComponent() { return undefined; }
}
const E = (o) => new Proxy(o, { get: (t, k) => t[k] ?? String(k) });
export const GameMode = E({ Creative: 'Creative' });
export const EquipmentSlot = E({ Head: 'Head', Chest: 'Chest', Legs: 'Legs', Feet: 'Feet' });
export const EntityComponentTypes = E({});
export const ItemComponentTypes = E({});
export const Direction = E({ Up: 'Up', Down: 'Down', North: 'North', South: 'South', East: 'East', West: 'West' });
export const CommandPermissionLevel = E({});
export const CustomCommandStatus = E({});
export const EntityDamageCause = E({});
export const EntityInitializationCause = E({ Spawned: 'Spawned', Born: 'Born', Event: 'Event', Loaded: 'Loaded' });
export class BlockTypes { static getAll() { return []; } static get() { return undefined; } }
export class ItemTypes { static getAll() { return []; } }
export class EnchantmentTypes { static getAll() { return []; } }
export const CustomCommandParamType = E({ String: 'String', Integer: 'Integer' });
export const ItemLockMode = E({ slot: 'slot', inventory: 'inventory' });
