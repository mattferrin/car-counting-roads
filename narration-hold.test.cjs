'use strict';
/* The narration hold — ONE VOICE AT A TIME's channel
 * ownership, single-sourced in narration-hold.js and
 * consumed by all three Solve speech doors (Matt,
 * 2027-01-01: dedup is unconditional — the hold gets
 * ONE home, behind a stable contained contract, and
 * no door carries a copy). These are the module's own
 * pins, door-free: the occupancy bookkeeping every
 * door relies on —
 *   a hold stands until its release, its bound, a
 *   supersede or a stop, whichever comes first, and
 *   every one of those paths is effective EXACTLY ONCE;
 *   holds nest by count;
 *   a release from before a supersede/stop (a moved
 *   generation) can never release a hold taken after
 *   it — the preemption discipline: a Sing start's
 *   stop, or a Hear again begin's supersede, IS the
 *   held narration's one release, and the cut chain's
 *   own settle landing later is a no-op;
 *   the bound is read at take time, so a suite (or a
 *   door's own knob) shortening it changes the NEXT
 *   hold, never one already standing;
 *   narrate() wraps a narration entry's end: supersede
 *   at the begin, hold for the chain's life, release
 *   exactly once when the wrapped end fires, the
 *   entry's own end fired after the release.
 * Plain node: the module is bookkeeping only (no audio,
 * no DOM), so it is required straight onto globalThis. */
const assert = require('node:assert/strict');
require('./narration-hold.js');
const NH = globalThis.NarrationHold;

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* Take / release, and the release's exactly-once. */
function takeRelease() {
  ok(NH && typeof NH.create === 'function', 'the module stands at its one home');
  const h = NH.create({ boundMs: 60000 });
  eq(h.held(), false, 'a fresh hold stands empty');
  const release = h.hold();
  eq(h.held(), true, 'a taken hold stands');
  release();
  eq(h.held(), false, 'the release frees the voice');
  release();
  const again = h.hold();
  release(); // the spent release, fired a third time
  eq(h.held(), true,
    'a spent release cannot free a later hold — exactly once means exactly once');
  again();
  eq(h.held(), false, 'the later hold frees on its own release');
}

/* Holds nest by count: the voice is held while any
 * count stands (a correct response beginning while a
 * wrong submit's name still sounds). */
function nesting() {
  const h = NH.create({ boundMs: 60000 });
  const r1 = h.hold();
  const r2 = h.hold();
  r1();
  eq(h.held(), true, 'nested: one release leaves the other standing');
  r2();
  eq(h.held(), false, 'nested: the last release frees the voice');
}

/* Supersede: a begin releases every standing hold
 * exactly once, and the cut chains' late releases
 * land on a moved generation — they cannot free a
 * hold the new narration took after the begin. */
function supersedeReleases() {
  const h = NH.create({ boundMs: 60000 });
  const oldA = h.hold();
  const oldB = h.hold();
  h.supersede();
  eq(h.held(), false, 'supersede: the begin frees the voice at once');
  const fresh = h.hold();
  oldA(); oldB();
  eq(h.held(), true,
    'supersede: the cut holds’ late releases never free the new hold');
  fresh();
  eq(h.held(), false, 'supersede: the new hold frees on its own release');
}

/* releaseAll: the stop duty, the same generation
 * discipline — a Sing start's preemption stop IS the
 * one release, and the stopped chain's settle is a
 * no-op behind it. */
function stopReleases() {
  const h = NH.create({ boundMs: 60000 });
  const stopped = h.hold();
  h.releaseAll();
  eq(h.held(), false, 'stop: the door’s stop frees the voice with the transport');
  const next = h.hold();
  stopped();
  eq(h.held(), true,
    'stop: a pre-stop release cannot free a post-stop hold');
  next();
  eq(h.held(), false, 'stop: the post-stop hold frees on its own release');
}

/* The bound: a chain that never settles keeps the
 * voice only for the bound — and the bound is read
 * at take time, so shortening it reaches the NEXT
 * hold, not one already standing. */
async function boundReadAtTake() {
  let bound = 60000;
  const h = NH.create({ boundMs: () => bound });
  const standing = h.hold();
  bound = 60;
  await wait(150);
  eq(h.held(), true,
    'bound: a standing hold keeps the bound it was taken under');
  standing();
  const brief = h.hold();
  eq(h.held(), true, 'bound: the next hold stands');
  await wait(150);
  eq(h.held(), false,
    'bound: the next hold frees itself at the shortened bound, chain or no chain');
  brief(); // a late release after the bound is a no-op, not an error
}

/* The namespace default: a door with no knob of its
 * own reads NarrationHold.BOUND_MS at take time —
 * the suite-shortening path for the Count and Word
 * doors. */
async function namespaceDefault() {
  const saved = NH.BOUND_MS;
  NH.BOUND_MS = 60;
  try {
    const h = NH.create();
    h.hold();
    eq(h.held(), true, 'default bound: the hold stands');
    await wait(150);
    eq(h.held(), false, 'default bound: the shortened namespace bound frees it');
  } finally { NH.BOUND_MS = saved; }
}

/* narrate(): the wrapped end releases exactly once,
 * ahead of the entry's own end, and passes the
 * chain's interrupted flag through untouched. */
function narrateWrap() {
  const h = NH.create({ boundMs: 60000 });
  const prior = h.hold();
  const seen = [];
  const end = h.narrate((interrupted) => {
    seen.push([interrupted, h.held()]);
  });
  eq(h.held(), true, 'narrate: the new narration holds from its begin');
  prior();
  eq(h.held(), true,
    'narrate: its begin superseded the prior hold — its late release is a no-op');
  end(true);
  eq(h.held(), false, 'narrate: the wrapped end frees the voice');
  eq(seen.length, 1, 'narrate: the entry’s own end fired once');
  eq(seen[0][0], true, 'narrate: the interrupted flag passes through');
  eq(seen[0][1], false,
    'narrate: the release lands BEFORE the entry’s own end fires');
}

(async () => {
  takeRelease();
  nesting();
  supersedeReleases();
  stopReleases();
  await boundReadAtTake();
  await namespaceDefault();
  narrateWrap();
  console.log(`narration-hold.test.cjs: ${checks} checks passed`);
})().catch((e) => { console.error(e); process.exit(1); });
