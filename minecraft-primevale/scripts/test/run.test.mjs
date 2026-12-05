// Charge le vrai script compilé avec l'imitation de l'API, déclenche le démarrage,
// puis génère un tronçon de Primévale et vérifie le résultat.
import { cpSync, mkdirSync, rmSync } from "fs";
const T = new URL("./.tmp/", import.meta.url).pathname;
rmSync(T, { recursive: true, force: true });
mkdirSync(T + "node_modules", { recursive: true });
cpSync(new URL("./mock/", import.meta.url).pathname, T + "node_modules", { recursive: true });
cpSync(new URL("../dist/", import.meta.url).pathname, T + "scripts", { recursive: true });
const mc = await import(T + "node_modules/@minecraft/server/index.js");
await import(T + "scripts/main.js");
let fails = 0;
const ok = (c, m) => { console.log((c ? "  ok  " : "  ÉCHEC ") + m); if (!c) fails++; };
// 1) démarrage : enregistrements
const reg = { blocks: [], items: [], dims: [], cmds: [] };
for (const cb of mc.calls.startup) cb({
  dimensionRegistry: { registerCustomDimension: (id) => reg.dims.push(id) },
  blockComponentRegistry: { registerCustomComponent: (n) => reg.blocks.push(n) },
  itemComponentRegistry: { registerCustomComponent: (n) => reg.items.push(n) },
  customCommandRegistry: { registerCommand: (d) => reg.cmds.push(d.name) },
});
ok(reg.dims.includes("pv:primevale") && reg.dims.includes("pv:geant"), "dimensions déclarées : " + reg.dims.join(", "));
ok(["pv:minerai", "pv:cuve", "pv:liquide", "pv:station", "pv:enclume", "pv:garde", "pv:tourelle", "pv:collecteur", "pv:piege", "pv:autel", "pv:broyeur", "pv:reparation", "pv:puits", "pv:poubelle", "pv:marmite", "pv:arroseur"].every((n) => reg.blocks.includes(n)), "composants de blocs : " + reg.blocks.join(", "));
ok(["pv:briquet", "pv:codex", "pv:seau", "pv:fiole", "pv:cor", "pv:oeuf", "pv:brulant", "pv:marteau", "pv:sac", "pv:bourse", "pv:rappel", "pv:elixir", "pv:rosee", "pv:miel", "pv:engrais", "pv:planeur", "pv:porte", "pv:four", "pv:soin", "pv:boire", "pv:remplir", "pv:bombe", "pv:ragout"].every((n) => reg.items.includes(n)), "composants d'objets : " + reg.items.join(", "));
ok(reg.cmds.includes("pv:codex"), "commande /pv:codex");
// 2) chargement du monde : toutes les boucles démarrent sans erreur
for (const cb of mc.calls.subs["world.worldLoad"] || []) cb({});
ok(mc.calls.intervals.length >= 11, `boucles actives : ${mc.calls.intervals.length}`);
for (const [f] of mc.calls.intervals) f();
ok(true, "un passage de chaque boucle sans joueur : aucune exception");
// 3) génération d'un tronçon
const dim = await import(T + "scripts/dimension.js");
const terrain = await import(T + "scripts/terrain.js");
for (const [cx, cz] of [[0, 0], [40, -12], [-25, 30]]) {
  dim.request(cx, cz, true);
  let steps = 0;
  while (mc.calls.jobs.length) {
    const g = mc.calls.jobs.shift();
    for (let r = g.next(); !r.done; r = g.next()) steps++;
    for (const [f] of mc.calls.timeouts.splice(0)) f();
  }
  const done = dim.chunkState(mc.world.getDimension(), cx, cz);
  ok(done === true, `tronçon (${cx},${cz}) généré en ${steps} étapes, biome ${terrain.biomeAt(cx * 16 + 8, cz * 16 + 8)}`);
  let good = 0;
  for (let i = 0; i < 16; i++) {
    const x = cx * 16 + i, z = cz * 16 + ((i * 7) % 16);
    const col = terrain.column(x, z);
    const top = mc.blocks.get(`${x},${col.top},${z}`)?.type.id;
    if (top === col.topBlock || (col.fluid && top === col.fluid.block)) good++;
  }
  ok(good >= 15, `surface conforme au générateur (${good}/16)`);
}
ok(mc.placed.length > 0, `structures posées : ${[...new Set(mc.placed)].join(", ")}`);
// 4) portail : cadre 4x5 en pierre d'écho, allumé au briquet
const portal = await import(T + "scripts/portal.js");
const D = mc.world.getDimension();
const X = 1000, Y = 100, Z = 1000;
for (let dx = 0; dx <= 3; dx++) for (let dy = 0; dy <= 4; dy++)
  if (dx === 0 || dx === 3 || dy === 0 || dy === 4) D.getBlock({ x: X + dx, y: Y + dy, z: Z }).setType("pv:pierre_echo");
const msgs = [];
const player = { onScreenDisplay: { setActionBar: (m) => msgs.push(m), setTitle() {} }, getDynamicProperty() {}, setDynamicProperty() {}, playSound() {} };
const lit = portal.tryIgnite(player, D.getBlock({ x: X + 1, y: Y, z: Z }), { x: 0, y: 1, z: 0 });
let n = 0;
for (let dx = 1; dx <= 2; dx++) for (let dy = 1; dy <= 3; dy++) if (D.getBlock({ x: X + dx, y: Y + dy, z: Z }).typeId === "pv:portail") n++;
ok(lit && n === 6, `portail allumé : ${n}/6 blocs de portail`);
// cadre ouvert : doit refuser
D.getBlock({ x: X + 3, y: Y + 2, z: Z }).setType("minecraft:air");
portal.breakPortalAround(D, { x: X + 3, y: Y + 2, z: Z });
const left = [1, 2].flatMap((dx) => [1, 2, 3].map((dy) => D.getBlock({ x: X + dx, y: Y + dy, z: Z }).typeId)).filter((t) => t === "pv:portail").length;
ok(left === 0, "casser le cadre éteint le portail");
ok(!portal.tryIgnite(player, D.getBlock({ x: X + 1, y: Y, z: Z }), { x: 0, y: 1, z: 0 }), "cadre ouvert : refusé avec message");
// 5) enchantements runiques (stockés dans la description de l'objet)
const ench = await import(T + "scripts/enchants.js");
const sword = new mc.ItemStack("minecraft:diamond_sword"); sword.tags = ["minecraft:is_sword"];
sword.setLore(["Une vieille lame"]);
ench.setEnchant(sword, "vampirisme", 1); ench.setEnchant(sword, "foudre", 1); ench.setEnchant(sword, "vampirisme", 2);
const e = ench.enchantsOf(sword);
ok(e.vampirisme === 2 && e.foudre === 1 && sword.getLore().includes("Une vieille lame"), "lore : " + sword.getLore().join(" | ").replace(/\u00A7./g, ""));
ok(ench.cibleOf(sword).join() === "arme", "épée = arme");
const boots = new mc.ItemStack("pv:bottes_eclipsium");
ok(ench.cibleOf(boots).join() === "bottes", "bottes d'éclipsium = bottes");
// 6) marteau : 3 x 3 face au joueur
const items = await import(T + "scripts/items.js");
const cmds = [];
for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) D.getBlock({ x: 2000 + dx, y: 50 + dy, z: 2000 }).setType("minecraft:stone");
D.getBlock({ x: 2000, y: 51, z: 2000 }).setType("minecraft:bedrock");
const miner = { dimension: D, getRotation: () => ({ x: 0, y: 0 }), getViewDirection: () => ({ x: 0, y: 0, z: 1 }), runCommand: (c) => { cmds.push(c); return {}; }, getGameMode: () => "Survival",
  getComponent: () => undefined, selectedSlotIndex: 0, location: { x: 2000, y: 50, z: 1997 } };
const pick = new mc.ItemStack("pv:marteau_fer"); pick.tags = ["minecraft:is_pickaxe", "pv:marteau"];
items.hammer(miner, { x: 2000, y: 50, z: 2000 }, pick);
ok(cmds.length === 7 && cmds.every((c) => c.endsWith("air destroy")), `marteau : ${cmds.length} blocs autour (bedrock épargnée)`);
// 7) sacs : un objet garde nom, description, quantité à travers la sauvegarde
const sacs = await import(T + "scripts/sacs.js");
const it = new mc.ItemStack("minecraft:diamond_sword", 1); it.nameTag = "Excalibur"; it.setLore(["\u00A7r\u00A7d\u2726 Foudre II"]);
const back = sacs.unpack(JSON.parse(JSON.stringify(sacs.pack(it))));
ok(back.typeId === it.typeId && back.nameTag === "Excalibur" && back.getLore()[0].includes("Foudre"), "sac/réserve : objet restauré à l'identique (nom, enchantement runique)");
ok(sacs.RESERVE_CASES === 9 && sacs.PRIX === 10, "réserve : 9 cases à 10 fer");
// 8) oiseaux : un vol en V apparaît haut dans le ciel et avance
const pl = { id: "p1", dimension: { ...mc.world.getDimension(), id: "minecraft:overworld" }, location: { x: 0, y: 64, z: 0 }, name: "test", getComponent: () => undefined, getDynamicProperty: () => undefined, setDynamicProperty() {}, onScreenDisplay: { setActionBar() {} }, playSound() {} };
mc.world.getAllPlayers = () => [pl];
const before = mc.spawned.length;
const spawnLoop = mc.calls.intervals.filter(([, t]) => t === 100).map(([f]) => f);
for (let k = 0; k < 40 && mc.spawned.length === before; k++) spawnLoop.forEach((f) => f());
const birds = mc.spawned.slice(before).filter((x) => ["pv:hirondelle", "pv:corbeau", "pv:mouette"].includes(x));
ok(birds.length >= 5 && birds.length <= 9, `vol d'oiseaux : ${birds.length} ${birds[0]}`);
// 9) marteau mythique 5x5x3 et grottes
cmds.length = 0;
for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) for (let dz = 0; dz < 3; dz++) D.getBlock({ x: 3000 + dx, y: 50 + dy, z: 3000 + dz }).setType("minecraft:stone");
miner.getViewDirection = () => ({ x: 0, y: 0, z: 1 });
items.hammer(miner, { x: 3000, y: 50, z: 3000 }, pick, 5, 3);
ok(cmds.length === 74, `marteau 5x5x3 : ${cmds.length} blocs autour`);
cmds.length = 0;
items.hammer(miner, { x: 3000, y: 50, z: 3000 }, pick, 4, 1);
ok(cmds.length === 15, `marteau 4x4 : ${cmds.length} blocs autour`);
let air = 0;
for (let x = 40 * 16; x < 41 * 16; x++) for (let z = -12 * 16; z < -11 * 16; z++) {
  const top = terrain.column(x, z).top;
  for (let y = 2; y < top - 6; y++) if (!mc.blocks.get(`${x},${y},${z}`)) air++;
}
let spheres = 0; for (let cx = 0; cx < 8; cx++) spheres += terrain.cavesFor(cx, 0).length;
let lava = 0; for (let x = 40 * 16; x < 41 * 16; x++) for (let z = -12 * 16; z < -11 * 16; z++) for (let y = 1; y <= 6; y++) if (mc.blocks.get(`${x},${y},${z}`)?.type.id === 'minecraft:lava') lava++;
ok(spheres > 0 && air > 50, `grottes : ${spheres} sphères sur 8 tronçons, ${air} blocs d'air sous terre et ${lava} de lave au fond du tronçon testé`);
// 10) enchantements spéciaux : réservés à l'autel, compatibles selon l'outil
const axe = new mc.ItemStack("minecraft:iron_axe"); axe.tags = ["minecraft:is_axe"];
ok(ench.compatible(axe, "abattage") && !ench.compatible(axe, "filon"), "Abattage sur hache, pas Filon");
ench.setEnchant(axe, "abattage", 1);
ok(ench.enchantsOf(axe).abattage === 1, "hache gravée : " + axe.getLore().join(" ").replace(/\u00A7./g, ""));
// 11) monde des Géants : génération d'une zone de 5 x 5 tronçons + portail en briques de lierre
const geant = await import(T + "scripts/geant.js");
const counts = {};
for (let cx = 20; cx < 25; cx++) for (let cz = 20; cz < 25; cz++) {
  dim.request(cx, cz, true, "pv:geant");
  while (mc.calls.jobs.length) { const g = mc.calls.jobs.shift(); for (let r = g.next(); !r.done; r = g.next()); for (const [f] of mc.calls.timeouts.splice(0)) f(); }
}
let maxY = 0;
for (const [k, v] of mc.blocks) {
  const [x, y, z] = k.split(",").map(Number);
  if (x < 320 || x >= 400 || z < 320 || z >= 400) continue;
  counts[v.type.id] = (counts[v.type.id] || 0) + 1;
  if (v.type.id !== "pv:socle") maxY = Math.max(maxY, y);
}
const giant = ["minecraft:raw_iron_block", "minecraft:raw_copper_block", "minecraft:raw_gold_block", "pv:tige_geante", "minecraft:mushroom_stem", "minecraft:oak_log", "pv:pollen", "pv:rosee"].map((id) => `${id.split(":")[1]}=${counts[id] || 0}`).join(" ");
ok((counts["pv:tige_geante"] || 0) > 200 && maxY > 85, `monde des Géants : ${giant}, plus haut bloc y=${maxY}`);
if (process.env.DUMP) { const out = []; for (const [k, v] of mc.blocks) { const [x, y, z] = k.split(",").map(Number); if (x >= 320 && x < 400 && z >= 320 && z < 400 && v.type.id !== "pv:socle" && y > 55) out.push([x, y, z, v.type.id]); } (await import("fs")).writeFileSync(process.env.DUMP, JSON.stringify(out)); }
const GX = 5000;
for (let dx = 0; dx <= 3; dx++) for (let dy = 0; dy <= 4; dy++)
  if (dx === 0 || dx === 3 || dy === 0 || dy === 4) D.getBlock({ x: GX + dx, y: 100 + dy, z: GX }).setType("pv:brique_lierre");
portal.tryIgnite(player, D.getBlock({ x: GX + 1, y: 100, z: GX }), { x: 0, y: 1, z: 0 });
ok(D.getBlock({ x: GX + 1, y: 102, z: GX }).typeId === "pv:portail_geant", "portail des Géants allumé dans un cadre en briques de lierre");
// 12) Porte des Âges : l'ouverture se remplit du voile (3 x 5), la fermeture le retire
const porte = await import(T + "scripts/porte.js");
const door = porte.spawnDoor(D, { x: 6000.5, y: 120, z: 6000.5 }, 0, false);
porte.openDoor(door, true);
let veilN = 0;
for (let dx = -1; dx <= 1; dx++) for (let dy = 0; dy < 5; dy++) if (D.getBlock({ x: 6000 + dx, y: 120 + dy, z: 6000 }).typeId === "pv:portail") veilN++;
ok(veilN === 15 && door.getProperty("pv:etat") === "ouverte", `porte ouverte : voile ${veilN}/15`);
porte.closeDoor(door);
let left2 = 0;
for (let dx = -1; dx <= 1; dx++) for (let dy = 0; dy < 5; dy++) if (D.getBlock({ x: 6000 + dx, y: 120 + dy, z: 6000 }).typeId === "pv:portail") left2++;
ok(left2 === 0 && door.getProperty("pv:etat") === "fermee", "porte refermée : voile retiré");
// 13) ciel de nuit : étoiles filantes / aurores sans aucun bloc modifié
mc.world.getTimeOfDay = () => 18000;
const skyPlayer = { ...pl, dimension: { ...mc.world.getDimension(), id: "minecraft:overworld", getPlayers: () => [skyPlayer] }, location: { x: 0, y: 70, z: 0 } };
mc.world.getAllPlayers = () => [skyPlayer];
const blocksBefore = mc.blocks.size;
mc.particles.length = 0;
const skyLoops = mc.calls.intervals.filter(([, t]) => t === 20).map(([f]) => f);
for (let k = 0; k < 60; k++) { mc.calls.currentTick = k * 20; skyLoops.forEach((f) => { try { f(); } catch {} }); for (const [f] of mc.calls.timeouts.splice(0)) f(); }
const kinds = [...new Set(mc.particles)].filter((x) => x.startsWith("pv:"));
ok(kinds.includes("pv:etoile") && mc.blocks.size === blocksBefore, `ciel de nuit : particules ${kinds.join(", ")} ; aucun bloc modifié`);
// 14) minerais dans une zone déjà explorée : un tronçon de pierre sans minerai Primévale en reçoit, une seule fois
const retro = await import(T + "scripts/retrofit.js");
const OW = { ...mc.world.getDimension(), id: "minecraft:overworld" };
const RC = 7000;
OW.fillBlocks(new mc.BlockVolume({ x: RC * 16, y: -60, z: RC * 16 }, { x: RC * 16 + 15, y: 200, z: RC * 16 + 15 }), mc.BlockPermutation.resolve("minecraft:stone"));
OW.fillBlocks(new mc.BlockVolume({ x: RC * 16, y: -60, z: RC * 16 }, { x: RC * 16 + 15, y: -1, z: RC * 16 + 15 }), mc.BlockPermutation.resolve("minecraft:deepslate"));
retro.retrofitChunkForTest(OW, RC, RC);
const oresIn = () => { const c = {}; for (const [k, v] of mc.blocks) { const [x] = k.split(",").map(Number); if (x >= RC * 16 && x < RC * 16 + 16 && v.type.id.startsWith("pv:")) c[v.type.id] = (c[v.type.id] || 0) + 1; } return c; };
const first = oresIn();
retro.retrofitChunkForTest(OW, RC, RC);
const second = oresIn();
ok(Object.keys(first).length >= 3 && JSON.stringify(first) === JSON.stringify(second), "filons ajoutés une seule fois : " + Object.entries(first).map(([k, v]) => k.replace("pv:", "") + "=" + v).join(" "));
// fours à plusieurs cases : 4 objets différents cuits en même temps
{
  const F = await import(T + "scripts/fours.js");
  const slots = new Array(9).fill(undefined);
  const c = { size: 9, getItem: (i) => slots[i], setItem: (i, v) => { slots[i] = v; } };
  const props = {};
  const e = { typeId: "pv:four_4", getDynamicProperty: (k) => props[k], setDynamicProperty: (k, v) => { props[k] = v; } };
  slots[0] = new mc.ItemStack("minecraft:raw_iron", 3); slots[1] = new mc.ItemStack("minecraft:sand", 2);
  slots[2] = new mc.ItemStack("minecraft:beef", 1); slots[3] = new mc.ItemStack("pv:viande_crue", 1);
  slots[4] = new mc.ItemStack("pv:briquette", 1);
  for (const s of slots) if (s) s.maxAmount = 64;
  for (let t = 0; t < 12; t++) F.cuire(e, c, 4, 10);
  ok(slots[5]?.typeId === "minecraft:iron_ingot" && slots[6]?.typeId === "minecraft:glass" && slots[7]?.typeId === "minecraft:cooked_beef" && slots[8]?.typeId === "pv:viande_cuite",
    `four quadruple : 4 cuissons en même temps -> ${slots.slice(5).map((s) => s?.typeId).join(", ")}`);
  ok(!slots[4] && props["pv:feu"] === 16, `briquette = 20 cuissons (reste ${props["pv:feu"]})`);
  ok(F.combustible("pv:charbon_ambre") === 64 && F.combustible("minecraft:coal") === 8, "charbon d'ambre = 8 x le charbon");
  const S = await import(T + "scripts/survie.js");
  ok(S.BUTINS["minecraft:pig"] && S.BUTINS["minecraft:spider"] && S.BUTINS["minecraft:creeper"], "butins en plus sur les mobs normaux");
  const U = await import(T + "scripts/utiles.js");
  ok(U.broyage("minecraft:raw_iron")?.[1] === 13 && U.broyage("pv:minerai_sanguinite")?.[0] === "pv:sanguinite_brute" && U.broyage("minecraft:white_wool")?.[0] === "minecraft:string", "broyeur : fer brut, minerai du mod, laine");
  ok(U.materiauReparation("pv:pioche_sanguinite") === "pv:lingot_sanguinite" && U.materiauReparation("minecraft:diamond_sword") === "minecraft:diamond" && U.materiauReparation("pv:casque_bois") === "#minecraft:planks", "établi de réparation : matériaux");
}
console.log(fails ? `${fails} échec(s)` : "TOUT EST OK");
rmSync(T, { recursive: true, force: true });
process.exit(fails ? 1 : 0);
