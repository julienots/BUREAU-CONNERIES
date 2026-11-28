// Test de bout en bout dans Chromium : intro, chargement, dessin d'exemple, détourage, squelette,
// animations, exports (GIF, planche, vidéo), persistance, 3 tailles d'écran.
// Usage : node e2e.js <dossier_captures>
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const WEB = path.join(__dirname, '..', 'web'), OUT = process.argv[2] || 'shots';
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.ttf': 'font/ttf', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => {
  const f = path.join(WEB, decodeURIComponent(q.url.split('?')[0]));
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(d); } });
}).listen(8765);
(async () => {
  const errors = [], report = {};
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const sizes = [[390, 844], [360, 640], [412, 915]];
  for (let i = 0; i < sizes.length; i++) {
    const [w, h] = sizes[i];
    const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, deviceScaleFactor: 1, acceptDownloads: true });
    const pg = await ctx.newPage();
    pg.on('console', m => { if (m.type() === 'error') errors.push(`${w}x${h} console: ${m.text()}`); });
    pg.on('pageerror', e => errors.push(`${w}x${h} pageerror: ${e}`));
    const shot = n => pg.screenshot({ path: `${OUT}/${w}_${n}.png` });
    await pg.goto('http://127.0.0.1:8765/index.html');
    await pg.waitForTimeout(1300); await shot('0_intro');
    await pg.waitForSelector('#btn-start:not([hidden])', { timeout: 15000 }); await shot('1_loading');
    await pg.click('#btn-start'); await pg.waitForSelector('#home.on'); await shot('2_home');
    let t0 = Date.now();
    await pg.click('[data-act="demo"]'); await pg.waitForSelector('#detect.on', { timeout: 20000 });
    report[`${w}_detect_s`] = (Date.now() - t0) / 1000;
    await pg.waitForTimeout(300); await shot('3_detect');
    if (await pg.isDisabled('#btn-detect-ok')) throw new Error(await pg.innerText('#detect-msg'));
    await pg.click('#btn-detect-ok'); await pg.waitForSelector('#rig.on'); await pg.waitForTimeout(200); await shot('4_rig');
    report[`${w}_joints`] = await pg.evaluate(() => JSON.stringify(MineVive.state.cur.joints, (k, v) => typeof v === 'number' ? Math.round(v) : v));
    t0 = Date.now();
    await pg.click('#btn-rig-ok'); await pg.waitForSelector('#anim.on', { timeout: 20000 });
    report[`${w}_rig_s`] = (Date.now() - t0) / 1000;
    for (const a of (i === 0 ? ['repos', 'marche', 'course', 'saut', 'danse', 'coucou', 'victoire'] : ['marche'])) {
      await pg.click(`#moves .chip[data-v="${a}"]`);
      for (const [k, dt] of [[0, 300], [1, 400]]) { await pg.waitForTimeout(dt); await shot(`5_${a}_${k}`); }
    }
    if (i === 0) {
      report.fps = await pg.evaluate(() => new Promise(r => { let n = 0, t = performance.now(); (function f() { n++; if (performance.now() - t < 1000) requestAnimationFrame(f); else r(n); })(); }));
      await pg.click('#scenes .chip[data-v="pre"]'); await pg.waitForTimeout(300); await shot('6_pre');
      await pg.click('#scenes .chip[data-v="nuit"]'); await pg.waitForTimeout(300); await shot('6_nuit');
      for (const act of ['gif', 'sheetpng', 'video']) {
        await pg.click('[data-act="export"]'); await pg.waitForTimeout(250);
        if (act === 'gif') await shot('7_sheet');
        const dls = [];
        const handler = d => dls.push(d); pg.on('download', handler);
        await pg.click(`[data-act="${act}"]`);
        await pg.waitForSelector('#busy[hidden]', { state: 'attached', timeout: 60000 });
        await pg.waitForTimeout(800);
        pg.off('download', handler);
        for (const d of dls) { await d.saveAs(`${OUT}/${d.suggestedFilename()}`); (report.files = report.files || []).push(d.suggestedFilename()); }
        await shot(`8_after_${act}`);
      }
      await pg.evaluate(() => mvBack()); await pg.waitForSelector('#home.on');
      report.troupe = await pg.locator('#troupe .card').count(); await shot('9_home_troupe');
      await pg.reload(); await pg.waitForSelector('#btn-start:not([hidden])', { timeout: 15000 }); await pg.click('#btn-start');
      await pg.waitForTimeout(300);
      report.troupe_after_reload = await pg.locator('#troupe .card').count();
      await pg.locator('#troupe .card').first().click(); await pg.waitForSelector('#anim.on', { timeout: 20000 });
      await pg.waitForTimeout(400); await shot('10_reopen');
    }
    await ctx.close();
  }
  await b.close(); srv.close();
  console.log(JSON.stringify(report, null, 1));
  console.log(errors.join('\n') || 'Aucune erreur console');
})().catch(e => { console.error('ECHEC', e); srv.close(); process.exit(1); });
