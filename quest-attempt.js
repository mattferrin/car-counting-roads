/* Quest Attempt — the shared attempt-state core of the two
 * Solve quests, extracted from the twin controllers
 * (addition-quest.js / cancellation-quest.js) on 2026-12-24
 * (twin-controller unification slice 5).
 *
 * What lives here, single-source: the attempt-state lifecycle
 * (ensureAttemptState, loadAttemptState, persistAttemptState,
 * renderAttemptState, syncAttemptValue, attemptAwaitingMove)
 * and the three progression-identity readers that the attempt
 * and journey code share (currentExerciseId,
 * continuationProblem, enabledQuestOperations). These were
 * byte-identical in both controllers.
 *
 * Inverse-stage scoping (the slice's adversarial fact): attempt
 * state is scoped by exercise id, and each controller hosts
 * the OPPOSITE operation's inverse stage — an accessor reading
 * the wrong side's live exercise would pass static checks and
 * corrupt restores only in inverse play. The defence here is
 * structural: NO function in this module reads an exercise or
 * a solution directly at all. Exercise scoping arrives only
 * through the SAME controller's QuestStorage instance
 * (deps.storage: attemptStorageKey / attemptScopeKey /
 * readRecord / mirrorRecord / clearDurableRecord, bound at
 * creation to that controller's own exercise slot in slice 4),
 * and every other live slot — attemptState, keypadValue,
 * attemptView, keypadSheet, powerTen — arrives through get/set
 * deps accessors closing over the hosting controller's OWN
 * var slots, one slot per variable, never a copy and never
 * the other quest's instance: each page creates its own
 * QuestAttempt with its own closures, so there is no second
 * side in scope to read by mistake. The PredictionEngine
 * itself (deps.prediction) and parentConfig (a controller
 * function, passed apply-wrapped in the WinSequence pattern)
 * are stable per page. The durable-restore, idle-restore and
 * inverse suites exercise the cross-operation restore paths
 * against this wiring.
 *
 * Behaviour is the verbatim pre-extraction behaviour: same
 * treasure draw, same voice-flip key, same prune, same
 * validation. A change here lands in both quests at once;
 * the twin-parity registry declares these functions shared
 * (hash-pinned in quest-attempt.js) and its suite fails if a
 * controller re-introduces a private copy of any of them.
 */
(function (root) {
  'use strict';

  function createQuestAttempt(deps) {
    var P = deps.prediction;
    var attemptStorageKey = deps.storage.attemptStorageKey;
    var attemptScopeKey = deps.storage.attemptScopeKey;
    var readRecord = deps.storage.readRecord;
    var mirrorRecord = deps.storage.mirrorRecord;
    var clearDurableRecord = deps.storage.clearDurableRecord;
    var parentConfig = deps.parentConfig;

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
    function persistAttemptState() {
      var attemptState = deps.getAttemptState();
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
    function ensureAttemptState() {
      if (deps.getAttemptState()) return deps.getAttemptState();
      deps.setAttemptState(loadAttemptState());
      if (!deps.getAttemptState()) {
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
        deps.setAttemptState(P.createAttemptState(
          P.pickAttemptTreasure(r), flip ? 'boy' : 'girl'));
      }
      deps.setKeypadValue(deps.getAttemptState().value);
      persistAttemptState();
      return deps.getAttemptState();
    }
    function syncAttemptValue() {
      var attemptState = deps.getAttemptState();
      if (!attemptState) return;
      attemptState.value = deps.getKeypadValue();
      persistAttemptState();
    }
    function attemptAwaitingMove() {
      var attemptState = deps.getAttemptState();
      return P.attemptAwaitingMove(attemptState);
    }
    function renderAttemptState() {
      var attemptState = deps.getAttemptState();
      var attemptView = deps.getAttemptView();
      var keypadSheet = deps.getKeypadSheet();
      if (attemptView && attemptState) attemptView.render(attemptState);
      if (keypadSheet) {
        keypadSheet.setAttribute('aria-label',
          attemptState && P.attemptsRemaining(attemptState) <= 0
            ? 'Your tries' : 'Enter your answer');
      }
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
      var powerTen = deps.getPowerTen();
      try {
        var journey = powerTen && powerTen.journey ? powerTen.journey() : null;
        var active = journey && journey.active;
        return active && active.id ? String(active.id) : null;
      } catch (e) { return null; }
    }
    function continuationProblem() {
      var journey = deps.getPowerTen().journey();
      return journey.active || (journey.obligation && journey.obligation.problem) ||
        journey.reservation;
    }
    function enabledQuestOperations() {
      var config = parentConfig();
      if (!config || config.needsResolution || !config.modes.guided) return [];
      return window.QuestProfiles.enabledOperations(config);
    }

    return {
      ensureAttemptState: ensureAttemptState,
      loadAttemptState: loadAttemptState,
      persistAttemptState: persistAttemptState,
      renderAttemptState: renderAttemptState,
      syncAttemptValue: syncAttemptValue,
      attemptAwaitingMove: attemptAwaitingMove,
      currentExerciseId: currentExerciseId,
      continuationProblem: continuationProblem,
      enabledQuestOperations: enabledQuestOperations
    };
  }

  var api = { create: createQuestAttempt };
  root.QuestAttempt = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
