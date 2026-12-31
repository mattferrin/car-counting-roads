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
      locked: deps.locked,
      hold: session.holdStart ? 'song' : null,
      playOpening: function () {
        /* The claim names the rotation's recorded opening
         * — the deal next() is bound to make, read from the
         * same source that deals it, so claim and deal
         * agree by construction. With no recorded opening
         * (a restored rotation's plan return) there is no
         * pre-claim at all: the gate settles at once, the
         * deal happens, and the encounter's own opening
         * attempt (chant.openEncounter) claims the song
         * under the DEALT exercise's id. A specimen is
         * never named — the old session firstPick named
         * one, and it survived restore. */
        var openingId = session.rotation.openingId;
        if (!openingId) return null;
        /* A fresh entry's attempt (see playOpeningFresh
         * in word-quest-celebration.js): a claim a
         * previous document in this tab took must not
         * refuse this arrival's song. */
        return deps.party.playOpeningFresh
          ? deps.party.playOpeningFresh('wq-1-' + openingId)
          : deps.party.playOpening('wq-1-' + openingId);
      },
      judgeSound: deps.judgeSound,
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
     * phase state (the muted rendering is the controls').
     * A FAILED verdict landing mid-song takes the
     * arrival's failed exit: the encounter deals at once,
     * silently — no Start stands over a song that isn't
     * there. */
    if (deps.soundToggle) {
      deps.soundToggle.subscribe(function () {
        arrival.render();
        if (deps.soundToggle.soundFailed &&
            deps.soundToggle.soundFailed() &&
            arrival.state() === 'song') arrival.fail();
      });
    }
    function start() {
      /* The arrival is the Stage's first commit on this
       * page (solve-stage.js): the spec carries the
       * recorded opening the deal will make, and the
       * commit releases the page's gate — the deal itself
       * follows when the song leg settles, as that same
       * spec's second transition. */
      if (deps.beginArrival) {
        deps.beginArrival(session.rotation.openingId);
      }
      cover(true);
      arrival.start();
    }
    return { start: start,
      renderSeats: function () { arrival.render(); },
      setSuspended: function (on) { arrival.setSuspended(on); },
      press: function () { return arrival.press(); } };
  }

  window.WordArrival = { create: create };
})();
