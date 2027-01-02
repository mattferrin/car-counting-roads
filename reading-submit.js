/* Word Solve — the SEPARATE SUBMIT (Matt, 2026-12-30, from
 * Aliya's play: she taps everything repeatedly just to HEAR
 * it — repetition is listening, so no tap can be an answer).
 *
 * The model, both operations: a tap on a live key (encoding)
 * or a choice picture (decoding) only HEARS — it plays the
 * letter's sound / the picture's word, freely and repeatedly,
 * and stands the tapped letter or picture in the answer
 * place as a PREVIEW (faint in the blank, dashed on the
 * picture: the game's not-yet-real language). Nothing is
 * recorded, nothing greys, nothing locks, no response fires.
 * Tapping a different choice swaps the preview; re-tapping
 * the previewed one just hears it again.
 *
 * The ✓ button is the answer — the game's existing submit
 * gesture (math's ✓ family), seated in Word's keyboard at
 * the Enter seat (Matt, 2026-12-30: it approximates a real
 * key's place). The seat stands in the row in every state,
 * so no other key ever shifts, but the button is PRESENT
 * in it only while a preview stands (submit-visibility,
 * Matt, 2026-12-30 19:41 — superseding the same morning's
 * seated exception): the hidden flag, from the one armed
 * derivation, on BOTH surfaces — encoding's seat and
 * decoding's alike (decoding's layout build reached the
 * hidden flag for its surface first, when its seated key
 * went unfound among the trace keys while the eye
 * finished at the pictures above the keyboard; the
 * convergence generalises it — the button is never
 * disabled anywhere). word-quest.css renders the hidden
 * state as the empty seat (visibility), so the seat's
 * geometry and the home row's span stand. Only a submit
 * can be right or wrong, and only a submit is scored:
 * the rotation's signal is the first SUBMIT, never a
 * tap (the controllers compute it; this module performs
 * the commits).
 *
 * This module is the one door for the button and both
 * commits, in the deps-factory shape of reading-chant.js /
 * reading-keyboard.js: the button derives its visibility
 * from the encounter state (cur.preview), and each operation
 * declares its commit over its own internals. Loaded before
 * the controller, like the other reading modules. */
(function () {
  'use strict';

  /* The ✓ button: binds the page's static button and derives
   * its state from the encounter state alone — a preview
   * stands and the encounter is not complete — so no caller
   * can strand it live or inert. The same derivation raises
   * the button's ready face (the wq-submit-ready class: the
   * white face kept, per the button language, with the
   * confirm-green ring and the soft green glow pulse,
   * declared in the harmony sheet and pinned as a
   * pressable-registry variant). Presses hand off to the
   * owner's dispatch (the controller routes by mode).
   * This factory is the ONE ✓-button door for every subject
   * on the separate-submit model, in two seatings, and in
   * both of them presence derives from the one live state:
   * Word's button is a keyboard key (deps.seated) — it
   * never leaves its Enter seat and is never disabled;
   * the hidden flag, set from the same live state, is its
   * whole inert state on both surfaces (encoding and
   * decoding alike): no preview, no ✓ anywhere — the
   * completed board included, since the armed state
   * clears at the commit: a finished board holds no
   * submit (the settled-board build's completion rule,
   * generalised); a preview stands, the key appears in
   * its seat wearing the ready face and the shared pulse.
   * Another subject page (Shape Solve, 2026-12-30) passes
   * its own row/button elements through deps.row / deps.btn
   * and hides the whole row on the same state — the state
   * derivation, the ready class and the press hand-off
   * are the shared mechanism, not a copy (Shape Solve's
   * ready face is the same class, declared for its board
   * in the harmony sheet — adopted from Word's, its #319
   * filled-green variant deleted, 2026-12-30). */
  function createButton(deps) {
    var row = deps.row ? deps.row()
      : (deps.seated ? null : deps.$('submit-row'));
    var btn = deps.btn ? deps.btn() : deps.$('wq-submit');
    function sync() {
      var c = deps.cur();
      var live = !!(c && !c.complete && !c.done &&
        (c.preview || (deps.entryLive && deps.entryLive(c))));
      if (row) row.hidden = !live;
      if (deps.seated) {
        btn.disabled = false;
        /* Presence from the one armed derivation, both
         * surfaces: the key stands in its seat exactly
         * while a preview stands — live already excludes
         * the completed encounter, so the settled board's
         * empty seat falls out of the same rule. The seat
         * itself never moves and no key's geometry
         * changes — word-quest.css renders this button's
         * hidden state as the empty seat (visibility), so
         * the trace's measured places and the home row's
         * span stand. */
        btn.hidden = !live;
      }
      btn.classList.toggle('wq-submit-ready', live);
    }
    btn.addEventListener('click', function () { deps.submit(); });
    return { sync: sync };
  }

  /* Encoding's commit: the previewed letter is locked in as
   * the answer to the current letter position — the exact
   * three ways a pick used to land, moved from the tap to
   * the submit (a grapheme's next letter, a stage-4 advance
   * into the next unit's chant, the word's completion), and
   * the exact two ways a wrong pick used to answer (the
   * rival's Almost line, or the letter's name alone). A wrong
   * submit marks the key tried (locked, as a wrong pick did)
   * and costs the encounter its clean first-submit; the
   * preview is consumed either way. */
  function createEncodingSubmit(deps) {
    /* The one submit for a multi-letter unit (Matt's
     * amendment, 2027-01-01): the pair entered letter by
     * letter (createEncodingHear) is judged WHOLE, once —
     * the two letters together make the one sound, so the
     * judgement is the pair's, on the exercise's normal
     * paths. Correct: the entered letters bank into the
     * unit and the encounter advances or completes exactly
     * as a completing letter always has, the LAST entered
     * letter leading as the completing letter. Wrong: the
     * entry clears, the blank asks again, and a letter
     * locks only where it stood in a seat it does not
     * belong (a correctly-seated letter is never locked
     * for its partner's error); the feedback is the
     * rival's moment when the entry leads with the rival
     * letter, else that lead letter's name. The ✓ arms
     * only on a FULL entry (the button's entryLive), so a
     * partial pair is never judged — a direct call with
     * one is a no-op. */
    function submitPair(cur, unit) {
      var entered = cur.entered || [];
      if (entered.length < unit.g.length) return;
      var text = entered.map(function (e) { return e.letter; }).join('');
      var lastLetter = entered[entered.length - 1].letter;
      cur.entered = [];
      cur.letterIdx = 0;
      if (text === unit.g) {
        cur['filled' + cur.pos] = entered.map(function (e) {
          return e.upper ? e.letter.toUpperCase() : e.letter;
        }).join('');
        if (cur.stage === 4 &&
            cur.pos < cur.word.units.length - 1) {
          cur.pos++;
          deps.renderEquation(false);
          deps.playChant(false, lastLetter);
        } else {
          deps.renderEquation(true);
          deps.completeEncounter(lastLetter);
        }
      } else {
        cur.clean = false;
        entered.forEach(function (e, i) {
          if (e.letter !== unit.g.charAt(i)) cur.locked[e.letter] = true;
        });
        deps.renderEquation(false);
        if (cur.rival && entered[0].letter === cur.rival.rivalLetter) {
          deps.playRivalResponse(cur.rival.rivalId,
            window.ReadingPlans.almostLineFor(cur.rival.rivalLetter,
              cur.word.units[cur.rival.pos].sound));
        } else {
          deps.speakName(entered[0].letter);
        }
        /* The question restarts at the FIRST seat, so its
         * choices must be re-served (Matt's device, 2027-01-02
         * — the soft-lock): the entry reset above moves
         * letterIdx back to 0, but the keyboard's live set
         * is the one rolled for the SECOND seat (the window
         * around its letter), cached on the encounter — and
         * nothing re-revealed, so the first seat's letters
         * could never be entered again and no completable
         * entry existed. A single-letter wrong submit needs
         * no re-reveal (its seat never moved); a pair's
         * reset crosses seats, so it re-reveals here, after
         * the rival response has read the standing rival. */
        deps.reveal();
      }
      deps.syncKeyboard();
      deps.syncSubmit();
    }
    function submit() {
      var cur = deps.cur();
      if (!cur || cur.complete) return;
      if (cur.word.units[cur.pos].g.length > 1) {
        submitPair(cur, cur.word.units[cur.pos]);
        return;
      }
      if (!cur.preview) return;
      var letter = cur.preview.letter;
      var upper = cur.preview.upper;
      cur.preview = null;
      if (letter === deps.currentTarget()) {
        cur['filled' + cur.pos] = (cur['filled' + cur.pos] || '') +
          (upper ? letter.toUpperCase() : letter);
        if (cur['filled' + cur.pos].length <
            cur.word.units[cur.pos].g.length) {
          cur.letterIdx++;
          /* No silent submits (Matt, 2026-12-29): the landed
           * letter speaks its NAME — the name never gives the
           * sound away, so first-submit credit still measures
           * knowledge. Nothing follows this submit, so the
           * name sounds on its own, like a wrong submit's. */
          deps.speakName(letter);
          deps.renderEquation(false);
          deps.reveal();
        } else if (cur.stage === 4 &&
            cur.pos < cur.word.units.length - 1) {
          cur.pos++; cur.letterIdx = 0;
          deps.renderEquation(false);
          /* The name leads the next unit's chant (the chant
           * module threads it into the plan), as a stage-4
           * pick's did. */
          deps.playChant(false, letter);
        } else {
          deps.renderEquation(true); // the finished word, revealed
          deps.completeEncounter(letter);
        }
      } else {
        submitWrong(cur, letter);
      }
      deps.syncKeyboard();
      deps.syncSubmit();
    }
    /* A wrong single-letter submit: the letter locks (it
     * was tried), the preview leaves the box (it was never
     * the answer, and the blank asks again — a correct
     * submit's branches all re-render as they land; a wrong
     * one must too, or the heard letter would stand in the
     * box as if it had filled it), and the feedback is the
     * rival's moment when the letter is the rival's (a wrong
     * answer that still teaches a true fact: the almost line
     * naming this letter and the sound it shares, + its
     * chant), else the letter's name, softly. */
    function submitWrong(cur, letter) {
      cur.clean = false;
      cur.locked[letter] = true; // tried: re-renders keep it locked
      deps.renderEquation(false);
      if (cur.rival && letter === cur.rival.rivalLetter) {
        deps.playRivalResponse(cur.rival.rivalId,
          window.ReadingPlans.almostLineFor(cur.rival.rivalLetter,
            cur.word.units[cur.word.rival.pos].sound));
      } else {
        deps.speakName(letter); // minimal feedback: the name, softly
      }
    }
    return { submit: submit };
  }

  /* Decoding's commit: the previewed picture is chosen. The
   * target completes the encounter (deps.finishDecode — the
   * reward, the correct response and the party, exactly as a
   * correct tap used to bring them); a wrong picture — the
   * rival or any other — is SPENT by the submit: the shared
   * ledger (solve-submit-ledger.js, the same memory Count's
   * surfaces consume) records it, so it can never be
   * previewed or submitted again in this exercise, and its
   * chip takes the spent face (deps.paintExcluded). The
   * rival still gets its Almost moment at this, its one
   * submit (the line in the rival word's own form, then its
   * chant — no praise: praise is the correct answer's
   * alone); what it can no longer do is be re-submitted to
   * replay it. A spent picture keeps its voice — its tap
   * still hears its word (reading-decode.js's preview door);
   * only its submittability is gone (Matt, 2026-12-30:
   * submitting is once, hearing is never revoked by a
   * submit). A decoding picture submit never touches the
   * clean flag: the operation's scored signal was always the
   * stage-4 blend's straightness, and it still is. */
  function createDecodeSubmit(deps) {
    function submit() {
      var cur = deps.cur();
      if (!cur || cur.done || !cur.preview) return;
      var item = deps.previewItem();
      deps.clearPreview();
      if (!item) { deps.syncSubmit(); return; }
      if (item.role === 'target') {
        deps.finishDecode();
        /* The button's state is a derivation, re-run at the
         * completion like everywhere else: the encounter is
         * done and no preview stands, so the ✓ settles —
         * on the decoding surface that means it withdraws. */
        deps.syncSubmit();
        return;
      }
      deps.ledger().recordWrong(item.id);
      deps.paintExcluded();
      if (item.role === 'rival') {
        deps.playRivalResponse(item.id,
          window.ReadingPlans.almostWordLineFor(item.id));
      }
      deps.syncSubmit();
    }
    return { submit: submit };
  }

  /* Encoding's hear: a live key's tap. It plays the sound
   * the key stands for in this question and stands the
   * letter in the blank as the preview. The sound: at a
   * unit's first letter, the target key speaks the unit's
   * own sound and the rival key speaks the sound it shares
   * (the fact its Almost line teaches); any other live key
   * speaks its letter's default sound (reading-words.js
   * vouches). The case one-shot is consumed by the tap that
   * sets or changes the preview, as a pick consumed it; an
   * armed re-tap raises the standing preview's case instead.
   * A locked key (tried by a wrong submit) has lost only
   * its submittability, never its voice (Matt, 2026-12-30:
   * hearing is never revoked by a submit): its tap speaks
   * the letter's NAME, repeatably, and nothing else — no
   * preview, no re-arm of the ✓, and the case one-shot is
   * not consumed, since no preview is set or changed. The
   * completion revokes nothing either: a tap on the
   * finished board hears the letter's SOUND — its default
   * sound, the one reading-words.js vouches for any key —
   * and nothing more: no preview stands on a settled
   * board, no case is consumed, the ✓ never arms. The
   * board never disables a letter key, so the disabled
   * guard below is only a backstop for the keys that do
   * disable (the case keys at the completion). */
  function createEncodingHear(deps) {
    function hear(btn, letter) {
      var cur = deps.cur();
      if (btn.disabled || !cur) return;
      if (cur.complete) {
        /* The settled board keeps its voice (Matt,
         * 2026-12-30) — and speaks with the page's own
         * sounds: a letter that belongs to the finished
         * word speaks its sound IN THIS WORD (the A of
         * CAKE says ay here, exactly as it did during the
         * exercise — Matt's device, 2027-01-01: the key
         * said the standalone ah on a page teaching ay),
         * and any other letter speaks its canonical
         * letter sound. The decoding keyboard's taps
         * already follow this one rule at every state. */
        var wu = null;
        cur.word.units.forEach(function (u) {
          if (u.g === letter && !wu) wu = u;
        });
        deps.speakSound(wu ? wu.sound : deps.letterSound(letter));
        return;
      }
      if (cur.locked && cur.locked[letter]) {
        deps.speakName(letter);
        return;
      }
      var unit = cur.word.units[cur.pos];
      var upper = deps.takeUpper();
      if (unit.g.length > 1) { enterPair(cur, unit, letter, upper); return; }
      if (!cur.preview || cur.preview.letter !== letter) {
        cur.preview = { letter: letter, upper: upper };
      } else if (upper) {
        cur.preview.upper = true;
      }
      /* A pre-answer tap speaks the letter's NAME, never
       * its sound (the encoding standard, Matt's MELON
       * ruling 2027-01-02, confirming the Sounds→Letters
       * settlement): the mapping this hunt tests is
       * sound→letter, so a sound-speaking tap hands over
       * the tested mapping — a child can tap around,
       * listen, and match, demonstrating no knowledge.
       * The name confirms which letter she picked without
       * giving away what it says; the sound belongs to
       * the submit and the praise, where it arrives in
       * full. (The settled board above keeps its sounds:
       * the answer there is already demonstrated.) */
      deps.speakName(letter);
      deps.renderEquation(false);
      deps.syncSubmit();
      deps.syncMods();
      /* The key's own selected look follows the preview it
       * just set (or kept): the keyboard module derives it
       * from the encounter state, like every board state. */
      deps.syncKeyboardState();
    }
    /* A multi-letter unit is ENTERED, not previewed
     * (Matt's amendment, 2027-01-01 — the Count keypad
     * model: digits enter one at a time, each tap speaking
     * the letter's name (the standard in hear() above),
     * and one submit judges the whole): the tap stands the
     * letter in its seat, the asked '?' moves to the next
     * seat on the tap itself, and cur.entered — judged whole
     * by the one submit in createEncodingSubmit — is the
     * unit's standing entry. A tap on a full entry revises
     * its last seat (the swap the single-letter preview
     * always allowed). The sound is the letter's own, seat
     * by seat — the grapheme's one sound belongs to the
     * reveal, not to either letter's tap. The next seat's
     * choices stand with its question: the live trio is
     * keyed by letterIdx (the partial submit's reveal, moved
     * to the tap that fills the seat). A full entry keeps
     * the last seat's trio — its keys stay live for a
     * revision tap. */
    function enterPair(cur, unit, letter, upper) {
      var entered = cur.entered || (cur.entered = []);
      var seatIdx = entered.length;
      if (seatIdx >= unit.g.length) {
        entered[entered.length - 1] = { letter: letter, upper: upper };
      } else {
        entered.push({ letter: letter, upper: upper });
      }
      cur.letterIdx = entered.length;
      /* A pair entry's tap speaks the letter's NAME too
       * (the same standard as the single-letter path
       * above): neither letter's tap previews a sound,
       * and the grapheme's one sound belongs to the
       * reveal and the submit, never to a tap. */
      deps.speakName(letter);
      if (entered.length < unit.g.length && deps.reveal) deps.reveal();
      deps.renderEquation(false);
      deps.syncSubmit();
      deps.syncMods();
      deps.syncKeyboardState();
    }
    return { hear: hear };
  }

  /* The standing preview, painted into the asking box: the
   * filled letters at full strength, the previewed letter
   * at full strength too (its own span, so the key-side
   * treatment can find it — word-quest.css never fades
   * it), then the ?s still to come. The box itself never
   * moves, and the glyph centring still measures the box's
   * whole ink, preview included. */
  /* Paint the standing preview into its seat: the previewed
   * letter replaces the seat's '?' — one letter, one seat (the
   * equation's per-letter seats are renderEquation's, in
   * word-quest.js). */
  function paintPreview(el, span, preview) {
    var glyph = span.querySelector('.wq-glyph') || span;
    glyph.textContent = '';
    glyph.appendChild(el('span', 'wq-preview-letter',
      preview.upper ? preview.letter.toUpperCase() : preview.letter));
  }

  /* The asked multi-letter unit's seats (moved from
   * word-quest.js's renderEquation, 2027-01-02, at the size
   * cap — the renderer already lived with the submit door
   * through paintPreview): 'sh' is ONE sound but TWO
   * letters, so the unit renders ONE SEAT PER LETTER. A
   * letter already banked stands plain; a letter entered
   * but not yet submitted stands in its seat in the preview
   * treatment (paintPreview); the first still-empty seat
   * wears the standard .q box with its '?'; a seat beyond
   * it waits smaller and neutral (.q-wait), no question
   * mark yet. The letters are ENTERED one at a time (each
   * tap stands its letter and the '?' moves on) and
   * SUBMITTED together (createEncodingSubmit's pair
   * judgement). When the unit completes, the revealed
   * render boxes its letters separately (the FISH ruling,
   * reading-glyph-centre.js's revealedInto). */
  function appendUnitSeats(el, boxed, host, cur, u, filled) {
    var entered = cur.entered || [];
    for (var k = 0; k < u.g.length; k++) {
      if (k < filled.length) {
        host.appendChild(el('span', null, filled.charAt(k)));
      } else if (k < filled.length + entered.length) {
        var stood = boxed('q', '');
        paintPreview(el, stood, entered[k - filled.length]);
        host.appendChild(stood);
      } else if (k === filled.length + entered.length) {
        host.appendChild(boxed('q', '?'));
      } else {
        host.appendChild(boxed('q-wait', '\u00A0'));
      }
    }
  }

  /* Whether an encounter's standing entry arms the ✓: a
   * multi-letter unit's entry counts only when every seat
   * stands filled (a partial pair is never judged); any
   * other encounter defers to its preview (createButton's
   * own rule). word-quest.js's button deps delegate here. */
  function entryLive(c) {
    return !!(c.entered && c.word && c.word.units[c.pos] &&
      c.entered.length === c.word.units[c.pos].g.length);
  }

  window.ReadingSubmit = { createButton: createButton,
    createEncodingSubmit: createEncodingSubmit,
    createDecodeSubmit: createDecodeSubmit,
    createEncodingHear: createEncodingHear,
    paintPreview: paintPreview,
    appendUnitSeats: appendUnitSeats, entryLive: entryLive };
})();
