/* Quest Keypad — the shared answer-entry keypad and
 * entered-number speaker of the two Solve quests, extracted
 * from the twin controllers (addition-quest.js /
 * cancellation-quest.js) on 2026-12-24 (twin-controller
 * unification slice 8).
 *
 * What lives here, single-source: the keypad sheet itself
 * (renderKeypad, openKeypad, closeKeypad, keypadPress), the
 * entered-number speaker (syncSpeakerButton, setSpeakerSpeaking,
 * speakEnteredNumber and its nested stale guard), and the
 * entered-answer probe the song trigger consults
 * (answerEntered). These functions were byte-identical in both
 * controllers.
 *
 * Timing (the slice's adversarial fact): a deps-accessor
 * indirection that changed call timing by one tick could
 * regress the speaker button — its synchronous disable on tap,
 * the focus restore on close, the keypad's focus landing on
 * open — in ways no suite can see. The extraction therefore
 * changes NO timing by construction: every deps accessor is a
 * direct slot read or write over the hosting controller's own
 * var slots, executed in the same call order and on the same
 * synchronous paths as the mirrored bodies — no promise, no
 * queue, no deferral is introduced anywhere, and the shared
 * functions are bound to the same local names, so every call
 * site (including the speaker button's own click handler,
 * wired in init) runs exactly when it ran before. The
 * keypad-answer-speaker suite (195 checks) and the full UI
 * suite set are the executable evidence; the residual the
 * suites cannot close — keypad blur and the iOS cold tap on a
 * real device — was already a device verdict owed BEFORE this
 * extraction and stays one (do-later, not a blocker and not
 * dismissed: the extraction moves code, it does not retime
 * it).
 *
 * State: keypadValue / keypadOpen / attemptState and the
 * keypad DOM slots arrive through get/set deps accessors over
 * each controller's own var slots — one slot per variable,
 * never a copy. speakerSpeaking and speakerAudioToken are
 * factory instance state: exhaustive search showed they were
 * read and written ONLY by the functions below (renderKeypad
 * included, in this same slice), one instance per quest page
 * (the resizeFrame / attemptAudioToken precedent, slices 3
 * and 6). The PredictionEngine (deps.prediction), the hosting
 * controller's QuestAttempt instance (deps.attempt, slice 5)
 * and QuestPrediction instance (deps.predictionUI, slice 6)
 * and its QuestAudio transport (deps.questAudio) are stable
 * per page and passed as values; the QuestDom helpers
 * (iconHtml, enteredNumberFrags) and the QuestAudio aliases
 * (playFragment, stopSpeech, ensureAudioCtx, loadClip) are
 * the same function objects the controllers held;
 * updateChoiceState — a controller function — arrives
 * apply-wrapped in the WinSequence pattern.
 *
 * EXCLUSIONS honoured: openKeypad's closeSongWindows call
 * moves verbatim inside the shared body — the call, its
 * autoOpen guard and its position in the open sequence are
 * exactly as they were, so no jingle trigger or cancellation
 * semantics change; the duplicated call-site dedup is slice
 * 11's work and is NOT done here.
 *
 * Dialog rule (Matt, 2026-12-24, superseding the call's
 * semantics, not its extraction): the open-time call is now
 * the transport's interruptSongWindows — a keypad visit is a
 * temporary interruption that cancels only the sounding /
 * pending jingle instance and claims nothing — and the
 * closeSongWindows claim moved to the commitment in
 * keypadPress ('ok'), gated to manually opened visits with a
 * parseable guess, so a committed answer's flow is unchanged
 * and a Super auto-open visit still never claims.
 *
 * Behaviour is the verbatim pre-extraction behaviour: same
 * open/close sequence, same focus handling, same speaker
 * disable/re-enable discipline. A change here lands in both
 * quests at once; the twin-parity registry declares these
 * functions shared (hash-pinned in quest-keypad.js) and its
 * suite fails if a controller re-introduces a private copy
 * of any of them.
 */
(function (root) {
  'use strict';

  function createQuestKeypad(deps) {
    var P = deps.prediction;
    var questAudio = deps.questAudio;
    var ensureAttemptState = deps.attempt.ensureAttemptState;
    var syncAttemptValue = deps.attempt.syncAttemptValue;
    var renderAttemptState = deps.attempt.renderAttemptState;
    var canPredict = deps.predictionUI.canPredict;
    var updatePredictionControl = deps.predictionUI.updatePredictionControl;
    var submitGuess = deps.predictionUI.submitGuess;
    var playFragment = deps.playFragment;
    var stopSpeech = deps.stopSpeech;
    var ensureAudioCtx = deps.ensureAudioCtx;
    var loadClip = deps.loadClip;
    var iconHtml = deps.iconHtml;
    var enteredNumberFrags = deps.enteredNumberFrags;
    var setCaption = deps.setCaption;
    var updateChoiceState = deps.updateChoiceState;
    var keypadVisitAutoOpen = false; // how the current keypad visit began: a Super auto-open is not a dialog visit and never interrupts or claims (see openKeypad / keypadPress)
    var speakerAudioToken = 0;  // stale entered-number clips never highlight
    var speakerSpeaking = false; // an entered-number utterance is in flight: the speaker button stays disabled until it ends, so rapid taps cannot stack overlapping playbacks

    /* Entered-number speaker (keypad clone only): pronounce ONLY
     * the number currently typed, on demand, in the exercise's
     * attempt-feedback voice, through the same canonical recorded
     * clips as every other Solve utterance (noSpeechFallback: a
     * missing clip is silence, never device speech). Unlimited
     * replays: this never touches attemptState, never submits and
     * never consumes a try. The digits carry the attempt-phrase
     * reading highlight only while the clip actually plays
     * (onStart -> promise resolution); muted, unavailable or failed
     * audio leaves the entry untouched. Cancellation rides the
     * shared speechToken, so mute/close/navigation stop it like
     * any other Solve speech. */

    /* The speaker button's disabled state mirrors speakerSpeaking.
     * renderKeypad rebuilds the button on every keypress, so the
     * flag — not the DOM node — is the source of truth: a button
     * rebuilt mid-utterance syncs disabled from it, and the finally
     * below re-enables whichever button is current when the
     * utterance ends. The empty (no-digits) button is never
     * disabled: it is display:none and out of the tab order. */
    function syncSpeakerButton() {
      var keypadEquation = deps.getKeypadEquation();
      var btn = keypadEquation
        ? keypadEquation.querySelector('.keypad-answer-speaker') : null;
      if (!btn) return;
      var off = speakerSpeaking &&
        !btn.classList.contains('keypad-answer-speaker-empty');
      btn.disabled = !!off;
      if (off) btn.setAttribute('aria-disabled', 'true');
      else btn.removeAttribute('aria-disabled');
    }
    function setSpeakerSpeaking(on) {
      speakerSpeaking = !!on;
      syncSpeakerButton();
    }

    /* Digit speech (Matt, 2026-12-31, from watching Aliya play
     * the type-your-own-answer game in silence while the Count
     * pad speaks every number it is tapped with): every digit
     * tap on this keypad speaks the tapped digit's own name —
     * the single num-<digit> clip in the exercise's attempt
     * voice, through the same canonical door as the speaker
     * above (playFragment, noSpeechFallback: a missing clip is
     * silence, never a device voice). This closes the
     * hearing-never-ends rule (Matt, 2026-12-30: every key
     * speaks on every tap) on the one pad that missed it.
     * Every tap speaks: repeats, and taps while the entry sits
     * at its length cap (the tap composes nothing then, and on
     * the Count pad a tap that composes nothing — a small or
     * spent key — still speaks its name every time). ONLY the
     * tapped digit ever speaks per tap: the whole entry is
     * never read back while typing (the speaker button keeps
     * that job, unchanged). A tap first stops whatever speech
     * is sounding at the shared door — the Count pad's cut,
     * and what releases the speaker button's latch when a
     * digit tap supersedes its whole-number utterance — then
     * speaks on the fresh speech token, so rapid taps never
     * stack overlapping names. Delete stays silent and Enter
     * keeps its exact behaviour (the Count pad's treatment of
     * its non-digit keys). Speaking never touches the entry,
     * the attempt state or a try: keypadPress composes as it
     * always did, on the same synchronous path after this
     * call. Sound off is silence, exactly as the speaker.
     * One refinement rides the same door (Matt, 2026-12-31):
     * a re-tap of the same digit while its own name is still
     * sounding does not restart the name — the shared tap
     * guard (tap-speech-dedupe.js) holds the digit's claim
     * at the transport, and this entry skips its cut and its
     * play call while that claim stands; every tap still
     * composes, and a fresh tap after the name ends speaks
     * again. Different digits keep the cut above, exactly. */
    function speakTappedDigit(d) {
      if (!deps.isSoundOn() || !deps.getAttemptState()) return;
      var voice = deps.getAttemptState().voice;
      /* Tap dedupe (Matt, 2026-12-31): a re-tap of THIS digit
       * while its own name is still sounding through the door
       * does not restart it — no stopSpeech cut, no new
       * playFragment; the name plays out once and the tap
       * still composes in keypadPress exactly as always. The
       * claim is the transport's (the ONE shared tap guard,
       * tap-speech-dedupe.js, held by playFragment from its
       * start to its finish); a different digit's claim, or
       * none, takes the ordinary cut-and-speak path below. */
      if (questAudio.tapDedupe &&
          questAudio.tapDedupe.active(voice + ':num-' + d)) return;
      stopSpeech();
      playFragment({
        kind: voice, countSide: voice === 'boy' ? 'left' : 'right',
        detuneCents: 0, pan: voice === 'boy' ? -0.4 : 0.4, gain: 1,
        noSpeechFallback: true
      }, 'num-' + d, questAudio.state.speechToken);
    }
    async function speakEnteredNumber() {
      /* One utterance at a time (Matt, 2026-12-24): a second tap
       * while the number is sounding used to start a second,
       * overlapping playback — an echo that teaches nothing. The
       * button is disabled synchronously below, before any await,
       * and this guard stops any activation that still arrives. */
      if (speakerSpeaking) return;
      if (!deps.isSoundOn() || !deps.getAttemptState() || !deps.getKeypadOpen()) return;
      var value = P.parseGuess(deps.getKeypadValue());
      if (value == null) return;
      var voice = deps.getAttemptState().voice;
      var token = ++speakerAudioToken;
      var speechToken = questAudio.state.speechToken;
      var keypadEquation = deps.getKeypadEquation();
      var digitsEl = keypadEquation
        ? keypadEquation.querySelector('.keypad-answer-digits') : null;
      var frags = enteredNumberFrags(value);
      function stale() {
        return token !== speakerAudioToken || !deps.isSoundOn() || !deps.getKeypadOpen() ||
          speechToken !== questAudio.state.speechToken;
      }
      setSpeakerSpeaking(true);
      try {
        var prepared = await questAudio.prepareFragments(
          frags.map(function (frag) { return [voice, frag]; }));
        if (!prepared || stale()) return;
        for (var i = 0; i < frags.length; i++) {
          var result = await playFragment({
            kind: voice, countSide: voice === 'boy' ? 'left' : 'right',
            detuneCents: 0, pan: voice === 'boy' ? -0.4 : 0.4, gain: 1,
            noSpeechFallback: true,
            onStart: function () {
              if (token === speakerAudioToken && digitsEl) {
                digitsEl.classList.add('keypad-speaking');
              }
            }
          }, frags[i], speechToken);
          if (!result || result.failed || stale()) break;
        }
      } finally {
        /* Every exit lands here — last fragment finished, prepare
         * or playback failed, mute/close/navigation made the token
         * stale — so the button always re-enables and never
         * latches disabled. Only the owning utterance clears the
         * flag; syncSpeakerButton targets the CURRENT button, which
         * may have been rebuilt since this utterance started. */
        if (token === speakerAudioToken) {
          if (digitsEl) digitsEl.classList.remove('keypad-speaking');
          var curKeypadEquation = deps.getKeypadEquation();
          var curDigits = curKeypadEquation
            ? curKeypadEquation.querySelector('.keypad-answer-digits') : null;
          if (curDigits) curDigits.classList.remove('keypad-speaking');
          setSpeakerSpeaking(false);
        }
      }
    }

    /* Whether the child has entered any answer on this
     * exercise: a submitted wrong guess, or an unsubmitted
     * entry still sitting in the keypad record. The attempt
     * state is the exercise's own persisted record, loaded at
     * the top of newProblem; a fresh or untouched exercise has
     * none, or one with no entry and no wrong guess. */
    function answerEntered() {
      var attemptState = deps.getAttemptState();
      return !!(attemptState &&
        (attemptState.wrong > 0 ||
         (attemptState.value != null && attemptState.value !== '') ||
         attemptState.lastWrongValue != null));
    }

    /* Entry-key presence — one derivation for the dialog's
     * two action keys, called on every renderKeypad:
     *   Submit-visibility (Matt, 2026-12-30): the confirm
     *     exists only while a submit is possible — hidden,
     *     never disabled, while the entry is empty or a
     *     guess converges.
     *   Delete-visibility (Matt, 2026-12-31): the back key
     *     is the confirm's mirror — it exists only while
     *     there is something to delete. Hidden while the
     *     entry is empty, and hidden through the beats in
     *     which keypadPress is guarded off (a guess
     *     evaluating or converging), when a standing Delete
     *     would be a dead control.
     * Each key's seat in the shared area map
     * (number-pad.css) stands empty at full size while the
     * key is hidden, so nothing moves or resizes. */
    function syncEntryKeys() {
      var keypadOk = deps.getKeypadOk();
      if (keypadOk) {
        keypadOk.disabled = false;
        keypadOk.hidden = !(deps.getKeypadValue() !== '' && !deps.getConvergingGuess());
      }
      var keypadSheetEl = deps.getKeypadSheet();
      var keypadBack = keypadSheetEl
        ? keypadSheetEl.querySelector('[data-digit="back"]') : null;
      if (keypadBack) {
        keypadBack.hidden = !(deps.getKeypadValue() !== '' &&
          !deps.getConvergingGuess() && !deps.getEvaluatingGuess());
      }
    }

    function renderKeypad() {
      var keypadEquation = deps.getKeypadEquation();
      if (!keypadEquation) return;
      /* The keypad equation is the main equation, same styling and
       * place-value colours; entered digits replace the question
       * mark inside it. */
      var main = document.querySelector('.eqbar .equation');
      if (main) {
        keypadEquation.innerHTML = main.innerHTML;
        keypadEquation.querySelectorAll('[id]').forEach(function (n) {
          n.removeAttribute('id');
        });
        var knowClone = keypadEquation.querySelector('.i-know');
        if (knowClone) knowClone.remove();
        var q = keypadEquation.querySelector('.q');
        if (q) {
          /* Keypad clone only: the entered digits get their own span
           * and a speaker button sits inside the answer box, right of
           * the digits, so the child can hear the number they typed
           * without submitting it. With no digits the speaker takes
           * no space at all (display:none via the empty class), so
           * the box sits tight around the ? and grows naturally when
           * digits and the speaker appear. The button carries no text, so
           * q.textContent still reads as exactly the digits (or ?).
           * The main equation's .q is never touched here and stays a
           * plain placeholder. */
          q.textContent = '';
          var digitsSpan = document.createElement('span');
          digitsSpan.className = 'keypad-answer-digits';
          digitsSpan.textContent = deps.getKeypadValue() === '' ? '?' : deps.getKeypadValue();
          q.appendChild(digitsSpan);
          var speakerBtn = document.createElement('button');
          speakerBtn.type = 'button';
          speakerBtn.className = 'keypad-answer-speaker';
          speakerBtn.setAttribute('data-sound-tap', '');
          speakerBtn.setAttribute('aria-label', 'Say the number aloud');
          speakerBtn.innerHTML = iconHtml('controls/speak');
          if (deps.getKeypadValue() === '') {
            speakerBtn.classList.add('keypad-answer-speaker-empty');
            speakerBtn.tabIndex = -1;
            speakerBtn.setAttribute('aria-hidden', 'true');
          }
          if (speakerSpeaking && deps.getKeypadValue() !== '') {
            /* Rebuilt mid-utterance: the new button inherits the
             * disabled state until the utterance ends. */
            speakerBtn.disabled = true;
            speakerBtn.setAttribute('aria-disabled', 'true');
          }
          q.appendChild(speakerBtn);
        }
      }
      syncEntryKeys();
      renderAttemptState();
    }

    function openKeypad(autoOpen) {
      if (!canPredict()) {
        if (!deps.getClipsReady() && deps.isSoundOn()) {
          setCaption([{ cls: 'note', text: 'Getting the voices ready…' }]);
        }
        return;
      }
      /* Opening the keypad is a dialog visit, not a claim on
       * the exercise's songs (Matt, 2026-12-24): it interrupts
       * ONLY the jingle instance already sounding or pending
       * from the move just made, and every unplayed jingle
       * keeps its slot — closing the keypad without a committed
       * answer consumes nothing, and the songs re-arm for the
       * exercise's later moves. The window claim itself lands
       * at the commitment (keypadPress 'ok'), so a committed
       * answer's flow is unchanged. A Super exercise's
       * AUTO-open (autoOpen === true) is not a click to solve
       * independently — the exercise is only just beginning,
       * and its opening song keeps its window. */
      if (autoOpen !== true && questAudio.interruptSongWindows) questAudio.interruptSongWindows();
      keypadVisitAutoOpen = autoOpen === true;
      ensureAttemptState();
      deps.setKeypadValue(deps.getAttemptState().value);
      renderKeypad();
      deps.setKeypadOpen(true);
      var keypadSheet = deps.getKeypadSheet();
      if (keypadSheet) {
        keypadSheet.hidden = false;
        /* Native modal dialog: the browser top layer lifts the
         * keypad out of .page's stacking context (holiday effects
         * give .page z-index 2, below nav/branding/garland), dims
         * everything behind via ::backdrop and makes it inert.
         * Focus lands on the card; closing restores it to whatever
         * opened the keypad (I know!). Without showModal the sheet
         * is a plain fixed overlay outside .page — [hidden] is the
         * visibility switch either way. */
        if (typeof keypadSheet.showModal === 'function' && !keypadSheet.open) {
          try { keypadSheet.showModal(); } catch (e) {}
          var keypadCard = keypadSheet.querySelector('.keypad-card');
          if (keypadCard && keypadCard.focus) {
            try { keypadCard.focus({ preventScroll: true }); }
            catch (e) { keypadCard.focus(); }
          }
        }
      }
      updateChoiceState();
      updatePredictionControl();
    }

    function closeKeypad() {
      if (deps.getConvergingGuess()) {
        /* Back/Escape/backdrop during the correct-answer treasure
         * beat finishes the beat at once; the correct answer still
         * verifies. It never un-submits or traps the child. */
        var attemptView = deps.getAttemptView();
        if (attemptView) attemptView.cancelConverge();
        return;
      }
      if (!deps.getKeypadOpen()) return;
      deps.setKeypadOpen(false);
      /* Back/Peek/Escape/backdrop from the exhausted dialog:
       * I know! is removed until a successful move (persisted,
       * so reload-resume keeps it removed). */
      var attemptState = deps.getAttemptState();
      if (attemptState && P.markAttemptAwaitingMove(attemptState)) {
        deps.setKeypadValue('');
      }
      syncAttemptValue();
      stopSpeech(); // feedback clip + highlight end with the dialog
      /* Re-enable the controls behind the modal BEFORE closing it:
       * the dialog restores focus to whatever opened it (I know!),
       * which cannot take focus while it is still disabled. */
      updateChoiceState();
      updatePredictionControl();
      var keypadSheet = deps.getKeypadSheet();
      if (keypadSheet) {
        if (keypadSheet.open && typeof keypadSheet.close === 'function') {
          try { keypadSheet.close(); } catch (e) {}
        }
        keypadSheet.hidden = true;
      }
      /* Native Escape closes the dialog before this runs, so its
       * focus restoration already failed against the disabled
       * button; restore explicitly when focus fell to the page. */
      var iKnowBtn = deps.getIKnowBtn();
      if (iKnowBtn && !iKnowBtn.hidden && !iKnowBtn.disabled &&
          (!document.activeElement || document.activeElement === document.body)) {
        try { iKnowBtn.focus({ preventScroll: true }); }
        catch (e) { iKnowBtn.focus(); }
      }
    }

    function keypadPress(d) {
      if (!deps.getKeypadOpen() || deps.getEvaluatingGuess() || deps.getConvergingGuess()) return;
      var attemptState = deps.getAttemptState();
      if (attemptState && P.attemptsRemaining(attemptState) <= 0) return;
      var before = deps.getKeypadValue();
      if (d === 'back') {
        deps.setKeypadValue(deps.getKeypadValue().slice(0, -1));
      } else if (d === 'ok') {
        /* A committed answer is not a dialog visit (Matt,
         * 2026-12-24): submitting a parseable guess from a
         * manually opened keypad closes the song windows for
         * the exercise, exactly as answer entry did before the
         * dialog rule — the claim moved from the open to the
         * commitment, so an uncommitted visit consumes nothing
         * and a committed answer's flow is unchanged. A Super
         * auto-open visit never claimed at its open (the
         * exercise was only just beginning) and does not claim
         * here either. An OK press with nothing parseable
         * entered commits nothing (submitGuess ignores it) and
         * claims nothing. */
        if (!keypadVisitAutoOpen && P.parseGuess(deps.getKeypadValue()) != null &&
            questAudio.closeSongWindows) questAudio.closeSongWindows();
        submitGuess();
        return;
      } else {
        /* The tapped digit speaks its name on every tap —
         * before the cap check, so a capped tap (which
         * composes nothing) speaks too. See speakTappedDigit. */
        speakTappedDigit(d);
        if (deps.getKeypadValue().length >= P.MAX_DIGITS) return;
        // A leading zero is replaced, not kept: "0" then "5" is 5.
        deps.setKeypadValue(deps.getKeypadValue() === '0' ? d : deps.getKeypadValue() + d);
      }
      if (deps.getKeypadValue() !== before && attemptState) {
        /* A genuine edit ends the duplicate-activation guard: the
         * next submission is a new decision, even if the child
         * edits back to the same digits. Editing itself, deletion
         * and navigation never consume a try. */
        attemptState.lastWrongValue = null;
      }
      if (deps.getKeypadValue() !== before && attemptState && deps.isSoundOn()) {
        /* A typed number above the sprite range (201..999) warms
         * its "X hundred" clip in the background, so the speaker
         * tap that follows finds it decoded (loadClip dedups; a
         * clip that has not landed by the tap is silence, never a
         * substitute voice). */
        var typed = P.parseGuess(deps.getKeypadValue());
        if (typed != null && typed > 200) {
          var warmCtx = ensureAudioCtx();
          if (warmCtx) loadClip(warmCtx, attemptState.voice,
            'hundred-' + Math.floor(typed / 100));
        }
      }
      syncAttemptValue();
      renderKeypad();
    }

    return {
      renderKeypad: renderKeypad,
      openKeypad: openKeypad,
      closeKeypad: closeKeypad,
      keypadPress: keypadPress,
      syncSpeakerButton: syncSpeakerButton,
      setSpeakerSpeaking: setSpeakerSpeaking,
      speakEnteredNumber: speakEnteredNumber,
      answerEntered: answerEntered
    };
  }

  var api = { create: createQuestKeypad };
  root.QuestKeypad = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
