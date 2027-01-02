/* Quest Status — the shared status/equation presentation of the
 * two Solve quests, extracted from the twin controllers
 * (addition-quest.js / cancellation-quest.js) on 2026-12-24
 * (twin-controller unification slice 11, planners/routes/
 * presentation residue).
 *
 * What lives here, single-source: the sound toggle paint
 * (updateSoundToggle), the progress status line (paintStatus)
 * and the equation render (renderEquation). These functions
 * were byte-identical in both controllers.
 *
 * The module holds no live state: powerTen / phase / solution /
 * solved / prediction / powerChallenge and the equation DOM
 * slots are the hosting controller's own slots, read through
 * deps getters at call time — the same values the mirrored
 * bodies read, in the same order, on the same synchronous
 * paths, so no call timing changes by construction. $, iconHtml
 * and the QuestAudio transport are the same function objects /
 * instance the controllers held; digitSpans (the
 * CountingPresentation function the controllers hold in a var)
 * arrives apply-wrapped, as in quest-prediction.js (slice 6).
 * QuestAudio and QuestResize reach updateSoundToggle /
 * paintStatus through their existing apply-wrapped deps,
 * unchanged.
 *
 * updateSoundToggle carries NO per-page difference: the body
 * is the plain paintSoundButton delegation, identical on both
 * pages. The aq-/cq- sound-key dual-write the audit flagged
 * does NOT live here — it lives in initQuest (addition reads
 * and writes 'cq-sound' as its fallback key, cancellation
 * 'aq-sound'), which stays in the controllers as a declared
 * twin difference, hash-pinned and untouched by this slice:
 * the cross-wiring is preserved byte-for-byte by not moving
 * it, never 'corrected'.
 *
 * Behaviour is the verbatim pre-extraction behaviour: the four
 * honest sound states, the narrating progress line, and the
 * equation's revealed/predicted/unknown states are unchanged.
 * A change here lands in both quests at once; the twin-parity
 * registry declares these functions shared (hash-pinned in
 * quest-status.js) and its suite fails if a controller
 * re-introduces a private copy of any of them.
 *
 * One addition since the extraction (2027-01-02): the solved
 * branch of renderEquation also drives the shared answer
 * band (answer-band.js) — the arithmetic twins are that
 * decoration's fourth door, and this factory is their one
 * shared render path, so the band call lives here rather
 * than as a copy in each controller. The band is guarded
 * (module and seat both optional) and Power challenges are
 * excluded by ruling; every other behaviour above is
 * untouched.
 */
(function (root) {
  'use strict';

  function createQuestStatus(deps) {
    /* The sound toggle is the only audio status on the page. Four
     * states, all honest: muted is the user's choice; "getting ready"
     * while the voices are still loading or the audio context is
     * not actually running (suspended/interrupted/resuming); the
     * plain on-state only once the voices are decoded and the
     * context is running; and "isn't playing" when loading failed
     * or audio is genuinely unavailable (the stored preference is
     * untouched — tapping retries). */
    function updateSoundToggle() {
      var toggle = deps.$('#sound-toggle');
      if (!toggle) return;
      deps.questAudio.paintSoundButton(toggle, function (icon) {
        return deps.iconHtml(icon, 'lt-inline');
      });
    }

    /* The progress line while narrating: plain once audio has proven
     * itself, and while it has not, a quiet pointer at the one thing
     * the game cannot see — the device volume. There is no browser API
     * that reads the hardware volume, so this says only what is true:
     * the game is counting out loud, and if nothing is heard the
     * device volume is the place to check. */
    function paintStatus() {
      var status = deps.$('#progress-status');
      if (!status) return;
      if (deps.getPowerTen() && deps.getPowerTen().active()) { status.textContent = ''; return; }
      var questAudio = deps.questAudio;
      var phase = deps.getPhase();
      status.textContent = phase === 'narrating' ? (questAudio.state.sequenceSpeechFailed || questAudio.state.audioDegraded ? 'Count with them…' : questAudio.state.audioProven ? 'Listen to the count…' : 'Counting out loud — if you can\'t hear it, check the device volume.') :
        phase === 'moving' ? 'Count with them…' : phase === 'celebrating' ? 'You found the answer!' :
        questAudio.soundState() === 'loading' ? 'Getting the voices ready…' : '';
    }

    function renderEquation() {
      var solution = deps.getSolution();
      var eqA = deps.getEqA(), eqB = deps.getEqB(), eqQ = deps.getEqQ();
      eqA.innerHTML = deps.digitSpans(solution.a);
      eqB.innerHTML = deps.digitSpans(solution.b);
      if (deps.getSolved()) {
        eqQ.innerHTML = deps.digitSpans(solution.answer);
        eqQ.classList.add('revealed');
        eqQ.classList.remove('predicted');
      } else if (deps.getPrediction()) {
        // A correct guess already flew in: the equation shows it while
        // the remaining moves play out and check it.
        eqQ.innerHTML = deps.digitSpans(deps.getPrediction().answer);
        eqQ.classList.add('predicted');
      } else {
        eqQ.textContent = deps.getPowerChallenge() ? '…' : '?';
        eqQ.classList.remove('revealed');
        eqQ.classList.remove('predicted');
      }
      /* The answer band (answer-band.js, the one home of
       * the answered state's decoration): a committed
       * answer opens the band beneath the equation — the
       * number's neighbourhood scattered around its line,
       * the answer's station beneath the revealed box —
       * and every other state clears it. A prediction is
       * not a commitment: no band. The module and the seat
       * are both optional to this factory (a surface
       * without them simply has no band), so the guard is
       * the whole contract. Power of Ten is excluded by
       * ruling: its panel keeps its own presentation, so
       * a Power challenge's solve paints no band either. */
      if (root.AnswerBand) {
        var bandSeat = deps.$('#answer-band');
        if (bandSeat) {
          if (deps.getSolved() && !deps.getPowerChallenge()) {
            root.AnswerBand.render({
              seat: bandSeat, anchor: eqQ,
              stations: root.AnswerBand.numberStations(solution.answer),
              wrapCls: 'cq-num', pathCls: 'cq-num-path',
              u: root.AnswerBand.NUM_U });
          } else {
            root.AnswerBand.clear(bandSeat);
          }
        }
      }
    }

    return {
      updateSoundToggle: updateSoundToggle,
      paintStatus: paintStatus,
      renderEquation: renderEquation
    };
  }

  var api = { create: createQuestStatus };
  root.QuestStatus = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
