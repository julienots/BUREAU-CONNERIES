// Le ciel de nuit : étoiles filantes, météores qui traversent le ciel (aucun impact, aucun dégât)
// et aurores boréales. Rien ne touche le sol : seules quelques poussières d'étoile tombent doucement.
import { Dimension, ItemStack, Player, system, Vector3, world } from "@minecraft/server";
import { C, safe } from "./util.js";
import { DIM_ID } from "./dimension.js";
import { GEANT_ID } from "./geant.js";

const SKY_DIMS = new Set(["minecraft:overworld", DIM_ID, GEANT_ID]);

function isNight(): boolean {
  const t = world.getTimeOfDay();
  return t > 13000 && t < 23000;
}

function underOpenSky(p: Player): boolean {
  const top = safe(() => p.dimension.getTopmostBlock({ x: p.location.x, z: p.location.z }));
  return !top || top.y <= p.location.y + 2;
}

function particle(dim: Dimension, id: string, v: Vector3): void {
  safe(() => dim.spawnParticle(id, v));
}

/** Étoile filante : une tête blanc-bleu qui file en laissant une traînée, en ~0,5 s. */
function shootingStar(p: Player): void {
  const dim = p.dimension;
  const a = Math.random() * Math.PI * 2;
  const start = { x: p.location.x + Math.cos(a) * 30, y: p.location.y + 55 + Math.random() * 20, z: p.location.z + Math.sin(a) * 30 };
  const dir = Math.random() * Math.PI * 2;
  const len = 25 + Math.random() * 20, steps = 12;
  for (let k = 0; k < steps; k++) {
    system.runTimeout(() => {
      const t = k / steps;
      const head = { x: start.x + Math.cos(dir) * len * t, y: start.y - len * 0.35 * t, z: start.z + Math.sin(dir) * len * t };
      for (let s = 0; s < 3; s++) {
        const back = s / 3 / steps;
        particle(dim, "pv:etoile", { x: head.x - Math.cos(dir) * len * back, y: head.y + len * 0.35 * back, z: head.z - Math.sin(dir) * len * back });
      }
    }, k);
  }
}

/** Météore : grosse boule de feu qui traverse tout le ciel et disparaît derrière l'horizon. Aucun impact. */
function meteorFlyover(p: Player): void {
  const dim = p.dimension;
  const a = Math.random() * Math.PI * 2;
  const from = { x: p.location.x + Math.cos(a) * 56, y: p.location.y + 75, z: p.location.z + Math.sin(a) * 56 };
  const to = { x: p.location.x - Math.cos(a + 0.5) * 56, y: p.location.y + 30, z: p.location.z - Math.sin(a + 0.5) * 56 };
  const steps = 50;
  for (const pl of dim.getPlayers({ location: p.location, maxDistance: 96 })) {
    pl.onScreenDisplay.setActionBar(`${C.gold}✦ Un météore traverse le ciel…`);
  }
  dim.playSound("ambient.weather.lightning.impact", p.location, { volume: 0.25, pitch: 0.4 });
  for (let k = 0; k <= steps; k++) {
    system.runTimeout(() => {
      const t = k / steps;
      const v = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, z: from.z + (to.z - from.z) * t };
      particle(dim, "pv:meteore", v);
      if (k % 2 === 0) particle(dim, "pv:etincelle", v);
      if (k % 10 === 0) dim.playSound("fire.fire", v, { volume: 1.5, pitch: 0.5 });
    }, k);
  }
  // quelques poussières d'étoile tombent doucement près du joueur (aucun dégât, aucun bloc modifié)
  if (Math.random() < 0.4) {
    system.runTimeout(() => {
      const x = p.location.x + (Math.random() - 0.5) * 24, z = p.location.z + (Math.random() - 0.5) * 24;
      const top = safe(() => dim.getTopmostBlock({ x, z }));
      if (!top) return;
      const at = { x, y: top.y + 1.2, z };
      for (let k = 0; k < 8; k++) particle(dim, "pv:etoile", { x: at.x + (Math.random() - 0.5), y: at.y + k * 0.4, z: at.z + (Math.random() - 0.5) });
      safe(() => dim.spawnItem(new ItemStack("pv:fragment_meteore", 1 + Math.floor(Math.random() * 2)), at));
      dim.playSound("random.orb", at, { pitch: 0.6 });
    }, steps + 20);
  }
}

/** Aurore boréale : rideau de voiles colorés au nord, haut dans le ciel. */
function aurora(p: Player): void {
  const dim = p.dimension;
  const base = { x: p.location.x, y: Math.min(300, p.location.y + 60), z: p.location.z - 48 };
  const t = system.currentTick / 20;
  for (let i = -6; i <= 6; i++) {
    const x = base.x + i * 7;
    const z = base.z + Math.sin(i * 0.6 + t * 0.05) * 8;
    particle(dim, "pv:aurore", { x, y: base.y + Math.sin(i * 0.9) * 3, z });
  }
}

/** Une nuit sur deux (selon le jour), le ciel s'illumine d'aurores. */
function auroraNight(): boolean {
  const day = Math.floor(world.getAbsoluteTime() / 24000);
  return ((day * 2654435761) >>> 0) % 100 < 50;
}

export function startCiel(): void {
  system.runInterval(() => {
    if (!isNight()) return;
    const aur = auroraNight();
    for (const p of world.getAllPlayers()) {
      if (!SKY_DIMS.has(p.dimension.id) || !underOpenSky(p)) continue;
      if (Math.random() < 0.3) shootingStar(p);
      if (Math.random() < 0.012) meteorFlyover(p);
      if (aur && system.currentTick % 120 < 20) aurora(p);
    }
  }, 20);
}
