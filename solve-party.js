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
 * this, and audio-arbitration.test.cjs guards the doors. */
(function (root) {
  'use strict';

  function currentTheme() {
    return root.document.body.dataset.theme === 'mermaids'
      ? 'mermaids' : 'cars';
  }
  function reducedMotion() {
    return !!(root.matchMedia &&
      root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function create(deps) {
    var party = root.WordQuestCelebration.create({
      banner: deps.banner, cheer: deps.cheer, next: deps.next,
      soundOn: deps.soundOn,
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
     * commit event, praise first, present only at the
     * chain's completion — the done is once-guarded, so a
     * chain that double-reports can never present twice,
     * and a chain that never reports presents never (the
     * subjects' chains all settle by construction: their
     * doors fire done on completion, on a cut, and when
     * no audio can sound at all). */
    var commitSeq = 0;
    function celebrateCommitted(commit) {
      if (!commit) return;
      if (commit.exerciseId && party.scopeExercise) {
        party.scopeExercise(commit.exerciseId + '/' + (++commitSeq));
      }
      var presented = false;
      function done(interrupted) {
        if (presented) return;
        presented = true;
        if (commit.present) commit.present(interrupted === true);
      }
      if (commit.praise) commit.praise(done);
      else done(false);
    }
    return { party: party, currentTheme: currentTheme,
      reducedMotion: reducedMotion,
      celebrateCommitted: celebrateCommitted,
      hideCelebration: function () { party.cancel(); } };
  }

  root.SolveParty = { create: create };
})(typeof window === 'undefined' ? globalThis : window);
