// Autel des Arcanes : table d'enchantement avancée.
// - puissance donnée par les bibliothèques autour (comme la table vanilla, jusqu'à 15) ;
// - choix précis de l'enchantement vanilla et de son niveau ;
// - enchantements runiques (sans rune, contre de l'ambre) et enchantements spéciaux ;
// - réparation et désenchantement ; grimoire flottant animé au-dessus de l'autel.
import {
  Block, EnchantmentType, EnchantmentTypes, ItemComponentTypes, ItemStack, Player, StartupEvent, system,
} from "@minecraft/server";
import { ActionFormData, MessageFormData } from "@minecraft/server-ui";
import { C, inventory, isCreative, safe } from "./util.js";
import { compatible, enchantsOf, RUNES, setEnchantLore } from "./enchants.js";
import { discover } from "./codex.js";

const FR: Record<string, string> = {
  sharpness: "Tranchant", smite: "Châtiment", bane_of_arthropods: "Fléau des arthropodes", knockback: "Recul", fire_aspect: "Aura de feu",
  looting: "Butin", efficiency: "Efficacité", silk_touch: "Toucher de soie", unbreaking: "Solidité", fortune: "Fortune",
  power: "Puissance", punch: "Frappe", flame: "Flamme", infinity: "Infinité", luck_of_the_sea: "Chance de la mer", lure: "Appât",
  protection: "Protection", fire_protection: "Protection contre le feu", feather_falling: "Chute amortie", blast_protection: "Protection contre les explosions",
  projectile_protection: "Protection contre les projectiles", respiration: "Apnée", aqua_affinity: "Affinité aquatique", thorns: "Épines",
  depth_strider: "Agilité aquatique", frost_walker: "Semelles givrantes", mending: "Raccommodage", binding: "Malédiction du lien éternel",
  vanishing: "Malédiction de disparition", impaling: "Empalement", riptide: "Impulsion", loyalty: "Loyauté", channeling: "Canalisation",
  multishot: "Tir multiple", piercing: "Perforation", quick_charge: "Charge rapide", soul_speed: "Agilité des âmes", swift_sneak: "Furtivité rapide",
  density: "Densité", breach: "Brèche", wind_burst: "Rafale", lunge: "Fente",
};
const ROMAN = ["", "I", "II", "III", "IV", "V"];
const SPECIAL_COST: Record<string, [string, number, string]> = {
  abattage: ["pv:lingot_sanguinite", 2, "lingots de sanguinite"], filon: ["pv:eclat_orvane", 3, "éclats d'orvane"],
  replantation: ["minecraft:emerald", 2, "émeraudes"], celerite: ["pv:plume_pteronce", 2, "plumes de Ptéronce"],
  egide: ["pv:lingot_ossidrite", 1, "lingot(s) d'ossidrite"],
};

function count(p: Player, id: string): number {
  const inv = inventory(p);
  let n = 0;
  if (inv) for (let i = 0; i < inv.size; i++) {
    const it = inv.getItem(i);
    if (it?.typeId === id) n += it.amount;
  }
  return n;
}
function take(p: Player, id: string, n: number): void {
  if (isCreative(p)) return;
  const inv = inventory(p);
  if (!inv) return;
  for (let i = 0; i < inv.size && n > 0; i++) {
    const it = inv.getItem(i);
    if (it?.typeId !== id) continue;
    const t = Math.min(n, it.amount);
    n -= t;
    if (it.amount > t) {
      it.amount -= t;
      inv.setItem(i, it);
    } else inv.setItem(i, undefined);
  }
}

/** Bibliothèques autour de l'autel (anneau à 2 blocs, sur 2 hauteurs), 15 au maximum. */
function shelves(b: Block): number {
  let n = 0;
  for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
    if (Math.abs(dx) < 2 && Math.abs(dz) < 2) continue;
    for (let dy = 0; dy <= 1; dy++) {
      const t = safe(() => b.dimension.getBlock({ x: b.x + dx, y: b.y + dy, z: b.z + dz }))?.typeId;
      if (t === "minecraft:bookshelf" || t === "minecraft:chiseled_bookshelf") n++;
    }
  }
  return Math.min(15, n);
}

function ensureGrimoire(b: Block): void {
  const c = { x: b.x + 0.5, y: b.y + 1.05, z: b.z + 0.5 };
  const near = safe(() => b.dimension.getEntities({ type: "pv:grimoire", location: c, maxDistance: 1 })) ?? [];
  if (!near.length) safe(() => b.dimension.spawnEntity("pv:grimoire", c));
}

function ritual(p: Player, b: Block, text: string): void {
  const dim = b.dimension;
  for (let k = 0; k < 20; k++) {
    system.runTimeout(() => {
      const a = k * 0.6;
      safe(() => dim.spawnParticle("minecraft:enchanting_table_particle", { x: b.x + 0.5 + Math.cos(a) * 1.4, y: b.y + 1.6 + k * 0.03, z: b.z + 0.5 + Math.sin(a) * 1.4 }));
      safe(() => dim.spawnParticle("minecraft:totem_particle", { x: b.x + 0.5, y: b.y + 1.3, z: b.z + 0.5 }));
    }, k);
  }
  dim.playSound("random.levelup", b.location, { pitch: 0.8 });
  system.runTimeout(() => dim.playSound("random.orb", b.location, { pitch: 1.5 }), 12);
  p.onScreenDisplay.setTitle(" ", { subtitle: `${C.light}${text}`, fadeInDuration: 2, stayDuration: 30, fadeOutDuration: 10 });
  discover(p, "autel");
}

function held(p: Player): [ItemStack | undefined, number] {
  const slot = p.selectedSlotIndex;
  return [inventory(p)?.getItem(slot), slot];
}

function header(p: Player, it: ItemStack, power: number): string {
  const vanilla = safe(() => it.getComponent(ItemComponentTypes.Enchantable)?.getEnchantments()) ?? [];
  const lore = enchantsOf(it);
  const lines = [
    ...vanilla.map((e) => `${C.aqua}${FR[e.type.id.replace("minecraft:", "")] ?? e.type.id} ${ROMAN[e.level] ?? e.level}`),
    ...Object.keys(lore).map((k) => `${C.light}✦ ${RUNES[k].nom} ${ROMAN[lore[k]]}`),
  ];
  return `${C.gray}Objet : ${C.white}${it.nameTag ?? it.typeId.replace(/^.*:/, "").replace(/_/g, " ")}\n` +
    `${C.gray}Puissance de l'autel : ${C.gold}${power}/15 ${C.dark}(bibliothèques autour)\n` +
    `${C.gray}Tes niveaux : ${C.green}${p.level}${C.gray}  ·  Lapis : ${C.aqua}${count(p, "minecraft:lapis_lazuli")}${C.gray}  ·  Ambre : ${C.gold}${count(p, "pv:ambre")}\n` +
    (lines.length ? `\n${C.gray}Enchantements actuels :\n${lines.join("\n")}` : `\n${C.dark}Aucun enchantement.`);
}

export function openAltar(p: Player, b: Block): void {
  ensureGrimoire(b);
  const [it] = held(p);
  if (!it) {
    p.onScreenDisplay.setActionBar(`${C.light}Autel des Arcanes : ${C.gray}tiens l'objet à enchanter. Entoure l'autel de bibliothèques pour plus de puissance.`);
    return;
  }
  const power = shelves(b);
  const f = new ActionFormData().title(`${C.light}Autel des Arcanes`).body(header(p, it, power))
    .button(`Enchantements classiques\n${C.dark}niveaux + lapis`)
    .button(`Enchantements runiques\n${C.dark}niveaux + ambre`)
    .button(`Enchantements spéciaux\n${C.dark}niveaux + matériaux rares`)
    .button(`Réparer\n${C.dark}5 niveaux + 2 ambres`)
    .button(`Désenchanter\n${C.dark}rend la moitié des niveaux`);
  f.show(p).then((r) => {
    if (r.canceled || r.selection === undefined) return;
    [vanillaMenu, runicMenu, specialMenu, repair, disenchant][r.selection](p, b, power);
  }).catch(() => undefined);
}

function vanillaMenu(p: Player, b: Block, power: number): void {
  const [it, slot] = held(p);
  const ench = it && safe(() => it.getComponent(ItemComponentTypes.Enchantable));
  if (!it || !ench) {
    p.onScreenDisplay.setActionBar(`${C.red}Cet objet ne peut pas recevoir d'enchantement classique.`);
    return;
  }
  const opts: { type: EnchantmentType; level: number; cost: number; lapis: number }[] = [];
  for (const type of EnchantmentTypes.getAll()) {
    const cur = safe(() => ench.getEnchantment(type))?.level ?? 0;
    const cap = Math.max(1, Math.ceil(type.maxLevel * (0.35 + 0.65 * (power / 15))));
    const next = cur + 1;
    if (next > Math.min(cap, type.maxLevel)) continue;
    if (cur === 0 && !safe(() => ench.canAddEnchantment({ type, level: 1 }))) continue;
    opts.push({ type, level: next, cost: 2 + next * 3 + (type.maxLevel === 1 ? 5 : 0), lapis: next });
  }
  if (!opts.length) {
    p.onScreenDisplay.setActionBar(`${C.yellow}Rien de plus à ajouter ici. ${C.gray}Ajoute des bibliothèques pour plus de puissance.`);
    return;
  }
  const f = new ActionFormData().title(`${C.light}Enchantements classiques`).body(header(p, it, power));
  for (const o of opts) {
    const name = FR[o.type.id.replace("minecraft:", "")] ?? o.type.id;
    const ok = isCreative(p) || (p.level >= o.cost && count(p, "minecraft:lapis_lazuli") >= o.lapis);
    f.button(`${ok ? "" : C.dark}${name} ${ROMAN[o.level] ?? o.level}\n${C.dark}${o.cost} niveaux · ${o.lapis} lapis`);
  }
  f.show(p).then((r) => {
    if (r.canceled || r.selection === undefined) return;
    const o = opts[r.selection];
    const inv = inventory(p);
    const fresh = inv?.getItem(slot);
    if (!inv || !fresh || fresh.typeId !== it.typeId) return;
    if (!isCreative(p) && (p.level < o.cost || count(p, "minecraft:lapis_lazuli") < o.lapis)) {
      p.onScreenDisplay.setActionBar(`${C.red}Il faut ${o.cost} niveaux et ${o.lapis} lapis.`);
      return;
    }
    const e2 = fresh.getComponent(ItemComponentTypes.Enchantable);
    if (!e2) return;
    if (o.level > 1) safe(() => e2.removeEnchantment(o.type));
    if (!safe(() => (e2.addEnchantment({ type: o.type, level: o.level }), true))) {
      p.onScreenDisplay.setActionBar(`${C.red}Cet enchantement n'est pas compatible avec ceux déjà présents.`);
      return;
    }
    if (!isCreative(p)) p.addLevels(-o.cost);
    take(p, "minecraft:lapis_lazuli", o.lapis);
    inv.setItem(slot, fresh);
    ritual(p, b, `${FR[o.type.id.replace("minecraft:", "")] ?? o.type.id} ${ROMAN[o.level] ?? o.level}`);
  }).catch(() => undefined);
}

function loreMenu(p: Player, b: Block, power: number, special: boolean): void {
  const [it, slot] = held(p);
  if (!it) return;
  const cur = enchantsOf(it);
  const ids = Object.keys(RUNES).filter((k) => !!RUNES[k].special === special && compatible(it, k));
  if (!ids.length) {
    p.onScreenDisplay.setActionBar(`${C.yellow}Aucun enchantement ${special ? "spécial" : "runique"} pour cet objet.`);
    return;
  }
  const minPower = special ? 10 : 0;
  const f = new ActionFormData().title(`${C.light}Enchantements ${special ? "spéciaux" : "runiques"}`).body(
    header(p, it, power) + (special && power < minPower ? `\n\n${C.red}Il faut au moins 10 bibliothèques autour de l'autel.` : ""));
  const costs: { lvl: number; xp: number; mat: string; n: number; label: string }[] = [];
  for (const k of ids) {
    const lvl = (cur[k] ?? 0) + 1;
    const max = lvl > RUNES[k].max;
    const [mat, n, label] = special ? SPECIAL_COST[k] : ["pv:ambre", 2, "ambres"];
    const c = { lvl, xp: special ? 8 + lvl * 6 : 3 * lvl + 2, mat, n: n * (special ? lvl : 1), label };
    costs.push(c);
    f.button(max ? `${C.dark}${RUNES[k].nom} (max)` : `${RUNES[k].nom} ${ROMAN[lvl]}\n${C.dark}${c.xp} niv. · ${c.n} ${label}`);
  }
  f.show(p).then((r) => {
    if (r.canceled || r.selection === undefined) return;
    const k = ids[r.selection];
    const c = costs[r.selection];
    if (c.lvl > RUNES[k].max) return;
    if (special && power < minPower && !isCreative(p)) {
      p.onScreenDisplay.setActionBar(`${C.red}L'autel manque de puissance : il faut 10 bibliothèques autour.`);
      return;
    }
    if (!isCreative(p) && (p.level < c.xp || count(p, c.mat) < c.n)) {
      p.onScreenDisplay.setActionBar(`${C.red}Il faut ${c.xp} niveaux et ${c.n} ${c.label}.`);
      return;
    }
    const inv = inventory(p);
    const fresh = inv?.getItem(slot);
    if (!inv || !fresh || fresh.typeId !== it.typeId) return;
    setEnchantLore(fresh, k, c.lvl);
    inv.setItem(slot, fresh);
    if (!isCreative(p)) p.addLevels(-c.xp);
    take(p, c.mat, c.n);
    ritual(p, b, `✦ ${RUNES[k].nom} ${ROMAN[c.lvl]}`);
  }).catch(() => undefined);
}
const runicMenu = (p: Player, b: Block, power: number) => loreMenu(p, b, power, false);
const specialMenu = (p: Player, b: Block, power: number) => loreMenu(p, b, power, true);

function repair(p: Player, b: Block): void {
  const [it, slot] = held(p);
  const dur = it && safe(() => it.getComponent(ItemComponentTypes.Durability));
  if (!it || !dur || dur.damage === 0) {
    p.onScreenDisplay.setActionBar(`${C.yellow}Rien à réparer.`);
    return;
  }
  if (!isCreative(p) && (p.level < 5 || count(p, "pv:ambre") < 2)) {
    p.onScreenDisplay.setActionBar(`${C.red}Il faut 5 niveaux et 2 ambres.`);
    return;
  }
  dur.damage = 0;
  inventory(p)?.setItem(slot, it);
  if (!isCreative(p)) p.addLevels(-5);
  take(p, "pv:ambre", 2);
  ritual(p, b, "Réparé comme neuf");
}

function disenchant(p: Player, b: Block): void {
  const [it, slot] = held(p);
  if (!it) return;
  const ench = safe(() => it.getComponent(ItemComponentTypes.Enchantable));
  const list = (ench && safe(() => ench.getEnchantments())) ?? [];
  const lore = enchantsOf(it);
  const total = list.reduce((s, e) => s + e.level, 0) + Object.values(lore).reduce((s, v) => s + v, 0);
  if (!total) {
    p.onScreenDisplay.setActionBar(`${C.yellow}Aucun enchantement à retirer.`);
    return;
  }
  new MessageFormData().title(`${C.light}Désenchanter`).body(`${C.gray}Retirer tous les enchantements de cet objet ?\nTu récupères ${C.green}${total * 2}${C.gray} niveaux.`)
    .button1("Annuler").button2("Désenchanter").show(p).then((r) => {
      if (r.selection !== 1) return;
      if (ench) safe(() => ench.removeAllEnchantments());
      it.setLore(it.getLore().filter((l) => !l.startsWith("§r§d✦ ")));
      inventory(p)?.setItem(slot, it);
      p.addLevels(total * 2);
      ritual(p, b, "Les runes s'effacent");
    }).catch(() => undefined);
}

export function registerAltar(ev: StartupEvent): void {
  ev.blockComponentRegistry.registerCustomComponent("pv:autel", {
    onPlace(e) {
      system.run(() => ensureGrimoire(e.block));
    },
    onPlayerBreak(e) {
      const c = { x: e.block.x + 0.5, y: e.block.y + 1, z: e.block.z + 0.5 };
      for (const g of safe(() => e.dimension.getEntities({ type: "pv:grimoire", location: c, maxDistance: 1.5 })) ?? []) safe(() => g.remove());
    },
    onPlayerInteract(e) {
      const p = e.player;
      if (p) system.run(() => openAltar(p, e.block));
    },
  });
}
