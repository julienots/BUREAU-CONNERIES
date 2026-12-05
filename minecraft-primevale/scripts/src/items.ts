// Objets à comportement : briquet, codex, seaux, fiole, cors de boss, œufs, armes brûlantes.
import {
  BlockPermutation, Direction, EntityComponentTypes, EquipmentSlot, ItemComponentTypes, ItemStack, Player, StartupEvent, system, Vector3, world,
} from "@minecraft/server";
import { isFrame, tryIgnite } from "./portal.js";
import { openCodex, discover } from "./codex.js";
import { C, consumeHeld, isCreative, safe, swapHeld } from "./util.js";
import { DIM_ID } from "./dimension.js";
import { biomeAt } from "./terrain.js";
import { summonBoss } from "./life.js";
import { bucketPickup } from "./blocks.js";
import { processDrops } from "./enchants.js";

const FACE: Record<string, Vector3> = {
  [Direction.Up]: { x: 0, y: 1, z: 0 }, [Direction.Down]: { x: 0, y: -1, z: 0 },
  [Direction.North]: { x: 0, y: 0, z: -1 }, [Direction.South]: { x: 0, y: 0, z: 1 },
  [Direction.East]: { x: 1, y: 0, z: 0 }, [Direction.West]: { x: -1, y: 0, z: 0 },
};

function damageHeld(p: Player, n = 1): void {
  if (isCreative(p)) return;
  const inv = p.getComponent(EntityComponentTypes.Inventory)?.container;
  const it = inv?.getItem(p.selectedSlotIndex);
  if (!inv || !it) return;
  const d = it.getComponent(ItemComponentTypes.Durability);
  if (!d) return;
  if (d.damage + n >= d.maxDurability) {
    inv.setItem(p.selectedSlotIndex, undefined);
    p.playSound("random.break");
  } else {
    d.damage += n;
    inv.setItem(p.selectedSlotIndex, it);
  }
}

export function registerItems(ev: StartupEvent): void {
  const r = ev.itemComponentRegistry;

  r.registerCustomComponent("pv:briquet", {
    onUseOn(e) {
      const p = e.source;
      if (!(p instanceof Player)) return;
      if (!isFrame(e.block.typeId)) {
        p.onScreenDisplay.setActionBar(`${C.gray}Le briquet d'ambre éveille la ${C.white}pierre d'écho${C.gray} ou la ${C.white}brique de lierre${C.gray}.`);
        return;
      }
      if (tryIgnite(p, e.block, FACE[e.blockFace])) damageHeld(p);
    },
  });

  r.registerCustomComponent("pv:codex", {
    onUse(e) {
      const p = e.source;
      system.run(() => openCodex(p));
    },
  });

  r.registerCustomComponent("pv:seau", {
    onUseOn(e, params) {
      const p = e.source;
      if (!(p instanceof Player)) return;
      const liq = (params.params as { liquide?: string })?.liquide === "goudron" ? "pv:goudron" : "pv:seve";
      if (e.block.typeId === "pv:cuve") return; // géré par la cuve
      const f = FACE[e.blockFace];
      const target = safe(() => e.block.dimension.getBlock({ x: e.block.x + f.x, y: e.block.y + f.y, z: e.block.z + f.z }));
      if (!target || !(target.isAir || target.typeId === "minecraft:short_grass")) return;
      target.setPermutation(BlockPermutation.resolve(liq, { "pv:niveau": 0 }));
      p.playSound("bucket.empty_lava", { volume: 0.7 });
      if (!isCreative(p)) swapHeld(p, "minecraft:bucket");
    },
  });

  r.registerCustomComponent("pv:fiole", {
    onConsume(e) {
      const p = e.source;
      p.addEffect("regeneration", 200, { amplifier: 1 });
      p.addEffect("absorption", 1200, { amplifier: 0 });
      if (p instanceof Player) p.onScreenDisplay.setActionBar(`${C.gold}La sève d'ambre te réchauffe le cœur.`);
    },
  });

  r.registerCustomComponent("pv:cor", {
    onUse(e, params) {
      const p = e.source;
      const prm = params.params as { boss?: string; biome?: string };
      const boss = prm?.boss ?? "gorvath";
      const biome = prm?.biome ?? "volcan";
      if (p.dimension.id !== DIM_ID || biomeAt(p.location.x, p.location.z) !== biome) {
        const where = biome === "volcan" ? "dans les Champs volcaniques de Primévale" : "dans la Toundra glaciaire de Primévale";
        p.onScreenDisplay.setActionBar(`${C.red}Le cor reste muet… ${C.gray}Souffle ${where}.`);
        return;
      }
      system.run(() => {
        if (summonBoss(p, boss)) consumeHeld(p, 1);
      });
    },
  });

  r.registerCustomComponent("pv:oeuf", {
    onUseOn(e, params) {
      const p = e.source;
      if (!(p instanceof Player)) return;
      const sp = (params.params as { espece?: string })?.espece ?? "cornebrume";
      const f = FACE[e.blockFace];
      const loc = { x: e.block.x + f.x + 0.5, y: e.block.y + f.y, z: e.block.z + f.z + 0.5 };
      system.run(() => {
        const ent = safe(() => p.dimension.spawnEntity(`pv:${sp}`, loc));
        if (!ent) return;
        safe(() => ent.triggerEvent("pv:eclosion"));
        system.runTimeout(() => {
          if (!ent.isValid) return;
          safe(() => ent.getComponent(EntityComponentTypes.Tameable)?.tame(p));
        }, 2);
        safe(() => p.dimension.spawnParticle("minecraft:villager_happy", { x: loc.x, y: loc.y + 0.5, z: loc.z }));
        p.playSound("block.turtle_egg.crack");
        p.onScreenDisplay.setActionBar(`${C.green}Un bébé est né ! ${C.gray}Il te considère comme sa famille.`);
        discover(p, `pv:${sp}`);
        consumeHeld(p, 1);
      });
    },
  });

  r.registerCustomComponent("pv:marteau", {
    onMineBlock(e, params) {
      const p = e.source;
      if (!(p instanceof Player) || p.isSneaking) return; // accroupi : minage d'un seul bloc
      const prm = params.params as { taille?: number; profondeur?: number };
      system.run(() => hammer(p, e.block.location, e.itemStack, prm?.taille ?? 3, prm?.profondeur ?? 1));
    },
  });

  r.registerCustomComponent("pv:rosee", {
    onConsume(e) {
      e.source.addEffect("regeneration", 160, { amplifier: 1 });
      e.source.addEffect("water_breathing", 2400, { amplifier: 0 });
    },
  });

  r.registerCustomComponent("pv:miel", {
    onConsume(e) {
      e.source.addEffect("regeneration", 200, { amplifier: 1 });
      e.source.addEffect("absorption", 2400, { amplifier: 1 });
      e.source.addEffect("haste", 1200, { amplifier: 0 });
    },
  });

  r.registerCustomComponent("pv:engrais", {
    onUseOn(e) {
      const p = e.source;
      if (!(p instanceof Player)) return;
      const c = e.block;
      system.run(() => {
        const dim = c.dimension;
        let n = 0;
        for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) for (let dy = -1; dy <= 1; dy++) {
          const b = safe(() => dim.getBlock({ x: c.x + dx, y: c.y + dy, z: c.z + dz }));
          if (!b) continue;
          const grown = growMax(b);
          if (grown) n++;
          else if (b.typeId === "minecraft:grass_block" && b.above()?.isAir && Math.random() < 0.25) {
            const flowers = ["minecraft:short_grass", "minecraft:short_grass", "minecraft:dandelion", "minecraft:poppy", "minecraft:cornflower"];
            safe(() => b.above()?.setType(flowers[Math.floor(Math.random() * flowers.length)]));
          } else continue;
          safe(() => dim.spawnParticle("minecraft:crop_growth_emitter", { x: b.x + 0.5, y: b.y + 0.6, z: b.z + 0.5 }));
        }
        p.playSound("item.bone_meal.use");
        p.onScreenDisplay.setActionBar(`${C.green}Engrais géant : ${n} culture${n > 1 ? "s" : ""} mûre${n > 1 ? "s" : ""} d'un coup !`);
        consumeHeld(p, 1);
      });
    },
  });

  r.registerCustomComponent("pv:planeur", {});

  r.registerCustomComponent("pv:boussole", {
    onUse(e) {
      const p = e.source;
      system.run(() => compass(p));
    },
  });

  r.registerCustomComponent("pv:brulant", {
    onHitEntity(e) {
      safe(() => e.hitEntity.setOnFire(4, true));
    },
  });
}

// seau vide sur sève / goudron (le clic vise un bloc sélectionnable)
export function startBucketPickup(): void {
  world.afterEvents.playerInteractWithBlock.subscribe((ev) => {
    if (ev.itemStack?.typeId !== "minecraft:bucket") return;
    system.run(() => {
      if (ev.block.isValid) bucketPickup(ev.player, ev.block);
    });
  });
  world.afterEvents.itemUse.subscribe((ev) => {
    if (ev.itemStack.typeId !== "minecraft:bucket") return;
    const hit = ev.source.getBlockFromViewDirection({ maxDistance: 6, includePassableBlocks: true });
    if (hit) system.run(() => bucketPickup(ev.source, hit.block));
  });
}

// ------------------------------------------------------------------ marteaux : zone 3 x 3
const NEVER = new Set(["minecraft:bedrock", "minecraft:barrier", "minecraft:end_portal_frame", "minecraft:reinforced_deepslate",
  "minecraft:command_block", "minecraft:structure_block", "minecraft:light_block", "pv:socle", "pv:portail", "pv:pierre_echo",
  "minecraft:chest", "minecraft:barrel", "minecraft:spawner", "minecraft:trial_spawner", "minecraft:vault"]);
const HARD = new Set(["minecraft:obsidian", "minecraft:crying_obsidian", "minecraft:ancient_debris", "minecraft:netherite_block",
  "minecraft:respawn_anchor", "pv:minerai_eclipsium", "pv:minerai_eclipsium_primitif", "pv:bloc_eclipsium"]);
const PICKABLE = ["stone", "metal", "rock", "minecraft:is_pickaxe_item_destructible", "diamond_pick_diggable", "iron_pick_diggable", "stone_pick_diggable"];

export function hammer(p: Player, center: Vector3, tool: ItemStack | undefined, size = 3, depth = 1): void {
  const dim = p.dimension;
  const rot = p.getRotation();
  const view = p.getViewDirection();
  let axes: [Vector3, Vector3];
  let fwd: Vector3;
  if (Math.abs(rot.x) > 50) {
    axes = [{ x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }];
    fwd = { x: 0, y: view.y > 0 ? 1 : -1, z: 0 };
  } else {
    const yaw = (rot.y * Math.PI) / 180;
    if (Math.abs(Math.sin(yaw)) > Math.abs(Math.cos(yaw))) {
      axes = [{ x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 1 }];
      fwd = { x: view.x > 0 ? 1 : -1, y: 0, z: 0 };
    } else {
      axes = [{ x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }];
      fwd = { x: 0, y: 0, z: view.z > 0 ? 1 : -1 };
    }
  }
  // 3 et 5 : centré ; 4 : une rangée de plus vers le haut / la droite
  const lo = -Math.floor((size - 1) / 2), hi = Math.ceil((size - 1) / 2);
  const strong = !!tool && (tool.hasTag("minecraft:netherite_tier") || tool.hasTag("minecraft:diamond_tier"));
  const mode = isCreative(p) ? "replace" : "destroy";
  let n = 0;
  for (let d = 0; d < depth; d++) for (let a = lo; a <= hi; a++) for (let b = lo; b <= hi; b++) {
    if (a === 0 && b === 0 && d === 0) continue;
    const v = {
      x: center.x + axes[0].x * a + axes[1].x * b + fwd.x * d,
      y: center.y + axes[0].y * a + axes[1].y * b + fwd.y * d,
      z: center.z + axes[0].z * a + axes[1].z * b + fwd.z * d,
    };
    const blk = safe(() => dim.getBlock(v));
    if (!blk || blk.isAir || blk.isLiquid || NEVER.has(blk.typeId)) continue;
    if (HARD.has(blk.typeId) && !strong) continue;
    if (!PICKABLE.some((t) => blk.hasTag(t)) && !/_ore$|deepslate|netherrack|basalt|blackstone|end_stone|terracotta|pv:roche|pv:minerai|pv:fossile/.test(blk.typeId)) continue;
    if (safe(() => p.runCommand(`setblock ${v.x} ${v.y} ${v.z} air ${mode}`))) n++;
  }
  if (n > 0) {
    damageHeld(p, Math.ceil(n / 3));
    const r = Math.max(2.9, size * 0.8 + depth);
    processDrops(p, { x: center.x + 0.5 + fwd.x * (depth - 1) / 2, y: center.y + 0.5, z: center.z + 0.5 + fwd.z * (depth - 1) / 2 }, tool, r);
  }
}

// cultures : état de croissance -> valeur maximale
const GROW: Record<string, [string, number]> = {
  "minecraft:wheat": ["growth", 7], "minecraft:carrots": ["growth", 7], "minecraft:potatoes": ["growth", 7],
  "minecraft:beetroot": ["growth", 7], "minecraft:melon_stem": ["growth", 7], "minecraft:pumpkin_stem": ["growth", 7],
  "minecraft:sweet_berry_bush": ["growth", 3], "minecraft:nether_wart": ["age", 3], "minecraft:torchflower_crop": ["growth", 7],
};
function growMax(b: import("@minecraft/server").Block): boolean {
  const g = GROW[b.typeId];
  if (!g) return false;
  const cur = Number(b.permutation.getState(g[0] as never) ?? g[1]);
  if (cur >= g[1]) return false;
  return !!safe(() => (b.setPermutation(b.permutation.withState(g[0] as never, g[1] as never)), true));
}

// planeur : tenu en main pendant une chute, il ralentit la descente et pousse vers l'avant
export function startGlider(): void {
  system.runInterval(() => {
    for (const p of world.getAllPlayers()) {
      const it = p.getComponent(EntityComponentTypes.Equippable)?.getEquipment(EquipmentSlot.Mainhand);
      const wings = it?.typeId === "pv:ailes_celestes";
      if ((it?.typeId !== "pv:planeur" && !wings) || p.isOnGround || p.isInWater || p.isFlying) continue;
      const v = p.getVelocity();
      if (v.y > -0.15) continue;
      p.addEffect("slow_falling", 8, { showParticles: false });
      const d = p.getViewDirection();
      const hs = Math.sqrt(v.x * v.x + v.z * v.z);
      const push = wings ? 0.9 : 0.55;
      if (hs < (wings ? 1.5 : 0.9)) safe(() => p.applyKnockback({ x: d.x * push, z: d.z * push }, wings && d.y > 0.35 ? 0.45 : -0.02));
      if (wings && system.currentTick % 6 === 0) safe(() => p.dimension.spawnParticle("pv:etoile", p.location));
      if (system.currentTick % 40 === 0) damageHeld(p, 1);
    }
  }, 2);
}

// ------------------------------------------------------------------ boussole des mondes
function direction(dx: number, dz: number): string {
  const a = (Math.atan2(dz, dx) * 180) / Math.PI;
  const names = ["à l'est", "au sud-est", "au sud", "au sud-ouest", "à l'ouest", "au nord-ouest", "au nord", "au nord-est"];
  return names[Math.round(((a + 360) % 360) / 45) % 8];
}
function compass(p: Player): void {
  const here = p.location, dimId = p.dimension.id;
  const lines: string[] = [];
  const sp = p.getSpawnPoint();
  if (sp && sp.dimension.id === dimId) {
    const dx = sp.x - here.x, dz = sp.z - here.z;
    lines.push(`${C.gold}Lit : ${C.white}${Math.round(Math.hypot(dx, dz))} blocs ${direction(dx, dz)}`);
  }
  for (const [key, name] of [["pv:retour:pv:primevale", "Portail de Primévale"], ["pv:retour:pv:geant", "Portail des Géants"]]) {
    const raw = p.getDynamicProperty(key);
    if (typeof raw !== "string") continue;
    const s = safe(() => JSON.parse(raw) as { x: number; z: number; d: string });
    if (!s || s.d !== dimId) continue;
    const dx = s.x - here.x, dz = s.z - here.z;
    lines.push(`${C.aqua}${name} : ${C.white}${Math.round(Math.hypot(dx, dz))} blocs ${direction(dx, dz)}`);
  }
  if (dimId === "pv:primevale" || dimId === "pv:geant") lines.push(`${C.gray}Le portail de retour est là où tu es arrivé.`);
  p.onScreenDisplay.setActionBar(lines.length ? lines.join(`${C.dark} · `) : `${C.gray}Aucun repère connu dans ce monde.`);
  p.playSound("random.orb", { pitch: 1.6, volume: 0.5 });
}

// ------------------------------------------------------------------ bottes de braise : marcher sur la lave
const cooled = new Map<string, { dim: string; x: number; y: number; z: number; t: number }>();
export function startEmberBoots(): void {
  system.runInterval(() => {
    const now = system.currentTick;
    for (const p of world.getAllPlayers()) {
      const boots = p.getComponent(EntityComponentTypes.Equippable)?.getEquipment(EquipmentSlot.Feet);
      if (boots?.typeId !== "pv:bottes_braise") continue;
      if (!p.getEffect("fire_resistance") || (p.getEffect("fire_resistance")?.duration ?? 0) < 40) p.addEffect("fire_resistance", 100, { showParticles: false });
      const by = Math.floor(p.location.y - 0.5);
      for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
        if (dx * dx + dz * dz > 5) continue;
        const v = { x: Math.floor(p.location.x) + dx, y: by, z: Math.floor(p.location.z) + dz };
        const b = safe(() => p.dimension.getBlock(v));
        if (b?.typeId === "minecraft:lava" && Number(b.permutation.getState("liquid_depth" as never) ?? 0) === 0) {
          safe(() => b.setType("minecraft:basalt"));
          cooled.set(`${p.dimension.id}|${v.x},${v.y},${v.z}`, { dim: p.dimension.id, ...v, t: now });
        }
      }
    }
    for (const [k, c] of cooled) {
      if (now - c.t < 160) continue;
      const dim = safe(() => world.getDimension(c.dim));
      const b = safe(() => dim?.getBlock(c));
      const near = world.getAllPlayers().some((p) => p.dimension.id === c.dim && (p.location.x - c.x) ** 2 + (p.location.z - c.z) ** 2 < 9 && Math.abs(p.location.y - c.y) < 3);
      if (near) { c.t = now; continue; }
      if (b?.typeId === "minecraft:basalt") safe(() => b.setType("minecraft:lava"));
      cooled.delete(k);
    }
  }, 4);
}
