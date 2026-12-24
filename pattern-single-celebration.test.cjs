/* One pattern, one dance — and no reserved button room.
 * Run: NODE_PATH=<jsdom install>/node_modules node pattern-single-celebration.test.cjs
 * (No DOM needed; this suite is a source/cascade audit in the
 * spirit of banner-next-whites.test.cjs. The behavioural half —
 * the shelf structure never celebrates during discovery /
 * completion wins, exactly one pattern stage, accounting intact —
 * lives in pattern-victories.test.cjs.)
 *
 * Defects (Matt, 2026-12-24, build 874f41a, 73-60 win): a pattern
 * win showed TWO pattern animations — the shelf beat in
 * power-of-ten.js outlined the whole pattern in the shelf and
 * shook/danced it with notes and a hold, then the separate
 * celebration stage danced the same pattern again centre-stage.
 * And the banner reserved a button's worth of room under the
 * animation: two rules hid the banner's forward controls with
 * visibility:hidden (layout retained) for the whole presentation
 * — review-waiting in solve-clarity.css and the completion gate
 * in power-of-ten.css — even though the state that follows
 * replaces those buttons with a different one (#review-next) or
 * returns them only when the gate lifts. The space must appear
 * only with the state that actually uses it.
 *
 * This suite pins the stylesheet/source half of the fix:
 *  - the gated/waiting banner controls take NO layout room
 *    (display:none, never visibility:hidden);
 *  - the shelf structure-celebration state is gone from the
 *    shared presentation code and its stylesheet (the pattern's
 *    one dance is the celebration stage in quest-celebration).
 */
'use strict';
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

function read(name) {
  return fs.readFileSync(path.join(__dirname, name), 'utf8');
}
/* Every rule block whose selector contains `needle`, as
 * { selector, body } pairs (comments stripped first). */
function rulesFor(css, needle) {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const out = [];
  for (const chunk of clean.split('}')) {
    const open = chunk.indexOf('{');
    if (open < 0) continue;
    const selector = chunk.slice(0, open).trim();
    if (selector.includes(needle)) {
      out.push({ selector, body: chunk.slice(open + 1) });
    }
  }
  return out;
}

/* --- No reserved button room while review is waiting --- */
{
  const rules = rulesFor(read('solve-clarity.css'), 'quest-review-waiting');
  const buttons = rules.filter(r => r.selector.includes('#new-mystery'));
  assert(buttons.length >= 1,
    'review-waiting rule for the banner buttons exists');
  for (const rule of buttons) {
    assert(/display\s*:\s*none/.test(rule.body),
      'review-waiting banner buttons take no room (display:none): ' +
        rule.selector);
    assert(!/visibility\s*:\s*hidden/.test(rule.body),
      'review-waiting must not reserve button room via visibility: ' +
        rule.selector);
  }
  /* The state that uses the room still gets it: review-ready
   * shows the single review Next. */
  const ready = rulesFor(read('solve-clarity.css'), 'quest-review-ready');
  assert(ready.some(r => r.selector.includes('#review-next') &&
      /display\s*:\s*flex/.test(r.body)),
    'review-ready still presents #review-next');
}

/* --- No reserved button room behind the completion gate --- */
{
  const rules = rulesFor(read('power-of-ten.css'),
    'pattern-completion-gated');
  const buttons = rules.filter(r => r.selector.includes('#new-mystery'));
  assert(buttons.length >= 1,
    'completion-gate rule for the banner buttons exists');
  for (const rule of buttons) {
    assert(/display\s*:\s*none/.test(rule.body),
      'completion-gated banner buttons take no room (display:none): ' +
        rule.selector);
    assert(!/visibility\s*:\s*hidden/.test(rule.body),
      'completion gate must not reserve button room via visibility: ' +
        rule.selector);
  }
}

/* --- The shelf never performs the pattern a first time --- */
{
  const js = read('power-of-ten.js');
  assert(!/celebrating\s*=\s*true/.test(js),
    'presentWin beats never switch the shelf structure celebration on');
  assert(!js.includes('celebrating-structure'),
    'shared presentation code no longer emits the structure celebration');
  const css = read('power-of-ten.css');
  assert(!css.includes('celebrating-structure'),
    'structure-celebration styles are gone (no dead performance CSS)');
  assert(!css.includes('pattern-celebrate-shake') &&
      !css.includes('pattern-unit-dance') &&
      !css.includes('pattern-discovery-glow'),
    'structure-celebration keyframes are gone with the state');
}

console.log('pattern single celebration: no reserved button room, ' +
  'no shelf pattern performance');
