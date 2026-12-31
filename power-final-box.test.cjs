'use strict';
/* Settled Power final-result outline: it outlives the celebration,
 * so it must stay anchored to the LIVE result objects. A snapshot
 * box (boxAround) only repositions on viewport resize against the
 * element references captured at draw time; a late layout shift
 * without a resize (banner/reward release, board compaction, iOS
 * toolbar) left the green box displaced below the result glyphs
 * (observed 15-7=8, box empty under the eight mermaids).
 * Geometry itself is verified in a real browser harness; this
 * suite pins the contract that makes that geometry hold. */
const assert = require('node:assert/strict');
const fs = require('node:fs');

const src = fs.readFileSync('power-of-ten.js', 'utf8');
const count = (re) => (src.match(re) || []).length;

// Both final-outline creation points use the live box, and no
// snapshot boxAround call creates a final box any more.
assert.equal(count(/showFinalBox\(\);/g), 2,
  'both settled-final creation points show the live final box');
assert.equal(count(/boxAround\([^)]*power-ten-finalbox/g), 0,
  'no snapshot boxAround creates the final box');
// Transient choreography boxes are untouched.
assert(count(/boxAround\(A\.finalCars, COLORS\.base, false\)/g) >= 1,
  'transient result box before the final beat stays a snapshot — in the base blue, not the ten green (Matt, 2026-12-28: green is left for the actual 10, so the answer group never reads as a ten)');
assert(count(/finalBox\.style\.borderColor = COLORS\.base/g) === 1,
  'the settled final box border is the base blue for the same reason');

// The live box re-resolves the result through anchors() on every
// sync instead of trusting captured element references, so board
// node replacement is followed.
assert(/function syncFinalBox\(\) \{[^}]*anchors\(\)\.finalCars/.test(src),
  'syncFinalBox re-resolves anchors().finalCars each time');
// Never outline an empty or partially rebuilt result.
assert(/cars\.length !== challenge\.answer/.test(src),
  'incomplete result hides the box');
assert(/car\.isConnected/.test(src),
  'detached result objects hide the box');
// Positioned from measured glyph bounds relative to the actual
// overlay origin, with the established 5px padding.
assert(/r\.left - origin\.left - 5/.test(src) && /r\.top - origin\.top - 5/.test(src),
  'final box offsets from the measured overlay origin');
assert(/width: r\.width \+ 10, height: r\.height \+ 10/.test(src),
  'final box keeps 5px padding on every side');

// Layout changes that are not viewport resizes still re-sync:
// DOM mutations outside the overlay, body/grid resize,
// late loads, and animation/transition completion — coalesced
// into at most one queued frame, never a continuous RAF loop.
assert(/new root\.MutationObserver/.test(src), 'mutation observer follows late layout');
assert(/!overlay\.contains\(record\.target\)/.test(src),
  'own overlay mutations are ignored (no observer loop)');
assert(/ResizeObservers\.create\('power-final-box', queueFinalBox\)/.test(src),
  'resize observer follows body/grid size changes (through the named registry)');
assert(!src.includes("addEventListener('scroll'"),
  'no scroll handler: document coordinates scroll with the page');
assert(/visualViewport\.addEventListener\('resize', queueFinalBox\)/.test(src),
  'iOS toolbar visual-viewport resize re-syncs');
assert(/if \(!finalBox \|\| finalBoxFrame !== null\) return;/.test(src),
  're-syncs coalesce into one queued frame');

// Teardown: clearArt stops the live box (observers, listeners,
// pending frame, element) so reset/new problem leaves no stray
// outline, and showing again replaces rather than duplicates.
assert(/function clearArt\(\) \{\s*stopFinalBox\(\);/.test(src),
  'clearArt tears down the live final box');
assert(/function showFinalBox\(\) \{\s*stopFinalBox\(\);/.test(src),
  'showFinalBox replaces any previous box (exactly one)');
assert(/finalBoxObserver\.disconnect\(\)/.test(src) &&
       /finalBoxResizeObserver\.disconnect\(\)/.test(src) &&
       /cancelAnimationFrame\(finalBoxFrame\)/.test(src),
  'teardown disconnects observers and cancels pending work');
// The resize redraw path also re-syncs the live box and does not
// re-size the full-document overlay just for the outline.
assert(/else if \(!finalBox\) sizeOverlay\(\);\s*queueFinalBox\(\);/.test(src),
  'redraw re-syncs the final box without overlay re-sizing');

console.log('power-final-box: all checks passed');
