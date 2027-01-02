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
  /* Storage & the durable record are single-source in
   * quest-storage.js (QuestStorage.create, twin-controller
   * unification slice 4): the shared functions are bound to the
   * same local names, so no call site changed. The ONE declared
   * parameter is this quest's storage prefix ('cq-'),
   * passed as deps.prefix; the live profile/exercise/solution/
   * stepIndex state arrives through deps accessors closing over
   * THIS controller's own var slots — one slot per variable,
   * never a copy — so the shared key builders always scope to
   * the hosting controller's live exercise, including a hosted
   * inverse stage. restoreBoardProgress stays below: its board
   * reconstruction is a declared twin difference. */
  var questStorage = window.QuestStorage.create({
    prefix: 'cq-',
    profileName: function () { return profileName; },
    exercise: function () { return exercise; },
    solution: function () { return solution; },
    stepIndex: function () { return stepIndex; }
  });
  var store = questStorage.store;
  var read = questStorage.read;
  var mirrorRecord = questStorage.mirrorRecord;
  var readRecord = questStorage.readRecord;
  var durableRecordKey = questStorage.durableRecordKey;
  var clearDurableRecord = questStorage.clearDurableRecord;
  var boardStorageKey = questStorage.boardStorageKey;
  var clearBoardProgress = questStorage.clearBoardProgress;
  var persistBoardProgress = questStorage.persistBoardProgress;
  var attemptStorageKey = questStorage.attemptStorageKey;
  var attemptScopeKey = questStorage.attemptScopeKey;

  /* Leaf DOM/utilities are single-source in quest-dom.js
   * (QuestDom.create, twin-controller unification slice 1): the
   * shared functions are bound to the same local names, so no
   * call site changed. The deps accessors hand the factory this
   * quest's live state (theme symbol, groupRows, caption bar,
   * last-scroll stamp) in the QuestAudio/WinSequence pattern. */
  var questDom = window.QuestDom.create({
    themeLeftSymDatum: function () { return window.ThemeRuntime ? window.ThemeRuntime.sym('ones') : null; },
    groupRows: function () { return groupRows.apply(null, arguments); },
    captionBar: function () { return captionBar; },
    lastUserScrollAt: function () { return lastUserScrollAt; }
  });
  var $ = questDom.$;
  var $all = questDom.$all;
  var el = questDom.el;
  var sleep = questDom.sleep;
  var vibrate = questDom.vibrate;
  var reducedMotion = questDom.reducedMotion;
  var userScrolledRecently = questDom.userScrolledRecently;
  var iconHtml = questDom.iconHtml;
  var iconSpan = questDom.iconSpan;
  var badgeIconHtml = questDom.badgeIconHtml;
  var badgeIconPx = questDom.badgeIconPx;
  var badgeHtml = questDom.badgeHtml;
  var setCaption = questDom.setCaption;
  var setIntroCaption = questDom.setIntroCaption;
  var enteredNumberFrags = questDom.enteredNumberFrags;
  /* The retained-scene write door (quest-dom.js, Stage 2):
   * layout passes write styles, dataset values and child
   * order only when they actually change, so stationary
   * pieces are never dirtied by a pass that leaves them
   * standing where they stood. */
  var setStyle = questDom.setStyle;
  var setData = questDom.setData;
  var retainOrder = questDom.retainOrder;

  /* ---------- themes ---------- */
  /* The worlds' data lives in the theme bundles
   * (theme-bundle-cars.js / theme-bundle-mermaids.js); this
   * table is the shape the controller has always consumed,
   * derived from the bundles' roles — no world literals here
   * (theme-consistency redesign, 2027-01-01). */
  function themeTable(b) {
    b = b || {};
    var nouns = b.nouns || {};
    return {
      label: b.label || '', thing: nouns.thing || '', things: nouns.things || '',
      leftName: 'Ayan', rightName: 'Aliya',
      leftSym: (b.symOnes || {}).id || '', rightSym: (b.symTens || {}).id || '',
      leftColor: b.colorOnes || '', rightColor: b.colorTens || ''
    };
  }
  var THEMES = {
    cars: themeTable(window.ThemeBundles && window.ThemeBundles.cars),
    mermaids: themeTable(window.ThemeBundles && window.ThemeBundles.mermaids)
  };

  /* Storybook scene (A★), one per theme, painted INSIDE each panel
   * behind the grid: a winding dirt path through a meadow for cars,
   * a sandy sea floor with shells, starfish and bubbles for mermaids.
   * Verbatim from the Phase 3 refined concept pages. The SVG stretches
   * with the grid (preserveAspectRatio="none") so it fits R rows. */

  /* ---------- state ---------- */
  var theme = window.__theme || document.body.dataset.theme || null; /* resolver verdict first (theme-consistency redesign); the dataset mirror is the same stamp, and suites simulate first paint by running the resolver itself. NO default world (follow-up, 2027-01-02): with no verdict the slot stays null — the resolver has already forwarded to the gate — and the boot stamps and paints no world that was never chosen. */
  /* Learning profile (P2): resolved in init() from the first-paint
   * window.__questProfile and profiles.js. The default preserves
   * today's behaviour exactly; a profile without mental answers
   * (Aliya) never offers prediction or Super Mystery, and a profile
   * without strategic mode plays guided only. Capabilities are
   * independent of numeric range — no age or level is hardcoded. */
  var profileName = 'default';
  var profile = { mentalAnswer: true, strategic: true, objectives: 'none', theme: null };
  var soundOn = true;
  var soundAllowed = true;
  var questAudio = window.QuestAudio.create({
    isSoundOn: function () { return soundOn; },
    isSoundAllowed: function () { return soundAllowed; },
    updateSoundToggle: function () { return updateSoundToggle.apply(null, arguments); },
    paintStatus: function () { return paintStatus.apply(null, arguments); },
    cancelAttemptFeedback: function () { return cancelAttemptFeedback.apply(null, arguments); },
    clearEmphasis: function () { return clearEmphasis.apply(null, arguments); },
    emphasize: function () { return emphasize.apply(null, arguments); },
    unmuteForSoundTap: function () { unmuteFromSing(); }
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
  var winSeq = window.WinSequence.create({
    isSoundOn: function () { return soundOn; },
    profileName: function () { return profileName; },
    exercise: function () { return exercise; },
    solution: function () { return solution; },
    committedWin: function () { return committedWin; },
    prediction: function () { return prediction; },
    setCommittedWin: function (v) { committedWin = v; },
    stateShape: {
      isSolved: function (st) { return E.isSolved(st); },
      answerOf: function (st) { return st.left; },
      remainingOf: function (st) { return st.right; }
    },
    questAudio: function () { return questAudio; },
    playFragment: playFragment,
    read: read,
    store: store,
    eqQ: function () { return eqQ; },
    celebrateBanner: function () { return celebrateBanner; },
    theme: function () { return theme; },
    celebration: function () { return celebration; },
    powerTen: function () { return powerTen; },
    reducedMotion: reducedMotion,
    showVictory: function () { return showVictory.apply(null, arguments); },
    newProblem: function () { return dealProblem.apply(null, arguments); },
    openContinuation: function () { return openContinuation.apply(null, arguments); },
    completedMath: function (win) { return window.QuestProgression.completedMath(win, PAGE_OPERATION); }
  });
  var narrateVictory = winSeq.narrateVictory;
  var celebrate = winSeq.celebrate;
  var presentRequired = winSeq.presentRequired;
  var presentCommitted = winSeq.presentCommitted;
  var cancelFallbackCelebration = winSeq.cancelFallbackCelebration;
  var commitSolvedExercise = winSeq.commitSolvedExercise;
  /* Little sounds are single-source in quest-sounds.js
   * (QuestSounds.create, twin-controller unification slice 2):
   * bound to the same local names, so no call site changed. The
   * quest-audio transport reaches the factory through the ONE
   * deps.audio() accessor, returning this quest's stable
   * transport bundle (its QuestAudio instance, its
   * ensureAudioCtx and a live soundOn read). */
  var soundTransport = { questAudio: questAudio, ensureAudioCtx: ensureAudioCtx,
    isSoundOn: function () { return soundOn; } };
  var questSounds = window.QuestSounds.create({
    audio: function () { return soundTransport; }
  });
  var blip = questSounds.blip;
  var popSound = questSounds.popSound;
  var boomSound = questSounds.boomSound;
  var whooshSound = questSounds.whooshSound;
  var cheerSound = questSounds.cheerSound;
  var bigCheerSound = questSounds.bigCheerSound;
  var treasureSound = questSounds.treasureSound;
  /* Resize/layout plumbing is single-source in quest-resize.js
   * (QuestResize.create, twin-controller unification slice 3):
   * bound to the same local names, so no call site changed. The
   * get/set deps accessors close over THIS controller's own
   * lastGridWidths / pendingResize / animating / phase var slots
   * — the same slots applyResize (a declared difference, staying
   * below) and paintStatus use directly — so there is one
   * storage slot per variable, never a copy; resizeFrame alone
   * moved into the factory, as only scheduleResize touched it. */
  var questResize = window.QuestResize.create({
    leftGrid: function () { return leftGrid; },
    rightGrid: function () { return rightGrid; },
    getLastGridWidths: function () { return lastGridWidths; },
    setLastGridWidths: function (v) { lastGridWidths = v; },
    getPendingResize: function () { return pendingResize; },
    setPendingResize: function (v) { pendingResize = v; },
    isAnimating: function () { return animating; },
    setAnimating: function (v) { animating = v; },
    getPhase: function () { return phase; },
    setPhase: function (v) { phase = v; },
    pair: function () { return pair; },
    applyResize: function () { return applyResize.apply(null, arguments); },
    updateChoiceState: function () { return updateChoiceState.apply(null, arguments); },
    paintStatus: function () { return paintStatus.apply(null, arguments); }
  });
  var gridWidths = questResize.gridWidths;
  var rememberGridWidths = questResize.rememberGridWidths;
  var flushPendingResize = questResize.flushPendingResize;
  var scheduleResize = questResize.scheduleResize;
  var setPhase = questResize.setPhase;
  /* Attempt-state core is single-source in quest-attempt.js
   * (QuestAttempt.create, twin-controller unification slice 5):
   * bound to the same local names, so no call site changed. The
   * factory reads NO exercise or solution directly: exercise
   * scoping arrives through this controller's own QuestStorage
   * instance (slice 4), and attemptState / keypadValue /
   * attemptView / keypadSheet / powerTen arrive through get/set
   * deps accessors closing over THIS controller's own var slots
   * — one slot per variable, never a copy, never the other
   * quest's instance — so a hosted inverse stage's attempt state
   * is always scoped by the hosting controller's live exercise.
   * P and the QuestStorage instance are stable per page and are
   * passed as values; parentConfig is apply-wrapped. */
  var questAttempt = window.QuestAttempt.create({
    prediction: P,
    storage: questStorage,
    getAttemptState: function () { return attemptState; },
    setAttemptState: function (v) { attemptState = v; },
    getKeypadValue: function () { return keypadValue; },
    setKeypadValue: function (v) { keypadValue = v; },
    getAttemptView: function () { return attemptView; },
    getKeypadSheet: function () { return keypadSheet; },
    getPowerTen: function () { return powerTen; },
    parentConfig: function () { return parentConfig.apply(null, arguments); }
  });
  var ensureAttemptState = questAttempt.ensureAttemptState;
  var loadAttemptState = questAttempt.loadAttemptState;
  var persistAttemptState = questAttempt.persistAttemptState;
  var renderAttemptState = questAttempt.renderAttemptState;
  var syncAttemptValue = questAttempt.syncAttemptValue;
  var attemptAwaitingMove = questAttempt.attemptAwaitingMove;
  var currentExerciseId = questAttempt.currentExerciseId;
  var continuationProblem = questAttempt.continuationProblem;
  var enabledQuestOperations = questAttempt.enabledQuestOperations;
  /* Prediction/guess UI is single-source in quest-prediction.js
   * (QuestPrediction.create, twin-controller unification slice 6):
   * bound to the same local names, so no call site changed. Live
   * solving state arrives through get/set deps accessors closing
   * over THIS controller's own var slots — one slot per variable,
   * never a copy — the PredictionEngine and this controller's
   * QuestAttempt instance (slice 5) are passed as stable values,
   * and controller functions are apply-wrapped in the
   * WinSequence pattern. celebratePrediction deliberately
   * stays in this controller (mirrored): the factory reaches
   * it only through its apply-wrapped dep, so no celebration
   * timing is rewired. onCorrectGuess is the factory's own
   * since slice 12 (its state-shape difference is the
   * remainingOf / getOriginalRemaining parameter pair below).
   * attemptAudioToken moved into the factory, as only
   * the two feedback functions touched it. */
  var questPrediction = window.QuestPrediction.create({
    prediction: P,
    attempt: questAttempt,
    parentConfig: function () { return parentConfig.apply(null, arguments); },
    refreshProfile: function () { return refreshProfile.apply(null, arguments); },
    ordinarySolving: function () { return ordinarySolving.apply(null, arguments); },
    movesRemain: function () { return movesRemain.apply(null, arguments); },
    updateSolveRoutes: function () { return updateSolveRoutes.apply(null, arguments); },
    renderKeypad: function () { return renderKeypad.apply(null, arguments); },
    ensureFocalVisible: function () { return ensureFocalVisible.apply(null, arguments); },
    digitSpans: function () { return digitSpans.apply(null, arguments); },
    playFragment: playFragment,
    stopSpeech: stopSpeech,
    setCaption: setCaption,
    el: el,
    reducedMotion: reducedMotion,
    getSpeechToken: function () { return questAudio.state.speechToken; },
    isSoundOn: function () { return soundOn; },
    getProfile: function () { return profile; },
    getProfileName: function () { return profileName; },
    getSolution: function () { return solution; },
    getPowerTen: function () { return powerTen; },
    getSolved: function () { return solved; },
    getAnimating: function () { return animating; },
    getClipsReady: function () { return clipsReady; },
    getKeypadOpen: function () { return keypadOpen; },
    getAutoCompleting: function () { return autoCompleting; },
    getPrediction: function () { return prediction; },
    getEvaluatingGuess: function () { return evaluatingGuess; },
    getConvergingGuess: function () { return convergingGuess; },
    setEvaluatingGuess: function (v) { evaluatingGuess = v; },
    setConvergingGuess: function (v) { convergingGuess = v; },
    getStrategicMode: function () { return strategicMode; },
    remainingOf: function (st) { return st.right; },
    getOriginalRemaining: function () { return originalR; },
    getSuperHidden: function () { return superHidden; },
    setSuperHidden: function (v) { superHidden = v; },
    setPrediction: function (v) { prediction = v; },
    getKeypadFeedback: function () { return keypadFeedback; },
    bigCheerSound: bigCheerSound,
    celebratePrediction: function () { return celebratePrediction.apply(null, arguments); },
    closeKeypad: function () { return closeKeypad.apply(null, arguments); },
    sleep: sleep,
    updateSuperUI: function () { return updateSuperUI.apply(null, arguments); },
    autoCompleteRemaining: function () { return autoCompleteRemaining.apply(null, arguments); },
    getAttemptState: function () { return attemptState; },
    getKeypadValue: function () { return keypadValue; },
    setKeypadValue: function (v) { keypadValue = v; },
    getSuperMode: function () { return superMode; },
    getStepIndex: function () { return stepIndex; },
    getPair: function () { return pair; },
    getInverse: function () { return inverse; },
    getAttemptView: function () { return attemptView; },
    getExercise: function () { return exercise; },
    getKeypadEquation: function () { return keypadEquation; },
    getEqQ: function () { return eqQ; },
    setLastCounting: function (v) { lastCounting = v; }
  });
  var canPredict = questPrediction.canPredict;
  var independentAnswersEnabled = questPrediction.independentAnswersEnabled;
  var predictRouteShown = questPrediction.predictRouteShown;
  var stepRouteShown = questPrediction.stepRouteShown;
  var updatePredictionControl = questPrediction.updatePredictionControl;
  var submitGuess = questPrediction.submitGuess;
  var onCorrectGuess = questPrediction.onCorrectGuess;
  var onWrongGuess = questPrediction.onWrongGuess;
  var recordGuessObservation = questPrediction.recordGuessObservation;
  var replenishAttemptsAfterSuccessfulMove = questPrediction.replenishAttemptsAfterSuccessfulMove;
  var cancelAttemptFeedback = questPrediction.cancelAttemptFeedback;
  var speakAttemptFeedback = questPrediction.speakAttemptFeedback;
  var flyGuessIntoEquation = questPrediction.flyGuessIntoEquation;
  /* Treasure chest is single-source in quest-chest.js
   * (QuestChest.create, twin-controller unification slice 7):
   * bound to the same local names, so no call site changed —
   * celebratePrediction above and the finish/new-exercise paths
   * call the aliases exactly as before. The chest DOM elements
   * arrive through deps accessors closing over THIS controller's
   * own var slots; the QuestDom helpers are passed as values and
   * showSuperFlash is apply-wrapped; starBurst is the
   * factory's own since slice 12 (markAriaHidden flag).
   * guessCheerTimer and the chest timers moved into the factory
   * (only the chest functions touched them); flashTimer stays a
   * controller slot because showSuperFlash also writes it, so
   * the factory reaches it through the get/set pair below.
   * TREASURE_CHARS and CHEST_SVG are the factory's own
   * constants; TREASURE_CHARS is aliased back here because the
   * win path's falling-wave call still reads it. */
  var questChest = window.QuestChest.create({
    el: el,
    iconHtml: iconHtml,
    iconSpan: iconSpan,
    reducedMotion: reducedMotion,
    markAriaHidden: true,
    showSuperFlash: function () { return showSuperFlash.apply(null, arguments); },
    getSuperChestEl: function () { return superChestEl; },
    getSuperChestMiniEl: function () { return superChestMiniEl; },
    getSuperFlashEl: function () { return superFlashEl; },
    getGuessCheerEl: function () { return guessCheerEl; },
    getFlashTimer: function () { return flashTimer; },
    setFlashTimer: function (v) { flashTimer = v; }
  });
  var mountChest = questChest.mountChest;
  var openTreasureChest = questChest.openTreasureChest;
  var hideTreasureChest = questChest.hideTreasureChest;
  var chestBurst = questChest.chestBurst;
  var starBurst = questChest.starBurst;
  var showGuessCheer = questChest.showGuessCheer;
  var hideGuessCheer = questChest.hideGuessCheer;
  var TREASURE_CHARS = questChest.TREASURE_CHARS;
  /* Keypad + entered-number speaker are single-source in
   * quest-keypad.js (QuestKeypad.create, twin-controller
   * unification slice 8): bound to the same local names, so no
   * call site changed. Live keypad/attempt state arrives
   * through get/set deps accessors closing over THIS
   * controller's own var slots — one slot per variable, never
   * a copy — and every accessor is a direct slot read or write
   * in the same call order and on the same synchronous paths
   * as the mirrored bodies, so no call timing changes by
   * construction. The PredictionEngine, this controller's
   * QuestAttempt (slice 5) and QuestPrediction (slice 6)
   * instances and its QuestAudio transport are stable per page
   * and passed as values; the QuestDom helpers are the same
   * function objects; updateChoiceState is apply-wrapped.
   * speakerSpeaking and speakerAudioToken moved into the
   * factory (only the slice's functions read or wrote them).
   * openKeypad's closeSongWindows call moves verbatim inside
   * the shared body: no jingle semantics change, and the
   * call-site dedup stays slice 11's work. */
  var questKeypad = window.QuestKeypad.create({
    prediction: P,
    attempt: questAttempt,
    predictionUI: questPrediction,
    questAudio: questAudio,
    playFragment: playFragment,
    stopSpeech: stopSpeech,
    ensureAudioCtx: ensureAudioCtx,
    loadClip: loadClip,
    iconHtml: iconHtml,
    enteredNumberFrags: enteredNumberFrags,
    setCaption: setCaption,
    updateChoiceState: function () { return updateChoiceState.apply(null, arguments); },
    isSoundOn: function () { return soundOn; },
    getClipsReady: function () { return clipsReady; },
    getAttemptState: function () { return attemptState; },
    getKeypadValue: function () { return keypadValue; },
    setKeypadValue: function (v) { keypadValue = v; },
    getKeypadOpen: function () { return keypadOpen; },
    setKeypadOpen: function (v) { keypadOpen = v; },
    getEvaluatingGuess: function () { return evaluatingGuess; },
    getConvergingGuess: function () { return convergingGuess; },
    getAttemptView: function () { return attemptView; },
    getKeypadEquation: function () { return keypadEquation; },
    getKeypadSheet: function () { return keypadSheet; },
    getKeypadOk: function () { return keypadOk; },
    getIKnowBtn: function () { return iKnowBtn; }
  });
  var renderKeypad = questKeypad.renderKeypad;
  var openKeypad = questKeypad.openKeypad;
  var closeKeypad = questKeypad.closeKeypad;
  var keypadPress = questKeypad.keypadPress;
  var syncSpeakerButton = questKeypad.syncSpeakerButton;
  var setSpeakerSpeaking = questKeypad.setSpeakerSpeaking;
  var speakEnteredNumber = questKeypad.speakEnteredNumber;
  var answerEntered = questKeypad.answerEntered;
  /* Counting sync is single-source in quest-counting.js
   * (QuestCounting.create, twin-controller unification
   * slice 9): bound to the same local names, so no call site
   * changed. The factory consumes board/geometry ONLY through
   * these deps accessors over THIS controller's own var slots:
   * the counting view is created from this page's own grids
   * and numbers at call time, so no other quest's display
   * geometry is baked in. countingView and countingToken stay
   * THIS controller's var slots (the counting sequences below
   * read and write them directly), reached by the factory
   * through the get/set pairs below — one slot per variable,
   * never a copy. The QuestDom helpers and playFragment are
   * the same function objects, the QuestAudio transport is
   * this controller's stable instance, and popSound is its
   * QuestSounds (slice 2) function. rollDigits stays in this
   * controller as a declared twin difference and calls the
   * shared rollUnit/rollSteps aliases. */
  var questCounting = window.QuestCounting.create({
    $: $,
    $all: $all,
    questAudio: questAudio,
    playFragment: playFragment,
    popSound: popSound,
    isSoundOn: function () { return soundOn; },
    getSilentAuto: function () { return silentAuto; },
    getCountingView: function () { return countingView; },
    setCountingView: function (v) { countingView = v; },
    getCountingToken: function () { return countingToken; },
    setCountingToken: function (v) { countingToken = v; },
    getLeftGrid: function () { return leftGrid; },
    extraBoundaryClass: 'group-boundary--opening',
    getLeftNum: function () { return leftNum; },
    getRightNum: function () { return rightNum; }
  });
  var ensureCountingView = questCounting.ensureCountingView;
  var syncCounting = questCounting.syncCounting;
  var clearCounting = questCounting.clearCounting;
  var resetCounting = questCounting.resetCounting;
  var speakCountWord = questCounting.speakCountWord;
  var rollSteps = questCounting.rollSteps;
  var rollUnit = questCounting.rollUnit;
  var groupRows = questCounting.groupRows;
  var quietBoundaries = questCounting.quietBoundaries;
  var clearBoundaryMarks = questCounting.clearBoundaryMarks;
  var roadScene = questCounting.roadScene;
  var attachWave = questCounting.attachWave;
  /* Status/equation presentation is single-source in
   * quest-status.js (QuestStatus.create, twin-controller
   * unification slice 11): bound to the same local names, so
   * no call site changed — QuestAudio and QuestResize reach
   * updateSoundToggle / paintStatus through their existing
   * apply-wrapped deps. The status/equation state and DOM
   * slots stay THIS controller's var slots, read by the
   * factory through deps getters at call time; $ / iconHtml /
   * the QuestAudio transport are the same objects this
   * controller held, and digitSpans is apply-wrapped. The
   * aq-/cq- sound-key dual-write is NOT here: it lives in
   * initQuest below (a declared difference, untouched). */
  var questStatus = window.QuestStatus.create({
    $: $,
    questAudio: questAudio,
    iconHtml: iconHtml,
    digitSpans: function () { return digitSpans.apply(null, arguments); },
    getPowerTen: function () { return powerTen; },
    getPhase: function () { return phase; },
    getSolution: function () { return solution; },
    getSolved: function () { return solved; },
    getPrediction: function () { return prediction; },
    getPowerChallenge: function () { return powerChallenge; },
    getEqA: function () { return eqA; },
    getEqB: function () { return eqB; },
    getEqQ: function () { return eqQ; }
  });
  var updateSoundToggle = questStatus.updateSoundToggle;
  var paintStatus = questStatus.paintStatus;
  var renderEquation = questStatus.renderEquation;
  /* The start-of-exercise boundary and the inverse cue
   * moments are single-source in quest-song-dance.js
   * (QuestSongDance.create, twin-controller unification
   * slice 10): bound to the same local names, so no call
   * site changed. The QuestAudio transport and this
   * controller's QuestAttempt currentExerciseId function
   * are passed as stable values. */
  var questSongDance = window.QuestSongDance.create({
    questAudio: questAudio,
    currentExerciseId: currentExerciseId,
    inverseOperation: function () { return pair && exercise ? exercise.operation : null; }
  });
  var startExerciseSong = questSongDance.startExerciseSong;
  var inversePhraseMoment = questSongDance.inversePhraseMoment;
  var inverseStageEndMoment = questSongDance.inverseStageEndMoment;
  /* Solve-route state is single-source in quest-solve-routes.js
   * (QuestSolveRoutes.create, twin-controller unification
   * slice 11): bound to the same local names, so no call site
   * changed — QuestPrediction reaches ordinarySolving /
   * updateSolveRoutes through its existing apply-wrapped deps.
   * The solving state and route DOM slots stay THIS
   * controller's var slots, reached by the factory through
   * deps getters/setters — direct slot reads/writes in the
   * same call order and on the same synchronous paths as the
   * mirrored bodies. predictRouteShown / stepRouteShown are
   * this controller's QuestPrediction functions;
   * updateChoiceState / onChoice are apply-wrapped;
   * movesRemain is the factory's own (slice 12), reached
   * through the remainingOf declared parameter below. */
  var questSolveRoutes = window.QuestSolveRoutes.create({
    predictRouteShown: predictRouteShown,
    stepRouteShown: stepRouteShown,
    sleep: sleep,
    reducedMotion: reducedMotion,
    getStrategicMode: function () { return strategicMode; },
    getStepIndex: function () { return stepIndex; },
    remainingOf: function (st) { return st.right; },
    updateChoiceState: function () { return updateChoiceState.apply(null, arguments); },
    onChoice: function () { return onChoice.apply(null, arguments); },
    undoMove: function () { return undoLastMove.apply(null, arguments); },
    iconHtml: iconHtml,
    getSolution: function () { return solution; },
    getSolved: function () { return solved; },
    getSuperHidden: function () { return superHidden; },
    getPrediction: function () { return prediction; },
    getPowerTen: function () { return powerTen; },
    getPatternEntry: function () { return patternEntry; },
    getAnimating: function () { return animating; },
    getClipsReady: function () { return clipsReady; },
    getKeypadOpen: function () { return keypadOpen; },
    getIKnowBtn: function () { return iKnowBtn; },
    getRouteStepEl: function () { return routeStepEl; },
    getRouteTextEl: function () { return routeTextEl; },
    getAutoCompleting: function () { return autoCompleting; },
    setAutoCompleting: function (v) { autoCompleting = v; },
    setSilentAuto: function (v) { silentAuto = v; },
    setFastSettle: function (v) { fastSettle = v; }
  });
  var movesRemain = questSolveRoutes.movesRemain;
  var ordinarySolving = questSolveRoutes.ordinarySolving;
  var updateSolveRoutes = questSolveRoutes.updateSolveRoutes;
  var autoCompleteRemaining = questSolveRoutes.autoCompleteRemaining;
  /* Speech emphasis / focal visibility is single-source in
   * quest-emphasis.js (QuestEmphasis.create, twin-controller
   * unification slice 11): bound to the same local names, so
   * no call site changed — QuestAudio and QuestPrediction
   * reach these through their existing apply-wrapped deps.
   * The pair handle and counting numbers are THIS controller's
   * own slots, read by the factory through deps getters at
   * call time; $all / attachWave / reducedMotion / sleep are
   * the same function objects this controller held. */
  var questEmphasis = window.QuestEmphasis.create({
    $all: $all,
    attachWave: attachWave,
    reducedMotion: reducedMotion,
    sleep: sleep,
    getPair: function () { return pair; },
    getLeftNum: function () { return leftNum; },
    getRightNum: function () { return rightNum; }
  });
  var clearEmphasis = questEmphasis.clearEmphasis;
  var emphasize = questEmphasis.emphasize;
  var ensureFocalVisible = questEmphasis.ensureFocalVisible;
  /* Pattern-entry / continuation presentation is single-source
   * in quest-pattern-entry.js (QuestPatternEntry.create,
   * twin-controller unification slice 11): bound to the same
   * local names, so no call site changed. patternEntry and
   * solved stay THIS controller's var slots (newProblem writes
   * patternEntry directly; quest-solve-routes reads it),
   * reached by the factory through set deps accessors — direct
   * slot writes in the same call order and on the same
   * synchronous paths as the mirrored bodies. refreshProfile
   * (quest-boot) is apply-wrapped and updatePredictionControl
   * is this controller's QuestPrediction function. */
  var questPatternEntry = window.QuestPatternEntry.create({
    refreshProfile: function () { return refreshProfile.apply(null, arguments); },
    updatePredictionControl: updatePredictionControl,
    getPowerTen: function () { return powerTen; },
    getProfile: function () { return profile; },
    getCelebrateBanner: function () { return celebrateBanner; },
    getCheerEl: function () { return cheerEl; },
    getNewMysteryBtn: function () { return newMysteryBtn; },
    getSuperMysteryBtn: function () { return superMysteryBtn; },
    getNormalMysteryBtn: function () { return normalMysteryBtn; },
    setSolved: function (v) { solved = v; },
    setPatternEntry: function (v) { patternEntry = v; }
  });
  var enterPatternView = questPatternEntry.enterPatternView;
  var showPatternEntry = questPatternEntry.showPatternEntry;
  var openContinuation = questPatternEntry.openContinuation;
  /* Super Mystery core is single-source in quest-super.js
   * (QuestSuper.create, twin-controller unification slice 11):
   * bound to the same local names, so no call site changed.
   * superMode / superHidden / flashTimer and the super DOM
   * slots stay THIS controller's var slots (quest-chest.js
   * reaches flashTimer through its own pair), reached by the
   * factory through get/set deps accessors — one slot per
   * variable, never a copy, direct reads/writes in the same
   * call order and on the same synchronous paths as the
   * mirrored bodies. THEMES is this page's own theme table;
   * hideTreasureChest / openKeypad / setIntroCaption /
   * iconHtml / updatePredictionControl are the same function
   * objects this controller held; refreshProfile (quest-boot)
   * and updateChoiceState are apply-wrapped. */
  var questSuper = window.QuestSuper.create({
    themes: THEMES,
    iconHtml: iconHtml,
    setIntroCaption: setIntroCaption,
    hideTreasureChest: hideTreasureChest,
    openKeypad: openKeypad,
    updatePredictionControl: updatePredictionControl,
    refreshProfile: function () { return refreshProfile.apply(null, arguments); },
    updateChoiceState: function () { return updateChoiceState.apply(null, arguments); },
    getProfile: function () { return profile; },
    getSolved: function () { return solved; },
    getAnimating: function () { return animating; },
    getPowerTen: function () { return powerTen; },
    getSolution: function () { return solution; },
    getTheme: function () { return theme; },
    getSuperFlashEl: function () { return superFlashEl; },
    getSuperPeekEl: function () { return superPeekEl; },
    getSuperPeekBtn: function () { return superPeekBtn; },
    getKeypadCloseBtn: function () { return keypadCloseBtn; },
    getFlashTimer: function () { return flashTimer; },
    setFlashTimer: function (v) { flashTimer = v; },
    getSuperHidden: function () { return superHidden; },
    setSuperHidden: function (v) { superHidden = v; },
    setSuperMode: function (v) { superMode = v; }
  });
  var showSuperFlash = questSuper.showSuperFlash;
  var updateSuperUI = questSuper.updateSuperUI;
  var startSuperMystery = questSuper.startSuperMystery;
  var applySuperToCurrentProblem = questSuper.applySuperToCurrentProblem;
  var superPromisePending = questSuper.superPromisePending;
  /* Journey/planning/routing core is single-source in
   * quest-planners.js (QuestPlanners.create, twin-controller
   * unification slice 11): bound to the same local names, so no
   * call site changed. Live state arrives through deps getters
   * closing over THIS controller's own var slots — direct slot
   * reads in the same call order and on the same synchronous
   * paths as the mirrored bodies, so no call timing changes by
   * construction (disableBannerButtons still disables
   * synchronously inside the forwards). PAGE_OPERATION is this
   * page's declared parameter, reached through its accessor;
   * the QuestAttempt and WinSequence functions are stable
   * values from this controller's own instances, and
   * newProblem / computeOffers / buildChoices /
   * enterPatternView / openContinuation are apply-wrapped. */
  var questPlanners = window.QuestPlanners.create({
    pageOperation: function () { return PAGE_OPERATION; },
    continuationProblem: continuationProblem,
    enabledQuestOperations: enabledQuestOperations,
    presentCommitted: presentCommitted,
    presentRequired: presentRequired,
    newProblem: function () { return dealProblem.apply(null, arguments); },
    computeOffers: function () { return computeOffers.apply(null, arguments); },
    buildChoices: function () { return buildChoices.apply(null, arguments); },
    enterPatternView: function () { return enterPatternView.apply(null, arguments); },
    openContinuation: function () { return openContinuation.apply(null, arguments); },
    getPowerTen: function () { return powerTen; },
    getAnimating: function () { return animating; },
    getSolved: function () { return solved; },
    getTheme: function () { return theme; },
    getInverse: function () { return inverse; },
    getCheerEl: function () { return cheerEl; },
    getNewMysteryBtn: function () { return newMysteryBtn; },
    getSuperMysteryBtn: function () { return superMysteryBtn; },
    getNormalMysteryBtn: function () { return normalMysteryBtn; },
    setStrategicOffers: function (v) { strategicOffers = v; },
    /* One post-win screen (2027-01-02): the plan's
     * picked-exit reading, for showJourney's forward case —
     * a landing that already carried the pattern pick deals
     * its committed problem at once. */
    pickedArrival: function () {
      return !!(window.SolveSession && SolveSession.pickedArrival &&
        SolveSession.pickedArrival());
    }
  });
  var parentConfig = questPlanners.parentConfig;
  var guidedEnabled = questPlanners.guidedEnabled;
  var disableBannerButtons = questPlanners.disableBannerButtons;
  var forwardToOperation = questPlanners.forwardToOperation;
  var forwardToLandingOrGames = questPlanners.forwardToLandingOrGames;
  var forwardToGames = questPlanners.forwardToGames;
  var startPlannedChoice = questPlanners.startPlannedChoice;
  var startPlannedOrdinary = questPlanners.startPlannedOrdinary;
  var startRequired = questPlanners.startRequired;
  var showJourney = questPlanners.showJourney;
  var refreshChoices = questPlanners.refreshChoices;
  /* Boot/config/presentation-gate core is single-source in
   * quest-boot.js (QuestBoot.create, twin-controller unification
   * slice 11): bound to the same local names, so no call site
   * changed. Live state arrives through get/set deps accessors
   * closing over THIS controller's own var slots — one slot per
   * variable, never a copy — and every accessor is a direct
   * slot read or write in the same call order and on the same
   * synchronous paths as the mirrored bodies, so no call timing
   * changes by construction. THEMES, the QuestStorage read
   * alias, the QuestAudio transport and its preload/markDegraded
   * aliases and this controller's QuestPrediction
   * independentAnswersEnabled are stable per page and passed as
   * values; onClipsReady and initQuest are apply-wrapped. */
  var questBoot = window.QuestBoot.create({
    themes: THEMES,
    read: read,
    questAudio: questAudio,
    preloadClips: preloadClips,
    markDegraded: markDegraded,
    independentAnswersEnabled: independentAnswersEnabled,
    onClipsReady: function () { return onClipsReady.apply(null, arguments); },
    initQuest: function () { return initQuest.apply(null, arguments); },
    isSoundOn: function () { return soundOn; },
    getTheme: function () { return theme; },
    setTheme: function (v) { theme = v; },
    getProfileName: function () { return profileName; },
    getProfile: function () { return profile; },
    setProfile: function (v) { profile = v; },
    getExercise: function () { return exercise; },
    getSolved: function () { return solved; },
    getInverse: function () { return inverse; },
    getPowerChallenge: function () { return powerChallenge; },
    getPowerFollowUp: function () { return powerFollowUp; },
    getPageEl: function () { return pageEl; },
    getPreloadGateArmed: function () { return preloadGateArmed; },
    setPreloadGateArmed: function (v) { preloadGateArmed = v; }
  });
  var refreshProfile = questBoot.refreshProfile;
  var parseParams = questBoot.parseParams;
  var syncUrl = questBoot.syncUrl;
  var releaseInitialPresentation = questBoot.releaseInitialPresentation;
  var init = questBoot.init;
  var startPreloadGate = questBoot.startPreloadGate;
  /* The Solve Stage wiring (quest-stage.js, PR 2): this
   * page's ONE paint door. Every exercise board this quest
   * paints is produced as a spec and committed through
   * the Stage; the Stage's paint is newProblem below (the
   * board painter), its first commit is the page's only
   * release of the initial-presentation gate
   * (releaseInitialPresentation is handed over ONLY as
   * the door's releaseGate dep, called from nowhere else),
   * and every dealing caller — this controller's own boot
   * and Next paths, and the shared modules through their
   * newProblem dep, bound to it below — goes through
   * dealProblem, the thin spec producer beneath the
   * wiring. Pages whose harness loads no Stage (older
   * suite script lists) fall back to painting directly,
   * exactly as before. */
  var questStage = window.QuestStage && window.SolveStage
    ? window.QuestStage.create({
      pageOperation: function () { return PAGE_OPERATION; },
      paint: function (a, b, opts) { return newProblem(a, b, opts); },
      paintEntry: function () { return showPatternEntry(); },
      currentExerciseId: currentExerciseId,
      releaseGate: function () { releaseInitialPresentation(false); }
    }) : null;
  function dealProblem(a, b, opts) {
    return questStage ? questStage.deal(a, b, opts)
      : newProblem(a, b, opts);
  }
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
  var flashTimer = null; // the super-flash beat (showSuperFlash); the chest/cheer timers live in quest-chest.js (slice 7)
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
  /* The counting-view lifecycle (ensureCountingView, clearCounting,
   * resetCounting, syncCounting) is single-source in quest-counting.js
   * (slice 9; the full counting note lives in the header there).
   * countingView / lastCounting / countingToken stay as this
   * controller's var slots above: the factory reaches countingView
   * and countingToken through get/set deps accessors, and the
   * counting sequences below keep reading and writing the slots
   * directly. */
  var reserveHistory, displayedAnnotation;

  var eqA, eqB, eqQ, leftNum, rightNum, leftGrid, rightGrid,
      leftSide, rightSide, captionBar, nextChip, newMysteryBtn, cheerEl, celebrateBanner,
      pageEl, choiceRowEl,
      keypadSheet, keypadEquation, keypadOk, guessCheerEl,
      superMysteryBtn, normalMysteryBtn, superPeekEl, superPeekBtn, keypadCloseBtn, keypadFeedback,
      superChestEl, superChestMiniEl, superFlashEl,
      iKnowBtn, routeStepEl, routeTextEl;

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
    if (superHidden && !keypadOpen && !solved && !superPromisePending()) openKeypad(true);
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
  

  /* attachWave is single-source in quest-counting.js (slice 9). */
  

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
  /* cancelAttemptFeedback / speakAttemptFeedback are single-source
   * in quest-prediction.js (slice 6; the full feedback note lives
   * in the header there). */

  /* Entered-number speaker (syncSpeakerButton, setSpeakerSpeaking,
   * speakEnteredNumber and its nested stale guard) is single-source
   * in quest-keypad.js (slice 8; the full speaker note lives in the
   * header there). */

  
  
  
  
  
  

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

  function geometryFor(grid) {
    return QuestGeometry.create(grid.clientWidth, theme);
  }

  /* The rest rects of the given objects on one side, derived
   * from the layout plan at the current step instead of measured
   * node by node: layoutPools positions every object purely
   * from the plan's active slots (QuestGeometry.slotRect over
   * the board projection), and a move only starts from rest
   * (input is locked while anything animates), so the derived
   * rect is the rect the browser would report. One grid-origin
   * read serves the whole batch; the per-object
   * getBoundingClientRect calls this replaces were forcing a
   * whole-scene style recalculation per object per move on the
   * floor tablet. An id the plan does not place (never
   * expected — a plan/DOM mismatch) falls back to a live read
   * rather than inventing a position. */
  function restRectsFor(grid, side, ids) {
    var plan = window.CancellationLayout.plan(solution, stepIndex);
    var positions = window.CancellationBoard.activeSlots(plan[side], side);
    var projection = window.CancellationBoard.activeGeometry(
      geometryFor(grid), side, window.CancellationBoard.rowCount(positions));
    var posById = new Map(positions.map(function (p) { return [p.id, p]; }));
    var origin = grid.getBoundingClientRect();
    var byId = new Map($all('.obj', grid).map(function (n) {
      return [Number(n.dataset.id), n];
    }));
    var out = new Map();
    ids.forEach(function (id) {
      var pos = posById.get(id), node = byId.get(id);
      out.set(id, pos ? QuestGeometry.slotRect(projection, pos, origin)
        : node ? node.getBoundingClientRect() : null);
    });
    return out;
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
      setStyle(grid.parentElement, 'height',
        (geometry.rows(0, floorRows).height + 8) + 'px');
      var width = geometry.objectWidth, height = geometry.objectHeight;
      setStyle(grid, 'height', geometry.rows(0, Math.max(1, rowCount)).height + 'px');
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
        setStyle(n, 'width', width + 'px'); setStyle(n, 'height', height + 'px');
        if (n.classList.contains('emoji')) setStyle(n, 'fontSize', Math.max(10, Math.round(Math.min(width, height) * 0.9)) + 'px');
        setData(n, 'x', pos.x); setData(n, 'y', pos.y);
        setStyle(n, 'transform', target);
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
  
  

  var pair = null;
  var inverse = window.InverseQuest;
  

  /* Moves remain: in guided mode the engine's fixed list decides; in
   * strategic mode the list is rewritten as moves are played (and the
   * strategic path can outgrow the guided list), so the current
   * state's right side decides instead. */
  /* movesRemain is single-source in quest-solve-routes.js
   * (slice 12; its state-shape difference is the factory's
   * remainingOf declared parameter). */


  function renderSide(which, value, flash) {
    var T = THEMES[theme] || themeTable(); /* no verdict: the empty table — a forwarding page paints no world (follow-up, 2027-01-02) */
    var num = which === 'left' ? leftNum : rightNum;
    var grid = which === 'left' ? leftGrid : rightGrid;
    var sym = which === 'left' ? 'ones' : 'tens';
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

  

  /* Thin delegate (move-invitation unification, 2026-12-27):
   * the chip's text is owned by the shared solve-route source
   * (QuestSolveRoutes.nextMoveAnnouncement) — this function
   * only snapshots this quest's live state, supplies the two
   * pieces the shared writer does not own (the engine's
   * describeMove label and the party icon HTML), and applies
   * the result. No chip literal lives here any more; the
   * inverse-pair branch's retired "Tap to move" was the last
   * controller copy. */
  function renderNextMove() {
    if (!solution) return;
    var announcement = questSolveRoutes.nextMoveAnnouncement({
      voicesPending: !clipsReady && soundOn,
      solved: solved,
      movesRemain: movesRemain(),
      pair: !!pair,
      strategic: strategicMode,
      nextAmountLabel: solution.moves[stepIndex] === undefined
        ? null : E.describeMove(solution.moves[stepIndex]),
      partyHtml: iconHtml('celebrations/party', 'lt-after')
    });
    if (announcement.html !== undefined) nextChip.innerHTML = announcement.html;
    else nextChip.textContent = announcement.text;
  }

  

  /* speakCountWord is single-source in quest-counting.js (slice 9). */


  /* ---------- strategic choice badges ----------
   * groupRows is single-source in quest-counting.js (slice 9; the
   * full grouping note lives in the header there). */

  

  
  

  /* Test hook (precedent: Addition Quest's window.AdditionQuestFlight):
   * the pure grouping rule, so the UI test can pin it without DOM. */
  window.CancellationQuestStrategic = { groupRows: groupRows };

  /* Test hook for the animation redesign: the pieces jsdom can assert
   * without wall-clock timing — the pure roll, the per-variant phase
   * table, the move token and its guard, the tens-boundary rule.
   * startRoll is exposed so the suite can drive the roll's rAF loop
   * with synthetic timestamps and pin the boundary hold. */
  window.CancellationQuestAnimation = {
    stageCurrent: function () { return questStage ? questStage.current() : null; },
    rollDigits: rollDigits,
    startRoll: startRoll,
    phasesFor: phasesFor,
    pairHoldFor: pairHoldFor,
    rowsFor: rowsFor,
    isBoundaryMove: isBoundaryMove,
    separationOffsetFor: separationOffsetFor,
    stillTenDecomposeInPlan: stillTenDecomposeInPlan,
    stillTenOpenedTen: stillTenOpenedTen,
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

  /* roadScene is single-source in quest-counting.js (slice 9). */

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
  


  /* Focal visibility: a brief effect whose focal point is offscreen
   * is an effect the child never sees. Before such moments (answer
   * flight, guess flight), scroll just enough to frame the focal
   * elements; no scroll when already visible. */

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
  /* The lifting objects' source rects, from the remembered
   * layout (restRectsFor) — the objects stand at their plan
   * slots (plus any separation offset, which applySeparation
   * recorded) until they lift. A node the plan does not place
   * falls back to the live read. */
  function liftSourceRects(side, nodes) {
    var grid = side === 'left' ? leftGrid : rightGrid;
    var restRects = restRectsFor(grid, side,
      nodes.map(function (n) { return Number(n.dataset.id); }));
    return nodes.map(function (n) {
      var id = Number(n.dataset.id);
      var r = restRects.get(id) || n.getBoundingClientRect();
      var off = side === 'left' ? liftSeparationOffsets[id] : null;
      if (off) {
        delete liftSeparationOffsets[id];
        r = { left: r.left + off.dx, top: r.top + off.dy, width: r.width,
          height: r.height, right: r.right + off.dx,
          bottom: r.bottom + off.dy, x: r.left + off.dx, y: r.top + off.dy };
      }
      return r;
    });
  }

  function liftObjects(side, nodes, slots, board, timing, holdMs, defer) {
    var origin = board.getBoundingClientRect();
    var archive = corridorEl();
    var archiveRect = archive.getBoundingClientRect();
    var metrics = corridorMetrics();
    var sources = liftSourceRects(side, nodes);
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
  /* answerEntered is single-source in quest-keypad.js (slice 8). */
  /* startExerciseSong is single-source in quest-song-dance.js
   * (QuestSongDance.create, twin-controller unification slice 10). */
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
  /* The ten a Still Ten move opens, from the same plan: the
   * decompose beat's before-quantity Q on the decomposing side
   * names it. Removal in this quest is bottom-first in initial-id
   * order (see cancellation-layout.js), so the objects standing
   * at quantity Q are exactly ids 0..Q-1 in that side's own id
   * namespace, and the ten that opens is the last ten of them,
   * ids Q-10..Q-1 — the bottom intact ten, or the entry-broken
   * ten's ones, which are the same ids. When both sides decompose
   * in one move (30 -> 29 opens a ten on each side) the LEFT ten
   * wins: the song sings "one ten" — the minuend's, the one the
   * child is taking apart — so the emphasis names exactly one
   * ten, never twenty units. Pure over the plan, like the
   * eligibility predicate above. */
  function decomposeTenAt(beat, side) {
    var hit = null;
    (beat.grouping || []).forEach(function (g) {
      if (hit || g.type !== 'decompose' || g.size !== 10 || g.side !== side) return;
      var q = beat.before ? beat.before[side] : 0;
      if (!q || q < 10 || q % 10 !== 0) return;
      hit = [];
      for (var i = q - 10; i < q; i++) hit.push(i);
    });
    return hit;
  }
  function stillTenOpenedTen(plan) {
    if (!plan || plan.operation !== 'subtraction') return null;
    var sides = ['left', 'right'];
    for (var s = 0; s < sides.length; s++) {
      var beats = plan.beats || [];
      for (var b = 0; b < beats.length; b++) {
        var ids = decomposeTenAt(beats[b], sides[s]);
        if (ids) return { side: sides[s], ids: ids };
      }
    }
    return null;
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
  /* quietBoundaries is single-source in quest-counting.js (slice 9). */
  /* clearBoundaryMarks is single-source in quest-counting.js
   * (slice 12; its one-token difference is the factory's
   * extraBoundaryClass declared parameter). */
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
  /* The separation offsets applySeparation last applied, by
   * object id (left side only — separation only ever applies
   * to the picked left objects): liftObjects adds them to the
   * plan-derived rest rects, since the separated objects stand
   * offset from their slots when they lift. Recorded only when
   * the separation fully applies, and consumed by the lift. */
  var liftSeparationOffsets = {};
  function applySeparation(nodes, offset, holdMs) {
    try {
      var geometry = geometryFor(leftGrid);
      var lastRow = Math.max.apply(null, nodes.map(function (n) { return Number(n.dataset.y); }));
      var dy = offset.dyRows * (geometry.row(lastRow + 1) - geometry.row(lastRow));
      var applied = {};
      nodes.forEach(function (n) {
        var column = Number(n.dataset.x);
        var dx = geometry.column(column + offset.dxCells) - geometry.column(column);
        applied[Number(n.dataset.id)] = { dx: dx, dy: dy };
        var old = n.style.transform || '';
        n.style.transition = 'transform ' + holdMs + 'ms ease';
        n.style.transform = old ? old + ' translate(' + dx + 'px,' + dy + 'px)'
          : 'translate(' + dx + 'px,' + dy + 'px)';
      });
      liftSeparationOffsets = applied;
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

  /* rollUnit / rollSteps are single-source in quest-counting.js
   * (slice 9; rollDigits stays in this controller as a declared
   * twin difference and calls the shared aliases). */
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
    /* The picked objects' union from the remembered layout
     * (restRectsFor per side), not a measurement per object:
     * the signal fires at move start, while every picked
     * object stands at its plan slot. */
    var pickedRects = new Map();
    ['left', 'right'].forEach(function (side) {
      var grid = side === 'left' ? leftGrid : rightGrid;
      var mine = picked.filter(function (n) { return grid.contains(n); });
      if (!mine.length) return;
      var rects = restRectsFor(grid, side,
        mine.map(function (n) { return Number(n.dataset.id); }));
      mine.forEach(function (n) {
        pickedRects.set(n, rects.get(Number(n.dataset.id)));
      });
    });
    picked.forEach(function (n) {
      var r = pickedRects.get(n) || n.getBoundingClientRect();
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
        /* Every counted beat of the stage is cued by its
         * direction phrase: "Now we go up" (or down) sounds,
         * its moment ends, and only then does that beat's
         * move and counting word proceed — exactly as they
         * always do, unmodified. The stage's starting number
         * is the move's initial pair, not a beat, so it
         * counts first with no phrase. */
        var result = await pair.move(state, k, {
          auto: auto, voiced: soundOn && !silentAuto, audio: questAudio,
          previous: lastCounting, speak: speakCountWord, view: countingView,
          beforeBeat: function () { return inversePhraseMoment(exercise.operation); },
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
          /* The stage sings its ending before the exercise
           * completes: its label, then its whole segment —
           * so the exercise's own celebration and closing
           * song follow the stage's songs, never over them. */
          await inverseStageEndMoment(exercise.operation);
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
    clearStillTenEmphasis(); // a new move ends any sounding song's picture at once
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
    /* The song's picture is armed only when this move can
     * actually sing: while the exercise's Still Ten slot is
     * still unclaimed. A move whose attempt would be refused
     * (the slot already claimed by an earlier move in this
     * exercise) captures nothing, and every non-singing move
     * disarms whatever a previous move left armed. */
    stillTenEmphasisTen = (stillTenMove && questAudio.stillTenPlayed &&
      !questAudio.stillTenPlayed()) ? stillTenOpenedTen(countPlan) : null;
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
          if (stillTenMove) await stillTenMoment(singStillTen());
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
          if (!questAudio.playHereToStay() && stillTenMove) singStillTen();
        } else if (stillTenMove) {
          singStillTen();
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

  /* Undo the last played move (Matt, 2027-01-02 — the
   * missing-Undo defect, found in play on 13 − 3: a tapped
   * move applied and there was no way back). The rule: a
   * move is a manipulation of the board, not an answer, so
   * it always carries a reverse gear while the exercise is
   * in play. States are a pure function of the played move
   * amounts, so stepping back one move and repainting from
   * the restored state — the repaint a resume performs —
   * is the whole reversal; the persisted board record
   * trims with the step, so a reload after an undo resumes
   * at the restored state too. Attempts are untouched: a
   * move never consumed one, so its reversal returns none.
   * The Power panel owns the board while its lesson is
   * active (its moves are the lesson's own answers, reached
   * through the panel's flow), and a solved exercise is
   * committed — neither state offers the reversal. The
   * clears mirror this controller's own move start, so no
   * trace of the reversed move outlives it. */
  function undoLastMove() {
    if (!solution || stepIndex <= 0 || animating || solved ||
        autoCompleting || keypadOpen || superHidden) return;
    if (powerTen && powerTen.active()) return;
    stopSpeech();
    stepIndex--;
    var st = solution.states[stepIndex];
    lastCounting = null;
    clearMoveAnnotation();
    clearStillTenEmphasis();
    renderSide('left', st.left, false);
    renderSide('right', st.right, false);
    layoutPools(false);
    if (pair && pair.restoreProgress) {
      pair.restoreProgress(solution.moves.slice(0, stepIndex));
    }
    resetCounting(st.left, st.right);
    persistBoardProgress();
    renderNextMove();
    refreshChoices();
    updateChoiceState();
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
        clearStillTenEmphasis(); // the song's picture ends with its moment, before the win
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

  /* ---------- Still Ten's picture (Matt, 2026-12-31) ----------
   * The song sings "One ten, split and then… Ten ones — it's
   * still ten!", but until now it had no picture at all: by the
   * time it plays, the opened ten's units stand in two places —
   * the survivors in their garage and the cancelled ones greyed
   * and crossed in the corridor, each paired with the other
   * side's unit — and nothing marks them as one ten. So while
   * the song sounds, exactly those ten units wear a strong
   * per-unit emphasis (the .still-ten-unit class in
   * cancellation-quest.css): a gold ring and halo on EACH unit,
   * in the opening beat's focal gold, never a box around them —
   * a single box would merge the ten into one blob a child
   * cannot count, and would double-box against the number
   * lines/brackets, which keep their own subordinate
   * movement-tracking treatment untouched. The cancelled units
   * of the ten also lift back out of their cancelled dimming
   * while the song sounds, so all ten read at the same strength
   * and can be point-counted 1..10 across both places.
   * The emphasis is the song's, and only the song's: it appears
   * when playback actually starts (a muted or blocked attempt
   * that never starts shows nothing), it holds through the
   * final "it's still ten" line, and it ends when the song ends
   * for any reason — natural end, the transport's fade on
   * continuation / narration / mute / page hide (the watcher
   * below polls the same stillTenPlaying() the moment gate
   * polls), the next move's start, or the final move's moment
   * finishing ahead of the win sequence. It never delays
   * gameplay: intermediate moves sing fire-and-forget exactly
   * as before, and the watcher is presentation-only. Under
   * reduced motion the same class stands static (no pulse) —
   * reduced-motion players otherwise get no ten emphasis at
   * all, the opening beat being skipped in that variant. */
  var stillTenEmphasisTen = null; /* the opened ten armed by the
                                    * current move, or null */
  var stillTenEmphasisTimer = null;
  function stillTenUnitNodes(ten) {
    var wanted = {};
    ten.ids.forEach(function (id) { wanted[id] = true; });
    var nodes = [];
    var grid = ten.side === 'left' ? leftGrid : rightGrid;
    if (grid) $all('.obj', grid).forEach(function (n) {
      if (wanted[n.dataset.id]) nodes.push(n);
    });
    var archive = corridorEl();
    if (archive) $all('.obj', archive).forEach(function (n) {
      if (n.dataset.side === ten.side && wanted[n.dataset.id]) nodes.push(n);
    });
    return nodes;
  }
  function clearStillTenEmphasis() {
    if (stillTenEmphasisTimer) {
      clearTimeout(stillTenEmphasisTimer);
      stillTenEmphasisTimer = null;
    }
    $all('.still-ten-unit').forEach(function (n) {
      n.classList.remove('still-ten-unit');
    });
  }
  function showStillTenEmphasis(ten) {
    clearStillTenEmphasis();
    var nodes = stillTenUnitNodes(ten);
    if (nodes.length !== 10) return; /* never a partial ten */
    nodes.forEach(function (n) { n.classList.add('still-ten-unit'); });
    var deadline = Date.now() + 2500 + 4940 + 1000;
    (function watch() {
      if (!questAudio.stillTenPlaying() || Date.now() >= deadline) {
        clearStillTenEmphasis();
        return;
      }
      stillTenEmphasisTimer = setTimeout(watch, 100);
    })();
  }
  /* Every Still Ten play site routes through here: the
   * transport attempt is exactly the one the sites always made
   * (same handle, same moment gate, same fire-and-forget), and
   * the picture arms off the attempt's own start signal. */
  function singStillTen() {
    var handle = questAudio.playStillTen();
    if (handle && stillTenEmphasisTen) {
      var ten = stillTenEmphasisTen;
      handle.promise.then(function (started) {
        if (started) showStillTenEmphasis(ten);
      }, function () {});
    }
    return handle;
  }

  /* ---------- celebration ----------
   * The discovery stunts that used to live here (three fixed
   * combinations per theme) are now the shared compositional
   * system in quest-celebration.js, used identically by both
   * quests. The original combinations survive as curated
   * compositions and as each theme's opening delight. */
  /* commitSolvedExercise is single-source in win-sequence.js
   * (slice 12; its engine state-shape difference is the
   * WinSequence stateShape declared parameter). */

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
      /* A pattern completion landed by this win (read from
       * the shelf in the same synchronous beat as the
       * presentWin call above — its landing runs before
       * presentWin's first await): the win's celebration is
       * the pattern celebration, the completed pattern
       * dancing in the display instead of the vehicle. */
      patternPlay: (win && powerTen && powerTen.patternCompletion)
        ? powerTen.patternCompletion() : null,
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

  /* starBurst is single-source in quest-chest.js
   * (slice 12; its aria-hidden difference is the factory's
   * markAriaHidden declared parameter). */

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
  

  
  /* predictRouteShown / stepRouteShown / canPredict /
   * updatePredictionControl are single-source in
   * quest-prediction.js (slice 6). */

  

  /* ---- attempt treasures: exercise-scoped state ----
   * Single-source in quest-attempt.js (slice 5; the full
   * attempt-treasures note lives in the header there). */

  /* Board-progress persistence (boardStorageKey,
   * persistBoardProgress, clearBoardProgress) is single-source
   * in quest-storage.js (slice 4, see the header there for the
   * full board-progress note); the replay below stays in this
   * controller as a declared twin difference. */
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
  /* A successful mathematical move (accepted, landed, phase
   * settled ready) replenishes an exhausted-awaiting exercise:
   * three coloured treasures of the same type and I know!
   * returns usable. Blocked taps never reach here, auto/Power
   * moves never call it, and a solving move leaves victory to
   * proceed with no I know!. */
  /* replenishAttemptsAfterSuccessfulMove is single-source in
   * quest-prediction.js (slice 6). */

  /* renderKeypad / openKeypad / closeKeypad / keypadPress are
   * single-source in quest-keypad.js (slice 8; their notes live
   * with them there). */

  /* submitGuess / recordGuessObservation / flyGuessIntoEquation
   * are single-source in quest-prediction.js (slice 6; their
   * notes live with them there). */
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

  /* showGuessCheer / hideGuessCheer are single-source in
   * quest-chest.js (slice 7; their notes live with them there). */

  /* onCorrectGuess is single-source in quest-prediction.js
   * (slice 12; its state-shape difference is the factory's
   * remainingOf / getOriginalRemaining declared parameters). */
  /* onWrongGuess is single-source in quest-prediction.js
   * (slice 6). */

  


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
  /* TREASURE_CHARS and CHEST_SVG are single-source in
   * quest-chest.js (slice 7); TREASURE_CHARS reaches this
   * controller through the questChest alias below. */

  
  /* mountChest / openTreasureChest / hideTreasureChest /
   * chestBurst are single-source in quest-chest.js (slice 7;
   * their notes live with them there). */


  

  

  

  
  var patternEntry = false;
  

  

  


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
  

  

  function newProblem(a, b, opts) {
    if (animating) return false;
    opts = opts || {};
    /* A pattern visit standing as this deal begins is the
     * deal's door (Arrival Phases, 2026-12-31): a Power
     * lesson dealt out of it opens its first question at
     * once (the start call below passes it as immediate). */
    var fromPatternVisit = patternEntry;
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
    /* Leaving the exercise being replaced: every song fades
     * through the leave door, the dominant Power family
     * included — a Speak replay tapped through Next must not
     * sing over the problem dealt here (Matt, 2026-12-31). */
    if (questAudio.leaveSongWindows) questAudio.leaveSongWindows();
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
      else pair = inverse.mount(authorized, THEMES[theme] || themeTable(), reducedMotion, choiceRowEl, {
        /* The completed pair's speak button sings the full
         * inverse song through the transport (see
         * inverse-quest.js's replay): the lead operation
         * picks the arrangement, the transport's surfaces
         * are all it needs. */
        song: {
          play: function (lead) { return questAudio.playInverseSong ? questAudio.playInverseSong(lead) : null; },
          playing: function (lead) { return questAudio.inverseSongPlaying ? questAudio.inverseSongPlaying(lead) : false; },
          fade: function (lead) { return questAudio.fadeInverseSong ? questAudio.fadeInverseSong(lead) : null; },
          /* The pair's Sing presence rules (the
           * two-silences rule): the muted face while
           * sound is off, absent only under the parent's
           * hard silence, its press the shared unmute. */
          muted: function () { return !soundOn; },
          hardMuted: function () { return !soundAllowed; },
          unmute: function () { unmuteFromSing(); },
          /* One Sing (Matt, Jan 1): the closing song's
           * truth for the pair's one Sing — while it sounds
           * the pill stops THAT song (the transport's own
           * lookAgainPlaying / fadeLookAgain doors). */
          closingPlaying: function () { return questAudio.lookAgainPlaying ? questAudio.lookAgainPlaying() : false; },
          closingStop: function () { return questAudio.fadeLookAgain ? questAudio.fadeLookAgain() : null; }
        },
        /* The in-place advance's deferred stage start
         * releases the 'restoring' phase the Next handler
         * armed at the tap (see inverse-quest.js's
         * advance): input stayed inert for the restore's
         * duration and goes live exactly when the second
         * stage starts. */
        onStageStart: function () {
          animating = false;
          setPhase('ready');
          updateChoiceState();
        }
      });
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
      /* A board restored mid-lesson (stepIndex 1) already
       * holds question 1's move: the panel resumes at
       * question 2 over it (see PowerOfTen start's
       * atAnchor), never re-asking the played move. */
      powerTen.start(PowerOfTen.plan('cancellation', a, b),
        { atAnchor: restoredBoard && stepIndex === 1,
          immediate: fromPatternVisit });
      layoutPools(false);
      setCaption([]);
      updateChoiceState();
    } else if (authorized && authorized.mode === 'super' && !authorized.assisted) {
      /* Only this exercise's own authorized mode can turn it
       * super — a pattern chest choice, a reservation, or a
       * committed resume. No visit-level mode leaks in. */
      applySuperToCurrentProblem();
    }
    /* The start-of-exercise boundary (Arrival Phases,
     * 2026-12-31): no presentation sings at its start any
     * more — the opening song's home is the pattern visit,
     * and a deal (fresh, resumed, or an inverse pair's
     * in-place stage change) arrives in quiet, its equation
     * the whole question. Excluded, as ever: display /
     * presentation boards (opts.display returned above — a
     * replayed win is not a beginning) and the guided Power
     * of Ten lesson (its own spoken questions own that
     * moment). startExerciseSong is the boundary's
     * remaining act: the identity pointing every later
     * claim reads, and the inverse stage's cue warm. */
    if (!opts.powerChallenge && stepIndex === 0) {
      startExerciseSong();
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
      /* Only the focal ten wears the ten green (Matt,
       * 2026-12-31): the ten the rest will be taken from —
       * the last ten band — never every ten the anchor
       * group happens to hold. */
      var tenBands = $all('.rowband.ten', leftGrid);
      powerTen.mark(tenBands.length ? [tenBands[tenBands.length - 1]] : [], 'ten');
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
    return p && dealProblem(p.a, p.b, { announce: announce, stageSource: 'random' });
  }

  /* ---------- theme / sound ---------- */
  function setTheme(t, keepProblem) {
    if (animating) return;
    clearCounting(); lastCounting = null;
    theme = THEMES[t] ? t : theme;
    if (pair) pair.theme(THEMES[theme] || themeTable());
    if (theme) document.body.dataset.theme = theme; /* no verdict: no stamp — never the string "null", never an invented world */
    if (celebration) celebration.themeChanged(theme);
    buildChoices();
    if (solution) {
      var st = solution.states[stepIndex];
      renderSide('left', st.left, true);
      renderSide('right', st.right, true);
      var T = THEMES[theme] || themeTable();
      [leftGrid, rightGrid].forEach(function (grid, i) {
        $all('.obj', grid).forEach(function (node) {
          paintObject(node, i === 0 ? 'ones' : 'tens',
            theme === 'mermaids' ? null : T.emoji);
        });
      });
      if (corridorEl()) {
        $all('.obj', corridorEl()).forEach(function (node) {
          paintObject(node,
            node.dataset.side === 'right' ? 'tens' : 'ones',
            theme === 'mermaids' ? null : T.emoji);
        });
      }
      layoutPools(false);
      if (displayedAnnotation) displayedAnnotation.settle();
    }
    if (powerTen) powerTen.refresh('theme');
    updateSuperUI();
    /* No stored session theme is written (theme-consistency
     * redesign): the stored theme is deleted as a resolution
     * input; the live slot above is this journey's world. */
    if (solution) syncUrl();
  }

  /* ---------- boot ---------- */
  

  

  

  /* The Sing seats' unmute door (2027-01-01, the
   * two-silences rule): the sound button's own unmute
   * branch, shared — a Sing press while soft-muted runs
   * exactly this (the transport's tap decides hurry /
   * retry first; a soft mute lifts globally, preference
   * saved and dual-written like the button's); under the
   * parent's hard silence it does nothing. */
  function unmuteFromSing() {
    if (!soundAllowed) return;
    var tap = questAudio.soundTap();
    if (tap === 'hurry' || tap === 'retry') return;
    if (soundOn) return;
    soundOn = true;
    store('sound', 'on');
    try { localStorage.setItem('aq-sound', 'on'); } catch (e) {}
    questAudio.recoverSound();
    updateSoundToggle();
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
    routeTextEl = $('#route-text');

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
      peekBtn: $('#keypad-peek'),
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
          if (questAudio.leaveSongWindows) questAudio.leaveSongWindows();
          document.querySelectorAll('.stars, #celebrate-banner .qc-static-fallback')
            .forEach(function (node) { node.remove(); });
          cheerEl.hidden = true;
          cheerEl.textContent = '';
          enterPatternView();
        },
        /* The strip Undo's return visit (2026-12-27):
         * PowerOfTen has already set the stash aside and
         * planned the return visit; all the quest does is
         * present the pattern screen exactly as on a first
         * visit (showPatternEntry: the visit's own entry
         * opportunity renders the surface, the board stays
         * intact underneath, concealed by the pattern-entry
         * phase). Refused while a move is animating — the
         * caller restores the stash when this returns
         * false. Proceeding (Next) resumes this same
         * exercise through startRequired, because the
         * journey's active exercise is the continuation. */
        onPatternReturnVisit: function () {
          if (animating) return false;
          stopSpeech();
          if (questAudio.leaveSongWindows) questAudio.leaveSongWindows();
          return showPatternEntry();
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
        /* One post-win screen (2027-01-02): the standing
         * presentation's own end (performance + song), for
         * the review's settled transition — the pattern
         * visit lands on the win screen when the celebration
         * is fully done, never mid-performance. */
        presentationDone: function () {
          return celebration && celebration.done
            ? celebration.done() : null;
        },
        /* The performance's own finish line (2027-01-02):
         * the review's settled transition waits on THIS
         * door — the performance's end alone, never the
         * song's end or stop, so no song event can trigger
         * or hold the landing. */
        presentationPerformanceDone: function () {
          return celebration && celebration.performanceDone
            ? celebration.performanceDone() : null;
        },
        /* One post-win screen (2027-01-02): a completed
         * pair's screen carries its own replay — the song
         * button stands on the completed board by design,
         * and the child may choose it before moving on — so
         * the review's settled transition is held while it
         * stands; the review Next remains the way forward. */
        reviewSettleHeld: function () {
          return !!document.querySelector('.iv-replay');
        },
        onPresentationRecovered: function () {
          cancelFallbackCelebration();
          if (celebration) celebration.cancel();
        },
        /* Collection-induced pattern milestone (discovery or
         * completion): same separate celebration display
         * (pattern dances centre-stage) after the shelf beat;
         * continuation releases at performance start via the
         * shared receipt beat, not at the done promise. */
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
          var T = THEMES[theme] || themeTable();
          return { things: T.things, color: T.rightColor };
        },
        finished: function () { return celebrate({ power: true }); },
        audioContext: function () { return ensureAudioCtx(); },
        cues: powerOfTenCues,
        soundOn: function () { return soundOn; },
        soundHardMuted: function () { return !soundAllowed; },
        soundUnmute: function () { unmuteFromSing(); },
        /* The lesson's "Make a Ten" song, through the transport
         * (see power-of-ten.js's speak button and question
         * triggers): this quest's operation picks the pieces,
         * the transport's surfaces are all the lesson needs. */
        song: {
          playCue: function (kind) { return questAudio.playPowerCue ? questAudio.playPowerCue(kind, 'cancellation') : null; },
          cues: function (kind) { return questAudio.powerCues ? questAudio.powerCues(kind, 'cancellation') : null; },
          warm: function () { if (questAudio.warmPowerCue) questAudio.warmPowerCue('question1', 'cancellation'); },
          playSong: function () { return questAudio.playPowerSong ? questAudio.playPowerSong('cancellation') : null; },
          playingSong: function () { return questAudio.powerSongPlaying ? questAudio.powerSongPlaying('cancellation') : false; },
          fadeSong: function () { return questAudio.fadePowerSong ? questAudio.fadePowerSong('cancellation') : null; },
          sounding: function () { return questAudio.powerSounding ? questAudio.powerSounding() : false; }
        },
        /* The opening song's home (Arrival Phases,
         * 2026-12-31): a pattern visit is presented or
         * settled — the song is attempted for the visit
         * under a visit-scoped claim (fresh each visit, so
         * a previous document's claim never silences it)
         * and faded the instant the visit is left. */
        patternSong: function (key) {
          if (!questAudio.playFindOutWhy) return null;
          if (questAudio.setJingleExercise) {
            questAudio.setJingleExercise('visit-' + key);
          }
          if (questAudio.resetFindOutWhyClaim) {
            questAudio.resetFindOutWhyClaim();
          }
          return questAudio.playFindOutWhy();
        },
        patternSongStop: function () {
          if (questAudio.fadeFindOutWhy) questAudio.fadeFindOutWhy();
        },
        /* The visit Sing's truth (the shared component's
         * facade): the transport's own sounding report, and
         * the absence rule — while sound is off no control
         * stands (a failed start reads through the same
         * face the toggle paints, via the judge's verdict
         * on the attempt). */
        patternSongPlaying: function () {
          return !!(questAudio.findOutWhyPlaying &&
            questAudio.findOutWhyPlaying());
        },
        patternSongMuted: function () {
          if (!soundOn) return true;
          var st = questAudio.soundState && questAudio.soundState();
          return st === 'off' || st === 'unavailable';
        },
        patternSongHardMuted: function () { return !soundAllowed; },
        patternSongUnmute: function () { unmuteFromSing(); },
        /* One post-win screen (2027-01-02): on the merged
         * screen the celebration seat serves the opening
         * song, so the visit's own Sing stands down there —
         * the seat stands (this controller grew one) and a
         * post-win visit is the one standing. */
        visitSingCovered: function () {
          return !!(celebration && celebration.hasSing &&
            celebration.hasSing()) && !!(powerTen &&
            powerTen.postWinVisit && powerTen.postWinVisit());
        },
        /* One Sing (Matt, Jan 1): the closing song's truth
         * for the lesson's one Sing — while it sounds the
         * pill stops THAT song (the transport's own
         * lookAgainPlaying / fadeLookAgain doors). */
        closingSongPlaying: function () {
          return !!(questAudio.lookAgainPlaying &&
            questAudio.lookAgainPlaying());
        },
        closingSongStop: function () {
          if (questAudio.fadeLookAgain) questAudio.fadeLookAgain();
        },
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
          /* The kind's closing song, from the one declared
           * frame table (quest-songs.js FRAME, 2026-12-31):
           * every kind names look-again today, the guided
           * Power lesson included, as it always has at the
           * end. A future kind naming another song wires
           * its player at this dispatch. */
          play: function () {
            var frame = (typeof window !== 'undefined' && window.QuestSongs &&
              window.QuestSongs.frameFor) ? window.QuestSongs.frameFor(powerChallenge ? 'power' : 'standard') : null;
            var closingKey = frame ? frame.closing : 'look-again';
            return closingKey === 'look-again' ? questAudio.playLookAgain() : null;
          },
          isPlaying: function () { return questAudio.lookAgainPlaying(); },
          /* The closing song's stop door (Ruling B): fade
           * the closing song; the party visuals are the
           * controller's, and they stand. */
          stop: function () { questAudio.fadeLookAgain(); }
        },
        /* One post-win screen (2027-01-02): the seat's
         * second face — once the win's review settles into
         * the pattern selection in place, the seat serves
         * the visit's opening song through PowerOfTen's own
         * doors. (The seat itself stands only when the owner
         * also offers the celebration replay door.) */
        celebrationSelectionSong: {
          playing: function () {
            return !!(powerTen && powerTen.visitSongPlaying());
          },
          start: function () { if (powerTen) powerTen.attemptVisitSong(); },
          stop: function () { if (powerTen) powerTen.stopVisitSong(); }
        },
        celebrationSelectionActive: function () {
          return !!(powerTen && powerTen.postWinVisit &&
            powerTen.postWinVisit());
        },
        /* The celebration Sing's replay door (Matt,
         * 2027-01-02: a standing celebration carries its
         * Sing): the closing song's claim resets (a
         * deliberate replay is a fresh attempt), and the
         * win sequence re-presents the celebration it
         * committed — without its win identity, so no
         * receipt settles twice. */
        celebrationReplay: function () {
          if (questAudio.resetLookAgainClaim) {
            questAudio.resetLookAgainClaim();
          }
          if (winSeq && winSeq.replayCelebration) {
            winSeq.replayCelebration();
          }
        },
        /* The celebration Sing's two-silences readings,
         * from this page's own sound state (the visit
         * Sing's patternSong* readings, in the same
         * words): the soft kinds — the kid's mute, a
         * failed or unavailable verdict — wear the muted
         * face; the parent's hard silence alone retires
         * the seat; a muted press runs the page's one
         * unmute door, the sound icon's own branch. */
        singMuted: function () {
          if (!soundOn) return true;
          var st = questAudio.soundState && questAudio.soundState();
          return st === 'off' || st === 'unavailable';
        },
        singHardMuted: function () { return !soundAllowed; },
        singUnmute: function () { unmuteFromSing(); },
        /* The start's speech preemption (Matt,
         * 2027-01-01): the page's one speech stopper —
         * a celebration Sing start silences sounding
         * speech before the song, as every Sing start
         * does. */
        singStopSpeech: function () { stopSpeech(); },
        /* One Sing (Matt, 2027-01-02): while a lesson
         * seat stands in the banner — the Power lesson's
         * pill at its completion, the inverse pair's pill
         * on its completed board — that seat is this
         * surface's one Sing (its facade already covers
         * the closing song) and the celebration seat
         * stays down; everywhere else the celebration
         * stands, the celebration seat stands. */
        singCovered: function () {
          var pill = document.querySelector('.power-ten-speak');
          if (pill && !pill.hidden &&
              celebrateBanner.contains(pill)) return true;
          return !!document.querySelector('.iv-replay');
        }
      });
    }
    var pcTheme = parentConfig();
    /* The journey's world is the resolver's verdict — the parent
     * configuration's theme, resolved at first paint — never the
     * capability profile's legacy theme field, whose cars value
     * silently dressed unset setups in cars. */
    if (window.__theme && THEMES[window.__theme]) theme = window.__theme;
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
        if (celebration) celebration.cancelAudio();
        // Muting ends the wait: there is no audio to load any more.
        if (!clipsReady) { clipsReady = true; document.body.dataset.audio = 'ready'; updateChoiceState(); renderNextMove(); paintStatus(); }
      }
      else { questAudio.recoverSound(); }
      updateSoundToggle();
    });

    newMysteryBtn.addEventListener('click', function () {
      if (animating || !solved || (powerTen && (powerTen.awaitingPresentation() || powerTen.reviewPending()))) return;
      if (pair && exercise.inverse === 1 && continuationProblem()) {
        disableBannerButtons();
        var next = continuationProblem();
        /* The stage-2 exercise commits AT the tap (Matt's
         * transition ruling, 2026-12-30): pair.advance runs
         * the restore as the committed spec's opening
         * presentation, not as a wait before the deal. The
         * 'restoring' phase — and the input lock — holds
         * from the tap until the pair reports the stage
         * started (the mount's onStageStart hook); a refused
         * deal settles back to 'complete', as the old
         * post-restore fallback did. */
        if (!dealProblem(next.a, next.b, { operation: next.operation, mode: 'normal',
            inPlace: true, resume: true, cue: false, stageSource: 'inverse-stage' })) {
          setPhase('complete');
          return;
        }
        animating = true;
        setPhase('restoring');
        updateChoiceState();
        return;
      }
      if (pair && inverse.preview && exercise.inverse === 2) {
        forwardToGames();
        return;
      }
      if (powerTen && powerTen.startChoiceForButton('new')) return;
      if (powerTen && continuationProblem()) { startRequired(); return; }
      /* Unified Solve (solve-session.js): at this clean
       * boundary — no choice, no continuation, a fresh ordinary
       * draw is next — the shared session plan may hand the
       * session to a word turn. Every other case plays on here. */
      if (window.SolveSession && SolveSession.advanceFrom('numbers',
        { page: 'cancellation-quest.html', theme: theme,
          /* Leaving a selection screen (the pattern entry
           * stands): the landing deals at once — one
           * post-win screen (2027-01-02). */
          picked: document.body.classList.contains('pattern-entry'),
          served: exercise ? { kind: exercise.kind,
            operation: exercise.operation,
            inverse: exercise.inverse || 0, mode: exercise.mode }
            : undefined })) return;
      /* The Solve planner's guided directive (quest-planners.js):
       * a lesson or pair first half the plan dealt for this visit
       * is raised through the journey's own machinery before a
       * fresh ordinary draw. */
      if (questPlanners.consumePlannerDirective()) return;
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
    var keypadPeekBtn = $('#keypad-peek');
    if (keypadPeekBtn) keypadPeekBtn.addEventListener('click', function () { if (superHidden) revealSuperObjects(); });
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
    window.addEventListener('pagehide', function () { countingToken++; stopSpeech(); if (questAudio.leaveSongWindows) questAudio.leaveSongWindows(); if (celebration) celebration.cancelAudio(); });
    window.addEventListener('online', function () { if (soundOn) { unlockAudio(); retrySpritesNow(); } });
    // Warm audio on the first tap anywhere, so the choice-button tap
    // that follows is not the first gesture the context ever sees. A
    // refused unlock gets a fresh attempt here, so it may already be
    // running by the time the button is tapped.
    document.addEventListener('pointerdown', function () { if (soundOn) { if (questAudio.state.unlockRefused) resetUnlock(); unlockAudio(); if (!questAudio.state.spritesReady) retrySpritesNow(); } });
    /* Start-song tap-to-end: any tap while Let's Find
     * Out Why is sounding fades it out (the audio layer gives
     * this song its ~0.4s peter-out) and stops it; it never
     * resumes for that exercise. Capture phase, so the fade
     * begins with the tap itself, before the tapped thing's
     * own action runs — a Next tap that begins a new exercise
     * fades the old exercise's song first, and the new
     * exercise's own attempt happens later, in newProblem.
     * (Move taps also reach it via stopSpeech/beginMove;
     * this listener covers every other tap the same way.)
     * The trigger is the interaction, not the element type
     * (Matt, 2026-12-31): the listener originally fired only
     * for taps inside a <button>, but the board's own tap
     * surfaces — cars, counting and quantity cards, lanes —
     * are plain elements, so on a 25 + 48 exercise the song
     * played on through his tap on the "20" card, reachable
     * by its own fade door only when a button happened to
     * be tapped. Any tap ends it now; the one exemption
     * below is unchanged.
     * The ONE exemption is the sound toggle, and only while
     * the song is still PENDING (Matt, 2026-12-24): a toggle
     * tap then is a hurry/retry — it must never fade the
     * attempt or claim its slot, or the song it was meant to
     * revive can never load (device: a mute toggle on a
     * still-loading song killed it outright). While the song
     * is SOUNDING, a toggle tap fades it like any other
     * button tap: the toggle's own semantics cannot be
     * trusted to end it, because soundTap decides hurry vs
     * mute from the counting sprites and the context — on a
     * fresh page the song (preloaded separately, and smaller)
     * can already be sounding while the sprites are still
     * loading, so the tap reads as a hurry, the handler
     * returns early, and the song played on (device,
     * 2026-12-24: the first exercise only; later exercises,
     * sprites decoded, read as a genuine mute and stopSpeech
     * ended it). The toggle handler still decides the sound
     * PREFERENCE on its own terms — a hurry-state tap fades
     * the song here without muting the game, and a genuine
     * mute still ends the song through the handler's
     * stopSpeech as well.
     * The pattern visit is exempt (Arrival Phases,
     * 2026-12-31): the visit is the song's home, and taps
     * there are pattern selection — the song sings through
     * them, and only leaving the visit (the deal's own
     * leave door) or muting ends it. The ONE case that
     * still fades on the visit is the toggle tap above:
     * while the song is SOUNDING a toggle tap must end it
     * even there, or the 2026-12-24 first-exercise bug
     * returns on the visit (the entry visit is precisely a
     * fresh page: song sounding, sprites undecided). */
    document.addEventListener('click', function (e) {
      var t = e && e.target;
      if (t && questAudio.fadeFindOutWhy) {
        if (t.closest && t.closest('#sound-toggle') &&
            questAudio.findOutWhySounding && questAudio.findOutWhySounding()) {
          questAudio.fadeFindOutWhy();
          return;
        }
        if (document.body.classList.contains('pattern-entry')) return;
        if (t.closest && t.closest('#sound-toggle')) return;
        questAudio.fadeFindOutWhy();
      }
    }, true);

    if (theme) document.body.dataset.theme = theme; /* the resolver's verdict, restamped; no verdict: no stamp (follow-up, 2027-01-02) */
    buildChoices();
    var direct = inverse && inverse.first && powerTen &&
      inverse.allowed(parentConfig()) &&
      dealProblem(PAGE_OPERATION === 'addition' ? 10 : 13, 3, { inverse: 1, mode: 'normal', stageSource: 'inverse-direct' });
    if (!direct && !showJourney()) {
      /* One post-win screen (2027-01-02): a picked landing
       * deals at once — the pick was already made on the
       * leaving screen, so no entry visit stands here. */
      var pickedLanding = !!(window.SolveSession &&
        SolveSession.pickedArrival && SolveSession.pickedArrival());
      if (!pickedLanding &&
          (questStage ? questStage.commitEntry() : showPatternEntry())) {
        /* The next board is authorized by the chosen stamp. */
      } else {
        newRandomProblem(false);
      }
    }
    /* The gate releases only through the Stage: a deal or
     * review above released at its commit; settleEntry
     * commits the entry spec for a staying page whose
     * entry surface was no exercise board, and commits
     * nothing on a forwarding page. The direct release
     * remains only for harnesses that load no Stage. */
    if (questStage) questStage.settleEntry();
    else releaseInitialPresentation(false);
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
