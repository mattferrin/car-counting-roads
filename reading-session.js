/* Word Solve — session setup for the Word Solve page:
 * the Parental Settings spans, the word bank they shape, the
 * rotation, and the state-link scenario seeding for BOTH
 * operations (encoding and decoding share one session model —
 * the link is the flag's initializer, setting up a clean
 * default state before play). The controller consumes the
 * returned session; play itself lives in word-quest.js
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
      rotation.seedOpening('cat');
    },
    'decode-naked': function (rotation, out) {
      rotation.restore({
        active: [entryState('cat', 5, 0, 9, 6), entryState('dog', 1, 0, 0, 0),
          entryState('sun', 1, 0, 0, 0)],
        counters: { cat: 0, dog: 2, sun: 1 }, retired: ['cat'], parked: [],
        lastPlayed: 'cat', debutId: null, log: ['seed decode-naked scenario'] });
      rotation.seedOpening('cat');
    },
    'stage4': function (rotation, out) {
      rotation.restore({
        active: [entryState('cat', 1, 0, 0, 0), entryState('dog', 1, 0, 0, 0),
          entryState('pig', 4, 1, 5, 3)],
        counters: { cat: 2, dog: 1, pig: 0 }, retired: [], parked: [],
        lastPlayed: 'pig', debutId: null, log: ['seed stage4 scenario'] });
      rotation.seedOpening('pig');
    },
    'naked': function (rotation, out) {
      rotation.restore({
        active: [entryState('cat', 1, 0, 0, 0), entryState('dog', 1, 0, 0, 0),
          entryState('sun', 5, 0, 9, 6)],
        counters: { cat: 2, dog: 1, sun: 0 }, retired: ['sun'], parked: [],
        lastPlayed: 'sun', debutId: null, log: ['seed naked scenario'] });
      rotation.seedOpening('sun');
    },
    'digraph': function (rotation, out) {
      rotation.restore({
        active: [entryState('cat', 1, 0, 0, 0), entryState('dog', 1, 0, 0, 0),
          entryState('fish', 2, 0, 2, 1)],
        counters: { cat: 2, dog: 1, fish: 0 }, retired: [], parked: [],
        lastPlayed: 'fish', debutId: null, log: ['seed digraph scenario'] });
      rotation.seedOpening('fish');
      out.skipChant = true;
    },
    /* The edge-case experiment's wins (2026-12-29), one seed
     * per newly-won sound so the upgraded chant is one tap
     * away: CAKE at stage 3 (its ay middle now repeats),
     * SUN at stage 3 (its uh middle), HAMMER at stage 2
     * (its er final). The chant is NOT skipped — hearing it
     * is the point of the link. */
    'cake-middle': function (rotation, out) {
      rotation.restore({
        active: [entryState('cake', 3, 2, 6, 4), entryState('cat', 1, 0, 0, 0),
          entryState('dog', 1, 0, 0, 0)],
        counters: { cake: 0, cat: 2, dog: 1 }, retired: [], parked: [],
        lastPlayed: 'dog', debutId: null, log: ['seed cake-middle scenario'] });
      rotation.seedOpening('cake');
    },
    'sun-middle': function (rotation, out) {
      rotation.restore({
        active: [entryState('sun', 3, 2, 6, 4), entryState('cat', 1, 0, 0, 0),
          entryState('dog', 1, 0, 0, 0)],
        counters: { sun: 0, cat: 2, dog: 1 }, retired: [], parked: [],
        lastPlayed: 'dog', debutId: null, log: ['seed sun-middle scenario'] });
      rotation.seedOpening('sun');
    },
    /* The uniform key-tap feedback's silent-sound case
     * (2026-12-29): PIG at stage 3 — its middle I's sound
     * (ih) is the letter gate's silent one, so PIG's chant
     * is whole / whole and the correct tap's spoken NAME is
     * the only letter speech the encounter makes. The chant
     * is NOT skipped — the silence is the point of the link. */
    'pig-middle': function (rotation, out) {
      rotation.restore({
        active: [entryState('pig', 3, 2, 6, 4), entryState('cat', 1, 0, 0, 0),
          entryState('dog', 1, 0, 0, 0)],
        counters: { pig: 0, cat: 2, dog: 1 }, retired: [], parked: [],
        lastPlayed: 'dog', debutId: null, log: ['seed pig-middle scenario'] });
      rotation.seedOpening('pig');
    },
    'hammer-final': function (rotation, out) {
      rotation.restore({
        active: [entryState('hammer', 2, 1, 3, 2), entryState('cat', 1, 0, 0, 0),
          entryState('dog', 1, 0, 0, 0)],
        counters: { hammer: 0, cat: 2, dog: 1 }, retired: [], parked: [],
        lastPlayed: 'dog', debutId: null, log: ['seed hammer-final scenario'] });
      rotation.seedOpening('hammer');
    },
    /* SUN decoding at stage 1 — the word banner's lit first
     * letter (Matt's 2026-12-29 baseline report was this exact
     * screen). One tap away for the eye. */
    'decode-sun': function (rotation, out) {
      rotation.restore({
        active: [entryState('sun', 1, 0, 0, 0), entryState('cat', 1, 0, 0, 0),
          entryState('dog', 1, 0, 0, 0)],
        counters: { sun: 0, cat: 2, dog: 1 }, retired: [], parked: [],
        lastPlayed: 'dog', debutId: null, log: ['seed decode-sun scenario'] });
      rotation.seedOpening('sun');
    },
    /* ROBOT at stage 1 — the arrival screenshot's own word
     * (Matt, 2026-12-30): R is deep in the alphabet, so its
     * completion is where the alphabet line's neighbours
     * (Q before, S after) are hardest to keep clear of the
     * answered box and the card's edges. One tap away for
     * the eye: Start, the chant, then R's completion. */
    'robot': function (rotation, out) {
      rotation.restore({
        active: [entryState('robot', 1, 0, 0, 0), entryState('melon', 1, 0, 0, 0),
          entryState('lemon', 1, 0, 0, 0)],
        counters: { robot: 0, melon: 2, lemon: 1 }, retired: [], parked: [],
        lastPlayed: 'lemon', debutId: null, log: ['seed robot scenario'] });
      rotation.seedOpening('robot');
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

  function seedOrdinary(spec, bank, rotation, out, progress) {
    if (progress && progress.restored) {
      /* A restored day: the rotation deals its own first
       * exercise from the last session's working set — no
       * opening is seeded over it (the rotation scenario's
       * rule, now the ordinary day's). */
    } else if (progress && progress.plan) {
      rotation.seed(progress.plan.seedIds);
      rotation.seedOpening(progress.plan.seedIds[0]);
    } else {
      rotation.seed(bank);
      rotation.seedOpening(bank[0]);
    }
    if (spec.scenario === 'shift') { out.skipChant = true; out.startShift = true; }
    if (spec.scenario === 'caps') { out.skipChant = true; out.startCaps = true; }
    if (spec.scenario === 'rival' || spec.scenario === 'sounds4' ||
      spec.scenario === 'sounds5') { out.skipChant = true; }
    if (spec.scenario === 'decode-rival') { out.skipTrace = true; }
    /* The alphabet line is part of the game now (it fades in
     * over the completed word); its state link exists so the
     * placement can be judged, so it seeds like the rival
     * link — CAT first, chant skipped — and then completes
     * on arrival (startCompleted): the link lands on the
     * completion moment itself, the finished word revealed
     * with the line already across it. */
    if (spec.scenario === 'alpha') { out.skipChant = true; out.startCompleted = true; }
    /* The arrival link parks the session in its Start state
     * (the hold in reading-chant.js's arrival): the song leg
     * settles and Start stays up for inspection, exactly the
     * state an ordinary arrival shows while its song plays. */
    if (spec.scenario === 'arrival') { out.holdStart = true; }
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
    /* Pinned = seeded (the seed fixes the word, so the span
     * must not filter the bank first) plus the two span-shaped
     * links, whose bank IS their range. Derived from SEEDS, so
     * a new seeded scenario is pinned by construction — this
     * classification was once restated by hand as a third list
     * naming the same fact, and a seed added without updating
     * it would have been silently span-filtered. */
    var pinnedScenario = Object.keys(SEEDS).indexOf(spec.scenario) >= 0 ||
      spec.scenario === 'sounds4' || spec.scenario === 'sounds5';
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
    var opts = { wordIds: bank, startStage: 1 };
    var rotation = R.create(opts);
    var out = { bank: bank, rotation: rotation,
      skipChant: false, skipTrace: false, startShift: false, startCaps: false,
      startCompleted: false };
    var seed = SEEDS[spec.scenario];
    if (seed) seed(rotation, out);
    else seedOrdinary(spec, bank, rotation, out,
      bandProgress(spec, mode, wqSettings, bank, rotation, opts));
    return out;
  }

  /* The working band and the durable record, for one
   * ordinary session (the age-presets audit, 2026-12-31) —
   * counting-session.js's bandProgress, the same shape: the
   * preset's band for this operation steers the rotation
   * (the opening trio is dealt from the band's entry rung;
   * fresh draws stay inside the band, widening only past a
   * fully graduated top rung), and the per-item record
   * (rotation-progress.js) restores the last session's
   * stages and graduations. Ordinary here means a day of
   * play — fresh, arrival, decode. The word-pinned and
   * inspection links (rival, alpha, shift, caps, …) are
   * looks at named states: they seed exactly as they did
   * before bands and neither restore nor record. A band is
   * in force only while its rungs hold at least a trio
   * inside this span's bank. */
  var ORDINARY = ['fresh', 'arrival', 'decode'];
  function bandProgress(spec, mode, settings, bank, rotation, opts) {
    var ordinary = ORDINARY.indexOf(spec.scenario) !== -1;
    var band = null, plan = null;
    var bands = settings && settings.bands;
    var rungs = ordinary && bands && bands.words && bands.words[mode];
    if (Array.isArray(rungs) && rungs.length) {
      var candidate = R.bandPlan({ rotation: rotation,
        order: W.LADDER.order, band: rungs, itemsOf: W.LADDER.itemsFor });
      var inBank = candidate.seedIds.filter(function (id) {
        return bank.indexOf(id) !== -1;
      });
      if (inBank.length >= 3) {
        band = rungs.slice();
        plan = { seedIds: inBank, gate: candidate.gate };
        opts.freshGate = plan.gate;
      }
    }
    var progress = { plan: plan, restored: false };
    if (window.RotationProgress) {
      var begun = window.RotationProgress.begin(rotation, {
        subject: 'words:' + mode,
        sig: window.RotationProgress.signature(bank, band),
        ordinary: ordinary,
        pathname: window.location.pathname
      });
      progress.restored = begun.restored;
    }
    return progress;
  }


/* ---------- state-link parsing (fragment, /test/ only) ----------
 * The link is the flag's initializer: v + kind + one scenario,
 * each exactly once, nothing else. Any defect — a missing key,
 * a duplicate, an unknown scenario, a non-/test/ path — is not
 * a state link at all, and the page treats the arrival as an
 * ordinary (unplayable, flag-off) one. */
var SCENARIOS = ['fresh', 'stage4', 'naked', 'shift', 'caps', 'rotation',
  'rival', 'placement', 'sounds4', 'sounds5', 'digraph',
  'cake-middle', 'sun-middle', 'hammer-final', 'pig-middle',
  'decode', 'decode-rival', 'decode-stage4', 'decode-naked', 'alpha',
  'decode-sun', 'arrival', 'robot'];

function validPair(key, value) {
  if (key === 'v') return value === '1';
  if (key === 'kind') return value === 'reading';
  if (key === 'scenario') return SCENARIOS.indexOf(value) >= 0;
  return false;
}

function parseScenario(hash, pathname) {
  if (!/^\/test\//.test(pathname || '')) return null;
  if (!hash || hash === '#') return { scenario: 'fresh' };
  var params = new URLSearchParams(hash.slice(1));
  var seen = {};
  var scenario = null;
  for (var entry of params.entries()) {
    if (seen[entry[0]] || !validPair(entry[0], entry[1])) return null;
    seen[entry[0]] = true;
    if (entry[0] === 'scenario') scenario = entry[1];
  }
  return (seen.v && seen.kind && scenario) ? { scenario: scenario } : null;
}

/* The encounter state, ONE construction for every
 * operation: the fields every encounter carries, built in
 * exactly one place, with each operation's own fields
 * declared as extras at its call site. (The four encounters
 * once built this object by hand — encoding's, decoding's,
 * the naked word's and the naked scaffold takeover's — and
 * the copies had already drifted: the takeover's state
 * omitted locked / complete / choicesShown / liveFor /
 * liveSet entirely and survived only because every reader
 * treats a missing field as false. One factory makes the
 * shape a contract instead of a habit.) */
function encounterState(id, stage, word, extras) {
  var cur = { id: id, stage: stage, word: word, pos: 0,
    clean: true, wrong: {}, locked: {}, complete: false,
    choicesShown: false, liveFor: null, liveSet: null,
    /* The standing preview (the separate-submit model,
     * 2026-12-30): the letter or picture a tap has stood in
     * the answer place to be heard — encoding's {letter,
     * upper}, decoding's {id} — or null. A preview is not an
     * answer: only the ✓ submit consumes it. */
    preview: null };
  if (extras) {
    Object.keys(extras).forEach(function (k) { cur[k] = extras[k]; });
  }
  return cur;
}

/* The completion bookkeeping, ONE door for every operation:
 * an encounter's finish is recorded in the rotation and
 * counted in the session stats in exactly one place, so the
 * three completions (encoding, decoding, the naked word)
 * can never drift apart in what a finish means. (They once
 * each carried a verbatim copy of these lines, and fixes
 * landed in one copy at a time — the completion sequence
 * and its re-entry guard had to be chased across both
 * operations in 2026-12-29's praise work.) The recorder
 * returns the rotation's events for the party. */
function createRecorder(rotation, stats) {
  return function recordCompletion(id, outcome) {
    /* The scored signal is the first SUBMIT (2026-12-30):
     * taps only hear, so a completion is clean when no wrong
     * submit preceded it. The rotation engine's field keeps
     * its name — Count Solve rides the same engine and its
     * answers still are taps — so the translation lives at
     * this door, the word game's own boundary with it. */
    var events = rotation.record(id, {
      firstTap: outcome.firstSubmit, naked: outcome.naked });
    stats.encounters++;
    if (outcome.firstSubmit) stats.firstSubmits++;
    if (outcome.naked) stats.nakedReads++;
    return events;
  };
}

function stateText(ctx) {
  function statText() {
    return 'Mode: ' + ctx.mode +
      ' · Scenario: ' + ctx.scenario +
      ' · Encounters completed: ' + ctx.stats.encounters +
      ' · First-submit completions: ' + ctx.stats.firstSubmits +
      ' · Naked reads: ' + ctx.stats.nakedReads;
  }
  function rotationText() {
    var rotation = ctx.rotation;
    var lines = rotation.active.map(function (w) {
      return w.id + ' · stage ' + w.stage + ' · streak ' + w.streak +
        ' · encounters ' + w.encounters + ' · first-submits ' + w.firstTaps +
        ' · counter ' + rotation.counters[w.id];
    });
    lines.push('retired: ' + (rotation.retired.join(', ') || '—'));
    lines.push('resting: ' + (rotation.resting.map(function (w) {
      return w.id; }).join(', ') || '—'));
    lines.push('parked: ' + (rotation.parked.join(', ') || '—'));
    lines.push('last played: ' + (rotation.lastPlayed || '—'));
    return lines.join('\n');
  }
  function logText() { return ctx.rotation.log.slice(-14).join('\n'); }
  return { statText: statText, rotationText: rotationText, logText: logText };
}

  window.ReadingSession = { create: create, parseScenario: parseScenario,
    stateText: stateText, createRecorder: createRecorder,
    encounterState: encounterState, SCENARIOS: SCENARIOS,
    SEED_KEYS: Object.keys(SEEDS) };
})();
