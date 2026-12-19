const { chromium } = require('playwright');
const OUT = process.argv[2];
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
  const errs = []; p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); p.on('pageerror', e => errs.push(String(e)));
  await p.goto('http://localhost:8103/tests/art-gallery.html'); await p.waitForTimeout(500);
  for (const id of ['masks', 'chars', 'neutral', 'misc', 'theaters']) {
    await (await p.$('#' + id)).screenshot({ path: OUT + '/' + id + '.png' });
  }
  console.log('errors', errs);
  await b.close();
})();
