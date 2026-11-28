// Construit une police de test (anneaux et barres) et l'écrit dans tests/out/test.ttf
const fs = require('fs'); const path = require('path');
const { buildTTF } = require('../js/ttf.js');
const { vectorize, toTrueType } = require('../js/trace.js');
function ring(w, h, thick, bar) {
  const d = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (x - w / 2) / (w / 2 - 3), dy = (y - h / 2) / (h / 2 - 3), r = Math.hypot(dx, dy);
    if ((r < 1 && r > 1 - thick) || (bar && Math.abs(x - w / 2) < 4)) d[y * w + x] = 1;
  }
  return { w, h, data: d };
}
const glyphs = [{ name: '.notdef', advance: 500, contours: [] }, { name: 'space', unicode: 32, advance: 300, contours: [] },
  { name: 'space.v2', advance: 300, contours: [] }, { name: 'space.v3', advance: 300, contours: [] }];
const v1 = [1], v2 = [2], v3 = [3];
let stats = [];
for (const [ch, bar] of [['o', false], ['b', true]]) {
  const ids = [];
  for (let v = 0; v < 3; v++) {
    const m = ring(60 + v * 6, 60, 0.3, bar);
    const loops = vectorize(m, v - 1);
    const s = 500 / 60;
    const contours = toTrueType(loops, ([x, y]) => [x * s + 40, (60 - y) * s]);
    stats.push(ch + v + ':' + contours.length + 'c/' + contours.reduce((a, c) => a + c.length, 0) + 'p');
    ids.push(glyphs.length);
    glyphs.push({ name: ch + (v ? '.v' + (v + 1) : ''), unicode: v ? null : ch.charCodeAt(0), advance: (60 + v * 6) * s + 80, contours });
  }
  v1.push(ids[0]); v2.push(ids[1]); v3.push(ids[2]);
}
const buf = buildTTF({ family: 'Écriture Test', glyphs, ascender: 800, descender: -200, xHeight: 500, capHeight: 700, alternates: { v1, v2, v3 } });
fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'out', 'test.ttf'), Buffer.from(buf));
console.log(stats.join(' '), buf.byteLength, 'octets');
