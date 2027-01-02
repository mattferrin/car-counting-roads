/* Count Solve — the encoding digit pad, as a factory over
 * the page controller's live state (the QuestDom pattern:
 * the pad's construction and tap handling live here, the
 * encounter state that deals it stays in the controller).
 *
 * One layout (the shared keypad language, number-pad.css):
 * a real numpad in calculator order — the check standing
 * tall as the Enter key in the right-hand column across
 * the bottom two rows, the wide zero spanning the bottom
 * row's first two columns, the backspace under the 3 —
 * the same layout in both entry modes.
 *
 * THE MODEL (Matt, 2026-12-30 — Word Solve's separate-
 * submit model, PR #312, adopted for numbers because the
 * premise is identical: Aliya taps everything repeatedly
 * just to HEAR it, so no tap can be an answer):
 *
 *   a tap only HEARS and PREVIEWS. A choice key's tap
 *   speaks the digit's name and stands the number in the
 *   answer place as a preview — faint/dashed in the
 *   equation and in the calculator box's entry strip
 *   (count-entry-display.js), the game's not-yet-real
 *   language. Choice taps change the preview freely, any
 *   number of times; nothing is scored, nothing locks,
 *   nothing retires. (A non-choice key only hears — on
 *   every tap; the direct-mode rules below.)
 *
 *   the ✓ check IS the answer. It is the pad's Enter
 *   key, and it EXISTS only while a submit is possible
 *   (submit-visibility, Matt, 2026-12-30 19:41 — a
 *   consistent principle across exercises, superseding
 *   the same morning's always-occupied ruling): its seat
 *   at the right of the bottom two rows is a named grid
 *   area that always stands, so the frame never moves,
 *   but the key itself is rendered only while a preview
 *   stands — absent while the entry is empty — and while
 *   the exercise is live it is always armed: the shared
 *   submit face, white, ringed in the confirm green,
 *   pulsing its invitation glow. Only a submit can be
 *   right or wrong, and scoring keys off the FIRST
 *   SUBMIT, never a tap.
 *
 *   THE SETTLED PAD IS THE LIVE PAD (Matt, 2027-01-02,
 *   superseding the 2026-12-31 settled shrink and the
 *   settled half of submit-visibility above): layout
 *   never changes shape between the live and settled
 *   states — the same keys, in the same seats, at the
 *   same sizes, the committed entry still standing in
 *   them. Inert is a STATE, not a different keypad: on
 *   the settled board every key — digits, Delete, and
 *   the check standing unarmed beside the committed
 *   entry — is simply disabled, and the board's dimming
 *   (count-quest.css's cq-board-done) is the only dress
 *   that changes. What the live pad derives (which
 *   digits stand enlarged, which keys stand at all)
 *   the settled pad derives identically.
 *
 * What the answer's own shape still declares is only how
 * the preview composes:
 *
 *   direct (one-digit answers) — the preview is the last
 *     digit tapped; tapping another digit swaps it
 *     (AUTO-REPLACE: a tap always replaces the standing
 *     preview, before any submit and after one — the
 *     entry is never a trap). The live choices blow up
 *     in place — the target digit, the rival's digit
 *     while the rival path is open, and one near digit.
 *     Every other digit stays small: LISTEN-ONLY — a
 *     small key speaks its digit's name on EVERY tap
 *     (HEARING NEVER ENDS, Matt, 2026-12-30: a button
 *     that sounds once and then goes quiet feels
 *     broken; only submitting is rationed, hearing
 *     never is); it composes nothing, previews
 *     nothing, and can never be submitted.
 *
 *   staged (multi-digit answers) — the digits compose in
 *     the equation (the composition IS the preview), a
 *     backspace edits, the check submits the composed
 *     number. Every digit stands full-size (any may be
 *     composed), and every tap speaks its digit through
 *     the same spoken-name door the direct taps use
 *     (Matt, 2027-01-02: the composition is heard as it
 *     is built — and the submit still speaks the whole
 *     composed number; both, not either/or). Per-digit
 *     commit stays retired (Matt, 2026-12-29, the 60
 *     bug: judging each digit as it landed retired a
 *     "wrong" digit the answer still needed at a later
 *     position, and the exercise could not be completed).
 *
 * A wrong submit — either mode — earns exactly the old
 * wrong-pick feedback (Matt's near-miss correction,
 * 2026-12-29): the submitted number speaks its own name
 * once, no "Almost!", no lock. Only the first-try
 * credit is spent. And TWO further things happen, as
 * separate rules (Matt, 2026-12-30, superseding the
 * #320 model in which the preview stood for editing on
 * the reasoning that free replacement made clearing
 * unnecessary — the reasoning is rejected: the clear
 * is the affordance that teaches, the replace is a
 * convenience, and neither substitutes for the other):
 *
 *   CLEAR — the entered number clears to empty at
 *     once: the preview/composition is gone, the check
 *     disarms until a new entry stands, and the cleared
 *     state is the encounter's state, so nothing —
 *     a re-render, a leave-and-return — resurrects the
 *     wrong answer. (Arithmetic's settled behaviour,
 *     PR #27, is this same clear.) Delete keeps its own
 *     job exactly as before: manual clearing of an
 *     entry not yet submitted. The two are not the
 *     same gesture and neither replaces the other.
 *
 *   EXCLUSION — the submitted value is spent for the
 *     rest of the exercise (the ledger): it can never
 *     be submitted twice. In direct mode its key drops
 *     out of the live set and shrinks to the small
 *     presentation: it composes nothing, previews
 *     nothing, and never re-arms the check. It does
 *     NOT go silent (Matt's correction, 2026-12-30:
 *     submitting is once; hearing is never revoked by
 *     a submit — letters stay hearable, and so does a
 *     spent choice): as a small key it speaks on every
 *     tap, exactly like every other small key (hearing
 *     never ends, Matt, 2026-12-30, superseding the
 *     same day's hear-once rationing of this branch). In staged mode the exclusion
 *     rides the composed VALUE: re-composing the same
 *     number leaves the check unarmed, and pressing
 *     it submits nothing.
 *
 * A correct submit reveals the number and completes
 * the encounter through the controller.
 *
 * Live state (the encounter, the tap-result lock) arrives
 * through get deps accessors over the controller's own var
 * slots; the controller's response functions (the spoken
 * name, the feedback cut, the equation render, the
 * completion) are passed as stable values / apply-wrapped,
 * so no call timing changes.
 */
(function (root) {
  'use strict';

  function create(deps) {
    var $ = deps.$;
    var el = deps.el;
    var Bank = deps.Bank;
    var Ledger = deps.Ledger;
    var getCur = deps.getCur;
    var getResultLock = deps.getResultLock;
    var cutFeedback = deps.cutFeedback;
    var speakWrongName = deps.speakWrongName;
    var renderEquation = deps.renderEquation;
    var completeEncounter = deps.completeEncounter;

    /* The rival's digit at this position, when the entered
     * prefix still matches the rival's own: the rival path
     * is open only while both numbers share the digits so
     * far. (Direct mode never advances the position now —
     * the preview is a whole one-digit answer, judged only
     * at the submit — so the position is the first digit's,
     * and the prefix is empty.) */
    function rivalDigit() {
      var cur = getCur();
      if (cur.rival == null) return null;
      var rd = Bank.digitsOf(cur.rival);
      if (rd.length !== cur.digits.length) return null;
      if (rd.slice(0, cur.pos).join('') !== cur.filled) return null;
      if (rd[cur.pos] === cur.digits[cur.pos]) return null;
      return rd[cur.pos];
    }
    function liveSet() {
      var cur = getCur();
      /* No settled bail (2027-01-02): the settled pad
       * derives its enlarged set exactly as the live pad
       * does — layout identity — and the keys' disabled
       * state, not a smaller face, carries the inertness.
       * (onDigit's own complete guard keeps a settled
       * board from answering taps.) */
      if (cur.pos >= cur.digits.length) return {};
      var target = cur.digits[cur.pos];
      var set = {};
      set[target] = true;
      if (rivalDigit() != null) set[rivalDigit()] = true;
      var td = Number(target);
      var others = [(td + 2) % 10, (td + 8) % 10, (td + 1) % 10, (td + 9) % 10];
      for (var i = 0; i < others.length; i++) {
        if (!set[String(others[i])]) { set[String(others[i])] = true; break; }
      }
      return set;
    }

    /* A preview stands: the composed entry in staged mode,
     * the tapped digit in direct mode — and it is not a
     * value this exercise has already spent (the ledger):
     * an excluded value standing in the entry arms
     * nothing. The Enter check's presence follows this in
     * both states (actionKeys): armed while the exercise
     * is live, inert on the settled board, where the
     * committed entry still stands as the preview;
     * submitPreview's own guard remains the backstop for
     * the seed's programmatic commits, which reach the
     * door without a key. */
    function hasPreview(cur) {
      var ledger = Ledger.forCur(cur);
      return cur.staged
        ? cur.entry.length > 0 && !ledger.excluded(Number(cur.entry))
        : cur.preview != null && !ledger.excluded(Number(cur.preview));
    }

    function digitKey(d, isLive) {
      var b = el('button', isLive ? 'cq-key-live' : 'cq-key-small');
      if (d === '0') b.classList.add('cq-key-wide');
      b.type = 'button';
      b.dataset.soundTap = '';
      b.dataset.digit = d;
      b.textContent = d;
      return b;
    }

    function buildPad() {
      var cur = getCur();
      var resultLock = getResultLock();
      var pad = $('digit-pad');
      pad.textContent = '';
      pad.classList.toggle('cq-board-done', !!cur.complete);
      var live = cur.staged ? null : liveSet();
      /* One flat grid (number-pad.css seats every key by
       * its area): the digits in reading order, then the
       * backspace, then the Enter check — the check
       * rendered only while a submit is possible, its
       * seat standing empty otherwise (the area belongs
       * to the frame, not to the key). */
      var ledger = Ledger.forCur(cur);
      '7894561230'.split('').forEach(function (d) {
        /* A spent choice (direct deals): its value was
         * wrong-submitted, so it drops out of the live
         * set — rendered small, a non-choice key in
         * every way (tappable to hear on every tap,
         * never submittable). It is NOT disabled:
         * hearing is never revoked by a submit. Staged
         * deals exclude composed VALUES, never digits,
         * so no digit key is spent there. */
        var spent = !cur.staged && ledger.excluded(Number(d));
        var b = digitKey(d, cur.staged ? true : (!!live[d] && !spent));
        if (resultLock && resultLock.digit === d) {
          b.classList.add('cq-result');
        }
        if (cur.complete || resultLock) b.disabled = true;
        b.addEventListener('click', function () { onDigit(d); });
        pad.appendChild(b);
      });
      actionKeys(pad, cur, resultLock);
    }

    function actionKeys(pad, cur, resultLock) {
      /* The pad's two action keys (number-pad.css states
       * the geometry once). Delete-visibility (Matt,
       * 2026-12-31): the back key is the check's mirror —
       * built only while there is something to delete, on
       * the RAW entry (staged: the composed text; direct:
       * the standing preview). Raw, not hasPreview: a
       * spent value arms no submit, but a child who
       * composed one must still be able to delete it —
       * Delete edits, it never submits. On the settled
       * board the committed entry still stands, so both
       * keys stand with it — at the live size, disabled
       * (the settled pad is the live pad, 2027-01-02;
       * actionKey's disabled derivation covers settled
       * and locked). The check's presence follows the
       * preview in both states: live it stands only while
       * it can act (never under the result lock, which on
       * this pad only ever follows a completion); settled
       * it stands inert beside the committed entry. */
      var deletable = cur.staged ? cur.entry.length > 0 : cur.preview != null;
      if (deletable) {
        pad.appendChild(actionKey('back', '#lt-controls-delete',
          'Delete last digit', onBack));
      }
      if (hasPreview(cur) && (!resultLock || cur.complete)) {
        pad.appendChild(checkKey());
      }
    }

    function actionKey(action, icon, label, handler) {
      var cur = getCur();
      var resultLock = getResultLock();
      /* The action keys wear the live face in every state
       * (2027-01-02): no settled size of their own exists —
       * disabled carries the inert state, exactly as it
       * does for the digit keys. */
      var b = el('button', 'cq-key-live cq-key-act');
      b.type = 'button';
      b.dataset.action = action;
      b.setAttribute('aria-label', label);
      b.innerHTML = '<svg class="lt-icon" aria-hidden="true" ' +
        'focusable="false"><use href="' + icon + '"></use></svg>';
      if (cur.complete || resultLock) b.disabled = true;
      b.addEventListener('click', handler);
      return b;
    }

    /* The Enter check: while a submit is possible it
     * stands armed — the shared submit face, white,
     * confirm-green ring, invitation glow
     * (mathachoo-harmony.css). On the settled board it
     * stands in the same seat at the same size, inert:
     * unarmed and disabled, the committed entry's
     * companion (2027-01-02 — absence is now only the
     * empty entry's state, never the settled board's). */
    function checkKey() {
      var cur = getCur();
      var settled = !!cur.complete;
      var b = el('button', 'cq-key-live cq-key-act' +
        (!settled && hasPreview(cur) ? ' cq-armed' : ''));
      b.type = 'button';
      b.dataset.soundTap = '';
      b.dataset.action = 'ok';
      b.setAttribute('aria-label', 'Guess this answer');
      b.innerHTML = '<svg class="lt-icon" aria-hidden="true" ' +
        'focusable="false"><use href="#lt-controls-check"></use></svg>';
      if (settled) b.disabled = true;
      b.addEventListener('click', function () { submitPreview(); });
      return b;
    }

    function onDigit(d) {
      var cur = getCur();
      if (cur.complete || getResultLock()) return;
      if (cur.staged) {
        /* A staged tap speaks its digit through the same
         * spoken-name door the direct taps use (Matt,
         * 2027-01-02, retiring the branch's old silence:
         * the composition is heard as it is built, digit
         * by digit — and the submit still speaks the whole
         * composed number, both, not either/or). The tap
         * starts an utterance of its own, so it supersedes
         * at the door by construction and takes no
         * cutFeedback: that cut exists for a tap that
         * starts no utterance, and the old silent branch
         * was its last caller here. The tap carries the
         * digit key's [data-sound-tap] marker like every
         * sound tap (digitKey sets it), so the soft-mute
         * arm treats it as sound like any other.
         * A full composition ignores further digits, as a
         * calculator's display does — nothing is judged
         * yet, though the tap still hears its digit
         * (hearing never ends). A leading zero is
         * replaced, not kept — the answer keypad's rule
         * ("0" then "5" is 5). */
        if (cur.entry.length < cur.digits.length) {
          cur.entry = cur.entry === '0' ? d : cur.entry + d;
          renderEquation(false);
          buildPad();
        }
        speakWrongName(Number(d));
        return;
      }
      var ledger = Ledger.forCur(cur);
      if (!liveSet()[d] || ledger.excluded(Number(d))) {
        /* A non-choice key — born small, or a spent
         * choice shrunk to small — is LISTEN-ONLY: every
         * tap speaks the digit's name (the same
         * spoken-name door a wrong pick used), on the
         * first tap and every tap after — HEARING NEVER
         * ENDS (Matt, 2026-12-30, retiring the hear-once
         * rationing #347 put on this branch: a key that
         * sounds once and then goes quiet feels broken,
         * and only submitting is once-only). It composes
         * nothing and never touches the preview —
         * exploration only, never a choice. */
        speakWrongName(Number(d));
        return;
      }
      /* Direct, a choice key: hear and preview, without
       * limit. The digit's name speaks, and the digit
       * stands as the preview — AUTO-REPLACE: whatever
       * stood there before is replaced. Nothing else
       * happens — no score, no lock, no retirement. */
      cur.preview = d;
      renderEquation(false);
      buildPad();
      speakWrongName(Number(d));
    }

    function onBack() {
      var cur = getCur();
      if (cur.complete || getResultLock()) return;
      if (cur.staged) {
        if (!cur.entry) return;
        cur.entry = cur.entry.slice(0, -1);
      } else {
        if (cur.preview == null) return;
        cur.preview = null;
      }
      renderEquation(false);
      buildPad();
    }

    /* The ✓ press — the encounter's only answer. The seed
     * (count-seed.js) commits through this same door. */
    function submitPreview() {
      var cur = getCur();
      if (cur.complete || getResultLock() || !hasPreview(cur)) return;
      cutFeedback();
      var submitted = cur.staged ? Number(cur.entry) : Number(cur.preview);
      if (submitted === cur.value) {
        renderEquation(true);
        completeEncounter();
        return;
      }
      /* A wrong submission: the submitted number speaks
       * its own name once and nothing locks. Only the
       * first-try credit is spent. Then the two separate
       * consequences of the ledger rules (see the header):
       * the value is recorded spent — it can never be
       * submitted twice in this exercise — and the entry
       * CLEARS to empty, so the check disarms until a new
       * entry stands and no re-render can resurrect the
       * wrong answer. (hasPreview above is the arm-side
       * guard: an excluded value re-composed in staged
       * mode never reaches this door armed.) */
      cur.clean = false;
      Ledger.forCur(cur).recordWrong(submitted);
      if (cur.staged) cur.entry = ''; else cur.preview = null;
      speakWrongName(submitted);
      renderEquation(false);
      buildPad();
    }

    return { buildPad: buildPad, submitPreview: submitPreview };
  }

  root.CountPad = { create: create };
})(typeof window === 'undefined' ? globalThis : window);
