'use strict';
/* Unified Solve (games.html + games.js + solve-session.js):
 * ONE Solve card on the Pick-a-game list, its visibility and
 * Explore's derived from the one capability registry
 * (solve-session.js) ∩ the subjects enabled in Parental
 * Settings ∩ the parents' per-game toggles (the config's
 * modes), and ONE session plan behind its Play that mixes
 * the enabled subjects. Pins:
 *  - the registry truth table (N+W → Solve+Explore; N → Solve+
 *    Explore; W → Solve only; Shapes → Solve only; neither →
 *    neither), the toggles as the second input (a game off at
 *    its own toggle hides whatever its subjects say), and the
 *    future-proofing: changing only Explore's declaration
 *    flips the Words-only case;
 *  - the two guards as pure rules: the last on-and-available
 *    game cannot be turned off, and a subject change that
 *    would empty play over the toggles is refused;
 *  - the settings summary line is the same derivation;
 *  - the picker in all four configurations: exactly one Solve
 *    card, art following the enabled subjects, no EXPERIMENTAL
 *    anywhere on the picker, Play writing the plan;
 *  - the empty state: the one parent-facing line shows iff the
 *    same derivation leaves zero games visible (both subjects
 *    off, or both games toggled off in a persisted record) and
 *    is absent whenever a card shows;
 *  - the plan dealing: strict alternation across Arithmetic,
 *    Counting and Words, arrivals consumed once, snapshots
 *    carried across, the counting operation alternating;
 *  - Counting has no card of its own (count-quest-card.js
 *    deleted, never injected); Counting-only Play enters the
 *    count page through the one Solve card.
 * Run: NODE_PATH=<jsdom> node unified-solve.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => {
  assert.deepEqual(JSON.parse(JSON.stringify(a)), b, m); checks++;
};
const ok = (v, m) => { assert.ok(v, m); checks++; };

const SS = require('./solve-session.js');
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');

/* ---- the registry: the truth table, from the derivation ---- */
{
  const ids = (enabled, games) =>
    SS.visibleGames(enabled, games).map((g) => g.id);
  deep(ids({ arithmetic: true, words: true }), ['solve', 'explore'],
    'registry: Arithmetic+Words → Solve and Explore');
  deep(ids({ arithmetic: true, words: false }), ['solve', 'explore'],
    'registry: Arithmetic only → Solve and Explore');
  deep(ids({ counting: true, words: false }), ['solve'],
    'registry: Counting only → Solve only (Explore declares Arithmetic, not Counting)');
  deep(ids({ arithmetic: false, words: true }), ['solve'],
    'registry: Words only → Solve only (Explore serves Arithmetic only)');
  deep(ids({ arithmetic: false, counting: false, words: false }), [],
    'registry: none → neither game');
  deep(ids({ arithmetic: false, words: false, shapes: true }), ['solve'],
    'registry: Shapes only → Solve only (Solve declares Shapes; Explore does not)');
  eq(SS.pickerSummary({ arithmetic: false, words: false, shapes: true }),
    'Only Solve will show.', 'summary: Shapes only — Solve will show, never "nothing"');
  eq(SS.joinList(['Arithmetic', 'Words', 'Shapes'], 'or'),
    'Arithmetic, Words or Shapes', 'list: three titles, generated');
  eq(SS.joinList(['Solve', 'Explore'], 'and'), 'Solve and Explore',
    'list: two titles, no comma');
  /* The picker subtitle composition, pinned exactly (Matt,
   * 2026-12-30): "Puzzles with {list}." over the enabled
   * subjects' nouns, Oxford-joined — the four adopted worked
   * examples first, then subsets beyond them, so a fixed
   * string in place of the derivation fails here on every
   * case but one. */
  eq(SS.solveSubtitle({ arithmetic: true, counting: true, words: true, shapes: true }),
    'Puzzles with numbers, counting, words, and shapes.',
    'subtitle: all on — the full line');
  eq(SS.solveSubtitle({ arithmetic: true, counting: true, words: true, shapes: false }),
    'Puzzles with numbers, counting, and words.',
    'subtitle: Shapes off — the list shrinks, the sentence stands');
  eq(SS.solveSubtitle({ arithmetic: true, counting: false, words: true, shapes: false }),
    'Puzzles with numbers and words.', 'subtitle: Numbers and Words only');
  eq(SS.solveSubtitle({ arithmetic: false, counting: false, words: true, shapes: false }),
    'Puzzles with words.', 'subtitle: Words only — one item, plain');
  eq(SS.solveSubtitle({ arithmetic: false, counting: true, words: false, shapes: true }),
    'Puzzles with counting and shapes.',
    'subtitle: Counting and Shapes — a two-item subset beyond the examples');
  eq(SS.solveSubtitle({ arithmetic: false, counting: true, words: true, shapes: true }),
    'Puzzles with counting, words, and shapes.',
    'subtitle: Counting, Words and Shapes — a three-item subset beyond the examples, Oxford comma without Numbers');
  eq(SS.solveSubtitle({ arithmetic: true, counting: false, words: false, shapes: false }),
    'Puzzles with numbers.', 'subtitle: Numbers only — Arithmetic by its plain noun');
  eq(SS.solveSubtitle({ arithmetic: false, counting: false, words: false, shapes: false }),
    '', 'subtitle: no subject on — no line (the card itself is hidden then)');
  deep(SS.enabledSubjectMeta({ arithmetic: true, counting: false, words: true })
    .map((m) => m.id), ['arithmetic', 'words'],
    'subtitle: the enabled derivation is registry order, enabled only — the same list the settings description reads titles from');
  /* Future-proofing: Explore gains Words by declaration alone. */
  const future = [
    { id: 'solve', title: 'Solve', subjects: ['arithmetic', 'words'] },
    { id: 'explore', title: 'Explore', subjects: ['arithmetic', 'words'] }
  ];
  deep(ids({ arithmetic: false, words: true }, future), ['solve', 'explore'],
    'registry: a declaration-only change flips Words-only to show Explore');
  eq(SS.pickerSummary({ arithmetic: false, counting: false, words: false }),
    'Nothing will show in play.',
    'summary: all off derives to nothing showing');
  eq(SS.pickerSummary({ arithmetic: false, words: true }),
    'Only Solve will show.', 'summary: Words only derives from the registry');
  eq(SS.pickerSummary({ arithmetic: true, words: false }),
    'Solve and Explore will show.', 'summary: Arithmetic only derives likewise');
  /* The toggles are the second input, by the registry's own
   * mode mapping: a mode never written reads on; a mode
   * written false is that game's stored off. */
  deep(SS.togglesFromModes(null), { solve: true, explore: true },
    'toggles: no modes written — both games on');
  deep(SS.togglesFromModes({ guided: false, free: true }),
    { solve: false, explore: true },
    'toggles: guided is Solve\u2019s key, free is Explore\u2019s');
  deep(ids({ arithmetic: true, words: true }, undefined),
    ['solve', 'explore'], 'toggles: absent toggles read as all on');
  deep(SS.visibleGames({ arithmetic: true, words: true }, { explore: false })
    .map((g) => g.id), ['solve'],
    'toggles: Explore off at its toggle — hidden though Arithmetic is on');
  deep(SS.visibleGames({ arithmetic: true, words: true }, { solve: false })
    .map((g) => g.id), ['explore'],
    'toggles: Solve off at its toggle — Explore alone shows');
  deep(SS.visibleGames({ arithmetic: false, words: true }, { solve: false })
    .map((g) => g.id), [],
    'toggles: Words only with Solve off — nothing shows (Explore cannot serve Words)');
  eq(SS.pickerSummary({ arithmetic: true, words: true }, { explore: false }),
    'Only Solve will show.', 'summary: the toggles feed the same derivation');
  eq(SS.pickerSummary({ arithmetic: true, words: true },
    { solve: false, explore: false }), 'Nothing will show in play.',
    'summary: both games toggled off derives to nothing showing');
  /* Derived game status (the settings Games list): registry
   * ∩ subjects for availability, the toggle for the rest,
   * missing subjects named generically. */
  const st = (enabled, games) => SS.gameStatus(enabled, games);
  deep(st({ arithmetic: false, counting: false, words: true }),
    [{ id: 'solve', title: 'Solve', on: true, available: true, gameOn: true,
       missing: ['Arithmetic', 'Counting', 'Shapes'] },
     { id: 'explore', title: 'Explore', on: false, available: false,
       gameOn: true, missing: ['Arithmetic'] }],
    'status: Words only — Solve on, Explore unavailable needing Arithmetic');
  deep(st({ arithmetic: false, counting: false, words: false }).map((g) => g.missing),
    [['Arithmetic', 'Counting', 'Words', 'Shapes'], ['Arithmetic']],
    'status: all off — missing lists name every declared subject');
  deep(st({ arithmetic: false, counting: false, words: false, shapes: true })[0],
    { id: 'solve', title: 'Solve', on: true, available: true, gameOn: true,
      missing: ['Arithmetic', 'Counting', 'Words'] },
    'status: Shapes only — Solve is ON (Matt, 2026-12-29: Shapes is part of Solve)');
  deep(SS.gameStatus({ arithmetic: true }, { explore: false })[1],
    { id: 'explore', title: 'Explore', on: false, available: true,
      gameOn: false, missing: [] },
    'status: an available game the parent turned off needs nothing but its toggle');
  /* The guards, as pure rules over the same two inputs. */
  eq(SS.canTurnGameOff({ arithmetic: true }, { solve: true, explore: true },
    'explore'), true, 'guard: Explore off while Solve is on — allowed');
  eq(SS.canTurnGameOff({ arithmetic: true }, { solve: true, explore: false },
    'solve'), false, 'guard: Solve is the last game on — its off is refused');
  eq(SS.canTurnGameOff({ arithmetic: false, words: true },
    { solve: true, explore: true }, 'solve'), false,
    'guard: Words only — Solve is the only available game, so it stays on');
  eq(SS.canTurnGameOff({ arithmetic: false, words: true },
    { solve: true, explore: true }, 'explore'), true,
    'guard: an unavailable game is never the one holding play up');
  eq(SS.subjectOffLeavesNoGame({ arithmetic: true, words: true },
    { solve: false, explore: true }, 'arithmetic'), true,
    'cross-layer: Arithmetic off over a Solve-off record would empty play');
  eq(SS.subjectOffLeavesNoGame({ arithmetic: true, words: true },
    { solve: false, explore: true }, 'words'), false,
    'cross-layer: Words off there leaves Explore on Arithmetic — allowed');
  eq(SS.subjectOffLeavesNoGame({ arithmetic: true, words: true },
    { solve: true, explore: true }, 'arithmetic'), false,
    'cross-layer: both games on — a subject off empties nothing');
  eq(SS.subjectOffLeavesNoGame({ arithmetic: true },
    { solve: false, explore: false }, 'arithmetic'), false,
    'cross-layer: play already empty in the record — the guard creates no trap');
  /* Subject declarations are data: Shapes is declared, and a
   * game naming it flows through every derivation untouched. */
  deep(SS.subjectMeta().map((m) => m.id),
    ['arithmetic', 'counting', 'words', 'shapes'],
    'registry: the declared subjects, in display order');
  const withShapes = [
    { id: 'solve', title: 'Solve',
      subjects: ['arithmetic', 'counting', 'words', 'shapes'] },
    { id: 'explore', title: 'Explore', subjects: ['arithmetic'] }
  ];
  deep(ids({ arithmetic: false, counting: false, words: false, shapes: true }, withShapes),
    ['solve'], 'registry: a Shapes-only derivation shows Solve by declaration alone');
  deep(st({ arithmetic: true, counting: false, words: false, shapes: false }, withShapes)[0].missing,
    ['Counting', 'Words', 'Shapes'], 'status: missing names the new subjects generically');
  /* The last-subject rule, counted over the declared subjects
   * however many there are: a subject is last only when it is
   * on and every other declared subject is off. */
  eq(SS.isLastEnabled({ arithmetic: true, words: false }, 'arithmetic'), true,
    'last: the only enabled subject is last');
  eq(SS.isLastEnabled({ arithmetic: true, words: true }, 'arithmetic'), false,
    'last: two on — neither is last');
  eq(SS.isLastEnabled({ arithmetic: true, words: false }, 'words'), false,
    'last: an off subject is never last');
  eq(SS.isLastEnabled({ arithmetic: false, words: false, shapes: true }, 'shapes'),
    true, 'last: the rule counts a later-declared subject the same way');
  eq(SS.isLastEnabled({ arithmetic: false, words: false }, 'arithmetic'), false,
    'last: nothing on — nothing is last');
}

/* ---- the plan dealing, in a live window ---- */
{
  const dom = new JSDOM('', { url: 'https://mathachoo.com/test/games.html',
    runScripts: 'dangerously' });
  const w = dom.window;
  w.eval(read('solve-session.js'));
  const S = w.SolveSession;
  const plan = () => S.read();
  S.begin({ subjects: { arithmetic: true, words: true },
    mathPage: 'addition-quest.html', theme: 'cars', wordMode: 'encoding' });
  deep(plan().subjects, ['numbers', 'words'],
    'plan: both subjects, registry order');
  eq(S.subjectForTurn(plan(), 0), 'numbers', 'plan: turn 0 is Numbers');
  eq(S.subjectForTurn(plan(), 1), 'words', 'plan: turn 1 is Words');
  eq(S.subjectForTurn(plan(), 2), 'numbers', 'plan: turn 2 is Numbers again');
  eq(plan().pendingWord, false, 'plan: Numbers first — no pending word turn');
  eq(S.advanceFrom('words', {}), false,
    'plan: the word page cannot hand off on Numbers\u2019 turn');
  eq(S.advanceFrom('numbers', { page: 'addition-quest.html', theme: 'cars' }),
    true, 'plan: the math Next boundary hands off to a word turn');
  eq(w.__solveForward, 'word-quest.html?theme=cars',
    'plan: the handoff forwards to the word page, carrying the ' +
    'session\u2019s world as the entry choice');
  eq(plan().turn, 1, 'plan: the turn advanced');
  const arrival = S.wordArrival('fresh');
  eq(arrival.mode, 'encoding', 'plan: the word arrival carries the mode');
  eq(arrival.snapshot, null, 'plan: the first word turn has no snapshot yet');
  eq(S.wordArrival('fresh'), null, 'plan: the arrival is consumed exactly once');
  const snap = { active: [{ id: 'cat', stage: 2 }], counters: { cat: 1 } };
  eq(S.advanceFrom('words', { snapshot: snap, theme: 'mermaids',
    wordOps: { decoding: true, encoding: true }, wordMode: 'encoding' }), true,
    'plan: the word Next boundary hands back to math');
  eq(w.__solveForward, 'addition-quest.html?theme=mermaids',
    'plan: the return goes to the math page that was left, themed');
  eq(S.advanceFrom('numbers', { page: 'addition-quest.html', theme: 'cars' }),
    true, 'plan: and the next math boundary hands off again');
  const arrival2 = S.wordArrival('decode');
  eq(arrival2.mode, 'decoding',
    'plan: the next word turn alternates the word operation');
  deep(arrival2.snapshot, snap,
    'plan: the rotation snapshot crossed the math visit intact');
  eq(S.wordArrival('placement'), null,
    'plan: a non-play scenario never consumes an arrival');
  /* A single-subject plan never hands off. */
  S.begin({ subjects: { arithmetic: false, words: true }, wordMode: 'decoding' });
  eq(plan().pendingWord, true, 'plan: Words-only Play starts on a word turn');
  eq(S.advanceFrom('words', { snapshot: snap }), false,
    'plan: a Words-only session never hands off');
  dom.window.close();
}

/* ---- the plan dealing, counting in the mix ---- */
{
  const dom = new JSDOM('', { url: 'https://mathachoo.com/test/games.html',
    runScripts: 'dangerously' });
  const w = dom.window;
  w.eval(read('solve-session.js'));
  const S = w.SolveSession;
  const plan = () => S.read();
  S.begin({ subjects: { arithmetic: true, counting: true, words: true },
    mathPage: 'addition-quest.html', theme: 'cars',
    wordMode: 'encoding', countMode: 'encoding' });
  deep(plan().subjects, ['numbers', 'counting', 'words'],
    'plan: all three subjects, registry order');
  eq(S.subjectForTurn(plan(), 0), 'numbers', 'plan: turn 0 is Numbers');
  eq(S.subjectForTurn(plan(), 1), 'counting', 'plan: turn 1 is Counting');
  eq(S.subjectForTurn(plan(), 2), 'words', 'plan: turn 2 is Words');
  eq(S.subjectForTurn(plan(), 3), 'numbers', 'plan: turn 3 is Numbers again');
  eq(plan().pendingCount, false, 'plan: Numbers first, no pending count');
  eq(S.countArrival(), null, 'plan: no counting arrival before its turn');
  eq(S.advanceFrom('counting', {}), false,
    'plan: no counting handoff on Numbers\u2019 turn');
  eq(S.advanceFrom('numbers', { page: 'addition-quest.html', theme: 'cars' }),
    true, 'plan: the math Next boundary hands off to a counting turn');
  eq(w.__solveForward, 'count-quest.html?theme=cars',
    'plan: handoff forwards to the count page, NO fragment');
  eq(plan().turn, 1, 'plan: the turn advanced to Counting');
  eq(plan().pendingCount, true, 'plan: the counting turn is pending');
  const cArrival = S.countArrival();
  eq(cArrival.mode, 'encoding', 'plan: the counting arrival carries the mode');
  eq(cArrival.snapshot, null, 'plan: no snapshot on the first counting turn');
  eq(S.countArrival(), null, 'plan: the counting arrival is consumed once');
  const csnap = { active: [{ id: '3', stage: 2 }], counters: { '3': 1 } };
  eq(S.advanceFrom('counting', { snapshot: csnap, theme: 'cars',
    countOps: { decoding: true, encoding: true }, countMode: 'encoding' }),
    true, 'plan: the counting boundary hands off to a word turn');
  eq(w.__solveForward, 'word-quest.html?theme=cars',
    'plan: the counting handoff forwards to the word page');
  deep(plan().countSnapshot, csnap, 'plan: the counting snapshot is stored');
  eq(S.advanceFrom('words', { snapshot: { active: [] }, theme: 'cars',
    wordOps: { decoding: true, encoding: true }, wordMode: 'encoding' }),
    true, 'plan: the word boundary hands back to math');
  eq(S.advanceFrom('numbers', { page: 'addition-quest.html', theme: 'cars' }),
    true, 'plan: the next math boundary hands off to counting again');
  const cArrival2 = S.countArrival();
  eq(cArrival2.mode, 'decoding', 'plan: counting turns alternate operation');
  deep(cArrival2.snapshot, csnap, 'plan: the snapshot crossed the round trip');
  /* One counting operation on: the mode sticks. */
  S.begin({ subjects: { arithmetic: true, counting: true },
    mathPage: 'addition-quest.html', theme: 'cars', countMode: 'encoding' });
  deep(plan().subjects, ['numbers', 'counting'], 'plan: two subjects');
  eq(S.advanceFrom('numbers', { page: 'addition-quest.html', theme: 'cars' }),
    true, 'plan: math hands off to counting');
  S.countArrival();
  eq(S.advanceFrom('counting', { snapshot: csnap, theme: 'cars',
    countOps: { decoding: false, encoding: true }, countMode: 'encoding' }),
    true, 'plan: counting hands back to math');
  eq(S.advanceFrom('numbers', { page: 'addition-quest.html', theme: 'cars' }),
    true, 'plan: math hands off to counting again');
  eq(S.countArrival().mode, 'encoding', 'plan: encoding only — mode sticks');
  /* A Counting-only plan starts on its turn and never hands off. */
  S.begin({ subjects: { counting: true }, countMode: 'decoding' });
  deep(plan().subjects, ['counting'], 'plan: Counting alone');
  eq(plan().pendingCount, true, 'plan: Counting-only starts on its turn');
  eq(S.countArrival().mode, 'decoding', 'plan: its arrival carries the mode');
  eq(S.advanceFrom('counting', { snapshot: csnap }), false,
    'plan: a Counting-only session never hands off');
  dom.window.close();
}

/* ---- the picker, booted whole ---- */
const html = read('games.html');
const scripts = ['profiles.js', 'word-quest-settings.js',
  'solve-session.js', 'games.js'].map(read);
const RECORD = (cats) => ({
  minSounds: 3, maxSounds: 3,
  decoding: { minSounds: 3, maxSounds: 4 },
  categories: cats,
  operations: { decoding: true, encoding: true },
  sync: { arithmetic: false, words: false, counting: false },
  numbersRanges: null,
  counting: { encoding: { lower: 0, upper: 10 },
    decoding: { lower: 0, upper: 10 } },
  countOperations: { encoding: true, decoding: true }
});
function boot(opts) {
  opts = opts || {};
  const dom = new JSDOM(html,
    { url: opts.url || 'https://mathachoo.com/test/games.html',
      runScripts: 'dangerously' });
  const w = dom.window;
  let stored = opts.storedConfig
    ? JSON.parse(JSON.stringify(opts.storedConfig)) : null;
  if (opts.cats) {
    if (!stored) stored = { version: 2 };
    stored.wordQuest = RECORD(opts.cats);
  }
  if (stored) {
    w.localStorage.setItem('quest-config:/test/:default',
      JSON.stringify(stored));
  }
  for (const src of scripts) w.eval(src);
  return dom;
}
const cards = (doc) => [...doc.querySelectorAll('article.choose-game')]
  .map((c) => c.dataset.card);
const glyphs = (doc) =>
  [...doc.querySelectorAll('.card-art-glyph')].map((t) => t.textContent);
const visibleCards = (doc) =>
  [...doc.querySelectorAll('article.choose-game')]
    .filter((c) => !c.hidden).map((c) => c.dataset.card);
const emptyState = (doc) => doc.querySelector('[data-empty-state]');
const solveSubtitleEl = (doc) =>
  doc.querySelector('[data-card="solve"] [data-solve-subtitle]');
const EMPTY_LINE = 'No games are on. Turn one on in Parental settings.';
const shapeMarks = (doc) =>
  [...doc.querySelectorAll('.card-art-shape')].map((n) => n.dataset.shape);

/* The source carries one Solve card and no second system. */
{
  eq((html.match(/data-card="solve"/g) || []).length, 1,
    'source: exactly one Solve card in games.html');
  ok(!html.includes('data-card="word-quest"'),
    'source: no separate word card');
  ok(!html.includes('data-card="addition-quest"') &&
     !html.includes('data-card="cancellation-quest"'),
    'source: the two operation cards are gone — one Solve only');
  ok(!html.includes('Listen to the chant'),
    'source: no subject copy on the picker card');
  ok(!html.includes('wq-exp-tag') && !read('games.js').includes('wq-exp-tag'),
    'source: no EXPERIMENTAL tag on the picker');
  eq(fs.existsSync(path.join(__dirname, 'word-quest-card.js')), false,
    'source: the retired per-card script is deleted, not bypassed');
  eq(fs.existsSync(path.join(__dirname, 'count-quest-card.js')), false,
    'source: the retired count-card script is deleted, not bypassed');
  ok(!html.includes('count-quest-card'), 'source: no count-card script tag');
  ok(!html.includes('data-card="count-quest"'), 'source: no count card');
  eq((html.match(/data-solve-subtitle/g) || []).length, 1,
    'source: exactly one Solve subtitle seat in games.html');
  ok(/<h2>Solve<\/h2><p data-solve-subtitle hidden><\/p>/.test(html),
    'source: the subtitle sits in Explore\u2019s seat — the <p> under the card title');
  ok(!html.includes('Puzzles with') && !read('games.js').includes('Puzzles with'),
    'source: no subtitle copy in the page or the picker wiring — the line is composed by the registry derivation alone');
  ok(read('games.js').includes('SS.solveSubtitle(enabled)'),
    'source: the picker asks the registry for the subtitle from the same enabled record that drives visibility');
  eq((html.match(/data-empty-state/g) || []).length, 1,
    'source: exactly one empty-state line in games.html');
  ok(/<p class="choose-empty" data-empty-state hidden>/.test(html),
    'source: the empty-state line ships hidden; the derivation reveals it');
  ok(read('games.js').includes('empty.hidden = visible.length !== 0'),
    'source: the line is driven by the visible set itself, no second check');
}

/* Defaults (Numbers on, Words off): Solve + Explore, digits. */
{
  const dom = boot();
  const doc = dom.window.document;
  deep(cards(doc), ['solve', 'free-play'], 'defaults: the card set');
  deep(visibleCards(doc), ['solve', 'free-play'], 'defaults: both show');
  deep(glyphs(doc), ['2', '3'], 'defaults: the art is numbers');
  eq(solveSubtitleEl(doc).textContent, 'Puzzles with numbers.',
    'defaults: the subtitle names the one enabled subject');
  eq(solveSubtitleEl(doc).hidden, false, 'defaults: the subtitle shows');
  const link = doc.querySelector('[data-card="solve"] .choose-world.cars');
  eq(link.getAttribute('href'), 'addition-quest.html?theme=cars',
    'defaults: Play enters the math page');
  eq(doc.querySelectorAll('.wq-exp-tag').length, 0,
    'defaults: no EXPERIMENTAL on the picker');
  eq(emptyState(doc).hidden, true, 'defaults: the empty line stays hidden');
  dom.window.close();
}

/* Both on: one card, mixed art, Play writes the mixing plan. */
{
  const dom = boot({ cats: { arithmetic: true, counting: true, words: true } });
  const doc = dom.window.document;
  deep(visibleCards(doc), ['solve', 'free-play'],
    'both on: Solve and Explore show — one Solve card, not two');
  eq(doc.querySelectorAll('article.choose-game:not([hidden]) h2').length, 2,
    'both on: exactly two visible cards total');
  deep(glyphs(doc), ['2', '••', 'c'], 'both on: digit, dots and letter');
  eq(solveSubtitleEl(doc).textContent, 'Puzzles with numbers, counting, and words.',
    'both on: the subtitle lists every enabled subject, Oxford-joined');
  const link = doc.querySelector('[data-card="solve"] .choose-world.cars');
  link.click();
  const plan = JSON.parse(dom.window.sessionStorage.getItem('solve-session:/test/'));
  deep(plan.subjects, ['numbers', 'counting', 'words'],
    'both on: the plan covers every enabled subject');
  eq(plan.turn, 0, 'both on: the plan starts at turn 0');
  eq(doc.querySelector('[data-card="count-quest"]'), null,
    'both on: no separate Count card — one Solve only');
  eq(emptyState(doc).hidden, true, 'both on: the empty line stays hidden');
  dom.window.close();
}

/* Words only: Solve only — no Explore — letters, word entry. */
{
  const dom = boot({ cats: { arithmetic: false, counting: false, words: true } });
  const doc = dom.window.document;
  deep(visibleCards(doc), ['solve'], 'words only: Solve shows alone');
  deep(glyphs(doc), ['a', 'c'], 'words only: the art is letters');
  eq(solveSubtitleEl(doc).textContent, 'Puzzles with words.',
    'words only: the subtitle is the one subject, plain');
  const link = doc.querySelector('[data-card="solve"] .choose-world.cars');
  ok(link.getAttribute('href').startsWith('word-quest.html'),
    'words only: Play enters the word page');
  link.click();
  const plan = JSON.parse(dom.window.sessionStorage.getItem('solve-session:/test/'));
  deep(plan.subjects, ['words'], 'words only: the plan is words alone');
  eq(plan.pendingWord, true, 'words only: the first turn is the word turn');
  eq(emptyState(doc).hidden, true, 'words only: the empty line stays hidden');
  dom.window.close();
}

/* Shapes only: Solve shows, Explore does not, the art is the drawn shape pair. Play enters the Shapes page (Stage 1) and writes a shapes-only plan whose first turn is the shapes turn. */
{
  const dom = boot({ cats: { arithmetic: false, counting: false, words: false, shapes: true } });
  const doc = dom.window.document;
  deep(visibleCards(doc), ['solve'], 'shapes only: Solve shows alone');
  deep(glyphs(doc), [], 'shapes only: no text glyphs in the art');
  deep(shapeMarks(doc), ['triangle', 'square'], 'shapes only: shape pair');
  eq(solveSubtitleEl(doc).textContent, 'Puzzles with shapes.',
    'shapes only: the subtitle names Shapes alone');
  const link = doc.querySelector('[data-card="solve"] .choose-world.cars');
  eq(link.getAttribute('href'), 'shape-quest.html?theme=cars',
    'shapes only: Play enters the Shapes page');
  link.click();
  const plan = JSON.parse(dom.window.sessionStorage.getItem('solve-session:/test/'));
  deep(plan.subjects, ['shapes'], 'shapes only: the plan is shapes alone');
  eq(plan.pendingShapes, true, 'shapes only: the first turn is the shapes turn');
  eq(emptyState(doc).hidden, true, 'shapes only: a game is visible — the empty-state line stays hidden');
  dom.window.close();
}

/* Numbers + Shapes: digit, then shape; Play enters math. */
{
  const dom = boot({ cats: { arithmetic: true, counting: false, words: false, shapes: true } });
  const doc = dom.window.document;
  deep(visibleCards(doc), ['solve', 'free-play'], 'numbers+shapes: both');
  deep(glyphs(doc), ['2'], 'numbers+shapes: the digit leads');
  deep(shapeMarks(doc), ['square'], 'numbers+shapes: shape in circle two');
  const link = doc.querySelector('[data-card="solve"] .choose-world.cars');
  eq(link.getAttribute('href'), 'addition-quest.html?theme=cars',
    'numbers+shapes: Play enters the math page');
  dom.window.close();
}

/* All three: every enabled subject's mark is present —
 * digit, letter, and the shape beside the letter. */
{
  const dom = boot({ cats: { arithmetic: true, counting: false, words: true, shapes: true } });
  const doc = dom.window.document;
  deep(visibleCards(doc), ['solve', 'free-play'], 'all three: both show');
  deep(glyphs(doc), ['2', 'c'], 'all three: digit and letter present');
  deep(shapeMarks(doc), ['square'], 'all three: the shape mark is present');
  dom.window.close();
}

/* All four on: the subtitle is the adopted full line. */
{
  const dom = boot({ cats: { arithmetic: true, counting: true, words: true, shapes: true } });
  const doc = dom.window.document;
  deep(visibleCards(doc), ['solve', 'free-play'], 'all four: both cards show');
  eq(solveSubtitleEl(doc).textContent,
    'Puzzles with numbers, counting, words, and shapes.',
    'all four: the subtitle is the full composed line');
  eq(solveSubtitleEl(doc).hidden, false, 'all four: the subtitle shows');
  dom.window.close();
}

/* Counting + Words + Shapes (no Numbers): a three-item
 * subset beyond the worked examples, composed end to end. */
{
  const dom = boot({ cats: { arithmetic: false, counting: true, words: true, shapes: true } });
  const doc = dom.window.document;
  deep(visibleCards(doc), ['solve'], 'no numbers: Solve shows alone');
  eq(solveSubtitleEl(doc).textContent,
    'Puzzles with counting, words, and shapes.',
    'no numbers: the subtitle drops Numbers and still reads whole');
  dom.window.close();
}

/* Counting + Shapes: a two-item subset beyond the worked
 * examples, composed end to end. */
{
  const dom = boot({ cats: { arithmetic: false, counting: true, words: false, shapes: true } });
  const doc = dom.window.document;
  deep(visibleCards(doc), ['solve'], 'counting+shapes: Solve shows alone');
  eq(solveSubtitleEl(doc).textContent, 'Puzzles with counting and shapes.',
    'counting+shapes: the subtitle joins the pair with "and"');
  dom.window.close();
}

/* Counting only: Solve shows with the dot marks, Explore
 * does not, and Play enters the count page through the one
 * Solve card (Matt, 2026-12-30); no Count card of its own. */
{
  const dom = boot({ cats: { arithmetic: false, counting: true, words: false } });
  const doc = dom.window.document;
  deep(visibleCards(doc), ['solve'], 'counting only: Solve shows alone');
  deep(glyphs(doc), ['•', '••'], 'counting only: the art is counting dots');
  eq(solveSubtitleEl(doc).textContent, 'Puzzles with counting.',
    'counting only: the subtitle names Counting alone');
  const link = doc.querySelector('[data-card="solve"] .choose-world.cars');
  eq(link.getAttribute('href'), 'count-quest.html?theme=cars',
    'counting only: Play enters the count page, no fragment');
  link.click();
  const plan = JSON.parse(dom.window.sessionStorage.getItem('solve-session:/test/'));
  deep(plan.subjects, ['counting'], 'counting only: the plan is counting');
  eq(plan.pendingCount, true, 'counting only: the first turn is counting');
  eq(doc.querySelector('[data-card="count-quest"]'), null,
    'counting only: still no separate Count card');
  eq(emptyState(doc).hidden, true, 'counting only: the empty line hides');
  dom.window.close();
}

/* Both off: an empty, intact picker — and the one derived
 * line that says so (Matt, 2026-12-29). */
{
  const dom = boot({ cats: { arithmetic: false, counting: false, words: false } });
  const doc = dom.window.document;
  deep(visibleCards(doc), [], 'both off: neither card shows');
  ok(doc.querySelector('#games .home-welcome h1'),
    'both off: the picker page itself still renders');
  eq(emptyState(doc).hidden, false, 'both off: the empty-state line shows');
  eq(emptyState(doc).textContent, EMPTY_LINE, 'both off: the one line');
  dom.window.close();
}

/* The modes are the parents' game toggles, the picker's
 * second input: Numbers on with Explore off shows Solve
 * alone (Matt's example). */
{
  const dom = boot({ cats: { arithmetic: true, counting: false, words: false },
    storedConfig: { version: 2,
      operations: { addition: true, cancellation: true },
      modes: { guided: true, free: false } } });
  const doc = dom.window.document;
  deep(visibleCards(doc), ['solve'],
    'explore toggled off: Solve alone shows though Numbers is on');
  eq(emptyState(doc).hidden, true,
    'explore toggled off: a game is visible — the empty-state line stays hidden');
  dom.window.close();
}

/* A persisted record with both games toggled off (the guards
 * make it unreachable from the panel, but a record can still
 * arrive holding it) shows neither card, and the empty-state
 * line backstops it. */
{
  const dom = boot({ cats: { arithmetic: true, counting: true, words: true },
    storedConfig: { version: 2,
      operations: { addition: true, cancellation: true },
      modes: { guided: false, free: false } } });
  const doc = dom.window.document;
  deep(visibleCards(doc), [], 'both games off: neither card shows');
  eq(emptyState(doc).hidden, false, 'both games off: the empty line shows');
  dom.window.close();
}

/* The reported defect, pinned end to end: a both-off record
 * whose toggles say both games on shows NEITHER card — the
 * subjects gate the toggles, never the reverse. */
{
  const dom = boot({ cats: { numbers: false, words: false },
    storedConfig: { version: 2,
      operations: { addition: true, cancellation: true },
      modes: { guided: true, free: true } } });
  const doc = dom.window.document;
  deep(visibleCards(doc), [], 'both subjects off: neither card shows');
  eq(emptyState(doc).hidden, false, 'both subjects off: the empty line shows');
  dom.window.close();
}

/* Words only with Solve toggled off: nothing shows — the
 * Words-only guard keeps this unreachable from settings. */
{
  const dom = boot({ cats: { arithmetic: false, counting: false, words: true },
    storedConfig: { version: 2,
      operations: { addition: true, cancellation: true },
      modes: { guided: false, free: true } } });
  const doc = dom.window.document;
  deep(visibleCards(doc), [], 'words only, Solve off: neither card shows');
  eq(emptyState(doc).hidden, false, 'words only, Solve off: empty line');
  dom.window.close();
}

/* Cancellation only: Play enters the cancellation page. */
{
  const dom = boot({ cats: { arithmetic: true, counting: false, words: false },
    storedConfig: { version: 2,
      operations: { addition: false, cancellation: true },
      modes: { guided: true, free: true } } });
  const doc = dom.window.document;
  eq(emptyState(doc).hidden, true, 'cancellation only: the empty line hides');
  const link = doc.querySelector('[data-card="solve"] .choose-world.cars');
  eq(link.getAttribute('href'), 'cancellation-quest.html?theme=cars',
    'cancellation only: Play enters the enabled operation\u2019s page');
  dom.window.close();
}

/* The state-link fragment records direct entry, and only that. */
{
  const dom = boot({ url: 'https://mathachoo.com/test/games.html#wordQuest=session' });
  eq(dom.window.sessionStorage.getItem('mathachoo:entered:/test/'), '1',
    'fragment: the arrival is recorded as direct entry');
  dom.window.close();
  const plain = boot();
  eq(plain.window.sessionStorage.getItem('mathachoo:entered:/test/'), null,
    'no fragment: no entry marker is written');
  plain.window.close();
}

/* The counting twin of that fragment records the same
 * marker, now from games.js (it lived in the retired card). */
{
  const dom = boot({ url: 'https://mathachoo.com/test/games.html#countQuest=session' });
  eq(dom.window.sessionStorage.getItem('mathachoo:entered:/test/'), '1',
    'count fragment: the arrival is recorded as direct entry');
  dom.window.close();
}

console.log(`unified-solve: ${checks} checks passed`);
