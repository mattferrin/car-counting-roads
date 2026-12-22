/* Counting Play voice — spoken place-value narration for addition-play.html.
 * Reuses the recorded clips in audio/boy|girl/, the same clips
 * Addition Quest and Cancellation Quest speak from. No new recordings.
 *
 * Voice mapping is FIXED BY SIDE, exactly like the Quests: the left
 * (blue) side speaks with the boy recordings, the right (gold) side
 * with the girl recordings, in both themes.
 *
 * planMove(state, kind, amount) plans one move from the POST-move
 * state: entry announces only the left side, exit only the right, a
 * transfer announces left then right. A ten-unit action says the
 * resulting number of tens; a one-unit action says the resulting
 * number of ones, including zero — only that place is counted.
 * Amounts other than 1 and 10 plan nothing.
 *
 * Canonical-or-silent, like the shared Quest/Explore transport:
 * a move voices only when every fragment's recording is decoded
 * and the context is actually running within a short bounded
 * grace; otherwise the move counts visually in silence, loading
 * continues in the background, and the next move voices. Device
 * speech is never substituted for a missing recording — including
 * the "ten tens" edge, for which the shared clip set (tens 0-9)
 * has no recording, so that fragment stays silent. Each side
 * waits for the previous source's actual onended event; the
 * highlight turns on at source start and clears when it ends. A
 * duration-derived watchdog stops a stuck source and reports a
 * retry. stop() releases playback without changing the mute
 * preference; only setSound changes it. The narrator never
 * touches storage: the caller owns the stored preference
 * (game.js reads/writes 'cp-sound').
 */
(function (root) {
  'use strict';

  var WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
  var CLIP_FRAGS = ['tens-0', 'tens-1', 'tens-2', 'tens-3', 'tens-4', 'tens-5', 'tens-6', 'tens-7', 'tens-8', 'tens-9',
    'ones-0', 'ones-1', 'ones-2', 'ones-3', 'ones-4', 'ones-5', 'ones-6', 'ones-7', 'ones-8', 'ones-9'];
  var ACQUIRE_GRACE_MS = 250;

  function placeWord(place, count) {
    if (place === 'tens') return count === 1 ? 'ten' : 'tens';
    return count === 1 ? 'one' : 'ones';
  }

  /* One move -> the ordered fragments to speak. state is POST-move. */
  function planMove(state, kind, amount) {
    if (amount !== 1 && amount !== 10) return [];
    var sides = kind === 'entry' ? ['blue'] : kind === 'exit' ? ['gold'] : ['blue', 'gold'];
    var place = amount === 10 ? 'tens' : 'ones';
    return sides.map(function (side) {
      var count = amount === 10 ? Math.floor(state[side] / 10) : state[side] % 10;
      return { side: side, kind: side === 'blue' ? 'boy' : 'girl', count: count, place: place, text: WORDS[count] + ' ' + placeWord(place, count) };
    });
  }

  function createNarrator(deps) {
    deps = deps || {};
    var win = deps.root || root;
    var soundOn = true;
    if (deps.soundOn !== undefined) soundOn = !!deps.soundOn;
    else if (win.localStorage) { try { soundOn = win.localStorage.getItem('cp-sound') !== 'off'; } catch (e) {} }
    var speechToken = 0;
    var audioCtx = null;
    var clipBuffers = {};   // "audio/boy/tens-8.mp3" -> AudioBuffer
    var clipLoads = {};     // in-flight fetch/decode shared by preload and playback
    var clipSources = [];   // live buffer sources, so stop() can cut them
    var cancelPlayback = null;
    var cancelWaiters = []; // pending acquire waits stop() must release
    var retryTimer = null;  // background recovery after a silent move
    var highlight = typeof deps.highlight === 'function' ? deps.highlight : function () {};
    var clear = typeof deps.clear === 'function' ? deps.clear : function () {};
    var onSoundChange = typeof deps.onSoundChange === 'function' ? deps.onSoundChange : function () {};
    var setT = typeof win.setTimeout === 'function' ? function (fn, ms) { return win.setTimeout(fn, ms); } : setTimeout;
    var clearT = typeof win.clearTimeout === 'function' ? function (id) { return win.clearTimeout(id); } : clearTimeout;

    /* (Re)create the AudioContext when missing OR closed; resume
     * whenever it is not running. Decoding needs no gesture and
     * no running context; only playback does. */
    function ensureAudioCtx() {
      try {
        var Ctor = win.AudioContext || win.webkitAudioContext;
        if (!Ctor) return null;
        if (!audioCtx || audioCtx.state === 'closed') audioCtx = new Ctor();
        if (audioCtx.state !== 'running') { try { var r = audioCtx.resume(); if (r && r.catch) r.catch(function () {}); } catch (e) {} }
        return audioCtx;
      } catch (e) { return null; }
    }

    function stop() {
      speechToken++;
      clipSources.forEach(function (s) { try { s.stop(); } catch (e) {} });
      clipSources = [];
      if (cancelPlayback) cancelPlayback();
      cancelWaiters.splice(0).forEach(function (res) { res(); });
      clear();
    }

    function setSound(v) {
      soundOn = !!v;
      if (!soundOn) stop();
      return soundOn;
    }

    function clipPath(item) {
      return 'audio/' + item.kind + '/' + item.place + '-' + item.count + '.mp3';
    }

    function loadClip(ctx, item) {
      var path = clipPath(item);
      if (clipBuffers[path] !== undefined) return Promise.resolve(clipBuffers[path]);
      if (clipLoads[path]) return clipLoads[path];
      if (typeof win.fetch !== 'function') return Promise.resolve(null);
      clipLoads[path] = Promise.resolve().then(function () { return win.fetch(path); }).then(function (r) {
        if (!r.ok) throw new Error('missing clip ' + path);
        return r.arrayBuffer();
      }).then(function (buf) { return ctx.decodeAudioData(buf); })
        .then(function (decoded) { delete clipLoads[path]; clipBuffers[path] = decoded; return decoded; })
        .catch(function () { delete clipLoads[path]; return null; });
      return clipLoads[path];
    }

    /* Fetch + decode every known clip in the background, reusing
     * in-flight loads; a failed clip is retried by the next
     * preload/move, never cached as missing. */
    function preload() {
      if (typeof win.fetch !== 'function') return;
      var ctx = ensureAudioCtx();
      if (!ctx) return;
      ['boy', 'girl'].forEach(function (kind) {
        CLIP_FRAGS.forEach(function (frag) {
          loadClip(ctx, { kind: kind, place: frag.split('-')[0], count: Number(frag.split('-')[1]) });
        });
      });
    }

    /* Bounded wait that stop() can release at once. */
    function waitBounded(promise, ms) {
      return new Promise(function (resolve) {
        var done = false;
        var timer = setT(function () { finish(); }, ms);
        function finish() {
          if (done) return;
          done = true;
          clearT(timer);
          cancelWaiters = cancelWaiters.filter(function (r) { return r !== finish; });
          resolve();
        }
        cancelWaiters.push(finish);
        Promise.resolve(promise).then(finish, finish);
      });
    }

    /* One recorded fragment, in its voice. Resolves immediately
     * when muted, stale, or not already in hand — the move-level
     * preflight in speakMove is what decides canonical-or-silent,
     * so a fragment here never waits on a download and never
     * substitutes another voice. */
    function playFragment(item, token) {
      if (!soundOn || token !== speechToken) return Promise.resolve();
      var ctx = audioCtx;
      var buffer = item.count <= 9 ? clipBuffers[clipPath(item)] : null;
      if (!ctx || ctx.state !== 'running' || !buffer) return Promise.resolve();
      return new Promise(function (resolve) {
        var finished = false, src = null;
        var expectedMs = buffer.duration ? buffer.duration * 1000 : 8000;
        var watchdog = setT(function () {
          // Failure recovery only, not synchronization. Stop the
          // stuck source before releasing the queue so it cannot
          // overlap the next phrase, and offer a sound retry. The
          // stored preference is untouched.
          soundOn = false;
          onSoundChange(false, true);
          finish(true);
        }, Math.max(300, expectedMs) + 750);
        function finish(abort) {
          if (finished) return;
          finished = true;
          clearT(watchdog);
          if (abort && src) { try { src.stop(); } catch (e) {} }
          if (src) { try { src.disconnect(); } catch (e) {} clipSources = clipSources.filter(function (s) { return s !== src; }); }
          cancelPlayback = null;
          clear();
          resolve();
        }
        cancelPlayback = function () { finish(true); };
        try {
          src = ctx.createBufferSource(); src.buffer = buffer;
          src.connect(ctx.destination); clipSources.push(src);
          src.onended = function () { finish(false); };
          src.start(); highlight(item);
        } catch (e) { finish(true); }
      });
    }

    async function speakMove(state, kind, amount) {
      var token = speechToken;
      var plan = planMove(state, kind, amount);
      if (!soundOn || !plan.length) { clear(); return; }
      /* Sequence boundary: acquire every fragment's recording
       * (and the unlock) inside one bounded grace. All ready and
       * playable, or this move is silent and the next one voices
       * — never one recorded side alternating with a substitute,
       * and never a stale fragment sounding late. */
      var ctx = ensureAudioCtx();
      var loads = plan.map(function (item) {
        return ctx && item.count <= 9
          ? loadClip(ctx, item) : Promise.resolve(null);
      });
      if (ctx && ctx.state !== 'running') {
        try { loads.push(ctx.resume()); } catch (e) {}
      }
      await waitBounded(Promise.all(loads), ACQUIRE_GRACE_MS);
      if (!soundOn || token !== speechToken) { clear(); return; }
      var ready = ctx && ctx.state === 'running' && plan.every(function (item) {
        return item.count <= 9 && !!clipBuffers[clipPath(item)];
      });
      if (!ready) {
        /* Recovery continues independently on a timer (never an
         * immediate refetch storm); the next move also retries. */
        if (!retryTimer) {
          retryTimer = setT(function () {
            retryTimer = null;
            if (soundOn) preload();
          }, 1000);
        }
        clear();
        return;
      }
      for (var i = 0; i < plan.length; i++) {
        if (!soundOn || token !== speechToken) break;
        await playFragment(plan[i], token);
      }
      clear();
    }

    return {
      isOn: function () { return soundOn; },
      setSound: setSound,
      stop: stop,
      preload: preload,
      unlock: function () { if (soundOn) ensureAudioCtx(); },
      speakMove: speakMove,
      playFragment: playFragment,
      _buffers: clipBuffers
    };
  }

  var api = { planMove: planMove, createNarrator: createNarrator };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CountingVoice = api;
})(typeof window === 'undefined' ? globalThis : window);
