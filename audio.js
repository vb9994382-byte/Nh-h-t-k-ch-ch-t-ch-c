/* audio.js — W2. SKCC.Audio: fully synthesized WebAudio (no files, no network).
 * Procedural music beds (menu / setup / discussion) + 17 SFX. Every public call is safe (never throws)
 * and is a no-op before unlock() or when WebAudio is unavailable.
 * Graph:  bed gains -> musicBus ┐
 *         sfx gains -> sfxBus   ┴-> master -> compressor -> limiter -> soft clipper -> muteGain -> destination
 */
(function () {
  'use strict';
  var S = (window.SKCC = window.SKCC || {});

  var RETRIGGER_MS = 60;
  var LOOKAHEAD = 1.5;      // seconds scheduled ahead
  var TICK_MS = 300;        // scheduler period
  var DEFAULT_FADE = 1200;

  // ------------------------------------------------------------------ small helpers
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function clamp01(v) { v = +v; return isFinite(v) ? Math.max(0, Math.min(1, v)) : 0; }
  function nowMs() {
    try { return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now(); } catch (e) { return Date.now(); }
  }
  var cacheMap = (typeof WeakMap !== 'undefined') ? new WeakMap() : null;
  function cacheFor(ctx) {
    var c = cacheMap && cacheMap.get(ctx);
    if (!c) { c = {}; if (cacheMap) cacheMap.set(ctx, c); }
    return c;
  }
  function noiseBuf(ctx, kind) {
    var c = cacheFor(ctx), key = 'n_' + kind;
    if (c[key]) return c[key];
    var len = Math.floor(ctx.sampleRate * 3), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0), last = 0;
    for (var i = 0; i < len; i++) {
      var w = Math.random() * 2 - 1;
      if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
    }
    c[key] = b; return b;
  }
  function reverbIR(ctx) {
    var c = cacheFor(ctx);
    if (c.ir) return c.ir;
    var sr = ctx.sampleRate, len = Math.floor(sr * 2.8), b = ctx.createBuffer(2, len, sr);
    for (var ch = 0; ch < 2; ch++) {
      var d = b.getChannelData(ch);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    c.ir = b; return b;
  }
  function shaperCurve(ctx, k) {
    var c = cacheFor(ctx), key = 'sh' + k;
    if (c[key]) return c[key];
    var n = 1024, arr = new Float32Array(n);
    for (var i = 0; i < n; i++) { var x = i / (n - 1) * 2 - 1; arr[i] = Math.tanh(x * k) / Math.tanh(k); }
    c[key] = arr; return arr;
  }
  function clipCurve() {
    var n = 2048, arr = new Float32Array(n);
    for (var i = 0; i < n; i++) { var x = i / (n - 1) * 2 - 1; arr[i] = Math.tanh(x * 1.1) * 0.95; }
    return arr;
  }

  // Envelope: exponential attack to peak p over a, exponential decay to silence at t+d.
  function env(g, t, a, p, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(p, 0.0002), t + Math.max(a, 0.001));
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  }
  function mkFilter(ctx, type, f, f2, q, t, d) {
    var b = ctx.createBiquadFilter(); b.type = type;
    b.frequency.setValueAtTime(f, t);
    if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + d);
    if (q != null) b.Q.value = q;
    return b;
  }
  // Chain filters option -> returns [first, last] connection nodes helper
  function chain(ctx, src, o, t, d) {
    var cur = src;
    function add(type, f, f2, q) { var fl = mkFilter(ctx, type, f, f2, q, t, d); cur.connect(fl); cur = fl; }
    if (o.hp) add('highpass', o.hp, o.hp2, o.q != null && !o.lp && !o.bp ? o.q : 0.7);
    if (o.bp) add('bandpass', o.bp, o.bp2, o.q != null ? o.q : 1);
    if (o.lp) add('lowpass', o.lp, o.lp2, o.lq != null ? o.lq : 0.7);
    if (o.dist) { var sh = ctx.createWaveShaper(); sh.curve = shaperCurve(ctx, o.dist); cur.connect(sh); cur = sh; }
    return cur;
  }
  // Oscillator voice: type,f,f2(,fd),t,d,a,p,det, hp/bp/lp(+2), q, dist
  function osc(ctx, out, o) {
    var t = o.t, d = o.d, s = ctx.createOscillator(), g = ctx.createGain();
    s.type = o.type || 'sine';
    s.frequency.setValueAtTime(o.f, t);
    if (o.f2) s.frequency.exponentialRampToValueAtTime(o.f2, t + (o.fd || d));
    if (o.det) s.detune.value = o.det;
    var end = chain(ctx, s, o, t, d);
    end.connect(g); g.connect(out);
    env(g, t, o.a == null ? 0.005 : o.a, o.p == null ? 0.2 : o.p, d);
    s.start(t); s.stop(t + d + 0.05);
    return g;
  }
  function noise(ctx, out, o) {
    var t = o.t, d = o.d, s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = noiseBuf(ctx, o.kind || 'white'); s.loop = true;
    var end = chain(ctx, s, o, t, d);
    end.connect(g); g.connect(out);
    env(g, t, o.a == null ? 0.003 : o.a, o.p == null ? 0.2 : o.p, d);
    s.start(t, rnd(0, 1.5)); s.stop(t + d + 0.05);
    return g;
  }
  function bell(ctx, out, f, t, d, p) {
    var ratios = [1, 2.76, 5.4, 8.93], amps = [1, 0.45, 0.22, 0.1];
    for (var i = 0; i < ratios.length; i++)
      osc(ctx, out, { type: 'sine', f: f * ratios[i], t: t, d: d / (1 + i * 0.7), a: 0.003, p: p * amps[i] });
  }
  function box(ctx, out, f, t, d, p, det) {   // music-box pluck
    osc(ctx, out, { type: 'sine', f: f, t: t, d: d, a: 0.002, p: p, det: det || 0 });
    osc(ctx, out, { type: 'sine', f: f * 2.0, t: t, d: d * 0.5, a: 0.002, p: p * 0.35, det: det || 0 });
    osc(ctx, out, { type: 'sine', f: f * 4.01, t: t, d: d * 0.22, a: 0.002, p: p * 0.18, det: det || 0 });
    noise(ctx, out, { t: t, d: 0.012, p: p * 0.25, hp: 5000 });
  }
  function glitchBurst(ctx, out, t, n, spread, p) {
    var tt = t;
    for (var i = 0; i < n; i++) {
      var d = rnd(0.015, 0.055);
      osc(ctx, out, { type: pick(['square', 'sawtooth']), f: rnd(150, 3200), f2: rnd(100, 3800), t: tt, d: d, a: 0.001, p: p || 0.1, lp: 6000 });
      if (Math.random() < 0.6) noise(ctx, out, { t: tt, d: d * 0.8, a: 0.001, p: (p || 0.1) * 1.2, hp: rnd(2500, 6000) });
      tt += d * rnd(0.6, 1.6) + spread * Math.random();
    }
    return tt - t;
  }

  // ------------------------------------------------------------------ SFX definitions: {d: seconds, v: trim, fn(ctx,out,t)}
  var SFX = {
    click: { d: 0.12, v: 4, fn: function (c, o, t) {
      noise(c, o, { t: t, d: 0.03, p: 0.3, bp: 2600, q: 1.2 });
      osc(c, o, { f: 950, f2: 420, t: t, d: 0.045, p: 0.14 });
    } },
    tap_paper: { d: 0.25, v: 2.5, fn: function (c, o, t) {
      noise(c, o, { t: t, d: 0.07, a: 0.004, p: 0.28, bp: 1700, q: 0.6 });
      noise(c, o, { t: t + 0.055, d: 0.09, a: 0.004, p: 0.2, bp: 1200, q: 0.5 });
      osc(c, o, { f: 220, f2: 150, t: t, d: 0.06, p: 0.06 });
    } },
    ink_splash: { d: 0.9, v: 1, fn: function (c, o, t) {
      noise(c, o, { t: t, d: 0.6, a: 0.01, p: 0.42, lp: 3500, lp2: 260, lq: 0.9 });
      osc(c, o, { f: 190, f2: 55, fd: 0.3, t: t, d: 0.35, a: 0.004, p: 0.34 });
      for (var i = 0; i < 4; i++)
        osc(c, o, { f: rnd(260, 520), f2: rnd(700, 1400), fd: 0.07, t: t + 0.1 + i * rnd(0.06, 0.12), d: 0.09, a: 0.004, p: 0.1 });
    } },
    curtain: { d: 1.3, v: 1, fn: function (c, o, t) {
      var g = noise(c, o, { t: t, d: 1.1, a: 0.35, p: 0.3, bp: 450, bp2: 1700, q: 0.7 });
      noise(c, o, { t: t + 0.1, d: 0.9, a: 0.3, p: 0.14, kind: 'brown', lp: 700 });
      // stage creak: sawtooth with wobbling pitch
      var s = c.createOscillator(), lfo = c.createOscillator(), lg = c.createGain(), f = mkFilter(c, 'bandpass', 380, 520, 5, t, 1.0), v = c.createGain();
      s.type = 'sawtooth'; s.frequency.setValueAtTime(95, t); s.frequency.linearRampToValueAtTime(68, t + 1.0);
      lfo.frequency.value = 9; lg.gain.value = 6; lfo.connect(lg); lg.connect(s.frequency);
      s.connect(f); f.connect(v); v.connect(o); env(v, t, 0.3, 0.11, 1.05);
      s.start(t); s.stop(t + 1.1); lfo.start(t); lfo.stop(t + 1.1);
    } },
    ready_chime: { d: 1.2, v: 1, fn: function (c, o, t) {
      bell(c, o, 659.25, t, 0.9, 0.17);
      bell(c, o, 987.77, t + 0.13, 1.0, 0.15);
    } },
    reveal_chime: { d: 2.0, v: 1, fn: function (c, o, t) {
      bell(c, o, 440, t, 1.4, 0.15);
      bell(c, o, 523.25, t + 0.16, 1.4, 0.14);
      bell(c, o, 659.25, t + 0.32, 1.7, 0.14);
      noise(c, o, { t: t + 0.3, d: 1.3, a: 0.5, p: 0.035, hp: 6000 });
      osc(c, o, { f: 110, t: t, d: 1.6, a: 0.2, p: 0.1, lp: 300 });
    } },
    timer_tick: { d: 0.1, v: 3.2, fn: function (c, o, t) {
      osc(c, o, { f: 1500, t: t, d: 0.03, a: 0.001, p: 0.13 });
      noise(c, o, { t: t, d: 0.015, a: 0.001, p: 0.08, hp: 4000 });
    } },
    vote_submit: { d: 0.5, v: 1, fn: function (c, o, t) {   // deterministic: identical for every vote
      osc(c, o, { f: 523.25, t: t, d: 0.22, a: 0.006, p: 0.14, lp: 3000 });
      osc(c, o, { f: 783.99, t: t + 0.09, d: 0.3, a: 0.006, p: 0.12, lp: 3000 });
      noise(c, o, { t: t, d: 0.02, a: 0.002, p: 0.05, bp: 2200 });
    } },
    countdown_tick: { d: 0.25, v: 3.5, fn: function (c, o, t) {
      osc(c, o, { type: 'triangle', f: 720, f2: 640, t: t, d: 0.11, a: 0.002, p: 0.34 });
      osc(c, o, { f: 1440, t: t, d: 0.05, a: 0.002, p: 0.1 });
      noise(c, o, { t: t, d: 0.02, a: 0.001, p: 0.1, bp: 3000 });
    } },
    countdown_go: { d: 1.4, v: 1, fn: function (c, o, t) {
      osc(c, o, { type: 'sawtooth', f: 110, t: t, d: 1.1, a: 0.01, p: 0.2, lp: 900, lp2: 250 });
      osc(c, o, { type: 'sawtooth', f: 164.8, t: t, d: 1.0, a: 0.01, p: 0.13, lp: 900, lp2: 250 });
      bell(c, o, 880, t, 1.2, 0.22);
      noise(c, o, { t: t - 0.0, d: 0.5, a: 0.02, p: 0.18, bp: 800, bp2: 4000, q: 0.8 });
      osc(c, o, { f: 55, f2: 40, t: t, d: 0.7, a: 0.003, p: 0.4 });
    } },
    elimination_hit: { d: 2.0, v: 1, fn: function (c, o, t) {
      osc(c, o, { f: 95, f2: 30, fd: 0.7, t: t, d: 1.3, a: 0.003, p: 0.75, dist: 5 });
      osc(c, o, { type: 'sawtooth', f: 46, t: t, d: 1.8, a: 0.01, p: 0.2, lp: 130 });
      noise(c, o, { t: t, d: 0.45, a: 0.002, p: 0.5, lp: 1800, lp2: 180, dist: 3 });
      noise(c, o, { t: t, d: 0.06, a: 0.001, p: 0.4, hp: 3200 });
      var base = 520, r = [1, 1.47, 2.09, 2.56, 3.4];     // inharmonic metal crack
      for (var i = 0; i < r.length; i++)
        osc(c, o, { type: 'square', f: base * r[i], t: t + 0.01, d: 0.3 - i * 0.03, a: 0.001, p: 0.06, hp: 1200 });
      bell(c, o, 233, t + 0.02, 1.4, 0.07);
    } },
    glitch: { d: 0.9, v: 1, fn: function (c, o, t) { glitchBurst(c, o, t, 11, 0.02, 0.12); } },
    error: { d: 0.5, v: 1, fn: function (c, o, t) {
      osc(c, o, { type: 'square', f: 300, f2: 290, t: t, d: 0.13, a: 0.004, p: 0.18, lp: 900 });
      osc(c, o, { type: 'square', f: 220, f2: 205, t: t + 0.15, d: 0.2, a: 0.004, p: 0.2, lp: 800 });
      noise(c, o, { t: t, d: 0.03, p: 0.06, bp: 500 });
    } },
    victory_innocent: { d: 5.2, v: 1, fn: function (c, o, t) {
      var tens = [146.83, 155.56, 220, 233.08], res = [146.83, 220, 293.66, 369.99], i;
      for (i = 0; i < tens.length; i++) osc(c, o, { type: 'triangle', f: tens[i], t: t, d: 2.3, a: 1.9, p: 0.07, lp: 1000 });
      osc(c, o, { f: 73.42, t: t, d: 2.3, a: 1.8, p: 0.12 });
      noise(c, o, { t: t, d: 2.2, a: 1.9, p: 0.03, bp: 1500, q: 2 });
      var r = t + 2.25;
      for (i = 0; i < res.length; i++) osc(c, o, { type: 'sine', f: res[i], t: r, d: 2.8, a: 0.3, p: 0.1, lp: 1800 });
      osc(c, o, { f: 73.42, t: r, d: 2.8, a: 0.15, p: 0.2 });
      bell(c, o, 587.33, r + 0.02, 2.6, 0.13);
    } },
    victory_spy: { d: 4.2, v: 1, fn: function (c, o, t) {
      osc(c, o, { type: 'sawtooth', f: 140, f2: 560, t: t, d: 2.1, a: 1.8, p: 0.16, lp: 300, lp2: 3600, lq: 3 });
      osc(c, o, { type: 'sawtooth', f: 148.3, f2: 593, t: t, d: 2.1, a: 1.8, p: 0.14, lp: 300, lp2: 3600, lq: 3 });
      osc(c, o, { type: 'sine', f: 1100, f2: 2500, t: t + 0.3, d: 1.8, a: 1.5, p: 0.05 });
      noise(c, o, { t: t, d: 2.1, a: 1.9, p: 0.1, hp: 1500, hp2: 6000 });
      var g = t + 2.1;
      glitchBurst(c, o, g, 14, 0.015, 0.13);
      osc(c, o, { f: 62, f2: 38, fd: 0.8, t: g + 0.45, d: 1.5, a: 0.004, p: 0.5, dist: 3 });
      bell(c, o, 311.13, g + 0.45, 1.6, 0.07);
      bell(c, o, 329.63, g + 0.45, 1.6, 0.06);
    } },
    victory_outcast: { d: 5.6, v: 1, fn: function (c, o, t) {
      var notes = [440, 523.25, 493.88, 415.3, 440], times = [0, 0.55, 1.1, 1.9, 2.45], i;
      for (i = 0; i < notes.length; i++) box(c, o, notes[i], t + times[i], 1.7, 0.14, -12);
      osc(c, o, { f: 55, t: t, d: 3, a: 1.2, p: 0.08 });
      var x = t + 3.0;
      noise(c, o, { t: x, d: 1.3, a: 1.1, p: 0.14, bp: 300, bp2: 3500, q: 1.5 });
      osc(c, o, { f: 200, f2: 1700, t: x, d: 1.3, a: 1.1, p: 0.1 });
      osc(c, o, { type: 'sawtooth', f: 220, f2: 104, fd: 1.2, t: x + 1.25, d: 1.6, a: 0.01, p: 0.17, lp: 1600, lq: 2 });
      osc(c, o, { type: 'sawtooth', f: 233.1, f2: 110, fd: 1.2, t: x + 1.25, d: 1.6, a: 0.01, p: 0.14, lp: 1600, lq: 2 });
      bell(c, o, 880, x + 1.25, 1.8, 0.08);
      bell(c, o, 932.3, x + 1.25, 1.8, 0.06);
    } },
    spy_laugh: { d: 1.8, v: 1.6, fn: function (c, o, t) {
      for (var i = 0; i < 4; i++) {
        var tt = t + i * 0.26 + i * i * 0.012, f0 = 205 - i * 15, d = i === 3 ? 0.45 : 0.18;
        osc(c, o, { type: 'sawtooth', f: f0, f2: f0 * 0.78, t: tt, d: d, a: 0.025, p: 0.17, bp: 760, q: 3.5, lp: 3200 });
        osc(c, o, { type: 'sawtooth', f: f0, f2: f0 * 0.78, t: tt, d: d, a: 0.025, p: 0.09, bp: 1250, q: 5, lp: 3200 });
        osc(c, o, { type: 'sawtooth', f: f0 / 2, f2: f0 * 0.38, t: tt, d: d, a: 0.03, p: 0.08, det: -30, lp: 500 });
        noise(c, o, { t: tt, d: d * 0.8, a: 0.02, p: 0.035, bp: 2600, q: 1 });
      }
    } }
  };
  var SFX_NAMES = ['click', 'tap_paper', 'ink_splash', 'curtain', 'ready_chime', 'reveal_chime', 'timer_tick', 'vote_submit',
    'countdown_tick', 'countdown_go', 'elimination_hit', 'glitch', 'error', 'victory_innocent', 'victory_spy', 'victory_outcast', 'spy_laugh'];

  // ------------------------------------------------------------------ music beds
  // createBed(ctx, out, name) -> { stop(), schedule(toTime), nodes }
  function createBed(ctx, out, name) {
    var reg = [], srcs = [], events = [];
    function R(n) { reg.push(n); return n; }
    function G(v) { var g = R(ctx.createGain()); g.gain.value = v; return g; }
    var level = G(name === 'menu' ? 0.3 : name === 'setup' ? 0.35 : 0.5); level.connect(out);   // bed trim (reverb IR is normalized)
    var wet = G(0.7), conv = R(ctx.createConvolver()); conv.buffer = reverbIR(ctx);
    wet.connect(conv); conv.connect(level);
    var ev = G(1); ev.connect(level); ev.connect(wet);        // one-shot events: dry + reverb
    var t0 = ctx.currentTime;

    function drone(type, f, gain, lp, lfoRate, lfoDepth) {
      var s = R(ctx.createOscillator()), g = G(gain), cur = s;
      s.type = type; s.frequency.value = f;
      if (lp) { var fl = R(ctx.createBiquadFilter()); fl.type = 'lowpass'; fl.frequency.value = lp; cur.connect(fl); cur = fl; }
      cur.connect(g); g.connect(level); g.connect(wet);
      srcs.push(s);
      if (lfoRate) {
        var l = R(ctx.createOscillator()), lg = G(gain * lfoDepth);
        l.frequency.value = lfoRate; l.connect(lg); lg.connect(g.gain); srcs.push(l);
      }
      return s;
    }
    function texture(kind, gain, filtType, f, q, lfoRate, lfoDepthHz) {
      var s = R(ctx.createBufferSource()), fl = R(ctx.createBiquadFilter()), g = G(gain);
      s.buffer = noiseBuf(ctx, kind); s.loop = true;
      fl.type = filtType; fl.frequency.value = f; fl.Q.value = q || 0.7;
      s.connect(fl); fl.connect(g); g.connect(level); srcs.push(s);
      if (lfoRate) {
        var l = R(ctx.createOscillator()), lg = G(lfoDepthHz);
        l.frequency.value = lfoRate; l.connect(lg); lg.connect(fl.frequency); srcs.push(l);
      }
    }
    function every(min, max, first, fn) { events.push({ next: t0 + first, min: min, max: max, fn: fn }); }

    if (name === 'menu') {
      drone('sine', 55, 0.09, 0, 0.07, 0.35);
      drone('sine', 55.4, 0.07, 0, 0.05, 0.35);
      drone('sine', 82.41, 0.04, 0, 0.09, 0.5);
      drone('triangle', 110.6, 0.03, 320, 0.06, 0.4);
      drone('sine', 50, 0.012, 0);   // mains-like hum
      texture('brown', 0.05, 'lowpass', 450, 0.5, 0.04, 120);
      texture('white', 0.006, 'bandpass', 2200, 0.6, 0.03, 500);
      var sc = [220, 233.08, 261.63, 329.63, 349.23, 440, 523.25];
      every(2.5, 6, 1.0, function (t) {
        var f = pick(sc), det = rnd(-18, 18);
        box(ctx, ev, f, t, 2.2, 0.055, det);
        if (Math.random() < 0.3) box(ctx, ev, f * 1.0, t + 0.02, 2.0, 0.035, det - 25);   // detuned double
        if (Math.random() < 0.25) box(ctx, ev, pick(sc) / 2, t + rnd(0.4, 0.9), 2.4, 0.04, det);
      });
    } else if (name === 'setup') {
      drone('sine', 55, 0.055, 0, 0.06, 0.35);
      drone('sine', 55.3, 0.045, 0, 0.045, 0.35);
      drone('sine', 82.41, 0.022, 0, 0.08, 0.5);
      texture('brown', 0.035, 'lowpass', 380, 0.5, 0.035, 90);
      var sc2 = [164.81, 196, 220, 246.94, 329.63];
      every(5, 10, 2.0, function (t) {
        box(ctx, ev, pick(sc2), t, 2.6, 0.032, rnd(-15, 15));
      });
    } else { // discussion: tense, minimal, mostly texture, no melody
      drone('sawtooth', 49, 0.05, 110, 0.05, 0.3);
      drone('sine', 69.3, 0.02, 0, 0.037, 0.5);     // tritone-ish shadow
      drone('sine', 49.6, 0.04, 0, 0.06, 0.4);
      texture('brown', 0.04, 'lowpass', 300, 0.6, 0.03, 80);
      texture('white', 0.018, 'bandpass', 900, 1.2, 0.045, 350);
      every(3.5, 8, 1.5, function (t) {                 // distant sub pulse (heartbeat-ish)
        osc(ctx, ev, { f: 48, f2: 38, t: t, d: 0.9, a: 0.02, p: 0.08 });
        if (Math.random() < 0.6) osc(ctx, ev, { f: 46, f2: 37, t: t + 0.3, d: 0.7, a: 0.02, p: 0.05 });
      });
      every(9, 18, 6, function (t) {                    // faint scrape
        noise(ctx, ev, { t: t, d: 4, a: 2, p: 0.018, bp: 700, bp2: 1800, q: 4 });
      });
    }

    var started = false;
    function begin() {
      if (started) return; started = true;
      var t = ctx.currentTime;
      for (var i = 0; i < srcs.length; i++) { try { srcs[i].start(t, srcs[i].buffer ? rnd(0, 1.5) : 0); } catch (e) {} }
    }
    begin();
    return {
      name: name,
      schedule: function (to) {
        for (var i = 0; i < events.length; i++) {
          var e = events[i];
          while (e.next < to) {
            try { e.fn(Math.max(e.next, ctx.currentTime + 0.02)); } catch (x) {}
            e.next += rnd(e.min, e.max);
          }
        }
      },
      stop: function () {
        var i;
        for (i = 0; i < srcs.length; i++) { try { srcs[i].stop(); } catch (e) {} try { srcs[i].disconnect(); } catch (e2) {} }
        for (i = 0; i < reg.length; i++) { try { reg[i].disconnect(); } catch (e3) {} }
        reg = []; srcs = []; events = [];
      }
    };
  }
  var BED_NAMES = ['menu', 'setup', 'discussion'];

  // ------------------------------------------------------------------ graph
  function buildGraph(c, vols) {
    var g = {};
    g.music = c.createGain(); g.sfx = c.createGain(); g.master = c.createGain();
    g.comp = c.createDynamicsCompressor();
    g.comp.threshold.value = -16; g.comp.knee.value = 10; g.comp.ratio.value = 8; g.comp.attack.value = 0.004; g.comp.release.value = 0.25;
    g.lim = c.createDynamicsCompressor();
    g.lim.threshold.value = -4; g.lim.knee.value = 0; g.lim.ratio.value = 20; g.lim.attack.value = 0.001; g.lim.release.value = 0.08;
    g.clip = c.createWaveShaper(); g.clip.curve = clipCurve();
    g.mute = c.createGain();
    g.music.connect(g.master); g.sfx.connect(g.master); g.master.connect(g.comp); g.comp.connect(g.lim);
    g.lim.connect(g.clip); g.clip.connect(g.mute); g.mute.connect(c.destination);
    applyVols(g, c, vols, true);
    return g;
  }
  function applyVols(g, c, v, instant) {
    var t = c.currentTime, mv = v.music * v.music, sv = v.sfx * v.sfx, mu = v.muted ? 0 : 1;
    function set(p, val) { if (instant) p.value = val; else { try { p.cancelScheduledValues(t); p.setTargetAtTime(val, t, 0.02); } catch (e) { p.value = val; } } }
    set(g.music.gain, mv); set(g.sfx.gain, sv); set(g.mute.gain, mu);
  }

  // ------------------------------------------------------------------ module state
  var ctx = null, graph = null, unlocked = false, userSuspended = false, loaded = false;
  var vols = { music: 0.5, sfx: 0.8, muted: false };
  var wantedMusic = null, wantedFade = DEFAULT_FADE;
  var beds = [];                // {bed, gain, name, fading, endT, timer, disposed}
  var schedTimer = null;
  var activeSfx = [];
  var lastPlay = {};
  var gestureBound = false;

  function Ctor() {
    try { return window.AudioContext || window.webkitAudioContext || null; } catch (e) { return null; }
  }
  function storage() {
    try { var st = S.Storage; return (st && typeof st.getSettings === 'function' && typeof st.setSettings === 'function') ? st : null; } catch (e) { return null; }
  }
  function loadSettings(s) {
    try {
      var src = s;
      if (!src) { var st = storage(); src = st ? st.getSettings() : null; }
      if (!src && S.Config && S.Config.DEFAULT_SETTINGS) src = S.Config.DEFAULT_SETTINGS;
      if (src) {
        if (src.musicVolume != null) vols.music = clamp01(src.musicVolume);
        if (src.sfxVolume != null) vols.sfx = clamp01(src.sfxVolume);
        if (src.muted != null) vols.muted = !!src.muted;
      }
    } catch (e) {}
    loaded = true;
  }
  function ensureLoaded() { if (!loaded) loadSettings(); }
  function persist() {
    try { var st = storage(); if (st) st.setSettings({ musicVolume: vols.music, sfxVolume: vols.sfx, muted: vols.muted }); } catch (e) {}
  }
  function liveVols() { try { if (ctx && graph) applyVols(graph, ctx, vols, false); } catch (e) {} }

  function liveBeds() { return beds.filter(function (b) { return !b.disposed; }); }
  function disposeBed(b) {
    if (b.disposed) return;
    b.disposed = true;
    if (b.timer) { clearTimeout(b.timer); b.timer = null; }
    try { b.bed.stop(); } catch (e) {}
    try { b.gain.disconnect(); } catch (e2) {}
    var i = beds.indexOf(b); if (i >= 0) beds.splice(i, 1);
    if (!liveBeds().length) stopScheduler();
  }
  function curve(up, n) {
    var a = new Float32Array(n || 32);
    for (var i = 0; i < a.length; i++) { var x = i / (a.length - 1); a[i] = up ? Math.sin(x * Math.PI / 2) : Math.cos(x * Math.PI / 2); }
    return a;
  }
  function fadeOut(b, ms) {
    if (b.fading) return;
    b.fading = true;
    var t = ctx.currentTime, d = Math.max(0.05, ms / 1000);
    try {
      b.gain.gain.cancelScheduledValues(t);
      b.gain.gain.setValueAtTime(b.gain.gain.value, t);
      b.gain.gain.linearRampToValueAtTime(0, t + d);
    } catch (e) {}
    b.endT = t + d;
    var check = function () {
      if (!ctx || ctx.currentTime >= b.endT - 0.01 || ctx.state === 'closed') disposeBed(b);
      else b.timer = setTimeout(check, 200);
    };
    b.timer = setTimeout(check, ms + 120);
  }
  function startScheduler() {
    if (schedTimer) return;
    var tick = function () {
      schedTimer = null;
      if (!ctx) return;
      var lb = liveBeds();
      if (!lb.length) return;
      try { for (var i = 0; i < lb.length; i++) if (!lb[i].fading) lb[i].bed.schedule(ctx.currentTime + LOOKAHEAD); } catch (e) {}
      schedTimer = setTimeout(tick, TICK_MS);
    };
    schedTimer = setTimeout(tick, 0);
  }
  function stopScheduler() { if (schedTimer) { clearTimeout(schedTimer); schedTimer = null; } }

  function applyMusic(name, fadeMs) {
    if (!ctx || !graph) return;
    var cur = liveBeds(), i;
    // kill anything already fading out (keeps <= 2 buses: current + one fading)
    for (i = 0; i < cur.length; i++) if (cur[i].fading) disposeBed(cur[i]);
    cur = liveBeds();
    for (i = 0; i < cur.length; i++) fadeOut(cur[i], fadeMs);
    if (name && BED_NAMES.indexOf(name) >= 0) {
      var gain = ctx.createGain(); gain.gain.value = 0; gain.connect(graph.music);
      var bed = createBed(ctx, gain, name);
      var rec = { bed: bed, gain: gain, name: name, fading: false, endT: 0, timer: null, disposed: false };
      beds.push(rec);
      var t = ctx.currentTime, d = Math.max(0.05, fadeMs / 1000);
      try { gain.gain.setValueAtTime(0, t); gain.gain.setValueCurveAtTime(curve(true), t, d); } catch (e) { gain.gain.value = 1; }
      bed.schedule(ctx.currentTime + LOOKAHEAD);
      startScheduler();
    }
  }

  function playSfxOn(c, g, name, t, list) {
    var def = SFX[name]; if (!def) return null;
    var out = c.createGain(); out.gain.value = def.v || 1; out.connect(g.sfx);
    try { def.fn(c, out, t); } catch (e) {}
    return out;
  }

  function bindGestureResume() {
    if (gestureBound || typeof document === 'undefined' || !document.addEventListener) return;
    gestureBound = true;
    var h = function () { try { if (ctx && !userSuspended && ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume(); } catch (e) {} };
    ['pointerdown', 'touchend', 'click', 'keydown'].forEach(function (ev) { document.addEventListener(ev, h, true); });
  }

  // ------------------------------------------------------------------ public API
  var Audio = {
    init: function (settings) {
      try { loadSettings(settings); liveVols(); } catch (e) {}
    },
    unlock: function () {
      try {
        ensureLoaded();
        var C = Ctor();
        if (!C) return;
        if (!ctx) {
          try { ctx = new C({ latencyHint: 'interactive' }); } catch (e) { try { ctx = new C(); } catch (e2) { ctx = null; } }
          if (!ctx) return;
          graph = buildGraph(ctx, vols);
          try {
            ctx.onstatechange = function () {
              try { if (ctx && !userSuspended && (ctx.state === 'interrupted' || ctx.state === 'suspended')) ctx.resume(); } catch (e3) {}
            };
          } catch (e4) {}
          try {   // iOS: a silent buffer started inside the gesture fully unlocks output
            var b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(0);
          } catch (e5) {}
          bindGestureResume();
        }
        unlocked = true;
        if (!userSuspended && ctx.state !== 'running') { var p = ctx.resume(); if (p && p.catch) p.catch(function () {}); }
        if (wantedMusic && !liveBeds().some(function (b) { return !b.fading && b.name === wantedMusic; })) applyMusic(wantedMusic, wantedFade);
      } catch (e) {}
    },
    suspend: function () {
      try { userSuspended = true; if (ctx && ctx.state === 'running') { var p = ctx.suspend(); if (p && p.catch) p.catch(function () {}); } } catch (e) {}
    },
    resume: function () {
      try { userSuspended = false; if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') { var p = ctx.resume(); if (p && p.catch) p.catch(function () {}); } } catch (e) {}
    },
    music: function (name, opts) {
      try {
        ensureLoaded();
        if (name !== null && BED_NAMES.indexOf(name) < 0) return;     // unknown -> ignore
        if (name === wantedMusic) return;                              // same twice = no-op
        var fade = (opts && opts.fadeMs != null && isFinite(opts.fadeMs)) ? Math.max(0, +opts.fadeMs) : DEFAULT_FADE;
        wantedMusic = name; wantedFade = fade;
        if (!unlocked || !ctx) return;                                 // remembered, starts at unlock
        applyMusic(name, fade);
      } catch (e) {}
    },
    sfx: function (name) {
      try {
        if (typeof name !== 'string' || !Object.prototype.hasOwnProperty.call(SFX, name)) return;
        ensureLoaded();
        if (!unlocked || !ctx || !graph || vols.muted || ctx.state !== 'running') return;
        var n = nowMs();
        if (lastPlay[name] != null && n - lastPlay[name] < RETRIGGER_MS) return;
        lastPlay[name] = n;
        var def = SFX[name];
        var out = playSfxOn(ctx, graph, name, ctx.currentTime + 0.005);
        if (!out) return;
        var rec = { name: name, gain: out, timer: null };
        activeSfx.push(rec);
        rec.timer = setTimeout(function () {
          try { out.disconnect(); } catch (e) {}
          var i = activeSfx.indexOf(rec); if (i >= 0) activeSfx.splice(i, 1);
        }, def.d * 1000 + 400);
      } catch (e) {}
    },
    setVolumes: function (v) {
      try {
        ensureLoaded();
        if (v && typeof v === 'object') {
          if (v.music != null) vols.music = clamp01(v.music);
          if (v.sfx != null) vols.sfx = clamp01(v.sfx);
          if (v.muted != null) vols.muted = !!v.muted;
        }
        liveVols(); persist();
      } catch (e) {}
    },
    getVolumes: function () {
      try { ensureLoaded(); } catch (e) {}
      return { music: vols.music, sfx: vols.sfx, muted: vols.muted };
    },
    setMuted: function (m) { try { Audio.setVolumes({ muted: !!m }); } catch (e) {} },
    toggleMute: function () { try { ensureLoaded(); Audio.setMuted(!vols.muted); } catch (e) {} return vols.muted; },
    stopAll: function (fadeMs) {
      try {
        var ms = (fadeMs != null && isFinite(fadeMs)) ? Math.max(0, +fadeMs) : 300;
        wantedMusic = null;
        if (!ctx) return;
        liveBeds().forEach(function (b) { if (!b.fading) fadeOut(b, ms); });
        var t = ctx.currentTime, d = Math.max(0.03, ms / 1000);
        activeSfx.slice().forEach(function (r) {
          try { r.gain.gain.cancelScheduledValues(t); r.gain.gain.setValueAtTime(r.gain.gain.value, t); r.gain.gain.linearRampToValueAtTime(0, t + d); } catch (e) {}
          if (r.timer) clearTimeout(r.timer);
          r.timer = setTimeout(function () {
            try { r.gain.disconnect(); } catch (e) {}
            var i = activeSfx.indexOf(r); if (i >= 0) activeSfx.splice(i, 1);
          }, ms + 80);
        });
      } catch (e) {}
    },
    _debug: function () {
      var lb = []; try { lb = liveBeds(); } catch (e) {}
      return {
        unlocked: unlocked, musicName: wantedMusic, activeMusicNodes: lb.length, activeSfx: activeSfx.length,
        ctxState: ctx ? ctx.state : null, muted: vols.muted, beds: lb.map(function (b) { return { name: b.name, fading: b.fading }; })
      };
    },
    _sfxNames: SFX_NAMES.slice(),
    _bedNames: BED_NAMES.slice(),
    // Offline render for tests. kind 'sfx'|'music'. Resolves {peak,rms,length,sampleRate}. Never rejects.
    _renderForTest: function (kind, name, seconds, v) {
      try {
        var O = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        if (!O) return Promise.resolve(null);
        var sr = 44100, secs = seconds || 4, oc = new O(2, Math.floor(sr * secs), sr);
        var vv = Object.assign({ music: 0.5, sfx: 0.8, muted: false }, v || {});
        var g = buildGraph(oc, vv);
        if (kind === 'sfx') {
          var o = playSfxOn(oc, g, name, 0.01);
          if (!o) return Promise.resolve(null);
        } else {
          var bus = oc.createGain(); bus.connect(g.music);
          var bed = createBed(oc, bus, name);
          bed.schedule(secs);
        }
        return oc.startRendering().then(function (buf) {
          var peak = 0, sum = 0, n = 0, ch, i, sumLate = 0, nl = 0, startLate = Math.floor(buf.length / 2);
          for (ch = 0; ch < buf.numberOfChannels; ch++) {
            var d = buf.getChannelData(ch);
            for (i = 0; i < d.length; i++) {
              var a = Math.abs(d[i]); if (a > peak) peak = a;
              sum += d[i] * d[i]; n++;
              if (i >= startLate) { sumLate += d[i] * d[i]; nl++; }
            }
          }
          return { peak: peak, rms: Math.sqrt(sum / n), rmsLate: Math.sqrt(sumLate / nl), length: buf.length, sampleRate: sr };
        }, function () { return null; });
      } catch (e) { return Promise.resolve(null); }
    }
  };

  S.Audio = Audio;
})();
