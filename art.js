/* art.js — W3. SKCC.Art: all artwork is generated inline SVG/HTML strings (no assets, no DOM access at load).
 *
 * API (CONTRACTS section 9):
 *   defs()                       -> inner markup for <svg id="svg-defs"> (filters + gradients, defined ONCE)
 *   mask(kind, {expression?})    -> <svg viewBox="0 0 200 240">   kind: innocent|spy|outcast|neutral ; expression 'grin' (outcast)
 *   character(kind, {variant, expression, dead}) -> <div class="char char--KIND"><svg viewBox="0 0 200 320">..</svg></div>
 *   emptyChair()                 -> <div class="char chair"><svg viewBox="0 0 200 320">..</svg></div>
 *   inkSplash(seed)              -> <svg class="ink" viewBox="0 0 200 200"> (fill = currentColor)
 *   theater({darkness 0..3})     -> <div class="theater" data-dark="n"><svg viewBox="0 0 1600 900">..</svg></div>
 * character()/emptyChair() return a `.char` wrapper (height set by the parent, width auto via aspect-ratio 5/8).
 * Palette: black / white / gray; blood red ONLY on the spy identity, stage stains and elimination bursts.
 */
(function () {
  'use strict';
  var S = (window.SKCC = window.SKCC || {});

  var K = '#0b0b0c', W = '#efece4', G = '#b9b9bd', RIM = '#58585d';
  var BL = '#b3121a', BD = '#5c0b0e';
  var SK = ' stroke="' + K + '" stroke-linejoin="round" stroke-linecap="round"';

  function clamp(n, a, b) { n = +n; if (isNaN(n)) n = a; return Math.max(a, Math.min(b, n)); }
  function rng(seed) {
    var a = (seed | 0) + 0x6D2B79F5;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function p(d, fill, sw, stroke, extra) {
    return '<path d="' + d + '" fill="' + (fill || 'none') + '"' +
      (sw ? ' stroke="' + (stroke || K) + '" stroke-width="' + sw + '" stroke-linejoin="round" stroke-linecap="round"' : '') +
      (extra ? ' ' + extra : '') + '/>';
  }
  function circ(x, y, r, fill, sw, stroke) {
    return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + fill + '"' +
      (sw ? ' stroke="' + (stroke || K) + '" stroke-width="' + sw + '"' : '') + '/>';
  }

  /* ---------------------------------------------------------------- defs */
  function defs() {
    return '<defs>' +
      // rough hand-drawn wobble + sparse ink grain, referenced everywhere as url(#skcc-rough)
      '<filter id="skcc-rough" x="-6%" y="-6%" width="112%" height="112%" color-interpolation-filters="sRGB">' +
      '<feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed="4" result="n"/>' +
      '<feDisplacementMap in="SourceGraphic" in2="n" scale="4.5" xChannelSelector="R" yChannelSelector="G" result="d"/>' +
      '<feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="9" result="g"/>' +
      '<feColorMatrix in="g" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  2.2 0 0 0 -1.45" result="sp"/>' +
      '<feComposite in="sp" in2="d" operator="in" result="spk"/>' +
      '<feMerge><feMergeNode in="d"/><feMergeNode in="spk"/></feMerge></filter>' +
      // softer wobble for big stage props
      '<filter id="skcc-rough-soft" x="-3%" y="-3%" width="106%" height="106%">' +
      '<feTurbulence type="fractalNoise" baseFrequency="0.012 0.02" numOctaves="2" seed="2" result="n"/>' +
      '<feDisplacementMap in="SourceGraphic" in2="n" scale="14" xChannelSelector="R" yChannelSelector="G"/></filter>' +
      '<radialGradient id="skcc-wall" cx="50%" cy="48%" r="70%"><stop offset="0" stop-color="#4d4d51"/><stop offset=".55" stop-color="#2a2a2d"/><stop offset="1" stop-color="#0d0d0e"/></radialGradient>' +
      '<linearGradient id="skcc-cone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity=".12"/></linearGradient>' +
      '<linearGradient id="skcc-pleat" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="70" y2="0" spreadMethod="repeat"><stop offset="0" stop-color="#0e0e0f"/><stop offset=".45" stop-color="#2b2b2e"/><stop offset="1" stop-color="#0e0e0f"/></linearGradient>' +
      '<radialGradient id="skcc-vig" cx="50%" cy="50%" r="75%"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".78"/></radialGradient>' +
      '</defs>';
  }

  /* ---------------------------------------------------------------- masks (coords 200x240) */
  var MASK_SHAPE = 'M24,52 Q60,20 100,22 Q140,20 176,52 Q186,120 156,180 Q132,222 100,226 Q68,222 44,180 Q14,120 24,52 Z';
  var SHADE = 'M176,52 Q186,120 156,180 Q132,222 100,226 Q150,200 160,150 Q170,100 152,48 Z';

  function face(kind, expr) {
    var o = '';
    if (kind === 'innocent') {
      o += p('M48,76 Q68,62 88,74', '', 4, '#6e6e72') + p('M112,74 Q132,62 152,76', '', 4, '#6e6e72');
      o += '<ellipse cx="40" cy="146" rx="10" ry="7" fill="' + G + '" opacity=".5"/><ellipse cx="160" cy="146" rx="10" ry="7" fill="' + G + '" opacity=".5"/>';
      o += p('M50,108 Q68,82 86,108', '', 9) + p('M114,108 Q132,82 150,108', '', 9);
      o += p('M52,138 Q100,218 148,138 Q100,158 52,138 Z', K, 5);
      o += p('M70,152 Q100,172 130,152 Q100,162 70,152 Z', W, 0);
      o += p('M46,132 Q40,144 50,152', '', 4) + p('M154,132 Q160,144 150,152', '', 4);
    } else if (kind === 'spy') {
      o += p('M44,78 L90,96', '', 7) + p('M156,78 L110,96', '', 7);
      o += p('M46,100 Q68,88 90,110 Q64,120 46,100 Z', K, 3) + p('M154,100 Q132,88 110,110 Q136,120 154,100 Z', K, 3);
      o += p('M44,134 Q100,222 156,134 Q100,160 44,134 Z', K, 5);
      o += p('M56,139 Q100,156 144,139 L140,148 Q100,166 60,148 Z', W, 0);
      o += p('M80,147 L80,158 M100,150 L100,162 M120,147 L120,158', '', 2.5);
      o += p('M60,24 Q67,60 63,92 Q61,108 69,120 Q57,124 55,106 Q50,66 52,26 Z', BL, 2.5, BD);
      o += circ(63, 130, 5, BL) + p('M141,150 Q146,182 141,200 Q135,206 133,196 Q133,176 135,150 Z', BL, 2.5, BD);
      o += circ(152, 56, 3.5, BL) + circ(161, 70, 2.2, BL) + circ(38, 152, 3, BL) + circ(120, 34, 2.4, BL);
      o += p('M150,116 Q156,130 152,142', '', 3.5, BL);
    } else if (kind === 'outcast') {
      if (expr === 'grin') {
        o += p('M46,80 Q68,60 90,76', '', 5, '#6e6e72') + p('M110,76 Q132,60 154,80', '', 5, '#6e6e72');
        o += circ(68, 104, 14, W, 5) + circ(132, 104, 14, W, 5) + circ(68, 106, 4.5, K) + circ(132, 106, 4.5, K);
        o += p('M62,120 Q55,150 60,184', '', 6) + p('M138,120 Q145,150 140,184', '', 6);
        o += p('M26,126 Q100,252 174,126 Q100,180 26,126 Z', K, 5);
        o += p('M32,128 Q100,178 168,128 L162,142 Q100,194 38,142 Z', W, 0);
        o += p('M52,140 L52,158 M72,148 L72,166 M92,152 L92,170 M112,152 L112,170 M132,148 L132,166 M152,140 L152,158', '', 2.5);
        o += p('M26,126 L16,102 M174,126 L184,102', '', 5);
      } else {
        o += p('M44,92 L90,76', '', 6, '#6e6e72') + p('M156,92 L110,76', '', 6, '#6e6e72');
        o += '<ellipse cx="68" cy="106" rx="17" ry="10" transform="rotate(-18 68 106)" fill="' + K + '"/><ellipse cx="132" cy="106" rx="17" ry="10" transform="rotate(18 132 106)" fill="' + K + '"/>';
        o += p('M60,118 Q52,152 60,186', '', 8) + p('M140,118 Q148,152 140,186', '', 8);
        o += circ(60, 190, 6, K) + circ(140, 190, 6, K);
        o += p('M62,182 Q100,142 138,182 Q100,162 62,182 Z', K, 5);
      }
    } else { // neutral: plain white mask, blank and calm
      o += '<ellipse cx="70" cy="106" rx="7" ry="10" fill="' + K + '"/><ellipse cx="130" cy="106" rx="7" ry="10" fill="' + K + '"/>';
      o += p('M101,118 Q95,138 103,142', '', 3, '#8e8e92');
      o += p('M80,166 L120,166', '', 6);
    }
    return o;
  }

  function maskInner(kind, expr) {
    return '<path d="' + MASK_SHAPE + '" fill="' + W + '"/><path d="' + SHADE + '" fill="#7d7d82" opacity=".35"/>' +
      '<path d="M40,60 Q60,36 96,34" fill="none" stroke="#fff" stroke-width="5" opacity=".55" stroke-linecap="round"/>' +
      face(kind, expr) +
      '<path d="' + MASK_SHAPE + '" fill="none" stroke="' + K + '" stroke-width="7" stroke-linejoin="round"/>';
  }
  function validKind(k) { return (k === 'innocent' || k === 'spy' || k === 'outcast') ? k : 'neutral'; }

  function mask(kind, o) {
    kind = validKind(kind); o = o || {};
    return '<svg class="mask mask--' + kind + '" viewBox="0 0 200 240" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">' +
      '<g filter="url(#skcc-rough)">' + maskInner(kind, o.expression) + '</g></svg>';
  }

  /* ---------------------------------------------------------------- hair (character coords 200x320) */
  function hl(d) { return '<path d="' + d + '" fill="none" stroke="' + RIM + '" stroke-width="2.5" stroke-linecap="round"/>'; }
  function hairShape(d) { return p(d, K, 5); }
  var HAIR_BOB_BACK = 'M34,120 Q28,46 100,36 Q172,46 166,120 Q168,175 178,208 Q150,214 148,190 L52,190 Q50,214 22,208 Q32,175 34,120 Z';
  var HAIR_BOB_FRONT = 'M34,94 Q50,42 100,38 Q150,42 166,94 Q152,66 130,68 Q114,58 100,68 Q86,58 70,68 Q50,66 34,94 Z';

  function hair(kind, v) {
    var back = '', front = '';
    if (kind === 'innocent') {
      back = hairShape(HAIR_BOB_BACK) + hl('M40,90 Q50,48 100,42');
      front = hairShape(HAIR_BOB_FRONT) + hl('M60,70 Q100,56 140,70');
    } else if (kind === 'spy') {
      back = hairShape('M32,126 Q24,44 100,34 Q176,44 168,126 Q172,180 184,214 Q152,216 150,192 L50,192 Q48,216 16,214 Q28,180 32,126 Z') + hl('M38,90 Q48,46 100,40');
      front = hairShape('M34,104 Q50,52 104,48 Q150,52 166,100 Q156,88 138,92 Q132,74 112,82 L96,64 L84,88 Q70,76 58,94 Q46,88 34,104 Z') +
        hairShape('M36,112 Q30,150 40,186 Q50,150 48,112 Z') + hl('M60,70 Q100,56 146,72');
    } else if (kind === 'outcast') {
      back = hairShape(HAIR_BOB_BACK) + hl('M40,90 Q50,48 100,42');
      front = hairShape(HAIR_BOB_FRONT) + hairShape('M36,108 Q30,156 42,200 Q54,156 50,112 Z') +
        hairShape('M164,108 Q170,156 158,200 Q146,156 150,112 Z') + hl('M60,70 Q100,56 140,70');
    } else {
      switch (v) {
        case 0:
          back = hairShape(HAIR_BOB_BACK) + hl('M40,90 Q50,48 100,42'); front = hairShape(HAIR_BOB_FRONT) + hl('M60,70 Q100,56 140,70'); break;
        case 1: // short crop, side-less
          back = hairShape('M38,110 Q34,44 100,36 Q166,44 162,110 Q150,64 100,62 Q50,64 38,110 Z') + hl('M46,80 Q60,46 100,42'); break;
        case 2: // long straight, locks hang in front of shoulders
          back = hairShape('M32,120 Q26,44 100,36 Q174,44 168,120 L170,230 L30,230 Z') + hl('M40,90 Q50,48 100,42');
          front = hairShape('M38,92 Q60,56 100,52 Q140,56 162,92 Q132,70 100,80 Q68,70 38,92 Z') +
            hairShape('M32,110 Q28,190 34,264 L56,262 Q50,190 50,112 Z') + hairShape('M168,110 Q172,190 166,264 L144,262 Q150,190 150,112 Z') + hl('M38,150 L40,250 M162,150 L160,250');
          break;
        case 3: // side-swept fringe
          back = hairShape('M36,112 Q32,44 100,36 Q168,44 164,112 L162,160 Q150,120 100,120 Q50,120 38,160 Z') + hl('M44,86 Q56,46 100,40');
          front = hairShape('M32,100 Q48,50 108,48 Q164,52 168,112 Q146,66 104,82 Q60,92 32,100 Z') + hl('M50,76 Q100,52 156,84'); break;
        case 4: // bun
          back = hairShape('M38,110 Q34,46 100,38 Q166,46 162,110 Q150,64 100,62 Q50,64 38,110 Z') + circ(100, 28, 17, K, 5) + hl('M44,80 Q60,46 100,42') + hl('M88,22 Q100,14 112,22'); break;
        case 5: // pigtails
          back = hairShape('M38,110 Q34,46 100,38 Q166,46 162,110 Q150,64 100,62 Q50,64 38,110 Z') +
            hairShape('M36,104 Q8,110 10,158 Q14,186 30,166 Q26,134 44,124 Z') + hairShape('M164,104 Q192,110 190,158 Q186,186 170,166 Q174,134 156,124 Z') +
            hl('M44,80 Q60,46 100,42');
          front = '<rect x="30" y="98" width="16" height="10" rx="3" fill="#8a8a8e" stroke="' + K + '" stroke-width="3"/><rect x="154" y="98" width="16" height="10" rx="3" fill="#8a8a8e" stroke="' + K + '" stroke-width="3"/>'; break;
        case 6: // mohawk spikes
          back = hairShape('M70,70 L66,30 L82,52 L90,8 L104,46 L118,14 L124,52 L140,26 L132,72 Z') + hl('M84,48 L90,14') + hl('M44,100 Q50,66 70,60');
          front = hairShape('M40,104 Q40,64 66,60 Q50,84 54,110 Z') + hairShape('M160,104 Q160,64 134,60 Q150,84 146,110 Z'); break;
        case 7: // curls
          back = [[46, 78, 17], [70, 50, 18], [100, 42, 19], [130, 50, 18], [154, 78, 17], [38, 108, 15], [162, 108, 15], [44, 140, 13], [156, 140, 13]].map(function (c) { return circ(c[0], c[1], c[2], K, 5); }).join('') +
            hl('M62,38 Q74,34 84,40') + hl('M116,36 Q128,34 140,42');
          break;
        case 8: // nearly bald: thin top tuft + ear tufts
          back = circ(38, 150, 14, K, 5) + circ(162, 150, 14, K, 5) + hairShape('M60,66 Q100,46 140,66 Q100,58 60,66 Z');
          front = hl('M68,62 Q100,50 132,62'); break;
        default: // 9: beanie (gray accent)
          back = p('M34,104 Q30,40 100,34 Q170,40 166,104 Z', '#66666a', 5) + p('M34,98 Q100,70 166,98 L166,116 Q100,92 34,116 Z', '#3a3a3d', 5) +
            p('M70,44 L66,92 M88,38 L86,86 M112,38 L114,86 M130,44 L134,92', '', 2.5, '#4c4c50') + circ(100, 28, 12, '#9a9a9e', 5);
      }
    }
    return { back: back, front: front };
  }

  /* ---------------------------------------------------------------- bodies */
  var TORSO = 'M24,320 L26,264 Q30,230 70,216 L130,216 Q170,230 174,264 L176,320 Z';
  function torso(fill, d) {
    return p(d || TORSO, fill || '#171718', 5) +
      p('M29,262 Q34,234 70,220', '', 2.5, RIM) + p('M171,262 Q166,234 130,220', '', 2.5, RIM) +
      p('M44,266 Q40,300 42,320', '', 3, '#3a3a3d') + p('M156,266 Q160,300 158,320', '', 3, '#3a3a3d');
  }
  var NECK = p('M84,196 L116,196 L119,222 L81,222 Z', '#121213', 5);

  function neutralAccent(v) {
    var s = '';
    var shirt = p('M84,216 L116,216 L100,262 Z', '#c9c9cc', 4);
    switch (v) {
      case 0: s = shirt + p('M95,230 L105,230 L108,252 L100,284 L92,252 Z', '#55555a', 3); break;
      case 1: s = shirt + p('M100,236 L80,226 L80,246 Z M100,236 L120,226 L120,246 Z', '#d6d6d9', 4) + circ(100, 236, 5, '#55555a', 3); break;
      case 2: s = p('M82,216 L118,216 L116,236 L84,236 Z', '#9d9da1', 4) + p('M84,224 L116,224 M84,230 L116,230', '', 2.5, '#5a5a5e'); break;
      case 3: s = shirt + circ(100, 276, 3.5, '#a5a5a9', 2) + circ(100, 292, 3.5, '#a5a5a9', 2) + circ(100, 308, 3.5, '#a5a5a9', 2); break;
      case 4: s = shirt + p('M44,262 L66,262 L66,278 L44,278 Z', '#dcdcdf', 3) + p('M46,262 L52,254 L58,262 L64,254 L66,262', '#dcdcdf', 2.5); break;
      case 5: s = shirt + p('M72,218 L66,320 M128,218 L134,320', '', 7, '#6c6c70'); break;
      case 6: s = shirt + '<path d="M80,218 Q100,262 120,218" fill="none" stroke="#b5b5b9" stroke-width="4" stroke-dasharray="1 7" stroke-linecap="round"/>' + circ(100, 252, 6, '#cfcfd2', 3); break;
      case 7: s = p('M76,216 L124,216 L124,320 L76,320 Z', '#47474b', 4) + p('M84,216 L100,262 L116,216', '#cfcfd2', 3) + p('M100,262 L100,320', '', 2.5, '#2a2a2d'); break;
      case 8: s = shirt + p('M54,262 L62,254 L70,262 L62,272 Z', '#d6d6d9', 3); break;
      default: s = p('M80,216 L120,216 L116,246 L84,246 Z', '#77777b', 4) + p('M92,246 L92,278 M108,246 L108,278', '', 3, '#cfcfd2') + circ(92, 280, 4, '#cfcfd2', 2) + circ(108, 280, 4, '#cfcfd2', 2);
    }
    return s;
  }

  function body(kind, v) {
    if (kind === 'innocent') {
      return NECK + torso('#171718') + p('M84,216 L116,216 L100,262 Z', '#dcdcdf', 4) + p('M84,216 L97,230 L86,238 Z M116,216 L103,230 L114,238 Z', '#f0f0f2', 3) +
        p('M95,232 L105,232 L108,252 L100,286 L92,252 Z', K, 3, '#6a6a6e') + p('M70,220 L90,266 L78,300 M130,220 L110,266 L122,300', '', 3, '#4a4a4e');
    }
    if (kind === 'spy') {
      var coat = 'M12,320 L18,262 Q24,226 64,212 L136,212 Q176,226 182,262 L188,320 Z';
      return NECK + torso('#0f0f10', coat) + p('M84,212 L116,212 L100,264 Z', '#000', 4) +
        p('M84,212 L100,264 L116,212', '', 4, BL) + p('M60,216 L80,250 L70,290 M140,216 L120,250 L130,290', '', 3.5, BD) +
        p('M62,212 L52,196 L84,208 Z M138,212 L148,196 L116,208 Z', '#0f0f10', 4) + p('M56,200 L82,210 M144,200 L118,210', '', 2.5, BL);
    }
    if (kind === 'outcast') {
      var sw = 'M30,320 L32,272 Q36,238 74,220 L126,220 Q164,238 168,272 L170,320 Z';
      return NECK + torso('#18181a', sw) +
        p('M60,204 Q100,236 140,204 Q150,226 138,242 Q100,262 62,242 Q50,226 60,204 Z', '#8d8d91', 5) +
        p('M68,222 Q100,246 132,222 M70,234 Q100,254 130,234', '', 2.5) +
        p('M106,244 L130,242 L136,298 L110,302 Z', '#9a9a9e', 5) + p('M112,268 L134,266 M111,282 L135,280', '', 2.5);
    }
    return NECK + torso('#171718') + neutralAccent(v);
  }

  function crack() {
    return '<g class="crack"><path d="M104,66 L94,98 L108,112 L90,150 L100,176" fill="none" stroke="' + K + '" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M94,98 L74,106 M108,112 L128,108 M90,150 L72,160" fill="none" stroke="' + K + '" stroke-width="3" stroke-linecap="round"/></g>';
  }

  function character(kind, o) {
    kind = validKind(kind); o = o || {};
    var v = kind === 'neutral' ? ((o.variant | 0) % 10 + 10) % 10 : 0;
    var h = hair(kind, v);
    var cls = 'char char--' + kind + (kind === 'neutral' ? ' v' + v : '') + (o.dead ? ' dead' : '');
    return '<div class="' + cls + '"><svg class="char-art" viewBox="0 0 200 320" preserveAspectRatio="xMidYMax meet" aria-hidden="true" focusable="false">' +
      '<g filter="url(#skcc-rough)"><g transform="translate(-8 -4) scale(1.08 1.03)">' + h.back + '</g>' + body(kind, v) +
      '<g class="head" transform="translate(14 32) scale(.86)">' + maskInner(kind, o.expression) + '</g><g transform="translate(-8 -4) scale(1.08 1.03)">' + h.front + '</g>' +
      '<g transform="translate(14 32) scale(.86)">' + crack() + '</g></g></svg></div>';
  }

  function emptyChair() {
    var wood = '#2b2b2e', hi = RIM;
    var s = '<ellipse cx="100" cy="308" rx="70" ry="8" fill="#000" opacity=".5"/>' +
      p('M66,214 L58,304 M134,214 L142,304 M78,224 L76,300 M122,224 L124,300', '', 9, K) +
      p('M66,214 L58,304 M134,214 L142,304', '', 4, wood) +
      p('M62,100 L66,214 M138,100 L134,214', '', 11, K) + p('M62,100 L66,214 M138,100 L134,214', '', 5, wood) +
      p('M58,98 Q100,86 142,98 L142,126 Q100,116 58,126 Z', wood, 5) +
      p('M80,126 L82,200 M100,124 L100,200 M120,126 L118,200', '', 7, K) + p('M80,126 L82,200 M100,124 L100,200 M120,126 L118,200', '', 2.5, '#444448') +
      p('M48,216 Q100,204 152,216 L162,240 Q100,254 38,240 Z', '#3a3a3d', 5) +
      p('M44,238 Q100,252 156,238', '', 3, hi) + p('M64,102 Q100,92 136,102', '', 2.5, hi) +
      p('M70,228 Q90,224 110,228', '', 2, '#242426');
    return '<div class="char chair"><svg class="char-art" viewBox="0 0 200 320" preserveAspectRatio="xMidYMax meet" aria-hidden="true" focusable="false">' +
      '<g filter="url(#skcc-rough)">' + s + '</g></svg></div>';
  }

  /* ---------------------------------------------------------------- ink splash */
  function inkSplash(seed) {
    var r = rng(seed == null ? 7 : seed), i, n = 16, pts = [], d = '';
    for (i = 0; i < n; i++) {
      var a = (i / n) * Math.PI * 2, rad = 54 + r() * 14;
      pts.push([100 + Math.cos(a) * rad, 100 + Math.sin(a) * rad]);
    }
    for (i = 0; i < n; i++) {
      var p0 = pts[i], p1 = pts[(i + 1) % n], mx = (p0[0] + p1[0]) / 2, my = (p0[1] + p1[1]) / 2;
      if (i === 0) { var pl = pts[n - 1]; d += 'M' + ((pl[0] + p0[0]) / 2).toFixed(1) + ',' + ((pl[1] + p0[1]) / 2).toFixed(1); }
      d += ' Q' + p0[0].toFixed(1) + ',' + p0[1].toFixed(1) + ' ' + mx.toFixed(1) + ',' + my.toFixed(1);
    }
    d += ' Z';
    var out = '<path d="' + d + '"/>', spikes = 15 + ((r() * 6) | 0);
    for (i = 0; i < spikes; i++) {
      var ang = (i / spikes) * Math.PI * 2 + (r() - .5) * .3, len = 74 + r() * 24, w = .1 + r() * .16;
      var bx = 100 + Math.cos(ang) * 46, by = 100 + Math.sin(ang) * 46;
      var tx = 100 + Math.cos(ang) * len, ty = 100 + Math.sin(ang) * len;
      var lx = 100 + Math.cos(ang - w) * 50, ly = 100 + Math.sin(ang - w) * 50;
      var rx = 100 + Math.cos(ang + w) * 50, ry = 100 + Math.sin(ang + w) * 50;
      var cx = 100 + Math.cos(ang) * (len * .6), cy = 100 + Math.sin(ang) * (len * .6);
      out += '<path d="M' + lx.toFixed(1) + ',' + ly.toFixed(1) + ' Q' + cx.toFixed(1) + ',' + cy.toFixed(1) + ' ' + tx.toFixed(1) + ',' + ty.toFixed(1) +
        ' Q' + cx.toFixed(1) + ',' + cy.toFixed(1) + ' ' + rx.toFixed(1) + ',' + ry.toFixed(1) + ' L' + bx.toFixed(1) + ',' + by.toFixed(1) + ' Z"/>';
      if (r() > .35) {
        var dd = len + 3 + r() * 6;
        out += '<circle cx="' + (100 + Math.cos(ang) * dd).toFixed(1) + '" cy="' + (100 + Math.sin(ang) * dd).toFixed(1) + '" r="' + (1.4 + r() * 2.6).toFixed(1) + '"/>';
      }
    }
    for (i = 0; i < 10; i++) {
      var aa = r() * Math.PI * 2, dr = 64 + r() * 32;
      out += '<circle cx="' + (100 + Math.cos(aa) * dr).toFixed(1) + '" cy="' + (100 + Math.sin(aa) * dr).toFixed(1) + '" r="' + (1 + r() * 3.5).toFixed(1) + '"/>';
    }
    return '<svg class="ink" viewBox="0 0 200 200" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false"><g fill="currentColor">' + out + '</g></svg>';
  }

  /* ---------------------------------------------------------------- theater */
  function curtain(side) {
    var m = side === 'r' ? 'translate(1600 0) scale(-1 1)' : '';
    var shape = 'M-10,0 H380 Q330,240 270,470 Q236,640 274,900 H-10 Z';
    var s = '<g transform="' + m + '"><path d="' + shape + '" fill="url(#skcc-pleat)" stroke="' + K + '" stroke-width="6"/>';
    for (var i = 0; i < 5; i++) {
      var x = 40 + i * 62;
      s += '<path d="M' + x + ',60 Q' + (x + 18 - i * 3) + ',480 ' + (x + 6 + i * 8) + ',900" fill="none" stroke="' + K + '" stroke-width="' + (6 - i * .5) + '" opacity=".55"/>';
    }
    s += '<path d="M380,0 Q330,240 270,470 Q236,640 274,900" fill="none" stroke="' + BD + '" stroke-width="10" opacity=".85"/>' +
      '<path d="M368,10 Q318,240 258,470 Q224,640 262,900" fill="none" stroke="#6b6b70" stroke-width="2.5" opacity=".6"/>' +
      '<path d="M0,420 Q150,400 296,470" fill="none" stroke="#6b6b70" stroke-width="7" opacity=".55"/></g>';
    return s;
  }

  function theater(o) {
    var d = clamp(o && o.darkness != null ? o.darkness : 0, 0, 3) | 0;
    var coneOp = [0.24, 0.18, 0.12, 0.07][d], dim = [0, 0.18, 0.38, 0.58][d], r = rng(11), i, s = '';
    s += '<rect width="1600" height="900" fill="url(#skcc-wall)"/>';
    // distressed wall: faint boards, stains, drips
    for (i = 0; i < 20; i++) s += '<rect x="' + (i * 80) + '" y="0" width="3" height="650" fill="#000" opacity=".22"/>';
    for (i = 0; i < 9; i++) s += '<ellipse cx="' + ((r() * 1300 + 150) | 0) + '" cy="' + ((r() * 450 + 120) | 0) + '" rx="' + ((r() * 70 + 25) | 0) + '" ry="' + ((r() * 120 + 40) | 0) + '" fill="#000" opacity="' + (0.12 + r() * .14).toFixed(2) + '"/>';
    // stage light cone
    s += '<polygon class="cone" points="690,0 910,0 1230,700 370,700" fill="url(#skcc-cone)" opacity="' + coneOp + '"/>';
    // floor boards in perspective
    s += '<polygon points="0,640 1600,640 1600,900 0,900" fill="#141415"/><rect x="0" y="636" width="1600" height="8" fill="#000"/>';
    for (i = -8; i <= 8; i++) s += '<line x1="' + (800 + i * 60) + '" y1="644" x2="' + (800 + i * 260) + '" y2="900" stroke="#000" stroke-width="4" opacity=".7"/>';
    s += '<line x1="0" y1="700" x2="1600" y2="700" stroke="#000" stroke-width="3" opacity=".5"/><line x1="0" y1="770" x2="1600" y2="770" stroke="#000" stroke-width="4" opacity=".5"/>';
    s += '<ellipse cx="800" cy="720" rx="420" ry="46" fill="#fff" opacity="' + (coneOp * .6).toFixed(2) + '"/>';
    // blood stains on the boards grow as the cast shrinks (the only red in the room)
    var stains = [[300, 730, 70, 14], [980, 760, 90, 16], [1260, 700, 60, 11], [620, 790, 50, 10]];
    for (i = 0; i < stains.length; i++) if (i < d + 1) s += '<ellipse cx="' + stains[i][0] + '" cy="' + stains[i][1] + '" rx="' + stains[i][2] + '" ry="' + stains[i][3] + '" fill="' + BD + '" opacity="' + (0.55 + d * .1).toFixed(2) + '" filter="url(#skcc-rough-soft)"/>';
    // curtains + valance
    s += curtain('l') + curtain('r');
    s += '<path d="M0,0 H1600 V70 Q1520,130 1440,70 Q1360,130 1280,70 Q1200,120 1120,70 Q1040,120 960,70 Q880,120 800,70 Q720,120 640,70 Q560,120 480,70 Q400,120 320,70 Q240,130 160,70 Q80,130 0,70 Z" fill="#0b0b0c" stroke="#2a2a2d" stroke-width="4"/>';
    // dim overlay (everything behind the audience)
    if (dim) s += '<rect width="1600" height="900" fill="#000" opacity="' + dim + '"/>';
    // audience silhouettes: fewer heads as the game goes on
    var drop = [0, 0.15, 0.4, 0.65][d];
    s += '<g fill="' + K + '" stroke="#2a2a2d" stroke-width="3">';
    var ar = rng(5);
    for (i = 0; i < 17; i++) {
      var cx = i * 100 - 10 + ((ar() * 30) | 0), cy = 868 + ((ar() * 22) | 0), rr = 38 + ((ar() * 10) | 0);
      if (ar() < drop) continue;
      s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + rr + '"/>';
    }
    s += '</g><rect y="896" width="1600" height="4" fill="' + K + '"/>';
    s += '<rect width="1600" height="900" fill="url(#skcc-vig)"/>';
    return '<div class="theater" data-dark="' + d + '"><svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">' + s + '</svg></div>';
  }

  S.Art = { defs: defs, mask: mask, character: character, emptyChair: emptyChair, inkSplash: inkSplash, theater: theater };
})();
