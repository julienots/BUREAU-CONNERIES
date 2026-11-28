// Parcours complet : intro → chargement → créer → photo → analyse → vérification (décaler, dessiner)
// → valider → réglages → téléchargement .ttf → mes polices → rechargement (sauvegarde).
// Usage : node tests/e2e_app.js   (lance un petit serveur local sur le port 8765)
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const { spawn, execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..'); const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', '8765', '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 800));
  const b = await chromium.launch();
  // 1. fabrique une fausse photo de feuille (minuscules)
  const pg0 = await b.newPage();
  await pg0.goto('http://localhost:8765/tests/sheet.html');
  const png = await pg0.evaluate(async () => { await document.fonts.load('700 64px Hand'); const im = fakeSheet(MPFont.PLANCHES[0].chars, { seed: 4 }); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; c.getContext('2d').putImageData(im, 0, 0); return c.toDataURL('image/jpeg', .85); });
  const photo = path.join(OUT, 'feuille.jpg'); fs.writeFileSync(photo, Buffer.from(png.split(',')[1], 'base64'));
  await pg0.close();

  const errors = []; const rapport = [];
  for (const [w, h] of [[360, 640], [390, 844], [412, 915]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 1, acceptDownloads: true });
    const p = await ctx.newPage();
    p.on('console', (m) => { if (m.type() === 'error') errors.push(`${w}x${h} ${m.text()}`); });
    p.on('pageerror', (e) => errors.push(`${w}x${h} ${e}`));
    const shot = (n) => p.screenshot({ path: path.join(OUT, `${w}x${h}-${n}.png`) });
    await p.goto('http://localhost:8765/index.html');
    await p.waitForTimeout(1300); await shot('1-intro');
    await p.waitForSelector('#go.show', { timeout: 15000 }); await shot('2-chargement');
    await p.tap('#go'); await p.waitForTimeout(500); await shot('3-accueil');
    await p.tap('#btn-creer'); await p.waitForTimeout(300); await shot('4-feuille');
    await p.setInputFiles('#in-galerie', photo);
    await p.waitForSelector('#photo:not([hidden])'); await p.waitForTimeout(400); await shot('5-cadrage');
    await p.tap('#btn-analyser');
    await p.waitForSelector('#btn-verifier:not([hidden])', { timeout: 20000 }); await p.waitForTimeout(300); await shot('6-analyse');
    const msg = await p.textContent('#photo-msg');
    await p.tap('#btn-verifier'); await p.waitForTimeout(300); await shot('7-verif');
    const cases = await p.$$eval('#grille .case', (els) => els.map((e) => e.className));
    // décale puis remet en place
    await p.tap('#grille .case:nth-child(3)'); await p.waitForTimeout(300); await shot('8-case');
    await p.tap('[data-inserer]'); await p.waitForTimeout(400);
    const apresInsert = await p.$$eval('#grille .case', (els) => els.length);
    await p.tap('#grille .case:nth-child(3)'); await p.waitForTimeout(300);
    await p.tap('[data-suppr-groupe]'); await p.waitForTimeout(400);
    const apresRetrait = await p.$$eval('#grille .case', (els) => els.length);
    // retire une version du « a » puis la redessine au doigt
    await p.tap('#grille .case:nth-child(1)'); await p.waitForTimeout(300);
    await p.tap('.var .suppr'); await p.waitForTimeout(200);
    await p.tap('.var.ajout'); await p.waitForTimeout(400);
    const box = await p.$eval('.pad', (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
    await p.mouse.move(box.x + box.w * .62, box.y + box.h * .47); await p.mouse.down();
    for (let a = 0; a <= 28; a++) { const t = a / 28 * Math.PI * 2; await p.mouse.move(box.x + box.w * (.5 + .12 * Math.cos(t + .3)), box.y + box.h * (.56 + .1 * Math.sin(t + .3))); }
    await p.mouse.move(box.x + box.w * .63, box.y + box.h * .69); await p.mouse.up();
    await shot('9-dessin');
    await p.tap('[data-garder]'); await p.waitForTimeout(500); await shot('10-case-dessinee');
    await p.goBack(); await p.waitForTimeout(300); // bouton retour du téléphone : ferme le tiroir
    const tiroirFerme = await p.$('.voile') === null;
    await p.tap('#btn-valider');
    await p.waitForSelector('#resultat:not([hidden])', { timeout: 20000 }); await p.waitForTimeout(800); await shot('11-resultat');
    await p.$eval('#r-pente', (e) => { e.value = 8; e.dispatchEvent(new Event('input')); });
    await p.$eval('#r-epaisseur', (e) => { e.value = 2; e.dispatchEvent(new Event('input')); });
    await p.waitForTimeout(900); await shot('12-reglages');
    await p.$eval('#resultat .defile', (e) => { e.scrollTop = 9999; }); await p.waitForTimeout(200); await shot('13-resultat-bas');
    const [dl] = await Promise.all([p.waitForEvent('download'), p.tap('#btn-ttf')]);
    const ttf = path.join(OUT, `${w}x${h}.ttf`); await dl.saveAs(ttf);
    const check = execFileSync('python3', [path.join(__dirname, 'check_font.py'), ttf, 'gaga aaa'], { encoding: 'utf8' });
    await p.goBack(); await p.waitForTimeout(400); await shot('14-accueil-apres');
    await p.tap('#btn-mes'); await p.waitForTimeout(800); await shot('15-mes-polices');
    await p.reload(); await p.waitForSelector('#go.show', { timeout: 15000 }); await p.tap('#go'); await p.waitForTimeout(300);
    const txtMes = await p.textContent('#txt-mes');
    // visibilité : aucun élément interactif hors écran ou trop petit sur l'accueil
    const petits = await p.$$eval('button:not([hidden]), label.btn', (els) => els.filter((e) => e.offsetParent && !e.closest('[hidden]')).map((e) => { const r = e.getBoundingClientRect(); return { t: (e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 20), w: Math.round(r.width), h: Math.round(r.height), out: r.right > innerWidth + 1 || r.bottom > innerHeight + 1 }; }).filter((x) => x.w < 44 || x.h < 44 || x.out));
    rapport.push({ ecran: `${w}x${h}`, msg: msg.trim().slice(0, 60), cases: cases.length, vides: cases.filter((c) => c.includes('vide')).length, apresInsert, apresRetrait, tiroirFerme, police: check.split('\n')[1], sauvegarde: txtMes, petitsOuHors: petits });
    await ctx.close();
  }
  // reprise après arrêt brutal pendant la vérification + mouvement réduit
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
    const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push('reprise ' + e));
    await p.goto('http://localhost:8765/index.html'); await p.waitForSelector('#go.show', { timeout: 15000 }); await p.tap('#go');
    await p.tap('#btn-creer'); await p.setInputFiles('#in-galerie', photo); await p.waitForSelector('#photo:not([hidden])');
    await p.tap('#btn-analyser'); await p.waitForSelector('#btn-verifier:not([hidden])', { timeout: 20000 });
    await p.waitForTimeout(1200); // laisse partir la sauvegarde du brouillon
    await p.reload(); await p.waitForSelector('#go.show', { timeout: 15000 }); await p.tap('#go');
    await p.tap('#btn-mes'); await p.waitForTimeout(600);
    const etat = await p.textContent('#liste');
    await p.tap('#liste .apercu-police'); await p.waitForTimeout(500);
    const reprise = await p.$$eval('#grille .case', (e) => e.length);
    await p.tap('#grille .case:nth-child(2)'); await p.tap('.var .suppr'); await p.tap('.var.ajout'); await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(OUT, 'reprise-dessin.png') });
    rapport.push({ reprise: etat.includes('Vérification à finir'), casesReprises: reprise });
    await ctx.close();
  }
  await b.close(); srv.kill();
  console.log(JSON.stringify(rapport, null, 1));
  console.log(errors.length ? 'ERREURS : ' + errors.join('\n') : 'Aucune erreur console');
})();
