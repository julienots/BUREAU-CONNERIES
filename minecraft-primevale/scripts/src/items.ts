// Objets à comportement : briquet, codex, seaux, fiole, cors de boss, œufs, armes brûlantes.
import {
  BlockPermutation, Direction, EntityComponentTypes, ItemComponentTypes, ItemStack, Player, StartupEvent, system, Vector3, world,
} from "@minecraft/server";
import { tryIgnite } from "./portal.js";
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
      if (e.block.typeId !== "pv:pierre_echo") {
        p.onScreenDisplay.setActionBar(`${C.gray}Le briquet d'ambre ne sert qu'à éveiller la ${C.white}pierre d'écho${C.gray}.`);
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
    onMineBlock(e) {
      const p = e.source;
      if (!(p instanceof Player) || p.isSneaking) return; // accroupi : minage d'un seul bloc
      system.run(() => hammer(p, e.block.location, e.itemStack));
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

export function hammer(p: Player, center: Vector3, tool: ItemStack | undefined): void {
  const dim = p.dimension;
  const rot = p.getRotation();
  let axes: [Vector3, Vector3];
  if (Math.abs(rot.x) > 50) axes = [{ x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }];
  else {
    const yaw = (rot.y * Math.PI) / 180;
    axes = Math.abs(Math.sin(yaw)) > Math.abs(Math.cos(yaw)) ? [{ x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 1 }] : [{ x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }];
  }
  const strong = !!tool && (tool.hasTag("minecraft:netherite_tier") || tool.hasTag("minecraft:diamond_tier"));
  const mode = isCreative(p) ? "replace" : "destroy";
  let n = 0;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    if (a === 0 && b === 0) continue;
    const v = { x: center.x + axes[0].x * a + axes[1].x * b, y: center.y + axes[0].y * a + axes[1].y * b, z: center.z + axes[0].z * a + axes[1].z * b };
    const blk = safe(() => dim.getBlock(v));
    if (!blk || blk.isAir || blk.isLiquid || NEVER.has(blk.typeId)) continue;
    if (HARD.has(blk.typeId) && !strong) continue;
    if (!PICKABLE.some((t) => blk.hasTag(t)) && !/_ore$|deepslate|netherrack|basalt|blackstone|end_stone|terracotta|pv:roche|pv:minerai|pv:fossile/.test(blk.typeId)) continue;
    if (safe(() => p.runCommand(`setblock ${v.x} ${v.y} ${v.z} air ${mode}`))) n++;
  }
  if (n > 0) {
    damageHeld(p, Math.ceil(n / 3));
    processDrops(p, { x: center.x + 0.5, y: center.y + 0.5, z: center.z + 0.5 }, tool, 2.9);
  }
}
