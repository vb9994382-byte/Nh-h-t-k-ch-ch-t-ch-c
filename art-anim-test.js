const { chromium } = require('playwright');
const OUT = process.argv[2];
(async () => {
  const b = await chromium.launch();
  for (const reduced of [false, true]) {
    const p = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 });
    if (reduced) await p.emulateMedia({ reducedMotion: 'reduce' });
    const errs = []; p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); p.on('pageerror', e => errs.push(String(e)));
    await p.goto('http://localhost:8103/tests/art-gallery.html#solo'); await p.waitForTimeout(300);
    
    const names = await p.$$eval('#bar button', bs => bs.map(x => x.textContent));
    const res = {};
    for (const n of names) {
      if (n === 'reset') continue;
      const t0 = Date.now();
      await p.evaluate(n => [...document.querySelectorAll('#bar button')].find(x => x.textContent === n).click(), n);
      if (n === 'inkWipe' && !reduced) { await p.waitForTimeout(300); await p.screenshot({ path: `${OUT}/ink-mid.png` }); }
      if (n === 'ending spy' && !reduced) { await p.waitForTimeout(2400); await p.screenshot({ path: `${OUT}/spy-glitch.png` }); await p.waitForTimeout(1900); await p.screenshot({ path: `${OUT}/spy-end.png` }); }
      if (n === 'ending innocent' && !reduced) { await p.waitForTimeout(3300); await p.screenshot({ path: `${OUT}/inn-end.png` }); }
      if (n === 'ending outcast' && !reduced) { await p.waitForTimeout(1900); await p.screenshot({ path: `${OUT}/out-mid.png` }); await p.waitForTimeout(2300); await p.screenshot({ path: `${OUT}/out-end.png` }); }
      if (n === 'eliminate (spy)' && !reduced) { await p.waitForTimeout(150); await p.screenshot({ path: `${OUT}/elim-mid.png` }); }
      if (n === 'curtainsClose' && !reduced) { await p.waitForTimeout(250); await p.screenshot({ path: `${OUT}/curt-mid.png` }); }
      await p.waitForFunction(() => /resolved/.test(document.getElementById('log').textContent), null, { timeout: 9000 });
      const t = Date.now() - t0;
      res[n] = t + 'ms';
      if (n !== 'curtainsClose') { const left = await p.$eval('#fx-layer', e => e.children.length); if (left) res[n] += ' LEFTOVER ' + left; }
      await p.evaluate(() => { document.getElementById('log').textContent = ''; });
      if (n === 'paperWipe') res.cardEmpty = await p.$eval('#card', e => e.textContent === '');
      if (n === 'emptyChair') res.chair = await p.$eval('#slots', e => !!e.children[1].querySelector('.chair'));
      if (n === 'ending outcast') await p.evaluate(() => document.querySelector('#bar button').click());
    }
    console.log(reduced ? 'REDUCED' : 'NORMAL', JSON.stringify(res), 'errors', errs);
    await p.close();
  }
  await b.close();
})();
