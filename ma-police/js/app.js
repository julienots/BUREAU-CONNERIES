/* Ma Police — interface. Écrans : intro studio → chargement → accueil → feuille (1/4) → photo (2/4)
 * → vérification (3/4) → résultat (4/4) ; « Mes polices ». Tout reste sur l'appareil. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* stockage bloqué : sans conséquence */ } },
  };
  const PLANCHES = MPFont.PLANCHES;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const frame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

  /* ====================== son ====================== */
  let actx = null, muet = store.get('mp_muet') === '1';
  function plop(freq) {
    if (muet) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(freq || 560, t); o.frequency.exponentialRampToValueAtTime((freq || 560) * 0.55, t + 0.08);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
      o.connect(g).connect(actx.destination); o.start(t); o.stop(t + 0.12);
    } catch (e) { /* pas d'audio : on continue en silence */ }
  }
  function majSon() {
    const b = $('#btn-son');
    b.innerHTML = `<svg class="i"><use href="#i-${muet ? 'muet' : 'son'}"/></svg>`;
    b.setAttribute('aria-label', muet ? 'Remettre le son' : 'Couper le son');
  }
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.btn, .case, .lettres button');
    if (b && !b.disabled) plop(b.classList.contains('rouge') ? 380 : 560);
  });
  document.addEventListener('visibilitychange', () => {
    if (!actx) return;
    try { if (document.hidden) actx.suspend(); else actx.resume(); } catch (e) { /* rien */ }
  });

  /* ====================== messages ====================== */
  let toastT = 0;
  function toast(msg, ms) {
    const t = $('#toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, ms || 3200);
  }
  function occupe(msg) { $('#occupe-txt').textContent = msg; $('#occupe').hidden = false; }
  function libre() { $('#occupe').hidden = true; }
  window.addEventListener('error', () => { libre(); toast("Oups, quelque chose a coincé. Réessaie, ta police est enregistrée."); });
  window.addEventListener('unhandledrejection', () => { libre(); toast("Oups, quelque chose a coincé. Réessaie, ta police est enregistrée."); });

  /* ====================== navigation (bouton retour du téléphone compris) ====================== */
  const pile = [];
  let tiroirOuvert = null;
  function afficher(id) {
    $$('.vue').forEach((v) => { v.hidden = v.id !== id; });
    const v = $('#' + id); const d = $('.defile', v); if (d) d.scrollTop = 0;
    if (ECRANS[id]) ECRANS[id]();
  }
  function aller(id, opts) {
    if (opts && opts.reset) { pile.length = 0; pile.push(...opts.reset); }
    pile.push(id);
    try { history.pushState({ n: pile.length }, ''); } catch (e) { /* rien */ }
    afficher(id);
  }
  function retour() { try { history.back(); } catch (e) { surRetour(); } }
  function surRetour() {
    if (tiroirOuvert) { fermerTiroir(); return; }
    if (pile.length > 1) { pile.pop(); afficher(pile[pile.length - 1]); }
    else { try { history.pushState({ n: 1 }, ''); } catch (e) { /* rien */ } }
  }
  window.addEventListener('popstate', surRetour);
  document.addEventListener('click', (e) => { if (e.target.closest('[data-retour]')) retour(); });

  function ouvrirTiroir(html, init) {
    fermerTiroir(true);
    const v = document.createElement('div'); v.className = 'voile';
    v.innerHTML = `<div class="tiroir" role="dialog" aria-modal="true">${html}</div>`;
    v.addEventListener('click', (e) => { if (e.target === v) retour(); });
    document.body.appendChild(v);
    tiroirOuvert = v;
    try { history.pushState({ tiroir: 1 }, ''); } catch (e) { /* rien */ }
    if (init) init(v.firstElementChild);
    return v.firstElementChild;
  }
  function fermerTiroir(silencieux) {
    if (!tiroirOuvert) return;
    const v = tiroirOuvert; tiroirOuvert = null;
    if (v._fermer) v._fermer();
    v.remove();
    if (silencieux === true) { /* remplacé par un autre tiroir */ }
  }

  /* ====================== état ====================== */
  let police = null;        // police en cours (enregistrement complet)
  let planche = PLANCHES[0];
  let session = null;       // analyse d'une feuille : { planche, slots:[{items:[]}] }
  let source = null;        // canvas de la photo (orientée)
  let cadrage = null;       // {x0,y0,x1,y1} en pixels de la photo
  let analyse = null;       // résultat affiché sur la photo
  const cache = new Map();  // contours déjà calculés
  let fontFace = null, fontN = 0;

  function nouvellePolice() {
    return {
      id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name: 'Mon écriture', created: Date.now(), settings: { weight: 0, slant: 0, spacing: 50 }, glyphs: {}, done: {},
    };
  }
  let saveT = 0;
  function enregistrer(immediat) {
    clearTimeout(saveT);
    const go = () => MPStore.put(police).catch(() => toast("Impossible d'enregistrer sur ce téléphone (stockage plein ?). Télécharge ton .ttf."));
    if (immediat) return go();
    saveT = setTimeout(go, 600);
    return Promise.resolve();
  }

  /* ====================== intro studio + chargement ====================== */
  const LORE = [
    "Gribou vit au fond d'un vieux plumier.",
    "C'est une tache d'encre tombée d'une lettre jamais envoyée.",
    "Il recopie toutes les écritures qu'on lui montre…",
    "… mais jamais deux fois la même lettre à l'identique.",
    "Les autres trouvaient ça raté. Lui sait que c'est ça, une écriture vivante.",
  ];
  function intro() {
    const studio = $('#studio'), load = $('#load');
    const canSkip = store.get('se_intro_seen') === '1';
    let leaving = false, timer = 0;
    const leave = () => {
      if (leaving) return; leaving = true; clearTimeout(timer);
      store.set('se_intro_seen', '1');
      studio.classList.add('out');
      setTimeout(() => { studio.hidden = true; chargement(); }, 360);
    };
    studio.addEventListener('pointerdown', () => { if (canSkip) leave(); });
    const imgs = $$('img', studio);
    Promise.all(imgs.map((im) => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()))).then(() => {
      studio.classList.add('play');
      timer = setTimeout(leave, 2350);
    });
    load.hidden = false;
  }
  async function chargement() {
    const load = $('#load'), fill = $('#fill'), pct = $('#pct'), tip = $('#tip'), go = $('#go');
    load.classList.add('in');
    let li = 0; tip.textContent = LORE[0];
    const tipT = setInterval(() => {
      tip.style.opacity = 0;
      setTimeout(() => { li = (li + 1) % LORE.length; tip.textContent = LORE[li]; tip.style.opacity = 1; }, 300);
    }, 2600);
    const setProgress = (p) => {
      const v = Math.max(0, Math.min(100, Math.round(p)));
      fill.style.width = v + '%'; pct.textContent = v + ' %';
      $('.bar', load).setAttribute('aria-valuenow', v);
    };
    const etapes = [
      () => document.fonts.load('700 20px Fredoka'),
      () => document.fonts.load('800 20px Nunito'),
      () => document.fonts.load('700 20px Nunito'),
      () => document.fonts.load('700 20px Exemple'),
      () => MPStore.ready(),
      () => majAccueil(),
      () => sleep(250),
    ];
    for (let i = 0; i < etapes.length; i++) {
      try { await Promise.race([etapes[i](), sleep(5000)]); } catch (e) { /* on continue */ }
      setProgress(((i + 1) / etapes.length) * 100);
    }
    go.classList.add('show');
    go.onclick = () => {
      clearInterval(tipT);
      load.classList.remove('in');
      setTimeout(() => { load.hidden = true; }, 400);
      try { history.replaceState({ n: 1 }, ''); } catch (e) { /* rien */ }
      pile.length = 0; pile.push('accueil'); afficher('accueil');
    };
  }

  /* ====================== accueil ====================== */
  async function majAccueil() {
    const list = await MPStore.list().catch(() => []);
    $('#txt-mes').textContent = list.length ? `Mes polices (${list.length})` : 'Mes polices';
    const last = list.find((p) => p.ttf);
    const ap = $('#apercu-accueil');
    if (last) {
      const fam = await chargerPolice(last.ttf, 'MPaccueil');
      if (fam) { ap.style.fontFamily = `"${fam}", Exemple, cursive`; ap.textContent = 'Le vif zéphyr jubile sur les kumquats du clown gracieux.'; }
    }
  }
  const policesChargees = new Map();
  async function chargerPolice(buffer, nom) {
    try {
      if (policesChargees.has(nom)) document.fonts.delete(policesChargees.get(nom));
      const ff = new FontFace(nom, buffer.slice ? buffer.slice(0) : buffer);
      await ff.load(); document.fonts.add(ff); policesChargees.set(nom, ff);
      return nom;
    } catch (e) { return null; }
  }
  $('#btn-son').addEventListener('click', () => { muet = !muet; store.set('mp_muet', muet ? '1' : '0'); majSon(); if (!muet) plop(); });
  $('#btn-creer').addEventListener('click', () => { police = nouvellePolice(); planche = PLANCHES[0]; aller('prep'); });
  $('#btn-creer2').addEventListener('click', () => { police = nouvellePolice(); planche = PLANCHES[0]; aller('prep'); });
  $('#btn-mes').addEventListener('click', () => aller('mes'));

  /* ====================== 1/4 : préparer la feuille ====================== */
  function ecranPrep() {
    const box = $('#planches'); box.innerHTML = '';
    for (const P of PLANCHES) {
      const fait = police && police.done && police.done[P.id];
      const b = document.createElement('button');
      b.className = 'btn planche';
      b.setAttribute('aria-pressed', String(P === planche));
      b.innerHTML = `<svg class="i"><use href="#i-feuille"/></svg><span>${P.titre}<br><small class="petit">${P.chars.length} signes${P.requis ? ' · pour commencer' : ''}</small></span>` +
        `<span class="tag etat">${fait ? 'faite' : P.requis ? 'à faire' : 'en option'}</span>`;
      b.onclick = () => { planche = P; ecranPrep(); };
      box.appendChild(b);
    }
    $('#modele').textContent = planche.chars.map((c) => c + c + c).join('  ');
  }
  async function chargerFichier(file) {
    if (!file) return;
    occupe('Gribou ouvre ta photo…');
    await frame();
    try {
      let bmp;
      try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
      catch (e) {
        bmp = await new Promise((res, rej) => {
          const im = new Image(); const u = URL.createObjectURL(file);
          im.onload = () => { URL.revokeObjectURL(u); res(im); }; im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('image')); };
          im.src = u;
        });
      }
      const max = 3200, w0 = bmp.width, h0 = bmp.height, k = Math.min(1, max / Math.max(w0, h0));
      source = document.createElement('canvas');
      source.width = Math.round(w0 * k); source.height = Math.round(h0 * k);
      source.getContext('2d').drawImage(bmp, 0, 0, source.width, source.height);
      if (bmp.close) bmp.close();
      cadrageDefaut(); analyse = null;
      libre(); aller('photo');
    } catch (e) {
      libre(); toast("Je n'arrive pas à ouvrir cette image. Essaie une autre photo (JPEG ou PNG).");
    }
  }
  for (const id of ['#in-photo', '#in-galerie']) {
    $(id).addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; chargerFichier(f); });
  }

  /* ====================== 2/4 : photo, cadrage, analyse ====================== */
  function cadrageDefaut() {
    const mx = source.width * 0.04, my = source.height * 0.04;
    cadrage = { x0: mx, y0: my, x1: source.width - mx, y1: source.height - my };
  }
  let vueP = { k: 1, ox: 0, oy: 0 };
  function dessinerPhoto() {
    if (!source) return;
    const cadre = $('#cadre'), cv = $('#cv-photo');
    const W = cadre.clientWidth, H = cadre.clientHeight;
    if (!W || !H) return;
    const k = Math.min(W / source.width, H / source.height);
    const dw = Math.round(source.width * k), dh = Math.round(source.height * k);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = dw * dpr; cv.height = dh * dpr; cv.style.width = dw + 'px'; cv.style.height = dh + 'px';
    const ox = (W - dw) / 2, oy = (H - dh) / 2;
    cv.style.left = ox + 'px'; cv.style.top = oy + 'px';
    vueP = { k, ox, oy };
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.drawImage(source, 0, 0, dw, dh);
    if (analyse) {
      const s = k * analyse.k;
      analyse.groupes.forEach((gr, i) => {
        const ok = i < planche.chars.length;
        g.lineWidth = 2;
        g.strokeStyle = ok ? (i % 2 ? '#2747C9' : '#5cbf2a') : '#E5533D';
        for (const it of gr.items) g.strokeRect((analyse.cx + it.x0 / analyse.k) * k - 1, (analyse.cy + it.y0 / analyse.k) * k - 1, it.w * s + 2, it.h * s + 2);
        const f = gr.items[0];
        const lx = (analyse.cx + f.x0 / analyse.k) * k, ly = (analyse.cy + f.y0 / analyse.k) * k - 4;
        g.font = '800 13px Nunito, sans-serif';
        const lab = ok ? planche.chars[i] : '?';
        const tw = g.measureText(lab).width + 8;
        g.fillStyle = ok ? '#2B2A28' : '#E5533D'; g.fillRect(lx - 1, ly - 15, tw, 16);
        g.fillStyle = '#fff'; g.fillText(lab, lx + 3, ly - 2);
      });
    }
    placerCoins();
  }
  function placerCoins() {
    const { k, ox, oy } = vueP, c = cadrage;
    const pts = [[c.x0, c.y0], [c.x1, c.y0], [c.x1, c.y1], [c.x0, c.y1]];
    $$('.coin').forEach((el, i) => { el.style.left = (ox + pts[i][0] * k) + 'px'; el.style.top = (oy + pts[i][1] * k) + 'px'; el.hidden = !!analyse; });
    const z = $('#zone');
    z.style.left = (ox + c.x0 * k) + 'px'; z.style.top = (oy + c.y0 * k) + 'px';
    z.style.width = ((c.x1 - c.x0) * k) + 'px'; z.style.height = ((c.y1 - c.y0) * k) + 'px';
  }
  $$('.coin').forEach((el) => {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault(); el.setPointerCapture(e.pointerId);
      const i = +el.dataset.coin;
      const move = (ev) => {
        const r = $('#cadre').getBoundingClientRect();
        const x = Math.max(0, Math.min(source.width, (ev.clientX - r.left - vueP.ox) / vueP.k));
        const y = Math.max(0, Math.min(source.height, (ev.clientY - r.top - vueP.oy) / vueP.k));
        const c = cadrage, min = Math.max(40, source.width * 0.05);
        if (i === 0 || i === 3) c.x0 = Math.min(x, c.x1 - min); else c.x1 = Math.max(x, c.x0 + min);
        if (i === 0 || i === 1) c.y0 = Math.min(y, c.y1 - min); else c.y1 = Math.max(y, c.y0 + min);
        placerCoins();
      };
      const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); };
      el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    });
  });
  if (window.ResizeObserver) new ResizeObserver(() => { if (!$('#photo').hidden) dessinerPhoto(); }).observe($('#cadre'));

  function majBoutonAnalyse() {
    $('#btn-analyser').innerHTML = analyse ? '<svg class="i"><use href="#i-feuille"/></svg>Recadrer' : '<svg class="i"><use href="#i-ok"/></svg>Trouver les lettres';
    $('#btn-analyser').className = 'btn mini' + (analyse ? ' sec' : '');
  }
  function ecranPhoto() {
    $('#photo-msg').innerHTML = analyse ? analyse.msg || '' : '';
    $('#btn-verifier').hidden = !analyse;
    majBoutonAnalyse();
    $('#photo-aide').textContent = analyse ? 'Chaque couleur = un signe. Les étiquettes disent quelle lettre Gribou a reconnue.' : 'Déplace les 4 coins pour ne garder que ton écriture.';
    requestAnimationFrame(dessinerPhoto);
  }
  $('#btn-tourner').addEventListener('click', () => {
    if (!source) return;
    const c = document.createElement('canvas'); c.width = source.height; c.height = source.width;
    const g = c.getContext('2d'); g.translate(c.width, 0); g.rotate(Math.PI / 2); g.drawImage(source, 0, 0);
    source = c; cadrageDefaut(); analyse = null; ecranPhoto();
  });
  $('#seuil').addEventListener('change', () => { if (analyse) lancerAnalyse(); });
  $('#btn-analyser').addEventListener('click', () => { if (analyse) { analyse = null; ecranPhoto(); } else lancerAnalyse(); });

  async function lancerAnalyse() {
    if (!source) return;
    occupe('Gribou cherche tes lettres…');
    await frame(); await sleep(30);
    try {
      const c = cadrage;
      const cw = c.x1 - c.x0, ch = c.y1 - c.y0;
      const k = Math.min(1, 2400 / Math.max(cw, ch));
      const w = Math.max(1, Math.round(cw * k)), h = Math.max(1, Math.round(ch * k));
      const work = document.createElement('canvas'); work.width = w; work.height = h;
      const g = work.getContext('2d', { willReadFrequently: true });
      g.drawImage(source, c.x0, c.y0, cw, ch, 0, 0, w, h);
      const img = g.getImageData(0, 0, w, h);
      const res = MPVision.analyse(img.data, w, h, { expected: planche.chars.length, k: +$('#seuil').value / 100 });
      session = {
        planche: planche.id, xh: res.xh,
        slots: res.groups.map((gr) => ({
          items: gr.items.map((it) => {
            const m = MPVision.cropMask(res.lab, res.w, it);
            return { mask: { w: m.w, h: m.h, data: m.data }, x: it.cx, y0: it.y0, y1: it.y1, line: it.line, oy: m.oy };
          }),
        })),
      };
      analyse = { k, cx: c.x0, cy: c.y0, groupes: res.groups };
      libre();
      const n = res.groups.length, att = planche.chars.length;
      let html;
      if (!n) html = `<div class="bulle ko"><b>Je ne vois pas d'écriture.</b> Recadre plus près, ou glisse « Encre pâle » vers la gauche.</div>`;
      else if (n === att) html = `<div class="bulle ok"><svg class="i"><use href="#i-ok"/></svg><span><b>${n} signes trouvés sur ${att}.</b> Vérifie qu'ils sont dans le bon ordre.</span></div>`;
      else html = `<div class="bulle ko"><span><b>${n} groupes trouvés pour ${att} signes attendus.</b> Pas grave : à l'étape suivante, tu pourras décaler, retirer ou dessiner une lettre.</span></div>`;
      $('#photo-msg').innerHTML = html; analyse.msg = html; majBoutonAnalyse();
      $('#btn-verifier').hidden = !n;
      $('#photo-aide').textContent = 'Chaque couleur = un signe. Les étiquettes disent quelle lettre Gribou a reconnue.';
      dessinerPhoto();
      sauverBrouillon();
    } catch (e) {
      libre(); toast("L'analyse a échoué. Essaie de recadrer ou de reprendre la photo.");
    }
  }
  $('#btn-verifier').addEventListener('click', () => aller('verif'));

  function sauverBrouillon() {
    if (!police || !session) return;
    police.draft = { planche: session.planche, xh: session.xh, slots: session.slots };
    enregistrer();
  }

  /* ====================== 3/4 : vérification ====================== */
  function vignette(mask, max) {
    const c = document.createElement('canvas');
    const k = Math.min(1, (max || 120) / Math.max(mask.w, mask.h));
    c.width = Math.max(1, Math.round(mask.w * k)); c.height = Math.max(1, Math.round(mask.h * k));
    const src = document.createElement('canvas'); src.width = mask.w; src.height = mask.h;
    const g = src.getContext('2d'), im = g.createImageData(mask.w, mask.h);
    for (let i = 0; i < mask.data.length; i++) if (mask.data[i]) { im.data[i * 4] = 39; im.data[i * 4 + 1] = 71; im.data[i * 4 + 2] = 201; im.data[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0);
    const cg = c.getContext('2d'); cg.imageSmoothingQuality = 'high'; cg.drawImage(src, 0, 0, c.width, c.height);
    return c;
  }
  const masqueDe = (it) => it.mask || it.variant;
  function planchePar(id) { return PLANCHES.find((p) => p.id === id) || PLANCHES[0]; }

  function ecranVerif() {
    const P = planchePar(session.planche);
    $('#verif-titre').textContent = P.titre;
    const grille = $('#grille'); grille.innerHTML = '';
    const n = Math.max(session.slots.length, P.chars.length);
    let vides = 0;
    for (let i = 0; i < n; i++) {
      const s = session.slots[i] || { items: [] };
      const ch = P.chars[i];
      const b = document.createElement('button');
      b.className = 'case' + (!s.items.length ? ' vide' : s.items.length < 2 ? ' peu' : '');
      b.dataset.c = ch || '?';
      b.setAttribute('aria-label', ch ? `Lettre ${ch}, ${s.items.length} version(s)` : 'Groupe en trop');
      if (s.items.length) b.appendChild(vignette(masqueDe(s.items[0]), 80));
      else vides++;
      b.insertAdjacentHTML('beforeend', `<b>${ch ? esc(ch) : 'en trop'}</b>${s.items.length ? `<i>×${s.items.length}</i>` : ''}`);
      if (!ch) b.style.borderColor = 'var(--correcteur)';
      b.onclick = () => ouvrirCase(i);
      grille.appendChild(b);
    }
    const trop = Math.max(0, session.slots.length - P.chars.length);
    $('#verif-aide').textContent = trop ? `${trop} groupe(s) en trop à la fin : retire un groupe qui n'est pas une lettre pour remettre tout en place.`
      : vides ? `${vides} case(s) vide(s) : dessine la lettre au doigt, ou décale la suite.` : 'Touche une case pour voir ses versions, en retirer ou en dessiner.';
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function ouvrirCase(i) {
    const P = planchePar(session.planche);
    const ch = P.chars[i];
    ouvrirTiroir(`
      <div class="haut"><h2>${ch ? `Lettre <span class="ink" style="font-size:32px">${esc(ch)}</span>` : 'Groupe en trop'}</h2><button class="btn sec rond" data-fermer aria-label="Fermer"><svg class="i"><use href="#i-ok"/></svg></button></div>
      <p class="petit">Retire une version ratée ou dessines-en une au doigt (3 au maximum).</p>
      <div class="variantes" data-var></div>
      <h3 style="margin-top:8px">Ce n'est pas la bonne lettre ?</h3>
      <p class="petit">Si toute la suite est décalée d'une case :</p>
      <div class="pile" style="margin-top:10px">
        <button class="btn sec mini" data-suppr-groupe><svg class="i"><use href="#i-gauche"/></svg>Retirer ce groupe (la suite recule)</button>
        <button class="btn sec mini" data-inserer><svg class="i"><use href="#i-droite"/></svg>Insérer une case vide ici (la suite avance)</button>
      </div>`, (t) => {
      const remplir = () => {
        const box = $('[data-var]', t); box.innerHTML = '';
        const s = session.slots[i] || { items: [] };
        s.items.slice(0, 3).forEach((it, k) => {
          const d = document.createElement('div'); d.className = 'var';
          d.appendChild(vignette(masqueDe(it), 140));
          const x = document.createElement('button'); x.className = 'suppr'; x.setAttribute('aria-label', 'Retirer cette version');
          x.innerHTML = '<svg class="i" style="width:20px;height:20px"><use href="#i-poubelle"/></svg>';
          x.onclick = () => { s.items.splice(k, 1); sauverBrouillon(); remplir(); ecranVerif(); };
          d.appendChild(x); box.appendChild(d);
        });
        if (s.items.length < 3 && ch) {
          const a = document.createElement('button'); a.className = 'var ajout';
          a.innerHTML = '<svg class="i"><use href="#i-crayon"/></svg>Dessiner';
          a.onclick = () => dessiner(ch, (variant) => {
            while (session.slots.length <= i) session.slots.push({ items: [] });
            session.slots[i].items.push({ variant });
            sauverBrouillon(); ecranVerif(); ouvrirCase(i);
          });
          box.appendChild(a);
        }
      };
      remplir();
      $('[data-fermer]', t).onclick = retour;
      $('[data-suppr-groupe]', t).onclick = () => { session.slots.splice(i, 1); sauverBrouillon(); ecranVerif(); retour(); toast('Groupe retiré, la suite a reculé.'); };
      $('[data-inserer]', t).onclick = () => {
        while (session.slots.length < i) session.slots.push({ items: [] });
        session.slots.splice(i, 0, { items: [] }); sauverBrouillon(); ecranVerif(); retour(); toast('Case vide ajoutée, la suite a avancé.');
      };
    });
  }

  /* ---------- dessin d'une lettre au doigt ---------- */
  function epaisseurPolice() {
    const vals = [];
    // pendant la vérification d'une feuille : on mesure les lettres de la photo (échelle estimée)
    const enCours = session && session.xh ? session.slots.flatMap((s) => s.items.filter((it) => it.mask).map((it) => Object.assign({ scale: (session.planche === 'min' ? 500 : 700) / session.xh }, it.mask))) : [];
    const deLaPolice = Object.values((police && police.glyphs) || {}).flat();
    for (const list of [enCours.length ? enCours : deLaPolice]) {
      for (const v of list) {
        if (!v.data || vals.length > 14) continue;
        let a = 0, b = 0; const { w, h, data } = v;
        for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
          const i = y * w + x; if (!data[i]) continue; a++;
          if (!data[i - 1] || !data[i + 1] || !data[i - w] || !data[i + w]) b++;
        }
        if (b) vals.push((2 * a / b) * v.scale);
      }
    }
    if (!vals.length) return 70;
    vals.sort((p, q) => p - q);
    return Math.max(35, Math.min(140, vals[vals.length >> 1]));
  }
  function dessiner(ch, fini) {
    // repère logique 300×360 : ligne de base y=250, hauteur x y=150, capitales y=110 → 5 unités par point
    const LW = 300, LH = 360, BASE = 250, XH = 150, CAP = 110, UNITE = 5;
    const strokes = [];
    let cur = null;
    const epais = epaisseurPolice() / UNITE;
    ouvrirTiroir(`
      <div class="haut"><h2>Dessine <span class="ink" style="font-size:32px">${esc(ch)}</span></h2></div>
      <p class="petit">Pose la lettre sur la ligne pleine. Pointillés : haut des minuscules et des majuscules.</p>
      <div class="pad"><canvas></canvas></div>
      <div class="ligne">
        <button class="btn sec mini" data-effacer><svg class="i"><use href="#i-gomme"/></svg>Effacer</button>
        <button class="btn mini" data-garder><svg class="i"><use href="#i-ok"/></svg>Garder</button>
      </div>`, (t) => {
      const cv = $('canvas', t), pad = $('.pad', t);
      const peindre = () => {
        const r = pad.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
        cv.width = r.width * dpr; cv.height = r.height * dpr;
        const g = cv.getContext('2d'); const s = (r.width / LW) * dpr;
        g.setTransform(s, 0, 0, s, 0, 0);
        g.lineWidth = 1.5; g.strokeStyle = 'rgba(39,71,201,.35)'; g.setLineDash([6, 6]);
        for (const y of [XH, CAP]) { g.beginPath(); g.moveTo(0, y); g.lineTo(LW, y); g.stroke(); }
        g.setLineDash([]); g.strokeStyle = 'rgba(229,83,61,.6)'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(0, BASE); g.lineTo(LW, BASE); g.stroke();
        traits(g, '#2747C9');
      };
      const traits = (g, col) => {
        g.strokeStyle = col; g.lineWidth = epais; g.lineCap = 'round'; g.lineJoin = 'round';
        for (const st of strokes) {
          g.beginPath(); g.moveTo(st[0][0], st[0][1]);
          if (st.length === 1) g.lineTo(st[0][0] + 0.1, st[0][1]);
          for (const p of st) g.lineTo(p[0], p[1]);
          g.stroke();
        }
      };
      const pos = (e) => { const r = pad.getBoundingClientRect(); return [(e.clientX - r.left) * LW / r.width, (e.clientY - r.top) * LH / r.height]; };
      pad.addEventListener('pointerdown', (e) => { e.preventDefault(); pad.setPointerCapture(e.pointerId); cur = [pos(e)]; strokes.push(cur); peindre(); });
      pad.addEventListener('pointermove', (e) => { if (!cur) return; const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e]; for (const ev of evs) cur.push(pos(ev)); peindre(); });
      const fin = () => { cur = null; };
      pad.addEventListener('pointerup', fin); pad.addEventListener('pointercancel', fin);
      requestAnimationFrame(peindre);
      $('[data-effacer]', t).onclick = () => { strokes.length = 0; peindre(); };
      $('[data-garder]', t).onclick = () => {
        if (!strokes.length) { toast('Dessine la lettre avant de la garder.'); return; }
        const K = 2, off = document.createElement('canvas'); off.width = LW * K; off.height = LH * K;
        const g = off.getContext('2d', { willReadFrequently: true }); g.scale(K, K); traits(g, '#000');
        const im = g.getImageData(0, 0, off.width, off.height).data;
        let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
        for (let y = 0; y < off.height; y++) for (let x = 0; x < off.width; x++) {
          if (im[(y * off.width + x) * 4 + 3] > 110) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        }
        const pd = 3, w = x1 - x0 + 1 + pd * 2, h = y1 - y0 + 1 + pd * 2;
        const data = new Uint8Array(w * h);
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (im[(y * off.width + x) * 4 + 3] > 110) data[(y - y0 + pd) * w + (x - x0 + pd)] = 1;
        const variant = { id: 'd' + Date.now().toString(36), w, h, data, base: BASE * K - (y0 - pd), scale: UNITE / K, src: 'dessin' };
        retour();
        setTimeout(() => fini(variant), 60);
      };
    });
  }

  /* ---------- validation de la feuille ---------- */
  function reduire(v) {
    const max = 170, m = Math.max(v.w, v.h);
    if (m <= max) return v;
    const k = max / m, w = Math.max(1, Math.round(v.w * k)), h = Math.max(1, Math.round(v.h * k));
    const data = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      // moyenne de la zone source (garde les traits fins)
      const sx0 = Math.floor(x / k), sy0 = Math.floor(y / k), sx1 = Math.min(v.w, Math.ceil((x + 1) / k)), sy1 = Math.min(v.h, Math.ceil((y + 1) / k));
      let s = 0, n = 0;
      for (let yy = sy0; yy < sy1; yy++) for (let xx = sx0; xx < sx1; xx++) { s += v.data[yy * v.w + xx]; n++; }
      data[y * w + x] = n && s / n >= 0.45 ? 1 : 0;
    }
    return Object.assign({}, v, { w, h, data, base: v.base * k, scale: v.scale / k });
  }
  $('#btn-valider').addEventListener('click', async () => {
    const P = planchePar(session.planche);
    const photo = session.slots.map((s) => ({ items: s.items.filter((it) => it.mask) }));
    const M = MPFont.metrics(photo, P.chars);
    let n = 0;
    P.chars.forEach((ch, i) => {
      const s = session.slots[i]; if (!s || !s.items.length) return;
      const vars = s.items.slice(0, 3).map((it, k) => (it.mask
        ? reduire({ id: P.id + i + '-' + k + '-' + Date.now().toString(36), w: it.mask.w, h: it.mask.h, data: it.mask.data, base: M.baseAt(it) - it.oy, scale: M.scale, src: 'photo' })
        : it.variant));
      police.glyphs[ch] = vars; n++;
    });
    if (!n) { toast("Aucune lettre à garder sur cette feuille."); return; }
    police.done = police.done || {}; police.done[P.id] = true;
    delete police.draft;
    cache.clear();
    occupe('Gribou fabrique ta police…'); await frame();
    try { await construire(); await enregistrer(true); } finally { libre(); }
    session = null; analyse = null;
    aller('resultat', { reset: ['accueil'] });
  });

  /* ====================== 4/4 : résultat ====================== */
  let buildT = 0, construction = null;
  async function construire() {
    const r = MPFont.build(police, cache);
    police.ttf = r.buffer; police.count = r.count;
    const nom = 'MP' + police.id + '_' + (++fontN);
    try {
      const ff = new FontFace(nom, r.buffer.slice(0));
      await ff.load(); document.fonts.add(ff);
      if (fontFace) document.fonts.delete(fontFace);
      fontFace = ff;
      for (const el of [$('#essai'), $('#trio'), $('#lettres')]) el.style.fontFamily = `"${nom}", Nunito, sans-serif`;
    } catch (e) { toast("Ta police n'a pas pu s'afficher. Réessaie avec un autre réglage."); }
    return r;
  }
  function reconstruire() {
    clearTimeout(buildT);
    buildT = setTimeout(async () => { construction = construire(); await construction; enregistrer(); }, 180);
  }
  let lettreChoisie = null;
  function ordreSignes(chars) {
    const rang = (c) => (/[a-z]/.test(c) ? 0 : /[A-Z]/.test(c) ? 1 : /[0-9]/.test(c) ? 2 : /[à-ÿ]/i.test(c) ? 3 : 4);
    return [...chars].sort((a, b) => rang(a) - rang(b) || a.localeCompare(b));
  }
  function ecranResultat() {
    if (!police) { afficher('accueil'); return; }
    $('#nom').value = police.name;
    const st = police.settings;
    $('#r-epaisseur').value = st.weight; $('#r-pente').value = st.slant; $('#r-espace').value = st.spacing;
    const signes = ordreSignes(Object.keys(police.glyphs));
    const box = $('#lettres'); box.innerHTML = '';
    if (!lettreChoisie || !police.glyphs[lettreChoisie]) lettreChoisie = signes.includes('g') ? 'g' : signes[0];
    for (const c of signes) {
      const b = document.createElement('button'); b.textContent = c; b.setAttribute('aria-pressed', String(c === lettreChoisie));
      b.setAttribute('aria-label', 'Voir les versions de ' + c);
      b.onclick = () => { lettreChoisie = c; $$('#lettres button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); majTrio(); };
      box.appendChild(b);
    }
    majTrio();
    const reste = PLANCHES.find((p) => !(police.done || {})[p.id]);
    $('#txt-ajout-feuille').textContent = reste ? `Ajouter : ${reste.titre.toLowerCase()}` : 'Refaire une feuille';
    $('#bandeau-stock').innerHTML = MPStore.persistent ? '' : '<div class="bandeau">Ce navigateur ne garde rien après fermeture (navigation privée ?). Pense à télécharger ton .ttf.</div>';
    if (!police.ttf) reconstruire();
    else construire();
  }
  function majTrio() {
    // la même lettre 3 fois de suite : la police affiche d'elle-même ses 3 versions
    const c = lettreChoisie || '';
    $('#trio').textContent = c + c + c;
  }
  $('#nom').addEventListener('input', (e) => { police.name = e.target.value.trim() || 'Mon écriture'; reconstruire(); });
  $('#r-epaisseur').addEventListener('input', (e) => { police.settings.weight = +e.target.value; reconstruire(); });
  $('#r-pente').addEventListener('input', (e) => { police.settings.slant = +e.target.value; reconstruire(); });
  $('#r-espace').addEventListener('input', (e) => { police.settings.spacing = +e.target.value; reconstruire(); });
  $('#btn-ajout-feuille').addEventListener('click', () => {
    const reste = PLANCHES.find((p) => !(police.done || {})[p.id]);
    planche = reste || PLANCHES[0];
    aller('prep');
  });

  const slug = () => (police.name || 'ma-police').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'ma-police';
  async function fichierTTF() {
    clearTimeout(buildT);
    if (construction) await construction;
    const r = await construire();
    enregistrer();
    return new File([r.buffer], slug() + '.ttf', { type: 'font/ttf' });
  }
  const android = () => window.MPAndroid;
  function enBase64(file) {
    return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = rej; r.readAsDataURL(file); });
  }
  async function telecharger(file) {
    if (android()) {
      const r = android().enregistrer(file.name, file.type, await enBase64(file));
      if (r === 'ok') toast(`« ${file.name} » est dans Téléchargements › Ma Police.`, 4500);
      else if (r !== 'partage') toast("Impossible d'enregistrer le fichier. Essaie « Partager ».");
      return;
    }
    const u = URL.createObjectURL(file); const a = document.createElement('a');
    a.href = u; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 4000);
  }
  async function partager(file, texte) {
    if (android()) {
      if (!android().partager(file.name, file.type, await enBase64(file), texte || '')) toast('Le partage a échoué. Réessaie.');
      return;
    }
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: police.name, text: texte }); return; }
      catch (e) { if (e && e.name === 'AbortError') return; }
    }
    telecharger(file); toast('Partage indisponible ici : le fichier a été téléchargé.');
  }
  $('#btn-ttf').addEventListener('click', async () => { const f = await fichierTTF(); await telecharger(f); if (!android()) toast(`« ${f.name} » téléchargé.`); });
  $('#btn-partager').addEventListener('click', async () => { const f = await fichierTTF(); partager(f, 'Ma police, faite avec mon écriture.'); });
  $('#btn-image').addEventListener('click', async () => {
    await fichierTTF();
    const S = 1080, c = document.createElement('canvas'); c.width = S; c.height = S;
    const g = c.getContext('2d');
    g.fillStyle = '#FFF8EE'; g.fillRect(0, 0, S, S);
    g.fillStyle = 'rgba(39,71,201,.13)'; for (let y = 120; y < S; y += 64) g.fillRect(0, y, S, 2);
    g.fillStyle = 'rgba(229,83,61,.35)'; g.fillRect(96, 0, 3, S);
    const fam = fontFace ? fontFace.family : 'Exemple';
    const txt = $('#essai').value.trim() || police.name;
    let size = 96, lignes;
    const couper = (sz) => {
      g.font = `${sz}px "${fam}"`;
      const out = []; let l = '';
      for (const mot of txt.split(/\s+/)) {
        const t = l ? l + ' ' + mot : mot;
        if (g.measureText(t).width > S - 200 && l) { out.push(l); l = mot; } else l = t;
      }
      if (l) out.push(l); return out;
    };
    do { lignes = couper(size); size -= 6; } while (lignes.length * size * 1.25 > S - 260 && size > 30);
    size += 6;
    g.fillStyle = '#2747C9'; g.textBaseline = 'alphabetic';
    lignes.forEach((l, i) => g.fillText(l, 130, 180 + size + i * size * 1.25));
    g.fillStyle = 'rgba(43,42,40,.6)'; g.font = '800 26px Nunito'; g.fillText(police.name + ' · Ma Police', 130, S - 60);
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    partager(new File([blob], slug() + '.png', { type: 'image/png' }), police.name);
  });

  /* ====================== mes polices ====================== */
  async function ecranMes() {
    const box = $('#liste'); box.innerHTML = '';
    const list = await MPStore.list().catch(() => []);
    if (!list.length) {
      box.innerHTML = `<div class="vide-etat"><svg class="flotte" viewBox="0 0 150 150"><use href="#gribou"/></svg>
        <h3>Pas encore de police</h3><p class="petit" style="margin-top:6px">Il te faut juste une feuille, un stylo foncé et 5 minutes.</p></div>`;
      return;
    }
    for (const p of list) {
      const row = document.createElement('div'); row.className = 'carte police';
      const nb = Object.keys(p.glyphs || {}).length;
      const date = new Date(p.updated || p.created || Date.now()).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
      row.innerHTML = `<button class="apercu-police" style="text-align:left;background:none;border:0;min-height:48px">${esc(p.name)}<small>${p.draft ? 'Vérification à finir' : nb + ' signes'} · ${date}</small></button>
        <button class="btn sec rond" aria-label="Supprimer ${esc(p.name)}"><svg class="i"><use href="#i-poubelle"/></svg></button>`;
      const [ouvrir, suppr] = $$('button', row);
      if (p.ttf) chargerPolice(p.ttf, 'MPliste' + p.id).then((f) => { if (f) ouvrir.style.fontFamily = `"${f}", Exemple, cursive`; });
      ouvrir.onclick = () => {
        police = p; cache.clear();
        if (p.draft && p.draft.slots && p.draft.slots.length) {
          session = { planche: p.draft.planche, xh: p.draft.xh, slots: p.draft.slots }; planche = planchePar(p.draft.planche);
          aller('verif');
        } else if (Object.keys(p.glyphs || {}).length) aller('resultat');
        else { planche = PLANCHES[0]; aller('prep'); }
      };
      suppr.onclick = () => ouvrirTiroir(`<h2>Supprimer « ${esc(p.name)} » ?</h2><p class="petit" style="margin:8px 0 16px">Elle sera effacée de ce téléphone. Les fichiers .ttf déjà téléchargés restent.</p>
        <div class="ligne"><button class="btn sec mini" data-non>Garder</button><button class="btn rouge mini" data-oui>Supprimer</button></div>`, (t) => {
        $('[data-non]', t).onclick = retour;
        $('[data-oui]', t).onclick = async () => { await MPStore.remove(p.id); retour(); ecranMes(); majAccueil(); toast('Police supprimée.'); };
      });
      box.appendChild(row);
    }
  }

  const ECRANS = {
    accueil: () => { majAccueil(); majSon(); },
    prep: ecranPrep,
    photo: ecranPhoto,
    verif: () => { if (!session) { afficher('prep'); return; } ecranVerif(); },
    resultat: ecranResultat,
    mes: ecranMes,
  };

  /* ====================== démarrage ====================== */
  majSon();
  intro();
  if ('serviceWorker' in navigator && !window.MPAndroid && /^https:|^http:\/\/localhost/.test(location.href)) {
    navigator.serviceWorker.register('sw.js').catch(() => { /* hors ligne indisponible, l'appli marche quand même */ });
  }
  // accès pour les tests automatiques
  window.MPApp = { etat: () => ({ police, session, pile: [...pile] }), chargerFichier };
})();
