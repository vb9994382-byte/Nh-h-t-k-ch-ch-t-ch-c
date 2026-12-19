/* config.js — LEAD. Single source of defaults and ALL unresolved rules (RULE_CONFIG). */
(function () {
  'use strict';
  var S = (window.SKCC = window.SKCC || {});

  // Screen registry is created early so screen files can register at load time.
  var reg = Object.create(null);
  S.Screens = {
    register: function (id, def) {
      if (!def || typeof def.mount !== 'function') throw new Error('Screen "' + id + '" needs mount()');
      reg[id] = def;
    },
    has: function (id) { return !!reg[id]; },
    get: function (id) { return reg[id]; }
  };

  S.Config = {
    VERSION: 1,
    STORAGE_PREFIX: 'skcc.v1.',
    MIN_PLAYERS: 3,
    MAX_PLAYERS: 10,
    NAME_MAX_LENGTH: 12,

    // Settings screen is deferred; these defaults are what the game uses until it exists.
    DEFAULT_SETTINGS: {
      musicVolume: 0.5,
      sfxVolume: 0.8,
      muted: false,
      difficulty: 'medium',            // 'easy' | 'medium' | 'hard'
      discussionTimer: 60,             // seconds, 0 = off (UI offers 30/60/90)
      roleRevealMode: 'hidden_until_end', // 'immediate' | 'hidden_until_end'  (UNRESOLVED: designer to confirm)
      randomizeSpeakingOrder: true
    },

    // players -> [innocent, spy, outcast]
    DEFAULT_DISTRIBUTION: {
      3: [2, 1, 0], 4: [3, 1, 0], 5: [3, 2, 0], 6: [4, 2, 0],
      7: [4, 2, 1], 8: [5, 2, 1], 9: [5, 3, 1], 10: [6, 3, 1]
    },

    // screen id -> music name. null = fade out, missing key = keep current music.
    SCREEN_MUSIC: {
      menu: 'menu',
      settings: 'menu',
      rounds: 'menu',
      factions: 'setup',
      names: 'setup',
      handoff: 'setup',
      discussion: 'discussion',
      vote: 'discussion',
      ending: null
    },

    /* ---------------------------------------------------------------
     * RULE_CONFIG — every UNRESOLVED designer rule lives here (and only here).
     * Temporary defaults are marked TODO(designer). Do not add secret powers.
     * ------------------------------------------------------------- */
    RULE_CONFIG: {
      // TODO(designer) Q1/Q2: when may a Spy guess the Innocents' word, and what do right/wrong guesses do?
      // V1: feature OFF, no UI at all.
      spyGuess: { enabled: false, whenAllowed: 'never', correctGuessWins: true, wrongGuessPenalty: 'none' },

      // Tie handling: runoff between tied players. Never eliminate arbitrarily.
      tie: { runoffEnabled: true, maxRunoffs: 2, afterMaxRunoffs: 'no_elimination' },

      allowSelfVote: false,
      showTallyAfterResult: true, // counts only, never voter->target

      // Win rules — designer-confirmed 2026-12-19 (details in js/rules.js header). Outcast has NO special power.
      win: {
        spyWinRemainingTotal: 2,            // N == 2 and at least one Spy alive -> Spy wins
        spyWinsWithOutcastAndInnocent: true, // exactly 1 Spy + 1 Outcast + 1 Innocent alive -> Spy wins (TODO(designer): immediate vs after next vote)
        innocentNeedsNoOutcast: true,       // no Spy left but an Outcast alive -> game continues; Innocents win once the Outcast is gone
        outcastWinRemainingTotal: 2         // no Spy, Outcast alive and only 2 players left (1 Innocent + Outcast) -> Outcast wins
      }
    }
  };
})();
