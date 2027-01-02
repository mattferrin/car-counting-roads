/* Word Solve — the keyboard surface and its case machine.
 *
 * One module owns the QWERTY board the two operations share:
 * its construction (encoding's board, whose three live choices
 * blow up in place), the case state machine, and the rule the
 * whole page renders by — the board's rendered state is a pure
 * reflection of the encounter state (deps.cur()): locked
 * letters, the completion state and the case labels are
 * re-derived from that state after every change and every
 * rebuild, so no re-render, from any cause, can resurrect a
 * key the encounter has already settled. Decoding builds its
 * own prompt board (reading-decode.js) but renders its state
 * through this module's sync, and reads its case from here.
 *
 * The case machine mimics the real keyboards the kids meet
 * (iOS is the operative standard; Gboard agrees):
 *   lower --Shift--> one-shot --a pick--> lower
 *   one-shot --Shift, a second tap inside the double-tap
 *     window--> Caps Lock
 *   one-shot --Shift, a later tap--> lower (it just disarms)
 *   one-shot --Caps--> Caps Lock (the one-shot is consumed)
 *   Caps Lock --Shift--> lower (caps + shift makes lowercase)
 *   Caps Lock --Caps--> lower
 *   Caps Lock --a pick--> Caps Lock (typing never consumes it)
 * Case keys are free and unlimited (Matt, 2026-12-28) and case
 * never affects correctness. The indication is the buttons
 * themselves: every label shows the case that will be typed,
 * and the armed key's icon grows in place (word-quest.css). */
(function () {
  'use strict';

  var SHIFT_DOUBLE_TAP_MS = 400;

  function create(deps) {
    var $ = deps.$, el = deps.el, W = deps.W;
    var mode = 'lower'; // 'lower' | 'shift' | 'caps'
    var armedAt = 0;

    function cur() { return deps.cur(); }

    function displayCase(letter) {
      return mode === 'lower' ? letter : letter.toUpperCase();
    }

    function syncMods() {
      $('shift-btn').setAttribute('aria-pressed', String(mode !== 'lower'));
      $('caps-btn').setAttribute('aria-pressed', String(mode === 'caps'));
      // Like iOS, EVERY letter label flips case (into its glyph span if any).
      $('keyboard').querySelectorAll('[data-letter]').forEach(function (b) {
        (b.querySelector('.wq-key-glyph') || b).textContent =
          displayCase(b.dataset.letter);
      });
    }

    /* The board as a pure reflection of the encounter state:
     * a letter key is never disabled — not by a wrong submit
     * and not by the completion either. Submitting is once,
     * but hearing is never revoked (Matt, 2026-12-30): a
     * locked key keeps its voice (the locked class — greyed,
     * out of submittability — and the hear door speaks its
     * name and nothing more), and a finished board's keys and
     * pictures keep theirs, so every answer's refusal lives in
     * the hear, preview and submit doors, never in the disabled
     * flag. What completion changes is the LOOK: the
     * wq-board-done state rides on every board container — the
     * keyboard, its zone (the trace's host) and the picture row
     * — and word-quest.css mutes the whole board under it, keys,
     * trace and pictures alike: the treatment Count's completed
     * pad wears (its state class, the same .45 mute), so Next
     * is the one live thing. Only the case keys settle by
     * disabling (controls, not voices). The state derives here
     * from the encounter's flags (complete, or decoding's done)
     * after every change and rebuild, so no re-render can
     * resurrect a settled board and a fresh encounter lifts the
     * treatment whole. The previewed key wears wq-key-selected
     * while its preview stands (a swap moves it, a re-tap keeps
     * it, a submit or a fresh encounter clears it); a decoding
     * preview names a picture, so no key is selected there. */
    function syncState() {
      var c = cur();
      var done = !!(c && (c.complete || c.done));
      var kb = $('keyboard');
      kb.classList.toggle('wq-board-done', done);
      $('trio-zone').classList.toggle('wq-board-done', done);
      $('decode-choices').classList.toggle('wq-board-done', done);
      kb.querySelectorAll('[data-letter]').forEach(function (b) {
        var locked = !!(c && c.locked && c.locked[b.dataset.letter]);
        b.classList.toggle('locked', locked);
        b.classList.toggle('wq-key-selected',
          !!(c && ((c.preview && c.preview.letter === b.dataset.letter) ||
            (c.entered && c.entered.some(function (e) {
              return e.letter === b.dataset.letter;
            })))));
      });
      $('caps-btn').disabled = done;
      $('shift-btn').disabled = done;
    }

    /* The keyboard IS the buttons: the full QWERTY surface in
     * its true layout; the three live choices blow up in place,
     * every other letter stays small (exploration only — it
     * says its name, never a pick). The choice set is a
     * consecutive window, or — at a position with a true
     * rival — target + rival + one neighbour. */
    function build(live) {
      var kb = $('keyboard');
      // The two modifier keys and the ✓ submit live outside
      // the rows: rescue them before clearing, then seat them
      // in their rows — the submit at the Enter seat, the
      // right end of the home row, after L (Matt, 2026-12-30).
      kb.appendChild($('caps-btn'));
      kb.appendChild($('shift-btn'));
      kb.appendChild($('wq-submit'));
      kb.querySelectorAll('.wq-krow').forEach(function (r) { r.remove(); });
      W.ROWS.forEach(function (rowStr, r) {
        var rowEl = el('div', 'wq-krow');
        rowEl.dataset.row = rowStr;
        if (r === 1) rowEl.appendChild($('caps-btn'));
        if (r === 2) rowEl.appendChild($('shift-btn'));
        rowStr.split('').forEach(function (g, col) {
          var isLive = live.indexOf(g) >= 0;
          var b = el('button', isLive ? 'wq-key-live' : 'wq-key-small',
            displayCase(g));
          b.type = 'button';
          b.dataset.letter = g;
          b.dataset.soundTap = '';
          b.dataset.row = rowStr;
          b.dataset.col = String(col);
          if (isLive) {
            b.addEventListener('click', function () { deps.onHear(b, g); });
          } else {
            // Exploration only: say its name; never a pick or a lock.
            b.addEventListener('click', function () { deps.speakName(g); });
          }
          rowEl.appendChild(b);
        });
        if (r === 1) rowEl.appendChild($('wq-submit'));
        kb.appendChild(rowEl);
      });
      syncState();
    }

    /* Reveal the choices for the encounter's current letter.
     * The set is rolled once per letter position and kept on
     * the encounter state, so a re-render — a chant replay's
     * finish, any rebuild — shows the SAME choices, never a
     * re-roll. */
    function reveal() {
      var c = cur();
      var key = c.pos + ':' + (c.letterIdx || 0);
      var live;
      if (c.liveFor === key && c.liveSet) {
        live = c.liveSet;
      } else {
        var rt = c.letterIdx ? null : W.rivalTrio(c.word, c.pos, Math.random);
        if (rt) {
          c.rival = rt;
          live = rt.items.map(function (it) { return it.g; });
        } else {
          c.rival = null;
          var win = W.pickWindow(deps.currentTarget(), Math.random);
          c.win = win;
          live = win.letters;
        }
        c.liveFor = key;
        c.liveSet = live;
      }
      build(live);
      syncMods();
      $('trio-zone').hidden = false;
      c.choicesShown = true;
    }

    function pressShift() {
      var now = Date.now();
      if (mode === 'caps') mode = 'lower'; // caps + shift makes lowercase
      else if (mode === 'shift') {
        // A second tap inside the double-tap window locks
        // Caps; a later tap simply disarms, as a real
        // keyboard's does.
        mode = now - armedAt <= SHIFT_DOUBLE_TAP_MS ? 'caps' : 'lower';
      } else { mode = 'shift'; armedAt = now; }
      syncMods();
    }

    function pressCaps() {
      // From any state the Caps key locks Caps; from Caps it
      // releases to lowercase. From the one-shot, Caps wins
      // and the one-shot is consumed into the lock.
      mode = mode === 'caps' ? 'lower' : 'caps';
      syncMods();
    }

    /* A pick renders uppercase exactly when the machine is
     * not lowercase, and consumes the one-shot — never Caps. */
    function takeUpper() {
      var upper = mode !== 'lower';
      if (mode === 'shift') mode = 'lower';
      return upper;
    }

    function seed(startShift, startCaps) {
      mode = startCaps ? 'caps' : startShift ? 'shift' : 'lower';
      armedAt = 0;
    }

    $('shift-btn').addEventListener('click', pressShift);
    $('caps-btn').addEventListener('click', pressCaps);

    return { displayCase: displayCase, syncMods: syncMods,
      syncState: syncState, reveal: reveal, seed: seed,
      takeUpper: takeUpper };
  }

  window.ReadingKeyboard = { create: create };
})();
