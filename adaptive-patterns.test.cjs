'use strict';
/* Child-directed adaptive patterns: targeted adversarial cases,
 * exhaustive plausible-unit oracle checks, and bounded state-machine
 * exploration against an independent reference model. */
const assert = require('node:assert/strict');
const PV = require('./pattern-victories.js');

const A = 'star', B = 'regroup', C = 'chest';
const clone = value => JSON.parse(JSON.stringify(value));

function seedState(active, options = {}) {
  const state = PV.createState();
  for (const stamp of options.collected || []) {
    PV.recordWin(state, { stamp, eligible: false }, {});
  }
  for (const stamp of active || []) {
    const ident = state.nextSeq++;
    state.events.push({ id: 'v' + ident, seq: ident, stamp,
      kind: 'arithmetic', status: 'active', eligible: true,
      collectedSeq: null });
    state.eligibleCount++;
  }
  if (options.invitation) state.invitation = clone(options.invitation);
  if (options.candidate) state.candidate = clone(options.candidate);
  state.exploration = !!options.exploration;
  state.explorationResponsive = !!options.explorationResponsive;
  return state;
}
function guidanceOf(state) {
  if (state.invitation) {
    const info = PV.invitationInfo(state);
    return { kind: 'invitation', core: info.core, key: info.key,
      expectedNext: info.expectedNext };
  }
  if (state.candidate && !state.explorationResponsive) {
    const info = PV.candidateInfo(state);
    if (info) return { kind: 'candidate', core: info.core,
      key: info.guidanceKey, expectedNext: info.expectedNext };
  }
  return null;
}
function chosen(state, stamp, expected, options = {}) {
  const guidance = guidanceOf(state);
  PV.setPendingChoice(state, {
    stamp, mode: stamp === C ? 'super' : 'normal', a: 1, b: 2,
    operation: 'addition',
    expectedNext: expected || null,
    invitationKey: guidance && guidance.kind === 'invitation'
      ? guidance.key : null,
    guidanceKind: guidance ? guidance.kind : null,
    guidanceKey: guidance ? guidance.key : null,
    expectedAvailable: expected ? options.expectedAvailable !== false : null,
    mismatch: !!options.mismatch
  });
  return PV.recordWin(state, { stamp, eligible: true }, options.record || {});
}
function activeStamps(state) {
  return PV.activeEvents(state).map(e => e.stamp);
}
function assertAccounting(state, label) {
  const totals = PV.totals(state);
  assert.equal(totals.total, totals.arithmetic + totals.bonuses, label);
  assert.equal(totals.total, totals.collected + totals.active, label);
  const ids = state.events.map(e => e.id);
  assert.equal(new Set(ids).size, ids.length, label + ': ids unique');
  const activeIds = new Set(PV.activeEvents(state).map(e => e.id));
  if (state.invitation) {
    assert(state.invitation.core.length >= 2 &&
      state.invitation.core.length <= 6, label + ': core length');
    assert(PV.isValidCore(state.invitation.core), label + ': valid core');
    assert((state.invitation.deviationIds || []).length <= 1,
      label + ': committed deviation evidence at most one');
    for (const id of [...(state.invitation.supportIds || []),
        ...(state.invitation.deviationIds || [])]) {
      assert(activeIds.has(id), label + ': guidance id active ' + id);
    }
    if (state.invitation.source === 'generated') {
      assert.deepEqual(state.invitation.supportIds || [], [],
        label + ': generated guidance has no support');
    }
  }
  if (state.candidate) {
    assert((state.candidate.deviationIds || []).length <= 1,
      label + ': candidate evidence at most one');
    for (const id of state.candidate.deviationIds || []) {
      assert(activeIds.has(id), label + ': candidate deviation active');
    }
  }
  if (state.exploration) assert(!state.invitation,
    label + ': exploration has no invitation');
  return totals;
}

/* ---------- targeted behavior ---------- */
{
  // Repeated deviation + repair never accumulates or expires.
  const state = seedState([], { invitation: {
    core: [A, B], offeredSeq: 0, source: 'generated',
    supportIds: [], deviationIds: [] } });
  chosen(state, A, A);
  for (let i = 0; i < 20; i++) {
    const deviation = chosen(state, C, B);
    assert.deepEqual(state.invitation.core, [A, B]);
    assert.deepEqual(state.invitation.deviationIds, [deviation.event.id]);
    const before = PV.totals(state).total;
    PV.erase(state, deviation.event.id, {});
    assert.equal(PV.totals(state).total, before, 'repair preserves total');
    assert.deepEqual(state.invitation.deviationIds, []);
    assert.deepEqual(activeStamps(state), [A]);
  }
  const done = chosen(state, B, B);
  assert(done.completion, 'guidance still completes after 20 repairs');
  assertAccounting(state, 'repeated repair');
}
{
  // Repair after an intervening match does not resurrect evidence.
  const state = seedState([], { invitation: {
    core: [A, B], offeredSeq: 0, source: 'generated',
    supportIds: [], deviationIds: [] } });
  const first = chosen(state, C, A);
  chosen(state, A, A);
  const second = chosen(state, C, B);
  assert.deepEqual(state.invitation.deviationIds, [second.event.id]);
  const match = PV.activeEvents(state)[1];
  PV.erase(state, match.id, {});
  assert.deepEqual(activeStamps(state), [C, C]);
  assert.deepEqual(state.invitation.deviationIds, [second.event.id],
    'collecting intervening match does not make deviations consecutive');
  assert.notEqual(first.event.id, second.event.id);
  assertAccounting(state, 'repair after match');
}
{
  // No supported unit at threshold: exploration, then emergence.
  const state = seedState([], { invitation: {
    core: [C, A], offeredSeq: 0, source: 'generated',
    supportIds: [], deviationIds: [] } });
  chosen(state, B, C);
  const entered = chosen(state, A, C);
  assert(entered.explorationStarted && state.explorationResponsive);
  assert.equal(state.invitation, null);
  const adapted = chosen(state, B, null);
  assert(adapted.guidanceAdapted);
  assert.deepEqual(state.invitation.core, [A, B], 'BAB supports AB');
  assert.equal(state.invitation.source, 'adapted');
  assert.equal(PV.totals(state).bonuses, 0, 'adaptation alone pays nothing');
  chosen(state, A, A);
  const done = chosen(state, B, B);
  assert(done.completion, 'fresh adapted unit pays once');
  assert.equal(PV.totals(state).bonuses, 1);
  assert.deepEqual(activeStamps(state), [], 'support + fresh consumed');
  assertAccounting(state, 'exploration emergence');
}
{
  // Rotation: AAB guidance, ABB departures, ABBA supports BBA.
  const state = seedState([], { invitation: {
    core: [A, A, B], offeredSeq: 0, source: 'generated',
    supportIds: [], deviationIds: [] } });
  chosen(state, A, A);
  chosen(state, B, A);
  const entered = chosen(state, B, A);
  assert(entered.explorationStarted);
  chosen(state, A, null);
  assert.deepEqual(state.invitation.core, [B, B, A]);
  chosen(state, B, B); chosen(state, B, B);
  const done = chosen(state, A, A);
  assert(done.completion);
  assertAccounting(state, 'rotation');
}
{
  // Existing compatible cycle beats a shorter new interpretation.
  const state = seedState([A, A, B], { invitation: {
    core: [B, A, A], offeredSeq: 3, source: 'generated',
    supportIds: [], deviationIds: ['v1'] } });
  const result = chosen(state, A, B);
  assert(result.guidanceAdapted);
  assert.deepEqual(state.invitation.core, [A, B, A],
    'existing AAB cycle phase-aligns to ABA, beating shorter BA');
}
{
  // Otherwise shortest meaningful unit wins.
  const state = seedState([A, A, B], { invitation: {
    core: [C, A], offeredSeq: 3, source: 'generated',
    supportIds: [], deviationIds: ['v1'] } });
  chosen(state, A, C);
  assert.deepEqual(state.invitation.core, [B, A]);
}
{
  // Trivial/redundant sequences never fabricate guidance.
  for (const seq of [[A, A, A, A], [B, B], [A, C, C]]) {
    const state = seedState(seq, { exploration: true,
      explorationResponsive: true });
    PV.erase(state, PV.activeEvents(state)[0].id, {});
    assert(!state.invitation || PV.isValidCore(state.invitation.core),
      'no trivial core from ' + seq.join(','));
  }
  const state = seedState([], { invitation: {
    core: [A, B], offeredSeq: 0, source: 'generated',
    supportIds: [], deviationIds: [] } });
  chosen(state, A, A); chosen(state, C, B);
  const entered = chosen(state, C, A);
  assert(entered.explorationStarted, 'ACC is not yet a repeating unit');
}
{
  // Repeated adaptation: adapted AB, deviations C then B -> CB.
  const state = seedState([B, A, B], { invitation: {
    core: [A, B], offeredSeq: 3, source: 'adapted',
    supportIds: ['v1', 'v2', 'v3'], deviationIds: [] } });
  chosen(state, C, A);
  assert.deepEqual(state.invitation.core, [A, B], 'one deviation retains');
  const result = chosen(state, B, A);
  assert(result.guidanceAdapted);
  assert.deepEqual(state.invitation.core, [C, B]);
  assert.equal(PV.totals(state).bonuses, 0);
  assertAccounting(state, 'repeated adaptation');
}
{
  // Responsive exploration collection can reveal emergence;
  // spontaneous exploration preserves discovery thresholds.
  const responsive = seedState([B, C, A, B], {
    exploration: true, explorationResponsive: true });
  PV.erase(responsive, PV.activeEvents(responsive)[2].id, {});
  assert.deepEqual(responsive.invitation.core, [C, B]);
  assert.equal(PV.totals(responsive).bonuses, 0);

  const spontaneous = seedState([B, C, A, B], { exploration: true });
  PV.erase(spontaneous, PV.activeEvents(spontaneous)[2].id, {});
  assert.equal(spontaneous.invitation, null,
    'BCB alone does not become spontaneous adapted guidance');
  assert(spontaneous.exploration && !spontaneous.explorationResponsive);
}
{
  // Guided collection never adapts, even if it reveals a unit.
  const state = seedState([B, A, B, C], { invitation: {
    core: [A, B], offeredSeq: 4, source: 'generated',
    supportIds: [], deviationIds: ['v4'] } });
  PV.erase(state, PV.activeEvents(state)[0].id, {});
  assert.deepEqual(activeStamps(state), [A, B, C]);
  assert.deepEqual(state.invitation.core, [A, B]);
  assert.deepEqual(state.invitation.deviationIds, ['v4']);
}
{
  // Support/progress/all-stamp collection.
  const support = seedState([B, A, B], { invitation: {
    core: [A, B], offeredSeq: 3, source: 'adapted',
    supportIds: ['v1', 'v2', 'v3'], deviationIds: [] } });
  PV.erase(support, 'v2', {});
  assert.deepEqual(support.invitation.core, [A, B]);
  assert.deepEqual(support.invitation.supportIds, ['v1', 'v3']);
  chosen(support, A, A);
  assert(chosen(support, B, B).completion);
  assert.equal(PV.totals(support).bonuses, 1);
  assertAccounting(support, 'support collection');

  const progress = seedState([], { invitation: {
    core: [A, B, C], offeredSeq: 0, source: 'generated',
    supportIds: [], deviationIds: [] } });
  chosen(progress, A, A);
  const second = chosen(progress, B, B);
  PV.erase(progress, second.event.id, {});
  assert.equal(PV.invitationInfo(progress).expectedNext, B);
  assert.deepEqual(progress.invitation.deviationIds, []);

  const guided = seedState([A, C], { invitation: {
    core: [A, B], offeredSeq: 0, source: 'generated',
    supportIds: [], deviationIds: ['v2'] } });
  PV.erase(guided, 'v2', {});
  PV.erase(guided, 'v1', {});
  assert.deepEqual(guided.invitation.core, [A, B],
    'collecting all guided stamps keeps guidance');
  assert.equal(PV.invitationInfo(guided).progressIds.length, 0);

  const exploration = seedState([A, C], {
    exploration: true, explorationResponsive: true });
  PV.erase(exploration, 'v1', { alphabet: [A, B], rand: () => 0 });
  PV.erase(exploration, 'v2', { alphabet: [A, B], rand: () => 0 });
  assert(!exploration.exploration && exploration.invitation,
    'collecting all exploration stamps starts a fresh generated cycle');
  assert.equal(exploration.invitation.source, 'generated');
}
{
  // Unavailable expected neither counts nor clears; later-symbol
  // unavailable still counts when expected itself was offered.
  const unavailable = seedState([], { invitation: {
    core: [A, B], offeredSeq: 0, source: 'generated',
    supportIds: [], deviationIds: [] } });
  chosen(unavailable, C, A);
  chosen(unavailable, B, A, { expectedAvailable: false });
  assert.equal(unavailable.invitation.deviationIds.length, 1,
    'unavailable-expected choice leaves evidence unchanged');
  assert.deepEqual(unavailable.invitation.core, [A, B]);

  const later = seedState([], { invitation: {
    core: [A, B, C], offeredSeq: 0, source: 'generated',
    supportIds: [], deviationIds: [] } });
  chosen(later, B, A);
  assert.equal(later.invitation.deviationIds.length, 1,
    'expected A was offered even though later C may be unavailable');
}
{
  // Forced/Power/transfer/peek outcomes do not alter evidence;
  // a reserved choice is judged by its captured opportunity.
  const state = seedState([], { invitation: {
    core: [A, B], offeredSeq: 0, source: 'generated',
    supportIds: [], deviationIds: [] } });
  chosen(state, C, A);
  for (const stamp of ['power', 'transfer', B]) {
    PV.recordWin(state, { stamp, eligible: false }, {});
    assert.equal(state.invitation.deviationIds.length, 1);
    assert.deepEqual(activeStamps(state), [C]);
  }
  const reserved = chosen(state, B, A);
  assert(reserved.explorationStarted || reserved.guidanceAdapted,
    'reserved second deviation is judged after forced steps');
}
{
  // Candidate discovery guidance: repair, then adaptation.
  const state = seedState([A, B, A, B], { exploration: true,
    candidate: { core: [A, B], startId: 'v1', deviationIds: [] } });
  const deviation = chosen(state, C, A);
  assert.deepEqual(state.candidate.deviationIds, [deviation.event.id]);
  PV.erase(state, deviation.event.id, {});
  assert.deepEqual(state.candidate.deviationIds, []);
  chosen(state, C, A);
  const adapted = chosen(state, B, A);
  assert(adapted.guidanceAdapted);
  assert.deepEqual(state.invitation.core, [C, B]);
  assertAccounting(state, 'candidate adaptation');
}

{
  // Responsive exploration supersedes candidate guidance in
  // presentation too: no examples, expected stamp, or grouping.
  const state = seedState([A, B, A, B], { exploration: true,
    candidate: { core: [A, B], startId: 'v1', deviationIds: [] } });
  chosen(state, C, A);
  const entered = chosen(state, C, A);
  assert(entered.explorationStarted && state.explorationResponsive);
  const presentation = PV.derivePresentation({
    enabled: true, forced: false, completion: false, preview: false,
    candidate: PV.candidateInfo(state), invitation: null,
    exploration: true, explorationResponsive: true,
    activeCount: PV.activeEvents(state).length, choices: [A, B, C] });
  assert.equal(presentation.context, 'exploration');
  assert.equal(presentation.showExamples, false);
  assert.equal(presentation.groupCandidate, false);
  assert.equal(presentation.expectedNext, null);
  assert.equal(presentation.slots, 2);
}
{
  // Automatic sweeping never silently repairs candidate deviation
  // evidence; an unprotected stamp banks first.
  const state = seedState([A, B, A, B, C], { exploration: true,
    candidate: { core: [A, B], startId: 'v1', deviationIds: ['v5'] } });
  let banked = [];
  for (let i = 0; i < 14; i++) {
    const result = PV.recordWin(state, { stamp: C, eligible: true },
      { expectedNext: A, guidanceKind: 'candidate',
        guidanceKey: PV.candidateInfo(state).guidanceKey,
        expectedAvailable: false, alphabet: [A, B, C] });
    banked = banked.concat(result.bankedIds || []);
  }
  assert.deepEqual(state.candidate.deviationIds, ['v5']);
  assert(!banked.includes('v5'));
  assertAccounting(state, 'candidate deviation sweep protection');
}
{
  // Discovery timing: weak adapted support, then two earned units.
  const state = seedState([B, A], { exploration: true,
    explorationResponsive: true });
  const adapt = chosen(state, B, null);
  assert(adapt.guidanceAdapted && !adapt.discovery && !adapt.completion);
  const discovered = chosen(state, A, A);
  assert(discovered.discovery, 'BABA forms two earned BA units');
  assert(!discovered.completion);
  assert(chosen(state, B, B).completion);
  assert.equal(PV.totals(state).bonuses, 1);
}
{
  // Length 5 and 6 adapted cores persist and pay for a fresh unit.
  for (const core of [[A, A, B, B, C], [A, A, B, B, B, C]]) {
    const support = [...core, core[0]];
    const state = seedState(support, {
      exploration: true, explorationResponsive: true });
    // A collection/addition boundary triggers emergence evaluation.
    const trigger = chosen(state, core[1], null);
    assert(trigger.guidanceAdapted, 'adapted length ' + core.length);
    const adaptedCore = state.invitation.core.slice();
    assert.equal(adaptedCore.length, core.length);
    const restored = PV.normalizeState(clone(state), []);
    assert.deepEqual(restored.invitation.core, adaptedCore,
      'length ' + core.length + ' persists');
    assert.deepEqual(restored.invitation.supportIds,
      state.invitation.supportIds);
    let result = null;
    for (const stamp of adaptedCore) {
      result = chosen(state, stamp, PV.invitationInfo(state).expectedNext);
    }
    assert(result.completion, 'fresh length-' + core.length + ' unit pays');
    assert.equal(PV.totals(state).bonuses, 1);
    assertAccounting(state, 'length ' + core.length);
    const presentation = PV.derivePresentation({
      enabled: true, forced: false, completion: false, preview: false,
      candidate: null, activeCount: 0, choices: [A, B, C],
      invitation: { core: adaptedCore, progressIds: [],
        expectedNext: adaptedCore[0], deviationIds: [] } });
    assert.equal(presentation.slots, core.length);
    assert(presentation.showExamples && !presentation.showBonusTarget ||
      presentation.showBonusTarget);
  }
}
{
  // Denomination boundaries with support + fresh + bonus.
  for (const collected of [0, 4, 9, 49, 99]) {
    const state = seedState([B, A, B], {
      collected: Array(collected).fill(A),
      invitation: { core: [A, B], offeredSeq: stateSeq(collected + 3),
        source: 'adapted', supportIds: [], deviationIds: [] } });
    function stateSeq(n) { return n; }
    const active = PV.activeEvents(state);
    state.invitation.offeredSeq = active.at(-1).seq;
    state.invitation.supportIds = active.map(e => e.id);
    chosen(state, A, A);
    assert(chosen(state, B, B).completion);
    const totals = assertAccounting(state, 'denomination ' + collected);
    assert.equal(totals.collected, collected + 6);
    assert.equal(totals.active, 0);
  }
}
{
  // Arbitrary removals preserve total and accounting.
  for (let index = 0; index < 7; index++) {
    const state = seedState([A, B, C, A, B, C, A], {
      exploration: true, explorationResponsive: true });
    const before = PV.totals(state).total;
    PV.erase(state, PV.activeEvents(state)[index].id, {});
    assert.equal(PV.totals(state).total, before);
    assertAccounting(state, 'arbitrary removal ' + index);
  }
}
{
  // Legacy migration: departures forgiven, cooldown becomes
  // spontaneous exploration, candidate guidance remains candidate.
  const legacy = seedState([A, B, A, B], {});
  legacy.invitation = { core: [A, B], offeredSeq: 0,
    eligibleAtOffer: 0, departures: 99 };
  legacy.candidate = { core: [A, B], startId: 'v1' };
  const restored = PV.normalizeState(clone(legacy), []);
  assert.deepEqual(restored.invitation.deviationIds, []);
  assert.deepEqual(restored.candidate.core, [A, B]);

  const cooldown = seedState([A, C], {});
  cooldown.cooldownUntilEligible = 999;
  const explored = PV.normalizeState(clone(cooldown), []);
  assert(explored.exploration && !explored.explorationResponsive);

  const invalid = seedState([A, C], {});
  invalid.invitation = { core: [A, A], offeredSeq: 0 };
  const invalidRestored = PV.normalizeState(clone(invalid), []);
  assert(!invalidRestored.invitation && invalidRestored.exploration);
}
{
  // Reload/reconcile preserves guidance and does not adapt/pay.
  const state = seedState([B, A, B, C], { invitation: {
    core: [A, B], offeredSeq: 3, source: 'adapted',
    supportIds: ['v1', 'v2', 'v3'], deviationIds: ['v4'] } });
  const before = clone(state);
  const restored = PV.normalizeState(clone(state), []);
  PV.reconcile(restored, { alphabet: [A, B, C] });
  assert.deepEqual(restored.invitation, before.invitation);
  assert.equal(PV.totals(restored).bonuses, 0);
  assert.deepEqual(activeStamps(restored), [B, A, B, C]);
}

/* ---------- exhaustive plausible-unit oracle ---------- */
function oracleValid(core) {
  if (core.length < 2 || new Set(core).size < 2) return false;
  for (let d = 1; d < core.length; d++) {
    if (core.length % d === 0 &&
        core.every((stamp, i) => stamp === core[i % d])) return false;
  }
  return true;
}
function oraclePlausible(sequence, existing, responsive) {
  const supported = [];
  for (let p = 2; p <= 6; p++) {
    const threshold = responsive ? p + 1 : 2 * p;
    let best = null;
    for (let start = 0; start + threshold <= sequence.length; start++) {
      const suffix = sequence.slice(start);
      const periodic = suffix.every((stamp, i) =>
        i < p || stamp === suffix[i - p]);
      if (!periodic) continue;
      const core = sequence.slice(sequence.length - p);
      if (!oracleValid(core)) continue;
      if (!best || suffix.length > best.suffixLength) {
        best = { core, p, startIndex: start, suffixLength: suffix.length,
          supportStart: Math.max(start, sequence.length - 2 * p) };
      }
    }
    if (best) supported.push(best);
  }
  if (!supported.length) return null;
  if (existing) {
    const compatible = supported.find(unit =>
      unit.p === existing.length &&
      existing.some((_, offset) => unit.core.every((stamp, i) =>
        stamp === existing[(offset + i) % existing.length])));
    if (compatible) return compatible;
  }
  return supported[0];
}
function allSequences(alphabet, maxLength) {
  const out = [[]];
  let frontier = [[]];
  for (let length = 1; length <= maxLength; length++) {
    const next = [];
    for (const seq of frontier) {
      for (const stamp of alphabet) next.push([...seq, stamp]);
    }
    out.push(...next);
    frontier = next;
  }
  return out;
}
{
  const existingCores = [null, [A, B], [B, A], [A, B, A], [B, A, B],
    [A, A, B], [A, B, C], [A, B, B, A], [A, B, C, A, B],
    [A, A, B, A, B, C]];
  const sequences = [
    ...allSequences([A, B], 12),
    ...allSequences([A, B, C], 9)
  ];
  let checks = 0;
  for (const sequence of sequences) {
    const state = seedState(sequence, {});
    const active = PV.activeEvents(state);
    for (const responsive of [true, false]) {
      for (const existing of existingCores) {
        const expected = oraclePlausible(sequence, existing, responsive);
        const actual = PV.plausibleUnit(state, existing, responsive);
        const label = JSON.stringify({ sequence, existing, responsive });
        if (!expected) {
          assert.equal(actual, null, label);
        } else {
          assert(actual, label);
          assert.deepEqual(actual.core, expected.core, label + ' core');
          assert.equal(actual.p, expected.p, label + ' period');
          assert.equal(actual.startIndex, expected.startIndex,
            label + ' suffix start');
          assert.equal(actual.suffixLength, expected.suffixLength,
            label + ' suffix length');
          assert.deepEqual(actual.supportIds,
            active.slice(expected.supportStart).map(e => e.id),
            label + ' support');
        }
        checks++;
      }
    }
  }
  assert(checks > 500000, 'exhaustive plausible checks: ' + checks);
}


/* ---------- bounded state-machine reference model ---------- */
function refSeed(active, options = {}) {
  const state = seedState(active, options);
  return clone(state);
}
function refActive(state) {
  return state.events.filter(e => e.status === 'active');
}
function refCandidateAt(state, start, p) {
  const active = refActive(state);
  const stamps = active.map(e => e.stamp);
  if (start + 2 * p > stamps.length) return null;
  const core = stamps.slice(start, start + p);
  if (!oracleValid(core)) return null;
  for (let i = 0; i < 2 * p; i++) {
    if (stamps[start + i] !== core[i % p]) return null;
  }
  let matched = 2 * p;
  while (matched < 3 * p && start + matched < stamps.length &&
      stamps[start + matched] === core[matched % p]) matched++;
  const ids = active.slice(start, start + 2 * p).map(e => e.id);
  return { core, startIndex: start, startId: active[start].id, p,
    matched, span: stamps.length - start, ids, key: ids.join(',') };
}
function refChooseCandidate(state) {
  const active = refActive(state);
  const candidates = [];
  for (let start = 0; start < active.length; start++) {
    for (let p = 2; p <= 6; p++) {
      const candidate = refCandidateAt(state, start, p);
      if (candidate) candidates.push(candidate);
    }
  }
  if (!candidates.length) return null;
  const existing = state.candidate && candidates.find(candidate =>
    candidate.startId === state.candidate.startId &&
    candidate.core.join(',') === state.candidate.core.join(','));
  const best = candidates.slice().sort((x, y) =>
    y.matched - x.matched ||
    (x.span === x.matched ? 0 : 1) - (y.span === y.matched ? 0 : 1) ||
    x.p - y.p || y.startIndex - x.startIndex)[0];
  if (existing && best.matched < existing.matched) return existing;
  if (existing && best.matched === existing.matched &&
      existing.span === existing.matched) return existing;
  return best;
}
function refCandidateInfo(state) {
  if (!state.candidate) return null;
  const active = refActive(state);
  const start = active.findIndex(e => e.id === state.candidate.startId);
  if (start < 0) return null;
  const info = refCandidateAt(state, start, state.candidate.core.length);
  if (!info || info.core.join(',') !== state.candidate.core.join(',')) {
    return null;
  }
  info.expectedNext = info.matched < 3 * info.p
    ? info.core[info.matched % info.p] : null;
  info.deviationIds = (state.candidate.deviationIds || []).slice();
  info.guidanceKey = info.core.join(',') + '@' + info.startId;
  return info;
}
function refInvitationProgress(state) {
  if (!state.invitation) return [];
  const active = refActive(state);
  const core = state.invitation.core;
  for (let length = Math.min(core.length - 1, active.length);
      length > 0; length--) {
    const suffix = active.slice(active.length - length);
    if (suffix.every((e, i) => e.stamp === core[i] &&
        e.seq > state.invitation.offeredSeq)) {
      return suffix.map(e => e.id);
    }
  }
  return [];
}
function refGuidance(state) {
  if (state.invitation) {
    const progress = refInvitationProgress(state);
    return { kind: 'invitation', core: state.invitation.core,
      key: state.invitation.core.join(',') + '@' +
        state.invitation.offeredSeq,
      expectedNext: state.invitation.core[progress.length] };
  }
  if (state.candidate && !state.explorationResponsive) {
    const info = refCandidateInfo(state);
    if (info) return { kind: 'candidate', core: info.core,
      key: info.guidanceKey, expectedNext: info.expectedNext };
  }
  return null;
}
function refPrune(state) {
  const activeIds = new Set(refActive(state).map(e => e.id));
  if (state.invitation) {
    state.invitation.supportIds =
      (state.invitation.supportIds || []).filter(id => activeIds.has(id));
    state.invitation.deviationIds =
      (state.invitation.deviationIds || []).filter(id => activeIds.has(id));
  }
  if (state.candidate) {
    state.candidate.deviationIds =
      (state.candidate.deviationIds || []).filter(id => activeIds.has(id));
  }
}
function refCollect(state, ids) {
  const wanted = new Set(ids);
  const collected = [];
  for (const event of state.events) {
    if (wanted.has(event.id) && event.status === 'active') {
      event.status = 'collected';
      event.eligible = false;
      event.collectedSeq = state.nextSeq++;
      collected.push(event.id);
    }
  }
  return collected;
}
function refAdoptAdapted(state, unit) {
  const active = refActive(state);
  const supportIds = active.slice(unit.supportStart).map(e => e.id);
  if (state.invitation &&
      state.invitation.core.join(',') === unit.core.join(',')) {
    state.invitation.supportIds = supportIds;
    state.invitation.deviationIds = [];
    state.invitation.source = 'adapted';
  } else {
    state.invitation = { core: unit.core.slice(),
      offeredSeq: state.nextSeq - 1, source: 'adapted',
      supportIds, deviationIds: [] };
  }
  state.exploration = false;
  state.explorationResponsive = false;
  if (state.candidate) state.candidate.deviationIds = [];
  state.lastInvitationKey = unit.core.join('\u0001');
}
function refAdoptCandidate(state, info) {
  const active = refActive(state);
  const support = active.slice(info.startIndex, info.startIndex + 2 * info.p);
  const remainder = active.slice(info.startIndex + 2 * info.p);
  const fragment = remainder.length < info.p &&
    remainder.every((e, i) => e.stamp === info.core[i]);
  state.invitation = { core: info.core.slice(),
    offeredSeq: fragment && support.length
      ? support.at(-1).seq : state.nextSeq - 1,
    source: 'adapted', supportIds: support.map(e => e.id),
    deviationIds: [] };
  state.exploration = false;
  state.explorationResponsive = false;
  if (state.candidate) state.candidate.deviationIds = [];
  state.lastInvitationKey = info.core.join('\u0001');
}
function refEnterExploration(state, responsive) {
  state.invitation = null;
  state.exploration = true;
  state.explorationResponsive = !!responsive;
  if (state.candidate) state.candidate.deviationIds = [];
}
function refRefreshCandidate(state) {
  const previous = state.candidate;
  const chosen = refChooseCandidate(state);
  state.candidate = chosen ? { core: chosen.core.slice(),
    startId: chosen.startId,
    deviationIds: previous && previous.startId === chosen.startId &&
      previous.core.join(',') === chosen.core.join(',')
      ? (previous.deviationIds || []).slice() : [] } : null;
  return refCandidateInfo(state);
}
function refEnforceBound(state, result) {
  refPrune(state);
  const protectedIds = () => {
    const ids = new Set();
    if (state.invitation) {
      for (const id of [...(state.invitation.supportIds || []),
          ...(state.invitation.deviationIds || []),
          ...refInvitationProgress(state)]) ids.add(id);
    }
    const info = refCandidateInfo(state);
    if (info) {
      for (const event of refActive(state).slice(info.startIndex,
          info.startIndex + info.matched)) ids.add(event.id);
    }
    return ids;
  };
  const bankOldest = protectedOnly => {
    const protectedSet = protectedIds();
    const event = refActive(state).find(e =>
      protectedSet.has(e.id) === protectedOnly);
    if (!event) return false;
    result.bankedIds.push(...refCollect(state, [event.id]));
    refPrune(state);
    return true;
  };
  while (!state.candidate && refActive(state).length > 12 &&
      bankOldest(false)) {}
  while (refActive(state).length > 18) {
    if (!bankOldest(false) && !bankOldest(true)) break;
  }
  refPrune(state);
}
function refNoteDiscovery(state, emit, result) {
  const info = refCandidateInfo(state);
  if (!info || state.celebratedDiscoveries.includes(info.key)) return;
  state.celebratedDiscoveries.push(info.key);
  if (state.celebratedDiscoveries.length > 64) {
    state.celebratedDiscoveries =
      state.celebratedDiscoveries.slice(-64);
  }
  if (emit) result.discovery = { core: info.core.slice(), p: info.p,
    startId: info.startId, ids: info.ids.slice(), key: info.key,
    matched: info.matched, span: info.span };
}
function refEvaluate(state, previousGuidance, emitDiscovery, result) {
  refPrune(state);
  let candidate = refRefreshCandidate(state);
  if (state.exploration) {
    if (!refActive(state).length) {
      state.exploration = false;
      state.explorationResponsive = false;
    } else if (state.explorationResponsive) {
      if (candidate && candidate.span === candidate.matched) {
        refAdoptCandidate(state, candidate);
        result.guidanceAdapted = true;
      } else {
        const unit = oraclePlausible(
          refActive(state).map(e => e.stamp), null, true);
        if (unit) {
          refAdoptAdapted(state, unit);
          result.guidanceAdapted = true;
        }
      }
    }
  } else if (!state.invitation && !candidate &&
      previousGuidance === 'candidate' && refActive(state).length) {
    refEnterExploration(state, false);
    result.explorationStarted = true;
  }
  refEnforceBound(state, result);
  candidate = refRefreshCandidate(state);
  if (!state.invitation && !state.exploration && !candidate &&
      previousGuidance === 'candidate' && refActive(state).length) {
    refEnterExploration(state, false);
    result.explorationStarted = true;
  }
  refNoteDiscovery(state, emitDiscovery, result);
}
function refAward(state, completion, kind, bankPrefixIds) {
  const key = completion.ids.join(',');
  if (state.paidPatterns.includes(key)) return null;
  state.paidPatterns.push(key);
  if (state.paidPatterns.length > 24) {
    state.paidPatterns = state.paidPatterns.slice(-24);
  }
  const bankedIds = refCollect(state, bankPrefixIds || []);
  const attemptIds = refCollect(state, completion.ids);
  const seq = state.nextSeq++;
  const bonus = { id: 'v' + seq, seq, stamp: 'pattern', kind: 'bonus',
    status: 'collected', eligible: false, collectedSeq: seq };
  state.events.push(bonus);
  state.candidate = null;
  state.invitation = null;
  state.exploration = false;
  state.explorationResponsive = false;
  state.generatedLevel = Math.min(3, state.generatedLevel + 1);
  return { kind, core: completion.core.slice(), p: completion.p,
    attemptIds, bankedIds, bonusId: bonus.id };
}
function refCheckCompletion(state, result, endingAtEndOnly) {
  const active = refActive(state);
  const stamps = active.map(e => e.stamp);
  const discoveries = [];
  for (let p = 2; p <= 6; p++) {
    for (let start = 0; start + 3 * p <= stamps.length; start++) {
      if (endingAtEndOnly && start + 3 * p !== stamps.length) continue;
      const core = stamps.slice(start, start + p);
      if (!oracleValid(core)) continue;
      if (stamps.slice(start, start + 3 * p)
          .every((stamp, i) => stamp === core[i % p])) {
        discoveries.push({ core, startIndex: start, p,
          ids: active.slice(start, start + 3 * p).map(e => e.id) });
      }
    }
  }
  discoveries.sort((x, y) => {
    const candidateRank = item => state.candidate &&
      active[item.startIndex].id === state.candidate.startId &&
      item.core.join(',') === state.candidate.core.join(',') ? 0 : 1;
    return candidateRank(x) - candidateRank(y) ||
      (x.startIndex + 3 * x.p) - (y.startIndex + 3 * y.p) ||
      x.p - y.p || x.startIndex - y.startIndex;
  });
  if (discoveries.length) {
    const discovery = discoveries[0];
    result.completion = refAward(state, discovery, 'discovery',
      active.slice(0, discovery.startIndex).map(e => e.id));
    if (result.completion) {
      result.bankedIds.push(...result.completion.bankedIds);
      refEvaluate(state, 'none', false, result);
      return true;
    }
  }
  if (state.invitation) {
    const core = state.invitation.core;
    const suffix = refActive(state).slice(-core.length);
    if (suffix.length === core.length && suffix.every((e, i) =>
        e.stamp === core[i] && e.seq > state.invitation.offeredSeq)) {
      const supportIds = (state.invitation.supportIds || []).slice();
      result.completion = refAward(state,
        { core: core.slice(), p: core.length,
          ids: suffix.map(e => e.id) }, 'invitation', supportIds);
      if (result.completion) {
        result.bankedIds.push(...result.completion.bankedIds);
        refEvaluate(state, 'none', false, result);
        return true;
      }
    }
  }
  return false;
}
function refPreviousGuidance(state) {
  return state.invitation ? 'invitation'
    : state.explorationResponsive ? 'exploration'
    : state.candidate ? 'candidate'
    : state.exploration ? 'exploration' : 'none';
}
function refRecord(state, stamp, eligible, opportunity) {
  const result = { event: null, completion: null, bankedIds: [] };
  const previousGuidance = refPreviousGuidance(state);
  const seq = state.nextSeq++;
  const event = { id: 'v' + seq, seq, stamp, kind: 'arithmetic',
    status: eligible ? 'active' : 'collected', eligible,
    collectedSeq: eligible ? null : seq };
  state.events.push(event);
  result.event = event;
  if (!eligible) {
    result.bankedIds.push(event.id);
    return result;
  }
  state.eligibleCount++;
  if (!refCheckCompletion(state, result, true)) {
    const guidance = state.invitation ||
      (!state.explorationResponsive ? state.candidate : null);
    const guidanceKey = state.invitation
      ? state.invitation.core.join(',') + '@' + state.invitation.offeredSeq
      : guidance ? guidance.core.join(',') + '@' + guidance.startId : null;
    const counted = !!(guidance && opportunity && opportunity.expectedNext &&
      opportunity.expectedAvailable !== false &&
      (opportunity.invitationKey === guidanceKey ||
       opportunity.guidanceKey === guidanceKey));
    if (counted) {
      if (!Array.isArray(guidance.deviationIds)) guidance.deviationIds = [];
      if (stamp === opportunity.expectedNext) guidance.deviationIds = [];
      else if (!guidance.deviationIds.includes(event.id)) {
        guidance.deviationIds.push(event.id);
      }
    }
    if (guidance && (guidance.deviationIds || []).length >= 2) {
      const unit = oraclePlausible(
        refActive(state).map(e => e.stamp), guidance.core, true);
      if (unit) {
        refAdoptAdapted(state, unit);
        result.guidanceAdapted = true;
      } else {
        refEnterExploration(state, true);
        result.explorationStarted = true;
      }
    }
    refEvaluate(state, previousGuidance, true, result);
  }
  return result;
}
function refErase(state, eventId) {
  const result = { erasedId: null, completion: null, bankedIds: [] };
  const event = state.events.find(e => e.id === eventId);
  if (!event || event.status !== 'active' || event.kind !== 'arithmetic') {
    return result;
  }
  const previousGuidance = refPreviousGuidance(state);
  event.status = 'collected';
  event.eligible = false;
  event.collectedSeq = state.nextSeq++;
  result.erasedId = event.id;
  result.bankedIds.push(event.id);
  refPrune(state);
  if (!refCheckCompletion(state, result, false)) {
    refEvaluate(state, previousGuidance, true, result);
  }
  return result;
}
function canonical(state) {
  return {
    events: state.events.map(e => [e.id, e.seq, e.stamp, e.status,
      e.kind, e.eligible, e.collectedSeq]),
    nextSeq: state.nextSeq,
    eligibleCount: state.eligibleCount,
    invitation: state.invitation || null,
    candidate: state.candidate || null,
    exploration: !!state.exploration,
    explorationResponsive: !!state.explorationResponsive,
    generatedLevel: state.generatedLevel,
    invitationCount: state.invitationCount,
    lastInvitationKey: state.lastInvitationKey,
    paidPatterns: state.paidPatterns,
    celebratedDiscoveries: state.celebratedDiscoveries
  };
}
function canonicalResult(result) {
  return {
    eventId: result.event ? result.event.id : null,
    erasedId: result.erasedId || null,
    completion: result.completion ? {
      kind: result.completion.kind, core: result.completion.core,
      attemptIds: result.completion.attemptIds,
      bankedIds: result.completion.bankedIds,
      bonusId: result.completion.bonusId } : null,
    discovery: result.discovery ? {
      core: result.discovery.core, key: result.discovery.key } : null,
    guidanceAdapted: !!result.guidanceAdapted,
    explorationStarted: !!result.explorationStarted,
    bankedIds: result.bankedIds
  };
}
{
  const initials = [
    seedState([A], { invitation: { core: [A, B], offeredSeq: 0,
      source: 'generated', supportIds: [], deviationIds: [] } }),
    seedState([A, B], { invitation: { core: [A, B, C], offeredSeq: 0,
      source: 'generated', supportIds: [], deviationIds: [] } }),
    seedState([B, A, B], { invitation: { core: [A, B], offeredSeq: 3,
      source: 'adapted', supportIds: ['v1', 'v2', 'v3'],
      deviationIds: [] } }),
    seedState([B, A], { exploration: true, explorationResponsive: true }),
    seedState([A, B, A, B], { exploration: true,
      candidate: { core: [A, B], startId: 'v1', deviationIds: [] } }),
    seedState([A, C], {})
  ];
  const maxDepth = 6;
  let transitions = 0;
  for (const initial of initials) {
    const queue = [{ impl: clone(initial), ref: clone(initial),
      depth: 0, path: [] }];
    let queueIndex = 0;
    const abstractKey = state => {
      const active = PV.activeEvents(state);
      const indexOf = id => active.findIndex(e => e.id === id);
      const totals = PV.totals(state);
      return JSON.stringify({
        active: active.map(e => e.stamp),
        collected: totals.collected,
        bonuses: totals.bonuses,
        invitation: state.invitation ? {
          core: state.invitation.core,
          source: state.invitation.source,
          progress: PV.invitationProgress(state).map(indexOf),
          support: (state.invitation.supportIds || []).map(indexOf),
          deviation: (state.invitation.deviationIds || []).map(indexOf)
        } : null,
        candidate: state.candidate ? {
          core: state.candidate.core,
          start: indexOf(state.candidate.startId),
          deviation: (state.candidate.deviationIds || []).map(indexOf)
        } : null,
        exploration: !!state.exploration,
        explorationResponsive: !!state.explorationResponsive,
        generatedLevel: state.generatedLevel,
        paidCount: state.paidPatterns.length,
        celebratedCount: state.celebratedDiscoveries.length
      });
    };
    const seen = new Set([abstractKey(initial)]);
    while (queueIndex < queue.length) {
      const node = queue[queueIndex++];
      assert.deepEqual(canonical(node.impl), canonical(node.ref),
        'reference state at ' + node.path.join(' > '));
      assertAccounting(node.impl, 'BFS ' + node.path.join(' > '));
      if (node.depth >= maxDepth) continue;
      const guidance = refGuidance(node.ref);
      const actions = [];
      if (guidance) {
        for (const stamp of [A, B, C]) {
          actions.push({ type: 'counted', stamp });
        }
      }
      for (const stamp of [A, B, C]) {
        actions.push({ type: 'unavailable', stamp });
      }
      actions.push({ type: 'forced', stamp: B });
      refActive(node.ref).forEach((event, index) => {
        actions.push({ type: 'collect', index, id: event.id });
      });
      actions.push({ type: 'reload' });

      for (const action of actions) {
        const impl = clone(node.impl);
        const ref = clone(node.ref);
        let implResult;
        let refResult;
        const label = [...node.path, JSON.stringify(action)].join(' > ');
        if (action.type === 'counted' || action.type === 'unavailable') {
          const implGuidance = guidanceOf(impl);
          const opportunity = {
            stamp: action.stamp, mode: action.stamp === C ? 'super' : 'normal',
            a: 1, b: 2, operation: 'addition',
            expectedNext: guidance ? guidance.expectedNext : null,
            invitationKey: guidance && guidance.kind === 'invitation'
              ? guidance.key : null,
            guidanceKind: guidance ? guidance.kind : null,
            guidanceKey: guidance ? guidance.key : null,
            expectedAvailable: action.type === 'counted',
            mismatch: false
          };
          PV.setPendingChoice(impl, opportunity);
          implResult = PV.recordWin(impl,
            { stamp: action.stamp, eligible: true }, {});
          refResult = refRecord(ref, action.stamp, true, opportunity);
          assert.deepEqual(implGuidance, guidance,
            'guidance capture at ' + label);
        } else if (action.type === 'forced') {
          implResult = PV.recordWin(impl,
            { stamp: action.stamp, eligible: false }, {});
          refResult = refRecord(ref, action.stamp, false, null);
        } else if (action.type === 'collect') {
          implResult = PV.erase(impl, action.id, {});
          refResult = refErase(ref, action.id);
        } else {
          implResult = { bankedIds: [] };
          refResult = { bankedIds: [] };
          const restored = PV.normalizeState(impl, []);
          Object.keys(impl).forEach(key => delete impl[key]);
          Object.assign(impl, restored);
        }
        transitions++;
        assert.deepEqual(canonicalResult(implResult),
          canonicalResult(refResult), 'reference result at ' + label);
        assert.deepEqual(canonical(impl), canonical(ref),
          'reference transition at ' + label);
        const key = abstractKey(impl);
        if (!seen.has(key)) {
          seen.add(key);
          queue.push({ impl, ref, depth: node.depth + 1,
            path: [...node.path, JSON.stringify(action)] });
        }
      }
    }
  }
  assert(transitions > 10000, 'BFS transitions: ' + transitions);
  console.log('adaptive patterns BFS reference transitions:', transitions);
}

console.log('adaptive patterns targeted, exhaustive and BFS checks passed');
