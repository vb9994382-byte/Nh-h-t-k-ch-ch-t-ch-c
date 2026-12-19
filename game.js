/* game.js — W1. Game state machine + privacy-guarded public API (see CONTRACTS.md section 6).
 * Conventions: `index` in getHandoffPlayer/getCurrentVoter is 0-BASED (UI shows index+1 of total).
 * The internal state is never exposed; ballots are never exposed by any getter. */
(function () {
  'use strict';
  var S = (window.SKCC = window.SKCC || {});
  var state = null;
  var lastSetup = null; // {counts, names} for rematch

  function cfg() { return S.Config; }
  function rc() { return S.Config.RULE_CONFIG; }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function persist() { try { S.Storage.saveGame(state); } catch (e) { /* ignore */ } }
  function fail(error, extra) { var r = { ok: false, error: error }; if (extra) for (var k in extra) r[k] = extra[k]; return r; }

  // ---- validation ------------------------------------------------------
  function validateCounts(counts) {
    var errors = [];
    var c = counts || {};
    var keys = ['innocent', 'spy', 'outcast'];
    var total = 0, bad = false;
    keys.forEach(function (k) {
      var v = c[k];
      if (typeof v !== 'number' || !isFinite(v) || Math.floor(v) !== v) { bad = true; if (!errors.some(function (e) { return e.code === 'NOT_INTEGER'; })) errors.push({ code: 'NOT_INTEGER', message: 'Số lượng mỗi phe phải là số nguyên.' }); }
      else { total += v; }
    });
    if (keys.some(function (k) { return typeof c[k] === 'number' && c[k] < 0; })) errors.push({ code: 'NEGATIVE', message: 'Số lượng mỗi phe không được âm.' });
    if (!bad) {
      if (total < cfg().MIN_PLAYERS) errors.push({ code: 'TOO_FEW', message: 'Cần ít nhất ' + cfg().MIN_PLAYERS + ' người chơi.' });
      if (total > cfg().MAX_PLAYERS) errors.push({ code: 'TOO_MANY', message: 'Tối đa ' + cfg().MAX_PLAYERS + ' người chơi.' });
    }
    if (c.spy === 0) errors.push({ code: 'NO_SPY', message: 'Cần ít nhất một Gián điệp.' });
    if (c.innocent === 0) errors.push({ code: 'NO_INNOCENT', message: 'Cần ít nhất một Người vô tội.' });
    if (errors.length === 0) {
      // A distribution that already satisfies a win condition would end the game before it starts.
      var fake = [];
      keys.forEach(function (k) { for (var i = 0; i < c[k]; i++) fake.push({ role: k, alive: true }); });
      if (S.Rules && S.Rules.evaluateWin(fake).ended) {
        errors.push({ code: 'ALREADY_WON', message: 'Cách chia này làm ván kết thúc ngay từ đầu. Hãy thêm Chính diện hoặc bớt phe khác.' });
      }
    }
    return { ok: errors.length === 0, total: total, errors: errors };
  }

  function cleanName(s) { return String(s === null || s === undefined ? '' : s).normalize('NFC').replace(/\s+/g, ' ').trim(); }
  function nameKey(s) { return S.Words._norm ? S.Words._norm(s).replace(/\s+/g, ' ') : s.toLowerCase(); }

  function validateNames(names) {
    var errors = [];
    if (!Array.isArray(names)) return { ok: false, errors: [{ index: -1, code: 'EMPTY', message: 'Chưa có tên người chơi.' }] };
    var clean = names.map(cleanName);
    var groups = {};
    clean.forEach(function (n, i) {
      if (!n) { errors.push({ index: i, code: 'EMPTY', message: 'Tên không được để trống.' }); return; }
      if (Array.from(n).length > cfg().NAME_MAX_LENGTH) errors.push({ index: i, code: 'TOO_LONG', message: 'Tên tối đa ' + cfg().NAME_MAX_LENGTH + ' ký tự.' });
      var k = nameKey(n);
      (groups[k] = groups[k] || []).push(i);
    });
    Object.keys(groups).forEach(function (k) {
      if (groups[k].length > 1) groups[k].forEach(function (i) { errors.push({ index: i, code: 'DUPLICATE', message: 'Tên bị trùng, hãy đặt tên khác.' }); });
    });
    errors.sort(function (a, b) { return a.index - b.index; });
    return { ok: errors.length === 0, errors: errors };
  }

  function defaultCounts(total) {
    total = Math.min(cfg().MAX_PLAYERS, Math.max(cfg().MIN_PLAYERS, Math.round(Number(total) || cfg().MIN_PLAYERS)));
    var d = cfg().DEFAULT_DISTRIBUTION[total];
    return { innocent: d[0], spy: d[1], outcast: d[2] };
  }

  // ---- setup -----------------------------------------------------------
  function speakingOrder(alive, settings) {
    var ids = alive.map(function (p) { return p.id; });
    return settings.randomizeSpeakingOrder ? S.Roles.shuffle(ids) : ids;
  }
  function emptyVote() { return { queue: [], done: [], ballots: {}, candidates: null, runoff: 0 }; }

  var pendingStartRound = 1;
  function setStartRound(n) { n = Math.floor(Number(n)); pendingStartRound = (isFinite(n) && n >= 1 && n <= 99) ? n : 1; }

  function start(counts, names) {
    var vc = validateCounts(counts);
    var cleaned = Array.isArray(names) ? names.map(cleanName) : [];
    var vn = validateNames(names);
    var details = vc.errors.concat(vn.errors);
    if (vc.ok && cleaned.length !== vc.total) details.push({ code: 'COUNT_MISMATCH', message: 'Số tên phải bằng số người chơi.' });
    if (details.length) return { ok: false, error: 'INVALID', details: details };
    var settings = S.Storage.getSettings();
    var drawn = S.Words.drawPair(settings.difficulty);
    if (!drawn.ok) return { ok: false, error: 'WORDS_EXHAUSTED', details: { difficulty: drawn.difficulty } };
    var pair = { id: drawn.pair.id, difficulty: drawn.pair.difficulty, innocentWord: drawn.pair.a, spyWord: drawn.pair.b };
    S.Storage.addUsedPair(pair.difficulty, pair.id);
    var cc = { innocent: counts.innocent, spy: counts.spy, outcast: counts.outcast };
    state = {
      version: 1, phase: 'handoff', round: pendingStartRound,
      players: S.Roles.assign(cc, cleaned, pair), pair: pair, settings: settings, handoffIndex: 0,
      vote: emptyVote(), lastElimination: null, lastResolution: null,
      winner: null, winReason: null, history: [], speakingOrder: [], setup: { counts: cc, names: cleaned }
    };
    lastSetup = { counts: cc, names: cleaned.slice() };
    pendingStartRound = 1;
    persist();
    return { ok: true };
  }
  function newGame(opts) { opts = opts || {}; return start(opts.counts, opts.names); }
  function rematch() {
    var s = lastSetup || (state && state.setup);
    if (!s) return { ok: false, error: 'INVALID', details: [{ code: 'NO_PREVIOUS_GAME', message: 'Chưa có ván trước.' }] };
    return start(s.counts, s.names);
  }
  function abandon() { state = null; S.Storage.clearGame(); }

  // ---- saved game (Continue) -------------------------------------------
  var PHASE_SCREEN = { handoff: 'handoff', discussion: 'discussion', voting: 'vote', elimination: 'elimination' };
  /** Public summary of the saved game (no roles/words). null when nothing resumable. */
  function getSavedGameInfo() {
    var g = null;
    try { g = S.Storage.loadGame(); } catch (e) { g = null; }
    if (!g || !PHASE_SCREEN[g.phase]) return null;
    var alive = g.players.filter(function (p) { return p.alive; }).length;
    return { round: g.round, phase: g.phase, players: g.players.length, alive: alive, difficulty: g.pair && g.pair.difficulty };
  }
  /** Restores the saved game into memory. Returns {ok, screen} where screen is the screen id to open. */
  function resume() {
    var g = null;
    try { g = S.Storage.loadGame(); } catch (e) { g = null; }
    if (!g || !PHASE_SCREEN[g.phase]) return { ok: false, error: 'NO_SAVE' };
    state = g;
    lastSetup = g.setup ? clone(g.setup) : null;
    // Safety: a reload right after the last ballot would leave a finished queue; restart that ballot round.
    if (state.phase === 'voting' && currentVoterId() === null) newBallotRound(state.vote.candidates || null);
    persist();
    return { ok: true, screen: PHASE_SCREEN[state.phase], phase: state.phase, round: state.round };
  }

  // ---- handoff ---------------------------------------------------------
  function handoffEntry() {
    if (!state || state.phase !== 'handoff' || state.handoffIndex >= state.players.length) return null;
    var p = state.players[state.handoffIndex];
    return { id: p.id, name: p.name, index: state.handoffIndex, total: state.players.length };
  }
  function getHandoffPlayer() { return handoffEntry(); }
  function getPrivateInfo(playerId) {
    var cur = handoffEntry();
    if (!cur || cur.id !== playerId) return null;
    var p = state.players[state.handoffIndex];
    return { hasWord: p.word !== null, word: p.word };
  }
  /** Pass the id of the player who just pressed OK; a stale/duplicate call (id != current) does NOT skip anyone. */
  function advanceHandoff(playerId) {
    var cur = handoffEntry();
    if (!cur) return null;
    if (playerId !== undefined && playerId !== null && playerId !== cur.id) return cur;
    state.handoffIndex++;
    persist();
    return handoffEntry();
  }
  function startRound() {
    if (!state) return { ok: false, error: 'NO_GAME' };
    if (state.phase === 'discussion') return { ok: true };
    if (state.phase !== 'handoff' || state.handoffIndex < state.players.length) return fail('WRONG_PHASE');
    state.phase = 'discussion';
    if (!(state.round >= 1)) state.round = 1; // keeps a chosen starting round
    state.speakingOrder = speakingOrder(alivePlayers(), state.settings);
    persist();
    return { ok: true };
  }

  // ---- public info -----------------------------------------------------
  function alivePlayers() { return state ? state.players.filter(function (p) { return p.alive; }) : []; }
  function pub(p) { return { id: p.id, name: p.name, seat: p.seat }; }
  function getPublicPlayers() {
    return state ? state.players.map(function (p) { return { id: p.id, name: p.name, seat: p.seat, alive: p.alive }; }) : [];
  }
  function getRoundInfo() {
    if (!state) return null;
    return {
      round: state.round, phase: state.phase,
      alive: alivePlayers().map(pub),
      speakingOrder: state.speakingOrder.slice(),
      settings: { discussionTimer: state.settings.discussionTimer, randomizeSpeakingOrder: state.settings.randomizeSpeakingOrder }
    };
  }
  function getEliminatedFraction() {
    if (!state) return 0;
    var dead = state.players.filter(function (p) { return !p.alive; }).length;
    return dead / state.players.length;
  }
  function getPhase() { return state ? state.phase : null; }
  function hasSavedGame() { try { return S.Storage.loadGame() !== null; } catch (e) { return false; } }

  // ---- voting ----------------------------------------------------------
  function newBallotRound(candidates) {
    state.vote.queue = alivePlayers().map(function (p) { return p.id; });
    state.vote.done = [];
    state.vote.ballots = {};
    state.vote.candidates = candidates;
  }
  function beginVoting() {
    if (!state || state.phase !== 'discussion') {
      if (state && state.phase === 'voting') return { queue: state.vote.queue.slice() };
      return { queue: [] };
    }
    state.phase = 'voting';
    state.vote.runoff = 0;
    state.lastResolution = null;
    newBallotRound(null);
    persist();
    return { queue: state.vote.queue.slice() };
  }
  function currentVoterId() {
    if (!state || state.phase !== 'voting') return null;
    for (var i = 0; i < state.vote.queue.length; i++) if (state.vote.done.indexOf(state.vote.queue[i]) < 0) return state.vote.queue[i];
    return null;
  }
  function byId(id) { return state ? state.players.filter(function (p) { return p.id === id; })[0] || null : null; }
  function getCurrentVoter() {
    var id = currentVoterId();
    if (!id) return null;
    return { id: id, name: byId(id).name, index: state.vote.done.length, total: state.vote.queue.length };
  }
  function candidateIds() {
    return state.vote.candidates ? state.vote.candidates.slice() : alivePlayers().map(function (p) { return p.id; });
  }
  function getVoteTargets(voterId) {
    if (!state || state.phase !== 'voting') return [];
    var v = byId(voterId);
    if (!v || !v.alive) return [];
    return candidateIds().filter(function (id) { return rc().allowSelfVote || id !== voterId; }).map(function (id) { return pub(byId(id)); });
  }
  function castVote(voterId, targetId) {
    if (!state || state.phase !== 'voting') return fail('WRONG_PHASE');
    var v = byId(voterId);
    if (!v) return fail('UNKNOWN_VOTER');
    if (!v.alive) return fail('ELIMINATED');
    if (state.vote.done.indexOf(voterId) >= 0 || Object.prototype.hasOwnProperty.call(state.vote.ballots, voterId)) return fail('ALREADY_VOTED');
    if (currentVoterId() !== voterId) return fail('NOT_CURRENT_VOTER');
    var ok = getVoteTargets(voterId).some(function (t) { return t.id === targetId; });
    if (!ok) return fail('INVALID_TARGET');
    state.vote.ballots[voterId] = targetId;
    state.vote.done.push(voterId);
    persist();
    return { ok: true, done: state.vote.done.length >= state.vote.queue.length };
  }

  function finishElimination(playerId) {
    var p = byId(playerId);
    p.alive = false;
    p.eliminatedRound = state.round;
    state.lastElimination = { playerId: playerId, round: state.round };
    var w = S.Rules.evaluateWin(state.players);
    if (w.ended) {
      state.phase = 'ended'; state.winner = w.winner; state.winReason = w.reason;
      try {
        S.Storage.addHistory({ endedAt: Date.now(), winner: w.winner, rounds: state.round, players: state.players.length, difficulty: state.pair.difficulty, pairId: state.pair.id });
      } catch (e) { /* ignore */ }
      S.Storage.clearGame();
      return;
    }
    state.phase = 'elimination';
  }

  function resolveVotes() {
    if (!state) return { status: 'error', ok: false, error: 'NO_GAME' };
    if ((state.phase === 'elimination' || state.phase === 'ended') && state.lastResolution) return clone(state.lastResolution);
    if (state.phase !== 'voting') return { status: 'error', ok: false, error: 'WRONG_PHASE' };
    if (state.vote.done.length < state.vote.queue.length) return { status: 'error', ok: false, error: 'NOT_DONE' };
    var cands = candidateIds();
    var t = S.Voting.tally(state.vote.ballots, cands);
    var res;
    if (t.top.length === 1) {
      finishElimination(t.top[0]);
      res = { status: 'eliminated', playerId: t.top[0], tally: t.counts };
    } else {
      var tie = rc().tie || {};
      if (tie.runoffEnabled !== false && state.vote.runoff < (tie.maxRunoffs === undefined ? 2 : tie.maxRunoffs)) {
        state.vote.runoff++;
        newBallotRound(t.top);
        persist();
        return { status: 'tie', tiedIds: t.top.slice(), runoff: state.vote.runoff, tally: t.counts };
      }
      // tie persisted after max runoffs: never an arbitrary elimination
      state.lastElimination = { playerId: null, round: state.round };
      state.phase = 'elimination';
      res = { status: 'no_elimination', tally: t.counts };
    }
    state.lastResolution = clone(res);
    if (state.phase !== 'ended') persist();
    return res;
  }

  // ---- elimination / ending -------------------------------------------
  function getEliminationInfo() {
    if (!state || !state.lastElimination || (state.phase !== 'elimination' && state.phase !== 'ended')) return null;
    var le = state.lastElimination;
    if (le.playerId === null) return { id: null, name: null, round: le.round, role: null, noElimination: true };
    var p = byId(le.playerId);
    var reveal = state.settings.roleRevealMode === 'immediate' || state.phase === 'ended';
    return { id: p.id, name: p.name, round: le.round, role: reveal ? p.role : null, noElimination: false };
  }
  function proceedAfterElimination() {
    if (!state) return fail('NO_GAME');
    if (state.phase === 'ended') return { next: 'ending' };
    if (state.phase === 'discussion') return { next: 'discussion' };
    if (state.phase !== 'elimination') return fail('WRONG_PHASE');
    state.round++;
    state.phase = 'discussion';
    state.vote = emptyVote();
    state.lastResolution = null;
    state.speakingOrder = speakingOrder(alivePlayers(), state.settings);
    persist();
    return { next: 'discussion' };
  }
  function getEndingData() {
    if (!state || state.phase !== 'ended') return null;
    return {
      winner: state.winner, reason: state.winReason, round: state.round,
      players: state.players.map(function (p) { return { id: p.id, name: p.name, seat: p.seat, role: p.role, alive: p.alive }; })
    };
  }

  S.Game = {
    defaultCounts: defaultCounts, validateCounts: validateCounts, validateNames: validateNames,
    newGame: newGame, rematch: rematch, abandon: abandon,
    getHandoffPlayer: getHandoffPlayer, getPrivateInfo: getPrivateInfo, advanceHandoff: advanceHandoff, startRound: startRound,
    getPublicPlayers: getPublicPlayers, getRoundInfo: getRoundInfo, getEliminatedFraction: getEliminatedFraction,
    beginVoting: beginVoting, getCurrentVoter: getCurrentVoter, getVoteTargets: getVoteTargets, castVote: castVote, resolveVotes: resolveVotes,
    getEliminationInfo: getEliminationInfo, proceedAfterElimination: proceedAfterElimination, getEndingData: getEndingData,
    getPhase: getPhase, hasSavedGame: hasSavedGame,
    getSavedGameInfo: getSavedGameInfo, resume: resume, setStartRound: setStartRound,
    // Test-only: returns a deep copy of internal state, and only when globalThis.__SKCC_TEST__ === true.
    __testState: function () { return (typeof globalThis !== 'undefined' && globalThis.__SKCC_TEST__ === true && state) ? clone(state) : null; }
  };
})();
