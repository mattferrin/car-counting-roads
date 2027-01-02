/* Solve Session — the picker capability registry and the one
 * unified Solve session plan.
 *
 * THE REGISTRY (single source of truth for picker visibility):
 * every game on the Pick-a-game list declares the subjects it
 * supports, once, here. Solve serves Arithmetic, Counting,
 * Words and Shapes; Explore serves Arithmetic only (today —
 * Explore is free arithmetic play: quantities moved,
 * transferred and cancelled, gated in its code by the
 * arithmetic operations, so Counting does not carry it).
 * Picker
 * visibility is DERIVED from exactly two inputs — this
 * registry and the parent's own choices: a game shows iff at
 * least one subject it supports is enabled in Parental
 * Settings AND the parent's per-game toggle for it is on
 * (registry ∩ enabled subjects, ∩ game toggles). The toggles
 * are the config's modes (guided = Solve, free = Explore —
 * each game's declaration below names its mode key), a stored
 * parent choice like the category masters; a game whose
 * subjects are all off is unavailable whatever its toggle
 * says, and its toggle is a curtain: when the subjects come
 * back, the game returns as the parent left it. No card
 * carries its own show/hide condition anywhere else: not in
 * games.js, not in the settings panel, not in a stylesheet.
 * If Explore later gains Words, changing only its declaration
 * below flips the Words-only picker to show it.
 *
 * THE PLAN (one Solve session behind the one Solve card): the
 * picker writes a session plan when Play is pressed; the Solve
 * pages advance it at their clean Next boundary. Plans the
 * picker writes today carry the unified planner's state
 * (solve-planner.js): the planner deals every slot by the one
 * share/deadline table, and advanceFrom delegates to the plan
 * engine's planner half (solve-plan.js) whenever a plan
 * carries that state. A plan written before the planner
 * existed — an already-open tab — keeps the original engine:
 * strict alternation over the plan's subject order through
 * this same door, never a per-page fork. Word and counting
 * turns carry their rotation's snapshot (reading-rotation.js
 * snapshot/restore) across the page change, so their progress
 * survives the mix; the math journey resumes itself.
 * The plan lives in session storage under a registered key
 * (storage-registry.cjs): it is one tab session's play state —
 * the landing gate's wholesale session clear ends it, exactly
 * like every other session record.
 */
(function (root) {
  'use strict';

  /* ---------- the capability registry ---------- */
  /* The subjects, decided pedagogically (Matt, 2026-12-29, on
   * an early-education expert's call over his own first
   * instinct): Counting — quantity recognition, cardinality,
   * encoding/decoding amounts — is a developmental strand of
   * its own, distinct from Arithmetic (operating on numbers:
   * addition, subtraction and the strands built on them), in
   * the standard curricular taxonomy (Counting & Cardinality
   * is its own domain, apart from Operations) and in this
   * app's content: a child's counting level routinely differs
   * from their arithmetic level, which is why each carries
   * its own ranges and its own operations group in settings.
   * Four subjects: Arithmetic, Counting, Words, Shapes. */
  /* The subjects the session PLAN can deal today (see begin):
   * the registry below declares what each game supports —
   * Solve already declares Shapes — but a plan turn needs a
   * page to land on. The plan's own subject names are the
   * pages' names: 'numbers' is the plan's name for the
   * Arithmetic subject's turns (the math pages call
   * advanceFrom('numbers') and that scheduling is a separate
   * build's settled behaviour). Counting joined the plan
   * with the one-Solve build (Matt, 2026-12-30: the picker
   * showed TWO Solve cards while Counting kept its own):
   * 'counting' is both the registry id and the plan name, its
   * page is count-quest.html, and its turns carry the counting
   * rotation's snapshot and the operation (countMode) across
   * the page change exactly as word turns carry theirs.
   * Shapes joined the plan with its Stage 1 build: 'shapes'
   * is both the registry id and the plan name, its page is
   * shape-quest.html, and its turns carry the shapes
   * rotation's snapshot across the page change the same way.
   * begin() translates registry subjects to plan subjects
   * through PLAN_FOR, the one seam between the two namings;
   * everything else — visibility, status, guards — reads the
   * registry ids only. */
  var SUBJECTS = ['numbers', 'counting', 'words', 'shapes'];
  var PLAN_FOR = { arithmetic: 'numbers', counting: 'counting', words: 'words', shapes: 'shapes' };
  /* Every subject the app knows, in display order, with the
   * label settings and labels use — declared once, here.
   * Shapes renders in the settings Subjects row by this entry
   * alone, and a game gains it by naming 'shapes' in its own
   * declaration — no settings-side edit. `glyphs` is the
   * subject's pair medallion text, where one exists. `noun`
   * is the subject's plain name in a running sentence — the
   * picker subtitle's word for it: Arithmetic's noun is
   * "numbers", the word the rest of the parent copy uses for
   * what that subject practises; the others are their titles
   * in sentence case. Declared here, with the titles, so the
   * subtitle and the settings labels can never drift apart. */
  var SUBJECT_META = [
    { id: 'arithmetic', title: 'Arithmetic', noun: 'numbers', glyphs: '2 3' },
    { id: 'counting', title: 'Counting', noun: 'counting', glyphs: '• ••' },
    { id: 'words', title: 'Words', noun: 'words', glyphs: 'a c' },
    { id: 'shapes', title: 'Shapes', noun: 'shapes', glyphs: null }
  ];
  var GAMES = [
    { id: 'solve', title: 'Solve', mode: 'guided',
      subjects: ['arithmetic', 'counting', 'words', 'shapes'] },
    { id: 'explore', title: 'Explore', mode: 'free', subjects: ['arithmetic'] }
  ];

  function subjectMeta() {
    return SUBJECT_META.map(function (m) {
      return { id: m.id, title: m.title, noun: m.noun, glyphs: m.glyphs };
    });
  }

  /* The enabled subjects' declarations, in registry order —
   * THE derivation every derived subject label builds from:
   * the settings Games list's Solve description (parent-
   * games.js) reads its titles from here, and the picker
   * card's subtitle (games.js, via solveSubtitle below) reads
   * its nouns from here, so both surfaces name exactly the
   * subjects the same `enabled` record turns on, in the same
   * order, from this one filter. */
  function enabledSubjectMeta(enabled) {
    return subjectMeta().filter(function (m) {
      return !!(enabled && enabled[m.id]);
    });
  }

  function subjectTitle(id) {
    for (var i = 0; i < SUBJECT_META.length; i++) {
      if (SUBJECT_META[i].id === id) return SUBJECT_META[i].title;
    }
    return id;
  }

  /* The parents' per-game toggles, read off the config's
   * modes by each game's declared mode key: a game with no
   * mode key named, or a mode never written, reads ON — the
   * toggles default on, and only a parent's own turn-off is
   * stored. */
  function togglesFromModes(modes, games) {
    var out = {};
    (games || GAMES).forEach(function (game) {
      out[game.id] = !modes || !game.mode || modes[game.mode] !== false;
    });
    return out;
  }

  /* The optional middle argument, shared by the derivations
   * below: the game toggles, or — in the registry pins that
   * predate them — an injected games list. An array is a
   * games list; an object is toggles; absent means every
   * toggle on. */
  function splitArgs(toggles, games) {
    if (Array.isArray(toggles)) return { toggles: null, games: toggles };
    return { toggles: toggles || null, games: games || null };
  }
  function toggleOn(toggles, game) {
    return !toggles || toggles[game.id] !== false;
  }
  function gameAvailable(enabled, game) {
    return game.subjects.some(function (s) { return !!(enabled && enabled[s]); });
  }

  /* The derivation, and the only one: a game is visible iff
   * its declared subjects intersect the enabled subjects AND
   * its own toggle is on. `games` is injectable so a test can
   * prove that changing a declaration — and nothing else —
   * flips visibility. */
  function visibleGames(enabled, toggles, games) {
    var args = splitArgs(toggles, games);
    return (args.games || GAMES).filter(function (game) {
      return gameAvailable(enabled, game) && toggleOn(args.toggles, game);
    });
  }

  /* Each game's status for the settings Games list, from the
   * same two inputs: `available` is the registry derivation
   * (a declared subject is on), `gameOn` is the parent's
   * stored toggle, `on` — what play will actually show — is
   * both. A game that is off names the subjects it is missing
   * when it is unavailable (every declared subject is missing
   * then); an available game the parent turned off names
   * none — it needs nothing but its own toggle. */
  function gameStatus(enabled, toggles, games) {
    var args = splitArgs(toggles, games);
    return (args.games || GAMES).map(function (game) {
      var available = gameAvailable(enabled, game);
      var missing = game.subjects.filter(function (s) {
        return !(enabled && enabled[s]);
      });
      var on = toggleOn(args.toggles, game);
      return { id: game.id, title: game.title,
        on: available && on, available: available, gameOn: on,
        missing: missing.map(subjectTitle) };
    });
  }

  /* The last-game guard (Matt, 2026-12-29): at least one
   * AVAILABLE game stays on. Turning a game off is allowed
   * iff some other game remains both available and toggled
   * on; a game that is unavailable, or already off, is never
   * the one holding play up. */
  function canTurnGameOff(enabled, toggles, gameId, games) {
    var args = splitArgs(toggles, games);
    return (args.games || GAMES).some(function (game) {
      return game.id !== gameId && gameAvailable(enabled, game) &&
        toggleOn(args.toggles, game);
    });
  }

  /* The cross-layer guard, the subject side of the same rule:
   * turning a subject off must not silently empty play either.
   * It is refused only when it would CREATE the empty state —
   * play currently shows something, and with this subject off
   * the derivation would show nothing (the games that remain
   * available are toggled off, or none remain available). A
   * record that already shows nothing is not trapped by it:
   * the parent fixes that at the game toggles, not here. */
  function subjectOffLeavesNoGame(enabled, toggles, subjectId, games) {
    var args = splitArgs(toggles, games);
    if (!visibleGames(enabled, args.toggles, args.games).length) return false;
    var next = {};
    SUBJECT_META.forEach(function (m) { next[m.id] = !!(enabled && enabled[m.id]); });
    next[subjectId] = false;
    return !visibleGames(next, args.toggles, args.games).length;
  }

  /* At least one subject stays on (Matt, 2026-12-29): the
   * settings guard's rule, stated once here with the registry
   * it counts — a subject is "last" when it is enabled and no
   * OTHER declared subject is. Generic over however many
   * subjects the registry declares. */
  function isLastEnabled(enabled, id) {
    if (!enabled || !enabled[id]) return false;
    return !SUBJECT_META.some(function (m) {
      return m.id !== id && !!enabled[m.id];
    });
  }

  /* The settings summary line, computed from the same
   * derivation (never hand-written per case): what will show
   * in play for a given set of enabled subjects and game
   * toggles. */
  function pickerSummary(enabled, toggles, games) {
    var titles = visibleGames(enabled, toggles, games)
      .map(function (g) { return g.title; });
    if (!titles.length) return 'Nothing will show in play.';
    if (titles.length === 1) return 'Only ' + titles[0] + ' will show.';
    return joinList(titles, 'and') + ' will show.';
  }

  /* A parent-facing list, formatted once for every derived
   * surface: "A", "A or B", "A, B or C" (conjunction varies by
   * caller). The settings summary and the Games list's Needs
   * labels both build from this, so a subject added to a
   * declaration lengthens every label the same way. */
  function joinList(items, conj) {
    if (!items.length) return '';
    if (items.length === 1) return items[0];
    return items.slice(0, -1).join(', ') + ' ' + conj + ' ' +
      items[items.length - 1];
  }

  /* The picker subtitle's list format: the same list idea as
   * joinList, with the Oxford comma the subtitle's grammar
   * was adopted with (Matt, 2026-12-30) — one item plain, two
   * joined by "and", three or more comma-joined with ", and"
   * before the last, so removing any item from the list can
   * never break the sentence. Kept separate from joinList
   * because the settings labels that share joinList keep
   * their own settled no-Oxford format. */
  function joinOxford(items) {
    if (!items.length) return '';
    if (items.length === 1) return items[0];
    if (items.length === 2) return items[0] + ' and ' + items[1];
    return items.slice(0, -1).join(', ') + ', and ' +
      items[items.length - 1];
  }

  /* The Solve card's subtitle on the picker, composed from
   * the enabled subjects alone (Matt, 2026-12-30): "Puzzles
   * with {list}." over the enabled subjects' nouns, from the
   * one enabledSubjectMeta derivation above — the frame's
   * "with" governs every subject equally, so any subset,
   * down to one subject, still reads as a whole sentence.
   * No subject enabled reads as no subtitle at all (the card
   * itself is hidden then, by the visibility derivation). */
  function solveSubtitle(enabled) {
    var nouns = enabledSubjectMeta(enabled).map(function (m) {
      return m.noun;
    });
    if (!nouns.length) return '';
    return 'Puzzles with ' + joinOxford(nouns) + '.';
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

  /* The subject a turn belongs to: a planner plan's standing
   * deal IS its current turn; a legacy plan alternates
   * strictly over its subject order, so its mix is even and
   * provable from the plan alone. */
  function subjectForTurn(plan, turn) {
    if (!plan || !plan.subjects.length) return null;
    if (plan.planner && plan.deal) return plan.deal.subject;
    if (plan.subjects.length === 1) return plan.subjects[0];
    return plan.subjects[turn % plan.subjects.length];
  }

  /* The picker presses Play: a fresh plan for exactly the
   * enabled subjects, in registry order. wordMode is the word
   * operation the first word turn plays (the word page
   * alternates it per word visit when both word operations
   * are on); countMode is the counting operation the first
   * counting turn plays (the count page alternates it per
   * counting visit when both counting operations are on). */
  function begin(opts) {
    opts = opts || {};
    var wanted = opts.subjects || {};
    /* Registry subjects in, plan subjects out (PLAN_FOR, the
     * one seam): every registry subject has a plan entry now —
     * all four write turns. */
    var subjects = SUBJECTS.filter(function (s) {
      return Object.keys(PLAN_FOR).some(function (id) {
        return PLAN_FOR[id] === s && wanted[id];
      });
    });
    if (!subjects.length) return null;
    var plan = {
      v: PLAN_VERSION,
      subjects: subjects,
      turn: 0,
      mathPage: opts.mathPage || 'addition-quest.html',
      /* The journey's world is the resolver's verdict at
       * begin(): the picker passes window.__theme; opts.theme
       * is only the harness stand-in. No world resolved means
       * no world claimed — never a silent cars. */
      theme: (opts.theme === 'mermaids' || opts.theme === 'cars')
        ? opts.theme
        : (typeof window !== 'undefined' && window.__theme) || null,
      wordMode: opts.wordMode === 'decoding' ? 'decoding' : 'encoding',
      wordSnapshot: null,
      pendingWord: false,
      countMode: opts.countMode === 'decoding' ? 'decoding' : 'encoding',
      countSnapshot: null,
      pendingCount: false,
      shapesSnapshot: null,
      pendingShapes: false
    };
    /* A planner configuration deals slot 1 itself (the entry
     * deal names the page the picker linked to) and sets the
     * marks from the deal — solve-plan.js's half of begin. */
    if (opts.plannerCfg && root.SolvePlan &&
        root.SolvePlan.beginInto(plan, opts)) {
      return save(plan);
    }
    plan.pendingWord = subjectForTurn(plan, 0) === 'words';
    plan.pendingCount = subjectForTurn(plan, 0) === 'counting';
    plan.pendingShapes = subjectForTurn(plan, 0) === 'shapes';
    return save(plan);
  }

  /* The word page's arrival door: a plan-driven arrival (the
   * picker's Play with Words first, or a math page's handoff)
   * is marked pendingWord exactly once; consuming it here
   * clears the mark, so an ordinary arrival — a state link, a
   * bookmark, Back-and-return — never mistakes itself for a
   * plan turn and always plays the ordinary session. */
  function wordArrival(scenario) {
    if (scenario !== 'fresh' && scenario !== 'decode') return null;
    var plan = read();
    if (!plan || !plan.pendingWord) return null;
    plan.pendingWord = false; var picked = !!plan.pickedExit; plan.pickedExit = false;
    save(plan);
    return { mode: plan.wordMode, snapshot: plan.wordSnapshot || null, picked: picked };
  }

  /* The shapes page's arrival door, the word door's twin: a
   * plan-driven arrival is marked pendingShapes exactly
   * once; consuming it here clears the mark, so an ordinary
   * arrival — a state link, a bookmark, Back-and-return —
   * never mistakes itself for a plan turn. */
  function shapesArrival() {
    var plan = read();
    if (!plan || !plan.pendingShapes) return null;
    plan.pendingShapes = false; var picked = !!plan.pickedExit; plan.pickedExit = false;
    save(plan);
    return { snapshot: plan.shapesSnapshot || null, picked: picked };
  }

  /* The count page's arrival door, the word door's twin: a
   * plan-driven arrival is marked pendingCount exactly once;
   * consuming it here clears the mark, so an ordinary arrival
   * never mistakes itself for a plan turn. The page gates the
   * call itself: a valid state-link fragment always wins and
   * never reaches this door (count-quest.js's boot), because
   * the count page's links carry their scenario in the
   * fragment while plan entries carry none — the one
   * distinction the word door reads from its scenario, read
   * here from the fragment instead. */
  function countArrival() {
    var plan = read();
    if (!plan || !plan.pendingCount) return null;
    plan.pendingCount = false; var picked = !!plan.pickedExit; plan.pickedExit = false;
    save(plan);
    return { mode: plan.countMode, snapshot: plan.countSnapshot || null, picked: picked };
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
   * info: { page, theme, snapshot, wordOps, wordMode,
   * countOps, countMode } — page/theme say where a later turn
   * returns to: `page` is the NUMBERS subject's own page
   * (addition or cancellation — the plan's mathPage, where
   * every numbers turn navigates), and only a numbers caller
   * may write it; a subject page naming its own page there
   * would retarget every later numbers turn to itself.
   * snapshot is the leaving page's rotation state
   * (stored under its own subject's slot below); wordOps +
   * wordMode (the operations in force, the operation just
   * played) work out the next word turn's operation, and
   * countOps + countMode do the same for counting. */
  /* The word page's entry URL for a plan: NO theme rides the
   * URL — the destination's resolver reads the configuration,
   * which IS the session's world. plan.theme is journey continuity, never an entry input. */
  function wordPageFor(plan) {
    return 'word-quest.html';
  }

  /* The count page's entry URL for a plan, the word URL's
   * twin: NO theme and NO fragment — the world is the
   * configuration's, read by the destination's resolver. */
  function countPageFor(plan) {
    return 'count-quest.html';
  }

  /* The shapes page's entry URL, declared with its twins so
   * the dispatch below is complete over the plan's subjects:
   * Shapes joins the plan with its own build (its begin()
   * fields and PLAN_FOR entry land there), and its branch
   * here is that build's, kept identical so the two merges
   * meet on the same text. */
  function shapesPageFor(plan) {
    return 'shape-quest.html';
  }

  /* The leaving subject's rotation snapshot, stored under its
   * own plan field: a returning turn resumes where it left. */
  function storeSnapshot(plan, subject, snapshot) {
    if (snapshot === undefined) return;
    if (subject === 'words') plan.wordSnapshot = snapshot;
    if (subject === 'counting') plan.countSnapshot = snapshot;
    if (subject === 'shapes') plan.shapesSnapshot = snapshot;
  }

  function isMode(mode) {
    return mode === 'decoding' || mode === 'encoding';
  }

  /* The next turn's operation for a subject, stored on every
   * handoff: with both of its operations on, its turns
   * alternate; with one on, it is always that one. One rule,
   * word and counting turns alike. */
  function nextMode(current, ops) {
    return ops.decoding && ops.encoding
      ? (current === 'encoding' ? 'decoding' : 'encoding')
      : current;
  }

  /* Where a handoff to each subject goes: its pending mark and
   * its page. The math turn is the remainder — the plan's own
   * math page, no mark (it is read from the plan itself). */
  var ARRIVALS = {
    words: ['pendingWord', wordPageFor],
    counting: ['pendingCount', countPageFor],
    shapes: ['pendingShapes', shapesPageFor]
  };

  function advanceFrom(subject, info) {
    info = info || {};
    var plan = read();
    if (!plan) return false;
    /* One post-win screen (2027-01-02): a selection-screen exit marks the landing picked (info.picked) — it deals at once; a failed advance clears the mark again. */
    plan.pickedExit = !!info.picked;
    /* A planner plan's boundary is the planner's: settle the
     * served exercise, deal the next slot, route by the deal
     * (solve-plan.js). Legacy plans continue below. */
    var advanced = (plan.planner && root.SolvePlan) ? root.SolvePlan.advance(plan, subject, info) : advanceLegacy(plan, subject, info);
    if (!advanced) { plan.pickedExit = false; save(plan); } return advanced;
  }

  /* The legacy engine: strict alternation over the plan's
   * subject order, the next subject's arrival marked and
   * navigated to — the whole behaviour a plan written before
   * the planner existed keeps. */
  function advanceLegacy(plan, subject, info) {
    if (plan.subjects.length < 2) return false;
    if (subjectForTurn(plan, plan.turn) !== subject) return false;
    var next = subjectForTurn(plan, plan.turn + 1);
    if (!next || next === subject) return false;
    plan.turn += 1;
    /* The mathPage write is the numbers caller's alone
     * (see the info contract above): the guard lives here,
     * at the shared door, so no subject page's info — the
     * shapes door once sent its own page — can retarget a
     * later numbers turn to the caller's own page. */
    if (subject === 'numbers' && info.page) plan.mathPage = info.page;
    if (info.theme) {
      /* Journey continuity only: a valid reported world stands;
       * an invalid one keeps the plan's world. */
      plan.theme = (info.theme === 'mermaids' || info.theme === 'cars')
        ? info.theme : plan.theme;
    }
    storeSnapshot(plan, subject, info.snapshot);
    if (info.wordOps && isMode(info.wordMode)) {
      plan.wordMode = nextMode(info.wordMode, info.wordOps);
    }
    if (info.countOps && isMode(info.countMode)) {
      plan.countMode = nextMode(info.countMode, info.countOps);
    }
    var arrival = ARRIVALS[next];
    if (arrival) plan[arrival[0]] = true;
    save(plan);
    navigate(arrival ? arrival[1](plan) : plan.mathPage);
    return true;
  }

  var api = {
    SUBJECTS: SUBJECTS,
    GAMES: GAMES,
    subjectMeta: subjectMeta,
    enabledSubjectMeta: enabledSubjectMeta,
    solveSubtitle: solveSubtitle,
    subjectTitle: subjectTitle,
    togglesFromModes: togglesFromModes,
    visibleGames: visibleGames,
    gameStatus: gameStatus,
    canTurnGameOff: canTurnGameOff,
    subjectOffLeavesNoGame: subjectOffLeavesNoGame,
    isLastEnabled: isLastEnabled,
    pickerSummary: pickerSummary,
    joinList: joinList,
    begin: begin,
    read: read,
    subjectForTurn: subjectForTurn,
    wordArrival: wordArrival,
    countArrival: countArrival,
    shapesArrival: shapesArrival,
    advanceFrom: advanceFrom,
    /* The plan engine's planner half (solve-plan.js) works
     * through this seam: the plan record's own primitives,
     * shared rather than copied. Internal — pages use the
     * doors above (and SolvePlan's, merged onto this api by
     * solve-plan.js: currentDeal, planPick, noteShown,
     * noteInterest, pickedArrival). */
    _core: { read: read, save: save, navigate: navigate,
      arrivals: ARRIVALS, storeSnapshot: storeSnapshot }
  };
  root.SolveSession = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window === 'undefined' ? globalThis : window);
