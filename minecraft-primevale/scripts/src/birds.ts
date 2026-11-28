// Vols d'oiseaux : groupes de 5 à 9 en formation en V, haut dans le ciel.
// Pas d'IA de vol : le script fait avancer chaque groupe (léger, prévisible).
import { Dimension, Entity, Player, system, Vector3, world } from "@minecraft/server";
import { DIM_ID } from "./dimension.js";
import { safe } from "./util.js";

interface Flock {
  birds: Entity[];
  offs: Vector3[];
  c: Vector3;
  h: number; // cap en radians
  turn: number;
  dim: Dimension;
  born: number;
}

const flocks: Flock[] = [];
const MAX_PER_PLAYER = 2;
const SPEED = 0.85; // blocs par mise à jour (toutes les 2 ticks)

function pickType(p: Player, at: Vector3): string {
  if (p.dimension.id === DIM_ID) return "pv:hirondelle";
  const top = safe(() => p.dimension.getTopmostBlock({ x: at.x, z: at.z }));
  if (top?.typeId === "minecraft:water") return "pv:mouette";
  const t = world.getTimeOfDay();
  const night = t > 12500 && t < 23500;
  return Math.random() < (night ? 0.7 : 0.25) ? "pv:corbeau" : "pv:hirondelle";
}

function spawnFlock(p: Player): void {
  const dim = p.dimension;
  const a = Math.random() * Math.PI * 2;
  const start = { x: p.location.x + Math.cos(a) * 48, z: p.location.z + Math.sin(a) * 48 };
  if (!safe(() => dim.isChunkLoaded({ x: start.x, y: 64, z: start.z }))) return;
  const top = safe(() => dim.getTopmostBlock({ x: start.x, z: start.z }))?.y ?? p.location.y;
  const y = Math.min(300, Math.max(top, p.location.y) + 24 + Math.random() * 14);
  // cap : vers le joueur, avec un écart pour passer au-dessus de lui
  const h = Math.atan2(p.location.z - start.z, p.location.x - start.x) + (Math.random() - 0.5) * 0.6;
  const type = pickType(p, { x: start.x, y, z: start.z });
  const n = 5 + Math.floor(Math.random() * 5);
  const f: Flock = { birds: [], offs: [], c: { x: start.x, y, z: start.z }, h, turn: 0, dim, born: system.currentTick };
  for (let k = 0; k < n; k++) {
    const row = Math.ceil(k / 2);
    const side = k === 0 ? 0 : k % 2 ? 1 : -1;
    const off = { x: -row * 1.7, y: (Math.random() - 0.5) * 0.8, z: side * row * 1.4 };
    const pos = place(f, off, 0);
    const b = safe(() => dim.spawnEntity(type, pos));
    if (b) {
      f.birds.push(b);
      f.offs.push(off);
    }
  }
  if (f.birds.length) flocks.push(f);
}

/** Position d'un oiseau : décalage (arrière, haut, côté) tourné selon le cap. */
function place(f: Flock, o: Vector3, t: number): Vector3 {
  const cx = Math.cos(f.h), cz = Math.sin(f.h);
  return {
    x: f.c.x + o.x * cx - o.z * cz,
    y: f.c.y + o.y + Math.sin(t * 0.15 + o.z) * 0.25,
    z: f.c.z + o.x * cz + o.z * cx,
  };
}

function step(): void {
  const t = system.currentTick;
  const players = world.getAllPlayers();
  for (let i = flocks.length - 1; i >= 0; i--) {
    const f = flocks[i];
    if (Math.random() < 0.02) f.turn = (Math.random() - 0.5) * 0.02;
    f.h += f.turn;
    f.c = { x: f.c.x + Math.cos(f.h) * SPEED, y: f.c.y + Math.sin(t * 0.01) * 0.02, z: f.c.z + Math.sin(f.h) * SPEED };
    const near = players.some((p) => p.dimension.id === f.dim.id && (p.location.x - f.c.x) ** 2 + (p.location.z - f.c.z) ** 2 < 120 * 120);
    if (!near || t - f.born > 2400 || f.birds.every((b) => !b.isValid)) {
      for (const b of f.birds) if (b.isValid) safe(() => b.remove());
      flocks.splice(i, 1);
      continue;
    }
    const yaw = (Math.atan2(-Math.cos(f.h), Math.sin(f.h)) * 180) / Math.PI;
    for (let k = 0; k < f.birds.length; k++) {
      const b = f.birds[k];
      if (!b.isValid) continue;
      const pos = place(f, f.offs[k], t);
      if (!safe(() => f.dim.isChunkLoaded(pos))) {
        safe(() => b.remove());
        continue;
      }
      safe(() => b.teleport(pos, { rotation: { x: 0, y: yaw } }));
    }
  }
}

export function startBirds(): void {
  // oiseaux orphelins (monde rechargé) : on les retire, de nouveaux vols arriveront
  for (const d of ["minecraft:overworld", DIM_ID]) {
    const dim = safe(() => world.getDimension(d));
    for (const e of (dim ? safe(() => dim.getEntities({ families: ["oiseau"] })) : undefined) ?? []) safe(() => e.remove());
  }
  system.runInterval(step, 2);
  system.runInterval(() => {
    for (const p of world.getAllPlayers()) {
      const d = p.dimension.id;
      if (d !== "minecraft:overworld" && d !== DIM_ID) continue;
      const mine = flocks.filter((f) => f.dim.id === d && (p.location.x - f.c.x) ** 2 + (p.location.z - f.c.z) ** 2 < 100 * 100).length;
      if (mine < MAX_PER_PLAYER && Math.random() < 0.35) spawnFlock(p);
    }
  }, 100);
}
