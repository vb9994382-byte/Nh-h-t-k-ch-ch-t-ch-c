// Run: python3 -m http.server 8102 (from project root) then node tests/audio-test.js
const { chromium } = require('playwright');
const fs = require('fs');
const URL = 'http://localhost:8102/tests/audio-test.html';
let fails = 0;
function ok(c, m) { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; }
(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  await page.goto(URL);
  // before unlock
  let r = await page.evaluate(() => { const A = SKCC.Audio; A.init(); A.music('menu'); A.sfx('click'); return A._debug(); });
  ok(!r.unlocked && r.activeMusicNodes === 0 && r.activeSfx === 0, 'no unlock / no nodes before gesture; music remembered=' + r.musicName);
  await page.click('#b'); // gesture
  r = await page.evaluate(() => { SKCC.Audio.unlock(); return SKCC.Audio._debug(); });
  ok(r.unlocked && r.activeMusicNodes === 1 && r.musicName === 'menu', 'unlock starts pending menu music: ' + JSON.stringify(r));
  // every sfx and music, plus junk
  r = await page.evaluate(async () => {
    const A = SKCC.Audio, out = [];
    for (const n of A._sfxNames.concat(['nope', '', null, undefined, 42])) { A.sfx(n); await new Promise(r => setTimeout(r, 70)); }
    out.push(A._debug().activeSfx);
    for (const n of ['setup', 'discussion', 'menu', 'bogus', null, 'menu']) { A.music(n, { fadeMs: 100 }); await new Promise(r => setTimeout(r, 150)); }
    A.stopAll(50); await new Promise(r => setTimeout(r, 400));
    return { act: out[0], dbg: A._debug() };
  });
  ok(errs.length === 0, 'no exceptions across all sfx/music names ' + errs.join('|'));
  ok(r.act > 0 && r.dbg.activeSfx === 0 && r.dbg.activeMusicNodes === 0, 'sfx cleaned after stopAll ' + JSON.stringify(r));
  // retrigger guard
  r = await page.evaluate(() => { const A = SKCC.Audio; A.sfx('ready_chime'); A.sfx('ready_chime'); A.sfx('ready_chime'); return A._debug().activeSfx; });
  ok(r === 1, 'retrigger guard: 3 rapid calls -> ' + r + ' active');
  // same name twice no-op, rapid switching
  r = await page.evaluate(async () => {
    const A = SKCC.Audio; A.stopAll(0); await new Promise(r => setTimeout(r, 200));
    A.music('menu', { fadeMs: 500 }); A.music('menu'); const one = A._debug().activeMusicNodes;
    const names = ['menu', 'setup', 'discussion', null]; let max = 0, sameDup = false;
    for (let i = 0; i < 20; i++) { A.music(names[i % 4] || 'setup', { fadeMs: 400 }); const d = A._debug(); max = Math.max(max, d.activeMusicNodes);
      const nf = d.beds.filter(b => !b.fading).map(b => b.name); if (nf.length > 1) sameDup = true; }
    const during = A._debug().activeMusicNodes;
    await new Promise(r => setTimeout(r, 1200));
    return { one, max, during, after: A._debug().activeMusicNodes, sameDup };
  });
  ok(r.one === 1, 'same music twice = 1 bed');
  ok(r.max <= 2 && r.after === 1 && !r.sameDup, 'rapid switch x20: max buses ' + r.max + ', after fades ' + r.after);
  // null fades out
  r = await page.evaluate(async () => { SKCC.Audio.music(null, { fadeMs: 200 }); await new Promise(r => setTimeout(r, 700)); return SKCC.Audio._debug().activeMusicNodes; });
  ok(r === 0, 'music(null) fades and disposes');
  // volume / mute persistence
  await page.evaluate(() => { SKCC.Audio.setVolumes({ music: 0.3, sfx: 0.2 }); SKCC.Audio.setMuted(true); });
  let v = await page.evaluate(() => SKCC.Audio.getVolumes());
  ok(v.music === 0.3 && v.sfx === 0.2 && v.muted === true, 'volumes set ' + JSON.stringify(v));
  r = await page.evaluate(() => { SKCC.Audio.sfx('error'); return SKCC.Audio._debug().activeSfx; });
  ok(r === 0, 'muted: sfx creates nothing');
  await page.reload();
  v = await page.evaluate(() => { SKCC.Audio.init(); return SKCC.Audio.getVolumes(); });
  ok(v.music === 0.3 && v.sfx === 0.2 && v.muted === true, 'persisted across reload ' + JSON.stringify(v));
  const t = await page.evaluate(() => { SKCC.Audio.toggleMute(); return SKCC.Audio.getVolumes().muted; });
  ok(t === false, 'toggleMute');
  // suspend/resume, no AudioContext
  r = await page.evaluate(async () => { SKCC.Audio.unlock(); SKCC.Audio.suspend(); await new Promise(r => setTimeout(r, 100)); const s = SKCC.Audio._debug().ctxState; SKCC.Audio.resume(); await new Promise(r => setTimeout(r, 100)); return [s, SKCC.Audio._debug().ctxState]; });
  ok(r[0] === 'suspended' && r[1] === 'running', 'suspend/resume ' + r);
  const p2 = await browser.newPage(); const e2 = []; p2.on('pageerror', e => e2.push(String(e)));
  await p2.addInitScript(() => { window.AudioContext = undefined; window.webkitAudioContext = undefined; });
  await p2.goto(URL);
  await p2.evaluate(() => { const A = SKCC.Audio; A.init(); A.unlock(); A.music('menu'); A.sfx('click'); A.setVolumes({ music: .1 }); A.stopAll(10); A.suspend(); A.resume(); A._debug(); });
  ok(e2.length === 0, 'safe without AudioContext');
  // offline render
  await page.reload();
  const res = await page.evaluate(async () => {
    const A = SKCC.Audio, o = { sfx: {}, music: {} };
    for (const n of A._sfxNames) o.sfx[n] = await A._renderForTest('sfx', n, 6);
    for (const n of A._bedNames) o.music[n] = await A._renderForTest('music', n, 20);
    return o;
  });
  let md = '# Audio test report\n\nProcedural WebAudio, rendered offline (44.1 kHz, default volumes music 0.5 / sfx 0.8, through full master chain). Not auditioned by a human ear.\n\n| item | peak | RMS |\n|---|---|---|\n';
  let minSfxPeak = 9, maxBedRms = 0, maxBedPeak = 0;
  for (const [n, s] of Object.entries(res.sfx)) {
    ok(s && s.peak > 0.01 && s.peak < 1, `sfx ${n}: peak ${s && s.peak.toFixed(3)}`);
    if (s) { md += `| sfx ${n} | ${s.peak.toFixed(3)} | ${s.rms.toFixed(4)} |\n`; minSfxPeak = Math.min(minSfxPeak, s.peak); }
  }
  for (const [n, s] of Object.entries(res.music)) {
    ok(s && s.rms > 0.0005 && s.peak < 1, `music ${n}: rms ${s && s.rms.toFixed(4)} peak ${s && s.peak.toFixed(3)}`);
    if (s) { md += `| music ${n} | ${s.peak.toFixed(3)} | ${s.rms.toFixed(4)} |\n`; maxBedRms = Math.max(maxBedRms, s.rms); maxBedPeak = Math.max(maxBedPeak, s.peak); }
  }
  ok(maxBedRms < minSfxPeak * 0.4 && maxBedPeak < minSfxPeak, `beds quiet: max bed RMS ${maxBedRms.toFixed(4)} vs min sfx peak ${minSfxPeak.toFixed(3)}`);
  md += `\nMax bed RMS ${maxBedRms.toFixed(4)}; min sfx peak ${minSfxPeak.toFixed(3)}. Master chain: compressor + limiter + tanh soft clip (hard ceiling 0.95).\n`;
  md += `Behaviour tests: ${fails ? fails + ' FAILED' : 'all passed'} (see tests/audio-test.js).\n`;
  fs.writeFileSync(__dirname + '/audio-report.md', md);
  await browser.close();
  console.log(fails ? 'FAILED ' + fails : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
