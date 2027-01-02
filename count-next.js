/* Count Solve — the party's present, the Next door, and
 * the page's Solve Stage wiring (count-next.js).
 *
 * A win settles into the shared Solve session first
 * (count-quest-pattern.js does the settling), then the
 * shared party presents on this same screen — showParty
 * is that present, for both operations' commits. The
 * Next button is the road onward from the party: it
 * leaves a pattern visit the shared way when one is open,
 * presents the visit the last completion planned when
 * there is one, and otherwise offers the turn to the
 * unified Solve handoff before dealing the next exercise
 * here. The controller hands its context (deps) to
 * create() once, at session setup; create binds the Next
 * button itself.
 *
 * THE STAGE (solve-stage.js): create() also builds the
 * page's Stage — resolveTurn resolves the next exercise
 * from the rotation (next() is the only deal; a recorded
 * opening the seed made is consumed inside it) and
 * paintTurn commits it to the surface. Every turn of the
 * page — the boot's first, dealt through the seed's
 * door, and every Next below — walks through it, its
 * first commit is the page's only gate release, and the
 * pattern return's resume re-presents its current spec
 * without dealing. */
(function () {
  'use strict';

  function create(deps) {
    var $ = deps.$;

    function repaintStage() {
      deps.show('encounter');
      var host = deps.patternHost();
      if (host) host.presentExercise();
    }
    var stage = window.SolveStage.create({ subject: 'counting', resolve: resolveTurn, paint: paintTurn, repaint: repaintStage, releaseGate: window.SolveStage.releaseGate });

    var soundJudge = window.SolveSoundJudge ? window.SolveSoundJudge.create({ toggle: deps.soundToggle, voicesClock: function () { return deps.voicesClock ? deps.voicesClock() : null; }, onReset: function () { if (deps.party && deps.party.resetAudio) deps.party.resetAudio(); } }) : null;
    function judgeSound(opening, arrival) {
      /* One detector for the page: at every deal it
       * judges the DEALT exercise's essential set (see
       * solve-sound-judge.js for the rules, incl. the
       * arrival null-handle rule). The key is the dealt
       * exercise's own identity, never the scope. */
      if (!soundJudge) return;
      soundJudge.judge(deps.soundKey(), soundJudge.exerciseProbes({
        party: deps.party, opening: opening, arrival: !!arrival,
        loadVoices: deps.loadVoices }));
    }
    function retrySound(reset) { if (soundJudge) soundJudge.retry(reset); }
    /* The visit judgement (2026-12-31): the pattern
     * host reports the entry visit's song attempt here
     * before the first deal, and the visit's leave
     * clears it — see solve-sound-judge.js. */
    function judgeVisitSound(handle) {
      if (soundJudge) soundJudge.judgeVisit(handle, deps.party);
    }
    function judgeClearVisit() {
      if (soundJudge) soundJudge.clearVisit();
    }
    /* Demonstrated playback on this page (Repro 13): heal the standing verdict. */
    function notePlayback() { if (soundJudge) soundJudge.notePlayback(deps.soundKey()); }
    /* A counting presentation settled silent (Repro 19): the channel's
     * observation reaches the judge with its reason, and its loads
     * settling re-derives the voices probe under a standing one. */
    function noteSilentPresentation(reason) { if (soundJudge) soundJudge.noteSilent(deps.soundKey(), reason); }
    function noteVoicesSettled() { if (soundJudge && soundJudge.noteVoicesSettled) soundJudge.noteVoicesSettled(deps.soundKey()); }
    function hurrySound() {
      if (deps.warmVoices) deps.warmVoices();
      if (deps.party && deps.party.warmJingles) deps.party.warmJingles();
    }
    function resolveTurn() {
      /* The transition stop: no sound crosses it. */
      deps.stopSpeech();
      /* The planner's shown-debt / interest pick, as on the
       * word Stage: forcePlay keeps the rotation's counters
       * the one bookkeeping. */
      var owed = window.SolveSession && window.SolveSession.planPick
        ? window.SolveSession.planPick('counting') : null;
      var pick = (owed && deps.rotation.forcePlay(owed)) ||
        deps.rotation.next();
      if (!pick) return null;
      deps.noteDeal();
      var entry = deps.rotation.entry(pick.id);
      return { subject: 'counting', exerciseId: pick.id,
        kind: 'ordinary', mode: deps.mode(),
        stage: entry ? entry.stage : null,
        arrival: !!deps.arrival() && !deps.arrivalDone() };
    }
    function paintTurn(spec) {
      /* Entry specs paint through the pattern host (the
       * visit is its surface); only a dealt exercise
       * paints here — the same split as Word's arrival. */
      if (spec.kind === 'entry') return;
      /* The session's first turn is the ARRIVAL: its
       * question is deferred to the arrival module (the
       * quiet Ask sequencer). Later turns ask at once. */
      deps.setDefer(spec.arrival);
      deps.startEncounter(spec.exerciseId);
      deps.setDefer(false);
      /* A fresh exercise's render clears any ribbon the
       * last completion left (decoding renders its
       * numeral outside the equation wrapper, so the
       * clear rides the turn). */
      deps.renderRibbon();
      if (spec.arrival) {
        deps.markArrivalDone();
        deps.beginArrival();
      }
      /* Later turns are judged too — every deal, never
       * latched from the arrival's verdict. (The arrival
       * turn judges through its own module, above.) */
      if (!spec.arrival) judgeSound(null);
    }

    /* The party, full, every time, IN CONTEXT. No visible
     * celebratory words: the cheer stays empty and hidden,
     * as on every Solve page; the pattern step follows on
     * the party's own screen (the shared settle watcher). */
    function showParty(firstTap, events) {
      $('cheer').textContent = ''; $('cheer').hidden = true;
      var cur = deps.cur();
      if (cur) cur.complete = true;
      if (deps.mode() === 'encoding') deps.buildPad();
      var patternHost = deps.patternHost();
      var patternCompletion = patternHost ? patternHost.settle() : null;
      deps.bumpExercisesDone();
      deps.party.fadeMusic();
      deps.party.present(patternCompletion);
      /* One post-win screen (2027-01-02): the shared party
       * module's settle watcher stands the owed visit in
       * this screen when the party settles. */
      deps.watchPartySettle();
    }

    /* The unified handoff, one door for both Next paths
     * below (the word page's trySolveHandoff, twin for twin). */
    function tryCountHandoff(picked) {
      return !!(window.SolveSession && window.SolveSession.advanceFrom('counting', {
        theme: deps.theme, snapshot: deps.rotation.snapshot(),
        countOps: deps.countOpsInForce(), countMode: deps.mode(),
        /* A visit-exit handoff leaves a selection screen:
         * the landing deals at once (one post-win screen,
         * 2027-01-02). */
        picked: !!picked,
        served: { type: deps.mode() === 'encoding' ? 'count-enc' : 'count-dec',
          itemId: deps.rotation.lastPlayed } }));
    }

    $('new-mystery').addEventListener('click', onNext);
    function onNext() {
      var patternHost = deps.patternHost();
      if (patternHost && patternHost.inVisit()) {
        /* Leaving the pattern screen settles the visit through
         * the shared door the Solve pages leave it by; the
         * rotation then resumes where it left off. A return
         * visit resumes the exercise it came from, presented
         * again as Word's return resume presents its encounter:
         * the strip re-seats over it, carrying the pick the
         * visit made or restored (before 2026-12-30 the strip
         * stayed hidden here until the next exercise). */
        var visitKind = patternHost.leaveVisit();
        deps.hideCelebration();
        if (visitKind === 'return') {
          /* The resume rides the Stage: same spec, never re-dealt. */
          stage.resume();
          return;
        }
        if (visitKind === 'entry') {
          /* The ENTRY visit (Arrival Phases, 2026-12-31): the
           * exercise this page was entered for has not been
           * dealt yet — the deal boot deferred is the exit's
           * whole job. No handoff: the turn that brought the
           * session here is this page's to play, not the
           * plan's to advance past. */
          if (deps.dealEntry) deps.dealEntry(); else stage.deal();
          return;
        }
        /* The visit was this turn's pattern step, so the
         * turn is complete: the handoff gets its chance
         * first. */
        if (tryCountHandoff(true)) return;
        stage.deal();
        return;
      }
      deps.hideCelebration();
      /* The pattern step follows every counted win — its
       * cadence in Solve, unchanged: when the last
       * completion planned a visit, Next presents it (the
       * shared pattern entry over the same shared session)
       * instead of the next exercise, and the encounter
       * steps aside. */
      if (patternHost && patternHost.presentVisit()) {
        $('encounter').hidden = true;
        if (deps.suspendSeats) deps.suspendSeats(); // the seats step aside, via the controls' suspension
        return;
      }
      if (patternHost) patternHost.clearDue();
      /* The same handoff at the plain boundary. */
      if (tryCountHandoff()) return;
      stage.deal();
    }

    return { showParty: showParty, stage: stage, judgeSound: judgeSound, retrySound: retrySound, hurrySound: hurrySound, notePlayback: notePlayback, judgeVisitSound: judgeVisitSound, judgeClearVisit: judgeClearVisit, noteSilentPresentation: noteSilentPresentation, noteVoicesSettled: noteVoicesSettled };
  }

  window.CountNext = { create: create };
})();
