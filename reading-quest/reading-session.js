/* Word Solve — session setup for the reading-quest page:
 * the Parental Settings spans, the word bank they shape, the
 * rotation, and the state-link scenario seeding for BOTH
 * operations (encoding and decoding share one session model —
 * the link is the flag's initializer, setting up a clean
 * default state before play). The controller consumes the
 * returned session; play itself lives in reading-quest.js
 * (encoding) and reading-decode.js (decoding). */
(function () {
  'use strict';
  var W = window.ReadingWords;
  var R = window.ReadingRotation;

  function entryState(id, stage, streak, encounters, firstTaps) {
    return { id: id, stage: stage, streak: streak, encounters: encounters,
      firstTaps: firstTaps, read: false };
  }

  /* One seed per pinned scenario: a restore payload plus the
   * session flags that scenario carries. The ordinary link
   * (fresh, and the flag-only scenarios) seeds from the bank —
   * see seedOrdinary. */
  var SEEDS = {
    'decode-stage4': function (rotation, out) {
      rotation.restore({
        active: [entryState('cat', 4, 1, 5, 3), entryState('dog', 1, 0, 0, 0),
          entryState('pig', 1, 0, 0, 0)],
        counters: { cat: 0, dog: 2, pig: 1 }, retired: [], parked: [],
        lastPlayed: 'cat', debutId: null, log: ['seed decode-stage4 scenario'] });
      out.firstPick = { id: 'cat', via: 'forced' };
    },
    'decode-naked': function (rotation, out) {
      rotation.restore({
        active: [entryState('cat', 5, 0, 9, 6), entryState('dog', 1, 0, 0, 0),
          entryState('sun', 1, 0, 0, 0)],
        counters: { cat: 0, dog: 2, sun: 1 }, retired: ['cat'], parked: [],
        lastPlayed: 'cat', debutId: null, log: ['seed decode-naked scenario'] });
      out.firstPick = { id: 'cat', via: 'forced' };
    },
    'stage4': function (rotation, out) {
      rotation.restore({
        active: [entryState('cat', 1, 0, 0, 0), entryState('dog', 1, 0, 0, 0),
          entryState('pig', 4, 1, 5, 3)],
        counters: { cat: 2, dog: 1, pig: 0 }, retired: [], parked: [],
        lastPlayed: 'pig', debutId: null, log: ['seed stage4 scenario'] });
      out.firstPick = { id: 'pig', via: 'forced' };
    },
    'naked': function (rotation, out) {
      rotation.restore({
        active: [entryState('cat', 1, 0, 0, 0), entryState('dog', 1, 0, 0, 0),
          entryState('sun', 5, 0, 9, 6)],
        counters: { cat: 2, dog: 1, sun: 0 }, retired: ['sun'], parked: [],
        lastPlayed: 'sun', debutId: null, log: ['seed naked scenario'] });
      out.firstPick = { id: 'sun', via: 'forced' };
    },
    'digraph': function (rotation, out) {
      rotation.restore({
        active: [entryState('cat', 1, 0, 0, 0), entryState('dog', 1, 0, 0, 0),
          entryState('fish', 2, 0, 2, 1)],
        counters: { cat: 2, dog: 1, fish: 0 }, retired: [], parked: [],
        lastPlayed: 'fish', debutId: null, log: ['seed digraph scenario'] });
      out.firstPick = { id: 'fish', via: 'forced' };
      out.skipChant = true;
    },
    'rotation': function (rotation, out) {
      rotation.restore({
        active: [entryState('cat', 2, 1, 4, 2), entryState('dog', 1, 0, 3, 1),
          entryState('sun', 3, 2, 6, 4)],
        counters: { cat: 3, dog: 1, sun: 2 }, retired: [], parked: [],
        lastPlayed: 'dog', debutId: null,
        log: ['seed rotation scenario — cat is at counter 3, rescue due'] });
      // First pick comes from rotation.next(): the rescue.
    }
  };

  function seedOrdinary(spec, bank, rotation, out) {
    rotation.seed(bank);
    out.firstPick = { id: bank[0], via: 'forced' };
    if (spec.scenario === 'shift') { out.skipChant = true; out.startShift = true; }
    if (spec.scenario === 'caps') { out.skipChant = true; out.startCaps = true; }
    if (spec.scenario === 'rival' || spec.scenario === 'sounds4' ||
      spec.scenario === 'sounds5') { out.skipChant = true; }
    if (spec.scenario === 'decode-rival') { out.skipTrace = true; }
  }

  function create(spec, mode) {
    var IDS = W.WORDS.map(function (w) { return w.id; });
    /* Parental Settings' Words block (word-quest-settings.js)
     * writes session settings; this page is their other reader.
     * Its one control — the sound-count range — shapes only the
     * ordinary rotation: words inside the span take turns (pinned
     * scenarios ignore it). Everything else is automatic; no
     * record means the defaults. If a span ever left fewer than
     * three words standing, the full bank would stand in — with
     * the grown bank every legal span leaves at least seven, so
     * the guard is a safety net, not a path play can reach. */
    var wqSettings = (window.WordQuestSettings && window.WordQuestSettings.read)
      ? window.WordQuestSettings.read() : null;
    var pinnedScenario = ['stage4', 'naked', 'rotation', 'digraph',
      'sounds4', 'sounds5', 'decode-stage4', 'decode-naked']
      .indexOf(spec.scenario) >= 0;
    var bank = IDS;
    if (!pinnedScenario && wqSettings) {
      /* Each operation reads its OWN span from the settings record:
       * encoding the top-level span, decoding its `decoding` span. */
      var span = mode === 'decoding' ? wqSettings.decoding : wqSettings;
      var inSpan = IDS.filter(function (id) {
        var s = W.wordById(id).sounds;
        return s >= span.minSounds && s <= span.maxSounds;
      });
      if (inSpan.length >= 3) bank = inSpan;
    }
    if (spec.scenario === 'sounds4' || spec.scenario === 'sounds5') {
      var want = spec.scenario === 'sounds4' ? 4 : 5; // the link IS the range
      bank = IDS.filter(function (id) { return W.wordById(id).sounds === want; });
    }
    var rotation = R.create({ wordIds: bank, startStage: 1 });
    var out = { bank: bank, rotation: rotation, firstPick: null,
      skipChant: false, skipTrace: false, startShift: false, startCaps: false };
    var seed = SEEDS[spec.scenario];
    if (seed) seed(rotation, out); else seedOrdinary(spec, bank, rotation, out);
    return out;
  }

  window.ReadingSession = { create: create };
})();
