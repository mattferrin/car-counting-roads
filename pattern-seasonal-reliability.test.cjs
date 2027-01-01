'use strict';
/* Pattern Seasonal Reliability (2026-12-27) — the empty-space
 * bug from Matt's device report: seasonal (holiday) icons in a
 * pattern sometimes rendered as EMPTY spaces. Root cause, in
 * three parts, each pinned below:
 *
 *  1. Seasonal artwork is a LAZY subset: the seasonal loader
 *     (holiday-effects.js) fetches the pack and only then
 *     registers its sprite and sets body[data-holiday]. A
 *     pattern surface rendered before that moment, after a
 *     failed load, or after the season turned (the loader
 *     unregisters the old subset) drew pattern tokens whose
 *     innerHTML was '' — a hole in the pattern. The existing
 *     suites could not see it: they asserted the token ELEMENT
 *     (dataset.icon) exists, never that it carries artwork.
 *  2. Nothing re-rendered the pattern surface when the pack
 *     landed, so the first pattern visit of a session (the
 *     entry step is the game's first screen) raced the pack:
 *     no seasonal row, and restored seasonal icons stayed
 *     blank for the whole exercise.
 *  3. The Lunar New Year pack (PR #152) was never wired into
 *     PatternUnits.SEASONAL at all, so its icons could never
 *     be pattern pieces (pinned at the model level in
 *     pattern-play.test.cjs; the end-to-end row is pinned
 *     here).
 *
 * The fix these cases pin: pattern icons render through ONE
 * never-blank renderer (real artwork when the symbol is in
 * the document, the shared fallback artwork otherwise — the
 * element always keeps the true icon in dataset.icon), the
 * pattern surface re-renders when body[data-holiday] changes
 * (the pack lifecycle's own signal: registration always
 * precedes the flag, clearing the pack always clears it),
 * and every implemented pack has a SEASONAL row.
 *
 * Plus Matt's sanity check, pinned end to end: pressing Next
 * at the pattern step WITHOUT picking is not participating —
 * it creates no stash, appends no element (empty or
 * otherwise), and the next win counts exactly once with no
 * icon landing.
 *
 * Plus the atomic palette (Matt, 2026-12-31): the choosing
 * palette on the pattern step painted in TWO waves — the
 * core ten first, then the seasonal row popping in ABOVE
 * them when the pack landed, shoving every core button down
 * (measured +141px at 800px wide in a real-browser drive).
 * His ruling: never show one set while the other is still
 * loading. The gate pinned in Cases 6–9: while the seasonal
 * lifecycle is unsettled (the loader's data-seasonal-state
 * marker absent or 'loading', and no holiday flag), the
 * palette renders ZERO option buttons — a neutral loading
 * treatment stands in its space — and the first render that
 * shows any option shows the visit's whole final set in one
 * step. A 'failed' settle, or the 3-second bound expiring
 * while the pack is still loading, reveals the core tray
 * alone and freezes it for that visit; the full set joins
 * from the next visit. (The pixel-level no-shift proof lives
 * in the real-browser drive of the assembled slice, not in
 * jsdom, which has no layout.) */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const PP = require('./pattern-play.js');
const { startSession, boot, bootEntry, sessionOf, shelf,
  toEntryScreen, solveByGuess, toPatternScreen, pickIcon,
  clickNext, solidIcons, waitFor } =
  require('./test-helpers/pattern-rework-helpers.cjs');

const TREE = 'holidays/christmas/tree';
const LANTERN = 'holidays/lunar-new-year/lantern';

/* Mirror the production loader's registration (the pattern-
 * display suite's own method): parse the generated sprite
 * file's SPRITE and NAMES and register them as one subset. */
function registerPack(game, pack) {
  const src = fs.readFileSync(
    'little-treasures-holiday-' + pack + '.js', 'utf8');
  const sprite = JSON.parse(
    src.match(/var SPRITE = ("(?:[^"\\]|\\.)*");/)[1]);
  const names = JSON.parse(
    src.match(/var NAMES = (\[[^\]]*\]);/)[1]);
  game.w.LittleTreasures.register('holiday-' + pack, sprite, names);
  return names;
}
function symbolHref(icon) {
  return '#lt-' + icon.replace(/\//g, '-');
}
/* The gate cases below steer the seasonal lifecycle through
 * its marker (body[data-seasonal-state]). The harness loader
 * is live and truthful — with no assembler meta tags no pack
 * is implemented, so its state is 'none' — and it re-asserts
 * that marker on its periodic wake and on jsdom's deferred
 * pageshow, which can land inside a case and correct a
 * simulated 'loading' back to 'none' before the gate's bound
 * expires. Spend that one-off re-assertion BEFORE the visit
 * under test: poke 'loading' and wait for the loader to
 * correct it. (No visit is open yet, so the gate's bound
 * expiring against this poke freezes nothing — the entry
 * visit mints a fresh gate when it starts.) */
async function spendLoaderReassert(game) {
  game.d.body.dataset.seasonalState = 'loading';
  await waitFor(() =>
    game.d.body.dataset.seasonalState !== 'loading',
    'the harness loader re-asserts its marker');
}
function assertNonEmpty(el, label) {
  assert(el, label + ': element exists');
  assert(el.querySelector('svg'), label + ': carries artwork (never blank)');
}
function assertRealArt(el, icon, label) {
  assertNonEmpty(el, label);
  const use = el.querySelector('use');
  assert(use && use.getAttribute('href') === symbolHref(icon),
    label + ': renders the real artwork for ' + icon);
}

(async () => {
  /* Case 1 — cold load, then the pack lands late. A restored
   * pattern already holds a landed seasonal icon and a
   * standing stash, but the pack subset is NOT in the
   * document (still loading): every surface shows the
   * fallback artwork, never a blank. When the pack activates
   * (subset registered, then the flag set — the loader's own
   * order), the surface re-renders on its own: real artwork
   * replaces the fallback and the seasonal tray row appears. */
  {
    const play = PP.createState();
    play.proposal = { core: ['celebrations/star', TREE],
      source: 'generated' };
    PP.place(play, TREE, () => 0.42, 'cold:1');
    PP.stashPick(play, TREE, 'cold:2');
    const session = startSession([], 0);
    session.patternPlay = JSON.parse(JSON.stringify(play));
    const game = boot('addition', { session });
    try {
      assert(!game.w.LittleTreasures.has(TREE),
        'precondition: the christmas subset is not registered');
      assert.equal(game.d.body.dataset.holiday, undefined,
        'precondition: no season flag yet');
      /* The exercise strip: the landed icon and the pending
       * stash inside its circle both render SOMETHING. */
      const stripToken = game.d.querySelector(
        '#quest-pattern-strip .pattern-play-token[data-icon="' +
        TREE + '"]');
      assertNonEmpty(stripToken,
        'cold strip: the landed seasonal icon');
      const pending = game.d.querySelector(
        '#quest-pattern-strip .pattern-play-pending');
      assertNonEmpty(pending,
        'cold strip: the stashed seasonal icon in its circle');
      /* The pack lands, in the loader's order. */
      registerPack(game, 'christmas');
      game.d.body.dataset.holiday = 'christmas';
      await waitFor(() => {
        const t = game.d.querySelector(
          '#quest-pattern-strip .pattern-play-token[data-icon="' +
          TREE + '"]');
        return t && t.querySelector('use') &&
          t.querySelector('use').getAttribute('href') ===
            symbolHref(TREE);
      }, 'the strip re-renders with real artwork when the pack lands');
      assertRealArt(game.d.querySelector(
        '#quest-pattern-strip .pattern-play-pending'), TREE,
        'warm strip: the stashed icon now wears its real artwork');
      /* Through the win to the pattern step: the stash lands,
       * both seasonal solids wear real artwork, and the
       * seasonal tray row is there with eleven live, drawn
       * buttons. */
      await solveByGuess(game);
      await toPatternScreen(game);
      const solids = [...game.d.querySelectorAll(
        '.pattern-play-token[data-icon="' + TREE + '"]')];
      assert.equal(solids.length, 2,
        'the placed icon and the landed stash are both in the row');
      solids.forEach((t, i) =>
        assertRealArt(t, TREE, 'pattern row seasonal solid ' + i));
      const row = game.d.querySelector('.pattern-play-tray.seasonal');
      assert(row && row.dataset.season === 'christmas',
        'the seasonal tray row appears once the season is live');
      const buttons = [...row.querySelectorAll('.pattern-play-choice')];
      assert.deepEqual(buttons.map(b => b.dataset.icon),
        PP.SEASONAL.christmas, 'the tray row is the christmas pack');
      buttons.forEach(b => assertRealArt(b, b.dataset.icon,
        'tray button ' + b.dataset.icon));
    } finally { game.close(); }
  }

  /* Case 2 — the season turns under a standing pattern. The
   * loader unregisters the old subset and the pack's init
   * clears the flag; the placed seasonal icon stays placed
   * (pattern-units' standing rule) and must stay VISIBLE —
   * the fallback artwork — never a blank hole, and the tray
   * row leaves with the season. */
  {
    const play = PP.createState();
    play.proposal = { core: ['celebrations/star', TREE],
      source: 'generated' };
    PP.place(play, TREE, () => 0.42, 'turn:1');
    const session = startSession([], 0);
    session.patternPlay = JSON.parse(JSON.stringify(play));
    const game = boot('addition', { session });
    try {
      registerPack(game, 'christmas');
      game.d.body.dataset.holiday = 'christmas';
      await solveByGuess(game);
      await toPatternScreen(game);
      assertRealArt(game.d.querySelector(
        '.pattern-play-token[data-icon="' + TREE + '"]'), TREE,
        'in-season: the placed icon wears its real artwork');
      assert(game.d.querySelector('.pattern-play-tray.seasonal'),
        'in-season: the tray row is present');
      /* The turn, in the loader's clear order: the flag is
       * deleted (init(null)) and the subset unregistered. */
      delete game.d.body.dataset.holiday;
      game.w.LittleTreasures.unregister('holiday-christmas');
      await waitFor(() =>
        !game.d.querySelector('.pattern-play-tray.seasonal'),
        'the tray row leaves with the season');
      const token = game.d.querySelector(
        '.pattern-play-token[data-icon="' + TREE + '"]');
      assertNonEmpty(token,
        'after the turn: the placed icon still renders, never blank');
      assert.deepEqual(sessionOf(game).patternPlay.icons, [TREE],
        'after the turn: the placed icon stays placed');
    } finally { game.close(); }
  }

  /* Case 3 — the Lunar New Year pack, end to end: its row
   * forms the tray while the season is live, every button is
   * drawn, a lunar pick stashes, lands on the next win, and
   * renders in the row with its real artwork. */
  {
    const game = boot('addition');
    try {
      registerPack(game, 'lunar-new-year');
      game.d.body.dataset.holiday = 'lunar-new-year';
      await solveByGuess(game);
      await toPatternScreen(game);
      const row = game.d.querySelector('.pattern-play-tray.seasonal');
      assert(row && row.dataset.season === 'lunar-new-year',
        'the lunar seasonal row forms the tray');
      const buttons = [...row.querySelectorAll('.pattern-play-choice')];
      assert.deepEqual(buttons.map(b => b.dataset.icon),
        PP.SEASONAL['lunar-new-year'],
        'the tray row is the lunar pack, in sprite order');
      buttons.forEach(b => assertRealArt(b, b.dataset.icon,
        'lunar tray button ' + b.dataset.icon));
      pickIcon(game, LANTERN);
      assert.equal(sessionOf(game).patternPlay.stash, LANTERN,
        'a lunar icon can be the pick (it stashes)');
      clickNext(game);
      await waitFor(() => game.d.body.dataset.phase !== 'complete',
        'the lantern exercise started');
      await solveByGuess(game);
      await toPatternScreen(game);
      assert.deepEqual(sessionOf(game).patternPlay.icons, [LANTERN],
        'the lunar pick landed when its exercise completed');
      assertRealArt(game.d.querySelector(
        '.pattern-play-token[data-icon="' + LANTERN + '"]'), LANTERN,
        'the landed lunar icon renders its real artwork');
    } finally { game.close(); }
  }

  /* Case 4 — the celebration dance surface: a completed
   * pattern containing a seasonal icon whose subset is not
   * in the document dances with NO empty spaces — every
   * token carries artwork and keeps its true icon — and
   * with the subset registered the seasonal token dances
   * with its real artwork. */
  {
    const game = boot('addition');
    try {
      const QC = game.w.QuestCelebration;
      const cold = QC.buildPatternPlayStage(game.d,
        { core: [TREE, 'celebrations/star'], reps: 2,
          path: 'proposal' }, {});
      const coldTokens = [...cold.querySelectorAll('.qc-pattern-token')];
      assert.equal(coldTokens.length, 4, 'the whole pattern dances');
      coldTokens.forEach((t, i) => assertNonEmpty(t,
        'cold celebration token ' + i + ' (' + t.dataset.icon + ')'));
      registerPack(game, 'christmas');
      const warm = QC.buildPatternPlayStage(game.d,
        { core: [TREE, 'celebrations/star'], reps: 2,
          path: 'proposal' }, {});
      [...warm.querySelectorAll('.qc-pattern-token')]
        .filter(t => t.dataset.icon === TREE)
        .forEach((t, i) => assertRealArt(t, TREE,
          'warm celebration token ' + i));
    } finally { game.close(); }
  }

  /* Case 5 — Next with NO pick (Matt's sanity check): not
   * participating adds NOTHING. No stash is created, no
   * element — empty, null or otherwise — is appended, the
   * pattern state is byte-identical, and the next win counts
   * exactly once with no icon landing. */
  {
    const game = bootEntry('addition');
    try {
      await toEntryScreen(game);
      const before = sessionOf(game).patternPlay;
      assert.equal(before.stash, null, 'no stash stands on arrival');
      assert.deepEqual(before.icons, [], 'nothing placed on arrival');
      clickNext(game);
      await waitFor(() =>
        !game.d.body.classList.contains('pattern-entry'),
        'the first exercise started');
      const afterNext = sessionOf(game).patternPlay;
      assert.equal(afterNext.stash, null,
        'Next with no pick creates no stash');
      assert.deepEqual(afterNext.icons, before.icons,
        'Next with no pick appends no element');
      assert.equal(afterNext.proposal.core.join(','),
        before.proposal.core.join(','),
        'Next with no pick leaves the shown pattern untouched');
      await solveByGuess(game);
      const afterWin = sessionOf(game);
      assert.equal(afterWin.wins, 1, 'the win counted exactly once');
      assert.equal(afterWin.collection.length, 1,
        'exactly one prize was counted — no bonus, no phantom');
      assert.equal(shelf(game).dataset.total, '1',
        'the shelf total is the single win');
      assert.deepEqual(afterWin.patternPlay.icons, [],
        'no icon landed for the unpicked exercise');
      assert.equal(afterWin.patternPlay.stash, null,
        'no stash appeared at the win');
      await toPatternScreen(game);
      assert.deepEqual(solidIcons(game), [],
        'the pattern row holds no solid after the no-pick cycle');
      assert.equal(game.d.querySelector(
        '.pattern-play-token[data-icon="undefined"], ' +
        '.pattern-play-token[data-icon="null"], ' +
        '.pattern-play-token[data-icon=""]'), null,
        'no empty-named element exists in the pattern');
    } finally { game.close(); }
  }

  /* Case 6 — the atomic reveal and the bound latch, one
   * visit flow: a season still loading withholds the whole
   * palette (zero options, the rest of the screen composed);
   * when the 3-second bound expires the core tray reveals
   * alone and FREEZES — the pack landing later in the same
   * visit adds no row — and the next visit reveals the full
   * set in one step, seasonal row first, core tray after. */
  {
    const game = bootEntry('addition');
    try {
      await spendLoaderReassert(game);
      await toEntryScreen(game);
      const choices = () =>
        [...game.d.querySelectorAll('.pattern-play-choice')];
      assert.equal(choices().length, 10,
        'no-pack settle: the core tray is there at the entry visit');
      assert(!game.d.querySelector('.pattern-play-palette-loading'),
        'no-pack settle: no loading treatment once settled');
      /* The season starts loading for this visit. (Refresh
       * first: it restarts the loader's periodic wake a full
       * interval out, so the wake cannot correct the simulated
       * loading window mid-case.) */
      game.w.HolidayFX.refresh();
      game.d.body.dataset.seasonalState = 'loading';
      await waitFor(() =>
        game.d.querySelector('.pattern-play-palette-loading') &&
        choices().length === 0,
        'palette withheld while the season is loading');
      assert(game.d.querySelector('.pattern-play-sequence'),
        'while loading: the pattern row still paints, composed');
      assert(game.d.querySelector('#new-mystery'),
        'while loading: Next still paints, composed');
      /* The bound expires (waitFor advances virtual time past
       * 3s): the core tray reveals alone. */
      await waitFor(() => choices().length === 10,
        'the bound reveals the core tray alone');
      /* The pack lands late, in the loader's order — the same
       * visit must NOT gain the row. */
      registerPack(game, 'christmas');
      const controlsBefore = game.d.querySelector('.pattern-play-controls');
      game.d.body.dataset.holiday = 'christmas';
      game.d.body.dataset.seasonalState = 'active';
      await waitFor(() => !game.d.contains(controlsBefore),
        'the surface re-rendered after the late landing');
      assert.equal(choices().length, 10,
        'latched visit: a late landing adds no row this visit');
      assert(!game.d.querySelector('.pattern-play-tray.seasonal'),
        'latched visit: no seasonal tray this visit');
      /* The next visit reveals the whole set in one step. */
      clickNext(game);
      await waitFor(() =>
        !game.d.body.classList.contains('pattern-entry'),
        'the first exercise started');
      await solveByGuess(game);
      await toPatternScreen(game);
      assert.deepEqual(choices().map(b => b.dataset.icon),
        [...PP.SEASONAL.christmas, ...PP.PALETTE],
        'next visit: the full set, seasonal first, in one reveal');
    } finally { game.close(); }
  }

  /* Case 7 — a failed settle: the palette reveals the core
   * tray alone AT the failure (not at the loader's own 15s
   * timeout, and not at the gate's 3s bound), and the reveal
   * is frozen for the visit — a later recovery in the same
   * visit changes nothing. */
  {
    const game = bootEntry('addition');
    try {
      await spendLoaderReassert(game);
      await toEntryScreen(game);
      const choices = () =>
        [...game.d.querySelectorAll('.pattern-play-choice')];
      game.w.HolidayFX.refresh();
      game.d.body.dataset.seasonalState = 'loading';
      await waitFor(() =>
        game.d.querySelector('.pattern-play-palette-loading') &&
        choices().length === 0,
        'palette withheld while the season is loading');
      game.d.body.dataset.seasonalState = 'failed';
      await waitFor(() => choices().length === 10,
        'the failure reveals the core tray alone');
      registerPack(game, 'christmas');
      const controlsBefore = game.d.querySelector('.pattern-play-controls');
      game.d.body.dataset.holiday = 'christmas';
      game.d.body.dataset.seasonalState = 'active';
      await waitFor(() => !game.d.contains(controlsBefore),
        'the surface re-rendered after the recovery');
      assert.equal(choices().length, 10,
        'failed visit: a later recovery adds no row this visit');
      assert(!game.d.querySelector('.pattern-play-tray.seasonal'),
        'failed visit: no seasonal tray this visit');
    } finally { game.close(); }
  }

  /* Case 8 — the clean delayed reveal: the pack lands inside
   * the bound, so the palette's FIRST options are the full
   * set, in one step, and a further re-render changes neither
   * count nor order. (Lunar pack, for order coverage of a
   * second seasonal row.) */
  {
    const game = bootEntry('addition');
    try {
      await spendLoaderReassert(game);
      await toEntryScreen(game);
      const choices = () =>
        [...game.d.querySelectorAll('.pattern-play-choice')];
      game.w.HolidayFX.refresh();
      game.d.body.dataset.seasonalState = 'loading';
      await waitFor(() =>
        game.d.querySelector('.pattern-play-palette-loading') &&
        choices().length === 0,
        'palette withheld while the season is loading');
      registerPack(game, 'lunar-new-year');
      game.d.body.dataset.holiday = 'lunar-new-year';
      game.d.body.dataset.seasonalState = 'active';
      await waitFor(() => choices().length === 21,
        'the full set reveals in one step');
      const expected = [...PP.SEASONAL['lunar-new-year'], ...PP.PALETTE];
      assert.deepEqual(choices().map(b => b.dataset.icon), expected,
        'the revealed set is the lunar row then the core tray');
      /* A no-change settle pair, batched into one observer
       * pass, re-renders without touching the set. */
      const controlsBefore = game.d.querySelector('.pattern-play-controls');
      game.d.body.dataset.seasonalState = 'loading';
      game.d.body.dataset.seasonalState = 'active';
      await waitFor(() => !game.d.contains(controlsBefore),
        'the surface re-rendered on the settle pair');
      assert.deepEqual(choices().map(b => b.dataset.icon), expected,
        'after a further re-render: same count, same order');
    } finally { game.close(); }
  }

  /* Case 9 — host-page parity: every page that loads the
   * pattern renderer also loads the seasonal stack (calendar,
   * engine, loader, in that order), so the gate can settle on
   * every page that hosts a pattern step. Before this fix the
   * Count, Word and Shapes pages loaded none of the three:
   * their pattern steps could never show the seasonal row at
   * all, while the quest pages showed 21 — the same session,
   * a different set by page. */
  {
    const pages = ['addition-quest.html', 'cancellation-quest.html',
      'count-quest.html', 'shape-quest.html', 'word-quest.html'];
    for (const page of pages) {
      const html = fs.readFileSync(page, 'utf8');
      const at = name => html.indexOf('src="' + name + '"');
      assert(at('power-of-ten.js') !== -1,
        page + ': loads the pattern renderer');
      for (const name of ['seasonal-calendar.js', 'holiday-engine.js',
          'holiday-effects.js']) {
        assert(at(name) !== -1, page + ': loads ' + name);
      }
      assert(at('seasonal-calendar.js') < at('holiday-engine.js') &&
        at('holiday-engine.js') < at('holiday-effects.js'),
        page + ': the seasonal stack loads in calendar, engine, loader order');
    }
  }

  console.log('Pattern Seasonal Reliability passed: cold-load ' +
    'fallback + late-pack re-render (strip, row, tray), season-' +
    'turn never-blank, Lunar New Year row end to end, celebration ' +
    'dance never-blank, the no-pick Next pin (no stash, no ' +
    'element, one count, no landing), and the atomic palette ' +
    '(zero options while the season loads, one-step full reveal, ' +
    'bound + failure latches, host-page seasonal parity).');
})().catch(error => { console.error(error); process.exit(1); });
