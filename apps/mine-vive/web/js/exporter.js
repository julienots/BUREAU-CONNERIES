// Exports : GIF, vidéo (MediaRecorder), planche de sprites PNG + JSON. Enregistrement via le pont Android si présent.
var Exporter = (function () {
  var R = null, glc = null;
  function renderer(w, h) {
    if (!R) { glc = document.createElement('canvas'); R = new Renderer(glc); }
    glc.width = w; glc.height = h;
    return R;
  }
  function slug(s) {
    return (s || 'perso').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'perso';
  }

  // Cadre commun à toutes les images : boîte englobante de la pose sur toutes les animations demandées.
  function frameBox(model, anims, fps) {
    var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, m = model.mesh;
    anims.forEach(function (a) {
      var n = Math.max(1, Math.round(a.dur * fps));
      for (var i = 0; i < n; i++) {
        var v = Rig.skin(m, Rig.pose(model, a.f(i / fps * 1)).M);
        for (var k = 0; k < m.n; k++) {
          var x = v[k * 2], y = v[k * 2 + 1];
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
      }
    });
    var ax = model.joints.hip[0], gy = model.ground;
    // symétrique autour de l'axe pour garder le pivot au centre
    var half = Math.max(ax - x0, x1 - ax);
    return { half: half, up: gy - y0, down: Math.max(0, y1 - gy) };
  }

  function renderFrames(model, anims, fps, W, H, opt) {
    var box = frameBox(model, anims, fps), pad = 0.06;
    var s = Math.min(W * (1 - 2 * pad) / (2 * box.half), H * (1 - 2 * pad) / (box.up + box.down + (opt.scene ? box.up * 0.15 : 0)));
    var groundY = H * pad + (box.up + (opt.scene ? box.up * 0.05 : 0)) * s;
    if (opt.scene) groundY = Math.min(H * 0.9, groundY + (H - groundY - box.down * s) * 0.5);
    var r = renderer(W, H), out = [];
    r.setModel(model);
    var c2 = document.createElement('canvas'); c2.width = W; c2.height = H;
    var g = c2.getContext('2d', { willReadFrequently: true });
    anims.forEach(function (a) {
      var n = Math.max(1, Math.round(a.dur * fps)), frames = [];
      for (var i = 0; i < n; i++) {
        var t = i / fps, P = Rig.pose(model, a.f(t));
        r.draw(Rig.skin(model.mesh, P.M), { s: s, ox: W / 2, oy: groundY, flip: opt.flip });
        g.clearRect(0, 0, W, H);
        if (opt.scene && opt.scene !== 'vide') {
          var air = Math.max(0, model.ground - Math.max(P.joints.lFoot[1], P.joints.rFoot[1])) / model.height;
          Scenes.draw(g, opt.scene, W, H, groundY, t * a.speed * model.height * s * (opt.flip ? -1 : 1),
            { x: W / 2, w: box.half * s * 0.8, k: Math.max(0.4, 1 - air * 1.5) }, false);
        }
        g.drawImage(glc, 0, 0);
        if (opt.onFrame) opt.onFrame(g, c2); else frames.push(g.getImageData(0, 0, W, H));
      }
      out.push({ anim: a, frames: frames, n: n });
    });
    return { list: out, groundY: groundY, scale: s };
  }

  function b64(bytes) {
    var s = '', CH = 0x8000;
    for (var i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    return btoa(s);
  }

  // Enregistre un fichier : pont Android (Téléchargements/MineVive) sinon téléchargement navigateur.
  function save(name, mime, bytes) {
    var br = window.MineViveAndroid;
    if (br && br.saveFile) {
      var res = br.saveFile(name, mime, b64(bytes));
      try { return JSON.parse(res); } catch (e) { return { ok: false, error: String(res) }; }
    }
    var url = URL.createObjectURL(new Blob([bytes], { type: mime })), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    return { ok: true, where: 'Téléchargements', name: name };
  }
  function share(name, mime) {
    var br = window.MineViveAndroid;
    if (br && br.shareFile) br.shareFile(name, mime);
  }
  function tick() { return new Promise(function (r) { setTimeout(r, 0); }); }

  function gif(model, anim, opt, progress) {
    var W = 320, H = 320, fps = 15;
    progress(0.1);
    return tick().then(function () {
      var res = renderFrames(model, [anim], fps, W, H, { scene: opt.scene, flip: opt.flip });
      progress(0.5);
      return tick().then(function () {
        var data = res.list[0].frames.map(function (f) { return f.data; });
        var bytes = GifEnc.encode(data, W, H, Math.round(100 / fps), opt.scene === 'vide');
        progress(1);
        var name = slug(opt.name) + '-' + anim.id + '.gif';
        return { file: save(name, 'image/gif', bytes), name: name, mime: 'image/gif' };
      });
    });
  }

  function sheet(model, opt, progress) {
    var fps = 12, size = opt.size || 128, anims = Anims.list;
    progress(0.1);
    return tick().then(function () {
      var res = renderFrames(model, anims, fps, size, size, { flip: opt.flip });
      var cols = 0; res.list.forEach(function (r) { cols = Math.max(cols, r.n); });
      var c = document.createElement('canvas'); c.width = cols * size; c.height = anims.length * size;
      var g = c.getContext('2d');
      var base = slug(opt.name), json = {
        meta: { app: 'Mine Vive - Super Essence Studio', image: base + '-planche.png', format: 'RGBA8888',
          size: { w: c.width, h: c.height }, frameWidth: size, frameHeight: size, fps: fps,
          pivot: { x: 0.5, y: +(res.groundY / size).toFixed(4) }, note: 'Une ligne par animation, images de gauche à droite, en boucle.' },
        animations: {}, frames: {}
      };
      res.list.forEach(function (r, row) {
        var names = [];
        r.frames.forEach(function (f, i) {
          g.putImageData(f, i * size, row * size);
          var nm = r.anim.id + '_' + i; names.push(nm);
          json.frames[nm] = { frame: { x: i * size, y: row * size, w: size, h: size }, rotated: false, trimmed: false,
            spriteSourceSize: { x: 0, y: 0, w: size, h: size }, sourceSize: { w: size, h: size }, duration: Math.round(1000 / fps) };
        });
        json.animations[r.anim.id] = { row: row, frames: r.n, fps: fps, loop: true, names: names };
      });
      progress(0.8);
      return new Promise(function (res2) { c.toBlob(res2, 'image/png'); }).then(function (blob) { return blob.arrayBuffer(); }).then(function (buf) {
        var f1 = save(base + '-planche.png', 'image/png', new Uint8Array(buf));
        var f2 = save(base + '-planche.json', 'application/json', new TextEncoder().encode(JSON.stringify(json, null, 1)));
        progress(1);
        return { file: f1.ok && f2.ok ? f1 : (f1.ok ? f2 : f1), name: base + '-planche.png', mime: 'image/png' };
      });
    });
  }

  function videoMime() {
    if (!window.MediaRecorder) return null;
    var c = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    for (var i = 0; i < c.length; i++) if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(c[i])) return c[i];
    return null;
  }

  function video(model, anim, opt, progress) {
    var mime = videoMime();
    if (!mime || !HTMLCanvasElement.prototype.captureStream) return Promise.reject(new Error('Ce téléphone ne sait pas enregistrer de vidéo ici. Essaie le GIF.'));
    var W = 720, H = 720, fps = 30, secs = Math.max(4, Math.ceil(4 / anim.dur) * anim.dur);
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var g = c.getContext('2d');
    var box = frameBox(model, [anim], 15), pad = 0.1;
    var s = Math.min(W * (1 - 2 * pad) / (2 * box.half), H * 0.62 / (box.up + box.down));
    var groundY = H * 0.84, r = renderer(W, H);
    r.setModel(model);
    var scene = opt.scene === 'vide' ? 'cahier' : opt.scene;
    function paint(t) {
      var P = Rig.pose(model, anim.f(t));
      r.draw(Rig.skin(model.mesh, P.M), { s: s, ox: W / 2, oy: groundY, flip: opt.flip });
      var air = Math.max(0, model.ground - Math.max(P.joints.lFoot[1], P.joints.rFoot[1])) / model.height;
      Scenes.draw(g, scene, W, H, groundY, t * anim.speed * model.height * s * (opt.flip ? -1 : 1),
        { x: W / 2, w: box.half * s * 0.8, k: Math.max(0.4, 1 - air * 1.5) }, false);
      g.drawImage(glc, 0, 0);
    }
    paint(0);
    return new Promise(function (resolve, reject) {
      var stream = c.captureStream(fps), chunks = [];
      var rec;
      try { rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4000000 }); } catch (e) { reject(e); return; }
      rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      rec.onerror = function (e) { reject(e.error || new Error('enregistrement')); };
      rec.onstop = function () {
        new Blob(chunks, { type: mime.split(';')[0] }).arrayBuffer().then(function (buf) {
          var ext = mime.indexOf('mp4') >= 0 ? 'mp4' : 'webm', name = slug(opt.name) + '-' + anim.id + '.' + ext;
          resolve({ file: save(name, 'video/' + ext, new Uint8Array(buf)), name: name, mime: 'video/' + ext });
        }, reject);
      };
      rec.start(250);
      var t0 = performance.now();
      (function loop() {
        var t = (performance.now() - t0) / 1000;
        if (t >= secs) { paint(secs); rec.stop(); stream.getTracks().forEach(function (k) { k.stop(); }); return; }
        paint(t); progress(t / secs);
        requestAnimationFrame(loop);
      })();
    });
  }

  return { gif: gif, sheet: sheet, video: video, share: share, slug: slug };
})();
