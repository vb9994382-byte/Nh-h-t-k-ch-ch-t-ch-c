/* animations.js — W3. SKCC.Anim (CONTRACTS section 10). CSS-driven (transform/opacity), JS only toggles classes and times things.
 * Every function returns a Promise that always resolves (timer-based, never waits on animationend), skips cleanly when an
 * element is missing, removes its overlay from #fx-layer, and has a <= 200 ms fade fallback under prefers-reduced-motion.
 * Extra (not in contract, harmless): CSS classes `.char.enter` (entrance + subtle spotlight, stagger via --d) and `.char.idle`.
 */
(function () {
  'use strict';
  var S = (window.SKCC = window.SKCC || {});

  /* ---- helpers ---- */
  function reduced() {
    try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
  }
  function sfx(n) { try { if (S.Audio && S.Audio.sfx) S.Audio.sfx(n); } catch (e) { /* ignore */ } }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function layer() {
    var l = document.getElementById('fx-layer');
    if (!l) { l = document.createElement('div'); l.id = 'fx-layer'; l.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:50'; document.body.appendChild(l); }
    return l;
  }
  function mk(cls, parent) {
    var e = document.createElement('div'); e.className = cls;
    (parent || layer()).appendChild(e); return e;
  }
  function rm(e) { try { if (e && e.parentNode) e.parentNode.removeChild(e); } catch (x) { /* ignore */ } }
  function size(el, fw, fh) {
    var r = el && el.getBoundingClientRect ? el.getBoundingClientRect() : null;
    return { w: (r && r.width) || fw, h: (r && r.height) || fh };
  }
  function art() { return S.Art || {}; }
  function restart(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
  function findChar(el) {
    if (!el || !el.classList) return null;
    return el.classList.contains('char') ? el : el.querySelector('.char');
  }
  function swapChar(ch, html) {
    var t = document.createElement('div'); t.innerHTML = html;
    var n = t.firstElementChild;
    if (n && ch.parentNode) { ch.parentNode.replaceChild(n, ch); return n; }
    return ch;
  }
  function safe(fn) { return function () { try { return fn.apply(null, arguments); } catch (e) { return Promise.resolve(); } }; }

  /* ---- ink wipe ---- */
  function inkWipe(onCovered) {
    var covered = function () { return Promise.resolve().then(function () { return onCovered && onCovered(); }).catch(function () { /* ignore */ }); };
    return new Promise(function (resolve) {
      var el = null;
      try {
        sfx('ink_splash');
        var L = layer();
        if (reduced()) {
          el = mk('fx fx-fade', L); void el.offsetWidth; el.classList.add('in');
          wait(110).then(covered).then(function () { el.className = 'fx fx-fade out'; return wait(110); }).then(function () { rm(el); resolve(); });
          return;
        }
        var sz = size(L, window.innerWidth || 800, window.innerHeight || 400), m = Math.max(sz.w, sz.h);
        el = mk('fx fx-ink', L);
        el.appendChild(document.createElement('div')).className = 'ink-back';
        var A = art(), defs = [[1.5, 0, 0, 0, 0], [0.95, -0.34, -0.3, 0.05, 40], [0.95, 0.34, 0.3, 0.08, -30], [0.8, 0.32, -0.34, 0.12, 70], [0.8, -0.3, 0.32, 0.1, 15]];
        defs.forEach(function (d, i) {
          var b = document.createElement('div'); b.className = 'ink-blob';
          b.style.setProperty('--sz', Math.round(m * d[0]) + 'px');
          b.style.setProperty('--ox', Math.round(sz.w * d[1]) + 'px'); b.style.setProperty('--oy', Math.round(sz.h * d[2]) + 'px');
          b.style.setProperty('--dl', d[3] + 's'); b.style.setProperty('--rot', d[4] + 'deg');
          b.innerHTML = A.inkSplash ? A.inkSplash(i * 7 + 3) : ''; el.appendChild(b);
        });
        void el.offsetWidth; el.classList.add('go');
        wait(640).then(covered).then(function () { return wait(60); }).then(function () {
          el.classList.add('out'); return wait(400);
        }).then(function () { rm(el); resolve(); });
      } catch (e) { rm(el); covered().then(resolve); }
    });
  }

  /* ---- curtains ---- */
  var curt = null, curtGuard = null;
  function makeCurtains(cls) {
    rm(curt);
    curt = mk('fx fx-curtains ' + cls);
    ['cl cp', 'cr cp', 'cv'].forEach(function (c) { mk(c, curt); });
    return curt;
  }
  function curtainsClose() {
    return new Promise(function (resolve) {
      try {
        sfx('curtain');
        clearTimeout(curtGuard);
        var c;
        if (reduced()) {
          c = makeCurtains('closed fade-quick-in');
          wait(150).then(resolve);
        } else {
          c = makeCurtains('closing');
          wait(640).then(function () { if (curt === c) c.className = 'fx fx-curtains closed'; resolve(); });
        }
        // failsafe: never leave the stage permanently black if a screen forgets curtainsOpen()
        curtGuard = setTimeout(function () { if (curt === c) { var cc = c; curt = null; cc.className = 'fx fx-curtains closed fade-quick-out'; wait(200).then(function () { rm(cc); }); } }, 12000);
      } catch (e) { resolve(); }
    });
  }
  function curtainsOpen() {
    return new Promise(function (resolve) {
      try {
        clearTimeout(curtGuard);
        var c = curt || makeCurtains('closed');
        curt = null;
        sfx('curtain');
        if (reduced()) { c.className = 'fx fx-curtains closed fade-quick-out'; wait(160).then(function () { rm(c); resolve(); }); return; }
        void c.offsetWidth; c.className = 'fx fx-curtains opening';
        wait(650).then(function () { rm(c); resolve(); });
      } catch (e) { resolve(); }
    });
  }

  /* ---- spotlight / shake / flash ---- */
  function spotlight(el, o) {
    return new Promise(function (resolve) {
      try {
        if (!el || !el.getBoundingClientRect || reduced()) { resolve(); return; }
        var ms = (o && o.ms) || 900, L = layer(), lr = L.getBoundingClientRect(), r = el.getBoundingClientRect();
        var s = mk('fx fx-spot', L);
        s.style.setProperty('--sx', (r.left + r.width / 2 - lr.left) + 'px'); s.style.setProperty('--sy', (r.top + r.height / 2 - lr.top) + 'px');
        s.style.setProperty('--sr', Math.max(40, Math.max(r.width, r.height) * 0.55) + 'px'); s.style.setProperty('--ms', ms + 'ms');
        void s.offsetWidth; s.classList.add('on');
        wait(ms + 30).then(function () { rm(s); resolve(); });
      } catch (e) { resolve(); }
    });
  }
  function shake(el) {
    return new Promise(function (resolve) {
      try {
        if (!el || !el.classList || reduced()) { resolve(); return; }
        restart(el, 'fx-shake');
        wait(440).then(function () { el.classList.remove('fx-shake'); resolve(); });
      } catch (e) { resolve(); }
    });
  }
  function flash(color) {
    return new Promise(function (resolve) {
      try {
        var f = mk('fx fx-flash'); f.style.background = color || '#fff';
        if (reduced()) f.style.animationDuration = '.15s';
        void f.offsetWidth; f.classList.add('on');
        wait(reduced() ? 170 : 400).then(function () { rm(f); resolve(); });
      } catch (e) { resolve(); }
    });
  }

  /* ---- paper ---- */
  function paperReveal(el) {
    return new Promise(function (resolve) {
      try {
        if (!el || !el.classList) { resolve(); return; }
        sfx('reveal_chime');
        restart(el, 'paper-reveal');
        spotlight(el, { ms: 800 });
        wait(reduced() ? 160 : 480).then(function () { el.classList.remove('paper-reveal'); resolve(); });
      } catch (e) { resolve(); }
    });
  }
  function paperWipe(el) {
    return new Promise(function (resolve) {
      try {
        if (!el || !el.classList) { resolve(); return; }
        restart(el, 'paper-wipe');
        wait(reduced() ? 160 : 270).then(function () { el.textContent = ''; el.classList.remove('paper-wipe'); resolve(); });
      } catch (e) { el && (el.textContent = ''); resolve(); }
    });
  }

  /* ---- elimination ---- */
  function burstAt(el) {
    try {
      var L = layer(), lr = L.getBoundingClientRect(), r = el.getBoundingClientRect();
      var b = mk('fx-burst', L);
      b.style.left = (r.left + r.width / 2 - lr.left) + 'px'; b.style.top = (r.top + r.height / 2 - lr.top) + 'px';
      b.style.setProperty('--sz', Math.round(Math.max(r.width, r.height) * 2.4) + 'px'); b.style.setProperty('--rot', ((Math.random() * 60) | 0) + 'deg');
      b.innerHTML = art().inkSplash ? art().inkSplash((Math.random() * 1000) | 0) : '';
      void b.offsetWidth; b.classList.add('on');
      wait(800).then(function () { rm(b); });
    } catch (e) { /* ignore */ }
  }
  function eliminate(playerEl, o) {
    return new Promise(function (resolve) {
      try {
        var role = o && o.role ? o.role : null, ch = findChar(playerEl);
        sfx('elimination_hit');
        var finish = function () {
          if (ch) {
            if (role && art().character) ch = swapChar(ch, art().character(role, { dead: true }));
            else ch.classList.add('dead');
            ch.classList.remove('idle', 'glitching'); ch.classList.add('dead');
            if (!reduced()) ch.classList.add('settle');
          }
        };
        if (!playerEl) { resolve(); return; }
        if (reduced()) { finish(); wait(160).then(resolve); return; }
        shake(document.getElementById('screen-root') || document.getElementById('app'));
        if (ch) { ch.classList.remove('idle'); ch.classList.add('glitching'); }
        burstAt(ch || playerEl);
        wait(230).then(function () { sfx('glitch'); return wait(220); }).then(function () { finish(); return wait(450); }).then(resolve);
      } catch (e) { resolve(); }
    });
  }
  function emptyChair(playerEl) {
    return new Promise(function (resolve) {
      try {
        var ch = findChar(playerEl);
        if (!ch || !art().emptyChair) { resolve(); return; }
        var swap = function () {
          var n = swapChar(ch, art().emptyChair()); n.classList.add('chair-in'); resolve();
        };
        if (reduced()) { swap(); return; }
        ch.classList.remove('settle'); ch.classList.add('fade-quick-out');
        wait(190).then(swap);
      } catch (e) { resolve(); }
    });
  }

  /* ---- countdown ---- */
  function countdown(el, n, o) {
    return new Promise(function (resolve) {
      try {
        if (!el) { resolve(); return; }
        var i = n == null ? 3 : n, step = reduced() ? 260 : 620;
        (function tick() {
          if (i <= 0) { sfx('countdown_go'); el.textContent = ''; resolve(); return; }
          el.innerHTML = '<span class="cd-num">' + i + '</span>';
          sfx('countdown_tick');
          try { if (o && o.onTick) o.onTick(i); } catch (e) { /* ignore */ }
          i--; setTimeout(tick, step);
        })();
      } catch (e) { resolve(); }
    });
  }

  /* ---- endings ---- */
  function lineup(stage, kind, list, cw, ch, expr) {
    var n = Math.max(1, list.length), w = Math.min(ch * 0.62 * 0.625, cw * 0.94 / (n - (n - 1) * 0.42));
    var h = w / 0.625, ov = n > 1 ? Math.max(0, Math.min(w * 0.42, (n * w - cw * 0.94) / (n - 1))) : 0;
    var line = mk('end-line', stage); line.style.setProperty('--lh', Math.round(h) + 'px'); line.style.setProperty('--ov', ov.toFixed(1));
    list.forEach(function (p, i) {
      var t = document.createElement('div');
      t.innerHTML = art().character ? art().character(kind, { expression: expr, variant: p && p.seat }) : '';
      var c = t.firstElementChild; if (!c) return;
      c.style.setProperty('--d', (i * 0.16) + 's');
      if (p && p.alive === false) c.style.filter = 'grayscale(1) brightness(.6)';
      line.appendChild(c);
    });
    return line;
  }
  function showLine(line) { Array.prototype.forEach.call(line.children, function (c) { c.classList.add('in'); }); }

  function ending(type, container, data) {
    return new Promise(function (resolve) {
      var done = false, fin = function () { if (!done) { done = true; resolve(); } };
      try {
        if (!container) { sfx('victory_' + type); fin(); return; }
        if (type !== 'innocent' && type !== 'spy' && type !== 'outcast') type = 'innocent';
        try { if (getComputedStyle(container).position === 'static') container.style.position = 'relative'; } catch (e) { /* ignore */ }
        container.textContent = '';
        var stage = mk('end-stage end-' + type, container); stage.setAttribute('data-ending', type);
        var sz = size(container, 800, 380), cw = sz.w, chh = sz.h, rd = reduced();
        var players = (data && data.players) || [], list = players.filter(function (p) { return p && p.role === type; });
        if (!list.length) list = [{ role: type, alive: true }];
        var bg = mk('end-bg', stage);
        var kind = type, expr = null;

        if (rd) {
          bg.style.background = type === 'spy' ? '#3a0508' : '#141415'; bg.style.opacity = 1;
          var l0 = lineup(stage, kind, list, cw, chh, type === 'outcast' ? 'grin' : null); showLine(l0);
          sfx('victory_' + type); if (type === 'spy') sfx('spy_laugh');
          wait(200).then(fin); return;
        }

        if (type === 'innocent') {
          bg.style.background = '#0b0b0c'; bg.style.opacity = 1;
          var num = mk('end-count light', stage), ray = mk('end-ray', stage);
          var ink = mk('end-ink', stage); ink.style.cssText = 'width:' + (cw * 1.5) + 'px;height:' + (cw * 1.5) + 'px;margin:' + (-cw * .75) + 'px 0 0 ' + (-cw * .75) + 'px;--ink-color:#0b0b0c';
          ink.innerHTML = art().inkSplash ? art().inkSplash(21) : '';
          var line = lineup(stage, 'innocent', list, cw, chh);
          countdown(num, 3).then(function () {
            sfx('victory_innocent'); flash('#fff');
            bg.style.background = 'radial-gradient(ellipse at 50% 100%, #3b3b3e, #0b0b0c 75%)';
            ink.classList.add('on'); ray.classList.add('on');
            return wait(260);
          }).then(function () { ink.className = 'end-ink fade'; showLine(line); return wait(700 + list.length * 160); }).then(fin);
        } else if (type === 'spy') {
          bg.style.background = '#f2efe8'; bg.style.opacity = 1;
          var num2 = mk('end-count', stage);
          var bars = ['#0b0b0c', '#b3121a', '#f2efe8', '#0b0b0c', '#b3121a', '#f2efe8', '#0b0b0c'];
          bars.forEach(function (c, i) {
            var b = mk('glitch-bar', stage); b.style.background = c; b.style.top = ((i * 13 + 4) % 92) + '%'; b.style.height = (3 + (i * 5) % 11) + '%'; b.style.setProperty('--gd', (-i * 0.07) + 's');
          });
          var ink2 = mk('end-ink', stage); ink2.style.cssText = 'width:' + (cw * 1.6) + 'px;height:' + (cw * 1.6) + 'px;margin:' + (-cw * .8) + 'px 0 0 ' + (-cw * .8) + 'px;--ink-color:#a8121a';
          ink2.innerHTML = art().inkSplash ? art().inkSplash(13) : '';
          var line2 = lineup(stage, 'spy', list, cw, chh);
          countdown(num2, 3).then(function () {
            sfx('glitch'); stage.classList.add('glitch-on', 'spy-shake');
            var k = 0, id = setInterval(function () { bg.style.background = (k++ % 2) ? '#0b0b0c' : '#f2efe8'; }, 90);
            return wait(850).then(function () { clearInterval(id); });
          }).then(function () {
            stage.classList.remove('glitch-on', 'spy-shake'); Array.prototype.forEach.call(stage.querySelectorAll('.glitch-bar'), rm);
            bg.style.background = '#0b0b0c'; sfx('victory_spy'); ink2.classList.add('on');
            return wait(520);
          }).then(function () {
            bg.style.background = 'radial-gradient(ellipse at 50% 100%, #5c0b0e, #0b0b0c 80%)';
            sfx('spy_laugh'); showLine(line2); return wait(450 + list.length * 160);
          }).then(function () { ink2.className = 'end-ink fade'; return wait(400); }).then(fin);
        } else {
          bg.style.background = '#141415'; bg.style.opacity = 1;
          var faces = mk('end-faces', stage), pos = [[10, 14], [82, 12], [22, 58], [72, 56], [46, 10], [8, 72], [90, 70], [36, 82], [62, 84]];
          var fe = pos.map(function (q, i) {
            var f = mk('end-face', faces); f.style.left = q[0] + '%'; f.style.top = q[1] + '%'; f.style.marginLeft = 'calc(var(--u) * -13)';
            f.style.setProperty('--r', ((i % 3) - 1) * 8 + 'deg'); f.innerHTML = art().mask ? art().mask('innocent') : ''; return f;
          });
          var line3 = lineup(stage, 'outcast', list, cw, chh, null);
          var seq = Promise.resolve();
          fe.forEach(function (f) { seq = seq.then(function () { f.classList.add('on'); return wait(160); }); });
          seq.then(function () { return wait(250); }).then(function () {
            faces.classList.add('gone'); line3.classList.add('end-grin'); showLine(line3); return wait(900);
          }).then(function () {
            sfx('victory_outcast');
            Array.prototype.forEach.call(line3.children, function (c, i) {
              c.classList.remove('in'); c.style.opacity = 1; c.classList.add('morph');
              setTimeout(function () { try { var n = swapChar(c, art().character('outcast', { expression: 'grin' })); n.style.opacity = 1; n.classList.add('shiver'); } catch (e) { /* ignore */ } }, 330);
            });
            return wait(1000);
          }).then(fin);
        }
        setTimeout(fin, 6000);
      } catch (e) { fin(); }
    });
  }

  S.Anim = {
    isReducedMotion: reduced,
    inkWipe: inkWipe, curtainsClose: curtainsClose, curtainsOpen: curtainsOpen,
    spotlight: spotlight, shake: shake, flash: flash,
    paperReveal: paperReveal, paperWipe: paperWipe,
    eliminate: eliminate, emptyChair: emptyChair,
    ending: ending, countdown: countdown
  };
})();
