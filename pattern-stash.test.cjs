'use strict';
/* Pattern Stash (2026-12-25) — the model-level half of
 * the Pattern Rework that pattern-play.test.cjs has no
 * room for: the final-wireframe display reads (preceding,
 * stashCorrect), the stash itself (decision B: chosen at
 * the pattern step, pending until its exercise completes),
 * landing equivalence (landStash ≡ place + settle),
 * settleVisit, and the one-pick-per-visit rule. Split out
 * of pattern-play.test.cjs by cohesion in PR #132; the
 * shared builders live in test-helpers/pattern-helpers.cjs. */
const assert = require('node:assert/strict');
const PP = require('./pattern-play.js');
const { S, H, G, C, R, D, O, W, F, SH, clone, NO_RAND, randOf,
  stateWith, placeAll } = require('./test-helpers/pattern-helpers.cjs');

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
  placeAll(given, [W]);
  assert.deepEqual(PP.preceding(given),
    { core: [W, D], repeats: 2, kind: 'given' },
    'the given display never shrinks as picks accumulate ' +
    '(a full repetition would complete the pattern instead)');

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

  /* The preceding is a function of the STATE alone, never
   * of the surface asking (Matt, 2026-12-25 19:36): the
   * emerging reading reads the displayed sequence — the
   * placements plus the standing stash, the sequence's
   * newest element on every surface (newest solid at the
   * pattern step, circled pending on the exercise strip).
   * A reading that dropped the stashed element showed
   * rocket·flame dashed on the strip where the step showed
   * the whole rocket·flame·car she had formed. */
  const built = PP.createState();
  built.exploring = true; built.deviationRun = 2;
  built.icons = [R, F];
  assert.deepEqual(PP.preceding(built),
    { core: [R, F], repeats: 1, kind: 'emerging' },
    'rocket, flame placed: their pair precedes them');
  built.stash = C;
  assert.deepEqual(PP.preceding(built),
    { core: [R, F, C], repeats: 1, kind: 'emerging' },
    'with the car stashed, the displayed sequence is the ' +
    'whole unit — and the preceding reads all three');
  /* Mid-repetition AB: one placement alone implies no
   * reading; the stashed second element completes the
   * displayed pair, so the pair precedes on both surfaces. */
  const midRep = PP.createState();
  midRep.exploring = true; midRep.deviationRun = 2;
  midRep.icons = [S];
  assert.equal(PP.preceding(midRep), null,
    'a lone placement is preceded by nothing');
  midRep.stash = H;
  assert.deepEqual(PP.preceding(midRep),
    { core: [S, H], repeats: 1, kind: 'emerging' },
    'the stashed heart completes the displayed pair');
  /* A stash that only repeats the single placed element
   * still implies nothing. */
  const stillLone = PP.createState();
  stillLone.exploring = true; stillLone.deviationRun = 2;
  stillLone.icons = [S]; stillLone.stash = S;
  assert.equal(PP.preceding(stillLone), null,
    'star plus a stashed star is one repeated element: ' +
    'no reading');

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
  /* Her OWN pattern rings too (Matt, 2026-12-25 16:05,
   * superseding the given-path-only gate: the device
   * report was exactly this state — her adopted unit
   * behind her, the phase-correct pick enlarged and
   * ringless). */
  const own = stateWith([S, H]);
  placeAll(own, [G, H, G]);
  assert.equal(PP.analyze(own).path, 'own', 'her unit was adopted');
  PP.stashPick(own, H, 'v:2');
  assert.equal(PP.stashCorrect(own), true,
    'a stash continuing her own pattern wears the ring');
  PP.stashUndo(own);
  PP.stashPick(own, G, 'v:2');
  assert.equal(PP.stashCorrect(own), false,
    'a stash breaking her own pattern wears no ring');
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
    completedCycles: state.completedCycles,
    historyLength: state.history.length
  });
  const seeds = [];
  const given = stateWith([S, H]); seeds.push(given);
  const givenPlaced = stateWith([W, D]);
  placeAll(givenPlaced, [W]); seeds.push(givenPlaced);
  const ownSeed = stateWith([S, H]);
  placeAll(ownSeed, [G, H, G]); seeds.push(ownSeed);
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
      /* A fresh rand per side: a completing landing generates
       * the next cycle's proposal, and the two sides must draw
       * it from the same point in the same sequence. */
      PP.landStash(viaStash, randOf([0.13, 0.57, 0.91, 0.33]));
      const direct = clone(seed);
      const placed = PP.place(direct, icon,
        randOf([0.13, 0.57, 0.91, 0.33]));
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

console.log('pattern-stash.test.cjs: all assertions passed');
