/* screens-setup.js — W4. Screens: menu, factions, names, handoff. */
(function () {
  'use strict';
  var S = (window.SKCC = window.SKCC || {});
  var C = S.Config;

  S.Strings.add({
    'menu.start': 'BẮT ĐẦU',
    'menu.settings': 'CÀI ĐẶT',
    'menu.rounds': 'MÀN CHƠI',
    'menu.soon': 'Sắp có',
    'setup.factionsTitle': 'Chọn số lượng nhân vật',
    'setup.innocent': 'Chính diện',
    'setup.spy': 'Gián điệp',
    'setup.outcast': 'Kẻ bị ruồng bỏ',
    'setup.total': 'Tổng {n} người',
    'setup.totalLabel': 'Tổng số người',
    'setup.continue': 'Tiếp tục',
    'setup.back': 'Quay lại',
    'setup.namesTitle': 'Nhập tên người chơi',
    'setup.placeholder': 'Người chơi {n}',
    'setup.begin': 'Bắt đầu',
    'setup.namesHint': 'Nhập tên cho tất cả người chơi.',
    'setup.exhausted': 'Đã dùng hết các cặp từ ở mức độ này. Đặt lại danh sách từ đã dùng và thử lại?',
    'setup.resetRetry': 'Đặt lại & thử lại',
    'setup.cancel': 'Hủy',
    'setup.error': 'Không thể bắt đầu ván chơi. Hãy thử lại.',
    'handoff.name': 'Tên: {name}',
    'handoff.ready': 'Sẵn sàng chưa?',
    'handoff.readyBtn': 'READY',
    'handoff.ok': 'OK',
    'handoff.okHint': '(Nhấn OK để tiếp tục)',
    'handoff.noWord': 'Không có từ nào được giao',
    'handoff.progress': '{i}/{n}',
    'handoff.pass': 'Chỉ người này được nhìn màn hình'
  });

  var t = S.t;
  // app.js (which defines SKCC.Screens) loads AFTER this file: defer registration to DOMContentLoaded (runs before app.js boot).
  var _reg = [];
  var Screens = { register: function (id, def) { _reg.push([id, def]); } };
  function flush() { _reg.forEach(function (r) { S.Screens.register(r[0], r[1]); }); }
  if (S.Screens && S.Screens.register) Screens = S.Screens;
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', flush);
  else setTimeout(flush, 0);
  var lastCounts = null, lastNames = null;

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function btn(cls, text) {
    var b = el('button', 'btn ' + cls, text);
    b.type = 'button';
    return b;
  }
  function theater(d) { try { return S.Art.theater({ darkness: d || 0 }); } catch (e) { return ''; } }
  function charHTML(kind, variant, idle, delay) {
    var h = '';
    try { h = S.Art.character(kind, { variant: variant || 0 }); } catch (e) { h = ''; }
    if (idle) h = h.replace('class="char ', 'style="--d:' + (delay || 0) + 's" class="char idle ');
    return h;
  }
  function sfx(n) { try { S.Audio.sfx(n); } catch (e) { /* ignore */ } }
  function reduced() { try { return S.Anim.isReducedMotion(); } catch (e) { return false; } }
  function build(root, cls, darkness) {
    root.innerHTML = '<div class="screen su ' + cls + '">' + theater(darkness) +
      '<div class="su-wrap"><div class="su-stage"></div></div></div>';
    return root.querySelector('.su-stage');
  }

  /* ================================================================ MENU */
  var menuTimers = [];
  function titleSVG() {
    return '<svg class="su-title" viewBox="0 0 700 200" role="img" aria-label="' + t('common.title') + '">' +
      '<defs><filter id="su-rough" x="-5%" y="-10%" width="110%" height="130%">' +
      '<feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="4" result="n"/>' +
      '<feDisplacementMap in="SourceGraphic" in2="n" scale="7" xChannelSelector="R" yChannelSelector="G"/></filter></defs>' +
      '<g filter="url(#su-rough)" font-family="Pangolin, \'Patrick Hand\', \'Comic Sans MS\', cursive" font-weight="700" stroke-linejoin="round" paint-order="stroke">' +
      '<text x="10" y="82" font-size="86" fill="#f2efe8" stroke="#000" stroke-width="9" textLength="670" lengthAdjust="spacingAndGlyphs" transform="rotate(-2 350 60)">SÂN KHẤU KỊCH</text>' +
      '<text x="70" y="182" font-size="104" fill="#c4161c" stroke="#000" stroke-width="9" textLength="560" lengthAdjust="spacingAndGlyphs" transform="rotate(-2 350 150)">CHẾT CHÓC</text>' +
      '<g fill="#8f1010"><path d="M120 190 q4 0 4 8 q0 6 -4 6 q-4 0 -4 -6z"/><path d="M290 192 q5 0 5 12 q0 8 -5 8 q-5 0 -5 -8z"/><path d="M470 190 q4 0 4 9 q0 6 -4 6 q-4 0 -4 -6z"/><path d="M560 188 q3 0 3 7 q0 5 -3 5 q-3 0 -3 -5z"/></g></g></svg>';
  }
  var ICONS = {
    play: '<svg class="su-ico" viewBox="0 0 24 24"><path d="M5 3 L21 12 L5 21Z" fill="currentColor"/></svg>',
    gear: '<svg class="su-ico" viewBox="-12 -12 24 24"><circle r="9" fill="none" stroke="currentColor" stroke-width="4" stroke-dasharray="3.5 3.5"/><circle r="7" fill="currentColor"/><circle r="3" fill="#d9d4c7"/></svg>',
    list: '<svg class="su-ico" viewBox="0 0 24 24"><path d="M9 6h13M9 12h13M9 18h13" stroke="currentColor" stroke-width="3" fill="none"/><circle cx="3.5" cy="6" r="2" fill="currentColor"/><circle cx="3.5" cy="12" r="2" fill="currentColor"/><circle cx="3.5" cy="18" r="2" fill="currentColor"/></svg>'
  };

  Screens.register('menu', {
    mount: function (root) {
      var st = build(root, 'su-menu', 0);
      st.innerHTML =
        titleSVG() +
        '<div class="su-sub">' + t('common.subtitle') + '</div>' +
        '<div class="su-slogan">' + t('common.slogan') + '</div>' +
        '<div class="su-trio"></div>' +
        '<div class="su-menu-btns"></div>';
      var trio = st.querySelector('.su-trio');
      var kinds = ['innocent', 'spy', 'outcast'];
      var slots = kinds.map(function (k, i) {
        var s = el('div', 'su-slot su-slot--' + i);
        s.innerHTML = charHTML(k, 0, true, i * 0.4);
        trio.appendChild(s);
        return s;
      });
      var box = st.querySelector('.su-menu-btns');
      var start = btn('btn--primary su-mbtn', '');
      start.innerHTML = ICONS.play + '<span>' + t('menu.start') + '</span>';
      try { S.Game.setStartRound(1); } catch (e) { /* ignore */ }
      var set = btn('su-mbtn', '');
      set.innerHTML = ICONS.gear + '<span>' + t('menu.settings') + '</span>';
      var cont = btn('su-mbtn', '');
      cont.innerHTML = ICONS.list + '<span>' + t('menu.rounds') + '</span>';
      [start, set, cont].forEach(function (b) { box.appendChild(b); });
      var busy = false;
      start.addEventListener('click', function () {
        if (busy) return; busy = true;
        S.App.go('factions', {}, { transition: 'ink' }).then(function () { busy = false; });
      });
      set.addEventListener('click', function () { if (busy) return; busy = true; S.App.go('settings', {}, { transition: 'curtain' }).then(function () { busy = false; }); });
      cont.addEventListener('click', function () { if (busy) return; busy = true; S.App.go('rounds', {}, { transition: 'curtain' }).then(function () { busy = false; }); });

      if (!reduced()) {
        var order = 0;
        menuTimers.push(setInterval(function () {
          order = (order + 1) % 3;
          trio.classList.add('su-blur');
          setTimeout(function () {
            slots.forEach(function (s, i) { s.innerHTML = charHTML(kinds[(i + order) % 3], 0, true, i * 0.4); });
            trio.classList.remove('su-blur'); trio.classList.add('su-glitch');
            setTimeout(function () { trio.classList.remove('su-glitch'); }, 350);
          }, 260);
        }, 5200));
      }
    },
    unmount: function () { menuTimers.forEach(clearInterval); menuTimers = []; }
  });

  /* ================================================================ FACTIONS */
  Screens.register('factions', {
    mount: function (root, params) {
      var st = build(root, 'su-factions', 0);
      var counts = (params && params.counts) || lastCounts || S.Game.defaultCounts(C.MIN_PLAYERS);
      counts = { innocent: counts.innocent, spy: counts.spy, outcast: counts.outcast };
      var keys = ['innocent', 'spy', 'outcast'];
      st.innerHTML = '<h2 class="su-h su-fh">' + t('setup.factionsTitle') + '</h2><div class="su-cols"></div>' +
        '<div class="su-side paper"><div class="su-total"></div><div class="su-tstep"></div><div class="su-err" aria-live="polite"></div></div>';
      var cols = st.querySelector('.su-cols'), refs = {};
      keys.forEach(function (k, i) {
        var c = el('div', 'su-col');
        c.innerHTML = '<div class="su-figure">' + charHTML(k, 0, true, i * 0.4) + '</div>';
        c.appendChild(el('div', 'su-flabel paper', t('setup.' + k)));
        var row = el('div', 'su-stepper');
        var m = btn('su-sq', '−'), n = el('span', 'su-num', '0'), p = btn('su-sq', '+');
        m.setAttribute('aria-label', '− ' + t('setup.' + k)); p.setAttribute('aria-label', '+ ' + t('setup.' + k));
        row.append(m, n, p); c.appendChild(row); cols.appendChild(c);
        refs[k] = { n: n, m: m, p: p };
        m.addEventListener('click', function () { counts[k] = Math.max(0, counts[k] - 1); update(); });
        p.addEventListener('click', function () { counts[k] = Math.min(C.MAX_PLAYERS, counts[k] + 1); update(); });
      });
      var side = st.querySelector('.su-side');
      var tm = btn('su-sq su-sq--s', '−'), tp = btn('su-sq su-sq--s', '+');
      tm.setAttribute('aria-label', '− ' + t('setup.totalLabel')); tp.setAttribute('aria-label', '+ ' + t('setup.totalLabel'));
      st.querySelector('.su-tstep').append(tm, tp);
      var cont = btn('btn--primary su-go', t('setup.continue') + ' ▶');
      var back = btn('btn--small su-back', '◀ ' + t('setup.back'));
      st.appendChild(cont); st.appendChild(back);
      var totalEl = st.querySelector('.su-total'), errEl = st.querySelector('.su-err');
      function total() { return counts.innocent + counts.spy + counts.outcast; }
      function jump(d) {
        var n = Math.max(C.MIN_PLAYERS, Math.min(C.MAX_PLAYERS, total() + d));
        counts = S.Game.defaultCounts(n); update();
      }
      tm.addEventListener('click', function () { jump(-1); });
      tp.addEventListener('click', function () { jump(1); });
      function update() {
        var v = S.Game.validateCounts(counts);
        keys.forEach(function (k) {
          refs[k].n.textContent = counts[k];
          refs[k].m.disabled = counts[k] <= 0; refs[k].p.disabled = counts[k] >= C.MAX_PLAYERS;
        });
        totalEl.textContent = t('setup.total', { n: total() });
        tm.disabled = total() <= C.MIN_PLAYERS; tp.disabled = total() >= C.MAX_PLAYERS;
        errEl.textContent = v.ok ? '' : v.errors.map(function (e) { return e.message; }).join(' ');
        cont.disabled = !v.ok;
      }
      var busy = false;
      cont.addEventListener('click', function () {
        if (busy || cont.disabled) return; busy = true;
        lastCounts = { innocent: counts.innocent, spy: counts.spy, outcast: counts.outcast };
        S.App.go('names', { counts: lastCounts }, { transition: 'none' }).then(function () { busy = false; });
      });
      back.addEventListener('click', function () {
        if (busy) return; busy = true;
        lastCounts = { innocent: counts.innocent, spy: counts.spy, outcast: counts.outcast };
        S.App.go('menu', {}, { transition: 'ink' }).then(function () { busy = false; });
      });
      update();
    },
    unmount: function () {}
  });

  /* ================================================================ NAMES */
  function clean(s) { return String(s).trim().replace(/\s+/g, ' '); }

  Screens.register('names', {
    mount: function (root, params) {
      var counts = (params && params.counts) || lastCounts || S.Game.defaultCounts(C.MIN_PLAYERS);
      var n = counts.innocent + counts.spy + counts.outcast;
      var names = [], touched = [];
      for (var i = 0; i < n; i++) {
        names.push(lastNames && lastNames.length === n ? lastNames[i] : ''); touched.push(false);
      }
      var st = build(root, 'su-names', 0);
      st.innerHTML = '<div class="su-fig2">' + charHTML('neutral', 0, true, 0) + '</div>' +
        '<div class="su-form paper"><h2 class="su-h">' + t('setup.namesTitle') + '</h2>' +
        '<div class="su-fields ' + (n > 5 ? 'two' : '') + '"></div><div class="su-err" aria-live="polite"></div></div>';
      var fields = st.querySelector('.su-fields'), errEl = st.querySelector('.su-err'), inputs = [];
      for (var j = 0; j < n; j++) {
        (function (idx) {
          var row = el('label', 'su-field');
          row.appendChild(el('span', 'su-fn', (idx + 1) + '.'));
          var inp = document.createElement('input');
          inp.type = 'text'; inp.autocomplete = 'off'; inp.autocapitalize = 'words'; inp.spellcheck = false;
          inp.placeholder = t('setup.placeholder', { n: idx + 1 }); inp.value = names[idx];
          inp.enterKeyHint = idx === n - 1 ? 'done' : 'next';
          row.appendChild(inp); fields.appendChild(row); inputs.push(inp);
          inp.addEventListener('input', function () { names[idx] = inp.value; touched[idx] = true; update(); });
          inp.addEventListener('blur', function () { touched[idx] = true; update(); });
          inp.addEventListener('focus', function () { setTimeout(function () { try { inp.scrollIntoView({ block: 'nearest' }); } catch (e) { /* ignore */ } }, 250); });
          inp.addEventListener('keydown', function (e) {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            if (idx < n - 1) inputs[idx + 1].focus(); else { inp.blur(); if (!go.disabled) go.click(); }
          });
        })(j);
      }
      var go = btn('btn--primary su-go', t('setup.begin') + ' ▶');
      var back = btn('btn--small su-back', '◀ ' + t('setup.back'));
      st.appendChild(go); st.appendChild(back);
      var dlg = null, busy = false;

      function update() {
        lastNames = names.slice();
        var v = S.Game.validateNames(names);
        var shown = null;
        inputs.forEach(function (inp, i) { inp.parentNode.classList.remove('bad'); });
        v.errors.forEach(function (e) {
          if (e.code === 'EMPTY' && !touched[e.index]) return;
          if (!touched[e.index] && e.code !== 'DUPLICATE') return;
          inputs[e.index].parentNode.classList.add('bad');
          if (!shown) shown = (e.index + 1) + '. ' + e.message;
        });
        var anyEmpty = v.errors.some(function (e) { return e.code === 'EMPTY'; });
        errEl.textContent = shown || (anyEmpty ? t('setup.namesHint') : '');
        go.disabled = !v.ok;
      }

      function confirmDialog(text, okText, cancelText) {
        return new Promise(function (resolve) {
          dlg = el('div', 'su-dialog');
          var box = el('div', 'paper su-dbox');
          box.appendChild(el('p', '', text));
          var r = el('div', 'su-drow');
          var a = btn('btn--primary', okText), b = btn('', cancelText);
          r.append(a, b); box.appendChild(r); dlg.appendChild(box); st.appendChild(dlg);
          function done(v) { if (dlg) { dlg.remove(); dlg = null; } resolve(v); }
          a.addEventListener('click', function () { done(true); });
          b.addEventListener('click', function () { done(false); });
        });
      }

      function start() {
        var res = S.Game.newGame({ counts: counts, names: names.map(clean) });
        if (res && res.ok) {
          return S.App.go('handoff', {}, { transition: 'curtain' });
        }
        if (res && res.error === 'WORDS_EXHAUSTED') {
          var diff = (res.details && res.details.difficulty) || (S.Storage.getSettings() || {}).difficulty;
          return confirmDialog(t('setup.exhausted'), t('setup.resetRetry'), t('setup.cancel')).then(function (yes) {
            if (!yes) return false;
            try { S.Words.resetUsed(diff); } catch (e) { /* ignore */ }
            return start();
          });
        }
        S.App.toast(t('setup.error'));
        return false;
      }
      go.addEventListener('click', function () {
        if (busy || go.disabled) return; busy = true;
        Promise.resolve(start()).then(function () { busy = false; }, function () { busy = false; });
      });
      back.addEventListener('click', function () {
        if (busy) return; busy = true;
        S.App.go('factions', { counts: counts }, { transition: 'none' }).then(function () { busy = false; });
      });
      update();
    },
    unmount: function () {}
  });

  /* ================================================================ HANDOFF */
  var hoVis = null;
  Screens.register('handoff', {
    mount: function (root) {
      var st = build(root, 'su-handoff', 0);
      st.innerHTML = '<div class="su-fig2 ho-fig"></div><div class="ho-main">' +
        '<div class="ho-name"></div><div class="ho-prog"></div>' +
        '<div class="paper ho-card"></div><div class="ho-hint"></div>' +
        '<button type="button" class="btn btn--primary ho-btn" data-nosound="1"></button></div>';
      var fig = st.querySelector('.ho-fig'), nameEl = st.querySelector('.ho-name'), progEl = st.querySelector('.ho-prog'),
        card = st.querySelector('.ho-card'), hint = st.querySelector('.ho-hint'), button = st.querySelector('.ho-btn');
      var player = null, state = 'ready', busy = false, gen = 0, word = null;

      function finishAll() {
        busy = true; state = 'done';
        try { S.Game.startRound(); } catch (e) { /* ignore */ }
        return S.App.go('discussion', {}, { transition: 'curtain' });
      }
      function renderReady() {
        gen++; state = 'ready'; word = null;
        card.textContent = ''; hint.textContent = '';
        player = S.Game.getHandoffPlayer();
        if (!player) { finishAll(); return; }
        fig.innerHTML = charHTML('neutral', player.index, true, 0);
        nameEl.textContent = t('handoff.name', { name: player.name });
        progEl.textContent = t('handoff.progress', { i: player.index + 1, n: player.total });
        card.appendChild(el('div', 'ho-q', t('handoff.ready')));
        card.appendChild(el('div', 'ho-sub', t('handoff.pass')));
        button.textContent = t('handoff.readyBtn'); button.classList.remove('hidden');
        button.disabled = false; busy = false;
      }
      function onReady() {
        if (busy || state !== 'ready' || !player) return;
        busy = true; button.disabled = true;
        var my = ++gen, id = player.id;
        sfx('ready_chime');
        var info = S.Game.getPrivateInfo(id);
        if (!info) { S.App.toast(t('setup.error')); renderReady(); return; }
        state = 'word';
        card.textContent = ''; card.classList.remove('ho-card--q');
        var w = el('div', info.hasWord ? 'ho-word' : 'ho-word ho-word--none', info.hasWord ? info.word : t('handoff.noWord'));
        word = info.hasWord ? info.word : null;
        card.appendChild(w);
        button.classList.add('hidden');
        Promise.resolve(S.Anim.paperReveal(card)).then(function () {
          if (my !== gen) return;
          hint.textContent = t('handoff.okHint');
          button.textContent = t('handoff.ok'); button.classList.remove('hidden'); button.disabled = false;
          busy = false;
        });
      }
      function onOk() {
        if (busy || state !== 'word') return;
        busy = true; button.disabled = true; state = 'wiping';
        var my = ++gen, id = player.id;
        hint.textContent = '';
        Promise.resolve(S.Anim.paperWipe(card)).then(function () {
          card.textContent = '';
          if (word && root.textContent.indexOf(word) >= 0) {
            card.replaceChildren(); st.querySelectorAll('.ho-word').forEach(function (x) { x.remove(); });
          }
          word = null;
          var next = S.Game.advanceHandoff(id);
          if (next === null) finishAll(); else renderReady();
        });
      }
      button.addEventListener('click', function () { if (state === 'ready') onReady(); else if (state === 'word') onOk(); });

      hoVis = function () {
        if (document.hidden && (state === 'word' || state === 'wiping')) {
          if (state === 'wiping') return; // wipe in progress already clears it
          card.textContent = ''; word = null; renderReady();
        }
      };
      document.addEventListener('visibilitychange', hoVis);
      renderReady();
    },
    unmount: function () {
      if (hoVis) { document.removeEventListener('visibilitychange', hoVis); hoVis = null; }
    }
  });
})();
