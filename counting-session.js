/* Count Solve — session setup for the Count Solve page: the
 * Parental Settings spans, the number bank they shape, the
 * rotation, and the state-link scenario seeding for BOTH
 * operations (encoding and decoding share one session model,
 * the way reading-session.js sets up Word Solve's). The
 * rotation is the shared ReadingRotation engine — three
 * active numbers, counters, rescue, streaks, retirement —
 * because a subject declares its data and rides the shared
 * machinery; what is counting's own is what a stage MEANS:
 *
 *   stage 1  cars in counting order (tens in their rows),
 *            the chant counts them aloud, each car lights
 *            as it is counted;
 *   stage 2  counting order, the chant counts aloud;
 *   stage 3  cars scattered, the chant counts aloud;
 *   stage 4  scattered, no chant until Hear again — she
 *            counts them herself;
 *   stage 5  a mastered number back for a quick check,
 *            in the stage-4 shape.
 * Decoding reads the same stages from the other side: its
 * choice groups sit in counting order at stages 1–2 and
 * scattered at 3–4, and the numeral is spoken aloud at
 * stages 1–2 only — after that she reads it herself. The
 * reward chant always plays in full, in both operations.
 */
(function () {
  'use strict';
  var R = window.ReadingRotation;
  var Bank = window.CountingBank;

  var DEFAULT_SPAN = { lower: 0, upper: 10 };

  function bankFor(span) {
    var ids = [];
    for (var v = span.lower; v <= span.upper; v++) ids.push(String(v));
    return ids;
  }

  /* The opening deal: ascending, with zero dealt last when
   * the span holds anything else — the first thing a counter
   * meets is a quantity she can see, not an empty road. */
  function dealFor(bank) {
    var ids = bank.slice();
    if (ids.length > 1 && ids[0] === '0') ids.push(ids.shift());
    return ids;
  }

  function create(spec, mode) {
    /* Parental Settings' Numbers block (word-quest-settings.js)
     * writes session settings; this page is their other reader.
     * Each operation reads its OWN counting span; no record (or
     * a record from before counting existed) means the default
     * span, 0–10 — the four-year-old's range. A span that left
     * fewer than three numbers standing falls back the same
     * way: the guard is a safety net, not a path play reaches. */
    var settings = (window.WordQuestSettings && window.WordQuestSettings.read)
      ? window.WordQuestSettings.read() : null;
    var span = DEFAULT_SPAN;
    if (settings && settings.counting && settings.counting[mode]) {
      span = settings.counting[mode];
    }
    var pinned = spec.scenario === 'tens' || spec.scenario === 'decode-tens';
    if (pinned) span = { lower: 11, upper: 40 }; // the link IS the range
    var bank = bankFor(span);
    if (bank.length < 3) { span = DEFAULT_SPAN; bank = bankFor(span); }
    var rotation = R.create({ wordIds: bank, startStage: 1 });
    var out = { bank: bank, span: span, rotation: rotation,
      firstPick: null, skipChant: false };
    if (pinned) {
      rotation.seed(['34', '21', '12']);
      out.firstPick = { id: '34', via: 'forced' };
    } else {
      var deal = dealFor(bank);
      rotation.seed(deal);
      out.firstPick = { id: deal[0], via: 'forced' };
      if (spec.scenario === 'decode') out.skipChant = true;
    }
    return out;
  }

  /* ---------- state-link parsing (fragment, /test/ only) ----------
   * The link is the session's initializer: v + kind + one
   * scenario, each exactly once, nothing else. Any defect is
   * not a state link at all, and the page treats the arrival
   * as an ordinary one — reading-session's rule, copied
   * because the two parsers guard two pages. */
  /* 'arrival' / 'arrival-question' are the arrival state
   * links (dev-config's Test links): ordinary encoding
   * sessions whose arrival the controller parks in the
   * Start state / loops in the question state, so those
   * states can be dropped into directly (count-arrival.js).
   * They seed nothing else — the session is the fresh one. */
  var SCENARIOS = ['fresh', 'decode', 'tens', 'decode-tens',
    'arrival', 'arrival-question'];

  function validPair(key, value) {
    if (key === 'v') return value === '1';
    if (key === 'kind') return value === 'counting';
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

  window.CountingSession = { create: create, parseScenario: parseScenario,
    SCENARIOS: SCENARIOS, DEFAULT_SPAN: DEFAULT_SPAN };
})();
