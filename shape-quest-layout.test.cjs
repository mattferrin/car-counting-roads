'use strict';
/* Shape Solve — the choice rows SPREAD (Matt, 2027-01-01, on
 * the find-name pentagon page: "the flip is great", and
 * "Where there's room for it I think we'd want to spread
 * them more across the screen horizontally"). Split from
 * shape-quest.test.cjs at its size cap, on the hearing
 * suite's precedent.
 *
 * The rule pinned here is the sheet's one mechanism, both
 * directions: .sq-choices (find-shape cards) and .sq-chips
 * (find-name name chips) are wrapping flex rows that spread
 * with justify-content: space-evenly — all slack handed to
 * the row, edges included — while their items keep their
 * natural size (no flex growth: no chip stretched into a
 * slab). The room rule is intrinsic, not a breakpoint: the
 * row wraps when the items' natural widths plus the 12px
 * floor gap cannot fit (the long names on a narrow screen),
 * and each wrapped line spreads the same way.
 *
 * The ✓ is NOT pinned to any row geometry here, by design:
 * its seat is measured from the previewed item's real rect
 * (shape-stage.js's createSubmitSeat) and those pins live
 * in shape-quest.test.cjs's colocation drives, unchanged.
 * What this suite pins about the submit row is only that
 * its centred REST seat survives — the travel starts from
 * the same seat it always did. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

const css = fs.readFileSync(path.join(__dirname, 'shape-quest.css'), 'utf8');

/* The declaration block of one exact selector (the sheet's
 * own rule, never a [hidden] or state variant of it). */
function block(selector) {
  const m = new RegExp(selector.replace(/\./g, '\\.') + '\\s*\\{([^}]*)\\}').exec(css);
  return m ? m[1] : '';
}

for (const row of ['.sq-choices', '.sq-chips']) {
  const b = block(row);
  ok(b.includes('display: flex'), row + ': the row is a flex row');
  ok(b.includes('justify-content: space-evenly'),
    row + ': the row spreads its slack across the full width (space-evenly)');
  ok(!b.includes('justify-content: center'),
    row + ': the centred cluster is gone — the row no longer gathers at the centre');
  ok(b.includes('flex-wrap: wrap'),
    row + ': the row still wraps — the intrinsic room rule when natural widths cannot fit');
  ok(b.includes('gap: 12px'),
    row + ': the 12px floor gap stands — spreading never crowds the items together');
}

for (const item of ['.sq-choice', '.sq-chip']) {
  const b = block(item);
  ok(b.length > 0, item + ': the item rule stands');
  ok(!/(^|[;\s])flex\s*:/.test(b) && !b.includes('flex-grow'),
    item + ': no flex growth — the item keeps its natural size, never a stretched slab');
}

/* The ✓'s rest seat is untouched: the submit row still
 * centres the button, and the button still travels by
 * transform alone (its seat is measured, shape-stage.js). */
{
  const row = block('.sq-submit-row');
  ok(row.includes('justify-content: center'),
    '.sq-submit-row: the ✓ rest seat stays centred — travel is measured from it');
  const btn = block('.sq-submit');
  ok(btn.includes('transition: transform'),
    '.sq-submit: the ✓ still travels by transform alone — no layout shift');
}

console.log(`shape-quest-layout.test.cjs: ${checks} checks passed`);
