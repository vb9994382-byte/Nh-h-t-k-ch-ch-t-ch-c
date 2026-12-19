/* screens-play.js — W5 (UI-B). Screens: discussion, vote, elimination, ending.
 * Privacy: every in-play screen draws players with Art.character('neutral') only. Faction masks appear solely
 * through Anim.eliminate (when Game.getEliminationInfo().role is non-null) and in the ending lineup. */
(function () {
  'use strict';
  var S = (window.SKCC = window.SKCC || {});

  S.Strings.add({
    'play.round': 'Màn {n}',
    'play.vote': 'VOTE',
    'play.timerLabel': 'Thời gian còn lại',
    'play.timeUp': 'Hết giờ!',
    'play.nextSpeaker': 'Người tiếp theo',
    'play.speakerNow': 'Đang nói: {name}',
    'play.speakerDone': 'Đã nói hết một vòng',
    'play.order': 'Thứ tự nói',
    'play.empty': 'Ghế trống',
    'vote.pass': 'Chuyền máy cho',
    'vote.passName': 'Chuyền máy cho {name}',
    'vote.ready': 'READY',
    'vote.pick': '{name}, hãy chọn người bị loại',
    'vote.confirm': 'Xác nhận',
    'vote.progress': 'Lượt {i}/{n}',
    'vote.runoffTitle': 'Hòa phiếu!',
    'vote.runoffBody': 'Bỏ phiếu lại giữa: {names}',
    'vote.runoffTag': 'Bỏ phiếu lại',
    'vote.continue': 'Tiếp tục',
    'vote.error': 'Không thể ghi nhận phiếu. Thử lại.',
    'elim.title': 'Người bị loại là: {name}',
    'elim.none': 'Không ai bị loại',
    'elim.noneSub': 'Phiếu vẫn hòa. Màn chơi tiếp tục.',
    'elim.tally': 'Kết quả phiếu',
    'elim.votes': '{n} phiếu',
    'elim.role': 'Phe: {role}',
    'elim.continue': 'Tiếp tục',
    'end.innocent': 'Chính diện thắng!',
    'end.spy': 'Gián điệp thắng!',
    'end.outcast': 'Kẻ bị ruồng bỏ thắng!',
    'end.role.innocent': 'Chính diện',
    'end.role.spy': 'Gián điệp',
    'end.role.outcast': 'Kẻ bị ruồng bỏ',
    'end.rounds': 'Sau {n} màn',
    'end.replay': 'Chơi lại',
    'end.menu': 'Về menu',
    'end.exhausted': 'Đã hết cặp từ ở độ khó này. Hãy đổi độ khó hoặc đặt lại từ khóa.',
    'end.rematchFail': 'Không thể bắt đầu ván mới.'
  });

  // app.js (defining SKCC.Screens) loads after this file: register on DOMContentLoaded (runs before App.boot).
  var _reg = [];
  var Screens = { register: function (id, def) { _reg.push([id, def]); } };
  if (S.Screens && S.Screens.register) Screens = S.Screens;
  else {
    var flush = function () { _reg.forEach(function (r) { S.Screens.register(r[0], r[1]); }); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', flush); else flush();
  }

  var t = function (k, v) { return S.t(k, v); };
  function sfx(n) { try { if (S.Audio && S.Audio.sfx) S.Audio.sfx(n); } catch (e) { /* ignore */ } }
  function reduced() { try { return !!(S.Anim && S.Anim.isReducedMotion && S.Anim.isReducedMotion()); } catch (e) { return false; } }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function mk(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function art(kind, seat) { try { return S.Art.character(kind, { variant: seat }); } catch (e) { return ''; } }
  function chair() { try { return S.Art.emptyChair(); } catch (e) { return ''; } }
  function theater(dark) { try { return S.Art.theater({ darkness: dark }); } catch (e) { return '<div class="theater"></div>'; } }
  function darkness() {
    var f = 0;
    try { f = S.Game.getEliminatedFraction() || 0; } catch (e) { /* ignore */ }
    return Math.max(0, Math.min(3, Math.round(f * 3)));
  }
  /** App.go is dropped while another transition runs: retry until it is accepted. */
  function nav(id, params, opts, tries) {
    tries = tries === undefined ? 20 : tries;
    return Promise.resolve(S.App.go(id, params, opts)).then(function (okd) {
      if (okd === false && tries > 0) return new Promise(function (res) { setTimeout(res, 150); }).then(function () { return nav(id, params, opts, tries - 1); });
      return okd;
    });
  }
  function bySeat(a, b) { return a.seat - b.seat; }

  /** Shared layout vars for a row of n slots: one row up to 6, else two tidy rows. */
  function layoutVars(el, n) {
    var pr = n <= 6 ? Math.max(n, 1) : Math.ceil(n / 2);
    el.style.setProperty('--pr', pr);
    el.classList.toggle('sp-two', n > 6);
  }

  /** Build a slot. kind 'neutral' | role | 'chair'. tag 'div' | 'button'. */
  function slot(p, o) {
    o = o || {};
    var e = mk(o.tag || 'div', 'sp-slot');
    if (o.tag === 'button') e.type = 'button';
    e.dataset.pid = p.id;
    var ch = mk('div', 'sp-char');
    var kind = o.kind || 'neutral';
    ch.innerHTML = kind === 'chair' ? chair() : art(kind, p.seat);
    var inner = ch.querySelector('.char');
    if (inner && kind !== 'chair') {
      inner.classList.add('idle');
      inner.style.setProperty('--d', ((p.seat % 5) * -0.37) + 's');
    }
    if (kind === 'chair') e.classList.add('is-empty');
    e.appendChild(ch);
    var nm = mk('div', 'sp-name', p.name);
    e.appendChild(nm);
    if (o.sub) e.appendChild(mk('div', 'sp-sub', o.sub));
    return e;
  }

  function stage(root, dark) {
    root.innerHTML = theater(dark);
    var scr = mk('div', 'screen pl-screen');
    root.appendChild(scr);
    return scr;
  }

  function findPlayer(id) {
    var ps = S.Game.getPublicPlayers() || [];
    for (var i = 0; i < ps.length; i++) if (ps[i].id === id) return ps[i];
    return { id: id, name: '?', seat: 0, alive: false };
  }

  /* ================================================================ DISCUSSION */
  var disc = { timer: 0 };
  Screens.register('discussion', {
    mount: function (root) {
      var G = S.Game;
      var info = G.getRoundInfo();
      var players = (G.getPublicPlayers() || []).slice().sort(bySeat);
      var scr = stage(root, darkness());
      var order = info.speakingOrder || [];
      var orderIdx = {};
      order.forEach(function (id, i) { orderIdx[id] = i; });
      var cur = 0, busy = false;

      var title = mk('div', 'pl-round paper', t('play.round', { n: info.round }));
      scr.appendChild(title);

      var row = mk('div', 'sp-row');
      layoutVars(row, players.length);
      var slots = {};
      players.forEach(function (p) {
        var s = slot(p, { kind: p.alive ? 'neutral' : 'chair' });
        if (p.alive && orderIdx[p.id] !== undefined) {
          var b = mk('div', 'sp-order', String(orderIdx[p.id] + 1));
          b.setAttribute('aria-label', t('play.order') + ' ' + (orderIdx[p.id] + 1));
          s.appendChild(b);
        }
        slots[p.id] = s;
        row.appendChild(s);
      });
      scr.appendChild(row);

      // speaking order highlight (non-blocking)
      var nextBtn = null, speakLbl = mk('div', 'pl-speaker');
      function refreshSpeaker() {
        Object.keys(slots).forEach(function (id) { slots[id].classList.remove('is-speaking'); });
        if (cur < order.length && slots[order[cur]]) {
          slots[order[cur]].classList.add('is-speaking');
          speakLbl.textContent = t('play.speakerNow', { name: findPlayer(order[cur]).name });
          if (nextBtn) nextBtn.textContent = t('play.nextSpeaker') + ' \u25B6';
        } else {
          speakLbl.textContent = t('play.speakerDone');
          if (nextBtn) { nextBtn.disabled = true; }
        }
      }
      var bar = mk('div', 'pl-bar');
      if (order.length > 1) {
        nextBtn = mk('button', 'btn btn--small pl-next');
        nextBtn.type = 'button';
        nextBtn.addEventListener('click', function () { if (cur < order.length) { cur++; refreshSpeaker(); } });
        bar.appendChild(speakLbl);
        bar.appendChild(nextBtn);
      } else if (order.length === 1) {
        cur = 0; bar.appendChild(speakLbl);
      }
      scr.appendChild(bar);
      refreshSpeaker();

      var vote = mk('button', 'btn btn--primary pl-vote', t('play.vote'));
      vote.type = 'button';
      vote.addEventListener('click', function () {
        if (busy) return; busy = true; vote.disabled = true;
        try { G.beginVoting(); } catch (e) { busy = false; vote.disabled = false; return; }
        nav('vote', {}, { transition: 'none' });
      });
      scr.appendChild(vote);

      // timer
      var secs = (info.settings && info.settings.discussionTimer) || 0;
      if (secs > 0) {
        var box = mk('div', 'pl-timer paper');
        box.appendChild(mk('div', 'pl-timer-l', t('play.timerLabel')));
        var val = mk('div', 'pl-timer-v', secs + 's');
        box.appendChild(val);
        scr.appendChild(box);
        var end = Date.now() + secs * 1000, lastShown = -1;
        var tick = function () {
          var left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
          if (left !== lastShown) {
            lastShown = left;
            if (left > 0) {
              val.textContent = left + 's';
              if (left <= 5) { sfx('timer_tick'); box.classList.add('is-low'); }
            } else {
              val.textContent = t('play.timeUp');
              box.classList.remove('is-low'); box.classList.add('is-up');
            }
          }
          if (left <= 0) { clearInterval(disc.timer); disc.timer = 0; }
        };
        clearInterval(disc.timer);
        disc.timer = setInterval(tick, 250);
      }
    },
    unmount: function () { clearInterval(disc.timer); disc.timer = 0; }
  });

  /* ================================================================ VOTE */
  var vs = null;
  function voteUnmountCleanup() {
    if (vs && vs.onVis) document.removeEventListener('visibilitychange', vs.onVis);
    vs = null;
  }
  Screens.register('vote', {
    mount: function (root) {
      var G = S.Game;
      voteUnmountCleanup();
      var scr = stage(root, darkness());
      vs = { scr: scr, busy: false, runoff: false, sel: null, voter: null };
      vs.onVis = function () { if (document.hidden && vs && vs.mode === 'pick') showHandoff(); };
      document.addEventListener('visibilitychange', vs.onVis);

      function clear() { scr.textContent = ''; vs.sel = null; }

      function showHandoff() {
        clear();
        vs.mode = 'handoff'; vs.busy = false;
        var v = G.getCurrentVoter();
        if (!v) { finish(); return; }
        vs.voter = v;
        var box = mk('div', 'vt-card paper');
        if (vs.runoff) box.appendChild(mk('div', 'vt-tag', t('vote.runoffTag')));
        box.appendChild(mk('div', 'vt-pass', t('vote.pass')));
        box.appendChild(mk('div', 'vt-name', v.name));
        box.appendChild(mk('div', 'vt-prog', t('vote.progress', { i: v.index + 1, n: v.total })));
        var ready = mk('button', 'btn btn--primary vt-ready', t('vote.ready'));
        ready.type = 'button';
        ready.addEventListener('click', function () {
          if (vs.busy) return; vs.busy = true; ready.disabled = true;
          sfx('ready_chime');
          showPick();
        });
        var wrap = mk('div', 'vt-center');
        wrap.appendChild(box); wrap.appendChild(ready);
        scr.appendChild(wrap);
      }

      function showPick() {
        clear();
        vs.mode = 'pick'; vs.busy = false;
        var v = vs.voter;
        var targets = (G.getVoteTargets(v.id) || []).slice().sort(bySeat);
        scr.appendChild(mk('div', 'pl-round paper vt-head', t('vote.pick', { name: v.name })));
        var row = mk('div', 'sp-row vt-row');
        layoutVars(row, targets.length);
        var confirm = mk('button', 'btn btn--primary pl-vote vt-confirm', t('vote.confirm'));
        confirm.type = 'button'; confirm.disabled = true;
        targets.forEach(function (p) {
          var s = slot(p, { tag: 'button' });
          s.setAttribute('aria-pressed', 'false');
          s.addEventListener('click', function () {
            if (vs.busy) return;
            vs.sel = p.id;
            Array.prototype.forEach.call(row.children, function (c) {
              var on = c === s; c.classList.toggle('is-sel', on); c.setAttribute('aria-pressed', on ? 'true' : 'false');
            });
            confirm.disabled = false;
          });
          row.appendChild(s);
        });
        scr.appendChild(row);
        confirm.addEventListener('click', function () {
          if (vs.busy || !vs.sel) return;
          vs.busy = true;
          var target = vs.sel, voterId = vs.voter.id;
          var res;
          try { res = G.castVote(voterId, target); } catch (e) { res = { ok: false }; }
          // conceal immediately, whatever the outcome
          clear();
          if (!res || !res.ok) {
            sfx('error'); S.App.toast(t('vote.error')); showHandoff(); return;
          }
          sfx('vote_submit');
          if (res.done) finish(); else showHandoff();
        });
        scr.appendChild(confirm);
      }

      function showNotice(title, body, cb) {
        clear(); vs.mode = 'notice'; vs.busy = false;
        var box = mk('div', 'vt-card paper');
        box.appendChild(mk('div', 'vt-name', title));
        box.appendChild(mk('div', 'vt-body', body));
        var go = mk('button', 'btn btn--primary vt-ready', t('vote.continue'));
        go.type = 'button';
        go.addEventListener('click', function () { if (vs.busy) return; vs.busy = true; go.disabled = true; cb(); });
        var wrap = mk('div', 'vt-center');
        wrap.appendChild(box); wrap.appendChild(go);
        scr.appendChild(wrap);
      }

      function finish() {
        clear(); vs.mode = 'resolving';
        var r;
        try { r = G.resolveVotes(); } catch (e) { r = null; }
        if (!r) { S.App.toast(t('vote.error')); showHandoff(); return; }
        if (r.status === 'tie') {
          vs.runoff = true;
          var names = (r.tiedIds || []).map(function (id) { return findPlayer(id).name; }).join(', ');
          showNotice(t('vote.runoffTitle'), t('vote.runoffBody', { names: names }), showHandoff);
        } else if (r.status === 'no_elimination') {
          nav('elimination', { tally: r.tally || null, noElimination: true }, { transition: 'curtain' });
        } else {
          nav('elimination', { tally: r.tally || null, playerId: r.playerId }, { transition: 'ink' });
        }
      }

      var ph = null;
      try { ph = G.getPhase(); } catch (e) { /* ignore */ }
      if (ph !== 'voting') { try { G.beginVoting(); } catch (e) { /* ignore */ } }
      showHandoff();
    },
    unmount: voteUnmountCleanup
  });

  /* ================================================================ ELIMINATION */
  var el = { alive: true };
  Screens.register('elimination', {
    mount: function (root, params) {
      params = params || {};
      var G = S.Game;
      var info = G.getEliminationInfo() || {};
      var none = !!(info.noElimination || params.noElimination);
      var dark = darkness();
      root.innerHTML = theater(dark);
      var scr = mk('div', 'screen pl-screen el-screen' + (none ? ' el-none' : ''));
      root.appendChild(scr);
      el.alive = true;
      var busy = false;
      var cont = mk('button', 'btn btn--primary el-continue', t('elim.continue') + ' \u25B6');
      cont.type = 'button'; cont.disabled = true;
      var charEl = null;

      if (none) {
        var box = mk('div', 'el-plate paper el-plate--none');
        box.appendChild(mk('div', 'el-title', t('elim.none')));
        box.appendChild(mk('div', 'el-sub', t('elim.noneSub')));
        var c0 = mk('div', 'el-center'); c0.appendChild(box); scr.appendChild(c0);
        cont.disabled = false;
      } else {
        scr.appendChild(mk('div', 'el-burst'));
        var me = findPlayer(info.id);
        var stageEl = mk('div', 'el-stage');
        var ch = mk('div', 'sp-char el-char');
        ch.innerHTML = art('neutral', me.seat);
        var inner = ch.querySelector('.char'); if (inner) inner.classList.add('idle');
        charEl = ch;
        stageEl.appendChild(ch);
        var plate = mk('div', 'el-plate paper');
        plate.appendChild(mk('div', 'el-title', t('elim.title', { name: info.name })));
        var roleLbl = null;
        if (info.role) {
          roleLbl = mk('div', 'el-role', t('elim.role', { role: t('end.role.' + info.role) }));
          roleLbl.style.visibility = 'hidden';
          plate.appendChild(roleLbl);
        }
        stageEl.appendChild(plate);
        scr.appendChild(stageEl);

        // optional anonymous tally (counts only)
        var tally = params.tally;
        if (tally && typeof tally === 'object') {
          var ids = Object.keys(tally).filter(function (k) { return tally[k] > 0; });
          if (ids.length) {
            ids.sort(function (a, b) { return tally[b] - tally[a]; });
            var tb = mk('div', 'el-tally paper');
            tb.appendChild(mk('div', 'el-tally-h', t('elim.tally')));
            ids.forEach(function (id) {
              var r = mk('div', 'el-tally-r');
              r.appendChild(mk('span', 'el-tally-n', findPlayer(id).name));
              r.appendChild(mk('span', 'el-tally-c', t('elim.votes', { n: tally[id] })));
              tb.appendChild(r);
            });
            scr.appendChild(tb);
          }
        }

        var done = function () {
          if (!el.alive) return;
          if (roleLbl) roleLbl.style.visibility = '';
          cont.disabled = false;
        };
        var p;
        try { p = S.Anim.eliminate(charEl, { role: info.role || null }); } catch (e) { p = null; }
        Promise.resolve(p).then(done, done);
        setTimeout(done, 4500); // safety net
      }
      scr.appendChild(cont);

      cont.addEventListener('click', function () {
        if (busy) return; busy = true; cont.disabled = true;
        var next = null;
        var go = function () {
          var r;
          try { r = G.proceedAfterElimination(); } catch (e) { r = null; }
          next = r && r.next;
          if (next === 'ending') nav('ending', {}, { transition: 'ink' });
          else if (next === 'discussion') nav('discussion', {}, { transition: 'curtain' });
          else { busy = false; cont.disabled = false; }
        };
        if (charEl && S.Anim && S.Anim.emptyChair) {
          var q; try { q = S.Anim.emptyChair(charEl); } catch (e) { q = null; }
          Promise.resolve(q).then(go, go);
        } else go();
      });
    },
    unmount: function () { el.alive = false; }
  });

  /* ================================================================ ENDING */
  var en = { alive: true };
  Screens.register('ending', {
    mount: function (root) {
      var G = S.Game;
      en.alive = true;
      var data = G.getEndingData();
      var winner = data && data.winner;
      var dark = 3;
      root.innerHTML = theater(dark);
      var scr = mk('div', 'screen pl-screen en-screen en-' + (winner || 'none'));
      root.appendChild(scr);
      if (!data) { nav('menu', {}, { transition: 'ink' }); return; }
      var fx = mk('div', 'en-fx');
      scr.appendChild(fx);

      var players = (data.players || []).slice().sort(bySeat);
      var ui = mk('div', 'en-ui hidden');
      var head = mk('div', 'en-head paper', t('end.' + winner));
      ui.appendChild(head);
      var sub = mk('div', 'en-sub', t('end.rounds', { n: data.round }));
      ui.appendChild(sub);
      var row = mk('div', 'sp-row en-row');
      layoutVars(row, players.length);
      players.forEach(function (p) {
        var s = slot(p, { kind: p.role, sub: t('end.role.' + p.role) });
        s.classList.add('en-' + p.role);
        if (!p.alive) s.classList.add('is-dead');
        row.appendChild(s);
      });
      ui.appendChild(row);

      var msg = mk('div', 'en-msg');
      var btns = mk('div', 'en-btns');
      var replay = mk('button', 'btn btn--primary', t('end.replay')); replay.type = 'button';
      var menu = mk('button', 'btn', t('end.menu')); menu.type = 'button';
      btns.appendChild(replay); btns.appendChild(menu);
      ui.appendChild(msg); ui.appendChild(btns);
      scr.appendChild(ui);

      var busy = false;
      replay.addEventListener('click', function () {
        if (busy) return; busy = true; replay.disabled = menu.disabled = true;
        var r;
        try { r = G.rematch(); } catch (e) { r = { ok: false, error: 'ERR' }; }
        if (r && r.ok) { nav('handoff', {}, { transition: 'ink' }); return; }
        msg.textContent = (r && r.error === 'WORDS_EXHAUSTED') ? t('end.exhausted') : t('end.rematchFail');
        msg.classList.add('is-on');
        menu.disabled = false; // replay stays disabled: nothing to replay
        busy = false;
      });
      menu.addEventListener('click', function () {
        if (busy) return; busy = true; replay.disabled = menu.disabled = true;
        try { G.abandon(); } catch (e) { /* ignore */ }
        nav('menu', {}, { transition: 'ink' });
      });

      var shown = false;
      var show = function () {
        if (shown || !en.alive) return; shown = true;
        fx.classList.add('is-back');
        ui.classList.remove('hidden');
        ui.classList.add('is-in');
      };
      var p;
      try { p = S.Anim.ending(winner, fx, { players: data.players }); } catch (e) { p = null; }
      Promise.resolve(p).then(show, show);
      setTimeout(show, 8000); // safety net
    },
    unmount: function () { en.alive = false; }
  });
})();
