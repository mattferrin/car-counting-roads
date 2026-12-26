/* Pattern Play — the decoupled icon-pattern model (Matt, 2026-12-25).
 *
 * Pure pattern logic for the pattern step. No DOM, no audio,
 * no rewards. Pattern pieces are Little Treasures icons the
 * child picks for the pattern's sake alone: they carry no
 * exercise, operation or victory value, and editing the
 * pattern (place / undo / redo) never touches the victory
 * counter — counting happens only on arithmetic wins, in the
 * victory ledger (pattern-victories.js), exactly once per win.
 *
 * Timing (Matt, 2026-12-25, decision B — the STASH model):
 * the pattern step comes BEFORE the exercise it belongs to.
 * The child's selection is stashed — pending, not counted,
 * not landed — and rides the exercise that follows (the
 * scheduler serves that exercise independently; the symbol
 * never chooses it). When that exercise completes, the
 * stashed symbol lands in the pattern and flies as the
 * win's +1 face. See stashPick / landStash below.
 *
 * The state machine, in one place:
 *   - A cycle starts empty, with a generated ghost proposal
 *     (a repeating unit of 2..4 icons, shown dimmed ahead).
 *   - Following the proposal: the ghost is never rewritten, and
 *     the pattern completes on the FIRST complete repetition
 *     of the unit they place (see Completion, below).
 *   - Deviating: within the visit, the proposal stays AS
 *     SHOWN — the given pattern is displayed intact (its unit
 *     twice, dashed, ahead of the child's picks) and a pick
 *     never fills or overwrites one of its slots: a pick
 *     CONTINUES the pattern, landing after it. The child
 *     judges a pick backwards, against the pattern behind
 *     it, and can repair a deviation by Undo (which removes
 *     exactly its evidence; repaired deviations never
 *     accumulate). If a deviation is still standing when
 *     its icon LANDS (settleVisit, run at landing under the
 *     stash timing), the pattern it
 *     contradicted is dropped for good: the deviating icon
 *     stays placed as element 1 of a possible pattern of the
 *     child's own, and NOTHING is proposed until their own
 *     placements meet the detection bar. Detection scans
 *     BACKWARDS over the icons the child actually placed,
 *     finds the shortest plausible repeating unit they are
 *     building (2..6 icons, at least two distinct, rotations
 *     of the same cycle count as the same unit, no trivial or
 *     redundant units), and the displayed pattern is rewritten
 *     to THEIRS — the detected pattern is shown as they build
 *     it. Completion on this path lands only when the child
 *     has repeated their own unit TWICE (see Completion,
 *     below). A single repeated
 *     element (AAAA…) is never a pattern: never proposed,
 *     never displayed as one.
 *   - Completion (Matt's credit rule, 2026-12-25): the pattern
 *     completes when the pattern AS DISPLAYED reaches three
 *     repetitions — the repetitions shown ahead of the child's
 *     picks are part of the pattern being completed. The given
 *     pattern precedes twice, so the child's FIRST complete
 *     repetition of it completes the pattern; their own
 *     adopted unit precedes once, so their SECOND repetition
 *     completes it. On completion the pattern collects,
 *     resets, and a fresh proposal is offered immediately —
 *     the first pick of a new cycle is never unguided. (An
 *     earlier build demanded three repetitions of the child's
 *     own picks and kept a separate silent "discovery" credit
 *     at these thresholds; on device the celebration then
 *     never arrived in real play — the displayed pattern was
 *     whole, three repetitions on screen, and nothing danced.
 *     The two milestones are one: the threshold IS the
 *     completion.)
 *   - Adaptation alone earns nothing. Completion is a
 *     celebration, not a victory: it never moves the counter.
 *   - Undo/Redo (Matt, 2026-12-25, final wireframe): ONE
 *     button under the pattern. As Undo (the pickup mitten) it
 *     removes ONLY the most recently placed icon and holds it
 *     as the single pending redo; the pick's slot returns to a
 *     BLANK empty circle — no ghost sits in it. The button
 *     then offers Redo only: an up-arrow with the removed
 *     icon overlapping it, centred under the blank circle;
 *     tapping it puts the icon back and the button is Undo
 *     again. While a redo is pending there is no second Undo
 *     (the model refuses it) — one fresh decision at a time.
 *     Placing a new icon, completing the pattern, or a
 *     gate-clear discards the held icon; it otherwise
 *     persists across pattern-screen exits.
 *   - Display (Matt, 2026-12-25, final wireframe): dashed
 *     icons only ever sit BEFORE (left of) the child's solid
 *     picks — the given pattern's unit twice, or one copy of
 *     the child's own/emerging unit — and NOTHING is ever
 *     rendered after the newest pick or after the empty
 *     circle that waits for it. The current selection (the
 *     stash) is enlarged; it also wears a green ring when
 *     it is the phase-correct continuation of the pattern
 *     behind it — given or her own (see stashCorrect).
 *     There is no discovery banner and no extra mini-icon
 *     row: the row itself is the whole story.
 *
 * Repetition counting is run-based and derived, never stored:
 * the current run is the longest suffix of the placed icons
 * that is a prefix of repetitions of the current unit, read
 * from the unit's start. The run counts only icons the child
 * placed — but completion is judged on the displayed pattern
 * (see above): the ghost repetitions ahead of her picks are
 * the pattern she is continuing, and her placed repetitions
 * are counted on top of them.
 *
 * The model is split by cohesion: pattern-units.js
 * (icon data + pure unit mathematics) and
 * pattern-state.js (state shape + serialization) load
 * first; this file is the state machine over them.
 * Works in browsers and in Node (for tests):
 *   <script src="pattern-units.js">, <script src="pattern-state.js">,
 *   <script src="pattern-play.js"> -> window.PatternPlay
 *   const PP = require('./pattern-play.js');
 */
(function (root, factory) {
  var units = root.PatternUnits ||
    (typeof require === 'function' ? require('./pattern-units.js') : null);
  var stateApi = root.PatternState ||
    (typeof require === 'function' ? require('./pattern-state.js') : null);
  var api = factory(units, stateApi);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.PatternPlay = api;
})(typeof self !== 'undefined' ? self : this, function (Units, State) {
  'use strict';

  var VERSION = State.VERSION;
  var MIN_CORE = Units.MIN_CORE;
  var MAX_CORE = Units.MAX_CORE;
  var MAX_GENERATED_CORE = 4;
  var MAX_HISTORY = State.MAX_HISTORY;
  var MAX_ICONS = Units.MAX_ICONS;
  var PALETTE = Units.PALETTE;
  var PALETTE_LABELS = Units.PALETTE_LABELS;
  var SEASONAL = Units.SEASONAL;
  var knownIcon = Units.knownIcon;
  var exactPeriod = Units.exactPeriod;
  var isValidCore = Units.isValidCore;
  var isRotation = Units.isRotation;
  var runLength = Units.runLength;
  var detectUnit = Units.detectUnit;
  var shortestUnitReading = Units.shortestUnitReading;
  var createState = State.createState;
  var snapshot = State.snapshot;
  var restore = State.restore;
  var normalizeState = State.normalizeState;

  /* Generated structures by progression level, as symbol-index
   * templates — the same shapes the stamp invitations used:
   * AB first, then AAB/ABB, then AABB/AAAB/ABBB, then (with a
   * third symbol) ABC/ABBC. Every fourth proposal revisits AB. */
  var STRUCTURES = [
    [[0, 1]],
    [[0, 0, 1], [0, 1, 1]],
    [[0, 0, 1, 1], [0, 0, 0, 1], [0, 1, 1, 1]],
    [[0, 0, 1, 1], [0, 0, 0, 1], [0, 1, 1, 1], [0, 0, 1], [0, 1, 1]]
  ];
  var STRUCTURES_THREE = [[0, 1, 2], [0, 1, 1, 2], [0, 0, 1, 1]];

  function generateCore(state, rand) {
    var r = rand || Math.random;
    var revisit = state.proposalCount > 0 && state.proposalCount % 4 === 3;
    var templates = revisit ? [[0, 1]]
      : (state.level >= 3 ? STRUCTURES_THREE.concat(STRUCTURES[3])
          : STRUCTURES[state.level]);
    var core = null, key = null;
    for (var attempt = 0; attempt < 8; attempt++) {
      var template = templates[Math.floor(r() * templates.length) % templates.length];
      var need = template.indexOf(2) !== -1 ? 3 : 2;
      var symbols = [];
      var guard = 0;
      while (symbols.length < need && guard++ < 40) {
        var pick = PALETTE[Math.floor(r() * PALETTE.length) % PALETTE.length];
        if (symbols.indexOf(pick) === -1) symbols.push(pick);
      }
      if (symbols.length < need) continue;
      core = template.map(function (index) { return symbols[index]; });
      key = core.join('');
      if (key !== state.lastProposalKey) break;
    }
    return { core: core, key: key };
  }

  /* Offer a generated proposal when the cycle has none and is
   * not exploring. An adapted or exploring state is
   * authoritative and is never replaced by generating. */
  function ensureProposal(state, rand) {
    if (state.proposal || state.exploring) return state.proposal;
    var generated = generateCore(state, rand);
    if (!generated.core || !isValidCore(generated.core, MAX_GENERATED_CORE)) {
      return null;
    }
    state.proposal = { core: generated.core, source: 'generated' };
    state.proposalCount++;
    state.lastProposalKey = generated.key;
    return state.proposal;
  }

  /* The derived view every surface reads. expectedNext is the
   * icon that would continue the current run of the current
   * unit — a fact about the child's own sequence, never
   * rendered as an answer. reps counts complete repetitions in
   * the current run only. */
  function analyze(state) {
    var core = state.proposal ? state.proposal.core : null;
    var run = core ? runLength(state.icons, core) : 0;
    var reps = core ? Math.floor(run / core.length) : 0;
    return {
      icons: state.icons.slice(),
      proposal: state.proposal
        ? { core: core.slice(), source: state.proposal.source } : null,
      path: state.path,
      exploring: state.exploring,
      deviationRun: state.deviationRun,
      runLength: run,
      reps: reps,
      expectedNext: core ? core[run % core.length] : null,
      redoIcon: state.redoIcon,
      stash: state.stash,
      stashHeld: state.stashHeld,
      completedCycles: state.completedCycles
    };
  }

  /* The DISPLAY-ONLY preceding (Matt, 2026-12-25, final
   * wireframe): the dashed icons the surfaces render BEFORE
   * the child's solid picks — the pattern the picks are
   * continuing. Nothing is ever rendered after the newest
   * pick; the child judges a pick backwards, against this.
   *
   *   - The GIVEN pattern: its unit twice (unit + one
   *     repeat), intact, however many picks stand after it.
   *   - The child's OWN adopted unit: one copy.
   *   - Exploring (the given pattern dropped, nothing
   *     adopted yet): one copy of the shortest-unit reading
   *     of the displayed sequence, once it implies one —
   *     two or more different icons laid out as a complete
   *     candidate unit. A lone element, and a single
   *     repeated element, imply nothing: no dashed icons
   *     precede them.
   *
   * The preceding is a function of the pattern STATE
   * alone — never of the surface asking — so the pattern
   * step and the exercise strip can never show different
   * precedings for the same state. The displayed sequence
   * the emerging reading reads is the placements PLUS the
   * standing stash: the stash is the sequence's newest
   * element on every surface (at the step it stands as
   * the newest solid; on the strip it sits inside its
   * circle), and dropping it from the reading made the
   * strip show a shorter preceding than the step for the
   * same state (Matt, 2026-12-25 19:36: rocket·flame
   * landed + car stashed read as the pair on the strip,
   * the whole rocket·flame·car on the step).
   *
   * Returns { core, repeats, kind } or null. Pure read:
   * never mutates state, never feeds detection or credit. */
  function preceding(state) {
    if (state.proposal) {
      return state.path === 'own'
        ? { core: state.proposal.core.slice(), repeats: 1, kind: 'own' }
        : { core: state.proposal.core.slice(), repeats: 2, kind: 'given' };
    }
    var displayed = state.stash
      ? state.icons.concat([state.stash]) : state.icons;
    var reading = shortestUnitReading(displayed);
    if (reading) return { core: reading, repeats: 1, kind: 'emerging' };
    return null;
  }

  /* A pattern visit ends (the child pressed on): if a
   * deviation is still standing — placed, seen against the
   * intact given pattern behind it, and NOT undone — the pattern
   * it contradicted is dropped for good (Matt, 2026-12-25).
   * The deviating icon stays placed as element 1 of a
   * possible pattern of the child's own; nothing is proposed
   * until their own placements meet the detection bar.
   * Undoing the deviation restores the exact pre-pick
   * snapshot, proposal included, so a repaired deviation
   * never triggers this. Returns true when a drop happened. */
  function settleVisit(state) {
    if (!state.proposal || state.deviationRun < 1) return false;
    state.proposal = null;
    state.exploring = true;
    state.deviationRun = 2;
    return true;
  }

  /* How many complete repetitions of the current unit the
   * child must place for the pattern to complete: the
   * displayed pattern completes at three repetitions, and
   * the repetitions shown ahead of her picks count toward
   * that whole — the given pattern precedes twice, so ONE
   * placed repetition completes it; her own adopted unit
   * precedes once, so TWO placed repetitions complete it
   * (Matt's credit rule, 2026-12-25). */
  function completionThreshold(state) {
    return state.path === 'own' ? 2 : 1;
  }

  /* Evaluate completion after the placed sequence changed.
   * Mutates state on completion (collect + reset + fresh
   * proposal) and returns the milestone, if any. The
   * milestone's reps are the completed pattern's repetitions
   * AS DISPLAYED — hers plus the ones shown ahead of them,
   * three whenever the threshold is met exactly — because
   * the celebration dances the whole displayed pattern. */
  function evaluate(state, rand, result) {
    var view = analyze(state);
    if (!view.proposal) return;
    if (view.reps >= completionThreshold(state)) {
      result.completion = { core: view.proposal.core.slice(),
        p: view.proposal.core.length,
        reps: view.reps + (state.path === 'own' ? 1 : 2),
        path: view.path, sequence: state.icons.slice() };
      state.icons = [];
      state.proposal = null;
      state.path = 'proposal';
      state.exploring = false;
      state.deviationRun = 0;
      state.redoIcon = null;
      state.history = [];
      state.level = Math.min(3, state.level + 1);
      state.completedCycles++;
      /* A fresh proposal is offered immediately, alongside the
       * completion beat — the next cycle's first pick is never
       * unguided. */
      ensureProposal(state, rand);
    }
  }

  /* Place one icon. Returns { placed, completion,
   * adapted, deviated } — milestones are presentation facts;
   * nothing here counts a victory, ever. Placing clears any
   * held redo (visibly, at the caller's render). */
  /* Place one icon. visitKey enforces the one-pick-per-visit
   * rule at the model level: while the visit's pick STANDS, a
   * second placement under the same visit key is refused.
   * lastPickVisit deliberately lives OUTSIDE the undo
   * snapshots. Undoing the visit's pick re-opens the choice
   * (Matt, 2026-12-25): the palette returns and she may pick
   * a DIFFERENT icon — placing discards the held redo — or
   * restore the same one with Redo. What never happens is
   * two icons standing from one visit. The marker that the
   * pick was undone is exactly the held redo, so the refusal
   * lifts precisely while one is held. */
  function place(state, icon, rand, visitKey) {
    var result = { placed: false, completion: null,
      adapted: false, deviated: false };
    if (!knownIcon(icon) || state.icons.length >= MAX_ICONS) return result;
    if (visitKey && state.lastPickVisit === visitKey &&
        !state.redoIcon) return result;
    ensureProposal(state, rand);
    var before = snapshot(state);
    state.redoIcon = null;
    state.redoEntry = null;
    var expected = analyze(state).expectedNext;
    var deviated = !!state.proposal && icon !== expected;
    result.deviated = deviated;
    state.icons.push(icon);
    if (!state.proposal) {
      /* Exploring (a generated proposal was deviated away and no
       * unit is supported yet): every placement is evidence;
       * detection runs below on the placed sequence. */
      state.deviationRun = 2;
    } else if (deviated) {
      state.deviationRun = Math.min(2, state.deviationRun + 1);
    } else {
      state.deviationRun = 0;
    }
    if (state.deviationRun >= 2) {
      var unit = detectUnit(state.icons,
        state.proposal ? state.proposal.core : null);
      if (unit) {
        var sameCycle = state.proposal &&
          isRotation(unit.core, state.proposal.core) &&
          state.path === 'own';
        if (!sameCycle) {
          state.proposal = { core: unit.core.slice(), source: 'adapted' };
          state.path = 'own';
          result.adapted = true;
        }
        state.exploring = false;
        state.deviationRun = 0;
      } else if (state.path !== 'own') {
        /* Two unrepaired deviations and nothing supported yet:
         * the generated proposal is retired, not rewritten —
         * no pattern is fabricated. Exploration persists until
         * a unit emerges from the child's own sequence. */
        state.proposal = null;
        state.exploring = true;
      }
    }
    result.placed = true;
    if (visitKey) state.lastPickVisit = visitKey;
    evaluate(state, rand, result);
    if (!result.completion) {
      /* Completion is a hard boundary: evaluate() cleared the
       * history, and the completing placement leaves no undo
       * entry, so nothing peels into the finished cycle. */
      state.history.push({ before: before, after: snapshot(state), icon: icon });
      if (state.history.length > MAX_HISTORY) {
        state.history = state.history.slice(-MAX_HISTORY);
      }
    }
    return result;
  }

  /* Undo: remove ONLY the most recently placed icon, restoring
   * the exact state before that placement (deviation evidence,
   * adoption included — removing a deviating
   * icon removes exactly its evidence). The removed icon becomes
   * the single held redo; its slot returns to a blank empty
   * circle and the one button under the pattern offers Redo
   * (an up-arrow with the removed icon overlapping it). While
   * a redo is held, Undo refuses: there is no second undo in
   * a row — the child resolves the fresh decision first (put
   * it back, or place a new pick, which discards the held
   * icon for good). Never touches any counter: this model
   * has none. */
  function undo(state) {
    if (state.redoEntry) return null;
    var entry = state.history.pop();
    if (!entry) return null;
    restore(state, entry.before);
    state.redoEntry = entry;
    state.redoIcon = entry.icon;
    return entry.icon;
  }

  /* Redo (the arrow button under the blank circle): restore
   * the exact state the held placement produced, and re-arm
   * Undo with it. Only the currently held icon can come back —
   * an icon whose redo was discarded by a new pick is gone. */
  function redo(state) {
    if (!state.redoEntry) return null;
    var entry = state.redoEntry;
    state.redoEntry = null;
    state.redoIcon = null;
    restore(state, entry.after);
    state.history.push(entry);
    return entry.icon;
  }

  /* Drop the held redo without restoring it (a new pick, a
   * completion/reset, or a gate-clear discards it). The redo
   * otherwise persists across pattern-screen exits into the
   * next exercise (amendment 1). */
  function clearRedo(state) {
    var had = state.redoIcon;
    state.redoIcon = null;
    state.redoEntry = null;
    return had;
  }

  /* ---- The stash (Matt, 2026-12-25, decision B) ----
   * The pattern step now comes BEFORE the exercise it
   * belongs to: the child selects a symbol for the exercise
   * she is about to do. The selection is a stash — pending,
   * not counted, not landed. It rides the next exercise
   * (shown inside the circle at the end of the strip's
   * pattern row), and lands only when that exercise
   * completes: the stashed symbol flies as the win's +1 and
   * takes its place in the pattern. Detection and credit
   * are assessed on the as-landed sequence, at landing,
   * exactly as place() has always assessed them at a pick —
   * the timing shift moves WHEN place() runs, never what it
   * decides. */

  /* Choose the stash at a pattern step. One pick per visit:
   * while the visit's stash stands, another pick under the
   * same visit key is refused; undoing the stash re-opens
   * the choice (a different icon may replace it, discarding
   * the cancelled stash), mirroring place(). Choosing also
   * clears a held landed redo, as a pick always has. */
  function stashPick(state, icon, visitKey) {
    if (!knownIcon(icon)) return false;
    if (visitKey && state.lastPickVisit === visitKey &&
        state.stash) return false;
    state.stash = icon;
    state.stashHeld = null;
    state.redoIcon = null;
    state.redoEntry = null;
    if (visitKey) state.lastPickVisit = visitKey;
    return true;
  }

  /* Cancel the standing stash (the one button, at the
   * pattern step or mid-exercise): the stash is held for
   * the Redo arrow, and nothing will land for its exercise
   * unless it is restored. */
  function stashUndo(state) {
    if (!state.stash) return null;
    var icon = state.stash;
    state.stash = null;
    state.stashHeld = icon;
    return icon;
  }

  /* Restore a cancelled stash: it stands again, pending,
   * inside the circle. */
  function stashRedo(state) {
    if (!state.stashHeld) return null;
    var icon = state.stashHeld;
    state.stashHeld = null;
    state.stash = icon;
    return icon;
  }

  /* The ring's fact for the stash: the stashed symbol is
   * the phase-correct continuation of the pattern behind
   * it — the given pattern OR her own adopted unit alike
   * (Matt, 2026-12-25 16:05, device report on c61c064:
   * continuing her own heart·gem pattern, the correct
   * first pick wore no ring, because the fact was gated
   * to the given-pattern path; a later cycle's given
   * pattern ringed, so the ring read as broken). The
   * continuation is analyze().expectedNext, which is
   * already path-agnostic; with no unit standing
   * (exploring) there is nothing to continue and no ring.
   * Pure read. */
  function stashCorrect(state) {
    if (!state.stash || !state.proposal) return false;
    return analyze(state).expectedNext === state.stash;
  }

  /* Land the stash at its exercise's completion. A
   * cancelled stash (held, never restored) dies with its
   * exercise: nothing lands for it. A standing stash is
   * placed exactly as a pattern-step pick used to be — and
   * the wrong-pick settle that used to run when the visit
   * ended at Next runs HERE, at landing: a landed deviation
   * retires the pattern it contradicted in the same moment.
   * The pick's freshness ends at landing (lastPickVisit
   * clears): from the next pattern step the landed icon
   * stands plain, at normal size. Returns the landing
   * record, or null when nothing landed. */
  function landStash(state, rand) {
    state.stashHeld = null;
    if (!state.stash) return null;
    var icon = state.stash;
    state.stash = null;
    var result = place(state, icon, rand || Math.random);
    state.lastPickVisit = null;
    if (!result.placed) return null;
    if (result.deviated) settleVisit(state);
    return { icon: icon,
      completion: result.completion, deviated: result.deviated,
      adapted: result.adapted };
  }

  return {
    VERSION: VERSION,
    PALETTE: PALETTE.slice(),
    PALETTE_LABELS: Object.assign({}, PALETTE_LABELS),
    SEASONAL: JSON.parse(JSON.stringify(SEASONAL)),
    MAX_ICONS: MAX_ICONS,
    knownIcon: knownIcon,
    isValidCore: isValidCore,
    exactPeriod: exactPeriod,
    isRotation: isRotation,
    runLength: runLength,
    detectUnit: detectUnit,
    createState: createState,
    normalizeState: normalizeState,
    ensureProposal: ensureProposal,
    analyze: analyze,
    preceding: preceding,
    shortestUnitReading: shortestUnitReading,
    settleVisit: settleVisit,
    place: place,
    undo: undo,
    redo: redo,
    clearRedo: clearRedo,
    stashPick: stashPick,
    stashUndo: stashUndo,
    stashRedo: stashRedo,
    stashCorrect: stashCorrect,
    landStash: landStash
  };
});
