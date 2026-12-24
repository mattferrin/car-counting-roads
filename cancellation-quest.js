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
  var soundAllowed = true;
  var questAudio = window.QuestAudio.create({
    isSoundOn: function () { return soundOn; },
    isSoundAllowed: function () { return soundAllowed; },
    updateSoundToggle: function () { return updateSoundToggle.apply(null, arguments); },
    paintStatus: function () { return paintStatus.apply(null, arguments); },
    cancelAttemptFeedback: function () { return cancelAttemptFeedback.apply(null, arguments); },
    clearEmphasis: function () { return clearEmphasis.apply(null, arguments); },
    emphasize: function () { return emphasize.apply(null, arguments); }
  });
  var ensureAudioCtx = questAudio.ensureAudioCtx;
  var unlockAudio = questAudio.unlockAudio;
  var resetUnlock = questAudio.resetUnlock;
  var warmClips = questAudio.warmClips;
  var waitFor = questAudio.waitFor;
  var markProven = questAudio.markProven;
  var markDegraded = questAudio.markDegraded;
  var stopSpeech = questAudio.stopSpeech;
  var spritesDecoded = questAudio.spritesDecoded;
  var anyDecoded = questAudio.anyDecoded;
  var preloadClips = questAudio.preloadClips;
  var scheduleSpriteRetry = questAudio.scheduleSpriteRetry;
  var retrySpritesNow = questAudio.retrySpritesNow;
  var sliceNumberClip = questAudio.sliceNumberClip;
  var loadNumberClip = questAudio.loadNumberClip;
  var loadClip = questAudio.loadClip;
  var playFragment = questAudio.playFragment;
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
  var animating = false;
  var phase = 'ready';
  var lastGridWidths = null;
  var resizeFrame = 0;
  var pendingResize = false;
  var solved = false;
  // Answer prediction: a correct guess is remembered (with how much
  // maths was still left) so the final celebration can scale to it.
  // Independent tries belong to the exercise (attemptState, persisted
  // by exercise id): three treasures, dimmed right to left by
  // incorrect submissions, never replenished by closing, reopening,
  // inspecting, moving or peeking.
  var prediction = null;      // {answer, proportion, stepsRemaining, totalMoves} or null
  var attemptState = null;    // PredictionEngine attempt state or null
  var attemptView = null;     // shared dialog rendering (prediction-engine.js)
  var attemptAudioToken = 0;  // stale feedback clips never highlight
  var speakerAudioToken = 0;  // stale entered-number clips never highlight
  var speakerSpeaking = false; // an entered-number utterance is in flight: the speaker button stays disabled until it ends, so rapid taps cannot stack overlapping playbacks
  var convergingGuess = false; // correct-answer treasure beat in dialog
  // Super Mystery: the same problem, but the objects hide until the
  // child guesses in their head or peeks. superMode is on for the
  // whole problem once it starts super; superHidden is on only while
  // the objects are still hidden. Peeking turns it into an ordinary
  // quest (superMode off); a correct guess while hidden keeps
  // superMode on so the final celebration is the super one.
  var superMode = false;
  var superHidden = false;
  var chosenMode = 'normal'; // the mode of the exercise in progress only: fresh ordinary entry is normal; a committed pattern/reserved Super exercise sets it for that one exercise, and completing that exercise resets it — Super never sticks into the next ordinary draw
  var keypadOpen = false;
  var autoCompleting = false; // the remaining moves are playing themselves
  var evaluatingGuess = false;
  var silentAuto = false; // v2: during post-prediction auto-play no voice counts — the maths is seen, not heard
  var fastSettle = false; // v2: during auto-play the survivors settle quickly, not in a slow FLIP
  var guessCheerTimer = null; // v2: the instant cheer steps aside on its own
  var chestTimer = null, chestFadeTimer = null; // the treasure chest opens once, then fades
  var chestBurstTimer = null, chestSpillTimer = null, flashTimer = null; // the staged beats of the super win
  var keypadValue = '';
  var exercise = null, committedWin = null;
  var celebration = null; // shared QuestCelebration controller
  var superCheerTimers = [];
  var moveToken = 0;        // guards delayed move visuals (signal/ring cleanup) against a stale move — CQ's flightToken (AQ precedent)
  // Synchronized counting: retained label view, previous move's
  // continuation, lifecycle token (see Addition Quest).
  var countingView = null;
  var lastCounting = null;
  var countingToken = 0;
  /* Persistent counting lanes (see Addition Quest): each accepted
   * visible mathematical move starts a fresh trail. */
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

  var eqA, eqB, eqQ, leftNum, rightNum, leftGrid, rightGrid,
      leftSide, rightSide, captionBar, nextChip, newMysteryBtn, cheerEl, celebrateBanner,
      pageEl, choiceRowEl,
      keypadSheet, keypadEquation, keypadOk, guessCheerEl,
      superMysteryBtn, normalMysteryBtn, superPeekEl, superPeekBtn, keypadCloseBtn, keypadFeedback,
      superChestEl, superChestMiniEl, superFlashEl,
      iKnowBtn, routeStepEl, routeOrEl;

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
  var clipsReady = false;

  /* First-load audio, hardened (Nov 8): the first tap in a fresh
   * in-app browser used to race an unawaited resume() against a
   * synchronous `state === 'running'` check, so the clip was skipped,
   * device speech never started either, and the 8s watchdog held the
   * game hostage until it flipped sound off. Now the tap unlocks
   * audio and narration AWAITS that unlock (bounded) and AWAITS the
   * exact clip's in-flight load (bounded) before falling back to
   * speech; a fragment whose audio never starts finishes promptly
   * instead of hanging the move. */


  /* Gesture unlock: create the context if needed and AWAIT resume()
   * (bounded, so a refused resume never hangs the game). Called
   * synchronously from the tap so iOS counts it as a gesture; the
   * returned promise is shared, so narration awaiting it later gets
   * the same resume. Once the context is running the resolved promise
   * is cached. A refused resume is kept settled for the rest of the
   * move — the fragments share it and fall back to speech at once
   * instead of each re-racing the resume — and the next tap retries
   * it (resetUnlock, called from the tap and the sound retry). */


  /* Warm the clips, but only once the context is actually running:
   * sweeping sprite fetches on a suspended or refused context just
   * re-fires them on every fragment when they fail. The unlock's
   * own success calls this; a tap with a running context calls it
   * too, so a transient failure retries on the next tap. */


  /* The sound toggle is the only audio status on the page. Four
   * states, all honest: muted is the user's choice; "getting ready"
   * while the voices are still loading or the audio context is
   * not actually running (suspended/interrupted/resuming); the
   * plain on-state only once the voices are decoded and the
   * context is running; and "isn't playing" when loading failed
   * or audio is genuinely unavailable (the stored preference is
   * untouched — tapping retries). */
  function updateSoundToggle() {
    var toggle = $('#sound-toggle');
    if (!toggle) return;
    questAudio.paintSoundButton(toggle, function (icon) {
      return iconHtml(icon, 'lt-inline');
    });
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
    status.textContent = phase === 'narrating' ? (questAudio.state.sequenceSpeechFailed || questAudio.state.audioDegraded ? 'Count with them…' : questAudio.state.audioProven ? 'Listen to the count…' : 'Counting out loud — if you can\'t hear it, check the device volume.') :
      phase === 'moving' ? 'Count with them…' : phase === 'celebrating' ? 'You found the answer!' :
      questAudio.soundState() === 'loading' ? 'Getting the voices ready…' : '';
  }


  /* Whole-number counting speech: one synthesized sprite per voice
   * (audio/<voice>/numbers-<content-hash>.mp3, 0..200) sliced
   * by the generated
   * manifest in counting-numbers.js. A fragment is 'num-<value>';
   * denomination is step size only, never spoken. */

  /* Lazy sprite preload in the background; never gates choices. */
  /* Persistent retry with backoff until both sprites decode.
   * A failed/slow load is a loading state, never a mute: it
   * retries on its own, on gesture, and on visibility return,
   * without the user touching the toggle. Muted users are not
   * forced to load. */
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
   * fetch, opens at once, silently — there is no substitute voice, and there
   * is nothing to wait for. */
  var preloadGateArmed = false;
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
    // A super problem started before the voices were
    // ready waits for them: open its keypad now that guessing works.
    if (superHidden && !keypadOpen && !solved) openKeypad(true);
  }
  function startPreloadGate() {
    if (preloadGateArmed) return;
    preloadGateArmed = true;
    var preloads = preloadClips();
    onClipsReady(true);
    /* Honesty: counting has no substitute voice, so if both
     * sprites are genuinely missing (or there is no audio
     * capability at all) nothing can sound — mark degraded
     * (retry on the toggle) instead of leaving "Sound on" up
     * silently. A transient failure stays a loading state while
     * background retry continues. */
    if (!preloads.length) {
      if (soundOn) { questAudio.state.audioNeverStarted = true; markDegraded(); }
    } else if (soundOn) {
      Promise.all(preloads).then(function (buffers) {
        if (soundOn && questAudio.state.spriteMissing &&
            buffers.every(function (b) { return !b; })) {
          questAudio.state.audioNeverStarted = true;
          markDegraded();
        }
      });
    }
  }
  /* Synchronous slice from an already-decoded sprite, or null.
   * Slicing happens in the shared transport; a sprite that lands
   * mid-sequence voices the next sequence, never the rest of
   * this one. */

  /* One side's count, spoken in its voice. Clips when every fragment is
   * buffered; otherwise the sequence is silent. Resolves when the phrase ends.
   * p.frags is the exact fragment list to play (changing place, or the
   * full count for the answer); p.text is the same words, for the
   * captions and screen readers, never a substitute voice. */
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
    if (pair && p.countSide && !p.attribution.target) pair.highlight(side);
    var num = p.attribution.target || (pair && p.countSide && pair.term(side)) ||
      (side === 'left' ? leftNum : rightNum);
    num.classList.add('speaking');
    num.classList.add('speak-' + side);
    attachWave(num, side);
    /* Inverse pair: the equation-row term above REPLACED the
     * boxed counting number as the emphasis target, so the same
     * number in the count trail's current box never lit and the
     * two displays read as different numbers. In pair mode the
     * boxed number lights AT THE SAME TIME, in the same side
     * colour with its own wave — it is the same number, and the
     * child must see that. clearEmphasis strips every .speaking
     * element, so both clear together. */
    if (pair && p.countSide && !p.attribution.target) {
      var boxed = side === 'left' ? leftNum : rightNum;
      if (boxed && boxed !== num) {
        boxed.classList.add('speaking');
        boxed.classList.add('speak-' + side);
        attachWave(boxed, side);
      }
    }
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


  /* Independent-answer feedback: exact recorded phrases in the
   * canonical boy/girl pair (one voice per exercise), played
   * through the shared transport with no substitute voice. The
   * whole visible phrase highlights only while its clip actually
   * plays (onStart -> promise resolution); muted, unavailable or
   * failed audio leaves the visual feedback fully meaningful and
   * never blocks editing or resubmission. Cancellation (Back,
   * close, move, correct, mute, navigation, new exercise) rides
   * stopSpeech(), which calls cancelAttemptFeedback below. */
  function cancelAttemptFeedback() {
    attemptAudioToken++;
    if (attemptView) attemptView.setHighlight(false);
  }
  function speakAttemptFeedback(feedback) {
    if (!feedback || !attemptState || !soundOn || document.hidden) return;
    var token = ++attemptAudioToken;
    var exerciseId = exercise && exercise.id;
    var voice = attemptState.voice;
    playFragment({
      kind: voice, countSide: voice === 'boy' ? 'left' : 'right',
      detuneCents: 0, pan: voice === 'boy' ? -0.4 : 0.4, gain: 1,
      noSpeechFallback: true,
      onStart: function () {
        if (token === attemptAudioToken && keypadOpen && attemptView &&
            (!exerciseId || (exercise && exercise.id === exerciseId))) {
          attemptView.setHighlight(true);
        }
      }
    }, feedback.clip, questAudio.state.speechToken).then(function () {
      if (token === attemptAudioToken && attemptView) {
        attemptView.setHighlight(false);
      }
    });
  }

  /* Entered-number speaker (keypad clone only): pronounce ONLY
   * the number currently typed, on demand, in the exercise's
   * attempt-feedback voice, through the same canonical recorded
   * clips as every other Solve utterance (noSpeechFallback: a
   * missing clip is silence, never device speech). Unlimited
   * replays: this never touches attemptState, never submits and
   * never consumes a try. The digits carry the attempt-phrase
   * reading highlight only while the clip actually plays
   * (onStart -> promise resolution); muted, unavailable or failed
   * audio leaves the entry untouched. Cancellation rides the
   * shared speechToken, so mute/close/navigation stop it like
   * any other Solve speech. */
  /* The recorded whole-number sprites cover 0..200 — every number
   * a Solve problem can ask for — but the keypad accepts any value
   * to 999 for free exploration, and those taps used to request a
   * num-<value> clip that does not exist, so the speaker silently
   * did nothing (Matt's 666, 2026-12-23). Above 200 the number is
   * spoken as its recorded parts in the same voice: hundred-<digit>
   * ("six hundred") followed by the sprite clip for the remainder
   * ("sixty-six"). The parts are preflighted all-or-none like the
   * victory sentence, so a tap never plays half a number. */
  function enteredNumberFrags(value) {
    if (value <= 200) return ['num-' + value];
    var frags = ['hundred-' + Math.floor(value / 100)];
    if (value % 100) frags.push('num-' + (value % 100));
    return frags;
  }
  /* The speaker button's disabled state mirrors speakerSpeaking.
   * renderKeypad rebuilds the button on every keypress, so the
   * flag — not the DOM node — is the source of truth: a button
   * rebuilt mid-utterance syncs disabled from it, and the finally
   * below re-enables whichever button is current when the
   * utterance ends. The empty (no-digits) button is never
   * disabled: it is display:none and out of the tab order. */
  function syncSpeakerButton() {
    var btn = keypadEquation
      ? keypadEquation.querySelector('.keypad-answer-speaker') : null;
    if (!btn) return;
    var off = speakerSpeaking &&
      !btn.classList.contains('keypad-answer-speaker-empty');
    btn.disabled = !!off;
    if (off) btn.setAttribute('aria-disabled', 'true');
    else btn.removeAttribute('aria-disabled');
  }
  function setSpeakerSpeaking(on) {
    speakerSpeaking = !!on;
    syncSpeakerButton();
  }
  async function speakEnteredNumber() {
    /* One utterance at a time (Matt, 2026-12-24): a second tap
     * while the number is sounding used to start a second,
     * overlapping playback — an echo that teaches nothing. The
     * button is disabled synchronously below, before any await,
     * and this guard stops any activation that still arrives. */
    if (speakerSpeaking) return;
    if (!soundOn || !attemptState || !keypadOpen) return;
    var value = P.parseGuess(keypadValue);
    if (value == null) return;
    var voice = attemptState.voice;
    var token = ++speakerAudioToken;
    var speechToken = questAudio.state.speechToken;
    var digitsEl = keypadEquation
      ? keypadEquation.querySelector('.keypad-answer-digits') : null;
    var frags = enteredNumberFrags(value);
    function stale() {
      return token !== speakerAudioToken || !soundOn || !keypadOpen ||
        speechToken !== questAudio.state.speechToken;
    }
    setSpeakerSpeaking(true);
    try {
      var prepared = await questAudio.prepareFragments(
        frags.map(function (frag) { return [voice, frag]; }));
      if (!prepared || stale()) return;
      for (var i = 0; i < frags.length; i++) {
        var result = await playFragment({
          kind: voice, countSide: voice === 'boy' ? 'left' : 'right',
          detuneCents: 0, pan: voice === 'boy' ? -0.4 : 0.4, gain: 1,
          noSpeechFallback: true,
          onStart: function () {
            if (token === speakerAudioToken && digitsEl) {
              digitsEl.classList.add('keypad-speaking');
            }
          }
        }, frags[i], speechToken);
        if (!result || result.failed || stale()) break;
      }
    } finally {
      /* Every exit lands here — last fragment finished, prepare
       * or playback failed, mute/close/navigation made the token
       * stale — so the button always re-enables and never
       * latches disabled. Only the owning utterance clears the
       * flag; syncSpeakerButton targets the CURRENT button, which
       * may have been rebuilt since this utterance started. */
      if (token === speakerAudioToken) {
        if (digitsEl) digitsEl.classList.remove('keypad-speaking');
        var curDigits = keypadEquation
          ? keypadEquation.querySelector('.keypad-answer-digits') : null;
        if (curDigits) curDigits.classList.remove('keypad-speaking');
        setSpeakerSpeaking(false);
      }
    }
  }

  /* ---------- little sounds (WebAudio, no files) ---------- */
  function blip(freq, dur, type, vol) {
    if (!soundOn) return;
    try {
      questAudio.state.audioCtx = ensureAudioCtx(); if (!questAudio.state.audioCtx) return;
      if (questAudio.state.audioCtx.state === 'suspended') questAudio.state.audioCtx.resume();
      var o = questAudio.state.audioCtx.createOscillator(), g = questAudio.state.audioCtx.createGain();
      o.type = type || 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(vol || 0.08, questAudio.state.audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, questAudio.state.audioCtx.currentTime + dur);
      o.connect(g).connect(questAudio.state.audioCtx.destination);
      o.start(); o.stop(questAudio.state.audioCtx.currentTime + dur);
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
  var digitSpans = window.CountingPresentation.digitSpans;

  function buildGrid(grid, ids, sym, emoji) {
    window.CountingPresentation.buildGrid(grid, ids, sym, emoji);
  }
  var paintObject = window.CountingPresentation.paintObject;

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
    return window.CancellationBoard.corridorMetrics(width, theme, corridorRows, corridorExpanded);
  }
  function corridorSlotBox(side, slot, metrics) {
    return window.CancellationBoard.corridorSlotBox(side, slot, metrics || corridorMetrics());
  }
  function pairKey(slot) { return slot.x + ',' + slot.y; }
  function ensurePairMarks(slot) { window.CancellationBoard.ensurePairMarks(corridorEl(), slot); }
  function markPairCancelled(slot) { window.CancellationBoard.markPairCancelled(corridorEl(), slot); }
  function layoutCorridor() { window.CancellationBoard.layoutCorridor(corridorEl(), corridorMetrics(), corridorExpanded); }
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
      var bands = [], hundreds = [];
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
      for (var ry = 0; ry < rowCount; ry++) {
        var bandCls = !perRow[ry] ? 'empty' : (perRow[ry].allTen || (perRow[ry].count === 10 && perRow[ry].originalTen)) ? 'ten' : 'one';
        // A row holding a complete group (a ten) or the ones
        // remainder (a five, complete or in progress) is a group
        // boundary (§8); an empty row is not.
        var row = projection.rows(ry, 1);
        bands.push({kind: bandCls, box: row});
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
        hundreds.push(hundred);
      }
      window.CountingPresentation.paintGarageDecorations(grid, theme, bands, hundreds);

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
          var flipDur = durMs != null ? durMs : (fastSettle ? 120 : 620);
          var flipAnim = n.animate([{ transform: old }, { transform: target }], {
            duration: flipDur, easing: 'cubic-bezier(.25,.7,.3,1)'
          });
          /* Bounded like every flight: a paused WAAPI timeline must
           * not be able to hold the settle (and the input lock in
           * the caller's finally) open forever. */
          jobs.push(window.RoadTransit && window.RoadTransit.boundedFinished
            ? window.RoadTransit.boundedFinished(flipAnim, flipDur + 350)
            : flipAnim.finished.catch(function () {}));
        }
      });
    });
    layoutCorridor();
    // The borrow cue tracks the current state; every layout is a
    // current-state layout here, so it simply repaints (and clears
    // itself when the state no longer needs to borrow).
    paintBorrowCue();
    roadScene();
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
    if (pair) { pair.layout(); return; }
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

  var pair = null;
  var inverse = window.InverseQuest;
  function setPhase(value) {
    if (pair && value === 'complete') pair.complete();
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


  function renderSide(which, value, flash) {
    var T = THEMES[theme];
    var num = which === 'left' ? leftNum : rightNum;
    var grid = which === 'left' ? leftGrid : rightGrid;
    var sym = which === 'left' ? T.leftSym : T.rightSym;
    var old = num.innerHTML;
    num.innerHTML = digitSpans(value);
    if (flash && old !== num.innerHTML) {
      num.classList.remove('changed');
      void num.offsetWidth; // restart the flash animation
      num.classList.add('changed');
    }
    // Mermaid objects are the N1 SVG now, not the picker emoji —
    // the emoji field stays for Aliya's theme BUTTON only.
    if (!flash) {
      /* Build with the layout plan's active ids for this state,
       * as Addition does: at any step past the first the surviving
       * objects are not ids 0..n-1 (a cancelled ten leaves a gap),
       * and layoutPools looks objects up by plan id — sequential
       * ids strand it. This is also what lets a restored mid-
       * exercise board (board progress resume) render at all. */
      var ids = solution && window.CancellationLayout
        ? window.CancellationLayout.plan(solution, stepIndex)[which]
          .map(function (p) { return p.id; })
        : Array.from({ length: value }, function (_, i) { return i; });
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

  function renderNextMove() {
    if (!solution) return;
    if (!clipsReady && soundOn) { nextChip.textContent = 'Getting the voices ready…'; return; }
    if (solved || !movesRemain()) {
      nextChip.innerHTML = 'All cancelled! ' +
        iconHtml('celebrations/party', 'lt-after');
      return;
    }
    if (pair) { nextChip.textContent = 'Tap to move'; return; }
    if (strategicMode) {
      // No single next move to name: the glowing buttons ARE the choice.
      nextChip.textContent = 'Tap a glowing button — choose how much to cancel!';
      return;
    }
    var amt = solution.moves[stepIndex];
    nextChip.innerHTML = 'Next: <span class="amt">' + E.describeMove(amt) + '</span> from each side — tap the button!';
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
      attribution: { side: side, objects: objects || [] },
      onStart: voiceOpts && voiceOpts.onStart
    }, 'num-' + value, questAudio.state.speechToken).then(function () {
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
   * Mute/skip/cancellation honoured via soundOn + questAudio.state.speechToken. */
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
    var token = questAudio.state.speechToken;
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
    /* All three clips in hand within a small grace, or silence:
     * victory UI never waits on audio and no partial sentence
     * plays. Loads keep retrying in the background. */
    var prepared = await questAudio.prepareFragments(
      [[first, 'victory-got-it'], [second, 'victory-answer-is'],
       [first, 'num-' + answer]]);
    if (!prepared || !soundOn || token !== questAudio.state.speechToken) return;
    var gotIt = await clip(first, 'victory-got-it');
    if (gotIt.failed || !soundOn || token !== questAudio.state.speechToken) return;
    await new Promise(function (r) { setTimeout(r, 350); });
    if (!soundOn || token !== questAudio.state.speechToken) return;
    var answerIs = await clip(second, 'victory-answer-is');
    if (answerIs.failed || !soundOn || token !== questAudio.state.speechToken) return;
    await new Promise(function (r) { setTimeout(r, 550); });
    if (!soundOn || token !== questAudio.state.speechToken) return;
    /* Only the answer number itself is quantity speech, and the
     * quantity it names is the equation answer — not either panel. */
    await clip(first, 'num-' + answer,
      { detuneCents: 140, gain: 1.25, attribution: { target: eqQ } });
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
    stillTenDecomposeInPlan: stillTenDecomposeInPlan,
    hereToStayInPlan: hereToStayInPlan,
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
    if (pair) return Array.from({length: st.right}, function (_, i) { return {k: i + 1}; });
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
      if (pair) b.setAttribute('aria-label', pair.label(k));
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
    if (themeControl) themeControl.refresh();
    newMysteryBtn.disabled = animating || !solved ||
      !!(powerTen && (powerTen.awaitingPresentation() || powerTen.reviewPending()));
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

  /* Shared road scene: gate facades over the seam slots, re-synced
   * after every layout because the seam moves as garages grow. */
  function roadScene() {
    if (!window.RoadTransit || !leftGrid || !leftGrid.closest) return null;
    return window.RoadTransit.sceneFor(leftGrid.closest('.quantities'));
  }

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
  /* Pair marks wait for both partners to park: a cross never sits
   * in an empty corridor slot while its cars are still travelling. */
  var roadPendingMarks = {};
  function roadMarkPending(slots, delta) {
    slots.forEach(function (slot) {
      var key = slot.x + ',' + slot.y;
      roadPendingMarks[key] = (roadPendingMarks[key] || 0) + delta;
      var pending = roadPendingMarks[key] > 0;
      if (!pending) delete roadPendingMarks[key];
      var archive = corridorEl();
      if (!archive || !archive.querySelectorAll) return;
      archive.querySelectorAll(
        '.pair-cross[data-pair="' + key + '"],.pair-bond[data-pair="' + key + '"]')
        .forEach(function (n) { n.classList.toggle('road-pending', pending); });
    });
  }
  function liftObjects(side, nodes, slots, board, timing, holdMs, defer) {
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
    var first = sources[0];
    wrap.style.left = (first.left - origin.left) + 'px';
    wrap.style.top = (first.top - origin.top) + 'px';
    wrap.style.width = first.width + 'px';
    wrap.style.height = first.height + 'px';
    board.appendChild(wrap);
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

    var resolveLanded;
    var landed = new Promise(function (res) { resolveLanded = res; });
    var started = false;
    var roadAnims = [];
    function start() {
      if (started) return;
      started = true;
      roadMarkPending(slots, 1);
      var units = nodes.map(function (node, i) {
        var source = sources[i], dest = targets[i];
        return {
          node: node,
          from: { x: source.left + source.width / 2,
                  y: source.top + source.height / 2 },
          to: { x: dest.left + dest.width / 2,
                y: dest.top + dest.height / 2 },
          width: dest.width
        };
      });
      /* Upper units drive down through the seam arch; lower units
       * travel the visible corridor road up to their pair slot with
       * no manufactured tunnel crossing. Same shared renderer, same
       * beat clock, same landed contract. */
      var direction = side === 'left' ? 'down' : 'up';
      var scene = roadScene();
      var portal = scene ? scene.portal(direction) : null;
      if (timing && window.RoadTransit) {
        /* Departure place marked until the travellers clear their
         * arch/approach (Matt playtest 2026-12-20): vacated places
         * keep the dashed outline, mirroring the destination ring. */
        var oLeft = Math.min.apply(null, sources.map(function (r) { return r.left; }));
        var oTop = Math.min.apply(null, sources.map(function (r) { return r.top; }));
        var oRight = Math.max.apply(null, sources.map(function (r) { return r.right; }));
        var oBottom = Math.max.apply(null, sources.map(function (r) { return r.bottom; }));
        var originRing = showDestRing({ left: oLeft, top: oTop,
          width: oRight - oLeft, height: oBottom - oTop });
        if (originRing) originRing.classList.add('origin-ring');
        var clearsLeft = units.length;
        var result = window.RoadTransit.animateUnits(units, {
          laneX: portal ? portal.x : units[0].from.x,
          portals: side === 'left' && portal ? [portal] : [],
          direction: direction,
          duration: timing.duration,
          delay: timing.delay || 0,
          easing: timing.easing || 'ease-in-out',
          onClear: function () {
            if (--clearsLeft <= 0 && originRing) { originRing.remove(); originRing = null; }
          }
        });
        result.finished.then(function () {
          if (originRing) { originRing.remove(); originRing = null; }
        });
        roadAnims = result.anims;
        result.finished.then(function () {
          roadMarkPending(slots, -1);
          resolveLanded();
        });
      } else {
        units.forEach(function (unit) {
          unit.node.style.transform = 'translate(' +
            (unit.to.x - unit.from.x) + 'px,' +
            (unit.to.y - unit.from.y) + 'px)';
        });
        roadMarkPending(slots, -1);
        resolveLanded();
      }
    }
    if (!defer) start();
    var finished = landed.then(function () {
      if (!holdMs || !wrap.isConnected || !wrap.animate) return;
      var holdAnim = wrap.animate([{ transform: 'none' }, { transform: 'none' }],
        { duration: holdMs, fill: 'forwards' });
      /* Bounded like every flight: a paused timeline must not hold
       * the caller's finished await open forever. */
      return window.RoadTransit && window.RoadTransit.boundedFinished
        ? window.RoadTransit.boundedFinished(holdAnim, holdMs + 350)
        : holdAnim.finished.catch(function () {});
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
      roadAnims.forEach(function (animation) {
        if (animation.cancel) animation.cancel();
      });
      wrap.remove();
      layoutCorridor();
      roadScene();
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
   * roll step >= 50 ms. Road travel slowed 1.5x (Matt playtest
   * 2026-12-20: perceptibility over speed); the voiced counting
   * beat (2 s floor) still contains a manual flight. The pairHold
   * in the table is the 1-row value; phasesFor scales it per amount
   * (pairHoldFor), so a 100-cancel holds longer than a 10-cancel. */
  var MOVE_PHASES = {
    normal: { signal: 280, telegraph: 300, flight: 915, pairHold: 250, settle: 300 },
    auto: { signal: 0, telegraph: 140, flight: 690, pairHold: 140, settle: 140 },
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
  /* The current exercise's progression identity, used to scope
   * the place-value jingles to once per exercise. The journey's
   * active id is minted once per exercise and persisted with
   * the journey, so a reload or restore of the same exercise
   * reports the same id (its jingle claim survives) while the
   * next exercise reports a fresh one. Null when no exercise is
   * active — the audio layer then falls back to its
   * session-wide claim, never a wider one. */
  function currentExerciseId() {
    try {
      var journey = powerTen && powerTen.journey ? powerTen.journey() : null;
      var active = journey && journey.active;
      return active && active.id ? String(active.id) : null;
    } catch (e) { return null; }
  }
  /* Let's Find Out Why: the start-of-exercise song. Point the
   * audio layer at this exercise's identity and attempt the
   * song under its own once-per-exercise claim (see
   * quest-audio): a restored presentation of the same
   * exercise reports the same id, so its claim survives a
   * reload, while the next exercise starts unclaimed. The
   * attempt itself is the transport's discipline — sound on
   * and allowed, page visible, context running, nothing
   * else sounding, with the bounded deferred start if a
   * sound tail is still draining — and it never delays or
   * blocks the presentation: an unsuitable moment is
   * skipped silently and the slot stays unclaimed. */
  /* Whether the child has entered any answer on this
   * exercise: a submitted wrong guess, or an unsubmitted
   * entry still sitting in the keypad record. The attempt
   * state is the exercise's own persisted record, loaded at
   * the top of newProblem; a fresh or untouched exercise has
   * none, or one with no entry and no wrong guess. */
  function answerEntered() {
    return !!(attemptState &&
      (attemptState.wrong > 0 ||
       (attemptState.value != null && attemptState.value !== '') ||
       attemptState.lastWrongValue != null));
  }
  /* untouchedRestore: this presentation is a return to an
   * exercise that was left exactly as it began — a resume
   * with no board progress restored and no answer entered.
   * That exercise is in its initial state (Matt, 2026-12-24),
   * so the song's claim for it — including a window a tap
   * closed in the earlier presentation — resets before the
   * attempt, and the song plays on the return as if the
   * exercise were new. A mid-exercise restore (any move or
   * any entered answer) passes false and stays silent, its
   * claim intact. */
  function startExerciseSong(untouchedRestore) {
    if (!questAudio.playFindOutWhy) return;
    if (questAudio.setJingleExercise) questAudio.setJingleExercise(currentExerciseId());
    if (untouchedRestore && questAudio.resetFindOutWhyClaim) {
      questAudio.resetFindOutWhyClaim();
    }
    var handle = questAudio.playFindOutWhy();
    if (handle && handle.promise) {
      handle.promise.then(function (started) {
        if (started) beginSongDance(handle.durationMs);
      });
    }
  }

  /* The start song's beat dance: while — and only while —
   * the song is actually sounding, the equation dances on
   * its beat (~111 BPM, one beat every 540ms), anchored to
   * the moment playback actually began (the transport
   * handle's start resolution in startExerciseSong above —
   * never to the exercise's presentation). One fixed grid
   * for every element: an 8-beat phrase cycle that walks a
   * gentle wave across the equation — first operand,
   * operator, second operand, equals, ? — rests a beat,
   * pulses everything together once on the phrase accent,
   * and rests again. One element featured at a time, a few
   * px of transform only (see .eq-dancing in
   * counting-base.css): no layout shift, no reflow, and
   * every element returns to its exact resting place. The
   * dance stops and settles the moment the song stops —
   * its end, the tap-to-end fade (settling inside that
   * ~0.4s fade), a new problem, page hide — checked both on
   * the beat grid and on a short poll, so counting or any
   * board animation (which always begins with a tap, and
   * every tap stops the dance first) never shares the
   * stage with it. No song, no dance; reduced motion never
   * dances. */
  var FIND_OUT_WHY_BEAT_MS = 540;
  var songDanceTimer = null, songDancePoll = null;
  var songDanceStart = 0, songDanceBeat = -1, songDanceDeadline = 0;
  var songDanceEq = null, songDanceEls = [];
  function applySongDanceBeat(beat) {
    var phase = beat % 8;
    songDanceEls.forEach(function (n) { n.classList.remove('eq-featured'); });
    if (songDanceEq) songDanceEq.classList.toggle('eq-accent', phase === 6);
    if (phase < 5 && songDanceEls[phase]) {
      songDanceEls[phase].classList.add('eq-featured');
    }
  }
  function stopSongDance() {
    if (songDanceTimer) { clearTimeout(songDanceTimer); songDanceTimer = null; }
    if (songDancePoll) { clearInterval(songDancePoll); songDancePoll = null; }
    songDanceEls.forEach(function (n) { n.classList.remove('eq-featured'); });
    if (songDanceEq) songDanceEq.classList.remove('eq-dancing', 'eq-accent');
    songDanceEq = null;
    songDanceEls = [];
    songDanceBeat = -1;
  }
  function beginSongDance(durationMs) {
    stopSongDance();
    if (reducedMotion()) return;
    if (!eqA || !eqA.closest) return;
    var eq = eqA.closest('.equation');
    if (!eq) return;
    var els = [eqA, eq.querySelector('.op-sign'), eqB,
      eq.querySelector('.op:not(.op-sign)'), eqQ].filter(Boolean);
    if (els.length < 3) return;
    songDanceEq = eq;
    songDanceEls = els;
    eq.classList.add('eq-dancing');
    songDanceStart = Date.now();
    songDanceBeat = -1;
    songDanceDeadline = songDanceStart + (durationMs || 18100) + 600;
    var step = function () {
      songDanceTimer = null;
      if (!songDanceEq) return;
      if (!questAudio.findOutWhyPlaying || !questAudio.findOutWhyPlaying() ||
          Date.now() > songDanceDeadline) { stopSongDance(); return; }
      var elapsed = Date.now() - songDanceStart;
      var beat = Math.floor(elapsed / FIND_OUT_WHY_BEAT_MS);
      if (beat !== songDanceBeat) {
        songDanceBeat = beat;
        applySongDanceBeat(beat);
      }
      var nextAt = (beat + 1) * FIND_OUT_WHY_BEAT_MS;
      songDanceTimer = setTimeout(step, Math.max(30, nextAt - elapsed));
    };
    step();
    songDancePoll = setInterval(function () {
      if (!questAudio.findOutWhyPlaying || !questAudio.findOutWhyPlaying()) {
        stopSongDance();
      }
    }, 150);
  }
  /* Still Ten eligibility, from the move's own CountingPlan:
   * some beat genuinely decomposes one ten into ten ones — a
   * grouping event { type: 'decompose', size: 10 } on either
   * side. CountingPlan emits that event only when a side
   * counting ones down from an exact multiple of ten first
   * establishes ten ones (40 -> 39 counts the opened ten's ones
   * 10 -> 9), so the plan alone separates the genuine article
   * from its lookalikes: ones moves inside a decade emit no
   * grouping at all, an intact-ten move (30 -> 20) counts by
   * tens with no ones decomposition, a tens move off a hundred
   * (100 -> 90) decomposes at size 100, and landing exactly on
   * a ten (12 -> 10) opens nothing. The predicate deliberately
   * reads the plan, not the presentation's boundary flags: a
   * move landing on a multiple of ten can show an opening beat
   * for a ten an earlier move broke, and that presentation echo
   * must not earn the song. Pure over the plan, so the suite
   * can pin the whole table. */
  function stillTenDecomposeInPlan(plan) {
    if (!plan || plan.operation !== 'subtraction') return false;
    return (plan.beats || []).some(function (beat) {
      return (beat.grouping || []).some(function (g) {
        return g.type === 'decompose' && g.size === 10;
      });
    });
  }
  /* Here to Stay eligibility, from the move's own CountingPlan:
   * the move ENTERS the state where only whole tens remain to
   * subtract (right is a positive multiple of ten) while at
   * least one unmatched one remains on the larger (left) side.
   * A move that starts already in that state does not trigger,
   * and neither does a move with no unmatched ones at its end.
   * Corollary: solved means right === 0, so a qualifying end
   * state (right > 0) can never be a final move — this song
   * needs no final-move/celebration moment gate; it is
   * intermediate-only, fire-and-forget like the other songs'
   * intermediate triggers, never blocking gameplay. Pure over
   * the plan, so the suite can pin the whole table. */
  function hereToStayInPlan(plan) {
    if (!plan || plan.operation !== 'subtraction' ||
        !plan.start || !plan.end) return false;
    function qualifies(state) {
      return !!state && state.right > 0 && state.right % 10 === 0 &&
        state.left % 10 !== 0;
    }
    return qualifies(plan.end) && !qualifies(plan.start);
  }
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
    (window.RoadTransit && RoadTransit.boundedFinished
      ? RoadTransit.boundedFinished(anim, durationMs + 350)
      : anim.finished.catch(function () {})).then(guarded(token, function () { sig.remove(); }));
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
    if (pair) {
      var state = solution.states[stepIndex];
      var k = auto ? state.right : Number(btn.dataset.choiceK);
      if (!Number.isInteger(k) || k < 1 || k > state.right) return;
      stopSpeech();
      if (questAudio.state.unlockRefused) resetUnlock();
      unlockAudio();
      warmClips();
      setPhase('moving');
      var generation = ++countingToken;
      try {
        var result = await pair.move(state, k, {
          auto: auto, voiced: soundOn && !silentAuto, audio: questAudio,
          previous: lastCounting, speak: speakCountWord, view: countingView,
          cancelled: function () { return generation !== countingToken; },
          render: function (after) {
            renderSide('left', after.left, true);
            renderSide('right', after.right, true);
          }
        });
        lastCounting = result.continuation;
        solution.moves[stepIndex] = k;
        solution.states[++stepIndex] = result.state;
        /* A pair's moves persist like any other exercise's (and
         * clear when the stage solves), so a return — in-session
         * or after the tab was discarded — resumes the stage
         * where the child left it instead of restarting it. */
        if (!movesRemain()) {
          commitSolvedExercise(result.state);
          clearBoardProgress();
          solved = true;
          updatePredictionControl();
          setPhase('celebrating');
          await celebrate();
        } else {
          persistBoardProgress();
          refreshChoices();
        }
      } finally {
        clearEmphasis();
        setPhase(solved ? 'complete' : 'ready');
        if (!auto) replenishAttemptsAfterSuccessfulMove();
      }
      return;
    }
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
    var moveCompleted = false; // accepted + landed; blocked taps return above
    stopSpeech(); // attempt feedback must not talk over the count
    if (questAudio.state.unlockRefused) resetUnlock(); // a fresh tap retries the unlock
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
     * Only the hundred break still matters here: it drives the
     * boundary roll timing below. */
    var hundredBreak = false;
    ['left', 'right'].forEach(function (side) {
      var from = fromSt[side], to = toSt[side];
      if (from % 100 === 0 && from > 0 && to < from && to % 100 !== 0) {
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
    /* Still Ten: only a genuine committed player move counts.
     * The gates are the game's own path flags, not parallel
     * state: an automatic-verification move (auto, after a
     * correct prediction) has no new discovery to reinforce; a
     * Power move (powerAmount) is the guided Power of Ten lesson
     * itself, which is excluded — its follow-up exercises play
     * through this same path as ordinary moves and ARE eligible;
     * super-hidden moves have no visible counting (countPlan is
     * null for them, as it is for Power moves); and entry/replay
     * presentations of restored or recovered exercises never call
     * onChoice at all. Reduced motion keeps the same plan and the
     * same eligibility — only the presentation differs. */
    /* The jingles belong to this exercise: point the audio
     * layer at its identity before any warm/play below, so the
     * once-per-exercise claim is checked and made against the
     * exercise this move belongs to. */
    if (questAudio.setJingleExercise) questAudio.setJingleExercise(currentExerciseId());
    /* The celebration song warms alongside the move songs from
     * the first move of the exercise (newProblem already warmed
     * at the exercise's start; this covers entries that reach a
     * move without one). Warming never claims its slot. */
    if (questAudio.warmLookAgain) questAudio.warmLookAgain();
    var stillTenMove = !!countPlan && !auto && !powerAmount && !superHidden &&
      stillTenDecomposeInPlan(countPlan);
    if (stillTenMove) questAudio.warmStillTen();
    /* Here to Stay: identical gates to Still Ten — no auto
     * verification, no guided Power lesson moves, no hidden
     * moves. Power follow-up transfer rounds and inverse
     * follow-up exercises are ordinary moves through this path
     * and ARE eligible; no extra condition applies to them. */
    var hereToStayMove = !!countPlan && !auto && !powerAmount && !superHidden &&
      hereToStayInPlan(countPlan);
    if (hereToStayMove) questAudio.warmHereToStay();
    var countToken = ++countingToken;
    var signal = null, ring = null;
    var annotation = null;
    var retainAnnotation = false;
    var quantities = window.QuantityAnnotations;
    try {
      if (countPlan) ensureCountingView().beginMove(countPlan);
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
         * lifts, and the first beat waits only for the corridor
         * height transition to actually finish (readiness
         * promise below) — never a fixed hold. Movement then
         * mirrors Addition Quest's startBeatFlight: each
         * denomination beat launches only its own matching pair
         * from the garages, in the same event as its
         * cancellation, numeric step, trail reveal and spoken
         * counts — future beats' objects remain in their garages
         * until their beat arrives. */
        var beatFlights = countPlan.beats.map(function () { return null; });
        var pairingPrepared = false;
        var pairingReady = null;
        function preparePairing() {
          if (pairingPrepared) return pairingReady;
          pairingPrepared = true;
          var host = corridorEl();
          var beforeH = host ? host.getBoundingClientRect().height : 0;
          setCorridorExpanded(true, slots);
          /* Frame seam + bottom lane after expansion, before any
           * flight rect is captured. */
          focusMeeting();
          if (annotation) annotation.follow(true);
          /* Visual readiness: the .45 s corridor height
           * transition (counting-presentation.css), only when
           * the height actually changes. Reduced motion has no
           * transition and auto verification keeps its compressed
           * schedule (the corridor expands concurrently, landing
           * slots are top-based and stable), so neither waits.
           * The timeout bounds a transition that never reports
           * (hidden tab, interrupted style). */
          if (reduced || auto || silentAuto || !host) return pairingReady;
          var afterH = parseFloat(host.style.height) || 0;
          if (Math.abs(afterH - beforeH) < 1) return pairingReady;
          pairingReady = new Promise(function (resolve) {
            var done = false;
            function finish() {
              if (done) return;
              done = true;
              host.removeEventListener('transitionend', onEnd);
              resolve();
            }
            function onEnd(event) {
              if (event.target === host &&
                  event.propertyName === 'height') finish();
            }
            host.addEventListener('transitionend', onEnd);
            setTimeout(finish, 500);
          });
          return pairingReady;
        }
        function startBeatFlight(beatIndex) {
          if (beatFlights[beatIndex]) return beatFlights[beatIndex];
          preparePairing();
          var beat = countPlan.beats[beatIndex];
          var duration = auto ? 165
            : beat.denomination === 100 ? 1050 : beat.denomination === 10 ? 810 : 690;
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
        var countingMode = (auto || silentAuto) ? 'auto'
          : reduced ? (soundOn ? 'reduced' : 'muted')
          : soundOn ? 'voice' : 'muted';
        /* Degraded is per-move anti-stall, never a permanent latch:
         * every move gets one honest attempt (bounded waits, then
         * it re-degrades for the rest of that move only). */
        if (countingMode === 'voice' || countingMode === 'reduced') {
          questAudio.beginMove();
        }
        var countingCompleted = await window.CountingPresentation.runMove({
          plan: countPlan,
          mode: countingMode,
          speechEvents: window.CountingPlan.speech(countPlan, auto ? null : lastCounting),
          isCancelled: function () { return countToken !== countingToken; },
          cancelSpeech: function () { questAudio.stopSpeech(); },
          onSpeechFailure: function () { lastCounting = null; questAudio.markSequenceSpeechFailed(); },
          speak: function (side, count, denomination, voiceOpts, beat) {
            return speakCountWord(side, count, denomination,
              beatPicked[beat.index][side], beat.celebrateZero[side], voiceOpts);
          },
          onInitial: function (segment) {
            setCaption([]);
            countingView.revealInitial(segment, countPlan);
            [leftNum, rightNum].forEach(function (num) { num.classList.add('speaking'); });
          },
          onPairing: function () { return preparePairing(); },
          onBeat: function (beat, recovering) {
            if (!recovering) setCaption([]);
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
          },
          onRecovery: function () { setCaption([]); }
        });
        /* Continuation is retained after a healthy muted move
         * too: the previous beat pair visually established these
         * quantities for a full period plus settle, so a muted
         * consecutive move mirrors a voiced one and spends no
         * initial pulse. The sound toggle clears lastCounting,
         * so unmuting re-establishes with speech. */
        lastCounting = (auto || !countingCompleted || document.hidden ||
          (soundOn && (questAudio.state.audioDegraded ||
            questAudio.state.sequenceSpeechFailed)))
          ? null : countPlan.continuation;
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
      moveCompleted = true;
      var st = solution.states[stepIndex];
      commitSolvedExercise(st);
      /* Persist the board as left (or clear it when this move
       * solved the exercise) so an in-session reload restores
       * these moves instead of restarting the exercise. */
      if (E.isSolved(st)) clearBoardProgress();
      else persistBoardProgress();
        if (!boundary || reduced) snapRoll(toSt.left, toSt.right, false);
      if (annotation) annotation.follow();
      await layoutPools(!reduced, P.settle);
      if (boundary && !reduced) snapRoll(toSt.left, toSt.right, true);
      if (annotation) annotation.settle();
      renderNextMove();
      if (strategicMode && !E.isSolved(st)) refreshChoices();
      else if (!strategicMode && !E.isSolved(st)) buildChoices(); // guided: the single button shows the NEXT engine move (was stuck on the first move — button said 10 while the game moved 1)
      if (E.isSolved(st)) {
        solved = true;
        updatePredictionControl();
        setPhase('celebrating');
        if (!powerAmount) {
          /* Final-move Still Ten: attempted at the move
           * moment, exactly like an intermediate move, and the
           * win sequence waits for the song's moment before it
           * begins (see stillTenMoment). The celebration itself
           * carries no song. */
          if (stillTenMove) await stillTenMoment(questAudio.playStillTen());
          await celebrate();
        }
      } else if (powerAmount) {
        setPhase('narrating');
        setCaption([]);
      } else {
        // Counting already happened with the movement; there is no
        // disconnected post-move narration. Replenishment (only
        // from exhausted-awaiting) happens in the finally, once
        // the phase has settled ready.
        if (hereToStayMove) {
          /* Priority for moves that qualify for BOTH songs (a
           * move can decompose a ten and enter the Here to Stay
           * state on the same move): Here to Stay is attempted
           * first, because its entering transition cannot recur
           * on a later move if the child simply takes tens next,
           * while a decomposition can recur. Still Ten is
           * attempted on this move only if the Here to Stay
           * attempt returns no handle (for example, its slot was
           * already claimed by an earlier entry into the state
           * in the same exercise — the re-entry case, where
           * Still Ten should then get its chance). If Here to
           * Stay returns a handle, Still Ten is not attempted on
           * this move and its slot stays unclaimed.
           * Intermediate playback (both songs): counting has
           * finished, the board state is visibly established
           * (flights landed and pools settled above), and no
           * speech or celebration music is sounding. Playback
           * never extends the move or delays interaction — it
           * rides along while the child chooses the next move,
           * and fades on that continuation. */
          if (!questAudio.playHereToStay() && stillTenMove) questAudio.playStillTen();
        } else if (stillTenMove) {
          questAudio.playStillTen();
        }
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
      if (moveCompleted && !auto && !powerAmount) {
        replenishAttemptsAfterSuccessfulMove();
      }
      }
  }

  /* The final move's Still Ten moment. The song belongs to
   * the move, not to the celebration: it is attempted in
   * onChoice at the same point an intermediate move plays it
   * (counting finished, the opened ten's ones visibly
   * established), and the win sequence — answer narration,
   * collection, the celebration performance — waits for the
   * song's moment to end before it begins, so the song never
   * overlaps the narration and the celebration that follows
   * is entirely its own. The wait is bounded on every side: a
   * song that cannot start (no handle, or the attempt
   * resolves not-started) releases the win sequence at once;
   * a song that is faded or cancelled (continuation, page
   * hide, mute — the transport's usual interruptions, all of
   * which stop playback) releases it as soon as playback
   * stops; and an absolute bound — the transport's deferral
   * window plus the song's full length plus a grace — caps
   * even a stuck song, so the win can never be held hostage.
   * While the wait runs the move is still animating, so no
   * new problem can begin; an interruption that stops the
   * song simply lets the win sequence proceed, exactly as an
   * interruption during the narration already does. */
  var stillTenMomentWait = null; /* the outstanding moment wait,
                                  * kept so a return to the page can
                                  * release it (see below) */
  function stillTenMoment(handle) {
    if (!handle) return Promise.resolve();
    return new Promise(function (resolve) {
      var finished = false;
      var wait = { finish: finish, until: Date.now() + 2500 + 4940 + 1000 };
      function finish() {
        if (finished) return;
        finished = true;
        if (stillTenMomentWait === wait) stillTenMomentWait = null;
        resolve();
      }
      stillTenMomentWait = wait;
      setTimeout(finish, 2500 + 4940 + 1000);
      handle.promise.then(function (started) {
        if (!started) { finish(); return; }
        (function poll() {
          if (finished) return;
          if (!questAudio.stillTenPlaying()) { finish(); return; }
          setTimeout(poll, 100);
        })();
      }, finish);
    });
  }

  /* Return liveness for the moment wait: every release above is
   * a timer or an audio promise, and a page left idle with the
   * win sequence parked here can lose all of them (iOS discards
   * a backgrounded page's timers and audio), stranding the
   * solved board before the celebration even begins. On return,
   * release the wait if the song has stopped or its bound has
   * lapsed; a song still sounding inside its bound keeps its
   * moment, with one re-check armed by the return itself at the
   * bound, so the win sequence can never wait past it. */
  function reviveStillTenMoment() {
    var wait = stillTenMomentWait;
    if (!wait) return;
    if (Date.now() >= wait.until || !questAudio.stillTenPlaying()) {
      wait.finish();
      return;
    }
    setTimeout(function () {
      if (stillTenMomentWait === wait) wait.finish();
    }, wait.until - Date.now() + 250);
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

  /* Missing-controller celebration: the shared, self-contained
   * illustrated fallback (celebration-fallback.js; the reserve in
   * quest-celebration.js covers its own absence). It celebrates
   * every win — including wins without a receipt id, which get
   * the illustrated beat and simply have no receipt to settle —
   * and its handle is bound to this quest: starting a new
   * problem or advancing the review cancels it, so it can never
   * leave a stale overlay or settle a receipt late. */
  var fallbackCelebration = null;
  function cancelFallbackCelebration() {
    if (!fallbackCelebration) return;
    var handle = fallbackCelebration;
    fallbackCelebration = null;
    handle.cancel();
  }
  function presentRequired(info) {
    if (!celebration) {
      cancelFallbackCelebration();
      var FB = window.CelebrationFallback;
      var QC = window.QuestCelebration;
      var presentFb = FB && FB.present
        ? function (opts) { return FB.present(document, opts); }
        : QC && QC.presentFallback
          ? function (opts) { return QC.presentFallback(document, opts); }
          : null;
      if (!presentFb || !celebrateBanner) {
        /* No illustrated fallback code survived at all: never
         * trap continuation behind an unsettled receipt. Settle
         * after the same bounded beat the old path used; the
         * timer is bound to this quest and cancelled with it. */
        if (!info.id || !powerTen) return Promise.resolve();
        var failsafe = { promise: Promise.resolve(), cancel: null };
        var timer = setTimeout(function () {
          if (fallbackCelebration === failsafe) fallbackCelebration = null;
          powerTen.finishPresentation(info.id, 'fallback');
        }, 500);
        failsafe.cancel = function () { clearTimeout(timer); };
        fallbackCelebration = failsafe;
        return failsafe.promise;
      }
      var handle = presentFb({ banner: celebrateBanner,
        before: celebrateBanner.querySelector('.victory-shelf'),
        achievement: info.achievement || null, theme: theme,
        still: reducedMotion() });
      fallbackCelebration = handle;
      return handle.promise.then(function (status) {
        if (fallbackCelebration === handle) fallbackCelebration = null;
        if (status === 'fallback' && info.id && powerTen) {
          powerTen.finishPresentation(info.id, 'fallback');
        }
      });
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
    /* Warm the celebration song during the win sequence, so
     * the controller's attempt at the performance can start
     * without a wait. Warming never claims its exercise slot. */
    if (questAudio.warmLookAgain) questAudio.warmLookAgain();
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
    setCaption(captionLines);
    /* No visible celebratory words at all — not "You did it!",
     * "You guessed it!" or even "SUPER!": celebrations are
     * entirely nonverbal, so the cheer stays empty and hidden for
     * every win (Super included) and no space is ever held for it.
     * The spoken victory narration still says it out loud. */
    cheerEl.textContent = '';
    cheerEl.hidden = true;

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
    await (window.RoadTransit && RoadTransit.boundedFinished
      ? RoadTransit.boundedFinished(anim, dur + 350)
      : anim.finished.catch(function () {}));
    {
      flyer.remove();
      renderEquation(); // swaps "?" for the answer with a pop
      // Keep the existing prediction bonuses and special celebrations.
      // Ordinary wins get a stunt in their victory card.
      if (prediction || powerChallenge) {
        starBurst(26 + (prediction ? P.extraStars(prediction.proportion) : 0) + (prediction && prediction.super ? 26 : 0),
          prediction && prediction.super ? TREASURE_CHARS : undefined);
      }
    }
    } else {
      renderEquation();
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
    /* Otherwise the celebration song is the victory music,
     * starting with the stage performance after collection
     * arrival — see present below. */
    // The banner sits right under the sticky equation bar, in their
    // face: big cheer plus a big pulsing New Mystery button — the same
    // treatment Addition Quest has.
    if (celebrateBanner) { celebrateBanner.hidden = false; celebrateBanner.classList.add('show'); }
    newMysteryBtn.hidden = false;
    newMysteryBtn.disabled = false;
    newMysteryBtn.classList.add('show');
    /* One forward choice only: Next. There is no banner mode
     * switch — Super Mystery is entered solely as the pattern
     * fork's chest stamp choice, and the completed exercise's
     * mode is consumed here, so the single Next after any win
     * (Super included) leads onward in ordinary mode. The two
     * switch buttons stay hidden and disabled; power-of-ten
     * re-shows them only as decorated pattern stamp choices
     * when a genuine fork is on offer. */
    chosenMode = 'normal';
    if (superMysteryBtn) {
      superMysteryBtn.hidden = true;
      superMysteryBtn.disabled = true;
      superMysteryBtn.classList.remove('show');
    }
    if (normalMysteryBtn) {
      normalMysteryBtn.hidden = true;
      normalMysteryBtn.disabled = true;
      normalMysteryBtn.classList.remove('show');
    }
    var collectionReady = (win && powerTen)
      ? powerTen.presentWin(win, (prediction && prediction.super) ? superChestEl : eqQ)
      : Promise.resolve();
    var ready = winKind === 'super'
      ? Promise.all([collectionReady, new Promise(function (resolve) { setTimeout(resolve, 1700); })])
      : collectionReady;
    presentRequired({ id: win && win.id, kind: winKind, theme: theme,
      finalCelebration: true,
      ready: ready, priority: !!(win && (win.completion || win.discovery)), lifeGen: lifeGen,
      math: { a: solution.a, b: solution.b, op: pair ? pair.sign() : "−", answer: answer },
      achievement: win ? win.achievement : null,
      personality: powerQuiet ? 'triumphant' : undefined });
    /* Look Again, the celebration song: attempted once for
     * this exercise, through the celebration controller's
     * single shared hook. This presentation is the final
     * celebration (finalCelebration above), so the song is
     * its only music — no synthesized motif, no seasonal
     * slot — and the attempt starts with the stage
     * performance, over the finished board and the
     * celebration display. Fire-and-forget: the win
     * sequence never waits on it, and a song that cannot
     * start is skipped silently. (Replays of an already
     * committed win and pattern-milestone re-presentations
     * never reach this call — they present through
     * presentCommitted / showJourney, not showVictory.) */
    if (celebration && celebration.playCelebrationSong) {
      celebration.playCelebrationSong();
    }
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
   * into the equation after the remaining attempt treasures
   * converge onto it in the dialog, and the remaining moves then
   * play themselves, quickly but with the full counting, so the
   * child watches the maths check the guess. Three tries belong
   * to the exercise: an incorrect submission dims one treasure
   * (right to left), clears the entered answer, and speaks/shows
   * the exact remaining-tries phrase; after the third the
   * keypad hides and Back is emphasised, and Back removes
   * I know! until a successful move replenishes three same-type
   * treasures (or supported moves complete the exercise). */
  function sleep(ms) {
    return new Promise(function (res) { setTimeout(res, ms); });
  }

  /* Solve clarity: the two routes, derived from the same state
   * the controls themselves use — never a parallel state machine.
   * Structural eligibility (does this route exist on this problem?)
   * is split from temporary locks (animating, voices loading,
   * keypad open): a temporarily locked route
   * stays geometrically present but disabled/muted, so nothing
   * jumps; a structurally absent route (guided-only, hidden
   * objects, Power, solved, auto-completing, entry presentations)
   * shows no invitation at all. */
  function ordinarySolving() {
    return !!solution && !solved && !superHidden && !autoCompleting && !prediction &&
      !(powerTen && powerTen.active()) &&
      !(powerTen && (powerTen.awaitingPresentation() || powerTen.reviewPending())) &&
      !patternEntry && movesRemain();
  }
  function predictRouteShown() {
    refreshProfile();
    /* Exhausted and awaiting a successful move: I know! (and
     * the "or") are removed entirely, exactly as in guided-only
     * play — Tap to move remains. It returns, replenished, only
     * when a mathematical move succeeds. */
    return ordinarySolving() && profile.mentalAnswer && !prediction &&
      !attemptAwaitingMove();
  }
  function stepRouteShown() {
    return ordinarySolving();
  }

  function canPredict() {
    refreshProfile();
    /* Mental-answer entry is a profile capability: when it is off
     * (Aliya) there is no guess to make — the "?" stays a plain
     * answer placeholder, the keypad never opens, and no prediction
     * reward path can trigger. Exhausted-awaiting-move also
     * removes the route: no reopening the exhausted dialog. */
    return !(powerTen && powerTen.active()) && profile.mentalAnswer && !!solution && !solved && !animating && clipsReady && !keypadOpen &&
      !autoCompleting && !prediction && !evaluatingGuess &&
      !attemptAwaitingMove() &&
      movesRemain();
  }

  function updatePredictionControl() {
    /* The "?" always renders the simple way: a plain placeholder,
     * never a control. I know! is the one answer-entry button. */
    updateSolveRoutes(canPredict());
  }

  /* Paint the route labels from current state. The I know! button
   * is the one answer control; the "?" beside it is a plain
   * placeholder in every state, so there is exactly one target
   * for the keypad. */
  function updateSolveRoutes(predictOk) {
    var showKnow = predictRouteShown();
    var showStep = stepRouteShown();
    if (iKnowBtn) {
      iKnowBtn.hidden = !showKnow;
      iKnowBtn.disabled = !predictOk;
      iKnowBtn.setAttribute('aria-label', 'I know! Enter your answer');
    }
    if (routeStepEl) {
      routeStepEl.hidden = !showStep;
      routeStepEl.classList.toggle('route-muted',
        animating || !clipsReady || keypadOpen);
    }
    if (routeOrEl) routeOrEl.hidden = !showKnow;
  }

  /* ---- attempt treasures: exercise-scoped state ----
   * Rolled lazily on first keypad open for an exercise (guided,
   * Power-lesson and display paths never roll), persisted in
   * sessionStorage by exercise id under the environment+profile
   * scope, and restored verbatim on resume/reload. Closing,
   * reopening and inspecting keep the same treasure type,
   * remaining tries and feedback voice; submitted wrong answers
   * clear at once. Back/Peek at exhaustion removes I know!
   * until the next successful move replenishes three same-type
   * treasures; moves after one or two wrong tries replenish
   * nothing. Only a genuinely new exercise (new id) rerolls.
   * Without a committed exercise id the state is in-memory for
   * this problem only. */
  function attemptScopeKey() {
    try {
      return window.QuestProfiles
        ? QuestProfiles.storageKeyFor(location.pathname) + ':' + profileName
        : 'quest-profile:/:' + profileName;
    } catch (e) { return 'quest-profile:/:' + profileName; }
  }
  function attemptStorageKey() {
    return exercise && exercise.id
      ? 'mathachoo:attempts:' + attemptScopeKey() + ':' + exercise.id
      : null;
  }
  /* ---- durable mirrors of the exercise-scoped records ----
   * The attempt and board records below live in sessionStorage,
   * but iOS discards backgrounded tabs wholesale — session
   * storage included — so a game left open and returned to lost
   * them along with the journey. Each record is therefore also
   * mirrored into localStorage under a 'mathachoo:durable:'
   * prefix while its exercise is unfinished (the journey mirror
   * in power-of-ten.js follows the same rule), and a load falls
   * back to the mirror when the session copy is gone. Mirrors
   * are cleared and pruned with their session records, so a
   * completed exercise leaves nothing behind in either store
   * and never resurrects. */
  function durableRecordKey(key) { return 'mathachoo:durable:' + key; }
  function mirrorRecord(key, value) {
    try { localStorage.setItem(durableRecordKey(key), value); } catch (e) {}
  }
  function clearDurableRecord(key) {
    try { localStorage.removeItem(durableRecordKey(key)); } catch (e) {}
  }
  function readRecord(key) {
    try {
      var value = sessionStorage.getItem(key);
      if (value != null) return value;
    } catch (e) {}
    try { return localStorage.getItem(durableRecordKey(key)); }
    catch (e) { return null; }
  }
  function persistAttemptState() {
    var key = attemptStorageKey();
    if (!key || !attemptState) return;
    try {
      var attemptValue = JSON.stringify(attemptState);
      sessionStorage.setItem(key, attemptValue);
      mirrorRecord(key, attemptValue);
      /* Prune other exercises' attempt states in this scope: the
       * current exercise is the only one that can resume. */
      var prefix = 'mathachoo:attempts:' + attemptScopeKey() + ':';
      var stale = [];
      for (var i = 0; i < sessionStorage.length; i++) {
        var k = sessionStorage.key(i);
        if (k && k.indexOf(prefix) === 0 && k !== key) stale.push(k);
      }
      stale.forEach(function (k) {
        sessionStorage.removeItem(k);
        clearDurableRecord(k);
      });
    } catch (e) {}
  }
  function loadAttemptState() {
    var key = attemptStorageKey();
    if (!key) return null;
    try {
      return P.validateAttemptState(JSON.parse(readRecord(key)));
    } catch (e) { return null; }
  }

  /* ---- board progress: moves within the active exercise ----
   * The journey persists the exercise itself in sessionStorage,
   * but the moves a child had already made on it lived only in
   * memory: any reload — the browser discarding a tab that sat
   * idle, a crash, a stale-tab heal — resumed the same exercise
   * at its first state, undoing every move. The played move
   * amounts now persist in sessionStorage by exercise id under
   * the same environment+profile scope as the attempt state,
   * mirrored durably alongside it (see the durable-mirror note
   * above: a discarded tab takes the session with it, so the
   * mirror is what a return after that discard restores from),
   * and a resume replays them silently over the freshly solved
   * solution — states are a pure function of the move amounts —
   * so the board returns exactly as it was left. Nothing is
   * re-committed on restore: commitSolvedExercise fires only on
   * the live move that actually solves, and a solved exercise's
   * record is cleared rather than saved, so a completed exercise
   * never resurrects and no reward is ever duplicated. */
  function boardStorageKey() {
    return exercise && exercise.id
      ? 'mathachoo:board:' + attemptScopeKey() + ':' + exercise.id
      : null;
  }
  function persistBoardProgress() {
    var key = boardStorageKey();
    if (!key || !solution) return;
    try {
      if (stepIndex <= 0) {
        sessionStorage.removeItem(key);
        clearDurableRecord(key);
        return;
      }
      var boardValue = JSON.stringify({
        moves: solution.moves.slice(0, stepIndex) });
      sessionStorage.setItem(key, boardValue);
      mirrorRecord(key, boardValue);
      /* Prune other exercises' board records in this scope: the
       * current exercise is the only one that can resume. */
      var prefix = 'mathachoo:board:' + attemptScopeKey() + ':';
      var stale = [];
      for (var i = 0; i < sessionStorage.length; i++) {
        var k = sessionStorage.key(i);
        if (k && k.indexOf(prefix) === 0 && k !== key) stale.push(k);
      }
      stale.forEach(function (k) {
        sessionStorage.removeItem(k);
        clearDurableRecord(k);
      });
    } catch (e) {}
  }
  function clearBoardProgress() {
    var key = boardStorageKey();
    if (!key) return;
    try { sessionStorage.removeItem(key); } catch (e) {}
    clearDurableRecord(key);
  }
  /* Replay a resumed exercise's persisted moves over the fresh
   * solution and leave stepIndex on the restored state. Any
   * inconsistency (short/corrupt storage, a move that no longer
   * fits) discards the whole record and starts the exercise
   * clean rather than restoring a half-valid board. */
  function restoreBoardProgress() {
    var key = boardStorageKey();
    if (!key || !solution) return false;
    var saved = null;
    try { saved = JSON.parse(readRecord(key)); } catch (e) {}
    if (!saved || !Array.isArray(saved.moves) || !saved.moves.length) return false;
    /* An inverse pair's second stage is the other operation on
     * this page: replay by the exercise's own operation, not the
     * page's. An addition stage transfers source to destination;
     * a cancellation stage cancels from both sides. Ordinary
     * exercises always match the page operation, so the addition
     * branch here is inverse-only. */
    var addPair = !!(exercise && exercise.inverse &&
      exercise.operation === 'addition');
    for (var i = 0; i < saved.moves.length; i++) {
      var cur = solution.states[i];
      var amount = saved.moves[i];
      var fits = !!cur && Number.isInteger(amount) && amount >= 1 &&
        (addPair ? amount <= cur[solution.sourceSide]
                 : (amount <= cur.right && amount <= cur.left));
      if (!fits) {
        solution = (exercise && exercise.inverse && inverse)
          ? inverse.solve(exercise) : E.solve(solution.a, solution.b);
        stepIndex = 0;
        clearBoardProgress();
        return false;
      }
      solution.moves[i] = amount;
      if (addPair) {
        var next = { left: cur.left, right: cur.right, moved: amount };
        next[solution.sourceSide] = cur[solution.sourceSide] - amount;
        next[solution.destSide] = cur[solution.destSide] + amount;
        solution.states[i + 1] = next;
      } else {
        solution.states[i + 1] = {
          left: cur.left - amount, right: cur.right - amount, removed: amount };
      }
    }
    stepIndex = saved.moves.length;
    return true;
  }
  function ensureAttemptState() {
    if (attemptState) return attemptState;
    attemptState = loadAttemptState();
    if (!attemptState) {
      /* Treasure draw from crypto where available, so it consumes
       * neither problem-generation nor celebration randomness.
       * Voice alternates across exercises (persisted flip, shared
       * across operations in this scope) and then stays fixed for
       * every attempt in the exercise. */
      var r;
      try {
        var buf = new Uint32Array(1);
        window.crypto.getRandomValues(buf);
        r = buf[0] / 4294967296;
      } catch (e) { r = Math.random(); }
      var flipKey = 'mathachoo:attempt-voice-flip:' + attemptScopeKey();
      var flip = false;
      try {
        flip = localStorage.getItem(flipKey) === '1';
        localStorage.setItem(flipKey, flip ? '0' : '1');
      } catch (e) {}
      attemptState = P.createAttemptState(
        P.pickAttemptTreasure(r), flip ? 'boy' : 'girl');
    }
    keypadValue = attemptState.value;
    persistAttemptState();
    return attemptState;
  }
  function syncAttemptValue() {
    if (!attemptState) return;
    attemptState.value = keypadValue;
    persistAttemptState();
  }
  function attemptAwaitingMove() {
    return P.attemptAwaitingMove(attemptState);
  }
  /* A successful mathematical move (accepted, landed, phase
   * settled ready) replenishes an exhausted-awaiting exercise:
   * three coloured treasures of the same type and I know!
   * returns usable. Blocked taps never reach here, auto/Power
   * moves never call it, and a solving move leaves victory to
   * proceed with no I know!. */
  function replenishAttemptsAfterSuccessfulMove() {
    if (!attemptState || solved) return;
    if (P.replenishAttemptsAfterMove(attemptState)) {
      keypadValue = '';
      persistAttemptState();
      renderAttemptState();
      updatePredictionControl();
    }
  }
  function renderAttemptState() {
    if (attemptView && attemptState) attemptView.render(attemptState);
    if (keypadSheet) {
      keypadSheet.setAttribute('aria-label',
        attemptState && P.attemptsRemaining(attemptState) <= 0
          ? 'Your tries' : 'Enter your answer');
    }
  }

  function renderKeypad() {
    if (!keypadEquation) return;
    /* The keypad equation is the main equation, same styling and
     * place-value colours; entered digits replace the question
     * mark inside it. */
    var main = document.querySelector('.eqbar .equation');
    if (main) {
      keypadEquation.innerHTML = main.innerHTML;
      keypadEquation.querySelectorAll('[id]').forEach(function (n) {
        n.removeAttribute('id');
      });
      var knowClone = keypadEquation.querySelector('.i-know');
      if (knowClone) knowClone.remove();
      var q = keypadEquation.querySelector('.q');
      if (q) {
        /* Keypad clone only: the entered digits get their own span
         * and a speaker button sits inside the answer box, right of
         * the digits, so the child can hear the number they typed
         * without submitting it. With no digits the speaker takes
         * no space at all (display:none via the empty class), so
         * the box sits tight around the ? and grows naturally when
         * digits and the speaker appear. The button carries no text, so
         * q.textContent still reads as exactly the digits (or ?).
         * The main equation's .q is never touched here and stays a
         * plain placeholder. */
        q.textContent = '';
        var digitsSpan = document.createElement('span');
        digitsSpan.className = 'keypad-answer-digits';
        digitsSpan.textContent = keypadValue === '' ? '?' : keypadValue;
        q.appendChild(digitsSpan);
        var speakerBtn = document.createElement('button');
        speakerBtn.type = 'button';
        speakerBtn.className = 'keypad-answer-speaker';
        speakerBtn.setAttribute('aria-label', 'Say the number aloud');
        speakerBtn.innerHTML = iconHtml('controls/speak');
        if (keypadValue === '') {
          speakerBtn.classList.add('keypad-answer-speaker-empty');
          speakerBtn.tabIndex = -1;
          speakerBtn.setAttribute('aria-hidden', 'true');
        }
        if (speakerSpeaking && keypadValue !== '') {
          /* Rebuilt mid-utterance: the new button inherits the
           * disabled state until the utterance ends. */
          speakerBtn.disabled = true;
          speakerBtn.setAttribute('aria-disabled', 'true');
        }
        q.appendChild(speakerBtn);
      }
    }
    if (keypadOk) keypadOk.disabled = keypadValue === '';
    renderAttemptState();
  }

  function openKeypad(autoOpen) {
    if (!canPredict()) {
      if (!clipsReady && soundOn) {
        setCaption([{ cls: 'note', text: 'Getting the voices ready…' }]);
      }
      return;
    }
    /* Solving independently closes every song window for this
     * exercise (Matt, 2026-12-24): a sounding opening/move song
     * fades, a still-pending one is aborted and its slot
     * claimed, so no song can start over answer entry. A Super
     * exercise's AUTO-open (autoOpen === true) is not a click
     * to solve independently — the exercise is only just
     * beginning, and its opening song keeps its window. */
    if (autoOpen !== true && questAudio.closeSongWindows) questAudio.closeSongWindows();
    ensureAttemptState();
    keypadValue = attemptState.value;
    renderKeypad();
    keypadOpen = true;
    if (keypadSheet) {
      keypadSheet.hidden = false;
      /* Native modal dialog: the browser top layer lifts the
       * keypad out of .page's stacking context (holiday effects
       * give .page z-index 2, below nav/branding/garland), dims
       * everything behind via ::backdrop and makes it inert.
       * Focus lands on the card; closing restores it to whatever
       * opened the keypad (I know!). Without showModal the sheet
       * is a plain fixed overlay outside .page — [hidden] is the
       * visibility switch either way. */
      if (typeof keypadSheet.showModal === 'function' && !keypadSheet.open) {
        try { keypadSheet.showModal(); } catch (e) {}
        var keypadCard = keypadSheet.querySelector('.keypad-card');
        if (keypadCard && keypadCard.focus) {
          try { keypadCard.focus({ preventScroll: true }); }
          catch (e) { keypadCard.focus(); }
        }
      }
    }
    updateChoiceState();
    updatePredictionControl();
  }

  function closeKeypad() {
    if (convergingGuess) {
      /* Back/Escape/backdrop during the correct-answer treasure
       * beat finishes the beat at once; the correct answer still
       * verifies. It never un-submits or traps the child. */
      if (attemptView) attemptView.cancelConverge();
      return;
    }
    if (!keypadOpen) return;
    keypadOpen = false;
    /* Back/Peek/Escape/backdrop from the exhausted dialog:
     * I know! is removed until a successful move (persisted,
     * so reload-resume keeps it removed). */
    if (attemptState && P.markAttemptAwaitingMove(attemptState)) {
      keypadValue = '';
    }
    syncAttemptValue();
    stopSpeech(); // feedback clip + highlight end with the dialog
    /* Re-enable the controls behind the modal BEFORE closing it:
     * the dialog restores focus to whatever opened it (I know!),
     * which cannot take focus while it is still disabled. */
    updateChoiceState();
    updatePredictionControl();
    if (keypadSheet) {
      if (keypadSheet.open && typeof keypadSheet.close === 'function') {
        try { keypadSheet.close(); } catch (e) {}
      }
      keypadSheet.hidden = true;
    }
    /* Native Escape closes the dialog before this runs, so its
     * focus restoration already failed against the disabled
     * button; restore explicitly when focus fell to the page. */
    if (iKnowBtn && !iKnowBtn.hidden && !iKnowBtn.disabled &&
        (!document.activeElement || document.activeElement === document.body)) {
      try { iKnowBtn.focus({ preventScroll: true }); }
      catch (e) { iKnowBtn.focus(); }
    }
  }

  function keypadPress(d) {
    if (!keypadOpen || evaluatingGuess || convergingGuess) return;
    if (attemptState && P.attemptsRemaining(attemptState) <= 0) return;
    var before = keypadValue;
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
    if (keypadValue !== before && attemptState) {
      /* A genuine edit ends the duplicate-activation guard: the
       * next submission is a new decision, even if the child
       * edits back to the same digits. Editing itself, deletion
       * and navigation never consume a try. */
      attemptState.lastWrongValue = null;
    }
    if (keypadValue !== before && attemptState && soundOn) {
      /* A typed number above the sprite range (201..999) warms
       * its "X hundred" clip in the background, so the speaker
       * tap that follows finds it decoded (loadClip dedups; a
       * clip that has not landed by the tap is silence, never a
       * substitute voice). */
      var typed = P.parseGuess(keypadValue);
      if (typed != null && typed > 200) {
        var warmCtx = ensureAudioCtx();
        if (warmCtx) loadClip(warmCtx, attemptState.voice,
          'hundred-' + Math.floor(typed / 100));
      }
    }
    syncAttemptValue();
    renderKeypad();
  }

  function submitGuess() {
    lastCounting = null; // a guess interrupts the counting sequence
    if (evaluatingGuess || convergingGuess || !keypadOpen) return;
    ensureAttemptState();
    if (P.attemptsRemaining(attemptState) <= 0) return;
    var guess = P.parseGuess(keypadValue);
    if (guess == null) return; // empty/non-guess never consumes a try
    if (P.isCorrect(guess, solution.answer)) onCorrectGuess(guess);
    else onWrongGuess(guess);
  }

  /* First genuine submission at the untouched problem is the
   * Power observation (record() itself is once-only); duplicate
   * activations and later tries never re-record. */
  function recordGuessObservation(correct) {
    if (powerTen && !superMode && stepIndex === 0 && !(pair && inverse.preview)) {
      powerTen.record(solution.a, solution.b, correct);
    }
  }

  /* The typed number flies from the keypad into the equation — the
   * same arc the answer flies at the normal celebration — and only
   * then does the equation show it. */
  async function flyGuessIntoEquation(value, fromRect, fromScrollY) {
    await ensureFocalVisible([eqQ]);
    /* The start rect is captured by the caller BEFORE the modal
     * closes: once hidden, the keypad equation's rect is all
     * zeroes and the number would fly from the page corner.
     * Re-express it in current viewport coordinates in case
     * ensureFocalVisible scrolled meanwhile. */
    var from = fromRect ? {
      left: fromRect.left, width: fromRect.width, height: fromRect.height,
      top: fromRect.top + (fromScrollY || 0) - window.scrollY
    } : (keypadEquation ? keypadEquation.getBoundingClientRect()
                        : { left: 0, top: 0, width: 0, height: 0 });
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
    await (window.RoadTransit && RoadTransit.boundedFinished
      ? RoadTransit.boundedFinished(anim, dur + 350)
      : anim.finished.catch(function () {}));
    flyer.remove();
    eqQ.innerHTML = digitSpans(value);
    eqQ.classList.add('predicted');
    updatePredictionControl();
  }

  /* Super correct guess: the chest remains its own distinct beat
   * after the treasures converge in the dialog. Ordinary correct
   * guesses get no second instant fanfare here — the treasure
   * convergence (with the existing cheer, once) is the immediate
   * celebration, then the answer flies and the moves verify it
   * into the existing victory sequence. */
  function celebratePrediction(proportion, remaining, isSuper) {
    if (isSuper) {
      showGuessCheer(proportion, remaining, isSuper);
      openTreasureChest();
      treasureSound();
      setCaption([{ cls: 'note', text: 'SUPER!', spokenOnly: true }]);
    } else {
      setCaption([]);
    }
  }

  /* The big on-screen cheer for a correct Super guess: a fixed
   * nonverbal pop of glowing stars over the game (pointer-events
   * none, so it can never block a tap) that stays up while the
   * moves check the guess. The word lives only in a
   * screen-reader-only span for the aria-live announcement.
   * Hidden by the final celebration. */
  function showGuessCheer(proportion, remaining, isSuper) {
    if (!guessCheerEl) return;
    guessCheerEl.innerHTML =
      '<span class="guess-cheer-big" aria-hidden="true">' +
        iconHtml('celebrations/glowing-star', 'lt-inline') +
        iconHtml('celebrations/glowing-star', 'lt-after') +
        '</span><span class="guess-cheer-sr">SUPER!</span>';
    guessCheerEl.hidden = false;
    guessCheerEl.classList.toggle('super', !!isSuper);
    guessCheerEl.classList.remove('show');
    void guessCheerEl.offsetWidth; // restart the pop animation
    guessCheerEl.classList.add('show');
    if (guessCheerTimer) clearTimeout(guessCheerTimer);
    // The super cheer stays up through the chest's whole beat, so
    // the star pop is still there while the treasure spills.
    guessCheerTimer = setTimeout(hideGuessCheer, 2400);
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
    convergingGuess = true;
    recordGuessObservation(true);
    var winningProblem = solution;
    var totalMoves = solution.moves.length;
    var remaining, proportion;
    if (strategicMode) {
      // Value remaining, not moves remaining: the number of moves
      // left is unknowable on a branching path, but
      // S_current / S_original is well-defined at every state.
      var rCurrent = solution.states[stepIndex].right;
      proportion = originalR > 0 ? rCurrent / originalR : 1;
      remaining = rCurrent;
      prediction = { answer: value, proportion: proportion, stepsRemaining: remaining, totalMoves: totalMoves, super: superHidden, valueBased: true };
    } else {
      remaining = P.stepsRemaining(totalMoves, stepIndex);
      proportion = P.remainingProportion(totalMoves, stepIndex);
      prediction = { answer: value, proportion: proportion, stepsRemaining: remaining, totalMoves: totalMoves, super: superHidden, valueBased: false };
    }
    /* Immediate celebration, in the dialog: remaining coloured
     * treasures pulse and converge onto the correct answer while
     * the existing cheer sounds once. Dimmed treasures stay put.
     * Then the established sequence takes over unchanged — answer
     * flight, auto-verification, victory, reward 1 at its verified
     * origin — so the payoff reads as one experience. */
    stopSpeech();
    if (keypadFeedback) keypadFeedback.innerHTML = '';
    if (!superHidden) bigCheerSound(proportion);
    renderAttemptState();
    if (keypadFeedback) keypadFeedback.innerHTML = '';
    var answerEl = keypadEquation
      ? keypadEquation.querySelector('.q') : null;
    try {
      if (attemptView) await attemptView.converge(answerEl);
    } finally {
      convergingGuess = false;
    }
    if (solution !== winningProblem) {
      evaluatingGuess = false;
      return;
    }
    celebratePrediction(proportion, remaining, superHidden);
    // Capture the flight's start position while the keypad is
    // still visible, start the flight, then close the modal.
    var flightFrom = keypadEquation ? keypadEquation.getBoundingClientRect() : null;
    var flight = flyGuessIntoEquation(value, flightFrom, window.scrollY);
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
    ensureAttemptState();
    var result = P.recordWrongAttempt(attemptState, value);
    if (!result.consumed) return; // duplicate activation: no try spent
    recordGuessObservation(false);
    /* The entered answer clears at once on every incorrect
     * submission (Matt's device verdict): equation back to ?,
     * OK disabled until new digits, and the cleared entry is
     * what persists, so a submitted wrong answer never
     * reappears on reopen. The keypad stays for the first two
     * incorrect submissions. After the third, renderAttemptState
     * hides the keypad (never disabled keys), keeps the dimmed
     * treasures and phrase over ?, and emphasises Back — the
     * child decides when to leave, and supported moves then
     * complete the exercise. Ordinary and Super share this
     * exactly; Super Back is Peek/reveal. */
    keypadValue = '';
    syncAttemptValue();
    renderKeypad();
    setCaption([{ cls: 'note', text: result.feedback.phrase }]);
    stopSpeech();
    speakAttemptFeedback(result.feedback);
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
   * Entry: only through the pattern fork — the chest stamp choice
   * when "What comes next?" is asked — or as a committed/reserved
   * Super exercise. There is no banner mode switch and the mode
   * never sticks: it belongs to the one exercise that earned it.
   * Peeking is per-problem help, never a mode change. */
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
    if (superPeekBtn) {
      superPeekBtn.innerHTML =
        iconHtml('controls/eyes', 'lt-inline') + 'Peek.';
      superPeekBtn.setAttribute('aria-label', 'Peek at the ' + T.things);
    }
    if (keypadCloseBtn) {
      keypadCloseBtn.innerHTML = '<span class="keypad-back-arrow" aria-hidden="true">\u2190</span>' +
        '<svg class="keypad-return-art" viewBox="0 0 44 26" aria-hidden="true" focusable="false"><use href="#' +
        (theme === 'mermaids' ? 'mermaid-teal' : 'car-gold') + '"></use></svg>';
      keypadCloseBtn.setAttribute('aria-label', superHidden
        ? 'Peek at the ' + T.things : 'Back to the ' + T.things);
    }
    document.body.classList.toggle('super-hidden', superHidden);
    updateChoiceState();
    updatePredictionControl();
  }

  function startSuperMystery() {
    refreshProfile();
    if (!solved || animating || !profile.mentalAnswer ||
        (powerTen && powerTen.reviewPending())) return;
    /* The ONLY way into a Super Mystery: the pattern fork's chest
     * stamp choice, starting the exact pre-drawn problem behind
     * it. There is no standalone banner entry — when no genuine
     * chest choice is on offer this does nothing. Power + transfer
     * obligations are non-optional: startChoice honours a pending
     * Power lesson by reserving the choice across it, and with no
     * choice started there is nothing here that may skip them. */
    if (powerTen && powerTen.startChoice('chest')) return;
    if (powerTen && (powerTen.powerPending() ||
        (powerTen.transferNext && powerTen.transferNext()))) return;
  }

  /* Turn the CURRENT problem super — same numbers, objects hidden,
   * keypad open. Idempotent: newProblem's tail funnels through
   * here for an exercise whose own authorized mode is 'super'
   * (a pattern chest choice, a reservation, a committed resume) —
   * the mode belongs to that exercise, never to the visit. */
  function applySuperToCurrentProblem() {
    refreshProfile();
    if (!solution || solved || superHidden || !profile.mentalAnswer) return;
    if (solution.moves.length === 0) return;
    superMode = true;
    superHidden = true;
    hideTreasureChest(true);
    updateSuperUI();
    setIntroCaption();
    openKeypad(true);
  }

  /* Entry/resume pattern opportunity: fresh entry, quest
   * navigation return, difficulty transition into pattern play,
   * or resume after a completed problem. Restores the actionable
   * building interface with genuine stamp choices; records and
   * celebrates nothing. The board underneath is not a problem to
   * preserve in these flows — choosing starts the exact planned
   * first problem. */
  var patternEntry = false;
  function enterPatternView() {
    patternEntry = true;
    if (document.activeElement && document.activeElement.closest &&
        document.activeElement.closest('.eqbar, .route-step, main')) {
      document.activeElement.blur();
    }
    solved = true;
    updatePredictionControl();
    document.body.classList.add('pattern-entry');
  }

  function showPatternEntry() {
    refreshProfile();
    if (window.__questForward) return false;
    if (!powerTen || !powerTen.entryOpportunity()) return false;
    enterPatternView();
    if (celebrateBanner) {
      celebrateBanner.hidden = false;
      celebrateBanner.classList.add('show');
    }
    cheerEl.hidden = true;
    cheerEl.textContent = '';
    newMysteryBtn.hidden = false;
    newMysteryBtn.disabled = false;
    newMysteryBtn.classList.add('show');
    if (superMysteryBtn && profile.mentalAnswer &&
        superMysteryBtn.dataset.patternStamp) {
      /* Pattern entry only: the button shows solely as the fork's
       * decorated chest stamp choice — never as a standalone
       * Super Mystery entry beside the pattern choices. */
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
   * never an ordinary problem that would let the
   * lesson be deferred by navigation. The frozen pattern and
   * banked collection ride in the banner shelf as usual. */
  function openContinuation(message) {
    solved = true;
    updatePredictionControl();
    celebrateBanner.hidden = false;
    celebrateBanner.classList.add('show');
    cheerEl.textContent = message;
    cheerEl.hidden = !message;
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
  }
  function forwardToOperation(op) {
    disableBannerButtons();
    window.__questForward = op + '-quest.html?theme=' + theme +
      (inverse && inverse.preview ? '&inverse=continue' : '');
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
        // A replayed repair milestone is a pattern activity, not a
        // fresh arithmetic result to review.
        enterPatternView();
        /* No visible "You discovered/completed the pattern!"
         * headline either: the replayed celebration stage itself
         * carries the milestone, nonverbally. */
        openContinuation('');
        presentRequired({ id: presentation.id, kind: 'ordinary', theme: theme,
          achievement: presentation.achievement, priority: true,
          ready: powerTen.presentWin(presentation.replay, null) });
      }
      return true;
    }
    if (journey.active) {
      /* A legacy committed exercise whose mode is null resumes
       * exactly as normal; committed Super is honoured by the
       * existing authorization/resume path. No entry choice. */
      return startRequired();
    }
    if (problem) {
      var done = powerTen.lastCompleted();
      if (done && done.operation === operation) newProblem(done.a, done.b, { display: true });
      openContinuation(journey.obligation && journey.obligation.kind === 'power'
        ? 'Power Mystery time!' : 'Your next mystery is ready.');
      if (powerTen.powerEntry()) {
        // On navigation/resume no additional review tap is owed. A
        // genuine reservation choice gets the existing pattern-only view.
        if (powerTen.plannedChoices()) {
          enterPatternView();
          cheerEl.hidden = true;
          cheerEl.textContent = '';
        }
      } else if (!powerTen.transferEntry()) powerTen.continuationEntry();
      return true;
    }
    /* Nothing outstanding: unresolved legacy choices go back to
     * the landing page for explicit parent resolution; guided
     * challenges off goes to the game list; a disabled page
     * operation or persisted next operation forwards before the
     * entry shows. Outstanding work above is always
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
    openContinuation('');
    var ready = fallback ? Promise.resolve() : powerTen.presentWin(win, eqQ);
    presentRequired({ id: win.id, kind: win.kind, theme: theme, ready: ready,
      fallback: fallback, priority: !!(win.completion || win.discovery), achievement: win.achievement,
      math: window.QuestProgression.completedMath(win, PAGE_OPERATION) });
  }

  function revealSuperObjects() {
    if (convergingGuess) {
      if (attemptView) attemptView.cancelConverge();
      return;
    }
    if (!superHidden) return;
    if (powerTen) powerTen.assist(exercise && exercise.id);
    // Peeking turns this into an ordinary quest from here on: the
    // normal rewards, the normal "?" and normal play by hand. Nothing
    // is lost for asking for help — the super prize was only for
    // solving without a peek.
    superHidden = false;
    superMode = false;
    /* Peeking reveals the objects for supported completion; the
     * exercise's attempt treasures and remaining tries carry over
     * unchanged — exhausted stays exhausted. */
    hideTreasureChest(true);
    closeKeypad();
    updateSuperUI();
    var st = solution.states[stepIndex];
    renderSide('left', st.left, true);
    renderSide('right', st.right, true);
    layoutPools(false);
    renderNextMove();
    refreshChoices();
    setCaption([]);
    updatePredictionControl();
  }

  /* ---------- problem lifecycle ---------- */
  function syncUrl() {
    var q = '?theme=' + theme + (inverse ? inverse.query : '');
    var powerStage = powerChallenge ? 'challenge' : powerFollowUp ? 'follow-up' : null;
    try { history.replaceState(powerStage ? { powerStage: powerStage } : null, '', q); } catch (e) {}
  }

  /* No persistent instruction caption: the numbers, objects and
   * controls carry the problem. Clearing here also removes the
   * transient loading caption once the voices are ready. */
  function setIntroCaption() {
    setCaption([]);
  }

  function newProblem(a, b, opts) {
    if (animating) return false;
    opts = opts || {};
    var requestedMode = opts.mode || chosenMode;
    if (b === 0) requestedMode = 'normal';
    var authorized = powerTen && !opts.display
      ? powerTen.authorize(a, b, Object.assign({}, opts, { mode: requestedMode })) : null;
    if (powerTen && !opts.display && !authorized) return false;
    if (pair && !opts.inPlace) {
      pair.remove();
      pair = null;
    }
    exercise = authorized;
    committedWin = null;
    if (authorized && (opts.resume || opts.choice || opts.reserved ||
        opts.powerChallenge || opts.powerFollowUp)) chosenMode = authorized.mode || 'normal';
    if (opts.powerChallenge || opts.powerFollowUp) chosenMode = 'normal';
    /* A fresh problem's focal point is the top equation; if the
     * child is scrolled down from the last celebration, frame it. */
    if (!opts.inPlace && window.scrollY > 40 && !(opts && opts.powerChallenge)) {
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
    hideTreasureChest(true);
    stopSpeech();
    /* Warm the celebration song from the exercise's start, not
     * only at celebrate(): the move songs warm during the move,
     * and a first exercise whose Look Again fetch/decode only
     * begins at the win raced (and lost to) its own celebration.
     * Scoping first, so the warm checks this exercise's claim;
     * warming never claims the slot and never plays. Display
     * boards are not exercises and skip both. */
    if (!opts.display) {
      if (questAudio.setJingleExercise) questAudio.setJingleExercise(currentExerciseId());
      if (questAudio.warmLookAgain) questAudio.warmLookAgain();
    }
    stopSongDance(); // a new problem ends any previous exercise's beat dance
    // A new problem is a clean slate for prediction too: no remembered
    // guess, no open keypad, nothing auto-playing. Attempt state is
    // the exercise's: a resumed exercise restores its persisted
    // treasures/tries/entry; a genuinely new exercise (or a
    // display/presentation board) starts with none rolled yet.
    prediction = null;
    autoCompleting = false;
    evaluatingGuess = false;
    convergingGuess = false;
    if (attemptView) attemptView.cancelConverge();
    attemptState = opts.display ? null : loadAttemptState();
    keypadValue = attemptState ? attemptState.value : '';
    closeKeypad();
    if (attemptView) {
      attemptView.clear();
      renderAttemptState();
    }
    solution = opts.inPlace ? inverse.solve(authorized) : E.solve(a, b);
    // Reserve the decomposition strip above the left counting lane
    // (the stationary part's bracket rides below the ones row);
    // strip only — subtraction never took the width reservation.
    if (window.QuantityAnnotations && QuantityAnnotations.reserveBoard) {
      QuantityAnnotations.reserveBoard(leftGrid, a, true);
    }
    reserveHistory = CancellationBoard.history();
    corridorExpanded = false;
    corridorRows = 0;
    if (!opts.inPlace) {
      if (corridorEl()) corridorEl().replaceChildren();
      layoutCorridor();
    }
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
    updateSuperUI();
    superCheerTimers.forEach(clearTimeout); superCheerTimers = [];
    cancelFallbackCelebration();
    if (celebration) celebration.cancel();
    if (window.QuestCelebration) QuestCelebration.lifecycle.cancel();
    if (celebrateBanner) {
      celebrateBanner.classList.remove('show');
      celebrateBanner.hidden = true;
    }
    cheerEl.hidden = true;
    hideGuessCheer();
    cheerEl.textContent = '';
    /* A resumed exercise restores its persisted board progress
     * before the first render, so the board paints the state the
     * child left — not the problem's first state. */
    /* Board-progress restore replays moves over a freshly solved
     * solution. An inverse pair owns its lanes' rendering, so for
     * a pair the replay stops at the solution: the mounted pair
     * rebuilds its lanes from the replayed moves below
     * (pair.restoreProgress), keeping controller and lanes in
     * sync. The in-place stage change is not a resume — the
     * second operation starts at its initial state on the
     * existing board, as before. */
    var restoredBoard = false;
    if (opts.resume && !opts.display && !opts.inPlace) {
      restoredBoard = restoreBoardProgress();
    }
    var boardSt = solution.states[stepIndex];
    renderEquation();
    renderSide('left', boardSt.left, !!opts.inPlace);
    renderSide('right', boardSt.right, !!opts.inPlace);
    if (!opts.inPlace) layoutPools(false);
    resetCounting(boardSt.left, boardSt.right);
    if (inverse && authorized && authorized.inverse) {
      strategicMode = true;
      if (opts.inPlace) pair.advance(authorized);
      else pair = inverse.mount(authorized, THEMES[theme], reducedMotion, choiceRowEl);
      if (!opts.inPlace && restoredBoard && pair && pair.restoreProgress) {
        pair.restoreProgress(solution.moves.slice(0, stepIndex));
      }
    }
    setPhase('ready');
    renderNextMove();
    refreshChoices();
    updateChoiceState();
    updatePredictionControl();
    if (opts.display) {
      stepIndex = solution.states.length - 1;
      var st = solution.states[stepIndex];
      solved = true;
      updatePredictionControl();
      renderSide('left', st.left, false);
      renderSide('right', st.right, false);
      layoutPools(false);
      resetCounting(st.left, st.right);
      leftSide.classList.add('done', 'difference-found');
      renderEquation();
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
    } else if (authorized && authorized.mode === 'super' && !authorized.assisted) {
      /* Only this exercise's own authorized mode can turn it
       * super — a pattern chest choice, a reservation, or a
       * committed resume. No visit-level mode leaks in. */
      applySuperToCurrentProblem();
    }
    /* A genuinely new exercise beginning sings the start
     * song once. Excluded: display/presentation boards
     * (opts.display returned above — a replayed win is not a
     * beginning), the guided Power of Ten lesson (its own
     * spoken questions own that moment; Power follow-up
     * practice rounds are ordinary exercises and do sing),
     * and a mid-exercise restore (board progress restored
     * above left stepIndex past the start, and the exercise's
     * claim covers the rest). A restore with NO progress —
     * no board progress restored and no answer entered — is
     * not mid-exercise: the exercise is in its initial state,
     * so its claim resets and it sings on the return as if
     * new (see startExerciseSong). An inverse pair's in-place
     * stage change is a new exercise under its own identity
     * and sings again, like any other new exercise. */
    if (!opts.powerChallenge && stepIndex === 0) {
      startExerciseSong(!!opts.resume && !restoredBoard && !answerEntered());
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
      ? PowerOfTen.ordinaryProblem('cancellation', config.range)
      : E.randomProblem(config.range, undefined, undefined);
    return p && newProblem(p.a, p.b, { announce: announce });
  }

  /* ---------- theme / sound ---------- */
  function setTheme(t, keepProblem) {
    if (animating) return;
    clearCounting(); lastCounting = null;
    theme = THEMES[t] ? t : 'cars';
    if (pair) pair.theme(THEMES[theme]);
    document.body.dataset.theme = theme;
    if (celebration) celebration.themeChanged(theme);
    buildChoices();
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

  /* Initial-presentation gate: static HTML starts .page inert and
   * visibility-hidden (geometry preserved) so no speculative shell
   * or example numbers paint while deferred scripts load. Release
   * only in the synchronous task that resolved the actual entry
   * activity; a forwarding page keeps the gate closed. An init
   * error keeps the gate closed and hands over to the startup
   * guard's recovery surface instead: the speculative shell is
   * not a playable game, and navigation was never gated. */
  function releaseInitialPresentation(force) {
    if (window.__questForward && !force) return;
    document.body.classList.remove('quest-initializing');
    var page = pageEl || document.querySelector('.page');
    if (page) page.removeAttribute('inert');
    window.__questPresentationReady = true;
    if (window.__mathachooStartup) window.__mathachooStartup.ready();
  }

  function init() {
    try {
      initQuest();
    } catch (error) {
      if (window.__mathachooStartup) window.__mathachooStartup.fail(error);
      throw error;
    }
  }

  function initQuest() {
    eqA = $('#eq-a'); eqB = $('#eq-b'); eqQ = $('#eq-q');
    leftNum = $('#left-num'); rightNum = $('#right-num');
    leftGrid = $('#left-grid'); rightGrid = $('#right-grid');
    leftSide = $('#side-left'); rightSide = $('#side-right');
    captionBar = $('#captions');
    nextChip = $('#next-chip');
    newMysteryBtn = $('#new-mystery');
    superMysteryBtn = $('#super-mystery');
    normalMysteryBtn = $('#normal-mystery');
    superFlashEl = $('#super-flash');
    superPeekEl = $('#super-peek');
    superPeekBtn = $('#super-peek-btn');
    cheerEl = $('#cheer');
    celebrateBanner = $('#celebrate-banner');
    pageEl = $('.page');
    choiceRowEl = $('#choice-row');
    iKnowBtn = $('#i-know');
    routeStepEl = $('#route-step');
    routeOrEl = $('#route-or');

    keypadSheet = $('#keypad-sheet');
    keypadEquation = $('#keypad-equation');
    keypadOk = $('#keypad-ok');
    keypadFeedback = $('#keypad-feedback');
    keypadCloseBtn = $('#keypad-close');
    attemptView = P.createAttemptView({
      document: document,
      treasuresEl: $('#attempt-treasures'),
      feedbackEl: keypadFeedback,
      gridEl: $('#keypad-grid'),
      closeBtn: keypadCloseBtn,
      iconHtml: iconHtml,
      reducedMotion: reducedMotion
    });
    guessCheerEl = $('#guess-cheer');
    superChestEl = $('#super-chest');
    superChestMiniEl = $('#super-chest-mini');
    mountChest();

    parseParams();
    /* Learning profile (P2): the first-paint inline script set
     * window.__questProfile ('default' in every environment) before
     * any game script ran; profiles.js turns the name into
     * capabilities. A profile without mental answers starts in
     * normal mode. With
     * no profiles.js (old cached page) the default keeps today's
     * behaviour exactly. */
    profileName = (typeof window.__questProfile === 'string' && window.__questProfile) || 'default';
    refreshProfile();
    if (window.PowerOfTen && window.QuestProfiles && choiceRowEl && superChestEl) {
      var scope = QuestProfiles.storageKeyFor(location.pathname) + ':' + profileName;
      if (inverse && inverse.preview) {
        scope += ':inverse';
        if (inverse.first) {
          /* A fresh entry in a live session restarts the pair:
           * drop the session journey and its durable mirror. But
           * when the session record is already gone — the tab
           * was discarded while the game sat open — the durable
           * mirror is a game in progress returning, not a fresh
           * entry: leave it for PowerOfTen to restore, and the
           * resume below picks the pair up where it was left. */
          try {
            if (sessionStorage.getItem('counting-worlds:' + scope)) {
              sessionStorage.removeItem('counting-worlds:' + scope);
              localStorage.removeItem(
                'mathachoo:durable:counting-worlds:' + scope);
            }
          } catch (e) {}
        }
      }
      powerTen = PowerOfTen.create(choiceRowEl, 'cancellation', {
        keepFinalAnnotations: true,
        gentle: false,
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
        onReviewAdvance: function () {
          // The old performance and its audio must not compete with the
          // new pattern activity. The completed arithmetic stays intact
          // in the DOM, concealed by the existing pattern-entry phase.
          superCheerTimers.forEach(clearTimeout); superCheerTimers = [];
          cancelFallbackCelebration();
          if (celebration) celebration.cancel();
          stopSpeech();
          document.querySelectorAll('.stars, #celebrate-banner .qc-static-fallback')
            .forEach(function (node) { node.remove(); });
          cheerEl.hidden = true;
          cheerEl.textContent = '';
          enterPatternView();
        },
        /* Return liveness: the celebration stage counts as live
         * only while it is actually playing — a controller-local
         * fallback handle is itself a timer beat, never proof of
         * life. When PowerOfTen settles a presentation whose
         * beats died with a backgrounded page, the stale stage is
         * cancelled with it so it cannot linger over the next
         * problem or acknowledge a receipt late. */
        presentationLive: function () {
          var stage = celebration && celebration.stage
            ? celebration.stage() : null;
          return !!(stage && stage.classList &&
            stage.classList.contains('qc-playing'));
        },
        onPresentationRecovered: function () {
          cancelFallbackCelebration();
          if (celebration) celebration.cancel();
        },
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
        reducedMotion: reducedMotion,
        /* Look Again, the celebration song: the controller's
         * playCelebrationSong is the single shared trigger; the
         * transport lives in quest-audio under its own
         * per-exercise claim. */
        celebrationSong: {
          play: function () { return questAudio.playLookAgain(); },
          isPlaying: function () { return questAudio.lookAgainPlaying(); }
        }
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
    soundAllowed = !pcTheme || pcTheme.soundAllowed !== false;
    soundOn = soundAllowed && storedSound !== 'off';
    var soundBtn = $('#sound-toggle');
    if (!soundAllowed && soundBtn) soundBtn.hidden = true;
    updateSoundToggle();
    // The loading gate: the choice buttons stay off the page until the voices
    // have loaded (see startPreloadGate). Muted opens at once — there
    // is no audio to wait for.
    document.body.dataset.audio = soundOn ? 'loading' : 'ready';
    if (!soundOn) clipsReady = true;
    soundBtn.addEventListener('click', function () {
      if (!soundAllowed) return;
      lastCounting = null; // sound change re-establishes the next sequence
      /* Shared model: loading tap hurries (never mutes),
       * unavailable tap retries, ready tap mutes, off tap
       * turns on. Only mute/unmute touch the saved preference. */
      var tap = questAudio.soundTap();
      if (tap === 'hurry' || tap === 'retry') return;
      soundOn = !soundOn;
      store('sound', soundOn ? 'on' : 'off');
      /* Dual-write: the unified Quest crosses pages, so the sound
       * choice must already be right on arrival. */
      try { localStorage.setItem('aq-sound', soundOn ? 'on' : 'off'); } catch (e) {}
      if (!soundOn) {
        stopSpeech();
        stopSongDance(); // muting ends the opening song (via stopSpeech): its dance settles with it, at once
        if (celebration) celebration.cancelAudio();
        // Muting ends the wait: there is no audio to load any more.
        if (!clipsReady) { clipsReady = true; document.body.dataset.audio = 'ready'; updateChoiceState(); renderNextMove(); paintStatus(); }
      }
      else { questAudio.state.audioDegraded = false; questAudio.state.audioDegradedShown = false; questAudio.state.audioNeverStarted = false; resetUnlock(); unlockAudio(); retrySpritesNow(); }
      updateSoundToggle();
    });

    themeControl = window.ThemeSwitch.create(document.querySelector('.theme-switch'), { value: theme, isBusy: function () { return animating || !clipsReady; }, onChange: function (t) { setTheme(t); } });
    newMysteryBtn.addEventListener('click', function () {
      if (animating || !solved || (powerTen && (powerTen.awaitingPresentation() || powerTen.reviewPending()))) return;
      if (pair && exercise.inverse === 1 && continuationProblem()) {
        disableBannerButtons();
        var next = continuationProblem();
        setPhase('restoring');
        pair.restore().then(function () {
          animating = false;
          if (!newProblem(next.a, next.b, { operation: next.operation, mode: 'normal',
              inPlace: true, resume: true, cue: false })) setPhase('complete');
        });
        return;
      }
      if (pair && inverse.preview && exercise.inverse === 2) {
        location.replace('games.html');
        return;
      }
      if (powerTen && powerTen.startChoiceForButton('new')) return;
      if (powerTen && continuationProblem()) { startRequired(); return; }
      newRandomProblem(false);
    });
    if (superMysteryBtn) superMysteryBtn.addEventListener('click', function () {
      if (!animating && solved && !(powerTen && (powerTen.awaitingPresentation() || powerTen.reviewPending()))) startSuperMystery();
    });
    if (normalMysteryBtn) normalMysteryBtn.addEventListener('click', function () {
      if (animating || !solved || (powerTen && (powerTen.awaitingPresentation() || powerTen.reviewPending()))) return;
      /* Pattern fork only: this button carries the star stamp
       * choice when the fork assigns it one. There is no banner
       * "See them" switch back to ordinary play — after a Super
       * exercise the single Next already leads onward in
       * ordinary mode. */
      if (powerTen && powerTen.startChoice('star')) return;
      if (powerTen && continuationProblem()) return;
    });
    if (superPeekBtn) superPeekBtn.addEventListener('click', function () { revealSuperObjects(); });
    // Answer prediction: I know! opens the keypad; the "?" is a
    // plain placeholder. The keypad's own buttons type, confirm
    // and dismiss.
    if (iKnowBtn) iKnowBtn.addEventListener('click', openKeypad);
    var keypadGrid = $('#keypad-grid');
    if (keypadGrid) keypadGrid.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.keypad-key') : null;
      if (b && b.dataset.digit) keypadPress(b.dataset.digit);
    });
    /* Speaker delegation: renderKeypad rebuilds the clone on
     * every keypress, so the listener lives on keypadEquation
     * itself. stopPropagation keeps the tap out of the keypad
     * grid handler and every guess path. */
    if (keypadEquation) keypadEquation.addEventListener('click', function (e) {
      var sp = e.target.closest ? e.target.closest('.keypad-answer-speaker') : null;
      if (!sp) return;
      e.stopPropagation();
      /* A disabled speaker (utterance in flight) fires nothing;
       * speakEnteredNumber's own guard backs this up. */
      if (sp.disabled) return;
      speakEnteredNumber();
    });
    var keypadClose = $('#keypad-close');
    keypadCloseBtn = keypadClose;
    if (keypadClose) keypadClose.addEventListener('click', function () { if (superHidden) revealSuperObjects(); else closeKeypad(); });
    if (keypadSheet) keypadSheet.addEventListener('click', function (e) {
      if (e.target === keypadSheet) closeKeypad();
    });
    /* Native modal dismissal (Escape) closes the dialog without
     * going through closeKeypad; sync the game state. When
     * closeKeypad itself closed it, keypadOpen is already false. */
    if (keypadSheet) keypadSheet.addEventListener('cancel', function (e) {
      /* Escape during the correct-answer treasure beat finishes
       * the beat instead of dismissing mid-celebration. */
      if (convergingGuess) {
        e.preventDefault();
        if (attemptView) attemptView.cancelConverge();
      }
    });
    if (keypadSheet) keypadSheet.addEventListener('close', function () {
      if (keypadOpen) closeKeypad();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && keypadOpen) closeKeypad();
    });
    window.addEventListener('resize', scheduleResize);
    document.addEventListener('visibilitychange', function () { if (document.hidden) { lastCounting = null; stopSpeech(); if (celebration) celebration.cancelAudio(); } else { /* Return from idle: release a final-move song wait whose timers died with the backgrounded page, and let PowerOfTen settle any win presentation or review whose beats died too, so continuation can never stay disabled. */ reviveStillTenMoment(); if (powerTen && powerTen.recoverOnReturn) powerTen.recoverOnReturn(); if (soundOn) { questAudio.state.audioDegradedShown = false; if (questAudio.state.unlockRefused) resetUnlock(); unlockAudio(); retrySpritesNow(); } } });
    window.addEventListener('pagehide', function () { countingToken++; stopSpeech(); stopSongDance(); });
    window.addEventListener('online', function () { if (soundOn) { unlockAudio(); retrySpritesNow(); } });
    // Warm audio on the first tap anywhere, so the choice-button tap
    // that follows is not the first gesture the context ever sees. A
    // refused unlock gets a fresh attempt here, so it may already be
    // running by the time the button is tapped.
    document.addEventListener('pointerdown', function () { if (soundOn) { if (questAudio.state.unlockRefused) resetUnlock(); unlockAudio(); if (!questAudio.state.spritesReady) retrySpritesNow(); } });
    /* Start-song tap-to-end: any button tap while Let's Find
     * Out Why is sounding fades it out (the audio layer gives
     * this song its ~0.4s peter-out) and stops it; it never
     * resumes for that exercise. Capture phase, so the fade
     * begins with the tap itself, before the button's own
     * action runs — a Next tap that begins a new exercise
     * fades the old exercise's song first, and the new
     * exercise's own attempt happens later, in newProblem.
     * (Move taps also reach it via stopSpeech/beginMove;
     * this listener covers every other button — keypad,
     * Peek, Back, banner choices — the same way.)
     * The ONE exemption is the sound toggle, in both of the
     * song's states (Matt, 2026-12-24): while the song is
     * still pending, a toggle tap is a hurry/retry — it must
     * never fade the attempt or claim its slot, or the song
     * it was meant to revive can never load (device: a mute
     * toggle on a still-loading song killed it outright);
     * while the song is sounding, the toggle's own semantics
     * decide — a hurry/retry tap leaves the song and its
     * dance alone (the same exemption the completion dance's
     * stopper gives the toggle in inverse-quest.js), and a
     * genuine mute ends the song through the toggle handler's
     * stopSpeech, which settles the dance there. */
    document.addEventListener('click', function (e) {
      var t = e && e.target;
      if (t && t.closest && t.closest('button') && questAudio.fadeFindOutWhy) {
        if (t.closest('#sound-toggle')) return;
        questAudio.fadeFindOutWhy();
        stopSongDance(); // the tap ends the dance with the song, settling inside its fade
      }
    }, true);

    document.body.dataset.theme = theme;
    buildChoices();
    var direct = inverse && inverse.first && powerTen &&
      inverse.allowed(parentConfig()) &&
      newProblem(PAGE_OPERATION === 'addition' ? 10 : 13, 3, { inverse: 1, mode: 'normal' });
    if (!direct && !showJourney()) {
      if (showPatternEntry()) {
        /* The next board is authorized by the chosen stamp. */
      } else {
        newRandomProblem(false);
      }
    }
    releaseInitialPresentation(false);
    window.addEventListener('pageshow', function (event) {
      if (event.persisted && powerTen) location.reload();
      else if (powerTen && powerTen.recoverOnReturn) {
        reviveStillTenMoment();
        powerTen.recoverOnReturn();
      }
    });


    rememberGridWidths();
    if (soundOn) startPreloadGate();
    if (soundOn && !clipsReady) setCaption([{ cls: 'note', text: 'Getting the voices ready…' }]);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
