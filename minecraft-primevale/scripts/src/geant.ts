// Monde des Géants : une dimension où tout est immense (herbe de 20 blocs, fleurs de 40,
// champignons, arbres de près de 100 blocs, cailloux, gouttes de rosée) et où le joueur paraît minuscule.
import { BlockVolume, Dimension } from "@minecraft/server";
import { fill, perm, registerGenerator } from "./dimension.js";
import { fbm, rand3 } from "./terrain.js";
import { safe } from "./util.js";

export const GEANT_ID = "pv:geant";
export const G_WATER = 62;

export function geantHeight(x: number, z: number): number {
  let h = 66 + fbm(x / 240, z / 240, 401, 4) * 10 + fbm(x / 60, z / 60, 402, 2) * 2.5;
  const pud = fbm(x / 110, z / 110, 403, 3);
  if (pud > 0.4) h = Math.min(h, 66 - (pud - 0.4) * 40); // flaques géantes
  return Math.floor(h);
}

type Box = [number, number, number, number, number, number, string, Record<string, string | number | boolean>?];
const r01 = (sx: number, sz: number, i: number) => rand3(sx, i, sz, 4040);

/** Objets géants qui naissent dans le tronçon (sx, sz), en boîtes à remplir. */
export function giantObjects(sx: number, sz: number): Box[] {
  const out: Box[] = [];
  const bx = sx * 16, bz = sz * 16;
  const zone = fbm(bx / 400, bz / 400, 404, 2); // < -0.15 sous-bois, > 0.2 jardin fleuri, sinon prairie
  const ground = (x: number, z: number) => geantHeight(x, z);
  const disc = (cx: number, cy: number, cz: number, rad: number, id: string, st?: Record<string, string | number | boolean>) => {
    for (let dz = -rad; dz <= rad; dz++) {
      const w = Math.floor(Math.sqrt(Math.max(0, rad * rad - dz * dz)));
      out.push([cx - w, cy, cz + dz, cx + w, cy, cz + dz, id, st]);
    }
  };
  const sphere = (cx: number, cy: number, cz: number, rad: number, id: string, st?: Record<string, string | number | boolean>, flat = 1) => {
    for (let dy = -rad; dy <= rad; dy++) {
      const rr = Math.floor(Math.sqrt(Math.max(0, rad * rad - (dy / flat) * (dy / flat))));
      if (rr > 0) disc(cx, cy + dy, cz, rr, id, st);
    }
  };
  let k = 0;
  const R = () => r01(sx, sz, k++);
  // brins d'herbe (penchés)
  const blades = zone < -0.15 ? 6 : 14;
  for (let i = 0; i < blades; i++) {
    const x = bx + Math.floor(R() * 16), z = bz + Math.floor(R() * 16);
    const g = ground(x, z);
    if (g < G_WATER) continue;
    const h = 10 + Math.floor(R() * 13), lx = R() - 0.5, lz = R() - 0.5;
    for (let y = 1; y <= h; y++) {
      const t = y / h;
      const ox = Math.round(lx * t * t * h * 0.45), oz = Math.round(lz * t * t * h * 0.45);
      out.push([x + ox, g + y, z + oz, x + ox, g + y, z + oz, "pv:tige_geante"]);
    }
  }
  // trèfles (feuilles plates sur tige courte)
  if (R() < 0.35) {
    const x = bx + 8, z = bz + 8, g = ground(x, z);
    if (g >= G_WATER) {
      out.push([x, g + 1, z, x, g + 3, z, "pv:tige_geante"]);
      for (const [ox, oz] of [[-4, 0], [3, -3], [3, 3]]) disc(x + ox, g + 4, z + oz, 4, "minecraft:moss_block");
    }
  }
  // fleur géante
  if (R() < (zone > 0.2 ? 0.55 : 0.18)) {
    const x = bx + 4 + Math.floor(R() * 8), z = bz + 4 + Math.floor(R() * 8), g = ground(x, z);
    if (g >= G_WATER) {
      const h = 24 + Math.floor(R() * 15);
      const petals = ["minecraft:red_wool", "minecraft:yellow_wool", "minecraft:white_wool", "minecraft:pink_wool", "minecraft:light_blue_wool", "minecraft:orange_wool"];
      const col = petals[Math.floor(R() * petals.length)];
      out.push([x, g + 1, z, x + 1, g + h, z + 1, "pv:tige_geante"]);
      disc(x + 3, g + Math.floor(h * 0.45), z, 3, "minecraft:moss_block");
      disc(x - 2, g + Math.floor(h * 0.6), z + 1, 3, "minecraft:moss_block");
      disc(x, g + h + 1, z, 8, col);
      disc(x, g + h + 2, z, 6, col);
      disc(x, g + h + 2, z, 2, "pv:pollen");
      disc(x, g + h + 3, z, 2, "pv:pollen");
    }
  }
  // champignon géant
  if (R() < (zone < -0.15 ? 0.45 : 0.1)) {
    const x = bx + 4 + Math.floor(R() * 8), z = bz + 4 + Math.floor(R() * 8), g = ground(x, z);
    if (g >= G_WATER) {
      const h = 12 + Math.floor(R() * 12), rad = 6 + Math.floor(R() * 4);
      out.push([x - 1, g + 1, z - 1, x + 1, g + h, z + 1, "minecraft:mushroom_stem"]);
      const cap = R() < 0.6 ? "minecraft:red_mushroom_block" : "minecraft:brown_mushroom_block";
      for (let dy = 0; dy <= rad / 2; dy++) disc(x, g + h + dy, z, Math.max(1, rad - dy * 2), cap);
    }
  }
  // caillou
  if (R() < 0.22) {
    const x = bx + 8, z = bz + 8, g = ground(x, z), rad = 3 + Math.floor(R() * 4);
    const st = ["minecraft:stone", "minecraft:andesite", "minecraft:cobblestone", "minecraft:diorite"][Math.floor(R() * 4)];
    sphere(x, g, z, rad, st, undefined, 0.7);
  }
  // pépite géante : boule de minerai brut (fer, cuivre, or), parfois un cœur de diamant
  if (R() < 0.12) {
    const x = bx + 4 + Math.floor(R() * 8), z = bz + 4 + Math.floor(R() * 8), g = ground(x, z), rad = 2 + Math.floor(R() * 3);
    const v = R();
    const ore = v < 0.5 ? "minecraft:raw_iron_block" : v < 0.8 ? "minecraft:raw_copper_block" : "minecraft:raw_gold_block";
    sphere(x, g + 1, z, rad, ore, undefined, 0.8);
    if (R() < 0.25) out.push([x, g + 1, z, x, g + 1, z, "minecraft:diamond_ore"]);
  }
  // fourmilière : grand dôme de terre percé d'une entrée, éclairé par du pollen
  if (R() < 0.06) {
    const x = bx + 8, z = bz + 8, g = ground(x, z);
    if (g >= G_WATER) {
      sphere(x, g, z, 7, "minecraft:coarse_dirt", undefined, 0.8);
      sphere(x, g + 1, z, 4, "minecraft:air", undefined, 0.8);
      out.push([x - 1, g + 1, z + 4, x + 1, g + 3, z + 8, "minecraft:air"]);
      out.push([x, g - 2, z, x, g - 2, z, "pv:pollen"]);
      out.push([x + 2, g + 1, z, x + 2, g + 1, z, "minecraft:raw_gold_block"]);
    }
  }
  // goutte de rosée
  if (R() < 0.18) {
    const x = bx + 3 + Math.floor(R() * 10), z = bz + 3 + Math.floor(R() * 10), g = ground(x, z), rad = 2 + Math.floor(R() * 2);
    if (g >= G_WATER) sphere(x, g + rad, z, rad, "pv:rosee");
  }
  // arbre colossal (rare) : tronc 6x6, racines, branches, houppier
  if (r01(sx, sz, 999) < 0.07) {
    const x = bx + 5, z = bz + 5, g = ground(x, z);
    if (g >= G_WATER) {
      const h = 60 + Math.floor(R() * 25);
      const LOG = "minecraft:oak_log";
      out.push([x - 3, g - 2, z - 3, x + 2, g + h, z + 2, LOG]);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        out.push([x + dx * 4 - 1, g - 1, z + dz * 4 - 1, x + dx * 4 + 1, g + 3, z + dz * 4 + 1, LOG]);
        out.push([x + dx * 7 - 1, g - 1, z + dz * 7 - 1, x + dx * 7, g + 1, z + dz * 7, LOG]);
      }
      for (const [dx, dz, hy] of [[1, 0, 0.6], [-1, 1, 0.72], [0, -1, 0.82]] as [number, number, number][]) {
        const by = g + Math.floor(h * hy);
        out.push([Math.min(x, x + dx * 10), by, Math.min(z, z + dz * 10), Math.max(x, x + dx * 10), by + 1, Math.max(z, z + dz * 10), LOG]);
        sphere(x + dx * 11, by + 2, z + dz * 11, 5, "minecraft:oak_leaves", { persistent_bit: true });
      }
      sphere(x, g + h, z, 14, "minecraft:oak_leaves", { persistent_bit: true }, 0.75);
      // gland tombé
      const ax = x + 12, az = z - 6, ag = ground(ax, az);
      sphere(ax, ag + 2, az, 2, "minecraft:brown_terracotta");
      disc(ax, ag + 4, az, 2, "minecraft:spruce_planks");
    }
  }
  return out;
}

function* generateGeant(dim: Dimension, cx: number, cz: number): Generator<void, void, void> {
  const bx = cx * 16, bz = cz * 16;
  const heights: number[] = [];
  let minH = 999;
  for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
    const h = geantHeight(bx + x, bz + z);
    heights.push(h);
    minH = Math.min(minH, h);
  }
  fill(dim, { x: bx, y: 0, z: bz }, { x: bx + 15, y: 0, z: bz + 15 }, "pv:socle");
  fill(dim, { x: bx, y: 1, z: bz }, { x: bx + 15, y: minH - 5, z: bz + 15 }, "minecraft:stone");
  yield;
  for (let z = 0; z < 16; z++) {
    for (let x = 0; x < 16; x++) {
      const h = heights[z * 16 + x];
      const X = bx + x, Z = bz + z;
      if (h - 5 > minH - 5) fill(dim, { x: X, y: minH - 4, z: Z }, { x: X, y: h - 5, z: Z }, "minecraft:stone");
      fill(dim, { x: X, y: h - 4, z: Z }, { x: X, y: h - 1, z: Z }, "minecraft:dirt");
      const wet = h < G_WATER;
      safe(() => dim.getBlock({ x: X, y: h, z: Z })?.setPermutation(perm(wet ? "minecraft:clay" : "minecraft:grass_block")));
      if (wet) fill(dim, { x: X, y: h + 1, z: Z }, { x: X, y: G_WATER, z: Z }, "minecraft:water");
    }
    yield;
  }
  // objets géants des tronçons voisins, coupés à la limite de ce tronçon
  let n = 0;
  for (let sx = cx - 2; sx <= cx + 2; sx++) for (let sz = cz - 2; sz <= cz + 2; sz++) {
    for (const [x0, y0, z0, x1, y1, z1, id, st] of giantObjects(sx, sz)) {
      const a = { x: Math.max(bx, Math.min(x0, x1)), y: Math.min(y0, y1), z: Math.max(bz, Math.min(z0, z1)) };
      const b = { x: Math.min(bx + 15, Math.max(x0, x1)), y: Math.max(y0, y1), z: Math.min(bz + 15, Math.max(z0, z1)) };
      if (a.x > b.x || a.z > b.z) continue;
      if (st) safe(() => dim.fillBlocks(new BlockVolume(a, b), perm(id, st), { ignoreChunkBoundErrors: true }));
      else fill(dim, a, b, id);
      if (++n % 40 === 0) yield;
    }
  }
  safe(() => dim.getBlock({ x: bx, y: 0, z: bz })?.setPermutation(perm("pv:socle", { "pv:genere": 1 })));
}

registerGenerator(GEANT_ID, generateGeant);

/** Créatures du monde des Géants (poids, groupe max). */
export const GEANT_SPAWNS: [string, number, number][] = [
  ["pv:ver_geant", 2, 1], ["pv:scarabee_dore", 1, 1], ["pv:fourmi_geante", 4, 3], ["pv:coccinelle", 3, 2], ["pv:escargot_geant", 2, 1], ["pv:araignee_colossale", 2, 1], ["pv:abeille_titan", 3, 2],
];
