// Objets de survie (bandage, gourde, bombe de mineur) et nouvelles ressources sur les mobs normaux.
import { EntityComponentTypes, ItemStack, Player, StartupEvent, system, world } from "@minecraft/server";
import { C, consumeHeld, safe, swapHeld } from "./util.js";
import { discover } from "./codex.js";

/** Butins en plus sur les mobs du jeu de base (tués par un joueur) : [objet, chance, min, max]. */
export const BUTINS: Record<string, [string, number, number, number][]> = {
  "minecraft:cow": [["pv:graisse_animale", 0.7, 1, 2]],
  "minecraft:mooshroom": [["pv:graisse_animale", 0.7, 1, 2]],
  "minecraft:pig": [["pv:graisse_animale", 0.8, 1, 3]],
  "minecraft:sheep": [["pv:graisse_animale", 0.5, 1, 1]],
  "minecraft:hoglin": [["pv:graisse_animale", 0.9, 2, 3]],
  "minecraft:zombie": [["pv:tissu", 0.5, 1, 2]],
  "minecraft:husk": [["pv:tissu", 0.5, 1, 2]],
  "minecraft:drowned": [["pv:tissu", 0.4, 1, 1]],
  "minecraft:zombie_villager": [["pv:tissu", 0.6, 1, 2]],
  "minecraft:skeleton": [["pv:os_poli", 0.5, 1, 1]],
  "minecraft:stray": [["pv:os_poli", 0.5, 1, 1]],
  "minecraft:wither_skeleton": [["pv:os_poli", 0.7, 1, 2]],
  "minecraft:spider": [["pv:soie", 0.6, 1, 2]],
  "minecraft:cave_spider": [["pv:soie", 0.5, 1, 1]],
  "minecraft:creeper": [["pv:glande_explosive", 0.35, 1, 1]],
  "minecraft:enderman": [["pv:neantite", 0.15, 1, 1]],
  "minecraft:witch": [["pv:rune_vierge", 0.15, 1, 1]],
  "minecraft:blaze": [["pv:eclat_braise", 0.25, 1, 1]],
  "minecraft:magma_cube": [["pv:eclat_braise", 0.15, 1, 1]],
};

const bombes = new Map<string, string>(); // id du projectile -> id du lanceur

function lancerBombe(p: Player): void {
  const v = p.getViewDirection();
  const h = p.getHeadLocation();
  const b = safe(() => p.dimension.spawnEntity("minecraft:snowball", { x: h.x + v.x, y: h.y + v.y, z: h.z + v.z }));
  if (!b) return;
  const pr = safe(() => b.getComponent(EntityComponentTypes.Projectile));
  if (pr) {
    pr.owner = p;
    pr.shoot({ x: v.x * 1.3, y: v.y * 1.3 + 0.1, z: v.z * 1.3 });
  } else safe(() => b.applyImpulse({ x: v.x * 1.3, y: v.y * 1.3 + 0.1, z: v.z * 1.3 }));
  bombes.set(b.id, p.id);
  p.playSound("random.fuse");
  consumeHeld(p, 1);
  discover(p, "survie");
}

function exploser(id: string, dimId: string, l: { x: number; y: number; z: number }): void {
  if (!bombes.has(id)) return;
  bombes.delete(id);
  system.run(() => {
    const d = safe(() => world.getDimension(dimId));
    safe(() => d?.createExplosion(l, 2.6, { breaksBlocks: true, causesFire: false, allowUnderwater: true }));
  });
}

export function registerSurvie(ev: StartupEvent): void {
  const r = ev.itemComponentRegistry;
  r.registerCustomComponent("pv:soin", {
    onConsume(e) {
      const s = e.source;
      for (const ef of ["poison", "wither", "fatal_poison"]) safe(() => s.removeEffect(ef));
      s.addEffect("regeneration", 160, { amplifier: 1 });
      safe(() => s.addEffect("absorption", 600, { amplifier: 0 }));
      if (s instanceof Player) {
        s.onScreenDisplay.setActionBar(`${C.green}Blessures pansées.`);
        discover(s, "survie");
      }
    },
  });
  r.registerCustomComponent("pv:boire", {
    onConsume(e) {
      const s = e.source;
      for (const ef of ["slowness", "hunger", "nausea", "mining_fatigue"]) safe(() => s.removeEffect(ef));
      s.addEffect("regeneration", 100, { amplifier: 0 });
      if (s instanceof Player) s.onScreenDisplay.setActionBar(`${C.aqua}Eau fraîche ! ${C.gray}Fatigue et faim dissipées.`);
    },
  });
  r.registerCustomComponent("pv:remplir", {
    onUse(e) {
      const p = e.source;
      system.run(() => {
        const hit = safe(() => p.getBlockFromViewDirection({ maxDistance: 6, includeLiquidBlocks: true }));
        const t = hit?.block.typeId ?? "";
        if (t === "minecraft:water" || t === "minecraft:flowing_water" || safe(() => hit?.block.isWaterlogged)) {
          swapHeld(p, "pv:gourde");
          p.playSound("bucket.fill_water");
          p.onScreenDisplay.setActionBar(`${C.aqua}Gourde remplie.`);
          discover(p, "survie");
        } else p.onScreenDisplay.setActionBar(`${C.gray}Vise de l'eau pour remplir la gourde.`);
      });
    },
  });
  r.registerCustomComponent("pv:bombe", {
    onUse(e) {
      const p = e.source;
      system.run(() => lancerBombe(p));
    },
  });
}

export function startSurvie(): void {
  world.afterEvents.projectileHitBlock.subscribe((ev) => {
    const pr = ev.projectile;
    const id = safe(() => pr.id);
    if (id) exploser(id, ev.dimension.id, ev.location);
  });
  world.afterEvents.projectileHitEntity.subscribe((ev) => {
    const id = safe(() => ev.projectile.id);
    if (id) exploser(id, ev.dimension.id, ev.location);
  });
  world.afterEvents.entityDie.subscribe((ev) => {
    const tueur = ev.damageSource.damagingEntity;
    if (!(tueur instanceof Player)) return;
    const mort = ev.deadEntity;
    const liste = BUTINS[safe(() => mort.typeId) ?? ""];
    if (!liste) return;
    const loc = safe(() => mort.location);
    const dim = safe(() => mort.dimension);
    if (!loc || !dim) return;
    for (const [id, chance, min, max] of liste) {
      if (Math.random() > chance) continue;
      const n = min + Math.floor(Math.random() * (max - min + 1));
      safe(() => dim.spawnItem(new ItemStack(id, n), loc));
    }
  });
}
