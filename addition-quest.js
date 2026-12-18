/* Addition Quest — game UI.
 * The maths lives in addition-engine.js, the positions in
 * addition-layout.js. This file only renders the engine's states, flies
 * the objects from the smaller side to the bigger side, speaks the
 * place-value counts and plays the effects. In guided mode the one
 * choice button plays exactly solution.moves[stepIndex]; in strategic
 * mode (Medium/Big, test-only) the tap plays the offered move on that
 * choice button, written into solution.moves[stepIndex] first so the
 * state stays consistent. The state only advances after the objects
 * have visibly arrived in the bigger pool.
 *
 * Panels keep the order of the problem: left is always the first addend
 * (a), right is always the second (b). The transfer always goes from
 * the SMALLER side to the BIGGER side, whichever side that is.
 */
(function () {
  'use strict';
  var E = window.AdditionEngine;
  var P = window.PredictionEngine;
  var AM = window.AdditionMoves; // undefined when the policy file is not loaded — guided mode then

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
  function store(k, v) { try { localStorage.setItem('aq-' + k, v); } catch (e) {} }
  function read(k, d) { try { var v = localStorage.getItem('aq-' + k); return v == null ? d : v; } catch (e) { return d; } }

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
      leftSym: 'car-blue', rightSym: 'car-gold',
      leftColor: 'Blue', rightColor: 'Gold'
    },
    mermaids: {
      label: "Aliya's Mermaid World", thing: 'mermaid', things: 'mermaids',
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
  var regroupLabelRows = new Set();
  /* Strategic Arithmetic (Phase 4): offer 1–4 best moves (cap 4) on
   * Medium/Big only. Easy always plays guided. There is no
   * close-number gate for addition — transfer IS the addition
   * strategy on every problem shape. */
  var STRATEGIC_ENABLED = true;
  var powerTen, powerFollowUp, powerChallenge;
  var strategicMode = false; // decided once per problem in newProblem, never flips mid-problem
  var originalS = 0; // source value at problem start — the denominator for value-remaining prediction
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
  var audioCtx = null;

  var eqA, eqB, eqQ, leftNum, rightNum, leftCap, rightCap, leftGrid, rightGrid,
      leftSide, rightSide, captionBar, newMysteryBtn, cheerEl, celebrateBanner, pageEl,
      choiceRowEl, movedTally, totalBadge, leftSize, rightSize,
      keypadSheet, keypadDisplay, keypadEquation, keypadOk, guessInvite, guessCheerEl,
      superMysteryBtn, normalMysteryBtn, superPeekEl, superPeekLine, superPeekBtn, keypadTitle, keypadCloseBtn, keypadFeedback,
      superChestEl, superChestMiniEl, superFlashEl, modePickerEl, modeNormalBtn, modeSuperBtn, modeChestMiniEl,
      historyEl, historyListEl, historyToggleEl;
  var exercise = null, committedWin = null;
  var celebration = null; // shared QuestCelebration controller
  var superCheerTimers = [];
  var flightToken = 0;  // each move takes a token; a stale burst (from a
  // previous move's timer) checks it and stands down.
  var rmHoldNodes = []; // reduced-motion static highlight: the nodes held
  // (moved objects + destination number) until the next tap clears them.
  // Synchronized counting: the retained label view, the previous
  // move's continuation (so a continuing sequence does not repeat
  // its starting quantities), and a lifecycle token that stale
  // beat callbacks check after every await.
  var countingView = null;
  var lastCounting = null;
  var countingToken = 0;
  /* The counting lanes are persistent for the whole problem: the
   * trail is the counting history, so a new tap cancels any stale
   * sequence but never erases the trail. Only a new problem (or a
   * Power/super continuity break) resets it. */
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

  /* ---------- voices: pre-recorded clips, two distinct voices ---------- */
  /* Counts are spoken from short recorded clips — one male voice for the
   * left side, one female voice for the right — so the two voices are
   * unmistakably different on every device. A count is played as its
   * place-value fragments in order ("five tens" + "three ones"). If a
   * clip is missing or audio is unavailable, the same words fall back
   * to the device's speech — the captions always show the same words
   * either way. Clips live in audio/boy|girl/, shared with
   * Cancellation Quest; nothing is copied or re-recorded. */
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
   * the denomination is the step size, shown in the caption and
   * bracket, never spoken between numbers. Device-speech fallback
   * says the same whole-number words. */

  /* Fetch + decode every clip in the background; playback uses whatever
   * is ready and falls back to device speech for the rest. Runs at page
   * load: creating the context then leaves it suspended on iOS, which
   * is fine for decoding — only playing needs the resume a tap gives.
   * Idempotent: loadClip dedups, so calling it again after a transient
   * failure simply retries what is missing. Returns the per-clip
   * promises so the boot gate can wait for them to settle. */
  /* Lazy sprite preload: both voices' number sprites fetch/decode
   * in the background (low priority, after the quest script) and
   * never gate the choice row — a sprite is ~20x the old clip set,
   * so gating on it would tax slow connections. The first move
   * awaits an in-flight sprite bounded by LOAD_WAIT_MS, then falls
   * back to whole-number device speech for that move. Silent:
   * decoding a suspended context makes no sound. */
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
   * changed. Now the places stay off the page until the preload
   * settles, then the display transitions (toggle, status and caption
   * all change at once) so it is obvious nobody is waiting any more.
   * A slow or failed load never bricks the game: after
   * PRELOAD_WAIT_MS it opens anyway, degraded, with the words on
   * screen and a retry on the toggle. No audio support, or no fetch,
   * opens at once — speech is the fallback there, and there is
   * nothing to wait for. */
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
    paintStatus();
    if (!solved && solution && solution.moves.length > 0 && stepIndex === 0) setIntroCaption();
    // A super problem picked on the mode picker before the voices were
    // ready waits for them: open its keypad now that guessing works.
    if (superHidden && !keypadOpen && !solved) openKeypad();
  }
  function startPreloadGate() {
    if (preloadGateArmed) return;
    preloadGateArmed = true;
    /* The number sprites lazy-load in the background; the game opens
     * at once and the first counting sequence awaits them bounded,
     * degrading to device speech — never a loading gate on ~1.4 MB. */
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
  /* Slice one whole number out of its voice sprite. The sprite
   * buffer is cached under kind+':numbers'; each number's slice is
   * copied once into its own buffer so the existing playback,
   * watchdog and cancellation paths are unchanged. */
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
    /* Whole-number speech emphasizes the whole quantity, not one
     * denomination digit. */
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
        // Never let a line that never ends linger or block music:
        // the timeout terminates playback, not just the promise.
        setTimeout(function () {
          if (spokenLine && spokenLine.utterance === u) cancelSpokenLine();
          finish();
        }, 5000);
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
  /* A rising whoosh as the objects leave — the sound of the flight. */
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

  /* Place-digit roll (DECISION.md): the displayed value at `progress`
   * (0..1) of a move from `from` to `to`. Steps by place-value unit,
   * tens first then ones — never a per-integer odometer: a ten-move is
   * one tens step, a 35-move is 3 tens steps + 5 ones steps, and ones
   * wrap through 0 at tens boundaries (79 -> 80 ticks the tens as part
   * of the ones steps). Steps are centred in the flight: step i
   * completes at progress (i + 0.5) / totalSteps, so a single-step move
   * ticks mid-flight, not at the landing snap. Pure: no DOM, no timers
   * — the rendered suite unit-tests it at synthetic progress values. */
  /* The roll step unit (§8): an intact group steps once at its own
   * scale — a fifty arriving steps 50 -> 100 in one step, a hundred
   * 100 -> 200 in one — never five tens or ten tens for one intact
   * group. Smaller or mixed moves keep the place roll (tens then
   * ones), so a 35 still rolls 3 tens then 5 ones and a 5 still
   * rolls in ones. Grouping.numericSteps is the step list when the
   * script loaded; the local list is identical when it did not. */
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
  function rollStepTotal(from, to) {
    var k = Math.abs(to - from);
    var unit = rollUnit(k);
    if (unit) return rollSteps(from, to, unit).length;
    return Math.floor(k / 10) + (k % 10);
  }
  function rollDigits(from, to, progress) {
    var k = Math.abs(to - from);
    if (k === 0) return from;
    var dir = to > from ? 1 : -1;
    var p = Math.max(0, Math.min(1, progress));
    var unit = rollUnit(k);
    if (unit) {
      var steps = rollSteps(from, to, unit);
      var total = steps.length;
      var done = Math.min(total, Math.floor(p * total + 0.5));
      return done === 0 ? from : steps[done - 1].to;
    }
    var tensSteps = Math.floor(k / 10);
    var onesSteps = k % 10;
    var total = tensSteps + onesSteps;
    var done = Math.min(total, Math.floor(p * total + 0.5));
    var tensDone = Math.min(done, tensSteps);
    var onesDone = done - tensDone;
    return from + dir * (tensDone * 10 + onesDone);
  }

  function buildGrid(grid, ids, sym, emoji) {
    // Created only at problem/theme initialization. Survivors retain DOM identity.
    grid.innerHTML = '';
    for (var i = 0; i < ids.length; i++) {
      var obj = el('span', 'obj'); obj.dataset.id = ids[i];
      if (emoji) { obj.classList.add('emoji'); obj.textContent = emoji; }
      else obj.innerHTML = '<svg viewBox="' + (sym.indexOf('mermaid') === 0 ? '0 0 460 266' : '0 0 44 26') + '" aria-hidden="true"><use href="#' + sym + '"></use></svg>';
      grid.appendChild(obj);
    }
  }

  /* Stacked-garage display geometry. The layout plan's logical
   * rows reserve the whole total in both pools (ones anchored at
   * y = R-1); the stacked display compacts each garage to the rows
   * it actually holds and mirrors the bottom garage so its ones
   * row sits at the seam edge with tens below, while the top
   * garage's tens stack above its ones row at the seam edge.
   * Identities and logical (x, y) are unchanged — only the
   * projection to display rows differs. */
  function displayRowCount(count) {
    return Math.max(1, Math.floor(count / 10) + (count % 10 ? 1 : 0));
  }
  function displayOnesRow(side, count) {
    var tens = Math.floor(count / 10);
    if (side !== 'right') return tens;
    var rows = count % 10 ? displayRowCount(count) : tens + 1;
    return rows - 1 - tens;
  }
  function displaySlot(side, count, layoutRows, pos) {
    var dy = pos.y === layoutRows - 1 ? Math.floor(count / 10) : pos.y;
    if (side === 'right') dy = displayRowCount(count) - 1 - dy;
    /* Exact completions stage on the pre-move ones row, which the
     * post-move count projects one row past the compact grid
     * (47+3 -> 50: row 5 of 0-4; bottom mirror row -1). Clamp into
     * the destination grid: staging lands on the row being
     * completed, never outside it. */
    dy = Math.max(0, Math.min(displayRowCount(count) - 1, dy));
    return { id: pos.id, x: pos.x, y: dy };
  }
  function displaySlots(side, count, layoutRows, slots) {
    return slots.map(function (pos) {
      return displaySlot(side, count, layoutRows, pos);
    });
  }
  function geometryFor(grid, stagingTens, count, side) {
    var labelRows = [];
    if (!stagingTens && count != null && side === 'left' && count % 10) {
      labelRows.push(Math.floor(count / 10));
    }
    return QuestGeometry.create(grid.clientWidth, theme,
      { onesLabelRows: labelRows });
  }

  /* ---------- group boundaries (Unified Reversible Mathematical
   * UX, §8) ----------
   * The in-grid outlines (ten rowbands, hundred-bands, the ones
   * rowband holding a five) are the completed groups' boundaries.
   * layoutPools rebuilds them on every layout, so the marks below
   * are applied to the live elements after a layout and wash out
   * with the next rebuild — no stale state. Grouping may be absent
   * (script failed to load): every use below falls back to the
   * move's own flags, never crashing the game. (The old
   * diff()+genuineBoundaries() seam was superseded by
   * Grouping.compositionEvent, which applies the same
   * whole-groups-carried rule inside the model instead of filtering
   * endpoint changes in the UI; Cancellation Quest still uses its
   * own copy of that filter for its decomposition beat.) */
  /* ---------- Approach-Pause-Fuse: one shared composition
   * transformation ----------
   * The ten-completion choreography, generalised to every boundary:
   * Approach — the incoming constituents fly to a staging
   * arrangement, not their final slots; Pause — both quantities stay
   * visible and distinguishable for one beat (the existing 240 ms
   * regroup hold), the completed group not appearing yet; Fuse — one
   * coordinated FLIP moves the constituents into the group's final
   * arrangement; Settle — the counters and the boundary snap
   * together with the fusion. The staging arrangement is derived
   * from the actual participating identities and geometry (see
   * stagingRectFor), and the same definition reversed is the
   * decomposition (Grouping.stageFrames). Five and fifty get the
   * same momentary choreography as ten and hundred; they get no
   * additional permanent enclosing boundary — the five completes
   * inside the ones rowband that already stands, the fifty inside
   * its fifth ten rowband. */
  function compositionEventFor(before, after, amount) {
    if (typeof Grouping === 'undefined' || !Grouping || typeof Grouping.compositionEvent !== 'function') return null;
    try { return Grouping.compositionEvent(before, after, amount); } catch (e) { return null; }
  }
  /* The composition this move performs, as boundary sizes: the
   * genuine event from the group-count rule when Grouping loaded,
   * else the move's own legacy flags. A fresh five arriving whole
   * (0 -> 5 by a 5-move) is not a composition by the group-count
   * rule — the move carried the whole group — but the five still
   * forms from arriving ones in the destination, so the legacy
   * half-ten flag keeps its choreography (judgement call, pinned
   * in grouping.test.cjs). */
  function compositionSizes(prevDst, nextDst, amount, legacy) {
    var ev = compositionEventFor(prevDst, nextDst, amount);
    if (ev && ev.boundaries && ev.boundaries.length) return ev.boundaries.slice();
    if (legacy.hundred) return [100];
    if (legacy.regroup) return [10];
    if (legacy.fifty) return [50];
    if (legacy.halfTen) return [5];
    return [];
  }
  /* The destination ring's style for a composition: the hundred and
   * the ten take the regroup composition style, the fifty its double
   * style, the five its solid half style. Unchanged from the legacy
   * mapping — only now read off the shared sizes. */
  function ringClassFor(sizes) {
    if (sizes.indexOf(100) !== -1 || sizes.indexOf(10) !== -1) return 'regroup-ring';
    if (sizes.indexOf(50) !== -1) return 'fifty-ring';
    if (sizes.indexOf(5) !== -1) return 'half-ring';
    return '';
  }
  /* The pre-fusion staging arrangement for a composition, as a
   * viewport rect the flight ends in — or null when no distinct
   * staging exists and the flight goes to the final slots instead.
   * o: { gridLeft, gridTop, cellW, rowH, rows, slotDy, prevDst,
   * amount, sizes, movingSlots, occupied } — movingSlots are the
   * moving ids' FINAL (x, y) slots in the destination grid,
   * occupied the "x,y" keys of the destination's non-moving objects.
   * Pure geometry over plain numbers, so the suite can pin it
   * without a live layout.
   *   ones-ten: a ones move completing a ten exactly stages its
   *     ones in the ones row's free squares, continuing the existing
   *     ones — the fuse is the whole ten rising into its row. (The
   *     old onesSlotRect aimed every regroup at the tenth slot
   *     regardless of incoming count — imprecise for 7+3, where the
   *     three arrive on squares 8, 9, 10.)
   *   ones-five: a ones move completing a five exactly stages its
   *     ones one square past the existing ones, leaving a visible
   *     gap — the fuse is the gap closing, the constituents sliding
   *     together into the five. (The five's final slots are the
   *     staged slots shifted one left, so the fusion movement is
   *     real even though the five has no new row.)
   *   tens-below: tens completing a fifty or a hundred stage one
   *     row below their final rows, when that row is free — the fuse
   *     is the block rising into the group together. Blocked (ones
   *     sitting in the ones row, e.g. 84 -> 104) means no distinct
   *     staging: the flight goes to the final slots and the fusion
   *     is the boundary forming plus the counter snap.
   * A ones move that overflows a ten (8+4 -> 12) forms a ten
   * mid-move but has no exact staging — the wrapper is wider than
   * the free squares — so it flies to the next free ones square as
   * before and still gets the pause + fuse; the overflow case is a
   * known staging gap, not a silent ordinary transfer. */
  function stagingRectFor(o) {
    var sizes = o.sizes || [];
    function has(s) { return sizes.indexOf(s) !== -1; }
    var ones = o.prevDst % 10;
    var yOne = o.rows - 1;
    function stage(slots, kind) {
      var box = QuestGeometry.inViewport(o.geometry.bounds(slots), { left: o.gridLeft, top: o.gridTop });
      box.kind = kind;
      box.slots = slots;
      return box;
    }
    function rowRect(x0, y, kind) {
      return stage(o.movingSlots.map(function (p, i) { return { id: p.id, x: x0 + i, y: y }; }), kind);
    }
    if (o.amount < 10 && has(10) && ones + o.amount === 10) {
      return rowRect(ones, yOne, 'ones-ten');
    }
    if (o.amount < 10 && has(5) && !has(10) && ones + o.amount === 5) {
      return rowRect(ones + 1, yOne, 'ones-five');
    }
    if (o.amount % 10 === 0 && o.amount < 100 && (has(50) || has(100)) &&
        o.movingSlots && o.movingSlots.length) {
      var occupied = {};
      (o.occupied || []).forEach(function (k) { occupied[k] = true; });
      var staged = o.movingSlots.map(function (p) { return { id: p.id, x: p.x, y: p.y + 1 }; });
      for (var i = 0; i < staged.length; i++) {
        if (staged[i].y >= o.rows) return null;
        if (occupied[staged[i].x + ',' + staged[i].y]) return null;
      }
      return stage(staged, 'tens-below');
    }
    return null;
  }
  /* Focal discipline for one beat: only the focal elements carry
   * --focal; every other completed boundary on the board carries
   * --quiet while the beat runs. */
  var boundaryBeat = 0;
  function quietBoundaries(focal) {
    $all('.group-boundary').forEach(function (b) {
      if (focal.indexOf(b) < 0) b.classList.add('group-boundary--quiet');
    });
  }
  function clearBoundaryMarks() {
    $all('.group-boundary--quiet, .group-boundary--focal').forEach(function (b) {
      b.classList.remove('group-boundary--quiet');
      b.classList.remove('group-boundary--focal');
    });
  }
  /* Form boundaries: snap the focal bands to the open state (the
   * --forming class sets the open values with no transition — setup
   * only, not a second animation), then release them on the next
   * frame so the one shared transition runs open -> closed. With
   * form=false the bands take focal emphasis only: their band
   * already stands (a five completing in the ones row). The
   * transition is visual only and adds no wall time; focal/quiet
   * lift ~450 ms later, after the 350 ms transition. A later beat
   * supersedes an earlier clear (token-guarded). When the move also
   * solves the problem, the hold stretches to 1600 ms: the final
   * composition (e.g. 99 -> 100) would otherwise be cleared 450 ms
   * into the celebration, so the child would never see the hundred
   * form — the beat and the win would coincide and the win would
   * drown it. The longer hold costs nothing on non-solving moves. */
  function formBoundaries(focal, form, holdMs) {
    if (!focal.length) return;
    focal.forEach(function (b) {
      if (form !== false) b.classList.add('group-boundary--forming');
      b.classList.add('group-boundary--focal');
    });
    quietBoundaries(focal);
    var release = function () { focal.forEach(function (b) { if (b.isConnected) b.classList.remove('group-boundary--forming'); }); };
    if (typeof window !== 'undefined' && window.requestAnimationFrame) window.requestAnimationFrame(release);
    else setTimeout(release, 0);
    var token = ++boundaryBeat;
    setTimeout(function () {
      if (token !== boundaryBeat) return;
      clearBoundaryMarks();
    }, holdMs || 450);
  }
  /* The band(s) a composition completes, in the destination grid
   * after the landing layout: a hundred completes its hundred-band;
   * a ten or a fifty completes the newest ten rowband (tens stack
   * from the top, so the newest ten is the last ten rowband); a
   * five completes the ones rowband. A size with no rendered band
   * (a five when the ones row is empty) maps to nothing. */
  function focalBandsFor(grid, sizes) {
    var out = [];
    function push(n) { if (n && out.indexOf(n) < 0) out.push(n); }
    var tens = $all('.rowband.ten', grid);
    var hundreds = $all('.hundred-band', grid);
    var ones = $('.rowband.one', grid);
    /* Bottom garage is mirrored: its newest ten is the first ten
     * band in display order, nearest the ones row at the seam. */
    var bottom = grid === rightGrid;
    sizes.forEach(function (s) {
      if (s === 100) push(hundreds[hundreds.length - 1]);
      else if (s === 10 || s === 50) {
        push(bottom ? tens[0] : tens[tens.length - 1]);
      } else if (s === 5) push(ones);
    });
    return out;
  }

  /* Lay both pools out from the plan at `step` (default: the current
   * step). Survivors animate gradually (FLIP) from their previous
   * slots; objects not found in a grid — the ones mid-flight in the
   * wrapper — are skipped. The preview call during a move lays the
   * survivors out from the NEXT plan, so the destination's rows slide
   * down to open the top row (or, for a regrouping one, the ones rise
   * to form the new ten) while the group is still flying. */
  function layoutPools(animate, step, durMs) {
    var layout = window.AdditionLayout.plan(solution, step == null ? stepIndex : step);
    var jobs = [];
    ['left', 'right'].forEach(function (side) {
      var grid = side === 'left' ? leftGrid : rightGrid;
      var byId = new Map($all('.obj', grid).map(function (n) { return [Number(n.dataset.id), n]; }));
      var positions = layout[side];
      var display = displaySlots(side, positions.length, layout.rows, positions);
      var displayRows = displayRowCount(positions.length);
      var geometry = geometryFor(grid, false, positions.length, side);
      var width = geometry.objectWidth, height = geometry.objectHeight;
      grid.style.height = geometry.rows(0, displayRows).height + 'px';
      grid.classList.toggle('empty', positions.length === 0);
      // Storybook scene (A★): repaint the backdrop + one band per row
      // from the current plan, behind the objects. A row holding ten
      // objects is a ten band, a row holding a few is the ones band,
      // an empty row is unpainted so the scene shows through. Rebuilt
      // on every layout so the bands track the rows and counts at
      // every step. These are <div>/<svg> decoration, never .obj.
      // A complete hundred also gets one enclosing outline (below).
      var deco = grid.querySelectorAll('.scene, .rowband, .hundred-band');
      for (var di = 0; di < deco.length; di++) deco[di].remove();
      var perRow = {};
      display.forEach(function (p) { perRow[p.y] = (perRow[p.y] || 0) + 1; });
      var decoHtml = SCENE_SVG[theme];
      for (var ry = 0; ry < displayRows; ry++) {
        var bandCls = perRow[ry] === 10 ? 'ten' : perRow[ry] ? 'one' : 'empty';
        // A row holding a complete group (a ten) or the ones
        // remainder (a five, complete or in progress) is a group
        // boundary (§8); an empty row is not.
        var boundaryCls = bandCls === 'empty' ? '' : ' group-boundary';
        var row = geometry.rows(ry, 1);
        decoHtml += '<div class="rowband ' + bandCls + boundaryCls + '" style="top:' + row.top + 'px;height:' + row.height + 'px"></div>';
      }
      // One enclosing outline per complete hundred: the first hundred
      // is rows 0-9, the second rows 10-19, and so on — tens stack
      // from the top in plan order, so a count-derived band always
      // encloses exactly the hundred's objects. Rebuilt on every
      // layout, so the boundary tracks a hundred forming, moving or
      // breaking apart; the ten-bands stay visible inside it, so the
      // constituent rows stay countable.
      for (var hb = 0; hb * 100 + 100 <= positions.length; hb++) {
        var hTop = displaySlot(side, positions.length, layout.rows,
          { x: 0, y: hb * 10 }).y;
        var hBottom = displaySlot(side, positions.length, layout.rows,
          { x: 0, y: hb * 10 + 9 }).y;
        var hundred = geometry.rows(Math.min(hTop, hBottom), 10);
        decoHtml += '<div class="hundred-band group-boundary" style="top:' + (hundred.top - 1) + 'px;height:' + (hundred.height + 2) + 'px"></div>';
      }
      grid.insertAdjacentHTML('afterbegin', decoHtml);

      positions.forEach(function (pos, posIndex) {
        var n = byId.get(pos.id);
        if (!n) return;
        grid.appendChild(n); // keep DOM order canonical, so slices name the right objects
        var old = n.style.transform;
        var slot = geometry.slot(display[posIndex].x, display[posIndex].y);
        var target = 'translate(' + slot.left + 'px,' + slot.top + 'px)';
        n.style.width = width + 'px'; n.style.height = height + 'px';
        if (n.classList.contains('emoji')) n.style.fontSize = Math.max(10, Math.round(Math.min(width, height) * 0.9)) + 'px';
        n.dataset.x = pos.x; n.dataset.y = pos.y;
        n.style.transform = target;
        if (animate && old && old !== target && n.animate) {
          jobs.push(n.animate([{ transform: old }, { transform: target }], {
            // durMs is the move timeline's settle budget (the landing
            // FLIP is compressed toward 300 ms); without it the old
            // default stands: 100 ms reduced motion, 120 ms fast
            // settle, 620 ms otherwise.
            duration: durMs != null ? durMs : (reducedMotion() ? 100 : (fastSettle ? 120 : 620)), easing: 'cubic-bezier(.25,.7,.3,1)'
          }).finished.catch(function () {}));
        }
      });
    });
    // The need cue tracks the current state only: a preview layout
    // for the next state clears it (the flying cars own those
    // slots), the settle layout repaints it for the new state.
    if (step == null) paintNeedSlots();
    else $all('.need-slot').forEach(function (node) { node.remove(); });
    return Promise.all(jobs);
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
    if (window.QuantityAnnotations) QuantityAnnotations.clear(document);
    layoutPools(false);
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
   * state's source side decides instead. */
  function movesRemain() {
    if (!solution) return false;
    if (strategicMode || powerTen && powerTen.active()) {
      var st = solution.states[stepIndex];
      return !!st && st[solution.sourceSide] > 0;
    }
    return stepIndex < solution.moves.length;
  }

  function updateChoiceState() {
    $all('.mode-picker button').forEach(function (b) { b.disabled = animating || !clipsReady || keypadOpen || !!(powerTen && powerTen.active()); });
    if (themeControl) themeControl.refresh();
    if (newMysteryBtn) newMysteryBtn.disabled = animating || !solved ||
      !!(powerTen && powerTen.awaitingPresentation());
    // Choice buttons are the ONLY move trigger: locked while a move is
    // in flight or the problem is solved, and they nudge on the first
    // move only. They also stay locked while the keypad is open or
    // the remaining moves are playing themselves.
    if (powerTen) powerTen.sync(animating);
    $all('.choice-btn').forEach(function (b) {
      b.disabled = animating || solved || !clipsReady || keypadOpen || autoCompleting || superHidden;
    });
    // The step-0 nudge lives on the row, not the buttons: the row is
    // what invites the first tap, and it never moves.
    if (choiceRowEl) choiceRowEl.classList.toggle('nudge', clipsReady && !animating && !solved && stepIndex === 0);
    updatePredictionControl();
  }

  /* The quantity panels are labelled by colour, never by a child's name,
   * and by size: the bigger/smaller badge follows the numbers, so it
   * swaps sides when the problem does. */
  function renderWho() {
    var T = THEMES[theme];
    var leftWho = $('.side.left .who-label');
    var rightWho = $('.side.right .who-label');
    if (leftWho) leftWho.textContent = T.leftColor + ' ' + T.things;
    if (rightWho) rightWho.textContent = T.rightColor + ' ' + T.things;
    var equal = solution && solution.a === solution.b;
    if (!solution) {
      if (leftSize) leftSize.textContent = '';
      if (rightSize) rightSize.textContent = '';
      return;
    }
    if (leftSize) {
      leftSize.textContent = equal ? 'same size' : (solution.destSide === 'left' ? 'bigger' : 'smaller');
      // The word itself matches what it says: "bigger" is big, "smaller"
      // is small — never let "smaller" look bigger than "bigger".
      leftSize.classList.remove('bigger', 'smaller', 'same');
      leftSize.classList.add(equal ? 'same' : (solution.destSide === 'left' ? 'bigger' : 'smaller'));
    }
    if (rightSize) {
      rightSize.textContent = equal ? 'same size' : (solution.destSide === 'right' ? 'bigger' : 'smaller');
      rightSize.classList.remove('bigger', 'smaller', 'same');
      rightSize.classList.add(equal ? 'same' : (solution.destSide === 'right' ? 'bigger' : 'smaller'));
    }
    leftSide.classList.toggle('dest', solution.destSide === 'left');
    leftSide.classList.toggle('source', solution.sourceSide === 'left');
    rightSide.classList.toggle('dest', solution.destSide === 'right');
    rightSide.classList.toggle('source', solution.sourceSide === 'right');
  }

  function renderSide(which, value, flash) {
    var T = THEMES[theme];
    var num = which === 'left' ? leftNum : rightNum;
    var cap = which === 'left' ? leftCap : rightCap;
    var grid = which === 'left' ? leftGrid : rightGrid;
    var sym = which === 'left' ? T.leftSym : T.rightSym;
    num.innerHTML = digitSpans(value);
    if (flash) {
      // Always flashes on a landing snap: the roll may already show
      // the final digits mid-flight, so a changed-check would swallow
      // the one flash that marks the arrival.
      num.classList.remove('changed');
      void num.offsetWidth; // restart the flash animation
      num.classList.add('changed');
    }
    cap.innerHTML = captionHtml(value);
    if (!flash) {
      var ids = window.AdditionLayout.plan(solution, stepIndex)[which].map(function (p) { return p.id; });
      // Mermaid objects are the N1 SVG now, not the picker emoji —
      // the emoji field stays for Aliya's theme BUTTON only.
      buildGrid(grid, ids, sym, theme === 'mermaids' ? null : T.emoji);
    }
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

  /* How much has moved over so far, in place-value words. */
  function renderMoved() {
    var moved = solution.small - solution.states[stepIndex][solution.sourceSide];
    var seam = $('#moved-tally-seam');
    if (seam) seam.innerHTML = moved > 0 ? 'Moved <b>' + moved + '</b>' : '';
    if (moved > 0) {
      movedTally.textContent = 'Moved over: ' + E.captionCount(moved);
      movedTally.hidden = false;
    } else {
      movedTally.hidden = true;
    }
  }

  function renderTotal() {
    // The badge must never name the total: the total IS the answer,
    // and naming it would give the prediction away. The lesson — the
    // total never changes as things move over — is in the words.
    totalBadge.textContent = P.TOTAL_BADGE_TEXT;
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
      eq.appendChild(document.createTextNode(' + '));
      eq.appendChild(rNum);
      eq.appendChild(document.createTextNode(' = '));
      var ans = el('span', 'h-ans', entry.revealed ? String(solution.answer) : '?');
      eq.appendChild(ans);
      li.appendChild(eq);
      if (entry.moveK > 0) li.appendChild(el('span', 'history-note', '+' + entry.moveK + ' moved over'));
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
  /* Bottom-up justified reveal: the terminal line first — the one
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

  /* The caption bar is the sound-off narration, and on a tall problem
   * it can sit below the fold, behind the fixed footer, exactly when
   * the child most needs the words. The page already reserves 154px
   * below the content so it CAN scroll clear of the footer — it just
   * never scrolls by itself. Scroll the minimum that brings the whole
   * bar above the footer, and only while it is actually occluded:
   * normal problems never move, and a child who already scrolled to a
   * good spot is left alone. Instant, never smooth: this runs before
   * the flight's geometry is captured (move start) and after it has
   * landed (counting / settle), never while anything is flying — a
   * mid-flight scroll would desync the fixed-position flight clones
   * from their slots. The zero-height guard keeps the jsdom suites
   * (all rects 0) out of this entirely. */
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

  function ensureCaptionClear() {
    /* At completion the integrated composition (equation, banner,
     * stage, choices, board top) owns the viewport; scrolling to
     * the caption below the board would yank the celebration
     * offscreen. The caption repeats the cheer/equation there. */
    if (celebrateBanner && celebrateBanner.classList.contains('show')) return;
    if (userScrolledRecently()) return;
    /* Never auto-scroll mid-Power-of-Ten: the demonstration's
     * lines/boxes are document-anchored, but yanking the page
     * under the child's finger reads as snap-back. */
    if (powerTen && powerTen.active()) return;
    if (!captionBar) return;
    var capR = captionBar.getBoundingClientRect();
    var row = document.querySelector('.quantity-equation-row');
    var rowR = row && row.getBoundingClientRect();
    var footer = document.querySelector('.quest-footer');
    if (!footer) return;
    var footR = footer.getBoundingClientRect();
    if (!(capR.height || rowR && rowR.height) || !footR.height) return;
    // The footer's LIVE top is untrustworthy while .page is shaking:
    // the regroup/hundred shake puts a transform on .page for 350 ms,
    // which re-parents position:fixed to the page, so the footer reads
    // ~60 px low and a check taken then under-scrolls. Derive its
    // resting top from its height and its computed bottom offset
    // instead — the same in the shake as out of it.
    var footBottom = parseFloat(getComputedStyle(footer).bottom) || 0;
    var footTop = window.innerHeight - footBottom - footR.height;
    var bottom = Math.max(capR.height > 1 ? capR.bottom : 0, rowR ? rowR.bottom : 0);
    var need = bottom - (footTop - 8);
    if (need > 0 && typeof window.scrollTo === 'function') window.scrollTo(0, window.scrollY + need);
  }

  /* One counting word in its side's voice (left male, right
   * female), synchronized with the beat's movement by the shared
   * presentation lifecycle. Never plays while hidden, muted or
   * in silent auto-play; a cancelled fragment resolves through
   * stopSpeech so visual counting continues uninterrupted. */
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

  /* The visible counting caption plus the boundary notes that used
   * to ride the post-move narration. Notes are captioned, never
   * spoken; the count itself is the speech. */
  function countingCaptionLines(plan, amount, destValue, uptoBeat, initialSegment) {
    var lines = [{ cls: 'note counting-caption',
      text: window.CountingPlan.caption(plan, uptoBeat, initialSegment) + '.' }];
    if (uptoBeat !== undefined && uptoBeat < plan.beats.length - 1) return lines;
    var regroupLanding = amount % 10 !== 0 && destValue % 10 === 0 && destValue > 0;
    var halfTenLanding = amount % 10 !== 0 && destValue % 5 === 0 && destValue % 10 !== 0;
    var fiftyLanding = amount % 10 === 0 && amount % 100 !== 0 &&
      Math.floor(destValue / 10) % 5 === 0 && Math.floor(destValue / 10) % 10 !== 0 && destValue > 0;
    var hundredLanding = amount % 10 === 0 && amount % 100 !== 0 &&
      Math.floor(destValue / 10) % 10 === 0 && destValue > 0;
    if (regroupLanding) lines.push({ cls: 'note', text: '10 ones became 1 ten — ' + E.tensAndZeroOnes(destValue) + '.' });
    if (halfTenLanding) lines.push({ cls: 'note', text: 'Half a ten — 5 ones.' });
    if (fiftyLanding) lines.push({ cls: 'note', text: '5 tens — half a hundred.' });
    if (hundredLanding) lines.push({ cls: 'note', text: '10 tens became 1 hundred — ' + E.captionCount(destValue) + '.' });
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
  /* Icon size for one badge row of n icons: the row budget is 62px
   * inside the 84px button (78px shrunk), gap 3px, or 2px when the
   * row has >= 8 icons; px is clamped to [4, cap]. */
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

  /* Test hook (precedent: Cancellation Quest's
   * window.CancellationQuestStrategic): the pure grouping rule, so
   * the UI test can pin it without DOM. */
  window.AdditionQuestStrategic = { groupRows: groupRows };

  /* ---------- choice row ----------
   * One centered row of identical rectangular buttons directly under
   * the equation card: badge only — a numeral plus the same
   * cars/mermaids grouped (groupRows) — no landmark pictures, no
   * names, no scenery anywhere. Non-options are hidden, not greyed
   * out: the row holds exactly the options, 1–4 of them, centered,
   * on one baseline. In strategic mode the buttons are the offered
   * moves, ascending by k; in guided mode there is exactly one
   * button showing the next engine move. The row itself keeps a
   * fixed height at every count, so 1↔4 never moves it. */
  /* The current offered moves, derived from the current state — the
   * single source for the choice buttons. Empty in guided mode. */
  function computeOffers() {
    if (!strategicMode || !AM || !solution) return [];
    var st = solution.states[stepIndex];
    if (!st || st[solution.sourceSide] <= 0) return [];
    return AM.selectMoves({ left: st.left, right: st.right, sourceSide: solution.sourceSide }, { maxChoices: 4 }).offered;
  }
  function refreshChoices() {
    strategicOffers = computeOffers();
    buildChoices();
  }

  /* The ordinary-play need cue: when the remaining source is ones
   * only and some of them can complete the destination's ten, the
   * empty spaces in the destination ones row are shown dashed —
   * the row visibly asks to be filled — and the choice that fills
   * exactly those spaces (when bridging offers it) carries the
   * same dashed gold outline. The cue shrinks as ones arrive
   * (36 + 7 shows four spaces, then two, then the ten completes),
   * so the need is re-read from the board at every step. It never
   * appears inside Power of Ten, which paints its own cues, nor
   * while the objects are hidden. */
  function ordinaryNeed() {
    if (!solution || solved || superHidden || powerChallenge ||
        (powerTen && powerTen.active())) return 0;
    var st = solution.states[stepIndex];
    if (!st) return 0;
    var source = st[solution.sourceSide];
    if (source <= 0 || source >= 10) return 0;
    var need = (10 - st[solution.destSide] % 10) % 10;
    return need && need <= source ? need : 0;
  }
  function paintNeedSlots() {
    $all('.need-slot').forEach(function (node) { node.remove(); });
    var need = ordinaryNeed();
    if (!need) return;
    var st = solution.states[stepIndex];
    var destination = solution.destSide === 'left' ? leftGrid : rightGrid;
    var geometry = geometryFor(destination, false,
      st[solution.destSide], solution.destSide);
    var onesRow = displayOnesRow(solution.destSide, st[solution.destSide]);
    for (var x = st[solution.destSide] % 10; x < 10; x++) {
      var slot = geometry.slot(x, onesRow);
      var node = el('span', 'power-ten-slot need-slot');
      node.setAttribute('aria-hidden', 'true');
      Object.assign(node.style, { left: slot.left + 'px', top: slot.top + 'px',
        width: geometry.objectWidth + 'px', height: geometry.objectHeight + 'px' });
      destination.appendChild(node);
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
    var need = ordinaryNeed();
    ks.forEach(function (k) {
      var b = el('button', 'choice-btn' + (need && k === need ? ' need-choice' : ''));
      b.type = 'button';
      b.dataset.choiceK = k;
      b.setAttribute('aria-label', 'Move ' + k + ' from the smaller side to the bigger side' +
        (need && k === need ? ' — fills the empty spaces to make a ten' : ''));
      b.innerHTML = badgeHtml(k);
      b.addEventListener('click', function () { onChoice(b); });
      choiceRowEl.appendChild(b);
    });
    updateChoiceState();
  }

  /* Moving/decorative overlays live INSIDE the quantities board,
   * whose isolation makes one stacking context: the counting lanes
   * (z-index 65, opaque panel background) then paint above flights
   * (60), signal (61), destination ring/trail (55) and bursts (6),
   * so nothing crossing between the garages can cover the trail,
   * brackets, labels or arrows. Coordinates are board-relative;
   * the board is the offset parent. Falls back to body coordinates
   * only if the board is somehow absent. */
  function boardOverlay() {
    var board = leftGrid && leftGrid.closest
      ? leftGrid.closest('.quantities') : null;
    if (!board) return { host: document.body,
      left: -window.scrollX, top: -window.scrollY };
    var r = board.getBoundingClientRect();
    return { host: board, left: r.left, top: r.top };
  }

  /* A burst of sparkles at a point inside a host element. */
  function burstAt(host, clientX, clientY, chars, cls) {
    var hr = host.getBoundingClientRect();
    var cx = clientX - hr.left;
    var cy = clientY - hr.top;
    for (var i = 0; i < 14; i++) {
      var s = iconSpan(chars[i % chars.length], cls || 'arrival-burst');
      s.style.left = cx + 'px'; s.style.top = cy + 'px';
      var ang = (i / 14) * Math.PI * 2 + Math.random() * 0.6;
      var dist = 46 + Math.random() * 55;
      s.style.setProperty('--dx', Math.cos(ang) * dist + 'px');
      s.style.setProperty('--dy', (Math.sin(ang) * dist - 24) + 'px');
      host.appendChild(s);
      setTimeout(function (n) { n.remove(); }.bind(null, s), 950);
    }
  }

  /* A tiny buzz when objects arrive — phones only, harmless elsewhere. */
  function vibrate(amount) {
    try { if (navigator.vibrate) navigator.vibrate(amount >= 10 ? 30 : 12); } catch (e) {}
  }

  /* ---------- animation-redesign phase table (DECISION.md) ----------
   * Phase durations are data, one row per variant — normal (tapped),
   * auto (post-guess demo) and reduced-motion (no motion at all) — not
   * scattered literals. Legibility floors: signal >= 180 ms, highlight
   * hold >= 100 ms, regroup hold >= 120 ms, roll step >= 50 ms (auto:
   * >= 16 ms = one frame). Budgets (tap -> next-tappable, visual
   * only): ones-move <= 1.5 s, ten-move <= 2.0 s, hundred-move <= 2.5 s.
   * The direct flight is a budget by move size now, not a fixed
   * 550 ms: a 1-move must never pay the loop toll, so ones fly a
   * short direct arc; tens fly the same direct arc, longer for the
   * bigger group; hundreds the same arc longer still. One path shape
   * for every move — no loop around the button/landmark. */
  var PHASES = {
    normal: { signal: 260, telegraph: 300, direct: 600, directTen: 700, directHundred: 900, regroupHold: 240, settle: 300, rollStepMin: 50 },
    auto: { signal: 0, telegraph: 140, direct: 440, directTen: 440, directHundred: 440, regroupHold: 140, settle: 140, rollStepMin: 16 },
    reduced: { signal: 0, telegraph: 0, direct: 0, directTen: 0, directHundred: 0, regroupHold: 0, settle: 0, rollStepMin: 0 }
  };
  function phaseVariant(auto) {
    if (reducedMotion()) return PHASES.reduced;
    return auto ? PHASES.auto : PHASES.normal;
  }
  function flightDurationFor(amount, variant) {
    if (amount < 10) return variant.direct;
    if (amount < 100) return variant.directTen;
    return variant.directHundred;
  }

  /* The glow colour is the place that is moving: purple for a
   * hundred, blue for a ten or more, orange for a one — the same
   * colours as the digits, so the flight and the numbers teach the
   * same thing. Strategic amounts (5, 7, 20, 35…) have no single
   * place colour, so they take the >= 10 blue. */
  function glowClassFor(amount) {
    return amount >= 100 ? 'glow-hun' : amount >= 10 ? 'glow-ten' : 'glow-one';
  }

  /* One non-countable glow pulse travelling button -> source objects:
   * a single WAAPI animation on a board-level div along a straight
   * path, concurrent with the telegraph (behind the counting
   * lanes). It says "these objects, now"
   * — never how many. The caller skips it for 1-moves and auto-demo.
   * Removes itself on its own finished promise, never on a bare
   * setTimeout. */
  function showSignal(btn, btnRect, srcRect, glow, variant) {
    if (!variant || variant.signal <= 0 || !btn) return null;
    var from = { x: btnRect.left + btnRect.width / 2, y: btnRect.top + btnRect.height / 2 };
    var to = { x: srcRect.left + srcRect.width / 2, y: srcRect.top + srcRect.height / 2 };
    var s = el('div', 'signal ' + glow);
    var overlay = boardOverlay();
    s.style.left = (from.x - 9 - overlay.left) + 'px';
    s.style.top = (from.y - 9 - overlay.top) + 'px';
    overlay.host.appendChild(s);
    if (!s.animate) { s.remove(); return null; }
    var anim = s.animate([
      { transform: 'translate(0px, 0px) scale(1)', opacity: 1 },
      { transform: 'translate(' + (to.x - from.x) + 'px,' + (to.y - from.y) + 'px) scale(1)', opacity: 1 }
    ], { duration: variant.signal, easing: 'ease-out', fill: 'forwards' });
    anim.finished.catch(function () {}).then(function () { s.remove(); });
    return anim;
  }

  /* Destination ring: a transient outline over the already-computed
   * destination slots, shown at t = 0, removed after the landing FLIP
   * (the caller owns removal). On a regroup move the rect is the
   * forming ten's ones-row slots, in the distinct regroup style. A
   * hundred landing is a composition event too — ten tens becoming
   * one hundred — so it takes the same regroup style over the moved
   * tens' slots. A half-ten landing rings exactly the moved ones in
   * the solid half style; a fifty landing rings the moved tens in the
   * double fifty style. A board-level div, never in a grid, never
   * touching .obj — it cannot disturb the FLIP measurements the
   * preview relies on. */
  function showDestRing(rect, ringClass, glow) {
    var ring = el('div', 'dest-ring ' + glow + (ringClass ? ' ' + ringClass : ''));
    var overlay = boardOverlay();
    ring.style.left = (rect.left - overlay.left) + 'px';
    ring.style.top = (rect.top - overlay.top) + 'px';
    ring.style.width = rect.width + 'px';
    ring.style.height = rect.height + 'px';
    overlay.host.appendChild(ring);
    return ring;
  }

  /* The destination's ones row (viewport rect), and the next free ones
   * square in it — where a regrouping one arrives AS a one, so the ten
   * ones group in the row before composing. The ones row is
   * bottom-anchored at y = R-1 in both pools at every state, so this
   * is stable for the whole problem. */
  function onesRowRect(grid) {
    /* The ring sits on the ones row as it stands before the move —
     * where the existing ones are — not the post-move row count
     * (a completed ten would shift it a row past them). */
    var current = solution.states[stepIndex][solution.destSide];
    var geometry = geometryFor(grid, false, current, solution.destSide);
    var y = displayOnesRow(solution.destSide, current);
    return QuestGeometry.inViewport(geometry.bounds([{ x: 0, y: y }, { x: 9, y: y }]),
      grid.getBoundingClientRect());
  }

  /* In-place roll write: mutate the existing place spans' textContent —
   * never innerHTML per step. The span set is rebuilt (once, via
   * digitSpans) only at a place-count boundary (9 -> 10 gains .d-tens,
   * 99 -> 100 gains .d-hun). Captions update only at the snap, never
   * per step (aria-live thrash). */
  function applyRoll(which, value) {
    var num = which === 'left' ? leftNum : rightNum;
    if (!num) return;
    var pv = E.placeValue(value);
    var hun = num.querySelector('.d-hun'), tens = num.querySelector('.d-tens'), ones = num.querySelector('.d-ones');
    var needHun = pv.hundreds > 0, needTens = pv.hundreds > 0 || pv.tens > 0;
    if (!!hun !== needHun || !!tens !== needTens || !ones) {
      num.innerHTML = digitSpans(value);
      return;
    }
    if (hun) hun.textContent = pv.hundreds;
    if (tens) tens.textContent = pv.tens;
    ones.textContent = pv.ones;
  }

  /* The roll controller: one rAF loop, slaved to the flight animation's
   * currentTime — zero added wall time. Both sides step together, same
   * unit, same beat: the source rolls down while the destination rolls
   * up. `holdFinal` (regroup / tens-boundary moves) keeps the final
   * step back through the flight: the digits change together only at
   * the composition beat. When the flight has no progressing clock
   * (jsdom stub), the loop's first tick sees progress 0 and the
   * caller's stop() at landing snaps via renderSide — deterministic,
   * and the intermediate values are asserted via rollDigits, not via
   * DOM timing. Returns { stop }. */
  function startRoll(o) {
    if (!o.duration || o.duration <= 0) return { stop: function () {} };
    var stopped = false;
    var start = nowMs();
    function nowMs() { return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now(); }
    function frameMs(fn) {
      if (typeof window !== 'undefined' && window.requestAnimationFrame) window.requestAnimationFrame(fn);
      else setTimeout(fn, 16);
    }
    function progress() {
      var anim = o.anim;
      if (anim && typeof anim.currentTime === 'number' && isFinite(anim.currentTime)) {
        // WAAPI currentTime counts THROUGH the telegraph delay phase
        // (it runs 0..delay while the group still glows in place), so
        // subtract the delay: the roll must start when the flight
        // starts, not when the telegraph starts. Without this the roll
        // leads the flight by the telegraph (260 ms manual / 120 ms
        // auto) and shows numerals the objects have not reached yet.
        // (CQ's startRoll already subtracts it — same pattern.)
        return Math.max(0, Math.min(1, (anim.currentTime - (o.delay || 0)) / o.duration));
      }
      var elapsed = nowMs() - start - (o.delay || 0);
      return Math.max(0, Math.min(1, elapsed / o.duration));
    }
    function clampFinal(p) {
      if (!o.holdFinal) return p;
      // The step count is the roll's own (an intact fifty is one
      // step, not five tens) — otherwise the hold lets the final
      // value show during the flight.
      var total = Math.max(rollStepTotal(o.dstFrom, o.dstTo), rollStepTotal(o.srcFrom, o.srcTo));
      if (total <= 0) return p;
      // The final step completes at (total - 0.5) / total; stay below it.
      return Math.min(p, (total - 0.5) / total - 1e-4);
    }
    function tick() {
      if (stopped) return;
      var p = progress();
      if (p >= 1) { stopped = true; return; } // the caller snaps at landing
      var q = clampFinal(p);
      applyRoll(o.srcSide, rollDigits(o.srcFrom, o.srcTo, q));
      applyRoll(o.dstSide, rollDigits(o.dstFrom, o.dstTo, q));
      frameMs(tick);
    }
    frameMs(tick);
    return { stop: function () { stopped = true; } };
  }

  /* The tens digit emphasised at a composition beat: the tens span of
   * the destination's number takes the speaking outline, so the 6 -> 7
   * tick reads as the consequence of the ten forming. Cleared by the
   * narration's next clearEmphasis, like every emphasis. */
  function emphasizeTensDigit(side) {
    var num = side === 'left' ? leftNum : rightNum;
    var digit = num && num.querySelector('.d-tens');
    if (!digit) return;
    digit.classList.add('speaking');
    digit.classList.add('speak-' + side);
  }

  /* The hundreds digit emphasised at a hundred-composition beat: the
   * hundreds span of the destination's number takes the speaking
   * outline, so the 0 -> 1 tick reads as ten tens becoming a hundred.
   * Same lifetime as emphasizeTensDigit. */
  function emphasizeHundredsDigit(side) {
    var num = side === 'left' ? leftNum : rightNum;
    var digit = num && num.querySelector('.d-hun');
    if (!digit) return;
    digit.classList.add('speaking');
    digit.classList.add('speak-' + side);
  }

  /* Reduced motion holds the result statically: the moved objects and
   * the destination number keep their highlight until the next tap.
   * Held nodes are tracked so the next move can clear exactly them. */
  function clearRmHold() {
    rmHoldNodes.forEach(function (n) { if (n && n.classList) n.classList.remove('speaking'); });
    rmHoldNodes = [];
  }
  function applyRmHold(hold) {
    clearRmHold();
    hold.nodes.forEach(function (n) { if (n && n.classList) { n.classList.add('speaking'); rmHoldNodes.push(n); } });
    if (hold.num) { hold.num.classList.add('speaking'); rmHoldNodes.push(hold.num); }
  }

  /* ---------- flight from the smaller pool to the bigger pool ----------
   * The move first shows in place: the moving objects sit highlighted
   * in their positions for a beat (the telegraph), then the REAL objects
   * lift off together — one whole row for a ten, one single object for
   * a one — and fly across to their destination slots in the bigger
   * pool, arriving together. While they fly, the survivors make room:
   * the destination's rows slide down to open the top row and the
   * source's survivors close up. The flight travels at FULL size and
   * opacity all the way into the slots — the objects arrive and stay,
   * so nothing shrinks, fades, or pops on arrival. Nothing ever
   * vanishes from one side and appears on the other. */
  function liftObjects(grid, amount, moving) {
    var glow = glowClassFor(amount);
    var byId = new Map($all('.obj', grid).map(function (n) { return [Number(n.dataset.id), n]; }));
    var picked = moving.map(function (id) { return byId.get(id); }).filter(Boolean);
    if (!picked.length) return null;
    var rects = picked.map(function (n) { return n.getBoundingClientRect(); });
    var left = Math.min.apply(null, rects.map(function (r) { return r.left; }));
    var top = Math.min.apply(null, rects.map(function (r) { return r.top; }));
    var right = Math.max.apply(null, rects.map(function (r) { return r.right; }));
    var bottom = Math.max.apply(null, rects.map(function (r) { return r.bottom; }));
    var wrap = el('div', 'flying telegraph ' + glow);
    var overlay = boardOverlay();
    wrap.style.left = (left - overlay.left) + 'px';
    wrap.style.top = (top - overlay.top) + 'px';
    wrap.style.width = (right - left) + 'px';
    wrap.style.height = (bottom - top) + 'px';
    picked.forEach(function (n, i) {
      var r = rects[i];
      n.style.position = 'absolute';
      n.style.left = (r.left - left) + 'px';
      n.style.top = (r.top - top) + 'px';
      n.style.width = r.width + 'px';
      n.style.height = r.height + 'px';
      n.style.transform = 'none';
      var svg = n.querySelector('svg');
      if (svg) { svg.style.width = '100%'; svg.style.height = '100%'; }
      wrap.appendChild(n);
    });
    overlay.host.appendChild(wrap);
    return wrap;
  }

  /* A straight flight: one short arc from the source slots to the
   * destination slots, no button loop — the flight for every move
   * (ones, tens and hundreds alike: one path shape, scaled for
   * distance and size). Still a visible journey at full size and
   * full opacity, landing exactly on the slots, after the telegraph
   * delay. The arc's lift scales with the group: a ten-row lifts
   * like a one, a ten-row block lifts proportionally more, so the
   * shape reads the same at every size. Returns { finished,
   * duration, delay, anim } — anim is the flight the roll is slaved
   * to. The wrapper is left in place (still holding its final
   * transform) so the caller can land the real objects from exactly
   * where the flight left them. */
  function flyDirect(wrapper, start, dest, amount, variant) {
    var table = variant || PHASES.normal;
    var dur = flightDurationFor(amount, table);
    var delay = table.telegraph;
    if (!wrapper || !wrapper.animate) {
      if (wrapper) wrapper.remove();
      return { finished: Promise.resolve(), duration: dur, delay: delay, anim: null };
    }
    var h = 0;
    try { h = wrapper.getBoundingClientRect().height || 0; } catch (e) {}
    var lift = Math.min(80, Math.max(48, Math.round(h * 0.25)));
    var mid = [(start[0] + dest[0]) / 2, Math.min(start[1], dest[1]) - lift];
    var anim = wrapper.animate([
      { transform: 'translate(0px, 0px) scale(1)', opacity: 1 },
      { transform: 'translate(' + (mid[0] - start[0]) + 'px,' + (mid[1] - start[1]) + 'px) scale(1.03)', opacity: 1, offset: 0.5 },
      { transform: 'translate(' + (dest[0] - start[0]) + 'px,' + (dest[1] - start[1]) + 'px) scale(1)', opacity: 1 }
    ], { duration: dur, delay: delay, easing: 'ease-in-out', fill: 'forwards' });
    return { finished: anim.finished.catch(function () {}), duration: dur, delay: delay, anim: anim };
  }

  /* A few sparkles trail behind a flying group, so the flight reads as
   * magic in motion — only for the big moves; ones stay quiet. The
   * sparkles sample the wrapper's position as it travels the arc,
   * so they fall along the whole curve, not just the start. */
  function trailSparkles(wrappers) {
    [0, 180, 360, 540, 720, 900].forEach(function (delay) {
      setTimeout(function () {
        wrappers.forEach(function (w) {
          if (!w || !w.isConnected) return;
          var r = w.getBoundingClientRect();
          var s = iconSpan('celebrations/sparkles', 'trail');
          var overlay = boardOverlay();
          s.style.left = (r.left + Math.random() * r.width - overlay.left) + 'px';
          s.style.top = (r.top + Math.random() * r.height - overlay.top) + 'px';
          overlay.host.appendChild(s);
          setTimeout(function () { s.remove(); }, 750);
        });
      }, delay);
    });
  }

  /* ---------- one move ---------- */
  // opts.auto: the move plays itself (after a correct prediction) —
  // no button is tapped, so there is no loop around a button and no
  // loop burst; the group flies straight to its slots, quickly but
  // still visibly, and the counting afterwards is unchanged.
  // In strategic mode the tapped button IS the choice: its badge
  // carries one offered move (its k), and an auto move plays TOP.
  // The chosen k is written into the current move slot — and the
  // tail state recomputed — BEFORE playing, so solution.states,
  // stepIndex and layoutPools (which reads solution.moves) stay
  // consistent with what was actually played. The engine's solve()
  // stays the oracle for the guided path and for validation. The
  // strategic path can outgrow the engine's moves/states arrays
  // (a child tapping 1 can take up to 100 moves); assigning the
  // next slot grows them as needed, one step at a time.
  async function onChoice(btn, opts) {
    var auto = !!(opts && opts.auto);
    var powerAmount = opts && opts.powerAmount;
    if (powerTen && powerTen.active() && !powerAmount) return;
    // Choice buttons are the only trigger: no button, no source tap.
    // (An auto move has no button at all.)
    if ((!btn && !auto) || !clipsReady || animating || solved || !movesRemain()) return;
    if (superHidden && !auto) return; // nothing visible to move — peek or guess first
    if (autoCompleting && !auto) return;
    var amount;
    if (strategicMode || powerAmount) {
      var cur = solution.states[stepIndex];
      if (powerAmount) {
        amount = powerAmount;
      } else if (auto) {
        var top = AM.topMove({ left: cur.left, right: cur.right, sourceSide: solution.sourceSide }, { maxChoices: 4 });
        if (!top) return;
        amount = top.k;
      } else {
        amount = btn && btn.dataset.choiceK ? Number(btn.dataset.choiceK) : NaN;
        if (!amount || amount < 1 || amount > cur[solution.sourceSide]) return;
      }
      // Write the chosen move into the current slot and recompute the
      // next state BEFORE the flight: plan() and layoutPools() read
      // the rewritten next state. Source shrinks, dest grows by k.
      solution.moves[stepIndex] = amount;
      var next = { left: cur.left, right: cur.right, moved: amount };
      next[solution.sourceSide] = cur[solution.sourceSide] - amount;
      next[solution.destSide] = cur[solution.destSide] + amount;
      solution.states[stepIndex + 1] = next;
    } else {
      amount = solution.moves[stepIndex];
    }
    cancelSpokenLine(); // a wrong-guess line must not talk over the count
    if (unlockRefused) resetUnlock(); // a fresh tap retries the unlock
    unlockAudio(); // start the gesture unlock now; narration awaits it
    warmClips();
    clearRmHold(); // a new tap ends the previous reduced-motion static highlight
    var moveToken = ++flightToken;
    if (btn) btn.setAttribute('data-flight-target','');
    clearCounting(); // retained count labels end at this next action
    if (window.QuantityAnnotations) QuantityAnnotations.clear(document);
    setPhase('moving');
    // One timeline per variant (DECISION.md): the reduced-motion
    // variant is a distinct no-motion timeline, selected here at
    // construction — not a speed-up.
    var variant = phaseVariant(auto);
    var rm = variant === PHASES.reduced;
    var srcSide = solution.sourceSide, dstSide = solution.destSide;
    var srcGrid = srcSide === 'left' ? leftGrid : rightGrid;
    var dstGrid = dstSide === 'left' ? leftGrid : rightGrid;
    var dstSideEl = dstSide === 'left' ? leftSide : rightSide;
    var moving = window.AdditionLayout.movingIds(solution, stepIndex);
    var prevState = solution.states[stepIndex];
    var nextState = solution.states[stepIndex + 1];
    // Regroup, pre-computed pre-flight from the already-written next
    // state — not the post-landing digit check. A ones-group move whose
    // destination lands exactly on a multiple of 10 composes a ten at
    // the forming location, so the flight, the ring and the preview all
    // need to know before anything moves. This is the bridging
    // definition (origin/main): any ones-group move (1, 4, …) landing
    // on a multiple of 10 — not just a move of 1 — e.g. 36 -> 40.
    // A whole-ten move never counts: it moves an intact ten, it does
    // not form one. Equivalent to the old post-landing check, with
    // nextState in place of the post-increment state.
    var regroup = amount % 10 !== 0 && nextState[dstSide] % 10 === 0 && nextState[dstSide] > 0;
    // Transfer echo: the frame fades once the child makes the
    // bridging move themselves (crossing the ten, not just any move).
    if (powerFollowUp && powerTen && !powerAmount) {
      powerTen.noteMove(amount < 10 && prevState[dstSide] % 10 > 0 &&
        prevState[dstSide] % 10 + amount >= 10);
    }
    // Hierarchical boundary landings, same definitions as the counting caption
    // (which captions them): a ones move landing on a five completes
    // a half-ten; a tens move landing the tens component on a
    // multiple of 5 completes five tens; a tens move landing the tens
    // component on a multiple of 10 completes ten tens into a hundred
    // (the value need not be a multiple of 100 itself — 84 -> 104).
    var halfTen = amount % 10 !== 0 && nextState[dstSide] % 5 === 0 && nextState[dstSide] % 10 !== 0;
    var fifty = amount % 10 === 0 && amount % 100 !== 0 &&
      Math.floor(nextState[dstSide] / 10) % 5 === 0 && Math.floor(nextState[dstSide] / 10) % 10 !== 0 && nextState[dstSide] > 0;
    var hundred = amount % 10 === 0 && amount % 100 !== 0 && Math.floor(nextState[dstSide] / 10) % 10 === 0 && nextState[dstSide] > 0;
    // The composition this move performs (one shared definition for
    // five, ten, fifty and hundred): the genuine boundary event, or
    // the legacy flags when Grouping did not load. isComposition is
    // the single gate for the whole Approach-Pause-Fuse
    // choreography — the staging flight, the withheld preview, the
    // held final counter step, the pause, and the fuse — replacing
    // the old regroup||hundred gate, which left five and fifty with
    // arrival emphasis only and no dedicated fusion.
    var compSizes = compositionSizes(prevState[dstSide], nextState[dstSide], amount,
      { regroup: regroup, hundred: hundred, fifty: fifty, halfTen: halfTen });
    var isComposition = compSizes.length > 0;
    // Synchronized counting plan: the one shared mathematical
    // sequence movement, digits, labels and voices all follow.
    // Power moves keep their secrecy (no counting disclosure) and
    // super-hidden moves have nothing visible to count.
    var counting = !powerAmount && !superHidden &&
      window.CountingPlan && window.CountingPresentation;
    var countPlan = counting ? window.CountingPlan.plan({
      operation: 'addition', left: prevState.left, right: prevState.right,
      amount: amount, destSide: dstSide
    }) : null;
    var countToken = ++countingToken;
    var glow = glowClassFor(amount);
    var ring = null;
    var roll = null;
    var rmHold = null;
    var annotation = null;
    var retainAnnotation = false;
    var quantities = window.QuantityAnnotations;
    // Anticipation: both starting quantities, the exact moving
    // objects and each side's direction are emphasized while the
    // starting counts are spoken; then denomination units move in
    // a staggered counting sequence.
    try {
      var nextPlan = window.AdditionLayout.plan(solution, stepIndex + 1);
      if (!rm && !superHidden && !powerAmount && quantities && window.QuestGrouping) {
        var event = QuestGrouping.additionBond(solution, stepIndex);
        if (event) annotation = quantities.move(event, dstGrid, nextPlan[dstSide], srcGrid);
      }
      // Reserve the annotation lane before clearing the footer and
      // capturing flight geometry. The lane stays through both bonds.
      if (!annotation || !annotation.clearOfFooter()) ensureCaptionClear();
      var dstGeometry = geometryFor(dstGrid, false, nextState[dstSide], dstSide);
      var dstOrigin = dstGrid.getBoundingClientRect();
      var movingSet = new Set(moving);
      var movingSlots = nextPlan[dstSide].filter(function (p) { return movingSet.has(p.id); });
      var targetRect = QuestGeometry.inViewport(dstGeometry.bounds(
        displaySlots(dstSide, nextState[dstSide], nextPlan.rows, movingSlots)), dstOrigin);
      // Stage approaching objects in distinct slots before the fuse. If
      // a mixed move regroups, stage the completing ones on the ones row
      // and land its whole tens directly in their planned slots.
      // A full ten can use its original staging position in the
      // empty ones row. The new clearance is for horizontal bonds.
      var stagingGeometry = isComposition && amount % 10 === 0
        ? geometryFor(dstGrid, true, nextState[dstSide], dstSide) : dstGeometry;
      var staging = isComposition && stagingRectFor({
        gridLeft: dstOrigin.left, gridTop: dstOrigin.top, geometry: stagingGeometry,
        rows: nextPlan.rows, prevDst: prevState[dstSide], amount: amount, sizes: compSizes,
        movingSlots: movingSlots,
        occupied: nextPlan[dstSide].filter(function (p) { return !movingSet.has(p.id); })
          .map(function (p) { return p.x + ',' + p.y; })
      });
      var flightSlots = staging ? staging.slots : movingSlots;
      var flightGeometry = staging ? stagingGeometry : dstGeometry;
      if (regroup && !staging) {
        var loose = moving.slice(amount - amount % 10);
        flightSlots = movingSlots.map(function (p) {
          var i = loose.indexOf(p.id);
          return i < 0 ? p : { id: p.id, x: prevState[dstSide] % 10 + i, y: nextPlan.rows - 1 };
        });
      }
      /* Project logical flight slots to stacked display rows
       * (compact + bottom-mirrored) before any rect is read. */
      flightSlots = displaySlots(dstSide, nextState[dstSide],
        nextPlan.rows, flightSlots);
      if (staging) {
        /* Staging is derived in logical rows, but the stacked
         * display projection can collapse it onto occupied rows
         * (47+10: the staged ten projects onto the ones row;
         * 80+20: both staged tens clamp onto one row, covering
         * each other). A staging arrangement that collides in
         * display space is no staging: fly to the final slots,
         * near where the group will fuse, covering nothing. */
        var occupiedDisplay = {};
        displaySlots(dstSide, nextState[dstSide], nextPlan.rows,
          nextPlan[dstSide].filter(function (pos) {
            return !movingSet.has(pos.id);
          })).forEach(function (pos) {
            occupiedDisplay[pos.x + ',' + pos.y] = true;
          });
        var stagedSeen = {};
        var collides = flightSlots.some(function (pos) {
          var key = pos.x + ',' + pos.y;
          if (occupiedDisplay[key] || stagedSeen[key]) return true;
          stagedSeen[key] = true;
          return false;
        });
        if (collides) {
          flightSlots = displaySlots(dstSide, nextState[dstSide],
            nextPlan.rows, movingSlots);
          flightGeometry = dstGeometry;
        }
      }
      /* A composition's staging row may be one the compact pre-move
       * grid has not grown yet (tens completing a fifty/hundred):
       * grow the destination floor now so staging lands inside the
       * grid element, not over the counting lane below it. The
       * settle layout sets the final height either way. */
      if (isComposition) {
        var needH = dstGeometry.rows(0,
          displayRowCount(nextState[dstSide])).height;
        if (needH > (parseFloat(dstGrid.style.height) || 0)) {
          dstGrid.style.height = needH + 'px';
        }
      }
      var flightRect = QuestGeometry.inViewport(
        flightGeometry.bounds(flightSlots), dstOrigin);
      var annotationLayer = annotation && annotation.begin();
      if (annotationLayer) annotation.follow(true);
      var srcById = new Map($all('.obj', srcGrid).map(function (n) { return [Number(n.dataset.id), n]; }));
      moving.forEach(function (id) { var n = srcById.get(id); if (n) n.classList.add('speaking'); });
      // The trigger lights up too — the tapped button.
      if (btn) btn.classList.add('speaking');
      // Per-beat wrappers: every denomination unit is lifted into
      // its own wrapper at anticipation (highlighted in place), then
      // flies on its counting beat. Power moves keep the single
      // whole-group flight with no counting disclosure.
      var beatIds = countPlan ? window.CountingPlan.partitionIds(countPlan, moving)
        : [moving];
      var slotById = new Map(flightSlots.map(function (p) { return [p.id, p]; }));
      var srcRectById = new Map(moving.map(function (id) {
        var n = srcById.get(id);
        return [id, n ? n.getBoundingClientRect() : null];
      }));
      function rectOfIds(ids) {
        var rects = ids.map(function (id) { return srcRectById.get(id); }).filter(Boolean);
        if (!rects.length) return null;
        return {
          left: Math.min.apply(null, rects.map(function (r) { return r.left; })),
          right: Math.max.apply(null, rects.map(function (r) { return r.right; })),
          top: Math.min.apply(null, rects.map(function (r) { return r.top; })),
          bottom: Math.max.apply(null, rects.map(function (r) { return r.bottom; }))
        };
      }
      function destRectOfIds(ids, origin) {
        var slots = ids.map(function (id) { return slotById.get(id); }).filter(Boolean);
        return slots.length
          ? QuestGeometry.inViewport(flightGeometry.bounds(slots),
              origin || dstOrigin) : null;
      }
      var wraps = rm ? [] : beatIds.map(function (ids) {
        return liftObjects(srcGrid, ids.length, ids);
      });
      var wrap = wraps[0] || null;
      /* A composition normally withholds the preview so the group
       * does not appear formed before the fuse. But when the move
       * grows the BOTTOM garage's row count, the new row opens at
       * the seam edge — exactly where its survivors still sit
       * (50 + 5: five ten rows, no ones row yet, and the staged
       * five lands on the seam row). Withholding the preview then
       * lands the arrivals on top of the top ten row, with the
       * grown space empty below the tens instead. Preview anyway
       * in that case: the survivors slide down and open the row,
       * and the group still only forms at the fuse. The top
       * garage needs no such exception — its growth appends a
       * fresh row at the seam edge below its survivors.
       * The preview runs BEFORE the destination ring is placed:
       * it shrinks the top garage, pulling the bottom garage up
       * inside the board, and the ring is a board-level outline
       * in board coordinates — placed first, it stayed where the
       * destination rows used to be and outlined the survivor
       * tens instead (23 + 39 by 20). Refresh the destination
       * geometry after the preview so the ring, the flight
       * fallback rect and the burst centre all read the shifted
       * grid. */
      var opensSeamRow = isComposition && dstSide === 'right' &&
        displayRowCount(nextState[dstSide]) > displayRowCount(prevState[dstSide]);
      if (!isComposition || opensSeamRow) {
        layoutPools(!rm, stepIndex + 1);
        dstOrigin = dstGrid.getBoundingClientRect();
        targetRect = QuestGeometry.inViewport(dstGeometry.bounds(
          displaySlots(dstSide, nextState[dstSide], nextPlan.rows, movingSlots)), dstOrigin);
        flightRect = QuestGeometry.inViewport(
          flightGeometry.bounds(flightSlots), dstOrigin);
      }
      if (!rm) {
        var ringClass = ringClassFor(compSizes);
        ring = powerAmount ? null : showDestRing(regroup ? onesRowRect(dstGrid) : targetRect, ringClass, glow);
        if (btn && amount !== 1 && !powerAmount) {
          var wr0 = wrap ? wrap.getBoundingClientRect() : { left: 0, top: 0, width: 0, height: 0 };
          showSignal(btn, btn.getBoundingClientRect(), wr0, glow, variant);
        }
      }
      var status = $('#progress-status');
      if (status && !powerAmount) status.textContent = auto ? 'Finishing the rest — watch!' : 'Count with them…';
      var slotAnims = [];
      var flights = [];
      function startBeatFlight(beatIndex) {
        var ids = beatIds[beatIndex];
        var beatWrap = wraps[beatIndex];
        if (rm || !beatWrap) return;
        var wr = beatWrap.getBoundingClientRect();
        /* Fresh destination origin at flight time: the slow
         * counting sequence scrolls the tall stacked garages
         * between anticipation and each beat, and a stale origin
         * lands tens over the counting trail below the garage. */
        var freshOrigin = dstGrid.getBoundingClientRect();
        var beatDestRect = destRectOfIds(ids, freshOrigin) || flightRect;
        var startPt = [wr.left + wr.width / 2, wr.top + wr.height / 2];
        var destPt = [beatDestRect.left + beatDestRect.width / 2,
          beatDestRect.top + beatDestRect.height / 2];
        // Counting beats fly compactly on their beat; Power and
        // super-hidden moves keep the established phase table.
        var beatVariant = !countPlan ? variant : auto
          ? { signal: 0, telegraph: 0, direct: 300, directTen: 300, directHundred: 340 }
          : { signal: 0, telegraph: 0, direct: 440, directTen: 520, directHundred: 700 };
        var flight = flyDirect(beatWrap, startPt, destPt, ids.length, beatVariant);
        flights.push(flight);
        if (flight.anim) {
          var landingLeft = destPt[0] - wr.width / 2, landingTop = destPt[1] - wr.height / 2;
          var timing = { duration: flight.duration, delay: flight.delay || 0, easing: 'ease-in-out', fill: 'forwards' };
          Array.prototype.forEach.call(beatWrap.children, function (node) {
            var slotPos = slotById.get(Number(node.dataset.id));
            if (!slotPos) return;
            var slot = flightGeometry.slot(slotPos.x, slotPos.y);
            var anim = QuestGeometry.aimObject(node, freshOrigin.left + slot.left - landingLeft,
              freshOrigin.top + slot.top - landingTop, timing);
            if (anim) slotAnims.push(anim);
          });
        }
        whooshSound();
        if (ids.length >= 10) trailSparkles([beatWrap]);
      }
      if (countPlan) {
        countingView = ensureCountingView();
        countingView.setDirections(countPlan, leftNum, rightNum);
        ensureCaptionClear();
        var currentBeat = 0;
        var beatsDone = {};
        var speechEvents = window.CountingPlan.speech(countPlan, auto ? null : lastCounting);
        var beatObjects = beatIds.map(function (ids) {
          return ids.map(function (id) { return srcById.get(id); }).filter(Boolean);
        });
        var countingMode = (auto || silentAuto) ? 'auto'
          : rm ? (soundOn ? 'reduced' : 'muted')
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
          speechEvents: speechEvents,
          isCancelled: function () { return countToken !== countingToken; },
          speak: function (side, count, denomination, voiceOpts) {
            var beat = countPlan.beats[Math.min(currentBeat, countPlan.beats.length - 1)];
            return speakCountWord(side, count, denomination,
              beatObjects[beat.index], beat.celebrateZero[side], voiceOpts);
          },
          onInitial: function (segment) {
            var firstBeat = segment.beats[0];
            currentBeat = firstBeat.index;
            setCaption(countingCaptionLines(countPlan, amount, nextState[dstSide],
              firstBeat.index - 1, firstBeat.segmentIndex));
            countingView.revealInitial(segment, countPlan);
            // Starting quantities emphasized in both panels.
            [leftNum, rightNum].forEach(function (num) {
              num.classList.add('speaking');
            });
          },
          onPairing: function () {
            /* Pairing hold: selected objects and destination ring
             * stay emphasized while the transfer is contemplated. */
            moving.forEach(function (id) {
              var n = srcById.get(id);
              if (n) n.classList.add('speaking');
            });
          },
          onBeat: function (beat) {
            currentBeat = beat.index;
            beatsDone[beat.index] = true;
            setCaption(countingCaptionLines(countPlan, amount, nextState[dstSide], beat.index));
            startBeatFlight(beat.index);
            /* Both whole quantities change together on the beat,
             * including a composition beat: ten ones are established
             * as the whole quantity first, then the objects fuse. */
            applyRoll(srcSide, beat.after[srcSide]);
            applyRoll(dstSide, beat.after[dstSide]);
            (srcSide === 'left' ? leftCap : rightCap).innerHTML =
              captionHtml(beat.after[srcSide]);
            (dstSide === 'left' ? leftCap : rightCap).innerHTML =
              captionHtml(beat.after[dstSide]);
            countingView.revealBeat(beat);
            beatObjects[beat.index].forEach(function (n) {
              n.classList.add('speaking');
            });
          }
        });
        if (!countingCompleted) {
          // Cancelled (pagehide/navigation): finish the move
          // deliberately — reveal and fly every remaining beat so
          // state, labels and objects stay consistent.
          countPlan.beats.forEach(function (beat) {
            if (beatsDone[beat.index]) return;
            beatsDone[beat.index] = true;
            startBeatFlight(beat.index);
            applyRoll(srcSide, beat.after[srcSide]);
            applyRoll(dstSide, beat.after[dstSide]);
            countingView.revealBeat(beat);
          });
          setCaption(countingCaptionLines(countPlan, amount, nextState[dstSide]));
        }
        lastCounting = (auto || !countingCompleted || !soundOn ||
          document.hidden || audioDegraded) ? null : countPlan.continuation;
      } else {
        // Power: one whole-group flight, digits rolling as before,
        // no counting labels or voices.
        lastCounting = null;
        startBeatFlight(0);
        if (!rm) {
          roll = startRoll({
            srcSide: srcSide, srcFrom: prevState[srcSide], srcTo: nextState[srcSide],
            dstSide: dstSide, dstFrom: prevState[dstSide], dstTo: nextState[dstSide],
            anim: flights[0] && flights[0].anim, delay: 0,
            duration: flights[0] ? flights[0].duration : 0,
            holdFinal: isComposition
          });
        } else {
          await sleep(variant.telegraph);
        }
      }
      await Promise.all(flights.map(function (f) { return f.finished; }));
      slotAnims.forEach(function (anim) { if (anim.finish) anim.finish(); });
      if (roll) roll.stop();
      var dstRect = dstGrid.getBoundingClientRect();
      var cellW = dstGeometry.objectWidth, objectH = dstGeometry.objectHeight;
      var arrived = rm
        ? moving.map(function (id) { return srcById.get(id); }).filter(Boolean)
        : wraps.reduce(function (all, w) {
            return all.concat(w ? Array.prototype.slice.call(w.childNodes) : []);
          }, []);
      var landed = arrived.map(function (n) {
        var r = (!rm && n.isConnected) ? n.getBoundingClientRect() : null;
        return { node: n, x: r ? r.left - dstRect.left : 0, y: r ? r.top - dstRect.top : 0, ok: !!r };
      });
      slotAnims.forEach(function (anim) { if (anim.cancel) anim.cancel(); });
      landed.forEach(function (item) {
        var n = item.node;
        n.style.position = ''; n.style.left = ''; n.style.top = '';
        n.style.width = cellW + 'px'; n.style.height = objectH + 'px';
        if (n.classList.contains('emoji')) n.style.fontSize = Math.max(10, Math.round(Math.min(cellW, objectH) * 0.9)) + 'px';
        var svg = n.querySelector('svg');
        if (svg) { svg.style.width = ''; svg.style.height = ''; }
        dstGrid.appendChild(n);
        if (item.ok) n.style.transform = 'translate(' + item.x + 'px,' + item.y + 'px)';
        else n.style.transform = '';
      });
      wraps.forEach(function (w) { if (w) w.remove(); });
      stepIndex++;
      var st = solution.states[stepIndex];
      commitSolvedExercise(st);
      // regroup was pre-computed pre-flight (bridging definition) —
      // no post-landing recomputation here.
      // The reduced-motion static highlight is the moved objects plus
      // the destination number, held until the next tap (applied in
      // the finally, after the narration's clearEmphasis).
      rmHold = { nodes: arrived, num: dstSide === 'left' ? leftNum : rightNum };
      var cx = targetRect.left + targetRect.width / 2;
      var cy = targetRect.top + targetRect.height / 2;
      if (isComposition) {
        // Composition beat — Approach-Pause-Fuse: the constituents
        // have arrived at their staging arrangement (or, with no
        // distinct staging, at their final slots); hold the pause,
        // then the digits tick together with the fusion and the
        // constituents consolidate into the group in one coordinated
        // FLIP. A five fuses by its gap closing, a ten by the whole
        // ten rising into its row, a fifty or a hundred by the tens
        // block rising into place. No second motion pass on the
        // fused objects after this FLIP. (A zero hold — the
        // reduced-motion variant — skips the sleep entirely, so the
        // swap stays synchronous.)
        if (annotationLayer) {
          annotationLayer.dataset.staging = '';
          if (ring) ring.hidden = true;
        }
        var pause = annotationLayer ? Math.max(variant.regroupHold, quantities.previewMs(auto)) : variant.regroupHold;
        if (pause > 0) await sleep(pause);
        if (annotationLayer) {
          delete annotationLayer.dataset.staging;
          // The new ten is the last occupied destination row. Reserve
          // room for its bond as it settles, then keep that row stable
          // for the rest of the problem.
          if (regroup && annotationLayer.dataset.axis === 'horizontal') regroupLabelRows.add(st[dstSide] / 10 - 1);
        }
        renderSide('left', st.left, true); renderSide('right', st.right, true);
        if (compSizes.indexOf(100) !== -1) emphasizeHundredsDigit(dstSide);
        else if (compSizes.indexOf(10) !== -1 || compSizes.indexOf(50) !== -1) emphasizeTensDigit(dstSide);
        await layoutPools(!rm, undefined, variant.settle);
        if (!rm) {
          // §8: one focal effect per composition — the boundary
          // forming. The double burst, page shake and boom that
          // used to fire here each announced the same completion
          // independently, so they are gone at this beat (see
          // NOTES.md, "B — visual-noise audit"); the arrival now
          // ticks once, quietly, like any other move. The digit
          // emphasis above stays: it narrates which place changed,
          // a different channel from the boundary. A five takes
          // emphasis only (form=false): its ones rowband already
          // stands, and no new permanent boundary is drawn for a
          // landmark — the choreography carries the five.
          formBoundaries(focalBandsFor(dstGrid, compSizes),
            compSizes.length === 1 && compSizes[0] === 5 ? false : undefined,
            E.isSolved(st, solution) ? 1600 : 450);
          popSound();
        }
      } else {
        if (!rm) {
          if (amount >= 100) {
            // A hundred has just moved: a double burst, a boom, and a
            // little shake of the whole page — the biggest arrival in
            // the game, celebrated.
            burstAt(dstSideEl, cx, cy, ['celebrations/burst', 'celebrations/sparkles', 'celebrations/star', 'celebrations/burst']);
            setTimeout(function () { burstAt(dstSideEl, cx, cy, ['celebrations/burst', 'celebrations/sparkles', 'celebrations/star']); }, 130);
            var page2 = document.querySelector('.page');
            if (page2) { page2.classList.add('shake'); setTimeout(function () { page2.classList.remove('shake'); }, 350); }
            boomSound();
          } else if (amount >= 10) {
            burstAt(dstSideEl, cx, cy, ['celebrations/sparkles', 'celebrations/star', 'celebrations/heart']);
            popSound();
          } else {
            burstAt(dstSideEl, cx, cy, ['celebrations/sparkles', 'celebrations/heart']);
            popSound();
          }
        }
        renderSide('left', st.left, true); renderSide('right', st.right, true);
        // Settle everything into its final slots: the arrivals animate
        // the last short step from where the flight left them, and any
        // survivors the preview did not already move reflow now.
        // (Fifty and five landings no longer settle here: they are
        // compositions now, and fuse through the branch above — with
        // the pause, the held final counter step and the boundary
        // mark, and no arrival burst announcing the group before it
        // forms.)
        await layoutPools(!rm, undefined, variant.settle);
      }
      if (ring) { ring.remove(); ring = null; }
      if (annotation && !await annotation.finish(sleep, auto, false)) annotation = null;
      renderMoved();
      // The history records the exact sequence played, in order —
      // child, auto and demo moves alike, never a canonical path.
      historyLines.push({ left: st.left, right: st.right, moveK: amount, origin: auto ? 'auto' : 'child', predicted: false, revealed: false });
      renderHistory({ flash: true });
      if (strategicMode && !E.isSolved(st, solution)) refreshChoices();
      else if (!strategicMode && !E.isSolved(st, solution)) buildChoices(); // guided: the single button shows the NEXT engine move
      if (E.isSolved(st, solution)) {
        solved = true;
        setPhase('celebrating');
        /* Power of Ten: ordinary celebration waits for the
         * choreography's finished hook; counting narration would
         * answer the pending question, so it never runs here. */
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
    } finally {
      if (countingView) {
        countingView.finish();
        countingView.clearDirections(leftNum, rightNum);
      }
      if (!countPlan && solution && solution.states[stepIndex]) {
        /* Power/super move: re-establish the trail endpoint without
         * disclosing a counted interval. */
        syncCounting(solution.states[stepIndex].left,
          solution.states[stepIndex].right);
      }
      if (annotation && !retainAnnotation) annotation.remove();
      if (roll) roll.stop();
      if (ring) { ring.remove(); ring = null; }
      if (btn) btn.removeAttribute('data-flight-target');
      clearEmphasis();
      if (rm && rmHold) applyRmHold(rmHold);
      setPhase(solved ? 'complete' : 'ready');
      // Belt and braces after settle: the counting lines or the
      // celebration banner may have grown or pushed the caption since
      // the move-start check.
      ensureCaptionClear();
    }
  }

  /* ---------- celebration ---------- */
  function commitSolvedExercise(st) {
    if (!powerTen || !exercise || committedWin || !E.isSolved(st, solution)) return;
    committedWin = powerTen.commitExercise(exercise.id, {
      operation: exercise.operation, a: solution.a, b: solution.b, answer: st[solution.destSide], remaining: st[solution.sourceSide],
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
    var destNum = solution.destSide === 'left' ? leftNum : rightNum;
    var destSideEl = solution.destSide === 'left' ? leftSide : rightSide;
    destSideEl.classList.add('done');
    var answer = solution.answer;
    var phrase = E.describeCount(answer, false);
    var captionLines = [
      { cls: (solution.destSide === 'left' ? 'left-voice' : 'right-voice') + ' dest-voice', tag: 'Answer', text: 'The answer is ' + phrase + '!', spokenOnly: true }
    ];
    /* A multiple-of-ten answer names its zero ones explicitly, so the
     * ones place reads as zero, not missing — the same words as the
     * regrouping landing. Never for 0 itself: 0 is just "zero". */
    if (answer !== 0 && answer % 10 === 0) captionLines.push({ cls: 'note', text: E.tensAndZeroOnes(answer) + '.' });
    setCaption(captionLines);
    cheerEl.innerHTML = iconHtml('celebrations/party', 'lt-inline') +
      solution.a + ' + ' + solution.b + ' = ' + answer + ' — you did it!' +
      (prediction ? ' ' + cheerSuffixFor(prediction) : '') +
      (prediction && prediction.super
        ? ' You solved it in your head and opened the treasure chest! ' +
          iconHtml('celebrations/glowing-star') +
          iconHtml('celebrations/money-bag') : '') +
      ' ' + iconHtml('celebrations/party', 'lt-after');
    cheerEl.hidden = false;

    // The surviving number flies from its panel into the "?" spot.
    // (Power of Ten already flew its own answer; skip the duplicate.)
    if (!powerQuiet) {
    await ensureFocalVisible([eqQ, destNum]);
    var from = destNum.getBoundingClientRect();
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
      // A predicted answer earns MORE stars than a normal finish —
      // disproportionately more the earlier the guess was. The normal
      // celebration is never reduced: 26 stars is the floor.
      /* Ordinary wins get the musical stage performance instead
       * of a particle burst; prediction/Super keep their scaled
       * stars as the meaningful distinction. */
      if (prediction) starBurst(26 + P.extraStars(prediction.proportion) + (prediction.super ? 26 : 0),
        prediction.super ? TREASURE_CHARS : undefined);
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
    // face: big cheer plus a big pulsing New Mystery button.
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
      math: { a: solution.a, b: solution.b, op: "+", answer: answer },
      achievement: win ? win.achievement : null,
      personality: powerQuiet ? 'triumphant' : undefined });
    // The banner just pushed the content down — the answer caption may
    // have slid behind the footer on a tall problem. (The zero-move
    // solve reaches here without any onChoice, so this is its only
    // clearance check.)
    ensureCaptionClear();
  }

  function starBurst(count, chars) {
    var host = el('div', 'stars');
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
    if (keypadEquation) keypadEquation.textContent = solution.a + ' + ' + solution.b + ' = ?';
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
   * remaining, which is undefined on a branching path. In strategic
   * mode the cheer names VALUE remaining instead — same shape and
   * warmth, no move count. Thresholds 0.75/0.40 are kept: they still
   * separate early/mid/late (35+45: step 0 is 35/35 = 1.0
   * spectacular; after taking 30 it is 5/35 ≈ 0.14 just in time). */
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
      setTimeout(function () { starBurst(14); }, 250);
      bigCheerSound(proportion);
    }
    setCaption([
      { cls: 'note', text: 'You guessed it! Now watch the rest move over to check!' },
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
      // Value remaining, not moves remaining: the number of moves
      // left is unknowable on a branching path, but
      // S_current / S_original is well-defined at every state.
      var sCurrent = solution.states[stepIndex][solution.sourceSide];
      proportion = originalS > 0 ? sCurrent / originalS : 1;
      remaining = sCurrent;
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
   * counting — but with straight, quick flights instead of button
   * loops. The final move ends in the ordinary celebration, scaled
   * by the remembered prediction. A short beat first, so the guess
   * celebration is actually seen before the moving starts.
   * In strategic mode each auto move plays TOP (selectMoves → topMove
   * each step) through the same auto flags — demo is repeat-TOP. */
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
   * choice buttons stay disabled. A locked treasure chest sits in the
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
    newRandomProblem();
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
  var PAGE_OPERATION = 'addition';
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
    openContinuation(win.a + ' + ' + win.b + ' = ' + answer + ' — you did it!');
    var ready = fallback ? Promise.resolve() : powerTen.presentWin(win, eqQ);
    presentRequired({ id: win.id, kind: win.kind, theme: theme, ready: ready,
      fallback: fallback, priority: !!(win.completion || win.discovery), achievement: win.achievement,
      math: { a: win.a, b: win.b, op: "+", answer: answer } });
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
    renderSide('left', st.left, false);
    renderSide('right', st.right, false);
    layoutPools(false);
    renderTotal();
    renderMoved();
    refreshChoices();
    setCaption([{ cls: 'note', text: 'There they are! Tap the button to move — or tap ? to guess!' }]);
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
    /* Load caption is ONE line (Phase 5): the second sentence repeated
     * the conservation message the "Total stays the same" badge already
     * shows one glance up — and the two sentences together made the bar
     * 100px tall, pushing it 32px below the fold at 390x844. The short
     * "tap ? to guess" tail is the only invite the prediction needs. */
    if (strategicMode) {
      // No single first move to name: the glowing buttons are the choice.
      setCaption([
        { cls: 'note', text: 'Tap a glowing button to move' + (profile.mentalAnswer ? ' — or tap ? to guess!' : '!') }
      ]);
      return;
    }
    if (solution.a === solution.b) {
      setCaption([
        { cls: 'note', text: 'Same size! Tap the button to move — tens first, then ones.' + guessTail() }
      ]);
    } else {
      setCaption([
        { cls: 'note', text: 'Tap the button to send ' + E.describeMove(solution.moves[0]) + ' from the smaller side to the bigger side!' + guessTail() }
      ]);
    }
  }

  function newProblem(a, b, opts) {
    if (animating) return false;
    opts = opts || {};
    var requestedMode = opts.mode || chosenMode;
    if (b === 0 || a === 0) requestedMode = 'normal';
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
    powerFollowUp = !!(opts && opts.powerFollowUp);
    powerChallenge = !!(opts && opts.powerChallenge);
    if (powerFollowUp && powerTen) powerTen.beginTransfer();
    clearCounting(); lastCounting = null;
    if (window.QuantityAnnotations) QuantityAnnotations.clear(document);
    // A new problem is a clean slate for Super Mystery too.
    superMode = false;
    superHidden = false;
    superWrong = 0;
    clearRmHold(); // a new problem drops the reduced-motion static highlight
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
    regroupLabelRows.clear();
    if (window.QuantityAnnotations && QuantityAnnotations.reserveBoard) {
      QuantityAnnotations.reserveBoard(solution.destSide === 'left' ? leftGrid : rightGrid, solution.total);
    }
    stepIndex = 0;
    animating = false;
    solved = false;
    // Strategic mode is decided once per problem and never flips
    // mid-problem. There is no difficulty gate and no close-number
    // gate in addition.
    strategicMode = STRATEGIC_ENABLED && profile.strategic && !!AM && solution.moves.length > 0 &&
      AM.isStrategicEligible(a, b);
    originalS = solution.small;
    historyLines = [{ left: a, right: b, moveK: 0, origin: 'start', predicted: false, revealed: false }];
    clearHistoryRevealTimers();
    renderHistory();
    leftSide.classList.remove('done');
    rightSide.classList.remove('done');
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
    renderWho();
    renderTotal();
    renderMoved();
    updatePredictionControl();
    setPhase('ready');
    refreshChoices();
    updateChoiceState();
    if (opts.display) {
      stepIndex = solution.states.length - 1;
      var st = solution.states[stepIndex];
      solved = true;
      renderSide('left', st.left, false);
      renderSide('right', st.right, false);
      layoutPools(false);
      resetCounting(st.left, st.right);
       (solution.destSide === 'left' ? leftSide : rightSide).classList.add('done');
      renderEquation();
      renderMoved();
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
    setIntroCaption();
    if (opts.powerChallenge && powerTen) {
      powerTen.start(PowerOfTen.plan('addition', a, b));
      setCaption([]);
      updateChoiceState();
    } else if (chosenMode === 'super' && !(authorized && authorized.assisted)) {
      applySuperToCurrentProblem();
    }
    return true;
  }

  /* Need first, identity throughout: stage 0 shows the empty
   * spaces in the destination ones row with the whole operand
   * outlined as one group (not pre-split); after the bridging
   * cars land, they keep the gold reach outline inside the
   * completed ten while the remainder stays put, purple, in the
   * source. Stage 2 marks both parts where they ended up. */
  function powerOfTenCues(spec, stage) {
    var destination = solution.destSide === 'left' ? leftGrid : rightGrid;
    var source = solution.sourceSide === 'left' ? leftGrid : rightGrid;
    if (stage === 0) {
      var y = displayOnesRow(solution.destSide, spec.base);
      powerTen.slots(destination,
        geometryFor(destination, false, spec.base, solution.destSide),
        y, spec.base % 10, 10);
      powerTen.mark($all('.obj', source), 'operand');
    } else {
      powerTen.mark($all('.rowband.ten', destination), 'ten');
      var landed = $all('.obj', destination);
      if (stage === 1) {
        powerTen.mark(landed.slice(-spec.distance), 'reach');
        powerTen.mark($all('.obj', source), 'remainder');
      } else {
        powerTen.mark(landed.slice(-spec.operand, -spec.remainder), 'reach');
        powerTen.mark(landed.slice(-spec.remainder), 'remainder');
      }
    }
  }

  function newRandomProblem() {
    refreshProfile();
    if (!guidedEnabled()) return forwardToLandingOrGames();
    if (!profile.mentalAnswer && !(exercise && exercise.mode === 'super' && !solved)) chosenMode = 'normal';
    if (powerTen && powerTen.planOrdinary) {
      return startPlannedOrdinary(
        powerTen.planOrdinary(chosenMode === 'super' ? 'super' : 'normal'));
    }
    var config = parentConfig();
    var p = window.PowerOfTen
      ? PowerOfTen.ordinaryProblem('addition', config.range, { gentle: profileName === 'aliya' })
      : E.randomProblem(config.range, undefined, profileName === 'aliya' ? 'no-regroup' : undefined);
    return p && newProblem(p.a, p.b);
  }

  /* ---------- theme / sound ---------- */
  function setTheme(t) {
    if (animating) return;
    clearCounting(); lastCounting = null;
    if (window.QuantityAnnotations) QuantityAnnotations.clear(document);
    theme = THEMES[t] ? t : 'cars';
    document.body.dataset.theme = theme;
    if (celebration) celebration.themeChanged(theme);
    $('.world-line').textContent = THEMES[theme].label + ' · Addition Quest';
    buildChoices();
    renderWho();
    if (solution) {
      var st = solution.states[stepIndex];
      renderSide('left', st.left, false);
      renderSide('right', st.right, false);
      layoutPools(false);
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
    celebrateBanner = $('#celebrate-banner');
    cheerEl = $('#cheer');
    pageEl = $('.page');
    choiceRowEl = $('#choice-row');

    historyEl = $('#history');
    historyListEl = $('#history-list');
    historyToggleEl = $('#history-toggle');
    movedTally = $('#moved-tally');
    totalBadge = $('#total-badge');
    leftSize = $('#left-size'); rightSize = $('#right-size');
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
      powerTen = PowerOfTen.create(choiceRowEl, 'addition', {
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
          return { things: T.things, color: solution.sourceSide === 'left' ? T.leftColor : T.rightColor };
        },
        finished: function () { return celebrate({ power: true }); },
        audioContext: function () { return ensureAudioCtx(); },
        cues: powerOfTenCues,
        soundOn: function () { return soundOn; },
        anchors: function (spec) {
          var dest = solution.destSide === 'left' ? leftGrid : rightGrid;
          var source = solution.sourceSide === 'left' ? leftGrid : rightGrid;
          var destCars = $all('.obj', dest), sourceCars = $all('.obj', source);
          return {
            eqBase: solution.destSide === 'left' ? eqA : eqB,
            eqOperand: solution.destSide === 'left' ? eqB : eqA,
            eqResult: eqQ,
            baseCars: destCars,
            operandCars: sourceCars,
            needEls: $all('.power-ten-slot', dest),
            selectedCars: function (amount, st) { return st === 0 ? sourceCars.slice(-amount) : sourceCars.slice(); },
            remainderCars: sourceCars.length > spec.remainder && stageIsPowerStart(sourceCars, spec)
              ? sourceCars.slice(0, sourceCars.length - spec.distance) : sourceCars.slice(),
            bridgingCars: destCars.length >= spec.operand && sourceCars.length === 0
              ? destCars.slice(-spec.operand, spec.remainder ? -spec.remainder : undefined)
              : destCars.slice(-spec.distance),
            anchorCars: destCars,
            finalCars: destCars
          };
          function stageIsPowerStart(cars, sp) { return cars.length === sp.operand; }
        }
      }, 'power-ten:addition:' + scope);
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
      try { storedSound = localStorage.getItem('cq-sound'); } catch (e) {}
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
      try { localStorage.setItem('cq-sound', soundOn ? 'on' : 'off'); } catch (e) {}
      if (!soundOn) {
        stopSpeech();
        if (celebration) celebration.cancelAudio();
        // Muting ends the wait: there is no audio to load any more.
        if (!clipsReady) { clipsReady = true; document.body.dataset.audio = 'ready'; updateChoiceState(); paintStatus(); }
      }
      else { audioDegraded = false; audioDegradedShown = false; audioNeverStarted = false; resetUnlock(); unlockAudio(); retrySpritesNow(); }
      updateSoundToggle();
    });

    themeControl = window.ThemeSwitch.create(document.querySelector('.theme-switch'), { value: theme, isBusy: function () { return animating || !clipsReady; }, onChange: function (t) { setTheme(t); } });
    newMysteryBtn.addEventListener('click', function () {
      if (animating || !solved || (powerTen && powerTen.awaitingPresentation())) return;
      if (powerTen && powerTen.startChoiceForButton('new')) return;
      if (powerTen && continuationProblem()) { startRequired(); return; }
      newRandomProblem();
    });
    if (superMysteryBtn) superMysteryBtn.addEventListener('click', function () {
      if (!animating && solved && !(powerTen && powerTen.awaitingPresentation())) startSuperMystery();
    });
    if (normalMysteryBtn) normalMysteryBtn.addEventListener('click', function () {
      if (animating || !solved || (powerTen && powerTen.awaitingPresentation())) return;
      if (powerTen && powerTen.startChoice('star')) return;
      if (powerTen && continuationProblem()) return;
      chosenMode = 'normal';
      newRandomProblem();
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
    $('.world-line').textContent = THEMES[theme].label + ' · Addition Quest';
    buildChoices();
    renderWho();
    if (!showJourney()) {
      if (showPatternEntry()) {
        /* The next board is authorized by the chosen stamp. */
      } else {
        newRandomProblem();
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

  /* Test hook: the rendered suite unit-tests the direct flight
   * directly (same arc shape for a ten, a hundred and a one, scaled
   * for distance and size), and reads the recorded flight animations
   * for the live path. It also
   * unit-tests the pure place-digit roll (rollDigits), reads the
   * per-variant phase table (phases) and checks the destination ring
   * against the shared geometry. startRoll
   * is exposed so the suite can drive the roll's rAF loop against a
   * fake flight clock and pin the telegraph subtraction. */
  if (typeof window !== 'undefined') {
    window.AdditionQuestFlight = { rollDigits: rollDigits, startRoll: startRoll, phases: PHASES, flightDurationFor: flightDurationFor, compositionSizes: compositionSizes, stagingRectFor: stagingRectFor, ringClassFor: ringClassFor };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
