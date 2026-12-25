/* Pattern State — the Pattern Play state shape and its
 * serialization (pattern-play.js): createState, the undo
 * snapshots, and normalizeState, the one sanitizer every
 * persisted pattern passes through (anything that is not
 * a current icon-pattern state — including every
 * pre-rework shape — becomes a fresh cycle there, once).
 * No DOM, no audio, no game logic: the state machine
 * itself lives in pattern-play.js.
 *
 * Works in browsers and in Node (for tests):
 *   <script src="pattern-state.js"> -> window.PatternState
 *   const S = require('./pattern-state.js');
 */
(function (root, factory) {
  var units = root.PatternUnits ||
    (typeof require === 'function' ? require('./pattern-units.js') : null);
  var api = factory(units);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.PatternState = api;
})(typeof self !== 'undefined' ? self : this, function (Units) {
  'use strict';

  var VERSION = 2;
  var MAX_HISTORY = 64;
  var MAX_ICONS = Units.MAX_ICONS;
  var MAX_CORE = Units.MAX_CORE;
  var isWhole = Units.isWhole;
  var knownIcon = Units.knownIcon;
  var isValidCore = Units.isValidCore;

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
      history: [],          // [{ before, after, icon }] undo snapshots
      /* The stash (Matt, 2026-12-25, decision B): the symbol
       * chosen at the pattern step for the exercise the child
       * is ABOUT to do. Pending — not counted, not landed —
       * until that exercise completes; then it lands and
       * flies as the win's +1 face. stashHeld is a cancelled
       * stash, restorable by the Redo arrow; it dies with
       * its exercise if never restored. */
      stash: null,
      stashHeld: null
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
    state.stash = knownIcon(raw.stash) ? raw.stash : null;
    state.stashHeld = knownIcon(raw.stashHeld) ? raw.stashHeld : null;
    if (state.stash && state.stashHeld) state.stashHeld = null;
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

  return {
    VERSION: VERSION,
    MAX_HISTORY: MAX_HISTORY,
    createState: createState,
    snapshot: snapshot,
    restore: restore,
    validSnapshot: validSnapshot,
    normalizeState: normalizeState
  };
});
