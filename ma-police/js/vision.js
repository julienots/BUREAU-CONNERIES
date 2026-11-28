/* Ma Police — analyse de la photo d'une feuille manuscrite.
 * 1. niveaux de gris (canal le plus sombre : marche avec stylo bleu, noir, rouge)
 * 2. seuil adaptatif (moyenne locale par image intégrale) → masque d'encre
 * 3. composantes connexes (8-voisinage)
 * 4. fusion des petits morceaux empilés (points du i, du j, du !, accents)
 * 5. lignes d'écriture (chaînage gauche → droite, tolère une feuille penchée)
 * 6. groupes « aaa bbb ccc » : un groupe = un signe, chaque élément = une variante
 * Tout est fait sur le téléphone, rien n'est envoyé. */
(function (root) {
  'use strict';

  function toGray(rgba, w, h) {
    const g = new Uint8Array(w * h);
    for (let i = 0, j = 0; i < g.length; i++, j += 4) {
      const r = rgba[j], gg = rgba[j + 1], b = rgba[j + 2];
      let m = r < gg ? r : gg; if (b < m) m = b;
      // un peu de luminance pour ne pas confondre papier coloré et encre
      g[i] = (m * 3 + ((r * 77 + gg * 150 + b * 29) >> 8)) >> 2;
    }
    return g;
  }

  function boxBlur(src, w, h, r) {
    const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
    const n = 2 * r + 1;
    for (let y = 0; y < h; y++) {
      let acc = 0; const o = y * w;
      for (let x = -r; x <= r; x++) acc += src[o + Math.min(w - 1, Math.max(0, x))];
      for (let x = 0; x < w; x++) {
        tmp[o + x] = acc / n;
        acc += src[o + Math.min(w - 1, x + r + 1)] - src[o + Math.max(0, x - r)];
      }
    }
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let y = -r; y <= r; y++) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
      for (let y = 0; y < h; y++) {
        out[y * w + x] = acc / n;
        acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
      }
    }
    return out;
  }

  /** k : sensibilité (0.12 à 0.45). Plus k est grand, moins on garde de traits pâles. */
  function threshold(gray, w, h, k) {
    const sm = boxBlur(gray, w, h, 1);
    const W = w + 1;
    const ii = new Float64Array(W * (h + 1));
    for (let y = 0; y < h; y++) {
      let row = 0;
      for (let x = 0; x < w; x++) { row += sm[y * w + x]; ii[(y + 1) * W + x + 1] = ii[y * W + x + 1] + row; }
    }
    const s = Math.max(15, Math.round(Math.max(w, h) / 14));
    const mask = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, y - s), y1 = Math.min(h, y + s + 1);
      for (let x = 0; x < w; x++) {
        const x0 = Math.max(0, x - s), x1 = Math.min(w, x + s + 1);
        const mean = (ii[y1 * W + x1] - ii[y0 * W + x1] - ii[y1 * W + x0] + ii[y0 * W + x0]) / ((x1 - x0) * (y1 - y0));
        const v = sm[y * w + x];
        if (v < mean * (1 - k) && mean - v > 18) mask[y * w + x] = 1;
      }
    }
    return mask;
  }

  function label(mask, w, h) {
    const lab = new Int32Array(w * h);
    const parent = [0];
    const find = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
    const unite = (a, b) => { a = find(a); b = find(b); if (a !== b) { if (a < b) parent[b] = a; else parent[a] = b; } };
    let next = 1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (!mask[i]) continue;
        const nb = [];
        if (x > 0 && lab[i - 1]) nb.push(lab[i - 1]);
        if (y > 0) {
          if (lab[i - w]) nb.push(lab[i - w]);
          if (x > 0 && lab[i - w - 1]) nb.push(lab[i - w - 1]);
          if (x < w - 1 && lab[i - w + 1]) nb.push(lab[i - w + 1]);
        }
        if (!nb.length) { lab[i] = next; parent.push(next); next++; }
        else {
          let m = nb[0]; for (const v of nb) if (v < m) m = v;
          lab[i] = m; for (const v of nb) if (v !== m) unite(m, v);
        }
      }
    }
    const remap = new Int32Array(next);
    const comps = [];
    for (let l = 1; l < next; l++) {
      const r = find(l);
      if (!remap[r]) { comps.push({ id: comps.length + 1, x0: 1e9, y0: 1e9, x1: -1, y1: -1, area: 0 }); remap[r] = comps.length; }
      remap[l] = remap[r];
    }
    for (let i = 0; i < lab.length; i++) {
      if (!lab[i]) continue;
      const id = remap[lab[i]]; lab[i] = id;
      const c = comps[id - 1]; const x = i % w, y = (i / w) | 0;
      if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x; if (y < c.y0) c.y0 = y; if (y > c.y1) c.y1 = y; c.area++;
    }
    return { lab, comps };
  }

  const median = (a) => { if (!a.length) return 0; const s = [...a].sort((p, q) => p - q); return s[s.length >> 1]; };

  function makeBlob(parts) {
    const b = { parts, x0: 1e9, y0: 1e9, x1: -1, y1: -1, area: 0 };
    for (const c of parts) {
      b.x0 = Math.min(b.x0, c.x0); b.y0 = Math.min(b.y0, c.y0);
      b.x1 = Math.max(b.x1, c.x1); b.y1 = Math.max(b.y1, c.y1); b.area += c.area;
    }
    b.w = b.x1 - b.x0 + 1; b.h = b.y1 - b.y0 + 1;
    b.cx = (b.x0 + b.x1) / 2; b.cy = (b.y0 + b.y1) / 2;
    return b;
  }

  /** Seuil qui sépare au mieux deux familles de valeurs (Otsu sur une liste). */
  function splitValue(vals) {
    const s = [...vals].sort((a, b) => a - b);
    if (s.length < 2) return Infinity;
    let best = -1, bestT = s[s.length - 1] + 1;
    const tot = s.reduce((a, b) => a + b, 0);
    let left = 0;
    for (let i = 0; i < s.length - 1; i++) {
      left += s[i];
      const n0 = i + 1, n1 = s.length - n0;
      const m0 = left / n0, m1 = (tot - left) / n1;
      const v = n0 * n1 * (m1 - m0) * (m1 - m0);
      if (v > best && s[i + 1] > s[i]) { best = v; bestT = (s[i] + s[i + 1]) / 2; }
    }
    return bestT;
  }

  /**
   * Analyse complète. expected = nombre de signes attendus sur la feuille.
   * Retourne { lab, w, h, xh, lines, groups:[{line, items:[blob]}] }
   */
  function analyse(rgba, w, h, opts) {
    const k = (opts && opts.k) || 0.28;
    const expected = (opts && opts.expected) || 0;
    const gray = toGray(rgba, w, h);
    const mask = threshold(gray, w, h, k);
    const { lab, comps } = label(mask, w, h);

    // taille de référence : médiane des hauteurs des plus gros morceaux
    let cand = comps.filter((c) => c.area >= 10);
    const byArea = [...cand].sort((a, b) => b.area - a.area).slice(0, Math.max(3, Math.ceil(cand.length * 0.6)));
    let H = median(byArea.map((c) => c.y1 - c.y0 + 1)) || 20;
    const touches = (c) => c.x0 <= 1 || c.y0 <= 1 || c.x1 >= w - 2 || c.y1 >= h - 2;
    cand = cand.filter((c) => {
      const cw = c.x1 - c.x0 + 1, ch = c.y1 - c.y0 + 1;
      if (ch > 4.5 * H || cw > 7 * H) return false;           // traits de cahier, ombres, bords
      if (touches(c) && (ch > 2 * H || cw > 3 * H)) return false;
      if (c.area < Math.max(6, 0.006 * H * H)) return false; // poussière
      // ligne très fine et très longue = réglure du papier
      if (cw > 3 * H && c.area < cw * 0.12 * H) return false;
      return true;
    });
    H = median(cand.filter((c) => c.area > 0.05 * H * H).map((c) => c.y1 - c.y0 + 1)) || H;
    const medArea = median(cand.map((c) => c.area)) || 1;

    // fusion des petits morceaux posés au-dessus ou en dessous d'un autre (point du i / j, accents, ; : ! ?)
    let blobs = cand.map((c) => makeBlob([c]));
    const isSmall = (o) => o.area < 0.25 * medArea && Math.max(o.w, o.h) < 0.5 * H;
    let changed = true;
    while (changed) {
      changed = false;
      for (let i = 0; i < blobs.length && !changed; i++) {
        const s = blobs[i];
        if (!isSmall(s)) continue;
        let best = -1, bestGap = Infinity;
        for (let j = 0; j < blobs.length; j++) {
          if (j === i) continue;
          const o = blobs[j];
          const tol = 0.15 * Math.max(o.h, s.h);
          const above = s.y1 <= o.y0 + tol, below = s.y0 >= o.y1 - tol;
          if (!above && !below) continue;
          const hgap = Math.max(s.x0, o.x0) - Math.min(s.x1, o.x1);
          if (hgap > 0.3 * H) continue;
          const vgap = above ? o.y0 - s.y1 : s.y0 - o.y1;
          if (vgap > 0.9 * H) continue;
          if (s.h + o.h + Math.max(0, vgap) > 3.2 * H) continue;
          const score = Math.max(0, vgap) + Math.max(0, hgap) * 2;
          if (score < bestGap) { bestGap = score; best = j; }
        }
        if (best >= 0) {
          const m = makeBlob(s.parts.concat(blobs[best].parts));
          blobs = blobs.filter((_, k) => k !== i && k !== best);
          blobs.push(m); changed = true;
        }
      }
    }

    // lignes : chaînage de gauche à droite
    blobs.sort((a, b) => a.x0 - b.x0);
    const lines = [];
    for (const b of blobs) {
      let best = null, bestD = Infinity;
      for (const L of lines) {
        const last = L.items[L.items.length - 1];
        if (last.x1 > b.x0 + 0.5 * Math.min(b.w, last.w) && last.x0 > b.x0 - 0.3 * H) continue;
        // bande verticale récente de la ligne (suit une feuille penchée)
        const big = L.items.filter((it) => !isSmall(it));
        const ref = (big.length ? big : L.items).slice(-3);
        const ly0 = median(ref.map((it) => it.y0)), ly1 = median(ref.map((it) => it.y1));
        const ov = Math.min(ly1, b.y1) - Math.max(ly0, b.y0);
        const ratio = ov / Math.max(1, Math.min(ly1 - ly0, b.h));
        const d = Math.abs((ly0 + ly1) / 2 - b.cy) / H - ratio;
        const near = isSmall(b) && Math.abs((ly0 + ly1) / 2 - b.cy) < 1.1 * H; // accents, points, tirets
        if ((ratio > 0.3 || near) && d < bestD) { bestD = d; best = L; }
      }
      if (best) best.items.push(b); else lines.push({ items: [b] });
    }
    const stat = (L) => {
      const big = L.items.filter((it) => !isSmall(it));
      const ref = big.length ? big : L.items;
      L.cy = ref.reduce((s, it) => s + it.cy, 0) / ref.length;
      L.x0 = Math.min(...L.items.map((it) => it.x0)); L.x1 = Math.max(...L.items.map((it) => it.x1));
      L.items.sort((a, b) => a.x0 - b.x0);
    };
    lines.forEach(stat);
    // morceaux d'une même ligne coupée en deux (côte à côte, même hauteur) → recollés
    for (let again = true; again;) {
      again = false;
      for (let i = 0; i < lines.length && !again; i++) {
        for (let j = 0; j < lines.length && !again; j++) {
          const A = lines[i], B = lines[j];
          if (i === j || A.x1 > B.x0 + 0.3 * H) continue; // A doit être à gauche de B
          const slope = Math.abs(B.cy - A.cy) - 0.1 * (B.x0 - A.x1);
          if (slope < 0.9 * H) { A.items = A.items.concat(B.items); lines.splice(j, 1); stat(A); again = true; }
        }
      }
    }
    lines.sort((a, b) => a.cy - b.cy);
    lines.forEach((L, i) => L.items.forEach((it) => { it.line = i; }));

    // écarts entre éléments → séparation des groupes
    const gaps = [];
    lines.forEach((L) => { for (let i = 1; i < L.items.length; i++) gaps.push((L.items[i].x0 - L.items[i - 1].x1) / H); });
    let T = splitValue(gaps);
    if (!isFinite(T) || T < 0.35) T = Math.max(T === Infinity ? 0.9 : T, 0.6);
    const targetGroupGaps = expected - lines.length;
    if (expected && targetGroupGaps >= 0 && targetGroupGaps < gaps.length) {
      const s = [...gaps].sort((a, b) => b - a);
      const tRank = targetGroupGaps === 0 ? s[0] + 0.01 : (s[targetGroupGaps - 1] + (s[targetGroupGaps] || 0)) / 2;
      if (tRank > 0.6 * T && tRank < 1.7 * T) T = tRank;
    }

    const groups = [];
    lines.forEach((L, li) => {
      let cur = null;
      L.items.forEach((it, i) => {
        if (!cur || (it.x0 - L.items[i - 1].x1) / H > T) { cur = { line: li, items: [] }; groups.push(cur); }
        cur.items.push(it);
      });
    });
    // plus de 3 éléments dans un groupe : on recolle les morceaux les plus proches (lettre en 2 traits)
    for (const g of groups) {
      while (g.items.length > 3) {
        let bi = 1, bg = Infinity;
        for (let i = 1; i < g.items.length; i++) {
          const gp = g.items[i].x0 - g.items[i - 1].x1;
          if (gp < bg) { bg = gp; bi = i; }
        }
        const merged = makeBlob(g.items[bi - 1].parts.concat(g.items[bi].parts));
        merged.line = g.line;
        g.items.splice(bi - 1, 2, merged);
      }
    }
    return { lab, w, h, xh: H, lines: lines.length, groups, threshold: T };
  }

  /** Découpe le masque d'un élément (seulement ses morceaux) avec une marge. */
  function cropMask(lab, w, blob, pad) {
    pad = pad == null ? 3 : pad;
    const ids = new Set(blob.parts.map((p) => p.id));
    const cw = blob.w + pad * 2, ch = blob.h + pad * 2;
    const data = new Uint8Array(cw * ch);
    for (let y = blob.y0; y <= blob.y1; y++) {
      for (let x = blob.x0; x <= blob.x1; x++) {
        if (ids.has(lab[y * w + x])) data[(y - blob.y0 + pad) * cw + (x - blob.x0 + pad)] = 1;
      }
    }
    return { w: cw, h: ch, data, ox: blob.x0 - pad, oy: blob.y0 - pad };
  }

  const api = { analyse, cropMask, toGray, threshold, label, boxBlur, splitValue };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MPVision = api;
})(typeof self !== 'undefined' ? self : this);
