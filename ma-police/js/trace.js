/* Ma Police — vectorisation d'une lettre.
 * masque binaire → épaississement / amincissement → flou → courbes de niveau (marching squares,
 * précision sous-pixel) → simplification → contours quadratiques TrueType lissés. */
(function (root) {
  'use strict';

  /** Dilate (n > 0) ou érode (n < 0) un masque, en alternant croix et carré (forme presque ronde). */
  function morph(m, w, h, n) {
    let cur = m;
    const grow = n > 0;
    for (let s = 0; s < Math.abs(n); s++) {
      const out = new Uint8Array(w * h);
      const square = s % 2 === 1;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          let v = cur[y * w + x];
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              if (!dx && !dy) continue;
              if (!square && dx && dy) continue;
              const xx = x + dx, yy = y + dy;
              const nv = xx < 0 || yy < 0 || xx >= w || yy >= h ? 0 : cur[yy * w + xx];
              v = grow ? (v | nv) : (v & nv);
            }
          }
          out[y * w + x] = v;
        }
      }
      cur = out;
    }
    return cur;
  }

  function blurField(m, w, h, r) {
    // champ flottant avec bordure vide de (r + 2) pixels
    const p = r + 2, W = w + 2 * p, H = h + 2 * p;
    let f = new Float32Array(W * H);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) f[(y + p) * W + x + p] = m[y * w + x];
    for (let pass = 0; pass < 2; pass++) {
      const t = new Float32Array(W * H), o = new Float32Array(W * H), n = 2 * r + 1;
      for (let y = 0; y < H; y++) {
        let acc = 0;
        for (let x = -r; x <= r; x++) acc += x >= 0 && x < W ? f[y * W + x] : 0;
        for (let x = 0; x < W; x++) {
          t[y * W + x] = acc / n;
          const a = x + r + 1, b = x - r;
          acc += (a < W ? f[y * W + a] : 0) - (b >= 0 ? f[y * W + b] : 0);
        }
      }
      for (let x = 0; x < W; x++) {
        let acc = 0;
        for (let y = -r; y <= r; y++) acc += y >= 0 && y < H ? t[y * W + x] : 0;
        for (let y = 0; y < H; y++) {
          o[y * W + x] = acc / n;
          const a = y + r + 1, b = y - r;
          acc += (a < H ? t[a * W + x] : 0) - (b >= 0 ? t[b * W + x] : 0);
        }
      }
      f = o;
    }
    return { f, W, H, p };
  }

  /** Courbes de niveau. Le dehors est toujours du même côté → trous et contours extérieurs opposés. */
  function isolines(F, W, H, t) {
    const next = new Map();
    const pos = new Map();
    const ex = (x, y, v) => (y * W + x) * 2 + v; // v=0 : arête horizontale (x,y)-(x+1,y) ; v=1 : verticale (x,y)-(x,y+1)
    const point = (id) => {
      if (pos.has(id)) return pos.get(id);
      const v = id & 1, cell = id >> 1, x = cell % W, y = (cell / W) | 0;
      const a = F[y * W + x], b = v ? F[(y + 1) * W + x] : F[y * W + x + 1];
      const k = Math.abs(b - a) < 1e-6 ? 0.5 : (t - a) / (b - a);
      const pt = v ? [x, y + k] : [x + k, y];
      pos.set(id, pt); return pt;
    };
    for (let y = 0; y < H - 1; y++) {
      for (let x = 0; x < W - 1; x++) {
        const c = [F[y * W + x], F[y * W + x + 1], F[(y + 1) * W + x + 1], F[(y + 1) * W + x]];
        const ins = c.map((v) => v > t);
        if (ins[0] === ins[1] && ins[1] === ins[2] && ins[2] === ins[3]) continue;
        const edges = [ex(x, y, 0), ex(x + 1, y, 1), ex(x, y + 1, 0), ex(x, y, 1)];
        const cr = [];
        for (let e = 0; e < 4; e++) if (ins[e] !== ins[(e + 1) % 4]) cr.push({ e: edges[e], inOut: ins[e] });
        if (cr.length === 2) {
          const a = cr[0].inOut ? cr[1] : cr[0], b = cr[0].inOut ? cr[0] : cr[1];
          next.set(a.e, b.e);
        } else {
          const centre = (c[0] + c[1] + c[2] + c[3]) / 4 > t;
          for (let i = 0; i < 4; i++) {
            const cur = cr[i], nx = cr[(i + 1) % 4];
            if (centre && cur.inOut) next.set(nx.e, cur.e);
            if (!centre && !cur.inOut) next.set(cur.e, nx.e);
          }
        }
      }
    }
    const loops = [];
    const seen = new Set();
    for (const start of next.keys()) {
      if (seen.has(start)) continue;
      const loop = [];
      let e = start, guard = 0;
      while (!seen.has(e) && guard++ < 1e6) {
        seen.add(e); loop.push(point(e));
        e = next.get(e);
        if (e === undefined) break;
      }
      if (loop.length >= 3) loops.push(loop);
    }
    return loops;
  }

  function rdp(pts, eps) {
    if (pts.length < 3) return pts;
    const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
    const stack = [[0, pts.length - 1]];
    while (stack.length) {
      const [a, b] = stack.pop();
      const [ax, ay] = pts[a], [bx, by] = pts[b];
      const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1e-9;
      let md = -1, mi = -1;
      for (let i = a + 1; i < b; i++) {
        const d = Math.abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / L;
        if (d > md) { md = d; mi = i; }
      }
      if (md > eps) { keep[mi] = 1; stack.push([a, mi], [mi, b]); }
    }
    return pts.filter((_, i) => keep[i]);
  }
  function simplifyClosed(loop, eps) {
    let far = 0, fd = -1;
    for (let i = 1; i < loop.length; i++) {
      const d = (loop[i][0] - loop[0][0]) ** 2 + (loop[i][1] - loop[0][1]) ** 2;
      if (d > fd) { fd = d; far = i; }
    }
    const a = rdp(loop.slice(0, far + 1), eps);
    const b = rdp(loop.slice(far).concat([loop[0]]), eps);
    return a.slice(0, -1).concat(b.slice(0, -1));
  }
  const area = (l) => { let s = 0; for (let i = 0; i < l.length; i++) { const p = l[i], q = l[(i + 1) % l.length]; s += p[0] * q[1] - q[0] * p[1]; } return s / 2; };

  /**
   * mask {w,h,data} → contours en pixels (y vers le bas), lissés.
   * weight : -3 (fin) à +4 (gras), en pas de 1 pixel environ.
   */
  function vectorize(mask, weight) {
    const { w, h } = mask;
    let m = mask.data;
    const size = Math.max(w, h);
    const step = Math.round(weight || 0);
    if (step) m = morph(m, w, h, step);
    const r = Math.max(1, Math.round(size / 70));
    const { f, W, H, p } = blurField(m, w, h, r);
    const loops = isolines(f, W, H, 0.5)
      .map((l) => l.map(([x, y]) => [x - p, y - p]))
      .filter((l) => Math.abs(area(l)) > Math.max(1.5, size * size * 0.0004));
    return loops.map((l) => simplifyClosed(l, Math.max(0.25, size / 260)));
  }

  /** Transforme des polygones en contours TrueType (quadratiques) avec la transformation fn([x,y]) → [X,Y]. */
  function toTrueType(loops, fn) {
    const tl = loops.map((l) => l.map(fn));
    if (!tl.length) return [];
    // contour principal (plus grande aire) dans le sens horaire (y vers le haut) = convention TrueType
    let big = tl[0];
    for (const l of tl) if (Math.abs(area(l)) > Math.abs(area(big))) big = l;
    const flip = area(big) > 0;
    return tl.map((l) => {
      const pts = flip ? [...l].reverse() : l;
      const n = pts.length;
      return pts.map((p, i) => {
        // les angles vifs restent sur la courbe, le reste devient des points de contrôle (lissage)
        const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
        const v1x = p[0] - a[0], v1y = p[1] - a[1], v2x = b[0] - p[0], v2y = b[1] - p[1];
        const cos = (v1x * v2x + v1y * v2y) / ((Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y)) || 1);
        return { x: Math.round(p[0]), y: Math.round(p[1]), on: cos < -0.2 };
      });
    });
  }

  const api = { vectorize, toTrueType, morph, isolines, area };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MPTrace = api;
})(typeof self !== 'undefined' ? self : this);
