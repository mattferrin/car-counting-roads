/* Solve Session — the picker capability registry and the one
 * unified Solve session plan.
 *
 * THE REGISTRY (single source of truth for picker visibility):
 * every game on the Pick-a-game list declares the subjects it
 * supports, once, here. Solve serves Numbers and Words; Explore
 * serves Numbers only (today). Picker visibility is DERIVED —
 * a game shows iff at least one subject it supports is enabled
 * in Parental Settings (registry ∩ enabled subjects). No card
 * carries its own show/hide condition anywhere else: not in
 * games.js, not in the settings panel, not in a stylesheet.
 * If Explore later gains Words, changing only its declaration
 * below flips the Words-only picker to show it.
 *
 * THE PLAN (one Solve session behind the one Solve card): the
 * picker writes a session plan when Play is pressed; the Solve
 * pages advance it at their clean Next boundary. The plan
 * deals the enabled subjects in strict alternation (Numbers,
 * Words, Numbers, … — the order the subjects are listed in
 * the registry declaration), so a session with both subjects
 * on genuinely mixes math and word exercises in one session,
 * through this shared door — never a per-page fork. With one
 * subject enabled the plan never hands off and the session is
 * purely that subject. Word turns carry the word rotation's
 * snapshot (reading-rotation.js snapshot/restore) across the
 * page change, so word progress survives the mix; the math
 * journey is already a persisted session and resumes itself.
 * The plan lives in session storage under a registered key
 * (storage-registry.cjs): it is one tab session's play state —
 * the landing gate's wholesale session clear ends it, exactly
 * like every other session record.
 */
(function (root) {
  'use strict';

  /* ---------- the capability registry ---------- */
  var SUBJECTS = ['numbers', 'words'];
  var GAMES = [
    { id: 'solve', title: 'Solve', subjects: ['numbers', 'words'] },
    { id: 'explore', title: 'Explore', subjects: ['numbers'] }
  ];

  /* The derivation, and the only one: a game is visible iff
   * its declared subjects intersect the enabled subjects.
   * `games` is injectable so a test can prove that changing a
   * declaration — and nothing else — flips visibility. */
  function visibleGames(enabled, games) {
    return (games || GAMES).filter(function (game) {
      return game.subjects.some(function (s) { return !!(enabled && enabled[s]); });
    });
  }

  /* The settings summary line, computed from the same
   * derivation (never hand-written per case): what will show
   * in play for a given set of enabled subjects. */
  function pickerSummary(enabled, games) {
    var titles = visibleGames(enabled, games).map(function (g) { return g.title; });
    if (!titles.length) return 'Nothing will show in play.';
    if (titles.length === 1) return 'Only ' + titles[0] + ' will show.';
    return titles.slice(0, -1).join(', ') + ' and ' +
      titles[titles.length - 1] + ' will show.';
  }

  /* ---------- the session plan ---------- */
  var PLAN_VERSION = 1;

  function environment() {
    var path = (root.location && root.location.pathname) || '';
    return /^\/test\//.test(path) ? '/test/' : '/';
  }
  function planKey() { return 'solve-session:' + environment(); }

  function read() {
    try {
      var raw = root.sessionStorage.getItem(planKey());
      if (!raw) return null;
      var plan = JSON.parse(raw);
      if (!plan || plan.v !== PLAN_VERSION || !Array.isArray(plan.subjects) ||
          !plan.subjects.length) return null;
      return plan;
    } catch (e) { return null; }
  }

  function save(plan) {
    try { root.sessionStorage.setItem(planKey(), JSON.stringify(plan)); }
    catch (e) {}
    return plan;
  }

  /* The subject a turn belongs to: strict alternation over
   * the plan's subject order, so the mix is even and provable
   * from the plan alone. */
  function subjectForTurn(plan, turn) {
    if (!plan || !plan.subjects.length) return null;
    if (plan.subjects.length === 1) return plan.subjects[0];
    return plan.subjects[turn % plan.subjects.length];
  }

  /* The picker presses Play: a fresh plan for exactly the
   * enabled subjects, in registry order. wordMode is the word
   * operation the first word turn plays (the word page
   * alternates it per word visit when both word operations
   * are on). */
  function begin(opts) {
    opts = opts || {};
    var wanted = opts.subjects || {};
    var subjects = SUBJECTS.filter(function (s) { return wanted[s]; });
    if (!subjects.length) return null;
    var plan = {
      v: PLAN_VERSION,
      subjects: subjects,
      turn: 0,
      mathPage: opts.mathPage || 'addition-quest.html',
      theme: opts.theme === 'mermaids' ? 'mermaids' : 'cars',
      wordMode: opts.wordMode === 'decoding' ? 'decoding' : 'encoding',
      wordSnapshot: null,
      pendingWord: false
    };
    plan.pendingWord = subjectForTurn(plan, 0) === 'words';
    return save(plan);
  }

  /* The word page's arrival door: a plan-driven arrival (the
   * picker's Play with Words first, or a math page's handoff)
   * is marked pendingWord exactly once; consuming it here
   * clears the mark, so an ordinary arrival — a state link, a
   * bookmark, Back-and-return — never mistakes itself for a
   * plan turn and always plays the ordinary session. */
  function wordArrival() {
    var plan = read();
    if (!plan || !plan.pendingWord) return null;
    plan.pendingWord = false;
    save(plan);
    return { mode: plan.wordMode, snapshot: plan.wordSnapshot || null };
  }

  function navigate(target) {
    try { root.__solveForward = target; } catch (e) {}
    try { root.location.replace(target); } catch (e) {}
  }

  /* The shared Next-boundary door, called by a Solve page when
   * its exercise is complete and the next thing would be a
   * fresh exercise of the SAME subject: if the plan's next
   * turn belongs to the other subject, record this page's
   * return details, advance the turn, and forward. Returns
   * true when it forwarded (the caller must do nothing more).
   * Every other case — no plan, one subject, next turn is this
   * same subject — returns false and play continues in place,
   * exactly as before this door existed.
   * info: { page, theme, snapshot, nextWordMode } — page/theme
   * say where a later word turn returns to; snapshot is the
   * word rotation's state when the word page leaves;
   * nextWordMode is the operation the next word turn plays. */
  function advanceFrom(subject, info) {
    info = info || {};
    var plan = read();
    if (!plan || plan.subjects.length < 2) return false;
    if (subjectForTurn(plan, plan.turn) !== subject) return false;
    var next = subjectForTurn(plan, plan.turn + 1);
    if (!next || next === subject) return false;
    plan.turn += 1;
    if (info.page) plan.mathPage = info.page;
    if (info.theme) {
      plan.theme = info.theme === 'mermaids' ? 'mermaids' : 'cars';
    }
    if (info.snapshot !== undefined) plan.wordSnapshot = info.snapshot;
    /* The caller's nextWordMode names the operation the NEXT
     * word turn plays whenever it comes — the word page passes
     * it on its way to a math turn, so it is stored on every
     * handoff, not only on one landing on a word turn. */
    if (info.nextWordMode === 'decoding' || info.nextWordMode === 'encoding') {
      plan.wordMode = info.nextWordMode;
    }
    if (next === 'words') {
      plan.pendingWord = true;
      save(plan);
      navigate('word-quest.html');
    } else {
      save(plan);
      navigate(plan.mathPage + '?theme=' + plan.theme);
    }
    return true;
  }

  var api = {
    SUBJECTS: SUBJECTS,
    GAMES: GAMES,
    visibleGames: visibleGames,
    pickerSummary: pickerSummary,
    begin: begin,
    read: read,
    subjectForTurn: subjectForTurn,
    wordArrival: wordArrival,
    advanceFrom: advanceFrom
  };
  root.SolveSession = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window === 'undefined' ? globalThis : window);
