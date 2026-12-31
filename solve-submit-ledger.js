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
 *   hear(key) — the hear-once book of the same
 *     ledger: the first call for a key returns true
 *     (this tap may speak), every later call in the
 *     exercise returns false (the tap is silent).
 *     Count's pad spends it on the non-choice keys of
 *     a choice deal: a small key speaks its digit's
 *     name on its first tap only — it is listen-only,
 *     it composes nothing, and it was never a choice,
 *     so repetition buys no more sound. Choice keys
 *     never pass through this book while they are
 *     choices: their hearing is unlimited. SUBMITTING
 *     IS ONCE; HEARING IS NEVER REVOKED BY A SUBMIT
 *     (Matt's correction, 2026-12-30, aligning Count
 *     with his settled letter rule — letters stay
 *     hearable as many times as she wants): a spent
 *     choice key enters the hear-once book only when
 *     it takes up its new, non-choice role, so it
 *     keeps exactly one hearing as a small key — its
 *     choice-life taps never touched this book.
 *
 * A ledger is born with its encounter (forCur attaches
 * one to the encounter state itself) and dies with it:
 * the exclusion and the hear-once book are
 * per-exercise by construction, and the next exercise
 * starts with a clean ledger because it starts with a
 * clean encounter state. Nothing here persists, and
 * nothing here renders: each surface derives its
 * presentation from the ledger at its own render, the
 * way every board state in this app is derived.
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
    var heard = Object.create(null); // keys whose one hearing is spent
    return {
      /* A wrong submit spends its value: excluded from
       * every later submit in this exercise. */
      recordWrong: function (value) { wrong[String(value)] = true; },
      excluded: function (value) { return !!wrong[String(value)]; },
      /* The hear-once door: true exactly once per key
       * per exercise — the tap that may speak. */
      hear: function (key) {
        if (heard[String(key)]) return false;
        heard[String(key)] = true;
        return true;
      }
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
