/* Ma Police — assemble la police à partir des lettres enregistrées.
 * Une variante enregistrée = { w, h, data (masque 0/1), base (ligne de base en px dans le masque), scale (unités par px) }.
 * Chaque signe a toujours 3 variantes dans la police : celles écrites à la main, complétées
 * au besoin par de légères déformations (rotation, échelle, hauteur) pour ne jamais répéter deux fois la même. */
(function (root) {
  'use strict';
  const Trace = root.MPTrace || (typeof require !== 'undefined' ? require('./trace.js') : null);
  const TTF = root.MPTTF || (typeof require !== 'undefined' ? require('./ttf.js') : null);

  const PLANCHES = [
    { id: 'min', titre: 'Minuscules', chars: [...'abcdefghijklmnopqrstuvwxyz'], requis: true },
    { id: 'maj', titre: 'Majuscules', chars: [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'] },
    { id: 'sig', titre: 'Chiffres et signes', chars: [...'0123456789', ...".,;:!?'-()&@€", 'ç', '´', '`', '^', '¨'] },
  ];
  // signes qui reposent sur la ligne de base (servent à la trouver)
  const SUR_LIGNE = new Set([...'abcdefhiklmnorstuvwxzABCDEFGHIKLMNOPRSTUVWXYZ0123456789!?&€']);
  const HAUTEUR_X = new Set([...'acemnorsuvwxz']);
  const HAUTEUR_CAP = new Set([...'ABDEFHIKLMNPRTUVWXZ']);
  const CHIFFRES = new Set([...'0123456789']);

  /** Calcule pour chaque élément d'une feuille sa ligne de base et son échelle (unités/px). */
  function metrics(slots, chars) {
    // slots[i] = { items:[{mask, x, y0, y1, line}] } aligné sur chars[i]
    const lines = new Map();
    slots.forEach((s, i) => {
      const ch = chars[i];
      if (!s || !ch) return;
      for (const it of s.items) {
        if (!lines.has(it.line)) lines.set(it.line, []);
        lines.get(it.line).push({ it, ch });
      }
    });
    // échelle de la feuille : hauteur x (minuscules) → 500, capitales / chiffres → 700
    const hx = [], hc = [];
    slots.forEach((s, i) => {
      const ch = chars[i]; if (!s || !ch) return;
      for (const it of s.items) {
        const hh = it.y1 - it.y0 + 1;
        if (HAUTEUR_X.has(ch)) hx.push(hh);
        else if (HAUTEUR_CAP.has(ch) || CHIFFRES.has(ch)) hc.push(hh);
      }
    });
    const med = (a) => { const s = [...a].sort((p, q) => p - q); return s[s.length >> 1]; };
    let scale;
    if (hx.length >= 3) scale = 500 / med(hx);
    else if (hc.length >= 3) scale = 700 / med(hc);
    else {
      const all = slots.flatMap((s) => (s ? s.items.map((it) => it.y1 - it.y0 + 1) : []));
      scale = all.length ? 650 / med(all) : 10;
    }
    // ligne de base par ligne d'écriture : droite ajustée sur le bas des lettres posées
    const fits = new Map();
    for (const [li, arr] of lines) {
      let pts = arr.filter((a) => SUR_LIGNE.has(a.ch)).map((a) => [a.it.x, a.it.y1 + 1]);
      if (!pts.length) pts = arr.map((a) => [a.it.x, a.it.y1 + 1]);
      const fit = (P) => {
        if (P.length === 1) return [P[0][1], 0];
        const n = P.length, mx = P.reduce((s, p) => s + p[0], 0) / n, my = P.reduce((s, p) => s + p[1], 0) / n;
        let sxx = 0, sxy = 0; for (const [x, y] of P) { sxx += (x - mx) ** 2; sxy += (x - mx) * (y - my); }
        let b = sxx ? sxy / sxx : 0; if (Math.abs(b) > 0.25) b = 0;
        return [my - b * mx, b];
      };
      let f = fit(pts);
      const tol = 90 / scale;
      const kept = pts.filter(([x, y]) => Math.abs(f[0] + f[1] * x - y) < tol);
      if (kept.length >= 2 && kept.length < pts.length) f = fit(kept);
      fits.set(li, f);
    }
    return { scale, baseAt: (it) => { const f = fits.get(it.line); return f ? f[0] + f[1] * it.x : it.y1 + 1; } };
  }

  /* ---------- outils géométriques ---------- */
  const bbox = (contours) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const c of contours) for (const p of c) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    return isFinite(x0) ? { x0, y0, x1, y1 } : { x0: 0, y0: 0, x1: 0, y1: 0 };
  };
  const mapC = (contours, fn) => contours.map((c) => c.map((p) => { const [x, y] = fn(p.x, p.y); return { x: Math.round(x), y: Math.round(y), on: p.on }; }));

  function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

  function jitter(contours, seed) {
    const r = rng(seed), b = bbox(contours);
    const cx = (b.x0 + b.x1) / 2;
    const a = (r() - 0.5) * 0.07, sx = 0.95 + r() * 0.08, sy = 0.96 + r() * 0.07, dy = (r() - 0.5) * 24;
    const ca = Math.cos(a), sa = Math.sin(a);
    return mapC(contours, (x, y) => { const X = (x - cx) * sx, Y = y * sy; return [cx + X * ca - Y * sa, X * sa + Y * ca + dy]; });
  }

  /* ---------- accents de secours (si la feuille des signes n'a pas été faite) ---------- */
  function strokePoly(pts, t) {
    // trait épais simple : polygone autour d'une polyligne
    const L = [], R = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy) || 1;
      const nx = -dy / n * t / 2, ny = dx / n * t / 2;
      L.push([pts[i][0] + nx, pts[i][1] + ny]); R.push([pts[i][0] - nx, pts[i][1] - ny]);
    }
    const poly = L.concat(R.reverse());
    if (Trace.area(poly) > 0) poly.reverse();
    return poly.map(([x, y]) => ({ x: Math.round(x), y: Math.round(y), on: true }));
  }
  function synthAccent(kind, t) {
    switch (kind) {
      case '´': return [strokePoly([[40, 0], [130, 150]], t)];
      case '`': return [strokePoly([[130, 0], [40, 150]], t)];
      case '^': return [strokePoly([[0, 0], [80, 120], [160, 0]], t)];
      case '¨': {
        const dot = (cx) => { const c = []; for (let i = 0; i < 12; i++) { const a = -i / 12 * Math.PI * 2; c.push({ x: Math.round(cx + Math.cos(a) * t * 0.75), y: Math.round(40 + Math.sin(a) * t * 0.75), on: i % 2 === 0 }); } return c; };
        return [dot(20), dot(150)];
      }
      case '¸': return [strokePoly([[60, 0], [80, -60], [120, -90], [80, -150], [20, -150]], t)];
      default: return [];
    }
  }

  const COMPOSES = {
    'à': ['a', '`'], 'â': ['a', '^'], 'ä': ['a', '¨'], 'é': ['e', '´'], 'è': ['e', '`'], 'ê': ['e', '^'], 'ë': ['e', '¨'],
    'î': ['i', '^'], 'ï': ['i', '¨'], 'ô': ['o', '^'], 'ö': ['o', '¨'], 'ù': ['u', '`'], 'û': ['u', '^'], 'ü': ['u', '¨'],
    'ÿ': ['y', '¨'], 'ç': ['c', '¸'], 'á': ['a', '´'], 'í': ['i', '´'], 'ó': ['o', '´'], 'ú': ['u', '´'], 'ñ': null,
    'À': ['A', '`'], 'Â': ['A', '^'], 'É': ['E', '´'], 'È': ['E', '`'], 'Ê': ['E', '^'], 'Ë': ['E', '¨'],
    'Î': ['I', '^'], 'Ï': ['I', '¨'], 'Ô': ['O', '^'], 'Ù': ['U', '`'], 'Û': ['U', '^'], 'Ü': ['U', '¨'], 'Ç': ['C', '¸'],
  };
  const ALIAS = { '’': "'", '‘': "'", '–': '-', '‐': '-' };

  /**
   * Construit la police.
   * font = { name, settings:{weight, slant, spacing}, glyphs:{ char: [variante] } }
   * cache (optionnel) : Map pour ne pas revectoriser quand seuls inclinaison/espacement changent.
   */
  function build(font, cache) {
    const st = Object.assign({ weight: 0, slant: 0, spacing: 50 }, font.settings || {});
    const tan = Math.tan((st.slant || 0) * Math.PI / 180);
    const sb = Math.round(st.spacing);

    // contours (unités, avant inclinaison) de chaque variante
    const outlines = {}; // char → [contours,…] (1 à n)
    for (const ch of Object.keys(font.glyphs || {})) {
      const list = (font.glyphs[ch] || []).filter((v) => v && v.data);
      if (!list.length) continue;
      outlines[ch] = list.map((v, i) => {
        const key = ch + '|' + i + '|' + st.weight + '|' + (v.id || '');
        if (cache && cache.has(key)) return cache.get(key);
        const step = Math.round(st.weight * Math.max(1, Math.max(v.w, v.h) / 60));
        const loops = Trace.vectorize(v, step);
        const s = v.scale;
        const c = Trace.toTrueType(loops, ([x, y]) => [x * s, (v.base - y) * s]);
        if (cache) cache.set(key, c);
        return c;
      });
    }
    // épaisseur moyenne d'un trait (pour les accents de secours)
    const thick = 70 + st.weight * 14;

    // accents disponibles
    const accents = {};
    for (const k of ['´', '`', '^', '¨']) accents[k] = outlines[k] ? outlines[k] : [synthAccent(k, thick)];
    accents['¸'] = [synthAccent('¸', thick * 0.85)];

    // composés (é, è, à, ç…) : base + accent centré au-dessus (ou cédille en dessous)
    const composed = {};
    for (const [ch, rec] of Object.entries(COMPOSES)) {
      if (!rec || outlines[ch]) continue;
      const [base, acc] = rec;
      if (!outlines[base]) continue;
      composed[ch] = outlines[base].map((bc, i) => {
        let baseC = bc;
        if (base === 'i') { // i sans point : on enlève les morceaux au-dessus de la hauteur x
          const kept = bc.filter((c) => bbox([c]).y0 < 560);
          if (kept.length) baseC = kept;
        }
        const ac = accents[acc][i % accents[acc].length];
        const bb = bbox(baseC), ab = bbox(ac);
        const dx = (bb.x0 + bb.x1) / 2 - (ab.x0 + ab.x1) / 2;
        const dy = acc === '¸' ? -ab.y1 + 30 : Math.max(bb.y1, base === base.toUpperCase() ? 700 : 500) + 70 - ab.y0;
        return baseC.concat(mapC(ac, (x, y) => [x + dx, y + dy]));
      });
    }
    const all = Object.assign({}, composed, outlines);

    const glyphs = [{ name: '.notdef', advance: 500, contours: [
      [{ x: 60, y: 0, on: true }, { x: 60, y: 700, on: true }, { x: 440, y: 700, on: true }, { x: 440, y: 0, on: true }],
      [{ x: 110, y: 50, on: true }, { x: 390, y: 50, on: true }, { x: 390, y: 650, on: true }, { x: 110, y: 650, on: true }],
    ] }];
    const v1 = [], v2 = [], v3 = [];
    const spaceW = 260 + sb * 2;
    [0, 1, 2].forEach((k) => { (k === 0 ? v1 : k === 1 ? v2 : v3).push(glyphs.length); glyphs.push({ name: k ? 'space.v' + (k + 1) : 'space', unicode: k ? null : 32, advance: spaceW, contours: [] }); });
    glyphs.push({ name: 'nbsp', unicode: 0xa0, advance: spaceW, contours: [] });

    const ids = {};
    const chars = Object.keys(all).sort();
    for (const ch of chars) {
      const src = all[ch];
      const three = [0, 1, 2].map((k) => src[k] || jitter(src[k % src.length], ch.codePointAt(0) * 7 + k * 131));
      const gids = three.map((c, k) => {
        const slanted = tan ? mapC(c, (x, y) => [x + y * tan, y]) : c.map((cc) => cc.map((p) => ({ ...p })));
        const b = bbox(slanted);
        const placed = mapC(slanted, (x, y) => [x - b.x0 + sb, y]);
        const adv = Math.max(80, b.x1 - b.x0 + sb * 2);
        const gid = glyphs.length;
        glyphs.push({ name: 'u' + ch.codePointAt(0).toString(16) + (k ? '.v' + (k + 1) : ''), unicode: k ? null : ch.codePointAt(0), advance: adv, contours: placed });
        return gid;
      });
      ids[ch] = gids;
      v1.push(gids[0]); v2.push(gids[1]); v3.push(gids[2]);
    }
    for (const [a, b] of Object.entries(ALIAS)) {
      if (ids[b] && !ids[a]) { const g = glyphs[ids[b][0]]; glyphs.push({ name: 'alias' + a.codePointAt(0), unicode: a.codePointAt(0), advance: g.advance, contours: g.contours.map((c) => c.map((p) => ({ ...p }))) }); }
    }
    const buffer = TTF.buildTTF({
      family: font.name || 'Ma Police', glyphs, ascender: 850, descender: -250, xHeight: 500, capHeight: 700,
      alternates: { v1, v2, v3 },
    });
    return { buffer, chars, count: chars.length };
  }

  const api = { PLANCHES, metrics, build };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MPFont = api;
})(typeof self !== 'undefined' ? self : this);
