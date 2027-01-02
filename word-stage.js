/* Word Solve — the page's Solve Stage wiring and the
 * unified handoff (word-stage.js), split from
 * word-quest.js at the size cap the way word-arrival.js
 * was.
 *
 * THE STAGE (solve-stage.js): resolveTurn resolves the
 * next exercise from the rotation (next() is the only
 * deal; a recorded opening the seed made is consumed
 * inside it) and the Stage's commit paints it through
 * paintTurn — the encounter starts, and its opening is
 * claimed under the DEALT exercise's own id
 * (chant.openEncounter), never a predicted one. The
 * arrival is this page's declared variant: the deal is
 * deferred behind the opening song (reading-chant.js's
 * arrival), so the Stage's first commit is the ARRIVAL
 * spec — word-arrival.js commits it through
 * stage.commitArrival with the rotation's recorded
 * opening — and the deal that follows is that same
 * spec's second transition. The first commit is the
 * page's only gate release, whichever kind it is.
 *
 * THE HANDOFF: the unified Solve plan's Next-boundary
 * door, one for both of the controller's Next paths —
 * the shared plan may hand the session to another
 * subject's turn, carrying the rotation snapshot with
 * it. (Shapes' pattern-visit exit once skipped its
 * handoff; the door lives beside the deal here so a
 * Next path cannot quietly grow a second, lesser exit.)
 *
 * deps: { rotation, mode, readOps(), warm(ids),
 *   startEncounter(id), openEncounter(id),
 *   setEncounterAside(bool), patternHost(), soundToggle,
 *   party, voices(), cur(), wordById(id), targetPos(entry) }.
 *
 * THE SOUND DETECTOR (solve-sound-judge.js) lives here
 * too, with the deal: judgeWord and its arrival/encounter
 * faces are at the bottom of create().
 */
(function () {
  'use strict';

  function create(deps) {
    var rotation = deps.rotation;
    var stage = window.SolveStage.create({
      subject: 'words', mode: deps.mode,
      resolve: resolveTurn, paint: paintTurn,
      repaint: function () {
        deps.setEncounterAside(false);
        var host = deps.patternHost();
        if (host) host.presentExercise();
      },
      releaseGate: window.SolveStage.releaseGate });

    /* ---------- the sound detector (solve-sound-judge.js) ---------- */
    var soundJudge = window.SolveSoundJudge ? window.SolveSoundJudge.create({ toggle: deps.soundToggle,
      voicesClock: function () {
        var v = deps.voices ? deps.voices() : null;
        return v && v.audioClock ? v.audioClock() : null;
      },
      onReset: function () { if (deps.party && deps.party.resetAudio) deps.party.resetAudio(); } }) : null;
    var judgedKey = null;
    function judgeWord(key, handle, wordObj, pos, opts) {
      /* One detector for the page: at every deal it
       * judges the DEALT encounter's essential set — the
       * opening song (the dealing call's own attempt
       * handle, watched until it is actually playing;
       * where the encounter's song was already attempted
       * by the arrival, the arrival's watched verdict for
       * the shared first-encounter key stands — the
       * encounter's re-declaration under that key leaves
       * the song probe out entirely, below) and the
       * encounter's chant + feedback clips (the voices
       * door's own plan loaders). The key is the
       * encounter's own exercise id — the id its
       * openEncounter claims — never the transport's
       * jingle scope. The arrival flag is the judge's
       * null-handle rule (solve-sound-judge.js): an
       * arrival with no attempt is a failed song, never
       * a substitute load (Repro 9). */
      if (!soundJudge) return;
      judgedKey = key;
      var probes = soundJudge.exerciseProbes({
        party: deps.party, opening: handle,
        arrival: !!(opts && opts.arrival),
        loadVoices: function (isReset) {
          if (!wordObj) return Promise.resolve(true);
          var voices = deps.voices();
          if (!voices) return Promise.resolve(false);
          /* A reset run first discards the channel's
           * wedged state (Repros 12/17): the load below
           * then re-derives from the fresh channel. */
          if (isReset && voices.resetCtx) voices.resetCtx();
          return voices.loadEssential
            ? voices.loadEssential(wordObj, pos) : Promise.resolve(false);
        } });
      if (!handle && soundJudge.hasProbe &&
          soundJudge.hasProbe(key, 'song')) {
        probes = probes.filter(function (p) { return p.name !== 'song'; });
      }
      soundJudge.judge(key, probes);
    }
    function judgeEncounterSound(key, handle) {
      var cur = deps.cur();
      judgeWord(key, handle, cur ? cur.word : null, cur ? cur.pos : 0);
    }
    function judgeArrivalSound(opening, stood) {
      var openingId = rotation.openingId;
      if (!openingId) return;
      var entry = rotation.entry(openingId);
      judgeWord('wq-1-' + openingId, opening, deps.wordById(openingId),
        entry ? deps.targetPos(entry) : 0, { arrival: !!stood });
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
    /* Demonstrated playback on this page (Repro 13),
     * fed by the voices' start choke point through the
     * page: heal the standing verdict. */
    function notePlayback() { if (soundJudge) soundJudge.notePlayback(judgedKey); }
    function hurrySound() {
      if (deps.warm) deps.warm(rotation.active.map(function (w) { return w.id; }));
      if (deps.party && deps.party.warmJingles) deps.party.warmJingles();
    }

    function resolveTurn() {
      /* The planner's shown-debt / interest pick for the
       * standing deal outranks the rotation's own order —
       * served through forcePlay, so the rotation's counters
       * stay the one bookkeeping (solve-plan.js planPick). */
      var owed = window.SolveSession && window.SolveSession.planPick
        ? window.SolveSession.planPick('words') : null;
      var pick = (owed && rotation.forcePlay(owed)) || rotation.next();
      if (!pick) return null;
      if (deps.warm) {
        deps.warm(rotation.active.map(function (w) { return w.id; }));
      }
      var entry = rotation.entry(pick.id);
      return { subject: 'words', exerciseId: pick.id,
        kind: 'ordinary', mode: deps.mode,
        stage: entry ? entry.stage : null, arrival: false };
    }
    function paintTurn(spec) {
      /* Arrival specs paint through the arrival module
       * (the cover is its surface); only a dealt exercise
       * paints here. */
      if (spec.kind === 'arrival') return;
      deps.startEncounter(spec.exerciseId);
      deps.openEncounter(spec.exerciseId);
    }

    function tryHandoff(picked) {
      var ops = deps.readOps ? deps.readOps() : null;
      return !!(window.SolveSession && window.SolveSession.advanceFrom &&
        window.SolveSession.advanceFrom('words', {
          snapshot: rotation.snapshot(), wordOps: ops,
          wordMode: deps.mode,
          /* A visit-exit handoff leaves a selection screen:
           * the landing deals at once (one post-win screen,
           * 2027-01-02). */
          picked: !!picked,
          served: { type: deps.mode === 'encoding' ? 'word-enc' : 'word-dec',
            itemId: rotation.lastPlayed } }));
    }

    return { stage: stage, tryHandoff: tryHandoff, judgeWord: judgeWord,
      judgeEncounterSound: judgeEncounterSound, judgeArrivalSound: judgeArrivalSound,
      retrySound: retrySound, hurrySound: hurrySound, notePlayback: notePlayback,
      judgeVisitSound: judgeVisitSound, judgeClearVisit: judgeClearVisit };
  }

  /* The Next button's one handler (moved from
   * word-quest.js, 2027-01-02, at the size cap — the
   * handoff it serves already lives here): a pattern
   * visit, when one is standing, owns the press (its exit
   * settles the visit; a return visit resumes its
   * encounter through the Stage, never re-dealt); the
   * pattern step a counted win planned presents instead
   * of the next word; and at the plain boundary the
   * unified handoff gets its chance before the next deal.
   * deps: { $(id), patternHost(), arrival(),
   *   stopForAdvance(), hideCelebration(), stage(),
   *   playChant(frame), cur(), mode(), wordStage(),
   *   nextTurn() }. */
  function bindNext(deps) {
    deps.$('new-mystery').addEventListener('click', function () {
      var patternHost = deps.patternHost();
      if (patternHost && patternHost.inVisit()) {
        var visitKind = patternHost.leaveVisit();
        deps.stopForAdvance();
        if (visitKind === 'entry') {
          var arrival = deps.arrival();
          if (arrival) arrival.begin();
          return;
        }
        if (visitKind === 'return') { resumeVisit(deps, patternHost); return; }
        /* The visit was this turn's pattern step, so the
         * turn is complete: the handoff gets its chance
         * before the next word. */
        if (deps.wordStage().tryHandoff(true)) return;
        deps.nextTurn();
        return;
      }
      deps.stopForAdvance();
      /* The pattern step follows every counted win: when
       * the last completion planned a visit, Next presents
       * it instead of the next word, and the encounter
       * sections and the seat step aside for it. */
      if (patternHost && patternHost.presentVisit()) {
        deps.$('encounter').hidden = true;
        deps.$('naked').hidden = true;
        var arrival2 = deps.arrival();
        if (arrival2) arrival2.setSuspended(true);
        return;
      }
      if (patternHost) patternHost.clearDue();
      /* The same handoff at the plain boundary. */
      if (deps.wordStage().tryHandoff()) return;
      deps.nextTurn();
    });
  }
  /* A return visit resumes the encounter it belongs to
   * (Count resumes its exercise the same way) — no
   * rotation advance, no handoff; the banner closes. The
   * resume rides the Stage: same spec, never re-dealt. The
   * stop that precedes it supersedes any chant in flight —
   * safe for a new encounter, fatal for a resumed one whose
   * current letter's choices never appeared — so this
   * encounter's chant re-runs for its current letter (a
   * letter advance's own call); its finish reveals them.
   * Encoding only: decoding and the naked capstone gate
   * nothing on a chant. */
  function resumeVisit(deps, patternHost) {
    deps.hideCelebration();
    deps.stage().resume();
    var cur = deps.cur();
    if (cur && !cur.complete && deps.mode() === 'encoding' &&
        cur.stage !== 5 &&
        cur.liveFor !== cur.pos + ':' + (cur.letterIdx || 0)) {
      deps.playChant(false);
    }
  }

  window.WordStage = { create: create, bindNext: bindNext };
})();
