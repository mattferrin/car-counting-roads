'use strict';
/* Pattern Victories: pure ledger/detector/generator tests plus
 * real-UI integration proving a child can deliberately complete a
 * pattern through the actual banner choices in both quests. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');
const PV = require('./pattern-victories.js');
const Grouping = require('./grouping.js');
const { seedQuest, installVirtualTime } = require('./quest-test-harness.cjs');

/* Migrated legacy level ranges; parent configuration now carries
 * the range itself, and URLs carry only the theme. */
const RANGES = { easy: { lower: 2, upper: 20 },
  medium: { lower: 10, upper: 50 }, big: { lower: 20, upper: 100 } };

function lcg(seed) {
  let state = seed >>> 0;
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
}
const A = 'star', B = 'regroup', C = 'chest';
function play(stamps, options) {
  const state = PV.createState();
  const results = stamps.map(stamp =>
    PV.recordWin(state, { stamp, eligible: true }, options || {}));
  return { state, results };
}
function activeStamps(state) { return PV.activeEvents(state).map(e => e.stamp); }
function assertInvariants(state, label) {
  const t = PV.totals(state);
  assert.equal(t.total, t.arithmetic + t.bonuses, label + ': total = arithmetic + bonuses');
  assert.equal(t.total, t.collected + t.active, label + ': total = collected + active');
  assert(t.active <= PV.MAX_ACTIVE, label + ': active bounded by 18, got ' + t.active);
  const ids = state.events.map(e => e.id);
  assert.equal(new Set(ids).size, ids.length, label + ': unique event ids');
  const denomSum = t.denominations.reduce((sum, p) => sum + p.size * p.count, 0);
  assert.equal(denomSum, t.collected, label + ': denominations sum to collected');
  for (const e of PV.activeEvents(state)) {
    assert.equal(e.kind, 'arithmetic', label + ': only arithmetic wins stay active');
    assert(e.eligible, label + ': active wins are eligible');
  }
}

// ---- core mathematics ----
{
  assert.equal(PV.primitivePeriod([A, B, A, B]), 2);
  assert.equal(PV.primitivePeriod([A, A, B, A, A, B]), 3);
  assert(PV.isValidCore([A, B]));
  assert(!PV.isValidCore([A, B, A, B]), 'ABAB is core AB, not a 4-core');
  assert(!PV.isValidCore([A, A, A]), 'constant core never rewarded');
  assert(!PV.isValidCore([A]), 'core needs length >= 2');
  assert(PV.isValidCore([A, A, B, B, B]), 'AABBB valid');
  assert.deepEqual(PV.subgroups([A, A, B, B]), [{ start: 0, length: 2 }, { start: 2, length: 2 }]);
  assert.deepEqual(PV.subgroups([A, A, A, B, B, B]), [{ start: 0, length: 3 }, { start: 3, length: 3 }]);
  assert.deepEqual(PV.subgroups([A, B, C]), [], 'no invented subgroups');
  for (let n = 0; n <= 250; n++) {
    assert.deepEqual(PV.decompose(n), Grouping.decompose(n),
      'ledger denominations agree with grouping.js at ' + n);
  }
}

// ---- iteration 2: exact complete repeating unit ----
// ABA is a legitimate three-symbol core, not a repetition of AB;
// ABCAB is a legitimate five-symbol core. The old prefix-period
// test rejected both.
{
  assert.equal(PV.exactPeriod([A, B, A]), 3, 'ABA exact period is 3');
  assert.equal(PV.primitivePeriod([A, B, A]), 2,
    'partial period keeps its prefix semantics, separately named');
  assert.equal(PV.exactPeriod([A, B, C, A, B]), 5, 'ABCAB exact period is 5');
  assert.equal(PV.exactPeriod([A, B, A, B]), 2);
  assert.equal(PV.exactPeriod([A, B, C, A, B, C]), 3);
  assert(PV.isValidCore([A, B, A]), 'ABA valid core');
  assert(PV.isValidCore([A, B, C, A, B]), 'ABCAB valid core');
  assert(!PV.isValidCore([A, B, A, B]), 'ABAB is not a primitive four-core');
  assert(!PV.isValidCore([A, B, C, A, B, C]), 'ABCABC is not a primitive six-core');
  assert(!PV.isValidCore([A, A, A, A]), 'AAAA invalid');
  // Independent exact-divisor oracle over every binary and ternary
  // word of every supported core length.
  function oracleValid(core) {
    if (new Set(core).size < 2) return false;
    for (let d = 1; d < core.length; d++) {
      if (core.length % d !== 0) continue;
      if (core.every((s, i) => s === core[i % d])) return false;
    }
    return true;
  }
  function allWords(alphabet, length) {
    if (!length) return [[]];
    const out = [];
    for (const rest of allWords(alphabet, length - 1)) {
      for (const s of alphabet) out.push([s, ...rest]);
    }
    return out;
  }
  for (const alphabet of [[A, B], [A, B, C]]) {
    for (let p = 2; p <= 6; p++) {
      for (const core of allWords(alphabet, p)) {
        assert.equal(PV.isValidCore(core), oracleValid(core),
          'exact-core oracle: ' + core.join(','));
      }
    }
  }
  // Every primitive supported core, in isolation: recognized at
  // two units with itself as core, exactly one bonus at three.
  for (const alphabet of [[A, B], [A, B, C]]) {
    for (let p = 2; p <= 6; p++) {
      for (const core of allWords(alphabet, p)) {
        if (!oracleValid(core)) continue;
        const state = PV.createState();
        state.exploration = true;
        let candidateAtTwo = null;
        let completionAt = null;
        [...core, ...core, ...core].forEach((stamp, i) => {
          const r = PV.recordWin(state, { stamp, eligible: true }, {});
          if (i === 2 * p - 1) candidateAtTwo = PV.candidateInfo(state);
          if (r.completion && completionAt === null) completionAt = i + 1;
        });
        const label = 'core ' + core.join(',');
        assert(candidateAtTwo, label + ': recognized at two units');
        assert.deepEqual(candidateAtTwo.core, core, label + ': own core');
        assert.equal(completionAt, 3 * p, label + ': bonus at third unit');
        assert.equal(PV.totals(state).bonuses, 1, label + ': one bonus');
        assertInvariants(state, label);
      }
    }
  }
  // Named fixtures in live streams.
  for (const [core, recognizeAt, rewardAt] of [
    [[A, B, A], 6, 9], [[A, B, C, A, B], 10, 15]
  ]) {
    const state = PV.createState();
    state.exploration = true;
    const stream = [...core, ...core, ...core];
    stream.forEach((stamp, i) => {
      const r = PV.recordWin(state, { stamp, eligible: true }, {});
      if (i + 1 === recognizeAt) {
        assert.deepEqual(PV.candidateInfo(state).core, core,
          core.join(',') + ': recognized at ' + recognizeAt);
      }
      if (i + 1 < rewardAt) assert(!r.completion, 'no early bonus');
      if (i + 1 === rewardAt) assert(r.completion, 'bonus at ' + rewardAt);
    });
  }
  // Persisted-state validation uses the same exact definition: an
  // ABA candidate/invitation survives normalize; ABAB does not.
  const stored = PV.createState();
  stored.candidate = { core: [A, B, A], startId: 'v1' };
  stored.invitation = { core: [A, B, A], offeredSeq: 0, eligibleAtOffer: 0 };
  const restored = PV.normalizeState(JSON.parse(JSON.stringify(stored)), []);
  assert.deepEqual(restored.candidate.core, [A, B, A], 'ABA candidate persists');
  assert.deepEqual(restored.invitation.core, [A, B, A], 'ABA invitation persists');
  stored.candidate = { core: [A, B, A, B], startId: 'v1' };
  const rejected = PV.normalizeState(JSON.parse(JSON.stringify(stored)), []);
  assert.equal(rejected.candidate, null, 'ABAB is not a stored four-core');
}

// ---- iteration 2: one truthful presentation decision ----
{
  const candidate = (matched, span, expectedNext, deviationIds) => ({
    core: [A, B], p: 2, matched, span, expectedNext, startIndex: 0,
    deviationIds: deviationIds || []
  });
  const invitation = (core, progress, deviationIds) => ({
    core, progressIds: Array(progress).fill('x'),
    expectedNext: core[progress] || null,
    deviationIds: deviationIds || []
  });
  const base = { enabled: true, forced: false, completion: false,
    candidate: null, invitation: null, activeCount: 0, choices: [A, B, C] };
  // No pattern, no invitation (incl. cooldown, zero active):
  // independent exploration — two replenishing future slots and
  // a fork to every genuine choice (the picked stamp fills the
  // next hole), but no bonus target and no promised answer.
  let p = PV.derivePresentation(base);
  assert.equal(p.context, 'exploration');
  assert.equal(p.state, 'exploration');
  assert(p.showFork && !p.showBonusTarget && p.showEmptySlots && p.slots === 2,
    'choice fork to real stamps, nothing else promised');
  assert(p.canChoose && !p.paused);
  p = PV.derivePresentation({ ...base, activeCount: 3 });
  assert.equal(p.context, 'exploration');
  assert(p.showFork && !p.groupCandidate && p.slots === 2,
    'earned history plus trailing slots, no invented grouping');
  // Generated invitation, attainable: examples + fork + bonus.
  p = PV.derivePresentation({ ...base, invitation: invitation([A, B], 0) });
  assert.equal(p.context, 'invitation');
  assert(p.showFork && p.showExamples && p.showBonusTarget && p.showEmptySlots);
  // Future holes after the earned sequence: at least two
  // replenishing slots, more while a longer core needs them.
  assert.equal(p.slots, 2, 'two future holes at invitation start');
  p = PV.derivePresentation({ ...base, invitation: invitation([A, B], 1) });
  assert.equal(p.slots, 2, 'matching fill still leaves two holes ahead');
  p = PV.derivePresentation({ ...base,
    invitation: invitation([A, B, B, A], 0) });
  assert.equal(p.slots, 4, 'long core shows all continuation holes');
  p = PV.derivePresentation({ ...base,
    invitation: invitation([A, B, B, A], 1) });
  assert.equal(p.slots, 3, 'holes shrink as earned stamps fill them');
  // Invitation whose remaining symbol is unavailable: examples
  // stay as the suggestion, holes stay ACTIVE and the fork runs
  // to the real choices (a chosen stamp fills the next hole);
  // only the unattainable bonus target is withheld.
  p = PV.derivePresentation({ ...base, choices: [B, C],
    invitation: invitation([A, B], 0) });
  assert.equal(p.context, 'unavailable');
  assert(p.showFork && p.showExamples && !p.showBonusTarget &&
    p.showEmptySlots && !p.slotsInactive && p.canChoose && !p.paused,
    'real choices fill holes, no bonus promised');
  assert.equal(p.expectedNext, A,
    'unavailable expected stamp is still identified for capture');
  // Later symbol unavailable but expected stamp offered: still
  // no bonus target, yet choosing another stamp is a deviation.
  p = PV.derivePresentation({ ...base, choices: [A, B],
    invitation: invitation([A, B, C], 0) });
  assert.equal(p.context, 'unavailable');
  assert.equal(p.expectedNext, A);
  assert(p.showExamples && p.showFork && !p.showBonusTarget);
  // One retained deviation cues repair without an error label.
  p = PV.derivePresentation({ ...base, activeCount: 2,
    invitation: invitation([A, B], 1, ['deviation']) });
  assert(p.showEraser && p.eraserCue, 'one deviation cues pickup repair');
  // Recognized, expected attainable: fork to all genuine choices.
  p = PV.derivePresentation({ ...base, activeCount: 4,
    candidate: candidate(4, 4, A) });
  assert.equal(p.context, 'recognized');
  assert(p.showFork && p.showBonusTarget && p.showEmptySlots && p.groupCandidate && p.showExamples);
  // Recognized, expected unavailable, alternatives exist: the
  // bonus target hides, but history, active holes, fork and the
  // real choices remain — choosing departs into the next hole.
  p = PV.derivePresentation({ ...base, activeCount: 4, choices: [B, C],
    candidate: candidate(4, 4, A) });
  assert.equal(p.context, 'unavailable');
  assert(p.showFork && !p.showBonusTarget && p.showEmptySlots && !p.slotsInactive);
  assert(p.groupCandidate, 'earned history stays grouped');
  // Mismatch: no bonus prompt, but the fork still runs to the
  // genuine choices that fill the next hole; eraser cue.
  p = PV.derivePresentation({ ...base, activeCount: 5,
    candidate: candidate(4, 5, A, ['deviation']) });
  assert.equal(p.context, 'mismatch');
  assert(p.showFork && !p.showBonusTarget && p.showEmptySlots && p.slots === 2);
  assert(p.showEraser && p.eraserCue, 'subtle repair affordance');
  // Forced (Power offered / transfer next): PAUSED — earned
  // sequence only, no examples, no holes, no fork/bonus/eraser.
  // The forced win banks; nothing may claim it fills a slot.
  p = PV.derivePresentation({ ...base, forced: true, activeCount: 4,
    candidate: candidate(4, 4, A), invitation: invitation([A, B], 0) });
  assert.equal(p.context, 'forced');
  assert(p.paused && !p.canChoose && !p.showFork && !p.showEraser &&
    !p.showBonusTarget && !p.showExamples && !p.showEmptySlots &&
    p.slots === 0 && p.slotsInactive && !p.expectedNext);
  assert(p.groupCandidate, 'earned progress preserved, compact');
  // Forced with a fresh invitation and nothing earned (the
  // post-completion + Power case): no invitation is presented
  // at all before the transfer.
  p = PV.derivePresentation({ ...base, forced: true, activeCount: 0,
    invitation: invitation([A, B], 0) });
  assert.equal(p.context, 'forced');
  assert(p.paused && !p.showExamples && !p.showEmptySlots && p.slots === 0,
    'fresh invitation waits until genuine choices resume');
  // No genuine choice and no chosen preview (unplanned/peeked
  // problem, single continuation): paused the same way.
  p = PV.derivePresentation({ ...base, choices: [A], activeCount: 4,
    candidate: candidate(4, 4, A) });
  assert.equal(p.context, 'no-choice');
  assert(p.paused && !p.showFork && !p.showBonusTarget && !p.showEraser &&
    !p.showExamples && !p.showEmptySlots && p.slots === 0,
    'no-choice pauses with no eraser either');
  // Chosen problem in progress (preview in its hole): examples
  // and holes stay as inactive continuity, no fork — the choice
  // was already made and the stamp really will fill the hole.
  p = PV.derivePresentation({ ...base, choices: [], preview: true,
    activeCount: 1, invitation: invitation([A, B], 1) });
  assert.equal(p.context, 'invitation');
  assert(!p.paused && !p.canChoose && !p.showFork && p.showExamples &&
    p.showEmptySlots && p.slotsInactive && !p.showBonusTarget,
    'preview continuity: inactive holes, no new choice implied');
  p = PV.derivePresentation({ ...base, choices: [], preview: true,
    activeCount: 3 });
  assert.equal(p.context, 'exploration');
  assert(!p.paused && p.showEmptySlots && p.slotsInactive && !p.showFork,
    'exploration preview keeps its trailing holes inactive');
  // Completion: structure + bonus, never branches.
  p = PV.derivePresentation({ ...base, completion: true, activeCount: 0,
    candidate: candidate(4, 4, A) });
  assert.equal(p.context, 'completion');
  assert(!p.showFork && !p.showEraser);
  // Disabled (gentle, or a range that cannot offer both genuine
  // categories): frozen attempt reads paused, raw earned stamps
  // only — no holes claim the suspended win fills one.
  p = PV.derivePresentation({ ...base, enabled: false, activeCount: 4,
    candidate: candidate(4, 4, A) });
  assert.equal(p.context, 'raw');
  assert(p.paused && !p.showFork && !p.groupCandidate && !p.showEraser &&
    !p.showEmptySlots && p.slots === 0);
  // Authoritative invitation guidance is not replaced merely
  // because candidate recognition also exists.
  p = PV.derivePresentation({ ...base, activeCount: 4,
    candidate: candidate(4, 4, A), invitation: invitation([B, A], 0) });
  assert.equal(p.context, 'invitation');
  assert(p.showExamples && p.groupCandidate,
    'invitation examples with candidate grouping, one guidance authority');
}

{
  // A hidden invitation never pays via erase: assembling its
  // suffix while the prompt is not presented earns no bonus;
  // the same repair pays when the invitation was presented.
  for (const allow of [false, true]) {
    const state = PV.createState();
    state.invitation = { core: [A, B], offeredSeq: 0, eligibleAtOffer: 0 };
    for (const stamp of [A, C, B]) {
      PV.recordWin(state, { stamp, eligible: true },
        { allowInvitationCompletion: false });
    }
    const extra = PV.activeEvents(state)[1];
    const repaired = PV.erase(state, extra.id,
      { allowInvitationCompletion: allow });
    assert.equal(!!repaired.completion, allow,
      'invitation erase completion only when presented (allow=' + allow + ')');
    assert.equal(PV.totals(state).bonuses, allow ? 1 : 0);
  }
}

// ---- fusion waves: staged grouping, no skipped boundaries ----
// Independent fusions share a wave (parallel); dependent fusions
// are sequential waves in ascending denomination order. Every
// stage snapshot conserves the collected total.
{
  const waveSizes = (before, after) =>
    PV.fusionWaves(before, after).map(w => w.size);
  assert.deepEqual(waveSizes(4, 5), [5], 'five ones -> 5');
  assert.deepEqual(PV.fusionWaves(4, 5)[0].constituents, [1, 1, 1, 1, 1]);
  assert.deepEqual(waveSizes(8, 10), [5, 10],
    '8 -> 10 shows ones->5 before fives->10, never skips');
  assert.deepEqual(waveSizes(4, 11), [5, 10],
    'worked example: parallel fives, then ten');
  assert.equal(PV.fusionWaves(4, 11)[0].groups, 2,
    'two independent five-ones fusions in one parallel wave');
  assert.deepEqual(waveSizes(49, 50), [5, 10, 50],
    '49 -> 50 chains ones, fives, tens');
  assert.deepEqual(waveSizes(99, 100), [5, 10, 50, 100],
    '99 -> 100 chains every boundary in dependency order');
  assert.deepEqual(waveSizes(95, 100), [5, 10, 50, 100]);
  assert.deepEqual(waveSizes(0, 20), [5, 10]);
  assert.equal(PV.fusionWaves(0, 20)[0].groups, 4,
    'four parallel ones->5 fusions');
  assert.equal(PV.fusionWaves(0, 20)[1].groups, 2,
    'then two parallel fives->10 fusions');
  assert.deepEqual(waveSizes(0, 25), [5, 10]);
  assert.deepEqual(PV.fusionWaves(7, 8), [], 'no boundary, no fusion');
  assert.deepEqual(PV.fusionWaves(10, 10), []);
  assert.deepEqual(PV.fusionWaves(10, 9), [], 'collection never shrinks');
  // Property: conservation, ascending dependency order, exact
  // group counts, final counts equal canonical decomposition.
  const countsSum = counts => [1, 5, 10, 50, 100]
    .reduce((sum, size) => sum + size * (counts[size] || 0), 0);
  for (let before = 0; before <= 220; before++) {
    for (const jump of [1, 2, 3, 5, 7, 12, 19, 25]) {
      const after = before + jump;
      const waves = PV.fusionWaves(before, after);
      let prevSize = 0;
      let expectedCounts = null;
      for (const wave of waves) {
        assert(wave.size > prevSize,
          `waves ascend ${before}->${after}`);
        prevSize = wave.size;
        assert.equal(countsSum(wave.countsBefore), after,
          `countsBefore conserves ${before}->${after}`);
        assert.equal(countsSum(wave.countsAfter), after,
          `countsAfter conserves ${before}->${after}`);
        if (expectedCounts) {
          assert.deepEqual(wave.countsBefore, expectedCounts,
            'each wave starts from the previous wave result');
        }
        assert.equal(wave.groups,
          Math.floor(wave.countsBefore[wave.child] / wave.per),
          'all independent fusions grouped in the wave');
        assert.equal(wave.constituents.length, wave.per);
        assert(wave.constituents.every(c => c === wave.child));
        expectedCounts = wave.countsAfter;
      }
      if (waves.length) {
        const finalCounts = { 1: 0, 5: 0, 10: 0, 50: 0, 100: 0 };
        PV.decompose(after).forEach(part => {
          finalCounts[part.size] = part.count;
        });
        assert.deepEqual(expectedCounts, finalCounts,
          `final stage is canonical decomposition of ${after}`);
      }
    }
  }
  // Collection order, not earning order, decides loose-ones
  // identity: a chest erased late is the newest collected stamp,
  // so fusion constituents show the chest, not a stamp already
  // inside a denomination tile.
  {
    const state = PV.createState();
    for (let i = 0; i < 4; i++) {
      PV.recordWin(state, { stamp: A, eligible: false }, {});
    }
    PV.recordWin(state, { stamp: C, eligible: true }, {});
    PV.recordWin(state, { stamp: A, eligible: false }, {});
    const chest = PV.activeEvents(state)[0];
    PV.erase(state, chest.id, {});
    const stamps = PV.collectedEvents(state).map(e => e.stamp);
    assert.equal(stamps[stamps.length - 1], C,
      'late-collected chest is the newest collected victory');
    assert.equal(PV.totals(state).collected, 6);
    const restored = PV.normalizeState(
      JSON.parse(JSON.stringify(state)), stamps);
    assert.deepEqual(
      PV.collectedEvents(restored).map(e => e.stamp), stamps,
      'collection order survives persistence round-trip');
  }
  // Settled decomposition stays compact numerals at the worked
  // examples from the handoff.
  assert.deepEqual(PV.decompose(15),
    [{ size: 10, count: 1 }, { size: 5, count: 1 }]);
  assert.deepEqual(PV.decompose(49),
    [{ size: 10, count: 4 }, { size: 5, count: 1 }, { size: 1, count: 4 }]);
  assert.deepEqual(PV.decompose(99),
    [{ size: 50, count: 1 }, { size: 10, count: 4 },
     { size: 5, count: 1 }, { size: 1, count: 4 }]);
}

// ---- spontaneous discovery: recognition, completion, one bonus ----
for (const [core, label] of [
  [[A, B], 'AB'], [[A, A, B], 'AAB'], [[A, A, B, B], 'AABB'],
  [[A, A, B, B, B], 'AABBB'], [[A, A, A, B, B, B], 'AAABBB'],
  [[A, B, C], 'ABC']
]) {
  const p = core.length;
  const two = play([...core, ...core]);
  const info = PV.candidateInfo(two.state);
  assert(info, label + ': recognized after two units');
  assert.deepEqual(info.core, core, label + ': primitive core');
  assert.equal(info.emptySlots, p, label + ': neutral empty third unit');
  assert.equal(info.expectedNext, core[0], label + ': continuation tracked, not shown');
  assert.equal(PV.totals(two.state).bonuses, 0, label + ': no early bonus');
  const three = play([...core, ...core, ...core]);
  const t = PV.totals(three.state);
  assert.equal(t.arithmetic, 3 * p, label + ': arithmetic wins');
  assert.equal(t.bonuses, 1, label + ': exactly one bonus');
  assert.equal(t.total, 3 * p + 1, label + ': total');
  assert.equal(t.collected, 3 * p + 1, label + ': attempt + bonus collected');
  assert.equal(t.active, 0, label + ': active cleared');
  assert(three.results.at(-1).completion, label + ': completion on final win');
  assert(!three.results.at(-2).completion, label + ': no completion before third unit');
  assertInvariants(three.state, label);
}


// ---- pattern-discovery milestone: two units, exactly once ----
for (const [core, label] of [
  [[A, B], 'AB'], [[A, A, B], 'AAB'], [[A, A, B, B], 'AABB'],
  [[A, A, B, B, B], 'AABBB'], [[A, A, A, B, B, B], 'AAABBB'],
  [[A, B, C], 'ABC']
]) {
  const p = core.length;
  const { state, results } = play([...core, ...core]);
  for (const r of results.slice(0, -1)) {
    assert(!r.discovery, label + ': no discovery before two complete units');
    assert(!r.completion, label + ': no completion before two units');
  }
  const d = results.at(-1).discovery;
  assert(d, label + ': discovery exactly at two complete units');
  assert.deepEqual(d.core, core, label + ': discovery core');
  assert.equal(d.p, p, label + ': discovery p');
  assert.deepEqual(d.ids, PV.activeEvents(state).map(e => e.id),
    label + ': discovery ids are the first two units\' events');
  assert.equal(d.key, d.ids.join(','), label + ': discovery key');
  assert.equal(d.startId, d.ids[0], label + ': discovery startId');
  assert.equal(d.matched, 2 * p, label + ': discovery matched');
  assert.equal(d.span, 2 * p, label + ': discovery span');
  const info = PV.candidateInfo(state);
  assert.deepEqual(info.ids, d.ids, label + ': candidateInfo exposes ids');
  assert.equal(info.key, d.key, label + ': candidateInfo exposes key');
  const t = PV.totals(state);
  assert.equal(t.bonuses, 0, label + ': discovery pays no bonus');
  assert.equal(t.collected, 0, label + ': discovery collects nothing');
  assert.equal(t.active, 2 * p, label + ': both units stay active');
  assert.equal(state.generatedLevel, 0,
    label + ': discovery does not advance generated level');
  assert.deepEqual(state.celebratedDiscoveries, [d.key],
    label + ': discovery key remembered');
  assertInvariants(state, label + '-discovery');
}
{
  // Extending or mismatching the same two units never re-emits;
  // completion supersedes discovery on the final win.
  const { state, results } = play([A, B, A, B]);
  assert(results.at(-1).discovery, 'ABAB discovers');
  const extend = PV.recordWin(state, { stamp: A, eligible: true }, {});
  assert(!extend.discovery, 'extending the third unit does not re-emit');
  const complete = PV.recordWin(state, { stamp: B, eligible: true }, {});
  assert(complete.completion, 'third unit completes');
  assert(!complete.discovery, 'completion supersedes discovery');
  assert.equal(state.celebratedDiscoveries.length, 1,
    'only the original discovery was celebrated');
  // The same core built from new events is a new discovery.
  const again = [A, B, A, B].map(stamp =>
    PV.recordWin(state, { stamp, eligible: true }, {}));
  assert(again.at(-1).discovery, 'same core, new ids: discovers again');
  assert.notEqual(again.at(-1).discovery.key,
    results.at(-1).discovery.key, 'new events, new key');
  assert.equal(state.celebratedDiscoveries.length, 2);
}
{
  const { state } = play([A, B, A, B]);
  const mismatch = PV.recordWin(state, { stamp: C, eligible: true }, {});
  assert(!mismatch.discovery, 'mismatch does not re-emit');
  const extend = PV.recordWin(state, { stamp: A, eligible: true }, {});
  assert(!extend.discovery, 'post-mismatch extension does not re-emit');
}
{
  // Repair assembling the first two units emits; repair reviving
  // the same two units does not.
  const assembled = play([A, B, C, A, B]);
  assert(!assembled.results.some(r => r.discovery),
    'no discovery before the repair');
  const chest = PV.activeEvents(assembled.state)[2];
  const repaired = PV.erase(assembled.state, chest.id, {});
  assert(repaired.discovery, 'erase-assembled ABAB discovers');
  assert.deepEqual(repaired.discovery.core, [A, B]);
  assert.equal(PV.totals(assembled.state).bonuses, 0,
    'erase discovery pays no bonus');
  const revived = play([A, B, A, B, C]);
  assert(revived.results[3].discovery, 'ABAB discovered before mismatch');
  const extra = PV.activeEvents(revived.state).at(-1);
  const back = PV.erase(revived.state, extra.id, {});
  assert(!back.discovery,
    'erasing back to the same two units does not re-emit');
  assert.deepEqual(activeStamps(revived.state), [A, B, A, B]);
  // Repair completing three units: completion, no discovery.
  const completing = play([A, B, C, A, B, A, B]);
  const mid = PV.activeEvents(completing.state)[2];
  const done = PV.erase(completing.state, mid.id, {});
  assert(done.completion, 'erase-assembled ABABAB completes');
  assert(!done.discovery, 'erase completion supersedes discovery');
}
{
  // Reconcile consumes a stored structure silently: boot/resume
  // never celebrates it, and a later extension does not either.
  const raw = PV.createState();
  [A, B, A, B].forEach((stamp, i) => raw.events.push({
    id: 'v' + (i + 1), seq: i + 1, stamp, kind: 'arithmetic',
    status: 'active', eligible: true, collectedSeq: null
  }));
  raw.nextSeq = 5;
  raw.eligibleCount = 4;
  const state = PV.normalizeState(raw, []);
  const reconciled = PV.reconcile(state, {});
  assert(!reconciled.discovery, 'reconcile emits no discovery');
  assert.deepEqual(state.celebratedDiscoveries, ['v1,v2,v3,v4'],
    'reconcile consumes the discovery key');
  const extend = PV.recordWin(state, { stamp: A, eligible: true }, {});
  assert(!extend.discovery, 'stored discovery never emits late');
}
{
  // Normalize round-trip preserves celebrated keys (and sanitizes).
  const { state } = play([A, B, A, B]);
  const restored = PV.normalizeState(
    JSON.parse(JSON.stringify(state)), []);
  assert.deepEqual(restored.celebratedDiscoveries,
    state.celebratedDiscoveries, 'celebrated keys round-trip');
  const extend = PV.recordWin(restored, { stamp: A, eligible: true }, {});
  assert(!extend.discovery, 'restored discovery does not re-emit');
  const junk = PV.normalizeState({
    events: [], celebratedDiscoveries: [42, 'keep', null, 'also']
  }, []);
  assert.deepEqual(junk.celebratedDiscoveries, ['keep', 'also'],
    'celebrated keys sanitize to strings');
  const many = PV.normalizeState({
    events: [],
    celebratedDiscoveries: Array.from({ length: 70 }, (_, i) => 'k' + i)
  }, []);
  assert.equal(many.celebratedDiscoveries.length, 64,
    'celebrated keys bounded at 64');
  assert.equal(many.celebratedDiscoveries[0], 'k6',
    'oldest celebrated keys drop first');
}
{
  // Invitation progress is not a discovery (examples are not
  // earned units); a departure-formed candidate still discovers.
  const guided = PV.createState();
  guided.invitation = { core: [A, B], offeredSeq: 0, eligibleAtOffer: 0,
    departures: 0 };
  const progress = PV.recordWin(guided, { stamp: A, eligible: true }, {});
  assert(!progress.discovery, 'invitation progress emits no discovery');
  assert.equal(PV.invitationProgress(guided).length, 1);
  const departed = PV.createState();
  departed.invitation = { core: [C, A], offeredSeq: 0,
    eligibleAtOffer: 0, departures: 0 };
  const results = [B, A, B, A].map(stamp =>
    PV.recordWin(departed, { stamp, eligible: true }, {}));
  assert(results.at(-1).discovery,
    'departure-formed BABA discovers');
  assert.deepEqual(results.at(-1).discovery.core, [B, A]);
  assert.deepEqual(departed.invitation.core, [C, A],
    'candidate recognition alone does not replace invitation guidance');
  // Caller options are never mutated with the emit flag.
  const frozen = Object.freeze({});
  const { state } = play([A, B, A]);
  const formed = PV.recordWin(state, { stamp: B, eligible: true }, frozen);
  assert(formed.discovery, 'discovery forms with frozen options');
  assert(!('emitDiscovery' in frozen), 'options object untouched');
}

// ---- identical stamps / false repeats: no bonus, bounded ----
{
  const { state } = play(Array(30).fill(A));
  const t = PV.totals(state);
  assert.equal(t.bonuses, 0, 'AAAAAA is not a pattern');
  assert(t.active <= 12, 'no-candidate sweep keeps newest 12, got ' + t.active);
  assert.equal(t.total, 30, 'banked wins are preserved');
  assertInvariants(state, 'identical');
  const falseRepeat = play([A, B, A, C, A, B, A, C, A, B]);
  assert.equal(PV.totals(falseRepeat.state).bonuses, 0, 'false repeat pays nothing');
}

// ---- generated invitations ----
{
  const rand = lcg(5);
  const state = PV.createState();
  const invite = PV.ensureInvitation(state, { alphabet: [A, B], rand });
  assert(invite, 'invitation offered on a fresh cycle');
  assert.deepEqual(invite.core, [A, B].slice(0, invite.core.length).length === 2
    ? invite.core : invite.core);
  assert.equal(invite.core.length, 2, 'first invitation is simple alternation');
  assert.equal(new Set(invite.core).size, 2, 'two distinct symbols');
  assert.equal(PV.totals(state).total, 0, 'example stamps contribute nothing');
  const core = invite.core.slice();
  PV.recordWin(state, { stamp: core[0], eligible: true }, { alphabet: [A, B], rand });
  assert.equal(PV.invitationInfo(state).progressIds.length, 1, 'progress tracked');
  const done = PV.recordWin(state, { stamp: core[1], eligible: true },
    { alphabet: [A, B], rand });
  assert(done.completion && done.completion.kind === 'invitation',
    'one real continuation completes the invitation');
  const t = PV.totals(state);
  assert.deepEqual([t.arithmetic, t.bonuses, t.total, t.collected], [2, 1, 3, 3],
    'two arithmetic wins + one bonus; examples paid nothing');
  // No post-completion cooldown: the first pick of the next
  // cycle is guided by a fresh optional pattern, immediately.
  // Farm bound is complexity progression: the next core is
  // longer (level 1, three stamps) than the one just completed.
  assert(state.invitation,
    'fresh invitation offered immediately after generated completion');
  assert.equal(state.invitation.core.length, 3,
    'next generated core lengthens: 3 wins per bonus, not 2');
  assertInvariants(state, 'invitation');
  // Spontaneous discovery completion: same guided next cycle.
  {
    const s2 = PV.createState();
    s2.exploration = true; // spontaneous discovery while building
    let r2 = null;
    for (const stamp of [A, B, A, B, A, B]) {
      r2 = PV.recordWin(s2, { stamp, eligible: true },
        { alphabet: [A, B], rand });
    }
    assert(r2.completion && r2.completion.kind === 'discovery');
    assert(s2.invitation,
      'fresh invitation after spontaneous completion, first pick guided');
  }
  // Collection-induced completion: same guided next cycle.
  {
    const s3 = PV.createState();
    s3.exploration = true; // spontaneous discovery while seeding
    for (const stamp of [A, B, C, A, B, A, B]) {
      PV.recordWin(s3, { stamp, eligible: true },
        { alphabet: [A, B, C], rand });
    }
    const extra = PV.activeEvents(s3)[2];
    const r3 = PV.erase(s3, extra.id, { alphabet: [A, B, C], rand });
    assert(r3.completion, 'collection completes ABABAB');
    assert.equal(PV.totals(s3).bonuses, 1, 'exactly one bonus');
    assert(s3.invitation,
      'fresh invitation after collection-induced completion');
  }
}
{
  // Ignored invitation; the child invents a different pattern.
  const state = PV.createState();
  PV.ensureInvitation(state, { alphabet: [A, B], rand: () => 0.9 });
  const core = state.invitation.core.slice();
  const other = core[0] === A ? [B, A] : [A, B];
  // other[0] breaks the invitation prefix; build other x3. The
  // suffix may still match the invitation core partway, but a
  // spontaneous candidate takes priority and retires it.
  let completion = null;
  for (const stamp of [...other, ...other, ...other]) {
    const r = PV.recordWin(state, { stamp, eligible: true }, { alphabet: [A, B] });
    if (r.completion) completion = r.completion;
  }
  assert(completion, 'invented pattern can win');
  assert.equal(PV.totals(state).bonuses, 1, 'exactly one bonus');
  assertInvariants(state, 'invented');
}
{
  // Detector and generator succeed on the same repair: one bonus.
  const state = PV.createState();
  for (const stamp of [A, B, A, B, C, A, B]) {
    PV.recordWin(state, { stamp, eligible: true }, {});
  }
  // An invitation coexisting with the candidate (e.g. restored
  // state) must still pay only once when both would complete.
  state.invitation = { core: [A, B], offeredSeq: 0, eligibleAtOffer: 0 };
  // Active ABABCAB with candidate AB; erasing C makes ABABAB,
  // which is both a discovery completion and an invitation suffix.
  const extra = PV.activeEvents(state)[4];
  assert.equal(extra.stamp, C);
  const repaired = PV.erase(state, extra.id, {});
  assert(repaired.completion, 'repair completes');
  assert.equal(PV.totals(state).bonuses, 1, 'one bonus, one collection');
  assertInvariants(state, 'both-complete');
}
{
  // Generator feasibility across levels: valid, primitive,
  // attainable symbols only, length 2..4, no immediate repeat.
  const rand = lcg(1234);
  for (let level = 0; level <= 3; level++) {
    const state = PV.createState();
    state.generatedLevel = level;
    let lastKey = null;
    for (let i = 0; i < 40; i++) {
      state.invitation = null;
      state.candidate = null;
      state.exploration = false;
      const invite = PV.ensureInvitation(state, { alphabet: [A, B], rand });
      assert(invite, 'level ' + level + ' invitation');
      assert(PV.isValidCore(invite.core), 'generated core valid: ' + invite.core);
      assert(invite.core.length >= 2 && invite.core.length <= 4,
        'generated core length 2..4');
      assert(invite.core.every(s => s === A || s === B),
        'generated core uses only sustainably attainable stamps');
      const key = invite.core.join(',');
      assert.notEqual(key, lastKey, 'no immediate repeated invitation');
      lastKey = key;
    }
  }
  const noAlphabet = PV.createState();
  assert.equal(PV.ensureInvitation(noAlphabet, { alphabet: [A] }), null,
    'one symbol cannot invite a pattern');
  assert.equal(PV.ensureInvitation(noAlphabet, { alphabet: [] }), null);
}

// ---- unavailable expected stamp, meaningful alternatives ----
{
  // ABAB, expected A, only B/C offered; chosen C stays eligible.
  const { state } = play([A, B, A, B]);
  assert.equal(PV.candidateInfo(state).expectedNext, A);
  const r = PV.recordWin(state, { stamp: C, eligible: true }, {});
  assert(!r.completion, 'no bonus for an inexact sequence');
  assert.deepEqual(activeStamps(state), [A, B, A, B, C],
    'chosen C enters active history, not the collected groups');
  assert.equal(PV.candidateInfo(state).expectedNext, A,
    'guidance continuation remains identified while mismatch is retained');
  assertInvariants(state, 'unavailable-expected');
}
{
  // Alternative discovery: ABAB then choosing C,B,C,B,C completes
  // BCBCBC (the last B of the old attempt plus the new choices) —
  // the earliest valid completion wins, no need to restore AB.
  const { state, results } = play([A, B, A, B, C, B, C, B, C, B]);
  const t = PV.totals(state);
  assert.equal(t.bonuses, 1, 'alternative pattern earns one bonus');
  assert.deepEqual(results[8].completion.core, [B, C], 'BC core completes first');
  assert.equal(t.total, 11);
  assert.equal(t.collected, 10, 'old prefix banked, attempt + bonus collected');
  assert.deepEqual(activeStamps(state), [B], 'the final chosen B starts fresh');
  assertInvariants(state, 'alternative-discovery');
}

// ---- forced / non-chosen wins bank directly, pattern freezes ----
{
  const { state } = play([A, B, A, B]);
  const before = activeStamps(state);
  for (const stamp of ['power', 'transfer', B]) {
    const r = PV.recordWin(state, { stamp, eligible: false }, {});
    assert(!r.completion);
    assert.deepEqual(activeStamps(state), before,
      stamp + ' does not advance or break the pattern');
  }
  const t = PV.totals(state);
  assert.deepEqual([t.total, t.collected, t.active], [7, 3, 4]);
  // Resume: the original attempt still completes.
  PV.recordWin(state, { stamp: A, eligible: true }, {});
  const done = PV.recordWin(state, { stamp: B, eligible: true }, {});
  assert(done.completion, 'attempt resumes after forced interruption');
  assert.equal(PV.totals(state).bonuses, 1);
  assertInvariants(state, 'forced');
}

// ---- eraser repair ----
{
  // Concrete fixture: ABABB -> erase final B -> ABAB -> A, B -> bonus.
  const { state } = play([A, B, A, B, B]);
  const totalBefore = PV.totals(state).total;
  const last = PV.activeEvents(state).at(-1);
  const erased = PV.erase(state, last.id, {});
  assert.equal(erased.erasedId, last.id);
  assert.equal(PV.totals(state).total, totalBefore, 'erase preserves the win');
  assert.deepEqual(activeStamps(state), [A, B, A, B], 'sequence compacts');
  PV.recordWin(state, { stamp: A, eligible: true }, {});
  const done = PV.recordWin(state, { stamp: B, eligible: true }, {});
  assert(done.completion, 'repaired pattern earns its bonus');
  assert.equal(PV.totals(state).bonuses, 1);
}
for (const index of [0, 2, 4]) {
  const { state } = play([A, B, A, B, C]);
  const target = PV.activeEvents(state)[index];
  const totalBefore = PV.totals(state).total;
  PV.erase(state, target.id, {});
  assert.equal(PV.totals(state).total, totalBefore,
    'erase at ' + index + ' preserves total');
  assert.equal(PV.activeEvents(state).length, 4);
  assert(!activeStamps(state).includes(undefined));
  const again = PV.erase(state, target.id, {});
  assert.equal(again.erasedId, null, 'collected stamps cannot be erased again');
  assertInvariants(state, 'erase-' + index);
}
{
  // Ignoring repair does not expire guidance by age; wins are
  // preserved and a future valid pattern can still emerge.
  const { state } = play([A, B, A, B, C, C, C, C]);
  assert(PV.candidateInfo(state), 'candidate guidance does not expire by age');
  assert.equal(PV.totals(state).total, 8, 'all wins preserved');
  let completion = null;
  for (const stamp of [A, B, A, B, A, B]) {
    const r = PV.recordWin(state, { stamp, eligible: true }, {});
    if (r.completion) completion = r.completion;
  }
  assert(completion, 'future pattern emerges without expiration');
  assertInvariants(state, 'stale-retire');
}

// ---- bounded history + denomination crossings ----
{
  const rand = lcg(77);
  const state = PV.createState();
  const stamps = [A, B, C];
  for (let i = 0; i < 1250; i++) {
    const roll = rand();
    if (roll < 0.08 && PV.activeEvents(state).length) {
      const active = PV.activeEvents(state);
      PV.erase(state, active[Math.floor(rand() * active.length)].id,
        { alphabet: [A, B], rand });
    } else if (roll < 0.16) {
      PV.recordWin(state, { stamp: 'power', eligible: false }, {});
    } else {
      PV.recordWin(state,
        { stamp: stamps[Math.floor(rand() * stamps.length)], eligible: true },
        { alphabet: [A, B], rand });
    }
    assertInvariants(state, 'property step ' + i);
  }
  assert(PV.totals(state).total > 300, 'property run accumulated wins');
}
for (const target of [5, 10, 50, 100]) {
  const state = PV.migrateLegacy(Array(target - 1).fill(A));
  PV.recordWin(state, { stamp: B, eligible: false }, {});
  const t = PV.totals(state);
  assert.equal(t.collected, target);
  assert.deepEqual(t.denominations, Grouping.decompose(target),
    'denominations correct crossing ' + target);
}

// ---- migration, pending choice, session-shaped state ----
{
  const migrated = PV.migrateLegacy([A, B, 'power', C]);
  const t = PV.totals(migrated);
  assert.deepEqual([t.total, t.collected, t.active, t.bonuses], [4, 4, 0, 0],
    'legacy stamps migrate collected, no retroactive bonus');
  const restored = PV.normalizeState(
    JSON.parse(JSON.stringify(migrated)), [A]);
  assert.equal(PV.totals(restored).total, 4, 'persisted ledger restores');
  const garbage = PV.normalizeState({ events: 'nope' }, [A, B]);
  assert.equal(PV.totals(garbage).total, 2, 'garbage state falls back to legacy');
  const state = PV.createState();
  PV.setPendingChoice(state,
    { stamp: B, mode: 'normal', a: 27, b: 8, operation: 'addition' });
  assert(PV.pendingMatches(state, 'addition', 27, 8, B), 'planned problem matches');
  assert(!PV.pendingMatches(state, 'addition', 27, 8, A),
    'fallback stamp does not match the advertised choice');
  assert(!PV.pendingMatches(state, 'cancellation', 27, 8, B),
    'pending choice is operation-scoped');
  PV.recordWin(state, { stamp: B, eligible: true }, {});
  assert.equal(state.pendingChoice, null, 'pending choice consumed by the win');
}

// ---- adversarial-review regressions ----
{
  // Prefix stamps are not banked at recognition: an alternative
  // attempt stays repairable.
  const { state } = play([C, A, C, A, B, A, B]);
  assert.deepEqual(activeStamps(state), [C, A, C, A, B, A, B],
    'older alternative attempt is preserved, not banked');
  assert.equal(PV.totals(state).collected, 0);
  // Erasing the later candidate's stamps re-recognizes the first.
  for (const event of PV.activeEvents(state).slice(4)) {
    PV.erase(state, event.id, {});
  }
  assert.deepEqual(PV.candidateInfo(state).core, [C, A],
    'first attempt is recognized again after repair');
}
{
  // Normalize repairs impossible stored states and adopts
  // rollback-appended collection wins.
  const raw = PV.createState();
  raw.events = [
    { id: 'v1', seq: 1, stamp: 'pattern', kind: 'bonus', status: 'active', eligible: true },
    { id: 'v2', seq: 2, stamp: A, kind: 'arithmetic', status: 'active', eligible: false },
    ...Array.from({ length: 25 }, (_, i) => ({
      id: 'v' + (i + 3), seq: i + 3, stamp: B, kind: 'arithmetic',
      status: 'active', eligible: true
    }))
  ];
  raw.nextSeq = 28;
  const restored = PV.normalizeState(raw, ['pattern', A, C]);
  const t = PV.totals(restored);
  assert(t.active <= PV.MAX_ACTIVE, 'active bound enforced on load');
  assert.equal(restored.events[0].status, 'collected', 'bonus always collected');
  assert.equal(restored.events[1].status, 'collected',
    'ineligible win never sits in the eligible sequence');
  assert.equal(t.total, 28, 'rollback-appended win adopted, none lost');
  assertInvariants(restored, 'normalize-repair');
}

// ---- truthful category planning (shared stamp classification) ----
// Range-aware planning: every migrated range (Easy 2-20 included)
// offers both genuine categories when star+regroup are attainable
// in it; chest is an ordinary-distribution Super problem, never a
// genuine category and never a substitute for a missing one;
// gentle (Aliya) offers none; a range attaining only one genuine
// category suspends invitations for that operation.
{
  const sandbox = { window: { location: { pathname: '/test/', search: '' },
    addEventListener() {}, sessionStorage: { getItem: () => null, setItem() {} } },
    console, URLSearchParams, setTimeout, Promise };
  sandbox.window.window = sandbox.window;
  sandbox.self = sandbox.window;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync('quest-range.js', 'utf8'), sandbox);
  vm.runInContext(fs.readFileSync('pattern-victories.js', 'utf8'), sandbox);
  vm.runInContext(fs.readFileSync('power-of-ten.js', 'utf8'), sandbox);
  const P = sandbox.window.PowerOfTen;
  const QR = sandbox.window.QuestRange;
  function hasRegrouping(op, a, b) {
    while (a || b) {
      if (op === 'addition' ? a % 10 + b % 10 >= 10 : a % 10 < b % 10) return true;
      a = Math.floor(a / 10); b = Math.floor(b / 10);
    }
    return false;
  }
  for (const op of ['addition', 'cancellation']) {
    for (const [name, range] of Object.entries(RANGES)) {
      const rand = lcg(op === 'addition' ? 31 : 37);
      assert.deepEqual([...P.patternCategories(op, range, false)], [A, B],
        op + ' ' + name + ' range offers both genuine categories');
      assert.deepEqual([...QR.patternCategories(op, range)], [A, B],
        op + ' ' + name + ' QuestRange agrees');
      assert(!P.patternCategories(op, range, false).includes(C),
        'chest is never a genuine category');
      assert.deepEqual([...P.patternCategories(op, range, true)], [],
        op + ' ' + name + ' gentle profile has no pattern alphabet');
      for (const stamp of [A, B]) {
        for (let i = 0; i < 120; i++) {
          const planned = P.planCategoryProblem(op, range, stamp, { rand });
          assert(planned, op + ' ' + name + ' plans a ' + stamp + ' problem');
          assert.equal(P.stampFor(op, planned.a, planned.b, 'ordinary'), stamp,
            op + ' planned ' + stamp + ' really earns it: ' +
            planned.a + ',' + planned.b);
          assert(planned.a >= range.lower && planned.a <= range.upper &&
            planned.b >= range.lower && planned.b <= range.upper,
            op + ' ' + name + ' operands inside the configured range');
          if (op === 'cancellation') assert(planned.a >= planned.b);
          if (stamp === A) {
            assert(!hasRegrouping(op, planned.a, planned.b),
              'planned star keeps the no-regrouping constraint');
          }
        }
      }
      const chest = P.planCategoryProblem(op, range, C, { rand });
      assert(chest, 'chest (Super) problem planned from ordinary distribution');
      assert(chest.a >= range.lower && chest.a <= range.upper &&
        chest.b >= range.lower && chest.b <= range.upper,
        'chest operands inside the configured range');
    }
    // Only one genuine category attainable: invitations suspend,
    // the missing category plans nothing, chest cannot rescue it.
    const starOnly = { lower: 2, upper: 3 };
    assert.deepEqual([...P.patternCategories(op, starOnly, false)], [],
      op + ' star-only range suspends pattern categories');
    assert.deepEqual([...QR.attainableCategories(op, starOnly)], [A],
      op + ' star-only range attains star alone');
    assert.equal(P.planCategoryProblem(op, starOnly, B, { rand: lcg(1) }), null,
      op + ' star-only range never plans a regrouping category');
    assert(P.planCategoryProblem(op, starOnly, C, { rand: lcg(1) }),
      op + ' chest still plans an ordinary problem, without ' +
      'counting as the missing category');
  }
  // Regroup-only range (9+9): likewise suspended, no star planned.
  assert.deepEqual(
    [...P.patternCategories('addition', { lower: 9, upper: 9 }, false)], [],
    'regroup-only range suspends pattern categories');
  assert.equal(P.planCategoryProblem('addition', { lower: 9, upper: 9 }, A,
    { rand: lcg(1) }), null, 'regroup-only range never plans a star');
}

// ---- DOM integration: real choices in both quests ----
function patternSeed(active, options) {
  const opts = options || {};
  const state = PV.createState();
  for (const stamp of opts.collected || []) {
    PV.recordWin(state, { stamp, eligible: false }, {});
  }
  for (const stamp of active || []) {
    PV.recordWin(state, { stamp, eligible: true }, {});
  }
  state.invitation = opts.invitation || null;
  state.exploration = opts.exploration !== undefined ? opts.exploration
    : !opts.invitation && opts.cooldown !== 0;
  state.explorationResponsive = !!opts.explorationResponsive;
  return state;
}
function boot(quest, options) {
  const opts = options || {};
  const html = fs.readFileSync(quest + '-quest.html', 'utf8');
  const path = opts.path || '/test/';
  /* URLs carry only the theme. Parent configuration and the
   * committed exercise are seeded through the real storage
   * surfaces: v2 config (guided+free, independent answers on
   * unless a case tests them off, and a range covering the seeded problem),
   * pinned to the single operation this suite exercises (the
   * mixed-operation journey is unified-quest.test.cjs), plus a
   * session whose Power cadence is parked at dueIn 99 unless a
   * case sets dueIn/obligation. The default boot is a specific
   * already-committed problem with mode null, which resumes
   * directly as normal; problem: null boots at the entry/continuation banner
   * with nothing active; an obligation boots at the mandatory
   * Power/transfer continuation. */
  const theme = opts.theme || 'cars';
  const range = opts.range || RANGES.medium;
  const dom = new JSDOM(html, {
    url: 'https://example.org' + path + quest + '-quest.html?theme=' + theme,
    runScripts: 'outside-only', pretendToBeVisual: true
  });
  const w = dom.window, d = w.document;
  Object.defineProperty(d, 'readyState', { value: 'complete' });
  w.matchMedia = () => ({ matches: opts.reduced !== false });
  // Virtual time at production durations (no timer cap): waitFor
  // advances this boot's clock until the expected state is reached.
  const vt = installVirtualTime(w); activeVt = vt;
  w.SpeechSynthesisUtterance = function () {};
  w.speechSynthesis = { getVoices: () => [], cancel() {},
    speak: u => queueMicrotask(() => u.onend && u.onend()) };
  w.HTMLElement.prototype.animate = function () { return { finished: Promise.resolve() }; };
  // Mirror the first-paint inline profile resolution: one profile.
  w.__questProfile = 'default';
  const session = opts.session || startSession(patternSeed([]), 0);
  if (opts.dueIn !== undefined) session.dueIn = opts.dueIn;
  if (opts.obligation) {
    session.journey = { sessionId: 'seed', nextId: 10, active: null,
      obligation: opts.obligation, reservation: null,
      presentation: null, reservationOperation: null };
  }
  let active = null;
  if (opts.active !== undefined) {
    active = opts.active;
  } else if (!opts.obligation && opts.problem !== null) {
    const problem = opts.problem ||
      (quest === 'addition' ? { a: 47, b: 26 } : { a: 44, b: 27 });
    active = { operation: quest, a: problem.a, b: problem.b,
      mode: opts.mode !== undefined ? opts.mode : 'normal' };
  }
  seedQuest(w, { path, quest, range,
    independentAnswers: opts.independentAnswers !== false,
    session, sessionKey: opts.sessionKey,
    active: active || undefined });
  for (const script of d.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (filename !== 'release-check.js') w.eval(fs.readFileSync(filename, 'utf8'));
  }
  return { dom, w, d, quest, vt, close: () => dom.window.close() };
}
let activeVt = null;
async function waitFor(predicate, label) {
  for (let i = 0; i < 6000; i++) { // bounded: 300 virtual seconds
    if (predicate()) return;
    await activeVt.advance(25);
  }
  assert.fail('did not reach expected state: ' + (label || ''));
}
function operands(game) {
  return [Number(game.d.querySelector('#eq-a').textContent),
    Number(game.d.querySelector('#eq-b').textContent)];
}
async function solveByGuess(game, waitForCharacter = true) {
  const { d } = game;
  const [a, b] = operands(game);
  const answer = game.quest === 'addition' ? a + b : a - b;
  if (d.querySelector('#keypad-sheet').hidden) {
    await waitFor(() => !d.querySelector('#i-know').disabled);
    d.querySelector('#i-know').click();
  }
  for (const digit of String(answer)) {
    d.querySelector('.keypad-key[data-digit="' + digit + '"]').click();
  }
  d.querySelector('.keypad-key[data-digit="ok"]').click();
  await waitFor(() => d.body.dataset.phase === 'complete', 'problem complete');
  if (waitForCharacter && sessionOf(game)?.journey?.presentation?.celebration === 'character') {
    await waitFor(() => !sessionOf(game).journey.presentation, 'character celebration settles');
  }
  return [a, b];
}
async function solveByMoves(game) {
  const { d } = game;
  for (let i = 0; i < 60 && d.body.dataset.phase !== 'complete'; i++) {
    await waitFor(() =>
      d.querySelectorAll('.choice-btn:not(:disabled)').length ||
      d.body.dataset.phase === 'complete', 'move available');
    const available = [...d.querySelectorAll('.choice-btn:not(:disabled)')];
    if (available.length) available.at(-1).click();
  }
  assert.equal(d.body.dataset.phase, 'complete', 'solved by moves');
}
function choiceButton(game, stamp) {
  return game.d.querySelector(
    '#celebrate-banner button[data-pattern-stamp="' + stamp + '"]');
}
/* Arithmetic review: once the celebration settles, the completed
 * math stays with earned history only and one Next; tapping it is
 * the explicit transition into the pattern-only choice view. */
async function advanceReview(game) {
  await waitFor(() => {
    const r = game.d.querySelector('#review-next');
    const anyChoice = [...game.d.querySelectorAll(
      '#celebrate-banner button[data-pattern-stamp]')]
      .some(b => !b.hidden && !b.disabled);
    const cont = game.d.querySelector('#new-mystery');
    return (r && !r.hidden && !r.disabled) || anyChoice ||
      (cont && !cont.hidden && !cont.disabled);
  }, 'review Next or choices ready');
  const r = game.d.querySelector('#review-next');
  if (r && !r.hidden && !r.disabled) { r.click(); return true; }
  return false;
}
async function chooseAndSolve(game, stamp) {
  await advanceReview(game);
  await waitFor(() => choiceButton(game, stamp) && !choiceButton(game, stamp).disabled, 'celebration releases choice');
  const button = choiceButton(game, stamp);
  assert(button && !button.hidden && !button.disabled,
    stamp + ' choice is offered at the banner');
  assert(button.querySelector('.victory-token.stamp-' + stamp),
    stamp + ' choice carries identical stamp art');
  button.click();
  await waitFor(() => game.d.body.dataset.phase !== 'complete', 'next problem started');
  const [a, b] = operands(game);
  if (stamp === A || stamp === B) {
    assert.equal(game.w.PowerOfTen.stampFor(game.quest, a, b, 'ordinary'), stamp,
      'the started problem really earns the advertised ' + stamp + ' stamp');
  }
  await solveByGuess(game);
}
function shelf(game) { return game.d.querySelector('.victory-shelf'); }
/* Record fusion stage transitions (size:phase) as the sequencer
 * drives them, so tests assert order, not just final state. */
function recordFusion(game) {
  const seen = [];
  const el = shelf(game);
  const push = () => {
    const key = el.dataset.fusionSize + ':' + el.dataset.fusionPhase;
    if (el.dataset.fusionPhase && seen[seen.length - 1] !== key) {
      seen.push(key);
    }
  };
  const observer = new game.w.MutationObserver(push);
  observer.observe(el, { attributes: true,
    attributeFilter: ['data-fusion-phase', 'data-fusion-size'] });
  return { seen, stop: () => observer.disconnect() };
}
function sessionOf(game, key) {
  return JSON.parse(game.w.sessionStorage.getItem(key ||
    'counting-worlds:quest-profile:/test/:default'));
}
function startSession(pattern, wins) {
  return { wins: wins || 0, powerCount: 0, dueIn: 99, interval: 6,
    pending: false, sincePower: 99,
    collection: PV.collectedEvents(pattern).map(e => e.stamp),
    pattern };
}

(async () => {
  // End-to-end discovery through real banner choices, both quests:
  // deliberately alternate regroup/star six times -> ABABAB + bonus.
  for (const quest of ['addition', 'cancellation']) {
    const game = boot(quest, { session: startSession(patternSeed([]), 0) });
    try {
      await solveByGuess(game);
      assert.equal(shelf(game).dataset.total, '1', quest + ': first win banks');
      assert.equal(shelf(game).dataset.active, '0');
      // Review first: no fork/prompt/selectable stamps compete with
      // the completed arithmetic until Next is tapped.
      await waitFor(() => {
        const r = game.d.querySelector('#review-next');
        return r && !r.hidden && !r.disabled;
      }, quest + ': review Next ready');
      assert(shelf(game).querySelector('.pattern-fork').hidden,
        quest + ': fork hidden during arithmetic review');
      assert(game.d.querySelector('.pattern-prompt').hidden,
        quest + ': no What comes next during arithmetic review');
      assert([A, B, C].every(s => choiceButton(game, s).disabled),
        quest + ': stamp choices not selectable during review');
      assert(!game.d.body.classList.contains('pattern-entry'),
        quest + ': completed board not concealed during review');
      await advanceReview(game);
      assert(game.d.body.classList.contains('pattern-entry'),
        quest + ': Next enters the pattern-only view');
      assert(choiceButton(game, A) && choiceButton(game, B) && choiceButton(game, C),
        quest + ': star, regroup and chest choices all offered');
      assert(!shelf(game).querySelector('.pattern-fork').hidden,
        quest + ': fork from the future holes to the genuine choices (exploration)');
      assert.equal(shelf(game).dataset.presentation, 'exploration',
        quest + ': exploration with future slots');
      assert.equal(shelf(game).querySelectorAll('.pattern-empty').length, 2,
        quest + ': two replenishing future slots');
      assert(!shelf(game).querySelector('.pattern-bonus-target'),
        quest + ': no bonus target with nothing underway');
      const sequence = [B, A, B, A];
      for (const stamp of sequence) await chooseAndSolve(game, stamp);
      assert.equal(shelf(game).dataset.active, '4', quest + ': ABAB active');
      assert.equal(shelf(game).querySelector('.pattern-active').dataset.candidate,
        B + ',' + A, quest + ': candidate recognized after two units');
      assert.equal(shelf(game).querySelectorAll('.pattern-empty').length, 2,
        quest + ': neutral empty third unit, no answer shown');
      assert.equal(shelf(game).querySelectorAll('.pattern-example').length, 4,
        quest + ': two dimmed example units before earned stamps');
      assert.equal(shelf(game).querySelectorAll('.pattern-unit').length, 5,
        quest + ': example, earned and future units grouped');
      await advanceReview(game);
      assert(!shelf(game).querySelector('.pattern-fork').hidden,
        quest + ': fork appears with a recognized continuation');
      assert.equal(shelf(game).dataset.presentation, 'recognized');
      await chooseAndSolve(game, B);
      assert.equal(shelf(game).dataset.total, '6', quest + ': no bonus at five');
      await chooseAndSolve(game, A);
      assert.equal(shelf(game).dataset.total, '8',
        quest + ': 1 banked + 6 pattern wins + 1 bonus');
      assert.equal(shelf(game).dataset.collected, '8');
      assert.equal(shelf(game).dataset.active, '0');
      assert(shelf(game).querySelector('.pattern-completion .stamp-pattern'),
        quest + ': rosette bonus stamp shown with the completed pattern');
      const session = sessionOf(game);
      assert.equal(session.wins, 7, quest + ': cadence counts arithmetic only');
      assert.equal(session.pattern.events.filter(e => e.kind === 'bonus').length, 1,
        quest + ': exactly one bonus event');
      // First pick of the next cycle is guided: once the
      // completion beat settles, a fresh optional pattern is
      // presented with the continuation choices — never an
      // unguided first selection after completing a pattern.
      await advanceReview(game);
      await waitFor(() => shelf(game).dataset.presentation === 'invitation',
        quest + ': fresh invitation after spontaneous completion');
      assert(shelf(game).querySelector('.pattern-invitation .pattern-example'),
        quest + ': optional pattern examples visible before first pick');
      assert(!shelf(game).querySelector('.pattern-fork').hidden,
        quest + ': fork from future holes to truthful choices');
      assert(choiceButton(game, A) && choiceButton(game, B),
        quest + ': truthful stamp choices for the new pattern');
    } finally { game.close(); }
  }

  // Generated invitation through real choices: two matching wins.
  {
    const pattern = patternSeed([], {
      invitation: { core: [A, B], offeredSeq: 0, eligibleAtOffer: 0 }, cooldown: 0
    });
    const game = boot('addition', { session: startSession(pattern, 0) });
    try {
      await solveByGuess(game);
      await advanceReview(game);
      assert(shelf(game).querySelector('.pattern-invitation'),
        'invitation examples shown');
      assert.equal(shelf(game).querySelectorAll('.pattern-example').length, 4);
      await chooseAndSolve(game, A);
      assert.equal(shelf(game).dataset.total, '2', 'no bonus after one continuation stamp');
      await chooseAndSolve(game, B);
      assert.equal(shelf(game).dataset.total, '4',
        'banked first win + two continuation wins + one bonus');
      assert.equal(sessionOf(game).wins, 3, 'bonus never invokes cadence');
      await advanceReview(game);
      await waitFor(() => shelf(game).dataset.presentation === 'invitation',
        'fresh invitation after generated completion');
      assert(shelf(game).querySelector('.pattern-invitation .pattern-example'),
        'next optional pattern visible before first pick');
      assert.equal(sessionOf(game).pattern.events
        .filter(e => e.kind === 'bonus').length, 1,
        'still exactly one bonus');
    } finally { game.close(); }
  }

  // Eraser repair in the real UI: ABABB -> erase extra B -> A, B.
  {
    const game = boot('addition', {
      session: startSession(patternSeed([A, B, A, B, B]), 5)
    });
    try {
      await solveByGuess(game);
      assert.equal(shelf(game).dataset.total, '6');
      assert.equal(shelf(game).dataset.active, '5');
      await advanceReview(game);
      const eraser = shelf(game).querySelector('.pattern-eraser');
      assert(eraser, 'pickup mitten offered beside the active row');
      assert(eraser.querySelector(
        'use[href="#lt-controls-pattern-pickup-mitten"]'),
        'the mitten is the supplied pickup artwork');
      assert.equal(eraser.getAttribute('aria-label'),
        'Undo: tap a stamp to undo it and collect it',
        'accessible name explains Undo then tap a stamp');
      assert.equal(eraser.querySelector('.undo-label').textContent,
        'Undo', 'visible integrated label says Undo');
      assert.equal(eraser.querySelector('.undo-label')
        .getAttribute('aria-hidden'), 'true',
        'visible label does not duplicate descriptive aria-label');
      assert.equal(eraser.getAttribute('aria-pressed'), 'false',
        'pickup starts unarmed');
      const stampIcons = [...shelf(game)
        .querySelectorAll('.pattern-token use')].map(u =>
          u.getAttribute('href'));
      assert(stampIcons.includes('#lt-victories-star') &&
        stampIcons.includes('#lt-victories-regroup'),
        'active stamps render the supplied victory artwork');
      eraser.click();
      assert.match(shelf(game).querySelector('.pattern-eraser')
        .getAttribute('aria-label'), /Undo ready/,
        'armed label explains Undo');
      assert.equal(shelf(game).querySelector('.pattern-eraser')
        .getAttribute('aria-pressed'), 'true', 'armed state is obvious');
      const tokens = [...shelf(game).querySelectorAll('.pattern-token')];
      tokens.at(-1).click();
      assert.equal(shelf(game).dataset.total, '6', 'pickup preserves the total');
      assert.equal(shelf(game).dataset.active, '4', 'extra stamp collected');
      assert.equal(shelf(game).dataset.collected, '2');
      await chooseAndSolve(game, A);
      await chooseAndSolve(game, B);
      assert.equal(shelf(game).dataset.total, '9',
        'repaired pattern: 8 arithmetic wins + 1 bonus');
      assert.equal(shelf(game).dataset.active, '0');
    } finally { game.close(); }
  }

  // Genuine choices become reservations while Power and transfer stay mandatory.
  for (const quest of ['addition', 'cancellation']) {
    const game = boot(quest, {
      dueIn: 1, // this win makes Power due
      range: { lower: 0, upper: 50 }, // Power-feasible (medium 10-50 defers)
      session: startSession(patternSeed([A, B, A, B]), 4)
    });
    try {
      await solveByGuess(game);
      const next = game.d.querySelector('#new-mystery');
      const banner = game.d.querySelector('#celebrate-banner');
      const home = game.d.querySelector('[data-quest-banner-home]');
      const strip = game.d.querySelector('#quest-pattern-strip');
      const panel = game.d.querySelector('.power-ten');
      assert.equal(banner.parentNode, home);
      await advanceReview(game);
      const chosen = choiceButton(game, B);
      assert(chosen && !chosen.disabled);
      assert.equal(shelf(game).dataset.active, '4');
      chosen.click();
      await waitFor(() => !panel.hidden);
      assert.equal(panel.nextElementSibling, banner, 'the banner follows the lesson');
      assert(!strip.hidden, 'the active pattern remains visible during Power');
      assert(!home.contains(strip), 'the pattern occupies its own space');
      const reserved = sessionOf(game).journey.reservation;
      assert.equal(reserved.stamp, B);
      const spec = game.w.PowerOfTen.plan(quest, ...operands(game));
      const pick = v => [...game.d.querySelectorAll('.power-ten-choices button')]
        .find(n => n.dataset.value === String(v)).click();
      await waitFor(() => game.d.querySelector('.power-ten').dataset.beat === 'question1');
      pick(spec.distance);
      await waitFor(() => game.d.querySelector('.power-ten').dataset.beat === 'question2');
      pick(spec.remainder);
      await waitFor(() => !next.hidden && !next.disabled, 'Power celebration releases transfer');
      assert.deepEqual(sessionOf(game).journey.reservation, reserved);
      next.click();
      assert.equal(banner.parentNode, home, 'transfer restores the ordinary banner home');
      assert(panel.hidden && !strip.hidden);
      await solveByGuess(game);
      assert.equal(shelf(game).dataset.active, '4', 'forced stamps bank directly');
      assert.deepEqual(sessionOf(game).journey.reservation, reserved);
      await advanceReview(game);
      next.click();
      assert.deepEqual(operands(game), [reserved.a, reserved.b]);
      assert.equal(banner.parentNode, home, 'reserved mystery uses the ordinary banner home');
      assert(strip.querySelector('.pattern-pending-preview'), 'the reserved pattern preview returns');
      await solveByGuess(game);
      assert.equal(sessionOf(game).journey.reservation, null);
      assert.equal(sessionOf(game).wins, 8);
      assert.equal(sessionOf(game).pattern.events.filter(e => e.kind === 'bonus').length, 0);
    } finally { game.close(); }
  }

  // Entry/resume with Power pending presents Power itself —
  // navigation is not a bypass. Both quests, both environments.
  for (const [quest, path, key] of [
    ['addition', '/test/', 'counting-worlds:quest-profile:/test/:default'],
    ['cancellation', '/test/', 'counting-worlds:quest-profile:/test/:default'],
    ['addition', '/', 'counting-worlds:quest-profile:/:default']
  ]) {
    const session = startSession(patternSeed([A, B]), 2);
    const game = boot(quest, {
      path, session, sessionKey: key,
      obligation: { kind: 'power', operation: quest,
        problem: { operation: quest,
          ...(quest === 'cancellation' ? { a: 31, b: 3 } : { a: 27, b: 8 }) } }
    });
    try {
      const nm = game.d.querySelector('#new-mystery');
      assert.equal(nm.dataset.powerNext, 'true',
        quest + path + ': entry presents the pending Power Mystery');
      assert(!nm.hidden && !nm.disabled &&
        (nm.textContent.includes('Next') || !!nm.dataset.patternStamp),
        quest + path + ': Power is the entry continuation');
      assert.equal(game.d.querySelector('#mode-picker'), null,
        quest + path + ': no mode picker bypass on entry');
      assert(!game.d.querySelector('.power-ordinary-instead') &&
        !game.d.querySelector('[data-power-exit]'),
        quest + path + ': no bypass controls on entry');
      nm.click();
      await waitFor(() => !game.d.querySelector('.power-ten').hidden,
        quest + path + ': entry Power starts the lesson');
    } finally { game.close(); }
  }

  // Pattern completion on a Power-triggering win: the FULL
  // celebration (dance, rosette, collapse, fusion, seasonal)
  // finishes before Power Mystery is presented. Both quests,
  // spontaneous and generated completions.
  for (const quest of ['addition', 'cancellation']) {
    const pattern = patternSeed([B, A, B, A, B]);
    const session = startSession(pattern, 5);
    session.dueIn = 2; // banked win, then completion win triggers Power
    const game = boot(quest, { session, range: { lower: 0, upper: 50 } });
    try {
      await solveByGuess(game); // banks; dueIn 2 -> 1
      await advanceReview(game);
      const btn = choiceButton(game, A);
      assert(btn && !btn.hidden && !btn.disabled, quest + ': completing choice offered');
      btn.click();
      await waitFor(() => game.d.body.dataset.phase !== 'complete',
        quest + ': completing problem started');
      await solveByGuess(game); // completes BABABA + Power due
      const nm = game.d.querySelector('#new-mystery');
      assert(shelf(game).querySelector('.pattern-completion'),
        quest + ': completed pattern shown');
      assert(game.d.body.classList.contains('pattern-completion-gated'),
        quest + ': continuation gated during completion celebration');
      assert(nm.disabled, quest + ': Power button not live during the dance');
      assert(!game.d.querySelector('.power-ordinary-instead'),
        quest + ': no bypass beside the gated Power offer');
      nm.click(); // disabled: must be a no-op
      assert(game.d.querySelector('.power-ten').hidden,
        quest + ': Power does not preempt the celebration');
      await waitFor(() => !game.d.body.classList.contains('pattern-completion-gated'),
        quest + ': gate releases after full celebration');
      assert.equal(nm.dataset.powerNext, 'true',
        quest + ': Power presented only after celebration');
      await advanceReview(game);
      assert(!nm.disabled && nm.dataset.patternStamp,
        quest + ': reserve a mystery before mandatory Power');
      assert.equal(sessionOf(game).pattern.events
        .filter(e => e.kind === 'bonus').length, 1,
        quest + ': exactly one bonus');
      nm.click();
      await waitFor(() => !game.d.querySelector('.power-ten').hidden,
        quest + ': Power lesson starts after celebration');
      assert(!game.d.querySelector('[data-power-exit]'),
        quest + ': no lesson exit');
    } finally { game.close(); }
  }
  {
    // Generated completion + Power coincidence (addition).
    const pattern = patternSeed([A], {
      invitation: { core: [A, B], offeredSeq: 0, eligibleAtOffer: 0 },
      cooldown: 0
    });
    const session = startSession(pattern, 5);
    session.dueIn = 2;
    const game = boot('addition', { session, range: { lower: 0, upper: 50 } });
    try {
      await solveByGuess(game);
      await advanceReview(game);
      choiceButton(game, B).click();
      await waitFor(() => game.d.body.dataset.phase !== 'complete',
        'generated completing problem started');
      await solveByGuess(game);
      const nm = game.d.querySelector('#new-mystery');
      assert(game.d.body.classList.contains('pattern-completion-gated') &&
        nm.disabled, 'generated completion also gates Power');
      await waitFor(() => !game.d.body.classList.contains('pattern-completion-gated'),
        'gate releases after generated celebration');
      assert.equal(nm.dataset.powerNext, 'true',
        'Power after generated completion celebration');
      assert.equal(sessionOf(game).pattern.events
        .filter(e => e.kind === 'bonus').length, 1, 'one generated bonus');
    } finally { game.close(); }
  }

  // Super: solved hidden earns the chosen chest into the pattern;
  // peeking banks the fallback stamp and freezes the attempt.
  {
    const game = boot('addition', {
      session: startSession(patternSeed([A, B, A, B]), 4)
    });
    try {
      await solveByGuess(game);
      await chooseAndSolve(game, C);
      assert.equal(shelf(game).dataset.active, '5',
        'earned chest enters the active history');
      assert(shelf(game).querySelector('.pattern-token.stamp-chest'),
        'chest stamp in the active row');
      assert.equal(shelf(game).dataset.total, '6', 'no bonus for ABABC');
    } finally { game.close(); }
  }
  {
    const game = boot('addition', {
      session: startSession(patternSeed([A, B, A, B]), 4)
    });
    try {
      await solveByGuess(game);
      await advanceReview(game);
      const superButton = choiceButton(game, C);
      superButton.click();
      await waitFor(() => game.d.body.classList.contains('super-hidden'),
        'super problem hidden');
      game.d.querySelector('#super-peek-btn').click();
      await solveByGuess(game);
      assert.equal(shelf(game).dataset.active, '4',
        'peek fallback banks; pattern not corrupted');
      assert.equal(shelf(game).dataset.total, '6', 'the win still counts');
      assert(!shelf(game).querySelector('.pattern-token.stamp-chest'),
        'no falsely promised chest');
    } finally { game.close(); }
  }

  // Uniformity: the setup that used to be the gentle kid profile
  // (mermaids world, Easy range, small problem) now runs the full
  // standard journey — stamp tokens, pattern machinery, choices.
  {
    const game = boot('cancellation', {
      path: '/test/', theme: 'mermaids', range: RANGES.easy,
      problem: { a: 5, b: 3 },
      session: { wins: 0, powerCount: 0, dueIn: 4, interval: 10,
        pending: false, sincePower: 99, collection: [] }
    });
    try {
      await solveByMoves(game);
      assert.equal(shelf(game).dataset.total, '1');
      assert(!shelf(game).querySelector('.victory-token.stamp-shell'),
        'no shells any more: wins collect stamps');
      assert(shelf(game).querySelector('.victory-token'),
        'the win banks a token');
      assert(shelf(game).querySelector('.pattern-active, .pattern-empty, .pattern-token'),
        'pattern machinery present for every setup');
    } finally { game.close(); }
  }

  // Unplanned committed Super banks; eraser hides when forced.
  {
    const game = boot('addition', { mode: 'super', session: startSession(patternSeed([]), 0) });
    try {
      await solveByGuess(game);
      assert.equal(shelf(game).dataset.total, '1');
      assert.equal(shelf(game).dataset.active, '0',
        'unplanned chest was not a planned pattern choice; it banks');
      assert.equal(shelf(game).dataset.collected, '1');
    } finally { game.close(); }
  }
  {
    const game = boot('addition', {
      dueIn: 1, // this win makes Power due
      range: { lower: 0, upper: 50 },
      session: startSession(patternSeed([A, B, A, B]), 4)
    });
    try {
      await solveByGuess(game);
      assert(!shelf(game).querySelector('.pattern-eraser'),
        'eraser hidden while Power is offered (attempt frozen)');
      assert.equal(shelf(game).dataset.active, '4');
    } finally { game.close(); }
  }

  // ---- iteration 2 presentation contexts in the real UI ----
  {
    // Raw non-repeating history: truthful buttons, fork from the
    // trailing holes to the genuine choices, no bonus target, no
    // invented grouping.
    const game = boot('addition', {
      session: startSession(patternSeed([A, B, B]), 3)
    });
    try {
      await solveByGuess(game);
      await advanceReview(game);
      assert.equal(shelf(game).dataset.presentation, 'exploration');
      assert(!shelf(game).querySelector('.pattern-fork').hidden,
        'exploration fork: the picked stamp fills the next hole');
      assert(!shelf(game).querySelector('.pattern-bonus-target'));
      assert.equal(shelf(game).querySelectorAll('.pattern-empty').length, 2,
        'trailing future slots after earned history');
      assert(!shelf(game).querySelector('.pattern-unit'),
        'no invented brackets around raw history');
      assert.equal(shelf(game).querySelectorAll('.pattern-token').length, 3);
      assert(choiceButton(game, A) && choiceButton(game, B),
        'normal truthful stamp buttons remain');
    } finally { game.close(); }
  }
  {
    // ABA in the real UI: recognized at six, stacked-narrow units,
    // neutral empties, fork; completing earns exactly one bonus.
    const game = boot('addition', {
      session: startSession(patternSeed([A, B, A, A, B, A]), 6)
    });
    try {
      await solveByGuess(game);
      await advanceReview(game);
      assert.equal(shelf(game).dataset.presentation, 'recognized');
      assert.equal(shelf(game).querySelector('.pattern-active').dataset.candidate,
        [A, B, A].join(','), 'ABA candidate, not rejected as AB');
      assert(shelf(game).querySelector('.pattern-row.stacked-narrow'),
        'three-symbol units stack on portrait instead of squeezing');
      assert.equal(shelf(game).querySelectorAll('.pattern-empty').length, 3);
      assert(!shelf(game).querySelector('.pattern-fork').hidden);
      await chooseAndSolve(game, A);
      await chooseAndSolve(game, B);
      await chooseAndSolve(game, A);
      assert.equal(shelf(game).dataset.total, '11',
        '6 seeded + 1 banked + 3 continuation + 1 bonus');
      assert.equal(sessionOf(game).pattern.events
        .filter(e => e.kind === 'bonus').length, 1);
      const done = shelf(game).querySelector('.pattern-completion');
      assert(done, 'completion structure shown');
      assert.equal(done.querySelectorAll('.pattern-done-token').length, 9,
        'all three earned ABA units shown');
      assert(shelf(game).querySelector('.pattern-fork').hidden,
        'no branches from a completed continuation');
    } finally { game.close(); }
  }
  {
    // Mismatch: order preserved, recognizable prefix grouped,
    // mismatch outside any subgroup, no bonus target but a fork
    // to the genuine choices, eraser.
    const game = boot('addition', {
      session: startSession(patternSeed([A, B, A, B, B]), 5)
    });
    try {
      await solveByGuess(game);
      await advanceReview(game);
      assert.equal(shelf(game).dataset.presentation, 'mismatch');
      assert(!shelf(game).querySelector('.pattern-fork').hidden,
        'mismatch fork: a genuine choice fills the next hole');
      assert(!shelf(game).querySelector('.pattern-bonus-target'));
      assert.equal(shelf(game).querySelectorAll('.pattern-empty').length, 2,
        'generic future slots, no misleading completion prompt');
      const stamps = [...shelf(game).querySelectorAll('.pattern-token')]
        .map(el => el.dataset.stamp);
      assert.deepEqual(stamps, [A, B, A, B, B], 'actual order preserved');
      const remainderUnit = shelf(game)
        .querySelector('.incomplete-unit');
      assert(remainderUnit &&
        remainderUnit.querySelector('.pattern-token.stamp-' + B) &&
        remainderUnit.querySelector('.pattern-empty'),
        'mismatch grouped with its completing hole, no false subgroup');
      assert(!remainderUnit.querySelector('.pattern-subgroup'),
        'mismatch never subgrouped as a repetition');
      assert(shelf(game).querySelector('.pattern-eraser'),
        'eraser affordance offered');
    } finally { game.close(); }
  }
  {
    // Expected stamp unavailable (chest button not visible) while
    // star/regroup remain: only the bonus target hides; holes
    // stay active with a fork to the real choices, and a chosen
    // stamp still enters discovery through the next hole.
    const game = boot('addition', {
      session: startSession(patternSeed([C, A, C, A]), 4)
    });
    try {
      await solveByGuess(game);
      await advanceReview(game);
      assert.equal(shelf(game).dataset.presentation, 'recognized',
        'chest continuation recognized while chest is offered');
      const chest = choiceButton(game, C);
      chest.hidden = true;
      chest.disabled = true;
      // A meaningful rerender (eraser arm/disarm) re-derives from
      // the actual visible buttons without re-planning problems.
      const plannedBefore = JSON.stringify(
        game.w.PowerOfTen && sessionOf(game).pattern.pendingChoice);
      shelf(game).querySelector('.pattern-eraser').click();
      assert.equal(shelf(game).dataset.presentation, 'unavailable',
        'unavailable expected stamp hides only its bonus promise');
      assert(!shelf(game).querySelector('.pattern-fork').hidden,
        'fork still runs to the genuine choices');
      assert(!shelf(game).querySelector('.pattern-bonus-target'));
      assert(shelf(game).querySelector('.pattern-empty:not(.inactive)'),
        'completion slots stay active: a choice fills the hole');
      assert.equal(shelf(game).dataset.paused, 'false');
      assert(choiceButton(game, A) && choiceButton(game, B),
        'real choices remain, equally offered');
      shelf(game).querySelector('.pattern-eraser').click();
      void plannedBefore;
      await chooseAndSolve(game, B);
      assert.equal(shelf(game).dataset.active, '5',
        'chosen regroup stays eligible, not banked');
      assert.equal(shelf(game).dataset.total, '6', 'no bonus, no penalty');
    } finally { game.close(); }
  }
  {
    // No re-roll on resize/erase; one click starts the exact
    // planned problem; fast double-click starts only one.
    const game = boot('addition', {
      session: startSession(patternSeed([A, B, A, B]), 4)
    });
    try {
      await solveByGuess(game);
      await advanceReview(game);
      const planned = () => shelf(game).dataset.plannedChoices;
      const before = planned();
      game.w.dispatchEvent(new game.w.Event('resize'));
      game.w.dispatchEvent(new game.w.Event('orientationchange'));
      shelf(game).querySelector('.pattern-eraser').click();
      shelf(game).querySelector('.pattern-eraser').click();
      assert.equal(planned(), before,
        'resize/erase never re-randomize the offered choices');
      const star = choiceButton(game, A);
      star.click();
      star.click();
      await waitFor(() => game.d.body.dataset.phase !== 'complete',
        'exactly one next problem started');
      const pending = sessionOf(game).pattern.pendingChoice;
      assert(pending && pending.stamp === A, 'planned star recorded once');
      assert.deepEqual(operands(game), [pending.a, pending.b],
        'the started problem is the exact pre-drawn problem');
      await solveByGuess(game);
      assert.equal(shelf(game).dataset.active, '5',
        'one win recorded for the double-click');
      assert.equal(shelf(game).dataset.total, '6');
    } finally { game.close(); }
  }
  {
    // Transfer-next freeze, then exact pattern restoration when
    // true choices return (Power + transfer are consecutive by
    // design; both reward, neither advances the pattern).
    const pattern = patternSeed([A, B, A, B]);
    const session = startSession(pattern, 6);
    session.lastWinKind = 'power';
    session.lastCompleted = { operation: 'addition', a: 28, b: 3, stamp: 'power' };
    const game = boot('addition', { session,
      obligation: { kind: 'transfer', operation: 'addition',
        problem: { operation: 'addition', a: 38, b: 4 } } });
    try {
      // The banner after the Power win (transfer next) is the
      // forced step: shelf state is already derived that way.
      assert.equal(shelf(game).dataset.presentation, 'forced',
        'transfer step shows no invitation or fork');
      assert(shelf(game).querySelector('.pattern-fork').hidden);
      assert(!shelf(game).querySelector('.pattern-eraser'),
        'no eraser suggestion while forced');
      assert.equal(shelf(game).dataset.active, '4', 'attempt frozen exact');
      game.d.querySelector('#new-mystery').click();
      await solveByGuess(game);
      assert.equal(shelf(game).dataset.collected, '1',
        'transfer win collected directly');
      await advanceReview(game);
      assert.equal(shelf(game).dataset.presentation, 'recognized',
        'pattern view restored when true choices return');
      assert(!shelf(game).querySelector('.pattern-fork').hidden);
      assert.equal(shelf(game).dataset.active, '4',
        'exact earned sequence survived Power + transfer');
    } finally { game.close(); }
  }
  {
    // Empty shelf: a forced step with nothing underway has no
    // pattern content at all — no active area, a hidden prompt and
    // a hidden fork — so the shelf-hide rule in power-of-ten.css
    // removes the padded strip itself under the celebration. The
    // populated states above keep .pattern-active (and a visible
    // fork), so the same rule leaves them visible.
    const game = boot('addition', {
      session: startSession(patternSeed([]), 0),
      obligation: { kind: 'transfer', operation: 'addition',
        problem: { operation: 'addition', a: 38, b: 4 } } });
    try {
      assert.equal(shelf(game).dataset.presentation, 'forced');
      assert.equal(shelf(game).dataset.active, '0');
      assert(!shelf(game).querySelector('.pattern-active'),
        'empty state renders no pattern area');
      assert(game.d.querySelector('.pattern-prompt').hidden,
        'empty state prompt hidden');
      assert(shelf(game).querySelector('.pattern-fork').hidden,
        'empty state fork hidden');
      assert(!shelf(game).querySelector('.victory-bars, .victory-row'),
        'empty state has no legacy reward content');
      const css = fs.readFileSync(__dirname + '/power-of-ten.css', 'utf8');
      assert(css.includes('.victory-shelf:not(:has(.pattern-active))' +
        ':not(:has(.pattern-prompt:not([hidden])))' +
        ':not(:has(.pattern-fork:not([hidden])))' +
        ':not(:has(.victory-bars)):not(:has(.victory-row)) { display: none; }'),
        'shelf hides entirely when it has no visible content');
    } finally { game.close(); }
  }
  {
    // Generated invitation completion view: two ghost example
    // units retained, only the earned continuation counts.
    const pattern = patternSeed([], {
      invitation: { core: [A, B], offeredSeq: 0, eligibleAtOffer: 0 },
      cooldown: 0
    });
    const game = boot('cancellation', { session: startSession(pattern, 0) });
    try {
      await solveByGuess(game);
      await advanceReview(game);
      assert.equal(shelf(game).dataset.presentation, 'invitation');
      assert(!shelf(game).querySelector('.pattern-fork').hidden,
        'invitation fork to real choices');
      await chooseAndSolve(game, A);
      await chooseAndSolve(game, B);
      const done = shelf(game).querySelector('.pattern-completion');
      assert(done, 'invitation completion shown');
      assert.equal(done.querySelectorAll('.pattern-example').length, 4,
        'both unearned example units retained in the completion');
      assert.equal(done.querySelectorAll('.pattern-done-token').length, 2,
        'only the earned continuation is earned');
      assert(done.querySelector('.stamp-pattern'), 'rosette bonus shown');
      assert.equal(shelf(game).dataset.total, '4',
        'banked + two real wins + one bonus, never seven');
      assert(shelf(game).querySelector('.pattern-fork').hidden,
        'no fork during completion');
      await waitFor(() => game.d.querySelector(
        '.qc-stage.qc-pattern-stage.qc-playing'),
        'separate celebration display: pattern dances centre-stage');
      const stage = game.d.querySelector('.qc-pattern-stage');
      assert(!stage.querySelector('.qc-actor'),
        'no competing character on completion stage');
      assert.equal(stage.querySelectorAll('.qc-pattern-ghost').length, 2,
        'stage keeps example units ghosted');
      assert.equal(stage.querySelectorAll('.qc-pattern-unit').length, 3,
        'stage dances all three actual units');
    } finally { game.close(); }
  }
  {
    // Worked example choreography: 3 collected + 5 active = 8;
    // a banked win makes 9, the sixth active stamp completes
    // AB x3 and counts to 10 (two fives fuse into the ten tile
    // only after its individual one arrives), then the rosette
    // counts to 11. Row and counter lag at the before total
    // until each arrival — never double-shown, never grouped
    // before its regrouping animation.
    const pattern = patternSeed([A, B, A, B, A],
      { collected: [A, A, A] });
    const game = boot('addition', {
      session: startSession(pattern, 8), reduced: false
    });
    try {
      await solveByGuess(game);
      assert.equal(shelf(game).dataset.total, '9');
      assert.equal(shelf(game).dataset.collected, '4');
      assert.equal(shelf(game).dataset.active, '5');
      await chooseAndSolve(game, B);
      assert.equal(shelf(game).dataset.total, '11', 'committed total 11');
      assert.equal(shelf(game).dataset.collected, '11',
        'committed collected 11 immediately');
      assert.equal(shelf(game).dataset.presentationCollected, '9',
        'visual row lags at the before total until arrival');
      const done = shelf(game).querySelector('.pattern-completion');
      assert(done && done.querySelectorAll('.pattern-done-token').length === 6,
        'full AB x3 structure shown before collecting');
      /* One pattern, one dance (Matt, 2026-12-24): the completed
       * structure in the shelf is the accounting surface — stamps
       * transform and travel from it, the rosette reveals inside
       * it — but it is never outlined/shaken as a performance of
       * its own. The pattern's single dance is the separate
       * celebration stage that follows (asserted below). */
      const structure = shelf(game).querySelector('.pattern-completion');
      assert(structure, 'full structure shown before collecting');
      assert(!structure.classList.contains('celebrating-structure'),
        'shelf structure never celebrates — no first pattern dance');
      assert.equal(structure.dataset.celebrating, 'false',
        'structure celebration flag stays off');
      assert(!structure.classList.contains('transfer'),
        'no transfer before the rewards have travelled');
      assert(structure.querySelector('.pattern-plus-wrap'),
        'rosette space reserved inside the structure from the start');
      await waitFor(() => {
        const el = shelf(game).querySelector('.pattern-completion');
        return el && el.dataset.rosetteVisible === 'true';
      }, 'rosette reveals');
      const revealed = shelf(game).querySelector('.pattern-completion');
      assert(!revealed.classList.contains('celebrating-structure'),
        'no outline performance around the rosette reveal either');
      assert(revealed.querySelector(
        '.pattern-plus-wrap.revealed .pattern-bonus-token'),
        'rosette revealed inside the structure enclosure');
      /* The arithmetic one regroups 9 -> 10 after arriving;
       * the bonus one then settles 10 + 1. */
      await waitFor(() => game.d.querySelector('.reward-groups .victory-denom.denom-10') &&
        game.d.querySelector('.reward-groups .victory-denom.denom-1'),
        'settles to ten tile plus bonus one');
      assert.equal(shelf(game).dataset.presentationCollected, '11');
    } finally { game.close(); }
  }
  {
    // Hundred boundary: completion crosses 104 -> 105 -> 106;
    // regrouping runs per arrival. Interrupting the
    // completion beat by starting the next problem settles to
    // committed state with no double payment.
    const pattern = patternSeed([A, B, A, B, A],
      { collected: Array(98).fill(A) });
    const game = boot('addition', {
      session: startSession(pattern, 103) 
    });
    try {
      await solveByGuess(game);
      assert.equal(shelf(game).dataset.collected, '99');
      await chooseAndSolve(game, B);
      assert.equal(shelf(game).dataset.total, '106');
      assert.equal(shelf(game).dataset.presentationCollected, '104',
        'row lags at the before total, no double-showing');
      // Completion celebration is never preempted: choices are
      // gated until dance/collapse/fusion/seasonal finish, then
      // the next choice starts and the beat is settled.
      const star = choiceButton(game, A);
      assert(star, 'next choice exists behind the completion gate');
      assert(game.d.body.classList.contains('pattern-completion-gated') &&
        star.disabled, 'continuation gated during completion celebration');
      star.click();
      assert.equal(game.d.body.dataset.phase, 'complete',
        'gated choice cannot interrupt the celebration');
      for (let i = 0; i < 4000 &&
          game.d.body.classList.contains('pattern-completion-gated'); i++) {
        await game.vt.advance(50);
      }
      assert(!game.d.body.classList.contains('pattern-completion-gated'),
        'gate releases after the full celebration');
      await advanceReview(game);
      choiceButton(game, A).click();
      await waitFor(() => game.d.body.dataset.phase !== 'complete',
        'next problem started after completion');
      assert.equal(shelf(game).dataset.presentationCollected, '106',
        'interruption settles the collected row to committed');
      await solveByGuess(game);
      assert.equal(shelf(game).dataset.total, '107',
        'exactly one more arithmetic win, no double bonus');
      assert.equal(sessionOf(game).pattern.events
        .filter(e => e.kind === 'bonus').length, 1);
      assert(game.d.querySelector('.reward-groups .victory-denom.denom-100'),
        'clean hundred tile settled');
    } finally { game.close(); }
  }
  {
    // Fifty boundary via a banked win: 49 -> 50, five tens fuse.
    const pattern = patternSeed([], { collected: Array(49).fill(A) });
    const game = boot('addition', {
      session: startSession(pattern, 49), reduced: false
    });
    try {
      const fusionSeen = recordFusion(game);
      await solveByGuess(game);
      assert.equal(shelf(game).dataset.collected, '50');
      await waitFor(() => game.d.querySelector('.reward-groups .pattern-fusion[data-size="50"]'),
        'fifty fusion stage after dependent waves');
      const fusion = game.d.querySelector('.reward-groups .pattern-fusion');
      assert.equal(fusion.dataset.constituents, '10,10,10,10,10',
        'five tens converge into fifty');
      await waitFor(() => game.d.querySelector('.reward-groups .victory-denom.denom-50') &&
        !game.d.querySelector('.reward-groups .pattern-fusion'),
        'settles to a clean fifty tile');
      fusionSeen.stop();
      assert.deepEqual(
        fusionSeen.seen.filter(k => k.endsWith(':establish')),
        ['5:establish', '10:establish', '50:establish'],
        '49 -> 50 shows ones, fives and tens fusions in order');
    } finally { game.close(); }
  }
  {
    // Theme switch surface: mermaids theme keeps the same truthful
    // presentation state and fork.
    const game = boot('addition', {
      theme: 'mermaids',
      session: startSession(patternSeed([A, B, A, B]), 4)
    });
    try {
      await solveByGuess(game);
      await advanceReview(game);
      assert.equal(shelf(game).dataset.presentation, 'recognized');
      assert(!shelf(game).querySelector('.pattern-fork').hidden);
    } finally { game.close(); }
  }

  {
    // No-choice freeze at boot (no planned choices yet): earned
    // progress grouped, but no eraser, fork or prompt.
    const game = boot('addition', {
      session: startSession(patternSeed([A, B, A, B]), 4)
    });
    try {
      assert.equal(shelf(game).dataset.presentation, 'no-choice');
      assert(!shelf(game).querySelector('.pattern-eraser'),
        'no eraser in the no-choice freeze');
      assert(shelf(game).querySelector('.pattern-fork').hidden);
      await solveByGuess(game);
      await advanceReview(game);
      assert.equal(shelf(game).dataset.presentation, 'recognized',
        'banner choices restore the prompt');
      assert(shelf(game).querySelector('.pattern-eraser'));
    } finally { game.close(); }
  }
  {
    // AABB: earned runs subgrouped, empty continuation unit has
    // no subgrouping that could encode the answer.
    const game = boot('addition', {
      session: startSession(patternSeed([A, A, B, B, A, A, B, B]), 8)
    });
    try {
      await solveByGuess(game);
      await advanceReview(game);
      assert.equal(shelf(game).dataset.presentation, 'recognized');
      const units = [...shelf(game).querySelectorAll('.pattern-unit')];
      assert.equal(units.length, 5, 'two examples, two earned, one future');
      assert.equal(units[2].querySelectorAll('.pattern-subgroup').length, 2,
        'AA|BB subgrouped in earned units');
      assert.equal(units[4].querySelectorAll('.pattern-subgroup').length, 0,
        'empty unit never subgrouped');
      assert.equal(units[4].querySelectorAll('.pattern-empty').length, 4);
    } finally { game.close(); }
  }
  {
    // Size-5 fusion: constituents are actual earned stamps,
    // disjoint from the settled loose ones beside the stage.
    const pattern = patternSeed([A, B, A, B, A], { collected: [] });
    const game = boot('addition', {
      session: startSession(pattern, 5), reduced: false
    });
    try {
      await solveByGuess(game);
      await chooseAndSolve(game, B);
      assert.equal(shelf(game).dataset.total, '8',
        'banked + six pattern wins + bonus');
      /* Immediate counting regrouped the five at the fifth stamp;
       * completion settles to 5 + three ones, total unchanged by
       * regrouping. */
      await waitFor(() => game.d.querySelector('.reward-groups .victory-denom.denom-5') &&
        game.d.querySelectorAll('.reward-groups .victory-denom.denom-1').length === 3,
        'settles to five tile plus three ones');
    } finally { game.close(); }
  }
  {
    // Migrated Easy range (2-20) is pattern-capable: star and
    // regroup are both attainable in it, so the pattern layer,
    // regroup choice and staged fusion all run there — only
    // gentle (Aliya) or a range attaining one genuine category
    // suspends them.
    const pattern = patternSeed([], { collected: [A, A, A, A] });
    const game = boot('addition', {
      range: RANGES.easy, problem: { a: 14, b: 6 },
      session: startSession(pattern, 4), reduced: false
    });
    try {
      await solveByGuess(game, false);
      assert.equal(shelf(game).dataset.collected, '5');
      await waitFor(() => game.d.querySelector('.reward-groups .pattern-fusion'),
        'Easy-range banked win fuses in stages like any range');
      await advanceReview(game);
      assert(choiceButton(game, A) && choiceButton(game, B),
        'star and regroup choices offered in the Easy range');
      assert(!shelf(game).querySelector('.pattern-fork').hidden,
        'fork to the genuine choices in the Easy range');
      await waitFor(() => !game.d.querySelector('.reward-groups .pattern-fusion') &&
        game.d.querySelector('.reward-groups .victory-denom.denom-5'),
        'Easy-range fusion settles to a clean five tile');
      assert.equal(shelf(game).dataset.presentationCollected, '5');
    } finally { game.close(); }
  }

  {
    // Ordinary banked win crossing five, both quests: the same
    // staged fusion runs in shared code, constituents are the
    // actual loose stamps, settled tile is a clean numeral.
    for (const quest of ['addition', 'cancellation']) {
      const pattern = patternSeed([], { collected: [A, A, A, A] });
      const game = boot(quest, {
        session: startSession(pattern, 4), reduced: false
      });
      try {
        const fusionSeen = recordFusion(game);
        await solveByGuess(game, false);
        assert.equal(shelf(game).dataset.collected, '5', quest);
        await waitFor(() => game.d.querySelector('.reward-groups .pattern-fusion'),
          quest + ' fusion establish');
        assert(game.d.body.classList.contains('fusion-focus'),
          quest + ': celebration dimmed while fusion owns attention');
        assert.equal(game.d.querySelectorAll(
          '.reward-groups .victory-denom.denom-1').length, 5,
          quest + ': five actual ones shown, none duplicated');
        await waitFor(() => !game.d.querySelector('.reward-groups .pattern-fusion') &&
          game.d.querySelector('.reward-groups .victory-denom.denom-5'),
          quest + ' settles to five tile');
        fusionSeen.stop();
        assert.deepEqual(fusionSeen.seen,
          ['5:establish', '5:converge', '5:recognize'],
          quest + ' stage order');
        assert.equal(shelf(game).dataset.presentationCollected, '5');
        assert(!game.d.body.classList.contains('fusion-focus'),
          quest + ': focus class removed on settle');
        const shown = [...game.d.querySelectorAll(
          '.reward-groups .victory-denom')]
          .reduce((sum, el) => sum + Number(el.dataset.denomination), 0);
        assert.equal(shown, 5,
          quest + ': settled row conserves, no double-shown tile');
      } finally { game.close(); }
    }
  }
  {
    // Reduced motion: staged holds and equation remain, movement
    // is dropped, accounting settles exactly.
    const pattern = patternSeed([], { collected: [A, A, A, A] });
    const game = boot('addition', {
      session: startSession(pattern, 4), reduced: true
    });
    try {
      const fusionSeen = recordFusion(game);
      await solveByGuess(game);
      await waitFor(() => !game.d.querySelector('.reward-groups .pattern-fusion') &&
        game.d.querySelector('.reward-groups .victory-denom.denom-5'),
        'reduced-motion fusion settles');
      fusionSeen.stop();
      assert.deepEqual(fusionSeen.seen,
        ['5:establish', '5:converge', '5:recognize'],
        'reduced motion keeps stage order');
      assert.equal(shelf(game).dataset.total, '5');
    } finally { game.close(); }
  }
  {
    // Rapid input cannot skip the celebration or interrupt its collection sequence.
    const pattern = patternSeed([], { collected: Array(49).fill(A) });
    const game = boot('addition', {
      session: startSession(pattern, 49),
      reduced: false 
    });
    try {
      await solveByGuess(game, false);
      await waitFor(() => shelf(game).dataset.fusionPhase === 'establish',
        'fusion establish underway');
      const star = choiceButton(game, A);
      assert(star && star.disabled, 'choices wait for the character celebration');
      star.dispatchEvent(new game.w.Event('click'));
      assert.equal(sessionOf(game).journey.active, null, 'synthetic click cannot skip celebration');
      await waitFor(() => {
        const r = game.d.querySelector('#review-next');
        return r && !r.hidden && !r.disabled;
      }, 'celebration settles into arithmetic review');
      assert(star.disabled, 'stamp choices still wait behind review Next');
      await advanceReview(game);
      assert(!choiceButton(game, A).disabled,
        'the character beat + Next release continuation');
      choiceButton(game, A).click();
      await waitFor(() => game.d.body.dataset.phase !== 'complete', 'next problem starts');
      assert(!game.d.querySelector('.reward-groups .pattern-fusion'), 'fusion settled before continuation');
      assert.equal(shelf(game).dataset.presentationCollected, '50');
      assert(game.d.querySelector('.reward-groups .victory-denom.denom-50'),
        'clean fifty tile after interruption');
      await solveByGuess(game);
      assert.equal(shelf(game).dataset.total, '51',
        'exactly one more win after interruption');
    } finally { game.close(); }
  }

  {
    // Resize (rotation / toolbar collapse, including resize from
    // the sequence's own framing scroll) preserves the running
    // fusion; it still settles correctly afterwards.
    const pattern = patternSeed([], { collected: [A, A, A, A] });
    const game = boot('addition', {
      session: startSession(pattern, 4), reduced: false,
          });
    try {
      await solveByGuess(game, false);
      await waitFor(() => shelf(game).dataset.fusionPhase === 'establish',
        'fusion establish before resize');
      game.w.dispatchEvent(new game.w.Event('resize'));
      await game.vt.advance(300);
      assert(game.d.querySelector('.reward-groups .pattern-fusion'),
        'resize does not kill the fusion choreography');
      await waitFor(() => !game.d.querySelector('.reward-groups .pattern-fusion') &&
        game.d.querySelector('.reward-groups .victory-denom.denom-5'),
        'fusion settles after resize');
      assert.equal(shelf(game).dataset.total, '5');
    } finally { game.close(); }
  }

  // ---- continuous discovery: deviations, recovery, exploration ----
  {
    const A2 = 'star', B2 = 'regroup', C2 = 'chest';
    function invited() {
      const st = PV.createState();
      st.invitation = { core: [A2, B2], offeredSeq: 0, source: 'generated', supportIds: [], deviationIds: [] };
      return st;
    }
    function chosen(st, stamp, expected) {
      PV.setPendingChoice(st, { stamp, mode: stamp === C2 ? 'super' : 'normal',
        a: 1, b: 2, operation: 'addition',
        expectedNext: expected || null,
        invitationKey: st.invitation
          ? st.invitation.core.join(',') + '@' + st.invitation.offeredSeq : null });
      return PV.recordWin(st, { stamp, eligible: true },
        { alphabet: [A2, B2, C2] });
    }
    // ACAB: departure preserved, fresh matching continuation pays once.
    let st = invited();
    chosen(st, A2, A2);
    let r = chosen(st, C2, B2);
    assert.equal(st.invitation.deviationIds.length, 1, 'first deviation retained as evidence, invitation retained');
    assert.deepEqual(PV.activeEvents(st).map(e => e.stamp), [A2, C2],
      'departure appends chronologically');
    chosen(st, A2, A2);
    assert.equal(st.invitation.deviationIds.length, 0, 'matching clears deviation evidence');
    r = chosen(st, B2, B2);
    assert(r.completion && r.completion.kind === 'invitation',
      'ACAB exact eligible continuation earns invitation bonus');
    assert.equal(PV.totals(st).bonuses, 1, 'exactly one bonus');
    // ACC: two consecutive unrepaired deviations with no supported
    // unit enter responsive exploration, without fabricating one.
    st = invited();
    chosen(st, A2, A2); chosen(st, C2, B2);
    r = chosen(st, C2, A2);
    assert(r.explorationStarted, 'second unrepaired deviation enters exploration');
    assert.equal(st.invitation, null);
    assert(st.exploration && st.explorationResponsive);
    assert.deepEqual(PV.activeEvents(st).map(e => e.stamp), [A2, C2, C2],
      'sequence preserved in exploration, nothing auto-collected');
    // Forced/ineligible win is not a departure.
    st = invited();
    chosen(st, A2, A2);
    PV.recordWin(st, { stamp: B2, eligible: false }, { alphabet: [A2, B2, C2] });
    assert.equal(st.invitation.deviationIds.length, 0, 'forced win leaves deviation evidence unchanged');
    assert.deepEqual(PV.activeEvents(st).map(e => e.stamp), [A2],
      'forced stamp banked, pattern frozen');
    // Middle collection collapse reveals recognition: ABCAB -> ABAB.
    st = PV.createState(); st.exploration = true;
    [A2, B2, C2, A2, B2].forEach(stamp =>
      PV.recordWin(st, { stamp, eligible: true }, {}));
    const middle = PV.activeEvents(st)[2];
    PV.erase(st, middle.id, {});
    assert.deepEqual(PV.activeEvents(st).map(e => e.stamp), [A2, B2, A2, B2],
      'middle collection collapses sequence with no hole');
    assert(PV.candidateInfo(st), 'collapse reveals AB|AB recognition');
  }
  // ---- entry/resume + banked/building separation in real UI ----
  for (const quest of ['addition', 'cancellation']) {
    const game = boot(quest, {
      problem: null,
      session: startSession(patternSeed([], { cooldown: 0 }), 0)
    });
    try {
      assert(game.d.body.classList.contains('pattern-entry'),
        quest + ': fresh entry presents pattern opportunity');
      assert(!game.d.querySelector('#celebrate-banner').hidden,
        quest + ': entry banner visible');
      assert(choiceButton(game, A) && choiceButton(game, B) && choiceButton(game, C),
        quest + ': genuine stamp choices at entry');
      assert(game.d.querySelector('.reward-groups .victory-collected'),
        quest + ': banked credit region separate');
      assert(shelf(game).querySelector('.shelf-building .pattern-building'),
        quest + ': building region separate from banked credit');
      assert.equal(shelf(game).dataset.total, '0',
        quest + ': entry manufactures no victory');
      await chooseAndSolve(game, A);
      assert.equal(shelf(game).dataset.active, '1',
        quest + ': first chosen stamp lands in building sequence');
    } finally { game.close(); }
  }

  // ---- fill the holes: ONE chronological sequence, in place ----
  // Earned stamps occupy the continuation positions after the
  // ghost examples whether or not they match; future holes sit
  // immediately after the last earned stamp. Never a detached
  // earned row above the invitation with empty holes below.
  {
    const orderOf = game => [...shelf(game).querySelectorAll(
      '.pattern-active .pattern-example, ' +
      '.pattern-active .pattern-token, ' +
      '.pattern-active .pattern-empty')]
      .map(el => el.classList.contains('pattern-example')
        ? 'ghost:' + el.dataset.stamp
        : el.classList.contains('pattern-empty') ? 'hole'
        : el.dataset.stamp);
    const invitedSeed = active => {
      const seed = patternSeed(active, {
        invitation: { core: [A, B], offeredSeq: 0, source: 'generated',
          supportIds: [], deviationIds: [] },
        cooldown: 0
      });
      const deviation = PV.activeEvents(seed).find(e => e.stamp === C);
      if (deviation) seed.invitation.deviationIds = [deviation.id];
      return seed;
    };
    const cases = [
      { active: [], want: ['ghost:' + A, 'ghost:' + B,
          'ghost:' + A, 'ghost:' + B, 'hole', 'hole'],
        label: 'entry invitation: examples then holes' },
      { active: [A], want: ['ghost:' + A, 'ghost:' + B,
          'ghost:' + A, 'ghost:' + B, A, 'hole', 'hole'],
        label: 'matching stamp fills the first hole in place' },
      { active: [A, C], want: ['ghost:' + A, 'ghost:' + B,
          'ghost:' + A, 'ghost:' + B, A, C, 'hole', 'hole'],
        label: 'departure AC inserted into the next two slots' },
      { active: [A, C, A], want: ['ghost:' + A, 'ghost:' + B,
          'ghost:' + A, 'ghost:' + B, A, C, A, 'hole', 'hole'],
        label: 'recovery ACA extends the same sequence' }
    ];
    for (const { active, want, label } of cases) {
      const game = boot('addition', {
        problem: null,
        session: startSession(invitedSeed(active), active.length)
      });
      try {
        assert.deepEqual(orderOf(game), want, label);
        assert(!shelf(game).querySelector('.pattern-remaining'),
          label + ': no detached earned row');
        const earned = [...shelf(game)
          .querySelectorAll('.pattern-invitation .pattern-token')];
        earned.forEach(el => assert(
          el.closest('.continuation-unit'),
          label + ': earned stamp inside continuation positions'));
        const future = shelf(game)
          .querySelector('.pattern-sequence-row .pattern-empty');
        assert(future, label + ': future holes attached to sequence');
        if (earned.length && earned.length % 2 === 1) {
          assert(earned.at(-1).closest('.incomplete-unit') &&
            earned.at(-1).closest('.incomplete-unit')
              .contains(future),
            label + ': partial stamp grouped with completing hole');
        }
        if (earned.length) {
          assert(earned.at(-1).compareDocumentPosition(future) &
            game.w.Node.DOCUMENT_POSITION_FOLLOWING,
            label + ': holes immediately after last earned stamp');
        }
        assert(!shelf(game).querySelector('.pattern-fork').hidden,
          label + ': fork from the future holes to real choices');
      } finally { game.close(); }
    }
    // In-problem strip: selecting a choice keeps the whole
    // pattern visible — examples, earned in place, future
    // holes inactive — not just two empty circles.
    {
      const game = boot('addition', {
        problem: null,
        session: startSession(invitedSeed([A]), 1)
      });
      try {
        choiceButton(game, B).click();
        await waitFor(() => game.d.body.dataset.phase !== 'complete',
          'chosen problem started');
        const strip = game.d.querySelector('.pattern-strip');
        assert(strip && !strip.hidden, 'pattern strip visible in problem');
        const stripOrder = [...strip.querySelectorAll(
          '.pattern-example, .pattern-token, .pattern-empty, ' +
          '.pattern-pending-preview')]
          .map(el => el.classList.contains('pattern-example')
            ? 'ghost:' + el.dataset.stamp
            : el.classList.contains('pattern-pending-preview')
              ? 'preview:' + el.dataset.stamp
            : el.classList.contains('pattern-empty') ? 'hole'
            : el.dataset.stamp);
        assert.deepEqual(stripOrder,
          ['ghost:' + A, 'ghost:' + B, 'ghost:' + A, 'ghost:' + B,
            A, 'preview:' + B, 'hole'],
          'strip shows examples + earned + pending preview + future');
        assert([...strip.querySelectorAll('.pattern-empty')]
          .every(el => el.classList.contains('inactive')),
          'strip holes inactive: continuity, not actionability');
      } finally { game.close(); }
    }
    // Exploration after retirement: sequence + trailing holes.
    {
      const game = boot('addition', {
        problem: null,
        session: startSession(patternSeed([A, C, C]), 3)
      });
      try {
        assert.deepEqual(orderOf(game), [A, C, C, 'hole', 'hole'],
          'exploration: earned sequence then replenishing holes');
      } finally { game.close(); }
    }
    // Collection-induced completion: first pick guided too.
    {
      const game = boot('addition', {
        problem: null,
        session: startSession(
          patternSeed([A, B, C, A, B, A, B], { cooldown: 0 }), 7)
      });
      try {
        shelf(game).querySelector('.pattern-eraser').click();
        const tokens = [...shelf(game).querySelectorAll('.pattern-token')];
        tokens[2].click();
        await waitFor(
          () => shelf(game).dataset.presentation === 'invitation',
          'fresh invitation after collection-induced completion');
        assert.equal(shelf(game).dataset.total, '8',
          '7 arithmetic + 1 bonus, exactly once');
        assert(shelf(game)
          .querySelector('.pattern-invitation .pattern-example'),
          'optional pattern visible before first pick');
      } finally { game.close(); }
    }
    // Recognized partial third unit fills slot by slot in place.
    {
      const game = boot('addition', {
        problem: null,
        session: startSession(patternSeed([A, B, A, B, A]), 5)
      });
      try {
        assert.deepEqual(orderOf(game),
          ['ghost:' + A, 'ghost:' + B, 'ghost:' + A, 'ghost:' + B,
            A, B, A, B, A, 'hole'],
          'recognized: examples before earned, partial unit in place');
      } finally { game.close(); }
    }
  }

  // ---- pending preview fills its hole; incomplete couples ----
  // Matt: bridge-star | bridge-star, click bridge -> the bridge
  // must visibly fill the next position during the problem; and
  // after earning bridge it groups as (bridge □), an incomplete
  // couple, with any extra trailing hole outside the unit.
  {
    const orderOf = game => [...shelf(game).querySelectorAll(
      '.pattern-active .pattern-example, ' +
      '.pattern-active .pattern-token, ' +
      '.pattern-active .pattern-empty, ' +
      '.pattern-active .pattern-pending-preview')]
      .map(el => el.classList.contains('pattern-example')
        ? 'ghost:' + el.dataset.stamp
        : el.classList.contains('pattern-pending-preview')
          ? 'preview:' + el.dataset.stamp
        : el.classList.contains('pattern-empty') ? 'hole'
        : el.dataset.stamp);
    const invited = (core, active) => patternSeed(active || [], {
      invitation: { core, offeredSeq: 0, eligibleAtOffer: 0,
        departures: 0 },
      cooldown: 0
    });
    const entry = (quest, pattern, wins) => boot(quest, {
      problem: null,
      session: startSession(pattern, wins || 0)
    });

    // Exact Matt scenario, both quests: click bridge, preview in
    // the first hole grouped with the completing hole; solve ->
    // solid bridge in that slot, holes replenish after.
    for (const quest of ['addition', 'cancellation']) {
      const game = entry(quest, invited([B, A], []), 0);
      try {
        assert.deepEqual(orderOf(game),
          ['ghost:' + B, 'ghost:' + A, 'ghost:' + B, 'ghost:' + A,
            'hole', 'hole'],
          quest + ': bridge-star couples then holes');
        choiceButton(game, B).click();
        await waitFor(() => game.d.body.dataset.phase !== 'complete',
          quest + ': bridge problem started');
        const strip = game.d.querySelector('.pattern-strip');
        assert(strip && !strip.hidden, quest + ': strip in problem');
        assert.deepEqual(orderOf(game),
          ['ghost:' + B, 'ghost:' + A, 'ghost:' + B, 'ghost:' + A,
            'preview:' + B, 'hole'],
          quest + ': chosen bridge previews filling the first hole');
        const preview = strip.querySelector('.pattern-pending-preview');
        assert(preview, quest + ': preview present during problem');
        assert.equal(preview.dataset.contingent, 'false');
        assert.match(preview.getAttribute('aria-label'),
          /filling the next position.*not earned yet/,
          quest + ': preview aria conveys pending, not earned');
        const unit = preview.closest('.incomplete-unit');
        assert(unit, quest + ': preview inside an incomplete unit');
        assert(unit.querySelector('.pattern-empty'),
          quest + ': preview grouped with the completing hole');
        assert.equal(shelf(game).dataset.total, '0',
          quest + ': preview manufactures no victory');
        await solveByGuess(game);
        assert(!shelf(game).querySelector('.pattern-pending-preview'),
          quest + ': preview solidified on solve');
        await advanceReview(game);
        assert.deepEqual(orderOf(game),
          ['ghost:' + B, 'ghost:' + A, 'ghost:' + B, 'ghost:' + A,
            B, 'hole', 'hole'],
          quest + ': solid bridge in its slot, holes after');
        const earned = shelf(game).querySelector(
          '.pattern-sequence-row .pattern-token');
        const earnedUnit = earned.closest('.incomplete-unit');
        assert(earnedUnit && earnedUnit.querySelector('.pattern-empty'),
          quest + ': earned bridge grouped as incomplete couple');
        const trailing = shelf(game).querySelector(
          '.pattern-trailing-future .pattern-empty');
        assert(trailing && !trailing.closest('.pattern-unit'),
          quest + ': extra trailing hole outside the unit');
        // Rapid next choice replaces the preview correctly.
        choiceButton(game, A).click();
        await waitFor(() => game.d.body.dataset.phase !== 'complete',
          quest + ': next problem started');
        assert.deepEqual(orderOf(game),
          ['ghost:' + B, 'ghost:' + A, 'ghost:' + B, 'ghost:' + A,
            B, 'preview:' + A, 'hole'],
          quest + ': earned bridge + star preview grouped together');
        const pair = game.d.querySelector(
          '.pattern-strip .pattern-pending-preview')
          .closest('.incomplete-unit');
        assert(pair && pair.querySelector('.pattern-token.stamp-' + B),
          quest + ': earned and preview share the incomplete unit');
      } finally { game.close(); }
    }

    // Guided partial grouping, core lengths 2-4.
    const guidedCases = [
      { core: [B, A], active: [B],
        want: ['ghost:' + B, 'ghost:' + A, 'ghost:' + B, 'ghost:' + A,
          B, 'hole', 'hole'], unitSize: 2, trailing: 1 },
      { core: [A, B, A], active: [A],
        want: null, unitSize: 3, trailing: 0 },
      { core: [A, B, A], active: [A, B],
        want: null, unitSize: 3, trailing: 1 },
      { core: [A, A, B, B], active: [A],
        want: null, unitSize: 4, trailing: 0 },
      { core: [A, A, B, B], active: [A, A, B],
        want: null, unitSize: 4, trailing: 1 }
    ];
    for (const { core, active, want, unitSize, trailing } of guidedCases) {
      const game = entry('addition', invited(core, active), active.length);
      try {
        if (want) assert.deepEqual(orderOf(game), want,
          'guided partial ' + core.join(',') + ' / ' + active.join(','));
        const units = [...shelf(game).querySelectorAll(
          '.pattern-sequence-row .incomplete-unit')];
        assert.equal(units.length, 1,
          'one incomplete unit for core ' + core.length +
          ' active ' + active.length);
        assert.equal(units[0].querySelectorAll(
          '.pattern-token, .pattern-empty, .pattern-pending-preview')
          .length, unitSize,
          'incomplete unit holds the whole couple/unit');
        assert.equal(shelf(game).querySelectorAll(
          '.pattern-trailing-future .pattern-empty').length, trailing,
          'trailing holes outside the unit: ' + trailing);
      } finally { game.close(); }
    }

    // Recognized partial grouping + preview, core lengths 2-4.
    const recognizedCases = [
      { active: [A, B, A, B], choose: A },
      { active: [A, B, A, A, B, A], choose: A },
      { active: [A, A, B, B, A, A, B, B], choose: A },
      { active: [A, B, A, B, A], choose: B }
    ];
    for (const { active, choose } of recognizedCases) {
      const game = entry('addition',
        patternSeed(active), active.length);
      try {
        choiceButton(game, choose).click();
        await waitFor(() => game.d.body.dataset.phase !== 'complete',
          'recognized choice started');
        const preview = game.d.querySelector(
          '.pattern-strip .pattern-pending-preview');
        assert(preview && preview.dataset.stamp === choose,
          'recognized preview is the chosen stamp');
        const unit = preview.closest('.incomplete-unit');
        assert(unit, 'recognized preview inside incomplete unit');
        assert.equal(orderOf(game).filter(x =>
          x === 'preview:' + choose).length, 1,
          'exactly one preview, in sequence order');
      } finally { game.close(); }
    }

    // Exploration preview after the earned sequence.
    {
      const game = entry('cancellation', patternSeed([A, C, C]), 3);
      try {
        choiceButton(game, B).click();
        await waitFor(() => game.d.body.dataset.phase !== 'complete',
          'exploration choice started');
        assert.deepEqual(orderOf(game),
          [A, C, C, 'preview:' + B, 'hole'],
          'exploration: preview fills the next trailing position');
      } finally { game.close(); }
    }

    // Super contingent preview dissolves on peek; fallback banks.
    {
      const game = entry('addition', invited([B, A], []), 0);
      try {
        choiceButton(game, C).click();
        await waitFor(() => game.d.body.classList.contains('super-hidden'),
          'super problem hidden');
        const preview = game.d.querySelector(
          '.pattern-strip .pattern-pending-preview');
        assert(preview && preview.dataset.stamp === C,
          'chest previews in the hole');
        assert.equal(preview.dataset.contingent, 'true',
          'chest preview reads contingent');
        assert(preview.classList.contains('contingent'));
        assert.match(preview.getAttribute('aria-label'),
          /without peeking.*not earned yet/);
        game.d.querySelector('#super-peek-btn').click();
        assert(!game.d.querySelector('.pattern-pending-preview'),
          'peek dissolves the contingent preview at once');
        assert.deepEqual(orderOf(game), [],
          'peek pauses the pattern: no examples or holes claim ' +
          'the fallback win fills a slot');
        assert.equal(shelf(game).dataset.paused, 'true',
          'peeked problem reads paused, fallback banks');
        await solveByGuess(game);
        assert.equal(shelf(game).dataset.active, '0',
          'peek fallback banks, nothing fills the hole');
        assert.equal(shelf(game).dataset.total, '1',
          'the fallback win still counts');
      } finally { game.close(); }
    }

    // Forced step: no preview (no choice was made).
    {
      const session = startSession(patternSeed([A, B, A, B]), 4);
      session.lastWinKind = 'power';
      const game = boot('addition', { session,
        active: { kind: 'transfer', operation: 'addition', a: 38, b: 4,
          mode: 'normal',
          obligation: { kind: 'transfer', operation: 'addition',
            problem: { operation: 'addition', a: 38, b: 4 } } } });
      try {
        assert(!shelf(game).querySelector('.pattern-pending-preview'),
          'transfer step shows no preview');
        await solveByGuess(game);
        assert(!shelf(game).querySelector('.pattern-pending-preview'),
          'no preview appears for the forced win');
      } finally { game.close(); }
    }

    // Resume unfinished problem: preview restored from the
    // persisted pending choice, matching the boot operands.
    {
      const pattern = invited([B, A], []);
      pattern.pendingChoice = { stamp: B, mode: 'normal',
        a: 47, b: 26, operation: 'addition',
        expectedNext: B,
        invitationKey: pattern.invitation.core.join(',') + '@0' };
      const game = boot('addition', {
        session: startSession(pattern, 0),
        active: { operation: 'addition', a: 47, b: 26, mode: 'normal',
          choice: pattern.pendingChoice }
      });
      try {
        const preview = game.d.querySelector(
          '.pattern-pending-preview');
        assert(preview && preview.dataset.stamp === B,
          'resumed unfinished problem restores the bridge preview');
        assert(preview.closest('.incomplete-unit'),
          'resumed preview grouped with its completing hole');
        await solveByGuess(game);
        assert.equal(shelf(game).dataset.active, '1',
          'resumed chosen stamp fills in on solve');
        assert(!shelf(game).querySelector('.pattern-pending-preview'));
      } finally { game.close(); }
    }

    // Mitten collect recomputes: after collecting the middle
    // stamp, the next chosen preview lands in the correct slot.
    {
      const game = entry('addition', invited([A, B], [A, C, A]), 3);
      try {
        shelf(game).querySelector('.pattern-eraser').click();
        const tokens = [...shelf(game).querySelectorAll('.pattern-token')];
        tokens[1].click();
        assert.deepEqual(orderOf(game),
          ['ghost:' + A, 'ghost:' + B, 'ghost:' + A, 'ghost:' + B,
            A, A, 'hole', 'hole'],
          'middle collect collapses the sequence');
        choiceButton(game, B).click();
        await waitFor(() => game.d.body.dataset.phase !== 'complete',
          'post-collect choice started');
        assert.deepEqual(orderOf(game),
          ['ghost:' + A, 'ghost:' + B, 'ghost:' + A, 'ghost:' + B,
            A, A, 'preview:' + B, 'hole'],
          'preview in the correct next slot after collection');
      } finally { game.close(); }
    }
  }

  // ---- child-perspective continuation grammar ----
  // Audit fixtures: every continuation state answers do-I-choose /
  // what-stamp / fill-or-bank the same way in the derived model.
  {
    const candidate = (matched, span, expectedNext) => ({
      core: [A, B], p: 2, matched, span, expectedNext, startIndex: 0
    });
    const invitation = (core, progress) => ({
      core, progressIds: Array(progress).fill('x'),
      expectedNext: core[progress] || null
    });
    const base = { enabled: true, forced: false, completion: false,
      preview: false, candidate: null, invitation: null,
      activeCount: 0, choices: [A, B, C] };
    // [label, input, context, canChoose, paused, fork, bonus, examples, slots]
    const audit = [
      ['entry invitation', { invitation: invitation([A, B], 0) },
        'invitation', true, false, true, true, true, 2],
      ['ordinary win exploration', { activeCount: 3 },
        'exploration', true, false, true, false, false, 2],
      ['recognized', { activeCount: 4, candidate: candidate(4, 4, A) },
        'recognized', true, false, true, true, true, 2],
      ['departure recovery', { activeCount: 3,
          invitation: invitation([A, B], 1) },
        'invitation', true, false, true, true, true, 2],
      ['mismatch', { activeCount: 5, candidate: candidate(4, 5, A, ['deviation']) },
        'mismatch', true, false, true, false, true, 2],
      ['unavailable expected (recognized)',
        { activeCount: 4, choices: [B, C], candidate: candidate(4, 4, A) },
        'unavailable', true, false, true, false, true, 2],
      ['unavailable expected (invitation)',
        { choices: [B, C], invitation: invitation([A, B], 0) },
        'unavailable', true, false, true, false, true, 2],
      ['post-completion fresh invitation',
        { invitation: invitation([B, A, B], 0) },
        'invitation', true, false, true, true, true, 3],
      ['Power pending', { forced: true, choices: [], activeCount: 4,
          candidate: candidate(4, 4, A) },
        'forced', false, true, false, false, false, 0],
      ['transfer next, fresh invitation waiting',
        { forced: true, choices: [], invitation: invitation([A, B, B], 0) },
        'forced', false, true, false, false, false, 0],
      ['transfer next, earned attempt',
        { forced: true, choices: [], activeCount: 2,
          invitation: invitation([A, B], 1) },
        'forced', false, true, false, false, false, 0],
      ['Super choice on offer', { activeCount: 1,
          invitation: invitation([A, C], 1) },
        'invitation', true, false, true, true, true, 2],
      ['peek fallback in progress', { choices: [], activeCount: 1,
          invitation: invitation([A, B], 1) },
        'no-choice', false, true, false, false, false, 0],
      ['chosen problem preview', { choices: [], preview: true,
          activeCount: 1, invitation: invitation([A, B], 1) },
        'invitation', false, false, false, false, true, 2],
      ['suspended range frozen attempt', { enabled: false, activeCount: 2 },
        'raw', false, true, false, false, false, 0],
      ['Aliya gentle', { enabled: false, activeCount: 0 },
        'none', false, false, false, false, false, 0],
      ['completion dance', { completion: true, choices: [A, B] },
        'completion', false, false, false, false, false, 0]
    ];
    for (const [label, input, context, canChoose, paused, fork,
        bonus, examples, slots] of audit) {
      const p = PV.derivePresentation({ ...base, ...input });
      assert.equal(p.context, context, label + ': context');
      assert.equal(p.canChoose, canChoose, label + ': canChoose');
      assert.equal(p.paused, paused, label + ': paused');
      assert.equal(p.showFork, fork, label + ': fork');
      assert.equal(p.showBonusTarget, bonus, label + ': bonus target');
      assert.equal(p.showExamples, examples, label + ': examples');
      assert.equal(p.slots, slots, label + ': future holes');
      if (paused) {
        assert(!p.showEmptySlots && !p.expectedNext && !p.showEraser,
          label + ': paused shows no holes, promise or mitten');
      }
      if (canChoose) {
        assert(p.showFork && !p.slotsInactive,
          label + ': genuine choice has fork + active holes');
      }
    }
  }

  // The reported bug, both quests: Power lesson just completed
  // (28+3 / 31-3), a fresh generated invitation exists in the
  // ledger, and the banner must NOT present it above the single
  // transfer button. No examples, no holes, no fork, no preview;
  // banked tray only. After the transfer the same invitation
  // appears unchanged with genuine choices and arrows.
  for (const [quest, a, b] of [['addition', 28, 3], ['cancellation', 31, 3]]) {
    const pattern = patternSeed([], {
      collected: [A, B],
      invitation: { core: [A, B, B], offeredSeq: 0, eligibleAtOffer: 0 },
      cooldown: 0
    });
    const session = startSession(pattern, 5);
    session.lastWinKind = 'power';
    session.lastCompleted = { operation: quest, a, b, stamp: 'power',
      eventId: null };
    const game = boot(quest, {
      session,
      obligation: { kind: 'transfer', operation: quest,
        problem: { operation: quest,
          ...(quest === 'addition' ? { a: 38, b: 4 } : { a: 41, b: 4 }) } }
    });
    try {
      const nm = game.d.querySelector('#new-mystery');
      assert(!game.d.querySelector('#celebrate-banner').hidden,
        quest + ': transfer continuation presented on resume');
      assert.equal(nm.dataset.transferNext, 'true',
        quest + ': single button is the required transfer');
      assert(!nm.dataset.patternStamp,
        quest + ': transfer button carries no pattern stamp');
      assert(nm.querySelector('use[href="#lt-controls-transfer-bolt"]'),
        quest + ': transfer button shows the bolt it banks');
      assert(game.d.querySelector('#super-mystery').hidden &&
        game.d.querySelector('#normal-mystery').hidden &&
        game.d.querySelector('#regroup-mystery').hidden,
        quest + ': no mode switch or stamp choice beside it');
      assert.equal(shelf(game).dataset.paused, 'true');
      assert.equal(shelf(game).dataset.presentation, 'forced');
      assert(!shelf(game).querySelector('.pattern-invitation') &&
        !shelf(game).querySelector('.pattern-example') &&
        !shelf(game).querySelector('.pattern-empty') &&
        !shelf(game).querySelector('.pattern-pending-preview') &&
        !shelf(game).querySelector('.pattern-active'),
        quest + ': no invitation, holes or preview before transfer');
      assert(shelf(game).querySelector('.pattern-fork').hidden,
        quest + ': no fork before transfer');
      assert(game.d.querySelector('.reward-groups .shelf-banked'),
        quest + ': banked tray is the whole story');
      nm.click();
      await waitFor(() => game.d.body.dataset.phase !== 'complete',
        quest + ': required transfer starts');
      assert(game.d.body.classList.contains('power-identity-transfer'),
        quest + ': transfer identity, not an ordinary mystery');
      assert(!game.d.querySelector('.pattern-example') &&
        !game.d.querySelector('.pattern-empty'),
        quest + ': no invitation or holes during the transfer');
      await solveByGuess(game);
      await advanceReview(game);
      await waitFor(() => shelf(game).dataset.presentation === 'invitation',
        quest + ': invitation resumes after the transfer');
      assert.equal(shelf(game).dataset.paused, 'false');
      assert.equal(shelf(game).querySelector('.pattern-active')
        .dataset.invitation, [A, B, B].join(','),
        quest + ': the waiting invitation is unchanged');
      assert.equal(shelf(game).querySelectorAll('.pattern-example').length, 6,
        quest + ': ghost examples appear only with real choices');
      assert(shelf(game).querySelector('.pattern-empty:not(.inactive)'),
        quest + ': active holes after transfer');
      assert(!shelf(game).querySelector('.pattern-fork').hidden,
        quest + ': fork arrows after transfer');
      assert(choiceButton(game, A) && choiceButton(game, B),
        quest + ': genuine stamp choices after transfer');
      assert.equal(shelf(game).dataset.collected, '3',
        quest + ': transfer win banked exactly once');
      assert.equal(shelf(game).dataset.active, '0',
        quest + ': transfer filled no pattern slot');
    } finally { game.close(); }
  }

  // Transfer next with an earned attempt: the sequence stays
  // visible but visibly paused (badge, dashed enclosure,
  // non-actionable tokens), then resumes exactly.
  {
    const session = startSession(patternSeed([A, B, A, B]), 6);
    session.lastWinKind = 'power';
    session.lastCompleted = { operation: 'addition', a: 28, b: 3,
      stamp: 'power', eventId: null };
    const game = boot('addition', {
      session,
      obligation: { kind: 'transfer', operation: 'addition',
        problem: { operation: 'addition', a: 38, b: 4 } }
    });
    try {
      const paused = shelf(game).querySelector('.pattern-paused');
      assert(paused, 'earned attempt shown paused, not continuing');
      assert(paused.querySelector('.pattern-pause-badge'),
        'pause badge marks the frozen pattern');
      assert.equal(paused.querySelectorAll('.paused-token').length, 4);
      assert(!paused.querySelector('.pattern-empty') &&
        !paused.querySelector('.pattern-example') &&
        !shelf(game).querySelector('.pattern-eraser'),
        'no holes, examples or mitten while paused');
      assert.equal(paused.dataset.candidate, A + ',' + B,
        'recognized structure preserved under the pause');
      game.d.querySelector('#new-mystery').click();
      await waitFor(() => game.d.body.dataset.phase !== 'complete',
        'transfer starts from the paused banner');
      await solveByGuess(game);
      await advanceReview(game);
      assert.equal(shelf(game).dataset.presentation, 'recognized',
        'attempt resumes after transfer');
      assert.equal(shelf(game).dataset.active, '4');
      assert(!shelf(game).querySelector('.pattern-fork').hidden);
      assert(choiceButton(game, A) && choiceButton(game, B));
    } finally { game.close(); }
  }

  // Power entry also offers genuine reservations after navigation.
  {
    const session = startSession(patternSeed([A]), 3);
    const game = boot('addition', { session,
      obligation: { kind: 'power', operation: 'addition',
        problem: { operation: 'addition', a: 27, b: 8 } } });
    try {
      assert.equal(game.d.querySelector('#new-mystery').dataset.powerNext, 'true');
      assert(choiceButton(game, A) && choiceButton(game, B));
      assert.equal(sessionOf(game).journey.reservation, null);
      assert.equal(sessionOf(game).wins, 3);
    } finally { game.close(); }
  }

  // An attempt earned before moving to the migrated Easy range
  // (2-20) keeps its pattern promise there — both genuine
  // categories are attainable in that range. Aliya gentle, by
  // contrast, has no pattern layer at all.
  {
    const game = boot('addition', {
      range: RANGES.easy, problem: { a: 14, b: 6 },
      session: startSession(patternSeed([A, B]), 2)
    });
    try {
      await solveByGuess(game);
      await advanceReview(game);
      assert.equal(shelf(game).dataset.paused, 'false',
        'Easy-range attempt is live, not frozen');
      assert.equal(shelf(game).dataset.active, '2',
        'earned sequence preserved in the Easy range');
      assert(shelf(game).querySelector('.pattern-empty:not(.inactive)'),
        'Easy range shows active future holes');
      assert(!shelf(game).querySelector('.pattern-fork').hidden,
        'Easy range forks to the genuine choices');
      assert(choiceButton(game, A) && choiceButton(game, B),
        'star and regroup choices offered in the Easy range');
    } finally { game.close(); }
  }
  {
    // A legacy session carrying a shell token (from the retired
    // gentle profile) still renders inside the standard pattern
    // layer — old collections are data, not a separate journey.
    const session = startSession(patternSeed([], { collected: ['shell'] }), 1);
    const game = boot('addition', { session });
    try {
      await solveByGuess(game);
      await advanceReview(game);
      assert(shelf(game).querySelector('.pattern-active, .pattern-empty, .pattern-token'),
        'pattern layer renders for a session carrying a legacy shell');
    } finally { game.close(); }
  }


  // Discovery milestone end-to-end (both quests): ABA + chosen B
  // forms BABA-style two units — shelf structure rendered as the
  // accounting surface (never celebrated there: the pattern
  // dances once, on the stage), gate holds continuation, the
  // single stage dances two units with the forming stamp
  // medallion, no bonus, then choices return.
  for (const quest of ['addition', 'cancellation']) {
    const game = boot(quest, {
      session: startSession(patternSeed([A, B, A]), 3)
    });
    try {
      await solveByGuess(game);
      const priorStage = game.d.querySelector('.qc-stage');
      const stageFlags = { pattern: false, multiple: false,
        character: false };
      const seen = { structure: false, stage: false, gate: false,
        medallion: false, rosette: false };
      const record = () => {
        if (shelf(game).querySelector('.pattern-discovery-structure')) {
          seen.structure = true;
        }
        /* Every live stage of THIS win (the previous win's stage
         * excluded) must be the one pattern performance — its
         * primary form or its art-failure fallback form, never
         * two at once and never a character stage. */
        const live = [...game.d.querySelectorAll('.qc-stage')]
          .filter(el => el !== priorStage);
        if (live.length > 1) stageFlags.multiple = true;
        for (const el of live) {
          if (el.classList.contains('qc-pattern-stage') ||
              el.dataset.patternPhase) stageFlags.pattern = true;
          else stageFlags.character = true;
        }
        const stage = game.d.querySelector(
          '.qc-pattern-stage[data-pattern-phase="discovery"]');
        if (stage) {
          seen.stage = true;
          if (stage.querySelector(
            '.qc-achievement-stamp[data-stamp="' + B + '"]')) {
            seen.medallion = true;
          }
          if (stage.querySelector('.qc-pattern-rosette')) {
            seen.rosette = true;
          }
        }
        if (game.d.body.classList.contains('pattern-completion-gated')) {
          seen.gate = true;
        }
      };
      const observer = new game.w.MutationObserver(record);
      observer.observe(game.d.body, { childList: true, subtree: true,
        attributes: true, attributeFilter: ['class'] });
      const poll = setInterval(record, 2);
      await chooseAndSolve(game, B);
      await waitFor(() => !sessionOf(game).journey.presentation &&
        game.d.querySelector('#review-next') &&
        !game.d.querySelector('#review-next').hidden &&
        !game.d.querySelector('#review-next').disabled,
        quest + ': discovery gate releases into arithmetic review');
      await advanceReview(game);
      assert(choiceButton(game, A) && !choiceButton(game, A).disabled,
        quest + ': Next releases continuation choices');
      clearInterval(poll);
      observer.disconnect();
      record();
      assert(seen.structure,
        quest + ': first two units outlined as a discovery structure');
      assert(seen.stage, quest + ': discovery stage dances separately');
      assert(stageFlags.pattern,
        quest + ': the one pattern stage presented the discovery');
      assert(!stageFlags.multiple,
        quest + ': never two celebration stages at once');
      assert(!stageFlags.character,
        quest + ': no character stage stacked on a pattern win');
      assert(seen.medallion,
        quest + ': forming stamp rides in the stage medallion');
      assert(!seen.rosette, quest + ': discovery stage has no rosette');
      assert(seen.gate, quest + ': continuation gated during discovery');
      assert(!game.d.body.classList.contains('pattern-completion-gated'),
        quest + ': gate lifted after the discovery celebration');
      assert.equal(shelf(game).dataset.active, '4',
        quest + ': both units stay active after discovery');
      assert.equal(sessionOf(game).pattern.events
        .filter(e => e.kind === 'bonus').length, 0,
        quest + ': discovery pays no bonus');
      assert.equal(sessionOf(game).pattern.celebratedDiscoveries.length, 1,
        quest + ': discovery key persisted');
      assert(!shelf(game).querySelector('.pattern-discovery-structure'),
        quest + ': outline clears when the beat ends');
    } finally { game.close(); }
  }

  // Erase-assembled discovery in the real UI: AB C AB, pick up
  // the chest, ABAB is discovered — gate, stage and medallion
  // (the picked-up stamp), total preserved, no bonus.
  {
    const game = boot('addition', {
      session: startSession(patternSeed([A, B, C, A, B]), 5)
    });
    try {
      await solveByGuess(game);
      const seen = { structure: false, stage: false, gate: false,
        medallion: false };
      const record = () => {
        if (shelf(game).querySelector('.pattern-discovery-structure')) {
          seen.structure = true;
        }
        const stage = game.d.querySelector(
          '.qc-pattern-stage[data-pattern-phase="discovery"]');
        if (stage) {
          seen.stage = true;
          if (stage.querySelector(
            '.qc-achievement-stamp[data-stamp="' + C + '"]')) {
            seen.medallion = true;
          }
        }
        if (game.d.body.classList.contains('pattern-completion-gated')) {
          seen.gate = true;
        }
      };
      const observer = new game.w.MutationObserver(record);
      observer.observe(game.d.body, { childList: true, subtree: true,
        attributes: true, attributeFilter: ['class'] });
      const poll = setInterval(record, 2);
      const totalBefore = Number(shelf(game).dataset.total);
      await advanceReview(game);
      shelf(game).querySelector('.pattern-eraser').click();
      const tokens = [...shelf(game).querySelectorAll('.pattern-token')];
      tokens[2].click();
      await waitFor(() => !sessionOf(game).journey.presentation &&
        choiceButton(game, A) && !choiceButton(game, A).disabled,
        'erase discovery gate releases continuation');
      clearInterval(poll);
      observer.disconnect();
      record();
      assert(seen.structure, 'erase-assembled units outlined');
      assert(seen.stage, 'erase discovery stage dances');
      assert(seen.medallion, 'picked-up stamp rides in the medallion');
      assert(seen.gate, 'continuation gated during erase discovery');
      assert.equal(Number(shelf(game).dataset.total), totalBefore,
        'erase discovery preserves the total');
      assert.equal(shelf(game).dataset.active, '4');
      assert.equal(sessionOf(game).pattern.events
        .filter(e => e.kind === 'bonus').length, 0,
        'erase discovery pays no bonus');
    } finally { game.close(); }
  }


  // ---- unified reward sequence: every newly earned reward ----
  // celebrate -> transform to a numerical 1 -> travel -> counter
  // increments and the individual one appears ungrouped on
  // arrival -> establish/converge/recognize regrouping. The final
  // grouped tile never renders before its regrouping, and
  // previously counted stamps never travel or count again.
  async function recordReward(game, done, label) {
    const snaps = [];
    for (let i = 0; i < 4000; i++) {
      const chip = game.d.querySelector('.reward-row .victory-chip');
      snaps.push({
        phase: shelf(game).dataset.rewardPhase || '',
        chip: chip && !chip.hidden
          ? Number(chip.textContent.replace(/\D/g, '')) : 0,
        denoms: [...game.d.querySelectorAll(
          '.reward-groups .victory-denom')]
          .map(el => Number(el.dataset.denomination)),
        flyers: [...game.d.querySelectorAll('.reward-one-flight')]
          .map(el => el.dataset.stamp),
        pending: !!game.d.querySelector('.reward-pending-one'),
        justArrived: !!game.d.querySelector(
          '.reward-groups .just-arrived'),
        completion: !!shelf(game).querySelector('.pattern-completion'),
        celebrating: !!shelf(game).querySelector(
          '.celebrating-structure')
      });
      if (done()) break;
      await game.vt.advance(25);
    }
    assert(done(), 'reward sequence settles: ' + label);
    return snaps;
  }
  function phaseOrder(snaps) {
    const out = [];
    for (const snap of snaps) {
      if (snap.phase && out[out.length - 1] !== snap.phase) {
        out.push(snap.phase);
      }
    }
    return out;
  }
  {
    // Ordinary banked win crossing 4 -> 5, full motion.
    const game = boot('addition', {
      session: startSession(patternSeed([], { collected: [A, A, A, A] }), 4),
      reduced: false
    });
    try {
      await solveByGuess(game, false);
      const snaps = await recordReward(game, () =>
        game.d.querySelector('.reward-groups .denom-5') &&
        !shelf(game).dataset.rewardPhase, 'ordinary 4->5');
      assert.deepEqual(phaseOrder(snaps),
        ['celebrate', 'transform', 'travel', 'arrived',
          'regroup-establish', 'regroup-converge',
          'regroup-recognize'],
        'ordinary win follows the exact reward sequence');
      const arrived = snaps.find(snap => snap.phase === 'arrived');
      assert(arrived.justArrived && arrived.chip === 5,
        'counter increments as the individual one appears');
      assert(!arrived.denoms.includes(5),
        'no grouped five before regrouping');
      assert(snaps.filter(snap => snap.chip === 5)
        .every(snap => ['arrived', 'regroup-establish',
          'regroup-converge', 'regroup-recognize', '']
          .includes(snap.phase)),
        'counter never increments before arrival');
      assert(snaps.some(snap => snap.pending &&
        snap.phase === 'travel'),
        'pending slot reserves the landing place during travel');
      assert(snaps.every(snap => snap.flyers.length <= 1),
        'exactly one reward travels at a time');
    } finally { game.close(); }
  }
  {
    // Very first win, 0 -> 1: the pending slot reserves the
    // landing place even though the displayed quantity is still
    // zero. Regression: the slot used to sit inside the
    // display:none empty tray, measured zero, and the reward
    // flyer was silently suppressed — phases waited invisibly
    // and the counter incremented with no 1 ever shown.
    const game = boot('addition', {
      session: startSession(patternSeed([], { collected: [] }), 0),
      reduced: false
    });
    try {
      await solveByGuess(game, false);
      const snaps = await recordReward(game, () =>
        game.d.querySelector('.reward-groups .denom-1') &&
        !shelf(game).dataset.rewardPhase, 'first win 0->1');
      assert.deepEqual(phaseOrder(snaps),
        ['celebrate', 'transform', 'travel', 'arrived'],
        'first win follows the exact reward sequence');
      const travelling = snaps.filter(snap =>
        ['celebrate', 'transform', 'travel'].includes(snap.phase));
      assert(travelling.length &&
        travelling.every(snap => snap.pending),
        'pending slot present throughout the first-win travel');
      assert(!game.d.querySelector(
        '.reward-groups .shelf-banked.empty .reward-pending-one'),
        'pending slot never inside the hidden empty tray');
      const arrived = snaps.find(snap => snap.phase === 'arrived');
      assert(arrived.justArrived && arrived.chip === 1,
        'first counter increment lands with the individual one');
      assert(snaps.filter(snap => snap.chip === 1)
        .every(snap => !['celebrate', 'transform', 'travel']
          .includes(snap.phase)),
        'first counter never increments before arrival');
    } finally { game.close(); }
  }
  {
    // Reduced motion: same order and accounting, no movement.
    const game = boot('addition', {
      session: startSession(patternSeed([], { collected: [A, A, A, A] }), 4),
      reduced: true
    });
    try {
      await solveByGuess(game, false);
      const snaps = await recordReward(game, () =>
        game.d.querySelector('.reward-groups .denom-5') &&
        !shelf(game).dataset.rewardPhase, 'reduced 4->5');
      assert.deepEqual(phaseOrder(snaps),
        ['celebrate', 'transform', 'travel', 'arrived',
          'regroup-establish', 'regroup-converge',
          'regroup-recognize'],
        'reduced motion keeps the staged sequence');
      assert.equal(shelf(game).dataset.total, '5');
      assert(snaps.every(snap => snap.flyers.length <= 1),
        'reduced motion shows at most the one static reward');
    } finally { game.close(); }
  }
  {
    // Discovery (ABAB): the shelf structure is never celebrated
    // (no first pattern dance — the pattern dances once, on the
    // celebration stage); only the newly earned stamp travels;
    // 4 -> 5 regroups after arrival.
    const game = boot('addition', {
      session: startSession(patternSeed([A, B, A],
        { collected: [A] }), 4),
      problem: null, reduced: false
    });
    try {
      await chooseAndSolve(game, B);
      const snaps = await recordReward(game, () =>
        game.d.querySelector('.reward-groups .denom-5') &&
        !shelf(game).dataset.rewardPhase, 'discovery 4->5');
      assert(snaps.every(snap => !snap.celebrating),
        'discovery structure never celebrates in the shelf');
      assert.deepEqual(phaseOrder(snaps),
        ['celebrate', 'transform', 'travel', 'arrived',
          'regroup-establish', 'regroup-converge',
          'regroup-recognize'],
        'discovery stamp follows the exact reward sequence');
      const flyerStamps = [...new Set(snaps.flatMap(snap => snap.flyers))];
      assert(flyerStamps.every(stamp => stamp === B),
        'only the newly earned discovery stamp travels');
      assert(snaps.filter(snap => snap.chip === 5)
        .every(snap => !['celebrate', 'transform', 'travel']
          .includes(snap.phase)),
        'discovery counter increments only on arrival');
      assert.equal(shelf(game).dataset.total, '5',
        'discovery pays no bonus');
    } finally { game.close(); }
  }
  {
    // Completion (ABABAB + rosette): arithmetic one counts
    // 8 -> 9, bonus one counts 9 -> 10 and regroups; attempt
    // stamps stay in the structure and never travel.
    const game = boot('addition', {
      session: startSession(patternSeed([A, B, A, B, A],
        { collected: [A, A, A] }), 8),
      problem: null, reduced: false
    });
    try {
      await chooseAndSolve(game, B);
      const snaps = await recordReward(game, () =>
        game.d.querySelector('.reward-groups .denom-10') &&
        !shelf(game).dataset.rewardPhase, 'completion 8->9->10');
      const arrivals = snaps.filter(snap => snap.phase === 'arrived');
      assert(arrivals.some(snap => snap.chip === 9) &&
        arrivals.some(snap => snap.chip === 10),
        'arithmetic and bonus each increment on their arrival');
      assert(snaps.filter(snap => snap.chip === 10)
        .every(snap => !['celebrate', 'transform', 'travel']
          .includes(snap.phase)),
        'bonus counter increments only on bonus arrival');
      assert(snaps.filter(snap => snap.denoms.includes(10))
        .every(snap => snap.phase === 'regroup-recognize' ||
          snap.phase === ''),
        'ten tile never renders before its regrouping');
      const flyerStamps = [];
      for (const snap of snaps) {
        for (const stamp of snap.flyers) {
          if (flyerStamps[flyerStamps.length - 1] !== stamp) {
            flyerStamps.push(stamp);
          }
        }
      }
      assert(flyerStamps.every(stamp => [B, 'pattern'].includes(stamp)) &&
        flyerStamps.indexOf('pattern') >= flyerStamps.indexOf(B),
        'only arithmetic stamp then rosette travel, in order');
      assert(snaps.filter(snap => snap.flyers.length)
        .every(snap => snap.completion),
        'attempt stamps remain in the structure while rewards travel');
      assert(snaps.every(snap => !snap.celebrating),
        'completion structure never celebrates in the shelf');
      assert.equal(shelf(game).dataset.total, '10');
    } finally { game.close(); }
  }
  {
    // Repair completion: erasing the deviating stamp completes
    // ABABAB; only the bonus is new (9 -> 10 regroups), the
    // erased and attempt stamps never travel or count again.
    const game = boot('addition', {
      session: startSession(patternSeed([A, B, C, A, B, A, B],
        { collected: [A, A] }), 9),
      problem: null, reduced: false
    });
    try {
      shelf(game).querySelector('.pattern-eraser').click();
      const tokens = [...shelf(game).querySelectorAll('.pattern-token')];
      tokens[2].click();
      const snaps = await recordReward(game, () =>
        game.d.querySelector('.reward-groups .denom-10') &&
        !shelf(game).dataset.rewardPhase, 'repair completion 9->10');
      const flyerStamps = [...new Set(snaps.flatMap(snap => snap.flyers))];
      assert(flyerStamps.every(stamp => stamp === 'pattern'),
        'repair: only the bonus rosette travels');
      assert(snaps.filter(snap => snap.chip === 10)
        .every(snap => !['celebrate', 'transform', 'travel']
          .includes(snap.phase)),
        'repair bonus increments only on arrival');
      assert.equal(shelf(game).dataset.total, '10',
        'repair completion adds exactly its one bonus');
    } finally { game.close(); }
  }
  {
    // Repair discovery: no new reward, nothing travels, total
    // and counter unchanged.
    const game = boot('addition', {
      session: startSession(patternSeed([A, B, C, A, B],
        { collected: [A] }), 6),
      problem: null, reduced: false
    });
    try {
      shelf(game).querySelector('.pattern-eraser').click();
      const tokens = [...shelf(game).querySelectorAll('.pattern-token')];
      tokens[2].click();
      const snaps = await recordReward(game, () =>
        !sessionOf(game).journey.presentation &&
        !shelf(game).dataset.rewardPhase, 'repair discovery');
      assert(snaps.every(snap => snap.flyers.length === 0),
        'repair discovery: no stamp travels');
      assert(snaps.every(snap => snap.chip === 6),
        'repair discovery: counter unchanged');
      assert.equal(shelf(game).dataset.total, '6');
    } finally { game.close(); }
  }
  // Denomination boundaries via ordinary banked wins: full
  // hierarchy, no skipped transformation, counter increments
  // once on arrival before any regrouping.
  for (const [before, waves, tile] of [
    [9, ['5', '10'], 'denom-10'],
    [49, ['5', '10', '50'], 'denom-50'],
    [99, ['5', '10', '50', '100'], 'denom-100']
  ]) {
    const game = boot('addition', {
      session: startSession(patternSeed([],
        { collected: Array(before).fill(A) }), before),
      reduced: false
    });
    try {
      const fusionSeen = recordFusion(game);
      await solveByGuess(game, false);
      const snaps = await recordReward(game, () =>
        game.d.querySelector('.reward-groups .' + tile) &&
        !shelf(game).dataset.rewardPhase,
        'boundary ' + before + '->' + (before + 1));
      fusionSeen.stop();
      assert.deepEqual(
        fusionSeen.seen.filter(k => k.endsWith(':establish'))
          .map(k => k.split(':')[0]),
        waves, before + '->' + (before + 1) +
          ' regroups through every denomination');
      const arrived = snaps.find(snap => snap.phase === 'arrived');
      assert(arrived && arrived.justArrived &&
        arrived.chip === before + 1,
        'individual one added and counter incremented on arrival');
      assert(snaps.filter(snap => snap.chip === before + 1)
        .every(snap => !['celebrate', 'transform', 'travel']
          .includes(snap.phase)),
        'counter increments only on arrival at ' + before);
    } finally { game.close(); }
  }

  console.log('pattern victories: ledger, detector, generator, eraser, ' +
    'truthful choices and both-quest UI passed');
})().catch(error => { console.error(error); process.exit(1); });
