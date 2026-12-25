/* Pattern Play — the decoupled icon-pattern model (Matt, 2026-12-25).
 *
 * Pure pattern logic for the post-win pattern step. No DOM, no
 * audio, no rewards. Pattern pieces are Little Treasures icons
 * the child picks for the pattern's sake alone: they carry no
 * exercise, operation or victory value, and editing the pattern
 * (place / undo / redo) never touches the victory counter —
 * counting happens only on arithmetic wins, in the victory
 * ledger (pattern-victories.js), exactly once per win.
 *
 * The state machine, in one place:
 *   - A cycle starts empty, with a generated ghost proposal
 *     (a repeating unit of 2..4 icons, shown dimmed ahead).
 *   - Following the proposal: the ghost is never rewritten, and
 *     the child earns discovery credit on the FIRST complete
 *     repetition of the unit they place.
 *   - Deviating: within the visit, the proposal stays and the
 *     proceeding runs SLOT-CONTINUOUS past the pick — the
 *     given pattern's remaining slots, never a restarted unit —
 *     so the child sees the violation and can repair it by
 *     Undo (which removes exactly its evidence; repaired
 *     deviations never accumulate). If the visit ENDS with the
 *     deviation still standing (settleVisit), the pattern it
 *     contradicted is dropped for good: the deviating icon
 *     stays placed as element 1 of a possible pattern of the
 *     child's own, and NOTHING is proposed until their own
 *     placements meet the detection bar. Detection scans
 *     BACKWARDS over the icons the child actually placed,
 *     finds the shortest plausible repeating unit they are
 *     building (2..6 icons, at least two distinct, rotations
 *     of the same cycle count as the same unit, no trivial or
 *     redundant units), and the ghost is rewritten to THEIRS —
 *     the detected pattern is shown as they build it.
 *     Discovery on this path lands only when the child has
 *     repeated their own unit TWICE. A single repeated element
 *     (AAAA…) is never a pattern: never proposed, never
 *     proceeds.
 *   - Completion is three complete repetitions under whichever
 *     path's unit is current: the pattern collects, resets, and
 *     a fresh proposal is offered immediately — the first pick
 *     of a new cycle is never unguided.
 *   - Adaptation alone earns nothing. Discovery/completion are
 *     celebrations, not victories: they never move the counter.
 *   - Undo/Redo is a ghost (Matt, 2026-12-25, superseding the
 *     amendment-2 toggle): Undo removes ONLY the most recently
 *     placed icon and holds it as the single pending redo —
 *     the surfaces render it as a faded ghost in the slot it
 *     left, and tapping that ghost is the redo; the Undo
 *     control itself never changes. Undo stays armed while a
 *     redo is pending: a second Undo discards the held ghost
 *     and ghosts the newly removed icon instead, so peel-back
 *     works one ghost at a time. Placing a new icon, completing
 *     the pattern, or a gate-clear discards the held icon; it
 *     otherwise persists across pattern-screen exits.
 *
 * Repetition counting is run-based and derived, never stored:
 * the current run is the longest suffix of the placed icons
 * that is a prefix of repetitions of the current unit, read
 * from the unit's start. Only icons the child placed count —
 * the ghost examples never count as a repetition.
 *
 * Works in browsers and in Node (for tests):
 *   <script src="pattern-play.js"> -> window.PatternPlay
 *   const PP = require('./pattern-play.js');
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.PatternPlay = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var VERSION = 2;
  var MIN_CORE = 2;
  var MAX_CORE = 6;
  var MAX_GENERATED_CORE = 4;
  var MAX_ICONS = 18;
  var MAX_HISTORY = 64;

  /* The core palette: ten Little Treasures icons in fixed tray
   * order — celebrations star/heart/gem, then worlds shell, car,
   * rocket, dolphin, octopus, whale, flame. Every name is
   * registered in the quest sprite (little-treasures-quest.js). */
  var PALETTE = [
    'celebrations/star', 'celebrations/heart', 'celebrations/gem',
    'worlds/shell', 'worlds/car', 'worlds/rocket',
    'worlds/dolphin', 'worlds/octopus', 'worlds/whale',
    'worlds/flame'
  ];
  var PALETTE_LABELS = {
    'celebrations/star': 'star', 'celebrations/heart': 'heart',
    'celebrations/gem': 'gem', 'worlds/shell': 'shell',
    'worlds/car': 'car', 'worlds/rocket': 'rocket',
    'worlds/dolphin': 'dolphin', 'worlds/octopus': 'octopus',
    'worlds/whale': 'whale', 'worlds/flame': 'flame'
  };
  /* Seasonal rows: added beside the core palette while the
   * matching holiday pack is active; core positions never move,
   * and icons already placed stay placed when the season turns. */
  var SEASONAL = {
    'christmas': [
      'holidays/christmas/bell', 'holidays/christmas/candy',
      'holidays/christmas/cookie', 'holidays/christmas/elf',
      'holidays/christmas/present', 'holidays/christmas/reindeer',
      'holidays/christmas/santa', 'holidays/christmas/sleigh',
      'holidays/christmas/snowflake', 'holidays/christmas/snowman',
      'holidays/christmas/tree'
    ],
    'new-year': [
      'holidays/new-year/balloons', 'holidays/new-year/confetti-cannon',
      'holidays/new-year/firework', 'holidays/new-year/january-one',
      'holidays/new-year/midnight-ball', 'holidays/new-year/midnight-bells',
      'holidays/new-year/midnight-clock', 'holidays/new-year/party-blower',
      'holidays/new-year/party-face', 'holidays/new-year/party-hat',
      'holidays/new-year/streamers'
    ]
  };
  var KNOWN = {};
  PALETTE.forEach(function (n) { KNOWN[n] = true; });
  Object.keys(SEASONAL).forEach(function (season) {
    SEASONAL[season].forEach(function (n) { KNOWN[n] = true; });
  });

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

  function isWhole(n) {
    return typeof n === 'number' && Number.isFinite(n) && Math.floor(n) === n;
  }
  function knownIcon(name) {
    return typeof name === 'string' && !!KNOWN[name];
  }

  /* Smallest COMPLETE repeating unit length of a word (a proper
   * divisor d such that the word is repetitions of its first d
   * symbols), or the word's own length. Same definition as the
   * victory ledger's exactPeriod — the two models share the
   * notion of a valid core, pinned by both suites. */
  function exactPeriod(seq) {
    for (var d = 1; d <= seq.length; d++) {
      if (seq.length % d !== 0) continue;
      var ok = true;
      for (var i = d; i < seq.length; i++) {
        if (seq[i] !== seq[i % d]) { ok = false; break; }
      }
      if (ok) return d;
    }
    return seq.length;
  }

  /* A valid core: length 2..max, at least two distinct icons,
   * and itself the shortest complete repeating unit. */
  function isValidCore(core, maxLen) {
    if (!Array.isArray(core) || core.length < MIN_CORE ||
        core.length > (maxLen || MAX_CORE)) return false;
    if (!core.every(knownIcon)) return false;
    var distinct = {};
    core.forEach(function (s) { distinct[s] = true; });
    if (Object.keys(distinct).length < 2) return false;
    return exactPeriod(core) === core.length;
  }

  function isRotation(core, existing) {
    if (!core || !existing || core.length !== existing.length) return false;
    for (var offset = 0; offset < core.length; offset++) {
      var ok = true;
      for (var i = 0; i < core.length; i++) {
        if (core[i] !== existing[(offset + i) % core.length]) ok = false;
      }
      if (ok) return true;
    }
    return false;
  }

  /* The current run: the longest suffix of `icons` that is a
   * prefix of repetitions of `core`, read from the core's start.
   * runLength(icons, core) counts icons; complete repetitions
   * in the run are floor(runLength / core.length). */
  function runLength(icons, core) {
    if (!core || !core.length || !icons.length) return 0;
    for (var k = Math.min(icons.length, MAX_ICONS); k > 0; k--) {
      var ok = true;
      for (var i = 0; i < k; i++) {
        if (icons[icons.length - k + i] !== core[i % core.length]) {
          ok = false; break;
        }
      }
      if (ok) return k;
    }
    return 0;
  }

  /* Backwards detection: the shortest plausible repeating unit
   * the child is building, read off the END of what they placed.
   * A unit of length p is supported when the longest suffix that
   * is a prefix of its own repetitions (phase-aligned: the
   * suffix's first p icons are the unit) reaches at least p + 1
   * icons — one complete unit plus the start of its repetition;
   * a single unit alone is not yet repetition evidence. A
   * rotation of the current proposal wins over a shorter novel
   * unit; otherwise the shortest supported unit wins. */
  function detectUnit(icons, existingCore) {
    var supported = [];
    for (var p = MIN_CORE; p <= MAX_CORE; p++) {
      if (icons.length < p + 1) continue;
      /* Longest p-periodic suffix: start from the final unit
       * (length p, vacuously periodic) and extend left while
       * the icon entering the suffix matches the icon one unit
       * ahead of it — exactly the condition suffix[i] ===
       * suffix[i - p] for every i >= p inside the suffix. */
      var start = icons.length - p;
      while (start > 0 && icons[start - 1 + p] === icons[start - 1]) {
        start--;
      }
      var length = icons.length - start;
      if (length < p + 1) continue;
      var core = icons.slice(start, start + p);
      if (!isValidCore(core)) continue;
      /* The suffix must genuinely repeat: verify every icon
       * against the unit read from the suffix's start. */
      var exact = true;
      for (var i = p; i < length; i++) {
        if (icons[start + i] !== core[i % p]) { exact = false; break; }
      }
      if (!exact) continue;
      supported.push({ core: core, p: p, startIndex: start,
        suffixLength: length });
    }
    if (!supported.length) return null;
    if (existingCore) {
      for (var j = 0; j < supported.length; j++) {
        if (isRotation(supported[j].core, existingCore)) return supported[j];
      }
    }
    return supported[0];
  }

  function createState() {
    return {
      version: VERSION,
      icons: [],
      proposal: null,       // { core, source: 'generated'|'adapted' }
      path: 'proposal',     // 'proposal' | 'own'
      exploring: false,     // deviated twice, no unit supported yet
      deviationRun: 0,      // consecutive unrepaired deviations
      discoveredKeys: [],   // unit keys already celebrated this cycle
      level: 0,
      proposalCount: 0,
      lastProposalKey: null,
      completedCycles: 0,
      lastPickVisit: null,  // visit key that already used its one pick
      redoIcon: null,
      redoEntry: null,      // { before, after, icon } of the undone placement
      history: []           // [{ before, after, icon }] undo snapshots
    };
  }

  function snapshot(state) {
    return {
      icons: state.icons.slice(),
      proposal: state.proposal
        ? { core: state.proposal.core.slice(), source: state.proposal.source }
        : null,
      path: state.path,
      exploring: state.exploring,
      deviationRun: state.deviationRun,
      discoveredKeys: state.discoveredKeys.slice(),
      level: state.level,
      proposalCount: state.proposalCount,
      lastProposalKey: state.lastProposalKey,
      completedCycles: state.completedCycles
    };
  }

  function restore(state, snap) {
    state.icons = snap.icons.slice();
    state.proposal = snap.proposal
      ? { core: snap.proposal.core.slice(), source: snap.proposal.source }
      : null;
    state.path = snap.path;
    state.exploring = snap.exploring;
    state.deviationRun = snap.deviationRun;
    state.discoveredKeys = snap.discoveredKeys.slice();
    state.level = snap.level;
    state.proposalCount = snap.proposalCount;
    state.lastProposalKey = snap.lastProposalKey;
    state.completedCycles = snap.completedCycles;
  }

  function validSnapshot(raw) {
    if (!raw || !Array.isArray(raw.icons) ||
        !raw.icons.every(knownIcon) || raw.icons.length > MAX_ICONS) {
      return null;
    }
    var snap = {
      icons: raw.icons.slice(),
      proposal: null,
      path: raw.path === 'own' ? 'own' : 'proposal',
      exploring: !!raw.exploring,
      deviationRun: isWhole(raw.deviationRun)
        ? Math.max(0, Math.min(2, raw.deviationRun)) : 0,
      discoveredKeys: Array.isArray(raw.discoveredKeys)
        ? raw.discoveredKeys.filter(function (k) {
            return typeof k === 'string';
          }).slice(-8) : [],
      level: isWhole(raw.level) ? Math.max(0, Math.min(3, raw.level)) : 0,
      proposalCount: isWhole(raw.proposalCount) ? raw.proposalCount : 0,
      lastProposalKey: typeof raw.lastProposalKey === 'string'
        ? raw.lastProposalKey : null,
      completedCycles: isWhole(raw.completedCycles) ? raw.completedCycles : 0
    };
    if (raw.proposal && isValidCore(raw.proposal.core, MAX_CORE)) {
      snap.proposal = { core: raw.proposal.core.slice(),
        source: raw.proposal.source === 'adapted' ? 'adapted' : 'generated' };
    }
    if (snap.exploring) snap.proposal = null;
    return snap;
  }

  /* Sanitize persisted state. Anything that is not a current
   * icon-pattern state — including every pre-rework shape —
   * becomes a fresh cycle: the old stamp-built pattern cannot
   * convert, and is discarded here, once. (The victory ledger
   * is a separate state and is never touched by this.) */
  function normalizeState(raw) {
    var state = createState();
    if (!raw || raw.version !== VERSION) return state;
    var snap = validSnapshot(raw);
    if (!snap) return state;
    restore(state, snap);
    state.lastPickVisit = typeof raw.lastPickVisit === 'string'
      ? raw.lastPickVisit : null;
    state.redoIcon = knownIcon(raw.redoIcon) ? raw.redoIcon : null;
    function validEntry(entry) {
      if (!entry || !knownIcon(entry.icon)) return null;
      var before = validSnapshot(entry.before);
      var after = validSnapshot(entry.after);
      if (!before || !after) return null;
      return { before: before, after: after, icon: entry.icon };
    }
    if (Array.isArray(raw.history)) {
      raw.history.forEach(function (entry) {
        var valid = validEntry(entry);
        if (valid) state.history.push(valid);
      });
      state.history = state.history.slice(-MAX_HISTORY);
    }
    /* A held redo survives only with its exact entry, and only
     * while the entry's icon is the named redo icon. */
    var redoEntry = validEntry(raw.redoEntry);
    if (redoEntry && redoEntry.icon === state.redoIcon) {
      state.redoEntry = redoEntry;
    } else {
      state.redoIcon = null;
    }
    return state;
  }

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
      completedCycles: state.completedCycles
    };
  }

  /* The DISPLAY-ONLY proceeding: the ghost icons that proceed
   * from the placed sequence — what the pattern screen renders
   * after the placed icons (and after the held redo ghost,
   * which counts as placed for this read) so the child can see
   * whether the last pick fits or violates the pattern BEFORE
   * deciding to undo (Matt, 2026-12-25, corrected model):
   *
   *   - The GIVEN pattern is a unit shown twice (unit + one
   *     repeat); picks solidify its slots one by one. The
   *     proceeding is the given pattern's REMAINING slots,
   *     continuing slot-by-slot from the pick's own slot —
   *     never a fresh copy of the unit restarted after their
   *     icon. (Proposal whale,dolphin ×2, a star picked in
   *     slot 1: the proceeding is dolphin, whale, dolphin.)
   *     Once both occurrences stand placed, one full unit
   *     proceeds by position toward the third repetition.
   *   - Their OWN adopted unit proceeds the same way — one
   *     full unit from the slot after the last placed icon's
   *     slot.
   *   - With no current unit, NOTHING proceeds: the given
   *     pattern was dropped when a deviation stood at a
   *     visit's end (settleVisit), a lone element proposes
   *     nothing, one repeated element (AAAA…) is never a
   *     pattern, and a self-built pattern is proposed only
   *     once detection (detectUnit's bar, unchanged) adopts
   *     it. Exploring placements render as placed icons only.
   *
   * The phase anchors on the run the last icon's slot belongs
   * to: the next slot is one past the run the sequence had
   * before its last icon, whether that icon continued the run
   * or contradicted it — a deviation OCCUPIES its slot; it
   * does not restart the pattern at the unit's beginning.
   * Returns { icons, phase }: phase is the proceeding's first
   * slot index within the unit, so the render can group the
   * ghosts into unit-aligned chunks. This function never
   * feeds detection or credit and never mutates state. */
  function proceedingDetail(state) {
    var seq = state.icons.slice();
    if (state.redoIcon) seq.push(state.redoIcon);
    if (!seq.length) return { icons: [], phase: 0 };
    var core = state.proposal ? state.proposal.core : null;
    if (!core) return { icons: [], phase: 0 };
    var len = core.length;
    var phase = runLength(seq.slice(0, seq.length - 1), core) + 1;
    var count;
    if (state.path === 'own') {
      count = len;
    } else {
      var slots = 2 * len;
      count = seq.length < slots ? slots - seq.length : len;
    }
    var ghosts = [];
    for (var i = 0; i < count; i++) {
      ghosts.push(core[(phase + i) % len]);
    }
    return { icons: ghosts, phase: phase };
  }
  function proceeding(state) {
    return proceedingDetail(state).icons;
  }

  /* A pattern visit ends (the child pressed on): if a
   * deviation is still standing — placed, seen against the
   * slot-continuous proceeding, and NOT undone — the pattern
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

  function discoveryThreshold(state) {
    return state.path === 'own' ? 2 : 1;
  }

  /* Evaluate discovery / completion after the placed sequence
   * changed. Mutates state on completion (collect + reset +
   * fresh proposal) and returns the milestone, if any. */
  function evaluate(state, rand, result) {
    var view = analyze(state);
    if (!view.proposal) return;
    var key = view.proposal.core.join(',') + '@' + view.path;
    if (view.reps >= discoveryThreshold(state) &&
        state.discoveredKeys.indexOf(key) === -1) {
      state.discoveredKeys.push(key);
      result.discovery = { core: view.proposal.core.slice(),
        p: view.proposal.core.length, reps: view.reps,
        path: view.path, sequence: state.icons.slice() };
    }
    if (view.reps >= 3) {
      result.completion = { core: view.proposal.core.slice(),
        p: view.proposal.core.length, reps: view.reps, path: view.path,
        sequence: state.icons.slice() };
      state.icons = [];
      state.proposal = null;
      state.path = 'proposal';
      state.exploring = false;
      state.deviationRun = 0;
      state.discoveredKeys = [];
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

  /* Place one icon. Returns { placed, discovery, completion,
   * adapted, deviated } — milestones are presentation facts;
   * nothing here counts a victory, ever. Placing clears any
   * held redo (visibly, at the caller's render). */
  /* Place one icon. visitKey enforces the one-pick-per-visit
   * rule at the model level: a second placement under the same
   * visit key is refused. lastPickVisit deliberately lives
   * OUTSIDE the undo snapshots, so undoing the pick does not
   * refund it — the visit's single pick stays spent. */
  function place(state, icon, rand, visitKey) {
    var result = { placed: false, discovery: null, completion: null,
      adapted: false, deviated: false };
    if (!knownIcon(icon) || state.icons.length >= MAX_ICONS) return result;
    if (visitKey && state.lastPickVisit === visitKey) return result;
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
   * adoption and discovery keys included — removing a deviating
   * icon removes exactly its evidence). The removed icon becomes
   * the single held redo, rendered by the surfaces as a ghost
   * in the slot it left. Undo stays armed while a redo is
   * pending: a second Undo discards the held ghost (it is gone
   * for good) and ghosts the newly removed icon, so the child
   * can peel the pattern back one icon at a time. Never touches
   * any counter: this model has none. */
  function undo(state) {
    var entry = state.history.pop();
    if (!entry) return null;
    restore(state, entry.before);
    state.redoEntry = entry;
    state.redoIcon = entry.icon;
    return entry.icon;
  }

  /* Redo (tapping the ghost): restore the exact state the held
   * placement produced, and re-arm Undo with it. The ghost a
   * second Undo discarded is not restored by this — only the
   * currently held icon can come back. */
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
    proceeding: proceeding,
    proceedingDetail: proceedingDetail,
    settleVisit: settleVisit,
    place: place,
    undo: undo,
    redo: redo,
    clearRedo: clearRedo
  };
});
