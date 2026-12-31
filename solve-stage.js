/* The Solve Stage — the ONE paint door for the Solve
 * subject pages (Count, Word, Shapes).
 *
 * Why this exists (Matt, 2026-12-30, from the transition
 * flash his play kept finding): a transition must paint
 * exactly two things — the exercise being left (or its
 * celebration tail), then the exercise being entered,
 * fully composed. An intermediate exercise is never
 * painted, not for a frame. His structural ruling, the
 * same evening: no timing patch — exercises paint through
 * ONE door that only ever paints the currently-dealt
 * exercise, fully composed, and any module that can
 * render an exercise on its own initiative is funnelled
 * through the door or removed. The read-only investigation
 * that followed found no wrong-frame paint inside a page;
 * what it found was deals happening OUTSIDE any door:
 *
 *   - every subject page dealt a forced specimen first
 *     (the session factories' firstPick side channel): the
 *     rotation never chose it, yet it was served in full,
 *     discharged its due counter and lastPlayed at deal
 *     time, and claimed the page's audio scope — and it
 *     survived a snapshot restore, so a plan return's
 *     first exercise was a specimen the restored rotation
 *     had never picked (closed in reading-rotation.js:
 *     the opening deal is now a recorded rotation
 *     decision, consumed by next() and retired by
 *     restore(); the factories' side channel is deleted);
 *   - each page's boot dealt and painted through its own
 *     hand-rolled path, and each page released the
 *     initial-presentation gate itself.
 *
 * THE CONTRACT. The session layer resolves the next
 * exercise FIRST (deps.resolve — the rotation's next(),
 * the plan's handoff already settled by the caller) and
 * hands the Stage a fully-composed SPEC:
 *
 *   { subject,            // the plan's subject name
 *     exerciseId,         // the dealt exercise's id
 *     kind,               // 'ordinary' on these pages;
 *                         // 'arrival' for a page whose
 *                         // arrival precedes its deal
 *                         // (Word: the deal is deferred
 *                         // behind the opening song, so
 *                         // the arrival itself is the
 *                         // first commit — its spec
 *                         // carries the recorded opening
 *                         // it will deal, or null when a
 *                         // restored rotation will choose
 *                         // at the deal)
 *     mode,               // the operation, where the
 *                         // subject has two
 *     stage,              // the rotation entry's stage
 *     arrival }           // true on the session's first
 *                         // turn (the arrival turn)
 *
 * commit(spec) is the only paint: it records the spec as
 * the page's current exercise and hands it to deps.paint
 * in the SAME task — a spec paints whole or not at all.
 * There is no API to paint part of an exercise, to paint
 * ahead, or to re-paint with changes: a changed exercise
 * is a new spec, committed through deal(). resume()
 * re-presents the CURRENT spec through deps.repaint
 * without resolving a new deal — the pattern strip's
 * return resume rides it, because rotation counters move
 * at deal time and a resume must never move them.
 *
 * THE GATE. The Stage's first commit is the page's only
 * gate release: deps.releaseGate fires exactly once,
 * when the first spec commits — never at a boot's
 * convenience, never from a second path. (Word's
 * placement view and the math pages' quest-boot.js keep
 * their own releases for now: the placement view paints
 * no exercise, and the math doors are the sequenced
 * follow-up — both are named exceptions in
 * solve-stage.test.cjs's one-source scan, not quiet
 * copies.)
 *
 * THE AUDIO SCOPE. A page's arrival opening is claimed
 * under the Stage's current spec (count-arrival's and
 * shape-quest's opening ids read stage.current(), and
 * Word's pre-deal claim reads the rotation's recorded
 * opening — the very decision next() will deal), so the
 * scope at any moment belongs to the currently-dealt
 * exercise, never to a specimen.
 *
 * deps: { subject, resolve() → spec|null,
 *   paint(spec), repaint(spec), releaseGate() }.
 * resolve/paint/repaint run synchronously; a null spec
 * (no deal stood) commits nothing and releases nothing.
 */
(function (root) {
  'use strict';

  function create(deps) {
    var current = null;
    var released = false;

    function commit(spec) {
      if (!spec || spec.subject !== deps.subject ||
          !spec.kind) return null;
      if (spec.kind !== 'arrival' && !spec.exerciseId) return null;
      current = spec;
      if (deps.paint) deps.paint(spec);
      if (!released) {
        released = true;
        if (deps.releaseGate) deps.releaseGate();
      }
      return spec;
    }

    /* Resolve the next exercise from the session layer
     * and commit it — the deal door every Next handler
     * and every boot walks through. */
    function deal() {
      var spec = deps.resolve ? deps.resolve() : null;
      return spec ? commit(spec) : null;
    }

    /* The arrival commit for a page whose arrival
     * precedes its deal (Word): the spec carries the
     * recorded opening it will deal, and committing it —
     * the cover, the Start seat, the opening claim — is
     * the page's first paint, so the gate releases here.
     * The deal that follows is the same spec's second
     * transition (commit with kind 'ordinary'), never a
     * second exercise. */
    function commitArrival(openingId) {
      return commit({ subject: deps.subject, kind: 'arrival',
        exerciseId: openingId || null, mode: deps.mode || null,
        stage: null, arrival: true });
    }

    /* Re-present the current spec (the pattern strip's
     * return resume): no resolve, no deal, no counter
     * moves — the same exercise, presented again. */
    function resume() {
      if (current && deps.repaint) deps.repaint(current);
      return current;
    }

    return { commit: commit, deal: deal,
      commitArrival: commitArrival, resume: resume,
      current: function () { return current; },
      released: function () { return released; } };
  }

  root.SolveStage = { create: create };
})(typeof window === 'undefined' ? globalThis : window);
