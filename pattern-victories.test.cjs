'use strict';
/* Pattern Victories: pure ledger/detector/generator tests for
 * the victory ledger (which still owns totals, denominations
 * and fusion), plus real-UI integration for the 2026-12-25
 * Pattern Rework that replaced stamp patterns: the pattern
 * screen after every win, the decoupled icon palette, the
 * pick as the stash for the next exercise (decision B:
 * stashed at the pattern step, landed at that exercise's
 * completion), last-only Undo and the Redo-arrow button —
 * in both quests. The pre-rework DOM scenarios (fork choices,
 * stamp-built patterns, bonus events) tested behaviour the
 * rework deleted by design; the ledger model sections above
 * are unchanged because the ledger itself still ships. */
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
}function shelf(game) { return game.d.querySelector('.victory-shelf'); }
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

/* ---- DOM integration: the Pattern Rework in both quests ---- */
const PP = require('./pattern-play.js');
function patternArea(game) { return game.d.querySelector('.pattern-play'); }
function paletteIcons(game) {
  return [...game.d.querySelectorAll('.pattern-play-choice')]
    .map(b => b.dataset.icon);
}
async function toPatternScreen(game) {
  await advanceReview(game);
  await waitFor(() => game.d.body.classList.contains('pattern-entry') &&
    game.d.querySelector('.pattern-play-choice'), 'pattern screen with palette');
}
async function pickIcon(game, icon) {
  const button = game.d.querySelector(
    '.pattern-play-choice[data-icon="' + icon + '"]');
  assert(button, 'palette offers ' + icon);
  button.click();
  await waitFor(() => sessionOf(game).patternPlay.stash === icon,
    icon + ' stashed');
}
function clickNext(game) { game.d.querySelector('#new-mystery').click(); }

(async () => {
  for (const quest of ['addition', 'cancellation']) {
    const game = boot(quest, { session: startSession(patternSeed([]), 0) });
    try {
      await solveByGuess(game);
      // The pattern screen follows the win: no fork, no stamp
      // choices, the prompt showing, the palette in fixed order,
      // and the given pattern preceding (its unit twice, dashed).
      await toPatternScreen(game);
      assert.equal(choiceButton(game, 'star'), null, quest + ': no star choice');
      assert.equal(choiceButton(game, 'regroup'), null, quest + ': no regroup choice');
      assert.equal(choiceButton(game, 'chest'), null, quest + ': no chest choice');
      assert(shelf(game).querySelector('.pattern-fork').hidden,
        quest + ': fork never renders');
      assert(!game.d.querySelector('.pattern-prompt').hidden,
        quest + ': What comes next? shows on the pattern screen');
      assert.deepEqual(paletteIcons(game), PP.PALETTE,
        quest + ': palette is the fixed core ten, in order');
      const area = patternArea(game);
      assert(area.dataset.proposal, quest + ': a pattern proposal is offered');
      const coreLength = area.dataset.proposal.split(',').length;
      assert.equal(game.d.querySelectorAll('.pattern-play-ghost').length,
        coreLength * 2, quest + ': the given unit precedes twice, dashed');
      assert.equal(sessionOf(game).wins, 1, quest + ': win counted once');

      // The pick is the STASH for the next exercise (decision
      // B): it renders at once but counts nothing and lands
      // nothing until that exercise completes. One pick only.
      const expectedFirst = area.dataset.expectedNext;
      await pickIcon(game, 'worlds/rocket');
      assert.equal(sessionOf(game).patternPlay.stash, 'worlds/rocket',
        quest + ': the pick is stashed');
      assert.deepEqual(sessionOf(game).patternPlay.icons, [],
        quest + ': the pick landed nothing yet');
      assert.equal(sessionOf(game).collection.length, 1,
        quest + ': the win counted exactly once; the pick counts nothing');
      /* Once the pick stands, the palette stops rendering
       * (Matt, 2026-12-25): the screen is the pattern row,
       * the chosen icon, Undo and Next — there is no second
       * pick to refuse because there is no palette. */
      assert.equal(game.d.querySelector('.pattern-play-choice'), null,
        quest + ': no palette renders once the pick stands');
      assert.equal(sessionOf(game).patternPlay.stash, 'worlds/rocket',
        quest + ': the one pick stands');

      // The just-placed icon renders enlarged, and the Undo
      // button sits in its own row between the pattern and the
      // palette, under that icon (Matt, 2026-12-25).
      const placedToken = game.d.querySelector(
        '.pattern-play-token[data-icon="worlds/rocket"]' +
        ':not(.pattern-play-ghost)');
      assert(placedToken.classList.contains('pattern-play-newest'),
        quest + ': the newest placed icon is enlarged');
      assert.equal(
        placedToken.classList.contains('pattern-play-correct'),
        expectedFirst === 'worlds/rocket',
        quest + ': the green ring shows iff the pick correctly ' +
        'continues the given pattern');
      const undoBtn = game.d.querySelector('.pattern-play-undo');
      const seqEl = game.d.querySelector('.pattern-play-sequence');
      assert(seqEl.compareDocumentPosition(undoBtn) &
        game.d.defaultView.Node.DOCUMENT_POSITION_FOLLOWING,
        quest + ': the Undo row follows the pattern');
      /* (The Undo-precedes-the-palette ordering is asserted
       * after the Undo below, when the palette exists again:
       * while a pick stands there is no palette to precede.) */

      // Undo on the pattern screen: last-only, counter untouched.
      // The slot returns to a BLANK circle (no ghost in the row),
      // and the one button becomes the Redo arrow — the removed
      // icon composited live on the arrow — until it is tapped
      // (final wireframe, Matt 2026-12-25).
      undoBtn.click();
      assert.equal(sessionOf(game).patternPlay.stash, null,
        quest + ': Undo sets the stashed icon aside');
      assert.equal(sessionOf(game).patternPlay.stashHeld, 'worlds/rocket',
        quest + ': the set-aside icon is held for Redo');
      assert.equal(sessionOf(game).collection.length, 1,
        quest + ': Undo never changes the counter');
      assert.equal(game.d.querySelectorAll('.pattern-play-undo').length, 1,
        quest + ': still exactly one pattern button');
      const redoBtn = game.d.querySelector('.pattern-play-undo');
      assert.equal(redoBtn.dataset.mode, 'redo',
        quest + ': the button becomes Redo after an Undo');
      assert.equal(redoBtn.querySelector(
        '.pattern-play-undo-label').textContent, 'Redo',
        quest + ': the label says Redo');
      assert.equal(redoBtn.getAttribute('aria-label'),
        'Put back the rocket piece',
        quest + ': the button names the piece it puts back');
      assert(redoBtn.querySelector('.pattern-play-arrow'),
        quest + ': the button face carries the up-arrow');
      assert(redoBtn.querySelector(
        '.pattern-play-redo-icon .pattern-play-redo-glyph'),
        quest + ': the removed icon is composited on the arrow');
      assert.equal(game.d.querySelector('.pattern-play-redo'), null,
        quest + ': no ghost sits in the pattern row');
      const slot = game.d.querySelector(
        '.pattern-play-sequence .pattern-play-slot');
      assert(slot, quest + ': the blank circle stands in the slot');
      const tokens = game.d.querySelectorAll(
        '.pattern-play-sequence .pattern-play-token');
      assert.equal(tokens[tokens.length - 1], slot,
        quest + ': nothing is rendered after the blank circle');
      /* Undo returns to the choosing state: the palette
       * re-renders, live, alongside the Redo arrow — she can
       * pick a different icon or restore this one. */
      const choices = game.d.querySelectorAll('.pattern-play-choice');
      assert.equal(choices.length, PP.PALETTE.length,
        quest + ': the palette re-renders after the Undo');
      assert([...choices].every(b => !b.disabled),
        quest + ': the re-rendered palette is live');
      const trayEl = game.d.querySelector('.pattern-play-tray');
      assert(redoBtn.compareDocumentPosition(trayEl) &
        game.d.defaultView.Node.DOCUMENT_POSITION_FOLLOWING,
        quest + ': the Undo row precedes the palette');
      redoBtn.click();
      assert.equal(sessionOf(game).patternPlay.stash, 'worlds/rocket',
        quest + ': tapping Redo restores the stash');
      assert.deepEqual(sessionOf(game).patternPlay.icons, [],
        quest + ': the restored stash still counts as unlanded');
      assert.equal(game.d.querySelector(
        '.pattern-play-sequence .pattern-play-slot'), null,
        quest + ': the circle is filled again once restored');
      const backBtn = game.d.querySelector('.pattern-play-undo');
      assert.equal(backBtn.dataset.mode, 'undo',
        quest + ': the button is Undo again after the put-back');
      const restored = game.d.querySelector(
        '.pattern-play-token[data-icon="worlds/rocket"]' +
        ':not(.pattern-play-ghost)');
      assert(restored.classList.contains('pattern-play-newest'),
        quest + ': the restored icon is the enlarged newest again');
      assert.equal(game.d.querySelector('.pattern-play-choice'), null,
        quest + ': redoing the pick hides the palette again');
      assert.equal(sessionOf(game).collection.length, 1,
        quest + ': the put-back never changes the counter');

      // Next starts the next exercise; solving it LANDS the
      // rocket (that exercise was the one it was chosen for)
      // and leads to a second visit, where the heart becomes
      // the new stash on top of the landed rocket.
      clickNext(game);
      await waitFor(() => game.d.body.dataset.phase !== 'complete',
        quest + ': next problem started');
      await solveByGuess(game);
      await toPatternScreen(game);
      assert.deepEqual(sessionOf(game).patternPlay.icons, ['worlds/rocket'],
        quest + ': the rocket landed when its exercise completed');
      await pickIcon(game, 'celebrations/heart');
      assert.equal(sessionOf(game).patternPlay.stash, 'celebrations/heart',
        quest + ': the heart is the new stash');
      assert.deepEqual(sessionOf(game).patternPlay.icons, ['worlds/rocket'],
        quest + ': the pattern row carries into the next visit');
      assert.equal(sessionOf(game).collection.length, 2,
        quest + ': second win counted exactly once');
      clickNext(game);
      await waitFor(() => game.d.body.dataset.phase !== 'complete',
        quest + ': third problem started');

      // Mid-exercise: the strip carries the pending stash in
      // its circle and the one button, never the palette; an
      // Undo there cancels the stash — touching neither the
      // exercise nor the counter — and the button becomes the
      // same Redo arrow under the strip's row, its circle
      // standing blank (no ghost anywhere).
      await waitFor(() => game.d.querySelector(
        '#quest-pattern-strip .pattern-play-undo'), quest + ': strip Undo present');
      assert.equal(game.d.querySelector(
        '#quest-pattern-strip .pattern-play-choice'), null,
        quest + ': no palette mid-exercise');
      assert(game.d.querySelector(
        '#quest-pattern-strip .pattern-play-pending'),
        quest + ': the heart rides inside the strip\'s circle');
      const before = operands(game);
      game.d.querySelector('#quest-pattern-strip .pattern-play-undo').click();
      assert.equal(sessionOf(game).patternPlay.stash, null,
        quest + ': mid-exercise Undo cancels the stash');
      assert.equal(sessionOf(game).patternPlay.stashHeld, 'celebrations/heart',
        quest + ': the cancelled stash is held for Redo');
      assert.deepEqual(sessionOf(game).patternPlay.icons, ['worlds/rocket'],
        quest + ': the landed pattern is untouched by the cancel');
      assert.deepEqual(operands(game), before,
        quest + ': the exercise is untouched by the Undo');
      assert.equal(sessionOf(game).collection.length, 2,
        quest + ': the counter is untouched by the Undo');
      const stripBtn = game.d.querySelector(
        '#quest-pattern-strip .pattern-play-undo');
      assert.equal(stripBtn.dataset.mode, 'redo',
        quest + ': the strip button becomes Redo too');
      assert.equal(stripBtn.querySelector(
        '.pattern-play-undo-label').textContent, 'Redo',
        quest + ': the strip label says Redo');
      assert.equal(stripBtn.getAttribute('aria-label'),
        'Put back the heart piece',
        quest + ': the strip button names the held piece');
      assert.equal(game.d.querySelector(
        '#quest-pattern-strip .pattern-play-redo'), null,
        quest + ': no ghost rides the strip');
      assert(game.d.querySelector(
        '#quest-pattern-strip .pattern-play-slot'),
        quest + ': the cancelled stash leaves its circle blank');
      assert.equal(game.d.querySelector(
        '#quest-pattern-strip .pattern-play-pending'), null,
        quest + ': the pending icon is out of the circle');
      stripBtn.click();
      assert.equal(sessionOf(game).patternPlay.stash, 'celebrations/heart',
        quest + ': tapping the strip Redo restores the stash');
      /* No second undo in a row: with a redo pending, the
       * button offers Redo only — clicking it restores rather
       * than peeling anything else. */
      game.d.querySelector('#quest-pattern-strip .pattern-play-undo').click();
      assert.equal(sessionOf(game).patternPlay.stashHeld, 'celebrations/heart',
        quest + ': the strip Undo holds the heart again');
      game.d.querySelector('#quest-pattern-strip .pattern-play-undo').click();
      assert.equal(sessionOf(game).patternPlay.stash, 'celebrations/heart',
        quest + ': the next click is the put-back, not a peel');
    } finally { game.close(); }
  }

  // Next-without-pick still counts the win exactly once.
  {
    const game = boot('addition', { session: startSession(patternSeed([]), 0) });
    try {
      await solveByGuess(game);
      await toPatternScreen(game);
      clickNext(game);
      await waitFor(() => game.d.body.dataset.phase !== 'complete',
        'next problem started');
      const session = sessionOf(game);
      assert.equal(session.wins, 1, 'the win counted once');
      assert.equal(session.collection.length, 1,
        'the prize landed without a pick');
      assert.deepEqual(session.patternPlay.icons, [],
        'no icon was placed');
    } finally { game.close(); }
  }

  console.log('Pattern Victories passed: ledger model suites plus ' +
    'Pattern Rework DOM integration (pattern screen, palette, ' +
    'stash pick and landing, Undo/Redo on screen and mid-exercise).');
})().catch(error => { console.error(error); process.exit(1); });
