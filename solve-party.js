/* Solve party + exit duties — one source for the Solve
 * subject pages (word-quest.js, count-quest.js): the shared
 * QuestCelebration binding (word-quest-celebration.js) over
 * the pages' common chrome, and the exit stop-duties at the
 * pagehide / visibilitychange choke point — stop the speech,
 * cancel the celebration's audio — so nothing sounds from a
 * page the player has left. The hosting controller passes
 * its three celebration elements, its sound state and its
 * own stopSpeech (the token discipline stays the page's);
 * the theme and reduced-motion readers are the same on
 * every Solve page and live here.
 *
 * THE COMMIT CONTRACT (celebrateCommitted, below): a
 * subject reports a committed answer — the event that
 * completes an exercise, whatever gesture commits it (a
 * correct tap today; a ✓-submit when a subject's
 * interaction moves to commit-on-submit) — as one call:
 *
 *   celebrateCommitted({
 *     exerciseId,          // the exercise's base scope id;
 *                          // the contract appends its own
 *                          // sequence number, so the scope
 *                          // it declares is unique per
 *                          // commit even when a base id
 *                          // repeats across a session
 *     praise(done),        // the subject's congratulation
 *                          // chain; MUST call done exactly
 *                          // once, with done(interrupted)
 *                          // reporting whether a press cut
 *                          // the chain short
 *     present(interrupted) // the subject's party
 *                          // presentation (its showParty)
 *   })
 *
 * The shared layer owns everything the contract implies:
 * at the commit event it scopes the celebration transport
 * to the committed exercise (so the celebration song's
 * once-per-exercise claim belongs to THIS exercise), runs
 * the praise chain, and only when the chain completes
 * does it hand over to present() — inside which the
 * binding's single song trigger fires. The celebration
 * song is therefore scheduled strictly AFTER the
 * congratulations, by construction, on every Solve page:
 * it can never sound before the praise, under it, or be
 * cut by it, and no subject can re-introduce the old
 * failure (Count Solve's song silently refused from the
 * second exercise on, because its claim scope still
 * pointed at the arrival exercise) without leaving the
 * contract — celebration-sequence.test.cjs pins all of
 * this, and audio-arbitration.test.cjs guards the doors.
 *
 * THE BOUNDED FALLBACK (Matt, 2026-12-30, the Shapes
 * soft-lock on build b048142): the praise-first order is
 * a sequencing rule, never a lock. A correct submit on
 * the Shapes page stranded the player — choices and
 * Hear again held by the result lock, no celebration,
 * no Next anywhere — because the chain's waits are
 * speech promises (clip loads, buffer endings) and with
 * the device in a dead-audio state one of them never
 * settled, so done never fired and present() never ran.
 * A committed answer must ALWAYS reach its presentation:
 * if the chain has not reported within COMMIT_BOUND_MS
 * of the commit — or throws setting out — the contract
 * presents anyway, as an interrupted presentation (the
 * subjects' quiet-song kind), through the same
 * once-guarded done. Healthy chains settle in seconds
 * and never meet the bound; the bound is the difference
 * between a long praise and a stuck screen. The bound
 * is exposed on SolveParty so suites can shorten it. */
(function (root) {
  'use strict';

  function currentTheme() {
    /* The resolver's verdict (theme-consistency redesign):
     * <body data-theme> as the inline resolver stamped it, or
     * window.__theme — never a silent cars for an unstamped
     * page. */
    var t = root.document.body.dataset.theme;
    if (t === 'mermaids' || t === 'cars') return t;
    return root.__theme || null;
  }
  function reducedMotion() {
    return !!(root.matchMedia &&
      root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  /* One post-win screen (2027-01-02): the celebration
   * seat's second face, built here once for every subject
   * page — the pattern visit's opening song, served through
   * the host's own doors once the merged visit stands on
   * the party's screen. The page hands over only its host
   * getter (deps.patternHost); the doors read it at call
   * time, exactly as the pages' own closures did. */
  function selectionSong(getHost) {
    return {
      playing: function () {
        var host = getHost();
        return !!(host && host.visitSongPlaying());
      },
      start: function () {
        var host = getHost();
        if (host) host.attemptVisitSong();
      },
      stop: function () {
        var host = getHost();
        if (host) host.stopVisitSong();
      }
    };
  }
  function selectionActive(getHost) {
    return function () {
      var host = getHost();
      return !!(host && host.mergedVisit && host.mergedVisit());
    };
  }

  /* The settle watcher (one post-win screen, Matt,
   * 2027-01-02): when the party's PERFORMANCE ends, an
   * owed pattern visit stands IN the party's banner — the
   * stage retires, the page steps its encounter aside
   * (deps.settleAside, the same steps its Next handler's
   * manual presentVisit takes), and the visit's
   * opening-song attempt fires as the selection lands.
   * One Next on this screen then deals. The watcher waits
   * on the performance door (party.performanceDone),
   * never on the song: the landing comes as the
   * performance ends whether the celebration song is
   * sounding, stopped, or finished, and no song event —
   * its ending, a Stop press — can trigger or hold it
   * (Matt, 2027-01-02). A Next tap during the party keeps
   * the manual path; the watcher finds the visit already
   * standing, or none due, and does nothing. The token
   * (the caller's state slot) supersedes a watcher whose
   * party was advanced past before it settled. A REPLAY
   * tap re-presents the party and mints a fresh
   * performance door: the captured promise settles as
   * cancelled, the watcher sees the door has moved, and
   * re-binds to the current presentation instead of
   * retiring the party that just re-staged. */
  function armSettleWatch(party, deps, state) {
    var token = ++state.token;
    if (!party.performanceDone) return;
    (function bind() {
      var door = party.performanceDone();
      if (!door || !door.then) return;
      door.then(function () {
        if (token !== state.token) return;
        if (party.performanceDone() !== door) { bind(); return; }
        var host = deps.patternHost && deps.patternHost();
        if (!host || !host.visitDueNow || !host.visitDueNow() ||
            host.inVisit()) return;
        party.retireStage();
        if (!host.presentVisit()) return;
        if (deps.settleAside) deps.settleAside();
      });
    })();
  }

  function create(deps) {
    var party = root.WordQuestCelebration.create({
      banner: deps.banner, cheer: deps.cheer, next: deps.next,
      soundOn: deps.soundOn,
      /* The visit judgement's doors (2026-12-31): the
       * page's detector, forwarded to the party that
       * makes the visit's song attempt — see
       * solve-sound-judge.js judgeVisit/clearVisit. */
      visitJudge: deps.visitJudge,
      visitJudgeClear: deps.visitJudgeClear,
      /* The celebration Sing's two-silences readings ride
       * the page's sound state through to the party: the
       * soft kinds (muted face), the parent's hard silence
       * (absence), and the one unmute/recovery door. */
      songMuted: deps.songMuted,
      songHardMuted: deps.songHardMuted,
      songUnmute: deps.songUnmute,
      /* The page's one speech stopper rides down beside
       * the unmute door: it is the party Sing start's
       * speech preemption (Matt, 2027-01-01 — Sing and
       * Hear again cancel each other), the same stopper
       * the exit duties below already run. */
      stopSpeech: deps.stopSpeech,
      /* One post-win screen (2027-01-02): the selection-song doors. */
      celebrationSelectionSong: deps.patternHost ? selectionSong(deps.patternHost) : null,
      celebrationSelectionActive: deps.patternHost ? selectionActive(deps.patternHost) : null,
      theme: currentTheme, reducedMotion: reducedMotion
    });
    root.addEventListener('pagehide', function () {
      deps.stopSpeech();
      party.cancelAudio();
    });
    root.document.addEventListener('visibilitychange', function () {
      if (root.document.hidden) { deps.stopSpeech(); party.cancelAudio(); }
    });
    /* The commit contract (see the header): scope at the
     * commit event, praise first, present at the chain's
     * completion — the done is once-guarded, so a chain
     * that double-reports can never present twice, and a
     * chain that never reports is presented by the bound
     * above, as interrupted. */
    /* The celebration scroll guarantee (Matt, 2026-12-30):
     * a presentation this contract commits must begin in
     * view — the celebration and its Next — so the commit
     * frames them through the shared celebration module's
     * one helper (QuestCelebration.scrollToCelebration),
     * once, right after present() stages them: the pages'
     * present unhides the banner and Next and stages the
     * celebration synchronously. The contract's bounded
     * fallback presents through this same done, so a
     * fallback presentation is framed too. */
    function frameCelebration() {
      var QC = root.QuestCelebration;
      if (!QC || !QC.scrollToCelebration) return;
      try {
        QC.scrollToCelebration(deps.banner, deps.next, reducedMotion);
      } catch (e) { /* framing never breaks a presentation */ }
    }
    var commitSeq = 0;
    function celebrateCommitted(commit) {
      if (!commit) return;
      /* The commit is the page's submission beat (Matt,
       * 2026-12-31): the host page's onCommit — when it
       * supplies one — settles its pattern slot here, at
       * the submit, so the shared pattern strip's Undo/Redo
       * return leaves before the praise chain runs, not at
       * the party presentation seconds later, through whose
       * celebration it stood visible but unusable. */
      if (deps.onCommit) deps.onCommit();
      if (commit.exerciseId && party.scopeExercise) {
        party.scopeExercise(commit.exerciseId + '/' + (++commitSeq));
      }
      var presented = false;
      var boundMs = (root.SolveParty && root.SolveParty.COMMIT_BOUND_MS) ||
        COMMIT_BOUND_MS;
      var boundTimer = root.setTimeout(function () { done(true); }, boundMs);
      function done(interrupted) {
        if (presented) return;
        presented = true;
        root.clearTimeout(boundTimer);
        if (commit.present) commit.present(interrupted === true);
        frameCelebration();
      }
      try {
        if (commit.praise) commit.praise(done);
        else done(false);
      } catch (e) { done(true); }
    }
    var settleState = { token: 0 };
    return { party: party, currentTheme: currentTheme,
      reducedMotion: reducedMotion,
      celebrateCommitted: celebrateCommitted,
      watchPartySettle: function () { armSettleWatch(party, deps, settleState); },
      hideCelebration: function () { party.cancel(); } };
  }

  /* The fallback bound (see the header): twenty seconds
   * is beyond every subject's longest healthy praise
   * chain (seconds each) and finite — a stuck screen is
   * a wait of this length at worst, never forever. */
  var COMMIT_BOUND_MS = 20000;
  root.SolveParty = { create: create, COMMIT_BOUND_MS: COMMIT_BOUND_MS };
})(typeof window === 'undefined' ? globalThis : window);
