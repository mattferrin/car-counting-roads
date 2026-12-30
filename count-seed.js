/* Count Solve — the completion seed (count-seed.js).
 *
 * The ribbon state links land on the completion moment
 * itself: a session the CountingSession marked
 * startCompleted has no arrival (its opening song's turn
 * never happens) and its first exercise completes at boot,
 * through the correct door — the entry's own committed
 * state for encoding, the target chip's own click for
 * decoding — the finished number already showing, its
 * ribbon behind it. An ordinary session's boot is just
 * its first turn. The controller hands its context (deps)
 * to create() once, at session setup; boot() runs where
 * the boot sequence reaches it. */
(function () {
  'use strict';

  function create(deps) {
    function completeSeeded() {
      var cur = deps.cur();
      if (!cur || cur.complete) return;
      if (deps.mode === 'decoding') {
        var targetChip = document.querySelector('.cq-chip[data-role="target"]');
        if (targetChip) targetChip.click();
      } else {
        if (cur.staged) cur.entry = String(cur.value);
        else { cur.filled = cur.digits.join(''); cur.pos = cur.digits.length; }
        deps.noteChant(deps.bank.chantText(cur.value));
        deps.renderEquation(true);
        deps.completeEncounter();
      }
    }

    /* The boot's turn: a completion-seeded session skips
     * its arrival (the mark lands before the turn is
     * dealt), then completes its seeded encounter. */
    function boot() {
      if (deps.session.startCompleted) deps.markArrivalDone();
      deps.beginTurn();
      if (deps.session.startCompleted) completeSeeded();
    }

    return { boot: boot };
  }

  window.CountSeed = { create: create };
})();
