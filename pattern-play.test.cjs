'use strict';
/* Pattern Play (decoupled icon patterns, 2026-12-25): Matt's
 * credit rule, backwards deviation detection, the ghost-redo
 * Undo (peel-back, one ghost held), and upgrade discard — targeted cases,
 * exhaustive oracle checks over the core mathematics, and a
 * bounded BFS of place/undo/redo transitions against an
 * independent reference implementation of the same spec. */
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

/* ---------- undo/redo: the ghost (peel-back, one held) ---------- */
{
  const state = stateWith([S, H]);
  placeAll(state, [S, H, S]);
  /* Undo removes only the most recent icon and holds it as
   * the pending redo — the ghost in the slot it left. */
  assert.equal(PP.undo(state), S);
  assert.deepEqual(state.icons, [S, H]);
  assert.equal(PP.analyze(state).redoIcon, S);
  /* Undo stays armed while a ghost is held: a second Undo
   * DISCARDS the first ghost and ghosts the newly removed
   * icon — peel-back works, one ghost at a time. */
  assert.equal(PP.undo(state), H, 'a second undo peels the next icon');
  assert.deepEqual(state.icons, [S]);
  assert.equal(PP.analyze(state).redoIcon, H,
    'the newly removed icon is the held ghost now');
  /* Redo (the ghost tap) restores only the held icon; the
   * discarded first ghost is gone for good. */
  assert.equal(PP.redo(state), H);
  assert.deepEqual(state.icons, [S, H]);
  assert.equal(PP.analyze(state).redoIcon, null,
    'the discarded ghost does not come back');
  assert.equal(PP.redo(state), null, 'no redo is held after the put-back');
  assert.equal(PP.undo(state), H, 'undo is re-armed after a put-back');
  assert.equal(PP.redo(state), H);
  /* Peel-back reaches the start of the pattern, no further. */
  assert.equal(PP.undo(state), H);
  assert.equal(PP.undo(state), S);
  assert.deepEqual(state.icons, []);
  assert.equal(PP.undo(state), null, 'nothing left to peel');
  assert.equal(PP.redo(state), S, 'the last ghost still restores');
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
 * different proposals and compares the full derived view. */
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

/* ---- The proceeding (display-only, Matt 2026-12-25,
 * corrected model) ----
 * The given pattern is a unit shown twice; picks solidify
 * its slots one by one, and the proceeding is the pattern's
 * REMAINING slots, continuing slot-by-slot from the pick's
 * own slot — never a unit restarted after their icon. With
 * no current unit (the given pattern dropped at a visit's
 * end, or a self-built pattern not yet at the detection
 * bar) NOTHING proceeds. The proceeding never feeds
 * detection or credit: these cases pin the ghosts AND that
 * the state is untouched by asking. */
{
  /* Empty: no proceeding (the arrival render shows its own
   * example units instead). */
  assert.deepEqual(PP.proceeding(stateWith([S, H])), [],
    'nothing placed, no proceeding');

  /* Following the given pattern: the remaining slots of the
   * two-occurrence display proceed; once the display stands
   * fully placed, one full unit proceeds by position toward
   * the third repetition. */
  const follow = stateWith([S, H]);
  placeAll(follow, [S]);
  assert.deepEqual(PP.proceeding(follow), [H, S, H],
    'after slot 1, the given display\'s remaining slots proceed');
  placeAll(follow, [H, S]);
  assert.deepEqual(PP.proceeding(follow), [H],
    'one slot of the given display remains');
  placeAll(follow, [H]);
  assert.deepEqual(PP.proceeding(follow), [S, H],
    'past the given display, one full unit proceeds by position');

  /* Matt's exact case: proposal whale,dolphin ×2, a star
   * picked in slot 1 — the proceeding is dolphin, whale,
   * dolphin: the slots AFTER his, never the unit restarted
   * (whale, dolphin) behind him. */
  const deviated = stateWith([W, D]);
  placeAll(deviated, [S]);
  assert.equal(PP.analyze(deviated).runLength, 0,
    'the deviating pick starts no run');
  assert.deepEqual(PP.proceeding(deviated), [D, W, D],
    'slot-1 deviation: the original pattern proceeds slot-continuously');
  assert.equal(deviated.proposal.core.join(','), [W, D].join(','),
    'within the visit the proposal is kept (not rewritten)');
  assert.equal(deviated.deviationRun, 1, 'the deviation stands as evidence');

  /* A wrong pick mid-pattern: the proceeding is the
   * original pattern's slots after theirs. */
  const midWrong = stateWith([S, H]);
  placeAll(midWrong, [S, F]);
  assert.deepEqual(PP.proceeding(midWrong), [S, H],
    'wrong pick in slot 2: slots 3 and 4 proceed');

  /* A deviation after an established run: the wrong icon
   * sits solid against the original proceeding. */
  const established = stateWith([S, H]);
  placeAll(established, [S, H, S, F]);
  assert.deepEqual(PP.proceeding(established), [S, H],
    'established pattern, wrong pick: the original unit proceeds');

  /* A deviation in slot 3 of a longer unit: the proceeding
   * is still the given pattern's slots after the pick's
   * slot — the H that belonged in slot 3 proceeds at the
   * END of the second occurrence, not restarted beside
   * the pick. */
  const resynced = stateWith([S, S, H]);
  placeAll(resynced, [S, S, S]);
  assert.deepEqual(PP.proceeding(resynced), [S, S, H],
    'the slots after theirs proceed, to the display\'s end');

  /* Their own adopted unit proceeds one full unit from the
   * slot after the last icon's — and a deviation against
   * it proceeds with THEIR unit, not the retired proposal. */
  const own = stateWith([H, S], 'adapted');
  own.icons = [H, S, H];
  assert.deepEqual(PP.proceeding(own), [S, H],
    'own unit: the next unit proceeds from the run');
  PP.place(own, F, NO_RAND);
  assert.deepEqual(PP.proceeding(own), [H, S],
    'own unit + deviation: their unit proceeds past the wrong pick');

  /* Exploring (no current unit): NOTHING proceeds — no
   * early proposal from a relaxed reading, however
   * suggestive the placements look. The detection bar
   * governs display too. */
  const exploring = stateWith([S, H]);
  placeAll(exploring, [G, G, S]);
  assert.equal(exploring.exploring, true, 'exploring reached');
  assert.deepEqual(PP.proceeding(exploring), [],
    'exploring: nothing proceeds before the detection bar');
  placeAll(exploring, [S]);
  assert.equal(exploring.exploring, true, 'still exploring');
  assert.deepEqual(PP.proceeding(exploring), [],
    'exploring: still nothing proceeds');
  assert.equal(exploring.proposal, null,
    'no unit is adopted below the detection bar');

  /* Exploring, a single placed icon: a lone element
   * proposes nothing — no same-icon-repeating proceeding. */
  const single = PP.createState();
  single.icons = [R]; single.exploring = true; single.deviationRun = 2;
  assert.deepEqual(PP.proceeding(single), [],
    'a single exploring icon proceeds as nothing');

  /* One repeated element is never a pattern: AAAA placed
   * in exploring is never adopted and never proceeds. */
  const repeated = PP.createState();
  repeated.exploring = true; repeated.deviationRun = 2;
  placeAll(repeated, [R, R, R, R]);
  assert.equal(repeated.proposal, null, 'AAAA is never adopted');
  assert.equal(repeated.exploring, true, 'AAAA stays exploring');
  assert.deepEqual(PP.proceeding(repeated), [],
    'AAAA never proceeds');

  /* Ghost pending: the proceeding continues PAST the
   * ghost, so putting it back is an informed choice —
   * under the same slot rules. */
  const held = stateWith([S, H]);
  placeAll(held, [S, H]);
  PP.undo(held);
  assert.equal(held.redoIcon, H, 'the ghost is held');
  assert.deepEqual(PP.proceeding(held), [S, H],
    'the unit proceeds past the held ghost');
  const heldDeviation = stateWith([S, H]);
  placeAll(heldDeviation, [S, R]);
  PP.undo(heldDeviation);
  assert.deepEqual(PP.proceeding(heldDeviation), [S, H],
    'an undone deviation: the original unit proceeds past the ghost');
  const heldExploring = stateWith([S, H]);
  placeAll(heldExploring, [G, G, S]);
  PP.undo(heldExploring);
  assert.equal(heldExploring.exploring, true, 'exploring with a ghost held');
  assert.deepEqual(PP.proceeding(heldExploring), [],
    'exploring: nothing proceeds past the held ghost either');

  /* Asking never mutates: the state is byte-identical after. */
  const untouched = stateWith([S, H]);
  placeAll(untouched, [S, H, S, F]);
  const before = clone(untouched);
  PP.proceeding(untouched);
  assert.deepEqual(clone(untouched), before,
    'proceeding() is a pure read');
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
  assert.deepEqual(PP.proceeding(moved), [],
    'nothing proceeds after a lone moved-on element');
  assert.equal(PP.settleVisit(moved), false,
    'the drop is permanent: a second settle finds nothing to drop');

  /* Their own pattern is proposed only at the detection
   * bar: element 1 alone and one bare unit are not enough;
   * the unit plus the start of its repetition is. */
  placeAll(moved, [D]);
  assert.equal(moved.proposal, null,
    'two elements, no repetition yet: still no proposal');
  assert.deepEqual(PP.proceeding(moved), [],
    'still nothing proceeds before the bar');
  placeAll(moved, [S]);
  assert.deepEqual(moved.proposal && moved.proposal.core, [S, D],
    'at the bar, their own unit is adopted');
  assert.equal(moved.path, 'own', 'the adopted unit is theirs');
  assert.deepEqual(PP.proceeding(moved), [D, S],
    'their pattern proceeds as they build it');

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
  assert.equal(second.placed, false, 'a second pick in the same visit is refused');
  assert.equal(PP.undo(state), S, 'the pick can still be undone');
  const third = PP.place(state, G, () => 0.42, 'win:1');
  assert.equal(third.placed, false, 'undoing the pick does not refund the visit');
  const next = PP.place(state, G, () => 0.42, 'win:2');
  assert.equal(next.placed, true, 'the next visit may pick again');
  const round = PP.normalizeState(clone(state));
  assert.equal(round.lastPickVisit, 'win:2', 'the spent visit survives persistence');
}
