'use strict';
/* Pattern Play (decoupled icon patterns, 2026-12-25): Matt's
 * credit rule, backwards deviation detection, the Undo/Redo
 * button model (one held redo, no second undo in a row), the
 * final-wireframe display reads (preceding, stashCorrect),
 * and upgrade discard — targeted cases, exhaustive oracle
 * checks over the core mathematics, and a bounded BFS of
 * place/undo/redo transitions against an independent
 * reference implementation of the same spec, with the
 * display invariants asserted over every state the BFS
 * reaches. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const PP = require('./pattern-play.js');
const PV = require('./pattern-victories.js');

const S = 'celebrations/star', H = 'celebrations/heart',
  G = 'celebrations/gem', C = 'worlds/car', R = 'worlds/rocket',
  D = 'worlds/dolphin', O = 'worlds/octopus', W = 'worlds/whale',
  F = 'worlds/flame', SH = 'worlds/shell';
const clone = value => value === undefined ? undefined
  : JSON.parse(JSON.stringify(value));
/* Deterministic rand: cycles through the given values. */
function randOf(values) {
  let i = 0;
  return () => values[i++ % values.length];
}
const NO_RAND = randOf([0.13, 0.57, 0.91, 0.33]);

function stateWith(core, source) {
  const state = PP.createState();
  state.proposal = { core: core.slice(), source: source || 'generated' };
  state.path = source === 'adapted' ? 'own' : 'proposal';
  return state;
}
function placeAll(state, icons, rand) {
  const results = [];
  for (const icon of icons) results.push(PP.place(state, icon, rand || NO_RAND));
  return results;
}

/* ---------- palette & registry agreement ---------- */
{
  assert.deepEqual(PP.PALETTE, [S, H, G, SH, C, R, D, O, W, F],
    'core palette is the fixed ten, in tray order');
  const questNames = fs.readFileSync('./little-treasures-quest.js', 'utf8');
  for (const name of PP.PALETTE) {
    assert.ok(questNames.includes('"' + name + '"'),
      'palette icon registered in the quest sprite: ' + name);
    assert.ok(PP.PALETTE_LABELS[name], 'palette icon has a label: ' + name);
  }
  const christmas = fs.readFileSync('./little-treasures-holiday-christmas.js', 'utf8');
  const newYear = fs.readFileSync('./little-treasures-holiday-new-year.js', 'utf8');
  assert.equal(PP.SEASONAL.christmas.length, 11);
  assert.equal(PP.SEASONAL['new-year'].length, 11);
  for (const name of PP.SEASONAL.christmas) {
    assert.ok(christmas.includes('"' + name + '"'), 'christmas icon registered: ' + name);
  }
  for (const name of PP.SEASONAL['new-year']) {
    assert.ok(newYear.includes('"' + name + '"'), 'new-year icon registered: ' + name);
  }
  assert.ok(!PP.knownIcon('victories/star'), 'exercise stamps are not pattern icons');
  assert.ok(!PP.knownIcon('celebrations/party'), 'unlisted artwork is not a pattern icon');
}

/* ---------- core mathematics agreement with the ledger ---------- */
{
  const alphabet = [S, H, G];
  const words = [];
  (function grow(prefix, depth) {
    if (depth === 0) { words.push(prefix); return; }
    for (const s of alphabet) grow(prefix.concat(s), depth - 1);
  })([], 6);
  for (const word of words) {
    assert.equal(PP.exactPeriod(word), PV.exactPeriod(word),
      'exactPeriod agrees: ' + word.join(','));
    if (word.length >= 2) {
      assert.equal(PP.isValidCore(word, 6), PV.isValidCore(word),
        'isValidCore agrees: ' + word.join(','));
    }
  }
  assert.equal(PP.runLength([S, H, S, H, S], [S, H]), 5);
  assert.equal(PP.runLength([S, H, G, S, H], [S, H]), 2);
  assert.equal(PP.runLength([G, G, G], [S, H]), 0);
  assert.equal(PP.runLength([], [S, H]), 0);
}

/* ---------- backwards detection oracle ---------- */
function oracleDetect(icons, existingCore) {
  const supported = [];
  for (let p = 2; p <= 6; p++) {
    let best = null;
    for (let start = 0; start + p + 1 <= icons.length; start++) {
      const suffix = icons.slice(start);
      const core = suffix.slice(0, p);
      if (!PP.isValidCore(core)) continue;
      let exact = true;
      for (let i = p; i < suffix.length; i++) {
        if (suffix[i] !== core[i % p]) { exact = false; break; }
      }
      if (exact && (!best || suffix.length > best.suffixLength)) {
        best = { core, p, startIndex: start, suffixLength: suffix.length };
      }
    }
    if (best) supported.push(best);
  }
  if (!supported.length) return null;
  if (existingCore) {
    for (const cand of supported) {
      if (PP.isRotation(cand.core, existingCore)) return cand;
    }
  }
  return supported[0];
}
{
  const alphabet = [S, H, G];
  const seqs = [];
  (function grow(prefix, depth) {
    if (depth === 0) { seqs.push(prefix); return; }
    for (const s of alphabet) grow(prefix.concat(s), depth - 1);
  })([], 7);
  for (const seq of seqs) {
    for (const existing of [null, [S, H], [H, S], [S, S, H]]) {
      const got = PP.detectUnit(seq, existing);
      const want = oracleDetect(seq, existing);
      assert.deepEqual(
        got && { core: got.core, p: got.p, startIndex: got.startIndex, suffixLength: got.suffixLength },
        want && { core: want.core, p: want.p, startIndex: want.startIndex, suffixLength: want.suffixLength },
        'detectUnit(' + seq.join(',') + ', ' + (existing || []).join(',') + ')');
    }
  }
  /* The detected unit is phase-aligned to the child's suffix:
   * its first icons are the suffix's first icons, so the ghost
   * shows the pattern as they are building it. */
  const unit = PP.detectUnit([G, S, H, S, H, S], null);
  assert.deepEqual(unit.core, [S, H]);
  assert.equal(unit.startIndex, 1);
}

/* ---------- Matt's credit rule: following the proposal ---------- */
{
  const state = stateWith([S, H]);
  let res = placeAll(state, [S]);
  assert.equal(res[0].discovery, null, 'half a unit is not a repetition');
  res = placeAll(state, [H]);
  assert.ok(res[0].discovery, 'discovery on the FIRST placed repetition');
  assert.equal(res[0].discovery.reps, 1);
  assert.equal(res[0].discovery.path, 'proposal');
  assert.deepEqual(state.proposal.core, [S, H], 'proposal is not rewritten');
  assert.equal(state.path, 'proposal');
  res = placeAll(state, [S, H, S]);
  assert.ok(!res[2].completion, 'no completion before three repetitions');
  res = placeAll(state, [H]);
  assert.ok(res[0].completion, 'completion at three repetitions');
  assert.deepEqual(res[0].completion.sequence, [S, H, S, H, S, H]);
  assert.deepEqual(state.icons, [], 'completion collects and resets');
  assert.ok(state.proposal, 'a fresh proposal is offered immediately');
  assert.equal(state.completedCycles, 1);
}
{
  /* AAB proposal: discovery needs the whole first unit. */
  const state = stateWith([S, S, H]);
  const res = placeAll(state, [S, S, H]);
  assert.ok(res[2].discovery);
  assert.equal(res[2].discovery.reps, 1);
}

/* ---------- deviation: one is a mistake, two are intentional ---------- */
{
  const state = stateWith([S, H]);
  let res = placeAll(state, [S, G]);
  assert.equal(res[1].deviated, true);
  assert.deepEqual(state.proposal.core, [S, H],
    'one deviation keeps the proposal');
  assert.equal(state.path, 'proposal');
  assert.equal(state.deviationRun, 1);
  /* Repair by Undo: the deviation evidence is exactly removed. */
  const removed = PP.undo(state);
  assert.equal(removed, G);
  assert.equal(state.deviationRun, 0);
  assert.deepEqual(state.icons, [S]);
  /* Redo restores the deviating placement exactly. */
  assert.equal(PP.redo(state), G);
  assert.deepEqual(state.icons, [S, G]);
  assert.equal(state.deviationRun, 1);
  PP.undo(state);
  /* Two repaired deviations never accumulate into adoption. */
  placeAll(state, [G]);
  PP.undo(state);
  placeAll(state, [G]);
  assert.equal(state.path, 'proposal');
  assert.deepEqual(state.proposal.core, [S, H]);
  assert.equal(state.deviationRun, 1);
}
{
  /* Two consecutive deviations rewrite the ghost to THEIRS. */
  const state = stateWith([S, H]);
  const res = placeAll(state, [S, H, G, H, G]);
  assert.equal(res[2].adapted, false,
    'a lone deviation is not yet two in a row');
  assert.equal(res[3].adapted, true,
    'the second consecutive deviation adopts');
  /* Detection reads backwards over the child's own placements:
   * the suffix H G H supports the unit [H, G] — the child's
   * cycle, phase-aligned to where their pattern starts (a
   * rotation of the G H cycle they are circling through). */
  const view = PP.analyze(state);
  assert.equal(view.path, 'own');
  assert.deepEqual(view.proposal.core, [H, G]);
  assert.ok(PP.isRotation(view.proposal.core, [G, H]));
  assert.equal(view.proposal.source, 'adapted');
}
{
  /* Deviation discovery: credit only at the SECOND own
   * repetition — never at the first, however it was placed. */
  const state = stateWith([S, H]);
  /* Build G H G H by deviating twice from the S H proposal. */
  let res = placeAll(state, [G, H]);
  assert.equal(res[1].discovery, null);
  res = placeAll(state, [G]);
  const mid = PP.analyze(state);
  assert.equal(mid.path, 'own', 'two deviations adopted the child unit');
  assert.deepEqual(mid.proposal.core, [G, H]);
  assert.equal(mid.reps, 1, 'one own repetition so far');
  res = placeAll(state, [H]);
  assert.ok(res[0].discovery,
    'placing the icon that completes the second own repetition discovers it');
  assert.equal(res[0].discovery.reps, 2);
  assert.equal(res[0].discovery.path, 'own');
  res = placeAll(state, [G, H]);
  assert.ok(res[1].completion, 'completion at three own repetitions');
}
{
  /* The ghost is shown as they build: after adoption the
   * expected next icon is the child's own unit continuing. */
  const state = stateWith([S, H]);
  placeAll(state, [G, H, G]);
  assert.equal(PP.analyze(state).expectedNext, H);
  placeAll(state, [H, G]);
  assert.equal(PP.analyze(state).expectedNext, H);
}
{
  /* Two deviations with no supported unit: exploration, no
   * fabricated pattern; a unit emerging later is adopted. */
  const state = stateWith([S, H]);
  placeAll(state, [G, G]);
  assert.equal(state.proposal, null);
  assert.equal(state.exploring, true);
  placeAll(state, [G]);
  assert.equal(state.exploring, true, 'GGG is trivial, never a unit');
  placeAll(state, [H, G, H]);
  const view = PP.analyze(state);
  assert.equal(view.exploring, false);
  assert.equal(view.path, 'own');
  assert.deepEqual(view.proposal.core, [G, H]);
}
{
  /* Adaptation alone earns nothing: milestones only ever ride
   * on placed repetitions, and the model holds no counter at
   * all — discovery/completion results are the only outputs. */
  const state = stateWith([S, H]);
  const res = placeAll(state, [G, H, G]);
  assert.equal(res[2].discovery, null);
  assert.ok(!('total' in state) && !('collected' in state),
    'pattern state carries no victory accounting');
}

/* ---------- undo/redo: one button, one held redo ---------- */
{
  const state = stateWith([S, H]);
  placeAll(state, [S, H, S]);
  /* Undo removes only the most recent icon and holds it as
   * the pending redo; its slot returns to a blank circle. */
  assert.equal(PP.undo(state), S);
  assert.deepEqual(state.icons, [S, H]);
  assert.equal(PP.analyze(state).redoIcon, S);
  /* While a redo is held there is NO second undo in a row:
   * the model refuses it and nothing changes — the child
   * resolves the fresh decision first (final wireframe). */
  assert.equal(PP.undo(state), null,
    'a second undo while a redo is held is refused');
  assert.deepEqual(state.icons, [S, H],
    'the refused undo changes nothing');
  assert.equal(PP.analyze(state).redoIcon, S,
    'the held redo survives the refused undo');
  /* Redo (the arrow button) restores the held icon exactly,
   * and re-arms Undo with it. */
  assert.equal(PP.redo(state), S);
  assert.deepEqual(state.icons, [S, H, S]);
  assert.equal(PP.analyze(state).redoIcon, null,
    'no redo is held after the put-back');
  assert.equal(PP.redo(state), null, 'redo with nothing held is a no-op');
  assert.equal(PP.undo(state), S, 'undo is re-armed after a put-back');
  assert.equal(PP.redo(state), S);
  /* Peel-back reaches the start of the pattern one resolved
   * decision at a time: undo, discard the held redo, undo
   * the next. The discarded icon is gone for good. */
  assert.equal(PP.undo(state), S);
  assert.equal(PP.clearRedo(state), S, 'the held icon is discarded');
  assert.equal(PP.redo(state), null, 'a discarded redo does not come back');
  assert.equal(PP.undo(state), H, 'the next icon can now be undone');
  assert.equal(PP.clearRedo(state), H);
  assert.equal(PP.undo(state), S);
  assert.deepEqual(state.icons, []);
  assert.equal(PP.redo(state), S, 'the last held redo still restores');
  assert.deepEqual(state.icons, [S]);
  /* Placing a new icon clears the held redo. */
  placeAll(state, [H, S]);
  PP.undo(state);
  assert.equal(PP.analyze(state).redoIcon, S);
  placeAll(state, [H]);
  assert.equal(PP.analyze(state).redoIcon, null,
    'a new pick clears the pending redo');
  /* clearRedo drops the held icon without restoring it. */
  PP.undo(state);
  assert.equal(PP.clearRedo(state), H);
  assert.equal(PP.analyze(state).redoIcon, null);
  assert.equal(PP.redo(state), null);
  /* With nothing placed and nothing held, Undo is a no-op. */
  const empty = stateWith([S, H]);
  assert.equal(PP.undo(empty), null);
}
{
  /* Undo after completion: the completion reset is a boundary —
   * history is empty, nothing peels into the finished cycle. */
  const state = stateWith([S, H]);
  placeAll(state, [S, H, S, H, S, H]);
  assert.equal(state.completedCycles, 1);
  assert.equal(PP.undo(state), null);
}

/* ---------- generation ---------- */
{
  const seen = new Set();
  for (let seed = 0; seed < 60; seed++) {
    const state = PP.createState();
    state.level = seed % 4;
    const proposal = PP.ensureProposal(state,
      randOf([seed * 0.037 % 1, seed * 0.11 % 1, seed * 0.53 % 1, 0.29]));
    assert.ok(proposal, 'proposal generated at level ' + state.level);
    assert.ok(PP.isValidCore(proposal.core, 4));
    assert.ok(proposal.core.every(icon => PP.PALETTE.includes(icon)));
    seen.add(proposal.core.join(','));
  }
  assert.ok(seen.size > 4, 'generation varies: ' + seen.size);
  /* Every fourth proposal revisits plain AB. */
  const state = PP.createState();
  state.proposalCount = 3;
  const proposal = PP.ensureProposal(state, NO_RAND);
  assert.equal(proposal.core.length, 2);
}

/* ---------- persistence / upgrade discard ---------- */
{
  const state = stateWith([S, H]);
  placeAll(state, [S, H, S]);
  PP.undo(state);
  const round = PP.normalizeState(clone(state));
  assert.deepEqual(PP.analyze(round), PP.analyze(state));
  assert.equal(round.redoIcon, S, 'a consistent held redo survives');
  /* Pre-rework shapes and corrupt shapes become a fresh cycle. */
  for (const legacy of [null, undefined, 42, 'star,regroup',
      { version: 1, events: [] },
      { version: 2, icons: ['victories/star'] }]) {
    const fresh = PP.normalizeState(clone(legacy));
    assert.deepEqual(fresh.icons, []);
    assert.equal(fresh.proposal, null);
    assert.equal(fresh.completedCycles, 0);
  }
  /* A stored sequence of genuine icons survives a corrupt
   * proposal: the child's own placements are kept, the ghost
   * regenerates on the next placement. */
  const kept = PP.normalizeState({ version: 2, icons: [S],
    proposal: { core: ['victories/star', H] } });
  assert.deepEqual(kept.icons, [S]);
  assert.equal(kept.proposal, null);
  /* Unknown icons are dropped from a stored sequence. */
  const mixed = PP.normalizeState({ version: 2,
    icons: [S, 'bogus/icon', H], proposal: null });
  assert.deepEqual(mixed.icons, []);
  /* A stale redo (not matching history) drops. */
  const stale = PP.normalizeState({ version: 2, icons: [S],
    proposal: { core: [S, H], source: 'generated' }, redoIcon: G,
    history: [] });
  assert.equal(stale.redoIcon, null);
}

/* ---------- bounded BFS against an independent reference ---------- */
/* The reference re-derives every transition from the spec text
 * with naive brute force; the BFS walks every place/undo/redo
 * sequence over a 3-icon alphabet up to depth 7 from two
 * different proposals and compares the full derived view —
 * including the two display reads, checked against their own
 * naive references below, so the wireframe's display
 * invariants (dashed preceding == given ×2 or the
 * shortest-unit reading of her placements; the ring fact ==
 * "the newest pick is the phase-correct next icon") hold
 * across EVERY reachable state, not just scripted scenarios
 * (Matt, 2026-12-25: the prediction behaviour is to be
 * adversarially stress-tested). */
function refShortestReading(icons) {
  for (let p = 2; p <= Math.min(6, icons.length); p++) {
    const core = icons.slice(0, p);
    if (new Set(core).size < 2) continue;
    /* exact period: no smaller period reproduces the core */
    let isExact = true;
    for (let p2 = 1; p2 < p; p2++) {
      let holds = true;
      for (let i = 0; i < p; i++) {
        if (core[i] !== core[i % p2]) { holds = false; break; }
      }
      if (holds) { isExact = false; break; }
    }
    if (!isExact) continue;
    let ok = true;
    for (let i = 0; i < icons.length; i++) {
      if (icons[i] !== core[i % p]) { ok = false; break; }
    }
    if (ok) return core;
  }
  return null;
}
function refPreceding(state) {
  if (state.proposal && state.proposal.core.length) {
    return state.path === 'own'
      ? { core: state.proposal.core.slice(), repeats: 1, kind: 'own' }
      : { core: state.proposal.core.slice(), repeats: 2, kind: 'given' };
  }
  if (state.exploring) {
    const reading = refShortestReading(state.icons);
    return reading
      ? { core: reading, repeats: 1, kind: 'emerging' } : null;
  }
  return null;
}
function refStashCorrect(state, icon) {
  /* The stash's ring fact, from the naive references: the
   * stashed icon is correct exactly when it is the icon the
   * landed run expects next — and only on the given-pattern
   * path. (refRun is the naive suffix search: a forward scan
   * that resets to 0 on a mismatch would be WRONG — the
   * mismatched icon can itself restart the run.) */
  if (!state.proposal || !state.proposal.core.length) return false;
  if (state.path !== 'proposal') return false;
  const core = state.proposal.core;
  const run = refRun(state.icons, core);
  return icon === core[run % core.length];
}
function refRun(icons, core) {
  for (let k = icons.length; k > 0; k--) {
    let ok = true;
    for (let i = 0; i < k; i++) {
      if (icons[icons.length - k + i] !== core[i % core.length]) { ok = false; break; }
    }
    if (ok) return k;
  }
  return 0;
}
function refView(state) {
  const core = state.proposal ? state.proposal.core : null;
  const run = core ? refRun(state.icons, core) : 0;
  return {
    icons: state.icons.slice(),
    core: core ? core.slice() : null,
    source: state.proposal ? state.proposal.source : null,
    path: state.path,
    exploring: state.exploring,
    deviationRun: state.deviationRun,
    run,
    reps: core ? Math.floor(run / core.length) : 0,
    expectedNext: core ? core[run % core.length] : null,
    redoIcon: state.redoIcon,
    completedCycles: state.completedCycles
  };
}
function implView(state) {
  const view = PP.analyze(state);
  return {
    icons: view.icons,
    core: view.proposal ? view.proposal.core : null,
    source: view.proposal ? view.proposal.source : null,
    path: view.path,
    exploring: view.exploring,
    deviationRun: view.deviationRun,
    run: view.runLength,
    reps: view.reps,
    expectedNext: view.expectedNext,
    redoIcon: view.redoIcon,
    completedCycles: view.completedCycles
  };
}
{
  const alphabet = [S, H, G];
  const ops = alphabet.map(icon => ['place', icon])
    .concat([['undo'], ['redo']]);
  let transitions = 0;
  for (const proposalCore of [[S, H], [S, S, H]]) {
    const start = stateWith(proposalCore);
    const queue = [{ state: start, depth: 0 }];
    const seen = new Set([JSON.stringify(refView(start))]);
    while (queue.length) {
      const { state, depth } = queue.shift();
      assert.deepEqual(implView(state), refView(state));
      assert.deepEqual(PP.preceding(state), refPreceding(state),
        'display preceding matches the reference in every ' +
        'reachable state');
      /* The stash, from every reachable landed state: for
       * every candidate icon, the ring fact matches the
       * reference, and stashing never mutates the landed
       * state (it is pending until its exercise completes). */
      for (const icon of [S, H, G, R]) {
        const stashed = clone(state);
        assert.equal(PP.stashPick(stashed, icon), true,
          'a stash can be chosen from every reachable state');
        assert.equal(PP.stashCorrect(stashed),
          refStashCorrect(state, icon),
          'the stash ring fact matches the reference in ' +
          'every reachable state');
        /* Pending means the LANDED sequence is untouched:
         * same icons, same pattern, same credit. The one
         * landed-side effect is the established one a pick
         * has always had: choosing discards a held redo. */
        const landedBefore = implView(state);
        const landedAfter = implView(stashed);
        assert.equal(landedAfter.redoIcon, null,
          'choosing a stash discards a held landed redo');
        landedAfter.redoIcon = landedBefore.redoIcon;
        assert.deepEqual(landedAfter, landedBefore,
          'stashing is pending: the landed state is untouched');
        assert.equal(PP.stashUndo(stashed), icon,
          'the stash can be set aside from every state');
        assert.equal(PP.stashRedo(stashed), icon,
          'and restored, from every state');
      }
      if (depth >= 7) continue;
      for (const [op, icon] of ops) {
        const next = clone(state);
        /* History snapshots are plain data; clone() copies them
         * faithfully, which is exactly what persistence does. */
        if (op === 'place') PP.place(next, icon, NO_RAND);
        else if (op === 'undo') PP.undo(next);
        else PP.redo(next);
        transitions++;
        const key = JSON.stringify(refView(next)) + '|' +
          JSON.stringify(next.discoveredKeys) + '|' + next.history.length;
        if (!seen.has(key)) {
          seen.add(key);
          queue.push({ state: next, depth: depth + 1 });
        }
      }
    }
  }
  assert.ok(transitions > 400, 'BFS explored broadly: ' + transitions);
  console.log('pattern-play: BFS transitions checked:', transitions);
}

/* ---- The display reads (Matt 2026-12-25, final
 * wireframe): preceding + newestCorrect ----
 * Dashed icons only ever sit BEFORE the child's solids:
 * the given pattern's unit twice, intact, or one copy of
 * the child's own/emerging unit. NOTHING is ever rendered
 * after the newest pick — the child judges a pick
 * backwards, against the pattern behind it. The reads
 * never feed detection or credit: these cases pin the
 * reads AND that the state is untouched by asking. */
{
  /* The shortest-unit reading of a child's own placements:
   * the simplest pattern an early-math educator would read
   * into them. */
  assert.equal(PP.shortestUnitReading([]), null, 'no placements, no reading');
  assert.equal(PP.shortestUnitReading([S]), null,
    'a lone element has no reading');
  assert.equal(PP.shortestUnitReading([S, S]), null,
    'one repeated element is not a pattern');
  assert.deepEqual(PP.shortestUnitReading([S, H]), [S, H],
    'star, heart reads as AB');
  assert.deepEqual(PP.shortestUnitReading([S, H, S]), [S, H],
    'star, heart, star still reads as AB — the shortest unit, ' +
    'never star, heart, star');
  assert.deepEqual(PP.shortestUnitReading([S, H, S, H]), [S, H]);
  assert.deepEqual(PP.shortestUnitReading([S, S, H]), [S, S, H],
    'AAB is a canonical first pattern');
  assert.deepEqual(PP.shortestUnitReading([S, H, G]), [S, H, G],
    'ABC is a canonical first pattern');
  assert.deepEqual(PP.shortestUnitReading([S, H, G, S]), [S, H, G],
    'the reading is anchored at the start of her placements');
  assert.deepEqual(PP.shortestUnitReading([G, G, S, S]), [G, G, S, S],
    'AABB reads whole until a shorter unit genuinely fits');
  assert.equal(PP.shortestUnitReading([R, R, R, R]), null,
    'AAAA has no reading, however long it runs');

  /* The given pattern: unit ×2, intact, however many picks
   * stand after it — a pick CONTINUES it, never fills it. */
  const given = stateWith([W, D]);
  assert.deepEqual(PP.preceding(given),
    { core: [W, D], repeats: 2, kind: 'given' },
    'arrival: the given pattern precedes, twice');
  placeAll(given, [S]);
  assert.deepEqual(PP.preceding(given),
    { core: [W, D], repeats: 2, kind: 'given' },
    'a deviating pick leaves the given display intact');
  assert.equal(given.deviationRun, 1, 'the deviation stands as evidence');
  placeAll(given, [W, D, W]);
  assert.deepEqual(PP.preceding(given),
    { core: [W, D], repeats: 2, kind: 'given' },
    'the given display never shrinks as picks accumulate');

  /* Their own adopted unit: one copy precedes. */
  const own = stateWith([H, S], 'adapted');
  own.icons = [H, S, H];
  assert.deepEqual(PP.preceding(own),
    { core: [H, S], repeats: 1, kind: 'own' },
    'the adopted unit precedes once');

  /* Exploring: the emerging reading precedes once the
   * placements imply a unit — display only, well below the
   * detection bar that governs adoption and credit. */
  const emerging = PP.createState();
  emerging.exploring = true; emerging.deviationRun = 2;
  emerging.icons = [S, H];
  assert.equal(emerging.proposal, null, 'nothing adopted yet');
  assert.deepEqual(PP.preceding(emerging),
    { core: [S, H], repeats: 1, kind: 'emerging' },
    'star, heart placed: their pair precedes them, dashed');
  emerging.icons = [S, H, S];
  assert.deepEqual(PP.preceding(emerging),
    { core: [S, H], repeats: 1, kind: 'emerging' },
    'the shortest reading still precedes as the repeat begins');
  /* A lone element precedes nothing; a single repeated
   * element precedes nothing, ever. */
  const single = PP.createState();
  single.icons = [R]; single.exploring = true; single.deviationRun = 2;
  assert.equal(PP.preceding(single), null,
    'a single exploring icon is preceded by nothing');
  const repeated = PP.createState();
  repeated.exploring = true; repeated.deviationRun = 2;
  placeAll(repeated, [R, R, R, R]);
  assert.equal(repeated.proposal, null, 'AAAA is never adopted');
  assert.equal(repeated.exploring, true, 'AAAA stays exploring');
  assert.equal(PP.preceding(repeated), null,
    'AAAA is preceded by nothing');

  /* Asking never mutates: the state is byte-identical after. */
  const untouched = stateWith([S, H]);
  placeAll(untouched, [S, H, S, F]);
  const before = clone(untouched);
  PP.preceding(untouched);
  PP.stashCorrect(untouched);
  PP.shortestUnitReading(untouched.icons);
  assert.deepEqual(clone(untouched), before,
    'the display reads are pure');
}

/* ---- The stash (Matt, 2026-12-25, decision B) ---- */
{
  /* The ring's fact for the stash: the stashed symbol is
   * the phase-correct continuation of the given pattern. */
  const state = stateWith([S, H]);
  assert.equal(PP.stashCorrect(state), false, 'no stash, no ring');
  assert.equal(PP.stashPick(state, S, 'v:1'), true);
  assert.equal(PP.stashCorrect(state), true,
    'the phase-correct stash is correct');
  assert.deepEqual(state.icons, [], 'a stash lands nothing yet');
  assert.equal(PP.stashPick(state, H, 'v:1'), false,
    'while the stash stands, a second pick in the visit is refused');
  /* Undoing the stash re-opens the choice; a different
   * symbol may replace it, discarding the cancelled stash. */
  assert.equal(PP.stashUndo(state), S);
  assert.equal(PP.stashCorrect(state), false,
    'the stash is set aside; nothing is newest');
  assert.equal(PP.stashPick(state, H, 'v:1'), true,
    'after an undo, a different pick in the same visit is allowed');
  assert.equal(state.stashHeld, null,
    'the replacement discards the cancelled stash');
  assert.equal(PP.stashCorrect(state), false,
    'heart, against star, heart with nothing placed: plain — ' +
    'the phase-correct first symbol is the star');
  /* Redo restores the cancelled stash exactly. */
  assert.equal(PP.stashUndo(state), H);
  assert.equal(PP.stashRedo(state), H);
  assert.equal(state.stash, H, 'the put-back stash stands again');
  /* Choosing a stash clears a held landed redo, as a pick
   * always has. */
  const withRedo = stateWith([S, H]);
  placeAll(withRedo, [S]);
  PP.undo(withRedo);
  assert.equal(withRedo.redoIcon, S, 'a landed redo is held');
  PP.stashPick(withRedo, H, 'v:9');
  assert.equal(withRedo.redoIcon, null,
    'the new selection discards the held landed redo');
  /* Against her OWN pattern there is no "correct". */
  const own = stateWith([S, H]);
  placeAll(own, [G, H, G, H]);
  assert.equal(PP.analyze(own).path, 'own', 'her unit was adopted');
  PP.stashPick(own, G, 'v:2');
  assert.equal(PP.stashCorrect(own), false,
    'a stash against her own pattern never wears the ring');
  /* Landing: the stash places exactly as a pick, and the
   * wrong-pick settle runs at landing. */
  const moved = stateWith([W, D]);
  PP.stashPick(moved, W, 'v:1');
  assert.equal(PP.stashCorrect(moved), true,
    'the stashed continuation is correct while the pattern stands');
  const landed = PP.landStash(moved, NO_RAND);
  assert.equal(landed.icon, W, 'the standing stash is what lands');
  assert.deepEqual(moved.icons, [W], 'the correct stash landed');
  assert.equal(moved.lastPickVisit, null,
    'the pick\'s freshness ends at landing');
  PP.stashPick(moved, S, 'v:2');
  assert.equal(PP.stashCorrect(moved), false,
    'a deviating stash wears no ring');
  PP.landStash(moved, NO_RAND);
  assert.equal(moved.proposal, null,
    'the landed deviation retired the pattern at landing');
  assert.equal(moved.exploring, true, 'she is exploring after the drop');
  assert.equal(PP.stashCorrect(moved), false,
    'no ring fact once the pattern is gone');
  /* A cancelled stash lands nothing and dies at landing
   * time; an absent stash is a no-op. */
  const cancelled = stateWith([S, H]);
  PP.stashPick(cancelled, S, 'v:1');
  PP.stashUndo(cancelled);
  assert.equal(PP.landStash(cancelled, NO_RAND), null,
    'an un-redone cancelled stash lands nothing');
  assert.equal(cancelled.stashHeld, null,
    'the cancelled stash dies with its exercise');
  assert.deepEqual(cancelled.icons, [], 'nothing landed');
  assert.equal(PP.landStash(cancelled, NO_RAND), null,
    'landing with no stash is a no-op');
  /* The stash survives persistence (the session-gap edge:
   * an unfinished exercise keeps its own stash). */
  const persisted = stateWith([S, H]);
  PP.stashPick(persisted, G, 'v:1');
  const round = PP.normalizeState(clone(persisted));
  assert.equal(round.stash, G, 'the stash survives a restore');
  PP.stashUndo(round);
  const round2 = PP.normalizeState(clone(round));
  assert.equal(round2.stashHeld, G,
    'a cancelled stash survives a restore too');
}

/* ---- Landing equivalence: landStash ≡ place + settle ----
 * For a matrix of reachable states and every palette icon,
 * stashing the icon and landing it must produce exactly
 * the landed state that placing it (and settling, when it
 * deviated) produces — the timing shift moves WHEN the
 * placement happens, never what it decides. */
{
  const landedView = state => ({
    icons: state.icons.slice(),
    core: state.proposal ? state.proposal.core.slice() : null,
    path: state.path,
    exploring: state.exploring,
    deviationRun: state.deviationRun,
    discoveredKeys: state.discoveredKeys.slice(),
    completedCycles: state.completedCycles,
    historyLength: state.history.length
  });
  const seeds = [];
  const given = stateWith([S, H]); seeds.push(given);
  const givenPlaced = stateWith([W, D]);
  placeAll(givenPlaced, [W]); seeds.push(givenPlaced);
  const ownSeed = stateWith([S, H]);
  placeAll(ownSeed, [G, H, G, H]); seeds.push(ownSeed);
  const exploringSeed = stateWith([W, D]);
  placeAll(exploringSeed, [S]); PP.settleVisit(exploringSeed);
  placeAll(exploringSeed, [D]); seeds.push(exploringSeed);
  const nearBar = stateWith([W, D]);
  placeAll(nearBar, [S]); PP.settleVisit(nearBar);
  placeAll(nearBar, [D, S]); seeds.push(nearBar);
  let combos = 0;
  for (const seed of seeds) {
    for (const icon of PP.PALETTE) {
      const viaStash = clone(seed);
      PP.stashPick(viaStash, icon, 'v:land');
      PP.landStash(viaStash, NO_RAND);
      const direct = clone(seed);
      const placed = PP.place(direct, icon, NO_RAND);
      if (placed.deviated) PP.settleVisit(direct);
      assert.deepEqual(landedView(viaStash), landedView(direct),
        'landing ' + icon + ' equals placing it, from ' +
        JSON.stringify(landedView(seed)));
      combos++;
    }
  }
  assert.ok(combos >= 50, 'landing equivalence covered ' + combos);
}

/* ---- settleVisit: a deviation that stands at a visit's
 * end drops the pattern it contradicted (Matt, 2026-12-25) ---- */
{
  /* The moved-on state: the deviating star stands, the
   * given pattern is gone for good, and nothing proceeds
   * after the lone element. */
  const moved = stateWith([W, D]);
  placeAll(moved, [S]);
  assert.equal(PP.settleVisit(moved), true, 'the drop happens');
  assert.equal(moved.proposal, null, 'the given pattern is dropped');
  assert.equal(moved.exploring, true, 'the child is exploring now');
  assert.deepEqual(moved.icons, [S],
    'the deviating icon stays placed as element 1');
  assert.equal(PP.preceding(moved), null,
    'nothing precedes a lone moved-on element');
  assert.equal(PP.settleVisit(moved), false,
    'the drop is permanent: a second settle finds nothing to drop');

  /* Their own pattern is proposed only at the detection
   * bar: element 1 alone and one bare unit are not enough;
   * the unit plus the start of its repetition is. The
   * DISPLAY reads it earlier (emerging) — dashed preceding
   * is encouragement, never credit. */
  placeAll(moved, [D]);
  assert.equal(moved.proposal, null,
    'two elements, no repetition yet: still no proposal');
  assert.deepEqual(PP.preceding(moved),
    { core: [S, D], repeats: 1, kind: 'emerging' },
    'but the display already shows their pair preceding them');
  placeAll(moved, [S]);
  assert.deepEqual(moved.proposal && moved.proposal.core, [S, D],
    'at the bar, their own unit is adopted');
  assert.equal(moved.path, 'own', 'the adopted unit is theirs');
  assert.deepEqual(PP.preceding(moved),
    { core: [S, D], repeats: 1, kind: 'own' },
    'the adopted unit precedes as they build it');

  /* A following pick settles cleanly: no drop. */
  const followed = stateWith([S, H]);
  placeAll(followed, [S]);
  assert.equal(PP.settleVisit(followed), false,
    'no deviation standing, no drop');
  assert.deepEqual(followed.proposal.core, [S, H],
    'the given pattern survives a followed visit');

  /* A deviation repaired by Undo before the visit ends
   * never drops the pattern. */
  const repaired = stateWith([W, D]);
  placeAll(repaired, [S]);
  PP.undo(repaired);
  assert.equal(PP.settleVisit(repaired), false,
    'a repaired deviation settles cleanly');
  assert.deepEqual(repaired.proposal.core, [W, D],
    'the given pattern survives a repaired deviation');
  /* And undoing a moved-on deviation restores the pattern
   * whole: the drop was exactly its evidence. */
  const unMoved = stateWith([W, D]);
  placeAll(unMoved, [S]);
  PP.settleVisit(unMoved);
  PP.undo(unMoved);
  assert.deepEqual(unMoved.proposal.core, [W, D],
    'undo after the drop restores the given pattern');
  assert.equal(unMoved.exploring, false, 'exploring is undone with it');
}
console.log('pattern-play.test.cjs: all assertions passed');

/* ---- One pick per visit (model-level) ---- */
{
  const state = stateWith([S, H]);
  const first = PP.place(state, S, () => 0.42, 'win:1');
  assert.equal(first.placed, true);
  const second = PP.place(state, H, () => 0.42, 'win:1');
  assert.equal(second.placed, false,
    'while the pick stands, a second pick in the visit is refused');
  assert.equal(PP.undo(state), S, 'the pick can still be undone');
  /* Undoing re-opens the visit's choice (Matt, 2026-12-25):
   * a different icon may be picked — the held redo is
   * discarded as it lands — or the same one restored by
   * Redo. Never two standing from one visit. */
  const third = PP.place(state, G, () => 0.42, 'win:1');
  assert.equal(third.placed, true,
    'after an undo, a different pick in the same visit is allowed');
  assert.equal(PP.analyze(state).redoIcon, null,
    'the replacement pick discards the held redo');
  assert.deepEqual(state.icons, [G], 'the new pick stands in its place');
  const fourth = PP.place(state, H, () => 0.42, 'win:1');
  assert.equal(fourth.placed, false,
    'the replacement pick stands: the visit is spent again');
  assert.equal(PP.undo(state), G, 'the replacement can be undone too');
  assert.equal(PP.redo(state), G, 'and restored by Redo');
  const fifth = PP.place(state, H, () => 0.42, 'win:1');
  assert.equal(fifth.placed, false,
    'a redone pick stands: no further pick this visit');
  const next = PP.place(state, G, () => 0.42, 'win:2');
  assert.equal(next.placed, true, 'the next visit may pick again');
  const round = PP.normalizeState(clone(state));
  assert.equal(round.lastPickVisit, 'win:2', 'the spent visit survives persistence');
}
