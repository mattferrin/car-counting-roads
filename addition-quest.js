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

  var eqA, eqB, eqQ, leftNum, rightNum, leftGrid, rightGrid,
      leftSide, rightSide, captionBar, newMysteryBtn, cheerEl, celebrateBanner, pageEl,
      choiceRowEl, totalBadge,
      keypadSheet, keypadEquation, keypadOk, guessCheerEl,
      superMysteryBtn, normalMysteryBtn, superPeekEl, superPeekBtn, keypadCloseBtn, keypadFeedback,
      superChestEl, superChestMiniEl, superFlashEl,
      iKnowBtn, routeStepEl, routeOrEl;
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
  /* The counting lanes persist; each accepted visible mathematical
   * move starts a fresh trail. Lifecycle cancellation alone does not
   * erase the last completed trail. */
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
   * the denomination is the step size, shown in the caption and
   * bracket, never spoken between numbers. There is no
   * device-speech substitute: a sequence whose recordings are
   * not ready counts visually in silence. */

  /* Fetch + decode every clip in the background; playback uses whatever
   * is ready; a sequence that starts before both voices are
   * ready counts visually in silence. Runs at page
   * load: creating the context then leaves it suspended on iOS, which
   * is fine for decoding — only playing needs the resume a tap gives.
   * Idempotent: loadClip dedups, so calling it again after a transient
   * failure simply retries what is missing. Returns the per-clip
   * promises so the boot gate can wait for them to settle. */
  /* Lazy sprite preload: both voices' number sprites fetch/decode
   * in the background (low priority, after the quest script) and
   * never gate the choice row — a sprite is ~20x the old clip set,
   * so gating on it would tax slow connections. The first move
   * awaits the in-flight sprites for a small bounded grace,
   * then counts that move visually in silence. Silent:
   * decoding a suspended context makes no sound. */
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
   * changed. Now the places stay off the page until the preload
   * settles, then the display transitions (toggle, status and caption
   * all change at once) so it is obvious nobody is waiting any more.
   * A slow or failed load never bricks the game: after
   * PRELOAD_WAIT_MS it opens anyway, degraded, with the words on
   * screen and a retry on the toggle. No audio support, or no fetch,
   * opens at once, silently — there is no substitute voice, and there is
   * nothing to wait for. */
  var preloadGateArmed = false;
  function onClipsReady(ok) {
    if (clipsReady) return;
    clipsReady = true;
    if (!ok) markDegraded();
    document.body.dataset.audio = 'ready';
    updateSoundToggle();
    updateChoiceState();
    paintStatus();
    if (!solved && solution && solution.moves.length > 0 && stepIndex === 0) setIntroCaption();
    // A super problem started before the voices were
    // ready waits for them: open its keypad now that guessing works.
    if (superHidden && !keypadOpen && !solved) openKeypad(true);
  }
  function startPreloadGate() {
    if (preloadGateArmed) return;
    preloadGateArmed = true;
    /* The number sprites lazy-load in the background; the game opens
     * at once and the first counting sequence awaits them bounded,
     * counting visually in silence until they land — never a
     * loading gate on the sprites, and never a substitute voice. */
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
  /* Slice one whole number out of its voice sprite. The sprite
   * buffer is cached under kind+':numbers'; each number's slice is
   * copied once into its own buffer so the existing playback,
   * watchdog and cancellation paths are unchanged. */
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
    /* Whole-number speech emphasizes the whole quantity, not one
     * denomination digit. */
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
  var digitSpans = window.CountingPresentation.digitSpans;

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

  var buildGrid = window.CountingPresentation.buildGrid;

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
  /* Ten in One eligibility, from the move's own CountingPlan:
   * some beat genuinely composes ten ones (a grouping event
   * { type: 'compose', size: 10 } on the destination side) AND
   * the move's FINAL destination quantity is an exact multiple
   * of ten. The final-quantity requirement is what excludes
   * crossing a ten mid-move (8 + 5 passes through 10 on its way
   * to 13 but lands on 13, so nothing is reinforced). An intact
   * ten move (20 -> 30) produces no ones composition at all, and
   * a ten-tens composition is size 100, not 10 — both excluded.
   * Pure over the plan, so the suite can pin the whole table. */
  function tenInOneComposeInPlan(plan, destSide) {
    if (!plan || plan.operation !== 'addition' || !destSide ||
        !plan.end || plan.end[destSide] % 10 !== 0 || plan.end[destSide] <= 0) {
      return false;
    }
    return (plan.beats || []).some(function (beat) {
      return (beat.grouping || []).some(function (g) {
        return g.type === 'compose' && g.size === 10 && g.side === destSide;
      });
    });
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
  function layoutPools(animate, step, durMs, hold) {
    var layout = window.AdditionLayout.plan(solution, step == null ? stepIndex : step);
    var jobs = [];
    ['left', 'right'].forEach(function (side) {
      var grid = side === 'left' ? leftGrid : rightGrid;
      var byId = new Map($all('.obj', grid).map(function (n) { return [Number(n.dataset.id), n]; }));
      /* Hold one side at an earlier step's places: the move preview
       * opens the destination's arrival rows, but the SOURCE
       * survivors must not slide into the departing units' places
       * while those units are still sitting there through
       * anticipation and their counting beats (16 + 57 by 10: the
       * six ones slid up under the departing ten and vanished
       * beneath it, Matt playtest 2026-12-20). Their places stay
       * reserved — departure places, like Explore's — and the
       * settle layout slides them once the travellers have left. */
      var sideLayout = hold && hold.side === side
        ? window.AdditionLayout.plan(solution, hold.step) : layout;
      var positions = sideLayout[side];
      var display = displaySlots(side, positions.length, sideLayout.rows, positions);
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
      var bands = [], hundreds = [];
      var perRow = {};
      display.forEach(function (p) { perRow[p.y] = (perRow[p.y] || 0) + 1; });
      for (var ry = 0; ry < displayRows; ry++) {
        var bandCls = perRow[ry] === 10 ? 'ten' : perRow[ry] ? 'one' : 'empty';
        // A row holding a complete group (a ten) or the ones
        // remainder (a five, complete or in progress) is a group
        // boundary (§8); an empty row is not.
        var row = geometry.rows(ry, 1);
        bands.push({kind: bandCls, box: row});
      }
      // One enclosing outline per complete hundred: the first hundred
      // is rows 0-9, the second rows 10-19, and so on — tens stack
      // from the top in plan order, so a count-derived band always
      // encloses exactly the hundred's objects. Rebuilt on every
      // layout, so the boundary tracks a hundred forming, moving or
      // breaking apart; the ten-bands stay visible inside it, so the
      // constituent rows stay countable.
      for (var hb = 0; hb * 100 + 100 <= positions.length; hb++) {
        var hTop = displaySlot(side, positions.length, sideLayout.rows,
          { x: 0, y: hb * 10 }).y;
        var hBottom = displaySlot(side, positions.length, sideLayout.rows,
          { x: 0, y: hb * 10 + 9 }).y;
        var hundred = geometry.rows(Math.min(hTop, hBottom), 10);
        hundreds.push(hundred);
      }
      window.CountingPresentation.paintGarageDecorations(grid, theme, bands, hundreds);

      positions.forEach(function (pos, posIndex) {
        var n = byId.get(pos.id);
        if (!n) return;
        /* Canonical layout wins over any stale transit fill. */
        if (window.RoadTransit) window.RoadTransit.cancelAnimations(n);
        grid.appendChild(n); // keep DOM order canonical, so slices name the right objects
        var old = n.style.transform;
        var slot = geometry.slot(display[posIndex].x, display[posIndex].y);
        var target = 'translate(' + slot.left + 'px,' + slot.top + 'px)';
        n.style.width = width + 'px'; n.style.height = height + 'px';
        if (n.classList.contains('emoji')) n.style.fontSize = Math.max(10, Math.round(Math.min(width, height) * 0.9)) + 'px';
        n.dataset.x = pos.x; n.dataset.y = pos.y;
        n.style.transform = target;
        if (animate && old && old !== target && n.animate) {
          var flipDur = durMs != null ? durMs : (reducedMotion() ? 100 : (fastSettle ? 120 : 620));
          var flipAnim = n.animate([{ transform: old }, { transform: target }], {
            // durMs is the move timeline's settle budget (the landing
            // FLIP is compressed toward 300 ms); without it the old
            // default stands: 100 ms reduced motion, 120 ms fast
            // settle, 620 ms otherwise.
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
    // The need cue tracks the current state only: a preview layout
    // for the next state clears it (the flying cars own those
    // slots), the settle layout repaints it for the new state.
    if (step == null) paintNeedSlots();
    else $all('.need-slot').forEach(function (node) { node.remove(); });
    roadScene();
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
    if (themeControl) themeControl.refresh();
    if (newMysteryBtn) newMysteryBtn.disabled = animating || !solved ||
      !!(powerTen && (powerTen.awaitingPresentation() || powerTen.reviewPending()));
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

  /* Destination/source roles drive the panel highlighting only;
   * no group names, dots or bigger/smaller labels are shown. */
  function renderSideRoles() {
    if (!solution) return;
    leftSide.classList.toggle('dest', solution.destSide === 'left');
    leftSide.classList.toggle('source', solution.sourceSide === 'left');
    rightSide.classList.toggle('dest', solution.destSide === 'right');
    rightSide.classList.toggle('source', solution.sourceSide === 'right');
  }

  function renderSide(which, value, flash) {
    var T = THEMES[theme];
    var num = which === 'left' ? leftNum : rightNum;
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

  function renderTotal() {
    // The badge must never name the total: the total IS the answer,
    // and naming it would give the prediction away. The lesson — the
    // total never changes as things move over — is in the words.
    totalBadge.textContent = P.TOTAL_BADGE_TEXT;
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
    if (pair) return Array.from({length: st.right}, function (_, i) { return {k: i + 1}; });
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
      if (pair) b.setAttribute('aria-label', pair.label(k));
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

  /* Shared road scene: gate facades over the seam slots, re-synced
   * after every layout because the seam moves as garages grow. */
  function roadScene() {
    if (!window.RoadTransit || !leftGrid || !leftGrid.closest) return null;
    return window.RoadTransit.sceneFor(leftGrid.closest('.quantities'));
  }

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
   * >= 16 ms = one frame). Road travel slowed 1.5x (Matt playtest
   * 2026-12-20: kids must perceive where units are and what they are
   * doing); budgets (tap -> next-tappable, visual only): ones-move
   * <= 1.5 s, ten-move <= 2.0 s, hundred-move <= 2.5 s, a regroup
   * one <= 1.8 s. Ones drive the shared road; tens the same road
   * longer for the bigger convoy; hundreds longer still. One route
   * shape for every move — through the seam arch, no button loop. */
  var PHASES = {
    normal: { signal: 260, telegraph: 300, direct: 900, directTen: 1050, directHundred: 1350, regroupHold: 240, settle: 300, rollStepMin: 50 },
    auto: { signal: 0, telegraph: 140, direct: 660, directTen: 660, directHundred: 660, regroupHold: 140, settle: 140, rollStepMin: 16 },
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
    (window.RoadTransit && RoadTransit.boundedFinished
      ? RoadTransit.boundedFinished(anim, variant.signal + 350)
      : anim.finished.catch(function () {})).then(function () { s.remove(); });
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

  /* Road flight: every real unit drives its own shared-road route —
   * horizontally to its lane (down the left column, up the right),
   * through the seam arch, and into its destination slot — as a
   * bounded convoy inside the existing flight clock. Selection,
   * destination slots and landing are unchanged; only the physical
   * trajectory is the shared renderer's. Returns { finished,
   * duration, delay, anim } — anim is the first unit's animation,
   * which the digit roll is slaved to. Units are left holding their
   * final transforms so the caller can land them from exactly where
   * the road left them. */
  function flyRoad(units, direction, amount, variant) {
    var table = variant || PHASES.normal;
    var dur = flightDurationFor(amount, table);
    var delay = table.telegraph;
    if (!units.length || !window.RoadTransit) {
      return { finished: Promise.resolve(), duration: dur, delay: delay, anim: null };
    }
    var scene = roadScene();
    var portal = scene ? scene.portal(direction) : null;
    var laneX = portal ? portal.x
      : (units[0].from.x + units[0].to.x) / 2;
    /* Departure place marked (Matt playtest 2026-12-20): the places
     * being vacated keep a dashed outline, same language as the
     * destination ring, until every traveller is through the arch —
     * leaving reads as clearly as arriving. Empty outline only. */
    var originRing = null, clearsLeft = units.length;
    if (!reducedMotion()) {
      var ow = Math.max.apply(null, units.map(function (u) { return u.width || 30; }));
      var oLeft = Math.min.apply(null, units.map(function (u) { return u.from.x; })) - ow / 2;
      var oRight = Math.max.apply(null, units.map(function (u) { return u.from.x; })) + ow / 2;
      var oTop = Math.min.apply(null, units.map(function (u) { return u.from.y; })) - 12;
      var oBottom = Math.max.apply(null, units.map(function (u) { return u.from.y; })) + 12;
      originRing = showDestRing(
        { left: oLeft, top: oTop, width: oRight - oLeft, height: oBottom - oTop },
        'origin-ring', glowClassFor(amount));
    }
    var result = window.RoadTransit.animateUnits(units, {
      laneX: laneX,
      portals: portal ? [portal] : [],
      direction: direction,
      duration: dur,
      delay: delay,
      easing: 'ease-in-out',
      onClear: function () {
        if (--clearsLeft <= 0 && originRing) { originRing.remove(); originRing = null; }
      }
    });
    result.finished.then(function () {
      if (originRing) { originRing.remove(); originRing = null; }
    });
    return { finished: result.finished, duration: dur, delay: delay,
             anim: result.anims[0] || null, anims: result.anims };
  }

  /* A few sparkles trail behind a flying group, so the flight reads as
   * magic in motion — only for the big moves; ones stay quiet. The
   * sparkles sample the lead unit's position as it travels the road,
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
    var moveCompleted = false; // accepted + landed; blocked taps return above
    stopSpeech(); // attempt feedback must not talk over the count
    if (questAudio.state.unlockRefused) resetUnlock(); // a fresh tap retries the unlock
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
    /* Ten in One: only a genuine committed player move counts.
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
     * same eligibility — only the flight variant differs. */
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
    var tenInOneMove = !!countPlan && !auto && !powerAmount && !superHidden &&
      tenInOneComposeInPlan(countPlan, dstSide);
    if (tenInOneMove) questAudio.warmTenInOne();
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
      if (countPlan) ensureCountingView().beginMove(countPlan);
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
      /* Source floor height before the preview: the preview layout
       * collapses the source garage to its survivors, but the lifted
       * travellers wait at their original edge rows (below the bottom
       * garage / above the top one) through anticipation and counting
       * beats — outside the garage, over the chips/footer, where on
       * device they read as missing (Matt playtest 2026-12-20, 66+27
       * by 20: second ten nowhere to be seen). Reserve the source
       * floor until settle so waiting travellers stay inside their
       * garage; the settle layout collapses it once they have landed,
       * mirroring Explore's departure places. */
      var srcFloorH = parseFloat(srcGrid.style.height) ||
        srcGrid.getBoundingClientRect().height;
      var wraps = rm ? [] : beatIds.map(function (ids) {
        return liftObjects(srcGrid, ids.length, ids);
      });
      var wrap = wraps[0] || null;
      /* A composition normally withholds the preview so the group
       * does not appear formed before the fuse. But withholding it
       * must never land arrivals on top of survivors. That happens
       * whenever the new rows open where survivors still sit: the
       * BOTTOM garage growing a seam row (50 + 5: five ten rows, no
       * ones row yet, and the staged five lands on the seam row),
       * and equally the TOP garage when it already holds ones —
       * incoming ten rows insert between its tens and its ones
       * row, so without the preview the first arriving ten covers
       * the ones (45 + 39 by 30: yellow row over the five blue
       * ones through the pause, Matt playtest 2026-12-20). Preview
       * anyway whenever an arrival slot coincides with a survivor's
       * current display slot: the survivors slide to their final
       * rows and open the arrival rows, and the group still only
       * forms at the fuse.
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
      /* Arrival slots (display rows) vs survivors' CURRENT display
       * slots (projected at the pre-move count): any coincidence
       * means the withheld preview would cover existing cars. */
      var survivorNow = {};
      displaySlots(dstSide, prevState[dstSide], nextPlan.rows,
        nextPlan[dstSide].filter(function (pos) {
          return !movingSet.has(pos.id);
        })).forEach(function (pos) {
          survivorNow[pos.x + ',' + pos.y] = true;
        });
      var arrivalCoversSurvivor = isComposition && flightSlots.some(
        function (pos) { return survivorNow[pos.x + ',' + pos.y]; });
      if (!isComposition || opensSeamRow || arrivalCoversSurvivor) {
        var srcGridBefore = srcGrid.getBoundingClientRect();
        layoutPools(!rm, stepIndex + 1, undefined,
          { side: srcSide, step: stepIndex });
        /* The preview can push the source garage itself (destination
         * growth above it shifts the seam and the bottom garage
         * down a row). Lifted travellers live in a board overlay at
         * their pre-preview coordinates, so without this they stay
         * behind while their garage — and the held survivors —
         * move, landing the survivors on top of them (57 + 16 by
         * 10: ones slid down over the departing ten). Shift the
         * wrappers by the source grid's own delta so travellers
         * wait in exactly the places they were lifted from. */
        var srcGridAfter = srcGrid.getBoundingClientRect();
        var shiftX = srcGridAfter.left - srcGridBefore.left;
        var shiftY = srcGridAfter.top - srcGridBefore.top;
        if (shiftX || shiftY) {
          wraps.forEach(function (w) {
            if (!w) return;
            w.style.left = (parseFloat(w.style.left) + shiftX) + 'px';
            w.style.top = (parseFloat(w.style.top) + shiftY) + 'px';
          });
          moving.forEach(function (id) {
            var n = srcById.get(id);
            if (n) srcRectById.set(id, n.getBoundingClientRect());
          });
        }
        if (!rm && wraps.length &&
            (parseFloat(srcGrid.style.height) || 0) < srcFloorH) {
          srcGrid.style.height = srcFloorH + 'px';
        }
        dstOrigin = dstGrid.getBoundingClientRect();
        targetRect = QuestGeometry.inViewport(dstGeometry.bounds(
          displaySlots(dstSide, nextState[dstSide], nextPlan.rows, movingSlots)), dstOrigin);
        flightRect = QuestGeometry.inViewport(
          flightGeometry.bounds(flightSlots), dstOrigin);
      }
      /* Frame the transfer itself: preview layout can push the
       * source below the fold at short viewports (17 + 7 at
       * 375x667: the three moving mermaids sat at 661..677 in a
       * 667 viewport through anticipation), and Power framing can
       * leave the destination above it. When source, destination
       * and the flight arc fit together, scroll the minimum that
       * shows all of them — instantly, before ring/signal/beat
       * geometry is read, like ensureCaptionClear. The wrappers
       * are board-relative, so they travel with the page; refresh
       * the viewport-coordinate geometry after scrolling. */
      if (!superHidden && window.innerHeight) {
        var srcRects = wraps.length
          ? wraps.map(function (w) { return w.getBoundingClientRect(); })
          : moving.map(function (id) { return srcRectById.get(id); })
              .filter(Boolean);
        if (srcRects.length && flightRect) {
          var arcLift = 0; /* road route stays inside the union */
          var unionTop = Math.min(flightRect.top - arcLift,
            Math.min.apply(null, srcRects.map(function (r) { return r.top; })));
          var unionBottom = Math.max(flightRect.top + flightRect.height,
            Math.max.apply(null, srcRects.map(function (r) { return r.bottom; })));
          var frameDelta = QuestGeometry.frameScrollDelta(
            unionTop, unionBottom, window.innerHeight, 24);
          if (frameDelta && typeof window.scrollTo === 'function') {
            window.scrollTo(0, window.scrollY + frameDelta);
            dstOrigin = dstGrid.getBoundingClientRect();
            targetRect = QuestGeometry.inViewport(dstGeometry.bounds(
              displaySlots(dstSide, nextState[dstSide], nextPlan.rows, movingSlots)), dstOrigin);
            flightRect = QuestGeometry.inViewport(
              flightGeometry.bounds(flightSlots), dstOrigin);
            moving.forEach(function (id) {
              var n = srcById.get(id);
              if (n) srcRectById.set(id, n.getBoundingClientRect());
            });
          }
        }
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
        /* Fresh destination origin at flight time: the slow
         * counting sequence scrolls the tall stacked garages
         * between anticipation and each beat, and a stale origin
         * lands tens over the counting trail below the garage. */
        var freshOrigin = dstGrid.getBoundingClientRect();
        var beatVariant = !countPlan ? variant : auto
          ? { signal: 0, telegraph: 0, direct: 450, directTen: 450, directHundred: 510 }
          : { signal: 0, telegraph: 0, direct: 660, directTen: 780, directHundred: 1050 };
        var units = [];
        Array.prototype.forEach.call(beatWrap.children, function (node) {
          var slotPos = slotById.get(Number(node.dataset.id));
          if (!slotPos) return;
          var slot = flightGeometry.slot(slotPos.x, slotPos.y);
          var r = node.getBoundingClientRect();
          units.push({
            node: node,
            from: { x: r.left + r.width / 2, y: r.top + r.height / 2 },
            to: { x: freshOrigin.left + slot.left + slot.width / 2,
                  y: freshOrigin.top + slot.top + slot.height / 2 },
            width: r.width
          });
        });
        var flight = flyRoad(units, srcSide === 'left' ? 'down' : 'up',
          ids.length, beatVariant);
        flights.push(flight);
        whooshSound();
        if (ids.length >= 10 && beatWrap.firstChild) {
          trailSparkles([beatWrap.firstChild]);
        }
      }
      if (countPlan) {
        countingView = ensureCountingView();
        countingView.setDirections(countPlan, leftNum, rightNum);
        ensureCaptionClear();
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
          questAudio.beginMove();
        }
        var countingCompleted = await window.CountingPresentation.runMove({
          plan: countPlan,
          mode: countingMode,
          speechEvents: speechEvents,
          isCancelled: function () { return countToken !== countingToken; },
          cancelSpeech: function () { questAudio.stopSpeech(); },
          onSpeechFailure: function () { lastCounting = null; questAudio.markSequenceSpeechFailed(); },
          speak: function (side, count, denomination, voiceOpts, beat) {
            return speakCountWord(side, count, denomination,
              beatObjects[beat.index], beat.celebrateZero[side], voiceOpts);
          },
          onInitial: function (segment) {
            setCaption([]);
            countingView.revealInitial(segment, countPlan);
            /* Selection emphasis lives in preparation (moving
             * objects, tapped button, destination ring, signal)
             * and in this initial counting — starting quantities
             * and the exact moving objects emphasized together.
             * No pairing phase or hold follows: the first beat
             * starts on the next grid pulse, or immediately when
             * the starting pair was already spoken. */
            [leftNum, rightNum].forEach(function (num) {
              num.classList.add('speaking');
            });
            moving.forEach(function (id) {
              var n = srcById.get(id);
              if (n) n.classList.add('speaking');
            });
          },
          onBeat: function (beat, recovering) {
            if (!recovering) setCaption([]);
            startBeatFlight(beat.index);
            /* Both whole quantities change together on the beat,
             * including a composition beat: ten ones are established
             * as the whole quantity first, then the objects fuse. */
            applyRoll(srcSide, beat.after[srcSide]);
            applyRoll(dstSide, beat.after[dstSide]);
            countingView.revealBeat(beat);
            if (!recovering) beatObjects[beat.index].forEach(function (n) {
              n.classList.add('speaking');
            });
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
      /* Landed rects are measured; now cancel the road animations.
       * Their fill-forwards would otherwise override the canonical
       * slot transforms written below and strand the units at
       * route-relative coordinates (device bug 2026-12-20). */
      flights.forEach(function (f) {
        (f.anims || []).forEach(function (anim) {
          if (anim.cancel) anim.cancel();
        });
      });
      if (window.RoadTransit) arrived.forEach(function (n) {
        window.RoadTransit.cancelAnimations(n);
      });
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
      moveCompleted = true;
      var st = solution.states[stepIndex];
      commitSolvedExercise(st);
      /* Persist the board as left (or clear it when this move
       * solved the exercise) so an in-session reload restores
       * these moves instead of restarting the exercise. */
      if (E.isSolved(st, solution)) clearBoardProgress();
      else persistBoardProgress();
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
        if (strategicMode && !E.isSolved(st, solution)) refreshChoices();
      else if (!strategicMode && !E.isSolved(st, solution)) buildChoices(); // guided: the single button shows the NEXT engine move
      if (E.isSolved(st, solution)) {
        solved = true;
        updatePredictionControl();
        setPhase('celebrating');
        /* Power of Ten: ordinary celebration waits for the
         * choreography's finished hook; counting narration would
         * answer the pending question, so it never runs here. */
        if (!powerAmount) {
          /* Final-move Ten in One: attempted at the move
           * moment, exactly like an intermediate move, and the
           * win sequence waits for the song's moment before it
           * begins (see tenInOneMoment). The celebration itself
           * carries no song. */
          if (tenInOneMove) await tenInOneMoment(questAudio.playTenInOne());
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
        if (tenInOneMove) {
          /* Intermediate Ten in One: counting has finished, the
           * fused ten is visibly established (composition settle
           * above), and no speech or celebration music is
           * sounding. Playback never extends the move or delays
           * interaction — it rides along while the child chooses
           * the next move, and fades on that continuation. */
          questAudio.playTenInOne();
        }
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
      if (moveCompleted && !auto && !powerAmount) {
        replenishAttemptsAfterSuccessfulMove();
      }
      // Belt and braces after settle: the counting lines or the
      // celebration banner may have grown or pushed the caption since
      // the move-start check.
      ensureCaptionClear();
    }
  }

  /* The final move's Ten in One moment. The song belongs to
   * the move, not to the celebration: it is attempted in
   * onChoice at the same point an intermediate move plays it
   * (counting finished, the fused ten visibly established),
   * and the win sequence — answer narration, collection, the
   * celebration performance — waits for the song's moment to
   * end before it begins, so the song never overlaps the
   * narration and the celebration that follows is entirely
   * its own. The wait is bounded on every side: a song that
   * cannot start (no handle, or the attempt resolves
   * not-started) releases the win sequence at once; a song
   * that is faded or cancelled (continuation, page hide,
   * mute — the transport's usual interruptions, all of which
   * stop playback) releases it as soon as playback stops; and
   * an absolute bound — the transport's deferral window plus
   * the song's full length plus a grace — caps even a stuck
   * song, so the win can never be held hostage. While the
   * wait runs the move is still animating, so no new problem
   * can begin; an interruption that stops the song simply
   * lets the win sequence proceed, exactly as an interruption
   * during the narration already does. */
  var tenInOneMomentWait = null; /* the outstanding moment wait,
                                  * kept so a return to the page can
                                  * release it (see below) */
  function tenInOneMoment(handle) {
    if (!handle) return Promise.resolve();
    return new Promise(function (resolve) {
      var finished = false;
      var wait = { finish: finish, until: Date.now() + 2500 + 6900 + 1000 };
      function finish() {
        if (finished) return;
        finished = true;
        if (tenInOneMomentWait === wait) tenInOneMomentWait = null;
        resolve();
      }
      tenInOneMomentWait = wait;
      setTimeout(finish, 2500 + 6900 + 1000);
      handle.promise.then(function (started) {
        if (!started) { finish(); return; }
        (function poll() {
          if (finished) return;
          if (!questAudio.tenInOnePlaying()) { finish(); return; }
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
  function reviveTenInOneMoment() {
    var wait = tenInOneMomentWait;
    if (!wait) return;
    if (Date.now() >= wait.until || !questAudio.tenInOnePlaying()) {
      wait.finish();
      return;
    }
    setTimeout(function () {
      if (tenInOneMomentWait === wait) wait.finish();
    }, wait.until - Date.now() + 250);
  }

  /* ---------- celebration ---------- */
  function commitSolvedExercise(st) {
    if (!powerTen || !exercise || committedWin || !E.isSolved(st, solution)) return;
    committedWin = powerTen.commitExercise(exercise.id, {
      operation: exercise.operation, a: solution.a, b: solution.b, answer: st[solution.destSide], remaining: st[solution.sourceSide],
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
    var destNum = solution.destSide === 'left' ? leftNum : rightNum;
    var destSideEl = solution.destSide === 'left' ? leftSide : rightSide;
    destSideEl.classList.add('done');
    var answer = solution.answer;
    var phrase = E.describeCount(answer, false);
    var captionLines = [
      { cls: (solution.destSide === 'left' ? 'left-voice' : 'right-voice') + ' dest-voice', tag: 'Answer', text: 'The answer is ' + phrase + '!', spokenOnly: true }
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
    await (window.RoadTransit && RoadTransit.boundedFinished
      ? RoadTransit.boundedFinished(anim, dur + 350)
      : anim.finished.catch(function () {}));
    {
      flyer.remove();
      renderEquation(); // swaps "?" for the answer with a pop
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
    // face: big cheer plus a big pulsing New Mystery button.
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
      math: { a: solution.a, b: solution.b, op: pair ? pair.sign() : "+", answer: answer },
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
   * objects, Power, solved, auto-completing, entry presentations,
   * exhausted-awaiting-move) shows no invitation at all. */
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
     * page's. A cancellation stage cancels from both sides; an
     * addition stage transfers source to destination. Ordinary
     * exercises always match the page operation, so the
     * cancellation branch here is inverse-only. */
    var cancelPair = !!(exercise && exercise.inverse &&
      exercise.operation === 'cancellation');
    for (var i = 0; i < saved.moves.length; i++) {
      var cur = solution.states[i];
      var amount = saved.moves[i];
      var fits = !!cur && Number.isInteger(amount) && amount >= 1 &&
        (cancelPair ? (amount <= cur.right && amount <= cur.left)
                    : amount <= cur[solution.sourceSide]);
      if (!fits) {
        solution = (exercise && exercise.inverse && inverse)
          ? inverse.solve(exercise) : E.solve(solution.a, solution.b);
        stepIndex = 0;
        clearBoardProgress();
        return false;
      }
      solution.moves[i] = amount;
      var next;
      if (cancelPair) {
        next = { left: cur.left - amount, right: cur.right - amount,
          removed: amount };
      } else {
        next = { left: cur.left, right: cur.right, moved: amount };
        next[solution.sourceSide] = cur[solution.sourceSide] - amount;
        next[solution.destSide] = cur[solution.destSide] + amount;
      }
      solution.states[i + 1] = next;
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
      var sCurrent = solution.states[stepIndex][solution.sourceSide];
      proportion = originalS > 0 ? sCurrent / originalS : 1;
      remaining = sCurrent;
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
    renderSide('left', st.left, false);
    renderSide('right', st.right, false);
    layoutPools(false);
    renderTotal();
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
    if (b === 0 || a === 0) requestedMode = 'normal';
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
    powerFollowUp = !!(opts && opts.powerFollowUp);
    powerChallenge = !!(opts && opts.powerChallenge);
    if (powerFollowUp && powerTen) powerTen.beginTransfer();
    clearCounting(); lastCounting = null;
    if (window.QuantityAnnotations) QuantityAnnotations.clear(document);
    // A new problem is a clean slate for Super Mystery too.
    superMode = false;
    superHidden = false;
    clearRmHold(); // a new problem drops the reduced-motion static highlight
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
    renderSideRoles();
    renderTotal();
    updatePredictionControl();
    if (inverse && authorized && authorized.inverse) {
      strategicMode = true;
      if (opts.inPlace) pair.advance(authorized);
      else pair = inverse.mount(authorized, THEMES[theme], reducedMotion, choiceRowEl);
      if (!opts.inPlace && restoredBoard && pair && pair.restoreProgress) {
        pair.restoreProgress(solution.moves.slice(0, stepIndex));
      }
    }
    setPhase('ready');
    refreshChoices();
    updateChoiceState();
    if (opts.display) {
      stepIndex = solution.states.length - 1;
      var st = solution.states[stepIndex];
      solved = true;
      updatePredictionControl();
      renderSide('left', st.left, false);
      renderSide('right', st.right, false);
      layoutPools(false);
      resetCounting(st.left, st.right);
       (solution.destSide === 'left' ? leftSide : rightSide).classList.add('done');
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
    setIntroCaption();
    if (opts.powerChallenge && powerTen) {
      powerTen.start(PowerOfTen.plan('addition', a, b));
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
      ? PowerOfTen.ordinaryProblem('addition', config.range)
      : E.randomProblem(config.range, undefined, undefined);
    return p && newProblem(p.a, p.b);
  }

  /* ---------- theme / sound ---------- */
  function setTheme(t) {
    if (animating) return;
    clearCounting(); lastCounting = null;
    if (window.QuantityAnnotations) QuantityAnnotations.clear(document);
    theme = THEMES[t] ? t : 'cars';
    if (pair) pair.theme(THEMES[theme]);
    document.body.dataset.theme = theme;
    if (celebration) celebration.themeChanged(theme);
    buildChoices();
    renderSideRoles();
    if (solution) {
      var st = solution.states[stepIndex];
      renderSide('left', st.left, false);
      renderSide('right', st.right, false);
      layoutPools(false);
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
    newMysteryBtn = $('#new-mystery');
    superMysteryBtn = $('#super-mystery');
    normalMysteryBtn = $('#normal-mystery');
    superFlashEl = $('#super-flash');
    superPeekEl = $('#super-peek');
    superPeekBtn = $('#super-peek-btn');
    celebrateBanner = $('#celebrate-banner');
    cheerEl = $('#cheer');
    pageEl = $('.page');
    choiceRowEl = $('#choice-row');
    iKnowBtn = $('#i-know');
    routeStepEl = $('#route-step');
    routeOrEl = $('#route-or');

    totalBadge = $('#total-badge');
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
      powerTen = PowerOfTen.create(choiceRowEl, 'addition', {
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
      try { storedSound = localStorage.getItem('cq-sound'); } catch (e) {}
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
      try { localStorage.setItem('cq-sound', soundOn ? 'on' : 'off'); } catch (e) {}
      if (!soundOn) {
        stopSpeech();
        stopSongDance(); // muting ends the opening song (via stopSpeech): its dance settles with it, at once
        if (celebration) celebration.cancelAudio();
        // Muting ends the wait: there is no audio to load any more.
        if (!clipsReady) { clipsReady = true; document.body.dataset.audio = 'ready'; updateChoiceState(); paintStatus(); }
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
      newRandomProblem();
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
    document.addEventListener('visibilitychange', function () { if (document.hidden) { lastCounting = null; stopSpeech(); if (celebration) celebration.cancelAudio(); } else { /* Return from idle: release a final-move song wait whose timers died with the backgrounded page, and let PowerOfTen settle any win presentation or review whose beats died too, so continuation can never stay disabled. */ reviveTenInOneMoment(); if (powerTen && powerTen.recoverOnReturn) powerTen.recoverOnReturn(); if (soundOn) { questAudio.state.audioDegradedShown = false; if (questAudio.state.unlockRefused) resetUnlock(); unlockAudio(); retrySpritesNow(); } } });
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
    renderSideRoles();
    var direct = inverse && inverse.first && powerTen &&
      inverse.allowed(parentConfig()) &&
      newProblem(PAGE_OPERATION === 'addition' ? 10 : 13, 3, { inverse: 1, mode: 'normal' });
    if (!direct && !showJourney()) {
      if (showPatternEntry()) {
        /* The next board is authorized by the chosen stamp. */
      } else {
        newRandomProblem();
      }
    }
    releaseInitialPresentation(false);
    window.addEventListener('pageshow', function (event) {
      if (event.persisted && powerTen) location.reload();
      else if (powerTen && powerTen.recoverOnReturn) {
        reviveTenInOneMoment();
        powerTen.recoverOnReturn();
      }
    });


    rememberGridWidths();
    if (soundOn) startPreloadGate();
    if (soundOn && !clipsReady) setCaption([{ cls: 'note', text: 'Getting the voices ready…' }]);
  }

  /* Test hook: the rendered suite reads the recorded road-flight
   * animations
   * for the live path. It also
   * unit-tests the pure place-digit roll (rollDigits), reads the
   * per-variant phase table (phases) and checks the destination ring
   * against the shared geometry. startRoll
   * is exposed so the suite can drive the roll's rAF loop against a
   * fake flight clock and pin the telegraph subtraction. */
  if (typeof window !== 'undefined') {
    window.AdditionQuestFlight = { rollDigits: rollDigits, startRoll: startRoll, phases: PHASES, flightDurationFor: flightDurationFor, compositionSizes: compositionSizes, stagingRectFor: stagingRectFor, ringClassFor: ringClassFor, tenInOneComposeInPlan: tenInOneComposeInPlan };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
