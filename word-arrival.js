/* Word Solve — the session ARRIVAL binding (split from
 * word-quest.js at the size cap; the behaviour is the
 * controller's, factored the way count-arrival.js is for
 * Count's page).
 *
 * The page opens behind its opening song, the question
 * card showing Start alone (reading-chant.js's arrival —
 * Count's one-button lifecycle on the shared framing
 * gate): the first exercise is dealt when the song
 * finishes or Start is hit, never before. The cover is
 * the card's own contents stepped aside — the word and
 * the picture hidden, the one button in its seat under
 * where the picture will stand, reading Start. The song
 * is claimed under the first encounter's own exercise id,
 * the id its openEncounter will use, so the song sounds
 * once and the chant follows the deal at once.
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
    function cover(on) {
      $('word-equation').hidden = on;
      $('pic-zone').hidden = on;
    }
    var arrival = window.ReadingChant.createArrival({
      button: $('chant-replay'),
      note: $('wq-muted-note'),
      muted: function () { return deps.soundToggle.effectiveMuted(); },
      seatApplies: deps.seatApplies,
      hold: session.holdStart ? 'song' : null,
      playOpening: function () {
        return deps.party.playOpening('wq-1-' +
          (session.firstPick ? session.firstPick.id : 'cat'));
      },
      isPlaying: function () { return deps.party.openingPlaying(); },
      fadeMusic: function () { deps.party.fadeMusic(); },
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
     * phase state (the muted rendering is the controls'). */
    if (deps.soundToggle) {
      deps.soundToggle.subscribe(function () { arrival.render(); });
    }
    function start() {
      cover(true);
      arrival.start();
    }
    return { start: start,
      renderSeats: function () { arrival.render(); },
      press: function () { return arrival.press(); } };
  }

  window.WordArrival = { create: create };
})();
