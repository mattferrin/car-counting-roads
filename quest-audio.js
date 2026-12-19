/* Shared Quest and Free Play audio transport, extracted from the two
 * original Quest controllers; do not reintroduce a parallel narrator. */
(function(root,factory){var api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;else root.QuestAudio=api;})(typeof window==='undefined'?globalThis:window,function(window){
'use strict';
function create(options){
  var state={cancelPlayback:null,speechToken:0,audioCtx:null,clipBuffers:{},clipLoads:{},clipSources:[],audioProven:false,audioDegraded:false,audioDegradedShown:false,sequenceClipFailed:false,audioNeverStarted:false,spritesReady:false,spriteRetryTimer:null,spriteRetryDelay:1000,unlockPromise:null,unlockRefused:false,unlockSettled:false};
  var CountingNumbers=window.CountingNumbers, CountingPlan=window.CountingPlan;
  function updateSoundToggle(){if(options.updateSoundToggle)return options.updateSoundToggle.apply(null,arguments);}
  function paintStatus(){if(options.paintStatus)return options.paintStatus.apply(null,arguments);}
  function cancelSpokenLine(){if(options.cancelSpokenLine)return options.cancelSpokenLine.apply(null,arguments);}
  function clearEmphasis(){if(options.clearEmphasis)return options.clearEmphasis.apply(null,arguments);}
  function emphasize(){if(options.emphasize)return options.emphasize.apply(null,arguments);}
  var RESUME_WAIT_MS = 800;  // longest an unlock may hold up narration
  var LOAD_WAIT_MS = 20000;  // a tap waits generously for its sprite: loading must never become silence
  var START_WAIT_MS = 2500;  // longest a fragment waits to actually start
  var WATCHDOG_MS = 8000;    // last resort only, for audio that started but never ended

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
    state.audioProven = true; state.audioDegraded = false; state.spritesReady = true;
    state.audioDegradedShown = false; state.audioNeverStarted = false;
    updateSoundToggle();
    paintStatus();
  }

  function markDegraded() {
    state.audioDegradedShown = true;
    if (state.audioDegraded) { updateSoundToggle(); return; }
    state.audioDegraded = true;
    updateSoundToggle();
  }

  function stopSpeech() {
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
        state.spriteRetryDelay = 1000;
        if (state.spriteRetryTimer) { clearTimeout(state.spriteRetryTimer); state.spriteRetryTimer = null; }
        updateSoundToggle(); paintStatus();
      } else if (options.isSoundOn()) {
        scheduleSpriteRetry();
      }
    });
    return loads;
  }

  function scheduleSpriteRetry() {
    if (state.spriteRetryTimer || state.spritesReady || !options.isSoundOn()) return;
    state.spriteRetryTimer = setTimeout(function () {
      state.spriteRetryTimer = null;
      if (!options.isSoundOn() || state.spritesReady) return;
      state.spriteRetryDelay = Math.min(state.spriteRetryDelay * 2, 15000);
      preloadClips();
    }, state.spriteRetryDelay);
  }

  function retrySpritesNow() {
    if (state.spritesReady) return;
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
    if (state.clipBuffers[key] !== undefined) return Promise.resolve(state.clipBuffers[key]);
    if (state.clipLoads[key]) return state.clipLoads[key];
    if (typeof fetch !== 'function') return Promise.resolve(null);
    function fetchBuffer() {
      return fetch('audio/' + kind + '/' + frag + '.mp3').then(function (r) {
        if (!r.ok) { var e = new Error('missing clip ' + key); e.missing = true; throw e; }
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
      if (err && err.missing && frag.indexOf('numbers-') !== 0) state.clipBuffers[key] = false;
      return null;
    });
    return state.clipLoads[key];
  }

  function playFragment(p, frag, token) {
    if (!options.isSoundOn() || token !== state.speechToken) return Promise.resolve();
    return new Promise(function (resolve) {
      var finished = false, started = false, src = null, utterance = null;
      var watchdog = null; // armed only once audio actually starts:
      // a slow sprite load must never be cut by the watchdog
      /* The start budget runs from the playback attempt, not from
       * fragment entry: unlock + sprite load waits are already
       * bounded separately, and charging them against the start
       * budget made a slow first sprite (or slow device speech)
       * degrade audio for every later move. */
      var startTimer = null;
      function armStartTimer() {
        if (startTimer || started || finished) return;
        startTimer = setTimeout(function () {
          if (started || finished) return;
          state.audioNeverStarted = true;
          markDegraded();
          finish(true);
        }, START_WAIT_MS);
      }
      function finish(abort) {
        if (finished) return;
        finished = true;
        if (watchdog) clearTimeout(watchdog);
        if (startTimer) clearTimeout(startTimer);
        if (abort) {
          if (src) { try { src.stop(); } catch (e) {} }
          if (utterance && window.speechSynthesis) { try { window.speechSynthesis.cancel(); } catch (e) {} }
        }
        if (src) { try { src.disconnect(); } catch (e) {} state.clipSources = state.clipSources.filter(function (s) { return s !== src; }); }
        state.cancelPlayback = null;
        clearEmphasis();
        resolve();
      }
      state.cancelPlayback = function () { finish(true); };
      function markStarted() {
        if (started || finished) return;
        started = true;
        watchdog = setTimeout(function () { markDegraded(); finish(true); },
          WATCHDOG_MS);
        if (startTimer) clearTimeout(startTimer);
        markProven();
      }
      function speechFallback() {
        if (!window.speechSynthesis || typeof window.SpeechSynthesisUtterance !== 'function') {
          /* Sprite missing/failed and no device speech: nothing
           * will sound, so say so — never "Sound on" silently. */
          state.audioNeverStarted = true;
          markDegraded();
          finish(false);
          return;
        }
        try {
          utterance = new window.SpeechSynthesisUtterance(
            window.CountingPlan ? CountingPlan.numberWord(p.value) : String(p.value));
          var vs = pickVoices();
          utterance.lang = 'en-US'; utterance.rate = 0.88;
          utterance.pitch = (p.kind === 'boy' ? 0.9 : 1.15) *
            Math.pow(2, (p.detuneCents || 0) / 1200);
          if (vs[p.kind]) utterance.voice = vs[p.kind];
          utterance.onstart = utterance.onboundary = function () { if (!finished) { markStarted(); emphasize(p, frag); } };
          utterance.onend = function () { finish(false); };
          utterance.onerror = function () {
            if (!started) { state.audioNeverStarted = true; markDegraded(); }
            finish(false);
          };
          armStartTimer();
          window.speechSynthesis.speak(utterance);
        } catch (e) { finish(true); }
      }
      (async function () {
        var ctx = null, buffer = null;
        if (state.audioDegraded || state.sequenceClipFailed) {
          // Degraded / clip load already failed this sequence: use
          // only a buffered clip, never wait on another load. Speech
          // fallback still runs when not degraded.
          ctx = state.audioCtx;
          if (ctx && ctx.state === 'running') {
            buffer = state.clipBuffers[p.kind + ':' + frag] ||
              (frag.indexOf('num-') === 0
                ? sliceNumberClip(ctx, p.kind, Number(frag.slice(4)))
                : null);
          }
        } else {
          try {
            ctx = await unlockAudio();
            if (ctx && ctx.state === 'running') {
              buffer = await waitFor(loadClip(ctx, p.kind, frag), LOAD_WAIT_MS);
              // Transient/hung load (not a cached HTTP miss): do not
              // pay the load wait again for every remaining word.
              if (!buffer && state.clipBuffers[p.kind + ':' + frag] === undefined) {
                state.sequenceClipFailed = true;
              }
            }
          } catch (e) { buffer = null; state.sequenceClipFailed = true; }
        }
        if (finished || !options.isSoundOn() || token !== state.speechToken) { finish(false); return; }
        if (ctx && ctx.state === 'running' && buffer) {
          try {
            src = ctx.createBufferSource(); src.buffer = buffer;
            /* Prosody: first voice continuation (slight rise, placed
             * left), second voice closure (slight fall, placed
             * right). Subtle enough never to blur the number. */
            try {
              if (src.detune) src.detune.value =
              typeof p.detuneCents === 'number' ? p.detuneCents
                : (p.countSide === 'left' ? 70 : -50);
            } catch (e) {}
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
            src.onended = function () { finish(false); };
            src.start(); markStarted(); emphasize(p, frag);
            return;
          } catch (e) { finish(true); return; }
        }
        if (state.audioDegraded || p.noSpeechFallback) { finish(false); return; }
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

  function beginMove(){if(state.unlockRefused)resetUnlock();if(options.isSoundOn()){unlockAudio();warmClips();}state.audioDegraded=false;state.sequenceClipFailed=false;}
  return {state:state,beginMove:beginMove,ensureAudioCtx:ensureAudioCtx,unlockAudio:unlockAudio,resetUnlock:resetUnlock,warmClips:warmClips,waitFor:waitFor,markProven:markProven,markDegraded:markDegraded,stopSpeech:stopSpeech,spritesDecoded:spritesDecoded,anyDecoded:anyDecoded,preloadClips:preloadClips,scheduleSpriteRetry:scheduleSpriteRetry,retrySpritesNow:retrySpritesNow,sliceNumberClip:sliceNumberClip,loadNumberClip:loadNumberClip,loadClip:loadClip,playFragment:playFragment,pickVoices:pickVoices};
}
return {create:create};
});
