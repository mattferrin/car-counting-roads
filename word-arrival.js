/* Word Solve — the session ARRIVAL binding (split from
 * word-quest.js at the size cap; the behaviour is the
 * controller's, factored the way count-arrival.js is for
 * Count's page).
 *
 * The pattern visit is the page's arrival (Arrival
 * Phases, 2026-12-31): the opening song sings over the
 * pick, and the first exercise is dealt only as the
 * visit's exit — through this binding's begin(), the
 * deal door reading-chant.js's arrival owns. Where no
 * visit stands (a state link, pattern play off), start()
 * runs the same door at once: no song, no gate. The
 * cover is the card's own contents stepped aside — the
 * word and the picture hidden until the deal lifts it.
 *
 * The arrival turn's sound is judged at start() through
 * the visit's own attempt handle when a visit stood —
 * never a scope lookup — and through the ordinary probe
 * set when none did (the Repro 9 rule).
 *
 * The controller's live state reaches the deal through
 * the deps accessors below; the deal itself — the first
 * turn, and the alpha link's seeded completion through
 * the correct pick's own door — runs on them. */
(function () {
  'use strict';

  function create(deps) {
    var $ = deps.$;
    var session = deps.session;
    var visitStood = false;
    function cover(on) {
      $('word-equation').hidden = on;
      $('pic-zone').hidden = on;
    }
    var arrival = window.ReadingChant.createArrival({
      button: $('chant-replay'),
      note: $('wq-muted-note'),
      muted: function () { return deps.soundToggle.effectiveMuted(); },
      hardMuted: function () { return deps.soundToggle.hardMuted(); },
      failed: function () { return deps.soundToggle.soundFailed(); },
      seatUnmute: function () { deps.soundToggle.unmuteOrRecover(); },
      seatApplies: deps.seatApplies,
      locked: deps.locked,
      begin: beginFirstEncounter
    });
    /* The deal: the cover lifts, the first turn runs, and
     * the alpha link lands on its completion moment — the
     * seeded encounter completes through the correct
     * pick's own door, the finished word already showing. */
    function beginFirstEncounter() {
      cover(false);
      deps.nextTurn();
      var cur = deps.current();
      if (session.startCompleted && cur && deps.mode() === 'encoding' &&
          cur.stage !== 5) {
        var u = cur.word.units[cur.pos];
        var seedLetter = u.g.charAt(cur.letterIdx || 0);
        cur['filled' + cur.pos] = (cur['filled' + cur.pos] || '') + seedLetter;
        if (++cur.letterIdx >= u.g.length) {
          deps.renderEquation(true);
          deps.completeEncounter(false, seedLetter);
        }
      }
    }
    /* A mute change re-renders the seat from the same
     * phase state (the muted rendering is the controls').
     * A failed verdict needs no exit of its own: dealt,
     * the seats render muted; undealt, the visit stands
     * silent and the pick still begins (the rule's
     * sound-off edge). */
    if (deps.soundToggle) {
      deps.soundToggle.subscribe(function () {
        arrival.render();
      });
    }
    function start() {
      /* The arrival is the Stage's first commit on this
       * page (solve-stage.js): the spec carries the
       * recorded opening the deal will make, and the
       * commit releases the page's gate. The entry visit
       * is then presented over the covered card; if it
       * stands, the deal waits for its exit (the Next
       * door calls begin() below) — the visit's song
       * attempt is already the facade's current attempt,
       * and the arrival turn is judged through it. */
      if (deps.beginArrival) {
        deps.beginArrival(session.rotation.openingId);
      }
      cover(true);
      visitStood = !!(deps.presentEntryVisit &&
        deps.presentEntryVisit());
      if (visitStood) {
        if (deps.judgeSound) {
          deps.judgeSound(deps.party.openingAttempt(), true);
        }
        return;
      }
      if (deps.judgeSound && !(deps.soundToggle &&
          deps.soundToggle.effectiveMuted())) {
        deps.judgeSound(null, false);
      }
      arrival.begin();
    }
    /* The entry visit's exit (the controller's Next
     * handler, on leaveVisit's 'entry'): the deal door. */
    function begin() {
      arrival.begin();
    }
    return { start: start, begin: begin,
      renderSeats: function () { arrival.render(); },
      setSuspended: function (on) { arrival.setSuspended(on); },
      press: function () { return arrival.press(); } };
  }

  window.WordArrival = { create: create };
})();
