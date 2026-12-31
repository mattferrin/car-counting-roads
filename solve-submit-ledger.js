/* Solve — the WRONG-SUBMIT LEDGER: the one shared
 * declaration of the universal submit rule's memory
 * (Matt, 2026-12-30).
 *
 * THE RULE: only actual choices are submittable, and
 * each choice can be submitted ONCE. The restriction
 * lives on the submit, never on exploration — taps
 * hear and preview freely until the moment one is
 * submitted. What a surface needs to honour the rule
 * is a per-exercise memory of what has been spent,
 * and that memory is THIS ledger, declared once:
 *
 *   recordWrong(value) — a wrong submit spends its
 *     value for the rest of the exercise. From then
 *     on the value is EXCLUDED: it can never be
 *     submitted again in this exercise, in any deal
 *     shape — a choice key (it loses its enlarged,
 *     submittable presentation and shrinks to a small
 *     key), a composed staged entry (re-composing the
 *     same value does not arm the check), or a choice
 *     chip (it can never stand as the preview again).
 *
 * The ledger is EXCLUSION-ONLY. It once also kept a
 * hear-once book (hear(key): the first tap on a key
 * may speak, later taps in the exercise are silent),
 * but HEARING NEVER ENDS (Matt, 2026-12-30, later the
 * same day — a button that sounds once and then goes
 * quiet feels broken): every pad key, choice or
 * small, submittable or spent, speaks on every tap,
 * and decoding's spent chip speaks on every tap too,
 * so hearing is rationed nowhere. The pad stopped
 * consulting the book first (PR #353); decoding's
 * spent chip was its last consumer, and when the
 * principle extended there the book had no callers
 * left and was retired. Only submitting is rationed,
 * and the exclusion above is that whole rationing.
 *
 * A ledger is born with its encounter (forCur attaches
 * one to the encounter state itself) and dies with it:
 * the exclusion is per-exercise by construction, and
 * the next exercise starts with a clean ledger because
 * it starts with a clean encounter state. Nothing here
 * persists, and nothing here renders: each surface
 * derives its presentation from the ledger at its own
 * render, the way every board state in this app is
 * derived.
 *
 * Word Solve's encoding (reading-submit.js's
 * cur.locked) and Shape Solve (shape-quest.js's
 * cur.tried) carry the same rule in their own modules
 * today; this ledger is the shared mechanism Count
 * Solve's entry and decoding and Word Solve's
 * decoding consume, declared once for all three. */
(function (root) {
  'use strict';

  function create() {
    var wrong = Object.create(null); // values spent by a wrong submit
    return {
      /* A wrong submit spends its value: excluded from
       * every later submit in this exercise. */
      recordWrong: function (value) { wrong[String(value)] = true; },
      excluded: function (value) { return !!wrong[String(value)]; }
    };
  }

  /* The encounter's own ledger, created on first use:
   * one per encounter state, so a fresh exercise is a
   * fresh ledger with nothing carried over. */
  function forCur(cur) {
    if (!cur.ledger) cur.ledger = create();
    return cur.ledger;
  }

  root.SolveSubmitLedger = { create: create, forCur: forCur };
})(typeof window === 'undefined' ? globalThis : window);
