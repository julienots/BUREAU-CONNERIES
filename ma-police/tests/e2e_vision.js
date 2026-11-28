const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1200, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto('file://' + path.join(__dirname, 'sheet.html'));
  let ok = true;
  for (const [pl, opt] of [['min', {}], ['min', { tilt: -0.03, lines: false, seed: 3, size: 50 }], ['maj', { seed: 11 }], ['sig', { seed: 5, perLine: 7 }], ['sig', { seed: 9, perLine: 5, tilt: 0.05, size: 56 }], ['min', { seed: 21, perLine: 4, tilt: -0.05, size: 80 }]]) {
    const r = await p.evaluate(([a, o]) => runTest(a, o), [pl, opt]);
    const exp = { min: 26, maj: 26, sig: 28 }[pl];
    const good = r.groups === exp && r.misplaced === 0;
    ok = ok && good;
    fs.writeFileSync(path.join(__dirname, 'out', `e2e-${pl}.ttf`), Buffer.from(r.buffer)); delete r.buffer;
    console.log(good ? 'OK ' : 'ÉCHEC', pl, JSON.stringify(r));
  }
  await p.screenshot({ path: path.join(__dirname, 'out', 'e2e.png'), fullPage: true });
  console.log(errs.length ? errs : 'aucune erreur console'); await b.close(); process.exit(ok ? 0 : 1);
})();
