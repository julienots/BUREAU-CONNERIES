// Coupe verticale du terrain de Primévale (surface, eau, grottes) -> test/coupe.ppm
import { column, cavesFor, SEA } from "../dist/terrain.js";
import { writeFileSync } from "fs";
const W = 640, H = 230, Z0 = Number(process.argv[2] ?? 300), X0 = Number(process.argv[3] ?? -200);
const img = Buffer.alloc(W * H * 3);
const sph = new Map();
for (let i = 0; i < W; i++) {
  const x = X0 + i, cx = Math.floor(x / 16), cz = Math.floor(Z0 / 16);
  if (!sph.has(cx)) sph.set(cx, cavesFor(cx, cz));
  const col = column(x, Z0);
  for (let y = 0; y < H; y++) {
    let c = [150, 200, 235];
    if (y <= col.top) {
      c = y === col.top ? [90, 140, 60] : y > col.top - 4 ? [110, 80, 50] : [107, 86, 68];
      if (col.biome === "toundra" || col.topBlock === "minecraft:snow") if (y === col.top) c = [240, 245, 250];
      if (col.biome === "volcan") c = y === col.top ? [60, 40, 35] : [40, 35, 35];
      if (y < col.top - 3 && sph.get(cx).some((s) => (s.x - x) ** 2 / s.r ** 2 + (s.y - y) ** 2 / s.r ** 2 + (s.z - Z0) ** 2 / s.r ** 2 <= 1.3)) c = y <= 6 ? [230, 90, 20] : [25, 22, 20];
      if (y === 0) c = [20, 18, 16];
    } else if (col.fluid && y <= col.fluid.upTo) c = col.fluid.block.includes("lava") ? [230, 90, 20] : [50, 100, 200];
    const o = ((H - 1 - y) * W + i) * 3;
    img[o] = c[0]; img[o + 1] = c[1]; img[o + 2] = c[2];
  }
}
writeFileSync("test/coupe.ppm", Buffer.concat([Buffer.from(`P6 ${W} ${H} 255\n`), img]));
