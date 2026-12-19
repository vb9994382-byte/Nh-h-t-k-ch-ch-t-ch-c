/* words.js — W1. Word-pair loading and non-repeating draw.
 * Source: fetch('data/word-pairs.json'), falling back to window.SKCC_WORDPAIRS (data/word-pairs-data.js, works on file://). */
(function () {
  'use strict';
  var S = (window.SKCC = window.SKCC || {});
  var DIFFS = ['easy', 'medium', 'hard'];
  var pairs = null; // { easy:[{id,difficulty,a,b}], ... }

  function norm(s) { return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim(); }

  /** Keep only valid pairs; drop duplicate ids and duplicate/ambiguous (same unordered words) pairs. */
  function build(data) {
    var out = { easy: [], medium: [], hard: [] };
    if (!data || !Array.isArray(data.pairs)) return null;
    var ids = {}, seen = {};
    data.pairs.forEach(function (p) {
      if (!p || typeof p.id !== 'string' || typeof p.a !== 'string' || typeof p.b !== 'string') return;
      if (DIFFS.indexOf(p.difficulty) < 0 || ids[p.id]) return;
      var na = norm(p.a), nb = norm(p.b);
      if (!na || !nb || na === nb) return;
      var key = [na, nb].sort().join('|');
      if (seen[key]) return;
      ids[p.id] = true; seen[key] = true;
      out[p.difficulty].push({ id: p.id, difficulty: p.difficulty, a: p.a, b: p.b });
    });
    return out;
  }

  function ensure() {
    if (pairs) return pairs;
    if (typeof window !== 'undefined' && window.SKCC_WORDPAIRS) pairs = build(window.SKCC_WORDPAIRS);
    return pairs;
  }

  function load() {
    return new Promise(function (resolve) {
      function fallback() {
        pairs = null;
        ensure();
        resolve({ ok: !!pairs, source: pairs ? 'embedded' : 'none' });
      }
      try {
        if (typeof fetch !== 'function' || (typeof location !== 'undefined' && location.protocol === 'file:')) return fallback();
        fetch('data/word-pairs.json', { cache: 'no-cache' }).then(function (r) {
          if (!r.ok) throw new Error('http');
          return r.json();
        }).then(function (j) {
          var b = build(j);
          if (!b) throw new Error('bad');
          pairs = b;
          resolve({ ok: true, source: 'json' });
        }).catch(fallback);
      } catch (e) { fallback(); }
    });
  }

  function unusedList(difficulty) {
    var p = ensure();
    if (!p || !p[difficulty]) return [];
    var used = S.Storage.getUsedPairs()[difficulty] || [];
    return p[difficulty].filter(function (x) { return used.indexOf(x.id) < 0; });
  }

  /** Picks a random unused pair and marks it used. a/b are the raw pair words (side is randomized by Game). */
  function drawPair(difficulty) {
    if (DIFFS.indexOf(difficulty) < 0) difficulty = 'medium';
    var list = unusedList(difficulty);
    if (!list.length) return { ok: false, error: 'WORDS_EXHAUSTED', difficulty: difficulty };
    var pick = list[Math.floor(Math.random() * list.length)];
    S.Storage.addUsedPair(difficulty, pick.id);
    // random side: which of a/b ends up as the Innocent word is chosen per game
    var flip = Math.random() < 0.5;
    return { ok: true, pair: { id: pick.id, difficulty: difficulty, a: flip ? pick.b : pick.a, b: flip ? pick.a : pick.b } };
  }
  function resetUsed(difficulty) { return S.Storage.resetUsedPairs(difficulty); }
  function remaining(difficulty) { return unusedList(difficulty).length; }
  function total(difficulty) { var p = ensure(); return p && p[difficulty] ? p[difficulty].length : 0; }

  S.Words = { load: load, drawPair: drawPair, resetUsed: resetUsed, remaining: remaining, total: total, _norm: norm };
})();
