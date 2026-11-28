// Squelette 2D : placement automatique des articulations, maillage, poids géodésiques,
// cinématique directe et déformation (skinning linéaire).
var Rig = (function () {
  var JOINTS = ['head', 'neck', 'chest', 'hip', 'lShoulder', 'lElbow', 'lHand', 'rShoulder', 'rElbow', 'rHand',
    'lHip', 'lKnee', 'lFoot', 'rHip', 'rKnee', 'rFoot'];
  var MINOR = { lShoulder: 1, rShoulder: 1, lHip: 1, rHip: 1, chest: 1 };
  // [nom, départ, arrivée, parent]
  var BONES = [
    ['spine', 'hip', 'chest', null],
    ['neck', 'chest', 'neck', 'spine'],
    ['head', 'neck', 'head', 'neck'],
    ['lClav', 'chest', 'lShoulder', 'spine'],
    ['lUp', 'lShoulder', 'lElbow', 'lClav'],
    ['lLo', 'lElbow', 'lHand', 'lUp'],
    ['rClav', 'chest', 'rShoulder', 'spine'],
    ['rUp', 'rShoulder', 'rElbow', 'rClav'],
    ['rLo', 'rElbow', 'rHand', 'rUp'],
    ['lPel', 'hip', 'lHip', null],
    ['lTh', 'lHip', 'lKnee', 'lPel'],
    ['lSh', 'lKnee', 'lFoot', 'lTh'],
    ['rPel', 'hip', 'rHip', null],
    ['rTh', 'rHip', 'rKnee', 'rPel'],
    ['rSh', 'rKnee', 'rFoot', 'rTh']
  ];
  var BI = {}; BONES.forEach(function (b, i) { BI[b[0]] = i; });

  // ---------- Grille d'occupation ----------
  function grid(cut, res) {
    var w = cut.width, h = cut.height, cs = Math.max(2, Math.max(w, h) / (res || 96));
    var gw = Math.ceil(w / cs), gh = Math.ceil(h / cs);
    var a = cut.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
    var on = new Uint8Array(gw * gh);
    for (var y = 0; y < h; y++) {
      var gy = Math.min(gh - 1, (y / cs) | 0);
      for (var x = 0; x < w; x++) if (a[(y * w + x) * 4 + 3] > 127) on[gy * gw + Math.min(gw - 1, (x / cs) | 0)] = 1;
    }
    return { gw: gw, gh: gh, cs: cs, on: on, w: w, h: h };
  }

  // Distances géodésiques (coûts 2 / 3) depuis des cellules sources, à l'intérieur du dessin.
  function geodesic(G, seeds) {
    var N = G.gw * G.gh, dist = new Int32Array(N).fill(1e9), par = new Int32Array(N).fill(-1);
    var buckets = [], cur = 0, max = 0;
    function push(p, d) { (buckets[d] || (buckets[d] = [])).push(p); if (d > max) max = d; }
    seeds.forEach(function (s) { if (G.on[s] && dist[s] > 0) { dist[s] = 0; push(s, 0); } });
    var nb = [[1, 0, 2], [-1, 0, 2], [0, 1, 2], [0, -1, 2], [1, 1, 3], [-1, 1, 3], [1, -1, 3], [-1, -1, 3]];
    for (cur = 0; cur <= max; cur++) {
      var b = buckets[cur]; if (!b) continue;
      for (var k = 0; k < b.length; k++) {
        var p = b[k]; if (dist[p] !== cur) continue;
        var x = p % G.gw, y = (p / G.gw) | 0;
        for (var n = 0; n < 8; n++) {
          var nx = x + nb[n][0], ny = y + nb[n][1];
          if (nx < 0 || ny < 0 || nx >= G.gw || ny >= G.gh) continue;
          var q = ny * G.gw + nx; if (!G.on[q]) continue;
          var nd = cur + nb[n][2];
          if (nd < dist[q]) { dist[q] = nd; par[q] = p; push(q, nd); }
        }
      }
    }
    return { dist: dist, par: par };
  }

  // Épaisseur locale (distance au bord, chanfrein 2/3).
  function thickness(G) {
    var W = G.gw, H = G.gh, d = new Int32Array(W * H), x, y, p;
    for (p = 0; p < W * H; p++) d[p] = G.on[p] ? 1e6 : 0;
    function at(x, y) { return (x < 0 || y < 0 || x >= W || y >= H) ? 0 : d[y * W + x]; }
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) { p = y * W + x; if (!d[p]) continue;
      d[p] = Math.min(d[p], at(x - 1, y) + 2, at(x, y - 1) + 2, at(x - 1, y - 1) + 3, at(x + 1, y - 1) + 3); }
    for (y = H - 1; y >= 0; y--) for (x = W - 1; x >= 0; x--) { p = y * W + x; if (!d[p]) continue;
      d[p] = Math.min(d[p], at(x + 1, y) + 2, at(x, y + 1) + 2, at(x + 1, y + 1) + 3, at(x - 1, y + 1) + 3); }
    return d;
  }

  function nearestOn(G, x, y) {
    var gx = Math.max(0, Math.min(G.gw - 1, Math.round(x))), gy = Math.max(0, Math.min(G.gh - 1, Math.round(y)));
    if (G.on[gy * G.gw + gx]) return gy * G.gw + gx;
    for (var r = 1; r < Math.max(G.gw, G.gh); r++) {
      var best = -1, bd = 1e9;
      for (var dy = -r; dy <= r; dy++) for (var dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        var nx = gx + dx, ny = gy + dy;
        if (nx < 0 || ny < 0 || nx >= G.gw || ny >= G.gh || !G.on[ny * G.gw + nx]) continue;
        var dd = dx * dx + dy * dy; if (dd < bd) { bd = dd; best = ny * G.gw + nx; }
      }
      if (best >= 0) return best;
    }
    return gy * G.gw + gx;
  }

  function pathTo(geo, p) { var out = []; while (p >= 0) { out.push(p); p = geo.par[p]; } return out.reverse(); }

  // ---------- Placement automatique ----------
  function autoRig(cut) {
    var G = grid(cut, 96), W = G.gw, H = G.gh, x, y;
    var x0 = W, x1 = 0, y0 = H, y1 = 0;
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) if (G.on[y * W + x]) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    var BW = x1 - x0 + 1, BH = y1 - y0 + 1;
    // Axe du corps : colonne la plus remplie dans la moitié centrale
    var cx = Math.round((x0 + x1) / 2), bestCol = 0, cols = [];
    for (x = Math.round(x0 + BW * 0.2); x <= Math.round(x1 - BW * 0.2); x++) {
      var cnt = 0; for (y = y0; y <= y1; y++) cnt += G.on[y * W + x];
      cols.push([x, cnt]); if (cnt > bestCol) bestCol = cnt;
    }
    // centre du plateau des colonnes les plus remplies (torse plein ou trait vertical)
    var sx = 0, sn = 0;
    cols.forEach(function (c) { if (c[1] >= bestCol * 0.9) { sx += c[0]; sn++; } });
    if (sn) cx = Math.round(sx / sn);
    function runAt(yy, xx) { // segment plein qui contient (xx, yy), ou le plus proche
      var row = yy * W, s = xx;
      if (!G.on[row + s]) {
        var best = -1, bd = 1e9;
        for (var k = 0; k < W; k++) if (G.on[row + k] && Math.abs(k - xx) < bd) { bd = Math.abs(k - xx); best = k; }
        if (best < 0) return null; s = best;
      }
      var a = s, b = s; while (a > 0 && G.on[row + a - 1]) a--; while (b < W - 1 && G.on[row + b + 1]) b++;
      return { a: a, b: b, w: b - a + 1, c: (a + b) / 2 };
    }
    // Cou : rangée la plus étroite sous la tête
    var neckY = Math.round(y0 + BH * 0.25), minW = 1e9, headMax = 0;
    for (y = y0; y <= y0 + BH * 0.2; y++) { var r0 = runAt(y, cx); if (r0) headMax = Math.max(headMax, r0.w); }
    for (y = Math.round(y0 + BH * 0.1); y <= Math.round(y0 + BH * 0.42); y++) {
      var r = runAt(y, cx); if (!r) continue;
      if (r.w < minW - 0.5 && (y > y0 + BH * 0.14 || r.w < headMax * 0.6)) { minW = r.w; neckY = y; }
    }
    // Bassin : haut de l'entrejambe (axe vide entre deux jambes)
    var hipY = -1;
    for (y = y1; y > y0 + BH * 0.4; y--) {
      var empty = !G.on[y * W + cx], L = 0, R = 0;
      for (x = Math.max(0, Math.round(cx - BW * 0.35)); x < cx; x++) L |= G.on[y * W + x];
      for (x = cx + 1; x <= Math.min(W - 1, Math.round(cx + BW * 0.35)); x++) R |= G.on[y * W + x];
      if (empty && L && R) hipY = y - 1; else if (hipY >= 0) break;
    }
    if (hipY < 0) hipY = Math.round(y0 + BH * 0.6);
    hipY = Math.max(neckY + BH * 0.18, Math.min(y1 - BH * 0.15, hipY));
    var hr = runAt(Math.round(hipY), cx), nr = runAt(neckY, cx);
    var hip = [hr ? hr.c : cx, hipY], neck = [nr ? nr.c : cx, neckY];
    var hx = 0, hn = 0;
    for (y = y0; y < neckY; y++) for (x = x0; x <= x1; x++) if (G.on[y * W + x]) { hx += x; hn++; }
    var head = [hn ? hx / hn : neck[0], y0 + (neckY - y0) * 0.22];
    var chest = [neck[0] + (hip[0] - neck[0]) * 0.18, neck[1] + (hip[1] - neck[1]) * 0.18];
    var thick = thickness(G);

    function limb(start, sideSign, yMin, yMax, fallback, down) {
      var s = nearestOn(G, start[0], start[1]), geo = geodesic(G, [s]), best = -1, bd = -1;
      for (var p = 0; p < W * H; p++) {
        if (!G.on[p] || geo.dist[p] >= 1e9) continue;
        var px = p % W, py = (p / W) | 0;
        if (py < yMin || py > yMax) continue;
        if (sideSign < 0 ? px > start[0] - 0.5 : px < start[0] + 0.5) continue;
        // privilégie l'éloignement géodésique, puis horizontal
        var score = down ? geo.dist[p] * 0.4 + py * 3 : geo.dist[p] + Math.abs(px - start[0]) * 0.5;
        if (score > bd) { bd = score; best = p; }
      }
      if (best < 0 || geo.dist[best] < 4) {
        var f = fallback; return { root: f[0], mid: f[1], end: f[2] };
      }
      var path = pathTo(geo, best), n = path.length;
      var t0 = thick[path[0]], rootI = 0;
      for (var i = 0; i < n * 0.4; i++) { rootI = i; if (thick[path[i]] < t0 * 0.6 || thick[path[i]] <= 4) break; }
      var midI = Math.round(rootI + (n - 1 - rootI) * 0.5);
      function pt(i) { var q = path[Math.max(0, Math.min(n - 1, i))]; return [q % W, (q / W) | 0]; }
      return { root: pt(rootI), mid: pt(midI), end: pt(n - 1) };
    }
    var armY0 = neckY - BH * 0.05, armY1 = hipY + BH * 0.12;
    var la = limb(chest, -1, armY0, armY1, [chest, [chest[0] - BW * 0.2, chest[1] + BH * 0.1], [chest[0] - BW * 0.35, chest[1] + BH * 0.2]]);
    var ra = limb(chest, 1, armY0, armY1, [chest, [chest[0] + BW * 0.2, chest[1] + BH * 0.1], [chest[0] + BW * 0.35, chest[1] + BH * 0.2]]);
    var ll = limb(hip, -1, hipY + 1, y1, [hip, [hip[0] - BW * 0.1, hip[1] + (y1 - hipY) * 0.5], [hip[0] - BW * 0.15, y1]], true);
    var rl = limb(hip, 1, hipY + 1, y1, [hip, [hip[0] + BW * 0.1, hip[1] + (y1 - hipY) * 0.5], [hip[0] + BW * 0.15, y1]], true);
    var J = {
      head: head, neck: neck, chest: chest, hip: hip,
      lShoulder: la.root, lElbow: la.mid, lHand: la.end,
      rShoulder: ra.root, rElbow: ra.mid, rHand: ra.end,
      lHip: ll.root, lKnee: ll.mid, lFoot: ll.end,
      rHip: rl.root, rKnee: rl.mid, rFoot: rl.end
    };
    var out = {};
    JOINTS.forEach(function (k) { out[k] = [(J[k][0] + 0.5) * G.cs, (J[k][1] + 0.5) * G.cs]; });
    return out;
  }

  // ---------- Maillage + poids ----------
  function build(cut, joints) {
    var G = grid(cut, 72), W = G.gw, H = G.gh, N = W * H, nb = BONES.length;
    // distances géodésiques à chaque os
    var D = [];
    BONES.forEach(function (b) {
      var a = joints[b[1]], c = joints[b[2]], seeds = [];
      var len = Math.hypot(c[0] - a[0], c[1] - a[1]) / G.cs, steps = Math.max(2, Math.ceil(len * 2));
      for (var s = 0; s <= steps; s++) {
        var t = s / steps;
        seeds.push(nearestOn(G, (a[0] + (c[0] - a[0]) * t) / G.cs - 0.5, (a[1] + (c[1] - a[1]) * t) / G.cs - 0.5));
      }
      D.push(geodesic(G, seeds).dist);
    });
    // os courts (clavicules, bassin) : moins d'influence
    var bias = BONES.map(function (b) { return (b[0].indexOf('Clav') > 0 || b[0].indexOf('Pel') > 0) ? 3 : 0; });
    // cellules utilisées : dessin + 1 cellule de marge (poids copiés depuis la cellule pleine la plus proche)
    var src = new Int32Array(N).fill(-1);
    for (var p = 0; p < N; p++) if (G.on[p]) src[p] = p;
    for (p = 0; p < N; p++) if (!G.on[p]) {
      var x = p % W, y = (p / W) | 0, bestQ = -1;
      for (var dy = -1; dy <= 1 && bestQ < 0; dy++) for (var dx = -1; dx <= 1; dx++) {
        var nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < W && ny < H && G.on[ny * W + nx]) { bestQ = ny * W + nx; break; }
      }
      src[p] = bestQ;
    }
    var cellW = new Float32Array(N * nb);
    for (p = 0; p < N; p++) {
      var q = src[p]; if (q < 0) continue;
      var sum = 0;
      for (var b = 0; b < nb; b++) {
        var d = D[b][q]; if (d >= 1e9) d = 400;
        var w = 1 / Math.pow(1 + (d + bias[b]) / 2, 4);
        cellW[p * nb + b] = w; sum += w;
      }
      for (b = 0; b < nb; b++) cellW[p * nb + b] /= sum || 1;
    }
    // sommets aux coins des cellules
    var VW = W + 1, vid = new Int32Array(VW * (H + 1)).fill(-1), pos = [], uv = [], wi = [], wv = [], idx = [];
    function vert(vx, vy) {
      var k = vy * VW + vx; if (vid[k] >= 0) return vid[k];
      var acc = new Float32Array(nb), c = 0;
      for (var oy = -1; oy <= 0; oy++) for (var ox = -1; ox <= 0; ox++) {
        var cx = vx + ox, cy = vy + oy; if (cx < 0 || cy < 0 || cx >= W || cy >= H) continue;
        var cp = cy * W + cx; if (src[cp] < 0) continue;
        for (var bb = 0; bb < nb; bb++) acc[bb] += cellW[cp * nb + bb]; c++;
      }
      var order = []; for (var i = 0; i < nb; i++) order.push(i);
      order.sort(function (a, b) { return acc[b] - acc[a]; });
      var s = acc[order[0]] + acc[order[1]] + acc[order[2]] || 1;
      for (i = 0; i < 3; i++) { wi.push(order[i]); wv.push(acc[order[i]] / s); }
      var px = Math.min(G.w, vx * G.cs), py = Math.min(G.h, vy * G.cs);
      pos.push(px, py); uv.push(px / G.w, py / G.h);
      vid[k] = pos.length / 2 - 1; return vid[k];
    }
    for (var cy = 0; cy < H; cy++) for (var cx = 0; cx < W; cx++) {
      if (src[cy * W + cx] < 0) continue;
      var a0 = vert(cx, cy), a1 = vert(cx + 1, cy), a2 = vert(cx, cy + 1), a3 = vert(cx + 1, cy + 1);
      idx.push(a0, a1, a2, a1, a3, a2);
    }
    return {
      pos: new Float32Array(pos), uv: new Float32Array(uv), idx: new Uint16Array(idx),
      wi: new Uint8Array(wi), wv: new Float32Array(wv), out: new Float32Array(pos.length), n: pos.length / 2
    };
  }

  function wrap(a) { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; }

  // ---------- Pose ----------
  // spec : { d:{os:delta}, abs:{os:[angle, poids]}, x, y (en hauteurs de perso), sx, sy, lock (pieds au sol) }
  function pose(model, spec) {
    var J = model.joints, Hh = model.height, nb = BONES.length;
    var acc = new Float32Array(nb), P = {}, M = new Float32Array(nb * 6), restAng = model.restAng;
    P.hip = J.hip.slice();
    for (var i = 0; i < nb; i++) {
      var b = BONES[i], parA = b[3] ? acc[BI[b[3]]] : 0;
      var dlt = (spec.d && spec.d[b[0]]) || 0;
      var ab = spec.abs && spec.abs[b[0]];
      if (ab && ab[1] > 0) dlt += wrap(ab[0] - restAng[i] - parA) * ab[1];
      acc[i] = parA + dlt;
      var s = P[b[1]], a = J[b[1]], e = J[b[2]], co = Math.cos(acc[i]), si = Math.sin(acc[i]);
      var vx = e[0] - a[0], vy = e[1] - a[1];
      P[b[2]] = [s[0] + co * vx - si * vy, s[1] + si * vx + co * vy];
      // x' = R(v - a) + s
      M[i * 6] = co; M[i * 6 + 1] = si; M[i * 6 + 2] = -si; M[i * 6 + 3] = co;
      M[i * 6 + 4] = s[0] - (co * a[0] - si * a[1]); M[i * 6 + 5] = s[1] - (si * a[0] + co * a[1]);
    }
    var ox = (spec.x || 0) * Hh, oy = (spec.y || 0) * Hh;
    if (spec.lock !== false) {
      var restLow = Math.max(J.lFoot[1], J.rFoot[1]), low = Math.max(P.lFoot[1], P.rFoot[1]);
      oy += restLow - low;
    }
    var sx = spec.sx || 1, sy = spec.sy || 1, gx = J.hip[0], gy = model.ground;
    for (i = 0; i < nb; i++) {
      var o = i * 6;
      M[o + 4] += ox; M[o + 5] += oy;
      // échelle autour du point au sol
      M[o] *= sx; M[o + 2] *= sx; M[o + 4] = (M[o + 4] - gx) * sx + gx;
      M[o + 1] *= sy; M[o + 3] *= sy; M[o + 5] = (M[o + 5] - gy) * sy + gy;
    }
    for (var k in P) P[k] = [(P[k][0] + ox - gx) * sx + gx, (P[k][1] + oy - gy) * sy + gy];
    return { M: M, joints: P };
  }

  function skin(mesh, M) {
    var p = mesh.pos, o = mesh.out, wi = mesh.wi, wv = mesh.wv;
    for (var v = 0, n = mesh.n; v < n; v++) {
      var x = p[v * 2], y = p[v * 2 + 1], X = 0, Y = 0;
      for (var k = 0; k < 3; k++) {
        var w = wv[v * 3 + k]; if (w < 1e-4) continue;
        var m = wi[v * 3 + k] * 6;
        X += w * (M[m] * x + M[m + 2] * y + M[m + 4]);
        Y += w * (M[m + 1] * x + M[m + 3] * y + M[m + 5]);
      }
      o[v * 2] = X; o[v * 2 + 1] = Y;
    }
    return o;
  }

  // Prépare un modèle animable à partir d'une découpe + articulations
  function model(cut, joints) {
    var restAng = BONES.map(function (b) {
      var a = joints[b[1]], e = joints[b[2]];
      return Math.atan2(e[1] - a[1], e[0] - a[0]);
    });
    var mesh = build(cut, joints);
    var minY = 1e9, maxY = -1e9;
    for (var i = 0; i < mesh.n; i++) { var y = mesh.pos[i * 2 + 1]; if (y < minY) minY = y; if (y > maxY) maxY = y; }
    var ground = Math.max(joints.lFoot[1], joints.rFoot[1]);
    return { cut: cut, joints: joints, restAng: restAng, mesh: mesh, top: minY, bottom: maxY,
      ground: ground, height: Math.max(20, ground - minY) };
  }

  return { JOINTS: JOINTS, MINOR: MINOR, BONES: BONES, autoRig: autoRig, model: model, pose: pose, skin: skin };
})();
