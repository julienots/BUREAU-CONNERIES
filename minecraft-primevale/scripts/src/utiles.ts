// Blocs utiles : broyeur, établi de réparation, ascenseur, puits sans fond, poubelle,
// marmite, arroseur de croissance, trampoline de mousse, pavé de route.
import { Block, Container, ItemStack, Player, StartupEvent, system, world } from "@minecraft/server";
import { C, consumeHeld, held, inventory, isCreative, safe, swapHeld } from "./util.js";
import { discover } from "./codex.js";
import { BROYAGE_PV, REPARATION_PV } from "./cuisson.js";

// ------------------------------------------------------------------ broyeur
/** Ce que donne le broyeur pour un objet : [résultat, quantité]. */
export function broyage(id: string): [string, number] | undefined {
  if (BROYAGE_PV[id]) return [BROYAGE_PV[id], 3];
  const v: Record<string, [string, number]> = {
    raw_iron: ["iron_nugget", 13], raw_gold: ["gold_nugget", 13],
    iron_ore: ["raw_iron", 3], deepslate_iron_ore: ["raw_iron", 3], gold_ore: ["raw_gold", 3], deepslate_gold_ore: ["raw_gold", 3],
    copper_ore: ["raw_copper", 8], deepslate_copper_ore: ["raw_copper", 8], coal_ore: ["coal", 3], deepslate_coal_ore: ["coal", 3],
    diamond_ore: ["diamond", 2], deepslate_diamond_ore: ["diamond", 2], emerald_ore: ["emerald", 2], deepslate_emerald_ore: ["emerald", 2],
    lapis_ore: ["lapis_lazuli", 9], deepslate_lapis_ore: ["lapis_lazuli", 9], redstone_ore: ["redstone", 6], deepslate_redstone_ore: ["redstone", 6],
    quartz_ore: ["quartz", 3], nether_gold_ore: ["gold_nugget", 9],
    stone: ["cobblestone", 1], cobblestone: ["gravel", 1], gravel: ["sand", 1], sandstone: ["sand", 4], red_sandstone: ["red_sand", 4],
    bone: ["bone_meal", 5], blaze_rod: ["blaze_powder", 4], glowstone: ["glowstone_dust", 4], sugar_cane: ["sugar", 2],
    flint: ["gunpowder", 1], clay: ["clay_ball", 4], bricks: ["brick", 4], wheat: ["bread", 0], ender_pearl: ["ender_eye", 0],
  };
  if (id.startsWith("minecraft:")) {
    const k = id.slice(10);
    if (k.endsWith("_wool")) return ["minecraft:string", 4];
    const r = v[k];
    if (r && r[1] > 0) return [`minecraft:${r[0]}`, r[1]];
  }
  return undefined;
}

function broyer(p: Player, b: Block): void {
  const it = held(p);
  const r = it ? broyage(it.typeId) : undefined;
  if (!it || !r) {
    p.onScreenDisplay.setActionBar(`${C.gray}Broyeur : minerais (x2-x3), fer et or bruts (en pépites, +44 %), pierre, os, laine, bâton de blaze…`);
    return;
  }
  const n = p.isSneaking ? it.amount : 1; // accroupi : toute la pile
  consumeHeld(p, n);
  let reste = r[1] * n;
  while (reste > 0) {
    const k = Math.min(64, reste);
    safe(() => b.dimension.spawnItem(new ItemStack(r[0], k), { x: b.x + 0.5, y: b.y + 1.1, z: b.z + 0.5 }));
    reste -= k;
  }
  safe(() => b.dimension.spawnParticle("minecraft:basic_smoke_particle", { x: b.x + 0.5, y: b.y + 1.1, z: b.z + 0.5 }));
  p.playSound("block.grindstone.use");
  discover(p, "blocs_utiles");
}

// ------------------------------------------------------------------ établi de réparation
const VANILLA_REP: [RegExp, string][] = [
  [/^minecraft:wooden_|^minecraft:shield$/, "#minecraft:planks"], [/^minecraft:stone_/, "minecraft:cobblestone"],
  [/^minecraft:(iron|chainmail)_|^minecraft:(shears|flint_and_steel)$/, "minecraft:iron_ingot"], [/^minecraft:golden_/, "minecraft:gold_ingot"],
  [/^minecraft:diamond_/, "minecraft:diamond"], [/^minecraft:netherite_/, "minecraft:netherite_ingot"], [/^minecraft:leather_/, "minecraft:leather"],
  [/^minecraft:(bow|crossbow|fishing_rod)$/, "minecraft:string"], [/^minecraft:elytra$/, "minecraft:phantom_membrane"],
  [/^minecraft:turtle_helmet$/, "minecraft:turtle_scute"], [/^minecraft:mace$/, "minecraft:breeze_rod"], [/^minecraft:trident$/, "minecraft:prismarine_shard"],
];

export function materiauReparation(id: string): string | undefined {
  if (REPARATION_PV[id]) return REPARATION_PV[id];
  for (const [re, m] of VANILLA_REP) if (re.test(id)) return m;
  return undefined;
}

function correspond(id: string, mat: string): boolean {
  return mat === "#minecraft:planks" ? id.endsWith("_planks") : id === mat;
}

function compter(inv: Container, mat: string): number {
  let n = 0;
  for (let i = 0; i < inv.size; i++) {
    const it = inv.getItem(i);
    if (it && correspond(it.typeId, mat)) n += it.amount;
  }
  return n;
}

function retirer(inv: Container, mat: string, n: number): void {
  for (let i = 0; i < inv.size && n > 0; i++) {
    const it = inv.getItem(i);
    if (!it || !correspond(it.typeId, mat)) continue;
    const t = Math.min(n, it.amount);
    n -= t;
    if (it.amount > t) {
      it.amount -= t;
      inv.setItem(i, it);
    } else inv.setItem(i, undefined);
  }
}

function reparer(p: Player): void {
  const inv = inventory(p);
  const it = held(p);
  const dur = it ? safe(() => it.getComponent("minecraft:durability")) : undefined;
  if (!inv || !it || !dur) {
    p.onScreenDisplay.setActionBar(`${C.gray}Tiens un outil ou une armure abîmé(e) et touche l'établi. ${C.dark}(garde les enchantements, sans XP)`);
    return;
  }
  if (dur.damage <= 0) {
    p.onScreenDisplay.setActionBar(`${C.green}Cet objet est déjà comme neuf.`);
    return;
  }
  const mat = materiauReparation(it.typeId);
  if (!mat) {
    p.onScreenDisplay.setActionBar(`${C.red}Cet objet ne se répare pas ici.`);
    return;
  }
  const parUnite = Math.ceil(dur.maxDurability / 4);
  const besoin = Math.ceil(dur.damage / parUnite);
  const dispo = isCreative(p) ? besoin : Math.min(besoin, compter(inv, mat));
  const nomMat = mat === "#minecraft:planks" ? "planches" : mat.replace(/^\w+:/, "").replace(/_/g, " ");
  if (dispo <= 0) {
    p.onScreenDisplay.setActionBar(`${C.red}Il te faut du matériau : ${C.white}${nomMat}${C.red}.`);
    return;
  }
  if (!isCreative(p)) retirer(inv, mat, dispo);
  dur.damage = Math.max(0, dur.damage - dispo * parUnite);
  inv.setItem(p.selectedSlotIndex, it);
  p.playSound("random.anvil_use", { pitch: 1.2 });
  const pc = Math.round((1 - dur.damage / dur.maxDurability) * 100);
  p.onScreenDisplay.setActionBar(`${C.green}Réparé à ${pc} %${C.gray} (${dispo} ${nomMat} utilisé${dispo > 1 ? "s" : ""}).`);
  discover(p, "blocs_utiles");
}

// ------------------------------------------------------------------ puits, poubelle
function puits(p: Player): void {
  const id = held(p)?.typeId;
  const r: Record<string, string> = { "minecraft:bucket": "minecraft:water_bucket", "minecraft:glass_bottle": "minecraft:potion", "pv:gourde_vide": "pv:gourde" };
  if (!id || !r[id]) {
    p.onScreenDisplay.setActionBar(`${C.aqua}Puits sans fond : ${C.gray}seau, fiole ou gourde vide pour puiser de l'eau, à l'infini.`);
    return;
  }
  swapHeld(p, r[id]);
  p.playSound("bucket.fill_water");
  discover(p, "blocs_utiles");
}

const jeter = new Map<string, number>();
function poubelle(p: Player, b: Block): void {
  const inv = inventory(p);
  const it = held(p);
  if (!inv || !it) {
    p.onScreenDisplay.setActionBar(`${C.gray}Poubelle : touche-la deux fois avec un objet en main pour le détruire.`);
    return;
  }
  const t = jeter.get(p.id) ?? -999;
  if (system.currentTick - t > 60) {
    jeter.set(p.id, system.currentTick);
    p.onScreenDisplay.setActionBar(`${C.yellow}Touche encore pour détruire ${C.white}${it.amount} objet(s)${C.yellow}.`);
    return;
  }
  jeter.delete(p.id);
  inv.setItem(p.selectedSlotIndex, undefined);
  safe(() => b.dimension.spawnParticle("minecraft:lava_particle", { x: b.x + 0.5, y: b.y + 1, z: b.z + 0.5 }));
  p.playSound("random.fizz");
  p.onScreenDisplay.setActionBar(`${C.gray}Objet détruit.`);
}

// ------------------------------------------------------------------ marmite
export const MARMITE_MAX = 4;
const CHAUD = ["minecraft:campfire", "minecraft:soul_campfire", "minecraft:fire", "minecraft:soul_fire", "minecraft:lava", "minecraft:magma", "minecraft:magma_block", "pv:cristal_braise"];
const cle = (b: Block) => `pv:marmite:${b.dimension.id}:${b.x},${b.y},${b.z}`;

function marmite(p: Player, b: Block): void {
  const it = held(p);
  const n = Number(world.getDynamicProperty(cle(b)) ?? 0);
  const sous = safe(() => b.below()?.typeId) ?? "";
  if (!CHAUD.includes(sous)) {
    p.onScreenDisplay.setActionBar(`${C.red}La marmite doit chauffer : ${C.gray}feu de camp, feu, lave ou magma juste dessous.`);
    return;
  }
  if (it?.typeId === "minecraft:bowl") {
    if (n < MARMITE_MAX) {
      p.onScreenDisplay.setActionBar(`${C.gray}Pas encore prêt : ${n}/${MARMITE_MAX} ingrédients.`);
      return;
    }
    world.setDynamicProperty(cle(b), 0);
    swapHeld(p, "pv:ragout");
    p.playSound("random.burp");
    p.onScreenDisplay.setActionBar(`${C.gold}Ragoût du chasseur servi !`);
    discover(p, "blocs_utiles");
    return;
  }
  const food = it && it.typeId !== "pv:ragout" ? safe(() => it.getComponent("minecraft:food")) : undefined;
  if (!it || !food) {
    p.onScreenDisplay.setActionBar(`${C.gold}Marmite ${C.white}${n}/${MARMITE_MAX}${C.gray} : ajoute 4 aliments, puis un bol pour servir.`);
    return;
  }
  if (n >= MARMITE_MAX) {
    p.onScreenDisplay.setActionBar(`${C.yellow}C'est prêt ! ${C.gray}Prends un bol.`);
    return;
  }
  consumeHeld(p, 1);
  world.setDynamicProperty(cle(b), n + 1);
  p.playSound("bucket.empty_water", { pitch: 1.4 });
  safe(() => b.dimension.spawnParticle("minecraft:water_splash_particle_manual", { x: b.x + 0.5, y: b.y + 1.1, z: b.z + 0.5 }));
  p.onScreenDisplay.setActionBar(`${C.gold}Marmite ${C.white}${n + 1}/${MARMITE_MAX}${n + 1 >= MARMITE_MAX ? `${C.green} — prête, prends un bol !` : ""}`);
}

// ------------------------------------------------------------------ arroseur de croissance
const ETATS_POUSSE = ["growth", "age"];
/** Fait pousser les cultures autour (9 x 9, sur 3 hauteurs) : chaque plante a 1 chance sur 4 de grandir d'un cran. */
export function arroser(b: Block): number {
  let n = 0;
  for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) for (let dy = -1; dy <= 1; dy++) {
    if (Math.random() > 0.25) continue;
    const c = safe(() => b.dimension.getBlock({ x: b.x + dx, y: b.y + dy, z: b.z + dz }));
    if (!c || c.isAir) continue;
    const perm = c.permutation;
    for (const s of ETATS_POUSSE) {
      const v = safe(() => perm.getState(s as never)) as number | undefined;
      if (typeof v !== "number") continue;
      try {
        c.setPermutation(perm.withState(s as never, (v + 1) as never));
        n++;
        if (Math.random() < 0.3) safe(() => b.dimension.spawnParticle("minecraft:crop_growth_emitter", { x: c.x + 0.5, y: c.y + 0.5, z: c.z + 0.5 }));
      } catch {
        // déjà au stade maximal
      }
      break;
    }
  }
  safe(() => b.dimension.spawnParticle("minecraft:water_splash_particle_manual", { x: b.x + 0.5, y: b.y + 1.2, z: b.z + 0.5 }));
  return n;
}

// ------------------------------------------------------------------ enregistrement
export function registerUtiles(ev: StartupEvent): void {
  const r = ev.blockComponentRegistry;
  const sur = (f: (p: Player, b: Block) => void) => ({
    onPlayerInteract(e: { player?: Player; block: Block }) {
      const p = e.player;
      if (p) system.run(() => f(p, e.block));
    },
  });
  r.registerCustomComponent("pv:broyeur", sur(broyer));
  r.registerCustomComponent("pv:reparation", sur((p) => reparer(p)));
  r.registerCustomComponent("pv:puits", sur((p) => puits(p)));
  r.registerCustomComponent("pv:poubelle", sur(poubelle));
  r.registerCustomComponent("pv:marmite", {
    ...sur(marmite),
    onTick(e) {
      const b = e.block;
      if (Number(world.getDynamicProperty(cle(b)) ?? 0) > 0) safe(() => b.dimension.spawnParticle("minecraft:basic_smoke_particle", { x: b.x + 0.5, y: b.y + 1.1, z: b.z + 0.5 }));
    },
  });
  r.registerCustomComponent("pv:arroseur", { onTick: (e) => void arroser(e.block) });
  ev.itemComponentRegistry.registerCustomComponent("pv:ragout", {
    onConsume(e) {
      e.source.addEffect("regeneration", 200, { amplifier: 0 });
      safe(() => e.source.addEffect("health_boost", 2400, { amplifier: 1 }));
      safe(() => e.source.addEffect("saturation", 20, { amplifier: 0 }));
    },
  });
}

export function startUtiles(): void {
  const attente = new Map<string, number>();
  system.runInterval(() => {
    for (const p of world.getAllPlayers()) {
      const l = p.location;
      const sous = safe(() => p.dimension.getBlock({ x: Math.floor(l.x), y: Math.floor(l.y - 0.3), z: Math.floor(l.z) }));
      const t = sous?.typeId;
      if (!sous || !t) continue;
      if (t === "pv:route") {
        if (system.currentTick % 10 === 0) p.addEffect("speed", 30, { amplifier: 1, showParticles: false });
      } else if (t === "pv:trampoline") {
        if (!p.isSneaking && p.isOnGround) {
          const v = p.getVelocity();
          safe(() => p.applyKnockback({ x: v.x * 2, z: v.z * 2 }, 1.25));
          p.playSound("mob.slime.big", { pitch: 1.4, volume: 0.6 });
        }
      } else if (t === "pv:ascenseur") {
        if ((attente.get(p.id) ?? 0) > system.currentTick) continue;
        const dir = p.isJumping ? 1 : p.isSneaking ? -1 : 0;
        if (!dir) continue;
        for (let d = 2; d <= 48; d++) {
          const y = sous.y + d * dir;
          const c = safe(() => p.dimension.getBlock({ x: sous.x, y, z: sous.z }));
          if (!c) break;
          if (c.typeId !== "pv:ascenseur") continue;
          const a1 = safe(() => c.above()?.isAir), a2 = safe(() => c.above(2)?.isAir);
          if (!a1 || !a2) continue;
          p.teleport({ x: sous.x + 0.5, y: y + 1, z: sous.z + 0.5 });
          p.playSound("mob.endermen.portal", { pitch: 1.6, volume: 0.5 });
          attente.set(p.id, system.currentTick + 8);
          discover(p, "blocs_utiles");
          break;
        }
      }
    }
  }, 2);
  // pas de dégâts de chute sur un trampoline
  world.beforeEvents.entityHurt.subscribe((ev) => {
    if (ev.damageSource.cause !== "fall") return;
    const e = ev.hurtEntity;
    const l = e.location;
    const t = safe(() => e.dimension.getBlock({ x: Math.floor(l.x), y: Math.floor(l.y - 0.3), z: Math.floor(l.z) })?.typeId);
    if (t === "pv:trampoline") ev.cancel = true;
  });
  // marmite cassée : son contenu est perdu, on oublie son compteur
  world.afterEvents.playerBreakBlock.subscribe((ev) => {
    if (ev.brokenBlockPermutation.type.id !== "pv:marmite") return;
    const b = ev.block;
    world.setDynamicProperty(`pv:marmite:${b.dimension.id}:${b.x},${b.y},${b.z}`, undefined);
  });
}

