'use strict';
/* Pattern Play (decoupled icon patterns, 2026-12-25): Matt's
 * credit rule, backwards deviation detection, the Undo/Redo
 * button model (one held redo, no second undo in a row),
 * and upgrade discard — targeted cases, exhaustive oracle
 * checks over the core mathematics, and a bounded BFS of
 * place/undo/redo transitions against an independent
 * reference implementation of the same spec, with the
 * display invariants asserted over every state the BFS
 * reaches. The display reads and the stash model live in
 * pattern-stash.test.cjs (split by cohesion in PR #132);
 * the shared builders live in
 * test-helpers/pattern-helpers.cjs. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const PP = require('./pattern-play.js');
const PV = require('./pattern-victories.js');
const { S, H, G, C, R, D, O, W, F, SH, clone, randOf, NO_RAND,
  stateWith, placeAll } = require('./test-helpers/pattern-helpers.cjs');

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
  /* Every implemented seasonal pack is wired into the pattern
   * palette, and the palette row IS the pack sprite's name set,
   * in the sprite's own order — the two can never drift apart.
   * (The Lunar New Year pack shipped in PR #152 with its sprite
   * and effects but no SEASONAL row, so its icons could never
   * be pattern pieces at all: knownIcon rejected them and the
   * palette never offered them. Pinned for every pack, so the
   * next pack cannot ship half-wired the same way.) */
  for (const pack of ['christmas', 'new-year', 'lunar-new-year']) {
    const src = fs.readFileSync(
      './little-treasures-holiday-' + pack + '.js', 'utf8');
    const names = JSON.parse(src.match(/var NAMES = (\[[^\]]*\]);/)[1]);
    assert.deepEqual(PP.SEASONAL[pack], names,
      pack + ': the pattern seasonal row is the sprite name set, in order');
    for (const name of names) {
      assert.ok(PP.knownIcon(name),
        pack + ' icon is a known pattern icon: ' + name);
    }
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
  assert.equal(res[0].completion, null, 'half a unit is not a repetition');
  assert.deepEqual(state.proposal.core, [S, H], 'proposal is not rewritten');
  assert.equal(state.path, 'proposal');
  res = placeAll(state, [H]);
  /* The displayed pattern is now whole — the given unit
   * twice ahead of her picks, plus the repetition she just
   * placed: three repetitions on screen — so THIS placement
   * completes it (Matt's credit rule; device reports
   * 2026-12-25: at exactly this state the celebration did
   * not arrive, because completion demanded two more
   * repetitions of her own picks). */
  assert.ok(res[0].completion,
    'completion on the FIRST placed repetition of the proposal');
  assert.equal(res[0].completion.reps, 3,
    'the completed pattern as displayed: three repetitions');
  assert.equal(res[0].completion.path, 'proposal');
  assert.deepEqual(res[0].completion.sequence, [S, H]);
  assert.deepEqual(state.icons, [], 'completion collects and resets');
  assert.ok(state.proposal, 'a fresh proposal is offered immediately');
  assert.equal(state.completedCycles, 1);
}
{
  /* AAB proposal: completion needs the whole first unit. */
  const state = stateWith([S, S, H]);
  const res = placeAll(state, [S, S, H]);
  assert.ok(res[2].completion);
  assert.equal(res[2].completion.reps, 3);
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
  /* Two consecutive deviations rewrite the ghost to THEIRS.
   * (The sequence deviates from the first pick: following
   * the proposal for a full repetition would complete it —
   * the completion boundary above — before any deviation
   * could stand.) */
  const state = stateWith([S, H]);
  const res = placeAll(state, [H, G, H]);
  assert.equal(res[0].adapted, false,
    'a lone deviation is not yet two in a row');
  assert.equal(res[2].adapted, true,
    'the supported unit is adopted when it emerges');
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
  /* Deviation completion: credit only at the SECOND own
   * repetition — never at the first, however it was placed.
   * Her own unit precedes once, so two placed repetitions
   * make the displayed pattern whole. */
  const state = stateWith([S, H]);
  /* Build G H G H by deviating twice from the S H proposal. */
  let res = placeAll(state, [G, H]);
  assert.equal(res[1].completion, null,
    'the adopting placement completes nothing');
  res = placeAll(state, [G]);
  const mid = PP.analyze(state);
  assert.equal(mid.path, 'own', 'two deviations adopted the child unit');
  assert.deepEqual(mid.proposal.core, [G, H]);
  assert.equal(mid.reps, 1, 'one own repetition so far');
  res = placeAll(state, [H]);
  assert.ok(res[0].completion,
    'placing the icon that completes the second own repetition completes it');
  assert.equal(res[0].completion.reps, 3,
    'the completed pattern as displayed: her two repetitions ' +
    'plus the one shown ahead of them');
  assert.equal(res[0].completion.path, 'own');
  assert.equal(state.completedCycles, 1);
}
{
  /* The ghost is shown as they build: after adoption the
   * expected next icon is the child's own unit continuing.
   * (A three-icon unit, so the continuations stay inside
   * the second repetition — completing it would complete
   * the pattern.) */
  const state = stateWith([S, H]);
  placeAll(state, [G, H, S, G]);
  assert.deepEqual(PP.analyze(state).proposal.core, [G, H, S]);
  assert.equal(PP.analyze(state).expectedNext, H);
  placeAll(state, [H]);
  assert.equal(PP.analyze(state).expectedNext, S);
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
  placeAll(state, [H, G]);
  const view = PP.analyze(state);
  assert.equal(view.exploring, false);
  assert.equal(view.path, 'own');
  assert.deepEqual(view.proposal.core, [G, H]);
}
{
  /* Adaptation alone earns nothing: the milestone only ever
   * rides on placed repetitions, and the model holds no
   * counter at all — the completion result is the only
   * milestone output. */
  const state = stateWith([S, H]);
  const res = placeAll(state, [G, H, G]);
  assert.equal(res[2].completion, null);
  assert.ok(!('total' in state) && !('collected' in state),
    'pattern state carries no victory accounting');
}

/* ---------- undo/redo: one button, one held redo ---------- */
{
  /* Three icons of an AABB proposal stand placed — a full
   * repetition would complete the pattern, so the partial
   * unit is the standing pattern this block peels back. */
  const state = stateWith([S, S, H, H]);
  placeAll(state, [S, S, H]);
  /* Undo removes only the most recent icon and holds it as
   * the pending redo; its slot returns to a blank circle. */
  assert.equal(PP.undo(state), H);
  assert.deepEqual(state.icons, [S, S]);
  assert.equal(PP.analyze(state).redoIcon, H);
  /* While a redo is held there is NO second undo in a row:
   * the model refuses it and nothing changes — the child
   * resolves the fresh decision first (final wireframe). */
  assert.equal(PP.undo(state), null,
    'a second undo while a redo is held is refused');
  assert.deepEqual(state.icons, [S, S],
    'the refused undo changes nothing');
  assert.equal(PP.analyze(state).redoIcon, H,
    'the held redo survives the refused undo');
  /* Redo (the arrow button) restores the held icon exactly,
   * and re-arms Undo with it. */
  assert.equal(PP.redo(state), H);
  assert.deepEqual(state.icons, [S, S, H]);
  assert.equal(PP.analyze(state).redoIcon, null,
    'no redo is held after the put-back');
  assert.equal(PP.redo(state), null, 'redo with nothing held is a no-op');
  assert.equal(PP.undo(state), H, 'undo is re-armed after a put-back');
  assert.equal(PP.redo(state), H);
  /* Peel-back reaches the start of the pattern one resolved
   * decision at a time: undo, discard the held redo, undo
   * the next. The discarded icon is gone for good. */
  assert.equal(PP.undo(state), H);
  assert.equal(PP.clearRedo(state), H, 'the held icon is discarded');
  assert.equal(PP.redo(state), null, 'a discarded redo does not come back');
  assert.equal(PP.undo(state), S, 'the next icon can now be undone');
  assert.equal(PP.clearRedo(state), S);
  assert.equal(PP.undo(state), S);
  assert.deepEqual(state.icons, []);
  assert.equal(PP.redo(state), S, 'the last held redo still restores');
  assert.deepEqual(state.icons, [S]);
  /* Placing a new icon clears the held redo. */
  placeAll(state, [S, H]);
  PP.undo(state);
  assert.equal(PP.analyze(state).redoIcon, H);
  placeAll(state, [S]);
  assert.equal(PP.analyze(state).redoIcon, null,
    'a new pick clears the pending redo');
  /* clearRedo drops the held icon without restoring it. */
  PP.undo(state);
  assert.equal(PP.clearRedo(state), S);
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
  placeAll(state, [S, H]);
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
    /* The reading covers the displayed sequence: the
     * placements plus the standing stash, the sequence's
     * newest element on every surface. */
    const displayed = state.stash
      ? state.icons.concat([state.stash]) : state.icons;
    const reading = refShortestReading(displayed);
    return reading
      ? { core: reading, repeats: 1, kind: 'emerging' } : null;
  }
  return null;
}
function refStashCorrect(state, icon) {
  /* The stash's ring fact, from the naive references: the
   * stashed icon is correct exactly when it is the icon the
   * landed run expects next — on the given-pattern path and
   * against her own adopted unit alike (Matt, 2026-12-25
   * 16:05: the ring appears iff the pick is the
   * phase-correct continuation, on every pick). (refRun is
   * the naive suffix search: a forward scan that resets to
   * 0 on a mismatch would be WRONG — the mismatched icon
   * can itself restart the run.) */
  if (!state.proposal || !state.proposal.core.length) return false;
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
          next.history.length;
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


console.log('pattern-play.test.cjs: all assertions passed');
