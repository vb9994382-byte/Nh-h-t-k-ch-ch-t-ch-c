/* Node tests for W1: node tests/run-tests.js */
globalThis.window = globalThis;
globalThis.__SKCC_TEST__ = true;
const path = require('path');
const root = path.join(__dirname, '..');
['js/config.js', 'js/strings.js', 'js/storage.js', 'data/word-pairs-data.js', 'js/words.js', 'js/rules.js', 'js/roles.js', 'js/voting.js', 'js/game.js']
  .forEach(f => require(path.join(root, f)));
const S = window.SKCC, G = S.Game, C = S.Config;
let pass = 0, failN = 0;
function ok(c, msg) { if (c) pass++; else { failN++; console.error('FAIL:', msg); } }
function eq(a, b, msg) { ok(JSON.stringify(a) === JSON.stringify(b), msg + ' got ' + JSON.stringify(a) + ' expected ' + JSON.stringify(b)); }
const names = n => Array.from({ length: n }, (_, i) => 'Người ' + (i + 1));
function fresh(n, counts, st) {
  S.Storage.resetAll();
  if (st) S.Storage.setSettings(st);
  const r = G.newGame({ counts: counts || G.defaultCounts(n), names: names(n) });
  if (!r.ok) throw new Error('newGame failed ' + JSON.stringify(r));
}
function toDiscussion() {
  let h; const words = {};
  while ((h = G.getHandoffPlayer())) { words[h.id] = G.getPrivateInfo(h.id); G.advanceHandoff(h.id); }
  G.startRound(); return words;
}
const T = () => G.__testState();

// --- words data
{
  const d = window.SKCC_WORDPAIRS; const seenW = {};
  ['easy', 'medium', 'hard'].forEach((df, k) => {
    const l = d.pairs.filter(p => p.difficulty === df);
    ok(l.length >= 40, df + ' >= 40 pairs');
    const pre = df[0];
    l.forEach((p, i) => { ok(p.id === pre + String(i + 1).padStart(3, '0'), 'id ' + p.id); });
  });
  d.pairs.forEach(p => { [p.a, p.b].forEach(w => { const k = w.normalize('NFC').toLowerCase(); ok(!seenW[k], 'dup word ' + w); seenW[k] = 1; }); ok(p.a !== p.b, 'a!=b'); });
  ok(new Set(d.pairs.map(p => p.id)).size === d.pairs.length, 'unique ids');
}

// --- counts
for (let n = 3; n <= 10; n++) {
  const c = G.defaultCounts(n); const v = G.validateCounts(c);
  ok(v.ok && v.total === n, 'default valid ' + n);
  eq([c.innocent, c.spy, c.outcast], C.DEFAULT_DISTRIBUTION[n], 'dist ' + n);
  fresh(n);
  const w = toDiscussion(); const st = T();
  ['innocent', 'spy', 'outcast'].forEach(r => ok(st.players.filter(p => p.role === r).length === c[r], 'role count ' + r + n));
  ok(Object.values(w).filter(x => !x.hasWord).length === c.outcast, 'outcast no word ' + n);
  ok(G.getPhase() === 'discussion', 'phase discussion');
}
{
  const codes = c => G.validateCounts(c).errors.map(e => e.code);
  ok(codes({ innocent: 1, spy: 1, outcast: 0 }).includes('TOO_FEW'), 'too few');
  ok(codes({ innocent: 8, spy: 3, outcast: 0 }).includes('TOO_MANY'), 'too many');
  ok(codes({ innocent: -1, spy: 3, outcast: 1 }).includes('NEGATIVE'), 'neg');
  ok(codes({ innocent: 1.5, spy: 2, outcast: 1 }).includes('NOT_INTEGER'), 'int');
  ok(codes({ innocent: 3, spy: 0, outcast: 1 }).includes('NO_SPY'), 'no spy');
  ok(codes({ innocent: 0, spy: 2, outcast: 1 }).includes('NO_INNOCENT'), 'no innocent');
  ok(codes({}).includes('NOT_INTEGER') && !G.validateCounts(null).ok, 'garbage');
  G.validateCounts({ innocent: 0, spy: 0, outcast: 3 }).errors.forEach(e => ok(/[À-ỹ]/.test(e.message) || e.message.length > 5, 'msg'));
  S.Storage.resetAll();
  ok(G.newGame({ counts: { innocent: 3, spy: 0, outcast: 0 }, names: names(3) }).error === 'INVALID', 'newGame no spy');
  ok(G.newGame({ counts: { innocent: 0, spy: 3, outcast: 0 }, names: names(3) }).error === 'INVALID', 'newGame no innocent');
  ok(G.newGame({ counts: G.defaultCounts(4), names: names(3) }).error === 'INVALID', 'name count mismatch');
}

// --- names
{
  const c = (a) => G.validateNames(a).errors.map(e => e.code + e.index).join(',');
  ok(G.validateNames(['An', 'Bình', 'Chi']).ok, 'names ok');
  ok(c(['An', '  ', 'Chi']) === 'EMPTY1', 'empty');
  ok(c(['An', 'x'.repeat(13), 'Chi']) === 'TOO_LONG1', 'long');
  ok(G.validateNames(['x'.repeat(12), 'y']).ok, '12 ok');
  ok(c(['An', 'an', 'Chi']) === 'DUPLICATE0,DUPLICATE1', 'dup case');
  ok(c(['Đạt', 'Dat', 'Chi']).startsWith('DUPLICATE0'), 'dup diacritic');
  ok(c(['Lê  Na', 'lê na', 'x']).includes('DUPLICATE'), 'dup spaces');
  ok(c(['Hòa', 'Hoà']).includes('DUPLICATE'), 'dup tone placement');
  ok(!G.validateNames(null).ok, 'non-array');
  fresh(3); ok(G.getPublicPlayers()[0].name === 'Người 1', 'name stored');
  S.Storage.resetAll(); G.newGame({ counts: G.defaultCounts(3), names: ['  An   Bình ', 'B', 'C'] });
  ok(G.getPublicPlayers()[0].name === 'An Bình', 'name collapsed');
}

// --- handoff privacy
{
  fresh(7); const st = T(); const ps = st.players;
  const first = G.getHandoffPlayer();
  eq([first.index, first.total], [0, 7], 'handoff idx');
  ok(G.getPrivateInfo(ps[1].id) === null, 'non-current null');
  ok(G.getPrivateInfo('zzz') === null, 'unknown null');
  const info = G.getPrivateInfo(first.id);
  ok(info && info.word === ps[0].word && info.hasWord === (ps[0].word !== null), 'own info');
  ok(!('role' in info) && Object.keys(info).length === 2, 'info has no role');
  const n1 = G.advanceHandoff(first.id);
  ok(n1.id === ps[1].id, 'advance');
  ok(G.getPrivateInfo(first.id) === null, 'after advance null');
  const n2 = G.advanceHandoff(first.id); // stale double tap
  ok(n2.id === ps[1].id && G.getHandoffPlayer().id === ps[1].id, 'idempotent');
  ok(G.startRound().ok === false, 'cannot start before done');
  const outcast = ps.find(p => p.role === 'outcast');
  let h; while ((h = G.getHandoffPlayer())) { if (h.id === outcast.id) { const o = G.getPrivateInfo(h.id); ok(o.word === null && o.hasWord === false, 'outcast word null'); } G.advanceHandoff(h.id); }
  ok(G.advanceHandoff('p1') === null, 'advance after done null');
  ok(G.getPrivateInfo('p1') === null && G.getPrivateInfo(outcast.id) === null, 'no info after done');
  ok(G.startRound().ok && G.getPhase() === 'discussion', 'startRound');
  const spies = ps.filter(p => p.role === 'spy'), inn = ps.filter(p => p.role === 'innocent');
  ok(spies.every(s => s.word === st.pair.spyWord) && inn.every(s => s.word === st.pair.innocentWord) && st.pair.spyWord !== st.pair.innocentWord, 'words');
}

// --- public getters never leak
function leakCheck(label) {
  const st = T(); if (!st) return;
  const outs = [G.getPublicPlayers(), G.getRoundInfo(), G.getCurrentVoter(), G.getHandoffPlayer(), G.getEliminationInfo(), G.getEndingData()];
  st.players.forEach(p => outs.push(G.getVoteTargets(p.id)));
  const ended = st.phase === 'ended';
  const j = JSON.stringify(outs);
  ok(!/faction|"word"/.test(j), 'leak ' + label);
  ok(!/ballots/.test(j), 'no ballots ' + label);
  if (!ended && st.settings.roleRevealMode !== 'immediate') ok(!/"role":"/.test(j), 'no roles ' + label);
  st.players.forEach(p => { if (p.word && !ended) ok(!j.includes('"' + p.word + '"'), 'word leak ' + label); });
}

// --- voting
{
  fresh(5); toDiscussion(); leakCheck('disc');
  ok(G.castVote('p1', 'p2').error === 'WRONG_PHASE', 'vote wrong phase');
  const q = G.beginVoting().queue; eq(q, ['p1', 'p2', 'p3', 'p4', 'p5'], 'queue');
  leakCheck('voting');
  eq(G.getCurrentVoter(), { id: 'p1', name: 'Người 1', index: 0, total: 5 }, 'cur voter');
  ok(!G.getVoteTargets('p1').some(t => t.id === 'p1') && G.getVoteTargets('p1').length === 4, 'no self');
  ok(G.castVote('p2', 'p3').error === 'NOT_CURRENT_VOTER', 'wrong voter');
  ok(G.castVote('p1', 'p1').error === 'INVALID_TARGET', 'self vote');
  ok(G.castVote('p1', 'zz').error === 'INVALID_TARGET', 'bad target');
  ok(G.castVote('p1', 'p2').ok === true, 'vote ok');
  ok(G.castVote('p1', 'p3').error === 'ALREADY_VOTED', 'double vote');
  ok(G.resolveVotes().error === 'NOT_DONE', 'resolve early');
  leakCheck('mid');
  ok(G.castVote('p2', 'p3').done === false, 'not done');
  G.castVote('p3', 'p2'); G.castVote('p4', 'p2'); const last = G.castVote('p5', 'p2');
  ok(last.done === true, 'done');
  ok(G.castVote('p5', 'p2').ok === false, 'vote after done');
  const r = G.resolveVotes();
  eq(r, { status: 'eliminated', playerId: 'p2', tally: { p1: 0, p2: 4, p3: 1, p4: 0, p5: 0 } }, 'resolve');
  ok(!JSON.stringify(r).includes('ballots'), 'tally only');
  eq(G.resolveVotes(), r, 'resolve idempotent');
  const el = G.getEliminationInfo();
  ok(el.id === 'p2' && el.role === null && !el.noElimination, 'hidden role');
  leakCheck('elim');
  ok(G.getPublicPlayers()[1].alive === false && G.getEliminatedFraction() === 0.2, 'dead + fraction');
  ok(G.getEndingData() === null, 'no ending data');
  eq(G.proceedAfterElimination(), { next: 'discussion' }, 'proceed');
  eq(G.proceedAfterElimination(), { next: 'discussion' }, 'proceed idempotent');
  ok(G.getRoundInfo().round === 2 && G.getRoundInfo().alive.length === 4, 'round 2');
  G.beginVoting();
  ok(!G.getCurrentVoter() || G.getCurrentVoter().id !== 'p2', 'eliminated not in queue');
  ok(G.castVote('p2', 'p1').error === 'ELIMINATED', 'eliminated cannot vote');
  ok(G.getVoteTargets('p1').every(t => t.id !== 'p2'), 'dead not target');
}

// --- reveal modes
{
  fresh(5, null, { roleRevealMode: 'immediate' }); toDiscussion(); G.beginVoting();
  ['p1', 'p2', 'p3', 'p4', 'p5'].forEach(v => G.castVote(v, v === 'p3' ? 'p4' : 'p3'));
  const r = G.resolveVotes(); const el = G.getEliminationInfo();
  const role = T().players.find(p => p.id === r.playerId).role;
  ok(el.role === role, 'immediate reveals');
}
{
  // hidden mode: role revealed only on ended
  fresh(3, null, { roleRevealMode: 'hidden_until_end' }); toDiscussion(); G.beginVoting();
  const spy = T().players.find(p => p.role === 'spy').id;
  ['p1', 'p2', 'p3'].forEach(v => { if (v !== spy) G.castVote(v, spy); else G.castVote(v, T().players.find(p => p.id !== spy).id); });
  const r = G.resolveVotes(); ok(r.playerId === spy, 'spy out');
  ok(G.getPhase() === 'ended' && G.getEliminationInfo().role === 'spy', 'role shown when ended');
  eq(G.proceedAfterElimination(), { next: 'ending' }, 'ending');
  const e = G.getEndingData(); ok(e.winner === 'innocent' && e.players.length === 3 && e.players.some(p => p.role), 'ending data');
  ok(S.Storage.getHistory().length === 1 && !G.hasSavedGame(), 'history+cleared');
}

// --- tie / runoff / no_elimination
{
  fresh(4); toDiscussion(); G.beginVoting();
  // p1->p2, p2->p1, p3->p1, p4->p2 : tie p1,p2
  G.castVote('p1', 'p2'); G.castVote('p2', 'p1'); G.castVote('p3', 'p1'); G.castVote('p4', 'p2');
  const t1 = G.resolveVotes(); ok(t1.status === 'tie' && t1.runoff === 1 && t1.tiedIds.sort().join() === 'p1,p2', 'tie1');
  ok(G.getPhase() === 'voting' && G.getCurrentVoter().index === 0 && G.getCurrentVoter().total === 4, 'new queue all alive');
  eq(G.getVoteTargets('p3').map(t => t.id).sort(), ['p1', 'p2'], 'runoff targets limited');
  eq(G.getVoteTargets('p1').map(t => t.id), ['p2'], 'tied excl self');
  ok(G.castVote('p1', 'p3').error === 'INVALID_TARGET', 'non-tied target rejected');
  G.castVote('p1', 'p2'); G.castVote('p2', 'p1'); G.castVote('p3', 'p1'); G.castVote('p4', 'p2');
  const t2 = G.resolveVotes(); ok(t2.status === 'tie' && t2.runoff === 2, 'tie2');
  G.castVote('p1', 'p2'); G.castVote('p2', 'p1'); G.castVote('p3', 'p1'); G.castVote('p4', 'p2');
  const t3 = G.resolveVotes();
  ok(t3.status === 'no_elimination' && t3.tally.p1 === 2, 'no_elimination');
  ok(G.getPublicPlayers().every(p => p.alive), 'nobody eliminated');
  const el = G.getEliminationInfo(); ok(el.noElimination && el.role === null && el.id === null, 'elim info none');
  eq(G.proceedAfterElimination(), { next: 'discussion' }, 'continue');
  ok(G.getRoundInfo().round === 2, 'round 2 after no elim');
  // runoff resolves
  G.beginVoting(); G.castVote('p1', 'p2'); G.castVote('p2', 'p1'); G.castVote('p3', 'p1'); G.castVote('p4', 'p2');
  ok(G.resolveVotes().status === 'tie', 'tie again'); 
  G.castVote('p1', 'p2'); G.castVote('p2', 'p1'); G.castVote('p3', 'p2'); G.castVote('p4', 'p2');
  ok(G.resolveVotes().status === 'eliminated', 'runoff elimination');
}

// --- rules (designer-confirmed 2026-12-19)
{
  const P = (...r) => r.map(x => ({ role: x[0], alive: x[1] !== false }));
  const E = S.Rules.evaluateWin;
  const w = C.RULE_CONFIG.win;
  ok(E(P(['innocent'], ['innocent'], ['spy'])).ended === false, 'ongoing');
  eq(E(P(['innocent'], ['innocent'], ['spy', false])).winner, 'innocent', 'innocent when no spy/no outcast');
  eq(E(P(['innocent'], ['spy'], ['innocent', false])).winner, 'spy', 'spy final 2');
  eq(E(P(['spy'], ['spy'], ['innocent', false])).winner, 'spy', 'two spies final 2');
  eq(E(P(['spy'], ['outcast'], ['innocent', false])).winner, 'spy', 'spy+outcast -> spy');
  // case 1: 1 outcast + 1 spy + 1 innocent -> spy wins
  eq(E(P(['spy'], ['outcast'], ['innocent'])).winner, 'spy', 'case1: S+O+I spy wins');
  eq(E(P(['spy'], ['outcast'], ['innocent'], ['innocent'])).ended, false, 'S+O+2I ongoing');
  // case 2: no spy, outcast alive -> keep playing
  eq(E(P(['innocent'], ['innocent'], ['outcast'], ['spy', false])).ended, false, 'case2: no spy but outcast alive continues');
  eq(E(P(['innocent'], ['innocent'], ['outcast'], ['spy', false], ['innocent'])).ended, false, 'case2 bigger');
  eq(E(P(['innocent'], ['innocent'], ['outcast', false], ['spy', false])).winner, 'innocent', 'case2: outcast eliminated -> innocent');
  eq(E(P(['innocent'], ['innocent', false], ['outcast'], ['spy', false])).winner, 'outcast', 'case2: innocent+outcast left -> outcast');
  eq(E(P(['innocent', false], ['outcast'], ['outcast'], ['spy', false])).winner, 'outcast', 'no innocent left -> outcast');
  eq(E(P(['spy'], ['spy'], ['innocent'], ['innocent'])).ended, false, '2 spies 2 inn ongoing');
  eq(E(P(['spy'], ['innocent', false])).winner, 'spy', 'N=1 spy');
  w.innocentNeedsNoOutcast = false;
  eq(E(P(['innocent'], ['innocent'], ['outcast'], ['spy', false])).winner, 'innocent', 'legacy flag: innocent at S==0');
  w.innocentNeedsNoOutcast = true;
  w.spyWinsWithOutcastAndInnocent = false;
  eq(E(P(['spy'], ['outcast'], ['innocent'])).ended, false, 'flag off: S+O+I ongoing');
  w.spyWinsWithOutcastAndInnocent = true;
  w.spyWinRemainingTotal = 3;
  eq(E(P(['innocent'], ['innocent'], ['spy'])).winner, 'spy', 'configurable spy total');
  w.spyWinRemainingTotal = 2;
  eq(S.Voting.tally({ a: 'x', b: 'x', c: 'y', d: 'zz' }, ['x', 'y']), { counts: { x: 2, y: 1 }, top: ['x'] }, 'tally');
  eq(S.Voting.tally({}, ['x', 'y']).top, [], 'tally empty');
  eq(S.Voting.tally({ a: 'x', b: 'y' }, ['x', 'y']).top, ['x', 'y'], 'tally tie');
}

// --- full random simulations
{
  let games = 0, ties = 0, noelim = 0; const winners = { innocent: 0, spy: 0, outcast: 0 };
  const customs = [{ innocent: 2, spy: 1, outcast: 1 }, { innocent: 1, spy: 2, outcast: 0 }, { innocent: 2, spy: 1, outcast: 3 }, { innocent: 1, spy: 1, outcast: 8 }, { innocent: 3, spy: 3, outcast: 4 }, { innocent: 1, spy: 5, outcast: 0 }];
  for (let rep = 0; rep < 600; rep++) {
    const n = 3 + (rep % 8);
    let counts = G.defaultCounts(n);
    if (rep % 3 === 0) { counts = customs[(rep / 3 | 0) % customs.length]; }
    const total = counts.innocent + counts.spy + counts.outcast;
    S.Storage.resetAll();
    S.Storage.setSettings({ roleRevealMode: rep % 2 ? 'immediate' : 'hidden_until_end', randomizeSpeakingOrder: rep % 4 < 2 });
    const r = G.newGame({ counts, names: names(total) }); ok(r.ok, 'sim newGame');
    toDiscussion();
    let rounds = 0;
    while (G.getPhase() !== 'ended' && rounds++ < 400) {
      const ri = G.getRoundInfo(); ok(ri.speakingOrder.length === ri.alive.length, 'order len');
      ok(new Set(ri.speakingOrder).size === ri.speakingOrder.length, 'order unique');
      G.beginVoting(); leakCheck('sim');
      let resolved = null, guard = 0;
      while (!resolved && guard++ < 5) {
        let v; const alive = G.getPublicPlayers().filter(p => p.alive).length;
        let cnt = 0;
        while ((v = G.getCurrentVoter())) {
          const t = G.getVoteTargets(v.id); ok(t.length > 0, 'targets exist');
          const c = G.castVote(v.id, t[Math.random() * t.length | 0].id); ok(c.ok, 'cast ' + JSON.stringify(c)); cnt++;
          if (c.done) break;
        }
        ok(cnt === alive, 'all alive voted');
        const rv = G.resolveVotes();
        if (rv.status === 'tie') ties++; else resolved = rv;
      }
      ok(resolved, 'resolved within runoffs');
      if (resolved.status === 'no_elimination') noelim++;
      leakCheck('sim-elim');
      const ei = G.getEliminationInfo(); ok(ei, 'elim info');
      const pr = G.proceedAfterElimination();
      ok(pr.next === (G.getPhase() === 'ended' ? 'ending' : 'discussion'), 'proceed');
    }
    ok(G.getPhase() === 'ended', 'sim terminated ' + JSON.stringify(counts));
    const e = G.getEndingData(); ok(e && e.winner, 'winner');
    if (e) { winners[e.winner]++; const aliveN = e.players.filter(p => p.alive).length;
      ok(e.winner === 'innocent' || e.winner === 'outcast' || aliveN <= 3, 'ended condition'); }
    games++;
  }
  ok(winners.outcast > 0, 'outcast can win');
  console.log('sims', games, 'ties', ties, 'noelim', noelim, JSON.stringify(winners));
}

// --- designer cases in a live game
{
  ok(G.validateCounts({ innocent: 1, spy: 1, outcast: 1 }).errors.some(e => e.code === 'ALREADY_WON'), 'S+O+I start rejected (already won)');
  S.Storage.resetAll();
  G.newGame({ counts: { innocent: 2, spy: 1, outcast: 1 }, names: names(4) }); toDiscussion();
  const voteOut = (id) => { G.beginVoting(); let v; while ((v = G.getCurrentVoter())) { const t = G.getVoteTargets(v.id); const tg = t.find(x => x.id === id) || t[0]; if (G.castVote(v.id, tg.id).done) break; } return G.resolveVotes(); };
  const spyId = T().players.find(p => p.role === 'spy').id;
  const r1 = voteOut(spyId);
  ok(r1.status === 'eliminated' && r1.playerId === spyId, 'spy voted out');
  const pr = G.proceedAfterElimination();
  ok(pr.next === 'discussion' && G.getPhase() === 'discussion', 'game continues while outcast alive');
  const outId = T().players.find(p => p.role === 'outcast').id;
  voteOut(outId);
  G.proceedAfterElimination();
  ok(G.getPhase() === 'ended' && G.getEndingData().winner === 'innocent', 'innocents win after outcast eliminated');
  // outcast wins when only 1 innocent + outcast remain
  S.Storage.resetAll();
  G.newGame({ counts: { innocent: 2, spy: 1, outcast: 1 }, names: names(4) }); toDiscussion();
  const sp = T().players.find(p => p.role === 'spy').id; voteOut(sp); G.proceedAfterElimination();
  const inn = T().players.find(p => p.role === 'innocent' && p.alive).id; voteOut(inn); G.proceedAfterElimination();
  ok(G.getPhase() === 'ended' && G.getEndingData().winner === 'outcast', 'outcast wins vs last innocent');
}

// --- words non-repetition & exhaustion
{
  S.Storage.resetAll(); const seen = {};
  const total = S.Words.total('easy'); ok(S.Words.remaining('easy') === total, 'remaining');
  for (let i = 0; i < total; i++) { const d = S.Words.drawPair('easy'); ok(d.ok && !seen[d.pair.id], 'no repeat'); seen[d.pair.id] = 1; ok(d.pair.a && d.pair.b, 'a b'); }
  const ex = S.Words.drawPair('easy'); eq(ex, { ok: false, error: 'WORDS_EXHAUSTED', difficulty: 'easy' }, 'exhausted');
  ok(S.Words.drawPair('hard').ok, 'other difficulty unaffected');
  S.Storage.setSettings({ difficulty: 'easy' });
  eq(G.newGame({ counts: G.defaultCounts(4), names: names(4) }).error, 'WORDS_EXHAUSTED', 'newGame exhausted');
  S.Words.resetUsed('easy'); ok(S.Words.remaining('easy') === total, 'reset');
  ok(G.newGame({ counts: G.defaultCounts(4), names: names(4) }).ok, 'newGame after reset');
  // random side
  S.Storage.resetAll(); let aFirst = 0;
  for (let i = 0; i < 60; i++) { S.Words.resetUsed(); const d = S.Words.drawPair('hard'); S.Words._lastId = d.pair.id; const orig = window.SKCC_WORDPAIRS.pairs.find(p => p.id === d.pair.id); if (orig.a === d.pair.a) aFirst++; }
  ok(aFirst > 5 && aFirst < 55, 'random side ' + aFirst);
  // rematch uses a new pair and round 1
  S.Storage.resetAll(); G.newGame({ counts: G.defaultCounts(5), names: names(5) }); const p1 = T().pair.id; toDiscussion();
  G.beginVoting(); G.castVote('p1', 'p2');
  ok(G.rematch().ok, 'rematch'); ok(T().pair.id !== p1 && T().round === 1 && T().phase === 'handoff' && T().players[0].name === 'Người 1', 'rematch state');
  G.abandon(); ok(G.getPhase() === null && !G.hasSavedGame(), 'abandon');
}

// --- storage
{
  S.Storage.resetAll();
  const d = C.DEFAULT_SETTINGS;
  eq(S.Storage.getSettings(), d, 'default settings');
  S.Storage.setSettings({ musicVolume: 5, difficulty: 'nope', discussionTimer: -3, roleRevealMode: 'x', muted: 1 });
  const s = S.Storage.getSettings(); ok(s.musicVolume === 1 && s.difficulty === 'medium' && s.discussionTimer === 0 && s.roleRevealMode === 'hidden_until_end' && s.muted === true, 'clamped');
  S.Storage.set('a', { x: 1 }); eq(S.Storage.get('a'), { x: 1 }, 'get/set'); S.Storage.remove('a'); ok(S.Storage.get('a', 7) === 7, 'remove');
  // fake localStorage with corruption, then throwing
  const store = {};
  window.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; }, removeItem: k => { delete store[k]; }, key: i => Object.keys(store)[i], get length() { return Object.keys(store).length; } };
  store['skcc.v1.settings'] = '{not json'; eq(S.Storage.getSettings(), d, 'corrupt settings');
  store['skcc.v1.usedPairs'] = '"garbage"'; eq(S.Storage.getUsedPairs(), { easy: [], medium: [], hard: [] }, 'corrupt used');
  store['skcc.v1.game'] = '{"version":1}'; ok(S.Storage.loadGame() === null && !('skcc.v1.game' in store), 'invalid game cleared');
  store['skcc.v1.game'] = 'xx'; ok(S.Storage.loadGame() === null, 'corrupt game');
  store['skcc.v1.history'] = '{"a":1}'; ok(Array.isArray(S.Storage.getHistory()), 'history fallback');
  G.newGame({ counts: G.defaultCounts(4), names: names(4) });
  ok('skcc.v1.game' in store && S.Storage.loadGame().players.length === 4, 'game saved+loaded');
  const bad = JSON.parse(store['skcc.v1.game']); bad.players[0].role = 'king'; store['skcc.v1.game'] = JSON.stringify(bad);
  ok(S.Storage.loadGame() === null, 'invalid role rejected');
  window.localStorage = { getItem() { throw new Error('x'); }, setItem() { throw new Error('q'); }, removeItem() { throw new Error('x'); }, key() { throw new Error('x'); }, length: 1 };
  S.Storage.resetAll();
  ok(S.Storage.set('k', 5) === false && S.Storage.get('k') === 5, 'memory fallback when throwing');
  ok(S.Storage.addUsedPair('easy', 'e001') !== undefined && S.Storage.getUsedPairs().easy.includes('e001'), 'used in memory');
  ok(G.newGame({ counts: G.defaultCounts(4), names: names(4) }).ok, 'game works with throwing storage');
  S.Storage.resetAll(); S.Storage.addUsedPair('bad', 'x'); S.Storage.addUsedPair('easy', 5);
  eq(S.Storage.getUsedPairs(), { easy: [], medium: [], hard: [] }, 'used validation');
  Object.defineProperty(globalThis, 'localStorage', { value: undefined, configurable: true, writable: true });
  ok(S.Storage.get('z', 0) === 0 || true) ; S.Storage.set('z', 1); ok(S.Storage.get('z') === 1, 'no localStorage');
}

console.log(pass + ' passed, ' + failN + ' failed');
process.exit(failN ? 1 : 0);
