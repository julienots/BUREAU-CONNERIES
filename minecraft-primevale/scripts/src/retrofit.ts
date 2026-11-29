// Minerais dans les zones déjà explorées : les filons de Primévale ne se génèrent normalement que dans
// les nouveaux tronçons. Ce script passe une seule fois sur chaque tronçon chargé autour des joueurs :
// s'il ne contient encore AUCUN minerai Primévale, il y place des filons (dans la pierre uniquement).
import { BlockPermutation, BlockVolume, Dimension, system, world } from "@minecraft/server";
import { rand3 } from "./terrain.js";
import { C, safe } from "./util.js";

interface Vein { ore: string; deep?: string; base: string[]; deepBase?: string[]; n: number; ymin: number; ymax: number; size: number; chance?: number }
const STONE = ["minecraft:stone", "minecraft:granite", "minecraft:diorite", "minecraft:andesite"];
const DEEP = ["minecraft:deepslate", "minecraft:tuff"];
const VEINS: Record<string, Vein[]> = {
  "minecraft:overworld": [
    { ore: "pv:minerai_sanguinite", deep: "pv:minerai_sanguinite_abyssal", base: STONE, deepBase: DEEP, n: 6, ymin: -56, ymax: 24, size: 2 },
    { ore: "pv:minerai_orvane", deep: "pv:minerai_orvane_abyssal", base: STONE, deepBase: DEEP, n: 4, ymin: -40, ymax: 48, size: 2 },
    { ore: "pv:minerai_astrite", base: STONE, n: 3, ymin: 70, ymax: 200, size: 1 },
    { ore: "pv:fossile", base: STONE.concat(DEEP), n: 2, ymin: -50, ymax: 40, size: 1 },
    { ore: "pv:minerai_eclipsium", base: DEEP, n: 1, ymin: -63, ymax: -56, size: 1, chance: 0.12 },
  ],
  "minecraft:nether": [
    { ore: "pv:minerai_brasite", base: ["minecraft:netherrack", "minecraft:blackstone", "minecraft:basalt"], n: 7, ymin: 10, ymax: 118, size: 2 },
    { ore: "pv:minerai_cendrium", base: ["minecraft:netherrack", "minecraft:soul_soil", "minecraft:basalt"], n: 4, ymin: 10, ymax: 100, size: 1 },
  ],
  "minecraft:the_end": [
    { ore: "pv:minerai_neantite", base: ["minecraft:end_stone"], n: 5, ymin: 10, ymax: 90, size: 2 },
  ],
};
const ALL_ORES: Record<string, string[]> = {};
for (const [d, list] of Object.entries(VEINS)) {
  ALL_ORES[d] = list.flatMap((v) => (v.deep ? [v.ore, v.deep] : [v.ore]));
}

// tronçons déjà traités, par région de 32 x 32 tronçons (1 caractère par tronçon)
const cache = new Map<string, string[]>();
function regionKey(d: string, cx: number, cz: number): string {
  return `pv:filons:${d}:${Math.floor(cx / 32)},${Math.floor(cz / 32)}`;
}
function region(d: string, cx: number, cz: number): string[] {
  const k = regionKey(d, cx, cz);
  let r = cache.get(k);
  if (!r) {
    const raw = world.getDynamicProperty(k);
    r = (typeof raw === "string" && raw.length === 1024 ? raw : "0".repeat(1024)).split("");
    cache.set(k, r);
  }
  return r;
}
const idx = (cx: number, cz: number) => (((cx % 32) + 32) % 32) * 32 + (((cz % 32) + 32) % 32);
function done(d: string, cx: number, cz: number): boolean {
  return region(d, cx, cz)[idx(cx, cz)] === "1";
}
function mark(d: string, cx: number, cz: number): void {
  const r = region(d, cx, cz);
  r[idx(cx, cz)] = "1";
  world.setDynamicProperty(regionKey(d, cx, cz), r.join(""));
}

function retrofit(dim: Dimension, cx: number, cz: number): boolean {
  const veins = VEINS[dim.id];
  const x0 = cx * 16, z0 = cz * 16;
  if (!safe(() => dim.isChunkLoaded({ x: x0 + 8, y: 0, z: z0 + 8 }))) return false;
  const { min, max } = dim.heightRange;
  // le tronçon contient-il déjà un minerai Primévale ? (généré normalement) -> rien à faire
  const found = safe(() => dim.getBlocks(new BlockVolume({ x: x0, y: min, z: z0 }, { x: x0 + 15, y: max - 1, z: z0 + 15 }), { includeTypes: ALL_ORES[dim.id] }, false));
  let has = false;
  if (found) for (const _ of found.getBlockLocationIterator()) { has = true; break; }
  if (!has) {
    let i = 0;
    for (const v of veins) {
      for (let k = 0; k < v.n; k++) {
        i++;
        if (v.chance !== undefined && rand3(cx, i, cz, 7001) > v.chance) continue;
        const x = x0 + 1 + Math.floor(rand3(cx, i, cz, 7002) * 13), z = z0 + 1 + Math.floor(rand3(cx, i, cz, 7003) * 13);
        const y = Math.floor(v.ymin + rand3(cx, i, cz, 7004) * (v.ymax - v.ymin));
        if (y < min || y >= max - 2) continue;
        const vol = new BlockVolume({ x, y, z }, { x: x + v.size - 1, y: y + (v.size > 1 ? 1 : 0), z: z + v.size - 1 });
        safe(() => dim.fillBlocks(vol, BlockPermutation.resolve(v.ore), { blockFilter: { includeTypes: v.base }, ignoreChunkBoundErrors: true }));
        if (v.deep && v.deepBase) safe(() => dim.fillBlocks(vol, BlockPermutation.resolve(v.deep!), { blockFilter: { includeTypes: v.deepBase }, ignoreChunkBoundErrors: true }));
      }
    }
  }
  mark(dim.id, cx, cz);
  return true;
}

const told = new Set<string>();
export function startRetrofit(): void {
  system.runInterval(() => {
    for (const p of world.getAllPlayers()) {
      const d = p.dimension;
      if (!VEINS[d.id]) continue;
      const pcx = Math.floor(p.location.x / 16), pcz = Math.floor(p.location.z / 16);
      let budget = 2; // au plus 2 tronçons par seconde et par joueur : imperceptible
      for (let r = 0; r <= 4 && budget > 0; r++) {
        for (let dx = -r; dx <= r && budget > 0; dx++) for (let dz = -r; dz <= r && budget > 0; dz++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const cx = pcx + dx, cz = pcz + dz;
          if (done(d.id, cx, cz)) continue;
          if (retrofit(d, cx, cz)) budget--;
        }
      }
      if (!told.has(p.id) && budget < 2) {
        told.add(p.id);
        if (!p.getDynamicProperty("pv:filons_info")) {
          p.setDynamicProperty("pv:filons_info", true);
          p.sendMessage(`${C.gold}✦ Primévale ${C.gray}ajoute ses minerais dans les zones déjà explorées autour de toi (une seule fois par zone ; seuls des blocs de pierre naturelle sont remplacés, jamais tes coffres ni tes blocs travaillés).`);
        }
      }
    }
  }, 20);
}

export function retrofitChunkForTest(dim: Dimension, cx: number, cz: number): boolean {
  return retrofit(dim, cx, cz);
}
