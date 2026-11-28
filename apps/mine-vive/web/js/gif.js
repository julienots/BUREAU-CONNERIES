// Encodeur GIF89a minimal : palette globale (coupe médiane), transparence, boucle infinie, LZW.
var GifEnc = (function () {
  function palette(frames, transparent) {
    // histogramme 15 bits sur des pixels échantillonnés
    var hist = new Map();
    frames.forEach(function (d) {
      var step = Math.max(1, Math.floor(d.length / 4 / 40000));
      for (var i = 0; i < d.length; i += 4 * step) {
        if (d[i + 3] < 128) continue;
        var k = ((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3);
        hist.set(k, (hist.get(k) || 0) + 1);
      }
    });
    var cols = [];
    hist.forEach(function (n, k) { cols.push([((k >> 10) & 31) * 8 + 4, ((k >> 5) & 31) * 8 + 4, (k & 31) * 8 + 4, n]); });
    var max = transparent ? 255 : 256, boxes = [cols];
    while (boxes.length < max) {
      var bi = -1, br = -1, bc = 0;
      boxes.forEach(function (b, i) {
        if (b.length < 2) return;
        for (var c = 0; c < 3; c++) {
          var lo = 255, hi = 0; for (var j = 0; j < b.length; j++) { if (b[j][c] < lo) lo = b[j][c]; if (b[j][c] > hi) hi = b[j][c]; }
          var r = (hi - lo) * Math.sqrt(b.length);
          if (r > br) { br = r; bi = i; bc = c; }
        }
      });
      if (bi < 0) break;
      var box = boxes[bi].sort(function (a, b) { return a[bc] - b[bc]; });
      var tot = 0; box.forEach(function (c) { tot += c[3]; });
      var acc = 0, cut = 1;
      for (var j = 0; j < box.length - 1; j++) { acc += box[j][3]; if (acc >= tot / 2) { cut = j + 1; break; } }
      boxes.splice(bi, 1, box.slice(0, cut), box.slice(cut));
    }
    var pal = boxes.filter(function (b) { return b.length; }).map(function (b) {
      var r = 0, g = 0, bl = 0, n = 0;
      b.forEach(function (c) { r += c[0] * c[3]; g += c[1] * c[3]; bl += c[2] * c[3]; n += c[3]; });
      return [Math.round(r / n), Math.round(g / n), Math.round(bl / n)];
    });
    if (!pal.length) pal.push([0, 0, 0]);
    if (transparent) pal.unshift([0, 0, 0]);
    return pal;
  }

  function lzw(indices, minCode, out) {
    var clear = 1 << minCode, eoi = clear + 1, size = minCode + 1, next = eoi + 1;
    var dict = new Map(), cur = 0, bits = 0, block = [];
    function emit(code) {
      cur |= code << bits; bits += size;
      while (bits >= 8) { block.push(cur & 255); cur >>>= 8; bits -= 8; if (block.length === 255) { out.push(255); for (var i = 0; i < 255; i++) out.push(block[i]); block = []; } }
    }
    out.push(minCode);
    emit(clear);
    var prefix = indices[0];
    for (var i = 1; i < indices.length; i++) {
      var k = indices[i], key = prefix * 4096 + k, v = dict.get(key);
      if (v !== undefined) { prefix = v; continue; }
      emit(prefix);
      if (next < 4096) { dict.set(key, next++); if (next > (1 << size) && size < 12) size++; }
      else { emit(clear); dict.clear(); size = minCode + 1; next = eoi + 1; }
      prefix = k;
    }
    emit(prefix); emit(eoi);
    if (bits > 0) block.push(cur & 255);
    if (block.length) { out.push(block.length); for (var j = 0; j < block.length; j++) out.push(block[j]); }
    out.push(0);
  }

  // frames : tableaux RGBA (Uint8ClampedArray) ; delayCs : centièmes de seconde
  function encode(frames, w, h, delayCs, transparent) {
    var pal = palette(frames, transparent), out = [];
    var bitsPal = 1; while ((1 << bitsPal) < pal.length) bitsPal++;
    var psize = 1 << bitsPal;
    function str(s) { for (var i = 0; i < s.length; i++) out.push(s.charCodeAt(i)); }
    function u16(v) { out.push(v & 255, (v >> 8) & 255); }
    str('GIF89a'); u16(w); u16(h);
    out.push(0x80 | ((bitsPal - 1) << 4) | (bitsPal - 1), 0, 0);
    for (var i = 0; i < psize; i++) { var c = pal[i] || [0, 0, 0]; out.push(c[0], c[1], c[2]); }
    out.push(0x21, 0xFF, 11); str('NETSCAPE2.0'); out.push(3, 1); u16(0); out.push(0);
    var cache = new Map(), start = transparent ? 1 : 0;
    function nearest(r, g, b) {
      var key = (r >> 2) << 12 | (g >> 2) << 6 | (b >> 2), v = cache.get(key);
      if (v !== undefined) return v;
      var best = start, bd = 1e9;
      for (var j = start; j < pal.length; j++) {
        var p = pal[j], dr = p[0] - r, dg = p[1] - g, db = p[2] - b, d = dr * dr * 3 + dg * dg * 4 + db * db * 2;
        if (d < bd) { bd = d; best = j; }
      }
      cache.set(key, best); return best;
    }
    frames.forEach(function (d) {
      out.push(0x21, 0xF9, 4, transparent ? (2 << 2) | 1 : (1 << 2)); u16(delayCs); out.push(0, 0);
      out.push(0x2C); u16(0); u16(0); u16(w); u16(h); out.push(0);
      var idx = new Uint8Array(w * h);
      for (var p = 0; p < w * h; p++) {
        var q = p * 4;
        idx[p] = (transparent && d[q + 3] < 128) ? 0 : nearest(d[q], d[q + 1], d[q + 2]);
      }
      lzw(idx, Math.max(2, bitsPal), out);
    });
    out.push(0x3B);
    return new Uint8Array(out);
  }
  return { encode: encode };
})();
