// Simule le pont Android (window.MPAndroid) et vérifie que « Télécharger » / « Partager » / « Image »
// lui envoient un .ttf valide et une image PNG. Prérequis : tests/out/feuille.jpg (créé par e2e_app.js).
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const { spawn, execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..'); const OUT = path.join(__dirname, 'out');
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', '8766', '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 700));
  const b = await chromium.launch(); const errors = [];
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await ctx.addInitScript(() => {
    window.__appels = [];
    window.MPAndroid = {
      enregistrer: (n, m, b64) => { window.__appels.push({ f: 'enregistrer', n, m, b64 }); return 'ok'; },
      partager: (n, m, b64, t) => { window.__appels.push({ f: 'partager', n, m, b64, t }); return true; },
    };
  });
  const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(String(e)));
  await p.goto('http://localhost:8766/index.html');
  await p.waitForSelector('#go.show', { timeout: 15000 }); await p.tap('#go');
  await p.tap('#btn-creer'); await p.setInputFiles('#in-galerie', path.join(OUT, 'feuille.jpg'));
  await p.waitForSelector('#photo:not([hidden])'); await p.tap('#btn-analyser');
  await p.waitForSelector('#btn-verifier:not([hidden])', { timeout: 20000 }); await p.tap('#btn-verifier');
  await p.tap('#btn-valider'); await p.waitForSelector('#resultat:not([hidden])', { timeout: 20000 });
  await p.tap('#btn-ttf'); await p.waitForTimeout(800);
  const toast = await p.textContent('#toast');
  await p.tap('#btn-partager'); await p.waitForTimeout(800);
  await p.tap('#btn-image'); await p.waitForTimeout(1500);
  const appels = await p.evaluate(() => window.__appels);
  const sw = await p.evaluate(() => navigator.serviceWorker.getRegistrations().then((r) => r.length));
  const ttf = path.join(OUT, 'pont.ttf'); fs.writeFileSync(ttf, Buffer.from(appels[0].b64, 'base64'));
  const verif = execFileSync('python3', [path.join(__dirname, 'check_font.py'), ttf, 'gaga'], { encoding: 'utf8' }).split('\n')[0];
  const png = Buffer.from(appels[2].b64, 'base64').subarray(1, 4).toString();
  console.log(JSON.stringify({ appels: appels.map((a) => `${a.f}(${a.n}, ${a.m})`), toast, police: verif, image: png, serviceWorker: sw }, null, 1));
  console.log(errors.length ? errors : 'Aucune erreur console');
  await b.close(); srv.kill();
})();
