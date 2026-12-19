/* rules.js — W1 (rewritten by LEAD for the confirmed designer rules). Pure win-condition logic. NO DOM, NO storage.
 *
 * SKCC.Rules.evaluateWin(players) -> { ended:boolean, winner:null|'innocent'|'spy'|'outcast', reason:string|null }
 * `players` = array of { role, alive }. Every assumption is read from Config.RULE_CONFIG.win at call time.
 *
 * S = alive spies, O = alive outcasts, I = alive innocents, N = alive total.
 * RULES (designer-confirmed 2026-12-19, see RULE_CONFIG.win):
 *   1. SPY wins when N == 2 and S >= 1                          (one Spy + one other player)
 *   2. SPY wins when S == 1, O == 1, I == 1 (N == 3)             [spyWinsWithOutcastAndInnocent]
 *   3. S == 0 and O == 0                  -> INNOCENT wins       (all Spies gone, nobody else threatens them)
 *   4. S == 0 and O >= 1 (Spies gone, an Outcast still alive): the game CONTINUES    [innocentNeedsNoOutcast]
 *        - Outcast is eliminated  -> rule 3 applies -> INNOCENT wins
 *        - only 1 Innocent + 1 Outcast remain (N == 2), or no Innocent is left -> OUTCAST wins
 *   5. N < 2 fallback: the faction of the last survivor wins.
 * The Outcast never gets a special action: this is plain discussion + voting.
 * The rules cannot fire at the same time (rule 1/2 need S >= 1, rules 3/4 need S == 0), so no priority is needed.
 * TODO(designer): confirm rule 2 fires immediately (assumed) rather than after one more vote.
 */
(function () {
  'use strict';
  var S = (window.SKCC = window.SKCC || {});

  function cfg() {
    var d = { spyWinRemainingTotal: 2, spyWinsWithOutcastAndInnocent: true, innocentNeedsNoOutcast: true, outcastWinRemainingTotal: 2 };
    var c = (S.Config && S.Config.RULE_CONFIG && S.Config.RULE_CONFIG.win) || {};
    var o = {};
    for (var k in d) o[k] = c[k] !== undefined ? c[k] : d[k];
    return o;
  }

  var REASONS = {
    innocent: 'Tất cả Gián điệp và Kẻ bị ruồng bỏ đã bị loại.',
    spy: 'Gián điệp còn lại đã qua mặt được sân khấu.',
    outcast: 'Kẻ bị ruồng bỏ sống sót đến cuối cùng.'
  };

  function counts(players) {
    var c = { N: 0, S: 0, O: 0, I: 0 };
    for (var i = 0; i < players.length; i++) {
      var p = players[i];
      if (!p || !p.alive) continue;
      c.N++;
      if (p.role === 'spy') c.S++; else if (p.role === 'outcast') c.O++; else c.I++;
    }
    return c;
  }

  function evaluateWin(players) {
    var w = cfg();
    var c = counts(players || []);
    var win = function (f) { return { ended: true, winner: f, reason: REASONS[f] }; };

    if (c.S >= 1) {
      if (c.N === w.spyWinRemainingTotal) return win('spy');
      if (w.spyWinsWithOutcastAndInnocent && c.S === 1 && c.O === 1 && c.I === 1) return win('spy');
    } else {
      // No Spy alive.
      if (c.O === 0) return win('innocent');
      if (!w.innocentNeedsNoOutcast) return win('innocent'); // legacy behaviour
      if (c.N <= w.outcastWinRemainingTotal || c.I === 0) return win('outcast');
      // else: an Outcast is still alive and Innocents remain -> game continues
    }
    if (c.N < 2) {
      var last = null;
      for (var j = 0; j < players.length; j++) if (players[j] && players[j].alive) last = players[j];
      var f = last ? (last.role === 'spy' ? 'spy' : last.role === 'outcast' ? 'outcast' : 'innocent') : 'innocent';
      return win(f);
    }
    return { ended: false, winner: null, reason: null };
  }

  S.Rules = { evaluateWin: evaluateWin, _counts: counts };
})();
