/* storage.js — W1. localStorage wrapper: prefix skcc.v1., every access in try/catch, in-memory fallback,
 * corrupted JSON -> defaults, validated settings and saved game. Safe in Node (no localStorage) and in private mode. */
(function () {
  'use strict';
  var S = (window.SKCC = window.SKCC || {});
  var PREFIX = (S.Config && S.Config.STORAGE_PREFIX) || 'skcc.v1.';
  var mem = {};          // in-memory mirror / fallback (raw JSON strings)
  var DIFFS = ['easy', 'medium', 'hard'];

  function ls() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
    } catch (e) { /* blocked */ }
    return null;
  }
  function clone(v) { try { return JSON.parse(JSON.stringify(v)); } catch (e) { return v; } }

  function get(key, def) {
    var raw = null;
    try { var s = ls(); if (s) raw = s.getItem(PREFIX + key); } catch (e) { raw = null; }
    if (raw === null || raw === undefined) raw = Object.prototype.hasOwnProperty.call(mem, key) ? mem[key] : null;
    if (raw === null) return def;
    try { return JSON.parse(raw); } catch (e) {
      remove(key); // corrupted -> drop and fall back to default
      return def;
    }
  }
  function set(key, val) {
    var raw;
    try { raw = JSON.stringify(val); } catch (e) { return false; }
    if (raw === undefined) return false;
    mem[key] = raw;
    try { var s = ls(); if (s) s.setItem(PREFIX + key, raw); return true; } catch (e) { return false; }
  }
  function remove(key) {
    delete mem[key];
    try { var s = ls(); if (s) s.removeItem(PREFIX + key); } catch (e) { /* ignore */ }
  }

  // ---- settings -------------------------------------------------------
  function num(v, lo, hi, def) {
    v = Number(v);
    if (typeof v !== 'number' || !isFinite(v)) return def;
    return Math.min(hi, Math.max(lo, v));
  }
  function sanitizeSettings(raw) {
    var d = (S.Config && S.Config.DEFAULT_SETTINGS) || {};
    var r = {};
    var k;
    for (k in d) r[k] = d[k];
    if (raw && typeof raw === 'object') for (k in raw) if (Object.prototype.hasOwnProperty.call(raw, k)) r[k] = raw[k];
    r.musicVolume = num(r.musicVolume, 0, 1, d.musicVolume);
    r.sfxVolume = num(r.sfxVolume, 0, 1, d.sfxVolume);
    r.muted = !!r.muted;
    if (DIFFS.indexOf(r.difficulty) < 0) r.difficulty = d.difficulty || 'medium';
    r.discussionTimer = Math.round(num(r.discussionTimer, 0, 600, d.discussionTimer));
    if (r.roleRevealMode !== 'immediate' && r.roleRevealMode !== 'hidden_until_end') r.roleRevealMode = d.roleRevealMode || 'hidden_until_end';
    r.randomizeSpeakingOrder = !!r.randomizeSpeakingOrder;
    return r;
  }
  function getSettings() { return sanitizeSettings(get('settings', null)); }
  function setSettings(partial) {
    var cur = getSettings();
    if (partial && typeof partial === 'object') for (var k in partial) if (Object.prototype.hasOwnProperty.call(partial, k)) cur[k] = partial[k];
    cur = sanitizeSettings(cur);
    set('settings', cur);
    return cur;
  }

  // ---- used pairs -----------------------------------------------------
  function getUsedPairs() {
    var raw = get('usedPairs', null);
    var out = { easy: [], medium: [], hard: [] };
    if (raw && typeof raw === 'object') DIFFS.forEach(function (d) {
      if (Array.isArray(raw[d])) out[d] = raw[d].filter(function (x) { return typeof x === 'string'; });
    });
    return out;
  }
  function addUsedPair(difficulty, id) {
    if (DIFFS.indexOf(difficulty) < 0 || typeof id !== 'string') return false;
    var u = getUsedPairs();
    if (u[difficulty].indexOf(id) < 0) u[difficulty].push(id);
    return set('usedPairs', u);
  }
  function resetUsedPairs(difficulty) {
    if (difficulty === undefined || difficulty === null) return set('usedPairs', { easy: [], medium: [], hard: [] });
    if (DIFFS.indexOf(difficulty) < 0) return false;
    var u = getUsedPairs();
    u[difficulty] = [];
    return set('usedPairs', u);
  }

  // ---- saved game -----------------------------------------------------
  var PHASES = ['setup', 'handoff', 'discussion', 'voting', 'elimination', 'ended'];
  var ROLES = ['innocent', 'spy', 'outcast'];
  function isStr(x) { return typeof x === 'string'; }
  function isInt(x) { return typeof x === 'number' && isFinite(x) && Math.floor(x) === x; }

  /** Structural validation of a saved game state. Returns true/false. */
  function validateGame(g) {
    try {
      if (!g || typeof g !== 'object' || g.version !== 1) return false;
      if (PHASES.indexOf(g.phase) < 0 || !isInt(g.round) || g.round < 1) return false;
      var mn = (S.Config && S.Config.MIN_PLAYERS) || 3, mx = (S.Config && S.Config.MAX_PLAYERS) || 10;
      if (!Array.isArray(g.players) || g.players.length < mn || g.players.length > mx) return false;
      var ids = {};
      for (var i = 0; i < g.players.length; i++) {
        var p = g.players[i];
        if (!p || !isStr(p.id) || !isStr(p.name) || ids[p.id]) return false;
        ids[p.id] = true;
        if (p.seat !== i || ROLES.indexOf(p.role) < 0 || typeof p.alive !== 'boolean') return false;
        if (p.word !== null && !isStr(p.word)) return false;
        if (p.role === 'outcast' ? p.word !== null : !isStr(p.word)) return false;
        if (p.eliminatedRound !== null && !isInt(p.eliminatedRound)) return false;
      }
      if (!g.pair || !isStr(g.pair.id) || !isStr(g.pair.innocentWord) || !isStr(g.pair.spyWord) || DIFFS.indexOf(g.pair.difficulty) < 0) return false;
      if (!g.settings || typeof g.settings !== 'object') return false;
      if (!isInt(g.handoffIndex) || g.handoffIndex < 0 || g.handoffIndex > g.players.length) return false;
      var v = g.vote;
      if (!v || !Array.isArray(v.queue) || !Array.isArray(v.done) || !v.ballots || typeof v.ballots !== 'object' || !isInt(v.runoff) || v.runoff < 0) return false;
      if (v.candidates !== null && !Array.isArray(v.candidates)) return false;
      var okIds = function (arr) { return arr.every(function (x) { return ids[x] === true; }); };
      if (!okIds(v.queue) || !okIds(v.done) || (v.candidates && !okIds(v.candidates))) return false;
      for (var b in v.ballots) if (ids[b] !== true || ids[v.ballots[b]] !== true) return false;
      if (g.lastElimination !== null && g.lastElimination !== undefined) {
        var le = g.lastElimination;
        if (typeof le !== 'object' || !(le.playerId === null || ids[le.playerId] === true) || !isInt(le.round)) return false;
      }
      if (g.phase === 'ended') {
        if (ROLES.indexOf(g.winner) < 0) return false;
      } else if (g.winner !== null && g.winner !== undefined) return false;
      if (!Array.isArray(g.history)) return false;
      return true;
    } catch (e) { return false; }
  }

  function saveGame(state) {
    if (!state) return false;
    return set('game', state);
  }
  function loadGame() {
    var g = get('game', null);
    if (g === null) return null;
    if (!validateGame(g)) { remove('game'); return null; }
    return g;
  }
  function clearGame() { remove('game'); }

  // ---- history --------------------------------------------------------
  function getHistory() {
    var h = get('history', []);
    return Array.isArray(h) ? h : [];
  }
  function addHistory(entry) {
    var h = getHistory();
    h.push(clone(entry));
    if (h.length > 100) h = h.slice(h.length - 100);
    return set('history', h);
  }

  function resetAll() {
    var keys = ['settings', 'usedPairs', 'game', 'history'];
    Object.keys(mem).forEach(function (k) { if (keys.indexOf(k) < 0) keys.push(k); });
    try {
      var s = ls();
      if (s) {
        var del = [];
        for (var i = 0; i < s.length; i++) { var k = s.key(i); if (k && k.indexOf(PREFIX) === 0) del.push(k); }
        del.forEach(function (k) { try { s.removeItem(k); } catch (e) { /* ignore */ } });
      }
    } catch (e) { /* ignore */ }
    keys.forEach(function (k) { delete mem[k]; });
    mem = {};
  }

  S.Storage = {
    get: get, set: set, remove: remove,
    getSettings: getSettings, setSettings: setSettings,
    getUsedPairs: getUsedPairs, addUsedPair: addUsedPair, resetUsedPairs: resetUsedPairs,
    saveGame: saveGame, loadGame: loadGame, clearGame: clearGame,
    getHistory: getHistory, addHistory: addHistory, resetAll: resetAll,
    validateGame: validateGame
  };
})();
