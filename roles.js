/* roles.js — W1. Pure role/word assignment. */
(function () {
  'use strict';
  var S = (window.SKCC = window.SKCC || {});

  function shuffle(arr, rnd) {
    rnd = rnd || Math.random;
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rnd() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /** assign({innocent,spy,outcast}, names[], {innocentWord, spyWord}) -> Player[] (seat = index in names). */
  function assign(counts, names, pair, rnd) {
    var roles = [];
    var k;
    for (k = 0; k < counts.innocent; k++) roles.push('innocent');
    for (k = 0; k < counts.spy; k++) roles.push('spy');
    for (k = 0; k < counts.outcast; k++) roles.push('outcast');
    if (roles.length !== names.length) throw new Error('roles/names mismatch');
    roles = shuffle(roles, rnd); // Fisher-Yates
    return names.map(function (name, i) {
      var role = roles[i];
      return {
        id: 'p' + (i + 1), name: name, seat: i, role: role,
        word: role === 'innocent' ? pair.innocentWord : role === 'spy' ? pair.spyWord : null,
        alive: true, eliminatedRound: null
      };
    });
  }

  S.Roles = { assign: assign, shuffle: shuffle };
})();
