/* Quest Storage — the shared storage & durable-record layer of
 * the two Solve quests, extracted from the twin controllers
 * (addition-quest.js / cancellation-quest.js) on 2026-12-24
 * (twin-controller unification slice 4).
 *
 * What lives here, single-source: the prefixed settings helpers
 * (read, store), the exercise-scope key builders
 * (attemptScopeKey, attemptStorageKey, boardStorageKey), the
 * durable-mirror record helpers (durableRecordKey, mirrorRecord,
 * clearDurableRecord, readRecord) and the board-progress record
 * writer/clearer (persistBoardProgress, clearBoardProgress).
 * These were byte-identical in both controllers except read /
 * store, which differed ONLY by the storage prefix.
 *
 * The ONE declared parameter of this slice is that prefix:
 * deps.prefix is 'aq-' for Addition and 'cq-' for Subtraction,
 * passed in by each controller at creation. Every key string
 * this module produces is otherwise shared verbatim — the
 * attempt/board/durable key shapes contain no per-quest prefix
 * at all — and the key inventory is pinned by
 * storage-registry.cjs: a prefix or key-shape slip here would
 * silently orphan a child's durable restore, so the registry
 * sites/shapes for every function below were re-declared in
 * this same change and the storage-registry suite proves every
 * produced key is still registered, for both prefixes.
 *
 * Live state arrives through deps accessors in the
 * QuestAudio/WinSequence pattern (profileName, exercise,
 * solution, stepIndex): plain closures over each controller's
 * OWN var slots, so there is one storage slot per variable and
 * the shared functions always read the hosting controller's
 * live exercise — including when that exercise is an inverse
 * pair's stage hosted by the opposite operation's page.
 *
 * restoreBoardProgress deliberately STAYS in the controllers:
 * its board reconstruction contains the declared
 * cancelPair/addPair twin difference (each page replays the
 * OPPOSITE operation's inverse stage), so it is not part of
 * this extraction. It calls this module's boardStorageKey,
 * readRecord and clearBoardProgress through the controllers'
 * local aliases, unchanged.
 *
 * Behaviour is the verbatim pre-extraction behaviour: same
 * keys, same mirror/prune semantics, same error swallowing.
 * A change here lands in both quests at once; the twin-parity
 * registry declares these functions shared (hash-pinned in
 * quest-storage.js) and its suite fails if a controller
 * re-introduces a private copy of any of them.
 */
(function (root) {
  'use strict';

  function createQuestStorage(deps) {
    var prefix = deps.prefix;

    function store(k, v) { try { localStorage.setItem(prefix + k, v); } catch (e) {} }
    function read(k, d) { try { var v = localStorage.getItem(prefix + k); return v == null ? d : v; } catch (e) { return d; } }

    function attemptScopeKey() {
      var profileName = deps.profileName();
      try {
        return window.QuestProfiles
          ? QuestProfiles.storageKeyFor(location.pathname) + ':' + profileName
          : 'quest-profile:/:' + profileName;
      } catch (e) { return 'quest-profile:/:' + profileName; }
    }
    function attemptStorageKey() {
      var exercise = deps.exercise();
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
      var exercise = deps.exercise();
      return exercise && exercise.id
        ? 'mathachoo:board:' + attemptScopeKey() + ':' + exercise.id
        : null;
    }
    function persistBoardProgress() {
      var solution = deps.solution();
      var stepIndex = deps.stepIndex();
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

    return {
      read: read,
      store: store,
      mirrorRecord: mirrorRecord,
      readRecord: readRecord,
      durableRecordKey: durableRecordKey,
      clearDurableRecord: clearDurableRecord,
      boardStorageKey: boardStorageKey,
      clearBoardProgress: clearBoardProgress,
      persistBoardProgress: persistBoardProgress,
      attemptStorageKey: attemptStorageKey,
      attemptScopeKey: attemptScopeKey
    };
  }

  var api = { create: createQuestStorage };
  root.QuestStorage = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
