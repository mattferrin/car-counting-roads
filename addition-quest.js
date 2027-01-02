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
  /* Storage & the durable record are single-source in
   * quest-storage.js (QuestStorage.create, twin-controller
   * unification slice 4): the shared functions are bound to the
   * same local names, so no call site changed. The ONE declared
   * parameter is this quest's storage prefix ('aq-'),
   * passed as deps.prefix; the live profile/exercise/solution/
   * stepIndex state arrives through deps accessors closing over
   * THIS controller's own var slots — one slot per variable,
   * never a copy — so the shared key builders always scope to
   * the hosting controller's live exercise, including a hosted
   * inverse stage. restoreBoardProgress stays below: its board
   * reconstruction is a declared twin difference. */
  var questStorage = window.QuestStorage.create({
    prefix: 'aq-',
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
      isSolved: function (st) { return E.isSolved(st, solution); },
      answerOf: function (st) { return st[solution.destSide]; },
      remainingOf: function (st) { return st[solution.sourceSide]; }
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
    remainingOf: function (st) { return st[solution.sourceSide]; },
    getOriginalRemaining: function () { return originalS; },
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
    markAriaHidden: false,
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
    extraBoundaryClass: null,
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
    remainingOf: function (st) { return st[solution.sourceSide]; },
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

  var eqA, eqB, eqQ, leftNum, rightNum, leftGrid, rightGrid,
      leftSide, rightSide, captionBar, newMysteryBtn, cheerEl, celebrateBanner, pageEl,
      choiceRowEl, totalBadge,
      keypadSheet, keypadEquation, keypadOk, guessCheerEl,
      superMysteryBtn, normalMysteryBtn, superPeekEl, superPeekBtn, keypadCloseBtn, keypadFeedback,
      superChestEl, superChestMiniEl, superFlashEl,
      iKnowBtn, routeStepEl, routeTextEl;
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
  /* The counting-view lifecycle (ensureCountingView, clearCounting,
   * resetCounting, syncCounting) is single-source in quest-counting.js
   * (slice 9; the full counting note lives in the header there).
   * countingView / lastCounting / countingToken stay as this
   * controller's var slots above: the factory reaches countingView
   * and countingToken through get/set deps accessors, and the
   * counting sequences below keep reading and writing the slots
   * directly. */

  /* ---------- voices: pre-recorded clips, two distinct voices ---------- */
  var clipsReady = false;

  /* onClipsReady is the settled-preload notification: it flips
   * the page to its ready display (toggle, status and caption
   * together) and opens a Super keypad that was waiting on the
   * voices. There is no boot gate — play is never held on the
   * preload; the transport (quest-audio.js) owns loading, retry
   * and the unlock, and a sequence whose recordings are not
   * ready counts visually in silence. */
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
    if (superHidden && !keypadOpen && !solved && !superPromisePending()) openKeypad(true);
  }

  /* attachWave is single-source in quest-counting.js (slice 9). */

  /* cancelAttemptFeedback / speakAttemptFeedback are single-source
   * in quest-prediction.js (slice 6; the full feedback note lives
   * in the header there). */

  /* Entered-number speaker (syncSpeakerButton, setSpeakerSpeaking,
   * speakEnteredNumber and its nested stale guard) is single-source
   * in quest-keypad.js (slice 8; the full speaker note lives in the
   * header there). */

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
  /* rollUnit / rollSteps are single-source in quest-counting.js
   * (slice 9; rollDigits stays in this controller as a declared
   * twin difference and calls the shared aliases). */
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

  /* The rest rects of the given objects on one side, derived
   * from the layout plan at the current step instead of measured
   * node by node: layoutPools positions every object purely
   * from the plan's display slots (QuestGeometry.slotRect), and
   * a move only starts from rest (input is locked while anything
   * animates), so the derived rect is the rect the browser
   * would report. One grid-origin read serves the whole batch;
   * the per-object getBoundingClientRect calls this replaces
   * were forcing a whole-scene style recalculation per object
   * per move on the floor tablet. An id the plan does not place
   * (never expected — a plan/DOM mismatch) falls back to a live
   * read rather than inventing a position. */
  function restRectsFor(grid, side, ids) {
    var plan = window.AdditionLayout.plan(solution, stepIndex);
    var positions = plan[side];
    var display = displaySlots(side, positions.length, plan.rows, positions);
    var posById = new Map(display.map(function (p) { return [p.id, p]; }));
    var geometry = geometryFor(grid, false, positions.length, side);
    var origin = grid.getBoundingClientRect();
    var byId = new Map($all('.obj', grid).map(function (n) {
      return [Number(n.dataset.id), n];
    }));
    var out = new Map();
    ids.forEach(function (id) {
      var pos = posById.get(id), node = byId.get(id);
      out.set(id, pos ? QuestGeometry.slotRect(geometry, pos, origin)
        : node ? node.getBoundingClientRect() : null);
    });
    return out;
  }

  /* Rects for the quantity-annotation view's spatial draw, from
   * the same remembered layout positions the flights use: the
   * annotation module otherwise measures every board object to
   * place its bond labels, and its draws happen at move finish,
   * settle and geometry-watch redraws — all moments when the
   * board stands at the current plan, so the derived rects are
   * the live ones. One origin read per grid serves a whole
   * draw; a node the plan does not place (a retained annotation
   * redrawing over the next deal) falls back to a live read. */
  function annotationRects(nodes) {
    var plan = window.AdditionLayout.plan(solution, stepIndex);
    var cache = {};
    var out = new Map();
    nodes.forEach(function (node) {
      var side = rightGrid && rightGrid.contains(node) ? 'right' : 'left';
      if (!cache[side]) {
        var grid = side === 'right' ? rightGrid : leftGrid;
        var display = displaySlots(side, plan[side].length, plan.rows, plan[side]);
        cache[side] = {
          origin: grid.getBoundingClientRect(),
          geometry: geometryFor(grid, false, plan[side].length, side),
          posById: new Map(display.map(function (p) { return [p.id, p]; }))
        };
      }
      var c = cache[side];
      var pos = c.posById.get(Number(node.dataset.id));
      out.set(node, pos ? QuestGeometry.slotRect(c.geometry, pos, c.origin)
        : node.getBoundingClientRect());
    });
    return out;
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
  /* answerEntered is single-source in quest-keypad.js (slice 8). */
  /* startExerciseSong is single-source in quest-song-dance.js
   * (QuestSongDance.create, twin-controller unification slice 10). */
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
  /* quietBoundaries is single-source in quest-counting.js (slice 9). */
  var boundaryBeat = 0;
  /* clearBoundaryMarks is single-source in quest-counting.js
   * (slice 12; its one-token difference is the factory's
   * extraBoundaryClass declared parameter). */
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
      setStyle(grid, 'height', geometry.rows(0, displayRows).height + 'px');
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

      var ordered = [];
      positions.forEach(function (pos, posIndex) {
        var n = byId.get(pos.id);
        if (!n) return;
        /* Canonical layout wins over any stale transit fill. */
        if (window.RoadTransit) window.RoadTransit.cancelAnimations(n);
        ordered.push(n);
        var old = n.style.transform;
        var slot = geometry.slot(display[posIndex].x, display[posIndex].y);
        var target = 'translate(' + slot.left + 'px,' + slot.top + 'px)';
        setStyle(n, 'width', width + 'px'); setStyle(n, 'height', height + 'px');
        if (n.classList.contains('emoji')) setStyle(n, 'fontSize', Math.max(10, Math.round(Math.min(width, height) * 0.9)) + 'px');
        setData(n, 'x', pos.x); setData(n, 'y', pos.y);
        setStyle(n, 'transform', target);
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
      /* Keep DOM order canonical, so slices name the right
       * objects — through the retained-scene door, so a pass
       * whose order already stands writes nothing at all. */
      retainOrder(grid, ordered);
    });
    // The need cue tracks the current state only: a preview layout
    // for the next state clears it (the flying cars own those
    // slots), the settle layout repaints it for the new state.
    if (step == null) paintNeedSlots();
    else $all('.need-slot').forEach(function (node) { node.remove(); });
    roadScene();
    return Promise.all(jobs);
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
    if (window.QuantityAnnotations) QuantityAnnotations.clear(document);
    layoutPools(false);
    if (powerTen) powerTen.refresh('resize');
  }
  
  

  var pair = null;
  var inverse = window.InverseQuest;
  

  /* Moves remain: in guided mode the engine's fixed list decides; in
   * strategic mode the list is rewritten as moves are played (and the
   * strategic path can outgrow the guided list), so the current
   * state's source side decides instead. */
  /* movesRemain is single-source in quest-solve-routes.js
   * (slice 12; its state-shape difference is the factory's
   * remainingOf declared parameter). */

  function updateChoiceState() {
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
    var T = THEMES[theme] || themeTable(); /* no verdict: the empty table — a forwarding page paints no world (follow-up, 2027-01-02) */
    var num = which === 'left' ? leftNum : rightNum;
    var grid = which === 'left' ? leftGrid : rightGrid;
    var sym = which === 'left' ? 'ones' : 'tens';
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

  

  function renderTotal() {
    // The badge must never name the total: the total IS the answer,
    // and naming it would give the prediction away. The lesson — the
    // total never changes as things move over — is in the words.
    totalBadge.textContent = P.TOTAL_BADGE_TEXT;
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
  


  /* Focal visibility: a brief effect whose focal point is offscreen
   * is an effect the child never sees. Before such moments (answer
   * flight, guess flight), scroll just enough to frame the focal
   * elements; no scroll when already visible. */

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

  /* speakCountWord is single-source in quest-counting.js (slice 9). */


  /* ---------- strategic choice badges ----------
   * groupRows is single-source in quest-counting.js (slice 9; the
   * full grouping note lives in the header there). */

  

  
  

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

  /* roadScene is single-source in quest-counting.js (slice 9). */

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
  function onesRowRect(grid, origin) {
    /* The ring sits on the ones row as it stands before the move —
     * where the existing ones are — not the post-move row count
     * (a completed ten would shift it a row past them). The
     * caller passes the destination origin it already holds when
     * it has a current one (the move's refreshed dstOrigin), so
     * placing the ring costs no extra layout read. */
    var current = solution.states[stepIndex][solution.destSide];
    var geometry = geometryFor(grid, false, current, solution.destSide);
    var y = displayOnesRow(solution.destSide, current);
    return QuestGeometry.inViewport(geometry.bounds([{ x: 0, y: y }, { x: 9, y: y }]),
      origin || grid.getBoundingClientRect());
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
  function liftObjects(grid, amount, moving, knownRects) {
    var glow = glowClassFor(amount);
    var byId = new Map($all('.obj', grid).map(function (n) { return [Number(n.dataset.id), n]; }));
    var picked = moving.map(function (id) { return byId.get(id); }).filter(Boolean);
    if (!picked.length) return null;
    /* Rest positions come from the caller's plan-derived rects
     * (restRectsFor) — measuring every picked node here was one
     * of the per-object layout reads the floor profile indicts.
     * A missing entry falls back to the live read. */
    var rects = picked.map(function (n) {
      var known = knownRects && knownRects.get(Number(n.dataset.id));
      return known || n.getBoundingClientRect();
    });
    var left = Math.min.apply(null, rects.map(function (r) { return r.left; }));
    var top = Math.min.apply(null, rects.map(function (r) { return r.top; }));
    var right = Math.max.apply(null, rects.map(function (r) { return r.right; }));
    var bottom = Math.max.apply(null, rects.map(function (r) { return r.bottom; }));
    var wrap = el('div', 'flying telegraph ' + glow);
    /* The wrap's union rect in DOCUMENT coordinates: scroll
     * cannot move it, and the preview shift below updates it, so
     * beat flights can place their units from it (plus the
     * current scroll) instead of measuring the wrap's children
     * again on every beat. */
    wrap.__docRect = { left: left + window.scrollX, top: top + window.scrollY,
      width: right - left, height: bottom - top };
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
        if (event) annotation = quantities.move(event, dstGrid, nextPlan[dstSide], srcGrid,
          { measureObjects: annotationRects });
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
      /* Source rects from the remembered layout (restRectsFor),
       * not per-object measurement — see the helper. The rects
       * are kept current through the preview/scroll shifts below
       * by translating them with the same deltas that move the
       * wrappers, which is exactly what re-measuring would
       * report (the objects' own transforms never change there). */
      var srcRectById = restRectsFor(srcGrid, srcSide, moving);
      var shiftRectBy = function (r, dx, dy) {
        return r ? { left: r.left + dx, top: r.top + dy, width: r.width,
          height: r.height, right: r.right + dx, bottom: r.bottom + dy,
          x: r.left + dx, y: r.top + dy } : r;
      };
      /* Where each flown unit's flight ends, recorded by
       * startBeatFlight: the road's final keyframe lands the
       * unit's centre exactly on its destination centre, so the
       * landing offset is derivable from the recorded end point
       * (plus the two scroll positions) instead of measuring
       * every arrived node. */
      var flightLanding = new Map();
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
        return liftObjects(srcGrid, ids.length, ids, srcRectById);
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
            if (w.__docRect) {
              w.__docRect.left += shiftX;
              w.__docRect.top += shiftY;
            }
          });
          moving.forEach(function (id) {
            srcRectById.set(id, shiftRectBy(srcRectById.get(id), shiftX, shiftY));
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
        /* The wrappers' rects come from their remembered
         * document rects (liftObjects, kept current by the
         * preview shift) less the current scroll — measuring
         * each wrapper here was another per-move layout read. */
        var srcRects = wraps.length
          ? wraps.map(function (w) {
              return w.__docRect
                ? { left: w.__docRect.left - window.scrollX,
                    top: w.__docRect.top - window.scrollY,
                    width: w.__docRect.width, height: w.__docRect.height,
                    right: w.__docRect.left - window.scrollX + w.__docRect.width,
                    bottom: w.__docRect.top - window.scrollY + w.__docRect.height }
                : w.getBoundingClientRect();
            })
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
            /* Scrolling moves every viewport rect up by the
             * scroll delta; the remembered source rects shift
             * with it instead of being re-measured. */
            moving.forEach(function (id) {
              srcRectById.set(id, shiftRectBy(srcRectById.get(id), 0, -frameDelta));
            });
          }
        }
      }
      if (!rm) {
        var ringClass = ringClassFor(compSizes);
        ring = powerAmount ? null : showDestRing(regroup ? onesRowRect(dstGrid, dstOrigin) : targetRect, ringClass, glow);
        if (btn && amount !== 1 && !powerAmount) {
          var wr0 = wrap && wrap.__docRect
            ? { left: wrap.__docRect.left - window.scrollX,
                top: wrap.__docRect.top - window.scrollY,
                width: wrap.__docRect.width, height: wrap.__docRect.height }
            : wrap ? wrap.getBoundingClientRect() : { left: 0, top: 0, width: 0, height: 0 };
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
          /* The unit's centre from the wrapper's remembered
           * document rect plus the offset liftObjects wrote
           * into the unit's own style — measuring every unit on
           * every beat was the counting sync's per-beat layout
           * read. A wrapper without a remembered rect (never
           * expected) falls back to the live read. */
          var from, unitW;
          if (beatWrap.__docRect) {
            unitW = parseFloat(node.style.width);
            from = {
              x: beatWrap.__docRect.left - window.scrollX +
                parseFloat(node.style.left) + unitW / 2,
              y: beatWrap.__docRect.top - window.scrollY +
                parseFloat(node.style.top) +
                parseFloat(node.style.height) / 2
            };
          } else {
            var r = node.getBoundingClientRect();
            unitW = r.width;
            from = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
          }
          var to = { x: freshOrigin.left + slot.left + slot.width / 2,
                     y: freshOrigin.top + slot.top + slot.height / 2 };
          flightLanding.set(node, { toX: to.x, toY: to.y,
            scrollX: window.scrollX, scrollY: window.scrollY,
            w: unitW, h: parseFloat(node.style.height) || unitW });
          units.push({ node: node, from: from, to: to, width: unitW });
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
      /* Landed offsets from the recorded flight ends (see
       * flightLanding): the unit's centre in document space is
       * its recorded destination centre plus the scroll at its
       * beat; the destination grid's document position is its
       * fresh rect plus the scroll now — board-level shifts
       * between beat and landing move both and cancel. A unit
       * with no recorded flight (one the beat skipped) keeps
       * the live read. */
      var landed = arrived.map(function (n) {
        var rec = !rm ? flightLanding.get(n) : null;
        if (rec) {
          return { node: n, ok: true,
            x: rec.toX + rec.scrollX - rec.w / 2 - dstRect.left - window.scrollX,
            y: rec.toY + rec.scrollY - rec.h / 2 - dstRect.top - window.scrollY };
        }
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

  /* Undo the last played move (Matt, 2027-01-02 — the
   * missing-Undo defect, found in play on the subtraction
   * page's 13 − 3 and swept to this twin in the same
   * change). The rule: a move is a manipulation of the
   * board, not an answer, so it always carries a reverse
   * gear while the exercise is in play. States are a pure
   * function of the played move amounts, so stepping back
   * one move and repainting from the restored state — the
   * repaint a resume performs — is the whole reversal;
   * the persisted board record trims with the step, so a
   * reload after an undo resumes at the restored state
   * too. Attempts are untouched: a move never consumed
   * one, so its reversal returns none. The Power panel
   * owns the board while its lesson is active (its moves
   * are the lesson's own answers, reached through the
   * panel's flow), and a solved exercise is committed —
   * neither state offers the reversal. The clears mirror
   * this controller's own move start, so no trace of the
   * reversed move outlives it. */
  function undoLastMove() {
    if (!solution || stepIndex <= 0 || animating || solved ||
        autoCompleting || keypadOpen || superHidden) return;
    if (powerTen && powerTen.active()) return;
    stopSpeech();
    stepIndex--;
    var st = solution.states[stepIndex];
    lastCounting = null;
    clearRmHold();
    clearCounting();
    if (window.QuantityAnnotations) QuantityAnnotations.clear(document);
    renderSide('left', st.left, false);
    renderSide('right', st.right, false);
    layoutPools(false);
    if (pair && pair.restoreProgress) {
      pair.restoreProgress(solution.moves.slice(0, stepIndex));
    }
    resetCounting(st.left, st.right);
    persistBoardProgress();
    refreshChoices();
    updateChoiceState();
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
    ensureCaptionClear();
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
  var PAGE_OPERATION = 'addition';
  
  
  
  
  
  
  
  

  

  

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
  

  

  function newProblem(a, b, opts) {
    if (animating) return false;
    opts = opts || {};
    /* A pattern visit standing as this deal begins is the
     * deal's door (Arrival Phases, 2026-12-31): a Power
     * lesson dealt out of it opens its first question at
     * once (the start call below passes it as immediate). */
    var fromPatternVisit = patternEntry;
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
      /* A board restored mid-lesson (stepIndex 1) already
       * holds question 1's move: the panel resumes at
       * question 2 over it (see PowerOfTen start's
       * atAnchor), never re-asking the played move. */
      powerTen.start(PowerOfTen.plan('addition', a, b),
        { atAnchor: restoredBoard && stepIndex === 1,
          immediate: fromPatternVisit });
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
      /* Only the focal ten wears the ten green (Matt,
       * 2026-12-31): the ten this split just completed —
       * the newest ten band (the first band in display
       * order when the destination is the mirrored bottom
       * garage, the focalBandsFor rule), never every ten
       * the anchor group happens to hold. */
      var tenBands = $all('.rowband.ten', destination);
      var focalBand = destination === rightGrid ? tenBands[0] : tenBands[tenBands.length - 1];
      powerTen.mark(focalBand ? [focalBand] : [], 'ten');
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
    return p && dealProblem(p.a, p.b, { stageSource: 'random' });
  }

  /* ---------- theme / sound ---------- */
  function setTheme(t) {
    if (animating) return;
    clearCounting(); lastCounting = null;
    if (window.QuantityAnnotations) QuantityAnnotations.clear(document);
    theme = THEMES[t] ? t : theme;
    if (pair) pair.theme(THEMES[theme] || themeTable());
    if (theme) document.body.dataset.theme = theme; /* no verdict: no stamp — never the string "null", never an invented world */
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
    try { localStorage.setItem('cq-sound', 'on'); } catch (e) {}
    questAudio.recoverSound();
    updateSoundToggle();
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
    routeTextEl = $('#route-text');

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
          return { things: T.things, color: solution.sourceSide === 'left' ? T.leftColor : T.rightColor };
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
          playCue: function (kind) { return questAudio.playPowerCue ? questAudio.playPowerCue(kind, 'addition') : null; },
          cues: function (kind) { return questAudio.powerCues ? questAudio.powerCues(kind, 'addition') : null; },
          warm: function () { if (questAudio.warmPowerCue) questAudio.warmPowerCue('question1', 'addition'); },
          playSong: function () { return questAudio.playPowerSong ? questAudio.playPowerSong('addition') : null; },
          playingSong: function () { return questAudio.powerSongPlaying ? questAudio.powerSongPlaying('addition') : false; },
          fadeSong: function () { return questAudio.fadePowerSong ? questAudio.fadePowerSong('addition') : null; },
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
        if (celebration) celebration.cancelAudio();
        // Muting ends the wait: there is no audio to load any more.
        if (!clipsReady) { clipsReady = true; document.body.dataset.audio = 'ready'; updateChoiceState(); paintStatus(); }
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
        { page: 'addition-quest.html', theme: theme,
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
    document.addEventListener('visibilitychange', function () { if (document.hidden) { lastCounting = null; stopSpeech(); if (celebration) celebration.cancelAudio(); } else { /* Return from idle: release a final-move song wait whose timers died with the backgrounded page, and let PowerOfTen settle any win presentation or review whose beats died too, so continuation can never stay disabled. */ reviveTenInOneMoment(); if (powerTen && powerTen.recoverOnReturn) powerTen.recoverOnReturn(); if (soundOn) { questAudio.state.audioDegradedShown = false; if (questAudio.state.unlockRefused) resetUnlock(); unlockAudio(); retrySpritesNow(); } } });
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
    renderSideRoles();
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
        newRandomProblem();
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
    window.AdditionQuestFlight = { stageCurrent: function () { return questStage ? questStage.current() : null; }, rollDigits: rollDigits, startRoll: startRoll, phases: PHASES, flightDurationFor: flightDurationFor, compositionSizes: compositionSizes, stagingRectFor: stagingRectFor, ringClassFor: ringClassFor, tenInOneComposeInPlan: tenInOneComposeInPlan };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
