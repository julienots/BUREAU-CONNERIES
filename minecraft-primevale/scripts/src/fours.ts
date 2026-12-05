// Fours à 2, 3 et 4 cases : chaque case cuit un objet différent, toutes en même temps,
// avec une seule case de combustible commune.
// Cases du four à n cases : 0..n-1 = à cuire, n = combustible, n+1..2n = résultats (case i -> résultat n+1+i).
import { Container, Dimension, Entity, EntityComponentTypes, ItemStack, Player, StartupEvent, Vector3, system, world } from "@minecraft/server";
import { C, consumeHeld, give, safe } from "./util.js";
import { discover } from "./codex.js";
import { CUISSON_PV } from "./cuisson.js";

const NOMS: Record<number, string> = { 2: "Four double", 3: "Four triple", 4: "Four quadruple" };
const PERIODE = 10; // ticks entre deux passages

const VANILLA: Record<string, string> = {
  raw_iron: "iron_ingot", raw_gold: "gold_ingot", raw_copper: "copper_ingot",
  iron_ore: "iron_ingot", deepslate_iron_ore: "iron_ingot", gold_ore: "gold_ingot", deepslate_gold_ore: "gold_ingot",
  copper_ore: "copper_ingot", deepslate_copper_ore: "copper_ingot", nether_gold_ore: "gold_ingot",
  coal_ore: "coal", deepslate_coal_ore: "coal", diamond_ore: "diamond", deepslate_diamond_ore: "diamond",
  emerald_ore: "emerald", deepslate_emerald_ore: "emerald", lapis_ore: "lapis_lazuli", deepslate_lapis_ore: "lapis_lazuli",
  redstone_ore: "redstone", deepslate_redstone_ore: "redstone", quartz_ore: "quartz", ancient_debris: "netherite_scrap",
  sand: "glass", red_sand: "glass", cobblestone: "stone", stone: "smooth_stone", cobbled_deepslate: "deepslate",
  clay_ball: "brick", clay: "hardened_clay", netherrack: "netherbrick", cactus: "green_dye", kelp: "dried_kelp",
  sea_pickle: "lime_dye", wet_sponge: "sponge", chorus_fruit: "popped_chorus_fruit", sandstone: "smooth_sandstone",
  red_sandstone: "smooth_red_sandstone", quartz_block: "smooth_quartz", basalt: "smooth_basalt",
  stone_bricks: "cracked_stone_bricks", nether_brick: "cracked_nether_bricks", polished_blackstone_bricks: "cracked_polished_blackstone_bricks",
  beef: "cooked_beef", porkchop: "cooked_porkchop", chicken: "cooked_chicken", mutton: "cooked_mutton", rabbit: "cooked_rabbit",
  cod: "cooked_cod", salmon: "cooked_salmon", potato: "baked_potato",
  oak_log: "charcoal", spruce_log: "charcoal", birch_log: "charcoal", jungle_log: "charcoal", acacia_log: "charcoal",
  dark_oak_log: "charcoal", mangrove_log: "charcoal", cherry_log: "charcoal", pale_oak_log: "charcoal",
};

/** Ce que donne un objet une fois cuit (ou undefined). */
export function resultat(id: string): string | undefined {
  if (CUISSON_PV[id]) return CUISSON_PV[id];
  if (id.startsWith("minecraft:")) {
    const r = VANILLA[id.slice(10)];
    if (r) return `minecraft:${r}`;
  }
  return undefined;
}

/** Nombre d'objets que cuit une unité de combustible de cet objet (le charbon = 8). */
export function combustible(id: string): number {
  const v: Record<string, number> = {
    "minecraft:coal": 8, "minecraft:charcoal": 8, "minecraft:coal_block": 80, "minecraft:blaze_rod": 12,
    "minecraft:lava_bucket": 100, "minecraft:dried_kelp_block": 20, "minecraft:stick": 0.5, "minecraft:bamboo": 0.25,
    "pv:briquette": 20, "pv:charbon_ambre": 64, "pv:graisse_animale": 2, "pv:coeur_magma": 40, "pv:eclat_braise": 16,
  };
  if (v[id] !== undefined) return v[id];
  if (/_(log|wood|stem|hyphae|planks)$/.test(id)) return 1.5;
  return 0;
}

function cont(e: Entity): Container | undefined {
  return safe(() => e.getComponent(EntityComponentTypes.Inventory)?.container);
}

function casesDe(e: Entity): number {
  return Number(e.typeId.slice(-1)) || 2;
}

/** Un passage de cuisson pour un four. Exporté pour les tests. */
export function cuire(e: Entity, c: Container, n: number, pas: number): number {
  const duree = n >= 4 ? 120 : 160; // 6 s pour le quadruple, 8 s sinon
  const pretes: number[] = [];
  for (let i = 0; i < n; i++) {
    const it = c.getItem(i);
    const r = it ? resultat(it.typeId) : undefined;
    if (!it || !r) continue;
    const out = c.getItem(n + 1 + i);
    if (out && (out.typeId !== r || out.amount >= out.maxAmount)) continue;
    pretes.push(i);
  }
  let feu = Number(e.getDynamicProperty("pv:feu") ?? 0);
  let prog = Number(e.getDynamicProperty("pv:prog") ?? 0);
  if (!pretes.length) {
    if (prog) e.setDynamicProperty("pv:prog", 0);
    return 0;
  }
  // recharger le feu si besoin
  while (feu < pretes.length) {
    const f = c.getItem(n);
    const val = f ? combustible(f.typeId) : 0;
    if (!f || !val) break;
    feu += val;
    if (f.typeId === "minecraft:lava_bucket") c.setItem(n, new ItemStack("minecraft:bucket", 1));
    else if (f.amount > 1) {
      f.amount -= 1;
      c.setItem(n, f);
    } else c.setItem(n, undefined);
  }
  if (feu <= 0) {
    e.setDynamicProperty("pv:feu", 0);
    e.setDynamicProperty("pv:prog", 0);
    return 0;
  }
  prog += pas;
  let cuits = 0;
  if (prog >= duree) {
    prog = 0;
    for (const i of pretes) {
      if (feu < 1 && cuits > 0) break;
      const it = c.getItem(i)!;
      const r = resultat(it.typeId)!;
      const out = c.getItem(n + 1 + i);
      if (out) {
        out.amount += 1;
        c.setItem(n + 1 + i, out);
      } else c.setItem(n + 1 + i, new ItemStack(r, 1));
      if (it.amount > 1) {
        it.amount -= 1;
        c.setItem(i, it);
      } else c.setItem(i, undefined);
      feu = Math.max(0, feu - 1);
      cuits++;
    }
  }
  e.setDynamicProperty("pv:feu", feu);
  e.setDynamicProperty("pv:prog", prog);
  return pretes.length;
}

function placer(p: Player, n: number, at: Vector3): void {
  const yaw = p.getRotation().y + 180;
  const ent = safe(() => p.dimension.spawnEntity(`pv:four_${n}`, at));
  if (!ent) return;
  safe(() => ent.setRotation({ x: 0, y: Math.round(yaw / 90) * 90 }));
  ent.nameTag = `${NOMS[n]} §8(1-${n} : à cuire · ${n + 1} : combustible)`;
  consumeHeld(p, 1);
  p.playSound("block.stone.place");
  p.onScreenDisplay.setActionBar(`${C.gold}${NOMS[n]} posé. ${C.gray}Mets jusqu'à ${n} choses à cuire + du combustible dans la case ${n + 1}. Accroupi + toucher : le reprendre.`);
  discover(p, "fours");
}

function reprendre(p: Player, e: Entity): void {
  const c = cont(e);
  const n = casesDe(e);
  if (c) for (let i = 0; i < c.size; i++) {
    const it = c.getItem(i);
    if (it) safe(() => e.dimension.spawnItem(it, e.location));
  }
  c?.clearAll();
  e.remove();
  give(p, `pv:four_${n}`);
  p.playSound("block.stone.break");
}

const FACE: Record<string, Vector3> = {
  Up: { x: 0, y: 1, z: 0 }, Down: { x: 0, y: -1, z: 0 }, North: { x: 0, y: 0, z: -1 },
  South: { x: 0, y: 0, z: 1 }, East: { x: 1, y: 0, z: 0 }, West: { x: -1, y: 0, z: 0 },
};

export function registerFours(ev: StartupEvent): void {
  ev.itemComponentRegistry.registerCustomComponent("pv:four", {
    onUseOn(e, params) {
      const p = e.source;
      if (!(p instanceof Player)) return;
      const n = (params.params as { cases?: number })?.cases ?? 2;
      const f = FACE[e.blockFace] ?? FACE.Up;
      const at = { x: e.block.x + f.x + 0.5, y: e.block.y + f.y, z: e.block.z + f.z + 0.5 };
      system.run(() => placer(p, n, at));
    },
  });
}

export function startFours(): void {
  world.beforeEvents.playerInteractWithEntity.subscribe((ev) => {
    const t = ev.target;
    if (!t.typeId.startsWith("pv:four_") || !ev.player.isSneaking) return;
    ev.cancel = true;
    const p = ev.player;
    system.run(() => {
      if (t.isValid) reprendre(p, t);
    });
  });
  const dims: Dimension[] = [];
  for (const d of ["minecraft:overworld", "minecraft:nether", "minecraft:the_end", "pv:primevale", "pv:geant"]) {
    const dim = safe(() => world.getDimension(d));
    if (dim) dims.push(dim);
  }
  system.runInterval(() => {
    for (const dim of dims) {
      for (const e of safe(() => dim.getEntities({ families: ["pv_four"] })) ?? []) {
        const c = cont(e);
        if (!c) continue;
        const actif = safe(() => cuire(e, c, casesDe(e), PERIODE)) ?? 0;
        if (actif) {
          const l = e.location;
          safe(() => dim.spawnParticle("minecraft:basic_flame_particle", { x: l.x + (Math.random() - 0.5) * 0.6, y: l.y + 0.35, z: l.z + (Math.random() - 0.5) * 0.6 }));
          if (Math.random() < 0.3) safe(() => dim.spawnParticle("minecraft:basic_smoke_particle", { x: l.x, y: l.y + 1.3, z: l.z }));
          if (Math.random() < 0.08) safe(() => dim.playSound("block.furnace.lit", l, { volume: 0.5 }));
        }
      }
    }
  }, PERIODE);
}
