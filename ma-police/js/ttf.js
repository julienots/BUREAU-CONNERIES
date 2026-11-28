/* Ma Police — écriture d'un fichier TrueType (.ttf) sans dépendance.
 * Tables : head hhea maxp OS/2 hmtx cmap loca glyf name post GSUB.
 * GSUB 'calt' fait tourner 3 variantes de chaque signe : v1 → v2 → v3 → v1…
 * Utilisable dans le navigateur (window.MPTTF) et dans Node (module.exports). */
(function (root) {
  'use strict';

  class Buf {
    constructor() { this.a = []; }
    u8(v) { this.a.push(v & 255); return this; }
    u16(v) { this.a.push((v >> 8) & 255, v & 255); return this; }
    i16(v) { return this.u16(v < 0 ? v + 65536 : v); }
    u32(v) { this.u16((v >>> 16) & 65535); return this.u16(v & 65535); }
    i32(v) { return this.u32(v >>> 0); }
    tag(s) { for (let i = 0; i < 4; i++) this.u8(s.charCodeAt(i) || 32); return this; }
    bytes(b) { for (let i = 0; i < b.length; i++) this.a.push(b[i] & 255); return this; }
    pad4() { while (this.a.length % 4) this.a.push(0); return this; }
    get length() { return this.a.length; }
    out() { return Uint8Array.from(this.a); }
  }

  const clamp16 = (v) => Math.max(-32768, Math.min(32767, Math.round(v)));

  function checksum(bytes) {
    let sum = 0;
    const n = Math.ceil(bytes.length / 4) * 4;
    for (let i = 0; i < n; i += 4) {
      sum = (sum + (((bytes[i] || 0) << 24) | ((bytes[i + 1] || 0) << 16) | ((bytes[i + 2] || 0) << 8) | (bytes[i + 3] || 0))) >>> 0;
    }
    return sum >>> 0;
  }

  /* ---------- glyf ---------- */
  function encodeGlyph(g) {
    const contours = (g.contours || []).filter((c) => c.length >= 3);
    if (!contours.length) return { bytes: new Uint8Array(0), xMin: 0, yMin: 0, xMax: 0, yMax: 0, points: 0, nc: 0 };
    let xMin = Infinity, yMin = Infinity, xMax = -Infinity, yMax = -Infinity, total = 0;
    for (const c of contours) for (const p of c) {
      p.x = clamp16(p.x); p.y = clamp16(p.y);
      if (p.x < xMin) xMin = p.x; if (p.x > xMax) xMax = p.x;
      if (p.y < yMin) yMin = p.y; if (p.y > yMax) yMax = p.y;
      total++;
    }
    const b = new Buf();
    b.i16(contours.length).i16(xMin).i16(yMin).i16(xMax).i16(yMax);
    let end = -1;
    for (const c of contours) { end += c.length; b.u16(end); }
    b.u16(0); // pas d'instructions
    const pts = contours.flat();
    // drapeaux : bit0 = sur la courbe ; coordonnées en entiers 16 bits signés (deltas)
    for (const p of pts) b.u8(p.on ? 1 : 0);
    let px = 0, py = 0;
    for (const p of pts) { b.i16(p.x - px); px = p.x; }
    for (const p of pts) { b.i16(p.y - py); py = p.y; }
    return { bytes: b.out(), xMin, yMin, xMax, yMax, points: total, nc: contours.length };
  }

  /* ---------- cmap format 4 ---------- */
  function buildCmap(map) { // map: [[unicode, glyphId]] triée
    const segs = [];
    for (const [u, g] of map) {
      const s = segs[segs.length - 1];
      if (s && u === s.end + 1 && g === s.gid + (u - s.start)) s.end = u;
      else segs.push({ start: u, end: u, gid: g });
    }
    segs.push({ start: 0xffff, end: 0xffff, gid: 0, last: true });
    const n = segs.length;
    let sr = 1, es = 0; while (sr * 2 <= n) { sr *= 2; es++; } sr *= 2;
    const sub = new Buf();
    const len = 16 + n * 8;
    sub.u16(4).u16(len).u16(0).u16(n * 2).u16(sr).u16(es).u16(n * 2 - sr);
    for (const s of segs) sub.u16(s.end);
    sub.u16(0);
    for (const s of segs) sub.u16(s.start);
    for (const s of segs) sub.u16(s.last ? 1 : (s.gid - s.start + 65536) % 65536);
    for (let i = 0; i < n; i++) sub.u16(0);
    const t = new Buf();
    t.u16(0).u16(2);
    t.u16(0).u16(3).u32(4 + 16);
    t.u16(3).u16(1).u32(4 + 16);
    t.bytes(sub.out());
    return t.out();
  }

  /* ---------- name ---------- */
  function buildName(names) {
    const recs = Object.keys(names).map(Number).sort((a, b) => a - b);
    const strData = new Buf();
    const t = new Buf();
    t.u16(0).u16(recs.length).u16(6 + recs.length * 12);
    for (const id of recs) {
      const s = String(names[id]);
      const off = strData.length;
      for (const ch of s) {
        const cp = ch.codePointAt(0);
        if (cp > 0xffff) { const v = cp - 0x10000; strData.u16(0xd800 + (v >> 10)).u16(0xdc00 + (v & 1023)); }
        else strData.u16(cp);
      }
      t.u16(3).u16(1).u16(0x409).u16(id).u16(strData.length - off).u16(off);
    }
    t.bytes(strData.out());
    return t.out();
  }

  /* ---------- GSUB : rotation de 3 variantes ---------- */
  function coverage(ids) {
    const s = [...new Set(ids)].sort((a, b) => a - b);
    const b = new Buf(); b.u16(1).u16(s.length); s.forEach((g) => b.u16(g));
    return b.out();
  }
  function singleSubst(fromIds, toIds) { // format 2
    const pairs = fromIds.map((f, i) => [f, toIds[i]]).sort((a, b) => a[0] - b[0]);
    const cov = coverage(pairs.map((p) => p[0]));
    const b = new Buf();
    const head = 6 + pairs.length * 2;
    b.u16(2).u16(head).u16(pairs.length); pairs.forEach((p) => b.u16(p[1]));
    b.bytes(cov);
    return b.out();
  }
  function chainRule(backIds, inIds, lookupIndex) { // ChainContextSubst format 3
    const cb = coverage(backIds), ci = coverage(inIds);
    const b = new Buf();
    const head = 2 + 2 + 2 + 2 + 2 + 2 + 2 + 4; // = 18
    b.u16(3).u16(1).u16(head).u16(1).u16(head + cb.length).u16(0).u16(1).u16(0).u16(lookupIndex);
    b.bytes(cb).bytes(ci);
    return b.out();
  }
  function lookup(type, subtables) {
    const b = new Buf();
    const head = 6 + subtables.length * 2;
    b.u16(type).u16(0).u16(subtables.length);
    let off = head;
    for (const s of subtables) { b.u16(off); off += s.length; }
    subtables.forEach((s) => b.bytes(s));
    return b.out();
  }
  function buildGSUB(v1, v2, v3) {
    const lookups = [
      lookup(6, [chainRule(v1, v1, 1), chainRule(v2, v1, 2)]),
      lookup(1, [singleSubst(v1, v2)]),
      lookup(1, [singleSubst(v1, v3)]),
    ];
    // ScriptList : DFLT + latn, LangSys par défaut → feature 0
    const langSys = new Buf().u16(0).u16(0xffff).u16(1).u16(0).out();
    const script = new Buf().u16(4).u16(0).bytes(langSys).out();
    const sl = new Buf();
    sl.u16(2).tag('DFLT').u16(14).tag('latn').u16(14 + script.length).bytes(script).bytes(script);
    const feat = new Buf().u16(0).u16(1).u16(0).out();
    const fl = new Buf().u16(1).tag('calt').u16(8).bytes(feat).out();
    const ll = new Buf();
    ll.u16(lookups.length);
    let off = 2 + lookups.length * 2;
    for (const l of lookups) { ll.u16(off); off += l.length; }
    lookups.forEach((l) => ll.bytes(l));
    const slb = sl.out(), llb = ll.out();
    const t = new Buf();
    t.u16(1).u16(0).u16(10).u16(10 + slb.length).u16(10 + slb.length + fl.length);
    t.bytes(slb).bytes(fl).bytes(llb);
    return t.out();
  }

  /**
   * opts: { family, version, glyphs:[{name, unicode?, advance, contours:[[{x,y,on}]]}],
   *         ascender, descender, xHeight, capHeight, alternates?: {v1:[gid], v2:[gid], v3:[gid]} }
   * glyphs[0] doit être .notdef.
   */
  function buildTTF(opts) {
    const UPM = 1000;
    const glyphs = opts.glyphs;
    const enc = glyphs.map(encodeGlyph);

    // glyf + loca
    const glyf = new Buf(); const loca = new Buf();
    for (const e of enc) { loca.u32(glyf.length); glyf.bytes(e.bytes); glyf.pad4(); }
    loca.u32(glyf.length);

    let xMin = 0, yMin = 0, xMax = 0, yMax = 0, maxPts = 0, maxC = 0, advMax = 0, minL = 0, minR = 0, maxExt = 0, wsum = 0, wn = 0;
    let first = true;
    enc.forEach((e, i) => {
      const adv = Math.max(0, Math.round(glyphs[i].advance));
      advMax = Math.max(advMax, adv);
      if (adv > 0) { wsum += adv; wn++; }
      if (!e.nc) return;
      if (first) { xMin = e.xMin; yMin = e.yMin; xMax = e.xMax; yMax = e.yMax; minL = e.xMin; minR = adv - e.xMax; maxExt = e.xMax; first = false; }
      xMin = Math.min(xMin, e.xMin); yMin = Math.min(yMin, e.yMin);
      xMax = Math.max(xMax, e.xMax); yMax = Math.max(yMax, e.yMax);
      minL = Math.min(minL, e.xMin); minR = Math.min(minR, adv - e.xMax); maxExt = Math.max(maxExt, e.xMax);
      maxPts = Math.max(maxPts, e.points); maxC = Math.max(maxC, e.nc);
    });

    const asc = Math.round(opts.ascender || 800), desc = Math.round(opts.descender || -200);
    const winAsc = Math.max(asc, yMax), winDesc = Math.max(-desc, -yMin);

    const head = new Buf();
    const now = Math.floor(Date.now() / 1000) + 2082844800; // secondes depuis 1904
    head.u32(0x00010000).u32(0x00010000).u32(0).u32(0x5f0f3cf5).u16(3).u16(UPM);
    head.u32(Math.floor(now / 4294967296)).u32(now >>> 0).u32(Math.floor(now / 4294967296)).u32(now >>> 0);
    head.i16(xMin).i16(yMin).i16(xMax).i16(yMax).u16(0).u16(8).i16(2).i16(1).i16(0);

    const hhea = new Buf();
    hhea.u32(0x00010000).i16(winAsc).i16(-winDesc).i16(0).u16(advMax).i16(minL).i16(minR).i16(maxExt)
      .i16(1).i16(0).i16(0).i16(0).i16(0).i16(0).i16(0).i16(0).u16(glyphs.length);

    const maxp = new Buf();
    maxp.u32(0x00010000).u16(glyphs.length).u16(maxPts).u16(maxC).u16(0).u16(0)
      .u16(2).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0);

    const hmtx = new Buf();
    enc.forEach((e, i) => { hmtx.u16(Math.max(0, Math.round(glyphs[i].advance))).i16(e.nc ? e.xMin : 0); });

    const map = [];
    glyphs.forEach((g, i) => { if (g.unicode != null) map.push([g.unicode, i]); });
    map.sort((a, b) => a[0] - b[0]);
    const cmap = buildCmap(map);

    const os2 = new Buf();
    const firstChar = map.length ? Math.min(map[0][0], 0xffff) : 32;
    const lastChar = map.length ? Math.min(map[map.length - 1][0], 0xffff) : 32;
    os2.u16(4).i16(wn ? Math.round(wsum / wn) : 500).u16(400).u16(5).u16(0)
      .i16(650).i16(600).i16(0).i16(75).i16(650).i16(600).i16(0).i16(350)
      .i16(50).i16(300).i16(0);
    os2.bytes([3, 0, 5, 0, 0, 0, 0, 0, 0, 0]); // panose : script
    os2.u32(0x00000003).u32(0).u32(0).u32(0); // Basic Latin + Latin-1
    os2.tag('SESS').u16(0x40).u16(firstChar).u16(lastChar)
      .i16(asc).i16(desc).i16(Math.round((asc - desc) * 0.2)).u16(winAsc).u16(winDesc)
      .u32(1).u32(0).i16(Math.round(opts.xHeight || 500)).i16(Math.round(opts.capHeight || 700))
      .u16(0).u16(32).u16(2);

    const family = (opts.family || 'Ma Police').slice(0, 60);
    const ps = family.normalize('NFD').replace(/[^A-Za-z0-9]/g, '').slice(0, 50) || 'MaPolice';
    const name = buildName({
      0: 'Créée avec Ma Police — Super Essence Studio',
      1: family, 2: 'Regular', 3: ps + '-Regular-' + Date.now().toString(36),
      4: family, 5: 'Version ' + (opts.version || '1.000'), 6: ps + '-Regular',
    });

    const post = new Buf();
    post.u32(0x00030000).i32(0).i16(-120).i16(40).u32(0).u32(0).u32(0).u32(0).u32(0);

    const tables = {
      'OS/2': os2.out(), cmap, glyf: glyf.out(), head: head.out(), hhea: hhea.out(),
      hmtx: hmtx.out(), loca: loca.out(), maxp: maxp.out(), name, post: post.out(),
    };
    const alt = opts.alternates;
    if (alt && alt.v1 && alt.v1.length) tables.GSUB = buildGSUB(alt.v1, alt.v2, alt.v3);

    const tags = Object.keys(tables).sort();
    const n = tags.length;
    let sr = 1, es = 0; while (sr * 2 <= n) { sr *= 2; es++; } sr *= 16;
    const dir = new Buf();
    dir.u32(0x00010000).u16(n).u16(sr).u16(es).u16(n * 16 - sr);
    let offset = 12 + n * 16;
    const body = new Buf();
    const headPos = {};
    for (const t of tags) {
      const data = tables[t];
      dir.tag(t).u32(checksum(data)).u32(offset).u32(data.length);
      if (t === 'head') headPos.off = offset;
      body.bytes(data); body.pad4();
      offset = 12 + n * 16 + body.length;
    }
    const out = new Uint8Array(dir.length + body.length);
    out.set(dir.out(), 0); out.set(body.out(), dir.length);
    const adj = (0xb1b0afba - checksum(out)) >>> 0;
    const p = headPos.off + 8;
    out[p] = adj >>> 24; out[p + 1] = (adj >>> 16) & 255; out[p + 2] = (adj >>> 8) & 255; out[p + 3] = adj & 255;
    return out.buffer;
  }

  const api = { buildTTF };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MPTTF = api;
})(typeof self !== 'undefined' ? self : this);
