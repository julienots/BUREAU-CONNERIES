// Interface de Mine Vive : écrans, troupe, détourage, squelette, animation, exports.
(function () {
  function $(id) { return document.getElementById(id); }
  var NAMES = ['Zigzag', 'Patatras', 'Biscotin', 'Filou', 'Gribouille', 'Ramdam', 'Trottin', 'Pouic', 'Bidule', 'Frisotte', 'Tambouille', 'Cabriole'];
  var S = {
    screen: 'studio', src: null, detect: null, sens: 0.5,
    cur: null,          // { id, name, created, cut, joints, model, isNew }
    anim: 'marche', scene: 'cahier', flip: false, size: 128,
    t: 0, last: 0, raf: 0, renderer: null, troupe: []
  };
  var DPR = Math.min(2, window.devicePixelRatio || 1);

  // ---------- Utilitaires ----------
  function show(id) {
    document.querySelectorAll('.screen').forEach(function (s) { s.classList.toggle('on', s.id === id); });
    S.screen = id;
    if (id === 'anim') startLoop(); else stopLoop();
    if (id === 'detect') drawDetect();
    if (id === 'rig') drawRig();
  }
  var toastT = 0;
  function toast(msg, action, fn) {
    var t = $('toast'); t.innerHTML = '';
    var sp = document.createElement('span'); sp.textContent = msg; t.appendChild(sp);
    if (action) {
      var b = document.createElement('button'); b.className = 'btn'; b.textContent = action;
      b.onclick = function () { t.hidden = true; fn(); }; t.appendChild(b);
    }
    t.hidden = false; clearTimeout(toastT);
    toastT = setTimeout(function () { t.hidden = true; }, action ? 6000 : 3500);
  }
  function busy(on, txt, p) {
    $('busy').hidden = !on;
    if (txt) $('busy-txt').textContent = txt;
    $('busy-fill').style.width = Math.round((p || 0) * 100) + '%';
  }
  function frame() { return new Promise(function (r) { requestAnimationFrame(function () { setTimeout(r, 0); }); }); }
  function fitCanvas(c) {
    var r = c.getBoundingClientRect(), w = Math.max(1, Math.round(r.width * DPR)), h = Math.max(1, Math.round(r.height * DPR));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    return { w: w, h: h };
  }
  function fitImage(iw, ih, W, H, m) {
    var s = Math.min((W - 2 * m) / iw, (H - 2 * m) / ih);
    return { s: s, x: (W - iw * s) / 2, y: (H - ih * s) / 2 };
  }
  function newName() {
    var used = {}; S.troupe.forEach(function (p) { used[p.name] = 1; });
    for (var i = 0; i < 40; i++) {
      var n = NAMES[(Math.random() * NAMES.length) | 0] + (i > 10 ? ' ' + (i - 9) : '');
      if (!used[n]) return n;
    }
    return 'Crayonné ' + (S.troupe.length + 1);
  }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  // ---------- Troupe ----------
  function refreshTroupe() {
    return Store.all().then(function (list) {
      S.troupe = list;
      var box = $('troupe'); box.innerHTML = '';
      $('troupe-empty').hidden = list.length > 0;
      list.forEach(function (p) {
        var c = document.createElement('div'); c.className = 'card'; c.setAttribute('role', 'button');
        var im = document.createElement('img'); im.src = p.png; im.alt = '';
        var nm = document.createElement('span'); nm.textContent = p.name;
        var del = document.createElement('button'); del.className = 'del'; del.setAttribute('aria-label', 'Supprimer ' + p.name);
        del.innerHTML = '<svg><use href="#i-trash"/></svg>';
        del.onclick = function (e) {
          e.stopPropagation();
          toast('Effacer ' + p.name + ' ?', 'Effacer', function () { Store.del(p.id).then(refreshTroupe); Sfx.soft(); });
        };
        c.onclick = function () { openPerso(p); };
        c.appendChild(im); c.appendChild(nm); c.appendChild(del); box.appendChild(c);
      });
    });
  }
  function openPerso(p) {
    busy(true, 'Réveil de ' + p.name + '…', 0.3);
    var im = new Image();
    im.onload = function () {
      var c = document.createElement('canvas'); c.width = p.w; c.height = p.h;
      c.getContext('2d').drawImage(im, 0, 0, p.w, p.h);
      frame().then(function () {
        try {
          S.cur = { id: p.id, name: p.name, created: p.created, cut: c, joints: p.joints, isNew: false };
          S.cur.model = Rig.model(c, p.joints);
          busy(false); enterAnim();
        } catch (e) { busy(false); toast('Ce perso est abîmé, impossible de l\'ouvrir.'); }
      });
    };
    im.onerror = function () { busy(false); toast('Image du perso illisible.'); };
    im.src = p.png;
  }
  function savePerso() {
    var c = S.cur; if (!c) return Promise.resolve();
    return Store.put({ id: c.id, name: c.name, created: c.created, w: c.cut.width, h: c.cut.height,
      joints: c.joints, png: c.cut.toDataURL('image/png') }).then(refreshTroupe);
  }

  // ---------- Photo -> détourage ----------
  function loadImage(src, revoke) {
    busy(true, 'Je regarde ton dessin…', 0.15);
    var im = new Image();
    im.onload = function () {
      frame().then(function () {
        S.src = Segment.toCanvas(im, 1400);
        if (revoke) URL.revokeObjectURL(src);
        S.cur = null;
        runDetect().then(function () { busy(false); show('detect'); });
      });
    };
    im.onerror = function () { busy(false); Sfx.err(); toast('Impossible de lire cette image.'); };
    im.src = src;
  }
  function runDetect() {
    busy(true, 'Je cherche les traits…', 0.5);
    return frame().then(function () {
      try { S.detect = Segment.run(S.src, S.sens); }
      catch (e) { S.detect = { error: 'Oups, le détourage a échoué. Réessaie avec une autre photo.' }; }
      var err = S.detect.error;
      $('detect-msg').textContent = err || 'Les traits trouvés sont en rouge, le reste est grisé. Si un bout manque, monte la sensibilité.';
      $('btn-detect-ok').disabled = !!err;
      if (err) Sfx.err();
      drawDetect();
    });
  }
  function drawDetect() {
    var c = $('cv-detect'), sz = fitCanvas(c), g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, sz.w, sz.h);
    var p = S.detect && S.detect.preview; if (!p) return;
    var f = fitImage(p.width, p.height, sz.w, sz.h, 8 * DPR);
    g.drawImage(p, f.x, f.y, p.width * f.s, p.height * f.s);
  }

  // ---------- Squelette ----------
  var rigView = null, drag = null;
  function drawRig() {
    if (!S.cur) return;
    var c = $('cv-rig'), sz = fitCanvas(c), g = c.getContext('2d'), cut = S.cur.cut, J = S.cur.joints;
    g.fillStyle = '#F5ECD7'; g.fillRect(0, 0, sz.w, sz.h);
    var f = fitImage(cut.width, cut.height, sz.w, sz.h, 28 * DPR); rigView = f;
    g.drawImage(cut, f.x, f.y, cut.width * f.s, cut.height * f.s);
    function P(k) { return [f.x + J[k][0] * f.s, f.y + J[k][1] * f.s]; }
    g.lineCap = 'round';
    Rig.BONES.forEach(function (b) {
      var a = P(b[1]), e = P(b[2]);
      g.strokeStyle = 'rgba(51,49,59,.85)'; g.lineWidth = 7 * DPR;
      g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(e[0], e[1]); g.stroke();
      g.strokeStyle = b[0][0] === 'l' ? '#2E9C8F' : b[0][0] === 'r' ? '#E9A23B' : '#F5ECD7'; g.lineWidth = 3 * DPR;
      g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(e[0], e[1]); g.stroke();
    });
    Rig.JOINTS.forEach(function (k) {
      var p = P(k), minor = Rig.MINOR[k], r = (minor ? 7 : 11) * DPR * (drag === k ? 1.6 : 1);
      g.fillStyle = minor ? '#2E9C8F' : '#E2543B'; g.strokeStyle = '#33313B'; g.lineWidth = 3 * DPR;
      g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill(); g.stroke();
    });
  }
  function rigPointer() {
    var c = $('cv-rig');
    function pos(e) { var r = c.getBoundingClientRect(); return [(e.clientX - r.left) * DPR, (e.clientY - r.top) * DPR]; }
    c.addEventListener('pointerdown', function (e) {
      if (!rigView || !S.cur) return;
      var p = pos(e), best = null, bd = 34 * DPR, J = S.cur.joints;
      Rig.JOINTS.forEach(function (k) {
        var x = rigView.x + J[k][0] * rigView.s, y = rigView.y + J[k][1] * rigView.s;
        var d = Math.hypot(x - p[0], y - p[1]) - (Rig.MINOR[k] ? 0 : 6 * DPR);
        if (d < bd) { bd = d; best = k; }
      });
      if (best) { drag = best; c.setPointerCapture(e.pointerId); Sfx.pop(); drawRig(); }
    });
    c.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var p = pos(e), cut = S.cur.cut;
      S.cur.joints[drag] = [Math.max(0, Math.min(cut.width, (p[0] - rigView.x) / rigView.s)),
        Math.max(0, Math.min(cut.height, (p[1] - rigView.y) / rigView.s))];
      S.cur.dirty = true; drawRig();
    });
    function up() { if (drag) { drag = null; drawRig(); } }
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
  }
  function rigDone() {
    busy(true, 'Je pose les os…', 0.4);
    frame().then(function () {
      try {
        S.cur.model = Rig.model(S.cur.cut, S.cur.joints);
      } catch (e) { busy(false); Sfx.err(); toast('Le squelette ne tient pas. Replace les ronds sur le dessin.'); return; }
      busy(true, 'Je le range dans ta troupe…', 0.8);
      savePerso().then(function () { busy(false); Sfx.yay(); S.cur.isNew = false; enterAnim(); });
    });
  }

  // ---------- Animation ----------
  function enterAnim() {
    $('perso-name').value = S.cur.name;
    if (!S.renderer) {
      try { S.renderer = new Renderer($('cv-gl')); }
      catch (e) { toast('Ce téléphone ne permet pas l\'affichage animé (WebGL).'); return; }
    }
    S.renderer.setModel(S.cur.model);
    S.t = 0; show('anim');
  }
  function startLoop() { if (!S.raf) { S.last = performance.now(); S.raf = requestAnimationFrame(loop); } }
  function stopLoop() { if (S.raf) cancelAnimationFrame(S.raf); S.raf = 0; }
  function loop(now) {
    S.raf = requestAnimationFrame(loop);
    var dt = Math.min(0.1, (now - S.last) / 1000); S.last = now; S.t += dt;
    var m = S.cur && S.cur.model; if (!m) return;
    var bg = $('cv-bg'), gl = $('cv-gl'), sz = fitCanvas(bg); fitCanvas(gl);
    var a = Anims.get(S.anim), P = Rig.pose(m, a.f(S.t));
    if (!m.halfW) { m.halfW = 1; for (var i = 0; i < m.mesh.n; i++) m.halfW = Math.max(m.halfW, Math.abs(m.mesh.pos[i * 2] - m.joints.hip[0])); }
    var mw = m.halfW;
    var s = Math.min(sz.h * 0.58 / m.height, sz.w * 0.44 / mw), groundY = sz.h * 0.86;
    var air = Math.max(0, m.ground - Math.max(P.joints.lFoot[1], P.joints.rFoot[1])) / m.height;
    Scenes.draw(bg.getContext('2d'), S.scene, sz.w, sz.h, groundY, S.t * a.speed * m.height * s * (S.flip ? -1 : 1),
      { x: sz.w / 2, w: mw * s * 0.7, k: Math.max(0.4, 1 - air * 1.5) }, true);
    S.renderer.draw(Rig.skin(m.mesh, P.M), { s: s, ox: sz.w / 2, oy: groundY, flip: S.flip });
  }
  function chips(boxId, list, key, onPick) {
    var box = $(boxId); box.innerHTML = '';
    list.forEach(function (it) {
      var b = document.createElement('button'); b.className = 'chip'; b.textContent = it.label; b.dataset.v = it.id;
      b.onclick = function () {
        S[key] = it.id; box.querySelectorAll('.chip').forEach(function (x) { x.classList.toggle('on', x === b); });
        if (onPick) onPick(it);
      };
      if (String(S[key]) === String(it.id)) b.classList.add('on');
      box.appendChild(b);
    });
  }

  // ---------- Exports ----------
  function doExport(kind) {
    $('sheet').hidden = true;
    var m = S.cur.model, opt = { name: S.cur.name, scene: S.scene, flip: S.flip, size: S.size };
    var a = Anims.get(S.anim), label = { gif: 'Je fabrique le GIF…', video: 'J\'enregistre la vidéo…', sheetpng: 'Je dessine la planche…' }[kind];
    busy(true, label, 0.05);
    stopLoop();
    var pr = function (p) { $('busy-fill').style.width = Math.round(p * 100) + '%'; };
    var job = kind === 'gif' ? Exporter.gif(m, a, opt, pr) : kind === 'video' ? Exporter.video(m, a, opt, pr) : Exporter.sheet(m, opt, pr);
    job.then(function (r) {
      busy(false); startLoop();
      if (!r.file || !r.file.ok) { Sfx.err(); toast('Enregistrement impossible : ' + ((r.file && r.file.error) || 'erreur inconnue')); return; }
      Sfx.yay();
      var msg = 'Enregistré dans ' + (r.file.where || 'Téléchargements') + ' : ' + r.name;
      if (window.MineViveAndroid) toast(msg, 'Partager', function () { Exporter.share(r.name, r.mime); });
      else toast(msg);
    }).catch(function (e) { busy(false); startLoop(); Sfx.err(); toast((e && e.message) || 'L\'export a échoué.'); });
  }

  // ---------- Retour système (Android) ----------
  window.mvBack = function () {
    if (!$('busy').hidden) return true;
    if (!$('sheet').hidden) { $('sheet').hidden = true; return true; }
    if (S.screen === 'anim') { show('home'); return true; }
    if (S.screen === 'rig') { if (S.cur && S.cur.isNew) show('detect'); else enterAnim(); return true; }
    if (S.screen === 'detect') { show('home'); return true; }
    return false;
  };

  // ---------- Branchements ----------
  function wire() {
    document.addEventListener('pointerdown', function (e) {
      if (e.target.closest('.btn,.chip,.icon-btn,.card')) Sfx.pop();
    });
    ['in-cam', 'in-pick'].forEach(function (id) {
      $(id).addEventListener('change', function (e) {
        var f = e.target.files && e.target.files[0]; e.target.value = '';
        if (f) loadImage(URL.createObjectURL(f), true);
      });
    });
    $('sens').addEventListener('change', function (e) { S.sens = e.target.value / 100; runDetect().then(function () { busy(false); }); });
    $('btn-detect-ok').onclick = function () {
      if (!S.detect || !S.detect.cut) return;
      var cut = S.detect.cut;
      S.cur = { id: uid(), name: newName(), created: Date.now(), cut: cut, joints: Rig.autoRig(cut), isNew: true };
      show('rig');
    };
    $('btn-rig-ok').onclick = rigDone;
    $('perso-name').addEventListener('change', function (e) {
      var v = e.target.value.trim().slice(0, 24); if (!v || !S.cur) return;
      S.cur.name = v; savePerso();
    });
    $('perso-name').addEventListener('keydown', function (e) { if (e.key === 'Enter') e.target.blur(); });
    var muteIcon = function () {
      document.querySelectorAll('[data-act="mute"] use').forEach(function (u) { u.setAttribute('href', Sfx.isMuted() ? '#i-mute' : '#i-snd'); });
    };
    muteIcon();
    document.addEventListener('click', function (e) {
      var el = e.target.closest('[data-act]'); if (!el) return;
      var act = el.dataset.act;
      if (act === 'mute') { Sfx.toggle(); muteIcon(); }
      else if (act === 'home') { show('home'); }
      else if (act === 'detect') { if (S.cur && !S.cur.isNew) enterAnim(); else show('detect'); }
      else if (act === 'demo') { loadImage('img/demo-taillou.jpg'); }
      else if (act === 'autorig') { S.cur.joints = Rig.autoRig(S.cur.cut); drawRig(); }
      else if (act === 'editrig') { S.cur.joints = JSON.parse(JSON.stringify(S.cur.joints)); show('rig'); }
      else if (act === 'flip') { S.flip = !S.flip; }
      else if (act === 'export') { $('sheet').hidden = false; }
      else if (act === 'close') { $('sheet').hidden = true; }
      else if (act === 'gif' || act === 'video' || act === 'sheetpng') { doExport(act); }
    });
    $('sheet').addEventListener('click', function (e) { if (e.target.id === 'sheet') $('sheet').hidden = true; });
    chips('moves', Anims.list, 'anim', function () { S.t = 0; });
    chips('scenes', Scenes.list, 'scene');
    chips('sheet-size', [{ id: 64, label: 'Cases 64 px' }, { id: 128, label: '128 px' }, { id: 256, label: '256 px' }], 'size');
    rigPointer();
    window.addEventListener('resize', function () { if (S.screen === 'detect') drawDetect(); if (S.screen === 'rig') drawRig(); });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stopLoop(); else if (S.screen === 'anim') startLoop();
    });
  }

  // ---------- Démarrage ----------
  function preload(src) { return new Promise(function (r) { var i = new Image(); i.onload = i.onerror = r; i.src = src; }); }
  wire();
  Splash.intro().then(function () {
    show('loading');
    return Splash.loading([
      function () { return document.fonts ? Promise.all([document.fonts.load('700 30px Fredoka'), document.fonts.load('20px "Patrick Hand"')]) : null; },
      function () { return preload('img/demo-taillou.jpg'); },
      function () { return refreshTroupe(); },
      function () { return new Promise(function (r) { setTimeout(r, 700); }); }
    ]);
  }).then(function () { show('home'); });
  window.MineVive = { state: S, show: show, loadImage: loadImage };
})();
