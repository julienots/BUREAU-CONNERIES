// Blocs à comportement : minerais (XP), cuve à 10 points, liquides, station d'ambre.
import { Block, BlockPermutation, Dimension, Player, StartupEvent, system } from "@minecraft/server";
import { C, consumeHeld, give, held, isCreative, safe, swapHeld, takeFromInventory } from "./util.js";
import { discover } from "./codex.js";
import { interactAnvil } from "./enchants.js";

// ------------------------------------------------------------------ cuve (10 points)
export const CUVE_MAX = 10;
type Liq = "vide" | "eau" | "seve" | "goudron";
const LIQ_NAME: Record<Liq, string> = { vide: "vide", eau: "Eau", seve: "Sève d'ambre", goudron: "Goudron" };
// objets pour remplir : objet -> [liquide, points, objet rendu]
const FILL: Record<string, [Liq, number, string]> = {
  "minecraft:water_bucket": ["eau", 2, "minecraft:bucket"],
  "pv:seau_seve": ["seve", 2, "minecraft:bucket"],
  "pv:seau_goudron": ["goudron", 2, "minecraft:bucket"],
  "pv:fiole_seve": ["seve", 1, "minecraft:glass_bottle"],
};
// objets pour vider : objet vide -> [points, résultat selon liquide]
const TAKE: Record<string, [number, Partial<Record<Liq, string>>]> = {
  "minecraft:bucket": [2, { eau: "minecraft:water_bucket", seve: "pv:seau_seve", goudron: "pv:seau_goudron" }],
  "minecraft:glass_bottle": [1, { eau: "minecraft:potion", seve: "pv:fiole_seve" }],
};

function cuveState(b: Block): [number, Liq] {
  return [Number(b.permutation.getState("pv:niveau" as never) ?? 0), (b.permutation.getState("pv:liquide" as never) ?? "vide") as Liq];
}

function setCuve(b: Block, n: number, liq: Liq): void {
  if (n <= 0) {
    n = 0;
    liq = "vide";
  }
  b.setPermutation(BlockPermutation.resolve("pv:cuve", { "pv:niveau": Math.min(CUVE_MAX, n), "pv:liquide": liq }));
}

function gauge(n: number, liq: Liq): string {
  const col = liq === "eau" ? C.aqua : liq === "seve" ? C.gold : liq === "goudron" ? C.dark : C.gray;
  return `${col}${"■".repeat(n)}${C.dark}${"□".repeat(CUVE_MAX - n)} ${C.white}${n}/${CUVE_MAX} ${C.gray}${LIQ_NAME[liq]}`;
}

function interactCuve(p: Player, b: Block): void {
  const [n, liq] = cuveState(b);
  const it = held(p);
  const id = it?.typeId ?? "";
  const fill = FILL[id];
  if (fill) {
    const [l, pts, back] = fill;
    if (liq !== "vide" && liq !== l) {
      p.onScreenDisplay.setActionBar(`${C.red}Impossible de mélanger ${LIQ_NAME[liq]} et ${LIQ_NAME[l]}.`);
      return;
    }
    if (n >= CUVE_MAX) {
      p.onScreenDisplay.setActionBar(`${C.yellow}La cuve est pleine. ${gauge(n, liq)}`);
      return;
    }
    setCuve(b, n + pts, l);
    if (!isCreative(p)) swapHeld(p, back);
    p.playSound(l === "eau" ? "bucket.empty_water" : "bucket.empty_lava", { volume: 0.8 });
    p.onScreenDisplay.setActionBar(gauge(Math.min(CUVE_MAX, n + pts), l));
    discover(p, "cuve");
    return;
  }
  const take = TAKE[id];
  if (take && liq !== "vide") {
    const [pts, results] = take;
    const out = results[liq];
    if (!out) {
      p.onScreenDisplay.setActionBar(`${C.red}On ne peut pas prendre de ${LIQ_NAME[liq]} avec ça.`);
      return;
    }
    if (n < pts) {
      p.onScreenDisplay.setActionBar(`${C.yellow}Pas assez de liquide (${pts} points requis). ${gauge(n, liq)}`);
      return;
    }
    setCuve(b, n - pts, liq);
    swapHeld(p, out);
    p.playSound(liq === "eau" ? "bucket.fill_water" : "bucket.fill_lava", { volume: 0.8 });
    p.onScreenDisplay.setActionBar(gauge(n - pts, liq));
    return;
  }
  p.onScreenDisplay.setActionBar(gauge(n, liq));
}

const CROPS = ["minecraft:wheat", "minecraft:carrots", "minecraft:potatoes", "minecraft:beetroot"];
function cuveRandomTick(b: Block): void {
  const [n, liq] = cuveState(b);
  const dim = b.dimension;
  // la pluie remplit la cuve d'eau (1 point)
  if ((liq === "vide" || liq === "eau") && n < CUVE_MAX && isRaining(dim) && Math.random() < 0.5) {
    const top = safe(() => dim.getTopmostBlock({ x: b.x, z: b.z }));
    if (top && top.y <= b.y) {
      setCuve(b, n + 1, "eau");
      return;
    }
  }
  // arrosage : fait pousser une culture proche en consommant 1 point d'eau
  if (liq === "eau" && n > 0 && Math.random() < 0.6) {
    for (let k = 0; k < 6; k++) {
      const x = b.x + Math.floor(Math.random() * 9) - 4, z = b.z + Math.floor(Math.random() * 9) - 4;
      for (let dy = -1; dy <= 1; dy++) {
        const c = safe(() => dim.getBlock({ x, y: b.y + dy, z }));
        if (c && CROPS.includes(c.typeId)) {
          const g = Number(c.permutation.getState("growth") ?? 7);
          if (g < 7) {
            c.setPermutation(c.permutation.withState("growth", g + 1));
            safe(() => dim.spawnParticle("minecraft:crop_growth_emitter", { x: x + 0.5, y: c.y + 0.5, z: z + 0.5 }));
            if (Math.random() < 0.5) setCuve(b, n - 1, "eau");
            return;
          }
        }
      }
    }
  }
}

const raining = new Set<string>();
export function setRaining(dimId: string, r: boolean): void {
  if (r) raining.add(dimId);
  else raining.delete(dimId);
}
function isRaining(dim: Dimension): boolean {
  return raining.has(dim.id);
}

// ------------------------------------------------------------------ liquides (sève, goudron)
const H = [[1, 0], [-1, 0], [0, 1], [0, -1]];
function liquidTick(b: Block): void {
  const id = b.typeId;
  const lvl = Number(b.permutation.getState("pv:niveau" as never) ?? 0);
  const dim = b.dimension;
  const at = (dx: number, dy: number, dz: number) => safe(() => dim.getBlock({ x: b.x + dx, y: b.y + dy, z: b.z + dz }));
  // un liquide qui coule sans source disparaît
  if (lvl > 0) {
    const up = at(0, 1, 0);
    let fed = up?.typeId === id;
    if (!fed) {
      for (const [dx, dz] of H) {
        const n = at(dx, 0, dz);
        if (n?.typeId === id && Number(n.permutation.getState("pv:niveau" as never)) < lvl) {
          fed = true;
          break;
        }
      }
    }
    if (!fed) {
      b.setType("minecraft:air");
      return;
    }
  }
  const below = at(0, -1, 0);
  if (below && (below.isAir || below.typeId === "minecraft:short_grass")) {
    below.setPermutation(BlockPermutation.resolve(id, { "pv:niveau": 1 }));
    return;
  }
  if (lvl >= 3 || below?.typeId === id) return;
  for (const [dx, dz] of H) {
    const n = at(dx, 0, dz);
    if (!n) continue;
    if (n.isAir || n.typeId === "minecraft:short_grass") {
      n.setPermutation(BlockPermutation.resolve(id, { "pv:niveau": lvl + 1 }));
    } else if (n.typeId === id && Number(n.permutation.getState("pv:niveau" as never)) > lvl + 1) {
      n.setPermutation(BlockPermutation.resolve(id, { "pv:niveau": lvl + 1 }));
    }
  }
}

/** Ramasse un liquide personnalisé avec un seau vide. */
export function bucketPickup(p: Player, b: Block): boolean {
  if (b.typeId !== "pv:seve" && b.typeId !== "pv:goudron") return false;
  if (Number(b.permutation.getState("pv:niveau" as never)) !== 0) return false;
  const out = b.typeId === "pv:seve" ? "pv:seau_seve" : "pv:seau_goudron";
  b.setType("minecraft:air");
  swapHeld(p, out);
  p.playSound("bucket.fill_lava", { volume: 0.7 });
  return true;
}

// ------------------------------------------------------------------ station d'ambre
const EGG_TABLE: [string, number][] = [
  ["pv:oeuf_cornebrume", 5], ["pv:oeuf_griffe_vive", 4], ["pv:oeuf_pique_dos", 4], ["pv:oeuf_pteronce", 3],
  ["pv:oeuf_laineux", 3], ["pv:oeuf_colossaure", 2], ["pv:oeuf_moussard", 3],
];
function interactStation(p: Player, b: Block): void {
  const it = held(p);
  if (it?.typeId !== "pv:fragment_fossile") {
    p.onScreenDisplay.setActionBar(`${C.gold}Station d'ambre : ${C.gray}tiens un ${C.white}fragment de fossile${C.gray} et garde de l'${C.white}ambre${C.gray} sur toi.`);
    return;
  }
  if (!takeFromInventory(p, "pv:ambre")) {
    p.onScreenDisplay.setActionBar(`${C.red}Il faut 1 ambre primordial dans l'inventaire.`);
    return;
  }
  consumeHeld(p, 1);
  const total = EGG_TABLE.reduce((s, e) => s + e[1], 0);
  let r = Math.random() * total;
  let egg = EGG_TABLE[0][0];
  for (const [id, w] of EGG_TABLE) if ((r -= w) <= 0) { egg = id; break; }
  const dim = b.dimension;
  dim.playSound("block.beehive.work", b.location, { pitch: 0.6 });
  for (let k = 0; k < 6; k++) {
    system.runTimeout(() => safe(() => dim.spawnParticle("minecraft:villager_happy", { x: b.x + Math.random(), y: b.y + 1.2, z: b.z + Math.random() })), k * 4);
  }
  system.runTimeout(() => {
    give(p, egg);
    dim.playSound("random.orb", b.location);
    p.onScreenDisplay.setActionBar(`${C.green}L'ambre a réveillé un œuf ! ${C.gray}Utilise-le sur le sol pour le faire éclore.`);
    discover(p, "station");
  }, 24);
}

// ------------------------------------------------------------------ enregistrement
export function registerBlocks(ev: StartupEvent): void {
  const r = ev.blockComponentRegistry;
  r.registerCustomComponent("pv:minerai", {
    onPlayerBreak(e, params) {
      const p = e.player;
      if (!p || isCreative(p)) return;
      const tool = held(p);
      if (!tool || !tool.hasTag("minecraft:is_pickaxe")) return;
      const prm = params.params as { xp?: number; eclipse?: boolean };
      const xp = Number(prm?.xp ?? 1);
      if (prm?.eclipse) {
        const c = { x: e.block.x + 0.5, y: e.block.y + 0.5, z: e.block.z + 0.5 };
        e.dimension.playSound("ambient.weather.thunder", c, { volume: 0.8, pitch: 0.7 });
        safe(() => e.dimension.spawnParticle("minecraft:huge_explosion_emitter", c));
        safe(() => e.dimension.spawnParticle("minecraft:totem_particle", c));
        if (tool.hasTag("minecraft:netherite_tier")) p.onScreenDisplay.setTitle(" ", { subtitle: `${C.red}${C.bold}✦ ÉCLIPSIUM ✦`, fadeInDuration: 2, stayDuration: 30, fadeOutDuration: 10 });
        else p.onScreenDisplay.setActionBar(`${C.red}L'éclipsium se brise… ${C.gray}Il faut une pioche de niveau netherite (ossidrite, netherite, éclipsium).`);
      }
      for (let i = 0; i < xp; i++) safe(() => e.dimension.spawnEntity("minecraft:xp_orb", { x: e.block.x + 0.5, y: e.block.y + 0.5, z: e.block.z + 0.5 }));
      discover(p, e.brokenBlockPermutation.type.id);
    },
  });
  r.registerCustomComponent("pv:cadre", {});
  r.registerCustomComponent("pv:cuve", {
    onPlayerInteract(e) {
      if (e.player) interactCuve(e.player, e.block);
    },
    onTick(e) {
      cuveRandomTick(e.block);
    },
  });
  r.registerCustomComponent("pv:liquide", {
    onTick(e) {
      liquidTick(e.block);
    },
  });
  r.registerCustomComponent("pv:enclume", {
    onPlayerInteract(e) {
      const p = e.player;
      if (p) system.run(() => interactAnvil(p, e.block));
    },
  });
  r.registerCustomComponent("pv:station", {
    onPlayerInteract(e) {
      if (e.player) interactStation(e.player, e.block);
    },
  });
}

