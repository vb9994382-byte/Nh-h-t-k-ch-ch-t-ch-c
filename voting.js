/* voting.js — W1. Pure tally. */
(function () {
  'use strict';
  var S = (window.SKCC = window.SKCC || {});

  /** tally({voterId:targetId}, candidates[]) -> { counts:{id:n} (all candidates, zeros included), top:[ids with max count] } */
  function tally(ballots, candidates) {
    var counts = {};
    (candidates || []).forEach(function (c) { counts[c] = 0; });
    Object.keys(ballots || {}).forEach(function (v) {
      var t = ballots[v];
      if (Object.prototype.hasOwnProperty.call(counts, t)) counts[t]++;
    });
    var max = 0;
    Object.keys(counts).forEach(function (k) { if (counts[k] > max) max = counts[k]; });
    var top = max === 0 ? [] : Object.keys(counts).filter(function (k) { return counts[k] === max; });
    return { counts: counts, top: top };
  }

  S.Voting = { tally: tally };
})();
