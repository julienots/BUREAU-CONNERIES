// Détourage d'un dessin photographié sur papier.
// 1) estimation de la couleur du papier (par zones, robuste aux ombres)
// 2) pixels « encre » = plus sombres ou plus colorés que le papier local
// 3) fermeture morphologique, plus grande forme, formes voisines, trous bouchés
// 4) découpe recadrée avec balance des blancs.
var Segment = (function () {
  var MAXW = 1000, TEX = 640;

  function toCanvas(src, maxSide) {
    var w = src.naturalWidth || src.width, h = src.naturalHeight || src.height;
    var k = Math.min(1, maxSide / Math.max(w, h));
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    var g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, 0, 0, c.width, c.height);
    return c;
  }

  // Couleur du papier par cellule = moyenne des 30 % de pixels les plus clairs.
  function paperField(d, W, H) {
    var cs = Math.max(8, Math.round(Math.max(W, H) / 24));
    var gw = Math.ceil(W / cs), gh = Math.ceil(H / cs);
    var R = new Float32Array(gw * gh), G = new Float32Array(gw * gh), B = new Float32Array(gw * gh), L = new Float32Array(gw * gh);
    var hist = new Uint32Array(64);
    for (var gy = 0; gy < gh; gy++) for (var gx = 0; gx < gw; gx++) {
      hist.fill(0);
      var x0 = gx * cs, y0 = gy * cs, x1 = Math.min(W, x0 + cs), y1 = Math.min(H, y0 + cs), n = 0, x, y, i;
      for (y = y0; y < y1; y++) for (x = x0; x < x1; x++) {
        i = (y * W + x) * 4;
        hist[(d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) >> 2]++; n++;
      }
      var want = n * 0.3, acc = 0, th = 63;
      for (; th > 0; th--) { acc += hist[th]; if (acc >= want) break; }
      var sr = 0, sg = 0, sb = 0, c = 0;
      for (y = y0; y < y1; y++) for (x = x0; x < x1; x++) {
        i = (y * W + x) * 4;
        if (((d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) >> 2) >= th) { sr += d[i]; sg += d[i + 1]; sb += d[i + 2]; c++; }
      }
      var k = gy * gw + gx; c = Math.max(c, 1);
      R[k] = sr / c; G[k] = sg / c; B[k] = sb / c; L[k] = R[k] * 0.299 + G[k] * 0.587 + B[k] * 0.114;
    }
    // Les grandes zones coloriées assombrissent leur cellule : on propage le papier le plus clair des voisins.
    for (var pass = 0; pass < 2; pass++) {
      var R2 = R.slice(), G2 = G.slice(), B2 = B.slice(), L2 = L.slice();
      for (gy = 0; gy < gh; gy++) for (gx = 0; gx < gw; gx++) {
        var best = gy * gw + gx;
        for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
          var nx = gx + dx, ny = gy + dy;
          if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
          var q = ny * gw + nx;
          if (L[q] > L[best] * 1.04) best = q;
        }
        var me = gy * gw + gx;
        R2[me] = R[best]; G2[me] = G[best]; B2[me] = B[best]; L2[me] = L[best];
      }
      R = R2; G = G2; B = B2; L = L2;
    }
    return { cs: cs, gw: gw, gh: gh, R: R, G: G, B: B };
  }

  function sampleField(f, x, y, out) {
    var fx = Math.min(f.gw - 1.001, Math.max(0, x / f.cs - 0.5)), fy = Math.min(f.gh - 1.001, Math.max(0, y / f.cs - 0.5));
    var x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
    var x1 = Math.min(f.gw - 1, x0 + 1), y1 = Math.min(f.gh - 1, y0 + 1);
    var a = y0 * f.gw + x0, b = y0 * f.gw + x1, c = y1 * f.gw + x0, e = y1 * f.gw + x1;
    out[0] = (f.R[a] * (1 - tx) + f.R[b] * tx) * (1 - ty) + (f.R[c] * (1 - tx) + f.R[e] * tx) * ty;
    out[1] = (f.G[a] * (1 - tx) + f.G[b] * tx) * (1 - ty) + (f.G[c] * (1 - tx) + f.G[e] * tx) * ty;
    out[2] = (f.B[a] * (1 - tx) + f.B[b] * tx) * (1 - ty) + (f.B[c] * (1 - tx) + f.B[e] * tx) * ty;
  }

  // Dilatation / érosion carrée séparable.
  function morph(m, W, H, r, dilate) {
    var tmp = new Uint8Array(W * H), out = new Uint8Array(W * H), x, y, k, v;
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      v = dilate ? 0 : 1;
      for (k = -r; k <= r; k++) {
        var xx = x + k; if (xx < 0 || xx >= W) { if (!dilate) { v = 0; break; } continue; }
        if (dilate) { if (m[y * W + xx]) { v = 1; break; } } else if (!m[y * W + xx]) { v = 0; break; }
      }
      tmp[y * W + x] = v;
    }
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      v = dilate ? 0 : 1;
      for (k = -r; k <= r; k++) {
        var yy = y + k; if (yy < 0 || yy >= H) { if (!dilate) { v = 0; break; } continue; }
        if (dilate) { if (tmp[yy * W + x]) { v = 1; break; } } else if (!tmp[yy * W + x]) { v = 0; break; }
      }
      out[y * W + x] = v;
    }
    return out;
  }

  function components(m, W, H) {
    var lab = new Int32Array(W * H), comps = [], stack = new Int32Array(W * H), id = 0;
    var bord = Math.max(2, Math.round(Math.min(W, H) * 0.006));
    for (var s = 0; s < W * H; s++) {
      if (!m[s] || lab[s]) continue;
      id++;
      var c = { id: id, area: 0, x0: W, y0: H, x1: 0, y1: 0, border: 0 };
      var sp = 0; stack[sp++] = s; lab[s] = id;
      while (sp) {
        var p = stack[--sp], x = p % W, y = (p / W) | 0;
        c.area++;
        if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x; if (y < c.y0) c.y0 = y; if (y > c.y1) c.y1 = y;
        if (x < bord || y < bord || x >= W - bord || y >= H - bord) c.border++;
        if (x > 0 && m[p - 1] && !lab[p - 1]) { lab[p - 1] = id; stack[sp++] = p - 1; }
        if (x < W - 1 && m[p + 1] && !lab[p + 1]) { lab[p + 1] = id; stack[sp++] = p + 1; }
        if (y > 0 && m[p - W] && !lab[p - W]) { lab[p - W] = id; stack[sp++] = p - W; }
        if (y < H - 1 && m[p + W] && !lab[p + W]) { lab[p + W] = id; stack[sp++] = p + W; }
      }
      comps.push(c);
    }
    return { lab: lab, comps: comps };
  }

  function fillHoles(m, W, H) {
    var out = new Uint8Array(W * H), stack = new Int32Array(W * H), sp = 0, i;
    var push = function (p) { if (!m[p] && !out[p]) { out[p] = 1; stack[sp++] = p; } };
    for (i = 0; i < W; i++) { push(i); push((H - 1) * W + i); }
    for (i = 0; i < H; i++) { push(i * W); push(i * W + W - 1); }
    while (sp) {
      var p = stack[--sp], x = p % W;
      if (x > 0) push(p - 1); if (x < W - 1) push(p + 1);
      if (p >= W) push(p - W); if (p < W * (H - 1)) push(p + W);
    }
    for (i = 0; i < W * H; i++) out[i] = out[i] ? 0 : 1;
    return out;
  }

  // sens : 0..1 (sensibilité aux traits clairs)
  function run(src, sens) {
    if (sens == null) sens = 0.5;
    var work = toCanvas(src, MAXW), W = work.width, H = work.height;
    var g = work.getContext('2d', { willReadFrequently: true });
    var img = g.getImageData(0, 0, W, H), d = img.data;
    var f = paperField(d, W, H), bg = [0, 0, 0];
    var tL = 0.34 - 0.24 * sens, tC = 0.44 - 0.26 * sens;
    var ink = new Uint8Array(W * H), norm = new Float32Array(W * H * 3);
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
      var p = y * W + x, i = p * 4;
      sampleField(f, x, y, bg);
      var r = d[i] / Math.max(bg[0], 30), gg = d[i + 1] / Math.max(bg[1], 30), b = d[i + 2] / Math.max(bg[2], 30);
      norm[p * 3] = r; norm[p * 3 + 1] = gg; norm[p * 3 + 2] = b;
      var lum = r * 0.299 + gg * 0.587 + b * 0.114;
      var chroma = Math.max(r, gg, b) - Math.min(r, gg, b);
      if (1 - lum > tL || chroma > tC) ink[p] = 1;
    }
    var rad = Math.max(1, Math.round(Math.max(W, H) / 350));
    var closed = morph(morph(ink, W, H, rad, true), W, H, rad, false);
    var cc = components(closed, W, H);
    var main = null;
    cc.comps.forEach(function (c) {
      var bw = c.x1 - c.x0, bh = c.y1 - c.y0;
      var hugsFrame = c.border > 0 && (bw > W * 0.9 || bh > H * 0.9 || c.border > 40);
      c.ok = !hugsFrame && c.area > 12;
      if (c.ok && (!main || c.area > main.area)) main = c;
    });
    var preview = makePreview(work, ink, null);
    if (!main || main.area < W * H * 0.0015) {
      return { error: 'Je ne trouve pas de dessin. Essaie avec un feutre plus foncé, une feuille entière bien éclairée, ou monte la sensibilité.', preview: preview };
    }
    var mw = main.x1 - main.x0, mh = main.y1 - main.y0;
    var ex0 = main.x0 - mw * 0.18, ex1 = main.x1 + mw * 0.18, ey0 = main.y0 - mh * 0.12, ey1 = main.y1 + mh * 0.12;
    var keepIds = {};
    cc.comps.forEach(function (c) {
      if (c === main) { keepIds[c.id] = 1; return; }
      if (!c.ok || c.area < Math.max(20, main.area * 0.01)) return;
      if (c.x1 < ex0 || c.x0 > ex1 || c.y1 < ey0 || c.y0 > ey1) return;
      keepIds[c.id] = 1;
    });
    var keep = new Uint8Array(W * H), bx0 = W, by0 = H, bx1 = 0, by1 = 0;
    for (var q = 0; q < W * H; q++) if (keepIds[cc.lab[q]]) {
      keep[q] = 1; var qx = q % W, qy = (q / W) | 0;
      if (qx < bx0) bx0 = qx; if (qx > bx1) bx1 = qx; if (qy < by0) by0 = qy; if (qy > by1) by1 = qy;
    }
    var filled = morph(fillHoles(keep, W, H), W, H, 1, true);
    preview = makePreview(work, ink, filled);

    // Découpe recadrée
    var bw = bx1 - bx0 + 1, bh = by1 - by0 + 1, mg = Math.round(Math.max(bw, bh) * 0.04) + 2;
    var cx0 = Math.max(0, bx0 - mg), cy0 = Math.max(0, by0 - mg), cx1 = Math.min(W - 1, bx1 + mg), cy1 = Math.min(H - 1, by1 + mg);
    var cw = cx1 - cx0 + 1, ch = cy1 - cy0 + 1;
    var full = document.createElement('canvas'); full.width = cw; full.height = ch;
    var fg = full.getContext('2d'), out = fg.createImageData(cw, ch), o = out.data;
    for (y = 0; y < ch; y++) for (x = 0; x < cw; x++) {
      var sp = (y + cy0) * W + (x + cx0), op = (y * cw + x) * 4;
      if (!filled[sp]) continue;
      // balance des blancs + léger renforcement du contraste des traits
      for (var k = 0; k < 3; k++) {
        var v = norm[sp * 3 + k];
        v = v > 0.9 ? 1 : Math.pow(v / 0.9, 1.25);
        o[op + k] = Math.max(0, Math.min(255, v * 250));
      }
      o[op + 3] = 255;
    }
    fg.putImageData(out, 0, 0);
    var k2 = Math.min(1, TEX / Math.max(cw, ch)) * Math.min(2, Math.max(1, 360 / Math.max(cw, ch)));
    var cut = document.createElement('canvas');
    cut.width = Math.max(8, Math.round(cw * k2)); cut.height = Math.max(8, Math.round(ch * k2));
    var cg = cut.getContext('2d'); cg.imageSmoothingQuality = 'high';
    cg.drawImage(full, 0, 0, cut.width, cut.height);
    var tall = bh / bw;
    return { cut: cut, preview: preview, ratio: tall };
  }

  function makePreview(work, ink, filled) {
    var W = work.width, H = work.height;
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var g = c.getContext('2d'); g.drawImage(work, 0, 0);
    var im = g.getImageData(0, 0, W, H), d = im.data;
    for (var p = 0; p < W * H; p++) {
      var i = p * 4;
      if (filled && !filled[p]) { d[i] = d[i] * 0.45 + 120; d[i + 1] = d[i + 1] * 0.45 + 115; d[i + 2] = d[i + 2] * 0.45 + 110; }
      if (ink[p] && (!filled || filled[p])) { d[i] = 226; d[i + 1] = 84; d[i + 2] = 59; }
    }
    g.putImageData(im, 0, 0);
    return c;
  }

  return { run: run, toCanvas: toCanvas };
})();
