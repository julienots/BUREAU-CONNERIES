// Portails : pierre d'écho -> Primévale ; brique de lierre -> monde des Géants.
// Les deux s'allument avec le briquet d'ambre.
import { Block, BlockPermutation, Dimension, Player, system, Vector3, world } from "@minecraft/server";
import { DIM_ID, prepareArrival } from "./dimension.js";
import { heightAt, SEA } from "./terrain.js";
import { GEANT_ID, G_WATER, geantHeight } from "./geant.js";
import { C, floorV, safe } from "./util.js";
import { discover } from "./codex.js";
import { spawnDoor } from "./porte.js";

interface PortalType {
  frame: string;
  portal: string;
  dim: string;
  name: string;
  height: (x: number, z: number) => number;
  water: number;
  ground: string;
  codex: string;
}
const TYPES: PortalType[] = [
  { frame: "pv:pierre_echo", portal: "pv:portail", dim: DIM_ID, name: "PRIMÉVALE", height: heightAt, water: SEA, ground: "pv:roche_primitive", codex: "primevale" },
  { frame: "pv:brique_lierre", portal: "pv:portail_geant", dim: GEANT_ID, name: "LE MONDE DES GÉANTS", height: geantHeight, water: G_WATER, ground: "minecraft:moss_block", codex: "geant" },
];
const byFrame = (id: string) => TYPES.find((t) => t.frame === id);
const byPortal = (id: string) => TYPES.find((t) => t.portal === id);
const MAX_CELLS = 48;

type Axis = "x" | "z";

/** Cherche une zone d'air fermée par le cadre dans le plan donné. */
function findRegion(dim: Dimension, start: Vector3, axis: Axis, t: PortalType): Vector3[] | undefined {
  const seen = new Set<string>();
  const cells: Vector3[] = [];
  const stack = [start];
  const k = (v: Vector3) => `${v.x},${v.y},${v.z}`;
  while (stack.length) {
    const v = stack.pop()!;
    if (seen.has(k(v))) continue;
    seen.add(k(v));
    const b = safe(() => dim.getBlock(v));
    if (!b) return undefined;
    if (b.typeId === t.frame) continue;
    if (!(b.isAir || b.typeId === "minecraft:fire" || b.typeId === t.portal)) return undefined;
    cells.push(v);
    if (cells.length > MAX_CELLS) return undefined;
    const d = axis === "x" ? { x: 1, z: 0 } : { x: 0, z: 1 };
    stack.push({ x: v.x + d.x, y: v.y, z: v.z + d.z }, { x: v.x - d.x, y: v.y, z: v.z - d.z },
      { x: v.x, y: v.y + 1, z: v.z }, { x: v.x, y: v.y - 1, z: v.z });
  }
  const ys = new Set(cells.map((c) => c.y));
  const hs = new Set(cells.map((c) => (axis === "x" ? c.x : c.z)));
  if (ys.size < 3 || hs.size < 2) return undefined;
  return cells;
}

export function tryIgnite(player: Player, block: Block, faceOffset: Vector3): boolean {
  const t = byFrame(block.typeId);
  if (!t) return false;
  const dim = block.dimension;
  const start = { x: block.x + faceOffset.x, y: block.y + faceOffset.y, z: block.z + faceOffset.z };
  for (const axis of ["x", "z"] as Axis[]) {
    const cells = findRegion(dim, start, axis, t);
    if (cells) {
      const p = BlockPermutation.resolve(t.portal, { "pv:axe": axis });
      for (const c of cells) safe(() => dim.getBlock(c)?.setPermutation(p));
      dim.playSound("block.end_portal.spawn", start, { volume: 0.6, pitch: 1.4 });
      safe(() => dim.spawnParticle("minecraft:totem_particle", { x: start.x + 0.5, y: start.y + 1, z: start.z + 0.5 }));
      player.onScreenDisplay.setActionBar(`${C.gold}Le portail s'éveille… ${C.gray}Entre dedans pour rejoindre ${t.name.toLowerCase()}.`);
      discover(player, "portail");
      return true;
    }
  }
  player.onScreenDisplay.setActionBar(`${C.red}Cadre incomplet : ${C.gray}il faut un cadre fermé (intérieur 2 x 3 minimum).`);
  return false;
}

export function isFrame(id: string): boolean {
  return !!byFrame(id);
}

/** Éteint le portail si son cadre est cassé. */
export function breakPortalAround(dim: Dimension, at: Vector3): void {
  const stack: Vector3[] = [];
  const D = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  for (const d of D) stack.push({ x: at.x + d[0], y: at.y + d[1], z: at.z + d[2] });
  let n = 0;
  while (stack.length && n < 200) {
    const v = stack.pop()!;
    const b = safe(() => dim.getBlock(v));
    if (!b || !byPortal(b.typeId)) continue;
    n++;
    safe(() => b.setType("minecraft:air"));
    for (const d of D) stack.push({ x: v.x + d[0], y: v.y + d[1], z: v.z + d[2] });
  }
}

// ------------------------------------------------------------------ voyage
interface Saved { x: number; y: number; z: number; d: string }
const inPortal = new Map<string, number>();
const cooldown = new Map<string, number>();
const traveling = new Set<string>();
const needExit = new Set<string>();

function portalsList(dimId: string): Vector3[] {
  const raw = world.getDynamicProperty(dimId === DIM_ID ? "pv:portails" : `pv:portails:${dimId}`);
  if (typeof raw !== "string") return [];
  return safe(() => JSON.parse(raw) as Vector3[]) ?? [];
}

function savePortal(dimId: string, v: Vector3): void {
  const list = portalsList(dimId);
  list.push(v);
  if (list.length > 200) list.shift();
  world.setDynamicProperty(dimId === DIM_ID ? "pv:portails" : `pv:portails:${dimId}`, JSON.stringify(list));
}

function buildArrivalPortal(dim: Dimension, x: number, z: number, t: PortalType): Vector3 {
  let y = t.height(x, z) + 1;
  if (y <= t.water) y = t.water + 1;
  const air = BlockPermutation.resolve("minecraft:air");
  const frame = BlockPermutation.resolve(t.frame);
  const ground = BlockPermutation.resolve(t.ground);
  const portal = BlockPermutation.resolve(t.portal, { "pv:axe": "x" });
  for (let dx = -2; dx <= 5; dx++) for (let dz = -2; dz <= 2; dz++) {
    safe(() => dim.getBlock({ x: x + dx, y: y - 1, z: z + dz })?.setPermutation(ground));
    for (let dy = 0; dy <= 8; dy++) safe(() => dim.getBlock({ x: x + dx, y: y + dy, z: z + dz })?.setPermutation(air));
  }
  // Primévale : on arrive par une Porte des Âges déjà ouverte
  if (t.dim === DIM_ID) {
    spawnDoor(dim, { x: x + 1.5, y, z: z + 0.5 }, 0, true);
    const p = { x: x + 1, y: y + 1, z };
    savePortal(t.dim, p);
    return p;
  }
  for (let dx = 0; dx <= 3; dx++) for (let dy = 0; dy <= 4; dy++) {
    const edge = dx === 0 || dx === 3 || dy === 0 || dy === 4;
    safe(() => dim.getBlock({ x: x + dx, y: y + dy, z })?.setPermutation(edge ? frame : portal));
  }
  const p = { x: x + 1, y: y + 1, z };
  savePortal(t.dim, p);
  return p;
}

async function travel(player: Player, t: PortalType): Promise<void> {
  const id = player.id;
  if (traveling.has(id)) return;
  traveling.add(id);
  try {
    if (player.dimension.id === t.dim) {
      // retour à l'endroit de départ
      const raw = player.getDynamicProperty(`pv:retour:${t.dim}`) ?? (t.dim === DIM_ID ? player.getDynamicProperty("pv:retour") : undefined);
      const s = typeof raw === "string" ? safe(() => JSON.parse(raw) as Saved) : undefined;
      const dim = world.getDimension(s?.d ?? "minecraft:overworld");
      let dest: Vector3;
      if (s) dest = { x: s.x + 0.5, y: s.y, z: s.z + 0.5 };
      else {
        const sp = world.getDefaultSpawnLocation();
        dest = { x: sp.x + 0.5, y: sp.y > 320 ? 100 : sp.y, z: sp.z + 0.5 };
      }
      player.onScreenDisplay.setTitle(`${C.gold}Retour…`, { subtitle: `${C.gray}le portail se referme derrière toi`, fadeInDuration: 5, stayDuration: 20, fadeOutDuration: 10 });
      player.teleport(dest, { dimension: dim });
      player.addEffect("slow_falling", 100, { showParticles: false });
      player.addEffect("resistance", 100, { amplifier: 4, showParticles: false });
    } else {
      const loc = floorV(player.location);
      player.setDynamicProperty(`pv:retour:${t.dim}`, JSON.stringify({ x: loc.x, y: loc.y, z: loc.z, d: player.dimension.id }));
      const scale = player.dimension.id === "minecraft:nether" ? 8 : 1;
      const tx = loc.x * scale, tz = loc.z * scale;
      const sub = t.dim === DIM_ID ? `${C.yellow}l'ambre se souvient du chemin…` : `${C.green}…ou est-ce toi qui as rapetissé ?`;
      player.onScreenDisplay.setTitle(`${C.gold}${t.name}`, { subtitle: sub, fadeInDuration: 5, stayDuration: 50, fadeOutDuration: 15 });
      player.addEffect("darkness", 60, { showParticles: false });
      await prepareArrival(tx, tz, t.dim);
      const dim = world.getDimension(t.dim);
      let target = portalsList(t.dim).find((p) => Math.abs(p.x - tx) < 32 && Math.abs(p.z - tz) < 32);
      if (target) {
        const b = safe(() => dim.getBlock(target!));
        if (b && b.typeId !== t.portal) target = undefined;
      }
      if (!target) target = buildArrivalPortal(dim, tx, tz, t);
      player.teleport({ x: target.x + 0.5, y: target.y - 1 + 0.1, z: target.z + 2.5 }, { dimension: dim });
      player.addEffect("slow_falling", 160, { showParticles: false });
      player.addEffect("resistance", 160, { amplifier: 4, showParticles: false });
      discover(player, t.codex);
    }
  } finally {
    traveling.delete(id);
    cooldown.set(id, 40);
    needExit.add(id);
    inPortal.delete(id);
  }
}

export function startPortals(): void {
  system.runInterval(() => {
    for (const p of world.getAllPlayers()) {
      const id = p.id;
      const cd = cooldown.get(id) ?? 0;
      if (cd > 0) {
        cooldown.set(id, cd - 5);
        continue;
      }
      const b = safe(() => p.dimension.getBlock(floorV(p.location)));
      const b2 = safe(() => p.dimension.getBlock({ x: Math.floor(p.location.x), y: Math.floor(p.location.y) + 1, z: Math.floor(p.location.z) }));
      const t = byPortal(b?.typeId ?? "") ?? byPortal(b2?.typeId ?? "");
      if (t) {
        if (needExit.has(id)) continue;
        const n = (inPortal.get(id) ?? 0) + 5;
        inPortal.set(id, n);
        if (n === 5) p.playSound("portal.trigger", { volume: 0.5, pitch: 1.3 });
        if (n >= 40) void travel(p, t);
      } else {
        inPortal.delete(id);
        needExit.delete(id);
      }
    }
  }, 5);
  world.afterEvents.playerBreakBlock.subscribe((ev) => {
    if (isFrame(ev.brokenBlockPermutation.type.id)) breakPortalAround(ev.dimension, ev.block.location);
  });
}
