// Enchantements runiques : appliqués à l'enclume runique, stockés dans la description (lore)
// de l'objet, donc visibles au survol. Fonctionnent aussi sur les objets vanilla.
import {
  Block, EntityComponentTypes, EntityDamageCause, EquipmentSlot, ItemStack, Player, system, Vector3, world,
} from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { C, inventory, isCreative, safe, takeFromInventory } from "./util.js";
import { discover } from "./codex.js";

type Cible = "arme" | "outil" | "casque" | "plastron" | "bottes";
interface Rune { nom: string; max: number; cible: Cible; desc: string; special?: boolean; tag?: string }

export const RUNES: Record<string, Rune> = {
  vampirisme: { nom: "Vampirisme", max: 3, cible: "arme", desc: "Chaque coup peut te rendre de la vie." },
  foudre: { nom: "Foudre", max: 2, cible: "arme", desc: "Chance d'appeler la foudre sur la cible." },
  givre: { nom: "Givre", max: 2, cible: "arme", desc: "Ralentit la cible." },
  fonte: { nom: "Fonte", max: 1, cible: "outil", desc: "Fond directement minerais, sable et bûches." },
  magnetisme: { nom: "Magnétisme", max: 1, cible: "outil", desc: "Les objets minés viennent à toi." },
  prospecteur: { nom: "Prospecteur", max: 3, cible: "outil", desc: "Chance de minerai en plus." },
  vigueur: { nom: "Vigueur", max: 2, cible: "plastron", desc: "Cœurs supplémentaires." },
  plume: { nom: "Plume", max: 1, cible: "bottes", desc: "Aucun dégât de chute." },
  vision: { nom: "Vision", max: 1, cible: "casque", desc: "Vision nocturne permanente." },
  // enchantements spéciaux : uniquement à l'Autel des Arcanes
  abattage: { nom: "Abattage", max: 1, cible: "outil", tag: "minecraft:is_axe", special: true, desc: "Abat l'arbre entier d'un coup." },
  filon: { nom: "Filon", max: 1, cible: "outil", tag: "minecraft:is_pickaxe", special: true, desc: "Mine tout le filon de minerai." },
  replantation: { nom: "Replantation", max: 1, cible: "outil", tag: "minecraft:is_hoe", special: true, desc: "Replante les cultures récoltées." },
  celerite: { nom: "Célérité", max: 2, cible: "bottes", special: true, desc: "Vitesse permanente." },
  egide: { nom: "Égide", max: 3, cible: "plastron", special: true, desc: "10 % par niveau d'annuler un coup." },
};
const ROMAN = ["", "I", "II", "III", "IV", "V"];
const PREFIX = "§r§d✦ ";
const COST = 3; // niveaux d'XP par niveau d'enchantement

export function cibleOf(it: ItemStack): Cible[] {
  const id = it.typeId;
  const out: Cible[] = [];
  const weapon = it.hasTag("minecraft:is_sword") || it.hasTag("minecraft:is_axe") || /lance|massue|gourdin|marteau|trident|mace|spear/.test(id);
  const tool = it.hasTag("minecraft:is_pickaxe") || it.hasTag("minecraft:is_axe") || it.hasTag("minecraft:is_shovel") || it.hasTag("minecraft:is_hoe");
  if (weapon) out.push("arme");
  if (tool) out.push("outil");
  if (/_helmet$|^pv:casque_/.test(id)) out.push("casque");
  if (/_chestplate$|^pv:plastron_/.test(id)) out.push("plastron");
  if (/_boots$|^pv:bottes_/.test(id)) out.push("bottes");
  return out;
}

export function enchantsOf(it: ItemStack | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  if (!it) return out;
  for (const line of it.getLore()) {
    if (!line.startsWith(PREFIX)) continue;
    const parts = line.substring(PREFIX.length).split(" ");
    const lvl = ROMAN.indexOf(parts.pop() ?? "");
    const nom = parts.join(" ");
    const id = Object.keys(RUNES).find((k) => RUNES[k].nom === nom);
    if (id && lvl > 0) out[id] = lvl;
  }
  return out;
}

export function setEnchantLore(it: ItemStack, id: string, lvl: number): void {
  const lore = it.getLore().filter((l) => !(l.startsWith(PREFIX) && l.includes(RUNES[id].nom + " ")));
  const ench = enchantsOf(it);
  ench[id] = lvl;
  const others = lore.filter((l) => !l.startsWith(PREFIX));
  const lines = Object.keys(RUNES).filter((k) => ench[k]).map((k) => `${PREFIX}${RUNES[k].nom} ${ROMAN[ench[k]]}`);
  it.setLore([...lines, ...others]);
}

// ------------------------------------------------------------------ enclume runique
export function interactAnvil(p: Player, b: Block): void {
  const inv = inventory(p);
  const slot = p.selectedSlotIndex;
  const it = inv?.getItem(slot);
  if (!inv || !it || cibleOf(it).length === 0) {
    p.onScreenDisplay.setActionBar(`${C.gold}Enclume runique : ${C.gray}tiens une arme, un outil ou une armure, et garde des ${C.white}runes${C.gray} sur toi.`);
    return;
  }
  const cibles = cibleOf(it);
  const have = Object.keys(RUNES).filter((k) => !RUNES[k].special && cibles.includes(RUNES[k].cible));
  const owned = have.filter((k) => isCreative(p) || hasRune(p, k));
  const cur = enchantsOf(it);
  if (!owned.length) {
    p.onScreenDisplay.setActionBar(`${C.red}Aucune rune compatible. ${C.gray}Possibles : ${have.map((k) => RUNES[k].nom).join(", ")}`);
    return;
  }
  const f = new ActionFormData().title(`${C.gold}Enclume runique`).body(
    `${C.gray}Objet : ${C.white}${it.nameTag ?? it.typeId.replace(/^.*:/, "").replace(/_/g, " ")}\n${C.gray}Coût : ${COST} niveaux d'expérience par niveau.\n` +
    `${C.gray}Tu as ${C.green}${p.level}${C.gray} niveaux.`);
  for (const k of owned) {
    const lvl = cur[k] ?? 0;
    f.button(lvl >= RUNES[k].max ? `${C.dark}${RUNES[k].nom} ${ROMAN[lvl]} (max)` :
      `${RUNES[k].nom} ${ROMAN[lvl + 1]}\n${C.dark}${RUNES[k].desc} · ${COST * (lvl + 1)} niv.`);
  }
  f.show(p).then((r) => {
    if (r.canceled || r.selection === undefined) return;
    const k = owned[r.selection];
    const fresh = inv.getItem(slot);
    if (!fresh || fresh.typeId !== it.typeId) return;
    const lvl = enchantsOf(fresh)[k] ?? 0;
    if (lvl >= RUNES[k].max) {
      p.onScreenDisplay.setActionBar(`${C.yellow}${RUNES[k].nom} est déjà au maximum.`);
      return;
    }
    const cost = COST * (lvl + 1);
    if (!isCreative(p) && p.level < cost) {
      p.onScreenDisplay.setActionBar(`${C.red}Il faut ${cost} niveaux d'expérience.`);
      return;
    }
    if (!takeFromInventory(p, `pv:rune_${k}`)) return;
    if (!isCreative(p)) p.addLevels(-cost);
    setEnchantLore(fresh, k, lvl + 1);
    inv.setItem(slot, fresh);
    p.playSound("random.anvil_use", { pitch: 1.2 });
    safe(() => b.dimension.spawnParticle("minecraft:totem_particle", { x: b.x + 0.5, y: b.y + 1.2, z: b.z + 0.5 }));
    p.onScreenDisplay.setActionBar(`${C.aqua}✦ ${RUNES[k].nom} ${ROMAN[lvl + 1]} ${C.gray}gravé !`);
    discover(p, "enchantement");
  }).catch(() => undefined);
}

function hasRune(p: Player, k: string): boolean {
  const inv = inventory(p);
  if (!inv) return false;
  for (let i = 0; i < inv.size; i++) if (inv.getItem(i)?.typeId === `pv:rune_${k}`) return true;
  return false;
}

// ------------------------------------------------------------------ effets
const SMELT: Record<string, string> = {
  "minecraft:raw_iron": "minecraft:iron_ingot", "minecraft:raw_gold": "minecraft:gold_ingot", "minecraft:raw_copper": "minecraft:copper_ingot",
  "minecraft:cobblestone": "minecraft:stone", "minecraft:cobbled_deepslate": "minecraft:deepslate", "minecraft:sand": "minecraft:glass",
  "minecraft:red_sand": "minecraft:glass", "minecraft:ancient_debris": "minecraft:netherite_scrap", "minecraft:clay_ball": "minecraft:brick",
  "minecraft:oak_log": "minecraft:charcoal", "minecraft:spruce_log": "minecraft:charcoal", "minecraft:birch_log": "minecraft:charcoal",
  "minecraft:jungle_log": "minecraft:charcoal", "minecraft:acacia_log": "minecraft:charcoal", "minecraft:dark_oak_log": "minecraft:charcoal",
  "minecraft:mangrove_log": "minecraft:charcoal", "minecraft:cherry_log": "minecraft:charcoal",
  "pv:sanguinite_brute": "pv:lingot_sanguinite", "pv:brasite_brute": "pv:lingot_brasite", "pv:ossidrite_brute": "pv:lingot_ossidrite",
  "pv:tronc_fougere": "minecraft:charcoal",
};
const PROSPECT = /raw_|diamond$|emerald$|coal$|lapis_lazuli|redstone$|quartz$|amethyst_shard|pv:(eclat_orvane|astrite|cendrium|ambre|fragment_eclipsium|sanguinite_brute|brasite_brute|ossidrite_brute|fragment_fossile)/;

export function processDrops(p: Player, center: Vector3, tool: ItemStack | undefined, radius = 1.6): void {
  const e = enchantsOf(tool);
  if (!e.fonte && !e.magnetisme && !e.prospecteur) return;
  const dim = p.dimension;
  system.runTimeout(() => {
    if (!p.isValid) return;
    for (const ent of dim.getEntities({ type: "minecraft:item", location: center, maxDistance: radius })) {
      const stack = ent.getComponent(EntityComponentTypes.Item)?.itemStack;
      if (!stack) continue;
      let out: ItemStack = stack;
      let changed = false;
      if (e.fonte && SMELT[stack.typeId]) {
        out = new ItemStack(SMELT[stack.typeId], stack.amount);
        changed = true;
        safe(() => dim.spawnParticle("minecraft:basic_flame_particle", ent.location));
      }
      if (e.prospecteur && PROSPECT.test(stack.typeId) && Math.random() < 0.15 * e.prospecteur) {
        out = new ItemStack(out.typeId, out.amount + 1);
        changed = true;
        safe(() => dim.spawnParticle("minecraft:villager_happy", ent.location));
      }
      const loc = e.magnetisme ? p.location : ent.location;
      if (changed) {
        ent.remove();
        safe(() => dim.spawnItem(out, loc));
      } else if (e.magnetisme) {
        safe(() => ent.teleport(loc));
      }
    }
  }, 1);
}

function keep(p: Player, effect: string, amp: number, dur: number, min: number): void {
  const cur = p.getEffect(effect);
  if (cur && cur.amplifier === amp && cur.duration > min) return;
  p.addEffect(effect, dur, { amplifier: amp, showParticles: false });
}

export function startEnchants(): void {
  world.afterEvents.entityHurt.subscribe((ev) => {
    const a = ev.damageSource.damagingEntity;
    if (!(a instanceof Player) || ev.damageSource.cause === EntityDamageCause.lightning) return;
    const it = a.getComponent(EntityComponentTypes.Equippable)?.getEquipment(EquipmentSlot.Mainhand);
    const e = enchantsOf(it);
    const v = ev.hurtEntity;
    if (e.vampirisme && Math.random() < 0.35) {
      const h = a.getComponent(EntityComponentTypes.Health);
      if (h) h.setCurrentValue(Math.min(h.effectiveMax, h.currentValue + e.vampirisme));
      safe(() => a.dimension.spawnParticle("minecraft:heart_particle", { x: a.location.x, y: a.location.y + 2, z: a.location.z }));
    }
    const eclipse = it?.typeId.includes("eclipsium") ? 0.2 : 0;
    if ((e.foudre && Math.random() < 0.1 * e.foudre) || (eclipse && Math.random() < eclipse)) {
      safe(() => v.dimension.spawnEntity("minecraft:lightning_bolt", v.location));
    }
    if (e.givre && v.isValid) {
      safe(() => v.addEffect("slowness", 60, { amplifier: e.givre - 1 }));
      safe(() => v.dimension.spawnParticle("minecraft:snowflake_particle", { x: v.location.x, y: v.location.y + 1, z: v.location.z }));
    }
  });

  world.beforeEvents.entityHurt.subscribe((ev) => {
    if (ev.damageSource.cause !== EntityDamageCause.fall) return;
    const p = ev.hurtEntity;
    if (!(p instanceof Player)) return;
    const boots = p.getComponent(EntityComponentTypes.Equippable)?.getEquipment(EquipmentSlot.Feet);
    if (enchantsOf(boots).plume) ev.cancel = true;
  });

  world.afterEvents.playerBreakBlock.subscribe((ev) => {
    const tool = ev.itemStackAfterBreak;
    if (!tool || tool.hasTag("pv:marteau")) return; // les marteaux traitent leur zone eux-mêmes
    processDrops(ev.player, { x: ev.block.x + 0.5, y: ev.block.y + 0.5, z: ev.block.z + 0.5 }, tool);
  });

  system.runInterval(() => {
    for (const p of world.getAllPlayers()) {
      const eq = p.getComponent(EntityComponentTypes.Equippable);
      if (!eq) continue;
      const head = enchantsOf(eq.getEquipment(EquipmentSlot.Head));
      const chest = enchantsOf(eq.getEquipment(EquipmentSlot.Chest));
      if (head.vision) keep(p, "night_vision", 0, 420, 240);
      if (chest.vigueur) keep(p, "health_boost", chest.vigueur - 1, 600, 100);
    }
  }, 20);
}

export const setEnchant = setEnchantLore;

export function compatible(it: ItemStack, id: string): boolean {
  const r = RUNES[id];
  return cibleOf(it).includes(r.cible) && (!r.tag || it.hasTag(r.tag));
}

// ------------------------------------------------------------------ effets des enchantements spéciaux
const LOGS = /_log$|_stem$|pv:tronc_/;
const ORES = /_ore$|pv:minerai_|ancient_debris|pv:fossile/;
const CROPS: Record<string, [string, number]> = {
  "minecraft:wheat": ["minecraft:wheat_seeds", 7], "minecraft:carrots": ["minecraft:carrot", 7],
  "minecraft:potatoes": ["minecraft:potato", 7], "minecraft:beetroot": ["minecraft:beetroot_seeds", 7],
};

function breakConnected(p: Player, start: Vector3, match: (id: string) => boolean, max: number): number {
  const dim = p.dimension;
  const seen = new Set<string>();
  const queue: Vector3[] = [start];
  let n = 0;
  while (queue.length && n < max) {
    const v = queue.shift()!;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      const w = { x: v.x + dx, y: v.y + dy, z: v.z + dz };
      const k = `${w.x},${w.y},${w.z}`;
      if (seen.has(k)) continue;
      seen.add(k);
      const b = safe(() => dim.getBlock(w));
      if (!b || !match(b.typeId)) continue;
      if (safe(() => p.runCommand(`setblock ${w.x} ${w.y} ${w.z} air destroy`))) {
        n++;
        queue.push(w);
        if (n >= max) break;
      }
    }
  }
  return n;
}

export function startSpecialEnchants(): void {
  world.beforeEvents.playerBreakBlock.subscribe((ev) => {
    const tool = ev.itemStack;
    if (!tool) return;
    const e = enchantsOf(tool);
    const id = ev.block.typeId;
    const at = { x: ev.block.x, y: ev.block.y, z: ev.block.z };
    const p = ev.player;
    if (e.abattage && tool.hasTag("minecraft:is_axe") && LOGS.test(id) && !p.isSneaking) {
      system.run(() => breakConnected(p, at, (t) => t === id, 96));
    } else if (e.filon && tool.hasTag("minecraft:is_pickaxe") && ORES.test(id) && !p.isSneaking) {
      system.run(() => breakConnected(p, at, (t) => t === id || t === id.replace("deepslate_", "") || t === "minecraft:deepslate_" + id.split(":")[1], 32));
    } else if (e.replantation && CROPS[id]) {
      const age = Number(ev.block.permutation.getState("growth" as never) ?? 0);
      if (age >= CROPS[id][1]) {
        const dim = p.dimension;
        system.runTimeout(() => {
          const b = safe(() => dim.getBlock(at));
          if (b?.isAir) safe(() => b.setType(id));
        }, 2);
      }
    }
  });
  world.beforeEvents.entityHurt.subscribe((ev) => {
    const p = ev.hurtEntity;
    if (!(p instanceof Player)) return;
    const chest = p.getComponent(EntityComponentTypes.Equippable)?.getEquipment(EquipmentSlot.Chest);
    const lvl = enchantsOf(chest).egide ?? 0;
    if (lvl && Math.random() < 0.1 * lvl) {
      ev.cancel = true;
      system.run(() => {
        safe(() => p.dimension.spawnParticle("minecraft:totem_particle", { x: p.location.x, y: p.location.y + 1, z: p.location.z }));
        p.playSound("item.shield.block");
      });
    }
  });
  system.runInterval(() => {
    for (const p of world.getAllPlayers()) {
      const boots = p.getComponent(EntityComponentTypes.Equippable)?.getEquipment(EquipmentSlot.Feet);
      const c = enchantsOf(boots).celerite;
      if (c) keep(p, "speed", c - 1, 220, 60);
    }
  }, 20);
}
