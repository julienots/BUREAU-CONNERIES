// Génération de la dimension Primévale : terrain, minerais et décor, tronçon par tronçon,
// étalée sur plusieurs ticks (system.runJob) pour ne pas faire ramer les téléphones.
import { BlockPermutation, BlockVolume, Dimension, system, Vector3, world } from "@minecraft/server";
import { column, Column, decorations, FLOOR_Y, ores, SEA } from "./terrain.js";
import { safe } from "./util.js";

export const DIM_ID = "pv:primevale";
const RADIUS = 3; // tronçons générés autour de chaque joueur

const STRUCT_HALF: Record<string, [number, number]> = {
  "pv:arbre_fougere_1": [5, 5], "pv:arbre_fougere_2": [5, 5], "pv:arbre_fougere_3": [5, 5],
  "pv:pin_givre": [3, 3], "pv:autel": [3, 3], "pv:nid": [2, 2], "pv:squelette": [2, 4], "pv:cone": [6, 6],
};

export function primevale(): Dimension {
  return world.getDimension(DIM_ID);
}

const permCache = new Map<string, BlockPermutation>();
function perm(id: string, states?: Record<string, string | number | boolean>): BlockPermutation {
  const k = id + (states ? JSON.stringify(states) : "");
  let p = permCache.get(k);
  if (!p) {
    p = BlockPermutation.resolve(id, states);
    permCache.set(k, p);
  }
  return p;
}

function fill(dim: Dimension, a: Vector3, b: Vector3, id: string, onlyIn?: string[]): void {
  if (b.y < a.y) return;
  safe(() =>
    dim.fillBlocks(new BlockVolume(a, b), perm(id), onlyIn ? { ignoreChunkBoundErrors: true, blockFilter: { includeTypes: onlyIn } } : { ignoreChunkBoundErrors: true })
  );
}

function setBlock(dim: Dimension, loc: Vector3, id: string): void {
  safe(() => dim.getBlock(loc)?.setPermutation(perm(id)));
}

/** undefined = tronçon non chargé ; sinon vrai si déjà généré. */
export function chunkState(dim: Dimension, cx: number, cz: number): boolean | undefined {
  const loc = { x: cx * 16, y: FLOOR_Y, z: cz * 16 };
  if (!safe(() => dim.isChunkLoaded(loc))) return undefined;
  const b = safe(() => dim.getBlock(loc));
  if (!b) return undefined;
  return b.typeId === "pv:socle" && b.permutation.getState("pv:genere" as never) === true;
}

function* generateChunk(dim: Dimension, cx: number, cz: number): Generator<void, void, void> {
  const bx = cx * 16, bz = cz * 16;
  const cols: Column[] = [];
  let minTop = 999;
  for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
    const c = column(bx + x, bz + z);
    cols.push(c);
    minTop = Math.min(minTop, c.top);
  }
  yield;
  fill(dim, { x: bx, y: FLOOR_Y, z: bz }, { x: bx + 15, y: FLOOR_Y, z: bz + 15 }, "pv:socle");
  const deep = minTop - 4;
  if (deep > FLOOR_Y + 1) fill(dim, { x: bx, y: FLOOR_Y + 1, z: bz }, { x: bx + 15, y: deep, z: bz + 15 }, "pv:roche_primitive");
  yield;
  for (let z = 0; z < 16; z++) {
    for (let x = 0; x < 16; x++) {
      const c = cols[z * 16 + x];
      const X = bx + x, Z = bz + z;
      const t = c.top;
      const from = Math.max(FLOOR_Y + 1, deep + 1);
      if (t - 4 >= from) fill(dim, { x: X, y: from, z: Z }, { x: X, y: t - 4, z: Z }, c.stone);
      fill(dim, { x: X, y: Math.max(FLOOR_Y + 1, t - 3), z: Z }, { x: X, y: t - 1, z: Z }, c.subBlock);
      setBlock(dim, { x: X, y: t, z: Z }, c.topBlock);
      if (c.fluid) {
        if (c.fluid.block === "pv:goudron") setBlock(dim, { x: X, y: t, z: Z }, "pv:goudron");
        else fill(dim, { x: X, y: t + 1, z: Z }, { x: X, y: c.fluid.upTo, z: Z }, c.fluid.block);
        if (c.iceTop) setBlock(dim, { x: X, y: SEA, z: Z }, "minecraft:ice");
      }
    }
    yield;
  }
  // minerais
  for (const o of ores(cx, cz, minTop)) {
    fill(dim, { x: o.x, y: o.y, z: o.z }, { x: o.x + o.s - 1, y: o.y + (o.s > 1 ? 1 : 0), z: o.z + o.s - 1 }, o.id,
      ["pv:roche_primitive", "minecraft:blackstone"]);
  }
  yield;
  // décor
  for (const d of decorations(cx, cz)) {
    if (d.kind === "structure") {
      const h = STRUCT_HALF[d.id] ?? [0, 0];
      safe(() => world.structureManager.place(d.id, dim, { x: d.x - h[0], y: d.y, z: d.z - h[1] }));
      if (d.id === "pv:nid") {
        for (let k = 0; k < 2; k++) safe(() => dim.spawnEntity("pv:griffe_vive", { x: d.x + k + 0.5, y: d.y + 1, z: d.z + 2.5 }));
      }
    } else if (d.kind === "block") {
      const b = safe(() => dim.getBlock({ x: d.x, y: d.y, z: d.z }));
      if (b && (b.isAir || d.id.endsWith("_block") || d.id === "minecraft:seagrass")) {
        const below = b.below();
        if (d.id === "minecraft:seagrass" ? below?.typeId !== "minecraft:water" : below && !below.isAir && !below.isLiquid) {
          if (d.id === "minecraft:tall_grass") {
            safe(() => b.setPermutation(perm("minecraft:tall_grass", { upper_block_bit: false })));
            safe(() => b.above()?.setPermutation(perm("minecraft:tall_grass", { upper_block_bit: true })));
          } else safe(() => b.setPermutation(perm(d.id)));
        }
      }
    } else if (d.kind === "pool") {
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        const c = column(d.x + dx, d.z + dz);
        setBlock(dim, { x: d.x + dx, y: c.top, z: d.z + dz }, d.id);
      }
    }
    yield;
  }
  // marqueur : tronçon terminé
  safe(() => dim.getBlock({ x: bx, y: FLOOR_Y, z: bz })?.setPermutation(perm("pv:socle", { "pv:genere": true })));
}

const queue: [number, number][] = [];
const queued = new Set<string>();
let busy = false;
const waiters = new Map<string, (() => void)[]>();

function pump(): void {
  if (busy) return;
  const next = queue.shift();
  if (!next) return;
  const [cx, cz] = next;
  const key = `${cx},${cz}`;
  const dim = primevale();
  if (chunkState(dim, cx, cz) !== false) {
    queued.delete(key);
    resolveWaiters(key);
    system.run(pump);
    return;
  }
  busy = true;
  const gen = generateChunk(dim, cx, cz);
  system.runJob((function* () {
    try {
      yield* gen;
    } catch {
      // tronçon déchargé pendant la génération : il sera repris plus tard
    }
    busy = false;
    queued.delete(key);
    resolveWaiters(key);
    system.run(pump);
  })());
}

function resolveWaiters(key: string): void {
  const w = waiters.get(key);
  if (w) {
    waiters.delete(key);
    for (const f of w) f();
  }
}

export function request(cx: number, cz: number, priority = false): Promise<void> {
  const key = `${cx},${cz}`;
  return new Promise((res) => {
    const list = waiters.get(key) ?? [];
    list.push(res);
    waiters.set(key, list);
    if (!queued.has(key)) {
      queued.add(key);
      if (priority) queue.unshift([cx, cz]);
      else queue.push([cx, cz]);
    } else if (priority) {
      const i = queue.findIndex(([a, b]) => a === cx && b === cz);
      if (i > 0) queue.unshift(queue.splice(i, 1)[0]);
    }
    pump();
  });
}

/** Prépare la zone d'arrivée (charge + génère) avant d'y téléporter un joueur. */
export async function prepareArrival(x: number, z: number): Promise<void> {
  const dim = primevale();
  const id = `pv_arrivee_${Math.floor(x)}_${Math.floor(z)}`;
  await safe(() => world.tickingAreaManager.createTickingArea(id, {
    dimension: dim, from: { x: x - 24, y: 0, z: z - 24 }, to: { x: x + 24, y: 200, z: z + 24 },
  }));
  const ccx = Math.floor(x / 16), ccz = Math.floor(z / 16);
  const jobs: Promise<void>[] = [];
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) jobs.push(request(ccx + dx, ccz + dz, true));
  // sécurité : on n'attend jamais plus de 15 s
  await Promise.race([Promise.all(jobs), new Promise<void>((r) => system.runTimeout(() => r(), 300))]);
  safe(() => world.tickingAreaManager.removeTickingArea(id));
}

export function startGeneration(): void {
  system.runInterval(() => {
    const dim = safe(primevale);
    if (!dim) return;
    for (const p of dim.getPlayers()) {
      const pcx = Math.floor(p.location.x / 16), pcz = Math.floor(p.location.z / 16);
      // du plus proche au plus lointain
      for (let r = 0; r <= RADIUS; r++) {
        for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const cx = pcx + dx, cz = pcz + dz;
          if (queued.has(`${cx},${cz}`)) continue;
          if (chunkState(dim, cx, cz) === false) void request(cx, cz);
        }
      }
    }
  }, 20);
}
