// Test hors-jeu du générateur : répartition des biomes, hauteurs, déterminisme, carte PNG (PPM).
import { biomeAt, heightAt, column, decorations, ores, SEA } from "../dist/terrain.js";
import { writeFileSync } from "fs";
const N = 512, STEP = 8;
const counts = {}; let minH = 999, maxH = -999, fails = 0;
const colors = { jungle: [70,120,40], plaines: [200,180,100], marais: [70,70,40], volcan: [150,50,20], toundra: [230,240,250], recif: [40,140,170] };
const img = Buffer.alloc(N * N * 3);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const x = (i - N / 2) * STEP, z = (j - N / 2) * STEP;
  const b = biomeAt(x, z); counts[b] = (counts[b] || 0) + 1;
  const h = heightAt(x, z); minH = Math.min(minH, h); maxH = Math.max(maxH, h);
  const c = colors[b]; const s = Math.max(0.5, Math.min(1.3, 0.6 + (h - 40) / 80));
  const col = column(x, z);
  const w = col.fluid && col.fluid.block === "minecraft:water";
  for (let k = 0; k < 3; k++) img[(j * N + i) * 3 + k] = Math.min(255, (w ? [40,90,200][k] * 0.5 + c[k] * 0.5 : c[k]) * s);
}
writeFileSync("test/carte.ppm", Buffer.concat([Buffer.from(`P6 ${N} ${N} 255\n`), img]));
const tot = N * N;
for (const k in counts) console.log(k.padEnd(8), (100 * counts[k] / tot).toFixed(1) + "%");
console.log("hauteur min/max", minH, maxH, "mer", SEA);
if (minH < 2 || maxH > 300) { console.log("ÉCHEC hauteurs"); fails++; }
if (Object.keys(counts).length !== 6) { console.log("ÉCHEC : biome manquant"); fails++; }
for (const k in counts) if (counts[k] / tot < 0.04) { console.log("ÉCHEC : biome trop rare", k); fails++; }
if (heightAt(123, -456) !== heightAt(123, -456)) { console.log("ÉCHEC déterminisme"); fails++; }
let deco = 0, ore = 0;
for (let cx = -20; cx < 20; cx++) for (let cz = -20; cz < 20; cz++) { deco += decorations(cx, cz).length; ore += ores(cx, cz, 60).length; }
console.log("décorations /tronçon", (deco / 1600).toFixed(1), "filons /tronçon", (ore / 1600).toFixed(1));
let t = Date.now(); for (let k = 0; k < 256 * 50; k++) column(k % 16 + 1000, Math.floor(k / 16)); 
console.log("temps calcul 50 tronçons", Date.now() - t, "ms");
process.exit(fails ? 1 : 0);
