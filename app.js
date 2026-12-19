/* app.js — LEAD. Boot, screen router, transitions, global input guards, mute button. */
(function () {
  'use strict';
  var S = (window.SKCC = window.SKCC || {});
  var registry = { };
  var current = null, currentId = null, navigating = false, unlocked = false, toastTimer = 0;

  function $(id) { return document.getElementById(id); }

  function swap(id, params) {
    var root = $('screen-root');
    if (current && typeof current.unmount === 'function') { try { current.unmount(); } catch (e) { /* ignore */ } }
    root.replaceChildren();
    root.dataset.screen = id;
    currentId = id;
    current = S.Screens.get(id);
    current.mount(root, params || {});
    if (Object.prototype.hasOwnProperty.call(S.Config.SCREEN_MUSIC, id)) S.Audio.music(S.Config.SCREEN_MUSIC[id]);
  }

  S.App = {
    go: function (id, params, opts) {
      if (!S.Screens.has(id)) { console.error('Unknown screen: ' + id); return Promise.resolve(false); }
      if (navigating) return Promise.resolve(false);
      navigating = true;
      var t = (opts && opts.transition) || 'none';
      var A = S.Anim;
      var run;
      if (t === 'ink' && A && A.inkWipe) run = A.inkWipe(function () { swap(id, params); });
      else if (t === 'curtain' && A && A.curtainsClose) {
        run = A.curtainsClose().then(function () { swap(id, params); return A.curtainsOpen(); });
      } else { try { swap(id, params); } catch (e) { navigating = false; throw e; } run = Promise.resolve(); }
      return Promise.resolve(run).then(function () { navigating = false; return true; },
                                        function () { navigating = false; return false; });
    },
    current: function () { return currentId; },
    refreshMuteIcon: function () { refreshMuteIcon(); },
    toast: function (msg) {
      var el = $('toast'); if (!el) return;
      el.textContent = msg; el.classList.add('show');
      clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.classList.remove('show'); }, 1800);
    },
    boot: function () {
      var defs = $('svg-defs');
      if (defs && S.Art && S.Art.defs) { try { defs.innerHTML = S.Art.defs(); } catch (e) { /* ignore */ } }
      try { S.Audio.init(S.Storage.getSettings()); } catch (e) { /* ignore */ }
      bindGlobal();
      refreshMuteIcon();
      var start = function () { S.App.go('menu', {}, { transition: 'none' }); };
      var p = S.Words && S.Words.load ? S.Words.load() : null;
      if (p && p.then) p.then(start, start); else start();
    }
  };

  function refreshMuteIcon() {
    var b = $('mute-btn'); if (!b) return;
    var muted = false;
    try { muted = !!S.Audio.getVolumes().muted; } catch (e) { /* ignore */ }
    b.textContent = muted ? '🔇' : '🔊';
  }

  function onFirstGesture() {
    if (unlocked) return;
    unlocked = true;
    try { S.Audio.unlock(); } catch (e) { /* ignore */ }
    try { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(function () {}); } catch (e) { /* ignore */ }
  }

  function bindGlobal() {
    document.addEventListener('pointerdown', onFirstGesture, { capture: true });
    document.addEventListener('keydown', onFirstGesture, { capture: true });

    // One click sound for every button (UI modules must not play it).
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button, .btn');
      if (b && !b.disabled && b.getAttribute('aria-disabled') !== 'true' && !b.dataset.nosound) {
        try { S.Audio.sfx('click'); } catch (err) { /* ignore */ }
      }
    });
    $('mute-btn').addEventListener('click', function () {
      try { S.Audio.toggleMute(); } catch (e) { /* ignore */ }
      refreshMuteIcon();
    });

    // Zoom / selection / context menu guards (accessibility-safe: no keyboard blocking).
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (n) {
      document.addEventListener(n, function (e) { e.preventDefault(); });
    });
    document.addEventListener('dblclick', function (e) { e.preventDefault(); });
    document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    document.addEventListener('touchmove', function (e) { if (e.touches && e.touches.length > 1) e.preventDefault(); }, { passive: false });

    // Back-button trap: never let "back" leave the game or reveal an earlier private screen.
    try {
      history.pushState({ skcc: 1 }, '', location.href);
      window.addEventListener('popstate', function () {
        history.pushState({ skcc: 1 }, '', location.href);
        S.App.toast('Dùng nút trong game để quay lại');
      });
    } catch (e) { /* ignore */ }

    document.addEventListener('visibilitychange', function () {
      try { if (document.hidden) S.Audio.suspend(); else S.Audio.resume(); } catch (e) { /* ignore */ }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', S.App.boot);
  else S.App.boot();
})();
