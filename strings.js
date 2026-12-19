/* strings.js — LEAD. Vietnamese UI strings. Workers register their own keys with SKCC.Strings.add({...}). */
(function () {
  'use strict';
  var S = (window.SKCC = window.SKCC || {});
  var table = {
    'common.title': 'SÂN KHẤU KỊCH CHẾT CHÓC',
    'common.subtitle': 'THE DEADLY PERFORMANCE',
    'common.slogan': 'Everyone wears a mask. No one knows the truth.',
    'common.credit': 'Sáng tác bởi: vinhvinh',
    'common.comingSoon': 'Sắp có!',
    'common.ok': 'OK',
    'common.back': 'Quay lại',
    'common.rotate.vi': 'Hãy xoay ngang thiết bị',
    'common.rotate.en': 'Rotate your device'
  };
  S.Strings = {
    add: function (obj) { for (var k in obj) { if (Object.prototype.hasOwnProperty.call(obj, k)) table[k] = obj[k]; } },
    get: function (k) { return table[k]; }
  };
  /** t('key', {name:'A'}) replaces {name}. Unknown key returns the key (visible bug, never crashes). */
  S.t = function (key, vars) {
    var s = table[key];
    if (s === undefined) return key;
    if (vars) s = s.replace(/\{(\w+)\}/g, function (m, n) { return vars[n] !== undefined ? vars[n] : m; });
    return s;
  };
})();
