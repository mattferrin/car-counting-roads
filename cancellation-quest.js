/* Subtraction Quest — game UI.
 * The maths lives in cancellation-engine.js. This file only renders the
 * engine's states, flies the objects, speaks the place-value counts and
 * plays the effects. In guided mode the one choice button plays exactly
 * solution.moves[stepIndex]; in strategic mode (Medium/Big, test-only)
 * the tap plays the offered move on that choice button, written into
 * solution.moves[stepIndex] first so the state stays consistent.
 * The state only advances after the objects have visibly arrived at
 * the tapped button.
 */
(function () {
  'use strict';
  var E = window.CancellationEngine;
  var P = window.PredictionEngine;
  var SM = window.StrategicMoves; // undefined when the engine file is not loaded — guided mode then

  /* ---------- tiny helpers ---------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function $all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function reducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  function store(k, v) { try { localStorage.setItem('cq-' + k, v); } catch (e) {} }
  function read(k, d) { try { var v = localStorage.getItem('cq-' + k); return v == null ? d : v; } catch (e) { return d; } }

  /* Little Treasures artwork: local SVG icons replace native
   * decorative emoji everywhere the collection covers the use.
   * Icons are aria-hidden; surrounding text carries the meaning. */
  function iconHtml(name, className) {
    var LT = window.LittleTreasures;
    return LT && LT.has(name) ? LT.html(name, className) : '';
  }
  function iconSpan(name, cls) {
    var span = el('span', cls);
    span.innerHTML = iconHtml(name);
    span.setAttribute('aria-hidden', 'true');
    return span;
  }

  /* ---------- themes ---------- */
  var THEMES = {
    cars: {
      label: "Ayan's Car World", thing: 'car', things: 'cars',
      leftName: 'Ayan', rightName: 'Aliya',
      leftSym: 'car-blue', rightSym: 'car-gold',
      leftColor: 'Blue', rightColor: 'Gold'
    },
    mermaids: {
      label: "Aliya's Mermaid World", thing: 'mermaid', things: 'mermaids',
      leftName: 'Ayan', rightName: 'Aliya',
      leftSym: 'mermaid-teal', rightSym: 'mermaid-pink',
      leftColor: 'Teal', rightColor: 'Pink'
    }
  };


  /* Storybook scene (A★), one per theme, painted INSIDE each panel
   * behind the grid: a winding dirt path through a meadow for cars,
   * a sandy sea floor with shells, starfish and bubbles for mermaids.
   * Verbatim from the Phase 3 refined concept pages. The SVG stretches
   * with the grid (preserveAspectRatio="none") so it fits R rows. */
  var SCENE_SVG = {
    cars: '<svg class="scene" viewBox="0 0 162 220" preserveAspectRatio="none" aria-hidden="true"><path d="M81 0 C 30 45 140 80 81 120 C 30 155 120 185 81 220" fill="none" stroke="#e8c98a" stroke-width="14" stroke-linecap="round" opacity="0.55"/><path d="M81 0 C 30 45 140 80 81 120 C 30 155 120 185 81 220" fill="none" stroke="#d9b36c" stroke-width="2" stroke-dasharray="7 9" opacity="0.7"/><g fill="#ff8fb3"><circle cx="12" cy="96" r="3"/><circle cx="150" cy="70" r="3"/><circle cx="140" cy="150" r="3"/></g><g fill="#fff"><circle cx="12" cy="96" r="1.2"/><circle cx="150" cy="70" r="1.2"/><circle cx="140" cy="150" r="1.2"/></g><g fill="#7fc96b"><circle cx="24" cy="130" r="3"/><circle cx="138" cy="104" r="3"/></g></svg>',
    mermaids: '<svg class="scene" viewBox="0 0 162 220" preserveAspectRatio="none" aria-hidden="true"><g stroke="#d9bd7a" stroke-width="2" fill="none" opacity="0.8"><path d="M0 190 Q 40 182 81 190 T 162 190"/><path d="M0 200 Q 40 192 81 200 T 162 200"/><path d="M0 210 Q 40 202 81 210 T 162 210"/></g><g fill="#ffb3c8"><path d="M18 92 l3 6 6 1 -4 5 1 6 -6 -3 -6 3 1 -6 -4 -5 6 -1z"/><path d="M142 128 l3 6 6 1 -4 5 1 6 -6 -3 -6 3 1 -6 -4 -5 6 -1z"/></g><g fill="#fff" opacity="0.85"><circle cx="130" cy="60" r="3.5"/><circle cx="140" cy="78" r="2.5"/><circle cx="26" cy="150" r="3"/><circle cx="36" cy="166" r="2.2"/></g><g fill="#ff9a3d"><path d="M148 88 l2.5 5 5 1 -3.5 4 1 5 -5 -2.5 -5 2.5 1 -5 -3.5 -4 5 -1z"/></g><g fill="#e85a9b"><circle cx="14" cy="60" r="4"/><circle cx="14" cy="60" r="1.6" fill="#fff"/></g></svg>'
  };

  /* ---------- state ---------- */
  var theme = 'cars';
  /* Learning profile (P2): resolved in init() from the first-paint
   * window.__questProfile and profiles.js. The default preserves
   * today's behaviour exactly; a profile without mental answers
   * (Aliya) never offers prediction or Super Mystery, and a profile
   * without strategic mode plays guided only. Capabilities are
   * independent of numeric range — no age or level is hardcoded. */
  var profileName = 'default';
  var profile = { mentalAnswer: true, strategic: true, objectives: 'none', theme: 'cars' };
  var themeControl = null;
  var soundOn = true;
  var solution = null;      // engine result for the current problem
  var stepIndex = 0;        // next move to play
  /* Strategic Arithmetic prototype (Phase 2, test-only): offer 1–4 best
   * moves (cap 4 — no 3-cap, per Matt's correction). Compensation /
   * counting up is not taught, but close-number problems are
   * strategic like any other ordinary problem — strategic play is
   * never made artificially tedious to incentivize independent
   * answers. Matt waived the paper play-test (DECISION.md §5) and
   * approved building straight to test. */
  var STRATEGIC_ENABLED = true;
  var powerTen, powerFollowUp, powerChallenge;
  var strategicMode = false; // decided once per problem in newProblem, never flips mid-problem
  var originalR = 0; // b at problem start — the denominator for value-remaining prediction
  var strategicOffers = []; // current offered moves, derived from the current state
  var historyLines = []; // { left, right, moveK, origin, predicted, revealed } — the exact states visited
  var historyRevealTimers = [];
  var animating = false;
  var phase = 'ready';
  var lastGridWidths = null;
  var resizeFrame = 0;
  var pendingResize = false;
  var cancelPlayback = null;
  var solved = false;
  // Answer prediction: a correct guess is remembered (with how much
  // maths was still left) so the final celebration can scale to it;
  // a wrong guess locks the "?" until one ordinary move is done.
  var prediction = null;      // {answer, proportion, stepsRemaining, totalMoves} or null
  var predictionLocked = false;
  // Super Mystery: the same problem, but the objects hide until the
  // child guesses in their head or peeks. superMode is on for the
  // whole problem once it starts super; superHidden is on only while
  // the objects are still hidden. Peeking turns it into an ordinary
  // quest (superMode off); a correct guess while hidden keeps
  // superMode on so the final celebration is the super one.
  var superMode = false;
  var superHidden = false;
  var superWrong = 0; // wrong super guesses in a row — peek nudges after 2, never locks
  var chosenMode = null; // 'normal' | 'super' — the visit's mode, picked once on the mode picker; New Mystery keeps it, the banner switch changes it
  var keypadOpen = false;
  var autoCompleting = false; // the remaining moves are playing themselves
  var evaluatingGuess = false;
  var silentAuto = false; // v2: during post-prediction auto-play no voice counts — the maths is seen, not heard
  var fastSettle = false; // v2: during auto-play the survivors settle quickly, not in a slow FLIP
  var guessCheerTimer = null; // v2: the instant cheer steps aside on its own
  var chestTimer = null, chestFadeTimer = null; // the treasure chest opens once, then fades
  var chestBurstTimer = null, chestSpillTimer = null, flashTimer = null; // the staged beats of the super win
  var keypadValue = '';
  var speechToken = 0;      // invalidates in-flight speech
  var exercise = null, committedWin = null;
  var celebration = null; // shared QuestCelebration controller
  var superCheerTimers = [];
  var moveToken = 0;        // guards delayed move visuals (signal/ring cleanup) against a stale move — CQ's flightToken (AQ precedent)
  // Synchronized counting: retained label view, previous move's
  // continuation, lifecycle token (see Addition Quest).
  var countingView = null;
  var lastCounting = null;
  var countingToken = 0;
  /* Persistent counting lanes (see Addition Quest): a new tap
   * cancels a stale sequence but never erases the trail. */
  function ensureCountingView() {
    if (!countingView && window.CountingPresentation) {
      countingView = window.CountingPresentation.createView({
        board: leftGrid.closest('.quantities'),
        lanes: { left: $('#left-lane'), right: $('#right-lane') },
        numbers: { left: leftNum, right: rightNum }
      });
    }
    return countingView;
  }
  function clearCounting() {
    countingToken++;
    if (countingView) countingView.clearDirections(leftNum, rightNum);
  }
  function resetCounting(left, right) {
    var view = ensureCountingView();
    if (view) view.reset(left, right);
  }
  function syncCounting(left, right) {
    var view = ensureCountingView();
    if (view) view.sync(left, right);
  }
  var reserveHistory, displayedAnnotation;
  var audioCtx = null;

  var eqA, eqB, eqQ, leftNum, rightNum, leftCap, rightCap, leftGrid, rightGrid,
      leftSide, rightSide, captionBar, nextChip, newMysteryBtn, cheerEl, celebrateBanner,
      pageEl, choiceRowEl, cancelledTally,
      keypadSheet, keypadDisplay, keypadEquation, keypadOk, guessInvite, guessCheerEl,
      superMysteryBtn, normalMysteryBtn, superPeekEl, superPeekLine, superPeekBtn, keypadTitle, keypadCloseBtn, keypadFeedback,
      superChestEl, superChestMiniEl, superFlashEl, modePickerEl, modeNormalBtn, modeSuperBtn, modeChestMiniEl,
      historyEl, historyListEl, historyToggleEl;

  /* ---------- voices: pre-recorded clips, two distinct voices ---------- */
  /* Counts are spoken from short recorded clips — one male voice for the
   * left side, one female voice for the right — so the two voices are
   * unmistakably different on every device (the device's built-in speech
   * could only shift one voice's pitch, which sounded like one person).
   * A count is played as its place-value fragments in order ("five tens"
   * + "three ones"), which is also why the counting pattern is audible:
   * tens count down, then ones. If a clip is missing or audio is
   * unavailable, the same words fall back to the device's speech — the
   * captions always show the same words either way. */
  var clipBuffers = {};   // "boy:tens-8" -> AudioBuffer, false = missing clip
  var clipLoads = {};     // "boy:tens-8" -> in-flight fetch/decode, shared
  var clipSources = [];   // live buffer sources, so stopSpeech can cut them
  var audioProven = false;   // true once audio has really played this session
  var audioDegraded = false; // per-move gate: fragment never started / watchdog fired
  var audioDegradedShown = false; // toggle honesty: cleared only when audio proves itself
  var sequenceClipFailed = false;
  var audioNeverStarted = false; // start/watchdog failure: do not re-stall every move // a clip load failed/hung this sequence: speech fallback without repeated load waits
  var clipsReady = false;
  var spritesReady = false; // both number sprites decoded
  var spriteRetryTimer = null, spriteRetryDelay = 1000;    // true once the load-time clip preload has settled (or there is nothing to load)
  var unlockPromise = null;  // in-flight (or cached) gesture unlock
  var unlockRefused = false; // the last unlock was refused: retry on the next tap, not per fragment
  var unlockSettled = false; // the cached unlock promise has settled (safe to re-resume if interrupted)

  /* First-load audio, hardened (Nov 8): the first tap in a fresh
   * in-app browser used to race an unawaited resume() against a
   * synchronous `state === 'running'` check, so the clip was skipped,
   * device speech never started either, and the 8s watchdog held the
   * game hostage until it flipped sound off. Now the tap unlocks
   * audio and narration AWAITS that unlock (bounded) and AWAITS the
   * exact clip's in-flight load (bounded) before falling back to
   * speech; a fragment whose audio never starts finishes promptly
   * instead of hanging the move. */
  var RESUME_WAIT_MS = 800;  // longest an unlock may hold up narration
  var LOAD_WAIT_MS = 20000;  // a tap waits generously for its sprite: loading must never become silence
  var START_WAIT_MS = 2500;  // longest a fragment waits to actually start
  var WATCHDOG_MS = 8000;    // last resort only, for audio that started but never ended

  function ensureAudioCtx() {
    try {
      var Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      if (!audioCtx || audioCtx.state === 'closed') audioCtx = new Ctor();
      return audioCtx;
    } catch (e) { return null; }
  }

  /* Gesture unlock: create the context if needed and AWAIT resume()
   * (bounded, so a refused resume never hangs the game). Called
   * synchronously from the tap so iOS counts it as a gesture; the
   * returned promise is shared, so narration awaiting it later gets
   * the same resume. Once the context is running the resolved promise
   * is cached. A refused resume is kept settled for the rest of the
   * move — the fragments share it and fall back to speech at once
   * instead of each re-racing the resume — and the next tap retries
   * it (resetUnlock, called from the tap and the sound retry). */
  function unlockAudio() {
    /* A context that was running can be interrupted later (iOS
     * route change, lock, call): the cached unlock must not be
     * trusted then, or every later fragment sees a non-running
     * context and falls back to device speech. Re-resume. */
    if (audioCtx && audioCtx.state === 'running') unlockRefused = false;
    if (unlockPromise && audioCtx && audioCtx.state !== 'running' &&
        unlockSettled && !unlockRefused) {
      unlockPromise = null;
    }
    if (unlockPromise) return unlockPromise;
    if (unlockRefused) return Promise.resolve(audioCtx);
    unlockSettled = false;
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
      if (unlockPromise !== attempt) return ctx; // superseded attempt
      unlockSettled = true;
      if (!ctx || ctx.state !== 'running') unlockRefused = true;
      else warmClips();
      return ctx;
    }, function () {
      if (unlockPromise === attempt) {
        unlockPromise = null; unlockSettled = true; unlockRefused = true;
      }
      return null;
    });
    unlockPromise = attempt;
    return unlockPromise;
  }

  function resetUnlock() { unlockRefused = false; unlockPromise = null; unlockSettled = false; }

  /* Warm the clips, but only once the context is actually running:
   * sweeping sprite fetches on a suspended or refused context just
   * re-fires them on every fragment when they fail. The unlock's
   * own success calls this; a tap with a running context calls it
   * too, so a transient failure retries on the next tap. */
  function warmClips() { if (audioCtx && audioCtx.state === 'running') preloadClips(); }

  function waitFor(promise, ms) {
    return Promise.race([promise, new Promise(function (res) { setTimeout(function () { res(null); }, ms); })]);
  }

  /* The sound toggle is the only audio status on the page. Four
   * states, all honest: muted is the user's choice; "getting ready"
   * only while the voices are actually still loading at boot; the
   * plain on-state once they have loaded; and "isn't playing" when
   * loading failed or a fragment never started (the stored
   * preference is untouched — tapping retries). */
  function updateSoundToggle() {
    var toggle = $('#sound-toggle');
    if (!toggle) return;
    var icon = !soundOn ? 'controls/sound-off'
      : audioDegradedShown ? 'controls/sound-off'
      : spritesReady ? 'controls/sound-on' : 'controls/hourglass';
    var label = !soundOn ? 'Sound off — tap to turn on' :
      audioDegradedShown ? 'Sound isn\'t playing — tap to retry' :
      spritesReady ? 'Sound on' : 'Getting sound ready…';
    toggle.innerHTML = iconHtml(icon, 'lt-inline') + label;
    toggle.setAttribute('aria-pressed', String(soundOn));
    toggle.classList.toggle('ready', soundOn && !spritesReady && !audioDegradedShown);
  }
  function markProven() {
    audioProven = true; audioDegraded = false; spritesReady = true;
    audioDegradedShown = false; audioNeverStarted = false;
    updateSoundToggle();
    paintStatus();
  }
  function markDegraded() {
    audioDegradedShown = true;
    if (audioDegraded) { updateSoundToggle(); return; }
    audioDegraded = true;
    updateSoundToggle();
  }

  /* The progress line while narrating: plain once audio has proven
   * itself, and while it has not, a quiet pointer at the one thing
   * the game cannot see — the device volume. There is no browser API
   * that reads the hardware volume, so this says only what is true:
   * the game is counting out loud, and if nothing is heard the
   * device volume is the place to check. */
  function paintStatus() {
    var status = $('#progress-status');
    if (!status) return;
    if (powerTen && powerTen.active()) { status.textContent = ''; return; }
    status.textContent = !spritesReady && soundOn ? 'Getting the voices ready…' :
      phase === 'narrating' ? (audioProven ? 'Listen to the count…' : 'Counting out loud — if you can\'t hear it, check the device volume.') :
      phase === 'moving' ? 'Count with them…' : phase === 'celebrating' ? 'You found the answer!' : '';
  }

  function stopSpeech() {
    speechToken++;
    cancelSpokenLine();
    if ('speechSynthesis' in window) { try { window.speechSynthesis.cancel(); } catch (e) {} }
    clipSources.forEach(function (s) { try { s.stop(); } catch (e) {} });
    clipSources = [];
    if (cancelPlayback) cancelPlayback();
    clearEmphasis();
  }

  /* Whole-number counting speech: one synthesized sprite per voice
   * (audio/<voice>/numbers-<content-hash>.mp3, 0..200) sliced
   * by the generated
   * manifest in counting-numbers.js. A fragment is 'num-<value>';
   * denomination is step size only, never spoken. */

  /* Lazy sprite preload in the background; never gates choices. */
  function spritesDecoded() {
    var files = window.CountingNumbers && CountingNumbers.files;
    return !!(files && clipBuffers['boy:' + files.boy] &&
      clipBuffers['girl:' + files.girl]);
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
        spritesReady = true; audioDegradedShown = false;
        spriteRetryDelay = 1000;
        if (spriteRetryTimer) { clearTimeout(spriteRetryTimer); spriteRetryTimer = null; }
        updateSoundToggle(); paintStatus();
      } else if (soundOn) {
        scheduleSpriteRetry();
      }
    });
    return loads;
  }
  /* Persistent retry with backoff until both sprites decode.
   * A failed/slow load is a loading state, never a mute: it
   * retries on its own, on gesture, and on visibility return,
   * without the user touching the toggle. Muted users are not
   * forced to load. */
  function scheduleSpriteRetry() {
    if (spriteRetryTimer || spritesReady || !soundOn) return;
    spriteRetryTimer = setTimeout(function () {
      spriteRetryTimer = null;
      if (!soundOn || spritesReady) return;
      spriteRetryDelay = Math.min(spriteRetryDelay * 2, 15000);
      preloadClips();
    }, spriteRetryDelay);
  }
  function retrySpritesNow() {
    if (spritesReady) return;
    if (spriteRetryTimer) { clearTimeout(spriteRetryTimer); spriteRetryTimer = null; }
    spriteRetryDelay = 1000;
    preloadClips();
  }
  /* The boot gate (Nov 8): the game opens only once the voices have
   * actually loaded — the toggle used to say "getting ready" from
   * first paint while nothing was loading at all (the old preload
   * needed a context no gesture had created yet), and the places were
   * tappable the whole time, so the first tap was the moment anything
   * changed. Now the choice buttons stay off the page until the preload
   * settles, then the display transitions (toggle, status, next move
   * and caption all change at once) so it is obvious nobody is
   * waiting any more. A slow or failed load never bricks the game:
   * after PRELOAD_WAIT_MS it opens anyway, degraded, with the words
   * on screen and a retry on the toggle. No audio support, or no
   * fetch, opens at once — speech is the fallback there, and there
   * is nothing to wait for. */
  var preloadGateArmed = false;
  function anyDecoded() {
    for (var k in clipBuffers) if (clipBuffers[k]) return true;
    return false;
  }
  function onClipsReady(ok) {
    if (clipsReady) return;
    clipsReady = true;
    if (!ok) markDegraded();
    document.body.dataset.audio = 'ready';
    updateSoundToggle();
    updateChoiceState();
    renderNextMove();
    paintStatus();
    if (!solved && solution && solution.moves.length > 0 && stepIndex === 0) setIntroCaption();
    // A super problem picked on the mode picker before the voices were
    // ready waits for them: open its keypad now that guessing works.
    if (superHidden && !keypadOpen && !solved) openKeypad();
  }
  function startPreloadGate() {
    if (preloadGateArmed) return;
    preloadGateArmed = true;
    var preloads = preloadClips();
    if (!preloads.length) spritesReady = true; // no audio/fetch: speech fallback
    onClipsReady(true);
    /* Honesty: if both sprites fail AND there is no device speech
     * to fall back to, nothing can sound — mark degraded (retry on
     * the toggle) instead of leaving "Sound on" up silently. With
     * device speech present the fallback is real, so no degrade. */
    if (preloads.length && soundOn &&
        (!window.speechSynthesis ||
         typeof window.SpeechSynthesisUtterance !== 'function')) {
      Promise.all(preloads).then(function (buffers) {
        if (soundOn && buffers.every(function (b) { return !b; })) {
          audioNeverStarted = true;
          markDegraded();
        }
      });
    }
  }
  /* Synchronous slice from an already-decoded sprite, or null.
   * The degraded / clip-failed path uses this too: a sprite that
   * landed after an earlier fragment failed must still voice the
   * remaining (new, never-sliced) numbers instead of silence. */
  function sliceNumberClip(ctx, kind, value) {
    var manifest = window.CountingNumbers;
    var entry = manifest && manifest[kind] && manifest[kind][value];
    var files = manifest && manifest.files;
    var sprite = files && files[kind] &&
      clipBuffers[kind + ':' + files[kind]];
    if (!entry || !sprite) return null;
    var key = kind + ':num-' + value;
    if (clipBuffers[key]) return clipBuffers[key];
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
      clipBuffers[key] = slice;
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
      var cached = clipBuffers[kind + ':' + frag];
      if (cached) return Promise.resolve(cached);
      return loadNumberClip(ctx, kind, Number(frag.slice(4)));
    }
    var key = kind + ':' + frag;
    if (clipBuffers[key] !== undefined) return Promise.resolve(clipBuffers[key]);
    if (clipLoads[key]) return clipLoads[key];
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
    clipLoads[key] = Promise.race([fetched.then(function (buf) {
      return ctx.decodeAudioData(buf);
    }), loadTimeout])
    .then(function (decoded) { delete clipLoads[key]; clipBuffers[key] = decoded; return decoded; })
    .catch(function (err) {
      delete clipLoads[key];
      // Only a real HTTP miss is cached as missing. A transient
      // network/decode failure clears the entry, so the next tap
      // retries instead of staying silent until refresh.
      if (err && err.missing && frag.indexOf('numbers-') !== 0) clipBuffers[key] = false;
      return null;
    });
    return clipLoads[key];
  }

  /* One side's count, spoken in its voice. Clips when every fragment is
   * buffered, device speech otherwise. Resolves when the phrase ends.
   * p.frags is the exact fragment list to play (changing place, or the
   * full count for the answer); p.text is the same words, for the
   * device-speech fallback and for nothing else. */
  function clearEmphasis() {
    $all('.voice-wave').forEach(function (n) { n.remove(); });
    $all('.speaking').forEach(function (n) { n.classList.remove('speaking'); n.classList.remove('speak-left'); n.classList.remove('speak-right'); });
  }

  /* The waveform strip under the number being spoken: seven small bars
   * in the speaking side's colour, animated while the fragment really
   * plays. It is attached in emphasize() — which fires on clip start /
   * speech onstart — and removed by clearEmphasis() on end, so it is
   * exactly synchronized with the audio, never on a timer. It sits
   * under the whole speaking quantity — never under the caption
   * or the objects. */
  function attachWave(numEl, side) {
    if (!numEl || numEl.querySelector('.voice-wave')) return;
    var wave = document.createElement('span');
    wave.className = 'voice-wave';
    // The wave carries its own side colour.
    wave.classList.add('speak-' + side);
    wave.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < 7; i++) wave.appendChild(document.createElement('i'));
    numEl.appendChild(wave);
  }
  /* Speech attribution: a localized speaking indicator belongs
   * only to speech about a specific quantity, and the caller must
   * say which quantity that is (p.attribution). Counting words
   * attribute to their side's whole quantity and the beat's actual
   * objects; the spoken answer attributes to the equation answer.
   * General narration — congratulations, "The answer is…" — passes
   * no attribution and gets no localized indicator, however the
   * voice is cast: voice identity (kind/countSide, which place the
   * voice left/right) is not quantity attribution, and must never
   * light whichever panel that voice happens to map to (after a
   * completion that panel is often the depleted zero). Failing
   * closed here keeps future narration from inheriting a panel. */
  function emphasize(p, frag) {
    clearEmphasis();
    if (!p.attribution) return;
    var side = p.attribution.side || p.countSide;
    var num = p.attribution.target ||
      (side === 'left' ? leftNum : rightNum);
    num.classList.add('speaking');
    num.classList.add('speak-' + side);
    attachWave(num, side);
    ((p.attribution && p.attribution.objects) || []).forEach(function (n) { n.classList.add('speaking'); });
  }

  // Each short recorded fragment completes via onended. Synthesized
  // fragments use actual start/boundary/end events, never guessed timing.
  // The fragment AWAITS the gesture unlock and its clip's in-flight load
  // (both bounded) before choosing clip vs speech — on a cold first load
  // the context is still suspended at tap time and the clip still
  // fetching, and checking either synchronously is the race that used
  // to silence the first move. If nothing actually starts within ~2.5s,
  // the fragment finishes anyway (marking audio degraded, never the
  // stored preference) so the move completes and the captions carry the
  // words; a degraded move's later fragments skip waiting and show the
  // words. The 8s watchdog is a last resort only, for audio that started
  // but never ended, and finishing is terminal: a late onended after a
  // retry starts nothing.
  function playFragment(p, frag, token) {
    if (!soundOn || token !== speechToken) return Promise.resolve();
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
          audioNeverStarted = true;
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
        if (src) { try { src.disconnect(); } catch (e) {} clipSources = clipSources.filter(function (s) { return s !== src; }); }
        cancelPlayback = null;
        clearEmphasis();
        resolve();
      }
      cancelPlayback = function () { finish(true); };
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
          audioNeverStarted = true;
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
            if (!started) { audioNeverStarted = true; markDegraded(); }
            finish(false);
          };
          armStartTimer();
          window.speechSynthesis.speak(utterance);
        } catch (e) { finish(true); }
      }
      (async function () {
        var ctx = null, buffer = null;
        if (audioDegraded || sequenceClipFailed) {
          // Degraded / clip load already failed this sequence: use
          // only a buffered clip, never wait on another load. Speech
          // fallback still runs when not degraded.
          ctx = audioCtx;
          if (ctx && ctx.state === 'running') {
            buffer = clipBuffers[p.kind + ':' + frag] ||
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
              if (!buffer && clipBuffers[p.kind + ':' + frag] === undefined) {
                sequenceClipFailed = true;
              }
            }
          } catch (e) { buffer = null; sequenceClipFailed = true; }
        }
        if (finished || !soundOn || token !== speechToken) { finish(false); return; }
        if (ctx && ctx.state === 'running' && buffer) {
          try {
            src = ctx.createBufferSource(); src.buffer = buffer;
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
            clipSources.push(src);
            src.onended = function () { finish(false); };
            src.start(); markStarted(); emphasize(p, frag);
            return;
          } catch (e) { finish(true); return; }
        }
        if (audioDegraded || p.noSpeechFallback) { finish(false); return; }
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

  /* One short line of plain words, spoken aloud (not a recorded
   * fragment): the wrong-guess feedback. The line is captioned as
   * well as spoken — the voice is the feedback a child gets without
   * reading, and the caption is the record that stays on screen.
   * Device speech, the same fallback the fragments use; it resolves
   * on end or after a short bound, so a hung utterance never blocks
   * the game. A move cancels any line still in flight, so the
   * counting is never talked over. */
  var spokenLine = null;
  /* Returns a promise resolving when the line ends (or is
   * cancelled / hits its bound), so the celebration lifecycle
   * can sequence victory music after narration, never over it. */
  function speakLine(text, kind) {
    if (!soundOn || !window.speechSynthesis || typeof window.SpeechSynthesisUtterance !== 'function') {
      return Promise.resolve();
    }
    return new Promise(function (resolve) {
      var done = false;
      function finish() {
        if (done) return;
        done = true;
        if (spokenLine && spokenLine.resolve === finish) spokenLine = null;
        resolve();
      }
      try {
        var u = new window.SpeechSynthesisUtterance(text);
        var vs = pickVoices();
        u.lang = 'en-US'; u.rate = 0.88; u.pitch = kind === 'boy' ? 0.85 : 1.3;
        if (vs[kind || 'girl']) u.voice = vs[kind || 'girl'];
        spokenLine = { utterance: u, resolve: finish };
        u.onend = u.onerror = finish;
        window.speechSynthesis.speak(u);
        setTimeout(function () {
          if (spokenLine && spokenLine.utterance === u) cancelSpokenLine();
          finish();
        }, 5000);
        // The timeout above terminates playback, not just the promise.
      } catch (e) { finish(); }
    });
  }
  function cancelSpokenLine() {
    if (!spokenLine) return;
    var line = spokenLine;
    spokenLine = null;
    if (window.speechSynthesis) { try { window.speechSynthesis.cancel(); } catch (e) {} }
    if (line.resolve) line.resolve();
  }

  /* ---------- little sounds (WebAudio, no files) ---------- */
  function blip(freq, dur, type, vol) {
    if (!soundOn) return;
    try {
      audioCtx = ensureAudioCtx(); if (!audioCtx) return;
      if (audioCtx.state === 'suspended') audioCtx.resume();
      var o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type || 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(vol || 0.08, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
      o.connect(g).connect(audioCtx.destination);
      o.start(); o.stop(audioCtx.currentTime + dur);
    } catch (e) {}
  }
  function popSound() { blip(520, 0.12, 'triangle', 0.09); setTimeout(function () { blip(760, 0.14, 'triangle', 0.07); }, 90); }
  function boomSound() { blip(170, 0.3, 'sine', 0.12); setTimeout(function () { blip(95, 0.35, 'sine', 0.12); }, 110); popSound(); }
  /* A rising whoosh as the rows leave — the sound of the flight. */
  function whooshSound() {
    if (!soundOn) return;
    try {
      var ctx = ensureAudioCtx(); if (!ctx) return;
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(280, ctx.currentTime);
      o.frequency.exponentialRampToValueAtTime(920, ctx.currentTime + 0.45);
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.07, ctx.currentTime + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
      o.connect(g).connect(ctx.destination);
      o.start(); o.stop(ctx.currentTime + 0.55);
    } catch (e) {}
  }
  function cheerSound() { [523, 659, 784, 1047].forEach(function (f, i) { setTimeout(function () { blip(f, 0.25, 'sine', 0.1); }, i * 130); }); }
  /* v2: the instant fanfare for a correct guess — the cheer twice
   * (three times for the earliest guesses), so the moment the ✓ is
   * tapped the room hears the win before anything has moved. */
  function bigCheerSound(proportion) {
    cheerSound();
    setTimeout(cheerSound, 260);
    if (proportion >= 0.75) setTimeout(cheerSound, 520);
  }

  /* ---------- rendering ---------- */
  function digitSpans(n) {
    var pv = E.placeValue(n);
    var html = '';
    if (pv.hundreds > 0) html += '<span class="d-hun">' + pv.hundreds + '</span>';
    if (pv.hundreds > 0 || pv.tens > 0) html += '<span class="d-tens">' + pv.tens + '</span>';
    html += '<span class="d-ones">' + pv.ones + '</span>';
    return html;
  }
  function captionHtml(n) {
    if (n === 0) return 'zero';
    var pv = E.placeValue(n);
    var parts = [];
    if (pv.hundreds > 0) parts.push('<span class="h">' + pv.hundreds + ' hundred' + (pv.hundreds > 1 ? 's' : '') + '</span>');
    if (pv.tens >= 0) parts.push('<span class="t">' + pv.tens + ' ten' + (pv.tens !== 1 ? 's' : '') + '</span>');
    if (pv.ones > 0 || parts.length === 0) parts.push('<span class="o">' + pv.ones + ' one' + (pv.ones === 1 ? '' : 's') + '</span>');
    return parts.join(' · ');
  }

  function buildGrid(grid, count, sym, emoji) {
    // Created only at problem/theme initialization. Survivors retain DOM identity.
    grid.innerHTML = '';
    for (var i = 0; i < count; i++) {
      var obj = el('span', 'obj'); obj.dataset.id = i;
      paintObject(obj, sym, emoji);
      grid.appendChild(obj);
    }
  }
  function paintObject(obj, sym, emoji) {
    obj.classList.toggle('emoji', !!emoji);
    if (emoji) obj.textContent = emoji;
    else obj.innerHTML = '<svg viewBox="' + (sym.indexOf('mermaid') === 0 ? '0 0 460 266' : '0 0 44 26') + '" aria-hidden="true"><use href="#' + sym + '"></use></svg>';
  }

  function clearMoveAnnotation() {
    clearCounting(); // stale sequence ends; the trail persists
    if (window.QuantityAnnotations) QuantityAnnotations.clear(document);
    displayedAnnotation = null;
  }

  /* Shared central cancellation space. Cancelled pairs live in the
   * corridor between the counting lanes, coupled by slot: the left
   * object above, its right partner below, a bond between them and
   * a cross over the pair once cancelled. The corridor expands
   * while pairs meet (full-size objects, long bonds) and contracts
   * afterwards to the compact space the persistent pairs need —
   * never a large fixed empty corridor, never clipping a pair.
   * Large counts wrap compactly in ten-column pair rows. */
  var corridorExpanded = false;
  var corridorRows = 0;
  function corridorEl() { return $('#corridor-pairs'); }
  function historyGrid(side) { return corridorEl(); }
  function corridorMetrics() {
    var host = corridorEl();
    var width = (host && host.clientWidth) || leftGrid.clientWidth || 300;
    var cellW = width / 10;
    var objW = cellW * 0.92;
    var fullH = theme === 'mermaids' ? objW * 266 / 460 : objW * 26 / 44;
    var rows = Math.max(1, corridorRows);
    var scale = corridorExpanded
      ? (rows > 6 ? 0.8 : 1)
      : (rows <= 3 ? 0.85 : rows <= 6 ? 0.7 : 0.55);
    var objH = Math.max(9, fullH * scale);
    var bond = corridorExpanded ? 16 : 6;
    return {
      width: width, cellW: cellW, objW: objW, objH: objH, bond: bond,
      pairH: objH * 2 + bond + 4, rows: corridorRows
    };
  }
  function corridorSlotBox(side, slot, metrics) {
    var m = metrics || corridorMetrics();
    return {
      left: slot.x * m.cellW + (m.cellW - m.objW) / 2,
      top: slot.y * m.pairH + 2 + (side === 'right' ? m.objH + m.bond : 0),
      width: m.objW, height: m.objH
    };
  }
  function pairKey(slot) { return slot.x + ',' + slot.y; }
  function ensurePairMarks(slot) {
    var host = corridorEl();
    if (!host) return;
    var key = pairKey(slot);
    if (host.querySelector('.pair-bond[data-pair="' + key + '"]')) return;
    var bond = el('div', 'pair-bond');
    bond.dataset.pair = key;
    bond.setAttribute('aria-hidden', 'true');
    var cross = el('div', 'pair-cross');
    cross.dataset.pair = key;
    cross.setAttribute('aria-hidden', 'true');
    cross.textContent = '\u00d7';
    cross.hidden = true;
    host.appendChild(bond);
    host.appendChild(cross);
  }
  function markPairCancelled(slot) {
    ensurePairMarks(slot);
    var host = corridorEl();
    if (!host) return;
    var key = pairKey(slot);
    var bond = host.querySelector('.pair-bond[data-pair="' + key + '"]');
    var cross = host.querySelector('.pair-cross[data-pair="' + key + '"]');
    if (bond) bond.classList.add('cancelled');
    if (cross) cross.hidden = false;
  }
  function layoutCorridor() {
    var host = corridorEl();
    if (!host) return;
    var m = corridorMetrics();
    host.style.height = (corridorRows ? corridorRows * m.pairH : 0) + 'px';
    host.dataset.expanded = corridorExpanded ? 'true' : 'false';
    host.dataset.rows = String(corridorRows);
    var rowCounts = {};
    $all('.obj', host).forEach(function (node) {
      var slot = {
        x: Number(node.dataset.historyX), y: Number(node.dataset.historyY)
      };
      if (!isFinite(slot.x) || !isFinite(slot.y)) return;
      var box = corridorSlotBox(node.dataset.side || 'left', slot, m);
      node.style.left = '0px';
      node.style.top = '0px';
      node.style.width = box.width + 'px';
      node.style.height = box.height + 'px';
      node.style.transform =
        'translate(' + box.left + 'px,' + box.top + 'px)';
      if (node.dataset.side === 'left') {
        rowCounts[slot.y] = (rowCounts[slot.y] || 0) + 1;
      }
    });
    $all('.pair-bond', host).forEach(function (bond) {
      var parts = bond.dataset.pair.split(',');
      var x = Number(parts[0]), y = Number(parts[1]);
      bond.style.left = ((x + 0.5) * m.cellW) + 'px';
      bond.style.top = (y * m.pairH + 2 + m.objH) + 'px';
      bond.style.height = m.bond + 'px';
    });
    $all('.pair-cross', host).forEach(function (cross) {
      var parts = cross.dataset.pair.split(',');
      var x = Number(parts[0]), y = Number(parts[1]);
      cross.style.left = (x * m.cellW) + 'px';
      cross.style.top = (y * m.pairH) + 'px';
      cross.style.width = m.cellW + 'px';
      cross.style.height = m.pairH + 'px';
      cross.style.fontSize = Math.min(30, m.pairH * 0.72) + 'px';
    });
    $all('.corridor-preserved-group', host).forEach(function (n) {
      n.remove();
    });
    function band(startRow, rowSpan) {
      var node = el('div', 'corridor-preserved-group');
      node.style.left = '0px';
      node.style.top = (startRow * m.pairH) + 'px';
      node.style.width = m.width + 'px';
      node.style.height = (rowSpan * m.pairH) + 'px';
      host.appendChild(node);
    }
    Object.keys(rowCounts).forEach(function (row) {
      if (rowCounts[row] === 10) band(Number(row), 1);
    });
    for (var y = 0; y + 10 <= corridorRows; y += 10) {
      var full = true;
      for (var k = 0; k < 10; k++) if (rowCounts[y + k] !== 10) full = false;
      if (full) band(y, 10);
    }
  }
  function setCorridorExpanded(expanded, slots) {
    corridorExpanded = !!expanded;
    if (slots && slots.length) {
      corridorRows = Math.max(corridorRows,
        Math.max.apply(null, slots.map(function (slot) {
          return slot.y + 1;
        })));
      slots.forEach(ensurePairMarks);
    }
    layoutCorridor();
  }
  function placeObject(node, box) {
    node.style.left = '0px';
    node.style.top = '0px';
    node.style.width = box.width + 'px';
    node.style.height = box.height + 'px';
    node.style.transform = 'translate(' + box.left + 'px,' + box.top + 'px)';
  }

  function geometryFor(grid) {
    return QuestGeometry.create(grid.clientWidth, theme);
  }
  function layoutPools(animate, durMs) {
    var layout = window.CancellationLayout.plan(solution, stepIndex);
    var jobs = [];
    ['left', 'right'].forEach(function (side) {
      var grid = side === 'left' ? leftGrid : rightGrid;
      var byId = new Map($all('.obj', grid).map(function (n) { return [Number(n.dataset.id), n]; }));
      var positions = CancellationBoard.activeSlots(layout[side], side);
      var geometry = geometryFor(grid);
      var rowCount = CancellationBoard.rowCount(positions);
      var projection = CancellationBoard.activeGeometry(geometry, side, rowCount);
      /* The garage floor holds only active objects now; cancelled
       * pairs live in the central corridor, so no history space is
       * reserved inside either garage. */
      var floorRows = Math.max(1, rowCount);
      grid.parentElement.style.height =
        (geometry.rows(0, floorRows).height + 8) + 'px';
      var width = geometry.objectWidth, height = geometry.objectHeight;
      grid.style.height = geometry.rows(0, Math.max(1, rowCount)).height + 'px';
      grid.classList.toggle('empty', positions.length === 0);
      // Storybook scene (A★): repaint the backdrop + one band per row
      // from the current plan, behind the objects. A row of intact
      // ten-row members is a ten band; a row holding tail ones is the
      // ones band even when it holds ten of them (a broken ten's row
      // is ones now, not an intact ten); an empty row is unpainted so
      // the scene shows through. Rebuilt on every layout so the bands
      // track the rows and counts at every step. These are <div>/<svg>
      // decoration, never .obj. A complete hundred also gets one
      // enclosing outline (below).
      var deco = grid.querySelectorAll('.scene, .rowband, .hundred-band');
      for (var di = 0; di < deco.length; di++) deco[di].remove();
      // A row's band comes from the plan's group tags, not its head
      // count: 'ten' only when every object in the row is an intact
      // ten-row member.
      var perRow = {};
      positions.forEach(function (p) {
        var r = perRow[p.y] || (perRow[p.y] = { count: 0, allTen: true, originalTen: true });
        r.count++;
        if (p.id % 10 !== p.x) r.originalTen = false;
        if (p.group !== 'ten') r.allTen = false;
      });
      var decoHtml = SCENE_SVG[theme];
      for (var ry = 0; ry < rowCount; ry++) {
        var bandCls = !perRow[ry] ? 'empty' : (perRow[ry].allTen || (perRow[ry].count === 10 && perRow[ry].originalTen)) ? 'ten' : 'one';
        // A row holding a complete group (a ten) or the ones
        // remainder (a five, complete or in progress) is a group
        // boundary (§8); an empty row is not.
        var boundaryCls = bandCls === 'empty' ? '' : ' group-boundary';
        var row = projection.rows(ry, 1);
        decoHtml += '<div class="rowband ' + bandCls + boundaryCls + '" style="top:' + row.top + 'px;height:' + row.height + 'px"></div>';
      }
      // One enclosing outline per complete hundred: the first hundred
      // is rows 0-9, the second rows 10-19, and so on — tens stack
      // from the top in plan order, so a count-derived band always
      // encloses exactly the hundred's objects. Rebuilt on every
      // layout, so the boundary tracks a hundred forming, moving or
      // breaking apart; the ten-bands stay visible inside it, so the
      // constituent rows stay countable.
      var tenRows = Object.keys(perRow).map(Number).filter(function (y) { return perRow[y].allTen; });
      for (var hb = 0; hb + 10 <= tenRows.length; hb += 10) {
        var start = side === 'left' ? hb : tenRows.length - hb - 10;
        var hundred = projection.rows(tenRows[start], 10);
        decoHtml += '<div class="hundred-band group-boundary" style="top:' + (hundred.top - 1) + 'px;height:' + (hundred.height + 2) + 'px"></div>';
      }
      grid.insertAdjacentHTML('afterbegin', decoHtml);

      positions.forEach(function (pos) {
        var n = byId.get(pos.id);
        var old = n.style.transform;
        var slot = projection.slot(pos.x, pos.y);
        var target = 'translate(' + slot.left + 'px,' + slot.top + 'px)';
        n.style.width = width + 'px'; n.style.height = height + 'px';
        if (n.classList.contains('emoji')) n.style.fontSize = Math.max(10, Math.round(Math.min(width, height) * 0.9)) + 'px';
        n.dataset.x = pos.x; n.dataset.y = pos.y;
        n.style.transform = target;
        if (animate && old && old !== target && n.animate) {
          jobs.push(n.animate([{ transform: old }, { transform: target }], {
            duration: durMs != null ? durMs : (fastSettle ? 120 : 620), easing: 'cubic-bezier(.25,.7,.3,1)'
          }).finished.catch(function () {}));
        }
      });
    });
    layoutCorridor();
    // The borrow cue tracks the current state; every layout is a
    // current-state layout here, so it simply repaints (and clears
    // itself when the state no longer needs to borrow).
    paintBorrowCue();
    return Promise.all(jobs);
  }
  /* Which objects the current move cancels, from the layout: the
   * bottom group — the bottom ten row, the bottom hundred, or the
   * tail's right-end one — never the top rows. CancellationLayout
   * .removingIds is the single source of truth, in pre-move display
   * order, and DOM order is id order is display order (buildGrid
   * creates ids ascending; survivors keep DOM identity), so the ids
   * map straight onto nodes. Every call site runs inside onChoice
   * while stepIndex is the current move, so the ids match the move
   * being played. Falls back to the old DOM-order slicing only if
   * the layout module is unavailable. */
  function pickedNodes(grid, amount) {
    var nodes = $all('.obj', grid);
    var L = window.CancellationLayout;
    if (L && typeof L.removingIds === 'function' && solution) {
      var side = grid === leftGrid ? 'left' : 'right';
      var ids = L.removingIds(solution, stepIndex)[side];
      var byId = {};
      nodes.forEach(function (n) { byId[n.dataset.id] = n; });
      var picked = [];
      ids.forEach(function (id) { if (byId[id]) picked.push(byId[id]); });
      if (picked.length === ids.length) return picked;
    }
    return amount === 1 ? nodes.slice(-1) : nodes.slice(0, amount);
  }
  function selectedObjects(amount) {
    return [leftGrid, rightGrid].flatMap(function (grid) { return pickedNodes(grid, amount); });
  }
  /* Resize invalidation is keyed to the geometry the board actually
   * uses: grid width. A height-only resize (the iOS toolbar
   * collapsing while a child scrolls to read a retained annotation)
   * changes no slot, band or annotation coordinate, so it must not
   * clear teaching state, rebuild both pools, or re-ask a Power
   * question. A real width change is coalesced to one animation
   * frame; if it arrives mid-move it is remembered and applied once
   * when the phase settles, never dropped and never laid out against
   * the move's preview state. Height-sensitive surfaces (Power
   * lesson lines, celebration cue) keep their own handlers. */
  function gridWidths() {
    return [leftGrid ? leftGrid.clientWidth : 0,
      rightGrid ? rightGrid.clientWidth : 0];
  }
  function rememberGridWidths() { lastGridWidths = gridWidths(); }
  function applyResize(force) {
    if (!solution || !leftGrid || !rightGrid) return;
    var widths = gridWidths();
    if (!force && lastGridWidths &&
        widths[0] === lastGridWidths[0] &&
        widths[1] === lastGridWidths[1]) return;
    if (animating) { pendingResize = true; return; }
    pendingResize = false;
    lastGridWidths = widths;
    clearCounting(); lastCounting = null;
    layoutPools(false);
    if (displayedAnnotation) displayedAnnotation.settle();
    if (powerTen) powerTen.refresh('resize');
  }
  function flushPendingResize() {
    if (pendingResize && !animating) applyResize(true);
  }
  function scheduleResize() {
    if (resizeFrame) return;
    var run = function () { resizeFrame = 0; applyResize(false); };
    if (window.requestAnimationFrame) {
      resizeFrame = window.requestAnimationFrame(run);
    } else {
      resizeFrame = setTimeout(run, 0);
    }
  }

  function setPhase(value) {
    phase = value; animating = value !== 'ready' && value !== 'complete';
    document.body.dataset.phase = phase;
    updateChoiceState();
    paintStatus();
    if (!animating) flushPendingResize();
  }

  /* Moves remain: in guided mode the engine's fixed list decides; in
   * strategic mode the list is rewritten as moves are played (and the
   * strategic path can outgrow the guided list), so the current
   * state's right side decides instead. */
  function movesRemain() {
    if (!solution) return false;
    if (strategicMode || powerTen && powerTen.active()) {
      var st = solution.states[stepIndex];
      return !!st && st.right > 0;
    }
    return stepIndex < solution.moves.length;
  }

  /* The quantity panels are labelled by colour, never by a child's name:
   * the piles stay lopsided the whole game, and a name on the bigger pile
   * reads as "they have more than me". */
  function renderWho() {
    var T = THEMES[theme];
    var leftWho = $('.side.left .who-label');
    var rightWho = $('.side.right .who-label');
    if (leftWho) leftWho.textContent = T.leftColor + ' ' + T.things;
    if (rightWho) rightWho.textContent = T.rightColor + ' ' + T.things;
  }

  function renderSide(which, value, flash) {
    var T = THEMES[theme];
    var num = which === 'left' ? leftNum : rightNum;
    var cap = which === 'left' ? leftCap : rightCap;
    var grid = which === 'left' ? leftGrid : rightGrid;
    var sym = which === 'left' ? T.leftSym : T.rightSym;
    var old = num.innerHTML;
    num.innerHTML = digitSpans(value);
    if (flash && old !== num.innerHTML) {
      num.classList.remove('changed');
      void num.offsetWidth; // restart the flash animation
      num.classList.add('changed');
    }
    cap.innerHTML = captionHtml(value);
    // Mermaid objects are the N1 SVG now, not the picker emoji —
    // the emoji field stays for Aliya's theme BUTTON only.
    if (!flash) buildGrid(grid, value, sym, theme === 'mermaids' ? null : T.emoji);
  }

  function renderEquation() {
    eqA.innerHTML = digitSpans(solution.a);
    eqB.innerHTML = digitSpans(solution.b);
    if (solved) {
      eqQ.innerHTML = digitSpans(solution.answer);
      eqQ.classList.add('revealed');
      eqQ.classList.remove('predicted');
    } else if (prediction) {
      // A correct guess already flew in: the equation shows it while
      // the remaining moves play out and check it.
      eqQ.innerHTML = digitSpans(prediction.answer);
      eqQ.classList.add('predicted');
    } else {
      eqQ.textContent = powerChallenge ? '…' : '?';
      eqQ.classList.remove('revealed');
      eqQ.classList.remove('predicted');
    }
  }

  function renderNextMove() {
    if (!solution) return;
    renderCancelled();
    if (!clipsReady && soundOn) { nextChip.textContent = 'Getting the voices ready…'; return; }
    if (solved || !movesRemain()) {
      nextChip.innerHTML = 'All cancelled! ' +
        iconHtml('celebrations/party', 'lt-after');
      return;
    }
    if (strategicMode) {
      // No single next move to name: the glowing buttons ARE the choice.
      nextChip.textContent = 'Tap a glowing button — choose how much to cancel!';
      return;
    }
    var amt = solution.moves[stepIndex];
    nextChip.innerHTML = 'Next: <span class="amt">' + E.describeMove(amt) + '</span> from each side — tap the button!';
  }

  /* What has been cancelled so far, in place-value words — the moves
   * already made, added up: two tens and three ones is the 27 coming
   * apart as the children play it. */
  function renderCancelled() {
    var cancelled = solution.b - solution.states[stepIndex].right;
    if (cancelled > 0) {
      cancelledTally.textContent = 'Cancelled: ' + E.captionCount(cancelled);
      cancelledTally.hidden = false;
    } else {
      cancelledTally.hidden = true;
    }
  }

  /* ---------- equation history ----------
   * A record of the states actually visited, in order — never a
   * canonical path. One line per move played (child, auto or demo),
   * plus the start line. It lives INSIDE the equation card, directly
   * below the equation: one place to look, not two. Collapsed by
   * default to exactly the newest line; the toggle expands it into
   * its own internal scroll box (~4 lines tall) without moving
   * anything above it. The live equation bar always carries the
   * current equation; this is a look-back only. In guided mode it
   * is the same record — one line per unit move, collapsed by
   * default. The toggle row is always rendered: at one line it is
   * invisible, not removed, so the card never grows when the second
   * line arrives and the toggle never moves under a finger. */
  function historyTag(i) {
    if (i === 0) return 'Start';
    if (i === historyLines.length - 1) return 'Now';
    return 'Move ' + i;
  }
  function renderHistory(opts) {
    if (!historyListEl || !historyEl) return;
    var flash = !!(opts && opts.flash);
    var prev = null;
    historyListEl.innerHTML = '';
    historyLines.forEach(function (entry, i) {
      var li = el('li', 'history-line');
      var tag = el('span', 'history-tag' + (i === historyLines.length - 1 ? ' now' : ''), historyTag(i));
      li.appendChild(tag);
      var eq = el('span', 'history-eq');
      var lNum = el('span', 'h-num', String(entry.left));
      var rNum = el('span', 'h-num', String(entry.right));
      if (flash && i === historyLines.length - 1 && prev) {
        if (entry.left !== prev.left) lNum.classList.add('chg');
        if (entry.right !== prev.right) rNum.classList.add('chg');
      }
      eq.appendChild(lNum);
      eq.appendChild(document.createTextNode(' − '));
      eq.appendChild(rNum);
      eq.appendChild(document.createTextNode(' = '));
      var ans = el('span', 'h-ans', entry.revealed ? String(solution.answer) : '?');
      eq.appendChild(ans);
      li.appendChild(eq);
      if (entry.moveK > 0) li.appendChild(el('span', 'history-note', '−' + entry.moveK + ' both sides'));
      if (entry.predicted) {
        var star = iconSpan('celebrations/star', 'history-star');
        star.title = 'Guessed here';
        li.appendChild(star);
      }
      historyListEl.appendChild(li);
      prev = entry;
    });
    if (historyToggleEl) {
      var n = historyLines.length;
      // Always rendered: invisible at n <= 1, never removed, so the
      // equation card keeps its height and the toggle never moves.
      historyToggleEl.style.visibility = n <= 1 ? 'hidden' : 'visible';
      historyToggleEl.textContent = historyEl.classList.contains('expanded') ?
        'Show just the newest step' : 'See all ' + n + ' steps';
      historyToggleEl.setAttribute('aria-expanded', String(historyEl.classList.contains('expanded')));
    }
    if (historyEl.classList.contains('expanded') && historyListEl) {
      historyListEl.scrollTop = historyListEl.scrollHeight;
    }
  }
  function clearHistoryRevealTimers() {
    historyRevealTimers.forEach(function (t) { clearTimeout(t); });
    historyRevealTimers = [];
  }
  /* Bottom-up justified reveal (DECISION.md §4.3, superseding the
   * mockups' simultaneous reveal): the terminal line first — the one
   * line whose answer is visible, not declared — then each line above
   * in turn, ~300ms apart. Fire-and-forget, tied to the celebration
   * beat: the banner and the spoken answer proceed while the lines
   * fill in below. Reduced motion fills them all at once. */
  function revealHistoryBottomUp() {
    if (!historyListEl || !solution) return;
    clearHistoryRevealTimers();
    var n = historyLines.length;
    var step = reducedMotion() ? 0 : 300;
    historyLines.forEach(function (entry, i) {
      var delay = (n - 1 - i) * step;
      historyRevealTimers.push(setTimeout(function () {
        entry.revealed = true;
        var li = historyListEl.children[i];
        if (li) {
          var ans = li.querySelector('.h-ans');
          if (ans) { ans.textContent = String(solution.answer); ans.classList.add('pop'); }
        }
      }, delay));
    });
  }

  function setCaption(lines) {
    // lines: [{cls, tag, text}] — the exact words the voices say.
    captionBar.innerHTML = '';
    lines.forEach(function (l) {
      var p = el('p', 'line ' + l.cls + (l.spokenOnly ? ' spoken-only' : ''));
      if (l.tag) { var tag = el('span', 'who-tag', l.tag); p.appendChild(tag); }
      p.appendChild(document.createTextNode(l.text));
      captionBar.appendChild(p);
    });
  }

  /* After a move, only the place that just changed is counted — the
   * changing place is the counting; the rest is already on screen.
   * No name tags on the lines: the voices don't belong to the kids,
   * and the two lines are told apart by colour and order, left then
   * right. (The answer is still spoken — and captioned — in full.) */
  function speakCountWord(side, value, denomination, objects, celebrateZero, voiceOpts) {
    if (!soundOn || silentAuto || document.hidden) return Promise.resolve();
    return playFragment({
      kind: side === 'left' ? 'boy' : 'girl',
      countSide: side, denomination: denomination, value: value,
      detuneCents: voiceOpts && voiceOpts.detuneCents,
      pan: voiceOpts && voiceOpts.pan,
      attribution: { side: side, objects: objects || [] }
    }, 'num-' + value, speechToken).then(function () {
      if (celebrateZero && soundOn && !document.hidden) popSound();
    });
  }


  /* Spoken arithmetic victory (Matt, 2026-12-17): exact Q1 voices,
   * never device TTS. "You got it!" (warm delight) -> "The answer
   * is..." (rising anticipation, other voice) -> "<answer>!"
   * (joyful resolution, first voice, pitch/energy lift on the
   * sprite number). Gender assignments reverse on alternating
   * victories, persisted per quest+profile. Asymmetrical pauses
   * make the answer the climax; celebration music is presented
   * only after this resolves, so nothing competes. Exactly once
   * per solved problem; clips unavailable = silence, not TTS.
   * Mute/skip/cancellation honoured via soundOn + speechToken. */
  var victoryNarratedKey = null;
  async function narrateVictory(answer) {
    if (!soundOn || document.hidden) return;
    var key = (exercise && exercise.id) || (solution.a + ':' + solution.b);
    if (victoryNarratedKey === key) return;
    victoryNarratedKey = key;
    var flipKey = 'victory-voice-flip:' + profileName;
    var flip = read(flipKey, '0') === '1';
    store(flipKey, flip ? '0' : '1');
    var first = flip ? 'boy' : 'girl';
    var second = flip ? 'girl' : 'boy';
    var token = speechToken;
    function clip(kind, frag, opts) {
      opts = opts || {};
      return playFragment({
        kind: kind, countSide: kind === 'boy' ? 'left' : 'right',
        denomination: 1, value: answer,
        attribution: opts.attribution || null,
        detuneCents: opts.detuneCents || 0,
        pan: kind === 'boy' ? -0.4 : 0.4, gain: opts.gain || 1,
        noSpeechFallback: true
      }, frag, token);
    }
    await clip(first, 'victory-got-it');
    if (!soundOn || token !== speechToken) return;
    await new Promise(function (r) { setTimeout(r, 350); });
    if (!soundOn || token !== speechToken) return;
    await clip(second, 'victory-answer-is');
    if (!soundOn || token !== speechToken) return;
    await new Promise(function (r) { setTimeout(r, 550); });
    if (!soundOn || token !== speechToken) return;
    /* Only the answer number itself is quantity speech, and the
     * quantity it names is the equation answer — not either panel. */
    await clip(first, 'num-' + answer,
      { detuneCents: 140, gain: 1.25, attribution: { target: eqQ } });
  }

  /* Visible counting caption + boundary notes (captioned, never
   * spoken). The regroup note names the opened ten; the old spoken
   * "Now take ones from a ten" instruction is gone — the counting
   * sequence itself establishes the ten available ones. */
  function countingCaptionLines(plan, amount, landingNotes, uptoBeat, initialSegment) {
    var lines = [{ cls: 'note counting-caption',
      text: window.CountingPlan.caption(plan, uptoBeat, initialSegment) + '.' }];
    if (uptoBeat !== undefined && uptoBeat < plan.beats.length - 1) return lines;
    var st = plan.end;
    if (amount % 10 !== 0 && st.left % 10 === 0 && st.left > 0 &&
        st.right > 0 && st.right < 10) {
      lines.push({ cls: 'note', text: E.tensAndZeroOnes(st.left) + '. Now take ones from a ten.' });
    }
    (landingNotes || []).forEach(function (text) {
      lines.push({ cls: 'note', text: text });
    });
    return lines;
  }


  /* ---------- strategic choice badges ----------
   * groupRows(k): split a quantity into rows as equal as possible,
   * bigger row(s) on top — the grouping rule for a choice badge.
   * Pure and unit-testable. Returns { rows, tens, onesRow }:
   *   rows — row lengths (per-unit counts, or ten-block counts when
   *     tens is true); onesRow — a trailing row of single icons when
   *     k > 30 is not a multiple of ten (e.g. a HALF move of 35 is
   *     3 tens + 5 ones).
   *   k <= 15: 2 rows, ceil on top (5 -> [3,2], 7 -> [4,3]).
   *   16 <= k <= 30: 3 rows, as equal as possible (20 -> [7,7,6]).
   *   k > 30: ten-group blocks instead of per-unit icons — 2 rows
   *     when blocks <= 4, else 3 rows, as equal as possible
   *     (40 -> [2,2] blocks, 50 -> [2,2,1], 90 -> [3,3,3]).
   *   The numeral always carries the exact count. */
  function groupRows(k) {
    var rows;
    if (k <= 1) return { rows: [1], tens: false, onesRow: 0 };
    if (k <= 15) {
      var top = Math.ceil(k / 2);
      rows = [top, k - top];
    } else if (k <= 30) {
      var base = Math.floor(k / 3), rem = k % 3;
      rows = [base + (rem > 0 ? 1 : 0), base + (rem > 1 ? 1 : 0), base];
    } else {
      var blocks = Math.floor(k / 10);
      if (blocks <= 4) {
        var btop = Math.ceil(blocks / 2);
        rows = [btop, blocks - btop];
      } else {
        var bbase = Math.floor(blocks / 3), brem = blocks % 3;
        rows = [bbase + (brem > 0 ? 1 : 0), bbase + (brem > 1 ? 1 : 0), bbase];
      }
      return { rows: rows.filter(function (n) { return n > 0; }), tens: true, onesRow: k % 10 };
    }
    return { rows: rows.filter(function (n) { return n > 0; }), tens: false, onesRow: 0 };
  }

  /* One icon of the theme's primary (left-side) object — the blue car /
   * teal mermaid — reusing the existing SVG symbols, never emoji. */
  function badgeIconHtml(sizePx) {
    var sym = THEMES[theme].leftSym;
    var wide = sym.indexOf('mermaid') === 0;
    var vb = wide ? '0 0 460 266' : '0 0 44 26';
    var h = Math.max(2, Math.round(sizePx * (wide ? 266 / 460 : 26 / 44)));
    return '<svg viewBox="' + vb + '" width="' + sizePx + '" height="' + h + '" aria-hidden="true"><use href="#' + sym + '"></use></svg>';
  }

  /* The badge on a choice button: a big numeral plus the same amount
   * as grouped icons (groupRows). Icon size shrinks with row length so
   * a row never exceeds the button width. Ten-blocks show a mini
   * ten-grid (5x2) while the minis stay >= 3px; past that they render
   * as solid ten-chips — still countable as tens, with the numeral
   * carrying the exact count. */
  /* Icon size for one badge row of n icons (UX-REVIEW §d): the row
   * budget is 62px inside the 84px button (78px shrunk), gap 3px,
   * or 2px when the row has >= 8 icons; px is clamped to [4, cap]. */
  function badgeIconPx(n, cap) {
    var gap = n >= 8 ? 2 : 3;
    return Math.max(4, Math.min(cap, Math.floor((62 - gap * (n - 1)) / n)));
  }
  function badgeHtml(k) {
    var g = groupRows(k);
    var html = '<span class="choice-badge">';
    html += '<span class="choice-num">' + k + '</span>';
    if (!g.tens) {
      var maxRow = Math.max.apply(null, g.rows);
      var px = badgeIconPx(maxRow, 20);
      g.rows.forEach(function (n) {
        html += '<span class="badge-row"' + (n >= 8 ? ' style="gap:2px"' : '') + '>';
        for (var i = 0; i < n; i++) html += badgeIconHtml(px);
        html += '</span>';
      });
    } else {
      var maxBlocks = Math.max.apply(null, g.rows);
      var blockPx = Math.floor((62 - (maxBlocks - 1) * 3) / maxBlocks);
      var miniPx = Math.floor((blockPx - 4) / 5);
      var solid = miniPx < 3;
      g.rows.forEach(function (n) {
        html += '<span class="badge-row">';
        for (var b = 0; b < n; b++) {
          if (solid) {
            html += '<span class="ten-block solid" style="width:' + blockPx + 'px;height:' + Math.max(8, Math.round(blockPx * 0.58)) + 'px"></span>';
          } else {
            html += '<span class="ten-block" style="width:' + blockPx + 'px">';
            for (var m = 0; m < 10; m++) html += badgeIconHtml(miniPx);
            html += '</span>';
          }
        }
        html += '</span>';
      });
      if (g.onesRow > 0) {
        var opx = badgeIconPx(g.onesRow, 12);
        html += '<span class="badge-row"' + (g.onesRow >= 8 ? ' style="gap:2px"' : '') + '>';
        for (var j = 0; j < g.onesRow; j++) html += badgeIconHtml(opx);
        html += '</span>';
      }
    }
    html += '</span>';
    return html;
  }

  /* Test hook (precedent: Addition Quest's window.AdditionQuestFlight):
   * the pure grouping rule, so the UI test can pin it without DOM. */
  window.CancellationQuestStrategic = { groupRows: groupRows };

  /* Test hook for the animation redesign: the pieces jsdom can assert
   * without wall-clock timing — the pure roll, the per-variant phase
   * table, the move token and its guard, the tens-boundary rule.
   * startRoll is exposed so the suite can drive the roll's rAF loop
   * with synthetic timestamps and pin the boundary hold. */
  window.CancellationQuestAnimation = {
    rollDigits: rollDigits,
    startRoll: startRoll,
    phasesFor: phasesFor,
    pairHoldFor: pairHoldFor,
    rowsFor: rowsFor,
    isBoundaryMove: isBoundaryMove,
    separationOffsetFor: separationOffsetFor,
    token: function () { return moveToken; },
    guarded: guarded
  };

  /* ---------- choice row ----------
   * One centered row of identical rectangular buttons directly under
   * the equation card (UX-REVIEW §d): badge only — a numeral plus the
   * same cars/mermaids grouped (groupRows) — no landmark pictures,
   * no names, no scenery anywhere. Non-options are hidden, not
   * greyed out: the row holds exactly the options, 1–4 of them,
   * centered, on one baseline. In strategic mode the buttons are
   * the offered moves, ascending by k; in guided mode there is
   * exactly one button showing the next engine move. The row itself
   * keeps a fixed height at every count, so 1↔4 never moves it. */
  /* The current offered moves, derived from the current state — the
   * single source for the choice buttons. Empty in guided mode. */
  function computeOffers() {
    if (!strategicMode || !SM || !solution) return [];
    var st = solution.states[stepIndex];
    if (!st || st.right <= 0) return [];
    return SM.selectMoves({ left: st.left, right: st.right }, { maxChoices: 4 }).offered;
  }
  function refreshChoices() {
    strategicOffers = computeOffers();
    buildChoices();
  }

  /* The ordinary-play borrow cue, the mirror of Addition Quest's
   * empty spaces: when the remaining ones to cancel outnumber the
   * loose ones, those loose ones are outlined dashed — taking them
   * lands on the round ten — and the choice that takes exactly
   * them (when bridging offers it) carries the same outline. Once
   * on the round ten, the lowest ten row is outlined instead: that
   * is the ten about to open. The cue is re-read from the board at
   * every step (43 − 7 outlines three ones, then one, then the
   * ten), never appears inside Power of Ten, which paints its own
   * cues, nor while the objects are hidden. */
  function ordinaryBorrow() {
    if (!solution || solved || superHidden || powerChallenge ||
        (powerTen && powerTen.active())) return null;
    var st = solution.states[stepIndex];
    if (!st || st.right <= 0 || st.right >= 10) return null;
    var ones = st.left % 10;
    if (ones > 0 && st.right > ones) return { kind: 'land', k: ones };
    if (ones === 0 && st.left >= 10) return { kind: 'open', k: 0 };
    return null;
  }
  function paintBorrowCue() {
    $all('[data-need-mark]').forEach(function (node) { delete node.dataset.needMark; });
    var borrow = ordinaryBorrow();
    if (!borrow) return;
    if (borrow.kind === 'land') {
      $all('.obj', leftGrid).slice(-borrow.k).forEach(function (node) {
        node.dataset.needMark = 'reach';
      });
    } else {
      var tens = $all('.rowband.ten', leftGrid);
      if (tens.length) tens[tens.length - 1].dataset.needMark = 'open';
    }
  }

  function buildChoices() {
    if (!choiceRowEl) return;
    choiceRowEl.innerHTML = '';
    // The buttons, in reading order: offered moves ascending by k in
    // strategic mode; the single next engine move in guided mode.
    var ks = [];
    if (strategicMode) {
      ks = strategicOffers.map(function (o) { return o.k; });
    } else if (solution && movesRemain()) {
      ks = [solution.moves[stepIndex]];
    }
    var borrow = ordinaryBorrow();
    ks.forEach(function (k) {
      var lands = borrow && borrow.kind === 'land' && k === borrow.k;
      var b = el('button', 'choice-btn' + (lands ? ' need-choice' : ''));
      b.type = 'button';
      b.dataset.choiceK = k;
      b.setAttribute('aria-label', 'Cancel ' + k + ' from both sides' +
        (lands ? ' — lands on the round ten' : ''));
      b.innerHTML = badgeHtml(k);
      b.addEventListener('click', function () { onChoice(b); });
      choiceRowEl.appendChild(b);
    });
    updateChoiceState();
  }

  function updateChoiceState() {
    if (powerTen) powerTen.sync(animating);
    $all('.choice-btn').forEach(function (b) {
      b.disabled = animating || solved || !clipsReady || keypadOpen || autoCompleting || superHidden;
    });
    // The step-0 nudge lives on the row, not the buttons: the row is
    // what invites the first tap, and it never moves.
    if (choiceRowEl) choiceRowEl.classList.toggle('nudge', clipsReady && !animating && !solved && stepIndex === 0);
    $all('.mode-picker button').forEach(function (b) { b.disabled = animating || !clipsReady || keypadOpen || !!(powerTen && powerTen.active()); });
    if (themeControl) themeControl.refresh();
    newMysteryBtn.disabled = animating || !solved ||
      !!(powerTen && powerTen.awaitingPresentation());
    updatePredictionControl();
  }

  /* Moving/decorative overlays live INSIDE the quantities board,
   * whose isolation makes one stacking context: the counting lanes
   * (z-index 65, opaque panel background) then paint above flights
   * (60), signal (61), destination ring (59) and bursts/shockwave
   * (6), so nothing crossing between the garages can cover the
   * trail, brackets, labels or arrows. Coordinates are
   * board-relative; the board is the offset parent. Falls back to
   * the page host only if the board is somehow absent. */
  function boardOverlay() {
    var board = leftGrid && leftGrid.closest
      ? leftGrid.closest('.quantities') : null;
    if (!board) return { host: pageEl, left: null, top: null };
    var r = board.getBoundingClientRect();
    return { host: board, left: r.left, top: r.top };
  }

  /* One burst at a viewport point — the collision, drawn. Both
   * groups meet each other in the gap between the panels, so every
   * collision (tapped or auto) is at that meeting point.
   * (Coordinates are viewport-relative; burstAtPoint converts them
   * against the board host, so particles pass behind the lanes.) */
  function burstAtPoint(clientX, clientY, chars) {
    var host = boardOverlay().host;
    var hr = host.getBoundingClientRect();
    var cx = clientX - hr.left;
    var cy = clientY - hr.top;
    for (var i = 0; i < 14; i++) {
      var s = iconSpan(chars[i % chars.length], 'burst');
      s.style.left = cx + 'px'; s.style.top = cy + 'px';
      var ang = (i / 14) * Math.PI * 2 + Math.random() * 0.6;
      var dist = 46 + Math.random() * 55;
      s.style.setProperty('--dx', Math.cos(ang) * dist + 'px');
      s.style.setProperty('--dy', (Math.sin(ang) * dist - 24) + 'px');
      host.appendChild(s);
      setTimeout(function (n) { n.remove(); }.bind(null, s), 950);
    }
  }

  function meetingPoint() {
    return $('.cancel-seam').getBoundingClientRect();
  }

  /* Auto-scroll must never fight a child who just scrolled on
   * purpose: remember wheel/touch scrolls and stand down briefly. */
  var lastUserScrollAt = 0;
  ['wheel', 'touchmove'].forEach(function (type) {
    window.addEventListener(type, function () { lastUserScrollAt = window.__lastUserScrollAt = Date.now(); }, { passive: true });
  });
  function userScrolledRecently() { return Date.now() - lastUserScrollAt < 2500; }


  /* Focal visibility: a brief effect whose focal point is offscreen
   * is an effect the child never sees. Before such moments (answer
   * flight, guess flight), scroll just enough to frame the focal
   * elements; no scroll when already visible. */
  async function ensureFocalVisible(els) {
    var rects = (els || []).filter(Boolean).map(function (e) { return e.getBoundingClientRect(); })
      .filter(function (r) { return r.width || r.height; });
    if (!rects.length || !window.innerHeight) return;
    var top = Math.min.apply(null, rects.map(function (r) { return r.top; }));
    var bottom = Math.max.apply(null, rects.map(function (r) { return r.bottom; }));
    var margin = 10;
    if (top >= margin && bottom <= window.innerHeight - margin) return;
    var dest = Math.max(0, window.scrollY + top - margin);
    if (Math.abs(dest - window.scrollY) < 4) return;
    try { window.scrollTo({ top: dest, behavior: reducedMotion() ? 'auto' : 'smooth' }); }
    catch (e) { window.scrollTo(0, dest); }
    if (!reducedMotion()) await sleep(480);
  }

  function focusMeeting() {
    if (powerTen && powerTen.active()) return;
    if (userScrolledRecently()) return;
    var seam = meetingPoint();
    var available = window.innerHeight;
    if (seam.height && seam.bottom > available - 65) {
      window.scrollBy(0, seam.bottom - available + 110);
    }
  }

  /* The collision: two whole rows meeting at the gap midpoint explode
   * into a double burst of stars and sparks, and the tapped button
   * thumps as tap feedback (it is not the destination any more — the
   * button's role ends at the tap). Single objects keep the small
   * burst above. One neutral set for every tap — the landmarks and
   * their per-place magic are gone, so the collision is the same
   * everywhere. */
  function bigBurstAtPoint(cx, cy, amount, btn) {
    burstAtPoint(cx, cy, ['celebrations/burst', 'celebrations/sparkles', 'celebrations/star', 'celebrations/burst']);
    setTimeout(function () { burstAtPoint(cx, cy, ['celebrations/burst', 'celebrations/sparkles', 'celebrations/star', 'celebrations/burst']); }, 130);
    shockwaveAtPoint(cx, cy);
    if (amount >= 100) {
      // A hundred is the biggest smash in the game: a third burst and a
      // little shake of the whole page.
      setTimeout(function () { burstAtPoint(cx, cy, ['celebrations/burst', 'celebrations/star', 'celebrations/sparkles', 'celebrations/burst']); }, 260);
      var page = document.querySelector('.page');
      if (page) {
        page.classList.add('shake');
        setTimeout(function () { page.classList.remove('shake'); }, 350);
      }
    }
    if (btn) {
      btn.classList.add('boom');
      setTimeout(function () { btn.classList.remove('boom'); }, 550);
    }
  }

  /* An expanding ring at the collision point — the smash, drawn. */
  function shockwaveAtPoint(clientX, clientY) {
    var host = boardOverlay().host;
    var hr = host.getBoundingClientRect();
    var s = el('span', 'shockwave');
    s.style.left = (clientX - hr.left) + 'px';
    s.style.top = (clientY - hr.top) + 'px';
    host.appendChild(s);
    setTimeout(function () { s.remove(); }, 650);
  }

  /* A tiny buzz when the rows collide — phones only, harmless elsewhere. */
  function vibrate(amount) {
    try { if (navigator.vibrate) navigator.vibrate(amount >= 10 ? 30 : 12); } catch (e) {}
  }

  /* ---------- flight to the pressed button ----------
   * The cancellation first shows in place: the matching objects sit
   * highlighted in their aligned positions while the amount is narrated,
   * so it is obvious exactly which ones cancel. Then the REAL objects
   * lift off together — one whole group per side, never a partial row —
   * and fly up to the button the kid just tapped, arriving together
   * to collide and explode there. Only then do the survivors slide up
   * together to take their place. */
  /* The glow colour is the place that is moving: blue for tens,
   * orange for ones, purple for hundreds — the same colours as the
   * digits, so the flight and the numbers teach the same thing.
   * By place, not by exact amount: a 30-cancel is tens, not ones,
   * and a 250-cancel is hundreds. */
  function glowFor(amount) {
    return amount >= 100 ? 'glow-hun' : amount >= 10 ? 'glow-ten' : 'glow-one';
  }
  function liftObjects(side, nodes, slots, board, timing, holdMs, defer) {
    var grid = side === 'left' ? leftGrid : rightGrid;
    var origin = board.getBoundingClientRect();
    var archive = corridorEl();
    var archiveRect = archive.getBoundingClientRect();
    var metrics = corridorMetrics();
    var sources = nodes.map(function (n) { return n.getBoundingClientRect(); });
    var targets = slots.map(function (slot) {
      return QuestGeometry.inViewport(
        corridorSlotBox(side, slot, metrics), archiveRect);
    });
    var wrap = el('div', 'flying garage-flight telegraph ' + glowFor(nodes.length));
    var first = sources[0], target = targets[0];
    var dx = target.left - first.left;
    var dy = target.top - first.top;
    wrap.style.left = (first.left - origin.left) + 'px';
    wrap.style.top = (first.top - origin.top) + 'px';
    wrap.style.width = first.width + 'px';
    wrap.style.height = first.height + 'px';
    board.appendChild(wrap);
    var adjustments = [];
    nodes.forEach(function (node, i) {
      var source = sources[i], dest = targets[i];
      node.style.transition = 'none';
      node.style.transform = 'none';
      node.style.left = (source.left - first.left) + 'px';
      node.style.top = (source.top - first.top) + 'px';
      node.style.width = dest.width + 'px';
      node.style.height = dest.height + 'px';
      wrap.appendChild(node);
    });

    var endTransform = 'translate(' + dx + 'px,' + dy + 'px)';
    var resolveLanded;
    var landed = new Promise(function (res) { resolveLanded = res; });
    var started = false;
    function start() {
      if (started) return;
      started = true;
      nodes.forEach(function (node, i) {
        var dest = targets[i];
        var anim = QuestGeometry.aimObject(node, dest.left - target.left, dest.top - target.top, timing);
        if (anim) adjustments.push(anim);
      });
      if (timing && wrap.animate) {
        var flight = wrap.animate([
          { transform: 'translate(0px,0px)' },
          { transform: endTransform }
        ], timing);
        Promise.all([flight].concat(adjustments).map(function (anim) {
          return anim.finished.catch(function () {});
        })).then(resolveLanded);
      } else {
        wrap.style.transform = endTransform;
        resolveLanded();
      }
    }
    if (!defer) start();
    var finished = landed.then(function () {
      if (!holdMs || !wrap.isConnected || !wrap.animate) return;
      return wrap.animate([{ transform: endTransform }, { transform: endTransform }],
        { duration: holdMs, fill: 'forwards' }).finished.catch(function () {});
    });
    function preserve() {
      nodes.forEach(function (node, i) {
        var slot = slots[i];
        node.dataset.historyX = slot.x;
        node.dataset.historyY = slot.y;
        node.dataset.side = side;
        node.classList.remove('speaking');
        node.classList.add('cancelled');
        delete node.dataset.powerMark;
        node.style.transition = '';
        archive.appendChild(node);
        markPairCancelled(slot);
      });
      adjustments.forEach(function (animation) {
        if (animation.cancel) animation.cancel();
      });
      wrap.remove();
      layoutCorridor();
    }
    return { landed: landed, finished: finished, preserve: preserve, start: start };
  }

  /* ---------- animation redesign (DECISION.md, 2026-12-06) ----------
   * One master visual timeline per move, built from a per-variant phase
   * table — durations are data, not scattered literals. Variants:
   * normal (tapped), auto (post-guess demo: same beats, collapsed,
   * no button-origin signal), reduced (a real no-motion mode: no
   * signal, no ring, no flight, no roll — instant swap, the meeting
   * pairs marked in their preserved positions). Legibility floors:
   * signal >= 180 ms, highlight hold >= 100 ms, paired hold >= 120 ms,
   * roll step >= 50 ms. Time budgets (tap -> next-tappable, visual
   * only): ones <= 1.5 s, ten <= 2.0 s, hundred <= 2.5 s. The
   * pairHold in the table is the 1-row value; phasesFor scales it per
   * amount (pairHoldFor), so a 100-cancel holds longer than a
   * 10-cancel. The 1-row 250 ms is paid for by trimming the flight
   * 660 -> 610 ms, so ones stay inside their 1.5 s budget. */
  var MOVE_PHASES = {
    normal: { signal: 280, telegraph: 300, flight: 610, pairHold: 250, settle: 300 },
    auto: { signal: 0, telegraph: 140, flight: 460, pairHold: 140, settle: 140 },
    reduced: { signal: 0, telegraph: 0, flight: 0, pairHold: 0, settle: 0 }
  };
  function rowsFor(amount) {
    return Math.max(1, Math.ceil((amount || 0) / 10));
  }
  /* The paired hold scales with the rows to read: one row is a
   * glance, ten rows need a real look. Auto stays faster than normal
   * at every size. The 4-9-row band (40-90 cancels) sits between the
   * 2-3-row and 10+-row values. */
  function pairHoldFor(amount, auto) {
    var rows = rowsFor(amount);
    if (auto) return rows <= 1 ? 140 : rows <= 3 ? 200 : rows < 10 ? 225 : 250;
    return rows <= 1 ? 250 : rows <= 3 ? 350 : rows < 10 ? 400 : 450;
  }
  function phasesFor(auto, amount) {
    var base = MOVE_PHASES[reducedMotion() ? 'reduced' : (auto ? 'auto' : 'normal')];
    if (base === MOVE_PHASES.reduced) return base;
    return { signal: base.signal, telegraph: base.telegraph, flight: base.flight,
      pairHold: pairHoldFor(amount, auto), settle: base.settle };
  }
  /* ---------- group boundaries (Unified Reversible Mathematical
   * UX, §8) ----------
   * The in-grid outlines (ten rowbands, hundred-bands, the ones
   * rowband holding a five) are the completed groups' boundaries.
   * layoutPools rebuilds them on every layout, so the marks below
   * are applied to the live elements before a lift and wash out
   * with the settle rebuild — no stale state. Grouping may be
   * absent (script failed to load): every use below falls back to
   * the move's own boundary/hundredBreak flags, never crashing
   * the game. */
  function groupingDiff(before, after) {
    if (typeof Grouping === 'undefined' || !Grouping || typeof Grouping.diff !== 'function') return null;
    try { return Grouping.diff(before, after); } catch (e) { return null; }
  }
  /* A boundary size in diff().boundaries genuinely opens only when
   * the count of whole groups at that scale changes by more than
   * the whole groups the move itself carries: a ten leaving intact
   * (60 -> 50) crosses no group, even when the endpoint lands on
   * a multiple. Without this filter a whole-group transfer would
   * show a group opening that never happened. */
  function genuineBoundaries(d, amount) {
    if (!d || !d.boundaries || !d.boundaries.length) return [];
    var from = d.from, to = d.to;
    return d.boundaries.filter(function (s) {
      var change = d.direction === 'compose'
        ? Math.floor(to / s) - Math.floor(from / s)
        : Math.floor(from / s) - Math.floor(to / s);
      return change > Math.floor(amount / s);
    });
  }
  /* The decomposition beat's length: the boundary transition is
   * ~350 ms, so the beat lets it finish; auto collapses it like
   * every other beat. Kept out of phasesFor (its exact shape is
   * pinned by cancellation-flight.test.cjs) — same timeline, one
   * more named duration. Boundary moves run past the 1.5 s
   * ones-budget by this beat alone; that is the beat's cost, paid
   * only when a group actually opens. */
  function decompHoldMs(auto) { return auto ? 140 : 350; }
  /* Focal discipline for one beat: only the focal elements carry
   * --focal; every other completed boundary on the board carries
   * --quiet while the beat runs. */
  function quietBoundaries(focal) {
    $all('.group-boundary').forEach(function (b) {
      if (focal.indexOf(b) < 0) b.classList.add('group-boundary--quiet');
    });
  }
  function clearBoundaryMarks() {
    $all('.group-boundary--opening, .group-boundary--quiet, .group-boundary--focal').forEach(function (b) {
      b.classList.remove('group-boundary--opening');
      b.classList.remove('group-boundary--quiet');
      b.classList.remove('group-boundary--focal');
    });
  }
  /* The band(s) a decomposition opens, in the left grid before the
   * lift: the rowband at the picked group's bottom row — the LAST
   * picked object, the bottom-most row of the group — (the ten, or
   * the ones row holding a five, that opens), plus the hundred-band
   * containing that row when a hundred opens. For a 1-move that
   * breaks a ten the picked one sits in the bottom ten's row, so
   * this marks the ten that opens; for a 100-open it marks the
   * hundred's bottom ten row plus the hundred-band. Rowbands sit in
   * DOM order, one per row. */
  function openingBandsFor(grid, picked, sizes) {
    var out = [];
    function push(n) { if (n && out.indexOf(n) < 0) out.push(n); }
    var row = null;
    for (var i = picked.length - 1; i >= 0; i--) {
      var y = picked[i].dataset ? Number(picked[i].dataset.y) : NaN;
      if (isFinite(y)) { row = y; break; }
    }
    if (row == null) {
      var tens = $all('.rowband.ten', grid);
      push(tens[tens.length - 1]);
      if (sizes.indexOf(100) >= 0) { var hb = $all('.hundred-band', grid); push(hb[hb.length - 1]); }
      return out;
    }
    var rowbands = $all('.rowband', grid);
    if (sizes.indexOf(10) >= 0 || sizes.indexOf(50) >= 0 || sizes.indexOf(5) >= 0) push(rowbands[row]);
    if (sizes.indexOf(100) >= 0) { var hundreds = $all('.hundred-band', grid); push(hundreds[Math.floor(row / 10)]); }
    return out;
  }
  /* The inverse separation (Approach-Pause-Fuse played backwards):
   * before the picked objects depart, the constituents of the group
   * that opens visibly separate from it — the same intermediate
   * arrangement composition stages at, evaluated in the opposite
   * direction (Grouping.stageFrames). o: { sizes, picked: [{group,
   * x, y}], occupied: ["x,y" keys of the non-picked left objects] }.
   * Returns { dxCells, dyRows } (fractions of a cell / row) or null
   * when the group opens without a physical separation to show.
   *   ten / tens: picked members of an intact ten — a ten opening,
   *     or whole tens leaving a fifty or a hundred — drop half a row
   *     toward the ones row, the inverse of the tens staging one row
   *     below their final rows in Addition Quest. Half a row, not a
   *     full one: a Cancellation grid carries no spare row below its
   *     bottom group, so a full row would drop the objects out of
   *     the panel; the stage identity (separate -> pause -> depart,
   *     same participants, same direction) is what is shared, not
   *     the pixel offset.
   *   five: picked tail ones slide one cell right, opening the gap
   *     composition closes when a five fuses — only when every
   *     picked square + 1 is free (100-1's picked one sits on the
   *     last square, so it gets the band-only beat).
   * A ten that broke at the ones-phase entry (10-3, 20-3) is already
   * open before the tap: its picked ones are tail ones, so neither
   * rule fires and the beat stays band-only — the separation was
   * presented at entry, and the beat still precedes the departure.
   * Likewise the 30 -> 29 false positive (a ten boundary crossed
   * after the ten already broke) moves nothing: its picked one is a
   * tail one. */
  function separationOffsetFor(o) {
    var sizes = o.sizes || [];
    function has(s) { return sizes.indexOf(s) !== -1; }
    var picked = o.picked || [];
    if (!picked.length) return null;
    var occupied = {};
    (o.occupied || []).forEach(function (k) { occupied[k] = true; });
    var anyTen = picked.some(function (p) { return p.group === 'ten'; });
    if ((has(10) || has(50) || has(100)) && anyTen) {
      // Every picked object drops together, so a picked object may
      // land where another picked object stood — only survivors
      // block, and a half-row drop blocks nothing.
      return { dxCells: 0, dyRows: 0.5 };
    }
    if (has(5) && picked.every(function (p) { return p.group === 'one'; })) {
      for (var i = 0; i < picked.length; i++) {
        if (picked[i].x + 1 >= 10) return null;
        if (occupied[(picked[i].x + 1) + ',' + picked[i].y]) return null;
      }
      return { dxCells: 1, dyRows: 0 };
    }
    return null;
  }
  /* The picked objects' separation, applied for the beat: compose
   * the offset onto each node's current positional transform (a
   * style transition animates it over the beat), and leave the
   * offset transform in place — liftObjects reads the separated
   * rects and re-parents from there. The transition is switched off
   * before the lift, so the return to no transform is instant, not
   * a second animation. Returns the nodes, or null. Guarded: any
   * failure degrades to the band-only beat, never a broken move. */
  function applySeparation(nodes, offset, holdMs) {
    try {
      var geometry = geometryFor(leftGrid);
      var lastRow = Math.max.apply(null, nodes.map(function (n) { return Number(n.dataset.y); }));
      var dy = offset.dyRows * (geometry.row(lastRow + 1) - geometry.row(lastRow));
      nodes.forEach(function (n) {
        var column = Number(n.dataset.x);
        var dx = geometry.column(column + offset.dxCells) - geometry.column(column);
        var old = n.style.transform || '';
        n.style.transition = 'transform ' + holdMs + 'ms ease';
        n.style.transform = old ? old + ' translate(' + dx + 'px,' + dy + 'px)'
          : 'translate(' + dx + 'px,' + dy + 'px)';
      });
      return true;
    } catch (e) { return false; }
  }
  function clearSeparationTransition(nodes) {
    nodes.forEach(function (n) { try { n.style.transition = 'none'; } catch (e) {} });
  }
  /* The pre-move plan's group tags for the picked left objects:
   * the single source for whether a picked object is still a member
   * of an intact ten (it separates) or already a loose tail one
   * (it does not). Returns null when the layout is unavailable. */
  function pickedGroupsFor(nodes) {
    try {
      if (typeof CancellationLayout === 'undefined' || !CancellationLayout ||
          typeof CancellationLayout.plan !== 'function') return null;
      var plan = CancellationLayout.plan(solution, stepIndex);
      var byId = {};
      plan.left.forEach(function (p) { byId[p.id] = p; });
      var pickedIds = {};
      nodes.forEach(function (n) { pickedIds[Number(n.dataset.id)] = true; });
      var picked = [], occupied = [];
      plan.left.forEach(function (p) {
        if (pickedIds[p.id]) {
          var borrowing = powerTen && powerTen.active() && stepIndex === 1;
          picked.push({ group: borrowing ? 'ten' : p.group, x: p.x, y: p.y });
        }
        else occupied.push(p.x + ',' + p.y);
      });
      return { picked: picked, occupied: occupied };
    } catch (e) { return null; }
  }
  /* A delayed visual only runs if its move is still the current one. */
  function guarded(token, fn) {
    return function () { if (token === moveToken) fn(); };
  }

  /* Place-digit roll (pure): the digits to display at `progress`
   * (0..1) of a move from `from` to `to`. A ten moves as a unit —
   * the tens digit steps once, ones frozen; a hundred steps hundreds
   * once; a multi-unit move steps hundreds, then tens, then ones
   * (the engine's own decomposition), ones wrapping through 0 at
   * tens boundaries with the tens ticking at the wrap. Steps are
   * spread evenly across the flight, the last step landing just
   * before the flight ends so the snap at landing confirms it.
   * Tens boundaries are a linked event, never a smooth roll: when
   * the move starts on a round ten and its first business is a ones
   * step that wraps (70 -> 69, 100 -> 99), the digits hold at `from`
   * for the whole flight — the decomposition beat plays first, then
   * both digits change together at the snap. */
  /* The roll step unit (§8): an intact group steps once at its own
   * scale — a fifty leaving steps 150 -> 100 in one step, a hundred
   * 100 -> 0 in one — never five tens or ten tens for one intact
   * group. Smaller or mixed moves keep the place roll (hundreds,
   * then tens, then ones), so a 27 still rolls tens then ones and
   * a 5 still rolls in ones. Grouping.numericSteps is the step
   * list when the script loaded; the local list is identical when
   * it did not. */
  function rollUnit(k) {
    if (k % 100 === 0) return 100;
    if (k % 50 === 0) return 50;
    return 0;
  }
  function rollSteps(from, to, unit) {
    var G = (typeof Grouping !== 'undefined') ? Grouping : null;
    if (G && typeof G.numericSteps === 'function') {
      try { return G.numericSteps(from, to, unit); } catch (e) {}
    }
    var steps = [], dir = to > from ? 1 : -1, cur = from;
    while (cur !== to) { var nx = cur + dir * unit; steps.push({ from: cur, to: nx, unit: unit }); cur = nx; }
    return steps;
  }
  function rollDigits(from, to, progress) {
    if (progress == null || !(progress >= 0)) progress = 0;
    if (progress > 1) progress = 1;
    if (progress >= 1) return E.placeValue(to);
    if (progress <= 0 || from === to) return E.placeValue(from);
    var dir = to < from ? -1 : 1;
    var diff = Math.abs(to - from);
    var hun = Math.floor(diff / 100), ten = Math.floor((diff % 100) / 10), one = diff % 10;
    if (from % 10 === 0 && one > 0) return E.placeValue(from); // boundary stop
    var unit = rollUnit(diff);
    if (unit) {
      var steps = rollSteps(from, to, unit);
      var total = steps.length;
      var done = Math.min(total, Math.floor(progress * total + 0.5));
      return E.placeValue(done === 0 ? from : steps[done - 1].to);
    }
    var nSteps = hun + ten + one;
    var idx = Math.min(nSteps, Math.floor(progress * (nSteps + 1)));
    var value = from, remaining = idx;
    var h = Math.min(hun, remaining); value += dir * 100 * h; remaining -= h;
    var t = Math.min(ten, remaining); value += dir * 10 * t; remaining -= t;
    value += dir * remaining;
    return E.placeValue(value);
  }
  /* A tens boundary the roll must stop for: the tens digit changes
   * while the move is not a pure tens/hundreds move — i.e. a ones
   * step wraps (70 -> 69). Pure ten/hundred moves step their own
   * place with the others frozen, so they are not boundaries. */
  function isBoundaryMove(from, to, amount) {
    return amount % 10 !== 0 && Math.floor(from / 10) !== Math.floor(to / 10);
  }

  var rollRaf = null;
  /* One roll step, in place: mutate the existing place spans'
   * textContent — never innerHTML per step (that would destroy the
   * spans emphasize() targets and restart the flash). The span set
   * is rebuilt only at a place-count boundary (100 -> 99 loses
   * .d-hun, 9 -> 10 gains .d-tens). The caption is NOT touched per
   * step — it updates only at the snap, so aria-live never thrashes. */
  function applyRollStep(which, from, to, progress) {
    var num = which === 'left' ? leftNum : rightNum;
    if (!num) return;
    var d = rollDigits(from, to, progress);
    var displayed = d.hundreds * 100 + d.tens * 10 + d.ones;
    var needHun = displayed >= 100, needTens = displayed >= 10;
    var hasHun = !!num.querySelector('.d-hun'), hasTens = !!num.querySelector('.d-tens');
    if (needHun !== hasHun || needTens !== hasTens) num.innerHTML = digitSpans(displayed);
    var hun = num.querySelector('.d-hun'), ten = num.querySelector('.d-tens'), one = num.querySelector('.d-ones');
    if (hun) hun.textContent = d.hundreds;
    if (ten) ten.textContent = d.tens;
    if (one) one.textContent = d.ones;
  }
  /* The roll is slaved to the flight: a rAF loop over elapsed wall
   * time against the flight's start (delay + duration) — the flight
   * animation's own currentTime is unreadable during its delay
   * phase, so elapsed time is the clock (the engineering paper's
   * sanctioned fallback). Both sides roll together, same unit, same
   * beat. `holdFinal` (tens-boundary moves) keeps the digits at `from`
   * through the flight's last tick: the loop must NOT write the final
   * values at flight end, or they change before the decomposition
   * beat — the snap after the settle FLIP writes them together.
   * Without rAF (jsdom) there is no loop: the snap at landing
   * does the whole job and the intermediate values are covered by
   * the rollDigits unit tests. */
  function startRoll(fromL, toL, fromR, toR, delayMs, durMs, holdFinal) {
    stopRoll();
    if (typeof window.requestAnimationFrame !== 'function' || !durMs) return;
    var t0 = null;
    function frame(ts) {
      if (t0 === null) t0 = ts;
      var progress = Math.max(0, Math.min(1, (ts - t0 - delayMs) / durMs));
      if (holdFinal && progress >= 1) { rollRaf = null; return; } // boundary: hold at `from` until the snap
      applyRollStep('left', fromL, toL, progress);
      applyRollStep('right', fromR, toR, progress);
      rollRaf = progress < 1 ? window.requestAnimationFrame(frame) : null;
    }
    rollRaf = window.requestAnimationFrame(frame);
  }
  function stopRoll() {
    if (rollRaf !== null) {
      if (window.cancelAnimationFrame) window.cancelAnimationFrame(rollRaf);
      rollRaf = null;
    }
  }
  /* Snap to final at landing with the existing .changed flash once.
   * The roll may already show the final digits, in which case
   * renderSide's old!==new guard would skip the flash — restart it
   * unconditionally. At a tens boundary the tens digit is emphasised
   * with its own flash, since it changes together with the ones. */
  function snapRoll(toL, toR, boundary) {
    stopRoll();
    renderSide('left', toL, true);
    renderSide('right', toR, true);
    [leftNum, rightNum].forEach(function (num) {
      if (!num) return;
      num.classList.remove('changed');
      void num.offsetWidth;
      num.classList.add('changed');
    });
    if (boundary) {
      [leftNum, rightNum].forEach(function (num) {
        var t = num && num.querySelector('.d-tens');
        if (t) t.classList.add('changed');
      });
    }
  }

  /* Anticipation: one non-countable glow pulse travelling from the
   * tapped button to the picked objects — a single WAAPI animation
   * on a board-level div, straight path, concurrent with the
   * telegraph. It says "these objects, now", never how many (place
   * colour only, same mapping as the flight glow). Skipped for
   * 1-moves (button glow + object glow is causality enough) and for
   * auto-demo (no button was tapped — no phantom origin). Removed on
   * its own finish promise, token-guarded. */
  function showSignal(btn, picked, amount, token, durationMs) {
    if (!btn || !picked.length || !durationMs) return null;
    var from = btn.getBoundingClientRect();
    var sx = from.left + from.width / 2, sy = from.top + from.height / 2;
    var left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    picked.forEach(function (n) {
      var r = n.getBoundingClientRect();
      if (r.left < left) left = r.left;
      if (r.top < top) top = r.top;
      if (r.right > right) right = r.right;
      if (r.bottom > bottom) bottom = r.bottom;
    });
    var tx = (left + right) / 2, ty = (top + bottom) / 2;
    var glow = glowFor(amount);
    var sig = el('div', 'signal ' + glow);
    var overlay = boardOverlay();
    var origin = overlay.left === null
      ? { left: -window.scrollX, top: -window.scrollY } : overlay;
    sig.style.left = (sx - origin.left) + 'px';
    sig.style.top = (sy - origin.top) + 'px';
    overlay.host.appendChild(sig);
    if (!sig.animate) { setTimeout(guarded(token, function () { sig.remove(); }), durationMs); return sig; }
    var anim = sig.animate([
      { transform: 'translate(0px, 0px) scale(1)', opacity: 1 },
      { transform: 'translate(' + (tx - sx) + 'px,' + (ty - sy) + 'px) scale(1)', opacity: 1 }
    ], { duration: durationMs, easing: 'ease-out', fill: 'forwards' });
    anim.finished.catch(function () {}).then(guarded(token, function () { sig.remove(); }));
    return sig;
  }

  /* Destination cue, concurrent, zero added ms: a brief glow ring
   * over the gap midpoint (the meeting point), shown at t = 0 and
   * removed after the landing. Board-level, disjoint from FLIP DOM. */
  function showDestRing(targetRect) {
    var ring = el('div', 'dest-ring');
    var overlay = boardOverlay();
    var origin = overlay.left === null
      ? { left: -window.scrollX, top: -window.scrollY } : overlay;
    ring.style.left = (targetRect.left - origin.left) + 'px';
    ring.style.top = (targetRect.top - origin.top) + 'px';
    ring.style.width = targetRect.width + 'px';
    ring.style.height = targetRect.height + 'px';
    overlay.host.appendChild(ring);
    return ring;
  }
  function removeDestRing(ring, token) {
    if (ring && token === moveToken) ring.remove();
  }
  /* ---------- one cancellation tap ---------- */
  // opts.auto: the move plays itself (after a correct prediction) —
  // no button is tapped, so the two groups fly to meet each other
  // in the gap between the panels and collide there, quickly but
  // still visibly, and the counting afterwards is unchanged.
  async function onChoice(btn, opts) {
    var auto = !!(opts && opts.auto);
    var powerAmount = opts && opts.powerAmount;
    if (powerTen && powerTen.active() && !powerAmount) return;
    if ((!btn && !auto) || !clipsReady || animating || solved || !movesRemain()) return;
    if (superHidden && !auto) return; // nothing visible to cancel — peek or guess first
    if (autoCompleting && !auto) return;
    // In strategic mode the tapped button IS the choice: its badge
    // carries one offered move (its k), and an auto move plays TOP.
    // The chosen k is written into the current move slot — and the
    // tail state recomputed — BEFORE playing, so solution.states,
    // stepIndex and layoutPools (which reads solution.moves) stay
    // consistent with what was actually played. The engine's solve()
    // stays the oracle for the guided path and for validation.
    var amount;
    if (strategicMode || powerAmount) {
      var cur = solution.states[stepIndex];
      if (powerAmount) {
        amount = powerAmount;
      } else if (auto) {
        var top = SM.topMove({ left: cur.left, right: cur.right }, { maxChoices: 4 });
        if (!top) return;
        amount = top.k;
      } else {
        amount = btn && btn.dataset.choiceK ? Number(btn.dataset.choiceK) : NaN;
        if (!amount || amount < 1 || amount > cur.right) return;
      }
      solution.moves[stepIndex] = amount;
      solution.states[stepIndex + 1] = { left: cur.left - amount, right: cur.right - amount, removed: amount };
    } else {
      amount = solution.moves[stepIndex];
    }
    cancelSpokenLine(); // a wrong-guess line must not talk over the count
    if (unlockRefused) resetUnlock(); // a fresh tap retries the unlock
    unlockAudio(); // start the gesture unlock now; narration awaits it
    warmClips();
    if (btn) btn.setAttribute('data-flight-target','');
    clearMoveAnnotation();
    setPhase('moving');
    // One master visual timeline, from the per-variant phase table:
    // anticipate (signal + exact-set highlight + destination cue,
    // concurrent) -> travel (full-size flight, counts rolling with
    // it) -> paired hold at the meeting point -> joint cancel into
    // the burst -> settle (two-phase FLIP) -> history line. The
    // button's role ends at the tap: both groups fly to the gap
    // midpoint, never to the button. Anticipation emphasizes both
    // starting quantities, the exact matching objects and each
    // side's direction while the starting counts are spoken; then
    // denomination units cancel in a staggered counting sequence.
    // Reduced motion is a distinct variant, not a speed-up.
    var token = ++moveToken;
    var P = phasesFor(auto, amount);
    var fromSt = solution.states[stepIndex];
    var toSt = solution.states[stepIndex + 1];
    var boundary = isBoundaryMove(fromSt.left, toSt.left, amount);
    // Transfer echo: fades after the child's first bridging move
    // (taking the loose ones down to the round ten, or past it).
    if (powerFollowUp && powerTen && !powerAmount) {
      powerTen.noteMove(amount < 10 && fromSt.left % 10 > 0 && amount >= fromSt.left % 10);
    }
    /* Hierarchical boundary landings (mirrors Addition Quest): each
     * pile is judged independently, at the move's own scale — a ones
     * move landing a pile on a multiple of 5 completes a half-ten; a
     * tens move landing a pile's tens component on a multiple of 5
     * (but not of 10) completes five tens; a move that takes a pile
     * from exactly a multiple of 100 to below it breaks that hundred
     * into tens.
     * A pile can land on a five and break its hundred in the same
     * move (100 -> 95), so both notes fire. The notes are captioned,
     * never spoken — the same channel as the regroup note. */
    var landingNotes = [];
    var hundredBreak = false;
    ['left', 'right'].forEach(function (side) {
      var from = fromSt[side], to = toSt[side];
      var name = side === 'left' ? 'Left' : 'Right';
      if (amount % 10 !== 0 && to % 5 === 0 && to % 10 !== 0 && to > 0) {
        landingNotes.push(name + ': ' + E.captionCount(to) + ' — half a ten.');
      }
      if (amount % 10 === 0 && amount % 100 !== 0 &&
        Math.floor(to / 10) % 5 === 0 && Math.floor(to / 10) % 10 !== 0 && to > 0) {
        landingNotes.push(name + ': ' + E.captionCount(to) + ' — half a hundred.');
      }
      if (from % 100 === 0 && from > 0 && to < from && to % 100 !== 0) {
        landingNotes.push(name + ': 1 hundred became 10 tens.');
        hundredBreak = true;
      }
    });
    // A hundred breaking into tens is a decomposition event like a
    // tens-boundary crossing: the roll holds its final step and snaps
    // at the settle beat, so the ten tens read as the hundred's
    // replacement rather than a miscount.
    if (hundredBreak) boundary = true;
    // Synchronized counting plan: the one shared mathematical
    // sequence movement, digits, labels and voices all follow.
    // Power moves keep their secrecy; super-hidden moves have
    // nothing visible to count.
    var counting = !powerAmount && !superHidden &&
      window.CountingPlan && window.CountingPresentation &&
      window.CancellationLayout && CancellationLayout.removingBeatIds;
    var countPlan = counting ? window.CountingPlan.plan({
      operation: 'subtraction', left: fromSt.left, right: fromSt.right,
      amount: amount
    }) : null;
    var countToken = ++countingToken;
    var signal = null, ring = null;
    var annotation = null;
    var retainAnnotation = false;
    var quantities = window.QuantityAnnotations;
    try {
      focusMeeting();
      var board = leftGrid.closest('.quantities');
      var picked = { left: pickedNodes(leftGrid, amount), right: pickedNodes(rightGrid, amount) };
      var reduced = P === MOVE_PHASES.reduced;
      var powerBorrow = powerAmount && stepIndex === 1;
      var event = !superHidden && !powerAmount && quantities && window.QuestGrouping &&
        QuestGrouping.cancellationBond(solution, stepIndex, 'left', true);
      if (event) {
        annotation = quantities.move(event, leftGrid, null, null, { membershipLanes: true });
        if (annotation.begin() && !reduced && !counting) await sleep(quantities.previewMs(auto));
      }
      var decompSizes = genuineBoundaries(groupingDiff(fromSt.left, toSt.left), amount);
      if (!decompSizes.length && boundary) decompSizes = hundredBreak ? [100] : [10];
      var openBands = decompSizes.length ? openingBandsFor(leftGrid, picked.left, decompSizes) : [];
      var selected = picked.left.concat(picked.right);
      if (!reduced && !auto && amount > 1) signal = showSignal(btn, selected, amount, token, P.signal);
      selected.forEach(function (node) { node.classList.add('speaking'); });
      if (powerBorrow) {
        leftCap.textContent = '10 ones';
        $all('.rowband.ten', leftGrid).forEach(function (row) {
          delete row.dataset.powerMark;
          if (reduced) { row.classList.remove('ten'); row.classList.add('one'); }
        });
        powerTen.mark(selected, 'remainder');
        if (reduced) await sleep(550);
      }
      if (!reduced && openBands.length) {
        openBands.forEach(function (band) { band.classList.add('group-boundary--opening', 'group-boundary--focal'); });
        quietBoundaries(openBands);
        var groups = pickedGroupsFor(picked.left);
        var offset = groups && separationOffsetFor({ sizes: decompSizes, picked: groups.picked, occupied: groups.occupied });
        var holdMs = decompHoldMs(auto);
        var separated = offset && applySeparation(picked.left, offset, holdMs);
        if (separated && annotation) annotation.follow();
        await sleep(holdMs);
        if (separated) clearSeparationTransition(picked.left);
      }
      if (annotation) await annotation.finish(sleep, auto, !reduced && !counting);

      var slots = reserveHistory(amount);
      var seam = meetingPoint();
      var cx = seam.left + seam.width / 2, cy = seam.top + seam.height / 2;
      if (countPlan) {
        // Beat identity from the layout's removal order, so every
        // ten beat is one intact row even in mixed/borrow moves;
        // history slots partition the same way, keeping each
        // cancellation pair in one shared slot.
        var beatIdSets = CancellationLayout.removingBeatIds(solution, stepIndex);
        var nodesById = {};
        ['left', 'right'].forEach(function (side) {
          var grid = side === 'left' ? leftGrid : rightGrid;
          nodesById[side] = new Map($all('.obj', grid).map(function (n) {
            return [Number(n.dataset.id), n];
          }));
        });
        var beatPicked = countPlan.beats.map(function (beat, i) {
          var out = {};
          ['left', 'right'].forEach(function (side) {
            var ids = window.CountingPlan.partitionIds(countPlan, beatIdSets[side])[i];
            out[side] = ids.map(function (id) { return nodesById[side].get(id); }).filter(Boolean);
          });
          return out;
        });
        var beatSlots = window.CountingPlan.partitionIds(countPlan, slots);
        /* Selection speaks first with the corridor still at its
         * persistent size — expanding empty space before the
         * starting pair is spoken would push the bottom trail off
         * short viewports for ~2 s. Pairing only prepares: the
         * corridor expands and the seam re-frames, but nothing
         * lifts. Movement then mirrors Addition Quest's
         * startBeatFlight: each denomination beat launches only
         * its own matching pair from the garages, in the same
         * event as its cancellation, numeric step, trail reveal
         * and spoken counts — future beats' objects remain in
         * their garages until their beat arrives. */
        var beatFlights = countPlan.beats.map(function () { return null; });
        var pairingPrepared = false;
        function preparePairing() {
          if (pairingPrepared) return;
          pairingPrepared = true;
          setCorridorExpanded(true, slots);
          /* Frame seam + bottom lane after expansion, before any
           * flight rect is captured. */
          focusMeeting();
          if (annotation) annotation.follow(true);
        }
        function startBeatFlight(beatIndex) {
          if (beatFlights[beatIndex]) return beatFlights[beatIndex];
          preparePairing();
          var beat = countPlan.beats[beatIndex];
          var duration = auto ? 110
            : beat.denomination === 100 ? 700 : beat.denomination === 10 ? 540 : 460;
          var timing = reduced ? null
            : { duration: duration, delay: 0, easing: 'ease-in-out', fill: 'both' };
          var pair = ['left', 'right'].map(function (side) {
            return liftObjects(side, beatPicked[beatIndex][side],
              beatSlots[beatIndex], board, timing, 0, true);
          });
          beatFlights[beatIndex] = pair;
          pair.forEach(function (flight) { flight.start(); });
          if (!reduced) whooshSound();
          return pair;
        }
        function cancelBeat(beat) {
          beatSlots[beat.index].forEach(markPairCancelled);
          beatPicked[beat.index].left.concat(beatPicked[beat.index].right)
            .forEach(function (n) {
              n.classList.add('cancelled');
              n.classList.add('speaking');
            });
        }
        if (!reduced) {
          ring = showDestRing({ left: cx - 20, top: cy - 20, width: 40, height: 40 });
          if (annotation) annotation.follow(true);
        }
        countingView = ensureCountingView();
        countingView.setDirections(countPlan, leftNum, rightNum);
        var currentBeat = 0;
        var beatsDone = {};
        var countingMode = (auto || silentAuto) ? 'auto'
          : reduced ? (soundOn ? 'reduced' : 'muted')
          : soundOn ? 'voice' : 'muted';
        /* Degraded is per-move anti-stall, never a permanent latch:
         * every move gets one honest attempt (bounded waits, then
         * it re-degrades for the rest of that move only). */
        if (countingMode === 'voice' || countingMode === 'reduced') {
          audioDegraded = false; // gate only; toggle stays honest until proven
        }
        sequenceClipFailed = false;
        var countingCompleted = await window.CountingPresentation.run({
          plan: countPlan,
          mode: countingMode,
          speechEvents: window.CountingPlan.speech(countPlan, auto ? null : lastCounting),
          isCancelled: function () { return countToken !== countingToken; },
          speak: function (side, count, denomination, voiceOpts) {
            var beat = countPlan.beats[Math.min(currentBeat, countPlan.beats.length - 1)];
            return speakCountWord(side, count, denomination,
              beatPicked[beat.index][side], beat.celebrateZero[side], voiceOpts);
          },
          onInitial: function (segment) {
            currentBeat = segment.beats[0].index;
            setCaption(countingCaptionLines(countPlan, amount, landingNotes,
              currentBeat - 1, segment.beats[0].segmentIndex));
            countingView.revealInitial(segment, countPlan);
            [leftNum, rightNum].forEach(function (num) { num.classList.add('speaking'); });
          },
          onPairing: function () { preparePairing(); },
          onBeat: function (beat) {
            currentBeat = beat.index;
            beatsDone[beat.index] = true;
            setCaption(countingCaptionLines(countPlan, amount, landingNotes, beat.index));
            /* Only this beat's pair leaves the garages, and it
             * cancels exactly on the numeric step: movement, cross,
             * desaturation, both whole quantities and the trail all
             * change together, with the spoken pair on the same
             * beat. */
            startBeatFlight(beat.index);
            cancelBeat(beat);
            renderSide('left', beat.after.left, true);
            renderSide('right', beat.after.right, true);
            countingView.revealBeat(beat);
          }
        });
        if (!countingCompleted) {
          // Cancelled (pagehide/navigation): launch every remaining
          // beat flight and reveal its pair so the move completes
          // deliberately instead of awaiting unstarted flights.
          countPlan.beats.forEach(function (beat) {
            if (beatsDone[beat.index]) return;
            beatsDone[beat.index] = true;
            startBeatFlight(beat.index);
            cancelBeat(beat);
            renderSide('left', beat.after.left, true);
            renderSide('right', beat.after.right, true);
            countingView.revealBeat(beat);
          });
          setCaption(countingCaptionLines(countPlan, amount, landingNotes));
        }
        lastCounting = (auto || !countingCompleted || !soundOn ||
          document.hidden || audioDegraded) ? null : countPlan.continuation;
        /* Every beat must have launched before its flight is
         * awaited, however the counting run ended. */
        countPlan.beats.forEach(function (beat) { startBeatFlight(beat.index); });
        var allFlights = beatFlights.reduce(function (all, pair) { return all.concat(pair); }, []);
        await Promise.all(allFlights.map(function (flight) { return flight.landed; }));
        removeDestRing(ring, token); ring = null;
        await Promise.all(allFlights.map(function (flight) { return flight.finished; }));
        allFlights.forEach(function (flight) { flight.preserve(); });
        /* Contract to the persistent pairs' compact space. */
        setCorridorExpanded(false);
        if (!reduced) {
          if (amount >= 10 || hundredBreak) { bigBurstAtPoint(cx, cy, hundredBreak ? 100 : amount, btn); boomSound(); }
          else { burstAtPoint(cx, cy, ['celebrations/sparkles', 'celebrations/star']); popSound(); }
          vibrate(amount);
        }
      } else {
        // Power / super-hidden: one whole-group flight, digits
        // rolling as before, no counting labels or voices.
        lastCounting = null;
        setCorridorExpanded(true, slots);
        var timing = reduced ? null : { duration: P.flight, delay: P.telegraph, easing: 'ease-in-out', fill: 'both' };
        var flights = ['left', 'right'].map(function (side) {
          return liftObjects(side, picked[side], slots, board, timing, P.pairHold);
        });
        if (!reduced) {
          ring = powerAmount ? null : showDestRing({ left: cx - 20, top: cy - 20, width: 40, height: 40 });
          if (!boundary) startRoll(fromSt.left, toSt.left, fromSt.right, toSt.right, P.telegraph, P.flight, false);
          whooshSound();
          if (annotation) annotation.follow(true);
        }
        await Promise.all(flights.map(function (flight) { return flight.landed; }));
        if (!reduced) {
          if (!boundary) {
            stopRoll();
            renderSide('left', toSt.left, true);
            renderSide('right', toSt.right, true);
          }
        }
        removeDestRing(ring, token); ring = null;
        await Promise.all(flights.map(function (flight) { return flight.finished; }));
        flights.forEach(function (flight) { flight.preserve(); });
        setCorridorExpanded(false);
        if (!reduced) {
          if (amount >= 10 || hundredBreak) { bigBurstAtPoint(cx, cy, hundredBreak ? 100 : amount, btn); boomSound(); }
          else { burstAtPoint(cx, cy, ['celebrations/sparkles', 'celebrations/star']); popSound(); }
          vibrate(amount);
        }
      }
      stepIndex++;
      var st = solution.states[stepIndex];
      commitSolvedExercise(st);
      $('.cancel-seam b').textContent = solution.b - toSt.right;
      if (!boundary || reduced) snapRoll(toSt.left, toSt.right, false);
      if (annotation) annotation.follow();
      await layoutPools(!reduced, P.settle);
      if (boundary && !reduced) snapRoll(toSt.left, toSt.right, true);
      if (annotation) annotation.settle();
      renderNextMove();
      // The history records the exact sequence played, in order —
      // child, auto and demo moves alike, never a canonical path.
      // At settle the newest line is established visibly with its
      // existing .chg flash.
      historyLines.push({ left: st.left, right: st.right, moveK: amount, origin: auto ? 'auto' : 'child', predicted: false, revealed: false });
      renderHistory({ flash: true });
      if (strategicMode && !E.isSolved(st)) refreshChoices();
      else if (!strategicMode && !E.isSolved(st)) buildChoices(); // guided: the single button shows the NEXT engine move (was stuck on the first move — button said 10 while the game moved 1)
      if (E.isSolved(st)) {
        solved = true;
        setPhase('celebrating');
        if (!powerAmount) await celebrate();
      } else if (powerAmount) {
        setPhase('narrating');
        setCaption([]);
      } else {
        // Counting already happened with the movement; there is no
        // disconnected post-move narration. A wrong guess locked
        // the "?" until one ordinary move was done — this was it.
        if (predictionLocked) { predictionLocked = false; updatePredictionControl(); }
      }
      retainAnnotation = !!annotation;
      displayedAnnotation = annotation;
    } finally {
      if (countingView) {
        countingView.finish();
        countingView.clearDirections(leftNum, rightNum);
      }
      if (annotation && !retainAnnotation) annotation.remove();
      if (signal && token === moveToken) signal.remove();
      removeDestRing(ring, token);
      if (!countPlan && solution && solution.states[stepIndex]) {
        syncCounting(solution.states[stepIndex].left,
          solution.states[stepIndex].right);
      }
      clearBoundaryMarks(); // a decomposition beat's marks never outlive its move
      stopRoll();
      if (btn) btn.removeAttribute('data-flight-target');
      clearEmphasis();
      setPhase(solved ? 'complete' : 'ready');
      }
  }

  /* ---------- celebration ----------
   * The discovery stunts that used to live here (three fixed
   * combinations per theme) are now the shared compositional
   * system in quest-celebration.js, used identically by both
   * quests. The original combinations survive as curated
   * compositions and as each theme's opening delight. */
  function commitSolvedExercise(st) {
    if (!powerTen || !exercise || committedWin || !E.isSolved(st)) return;
    committedWin = powerTen.commitExercise(exercise.id, {
      operation: exercise.operation, a: solution.a, b: solution.b, answer: st.left, remaining: st.right,
      mental: !!(prediction && prediction.super)
    });
  }

  function presentRequired(info) {
    if (!celebration) {
      if (info.id) {
        var label = info.achievement.completion ? 'Pattern complete!' :
          info.achievement.discovery ? 'Pattern discovered!' :
          'You earned a ' + info.achievement.stamp + ' stamp!';
        var fallback = el('div', 'qc-stage qc-static-fallback', label);
        celebrateBanner.insertBefore(fallback, celebrateBanner.querySelector('.victory-shelf'));
        return new Promise(function (resolve) {
          setTimeout(function () {
            powerTen.finishPresentation(info.id, 'fallback');
            resolve();
          }, 500);
        });
      }
      return Promise.resolve();
    }
    if (!info.id) {
      celebration.present(info);
      return celebration.done();
    }
    return celebration.presentRequired(info, function (status) {
      powerTen.finishPresentation(info.id, status);
    });
  }

  async function celebrate(opts) {
    try {
      await showVictory(opts);
    } catch (error) {
      if (!committedWin) throw error;
      presentCommitted(committedWin, true);
    }
  }

  async function showVictory(opts) {
    refreshProfile();
    var powerQuiet = !!(opts && opts.power);
    var win = committedWin;
    var winKind = win ? win.kind : powerQuiet ? 'power'
      : (prediction && prediction.super) ? 'super' : 'ordinary';
    var lifeGen = window.QuestCelebration
      ? QuestCelebration.lifecycle.begin(powerQuiet ? 'power' : 'ordinary') : null;
    function lifeMark(phase) {
      if (window.QuestCelebration) QuestCelebration.lifecycle.mark(phase, lifeGen);
    }
    renderEquation();
    leftSide.classList.add('done');
    // Start with what stayed, then carry its value to the equation
    // on the existing flight. This also highlights the numeric zero
    // when there are no objects left to light up.
    leftSide.classList.add('difference-found');
    var answer = solution.answer;
    var phrase = E.describeCount(answer, false);
    var captionLines = [
      { cls: 'left-voice', tag: 'Answer', text: 'The answer is ' + phrase + '!', spokenOnly: true }
    ];
    /* A multiple-of-ten answer names its zero ones explicitly, so the
     * ones place reads as zero, not missing — the same words as the
     * regrouping landing. Never for 0 itself: 0 is just "zero". */
    if (answer !== 0 && answer % 10 === 0) captionLines.push({ cls: 'note', text: E.tensAndZeroOnes(answer) + '.' });
    setCaption(captionLines);
    cheerEl.innerHTML = iconHtml('celebrations/party', 'lt-inline') +
      solution.a + ' − ' + solution.b + ' = ' + answer + ' — you did it!' +
      (prediction ? ' ' + cheerSuffixFor(prediction) : '') +
      (prediction && prediction.super
        ? ' You solved it in your head and opened the treasure chest! ' +
          iconHtml('celebrations/glowing-star') +
          iconHtml('celebrations/money-bag') : '') +
      ' ' + iconHtml('celebrations/party', 'lt-after');
    cheerEl.hidden = false;

    // The surviving number flies from its panel into the "?" spot.
    if (!powerQuiet) {
    await ensureFocalVisible([eqQ, leftNum]);
    var from = leftNum.getBoundingClientRect();
    var to = eqQ.getBoundingClientRect();
    var flyer = el('div', 'answer-flyer');
    flyer.innerHTML = digitSpans(answer);
    flyer.style.left = (from.left + window.scrollX) + 'px';
    flyer.style.top = (from.top + window.scrollY) + 'px';
    document.body.appendChild(flyer);
    var dx = to.left + to.width / 2 - (from.left + from.width / 2);
    var dy = to.top + to.height / 2 - (from.top + from.height / 2);
    var dur = reducedMotion() ? (silentAuto ? 120 : 200) : (silentAuto ? 450 : 900);
    var anim = flyer.animate([
      { transform: 'translate(0px, 0px) scale(1)', opacity: 1 },
      { transform: 'translate(' + dx * 0.5 + 'px,' + (dy * 0.5 - 80) + 'px) scale(1.25)', opacity: 1, offset: 0.6 },
      { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(1)', opacity: 1 }
    ], { duration: dur, easing: 'ease-in-out', fill: 'forwards' });
    await anim.finished.catch(function () {});
    {
      flyer.remove();
      renderEquation(); // swaps "?" for the answer with a pop
      revealHistoryBottomUp(); // terminal line first, then each line above in turn
      // Keep the existing prediction bonuses and special celebrations.
      // Ordinary wins get a stunt in their victory card.
      if (prediction || powerChallenge) {
        starBurst(26 + (prediction ? P.extraStars(prediction.proportion) : 0) + (prediction && prediction.super ? 26 : 0),
          prediction && prediction.super ? TREASURE_CHARS : undefined);
      }
    }
    } else {
      renderEquation();
      revealHistoryBottomUp();
      /* Guided Power: no competing burst over the demonstration;
       * the stage performance follows its conclusion. */
    }
    hideGuessCheer(); // the instant cheer hands over to the final banner
    hideTreasureChest(true); // the chest hands over too — it never outlives the finish, whatever the timers did
    // Victory narration first: answer climax lands before banner,
    // cheer and music, so nothing competes and no enabled button
    // sits dead while voices play.
    await narrateVictory(answer);
    lifeMark('narration');
    lifeMark('collection');
    if (prediction && prediction.super) {
      /* The chest cheer has its own beat before the character motif. */
      cheerSound();
      superCheerTimers.push(setTimeout(cheerSound, 550));
      superCheerTimers.push(setTimeout(cheerSound, 1100));
    } else if (!celebration) {
      cheerSound(); // module absent (old cache): the classic cheer
    }
    /* Otherwise the performance motif is the victory music,
     * starting after collection arrival — see present below. */
    // The banner sits right under the sticky equation bar, in their
    // face: big cheer plus a big pulsing New Mystery button — the same
    // treatment Addition Quest has.
    if (celebrateBanner) { celebrateBanner.hidden = false; celebrateBanner.classList.add('show'); }
    newMysteryBtn.hidden = false;
    newMysteryBtn.disabled = false;
    newMysteryBtn.classList.add('show');
    // The banner offers the OTHER mode as the switch: New Mystery keeps
    // the visit's mode (picked on the picker, or the mode just played),
    // so the switch is the only way back. Either switch stays hidden
    // for a zero-move problem, which never had anything to hide.
    var canSwitch = solution.moves.length > 0 &&
      !(powerTen && powerTen.powerPending());
    var superChosen = chosenMode === 'super';
    /* The Super switch is a mental-answer feature: a profile without
     * it (Aliya) never sees the switch — no locked or greyed option,
     * simply no offer. */
    var superOffered = canSwitch && profile.mentalAnswer;
    if (superMysteryBtn) {
      superMysteryBtn.hidden = superChosen || !superOffered;
      superMysteryBtn.disabled = superChosen || !superOffered;
      superMysteryBtn.classList.toggle('show', !superChosen && superOffered);
    }
    if (normalMysteryBtn) {
      normalMysteryBtn.hidden = !superChosen || !canSwitch;
      normalMysteryBtn.disabled = !superChosen || !canSwitch;
      normalMysteryBtn.classList.toggle('show', superChosen && canSwitch);
      if (superChosen) normalMysteryBtn.innerHTML =
        iconHtml('controls/eyes', 'lt-inline') + 'See the ' + THEMES[theme].things;
    }
    var collectionReady = (win && powerTen)
      ? powerTen.presentWin(win, (prediction && prediction.super) ? superChestEl : eqQ)
      : Promise.resolve();
    var ready = winKind === 'super'
      ? Promise.all([collectionReady, new Promise(function (resolve) { setTimeout(resolve, 1700); })])
      : collectionReady;
    presentRequired({ id: win && win.id, kind: winKind, theme: theme,
      ready: ready, priority: !!(win && (win.completion || win.discovery)), lifeGen: lifeGen,
      math: { a: solution.a, b: solution.b, op: "−", answer: answer },
      achievement: win ? win.achievement : null,
      personality: powerQuiet ? 'triumphant' : undefined });
    // The banner just pushed the content down — the answer caption may
    // have slid behind the footer on a tall problem. (The zero-move
    // solve reaches here without any onChoice, so this is its only
    // clearance check.)
  }

  function starBurst(count, chars) {
    var host = el('div', 'stars');
    host.setAttribute('aria-hidden', 'true');
    chars = chars || ['celebrations/star', 'celebrations/sparkles',
      'celebrations/party', 'celebrations/heart'];
    var n = count || 26;
    for (var i = 0; i < n; i++) {
      var s = iconSpan(chars[i % chars.length]);
      s.style.left = (4 + Math.random() * 92) + 'vw';
      s.style.top = (-4 - Math.random() * 10) + 'vh';
      s.style.animationDelay = (Math.random() * 0.5) + 's';
      host.appendChild(s);
    }
    document.body.appendChild(host);
    setTimeout(function () { host.remove(); }, 2600);
  }

  /* ---------- answer prediction ----------
   * The "?" in the equation is a control: tap it and a small number
   * keypad opens (a bottom sheet, so the equation stays visible).
   * The child builds the answer digit by digit — no multiple choice,
   * so a lucky tap cannot pass for knowing. A correct guess flies
   * into the equation, earns an immediate scaled celebration, and the
   * remaining moves then play themselves, quickly but with the full
   * counting, so the child watches the maths check the guess. A wrong
   * guess gets one gentle line and no fanfare, and the "?" stays shut
   * until one ordinary move is done — the next guess is earned by
   * doing a step, never by tapping again at once. */
  function sleep(ms) {
    return new Promise(function (res) { setTimeout(res, ms); });
  }

  function canPredict() {
    refreshProfile();
    /* Mental-answer entry is a profile capability: when it is off
     * (Aliya) there is no guess to make — the "?" stays a plain
     * answer placeholder, the keypad never opens, and no prediction
     * reward path can trigger. */
    return !(powerTen && powerTen.active()) && profile.mentalAnswer && !!solution && !solved && !animating && clipsReady && !keypadOpen &&
      !autoCompleting && !prediction && !predictionLocked &&
      movesRemain();
  }

  function updatePredictionControl() {
    if (!eqQ) return;
    var ok = canPredict();
    eqQ.classList.toggle('predictable', ok);
    eqQ.classList.toggle('locked', predictionLocked && !solved);
    eqQ.setAttribute('aria-label', solved ? 'Answer' :
      predictionLocked ? 'Guess again after one more move' :
      ok ? 'Tap to guess the answer' : 'The answer goes here');
    eqQ.setAttribute('aria-disabled', String(!ok));
    updateGuessInvite();
  }

  /* v2: the visible invite under the equation that says, in words
   * a tired child can read at a glance, to tap the "?". It shows
   * only at the start of a problem (before anything has moved or
   * been guessed); afterwards it stays in place but invisible, so
   * the page never shifts when it goes away. While shown it is
   * part of the guess control: tapping the invite opens the
   * keypad exactly like tapping the "?" (openKeypad's guards cover
   * locked/animating/super). It stays aria-hidden with no tabindex
   * — the "?" itself is the accessible control. */
  function updateGuessInvite() {
    refreshProfile();
    if (!guessInvite) return;
    var show = !(powerTen && powerTen.active()) && profile.mentalAnswer && !!solution && !solved && !prediction && !predictionLocked &&
      stepIndex === 0 && clipsReady && !superHidden;
    guessInvite.hidden = false;
    guessInvite.classList.toggle('invite-hidden', !show);
    guessInvite.classList.toggle('invite-active', show);
  }

  /* Place-value slots under the keypad digits (P1 scaffolding): each
   * typed digit gets its place name — ones, tens, hundreds — assigned
   * from the right, so a "40" shows 4 = tens, 0 = ones, and the zero
   * ones has a visible labelled slot. The labels live in their own
   * row (built here, so no HTML change), never inside the display:
   * the display's text stays exactly the typed digits, so nothing
   * about the answer is revealed and the "?" empty state just reads
   * "ones" under its one empty slot. */
  var keypadPlacesEl = null;
  function renderKeypadPlaces() {
    if (!keypadDisplay || !keypadDisplay.parentNode) return;
    if (!keypadPlacesEl) {
      keypadPlacesEl = el('p', 'keypad-places');
      keypadPlacesEl.setAttribute('aria-hidden', 'true');
      keypadDisplay.parentNode.insertBefore(keypadPlacesEl, keypadDisplay.nextSibling);
    }
    var places = ['ones', 'tens', 'hundreds'];
    var n = keypadValue === '' ? 1 : keypadValue.length;
    var html = '';
    for (var i = 0; i < n; i++) html += '<span class="keypad-place"><i>' + places[n - 1 - i] + '</i></span>';
    keypadPlacesEl.innerHTML = html;
  }

  function renderKeypad() {
    if (!keypadDisplay) return;
    keypadDisplay.textContent = keypadValue === '' ? '?' : keypadValue;
    if (keypadOk) keypadOk.disabled = keypadValue === '';
    renderKeypadPlaces();
  }

  function openKeypad() {
    if (!canPredict()) {
      if (predictionLocked && !solved) {
        setCaption([{ cls: 'note', text: 'Move one more, then guess again!' }]);
        speakLine('Move one more, then guess again!', 'girl');
      } else if (!clipsReady && soundOn) {
        setCaption([{ cls: 'note', text: 'Getting the voices ready…' }]);
      }
      return;
    }
    keypadValue = '';
    if (keypadFeedback) keypadFeedback.textContent = '';
    if (keypadEquation) keypadEquation.textContent = solution.a + ' − ' + solution.b + ' = ?';
    renderKeypad();
    keypadOpen = true;
    if (keypadSheet) keypadSheet.hidden = false;
    updateChoiceState();
    updatePredictionControl();
  }

  function closeKeypad() {
    if (!keypadOpen) return;
    keypadOpen = false;
    keypadValue = '';
    if (keypadSheet) keypadSheet.hidden = true;
    updateChoiceState();
    updatePredictionControl();
  }

  function keypadPress(d) {
    if (!keypadOpen || evaluatingGuess) return;
    if (d === 'back') {
      keypadValue = keypadValue.slice(0, -1);
    } else if (d === 'ok') {
      submitGuess();
      return;
    } else {
      if (keypadValue.length >= P.MAX_DIGITS) return;
      // A leading zero is replaced, not kept: "0" then "5" is 5.
      keypadValue = keypadValue === '0' ? d : keypadValue + d;
    }
    renderKeypad();
  }

  function submitGuess() {
    lastCounting = null; // a guess interrupts the counting sequence
    if (evaluatingGuess || !keypadOpen) return;
    var guess = P.parseGuess(keypadValue);
    if (guess == null) return;
    var correct = P.isCorrect(guess, solution.answer);
    if (powerTen && !superMode && stepIndex === 0) powerTen.record(solution.a, solution.b, correct);
    if (correct) onCorrectGuess(guess);
    else onWrongGuess(guess);
  }

  /* The typed number flies from the keypad into the equation — the
   * same arc the answer flies at the normal celebration — and only
   * then does the equation show it. */
  async function flyGuessIntoEquation(value) {
    await ensureFocalVisible([eqQ]);
    var from = keypadDisplay ? keypadDisplay.getBoundingClientRect() : { left: 0, top: 0, width: 0, height: 0 };
    var to = eqQ.getBoundingClientRect();
    var flyer = el('div', 'guess-flyer');
    flyer.innerHTML = digitSpans(value);
    flyer.style.left = (from.left + window.scrollX) + 'px';
    flyer.style.top = (from.top + window.scrollY) + 'px';
    document.body.appendChild(flyer);
    var dx = to.left + to.width / 2 - (from.left + from.width / 2);
    var dy = to.top + to.height / 2 - (from.top + from.height / 2);
    var dur = reducedMotion() ? 120 : 350;
    var anim = flyer.animate([
      { transform: 'translate(0px, 0px) scale(1)', opacity: 1 },
      { transform: 'translate(' + dx * 0.5 + 'px,' + (dy * 0.5 - 80) + 'px) scale(1.45)', opacity: 1, offset: 0.6 },
      { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(1)', opacity: 1 }
    ], { duration: dur, easing: 'ease-in-out', fill: 'forwards' });
    await anim.finished.catch(function () {});
    flyer.remove();
    eqQ.innerHTML = digitSpans(value);
    eqQ.classList.add('predicted');
    updatePredictionControl();
  }

  /* Prediction cheer wording: the engine's cheerSuffix names moves
   * remaining, which is undefined on a branching path (DECISION.md
   * §4.2). In strategic mode the cheer names VALUE remaining instead
   * — same shape and warmth, no move count. Thresholds 0.75/0.40 are
   * kept: re-validated on value (32−27: step 0 is 27/27 = 1.0
   * spectacular; after taking 2 it is 25/27 ≈ 0.93 spectacular;
   * after the big 20 it is 5/27 ≈ 0.19 good; 47−26 after 7 is
   * 19/26 ≈ 0.73 great) — they still separate early/mid/late. */
  function strategicCheerSuffix(proportion) {
    if (proportion >= 0.999) return 'You guessed it before moving anything — amazing!';
    if (proportion >= 0.75) return 'You guessed it with most of it still to move — amazing!';
    if (proportion >= 0.4) return 'You guessed it with lots still to move — great thinking!';
    return 'You guessed it just in time — great thinking!';
  }
  function cheerSuffixFor(pred) {
    if (!pred) return '';
    if (pred.valueBased) return strategicCheerSuffix(pred.proportion);
    return P.cheerSuffix(pred.proportion, pred.stepsRemaining);
  }

  /* v2: the INSTANT celebration — called the moment ✓ is tapped,
   * before the number has even finished flying in. Big visible
   * words (the caption bar is hidden, so the cheer lives on
   * screen, not in it), a double burst of stars and the big
   * fanfare, all at once. */
  function celebratePrediction(proportion, remaining, isSuper) {
    showGuessCheer(proportion, remaining, isSuper);
    if (isSuper) {
      // The super win is a different KIND of win, not a bigger pile
      // of the same one: the chest opens, treasure bursts out of it,
      // and it sounds like nothing else in the game. The ordinary
      // cheer is deliberately not repeated here — one distinct tune,
      // once, for one distinct win.
      openTreasureChest();
      treasureSound();
    } else {
      starBurst(26 + P.extraStars(proportion));
      var problem = solution;
      setTimeout(function () { if (solution === problem) starBurst(14); }, 250);
      bigCheerSound(proportion);
    }
    setCaption([
      { cls: 'note', text: 'You guessed it! Now watch the rest cancel to check!' },
      { cls: 'note', text: cheerSuffixFor(prediction) }
    ]);
  }

  /* The big on-screen cheer for a correct guess: a fixed pop that
   * sits over the game (pointer-events none, so it can never block
   * a tap) and stays up while the moves check the guess. Hidden by
   * the final celebration, which carries the banner instead. */
  function showGuessCheer(proportion, remaining, isSuper) {
    if (!guessCheerEl) return;
    var sub = isSuper ? 'You worked it out in your head — the treasure chest is open!' :
      (prediction ? cheerSuffixFor(prediction) : P.cheerSuffix(proportion, remaining)).replace(/^You guessed it\s*/, '');
    sub = sub.charAt(0).toUpperCase() + sub.slice(1);
    guessCheerEl.innerHTML = isSuper ?
      '<span class="guess-cheer-big">' + iconHtml('celebrations/glowing-star', 'lt-inline') +
        'SUPER!' + iconHtml('celebrations/glowing-star', 'lt-after') +
        '</span><span class="guess-cheer-sub"></span>' :
      '<span class="guess-cheer-big">' + iconHtml('celebrations/party', 'lt-inline') +
        'You guessed it!' + iconHtml('celebrations/party', 'lt-after') +
        '</span><span class="guess-cheer-sub"></span>';
    guessCheerEl.querySelector('.guess-cheer-sub').textContent = sub;
    guessCheerEl.hidden = false;
    guessCheerEl.classList.toggle('super', !!isSuper);
    guessCheerEl.classList.remove('show');
    void guessCheerEl.offsetWidth; // restart the pop animation
    guessCheerEl.classList.add('show');
    if (guessCheerTimer) clearTimeout(guessCheerTimer);
    // The cheer is the instant win — it steps aside after a beat so
    // the child can watch the moves check the guess, instead of
    // covering them. The final celebration hides it sooner if the
    // checking finishes first.
    // The super cheer stays up through the chest's whole beat, so the
    // "I did it!" headline is still there while the treasure spills.
    guessCheerTimer = setTimeout(hideGuessCheer, isSuper ? 2400 : 1800);
  }
  function hideGuessCheer() {
    if (guessCheerTimer) { clearTimeout(guessCheerTimer); guessCheerTimer = null; }
    if (!guessCheerEl) return;
    guessCheerEl.hidden = true;
    guessCheerEl.classList.remove('show');
  }

  async function onCorrectGuess(value) {
    if (evaluatingGuess) return;
    evaluatingGuess = true;
    var winningProblem = solution;
    var totalMoves = solution.moves.length;
    var remaining, proportion;
    if (strategicMode) {
      // Value remaining, not moves remaining (DECISION.md §4.2): the
      // number of moves left is unknowable on a branching path, but
      // R_current / R_original is well-defined at every state.
      var rCurrent = solution.states[stepIndex].right;
      proportion = originalR > 0 ? rCurrent / originalR : 1;
      remaining = rCurrent;
      prediction = { answer: value, proportion: proportion, stepsRemaining: remaining, totalMoves: totalMoves, super: superHidden, valueBased: true };
    } else {
      remaining = P.stepsRemaining(totalMoves, stepIndex);
      proportion = P.remainingProportion(totalMoves, stepIndex);
      prediction = { answer: value, proportion: proportion, stepsRemaining: remaining, totalMoves: totalMoves, super: superHidden, valueBased: false };
    }
    predictionLocked = false;
    // The guess is recorded as a star on the current history line —
    // the line where the guess happened. The line itself never changes.
    if (historyLines.length) {
      historyLines[historyLines.length - 1].predicted = true;
      renderHistory();
    }
    // v2: celebrate FIRST, the instant ✓ is tapped — cut any voice
    // still talking, put the cheer on screen, fire the stars and
    // the fanfare — and only then fly the number in. The child
    // hears and sees the win at once; the moves afterwards are
    // the check, not the reward.
    stopSpeech();
    cancelSpokenLine();
    celebratePrediction(proportion, remaining, superHidden);
    // Start the flight while the keypad is still visible, then hide
    // it — the flyer reads its start position synchronously.
    var flight = flyGuessIntoEquation(value);
    closeKeypad();
    if (superHidden) {
      // The guess was right without ever seeing them: the objects
      // appear NOW, so the child watches the maths check the guess
      // with the real objects in view. superMode stays on so the
      // final celebration is the super one.
      superHidden = false;
      updateSuperUI();
    }
    try {
      await flight;
      if (solution !== winningProblem) return;
      if (prediction && prediction.super) {
        // The chest gets its own beat: the auto-demo waits until the
        // lid is open, the second burst has flown and the treasure has
        // spilled — about two seconds — so the reward is watched on
        // its own instead of competing with moving cars. Ordinary
        // guesses keep the old fast handover.
        await sleep(reducedMotion() ? 150 : 2000);
      }
      if (solution === winningProblem) await autoCompleteRemaining();
    } finally {
      if (solution === winningProblem) evaluatingGuess = false;
    }
  }

  function onWrongGuess(value) {
    if (superHidden) {
      // A wrong super guess never locks the "?" — locking it would
      // demand a move, and there is nothing visible to move. The
      // keypad stays open, the typed digits clear (each try is a
      // fresh think, not tap-tap-tapping), and after two wrong
      // guesses in a row the Peek button nudges — a hint, never a
      // trap. The child can always retry or peek.
      superWrong++;
      keypadValue = '';
      renderKeypad();
      var fb = superWrong >= 2 ? 'Not quite — try again! Peek if you need a look.' : 'Not quite — try again!';
      if (keypadFeedback) keypadFeedback.textContent = fb;
      setCaption([{ cls: 'note', text: fb }]);
      speakLine(fb, 'girl');
      blip(196, 0.25, 'sine', 0.05);
      if (keypadCloseBtn) keypadCloseBtn.classList.toggle('peek-nudge', superWrong >= 2);
      return;
    }
    // Gentle and brief: one line, one soft low note, no animation,
    // and the answer is never named. The "?" reopens after one move.
    // The line is SPOKEN as well as captioned: the voice is the
    // feedback a child gets without reading, and the caption is the
    // record that stays on screen.
    predictionLocked = true;
    closeKeypad();
    setCaption([{ cls: 'note', text: P.WRONG_GUESS_TEXT }]);
    speakLine(P.WRONG_GUESS_TEXT, 'girl');
    blip(196, 0.25, 'sine', 0.05);
    updatePredictionControl();
  }

  /* Play the remaining moves, one after another, each with its usual
   * counting — but with quick flights that meet in the gap instead of
   * at a button. The final move ends in the ordinary celebration,
   * scaled by the remembered prediction. A short beat first, so the
   * guess celebration is actually seen before the moving starts.
   * In strategic mode each auto move plays TOP (selectMoves → topMove
   * each step) through the same auto flags — demo is repeat-TOP
   * (DECISION.md §4.6: new behavior, not preservation). */
  async function autoCompleteRemaining() {
    autoCompleting = true;
    silentAuto = true; // v2: no spoken counting while the moves check the guess
    fastSettle = true; // v2: survivors settle quickly between the fast flights
    updateChoiceState();
    try {
      // The celebration has already been seen — only a short beat
      // before the checking starts, so the finish feels exciting.
      await sleep(reducedMotion() ? 80 : 150);
      while (solution && movesRemain() && !solved) {
        await onChoice(null, { auto: true });
      }
    } finally {
      silentAuto = false;
      fastSettle = false;
      autoCompleting = false;
      updateChoiceState();
    }
  }


  /* ---------- Super Mystery ----------
   * One extra button in the celebration banner starts a problem of
   * the SAME difficulty (same level, same random draw) with the
   * objects hidden: the keypad opens by itself, the panels show no
   * countable objects, numbers or tens/ones captions (body
   * .super-hidden hides them in CSS, keeping the layout), and the
   * the choice buttons stay disabled. A locked treasure chest sits in the
   * peek banner while the child thinks; a correct guess without
   * peeking opens the big chest on screen (its own look and its own
   * sound), the objects appear, and — after a beat for the chest —
   * the existing auto-completion demonstrates the solution. Peeking
   * — the banner button or the keypad's close button — reveals the
   * objects and turns it into an ordinary quest, with every normal
   * reward still available. A wrong guess in super mode never locks
   * the "?":
   * the keypad stays open for another try, and after two wrong
   * guesses the Peek button nudges.
   * Entry: a first-visit picker offers the choice up front (See them /
   * Treasure Chest), the banner switch offers the other mode after a
   * solve, and the picked mode sticks for the visit — New Mystery
   * keeps it. Peeking is per-problem help, never a mode change. */
  var TREASURE_CHARS = ['celebrations/money-bag', 'celebrations/star',
    'celebrations/party', 'celebrations/sparkles', 'celebrations/gem'];

  /* The treasure chest — one SVG string, used small and locked in the
   * peek banner while the child thinks, and big in the overlay when
   * the guess opens it. No treasure-chest emoji exists, so this is
   * drawn: wood body, gold bands and lock, domed lid on a hinge, and
   * gold light that only shows once the lid is open. The coins at
   * the rim sit half under the closed lid, so a little treasure
   * already peeks out while the chest is locked. */
  var CHEST_SVG =
    '<svg viewBox="0 0 200 150" aria-hidden="true">' +
    '<defs><radialGradient id="chestGlow" cx="50%" cy="50%" r="50%">' +
    '<stop offset="0%" stop-color="#fff3b0" stop-opacity=".95"/>' +
    '<stop offset="55%" stop-color="#ffd94d" stop-opacity=".55"/>' +
    '<stop offset="100%" stop-color="#ffd94d" stop-opacity="0"/></radialGradient></defs>' +
    '<rect x="24" y="66" width="152" height="64" rx="10" fill="#7a4a21" stroke="#5d3413" stroke-width="3"/>' +
    '<rect x="54" y="66" width="10" height="64" fill="#f2b705"/>' +
    '<rect x="136" y="66" width="10" height="64" fill="#f2b705"/>' +
    '<rect x="86" y="80" width="28" height="30" rx="7" fill="#f2b705" stroke="#b8860b" stroke-width="2"/>' +
    '<circle cx="100" cy="90" r="5.5" fill="#5d3413"/><rect x="97.5" y="92" width="5" height="11" fill="#5d3413"/>' +
    '<circle cx="82" cy="64" r="7" fill="#ffd94d" stroke="#c98a04" stroke-width="2"/>' +
    '<circle cx="118" cy="64" r="7" fill="#ffd94d" stroke="#c98a04" stroke-width="2"/>' +
    '<ellipse class="chest-glow" cx="100" cy="58" rx="44" ry="16" fill="url(#chestGlow)" opacity="0"/>' +
    '<g class="chest-lid"><path d="M24,66 Q24,16 100,16 Q176,16 176,66 Z" fill="#a06a2c" stroke="#5d3413" stroke-width="3" stroke-linejoin="round"/>' +
    '<rect x="94" y="18" width="12" height="48" fill="#f2b705"/>' +
    '<rect x="24" y="60" width="152" height="8" fill="#7a4a21"/></g>' +
    '</svg>';

  function mountChest() {
    /* Locked mini chests use the supplied closed-chest asset; the
     * big chest keeps its animated lid/glow choreography below. */
    if (superChestMiniEl) superChestMiniEl.innerHTML =
      iconHtml('celebrations/treasure-chest-closed', 'chest-mini-icon');
    if (modeChestMiniEl) modeChestMiniEl.innerHTML =
      iconHtml('celebrations/treasure-chest-closed', 'chest-mini-icon');
    // The big chest carries its spilled pile with it: hidden until the
    // 'spill' beat, and it fades with the chest because it lives inside
    // the overlay.
    if (superChestEl) superChestEl.innerHTML = CHEST_SVG +
      '<div class="chest-pile" aria-hidden="true">' +
      ['celebrations/money-bag', 'celebrations/star', 'celebrations/gem',
       'celebrations/coin', 'celebrations/money-bag', 'celebrations/star',
       'celebrations/gem'].map(function (n) { return iconHtml(n); }).join('') +
      '</div>';
  }

  /* The payoff, and the one moment in the game that looks and sounds
   * like nothing else — now a staged moment, not a single pop. Beat 1:
   * the whole screen flashes gold and the chest pops in big. Beat 2
   * (lid, delayed so the pop settles first): the lid swings open,
   * gold light spills out, and treasure bursts OUT of the chest.
   * Beat 3: a second, bigger burst, then treasure spilling at the
   * chest's feet — something that STAYS while the flying pieces are
   * gone. One falling wave still follows. The first burst and the wave
   * are exactly as they were, so reduced motion still sees the same
   * 30 + 26; the extra beats are skipped there. The chest fades on
   * its own before the maths checks the guess, so the reward and the
   * verification get separate beats. */
  function showSuperFlash() {
    if (!superFlashEl) return;
    superFlashEl.hidden = false;
    superFlashEl.classList.remove('go');
    void superFlashEl.offsetWidth; // restart the wash animation
    superFlashEl.classList.add('go');
    if (flashTimer) clearTimeout(flashTimer);
    flashTimer = setTimeout(function () {
      if (superFlashEl) { superFlashEl.hidden = true; superFlashEl.classList.remove('go'); }
    }, 900);
  }

  function openTreasureChest() {
    if (!superChestEl) return;
    hideTreasureChest(true);
    superChestEl.hidden = false;
    superChestEl.classList.remove('show', 'spill');
    void superChestEl.offsetWidth; // restart the pop animation
    superChestEl.classList.add('show');
    superChestEl.classList.add('open');
    chestBurst(30);
    starBurst(26, TREASURE_CHARS);
    if (!reducedMotion()) {
      showSuperFlash();
      chestBurstTimer = setTimeout(function () { chestBurst(24, 38); }, 450);
      chestSpillTimer = setTimeout(function () { superChestEl.classList.add('spill'); }, 750);
    }
    if (chestTimer) clearTimeout(chestTimer);
    chestTimer = setTimeout(function () { hideTreasureChest(); }, reducedMotion() ? 300 : 2100);
  }

  function hideTreasureChest(now) {
    if (chestTimer) { clearTimeout(chestTimer); chestTimer = null; }
    if (chestFadeTimer) { clearTimeout(chestFadeTimer); chestFadeTimer = null; }
    if (chestBurstTimer) { clearTimeout(chestBurstTimer); chestBurstTimer = null; }
    if (chestSpillTimer) { clearTimeout(chestSpillTimer); chestSpillTimer = null; }
    if (flashTimer) { clearTimeout(flashTimer); flashTimer = null; }
    if (superFlashEl) { superFlashEl.hidden = true; superFlashEl.classList.remove('go'); }
    if (!superChestEl || superChestEl.hidden) return;
    if (now) {
      superChestEl.hidden = true;
      superChestEl.classList.remove('open', 'show', 'fade', 'spill');
      return;
    }
    superChestEl.classList.add('fade');
    chestFadeTimer = setTimeout(function () {
      superChestEl.hidden = true;
      superChestEl.classList.remove('open', 'show', 'fade', 'spill');
    }, 350);
  }

  /* Treasure pieces start at the chest's centre and fly outwards on
   * their own --dx/--dy (the burst-fly keyframe), so the reward
   * visibly comes FROM the chest instead of raining from nowhere. */
  function chestBurst(count, size) {
    if (!superChestEl) return;
    var r = superChestEl.getBoundingClientRect();
    var cx = r.left + r.width / 2 + window.scrollX, cy = r.top + r.height * 0.45 + window.scrollY;
    var host = el('div', 'chest-burst');
    var n = count || 30;
    for (var i = 0; i < n; i++) {
      var s = iconSpan(TREASURE_CHARS[i % TREASURE_CHARS.length]);
      s.style.left = cx + 'px';
      s.style.top = cy + 'px';
      if (size) s.style.fontSize = size + 'px';
      s.style.setProperty('--dx', (Math.random() * 280 - 140) + 'px');
      s.style.setProperty('--dy', (-40 - Math.random() * 130) + 'px');
      s.style.animationDelay = (Math.random() * 0.15) + 's';
      host.appendChild(s);
    }
    document.body.appendChild(host);
    setTimeout(function () { host.remove(); }, 1400);
  }

  /* The super win sounds like nothing else in the game: a low unlock
   * click, then a rising run that climbs PAST the ordinary cheer
   * (which tops out at 1047) to a sparkle at the top. The ordinary
   * cheer arpeggio is deliberately not repeated here — one distinct
   * tune for one distinct win, instead of the same tune four times. */
  function treasureSound() {
    blip(220, 0.12, 'triangle', 0.12);
    [330, 392, 523, 659, 784, 1047, 1319].forEach(function (f, i) {
      setTimeout(function () { blip(f, 0.22, 'sine', 0.1); }, 120 + i * 90);
    });
    setTimeout(function () { blip(1568, 0.3, 'sine', 0.06); }, 120 + 7 * 90);
    // Second phrase, after the lid is open: a bright chord together,
    // then one last high sparkle — the sound builds instead of stopping.
    setTimeout(function () { blip(523, 0.3, 'sine', 0.1); blip(659, 0.3, 'sine', 0.1); blip(784, 0.3, 'sine', 0.1); blip(1047, 0.35, 'sine', 0.08); }, 900);
    setTimeout(function () { blip(1760, 0.35, 'sine', 0.06); }, 1250);
  }

  function updateSuperUI() {
    refreshProfile();
    var T = THEMES[theme];
    if (superPeekEl) superPeekEl.hidden = !superHidden;
    if (superPeekLine) superPeekLine.innerHTML =
      iconHtml('controls/hide-eyes', 'lt-inline') + 'The ' + T.things + ' are hiding!';
    if (superPeekBtn) superPeekBtn.innerHTML =
      iconHtml('controls/eyes', 'lt-inline') + 'Peek at the ' + T.things;
    if (keypadTitle) keypadTitle.innerHTML = superHidden
      ? 'Guess it in your head! ' + iconHtml('celebrations/glowing-star', 'lt-after')
      : 'What do you think the answer is?';
    if (keypadCloseBtn) keypadCloseBtn.innerHTML = superHidden
      ? iconHtml('controls/eyes', 'lt-inline') + 'Peek at the ' + T.things
      : 'Not yet — keep moving';
    document.body.classList.toggle('super-hidden', superHidden);
    updateChoiceState();
    updatePredictionControl();
  }

  function startSuperMystery() {
    refreshProfile();
    if (!solved || animating || !profile.mentalAnswer) return;
    if (powerTen && powerTen.startChoice('chest')) return;
    if (powerTen && (powerTen.powerPending() ||
        (powerTen.transferNext && powerTen.transferNext()))) return; /* Power + transfer are non-optional */
    chosenMode = 'super';
    newRandomProblem(false);
    // newProblem's tail already turned the new problem super (the mode
    // is 'super' now); this is the backstop if the draw had nothing
    // to hide. Same difficulty as a normal quest — only the objects
    // hide, and the keypad opens by itself, so guessing needs no
    // extra tap.
    applySuperToCurrentProblem();
  }

  /* Turn the CURRENT problem super — same numbers, objects hidden,
   * keypad open. Idempotent: the mode picker's choice, the banner
   * switch and newProblem's tail all funnel through here, so a visit's
   * mode sticks across New Mystery without ever re-drawing. */
  function applySuperToCurrentProblem() {
    refreshProfile();
    if (!solution || solved || superHidden || !profile.mentalAnswer) return;
    if (solution.moves.length === 0) return;
    superMode = true;
    superHidden = true;
    superWrong = 0;
    hideTreasureChest(true);
    updateSuperUI();
    setIntroCaption();
    openKeypad();
  }

  /* The first screen of a visit: two big choices, no small print.
   * The picker is opaque, so the problem underneath stays hidden
   * until the child picks — choosing Treasure Chest never leaks a
   * peek at the numbers. There is no close X: the choice IS the
   * start, and once picked the mode sticks for the visit. */
  function updateModePickerCopy() {
    if (!modeNormalBtn) return;
    var T = THEMES[theme];
    var art = modeNormalBtn.querySelector('.mode-choice-art');
    var name = modeNormalBtn.querySelector('.mode-choice-name');
    if (art) art.innerHTML = T.things === 'mermaids'
      ? '<svg class="mode-mermaid-art" viewBox="0 0 460 266" aria-hidden="true"><use href="#mermaid-teal"></use></svg>'
      : iconHtml('worlds/car', 'mode-car-icon');
    if (name) name.textContent = 'See the ' + T.things;
  }

  /* Entry/resume pattern opportunity: fresh entry, quest
   * navigation return, difficulty transition into pattern play,
   * or resume after a completed problem. Restores the actionable
   * building interface with genuine stamp choices; records and
   * celebrates nothing. The board underneath is not a problem to
   * preserve in these flows — choosing starts the exact planned
   * first problem. */
  var patternEntry = false;
  function showPatternEntry() {
    refreshProfile();
    if (window.__questForward) return false;
    if (!powerTen || !powerTen.entryOpportunity()) return false;
    patternEntry = true;
    solved = true;
    if (modePickerEl) modePickerEl.hidden = true;
    document.body.classList.add('pattern-entry');
    if (celebrateBanner) {
      celebrateBanner.hidden = false;
      celebrateBanner.classList.add('show');
    }
    cheerEl.hidden = false;
    cheerEl.textContent = 'Build a pattern! Pick a mystery to earn its stamp.';
    newMysteryBtn.hidden = false;
    newMysteryBtn.disabled = false;
    newMysteryBtn.classList.add('show');
    if (superMysteryBtn && profile.mentalAnswer) {
      superMysteryBtn.hidden = false;
      superMysteryBtn.disabled = false;
      superMysteryBtn.classList.add('show');
    }
    if (normalMysteryBtn) {
      normalMysteryBtn.hidden = true;
      normalMysteryBtn.disabled = true;
    }
    return true;
  }

  /* Entry/resume with Power pending: Power is non-optional, so
   * returning to the game presents the Power Mystery itself —
   * never an ordinary problem or mode picker that would let the
   * lesson be deferred by navigation. The frozen pattern and
   * banked collection ride in the banner shelf as usual. */
  function openContinuation(message) {
    solved = true;
    if (modePickerEl) modePickerEl.hidden = true;
    celebrateBanner.hidden = false;
    celebrateBanner.classList.add('show');
    cheerEl.hidden = false;
    cheerEl.textContent = message;
    newMysteryBtn.hidden = false;
    newMysteryBtn.disabled = false;
    newMysteryBtn.classList.add('show');
  }

  function continuationProblem() {
    var journey = powerTen.journey();
    return journey.active || (journey.obligation && journey.obligation.problem) ||
      journey.reservation;
  }

  /* ---- unified mixed-operation Quest ----
   * One journey across both operations: the scheduler (in
   * quest-progression.js, via power-of-ten.js) decides the next
   * ordinary operation; this page draws its own operation and
   * commits-then-forwards the other. The forward target is
   * recorded as window.__questForward (the __gateForward
   * convention) because jsdom cannot navigate; the URL carries
   * only the theme — never a/b, the committed exercise in the
   * shared session is the exact problem to resume. */
  var PAGE_OPERATION = 'cancellation';
  function parentConfig() {
    if (!window.QuestProfiles) return null;
    return window.QuestProfiles.loadConfig(location.pathname).config;
  }
  function guidedEnabled() {
    var config = parentConfig();
    return !!config && !config.needsResolution && config.modes.guided;
  }
  function independentAnswersEnabled() {
    var config = parentConfig();
    return !!config && window.QuestProfiles.effectiveIndependentAnswers(config, profileName);
  }
  function refreshProfile() {
    if (window.QuestProfiles && window.QuestProfiles.getProfile) {
      var base = window.QuestProfiles.getProfile(profileName);
      profile = Object.assign({}, base, { mentalAnswer: independentAnswersEnabled() ||
        !!(typeof exercise !== 'undefined' && exercise && exercise.mode === 'super' && !solved) });
    }
    return profile;
  }
  function enabledQuestOperations() {
    var config = parentConfig();
    if (!config || config.needsResolution || !config.modes.guided) return [];
    return window.QuestProfiles.enabledOperations(config);
  }
  function forwardToLandingOrGames() {
    var config = parentConfig();
    var target = config && config.needsResolution ? 'index.html' : 'games.html';
    disableBannerButtons();
    window.__questForward = target;
    try { location.replace(target); } catch (e) {}
    return true;
  }
  function disableBannerButtons() {
    [newMysteryBtn, superMysteryBtn, normalMysteryBtn,
     document.querySelector('#regroup-mystery')].forEach(function (b) {
      if (b) b.disabled = true;
    });
    if (modePickerEl) modePickerEl.hidden = true;
  }
  function forwardToOperation(op) {
    disableBannerButtons();
    window.__questForward = op + '-quest.html?theme=' + theme;
    try { location.replace(window.__questForward); } catch (e) {}
    return true;
  }
  /* A planned stamp choice in the other operation: disable the
   * banner synchronously (double-tap safe), commit the exact
   * choice as the active exercise, then forward. The destination
   * page resumes it verbatim — stamp, mode and numbers. */
  function startPlannedChoice(choice) {
    if (choice.operation === PAGE_OPERATION) {
      return !animating && solved &&
        newProblem(choice.a, choice.b, { choice: choice });
    }
    if (animating || !solved || !powerTen) return false;
    disableBannerButtons();
    var committed = powerTen.commitChoice(choice);
    if (!committed) return false;
    return forwardToOperation(choice.operation);
  }
  /* A planned non-pattern ordinary problem (gentle /
   * entry / Super fallback): draw it here, or
   * commit it as the active ordinary exercise and forward. */
  function startPlannedOrdinary(planned, opts) {
    opts = opts || {};
    if (!planned) return false;
    if (planned.operation === PAGE_OPERATION) {
      return newProblem(planned.a, planned.b,
        Object.assign({}, opts, { mode: planned.mode }));
    }
    if (!powerTen) return false;
    disableBannerButtons();
    var committed = powerTen.authorizeExact({
      kind: 'ordinary', operation: planned.operation,
      a: planned.a, b: planned.b, range: planned.range,
      mode: planned.mode, replace: !!opts.replace });
    if (!committed) return false;
    return forwardToOperation(planned.operation);
  }

  function startRequired() {
    if (!powerTen) return false;
    var journey = powerTen.journey();
    if (powerTen.awaitingPresentation()) {
      /* A presentation owed in the other operation forwards
       * without settling it — the destination presents it. */
      var pres = journey.presentation;
      if (pres && pres.operation && pres.operation !== PAGE_OPERATION) {
        return forwardToOperation(pres.operation);
      }
      return false;
    }
    var problem = continuationProblem();
    if (!problem) return false;
    var kind = journey.active ? journey.active.kind
      : journey.obligation ? journey.obligation.kind : 'reserved';
    if (problem.operation !== PAGE_OPERATION) {
      /* Commit the exact required exercise first (active resume /
       * Power or transfer obligation / reservation), then forward
       * — never a resume link, never a redraw. */
      disableBannerButtons();
      var committed = powerTen.authorizeExact({
        kind: kind, operation: problem.operation,
        a: problem.a, b: problem.b, range: problem.range,
        mode: problem.mode, resume: !!journey.active });
      if (!committed) return false;
      return forwardToOperation(problem.operation);
    }
    if (modePickerEl) modePickerEl.hidden = true;
    return newProblem(problem.a, problem.b, { powerChallenge: kind === 'power',
      powerFollowUp: kind === 'transfer', reserved: kind === 'reserved',
      resume: !!journey.active, mode: problem.mode });
  }

  function showJourney() {
    if (!powerTen) return false;
    var journey = powerTen.journey();
    var problem = continuationProblem();
    var operation = journey.presentation ? journey.presentation.operation : problem && problem.operation;
    if (operation && operation !== PAGE_OPERATION) {
      /* Outstanding work in the other operation auto-forwards —
       * presentation without settling, anything else committed
       * exactly first (startRequired). */
      if (journey.presentation) return forwardToOperation(operation);
      return startRequired();
    }
    if (journey.presentation) {
      var presentation = journey.presentation;
      if (presentation.type === 'arithmetic') {
        presentCommitted(presentation.win, false);
      } else {
        if (powerTen.lastCompleted() && powerTen.lastCompleted().operation === operation) {
          var completed = powerTen.lastCompleted();
          newProblem(completed.a, completed.b, { display: true });
        }
        openContinuation(presentation.achievement &&
          presentation.achievement.discovery &&
          !presentation.achievement.completion
          ? 'You discovered a pattern!' : 'You completed the pattern!');
        presentRequired({ id: presentation.id, kind: 'ordinary', theme: theme,
          achievement: presentation.achievement, priority: true,
          ready: powerTen.presentWin(presentation.replay, null) });
      }
      return true;
    }
    if (journey.active) {
      var started = startRequired();
      /* A committed exercise whose mode was never chosen (reload
       * before picking) still offers the independent-answer choice
       * when the parent currently allows it; a committed Super is
       * honoured by refreshProfile even if it no longer does. */
      if (started && journey.active.kind === 'ordinary' && !journey.active.choice &&
          journey.active.mode == null) showModePicker();
      return started;
    }
    if (problem) {
      var done = powerTen.lastCompleted();
      if (done && done.operation === operation) newProblem(done.a, done.b, { display: true });
      openContinuation(journey.obligation && journey.obligation.kind === 'power'
        ? 'Power Mystery time!' : 'Your next mystery is ready.');
      if (!powerTen.powerEntry() && !powerTen.transferEntry()) powerTen.continuationEntry();
      return true;
    }
    /* Nothing outstanding: unresolved legacy choices go back to
     * the landing page for explicit parent resolution; guided
     * challenges off goes to the game list; a disabled page
     * operation or persisted next operation forwards before the
     * picker/entry shows. Outstanding work above is always
     * honoured first, even if settings changed after commitment. */
    if (!guidedEnabled()) return forwardToLandingOrGames();
    var enabled = enabledQuestOperations();
    powerTen.retargetNextOperation(enabled);
    if (enabled.indexOf(PAGE_OPERATION) === -1) {
      return forwardToOperation(enabled[0]);
    }
    var nextOp = powerTen.nextOperation();
    if (nextOp && nextOp !== PAGE_OPERATION) {
      return forwardToOperation(nextOp);
    }
    return false;
  }

  function presentCommitted(win, fallback) {
    if (!fallback) newProblem(win.a, win.b, { display: true });
    var answer = solution.answer;
    openContinuation(win.a + ' − ' + win.b + ' = ' + answer + ' — you did it!');
    var ready = fallback ? Promise.resolve() : powerTen.presentWin(win, eqQ);
    presentRequired({ id: win.id, kind: win.kind, theme: theme, ready: ready,
      fallback: fallback, priority: !!(win.completion || win.discovery), achievement: win.achievement,
      math: { a: win.a, b: win.b, op: "−", answer: answer } });
  }

  function showModePicker() {
    refreshProfile();
    if (!modePickerEl || !profile.mentalAnswer) { if (modePickerEl) modePickerEl.hidden = true; return; }
    if (window.__questForward) { modePickerEl.hidden = true; return; }
    // The picker is visible in the static HTML, so it is already the
    // first paint. Hide it here when there is no choice to make —
    // the problem already solved itself (zero moves) or a mode was
    // already picked — instead of leaving it covering the game.
    if (chosenMode || solved || !solution || solution.moves.length === 0) {
      modePickerEl.hidden = true;
      return;
    }
    updateModePickerCopy();
    modePickerEl.hidden = false;
  }

  function chooseMode(mode) {
    refreshProfile();
    if (mode === 'super' && !profile.mentalAnswer) mode = 'normal';
    if (!modePickerEl || chosenMode) return;
    chosenMode = mode;
    if (powerTen && exercise) powerTen.changeMode(exercise.id, mode);
    modePickerEl.hidden = true;
    if (mode === 'super') applySuperToCurrentProblem();
    updateChoiceState();
  }

  function revealSuperObjects() {
    if (!superHidden) return;
    if (powerTen) powerTen.assist(exercise && exercise.id);
    // Peeking turns this into an ordinary quest from here on: the
    // normal rewards, the normal "?" and normal play by hand. Nothing
    // is lost for asking for help — the super prize was only for
    // solving without a peek.
    superHidden = false;
    superMode = false;
    superWrong = 0;
    hideTreasureChest(true);
    closeKeypad();
    updateSuperUI();
    var st = solution.states[stepIndex];
    renderSide('left', st.left, true);
    renderSide('right', st.right, true);
    layoutPools(false);
    renderNextMove();
    refreshChoices();
    setCaption([{ cls: 'note', text: 'There they are! Tap the button to cancel — or tap ? to guess!' }]);
    updatePredictionControl();
  }

  /* ---------- problem lifecycle ---------- */
  function syncUrl() {
    var q = '?theme=' + theme;
    var powerStage = powerChallenge ? 'challenge' : powerFollowUp ? 'follow-up' : null;
    try { history.replaceState(powerStage ? { powerStage: powerStage } : null, '', q); } catch (e) {}
  }

  /* The instruction caption for a fresh problem — also restored by
   * onClipsReady, which replaces the loading caption set at boot.
   * The "? to guess" tail is a mental-answer invite: a profile
   * without it (Aliya) gets the plain move instruction only. */
  function guessTail() {
    return profile.mentalAnswer ? ' Or tap ? to guess!' : '';
  }

  function setIntroCaption() {
    refreshProfile();
    if (superHidden) {
      setCaption([{ cls: 'note', text: 'Super Mystery! The ' + THEMES[theme].things + ' are hiding — guess it in your head and open the treasure chest!' }]);
      return;
    }
    if (strategicMode) {
      // No single first move to name: the glowing buttons are the choice.
      setCaption([
        { cls: 'note', text: 'Tap a glowing button to cancel' + (profile.mentalAnswer ? ' — or tap ? to guess!' : '!') }
      ]);
      return;
    }
    setCaption([
      { cls: 'note', text: 'Tap the button to cancel ' + E.describeMove(solution.moves[0]) + ' from each side.' + guessTail() }
    ]);
  }

  function newProblem(a, b, opts) {
    if (animating) return false;
    opts = opts || {};
    var requestedMode = opts.mode || chosenMode;
    if (b === 0) requestedMode = 'normal';
    var authorized = powerTen && !opts.display
      ? powerTen.authorize(a, b, Object.assign({}, opts, { mode: requestedMode })) : null;
    if (powerTen && !opts.display && !authorized) return false;
    exercise = authorized;
    committedWin = null;
    if (authorized && (opts.resume || opts.choice || opts.reserved ||
        opts.powerChallenge || opts.powerFollowUp)) chosenMode = authorized.mode;
    if (opts.powerChallenge || opts.powerFollowUp) chosenMode = 'normal';
    /* A fresh problem's focal point is the top equation; if the
     * child is scrolled down from the last celebration, frame it. */
    if (window.scrollY > 40 && !(opts && opts.powerChallenge)) {
      try { window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' }); }
      catch (e) { window.scrollTo(0, 0); }
    }
    patternEntry = false;
    document.body.classList.remove('pattern-entry');
    if (powerTen) powerTen.clear();
    $all('.difference-stage, .stars').forEach(function (node) { node.remove(); });
    leftSide.classList.remove('difference-found');
    powerFollowUp = !!(opts && opts.powerFollowUp);
    powerChallenge = !!(opts && opts.powerChallenge);
    if (powerFollowUp && powerTen) powerTen.beginTransfer();
    clearMoveAnnotation();
    lastCounting = null;
    opts = opts || {};
    // A new problem is a clean slate for Super Mystery too.
    superMode = false;
    superHidden = false;
    superWrong = 0;
    hideTreasureChest(true);
    stopSpeech();
    // A new problem is a clean slate for prediction too: no remembered
    // guess, no lock, no open keypad, nothing auto-playing.
    prediction = null;
    predictionLocked = false;
    autoCompleting = false;
    evaluatingGuess = false;
    closeKeypad();
    solution = E.solve(a, b);
    reserveHistory = CancellationBoard.history();
    corridorExpanded = false;
    corridorRows = 0;
    if (corridorEl()) corridorEl().replaceChildren();
    layoutCorridor();
    $('.cancel-seam b').textContent = '0';
    stepIndex = 0;
    animating = false;
    solved = false;
    // Strategic mode is decided once per problem and never flips
    // mid-problem. Every ordinary problem offers the strategic
    // choices, close numbers included; only a guided-only profile
    // (profile.strategic false) stays on the engine moves. The
    // independent-answer setting does not affect eligibility.
    strategicMode = STRATEGIC_ENABLED && profile.strategic && !!SM && solution.moves.length > 0;
    originalR = b;
    historyLines = [{ left: a, right: b, moveK: 0, origin: 'start', predicted: false, revealed: false }];
    clearHistoryRevealTimers();
    renderHistory();
    leftSide.classList.remove('done');
    newMysteryBtn.classList.remove('show');
    newMysteryBtn.hidden = true;
    newMysteryBtn.disabled = true;
    if (superMysteryBtn) {
      superMysteryBtn.classList.remove('show');
      superMysteryBtn.hidden = true;
      superMysteryBtn.disabled = true;
    }
    if (normalMysteryBtn) {
      normalMysteryBtn.classList.remove('show');
      normalMysteryBtn.hidden = true;
      normalMysteryBtn.disabled = true;
    }
    if (keypadFeedback) keypadFeedback.textContent = '';
    if (keypadCloseBtn) keypadCloseBtn.classList.remove('peek-nudge');
    updateSuperUI();
    superCheerTimers.forEach(clearTimeout); superCheerTimers = [];
    if (celebration) celebration.cancel();
    if (window.QuestCelebration) QuestCelebration.lifecycle.cancel();
    if (celebrateBanner) {
      celebrateBanner.classList.remove('show');
      celebrateBanner.hidden = true;
    }
    cheerEl.hidden = true;
    hideGuessCheer();
    cheerEl.textContent = '';
    renderEquation();
    renderSide('left', solution.a, false);
    renderSide('right', solution.b, false);
    layoutPools(false);
    resetCounting(solution.a, solution.b);
    setPhase('ready');
    renderNextMove();
    refreshChoices();
    updateChoiceState();
    updatePredictionControl();
    if (opts.display) {
      stepIndex = solution.states.length - 1;
      var st = solution.states[stepIndex];
      solved = true;
      renderSide('left', st.left, false);
      renderSide('right', st.right, false);
      layoutPools(false);
      resetCounting(st.left, st.right);
      leftSide.classList.add('done', 'difference-found');
      renderEquation();
      $('.cancel-seam b').textContent = b;
      setPhase('complete');
      return true;
    }
    syncUrl();
    if (solution.moves.length === 0) {
      solved = true;
      commitSolvedExercise(solution.states[0]);
      setPhase('celebrating');
      celebrate().finally(function () { setPhase('complete'); });
      return true;
    }
    // No problem-start announcement: the first move's counting
    // sequence establishes the starting quantities as it begins.
    setIntroCaption();
    if (opts.powerChallenge && powerTen) {
      powerTen.start(PowerOfTen.plan('cancellation', a, b));
      layoutPools(false);
      setCaption([]);
      updateChoiceState();
    } else if (chosenMode === 'super' && !(authorized && authorized.assisted)) {
      applySuperToCurrentProblem();
    }
    return true;
  }

  /* The subtraction mirror: stage 0 outlines the loose ones
   * whose removal lands on the round ten, with the whole operand
   * outlined as one group; stage 1 celebrates that ten and marks
   * the still-to-take remainder purple where it sits, before the
   * ten opens for it. Works at any tens digit (43 \u2212 7 lands
   * on 40 exactly as 12 \u2212 5 lands on 10). */
  function powerOfTenCues(spec, stage) {
    if (stage === 0) {
      powerTen.mark($all('.obj', leftGrid).slice(-spec.distance), 'reach');
      powerTen.mark($all('.obj', rightGrid), 'operand');
    } else if (stage === 1) {
      powerTen.mark($all('.rowband.ten', leftGrid), 'ten');
      powerTen.mark($all('.obj', rightGrid), 'remainder');
    }
  }

  function newRandomProblem(announce) {
    refreshProfile();
    if (!guidedEnabled()) return forwardToLandingOrGames();
    if (!profile.mentalAnswer && !(exercise && exercise.mode === 'super' && !solved)) chosenMode = 'normal';
    if (powerTen && powerTen.planOrdinary) {
      return startPlannedOrdinary(
        powerTen.planOrdinary(chosenMode === 'super' ? 'super' : 'normal'));
    }
    var config = parentConfig();
    var p = window.PowerOfTen
      ? PowerOfTen.ordinaryProblem('cancellation', config.range, { gentle: profileName === 'aliya' })
      : E.randomProblem(config.range, undefined, profileName === 'aliya' ? 'no-regroup' : undefined);
    return p && newProblem(p.a, p.b, { announce: announce });
  }

  /* ---------- theme / sound ---------- */
  function setTheme(t, keepProblem) {
    if (animating) return;
    clearCounting(); lastCounting = null;
    theme = THEMES[t] ? t : 'cars';
    document.body.dataset.theme = theme;
    $('.world-line').textContent = THEMES[theme].label + ' · Subtraction Quest';
    if (celebration) celebration.themeChanged(theme);
    buildChoices();
    renderWho();
    if (solution) {
      var st = solution.states[stepIndex];
      renderSide('left', st.left, true);
      renderSide('right', st.right, true);
      var T = THEMES[theme];
      [leftGrid, rightGrid].forEach(function (grid, i) {
        $all('.obj', grid).forEach(function (node) {
          paintObject(node, i === 0 ? T.leftSym : T.rightSym,
            theme === 'mermaids' ? null : T.emoji);
        });
      });
      if (corridorEl()) {
        $all('.obj', corridorEl()).forEach(function (node) {
          paintObject(node,
            node.dataset.side === 'right' ? T.rightSym : T.leftSym,
            theme === 'mermaids' ? null : T.emoji);
        });
      }
      layoutPools(false);
      if (displayedAnnotation) displayedAnnotation.settle();
    }
    if (powerTen) powerTen.refresh('theme');
    updateSuperUI();
    updateModePickerCopy();
    store('theme', theme);
    if (solution) syncUrl();
  }

  /* ---------- boot ---------- */
  function parseParams() {
    /* Theme is the only URL entry choice. Parent configuration
     * (operations, modes, independent answers, starting range)
     * comes only from the landing page's stored configuration;
     * level/a/b/powerProblem and any other URL values are ignored. */
    var q = new URLSearchParams(location.search);
    var t = q.get('theme');
    if (THEMES[t]) theme = t; else theme = read('theme', 'cars');
    if (!THEMES[theme]) theme = 'cars';
    return null;
  }

  function init() {
    eqA = $('#eq-a'); eqB = $('#eq-b'); eqQ = $('#eq-q');
    leftNum = $('#left-num'); rightNum = $('#right-num');
    leftCap = $('#left-cap'); rightCap = $('#right-cap');
    leftGrid = $('#left-grid'); rightGrid = $('#right-grid');
    leftSide = $('#side-left'); rightSide = $('#side-right');
    captionBar = $('#captions');
    nextChip = $('#next-chip');
    newMysteryBtn = $('#new-mystery');
    superMysteryBtn = $('#super-mystery');
    normalMysteryBtn = $('#normal-mystery');
    superFlashEl = $('#super-flash');
    modePickerEl = $('#mode-picker');
    modeNormalBtn = $('#mode-normal');
    modeSuperBtn = $('#mode-super');
    modeChestMiniEl = $('#mode-chest-mini');
    superPeekEl = $('#super-peek');
    superPeekLine = $('#super-peek-line');
    superPeekBtn = $('#super-peek-btn');
    cheerEl = $('#cheer');
    celebrateBanner = $('#celebrate-banner');
    pageEl = $('.page');
    choiceRowEl = $('#choice-row');

    cancelledTally = $('#cancelled-tally');
    historyEl = $('#history');
    historyListEl = $('#history-list');
    historyToggleEl = $('#history-toggle');
    keypadSheet = $('#keypad-sheet');
    keypadDisplay = $('#keypad-display');
    keypadEquation = $('#keypad-equation');
    keypadOk = $('#keypad-ok');
    keypadTitle = $('#keypad-title');
    keypadFeedback = $('#keypad-feedback');
    guessInvite = $('#guess-invite');
    guessCheerEl = $('#guess-cheer');
    superChestEl = $('#super-chest');
    superChestMiniEl = $('#super-chest-mini');
    mountChest();

    parseParams();
    /* Learning profile (P2): the first-paint inline script resolved
     * it from the serving path (and, under /test/, an adult's stored
     * choice) into window.__questProfile before any game script ran;
     * profiles.js turns the name into capabilities. A non-default
     * profile's theme wins (mermaids on /aliya/, cars on /ayan/); a
     * profile without mental answers starts in normal mode, so the
     * mode picker never appears — there is no choice to make. With
     * no profiles.js (old cached page) the default keeps today's
     * behaviour exactly. */
    profileName = (typeof window.__questProfile === 'string' && window.__questProfile) || 'default';
    refreshProfile();
    if (window.PowerOfTen && window.QuestProfiles && choiceRowEl && superChestEl) {
      var scope = QuestProfiles.storageKeyFor(location.pathname) + ':' + profileName;
      powerTen = PowerOfTen.create(choiceRowEl, 'cancellation', {
        keepFinalAnnotations: true,
        gentle: profileName === 'aliya',
        sessionKey: 'counting-worlds:' + scope,
        /* Pattern Victories: the quest supplies the engine/range
         * for truthful category planning and starts the exact
         * pre-drawn problem behind a stamp choice. */
        engine: E,
        engines: { addition: window.AdditionEngine,
          cancellation: window.CancellationEngine },
        enabledOperations: function () { return enabledQuestOperations(); },
        legacyProblem: null,
        range: function () { var config = parentConfig(); return config ? config.range : { lower: 0, upper: 20 }; },
        guidedEnabled: function () { return guidedEnabled(); },
        mentalAnswer: function () { return independentAnswersEnabled(); },
        chosenMode: function () { return chosenMode; },
        canStartChoice: function () { return solved && !animating; },
        /* Collection-induced pattern milestone (discovery or
         * completion): same separate celebration display
         * (pattern dances centre-stage) after the shelf beat;
         * done promise gates continuation. */
        onPatternMilestone: function (info) {
          return presentRequired({ id: info.id, kind: 'ordinary', theme: theme,
            ready: info.ready, priority: true, math: info.math,
            achievement: info.achievement, personality: 'triumphant' });
        },
        startChoice: function (choice) {
          return startPlannedChoice(choice);
        },
        startRequired: startRequired,
        reducedMotion: reducedMotion,
        move: async function (button, amount) {
          var priorStep = stepIndex;
          await onChoice(button, { powerAmount: amount });
          return stepIndex === priorStep + 1;
        },
        badge: badgeHtml,
        things: function () {
          var T = THEMES[theme];
          return { things: T.things, color: T.rightColor };
        },
        finished: function () { return celebrate({ power: true }); },
        audioContext: function () { return ensureAudioCtx(); },
        cues: powerOfTenCues,
        soundOn: function () { return soundOn; },
        anchors: function (spec) {
          var leftCars = $all('.obj', leftGrid), rightCars = $all('.obj', rightGrid);
          var selected = rightCars.length === spec.operand ? rightCars.slice(-spec.distance) : rightCars.slice();
          return {
            eqBase: eqA,
            eqOperand: eqB,
            eqResult: eqQ,
            baseCars: leftCars,
            operandCars: rightCars,
            needEls: leftCars.slice(-spec.distance),
            selectedCars: function (amount, st) { return st === 0 ? rightCars.slice(-amount) : rightCars.slice(); },
            remainderCars: rightCars.length === spec.operand
              ? rightCars.filter(function (n) { return selected.indexOf(n) === -1; })
              : rightCars.slice(),
            bridgingCars: $all('#corridor-pairs .obj[data-side="left"]'),
            anchorCars: leftCars,
            finalCars: leftCars
          };
        }
      }, 'power-ten:cancellation:' + scope);
    }
    if (window.QuestCelebration && celebrateBanner) {
      celebration = QuestCelebration.createController({
        banner: celebrateBanner,
        soundOn: function () { return soundOn; },
        audioContext: function () { return ensureAudioCtx(); },
        unlock: function () { return unlockAudio(); },
        reducedMotion: reducedMotion
      });
    }
    var pcTheme = parentConfig();
    if (pcTheme && THEMES[pcTheme.theme]) theme = pcTheme.theme;
    else if (profileName !== 'default' && profile.theme) theme = profile.theme;
    if (!profile.mentalAnswer) chosenMode = 'normal';
    var storedSound = read('sound', null);
    if (storedSound == null) {
      try { storedSound = localStorage.getItem('aq-sound'); } catch (e) {}
    }
    soundOn = storedSound !== 'off';
    var soundBtn = $('#sound-toggle');
    updateSoundToggle();
    // The loading gate: the choice buttons stay off the page until the voices
    // have loaded (see startPreloadGate). Muted opens at once — there
    // is no audio to wait for.
    document.body.dataset.audio = soundOn ? 'loading' : 'ready';
    if (!soundOn) clipsReady = true;
    soundBtn.addEventListener('click', function () {
      lastCounting = null; // sound change re-establishes the next sequence
      if (soundOn && !spritesReady && !audioDegradedShown) {
        /* Still loading: a click hurries the load, it never mutes.
         * Muting is only offered once voices are actually ready
         * (or honestly degraded), so loading cannot be converted
         * into silence by an impatient tap. */
        resetUnlock(); unlockAudio(); retrySpritesNow();
        updateSoundToggle();
        return;
      }
      if (soundOn && audioDegradedShown) {
        // Retry, not mute: re-unlock, clear the degraded flag, re-warm
        // the clips. The next tap after this one mutes as usual.
        audioDegraded = false; audioDegradedShown = false; audioNeverStarted = false;
        resetUnlock();
        updateSoundToggle();
        unlockAudio();
        warmClips();
        return;
      }
      soundOn = !soundOn;
      store('sound', soundOn ? 'on' : 'off');
      /* Dual-write: the unified Quest crosses pages, so the sound
       * choice must already be right on arrival. */
      try { localStorage.setItem('aq-sound', soundOn ? 'on' : 'off'); } catch (e) {}
      if (!soundOn) {
        stopSpeech();
        if (celebration) celebration.cancelAudio();
        // Muting ends the wait: there is no audio to load any more.
        if (!clipsReady) { clipsReady = true; document.body.dataset.audio = 'ready'; updateChoiceState(); renderNextMove(); paintStatus(); }
      }
      else { audioDegraded = false; audioDegradedShown = false; audioNeverStarted = false; resetUnlock(); unlockAudio(); retrySpritesNow(); }
      updateSoundToggle();
    });

    themeControl = window.ThemeSwitch.create(document.querySelector('.theme-switch'), { value: theme, isBusy: function () { return animating || !clipsReady; }, onChange: function (t) { setTheme(t); } });
    newMysteryBtn.addEventListener('click', function () {
      if (animating || !solved || (powerTen && powerTen.awaitingPresentation())) return;
      if (powerTen && powerTen.startChoiceForButton('new')) return;
      if (powerTen && continuationProblem()) { startRequired(); return; }
      newRandomProblem(false);
    });
    if (superMysteryBtn) superMysteryBtn.addEventListener('click', function () {
      if (!animating && solved && !(powerTen && powerTen.awaitingPresentation())) startSuperMystery();
    });
    if (normalMysteryBtn) normalMysteryBtn.addEventListener('click', function () {
      if (animating || !solved || (powerTen && powerTen.awaitingPresentation())) return;
      if (powerTen && powerTen.startChoice('star')) return;
      if (powerTen && continuationProblem()) return;
      chosenMode = 'normal';
      newRandomProblem(false);
    });
    if (modeNormalBtn) modeNormalBtn.addEventListener('click', function () { chooseMode('normal'); });
    if (modeSuperBtn) modeSuperBtn.addEventListener('click', function () { chooseMode('super'); });
    if (superPeekBtn) superPeekBtn.addEventListener('click', function () { revealSuperObjects(); });
    if (historyToggleEl) historyToggleEl.addEventListener('click', function () {
      historyEl.classList.toggle('expanded');
      renderHistory();
    });
    // Answer prediction: the "?" opens the keypad (tap, Enter or
    // Space), and so does its invite line while shown; the keypad's
    // own buttons type, confirm and dismiss.
    eqQ.addEventListener('click', openKeypad);
    if (guessInvite) guessInvite.addEventListener('click', function () {
      if (guessInvite.classList.contains('invite-active')) openKeypad();
    });
    eqQ.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openKeypad(); }
    });
    var keypadGrid = $('#keypad-grid');
    if (keypadGrid) keypadGrid.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.keypad-key') : null;
      if (b && b.dataset.digit) keypadPress(b.dataset.digit);
    });
    var keypadClose = $('#keypad-close');
    keypadCloseBtn = keypadClose;
    if (keypadClose) keypadClose.addEventListener('click', function () { if (superHidden) revealSuperObjects(); else closeKeypad(); });
    if (keypadSheet) keypadSheet.addEventListener('click', function (e) {
      if (e.target === keypadSheet) closeKeypad();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && keypadOpen) closeKeypad();
    });
    window.addEventListener('resize', scheduleResize);
    document.addEventListener('visibilitychange', function () { if (document.hidden) { lastCounting = null; stopSpeech(); if (celebration) celebration.cancelAudio(); } else if (soundOn) { if (unlockRefused) resetUnlock(); unlockAudio(); retrySpritesNow(); } });
    window.addEventListener('pagehide', function () { countingToken++; stopSpeech(); });
    // Warm audio on the first tap anywhere, so the choice-button tap
    // that follows is not the first gesture the context ever sees. A
    // refused unlock gets a fresh attempt here, so it may already be
    // running by the time the button is tapped.
    document.addEventListener('pointerdown', function () { if (soundOn) { if (unlockRefused) resetUnlock(); unlockAudio(); if (!spritesReady) retrySpritesNow(); } });

    document.body.dataset.theme = theme;
    $('.world-line').textContent = THEMES[theme].label + ' · Subtraction Quest';
    buildChoices();
    renderWho();
    if (!showJourney()) {
      if (showPatternEntry()) {
        /* The next board is authorized by the chosen stamp. */
      } else {
        newRandomProblem(false);
        showModePicker();
      }
    }
    window.addEventListener('pageshow', function (event) {
      if (event.persisted && powerTen) location.reload();
    });

    /* Consume a mode tap made while deferred scripts were loading.
     * Only when the picker survived entry presentation: pattern,
     * transfer and Power entries replace it truthfully and must not
     * be overridden by a tap on a screen they superseded. */
    if (window.__earlyModeChoice && modePickerEl && !modePickerEl.hidden) {
      chooseMode(window.__earlyModeChoice);
    }
    window.__earlyModeChoice = null;
    window.__questInputReady = true;

    rememberGridWidths();
    // Warm up the voice list (some browsers load it late).
    if ('speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
      window.speechSynthesis.onvoiceschanged = function () {};
    }
    if (soundOn) startPreloadGate();
    if (soundOn && !clipsReady) setCaption([{ cls: 'note', text: 'Getting the voices ready…' }]);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
