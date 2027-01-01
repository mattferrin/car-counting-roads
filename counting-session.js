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
    /* The 47 link pins its own range the same way, so the
     * number ribbon's window (40–54) shows both tens as
     * landmarks around the answer. */
    var pinned47 = spec.scenario === 'ribbon-47';
    if (pinned47) span = { lower: 41, upper: 54 };
    var bank = bankFor(span);
    if (bank.length < 3) { span = DEFAULT_SPAN; bank = bankFor(span); }
    var opts = { wordIds: bank, startStage: 1 };
    var rotation = R.create(opts);
    var out = { bank: bank, span: span, rotation: rotation,
      skipChant: false };
    var progress = bandProgress(spec, settings, mode, bank, rotation, opts);
    seedPicks(spec, pinned, pinned47, bank, rotation, out, progress);
    return out;
  }

  /* The working band and the durable record, for one
   * session (the age-presets audit, 2026-12-31). The
   * preset's band for this operation steers the rotation:
   * the opening deal comes from the band's rungs instead of
   * the front of the span, and fresh draws stay inside the
   * band (reading-rotation.js's bandPlan, riding the
   * rotation's freshGate seam). The per-item record
   * (rotation-progress.js) restores the last session's
   * stages and graduations, so a new day resumes where the
   * last one ended. Only ordinary sessions restore or
   * record — the pinned and preview links are looks, not
   * days of play. A band is in force only while its rungs
   * hold at least a trio inside this span's bank; anything
   * less (or no band at all — the defaults, a Custom record)
   * and the session deals exactly as it did before bands. */
  var ORDINARY = ['fresh', 'arrival', 'arrival-question', 'decode'];
  function bandProgress(spec, settings, mode, bank, rotation, opts) {
    var band = null, plan = null;
    /* The pinned links override the span itself ("the link
     * IS the range"), so they override the band too: their
     * sessions deal from their own range, unsteered. */
    var pinnedLink = spec.scenario === 'tens' ||
      spec.scenario === 'decode-tens' || spec.scenario === 'ribbon-47';
    var bands = settings && settings.bands;
    var rung = !pinnedLink && bands && bands.counting && bands.counting[mode];
    if (typeof rung === 'string' && Bank.LADDER.rungs[rung]) {
      var candidate = R.bandPlan({ rotation: rotation,
        order: Bank.LADDER.order[mode], band: [rung],
        itemsOf: Bank.LADDER.itemsFor });
      var inBank = candidate.seedIds.filter(function (id) {
        return bank.indexOf(id) !== -1;
      });
      if (inBank.length >= 3) {
        band = [rung];
        /* The band's deal keeps this subject's own deal rule
         * (dealFor): zero rides last, never as an opener. */
        plan = { seedIds: dealFor(inBank), gate: candidate.gate };
        opts.freshGate = plan.gate;
      }
    }
    var progress = { plan: plan, restored: false };
    if (window.RotationProgress) {
      var begun = window.RotationProgress.begin(rotation, {
        subject: 'counting:' + mode,
        sig: window.RotationProgress.signature(bank, band),
        ordinary: ORDINARY.indexOf(spec.scenario) !== -1,
        pathname: window.location.pathname
      });
      progress.restored = begun.restored;
    }
    return progress;
  }

  /* The state links' seeding: each scenario deals its own
   * first exercise (the link IS the first exercise), and
   * the ribbon links land on the completion moment itself
   * (the word page's alpha link, counting's turn) — the
   * controller completes the seeded encounter through the
   * correct door at boot, the finished number already
   * showing with its ribbon behind it, so no question
   * chant precedes a completion that has already happened.
   * The opening deal is recorded ON THE ROTATION
   * (seedOpening, reading-rotation.js): the link's decision
   * is a rotation decision the deal door consumes, never a
   * side channel on this session object — a snapshot
   * restore retires it, so a plan return's first exercise
   * is the restored rotation's own pick. */
  function seedPicks(spec, pinned, pinned47, bank, rotation, out, progress) {
    if (pinned) {
      rotation.seed(['34', '21', '12']);
      rotation.seedOpening('34');
    } else if (pinned47) {
      rotation.seed(['47', '44', '51']);
      rotation.seedOpening('47');
    } else if (progress.restored) {
      /* A restored day: the rotation deals its own first
       * exercise from Monday's working set — no opening is
       * seeded over it (the word page's rotation scenario,
       * the same rule). The decode link's own flag still
       * applies: its first exercise is dealt, not chanted,
       * exactly as on a fresh day. */
      if (spec.scenario === 'decode') out.skipChant = true;
    } else {
      var deal = progress.plan ? progress.plan.seedIds : dealFor(bank);
      /* The zero links and the decoding ribbon link deal
       * their number first, ahead of the opening deal's own
       * order (which deals zero last). */
      var firstId = deal[0];
      if (['zero', 'decode-zero', 'ribbon-zero', 'preview-zero']
          .indexOf(spec.scenario) !== -1) firstId = '0';
      if (spec.scenario === 'decode-ribbon') firstId = '7';
      if (firstId !== deal[0]) {
        deal = [firstId].concat(deal.filter(function (id) {
          return id !== firstId;
        }));
      }
      rotation.seed(deal);
      rotation.seedOpening(firstId);
      if (spec.scenario === 'decode') out.skipChant = true;
    }
    if (spec.scenario === 'ribbon-zero' || pinned47 ||
        spec.scenario === 'decode-ribbon') {
      out.startCompleted = true;
      out.skipChant = true;
    }
    /* The preview links land with a preview standing and
     * nothing committed (the seed deals it through the tap
     * door); the question chant does not precede a state
     * the link exists to show. */
    if (['preview', 'preview-zero', 'decode-preview']
        .indexOf(spec.scenario) !== -1) {
      out.startPreview = true;
      out.skipChant = true;
    }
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
  /* 'zero' / 'decode-zero' are the zero-serving links: the
   * session's first exercise is the empty quantity, in the
   * operation the name declares. 'ribbon-zero',
   * 'ribbon-47' and 'decode-ribbon' are the number
   * ribbon's links: they land on a completion (see
   * startCompleted in create above). 'preview',
   * 'preview-zero' and 'decode-preview' are the
   * separate-submit model's links: they land with a
   * preview standing and the check lit (see startPreview
   * in seedPicks above). */
  var SCENARIOS = ['fresh', 'decode', 'tens', 'decode-tens',
    'arrival', 'arrival-question', 'zero', 'decode-zero',
    'ribbon-zero', 'ribbon-47', 'decode-ribbon',
    'preview', 'preview-zero', 'decode-preview'];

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
