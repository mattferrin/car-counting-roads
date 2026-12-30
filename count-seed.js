/* Count Solve — the state-link seeds (count-seed.js).
 *
 * The ribbon state links land on the completion moment
 * itself: a session the CountingSession marked
 * startCompleted has no arrival (its opening song's turn
 * never happens) and its first exercise completes at boot,
 * through the correct door — the pad's own check submit
 * for encoding (the preview dealt full, then committed),
 * the target chip's tap and then the ✓ for decoding —
 * the finished number already showing, its ribbon behind
 * it.
 *
 * The preview links land one beat earlier: a session
 * marked startPreview also skips its arrival, and its
 * first exercise is left standing with a preview dealt
 * through the tap door itself — the answer's digit key
 * clicked for encoding, the target chip clicked for
 * decoding — the number faint in its place, the check
 * ringed green, nothing committed.
 *
 * An ordinary session's boot is just its first turn. The
 * controller hands its context (deps) to create() once,
 * at session setup; boot() runs where the boot sequence
 * reaches it. */
(function () {
  'use strict';

  function create(deps) {
    function completeSeeded() {
      var cur = deps.cur();
      if (!cur || cur.complete) return;
      if (deps.mode === 'decoding') {
        var targetChip = document.querySelector('.cq-chip[data-role="target"]');
        if (targetChip) targetChip.click();
        var submit = deps.$('cq-submit');
        if (submit) submit.click();
      } else {
        if (cur.staged) cur.entry = String(cur.value);
        else cur.preview = String(cur.value);
        deps.noteChant(deps.bank.chantText(cur.value));
        deps.commitEntry();
      }
    }

    function previewSeeded() {
      var cur = deps.cur();
      if (!cur || cur.complete || cur.done) return;
      if (deps.mode === 'decoding') {
        var targetChip = document.querySelector('.cq-chip[data-role="target"]');
        if (targetChip) targetChip.click();
      } else {
        var key = document.querySelector(
          '#digit-pad [data-digit="' + cur.value + '"]');
        if (key) key.click();
      }
    }

    /* The boot's turn: a seeded session skips its arrival
     * (the mark lands before the turn is dealt), then the
     * seed deals its moment. */
    function boot() {
      if (deps.session.startCompleted || deps.session.startPreview) {
        deps.markArrivalDone();
      }
      deps.beginTurn();
      if (deps.session.startCompleted) completeSeeded();
      else if (deps.session.startPreview) previewSeeded();
    }

    return { boot: boot };
  }

  window.CountSeed = { create: create };
})();
