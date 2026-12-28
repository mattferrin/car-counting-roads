'use strict';
/* Move-invitation guard (Matt, 2026-12-27): the lock AFTER the
 * dedup, in the android-glyph-guard pattern — never a substitute
 * for it. The move-invitation unification removed every copy of
 * the invitation/reassurance/next-move wording except one: the
 * shared solve-route source (quest-solve-routes.js) owns the
 * reassurance text (REASSURANCE_TEXT), its show/hide verdict
 * (updateSolveRoutes) and the next-move chip text
 * (nextMoveAnnouncement, consumed by cancellation's
 * renderNextMove delegate). Before the unification the wording
 * lived in 7 places: the two pages' route-text spans, the two
 * pages' chip/route markup, renderNextMove's five literals in
 * cancellation-quest.js (including the retired instruction
 * "Tap to move" on its inverse-pair branch) and the
 * updateSolveRoutes paint.
 *
 * This suite fails if:
 *   - the retired instruction "Tap to move" appears in any
 *     shipped root .js/.html code (comments stripped — history
 *     may discuss it, code may not contain it);
 *   - any move-invitation literal below appears in shipped
 *     code outside quest-solve-routes.js, or disappears from
 *     quest-solve-routes.js itself;
 *   - a second writer appears: nextMoveAnnouncement defined
 *     anywhere else, or the nextChip slot touched by any file
 *     other than its cancellation-quest.js delegate/binding.
 *
 * Declared non-instances (found by the audit, left alone):
 *   - "Getting the voices ready…" is a cross-surface loading
 *     phrase (captions and the sound toggle carry their own
 *     copies) — a different concept from the move invitation,
 *     so it is not in the literal list below even though the
 *     chip's voices branch returns it from the shared writer.
 *   - inverse-quest.js's choices aria-label "Choose how much
 *     to cancel" names the inverse board's choice group; the
 *     chip's pair branch mirrors those words (sentence-start
 *     capital there, mid-sentence lower case here). The scan
 *     is case-sensitive and the aria-label is a control-group
 *     name, not a second chip writer.
 * Test suites are excluded from the scan (they pin the texts).
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
const SOURCE = 'quest-solve-routes.js';

function stripComments(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^\s*\/\/.*$/gm, '');
}

const files = fs.readdirSync(root)
  .filter(f => /\.(js|html)$/.test(f) && !/\.test\.cjs$/.test(f) && f !== path.basename(__filename));

let checks = 0;
function ok(cond, msg) { assert.ok(cond, msg); checks++; }

const code = {};
for (const f of files) code[f] = stripComments(fs.readFileSync(path.join(root, f), 'utf8'));

/* The retired instruction: nowhere in shipped code. */
for (const f of files) {
  ok(!code[f].includes('Tap to move'),
    f + ': retired instruction "Tap to move" must not appear in shipped code');
}

/* The owned literals: exactly one home, the shared source. */
const LITERALS = [
  'Any tap is good.',
  'All cancelled!',
  'choose how much to cancel',
  'Tap a glowing button',
  'tap the button!'
];
for (const lit of LITERALS) {
  ok(code[SOURCE].includes(lit),
    SOURCE + ': shared source must own the literal ' + JSON.stringify(lit));
  for (const f of files) {
    if (f === SOURCE) continue;
    ok(!code[f].includes(lit),
      f + ': move-invitation literal ' + JSON.stringify(lit) +
        ' must live only in ' + SOURCE);
  }
}

/* No second writer. */
for (const f of files) {
  if (f !== SOURCE) {
    ok(!/function\s+nextMoveAnnouncement/.test(code[f]),
      f + ': nextMoveAnnouncement must be defined only in ' + SOURCE);
    ok(!code[f].includes('REASSURANCE_TEXT'),
      f + ': REASSURANCE_TEXT must live only in ' + SOURCE);
  }
  if (f !== 'cancellation-quest.js') {
    ok(!code[f].includes('nextChip'),
      f + ': the nextChip slot is touched only by its cancellation-quest.js delegate');
  }
}

/* The shared writer's branches, unit-pinned. */
const { create } = require('./quest-solve-routes.js');
const routes = create({});
ok(routes.REASSURANCE_TEXT === 'Any tap is good.',
  'the shared source owns the exact reassurance text');
const announce = routes.nextMoveAnnouncement;
ok(announce({ voicesPending: true }).text === 'Getting the voices ready…',
  'voices branch names the loading status');
ok(announce({ solved: true, partyHtml: '<i></i>' }).html === 'All cancelled! <i></i>',
  'solved branch keeps the completion line with the caller-supplied icon');
ok(announce({ movesRemain: false, partyHtml: '' }).html === 'All cancelled! ',
  'no-moves branch is the completion line');
const pair = announce({ movesRemain: true, pair: true });
ok(pair.text === 'Next: choose how much to cancel!',
  'pair branch names the pair stage choice, not an instruction');
ok(!pair.text.includes('Tap to move'), 'pair branch carries no retired instruction');
ok(announce({ movesRemain: true, strategic: true }).text ===
  'Tap a glowing button — choose how much to cancel!',
  'strategic branch keeps the standing choice prompt');
ok(announce({ movesRemain: true, nextAmountLabel: 'one ten' }).html ===
  'Next: <span class="amt">one ten</span> from each side — tap the button!',
  'guided branch names the next amount and direction');

console.log('move-invitation guard: ' + checks + ' checks passed — ' +
  'one source for the move invitation, retired instruction absent');
