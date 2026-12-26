/* Pattern Victories — pure pattern + victory-ledger logic.
 *
 * No DOM, no audio, no rendering. This is the one shared model both
 * quests use (via power-of-ten.js) for:
 *   - the victory ledger: stable earned-event ids, each arithmetic
 *     win or pattern bonus exactly once, status active|collected;
 *   - spontaneous pattern discovery: exact repeating cores of
 *     length 2..6 in the child's eligible, uncollected wins — two
 *     complete units recognize, a complete third unit earns one
 *     bonus;
 *   - generated invitations: cores of length 2..4 shown as two
 *     example units plus one empty unit; earning one exact real
 *     continuation unit earns the same one bonus. Example stamps
 *     are UI data and never enter this ledger;
 *   - child-directed adaptive guidance: one retained deviation
 *     keeps the invitation and can be repaired by collecting the
 *     deviating stamp, which removes exactly its evidence; two
 *     consecutive unrepaired deviations adopt a supported unit
 *     (length 2..6) from the retained sequence, or enter explicit
 *     exploration until such a unit emerges. Guidance, candidate
 *     recognition and reward issuance stay logically distinct,
 *     and adaptation alone never earns a reward;
 *   - bounded active history (max 18, newest-12 sweep) and
 *     child-directed repair (erase = transfer an active stamp
 *     to collected). Guidance has no stale-age expiry.
 *
 * Invariants at every committed state:
 *   total = arithmetic wins + pattern bonuses
 *   total = collectedValue + activeEarnedCount
 *   eligible sequence = ordered ids of eligible active wins only
 * Forced / non-chosen wins are recorded collected directly and
 * never enter the eligible sequence. A bonus is created already
 * collected, in the same transaction that collects its attempt, so
 * no state ever double-counts it.
 *
 * Works in browsers and in Node (for tests):
 *   <script src="pattern-victories.js"> -> window.PatternVictories
 *   const PV = require('./pattern-victories.js');
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.PatternVictories = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MAX_ACTIVE = 18;
  var SWEEP_KEEP = 12;
  var MIN_CORE = 2;
  var MAX_DISCOVERED_CORE = 6;
  var MAX_GENERATED_CORE = 4;
  var MAX_ADAPTED_CORE = 6;
  var BONUS_STAMP = 'pattern';

  /* Generated structures by progression level, as symbol-index
   * templates. AB first, then AAB/ABB, then AABB/AAAB/ABBB, then
   * (only with a third reliable symbol) ABC/ABBC. Every fourth
   * invitation revisits plain AB. */
  var STRUCTURES = [
    [[0, 1]],
    [[0, 0, 1], [0, 1, 1]],
    [[0, 0, 1, 1], [0, 0, 0, 1], [0, 1, 1, 1]],
    [[0, 0, 1, 1], [0, 0, 0, 1], [0, 1, 1, 1], [0, 0, 1], [0, 1, 1]]
  ];
  var STRUCTURES_THREE = [[0, 1, 2], [0, 1, 1, 2], [0, 0, 1, 1]];

  function isWhole(n) { return typeof n === 'number' && Number.isFinite(n) && Math.floor(n) === n; }

  function createState() {
    return {
      version: 1,
      nextSeq: 1,
      events: [],
      candidate: null,        // recognition only: { core, startId }
      invitation: null,       // guidance: { core, offeredSeq, source, supportIds, deviationIds }
      exploration: false,     // explicit child-directed exploration
      explorationResponsive: false, // entered by two deviations
      eligibleCount: 0,
      generatedLevel: 0,
      invitationCount: 0,
      lastInvitationKey: null,
      paidPatterns: [],       // joined id keys, bounded
      celebratedDiscoveries: [], // first-two-unit id keys already celebrated, bounded
      pendingChoice: null     // { stamp, mode, a, b, operation }
    };
  }

  function nextId(state) {
    var seq = state.nextSeq++;
    return { id: 'v' + seq, seq: seq };
  }

  /* Legacy saved stamp arrays migrate conservatively: every saved
   * stamp becomes one collected arithmetic win. No retroactive
   * pattern bonus, no double count. */
  function migrateLegacy(stamps) {
    var state = createState();
    (Array.isArray(stamps) ? stamps : []).forEach(function (stamp) {
      if (typeof stamp !== 'string' || !stamp) return;
      var ident = nextId(state);
      state.events.push({ id: ident.id, seq: ident.seq, stamp: stamp,
        kind: 'arithmetic', status: 'collected', eligible: false,
        collectedSeq: ident.seq });
    });
    return state;
  }

  function validCore(core, maxLen) {
    if (!Array.isArray(core) || core.length < MIN_CORE || core.length > maxLen) return false;
    if (!core.every(function (s) { return typeof s === 'string' && s; })) return false;
    return isValidCore(core);
  }

  /* Sanitize a persisted state; anything unrecognizable falls back
   * to migrating the legacy collection stamps. */
  function normalizeState(raw, legacyStamps) {
    if (!raw || !Array.isArray(raw.events)) return migrateLegacy(legacyStamps);
    var state = createState();
    var seen = {};
    var maxSeq = 0;
    raw.events.forEach(function (ev) {
      if (!ev || typeof ev.id !== 'string' || !ev.id || seen[ev.id]) return;
      if (typeof ev.stamp !== 'string' || !ev.stamp) return;
      if (ev.status !== 'active' && ev.status !== 'collected') return;
      seen[ev.id] = true;
      var seq = isWhole(ev.seq) && ev.seq > 0 ? ev.seq : maxSeq + 1;
      maxSeq = Math.max(maxSeq, seq);
      /* Impossible stored states are repaired conservatively: a
       * bonus is always collected, and an ineligible arithmetic
       * win never sits in the eligible sequence. */
      var kind = ev.kind === 'bonus' ? 'bonus' : 'arithmetic';
      var eligible = ev.status === 'active' && kind !== 'bonus' && !!ev.eligible;
      state.events.push({
        id: ev.id, seq: seq, stamp: ev.stamp, kind: kind,
        status: eligible ? 'active' : 'collected',
        eligible: eligible,
        collectedSeq: eligible ? null
          : (isWhole(ev.collectedSeq) ? ev.collectedSeq : seq)
      });
    });
    state.events.sort(function (x, y) { return x.seq - y.seq; });
    state.events.forEach(function (e) {
      if (isWhole(e.collectedSeq)) maxSeq = Math.max(maxSeq, e.collectedSeq);
    });
    state.nextSeq = Math.max(isWhole(raw.nextSeq) ? raw.nextSeq : 1, maxSeq + 1);
    /* Rollback / missing-script wins: an older build appends to
     * the legacy collection array without touching the ledger.
     * Any collection stamps beyond the ledger's collected count
     * are those wins; adopt them as collected so none vanish. */
    if (Array.isArray(legacyStamps)) {
      var collectedCount = state.events.filter(function (e) {
        return e.status === 'collected';
      }).length;
      legacyStamps.slice(collectedCount).forEach(function (stamp) {
        if (typeof stamp !== 'string' || !stamp) return;
        var ident = nextId(state);
        state.events.push({ id: ident.id, seq: ident.seq, stamp: stamp,
          kind: 'arithmetic', status: 'collected', eligible: false,
          collectedSeq: ident.seq });
      });
    }
    var activeIds = {};
    activeEvents(state).forEach(function (e) { activeIds[e.id] = true; });
    function retainedIds(rawIds, limit) {
      var out = [];
      (Array.isArray(rawIds) ? rawIds : []).forEach(function (id) {
        if (typeof id === 'string' && activeIds[id] && out.indexOf(id) === -1) {
          out.push(id);
        }
      });
      return out.slice(-limit);
    }
    if (raw.candidate && validCore(raw.candidate.core, MAX_DISCOVERED_CORE) &&
        typeof raw.candidate.startId === 'string') {
      state.candidate = { core: raw.candidate.core.slice(),
        startId: raw.candidate.startId,
        deviationIds: retainedIds(raw.candidate.deviationIds, 1) };
    }
    if (raw.invitation && validCore(raw.invitation.core, MAX_ADAPTED_CORE)) {
      state.invitation = {
        core: raw.invitation.core.slice(),
        offeredSeq: isWhole(raw.invitation.offeredSeq) ? raw.invitation.offeredSeq : 0,
        source: raw.invitation.source === 'adapted' ? 'adapted' : 'generated',
        supportIds: retainedIds(raw.invitation.supportIds, 12),
        /* Historical departure counts are deliberately discarded:
         * only retained deviating events are evidence, and a
         * committed guided state carries at most one. */
        deviationIds: retainedIds(raw.invitation.deviationIds, 1)
      };
    }
    state.eligibleCount = isWhole(raw.eligibleCount) ? raw.eligibleCount
      : state.events.filter(function (e) { return e.eligible; }).length;
    state.exploration = !!raw.exploration && !state.invitation;
    state.explorationResponsive = !!raw.explorationResponsive && state.exploration;
    /* Legacy retirement/staleness cooldown, or invalid stored
     * guidance with retained stamps, becomes explicit exploration.
     * It never expires into a generated invitation; a supported
     * unit must emerge from the child's sequence. */
    var invalidGuidance =
      (raw.invitation && !state.invitation) ||
      (raw.candidate && (!state.candidate || !candidateInfo(state)));
    if (!state.invitation && !state.exploration &&
        activeEvents(state).length &&
        ((isWhole(raw.cooldownUntilEligible) &&
          raw.cooldownUntilEligible > state.eligibleCount) ||
         invalidGuidance)) {
      state.exploration = true;
    }
    /* The active bound holds even for stored/corrupt state, but
     * guidance support/deviation/progress and candidate matched
     * stamps yield only when no unprotected stamp can bank. */
    if (activeEvents(state).length > MAX_ACTIVE) {
      var boundResult = { bankedIds: [] };
      enforceBound(state, boundResult);
    }
    state.generatedLevel = isWhole(raw.generatedLevel)
      ? Math.max(0, Math.min(3, raw.generatedLevel)) : 0;
    state.invitationCount = isWhole(raw.invitationCount) ? raw.invitationCount : 0;
    state.lastInvitationKey = typeof raw.lastInvitationKey === 'string' ? raw.lastInvitationKey : null;
    state.paidPatterns = Array.isArray(raw.paidPatterns)
      ? raw.paidPatterns.filter(function (k) { return typeof k === 'string'; }).slice(-24) : [];
    state.celebratedDiscoveries = Array.isArray(raw.celebratedDiscoveries)
      ? raw.celebratedDiscoveries.filter(function (k) { return typeof k === 'string'; }).slice(-64) : [];
    if (raw.pendingChoice && typeof raw.pendingChoice.stamp === 'string' &&
        isWhole(raw.pendingChoice.a) && isWhole(raw.pendingChoice.b)) {
      state.pendingChoice = {
        stamp: raw.pendingChoice.stamp,
        mode: raw.pendingChoice.mode === 'super' ? 'super' : 'normal',
        a: raw.pendingChoice.a, b: raw.pendingChoice.b,
        operation: typeof raw.pendingChoice.operation === 'string' ? raw.pendingChoice.operation : null,
        /* Opportunity context captured when the child chose:
         * the invitation continuation that was genuinely on
         * offer then. Never inferred retrospectively. */
        expectedNext: typeof raw.pendingChoice.expectedNext === 'string'
          ? raw.pendingChoice.expectedNext : null,
        invitationKey: typeof raw.pendingChoice.invitationKey === 'string'
          ? raw.pendingChoice.invitationKey : null,
        guidanceKind: raw.pendingChoice.guidanceKind === 'candidate' ||
            raw.pendingChoice.guidanceKind === 'invitation'
          ? raw.pendingChoice.guidanceKind : null,
        guidanceKey: typeof raw.pendingChoice.guidanceKey === 'string'
          ? raw.pendingChoice.guidanceKey : null,
        expectedAvailable: typeof raw.pendingChoice.expectedAvailable === 'boolean'
          ? raw.pendingChoice.expectedAvailable : null,
        mismatch: !!raw.pendingChoice.mismatch
      };
    }
    return state;
  }

  function activeEvents(state) {
    return state.events.filter(function (e) { return e.status === 'active'; });
  }
  /* Collected events in the order they entered the collection
   * (not earning order): a stamp swept/erased/completed late is
   * the newest collected victory, so loose-ones rendering and
   * fusion constituents show its actual glyph instead of
   * resurrecting a stamp already inside a denomination tile. */
  function collectedEvents(state) {
    return state.events
      .filter(function (e) { return e.status === 'collected'; })
      .sort(function (x, y) {
        return ((x.collectedSeq || x.seq) - (y.collectedSeq || y.seq)) ||
          (x.seq - y.seq);
      });
  }

  /* Abstract quantity denominations of a collected value, largest
   * first — the same 1/5/10/50/100 hierarchy as grouping.js
   * (Grouping.decompose; kept in agreement by test). */
  function decompose(value) {
    var out = [];
    var rest = Math.max(0, Math.floor(value) || 0);
    [100, 50, 10, 5, 1].forEach(function (size) {
      var count = Math.floor(rest / size);
      if (count > 0) out.push({ size: size, count: count });
      rest -= count * size;
    });
    return out;
  }

  function totals(state) {
    var collected = 0, active = 0, arithmetic = 0, bonuses = 0;
    state.events.forEach(function (e) {
      if (e.status === 'collected') collected++; else active++;
      if (e.kind === 'bonus') bonuses++; else arithmetic++;
    });
    return {
      total: state.events.length,
      collected: collected,
      active: active,
      arithmetic: arithmetic,
      bonuses: bonuses,
      denominations: decompose(collected)
    };
  }

  /* ---- core mathematics ---- */

  /* Smallest PARTIAL period of a sequence: the shortest word of
   * which seq is a prefix of repetitions. primitivePeriod([A,B,A])
   * is 2, because ABA is a prefix of ABABAB... That is the right
   * notion for a sequence still being built, but it is NOT the
   * notion of a repeating unit: ABA is a legitimate three-symbol
   * core, not a repetition of AB. Core validity uses the exact
   * complete-unit test below; this function is kept, explicitly
   * named by its semantics, for any caller that wants the prefix
   * notion. */
  function primitivePeriod(seq) {
    for (var p = 1; p <= seq.length; p++) {
      var ok = true;
      for (var i = p; i < seq.length; i++) {
        if (seq[i] !== seq[i % p]) { ok = false; break; }
      }
      if (ok) return p;
    }
    return seq.length;
  }

  /* Smallest COMPLETE repeating unit: a proper divisor d of the
   * length such that the word is an integer number of repetitions
   * of its first d symbols. exactPeriod([A,B,A]) is 3 (ABA is not
   * repetitions of anything smaller); exactPeriod([A,B,A,B]) is 2;
   * exactPeriod([A,B,C,A,B]) is 5. */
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

  /* A valid core: length >= 2, at least two distinct symbols, and
   * itself the shortest complete repeating unit (ABAB is core AB,
   * never a four-element core; ABA and ABCAB are valid cores of
   * length 3 and 5; AAAAAA is never rewarded). This one definition
   * drives recognition, completion, generation and persisted-state
   * validation. */
  function isValidCore(core) {
    if (!Array.isArray(core) || core.length < MIN_CORE) return false;
    var distinct = {};
    core.forEach(function (s) { distinct[s] = true; });
    if (Object.keys(distinct).length < 2) return false;
    return exactPeriod(core) === core.length;
  }

  /* Meaningful internal subgroups: maximal runs of identical
   * adjacent stamps of length >= 2 (AABB -> AA|BB, AAABBB ->
   * AAA|BBB, AAB -> AA). Singletons are not subgroups. */
  function subgroups(core) {
    var out = [];
    var i = 0;
    while (i < core.length) {
      var j = i + 1;
      while (j < core.length && core[j] === core[i]) j++;
      if (j - i >= 2) out.push({ start: i, length: j - i });
      i = j;
    }
    return out;
  }

  function stampsOf(events) { return events.map(function (e) { return e.stamp; }); }

  /* Candidate info for one (start, p) over the active stamps, or
   * null. Two complete exact units are required; matched counts
   * the exact prefix of the third unit before any mismatch; span
   * counts every active token from the start (mismatches included).
   * Guidance does not expire by span/age: repair remains possible
   * until completion, two unrepaired deviations adapt it, or the
   * child collects the supporting stamps. */
  function candidateAt(active, start, p) {
    var stamps = stampsOf(active);
    if (start + 2 * p > stamps.length) return null;
    var core = stamps.slice(start, start + p);
    if (!isValidCore(core)) return null;
    for (var i = 0; i < 2 * p; i++) {
      if (stamps[start + i] !== core[i % p]) return null;
    }
    var matched = 2 * p;
    while (matched < 3 * p && start + matched < stamps.length &&
           stamps[start + matched] === core[matched % p]) matched++;
    var span = stamps.length - start;
    var ids = active.slice(start, start + 2 * p)
      .map(function (e) { return e.id; });
    return {
      core: core, startIndex: start, startId: active[start].id, p: p,
      matched: matched, span: span, ids: ids, key: ids.join(','),
      valid: true
    };
  }

  function allCandidates(active) {
    var out = [];
    for (var start = 0; start < active.length; start++) {
      for (var p = MIN_CORE; p <= MAX_DISCOVERED_CORE; p++) {
        var cand = candidateAt(active, start, p);
        if (cand && cand.valid) out.push(cand);
      }
    }
    return out;
  }

  /* Deterministic candidate choice: most contiguous matched
   * evidence, then an exact (mismatch-free) candidate, then
   * shorter primitive core, then latest start. A visible exact
   * candidate stays stable unless an alternative matches strictly
   * more evidence. Stability never lets an old mismatch candidate
   * hide a newly exact candidate with equal evidence: recognition
   * follows the child's latest retained sequence. */
  function chooseCandidate(state, active) {
    var candidates = allCandidates(active);
    if (!candidates.length) return null;
    var existing = null;
    if (state.candidate) {
      candidates.forEach(function (cand) {
        if (cand.startId === state.candidate.startId &&
            cand.core.join('') === state.candidate.core.join('')) existing = cand;
      });
    }
    var best = candidates.slice().sort(function (x, y) {
      var xExact = x.span === x.matched ? 0 : 1;
      var yExact = y.span === y.matched ? 0 : 1;
      return y.matched - x.matched || xExact - yExact ||
        x.p - y.p || y.startIndex - x.startIndex;
    })[0];
    if (existing && best.matched < existing.matched) return existing;
    if (existing && best.matched === existing.matched &&
        existing.span === existing.matched) return existing;
    return best;
  }

  /* Public candidate view for rendering, or null. expectedNext is
   * the stamp that would continue the pattern, present only while
   * no mismatch token is in the way; it is never rendered as an
   * answer, only used to suppress an unavailable continuation. */
  function candidateInfo(state) {
    var active = activeEvents(state);
    if (!state.candidate) return null;
    var start = -1;
    active.forEach(function (e, i) { if (e.id === state.candidate.startId) start = i; });
    if (start < 0) return null;
    var info = candidateAt(active, start, state.candidate.core.length);
    if (!info || info.core.join('') !== state.candidate.core.join('')) return null;
    info.expectedNext = info.matched < 3 * info.p
      ? info.core[info.matched % info.p] : null;
    info.emptySlots = Math.max(0, 3 * info.p - info.span);
    info.deviationIds = (state.candidate.deviationIds || []).slice();
    info.deviations = info.deviationIds.length;
    info.guidanceKey = info.core.join(',') + '@' + info.startId;
    return info;
  }

  /* Invitation progress: the longest suffix of the active sequence
   * (earned after the invitation was offered) matching a prefix of
   * the core. Returns the progress event ids. */
  function invitationProgress(state) {
    if (!state.invitation) return [];
    var core = state.invitation.core;
    var active = activeEvents(state);
    for (var len = Math.min(core.length - 1, active.length); len > 0; len--) {
      var suffix = active.slice(active.length - len);
      var ok = suffix.every(function (e, i) {
        return e.stamp === core[i] && e.seq > state.invitation.offeredSeq;
      });
      if (ok) return suffix.map(function (e) { return e.id; });
    }
    return [];
  }

  function invitationInfo(state) {
    if (!state.invitation) return null;
    var progressIds = invitationProgress(state);
    var key = state.invitation.core.join(',') + '@' +
      state.invitation.offeredSeq;
    return {
      core: state.invitation.core.slice(),
      progressIds: progressIds,
      source: state.invitation.source || 'generated',
      supportIds: (state.invitation.supportIds || []).slice(),
      deviationIds: (state.invitation.deviationIds || []).slice(),
      deviations: (state.invitation.deviationIds || []).length,
      key: key,
      guidanceKey: key,
      expectedNext: state.invitation.core[progressIds.length] || null
    };
  }

  /* ---- adaptive guidance ---- */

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

  /* A plausible repeating unit is supported by a suffix of the
   * retained active sequence. After two unrepaired deviations
   * (responsive adaptation/exploration), one complete unit plus
   * at least one stamp of the next repetition is enough to guide.
   * Spontaneous emergence preserves the existing discovery
   * threshold: two complete earned units before adapted guidance,
   * then one fresh unit for the bonus. The core is phase-aligned
   * to the next predicted stamp (the suffix's last p stamps), so
   * rotations are recognized. An exact one-unit sequence is not
   * yet repetition evidence and never fabricates guidance. Prefer
   * a supported rotation of the existing guidance cycle;
   * otherwise favor the shortest meaningful supported period. */
  function plausibleUnit(state, existingCore, responsive) {
    var active = activeEvents(state);
    var stamps = stampsOf(active);
    var supported = [];
    for (var p = MIN_CORE; p <= MAX_ADAPTED_CORE; p++) {
      var start = stamps.length;
      for (var i = stamps.length - 1; i >= 0; i--) {
        if (i + p < stamps.length && stamps[i] !== stamps[i + p]) break;
        start = i;
      }
      var length = stamps.length - start;
      if (length < (responsive ? p + 1 : 2 * p)) continue;
      var core = stamps.slice(stamps.length - p);
      if (!isValidCore(core)) continue;
      supported.push({
        core: core,
        p: p,
        startIndex: start,
        suffixLength: length,
        supportIds: active.slice(Math.max(start, active.length - 2 * p))
          .map(function (e) { return e.id; })
      });
    }
    if (!supported.length) return null;
    if (existingCore) {
      for (var j = 0; j < supported.length; j++) {
        if (isRotation(supported[j].core, existingCore)) return supported[j];
      }
    }
    return supported[0];
  }

  function adoptAdapted(state, unit) {
    if (!unit) return null;
    if (state.invitation &&
        state.invitation.core.join('') === unit.core.join('')) {
      /* Same core and phase: retain epoch/progress, refresh the
       * support window, and clear deviation evidence. */
      state.invitation.supportIds = unit.supportIds.slice();
      state.invitation.deviationIds = [];
      state.invitation.source = 'adapted';
    } else {
      state.invitation = {
        core: unit.core.slice(),
        offeredSeq: state.nextSeq - 1,
        source: 'adapted',
        supportIds: unit.supportIds.slice(),
        deviationIds: []
      };
    }
    state.exploration = false;
    state.explorationResponsive = false;
    if (state.candidate) state.candidate.deviationIds = [];
    state.lastInvitationKey = unit.core.join('');
    return invitationInfo(state);
  }

  /* Candidate recognition becomes adapted guidance only when it
   * emerges in exploration or with no guidance. Its first two
   * earned units are support; a matching fragment remains fresh
   * progress, so the next stamps complete the third earned unit. */
  function adoptCandidateGuidance(state, info) {
    if (!info) return null;
    var active = activeEvents(state);
    var support = active.slice(info.startIndex, info.startIndex + 2 * info.p);
    var remainder = active.slice(info.startIndex + 2 * info.p);
    var fragment = remainder.length < info.p && remainder.every(
      function (e, i) { return e.stamp === info.core[i]; });
    state.invitation = {
      core: info.core.slice(),
      offeredSeq: fragment && support.length
        ? support[support.length - 1].seq : state.nextSeq - 1,
      source: 'adapted',
      supportIds: support.map(function (e) { return e.id; }),
      deviationIds: []
    };
    state.exploration = false;
    state.explorationResponsive = false;
    if (state.candidate) state.candidate.deviationIds = [];
    state.lastInvitationKey = info.core.join('');
    return invitationInfo(state);
  }

  function enterExploration(state, responsive) {
    state.invitation = null;
    state.exploration = true;
    state.explorationResponsive = !!responsive;
    if (state.candidate) state.candidate.deviationIds = [];
  }

  function pruneGuidanceIds(state) {
    var activeIds = {};
    activeEvents(state).forEach(function (e) { activeIds[e.id] = true; });
    if (state.invitation) {
      state.invitation.supportIds = (state.invitation.supportIds || [])
        .filter(function (id) { return activeIds[id]; });
      state.invitation.deviationIds = (state.invitation.deviationIds || [])
        .filter(function (id) { return activeIds[id]; });
    }
    if (state.candidate) {
      state.candidate.deviationIds = (state.candidate.deviationIds || [])
        .filter(function (id) { return activeIds[id]; });
    }
  }

  /* ---- completions ---- */

  function discoveryCompletion(state, active, endingAtEndOnly) {
    var stamps = stampsOf(active);
    var found = [];
    for (var p = MIN_CORE; p <= MAX_DISCOVERED_CORE; p++) {
      for (var start = 0; start + 3 * p <= stamps.length; start++) {
        if (endingAtEndOnly && start + 3 * p !== stamps.length) continue;
        var core = stamps.slice(start, start + p);
        if (!isValidCore(core)) continue;
        var exact = true;
        for (var i = 0; i < 3 * p; i++) {
          if (stamps[start + i] !== core[i % p]) { exact = false; break; }
        }
        if (exact) found.push({ core: core, startIndex: start, p: p,
          ids: active.slice(start, start + 3 * p).map(function (e) { return e.id; }) });
      }
    }
    if (!found.length) return null;
    var cand = state.candidate;
    found.sort(function (x, y) {
      var xCand = cand && active[x.startIndex].id === cand.startId &&
        x.core.join('') === cand.core.join('') ? 0 : 1;
      var yCand = cand && active[y.startIndex].id === cand.startId &&
        y.core.join('') === cand.core.join('') ? 0 : 1;
      return xCand - yCand ||
        (x.startIndex + 3 * x.p) - (y.startIndex + 3 * y.p) ||
        x.p - y.p || x.startIndex - y.startIndex;
    });
    return found[0];
  }

  function invitationCompletion(state, active) {
    if (!state.invitation) return null;
    var core = state.invitation.core;
    if (active.length < core.length) return null;
    var suffix = active.slice(active.length - core.length);
    var ok = suffix.every(function (e, i) {
      return e.stamp === core[i] && e.seq > state.invitation.offeredSeq;
    });
    if (!ok) return null;
    return { core: core.slice(), p: core.length,
      ids: suffix.map(function (e) { return e.id; }) };
  }

  function collectIds(state, ids) {
    var wanted = {};
    ids.forEach(function (id) { wanted[id] = true; });
    var collected = [];
    state.events.forEach(function (e) {
      if (wanted[e.id] && e.status === 'active') {
        e.status = 'collected';
        e.eligible = false;
        e.collectedSeq = state.nextSeq++;
        collected.push(e.id);
      }
    });
    return collected;
  }

  /* The bonus event itself: one collected pattern emblem,
   * counted in the total and kept in the collection exactly
   * like an arithmetic win. */
  function bonusEvent(state) {
    var ident = nextId(state);
    var bonus = { id: ident.id, seq: ident.seq, stamp: BONUS_STAMP,
      kind: 'bonus', status: 'collected', eligible: false,
      collectedSeq: ident.seq };
    state.events.push(bonus);
    return bonus;
  }

  /* The Pattern Play completion award: the same bonus event a
   * stamp-pattern completion pays, for a completion Pattern
   * Play detected over the icon pattern. Detection, cycle
   * accounting and the once-per-completion guarantee live in
   * Pattern Play; this only mints the ledger event. It
   * deliberately leaves candidate / invitation / generation
   * state alone — those belong to the stamp-pattern game. */
  function awardPatternBonus(state) {
    return bonusEvent(state);
  }

  /* One bonus per completed attempt, collected in the same
   * transaction as the attempt. Overlapping/repeated payment for
   * the same earned ids is impossible: the ids leave the active
   * sequence here, and the paid key is remembered regardless. */
  function awardBonus(state, completion, kind, bankPrefixIds) {
    var key = completion.ids.join(',');
    if (state.paidPatterns.indexOf(key) !== -1) return null;
    state.paidPatterns.push(key);
    if (state.paidPatterns.length > 24) state.paidPatterns = state.paidPatterns.slice(-24);
    var banked = collectIds(state, bankPrefixIds || []);
    var collectedAttempt = collectIds(state, completion.ids);
    var bonus = bonusEvent(state);
    state.candidate = null;
    state.invitation = null;
    state.exploration = false;
    state.explorationResponsive = false;
    /* No post-completion cooldown: the first pick of the next
     * cycle must not feel unguided, so evaluate() immediately
     * offers fresh guidance alongside the continuation choices
     * (the completion beat still owns attention first; guidance
     * is revealed when it settles). Bonus-farm economics are
     * bounded by complexity progression and support consumption:
     * generatedLevel rises with every bonus, so generated cores
     * lengthen 2 -> 3 -> 4 (plain AB revisited only every fourth
     * generated invitation), adapted support is collected with
     * the fresh unit, and every stamp requires a correctly
     * solved problem. */
    state.generatedLevel = Math.min(3, state.generatedLevel + 1);
    return {
      kind: kind, core: completion.core.slice(), p: completion.p,
      attemptIds: collectedAttempt, bankedIds: banked, bonusId: bonus.id
    };
  }

  /* ---- generator ---- */

  function generateCore(state, alphabet, rand) {
    var r = rand || Math.random;
    var revisit = state.invitationCount > 0 && state.invitationCount % 4 === 3;
    var templates = revisit ? [[0, 1]]
      : (alphabet.length >= 3 && state.generatedLevel >= 3
          ? STRUCTURES_THREE
          : STRUCTURES[state.generatedLevel]);
    var core = null, key = null;
    for (var attempt = 0; attempt < 8; attempt++) {
      var template = templates[Math.floor(r() * templates.length) % templates.length];
      var swap = r() < 0.5;
      core = template.map(function (index) {
        if (alphabet.length >= 3 && template.indexOf(2) !== -1) {
          return alphabet[(index + (swap ? 1 : 0)) % alphabet.length];
        }
        return alphabet[swap ? 1 - index : index];
      });
      key = core.join('');
      if (key !== state.lastInvitationKey) break;
    }
    return { core: core, key: key };
  }

  /* Offer guidance at entry or after a completion. Existing
   * invitation, exploration, or candidate discovery guidance is
   * authoritative and is never replaced merely by offering.
   * Otherwise a generated invitation needs at least two genuinely
   * attainable symbols. */
  function ensureInvitation(state, options) {
    options = options || {};
    if (state.invitation) return invitationInfo(state);
    if (state.exploration) return null;
    var alphabet = (options.alphabet || []).filter(function (s, i, arr) {
      return typeof s === 'string' && s && arr.indexOf(s) === i;
    });
    if (alphabet.length < 2) return null;
    if (candidateInfo(state)) return null;
    var generated = generateCore(state, alphabet, options.rand);
    if (!isValidCore(generated.core)) return null;
    state.invitation = {
      core: generated.core,
      offeredSeq: state.nextSeq - 1,
      source: 'generated',
      supportIds: [],
      deviationIds: []
    };
    state.invitationCount++;
    state.lastInvitationKey = generated.key;
    return invitationInfo(state);
  }

  /* ---- lifecycle evaluation ---- */

  function enforceBound(state, result) {
    pruneGuidanceIds(state);
    function protectedIds() {
      var ids = {};
      if (state.invitation) {
        (state.invitation.supportIds || []).forEach(function (id) { ids[id] = true; });
        (state.invitation.deviationIds || []).forEach(function (id) { ids[id] = true; });
        invitationProgress(state).forEach(function (id) { ids[id] = true; });
      }
      var info = candidateInfo(state);
      if (info) {
        activeEvents(state).slice(info.startIndex,
          info.startIndex + info.matched)
          .forEach(function (e) { ids[e.id] = true; });
        (state.candidate.deviationIds || []).forEach(function (id) {
          ids[id] = true;
        });
      }
      return ids;
    }
    function bankOldest(protectedOnly) {
      var active = activeEvents(state);
      var protectedMap = protectedIds();
      for (var i = 0; i < active.length; i++) {
        if (!!protectedMap[active[i].id] === !!protectedOnly) {
          result.bankedIds.push.apply(result.bankedIds,
            collectIds(state, [active[i].id]));
          pruneGuidanceIds(state);
          return true;
        }
      }
      return false;
    }
    /* Automatic collection is accounting, not child direction:
     * it never sweeps guidance support, deviation evidence, fresh
     * progress, or the matched candidate recognition. The hard
     * active bound still wins in impossible stored states. */
    while (!state.candidate && activeEvents(state).length > SWEEP_KEEP &&
           bankOldest(false)) { /* sweep unprotected oldest */ }
    while (activeEvents(state).length > MAX_ACTIVE) {
      if (bankOldest(false)) continue;
      /* Hard bound in an impossible state: candidate recognition
       * yields before invitation support/deviation/progress and
       * candidate deviation evidence. */
      var info = candidateInfo(state);
      var matchedIds = info ? activeEvents(state).slice(info.startIndex,
        info.startIndex + info.matched).map(function (e) { return e.id; }) : [];
      var bankedMatched = false;
      for (var mi = 0; mi < matchedIds.length; mi++) {
        if ((state.candidate.deviationIds || []).indexOf(matchedIds[mi]) === -1) {
          result.bankedIds.push.apply(result.bankedIds,
            collectIds(state, [matchedIds[mi]]));
          pruneGuidanceIds(state);
          bankedMatched = true;
          break;
        }
      }
      if (!bankedMatched && !bankOldest(true)) break;
    }
    pruneGuidanceIds(state);
  }

  /* Pattern-discovery milestone: the first time a candidate's
   * first two complete units exist as these exact earned events,
   * that discovery is celebrated once. The key is the two units'
   * event ids, so extending the same candidate, mismatching, or
   * reviving the same two units after repair never re-emits,
   * while the same core built from new events is a new discovery.
   * Recording the key and emitting are separate: reconcile and
   * the post-completion re-evaluation consume silently (the
   * structure was already on screen / completion superseded it),
   * only a win or a non-completing repair that forms the two
   * units emits. No bonus, collection or progression change. */
  function noteDiscovery(state, options, result) {
    if (!state.candidate || !result) return;
    var info = candidateInfo(state);
    if (!info || !info.key) return;
    if (!Array.isArray(state.celebratedDiscoveries)) {
      state.celebratedDiscoveries = [];
    }
    if (state.celebratedDiscoveries.indexOf(info.key) !== -1) return;
    state.celebratedDiscoveries.push(info.key);
    if (state.celebratedDiscoveries.length > 64) {
      state.celebratedDiscoveries = state.celebratedDiscoveries.slice(-64);
    }
    if (options && options.emitDiscovery) {
      result.discovery = {
        core: info.core.slice(), p: info.p, startId: info.startId,
        ids: info.ids.slice(), key: info.key,
        matched: info.matched, span: info.span
      };
    }
  }

  function refreshCandidate(state) {
    var previous = state.candidate;
    var chosen = chooseCandidate(state, activeEvents(state));
    state.candidate = chosen
      ? { core: chosen.core.slice(), startId: chosen.startId,
          deviationIds: previous && previous.startId === chosen.startId &&
            previous.core.join('') === chosen.core.join('')
            ? (previous.deviationIds || []).slice() : [] }
      : null;
    return candidateInfo(state);
  }

  /* Re-evaluate recognition / guidance / bounds after the active
   * sequence changed without a completion. Candidate recognition
   * never replaces authoritative invitation guidance. In
   * exploration or with no guidance, an exact candidate or other
   * supported unit emerging from the child's retained sequence
   * becomes adapted guidance. Preserve mode is reload/switch:
   * validate and keep the stored guidance/exploration exactly,
   * without adapting, expiring, or generating over retained
   * support merely because state was loaded. */
  function evaluate(state, options, result) {
    options = options || {};
    pruneGuidanceIds(state);
    var candidate = options.preserveGuidance && state.candidate &&
        candidateInfo(state)
      ? candidateInfo(state) : refreshCandidate(state);
    if (!options.preserveGuidance) {
      if (state.exploration) {
        if (!activeEvents(state).length) {
          /* Intentionally collecting the whole exploration
           * sequence starts a fresh cycle; this is not restoring
           * the superseded invitation. */
          state.exploration = false;
          state.explorationResponsive = false;
        } else if (state.explorationResponsive) {
          /* Exploration entered by two unrepaired deviations:
           * a supported unit emerging by earning or collection
           * becomes adapted guidance. */
          if (candidate && candidate.span === candidate.matched) {
            adoptCandidateGuidance(state, candidate);
            if (result) result.guidanceAdapted = true;
          } else {
            var unit = plausibleUnit(state, null, true);
            if (unit) {
              adoptAdapted(state, unit);
              if (result) result.guidanceAdapted = true;
            }
          }
        }
        /* Spontaneous exploration: candidate recognition is the
         * discovery guidance itself, preserving the two-unit
         * recognition and three-unit reward thresholds. */
      } else if (!state.invitation && !candidate &&
                 options.previousGuidance === 'candidate' &&
                 activeEvents(state).length) {
        enterExploration(state);
        if (result) result.explorationStarted = true;
      }
    }
    if (!options.preserveGuidance ||
        activeEvents(state).length > MAX_ACTIVE) {
      enforceBound(state, result);
    }
    candidate = options.preserveGuidance && state.candidate &&
        candidateInfo(state)
      ? candidateInfo(state) : refreshCandidate(state);
    if (!state.invitation && !state.exploration && !candidate &&
        options.previousGuidance === 'candidate' &&
        activeEvents(state).length) {
      enterExploration(state);
      if (result) result.explorationStarted = true;
    }
    ensureInvitation(state, options);
    /* Only once final recognition/guidance has settled is the
     * discovery judged, so a transient candidate that banking
     * immediately removes never emits. */
    noteDiscovery(state, options, result);
  }

  function checkCompletion(state, options, result, endingAtEndOnly) {
    /* Completion supersedes discovery: the post-bonus
     * re-evaluation consumes any leftover candidate silently. */
    var silentOptions = Object.assign({}, options,
      { emitDiscovery: false, previousGuidance: 'none' });
    var active = activeEvents(state);
    var discovery = discoveryCompletion(state, active, endingAtEndOnly);
    if (discovery) {
      var prefixIds = active.slice(0, discovery.startIndex)
        .map(function (e) { return e.id; });
      result.completion = awardBonus(state, discovery, 'discovery', prefixIds);
      if (result.completion) {
        result.bankedIds.push.apply(result.bankedIds, result.completion.bankedIds);
        evaluate(state, silentOptions, result);
        return true;
      }
    }
    /* A hidden invitation must never pay: erase can assemble its
     * suffix while the prompt is not shown (unattainable or
     * outranked), so the UI passes allowInvitationCompletion
     * only when the invitation was actually presented. A chosen
     * win cannot complete an unattainable invitation — the final
     * required stamp would have to be genuinely on offer. */
    var invitation = options && options.allowInvitationCompletion === false
      ? null : invitationCompletion(state, activeEvents(state));
    if (invitation) {
      /* Adapted completion consumes its remaining retained
       * support with the fresh unit, exactly once. Support the
       * child already collected is not collected again; unrelated
       * prefix/deviation stamps remain active. */
      var supportIds = state.invitation
        ? (state.invitation.supportIds || []).slice() : [];
      result.completion = awardBonus(state, invitation, 'invitation', supportIds);
      if (result.completion) {
        result.bankedIds.push.apply(result.bankedIds, result.completion.bankedIds);
        evaluate(state, silentOptions, result);
        return true;
      }
    }
    return false;
  }

  /* Re-derive candidate / invitation / bounds from the stored
   * active sequence without recording a win (boot, level switch).
   * Never pays a bonus for a stored sequence. */
  function reconcile(state, options) {
    var result = { bankedIds: [] };
    var previousGuidance = state.invitation ? 'invitation'
      : state.exploration ? 'exploration'
      : state.candidate ? 'candidate' : 'none';
    /* Boot/resume never celebrates a stored structure; consume
     * its discovery key so a later win does not emit it either.
     * Guidance/exploration is preserved, not re-derived. */
    evaluate(state, Object.assign({}, options,
      { emitDiscovery: false, preserveGuidance: true,
        previousGuidance: previousGuidance }), result);
    return result;
  }

  /* Record one completed arithmetic problem. eligible means the
   * child genuinely chose this stamp outcome in advance (see
   * power-of-ten.js choice planning); forced, scheduled, peeked
   * and otherwise non-chosen outcomes pass eligible:false and are
   * collected directly without touching the active sequence.
   * The pending choice is consumed by any recorded win. */
  function recordWin(state, win, options) {
    options = options || {};
    var result = { event: null, completion: null, bankedIds: [] };
    var opportunity = state.pendingChoice;
    state.pendingChoice = null;
    var previousGuidance = state.invitation ? 'invitation'
      : state.explorationResponsive ? 'exploration'
      : state.candidate ? 'candidate'
      : state.exploration ? 'exploration' : 'none';
    var stamp = win && typeof win.stamp === 'string' && win.stamp ? win.stamp : 'star';
    var eligible = !!(win && win.eligible) && stamp !== BONUS_STAMP;
    var ident = nextId(state);
    var event = { id: ident.id, seq: ident.seq, stamp: stamp,
      kind: 'arithmetic', status: eligible ? 'active' : 'collected',
      eligible: eligible,
      collectedSeq: eligible ? null : ident.seq };
    state.events.push(event);
    result.event = event;
    if (!eligible) {
      result.bankedIds.push(event.id);
      return result;
    }
    state.eligibleCount++;
    if (!checkCompletion(state, options, result, true)) {
      /* Repair-aware deviation evidence: only a stamp chosen
       * when the guidance continuation was genuinely available
       * counts. Matching clears the current run; a different
       * chosen stamp appends its own event id. Forced,
       * unavailable-expected, peeked and otherwise ineligible
       * wins neither add nor clear evidence. Completion above
       * supersedes adaptation. */
      var guidance = state.invitation ||
        (!state.explorationResponsive ? state.candidate : null);
      var guidanceKey = state.invitation
        ? state.invitation.core.join(',') + '@' + state.invitation.offeredSeq
        : guidance ? guidance.core.join(',') + '@' + guidance.startId : null;
      var counted = !!(guidance && opportunity &&
        opportunity.expectedNext && opportunity.expectedAvailable !== false &&
        (opportunity.invitationKey === guidanceKey ||
         opportunity.guidanceKey === guidanceKey));
      if (counted) {
        if (!Array.isArray(guidance.deviationIds)) guidance.deviationIds = [];
        if (stamp === opportunity.expectedNext) {
          guidance.deviationIds = [];
        } else if (guidance.deviationIds.indexOf(event.id) === -1) {
          guidance.deviationIds.push(event.id);
        }
      }
      if (guidance && (guidance.deviationIds || []).length >= 2) {
        /* Two consecutive unrepaired deviations adopt a plausible
         * unit supported by the retained sequence, preferring a
         * rotation of the existing cycle. If none is supported,
         * exploration persists until one emerges; no pattern is
         * fabricated and no previous invitation is restored. */
        var unit = plausibleUnit(state, guidance.core, true);
        if (unit) {
          adoptAdapted(state, unit);
          result.guidanceAdapted = true;
        } else {
          enterExploration(state, true);
          result.explorationStarted = true;
        }
      }
      /* A win that forms the first two units emits the discovery
       * (copy options; never mutate the caller's object). */
      evaluate(state, Object.assign({}, options,
        { emitDiscovery: true, previousGuidance: previousGuidance }), result);
    }
    return result;
  }

  /* Child-directed repair: transfer one active earned stamp into
   * the collected groups. The win is preserved, the total is
   * unchanged (unless the repair completes a pattern, which earns
   * its one bonus), and candidates are recomputed. Collected,
   * example and bonus stamps cannot be erased. */
  function erase(state, eventId, options) {
    options = options || {};
    var result = { erasedId: null, completion: null, bankedIds: [] };
    var event = null;
    state.events.forEach(function (e) { if (e.id === eventId) event = e; });
    if (!event || event.status !== 'active' || event.kind !== 'arithmetic') return result;
    var previousGuidance = state.invitation ? 'invitation'
      : state.explorationResponsive ? 'exploration'
      : state.candidate ? 'candidate'
      : state.exploration ? 'exploration' : 'none';
    event.status = 'collected';
    event.eligible = false;
    event.collectedSeq = state.nextSeq++;
    result.erasedId = event.id;
    result.bankedIds.push(event.id);
    /* Collection preserves arithmetic credit and is never a new
     * deviation. Removing the deviating stamp removes exactly
     * its evidence; removing support only prunes support. Guided
     * collection never adapts, while exploration collection may
     * reveal a supported unit in evaluate(). */
    pruneGuidanceIds(state);
    if (!checkCompletion(state, options, result, false)) {
      /* A repair that assembles the first two units emits the
       * discovery, exactly like a win that forms them. */
      evaluate(state, Object.assign({}, options,
        { emitDiscovery: true, previousGuidance: previousGuidance }), result);
    }
    return result;
  }

  /* ---- one truthful presentation decision ----
   * The single derived state every view (prompt, fork, bonus
   * target, grouping, eraser, accessibility) reads, so no view
   * can infer eligibility independently and disagree with another.
   * Inputs are facts, not DOM: whether pattern play is enabled,
   * whether this step is forced (Power offered / transfer next),
   * whether a completion is being shown, whether a stamp the
   * child already chose is previewing in its hole during the
   * problem being solved, the ledger candidate and invitation
   * (candidateInfo / invitationInfo shapes), the active count,
   * and the distinct stamp outcomes the child can actually
   * choose right now (planned, visible, enabled).
   *
   * Child-perspective grammar — every continuation state must
   * answer three questions nonverbally: do I choose? what stamp
   * will this earn? does it fill the next hole or bank
   * separately?
   *   - Genuine choice (canChoose): fork arrows run from the
   *     active future holes to every stamp button on offer,
   *     because whichever stamp is picked really will fill the
   *     next hole. This holds in exploration, mismatch and
   *     unavailable-expected states too, not only when a bonus
   *     continuation is attainable; the bonus target alone is
   *     reserved for an attainable completion.
   *   - Chosen problem in progress (preview): the chosen stamp
   *     previews translucent in its exact hole, examples and
   *     future holes stay as inactive continuity, no fork —
   *     the choice was already made.
   *   - Everything else (forced Power/transfer, an unplanned or
   *     peeked problem, a single no-choice continuation, Easy /
   *     gentle with a frozen attempt): PAUSED. No invitation
   *     examples, no future holes, no fork, no bonus target, no
   *     preview — only the earned sequence itself, visibly
   *     paused and separated below the banked tray, because this
   *     win banks and the pattern does not move. A fresh
   *     invitation created by a completion that also triggered
   *     Power therefore never appears before the transfer; it is
   *     revealed, unchanged, when genuine choices resume. */
  function derivePresentation(input) {
    var choices = (input.choices || []).filter(function (s, i, arr) {
      return typeof s === 'string' && s && arr.indexOf(s) === i;
    });
    var invitation = input.invitation || null;
    /* Responsive exploration is authoritative: a retained
     * candidate is recognition history, not guidance, until a
     * supported unit emerges and becomes adapted guidance. */
    var candidate = input.explorationResponsive && !invitation
      ? null : (input.candidate || null);
    var activeCount = input.activeCount || 0;
    var canChoose = !input.forced && choices.length >= 2;
    var preview = !!input.preview && !input.forced;
    var base = {
      context: 'exploration', state: 'exploration', choices: choices,
      expectedNext: null, showFork: false, showBonusTarget: false,
      showEmptySlots: true, slots: 2, slotsInactive: false,
      showExamples: false, groupCandidate: false,
      showEraser: false, eraserCue: false,
      canChoose: canChoose, paused: false
    };
    if (input.completion) {
      base.context = 'completion'; base.state = 'completion';
      base.canChoose = false;
      base.showEmptySlots = false; base.slots = 0;
      return base;
    }
    if (!input.enabled) {
      base.context = activeCount ? 'raw' : 'none';
      base.state = 'off';
      base.canChoose = false;
      base.paused = activeCount > 0;
      base.showEmptySlots = false; base.slots = 0;
      base.slotsInactive = true;
      return base;
    }
    if (invitation) base.state = 'guided';
    else if (candidate) base.state = 'recognized';
    else if (input.exploration) base.state = 'exploration';
    if (!canChoose && !preview) {
      /* Paused: earned sequence only. Examples and holes would
       * claim the next problem continues the pattern when it
       * actually banks (forced/unplanned/peeked) or was never
       * chosen at all. */
      base.context = input.forced ? 'forced' : 'no-choice';
      base.paused = true;
      base.groupCandidate = !!candidate;
      base.showExamples = false;
      base.showEmptySlots = false; base.slots = 0;
      base.slotsInactive = true;
      return base;
    }
    if (invitation) {
      var progress = (invitation.progressIds || []).length;
      var remaining = invitation.core.slice(progress);
      var attainable = remaining.every(function (stamp) {
        return choices.indexOf(stamp) !== -1;
      });
      base.showExamples = true;
      base.groupCandidate = !!candidate;
      base.expectedNext = invitation.expectedNext || null;
      base.eraserCue = canChoose && activeCount > 0 &&
        (invitation.deviationIds || []).length === 1;
      /* Future holes after the earned sequence: at least two
       * replenishing slots, more while a longer core still has
       * more continuation positions than that. Earned stamps
       * fill these holes in place, in chronological order,
       * whether or not they match the suggestion. */
      base.slots = Math.max(2, remaining.length);
      if (canChoose && attainable) {
        base.context = 'invitation';
        base.showFork = true;
        base.showBonusTarget = true;
        base.showEraser = activeCount > 0;
        return base;
      }
      if (canChoose) {
        /* Some remaining symbol is unavailable: examples stay as
         * the suggestion and the fork still runs to the real
         * choices, which fill the next hole; no bonus target is
         * promised for a completion this step cannot reach. The
         * expected stamp is still exposed: if that stamp itself
         * is genuinely offered, choosing another is a deviation
         * even when a later symbol is unavailable. */
        base.context = 'unavailable';
        base.showFork = true;
        base.showEraser = activeCount > 0;
        return base;
      }
      base.context = 'invitation';
      base.slotsInactive = true;
      return base;
    }
    if (candidate) {
      /* Candidate discovery guidance presents examples before
       * earned stamps. One retained deviation keeps the same
       * guidance and cues repair; it does not label an error. */
      base.groupCandidate = true;
      base.showExamples = true;
      base.expectedNext = candidate.expectedNext || null;
      base.eraserCue = canChoose && activeCount > 0 &&
        (candidate.deviationIds || []).length === 1;
      base.slots = Math.max(0, 3 * candidate.p - candidate.span);
      if (candidate.span > candidate.matched) {
        base.context = 'mismatch';
        base.slots = 2;
        base.slotsInactive = !canChoose;
        base.showFork = canChoose;
        base.showEraser = canChoose && activeCount > 0;
        return base;
      }
      var candidateRemaining = [];
      for (var ci = candidate.matched; ci < 3 * candidate.p; ci++) {
        candidateRemaining.push(candidate.core[ci % candidate.p]);
      }
      var candidateAttainable = candidateRemaining.every(function (stamp) {
        return choices.indexOf(stamp) !== -1;
      });
      if (canChoose && candidateAttainable) {
        base.context = 'recognized';
        base.showFork = true;
        base.showBonusTarget = true;
        base.showEraser = activeCount > 0;
        return base;
      }
      if (canChoose) {
        base.context = 'unavailable';
        base.showFork = true;
        base.showEraser = activeCount > 0;
        return base;
      }
      base.context = 'recognized';
      base.slotsInactive = true;
      return base;
    }
    /* Independent exploration: earned sequence (possibly empty)
     * plus two replenishing trailing slots. Open-ended — the
     * slots promise a place, never a bonus or a hidden answer,
     * and the fork says the stamp picked fills that place. */
    base.context = 'exploration';
    base.slotsInactive = !canChoose;
    base.showFork = canChoose;
    base.showEraser = canChoose && activeCount > 0;
    return base;
  }

  /* ---- collection fusion waves ----
   * When the collected quantity grows, the exact sequence of
   * grouping transformations the presentation must show, in
   * dependency order, skipping no intermediate boundary:
   * five ones -> 5, two fives -> 10, five tens -> 50, two
   * fifties -> 100 (the grouping.js hierarchy). Arrivals are
   * ones (every victory is worth one) landing on the canonical
   * decomposition of the before quantity. Independent fusions
   * at the same denomination share one wave (they happen in
   * parallel); a fusion that needs a previous fusion's result
   * is a later wave (sequential). Each wave carries the full
   * denomination counts before and after it, so the renderer
   * can show the actual constituents in place and conserve the
   * total at every stage: sum(size * count) === afterCollected
   * in every snapshot. Empty when no boundary is crossed. The
   * settled collection stays compact Arabic numeral tiles;
   * constituents exist only during the fusion presentation. */
  var FUSION_CHILD = { 5: 1, 10: 5, 50: 10, 100: 50 };
  function fusionWaves(beforeCollected, afterCollected) {
    var before = Math.max(0, Math.floor(beforeCollected) || 0);
    var after = Math.max(0, Math.floor(afterCollected) || 0);
    if (after <= before) return [];
    var counts = { 1: 0, 5: 0, 10: 0, 50: 0, 100: 0 };
    decompose(before).forEach(function (part) {
      counts[part.size] = part.count;
    });
    counts[1] += after - before;
    var waves = [];
    [5, 10, 50, 100].forEach(function (size) {
      var child = FUSION_CHILD[size];
      var per = size / child;
      var groups = Math.floor(counts[child] / per);
      if (!groups) return;
      var countsBefore = Object.assign({}, counts);
      counts[child] -= groups * per;
      counts[size] += groups;
      var constituents = [];
      for (var k = 0; k < per; k++) constituents.push(child);
      waves.push({
        size: size,
        child: child,
        per: per,
        groups: groups,
        constituents: constituents,
        countsBefore: countsBefore,
        countsAfter: Object.assign({}, counts),
        before: before,
        after: after
      });
    });
    return waves;
  }

  /* ---- pending planned choice ---- */

  function setPendingChoice(state, choice) {
    state.pendingChoice = choice ? {
      stamp: choice.stamp,
      mode: choice.mode === 'super' ? 'super' : 'normal',
      a: choice.a, b: choice.b,
      operation: choice.operation || null,
      expectedNext: choice.expectedNext || null,
      invitationKey: choice.invitationKey || null,
      guidanceKind: choice.guidanceKind || null,
      guidanceKey: choice.guidanceKey || null,
      expectedAvailable: typeof choice.expectedAvailable === 'boolean'
        ? choice.expectedAvailable : null,
      mismatch: !!choice.mismatch
    } : null;
    return state.pendingChoice;
  }

  /* True when this completed problem is exactly the planned one
   * and earned exactly the advertised stamp. A peek/fallback
   * outcome (different stamp) does not match and is banked. */
  function pendingMatches(state, operation, a, b, stamp) {
    var pending = state.pendingChoice;
    return !!pending && pending.operation === operation &&
      pending.a === a && pending.b === b && pending.stamp === stamp;
  }

  return {
    MAX_ACTIVE: MAX_ACTIVE,
    SWEEP_KEEP: SWEEP_KEEP,
    MAX_ADAPTED_CORE: MAX_ADAPTED_CORE,
    BONUS_STAMP: BONUS_STAMP,
    createState: createState,
    migrateLegacy: migrateLegacy,
    normalizeState: normalizeState,
    activeEvents: activeEvents,
    collectedEvents: collectedEvents,
    decompose: decompose,
    totals: totals,
    primitivePeriod: primitivePeriod,
    exactPeriod: exactPeriod,
    isValidCore: isValidCore,
    derivePresentation: derivePresentation,
    fusionWaves: fusionWaves,
    subgroups: subgroups,
    candidateInfo: candidateInfo,
    invitationInfo: invitationInfo,
    plausibleUnit: plausibleUnit,
    invitationProgress: invitationProgress,
    ensureInvitation: ensureInvitation,
    reconcile: reconcile,
    recordWin: recordWin,
    awardPatternBonus: awardPatternBonus,
    erase: erase,
    setPendingChoice: setPendingChoice,
    pendingMatches: pendingMatches
  };
});
