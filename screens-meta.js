/* screens-meta.js — LEAD. Screens: settings, rounds (continue / start from round N / reset data). */
(function () {
  'use strict';
  var S = (window.SKCC = window.SKCC || {});
  var t = S.t;

  S.Strings.add({
    'meta.settingsTitle': 'Cài đặt',
    'meta.music': 'Nhạc nền',
    'meta.sfx': 'Hiệu ứng',
    'meta.mute': 'Âm thanh',
    'meta.on': 'Bật', 'meta.off': 'Tắt',
    'meta.difficulty': 'Độ khó từ khóa',
    'meta.easy': 'Dễ', 'meta.medium': 'Vừa', 'meta.hard': 'Khó',
    'meta.timer': 'Thời gian thảo luận',
    'meta.timerOff': 'Tắt',
    'meta.reveal': 'Lộ phe người bị loại',
    'meta.revealEnd': 'Khi hết ván', 'meta.revealNow': 'Ngay lập tức',
    'meta.order': 'Thứ tự phát biểu',
    'meta.orderRandom': 'Ngẫu nhiên', 'meta.orderFixed': 'Cố định',
    'meta.back': 'Quay lại',
    'meta.roundsTitle': 'Màn chơi',
    'meta.saved': 'Ván đang lưu',
    'meta.noSave': 'Chưa có ván nào được lưu.',
    'meta.savedInfo': 'Màn {round} · còn {alive}/{players} người · {phase}',
    'meta.continue': 'Tiếp tục',
    'meta.phase.handoff': 'đang chia từ',
    'meta.phase.discussion': 'thảo luận',
    'meta.phase.voting': 'bỏ phiếu',
    'meta.phase.elimination': 'công bố kết quả',
    'meta.startFrom': 'Ván mới, bắt đầu từ màn',
    'meta.newGame': 'Ván mới',
    'meta.played': 'Đã chơi {n} ván',
    'meta.reset': 'Xóa dữ liệu',
    'meta.confirmReset': 'Xóa ván đang lưu, lịch sử và danh sách từ đã dùng? Cài đặt được giữ lại. Không thể hoàn tác.',
    'meta.confirmNew': 'Ván mới sẽ ghi đè ván đang lưu. Tiếp tục?',
    'meta.yes': 'Đồng ý', 'meta.cancel': 'Hủy',
    'meta.resumeFail': 'Không thể tiếp tục ván này.'
  });

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function btn(cls, text) { var b = el('button', 'btn ' + cls, text); b.type = 'button'; return b; }
  function frame(root, title) {
    var th = ''; try { th = S.Art.theater({ darkness: 1 }); } catch (e) { th = ''; }
    root.innerHTML = '<div class="screen meta">' + th + '<div class="meta-wrap"><div class="meta-panel paper"><h2 class="meta-h"></h2><div class="meta-body"></div></div></div></div>';
    root.querySelector('.meta-h').textContent = title;
    return { screen: root.querySelector('.meta'), body: root.querySelector('.meta-body'), panel: root.querySelector('.meta-panel') };
  }
  // App.go is dropped while another transition runs (e.g. curtains still opening): retry briefly so a tap is never lost.
  function nav(id, params, opts, tries) {
    tries = tries === undefined ? 12 : tries;
    return Promise.resolve(S.App.go(id, params, opts)).then(function (ok) {
      if (ok === false && tries > 0) return new Promise(function (r) { setTimeout(r, 150); }).then(function () { return nav(id, params, opts, tries - 1); });
      return ok;
    });
  }
  function goMenu(b) { if (b.dataset.busy) return; b.dataset.busy = '1'; nav('menu', {}, { transition: 'curtain' }); }

  function confirmBox(screen, text, onYes) {
    var ov = el('div', 'meta-confirm');
    var box = el('div', 'paper meta-confirm-box'); box.appendChild(el('p', '', text));
    var row = el('div', 'meta-row-btns');
    var no = btn('', t('meta.cancel')), yes = btn('btn--primary', t('meta.yes'));
    row.appendChild(no); row.appendChild(yes); box.appendChild(row); ov.appendChild(box); screen.appendChild(ov);
    no.addEventListener('click', function () { ov.remove(); });
    yes.addEventListener('click', function () { if (yes.disabled) return; yes.disabled = true; ov.remove(); onYes(); });
  }

  function seg(options, value, onChange) {
    var wrap = el('div', 'meta-seg');
    options.forEach(function (o) {
      var b = btn('btn--small meta-opt', o.label); b.dataset.nosound = '';
      if (o.value === value) b.classList.add('on');
      b.setAttribute('aria-pressed', o.value === value ? 'true' : 'false');
      b.addEventListener('click', function () {
        Array.prototype.forEach.call(wrap.children, function (c) { c.classList.remove('on'); c.setAttribute('aria-pressed', 'false'); });
        b.classList.add('on'); b.setAttribute('aria-pressed', 'true'); onChange(o.value);
      });
      wrap.appendChild(b);
    });
    return wrap;
  }
  function field(label, control) {
    var f = el('div', 'meta-field'); f.appendChild(el('label', 'meta-label', label)); f.appendChild(control); return f;
  }
  function slider(value, onInput, onChange) {
    var r = document.createElement('input'); r.type = 'range'; r.min = 0; r.max = 1; r.step = 0.05; r.value = value; r.className = 'meta-range';
    r.addEventListener('input', function () { onInput(parseFloat(r.value)); });
    r.addEventListener('change', function () { if (onChange) onChange(parseFloat(r.value)); });
    return r;
  }

  /* ---------------------------------------------------------------- SETTINGS */
  S.Screens.register('settings', {
    mount: function (root) {
      var f = frame(root, t('meta.settingsTitle'));
      var cur = S.Storage.getSettings();
      var vol = { music: cur.musicVolume, sfx: cur.sfxVolume, muted: cur.muted };
      try { vol = S.Audio.getVolumes(); } catch (e) { /* ignore */ }
      var grid = el('div', 'meta-grid');
      var save = function (p) { try { S.Storage.setSettings(p); } catch (e) { /* ignore */ } };

      grid.appendChild(field(t('meta.music'), slider(vol.music, function (v) { try { S.Audio.setVolumes({ music: v }); } catch (e) { /* ignore */ } })));
      grid.appendChild(field(t('meta.sfx'), slider(vol.sfx, function (v) { try { S.Audio.setVolumes({ sfx: v }); } catch (e) { /* ignore */ } },
        function () { try { S.Audio.sfx('tap_paper'); } catch (e) { /* ignore */ } })));
      grid.appendChild(field(t('meta.mute'), seg([{ label: t('meta.on'), value: false }, { label: t('meta.off'), value: true }], !!vol.muted, function (m) {
        try { S.Audio.setMuted(m); } catch (e) { /* ignore */ } S.App.refreshMuteIcon();
      })));
      grid.appendChild(field(t('meta.difficulty'), seg([
        { label: t('meta.easy'), value: 'easy' }, { label: t('meta.medium'), value: 'medium' }, { label: t('meta.hard'), value: 'hard' }
      ], cur.difficulty, function (v) { save({ difficulty: v }); })));
      grid.appendChild(field(t('meta.timer'), seg([
        { label: t('meta.timerOff'), value: 0 }, { label: '30s', value: 30 }, { label: '60s', value: 60 }, { label: '90s', value: 90 }
      ], cur.discussionTimer, function (v) { save({ discussionTimer: v }); })));
      grid.appendChild(field(t('meta.reveal'), seg([
        { label: t('meta.revealEnd'), value: 'hidden_until_end' }, { label: t('meta.revealNow'), value: 'immediate' }
      ], cur.roleRevealMode, function (v) { save({ roleRevealMode: v }); })));
      grid.appendChild(field(t('meta.order'), seg([
        { label: t('meta.orderRandom'), value: true }, { label: t('meta.orderFixed'), value: false }
      ], !!cur.randomizeSpeakingOrder, function (v) { save({ randomizeSpeakingOrder: v }); })));
      f.body.appendChild(grid);

      var back = btn('meta-back', t('meta.back'));
      back.addEventListener('click', function () { goMenu(back); });
      f.panel.appendChild(back);
    },
    unmount: function () {}
  });

  /* ------------------------------------------------------------------ ROUNDS */
  S.Screens.register('rounds', {
    mount: function (root) {
      var f = frame(root, t('meta.roundsTitle'));
      var info = null;
      try { info = S.Game.getSavedGameInfo(); } catch (e) { info = null; }
      var hist = []; try { hist = S.Storage.getHistory() || []; } catch (e) { hist = []; }
      var cols = el('div', 'meta-cols');

      // -- saved game
      var c1 = el('div', 'meta-card');
      c1.appendChild(el('h3', 'meta-h3', t('meta.saved')));
      var line = el('p', 'meta-p', info ? t('meta.savedInfo', { round: info.round, alive: info.alive, players: info.players, phase: t('meta.phase.' + info.phase) }) : t('meta.noSave'));
      c1.appendChild(line);
      var cont = btn('btn--primary', t('meta.continue')); cont.disabled = !info;
      cont.addEventListener('click', function () {
        if (cont.disabled) return; cont.disabled = true;
        var r = S.Game.resume();
        if (!r.ok) { S.App.toast(t('meta.resumeFail')); cont.disabled = false; return; }
        nav(r.screen, {}, { transition: 'curtain' });
      });
      c1.appendChild(cont);
      c1.appendChild(el('p', 'meta-p meta-dim', t('meta.played', { n: hist.length })));
      cols.appendChild(c1);

      // -- new game from round N
      var c2 = el('div', 'meta-card');
      c2.appendChild(el('h3', 'meta-h3', t('meta.startFrom')));
      var n = 1;
      var stepper = el('div', 'meta-step');
      var minus = btn('btn--small', '−'), plus = btn('btn--small', '+');
      var num = el('input', 'meta-num'); num.type = 'number'; num.inputMode = 'numeric'; num.min = 1; num.max = 99; num.value = '1';
      var clamp = function () { var v = Math.floor(Number(num.value)); n = isFinite(v) ? Math.min(99, Math.max(1, v)) : 1; num.value = String(n); };
      num.addEventListener('change', clamp);
      minus.addEventListener('click', function () { clamp(); n = Math.max(1, n - 1); num.value = String(n); });
      plus.addEventListener('click', function () { clamp(); n = Math.min(99, n + 1); num.value = String(n); });
      stepper.appendChild(minus); stepper.appendChild(num); stepper.appendChild(plus);
      c2.appendChild(stepper);
      var go = btn('btn--primary', t('meta.newGame'));
      var begin = function () {
        clamp(); S.Game.setStartRound(n);
        nav('factions', {}, { transition: 'ink' });
      };
      go.addEventListener('click', function () {
        if (go.disabled) return; go.disabled = true;
        if (info) {
          go.disabled = false;
          confirmBox(f.screen, t('meta.confirmNew'), function () { go.disabled = true; begin(); });
        } else begin();
      });
      c2.appendChild(go);
      cols.appendChild(c2);
      f.body.appendChild(cols);

      // -- footer
      var foot = el('div', 'meta-foot');
      var reset = btn('btn--small meta-danger', t('meta.reset'));
      reset.addEventListener('click', function () {
        confirmBox(f.screen, t('meta.confirmReset'), function () {
          try {
            var keep = S.Storage.getSettings();
            S.Game.abandon(); S.Storage.resetAll(); S.Storage.setSettings(keep);
          } catch (e) { /* ignore */ }
          nav('rounds', {}, { transition: 'none' });
        });
      });
      var back = btn('btn--small', t('meta.back'));
      back.addEventListener('click', function () { goMenu(back); });
      foot.appendChild(back); foot.appendChild(reset);
      f.panel.appendChild(foot);
    },
    unmount: function () {}
  });
})();
