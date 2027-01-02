/* Win Sequence — the shared win-presentation core of the two
 * Solve quests, extracted from the twin controllers
 * (addition-quest.js / cancellation-quest.js) on 2026-12-24.
 *
 * What lives here, single-source: the victory narration, the
 * celebrate() entry that warms the celebration song and hands
 * over to the quest's own showVictory, the required-presentation
 * path (shared celebration controller, or the illustrated
 * fallback when that module is absent — including the no-code
 * failsafe that can never trap continuation), the committed-win
 * replay presentation, and the celebration Sing's replay door
 * (replayCelebration: the last committed presentation
 * re-presented without its win identity, its song
 * re-triggered — the receipt never settles twice). What deliberately stays in
 * each controller: showVictory itself (a declared twin-parity
 * difference — the answer flyer anchors differently per
 * operation), commitSolvedExercise (engine shapes differ), the
 * move-song families (Ten in One vs Still Ten / Here to Stay),
 * and every per-operation state variable. (Slice 12 update:
 * commitSolvedExercise now lives here too — see below.)
 *
 * The split follows quest-audio.js: create(deps) is a factory,
 * each quest passes accessor closures over its own live state
 * (the QuestAudio.create pattern), so this module holds no
 * quest state of its own except the two presentation handles
 * that were controller-private before the move
 * (victoryNarratedKey, fallbackCelebration — now factory
 * instance state, one instance per quest page). Behaviour is
 * the verbatim pre-extraction behaviour: no timing, wording,
 * song or sequencing change. A change here lands in both
 * quests at once; the twin-parity registry declares these
 * functions shared (hash-pinned in win-sequence.js, including
 * narrateVictory's nested clip helper) and its suite fails if
 * a controller re-introduces a private copy of any of them.
 *
 * Slice 12 (declared-differences parameterization, group (i)
 * state-shape): commitSolvedExercise's two bodies differed
 * ONLY by the engine state shape — E.isSolved(st, solution)
 * with dest/source sides (addition) vs E.isSolved(st) with
 * left/right (cancellation), the committed answer/remaining
 * fields following the same split — so that shape is the ONE
 * declared parameter, deps.stateShape { isSolved, answerOf,
 * remainingOf }, supplied per controller as exactly those
 * expressions over its own engine and live solution. The
 * difference is preserved as the parameter, never flattened.
 * committedWin stays a controller slot, written through
 * deps.setCommittedWin; prediction is read through a getter.
 */
(function (root) {
  'use strict';

  function createWinSequence(deps) {
    var victoryNarratedKey = null;
    var fallbackCelebration = null;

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
    async function narrateVictory(answer) {
      if (!deps.isSoundOn() || document.hidden) return;
      var key = (deps.exercise() && deps.exercise().id) || (deps.solution().a + ':' + deps.solution().b);
      if (victoryNarratedKey === key) return;
      victoryNarratedKey = key;
      var flipKey = 'victory-voice-flip:' + deps.profileName();
      var flip = deps.read(flipKey, '0') === '1';
      deps.store(flipKey, flip ? '0' : '1');
      var first = flip ? 'boy' : 'girl';
      var second = flip ? 'girl' : 'boy';
      var token = deps.questAudio().state.speechToken;
      function clip(kind, frag, opts) {
        opts = opts || {};
        return deps.playFragment({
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
      var prepared = await deps.questAudio().prepareFragments(
        [[first, 'victory-got-it'], [second, 'victory-answer-is'],
         [first, 'num-' + answer]]);
      if (!prepared || !deps.isSoundOn() || token !== deps.questAudio().state.speechToken) return;
      var gotIt = await clip(first, 'victory-got-it');
      if (gotIt.failed || !deps.isSoundOn() || token !== deps.questAudio().state.speechToken) return;
      await new Promise(function (r) { setTimeout(r, 350); });
      if (!deps.isSoundOn() || token !== deps.questAudio().state.speechToken) return;
      var answerIs = await clip(second, 'victory-answer-is');
      if (answerIs.failed || !deps.isSoundOn() || token !== deps.questAudio().state.speechToken) return;
      await new Promise(function (r) { setTimeout(r, 550); });
      if (!deps.isSoundOn() || token !== deps.questAudio().state.speechToken) return;
      /* Only the answer number itself is quantity speech, and the
       * quantity it names is the equation answer — not either panel. */
      await clip(first, 'num-' + answer,
        { detuneCents: 140, gain: 1.25, attribution: { target: deps.eqQ() } });
    }

  /* Missing-controller celebration: the shared, self-contained
     * illustrated fallback (celebration-fallback.js; the reserve in
     * quest-celebration.js covers its own absence). It celebrates
     * every win — including wins without a receipt id, which get
     * the illustrated beat and simply have no receipt to settle —
     * and its handle is bound to this quest: starting a new
     * problem or advancing the review cancels it, so it can never
     * leave a stale overlay or settle a receipt late. */
    function cancelFallbackCelebration() {
      if (!fallbackCelebration) return;
      var handle = fallbackCelebration;
      fallbackCelebration = null;
      handle.cancel();
    }
    /* The celebration scroll guarantee (Matt, 2026-12-30):
     * every presentation this door commits must begin in
     * view — the celebration and its Next — so once the
     * presentation is staged (shared controller, illustrated
     * fallback, or the no-code failsafe), the banner is
     * framed through the shared celebration module's one
     * helper (QuestCelebration.scrollToCelebration), exactly
     * once per presentRequired call. The banner is the
     * celebration's home on both quests: showVictory unhides
     * it (and Next, its child) before calling here, the
     * controller stages its display inside it, and the
     * fallback presents into it. */
    function frameCelebration() {
      var QC = window.QuestCelebration;
      var banner = deps.celebrateBanner && deps.celebrateBanner();
      if (!QC || !QC.scrollToCelebration || !banner) return;
      try {
        QC.scrollToCelebration(banner, null, deps.reducedMotion);
      } catch (e) { /* framing never breaks a presentation */ }
    }
    /* The last presentation this door committed, kept for
     * the celebration Sing's replay: a replay re-presents
     * the same celebration WITHOUT its win identity — the
     * receipt was settled by the original presentRequired
     * and must never settle twice — flagged a replay, so
     * the controller re-stages the standing presentation's
     * own draw (the seat's contract on every surface: this
     * party again, identical), and re-triggers its song
     * through the controller. (Removed with the seat by
     * the 2027-01-01 One Sing re-scope; restored by Matt's
     * 2027-01-02 ruling that a standing celebration
     * carries its Sing.) */
    var lastInfo = null;
    function replayCelebration() {
      var celebration = deps.celebration();
      if (!celebration || !lastInfo) return;
      var info = Object.assign({}, lastInfo);
      delete info.id;
      info.replay = true;
      celebration.present(info);
      if (celebration.playCelebrationSong) {
        celebration.playCelebrationSong();
      }
    }
    function presentRequired(info) {
      lastInfo = info;
      var celebration = deps.celebration();
      if (!celebration) {
        cancelFallbackCelebration();
        var FB = window.CelebrationFallback;
        var QC = window.QuestCelebration;
        var presentFb = FB && FB.present
          ? function (opts) { return FB.present(document, opts); }
          : QC && QC.presentFallback
            ? function (opts) { return QC.presentFallback(document, opts); }
            : null;
        if (!presentFb || !deps.celebrateBanner()) {
          /* No illustrated fallback code survived at all: never
           * trap continuation behind an unsettled receipt. Settle
           * after the same bounded beat the old path used; the
           * timer is bound to this quest and cancelled with it. */
          if (!info.id || !deps.powerTen()) return Promise.resolve();
          var failsafe = { promise: Promise.resolve(), cancel: null };
          var timer = setTimeout(function () {
            if (fallbackCelebration === failsafe) fallbackCelebration = null;
            deps.powerTen().finishPresentation(info.id, 'fallback');
          }, 500);
          failsafe.cancel = function () { clearTimeout(timer); };
          fallbackCelebration = failsafe;
          frameCelebration();
          return failsafe.promise;
        }
        var handle = presentFb({ banner: deps.celebrateBanner(),
          before: deps.celebrateBanner().querySelector('.victory-shelf'),
          achievement: info.achievement || null, theme: deps.theme(),
          still: deps.reducedMotion() });
        fallbackCelebration = handle;
        frameCelebration();
        return handle.promise.then(function (status) {
          if (fallbackCelebration === handle) fallbackCelebration = null;
          if (status === 'fallback' && info.id && deps.powerTen()) {
            deps.powerTen().finishPresentation(info.id, 'fallback');
          }
        });
      }
      if (!info.id) {
        celebration.present(info);
        frameCelebration();
        return celebration.done();
      }
      var presented = celebration.presentRequired(info, function (status) {
        deps.powerTen().finishPresentation(info.id, status);
      });
      frameCelebration();
      return presented;
    }

    async function celebrate(opts) {
      /* Warm the celebration song during the win sequence, so
       * the controller's attempt at the performance can start
       * without a wait. Warming never claims its exercise slot.
       * The next exercise's opening song warms alongside: its
       * trigger is that exercise's first instant, and the
       * pattern step between the two exercises is the last
       * chance to land its load before then (the boot gate
       * warms it first; this is the retry when that load
       * failed — a failed load never latches). */
      if (deps.questAudio().warmLookAgain) deps.questAudio().warmLookAgain();
      if (deps.questAudio().warmFindOutWhy) deps.questAudio().warmFindOutWhy();
      try {
        await deps.showVictory(opts);
      } catch (error) {
        if (!deps.committedWin()) throw error;
        presentCommitted(deps.committedWin(), true);
      }
    }

    function presentCommitted(win, fallback) {
      if (!fallback) deps.newProblem(win.a, win.b, { display: true, stageSource: 'win-replay' });
      deps.openContinuation('');
      /* The finishing moment's own seating, in showVictory's
       * order: the banner stands open BEFORE the collection
       * presentation measures its flights, so the +1 flyer
       * starts exactly at the final answer — presentWin's own
       * contract is that origin rects are captured after the
       * layout settles, and a banner that only opens
       * mid-measurement (the pattern-entry unhide inside
       * presentWin) leaves the flyer starting above the answer
       * instead of out of it (device report, 2027-01-01). */
      var banner = deps.celebrateBanner && deps.celebrateBanner();
      if (banner) { banner.hidden = false; banner.classList.add('show'); }
      /* A committed win re-presented IS the win's final
       * celebration, presented as one: same lifecycle
       * generation, same finalCelebration music model (the
       * song is the only music — no motif, no seasonal slot),
       * same pattern-completion carriage, exactly as
       * showVictory presents it; anything less made the
       * replay a lesser ceremony than the win it stood for,
       * and the Sing re-armed a motif instead of the song.
       * The song itself is still never attempted by the
       * replay — the attempt remains showVictory's and the
       * Sing's. */
      var lifeGen = window.QuestCelebration
        ? QuestCelebration.lifecycle.begin(win.kind === 'power' ? 'power' : 'ordinary') : null;
      var ready = fallback ? Promise.resolve() : deps.powerTen().presentWin(win, deps.eqQ());
      if (lifeGen != null && window.QuestCelebration) {
        QuestCelebration.lifecycle.mark('collection', lifeGen);
      }
      var patternPlay = (!fallback && deps.powerTen() && deps.powerTen().patternCompletion)
        ? deps.powerTen().patternCompletion() : null;
      var info = { id: win.id, kind: win.kind, theme: deps.theme(), ready: ready,
        fallback: fallback, finalCelebration: true, lifeGen: lifeGen,
        priority: !!(win.completion || win.discovery), achievement: win.achievement,
        patternPlay: patternPlay,
        math: deps.completedMath(win) };
      if (fallback) { presentRequired(info); return; }
      /* Sequenced as the win itself sequences it: showVictory
       * presents only after the collection flight has landed
       * (its presentWin resolved during the narration), so
       * the performance — and the receipt window validating
       * it — starts from a settled page. Presenting in the
       * flight's own beat stacked its latency inside that
       * window, and on a cold page the receipt fell back to
       * the static beat before the stage had played (device
       * report, 2027-01-01). The bound only keeps a wedged
       * flight from trapping the presentation. */
      var landed = false;
      var presentWhenLanded = function () {
        if (landed) return;
        landed = true;
        presentRequired(info);
      };
      Promise.resolve(ready).catch(function () {}).then(presentWhenLanded);
      setTimeout(presentWhenLanded, 10000);
    }
    /* Commit a solved exercise to Power exactly once. Verbatim
     * pre-extraction body with the engine state shape as the
     * declared deps.stateShape parameter. */
    function commitSolvedExercise(st) {
      var powerTen = deps.powerTen();
      if (!powerTen || !deps.exercise() || deps.committedWin() || !deps.stateShape.isSolved(st)) return;
      deps.setCommittedWin(powerTen.commitExercise(deps.exercise().id, {
        operation: deps.exercise().operation, a: deps.solution().a, b: deps.solution().b, answer: deps.stateShape.answerOf(st), remaining: deps.stateShape.remainingOf(st),
        mental: !!(deps.prediction() && deps.prediction().super)
      }));
      /* The commit IS the exercise's submission (Matt,
       * 2026-12-31): the pattern slot settles at this beat,
       * so the strip's Undo/Redo return leaves with the
       * solving move — not at the win presentation seconds
       * later, through whose celebration it stood visible
       * but unusable. */
      if (powerTen.settlePatternSlot) powerTen.settlePatternSlot();
    }

    return {
      narrateVictory: narrateVictory,
      celebrate: celebrate,
      presentRequired: presentRequired,
      replayCelebration: replayCelebration,
      presentCommitted: presentCommitted,
      cancelFallbackCelebration: cancelFallbackCelebration,
      commitSolvedExercise: commitSolvedExercise
    };
  }

  var api = { create: createWinSequence };
  root.WinSequence = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
