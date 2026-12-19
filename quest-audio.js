/* Shared Quest and Free Play audio transport, extracted from the two
 * original Quest controllers; do not reintroduce a parallel narrator. */
(function(root,factory){var api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;else root.QuestAudio=api;})(typeof window==='undefined'?globalThis:window,function(window){
'use strict';
function create(options){
  var state={cancelPlayback:null,speechToken:0,audioCtx:null,clipBuffers:{},clipLoads:{},clipSources:[],audioProven:false,audioDegraded:false,audioDegradedShown:false,sequenceClipFailed:false,sequenceSpeechFailed:false,audioNeverStarted:false,loadFailed:false,clipMissingAt:{},spritesReady:false,spriteRetryTimer:null,spriteRetryDelay:1000,unlockPromise:null,unlockRefused:false,unlockSettled:false};
  var CountingNumbers=window.CountingNumbers, CountingPlan=window.CountingPlan;
  function updateSoundToggle(){if(options.updateSoundToggle)return options.updateSoundToggle.apply(null,arguments);}
  function paintStatus(){if(options.paintStatus)return options.paintStatus.apply(null,arguments);}
  function cancelSpokenLine(){if(options.cancelSpokenLine)return options.cancelSpokenLine.apply(null,arguments);}
  function clearEmphasis(){if(options.clearEmphasis)return options.clearEmphasis.apply(null,arguments);}
  function emphasize(){if(options.emphasize)return options.emphasize.apply(null,arguments);}
  var RESUME_WAIT_MS = 800;  // background unlock attempt bound; never awaited by a move
  /* Audio may not stall a child's game: a fragment gets a small
   * total budget to actually START (unlock + load + speech start
   * share it), inside the existing counting cadence. Fetch/decode/
   * retry continue in the background and narration recovers at the
   * next sequence boundary; a started clip is bounded by its real
   * duration plus a margin, never an arbitrary cutoff. */
  var START_BUDGET_MS = 250;
  var ACQUIRE_GRACE_MS = 150;
  var WATCHDOG_MARGIN_MS = 750;
  var MISSING_RETRY_MS = 60000; // genuine 404s are not hammered

  function ensureAudioCtx() {
    try {
      var Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      if (!state.audioCtx || state.audioCtx.state === 'closed') state.audioCtx = new Ctor();
      return state.audioCtx;
    } catch (e) { return null; }
  }

  function unlockAudio() {
    /* A context that was running can be interrupted later (iOS
     * route change, lock, call): the cached unlock must not be
     * trusted then, or every later fragment sees a non-running
     * context and falls back to device speech. Re-resume. */
    if (state.audioCtx && state.audioCtx.state === 'running') state.unlockRefused = false;
    if (state.unlockPromise && state.audioCtx && state.audioCtx.state !== 'running' &&
        state.unlockSettled && !state.unlockRefused) {
      state.unlockPromise = null;
    }
    if (state.unlockPromise) return state.unlockPromise;
    if (state.unlockRefused) return Promise.resolve(state.audioCtx);
    state.unlockSettled = false;
    var attempt = (async function () {
      var ctx = ensureAudioCtx();
      if (!ctx) return null;
      if (ctx.state !== 'running') {
        try {
          await Promise.race([ctx.resume(), new Promise(function (res) { setTimeout(res, RESUME_WAIT_MS); })]);
        } catch (e) {}
      }
      return ctx;
    })().then(function (ctx) {
      if (state.unlockPromise !== attempt) return ctx; // superseded attempt
      state.unlockSettled = true;
      if (!ctx || ctx.state !== 'running') state.unlockRefused = true;
      else warmClips();
      return ctx;
    }, function () {
      if (state.unlockPromise === attempt) {
        state.unlockPromise = null; state.unlockSettled = true; state.unlockRefused = true;
      }
      return null;
    });
    state.unlockPromise = attempt;
    return state.unlockPromise;
  }

  function resetUnlock() { state.unlockRefused = false; state.unlockPromise = null; state.unlockSettled = false; }

  function warmClips() { if (state.audioCtx && state.audioCtx.state === 'running') preloadClips(); }

  function waitFor(promise, ms) {
    return Promise.race([promise, new Promise(function (res) { setTimeout(function () { res(null); }, ms); })]);
  }

  function markProven() {
    state.audioProven = true; state.audioDegraded = false;
    state.audioDegradedShown = false; state.audioNeverStarted = false;
    updateSoundToggle();
    paintStatus();
  }

  function markDegraded() {
    state.audioDegradedShown = true;
    if (state.audioDegraded) { updateSoundToggle(); return; }
    state.audioDegraded = true;
    if (options.isSoundOn()) scheduleSpriteRetry();
    updateSoundToggle();
  }

  function stopSpeech() {
    if (state.spriteRetryTimer) { clearTimeout(state.spriteRetryTimer); state.spriteRetryTimer = null; }
    state.speechToken++;
    cancelSpokenLine();
    if ('speechSynthesis' in window) { try { window.speechSynthesis.cancel(); } catch (e) {} }
    state.clipSources.forEach(function (s) { try { s.stop(); } catch (e) {} });
    state.clipSources = [];
    if (state.cancelPlayback) state.cancelPlayback();
    clearEmphasis();
  }

  function spritesDecoded() {
    var files = window.CountingNumbers && CountingNumbers.files;
    return !!(files && state.clipBuffers['boy:' + files.boy] &&
      state.clipBuffers['girl:' + files.girl]);
  }

  function anyDecoded() {
    for (var k in state.clipBuffers) if (state.clipBuffers[k]) return true;
    return false;
  }

  function preloadClips() {
    if (typeof fetch !== 'function') return [];
    var ctx = ensureAudioCtx();
    if (!ctx || ctx.state === 'closed') return [];
    var loads = ['boy', 'girl'].map(function (kind) {
      return loadClip(ctx, kind, 'numbers');
    });
    ['boy', 'girl'].forEach(function (kind) {
      loadClip(ctx, kind, 'victory-got-it');
      loadClip(ctx, kind, 'victory-answer-is');
    });
    Promise.all(loads).then(function () {
      if (spritesDecoded()) {
        state.spritesReady = true; state.audioDegradedShown = false;
        state.loadFailed = false;
        state.spriteRetryDelay = 1000;
        if (state.spriteRetryTimer) { clearTimeout(state.spriteRetryTimer); state.spriteRetryTimer = null; }
        updateSoundToggle(); paintStatus();
      } else {
        state.loadFailed = true;
        if (options.isSoundOn()) scheduleSpriteRetry();
        updateSoundToggle();
      }
    });
    return loads;
  }

  function scheduleSpriteRetry() {
    if (state.spriteRetryTimer || spritesDecoded() || !options.isSoundOn()) return;
    state.spriteRetryTimer = setTimeout(function () {
      state.spriteRetryTimer = null;
      if (!options.isSoundOn() || spritesDecoded()) return;
      state.spriteRetryDelay = Math.min(state.spriteRetryDelay * 2, 15000);
      preloadClips();
    }, state.spriteRetryDelay);
  }

  function retrySpritesNow() {
    if (spritesDecoded() && !state.audioDegradedShown) return;
    if (state.spriteRetryTimer) { clearTimeout(state.spriteRetryTimer); state.spriteRetryTimer = null; }
    state.spriteRetryDelay = 1000;
    preloadClips();
  }

  function sliceNumberClip(ctx, kind, value) {
    var manifest = window.CountingNumbers;
    var entry = manifest && manifest[kind] && manifest[kind][value];
    var files = manifest && manifest.files;
    var sprite = files && files[kind] &&
      state.clipBuffers[kind + ':' + files[kind]];
    if (!entry || !sprite) return null;
    var key = kind + ':num-' + value;
    if (state.clipBuffers[key]) return state.clipBuffers[key];
    var rate = sprite.sampleRate;
    var start = Math.max(0, Math.floor(entry[0] * rate));
    var length = Math.min(sprite.length - start,
      Math.ceil(entry[1] * rate));
    if (length <= 0) return null;
    try {
      var slice = ctx.createBuffer(sprite.numberOfChannels, length, rate);
      for (var ch = 0; ch < sprite.numberOfChannels; ch++) {
        slice.copyToChannel(
          sprite.getChannelData(ch).subarray(start, start + length), ch);
      }
      state.clipBuffers[key] = slice;
      return slice;
    } catch (e) { return null; }
  }

  function loadNumberClip(ctx, kind, value) {
    var manifest = window.CountingNumbers;
    if (!manifest || !manifest[kind] || !manifest[kind][value]) {
      return Promise.resolve(null);
    }
    return loadClip(ctx, kind, 'numbers').then(function (sprite) {
      return sprite ? sliceNumberClip(ctx, kind, value) : null;
    }).catch(function () { return null; });
  }

  function loadClip(ctx, kind, frag) {
    if (frag === 'numbers') {
      /* Content-hashed sprite filename from the manifest, so a
       * regenerated sprite never pairs stale bytes with new
       * offsets. */
      var files = window.CountingNumbers && CountingNumbers.files;
      if (files && files[kind]) frag = files[kind];
    }
    if (frag.indexOf('num-') === 0) {
      var cached = state.clipBuffers[kind + ':' + frag];
      if (cached) return Promise.resolve(cached);
      return loadNumberClip(ctx, kind, Number(frag.slice(4)));
    }
    var key = kind + ':' + frag;
    if (state.clipBuffers[key] === false &&
        Date.now() - (state.clipMissingAt[key] || 0) > MISSING_RETRY_MS) {
      delete state.clipBuffers[key]; delete state.clipMissingAt[key];
    }
    if (state.clipBuffers[key] !== undefined) return Promise.resolve(state.clipBuffers[key]);
    if (state.clipLoads[key]) return state.clipLoads[key];
    if (typeof fetch !== 'function') return Promise.resolve(null);
    function fetchBuffer() {
      return fetch('audio/' + kind + '/' + frag + '.mp3').then(function (r) {
        if (!r.ok) {
          /* Only a genuine 404/410 is a missing asset. 5xx/429/
           * 403/version-skew responses are transient and retry. */
          var e = new Error('clip fetch ' + r.status + ' ' + key);
          e.missing = r.status === 404 || r.status === 410;
          e.status = r.status;
          throw e;
        }
        return r.arrayBuffer();
      });
    }
    var early = window.QuestClipPreload &&
      window.QuestClipPreload.take(kind, frag);
    var fetched = early ? early.then(function (result) {
      if (result && result.buffer) return result.buffer;
      if (result && result.missing) {
        var e = new Error('missing clip ' + key); e.missing = true; throw e;
      }
      /* A transient early-fetch failure gets one direct retry here;
       * it is not cached as a missing clip. */
      return fetchBuffer();
    }) : fetchBuffer();
    var loadTimeout = new Promise(function (_, reject) {
      setTimeout(function () { reject(new Error('clip load timeout')); }, 12000);
    });
    state.clipLoads[key] = Promise.race([fetched.then(function (buf) {
      return ctx.decodeAudioData(buf);
    }), loadTimeout])
    .then(function (decoded) { delete state.clipLoads[key]; state.clipBuffers[key] = decoded; return decoded; })
    .catch(function (err) {
      delete state.clipLoads[key];
      // Only a real HTTP miss is cached as missing. A transient
      // network/decode failure clears the entry, so the next tap
      // retries instead of staying silent until refresh.
      if (err && err.missing && frag.indexOf('numbers-') !== 0) {
        state.clipBuffers[key] = false; state.clipMissingAt[key] = Date.now();
      }
      return null;
    });
    return state.clipLoads[key];
  }

  /* Synchronous buffer for a fragment, slicing numbers from a
   * decoded sprite; null when it is not already in hand. */
  function fragmentBuffer(kind, frag) {
    var ctx = state.audioCtx;
    if (!ctx) return null;
    return state.clipBuffers[kind + ':' + frag] ||
      (frag.indexOf('num-') === 0
        ? sliceNumberClip(ctx, kind, Number(frag.slice(4)))
        : null);
  }

  /* Bounded preflight for a multi-clip sentence (victory): all
   * clips must be in hand within the grace, or none of them play
   * — never an incomplete or stale sentence, never a long wait.
   * Loads continue in the background either way. */
  function prepareFragments(pairs, graceMs) {
    if (!options.isSoundOn()) return Promise.resolve(false);
    var ctx = ensureAudioCtx();
    if (!ctx || ctx.state === 'closed') return Promise.resolve(false);
    unlockAudio();
    var loads = pairs.map(function (pair) {
      return loadClip(ctx, pair[0], pair[1]);
    });
    return waitFor(Promise.all(loads), graceMs || START_BUDGET_MS)
      .then(function () {
        return pairs.every(function (pair) {
          return !!fragmentBuffer(pair[0], pair[1]);
        });
      });
  }

  /* One fragment. Resolves {started, failed} — failed means the
   * caller must silence the rest of its sequence. Acquisition
   * (unlock/load/decode/speech-start) shares one small start
   * budget; background fetch/retry carry on regardless, and a
   * late success can never sound because finish() is terminal. */
  function playFragment(p, frag, token) {
    if (!options.isSoundOn() || token !== state.speechToken) {
      return Promise.resolve({ started: false, failed: true, cancelled: true });
    }
    return new Promise(function (resolve) {
      var finished = false, started = false, src = null, utterance = null;
      var watchdog = null, startTimer = null;
      var deadline = Date.now() + START_BUDGET_MS;
      function remaining() { return Math.max(0, deadline - Date.now()); }
      function finish(failed, abort) {
        if (finished) return;
        finished = true;
        if (watchdog) clearTimeout(watchdog);
        if (startTimer) clearTimeout(startTimer);
        if (abort) {
          if (src) { try { src.stop(); } catch (e) {} }
          if (utterance && window.speechSynthesis) {
            try { window.speechSynthesis.cancel(); } catch (e) {}
          }
        }
        if (src) {
          try { src.disconnect(); } catch (e) {}
          state.clipSources = state.clipSources.filter(function (x) { return x !== src; });
        }
        if (state.cancelPlayback === cancelThis) state.cancelPlayback = null;
        clearEmphasis();
        resolve({ started: started, failed: !!failed });
      }
      function cancelThis() { finish(true, true); }
      state.cancelPlayback = cancelThis;
      function failToStart() {
        state.audioNeverStarted = true;
        state.sequenceSpeechFailed = true;
        markDegraded();
        finish(true, true);
      }
      function markStarted(expectedMs) {
        if (started || finished) return;
        started = true;
        if (startTimer) clearTimeout(startTimer);
        /* Completion bound from the clip's real duration (or a
         * word-length estimate for device speech) plus a margin:
         * healthy long words finish naturally, a hung source is
         * actually stopped instead of holding the game. */
        watchdog = setTimeout(function () {
          state.sequenceSpeechFailed = true;
          markDegraded();
          finish(true, true);
        }, Math.max(300, expectedMs || 0) + WATCHDOG_MARGIN_MS);
        markProven();
        if (p.onStart) { try { p.onStart(); } catch (e) {} }
      }
      function speechFallback() {
        if (p.noSpeechFallback || !window.speechSynthesis ||
            typeof window.SpeechSynthesisUtterance !== 'function') {
          failToStart();
          return;
        }
        try {
          var text = window.CountingPlan
            ? CountingPlan.numberWord(p.value) : String(p.value);
          utterance = new window.SpeechSynthesisUtterance(text);
          var vs = pickVoices();
          utterance.lang = 'en-US'; utterance.rate = 0.88;
          utterance.pitch = (p.kind === 'boy' ? 0.9 : 1.15) *
            Math.pow(2, (p.detuneCents || 0) / 1200);
          if (vs[p.kind]) utterance.voice = vs[p.kind];
          utterance.onstart = utterance.onboundary = function () {
            if (!finished) { markStarted(1000 + text.length * 100); emphasize(p, frag); }
          };
          utterance.onend = function () { finish(false, false); };
          utterance.onerror = function () {
            if (!started) { failToStart(); } else finish(true, true);
          };
          startTimer = setTimeout(function () {
            if (!started && !finished) failToStart();
          }, remaining());
          window.speechSynthesis.speak(utterance);
        } catch (e) { failToStart(); }
      }
      function playBuffer(ctx, buffer) {
        try {
          src = ctx.createBufferSource(); src.buffer = buffer;
          var detuneCents = typeof p.detuneCents === 'number'
            ? p.detuneCents : (p.countSide === 'left' ? 70 : -50);
          try { if (src.detune) src.detune.value = detuneCents; } catch (e) {}
          var out = ctx.destination;
          try {
            if (ctx.createStereoPanner) {
              var panner = ctx.createStereoPanner();
              panner.pan.value = typeof p.pan === 'number' ? p.pan
                : (p.countSide === 'left' ? -0.4 : 0.4);
              panner.connect(ctx.destination);
              out = panner;
            }
          } catch (e) {}
          if (p.gain && ctx.createGain) {
            var gainNode = ctx.createGain(); gainNode.gain.value = p.gain;
            src.connect(gainNode); gainNode.connect(out);
          } else src.connect(out);
          state.clipSources.push(src);
          src.onended = function () { finish(false, false); };
          src.start();
          var rate = Math.pow(2, detuneCents / 1200);
          markStarted((buffer.duration || 0) * 1000 / rate);
          emphasize(p, frag);
        } catch (e) { finish(true, true); }
      }
      (async function () {
        var ctx = state.audioCtx, buffer = null;
        var degradedPath = state.audioDegraded || state.sequenceClipFailed;
        if (!degradedPath) {
          /* Kick unlock + load off in the background, then wait
           * only the small acquire grace for them. */
          ctx = ensureAudioCtx();
          var load = ctx && ctx.state !== 'closed'
            ? loadClip(ctx, p.kind, frag) : Promise.resolve(null);
          var unlock = unlockAudio();
          await waitFor(Promise.all([load, unlock]),
            Math.min(ACQUIRE_GRACE_MS, remaining()));
          ctx = state.audioCtx;
        }
        if (finished || !options.isSoundOn() || token !== state.speechToken) {
          finish(true, true); return;
        }
        if (ctx && ctx.state === 'running') buffer = fragmentBuffer(p.kind, frag);
        if (buffer && ctx && ctx.state === 'running') {
          playBuffer(ctx, buffer);
          return;
        }
        /* Not in hand in time: do not pay acquisition again for
         * every remaining word, keep retrying in the background,
         * and let bounded device speech try to start in budget. */
        state.sequenceClipFailed = true;
        if (options.isSoundOn()) scheduleSpriteRetry();
        if (state.audioDegraded) { finish(true, false); return; }
        speechFallback();
      })();
    });
  }

  function pickVoices() {
    if (!('speechSynthesis' in window)) return { boy: null, girl: null };
    var all = window.speechSynthesis.getVoices().filter(function (v) {
      return v.lang && v.lang.toLowerCase().indexOf('en') === 0;
    });
    if (!all.length) all = window.speechSynthesis.getVoices();
    function pick(rx, fallback) {
      for (var i = 0; i < all.length; i++) if (rx.test(all[i].name)) return all[i];
      return fallback;
    }
    var boy = pick(/daniel|alex|fred|james|david|guy|george|google us english/i, all[0] || null);
    var girl = pick(/samantha|victoria|karen|moira|zira|susan|aria|jenny|google uk english female/i,
      all.filter(function (v) { return v !== boy; })[0] || boy);
    return { boy: boy, girl: girl };
  }

  function beginMove(){if(state.unlockRefused)resetUnlock();state.audioDegraded=false;state.sequenceClipFailed=false;state.sequenceSpeechFailed=false;if(options.isSoundOn()){unlockAudio();warmClips();}}
  /* One sound-state model for Explore and both Solves: saved
   * preference (options.isSoundOn) and parent policy
   * (options.isSoundAllowed) are separate from operational
   * availability. Loading tap hurries (Matt, 2026-12-19); it
   * never mutes. Ready tap mutes; unavailable tap retries. */
  function soundState(){
    if(options.isSoundAllowed&&!options.isSoundAllowed())return 'off';
    if(!options.isSoundOn())return 'off';
    if(state.audioDegradedShown)return 'unavailable';
    if(state.audioProven||spritesDecoded()||state.spritesReady)return 'ready';
    return 'loading';
  }
  var SOUND_LABELS={off:'Sound off — tap to turn on',loading:'Getting sound ready — tap to hurry',ready:'Sound on — tap to turn off',unavailable:'Sound unavailable — tap to retry'};
  function paintSoundButton(btn,iconHtml){
    if(!btn)return soundState();
    var st=soundState();
    btn.hidden=!!(options.isSoundAllowed&&!options.isSoundAllowed());
    btn.dataset.soundState=st;
    btn.setAttribute('aria-label',SOUND_LABELS[st]);
    btn.setAttribute('aria-pressed',String(st!=='off'));
    btn.classList.toggle('ready',st==='loading');
    var icon=(st==='off'||st==='unavailable')?'controls/sound-off':'controls/sound-on';
    var html=iconHtml?iconHtml(icon):null;
    if(html)btn.innerHTML=html;
    return st;
  }
  /* Tap handling shared by all three games. Returns 'hurry',
   * 'retry', 'mute' or 'unmute' so the caller can persist a
   * preference change only when one actually happened. */
  function soundTap(){
    var st=soundState();
    if(st==='loading'){resetUnlock();unlockAudio();retrySpritesNow();updateSoundToggle();return 'hurry';}
    if(st==='unavailable'){state.audioDegraded=false;state.audioDegradedShown=false;state.audioNeverStarted=false;resetUnlock();unlockAudio();retrySpritesNow();updateSoundToggle();return 'retry';}
    return st==='ready'?'mute':'unmute';
  }
  return {state:state,beginMove:beginMove,ensureAudioCtx:ensureAudioCtx,unlockAudio:unlockAudio,resetUnlock:resetUnlock,warmClips:warmClips,waitFor:waitFor,markProven:markProven,markDegraded:markDegraded,stopSpeech:stopSpeech,spritesDecoded:spritesDecoded,anyDecoded:anyDecoded,preloadClips:preloadClips,scheduleSpriteRetry:scheduleSpriteRetry,retrySpritesNow:retrySpritesNow,sliceNumberClip:sliceNumberClip,loadNumberClip:loadNumberClip,loadClip:loadClip,playFragment:playFragment,pickVoices:pickVoices,fragmentBuffer:fragmentBuffer,prepareFragments:prepareFragments,soundState:soundState,paintSoundButton:paintSoundButton,soundTap:soundTap,START_BUDGET_MS:START_BUDGET_MS};
}
return {create:create};
});
