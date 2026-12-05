// Générateur de terrain de Primévale : fonctions pures (sans API Minecraft),
// testables dans Node. Tout est déterministe : mêmes coordonnées = même terrain.

export type Biome = "jungle" | "plaines" | "marais" | "volcan" | "toundra" | "recif";

export const SEA = 52;
export const FLOOR_Y = 0;

function hash2(x: number, z: number, seed: number): number {
  let h = (x * 374761393 + z * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

export function rand3(x: number, y: number, z: number, seed: number): number {
  return hash2(x * 31 + y, z * 17 - y * 7, seed);
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

function value2(x: number, z: number, seed: number): number {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const a = hash2(xi, zi, seed), b = hash2(xi + 1, zi, seed);
  const c = hash2(xi, zi + 1, seed), d = hash2(xi + 1, zi + 1, seed);
  const u = smooth(xf), v = smooth(zf);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}

export function fbm(x: number, z: number, seed: number, oct = 4): number {
  let sum = 0, amp = 1, freq = 1, norm = 0;
  for (let i = 0; i < oct; i++) {
    sum += value2(x * freq, z * freq, seed + i * 101) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

export interface Climate {
  temp: number;
  humid: number;
  cont: number;
}

export function climate(x: number, z: number): Climate {
  return {
    temp: fbm(x / 520, z / 520, 11, 3),
    humid: fbm(x / 430, z / 430, 23, 3),
    cont: fbm(x / 700, z / 700, 37, 3),
  };
}

export function biomeOf(c: Climate): Biome {
  if (c.cont < -0.32) return "recif";
  if (c.temp > 0.3) return "volcan";
  if (c.temp < -0.3) return "toundra";
  if (c.humid > 0.22) return c.temp > 0.05 ? "marais" : "jungle";
  if (c.humid < -0.18) return "plaines";
  return "jungle";
}

export function biomeAt(x: number, z: number): Biome {
  return biomeOf(climate(x, z));
}

// Volcans : un cône par cellule de 224 blocs (si la cellule est en biome volcanique)
const VCELL = 224;
export function volcanoNear(x: number, z: number): { cx: number; cz: number; r: number } | undefined {
  const gx = Math.floor(x / VCELL), gz = Math.floor(z / VCELL);
  let best: { cx: number; cz: number; r: number } | undefined;
  let bestD = Infinity;
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      const cx = (gx + dx) * VCELL + Math.floor(hash2(gx + dx, gz + dz, 77) * (VCELL - 80)) + 40;
      const cz = (gz + dz) * VCELL + Math.floor(hash2(gx + dx, gz + dz, 78) * (VCELL - 80)) + 40;
      if (biomeAt(cx, cz) !== "volcan") continue;
      const d = (cx - x) * (cx - x) + (cz - z) * (cz - z);
      if (d < bestD) {
        bestD = d;
        best = { cx, cz, r: 34 + Math.floor(hash2(gx + dx, gz + dz, 79) * 18) };
      }
    }
  }
  return best;
}

function biomeHeight(b: Biome, x: number, z: number): number {
  const n = fbm(x / 140, z / 140, 5, 4);
  const d = fbm(x / 40, z / 40, 9, 3);
  switch (b) {
    case "recif": return 40 + n * 6 + d * 2;
    case "marais": return 53 + n * 2 + d * 1.5;
    case "plaines": return 60 + n * 5 + d * 1.5;
    case "jungle": return 63 + n * 10 + d * 4;
    case "toundra": return 66 + Math.abs(n) * 26 + d * 3;
    case "volcan": return 62 + n * 7 + d * 3;
  }
}

/** Hauteur du sol (bloc du dessus) en (x, z). */
export function heightAt(x: number, z: number): number {
  // moyenne sur 5 points pour adoucir les frontières entre biomes
  const pts = [[0, 0], [10, 0], [-10, 0], [0, 10], [0, -10]];
  let h = 0;
  for (const [dx, dz] of pts) h += biomeHeight(biomeAt(x + dx, z + dz), x, z);
  h /= pts.length;
  // massifs montagneux (crêtes) : jusqu'à ~150 de haut
  const m = fbm(x / 300, z / 300, 61, 4);
  if (m > 0.22) {
    const ridge = 1 - Math.abs(fbm(x / 90, z / 90, 63, 3));
    h += (m - 0.22) * 260 * (0.55 + ridge * 0.45);
  }
  // rivières qui serpentent
  const rv = Math.abs(fbm(x / 340, z / 340, 55, 3));
  if (rv < 0.045 && biomeAt(x, z) !== "volcan" && h < 95) {
    const t = rv / 0.045;
    const k = t * t * (3 - 2 * t);
    h = (SEA - 4) * (1 - k) + h * k;
  }
  const v = volcanoNear(x, z);
  if (v) {
    const d = Math.sqrt((v.cx - x) * (v.cx - x) + (v.cz - z) * (v.cz - z));
    if (d < v.r) {
      const t = 1 - d / v.r;
      const cone = Math.pow(t, 1.6) * 52;
      const crater = d < 7 ? (7 - d) * 3.2 : 0;
      h = Math.max(h, h + cone - crater);
    }
  }
  return Math.floor(h);
}

export interface Column {
  biome: Biome;
  top: number;          // y du bloc de surface
  topBlock: string;
  subBlock: string;     // 3 blocs sous la surface
  stone: string;
  fluid?: { block: string; upTo: number }; // eau / lave / goudron au-dessus du sol
  iceTop?: boolean;
}

export function column(x: number, z: number): Column {
  const biome = biomeAt(x, z);
  const top = heightAt(x, z);
  const c: Column = { biome, top, topBlock: "pv:herbe_primitive", subBlock: "pv:terre_primitive", stone: "pv:roche_primitive" };
  const n = fbm(x / 18, z / 18, 99, 2);
  switch (biome) {
    case "plaines":
      if (n > 0.45) c.topBlock = "minecraft:coarse_dirt";
      break;
    case "jungle":
      if (n > 0.5) c.topBlock = "minecraft:moss_block";
      break;
    case "marais":
      c.topBlock = n > 0.1 ? "minecraft:mud" : "pv:herbe_primitive";
      c.subBlock = "minecraft:mud";
      if (n > 0.32 && top <= 54) c.fluid = { block: "pv:goudron", upTo: top + 1 };
      break;
    case "toundra":
      c.topBlock = top > 74 ? "minecraft:snow" : "minecraft:snow";
      c.subBlock = n > 0.3 ? "minecraft:packed_ice" : "pv:terre_primitive";
      break;
    case "volcan": {
      const v = volcanoNear(x, z);
      const d = v ? Math.sqrt((v.cx - x) ** 2 + (v.cz - z) ** 2) : 999;
      c.topBlock = n > 0.3 ? "minecraft:magma" : n > -0.2 ? "minecraft:basalt" : "minecraft:blackstone";
      c.subBlock = "minecraft:blackstone";
      c.stone = "minecraft:blackstone";
      if (n < -0.55) c.topBlock = "pv:cendre";
      if (v && d < 6) c.fluid = { block: "minecraft:lava", upTo: top + 3 };
      else if (n > 0.62) c.fluid = { block: "minecraft:lava", upTo: top };
      break;
    }
    case "recif":
      c.topBlock = n > 0.2 ? "minecraft:sand" : n > -0.3 ? "minecraft:gravel" : "minecraft:clay";
      c.subBlock = "minecraft:sand";
      break;
  }
  // sommets enneigés et falaises nues
  if (top > 118 && biome !== "volcan") {
    c.topBlock = "minecraft:snow";
    c.subBlock = "minecraft:packed_ice";
  } else if (top > 96 && biome !== "volcan" && biome !== "toundra") {
    c.topBlock = n > 0 ? "pv:roche_primitive" : "minecraft:stone";
    c.subBlock = "pv:roche_primitive";
  }
  if (!c.fluid && top < SEA) {
    c.fluid = { block: "minecraft:water", upTo: SEA };
    if (biome === "toundra") c.iceTop = true;
    if (biome !== "recif" && biome !== "marais") {
      c.topBlock = "minecraft:sand";
    }
  }
  return c;
}

export interface Deco {
  kind: "structure" | "block" | "pool" | "mob";
  id: string;
  x: number;
  y: number;
  z: number;
}

/** Décorations d'un tronçon de 16x16 (positions absolues). */
export function decorations(cx: number, cz: number): Deco[] {
  const out: Deco[] = [];
  const bx = cx * 16, bz = cz * 16;
  const b = biomeAt(bx + 8, bz + 8);
  const r = (i: number) => hash2(cx * 97 + i, cz * 131 - i, 4242);
  const spot = (i: number) => {
    const x = bx + 2 + Math.floor(r(i) * 12);
    const z = bz + 2 + Math.floor(r(i + 500) * 12);
    const col = column(x, z);
    return { x, z, col };
  };
  const push = (kind: Deco["kind"], id: string, i: number, onLand = true) => {
    const s = spot(i);
    if (onLand && s.col.fluid) return;
    out.push({ kind, id, x: s.x, y: s.col.top + 1, z: s.z });
  };
  let i = 1;
  if (b === "jungle") {
    const n = 2 + Math.floor(r(0) * 3);
    for (let k = 0; k < n; k++) push("structure", "pv:arbre_fougere_" + (1 + Math.floor(r(i + 7) * 3)), i++);
    for (let k = 0; k < 10; k++) push("block", r(i + 3) < 0.15 ? "pv:fleur_ambre" : "pv:fougere_geante", i++);
    if (r(900) < 0.12) push("pool", "pv:seve", i++);
    if (r(901) < 0.05) push("structure", "pv:autel", i++);
    if (r(902) < 0.06) push("structure", "pv:nid", i++);
    if (r(907) < 0.3) push("structure", "pv:arbre_ambre_" + (1 + Math.floor(r(908) * 2)), i++);
    if (r(909) < 0.025) push("structure", "pv:temple_ambre", i++);
  } else if (b === "plaines") {
    if (r(0) < 0.35) push("structure", "pv:arbre_fougere_1", i++);
    for (let k = 0; k < 14; k++) push("block", r(i + 3) < 0.1 ? "pv:fleur_ambre" : r(i + 4) < 0.5 ? "minecraft:tall_grass" : "minecraft:short_grass", i++);
    if (r(903) < 0.1) push("structure", "pv:nid", i++);
    if (r(904) < 0.04) push("structure", "pv:squelette", i++);
    if (r(910) < 0.02) push("structure", "pv:temple_ambre", i++);
  } else if (b === "marais") {
    for (let k = 0; k < 6; k++) push("block", "pv:fougere_geante", i++);
    if (r(905) < 0.3) push("structure", "pv:arbre_fougere_2", i++);
    if (r(906) < 0.15) push("structure", "pv:squelette", i++);
  } else if (b === "toundra") {
    if (r(0) < 0.5) push("structure", "pv:pin_givre", i++);
    if (r(1) < 0.25) push("structure", "pv:pin_givre", i++);
  } else if (b === "volcan") {
    if (r(0) < 0.18) push("structure", "pv:cone", i++);
    for (let k = 0; k < 3; k++) push("block", "minecraft:fire", i++);
  } else if (b === "recif") {
    for (let k = 0; k < 6; k++) {
      const s = spot(i++);
      if (s.col.fluid && s.col.fluid.block === "minecraft:water" && s.col.top < SEA - 2) {
        const corals = ["minecraft:tube_coral_block", "minecraft:brain_coral_block", "minecraft:fire_coral_block", "minecraft:horn_coral_block"];
        out.push({ kind: "block", id: corals[Math.floor(r(i + 40) * corals.length)], x: s.x, y: s.col.top, z: s.z });
        out.push({ kind: "block", id: "minecraft:seagrass", x: s.x + 1, y: s.col.top + 1, z: s.z });
      }
    }
  }
  return out;
}

/** Filons de minerai d'un tronçon : positions absolues + taille. */
export function ores(cx: number, cz: number, top: number): { id: string; x: number; y: number; z: number; s: number }[] {
  const out: { id: string; x: number; y: number; z: number; s: number }[] = [];
  const r = (i: number) => hash2(cx * 53 + i, cz * 71 - i, 999);
  const table: [string, number, number, number, number][] = [
    // bloc, nombre, ymin, ymax, taille
    ["pv:minerai_ambre", 3, 8, 70, 2],
    ["pv:minerai_ossidrite", 3, 4, 40, 2],
    ["pv:fossile_primitif", 2, 20, 60, 1],
    ["minecraft:coal_ore", 4, 10, 70, 2],
    ["minecraft:iron_ore", 3, 4, 50, 1],
  ];
  let i = 0;
  for (const [id, n, ymin, ymax, s] of table) {
    for (let k = 0; k < n; k++) {
      i++;
      const y = Math.floor(ymin + r(i) * (Math.min(ymax, top - 5) - ymin));
      if (y < 2) continue;
      out.push({ id, x: cx * 16 + 1 + Math.floor(r(i + 300) * 13), y, z: cz * 16 + 1 + Math.floor(r(i + 600) * 13), s });
    }
  }
  // cœur d'éclipsium : 1 tronçon sur 5, tout au fond (y 2 à 10)
  if (r(777) < 0.2) out.push({ id: "pv:minerai_eclipsium_primitif", x: cx * 16 + 2 + Math.floor(r(778) * 12), y: 2 + Math.floor(r(779) * 9), z: cz * 16 + 2 + Math.floor(r(780) * 12), s: 1 });
  return out;
}

/** Mobs à faire apparaître selon le biome (poids). */
export const SPAWNS: Record<Biome, [string, number, number][]> = {
  // id, poids, taille du groupe max
  jungle: [["pv:ankylo", 2, 2], ["pv:colossaure", 2, 2], ["pv:pique_dos", 3, 2], ["pv:griffe_vive", 3, 3], ["pv:libellule", 4, 3], ["pv:trilobite", 2, 2]],
  plaines: [["pv:ankylo", 2, 2], ["pv:cornebrume", 4, 3], ["pv:colossaure", 2, 2], ["pv:griffe_vive", 3, 4], ["pv:pteronce", 2, 2], ["pv:libellule", 2, 2]],
  marais: [["pv:croc_marais", 4, 2], ["pv:libellule", 4, 3], ["pv:trilobite", 3, 3], ["pv:pique_dos", 1, 1]],
  volcan: [["pv:griffe_vive", 2, 3], ["pv:pteronce", 3, 2], ["pv:trilobite", 1, 2]],
  toundra: [["pv:laineux", 5, 3], ["pv:griffe_vive", 1, 2], ["pv:pteronce", 1, 1]],
  recif: [["pv:ichtyo", 3, 3], ["pv:ammonite", 5, 4], ["pv:mosaure", 2, 1], ["pv:pteronce", 2, 2]],
};

export function pickSpawn(b: Biome, r: number): [string, number] {
  const list = SPAWNS[b];
  const total = list.reduce((s, e) => s + e[1], 0);
  let t = r * total;
  for (const [id, w, g] of list) {
    if ((t -= w) <= 0) return [id, g];
  }
  return [list[0][0], list[0][2]];
}

// ------------------------------------------------------------------ grottes
export interface Sphere { x: number; y: number; z: number; r: number }

/** Galeries (vers de terre) qui naissent dans le tronçon (sx, sz). Déterministe. */
function wormsFrom(sx: number, sz: number): Sphere[] {
  const out: Sphere[] = [];
  const r = (i: number) => hash2(sx * 191 + i, sz * 233 - i, 7171);
  const n = r(0) < 0.55 ? 1 + Math.floor(r(1) * 2) : 0;
  for (let w = 0; w < n; w++) {
    let x = sx * 16 + r(10 + w) * 16, z = sz * 16 + r(20 + w) * 16;
    let y = 8 + r(30 + w) * 44;
    let yaw = r(40 + w) * Math.PI * 2, pitch = (r(50 + w) - 0.5) * 0.6;
    const len = 30 + Math.floor(r(60 + w) * 30);
    const big = r(70 + w) < 0.15;
    for (let k = 0; k < len; k++) {
      const rad = (big ? 3.2 : 1.6) + Math.sin(k * 0.3 + w) * 0.6;
      out.push({ x, y, z, r: rad });
      yaw += (hash2(sx + k * 7, sz - w * 13, 7272 + k) - 0.5) * 0.5;
      pitch = Math.max(-0.7, Math.min(0.7, pitch * 0.9 + (hash2(sx - k, sz + w, 7373 + k) - 0.5) * 0.3));
      x += Math.cos(yaw) * Math.cos(pitch) * 1.6;
      z += Math.sin(yaw) * Math.cos(pitch) * 1.6;
      y = Math.max(4, Math.min(90, y + Math.sin(pitch) * 1.6));
    }
  }
  return out;
}

/** Sphères de grotte qui touchent le tronçon (cx, cz), venant de lui et de ses voisins. */
export function cavesFor(cx: number, cz: number): Sphere[] {
  const out: Sphere[] = [];
  const x0 = cx * 16, z0 = cz * 16;
  for (let dx = -6; dx <= 6; dx++) for (let dz = -6; dz <= 6; dz++) {
    for (const s of wormsFrom(cx + dx, cz + dz)) {
      if (s.x + s.r < x0 || s.x - s.r > x0 + 16 || s.z + s.r < z0 || s.z - s.r > z0 + 16) continue;
      out.push(s);
    }
  }
  return out;
}

/** Ruines au trésor : 1 tronçon sur 40 environ, hors de l'eau. */
export function ruinIn(cx: number, cz: number): { x: number; z: number } | undefined {
  if (hash2(cx * 11, cz * 17, 8181) > 0.025) return undefined;
  const x = cx * 16 + 5, z = cz * 16 + 5;
  const c = column(x, z);
  if (c.fluid || c.biome === "recif") return undefined;
  return { x, z };
}
