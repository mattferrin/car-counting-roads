'use strict';
/* The Subjects row and the Games list in Parental Settings
 * (split from word-quest-settings.test.cjs at the size cap,
 * the word-quest-settings-harmony.test.cjs precedent): the
 * subject chips render from the capability registry's declared
 * subjects (Numbers / Words / Shapes); the Games list below
 * carries the parents' own per-game toggles (the config's
 * modes) over eligibility derived from the same registry —
 * an unavailable game dulls, names what it needs, and cannot
 * be turned on, its stored toggle a curtain that returns with
 * its subjects; the last on-and-available game refuses to
 * turn off at its toggle, and a subject turn-off that would
 * empty play over the toggles refuses at the subject toggle;
 * an arrived both-off record derives honestly, the last
 * enabled subject refuses to turn off at either toggle
 * surface, and a subject declared later joins by declaration
 * alone.
 * Run: NODE_PATH=<jsdom> node word-quest-settings-games.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
/* Objects returned by the page live in the jsdom realm; the JSON
 * round-trip brings them into this realm for deep comparison. */
const deep = (a, b, m) => {
  assert.deepEqual(JSON.parse(JSON.stringify(a)), b, m); checks++;
};
const ok = (v, m) => { assert.ok(v, m); checks++; };

const { boot, CONFIG, FULL_DEFAULTS } =
  require('./test-helpers/word-quest-settings-harness.cjs');

(async () => {
  /* ---- the Subjects row and the derived Games list ---- */
  {
    const dom = boot('https://mathachoo.com/test/index.html',
      { seedConfig: CONFIG });
    const doc = dom.window.document;
    const storedModes = () => JSON.parse(dom.window.localStorage
      .getItem('quest-config:/test/:default')).modes;
    const chip = (id) => doc.querySelector(`[data-subject-chip="${id}"]`);
    const gameState = (id) =>
      doc.querySelector(`[data-game-row="${id}"] [data-game-state]`).textContent;
    const gameRow = (id) => doc.querySelector(`[data-game-row="${id}"]`);
    /* The row renders one chip per declared subject — Shapes
     * included, by its registry declaration alone. */
    deep([...doc.querySelectorAll('[data-subject-chip]')]
      .map((c) => c.dataset.subjectChip),
      ['arithmetic', 'counting', 'words', 'shapes'],
      'subjects row: one chip per declared subject, Shapes by declaration');
    eq(chip('arithmetic').getAttribute('aria-pressed'), 'true',
      'subjects row: Arithmetic starts on');
    eq(chip('counting').getAttribute('aria-pressed'), 'true',
      'subjects row: Counting starts on');
    eq(chip('words').getAttribute('aria-pressed'), 'false',
      'subjects row: Words starts off');
    eq(chip('shapes').getAttribute('aria-pressed'), 'false',
      'subjects row: Shapes starts off');
    /* The per-game toggles are back (Matt, 2026-12-29):
     * one switch per game row, the panel's own switch
     * control, both on by default. */
    eq(doc.querySelectorAll('[data-game-toggle]').length, 2,
      'games list: one toggle per game');
    eq(doc.querySelector('[data-game-toggle="solve"]').checked, true,
      'games list: Solve toggled on by default');
    eq(doc.querySelector('[data-game-toggle="explore"]').checked, true,
      'games list: Explore toggled on by default');
    eq(doc.querySelectorAll('[data-mode]').length, 0,
      'games list: the toggles are the games\u2019 own, not mode aliases');
    /* Defaults: both games On, and merely rendering the list
     * writes nothing — the modes in the record are the
     * parents' stored toggles, not a render's output. */
    eq(gameState('solve'), 'On', 'games list: Solve On by default');
    eq(gameState('explore'), 'On', 'games list: Explore On by default');
    deep(storedModes(), { guided: true, free: true },
      'games list: the stored toggles stand as the parents left them');
    /* Words only: the chip drives the same category as the
     * card master; Explore dulls and names what it needs in
     * settings, its toggle disabled but holding its stored
     * on (a curtain), while Solve stays On. */
    chip('words').click();
    chip('arithmetic').click();
    chip('counting').click();
    eq(gameState('explore'), 'Needs Arithmetic',
      'words only: Explore is labelled with its missing subject');
    ok(gameRow('explore').classList.contains('parent-game-off'),
      'words only: the Explore row is dulled in settings');
    eq(doc.querySelector('[data-game-toggle="explore"]').disabled, true,
      'words only: an unavailable game cannot be turned on');
    eq(doc.querySelector('[data-game-toggle="explore"]').checked, true,
      'words only: the stored toggle is kept under the unavailability');
    eq(gameState('solve'), 'On', 'words only: Solve stays On');
    deep(storedModes(), { guided: true, free: true },
      'words only: a subject change never rewrites the game toggles');
    eq(doc.querySelector('[data-cat-toggle="arithmetic"]').checked, false,
      'words only: the card master mirrors the chip');
    /* The refusal note is ONE element for the whole row, on
     * its own line under the chips — never inside a chip, so
     * showing it cannot change any chip's size (Matt,
     * 2026-12-29: it rendered inside the Shapes chip and
     * inflated it). The chips themselves sit in one grid of
     * equal cells (the layout contract is CSS; pinned below
     * from the sheet, and verified geometrically in a real
     * browser at phone width). */
    eq(doc.querySelectorAll('[data-chip-note]').length, 1,
      'subjects row: exactly one refusal note');
    ok(!doc.querySelector('[data-subject-chip] [data-chip-note]'),
      'subjects row: the note is inside no chip');
    const sheet = fs.readFileSync(
      path.join(__dirname, 'counting-worlds.css'), 'utf8');
    ok(sheet.includes('.parent-subject-chips{display:grid;' +
      'grid-template-columns:repeat(auto-fill,minmax(88px,1fr))'),
      'subjects row: one grid of equal-width cells, wrapping into the same cells');
    ok(sheet.includes('.parent-chip-note{grid-column:1/-1'),
      'subjects row: the note spans its own line under the chips');
    /* The last subject cannot be turned off: with Words the
     * only subject on, its chip refuses and the row note says
     * so; the record never changes. */
    chip('words').click();
    eq(gameState('solve'), 'On', 'last subject: the refusal changes nothing');
    eq(chip('words').getAttribute('aria-pressed'), 'true',
      'last subject: the chip stays on');
    eq(doc.querySelector('[data-chip-note]').hidden, false,
      'last subject: the reason shows under the row');
    eq(doc.querySelector('[data-chip-note]').textContent,
      'One subject stays on.', 'last subject: the note copy');
    dom.window.close();
  }

  /* ---- the game toggles: Matt's examples, end to end ---- */
  {
    const dom = boot('https://mathachoo.com/test/index.html',
      { seedConfig: CONFIG });
    const doc = dom.window.document;
    const storedModes = () => JSON.parse(dom.window.localStorage
      .getItem('quest-config:/test/:default')).modes;
    const gameState = (id) =>
      doc.querySelector(`[data-game-row="${id}"] [data-game-state]`).textContent;
    const gameRow = (id) => doc.querySelector(`[data-game-row="${id}"]`);
    const toggle = (id) => doc.querySelector(`[data-game-toggle="${id}"]`);
    const chip = (id) => doc.querySelector(`[data-subject-chip="${id}"]`);
    /* Numbers on: Explore off, Solve stays — the toggle is a
     * real stored choice, and the row reads Off, not Needs. */
    toggle('explore').click();
    deep(storedModes(), { guided: true, free: false },
      'games: Explore off is the parents\u2019 stored choice');
    eq(gameState('explore'), 'Off',
      'games: an available game turned off reads Off');
    ok(gameRow('explore').classList.contains('parent-game-off'),
      'games: the turned-off row dulls');
    eq(gameState('solve'), 'On', 'games: Solve stays on');
    /* Solve is now the last game on: its turn-off is refused
     * at its own toggle, with the reason beside it, and the
     * record never changes. */
    toggle('solve').click();
    eq(toggle('solve').checked, true,
      'last game: the refusal leaves the toggle on');
    deep(storedModes(), { guided: true, free: false },
      'last game: the refusal changes nothing in the record');
    eq(doc.querySelector('[data-game-note="solve"]').hidden, false,
      'last game: the reason shows at the Solve toggle');
    eq(doc.querySelector('[data-game-note="solve"]').textContent,
      'One game stays on.', 'last game: the note copy');
    /* With Explore back on, Solve turns off normally — and
     * then Explore holds the floor the same way. */
    toggle('explore').click();
    toggle('solve').click();
    deep(storedModes(), { guided: false, free: true },
      'games: Solve off once another game is on');
    eq(gameState('solve'), 'Off', 'games: Solve reads Off');
    toggle('explore').click();
    eq(toggle('explore').checked, true,
      'last game: Explore now holds the floor — its off is refused');
    eq(doc.querySelector('[data-game-note="explore"]').hidden, false,
      'last game: the reason shows at the Explore toggle');
    /* The curtain: Explore turned off, then its subject goes
     * away and returns — the game comes back OFF, as the
     * parent left it, its toggle live again. */
    toggle('solve').click();
    toggle('explore').click();
    deep(storedModes(), { guided: true, free: false },
      'curtain: Explore off again, Solve back on');
    chip('words').click();
    chip('arithmetic').click();
    eq(toggle('explore').disabled, true,
      'curtain: Arithmetic off — Explore is unavailable');
    chip('arithmetic').click();
    eq(toggle('explore').disabled, false,
      'curtain: Numbers back — the toggle is live again');
    eq(toggle('explore').checked, false,
      'curtain: the stored off survived the subject\u2019s absence');
    eq(gameState('explore'), 'Off',
      'curtain: Explore returns Off, as the parent left it');
    dom.window.close();
  }

  /* Words only: Explore is unavailable, so Solve has to be
   * on — its toggle-off is refused with the note (Matt's
   * exact case). */
  {
    const wordsOnly = JSON.parse(JSON.stringify(CONFIG));
    wordsOnly.wordQuest = JSON.parse(JSON.stringify(FULL_DEFAULTS));
    wordsOnly.wordQuest.categories =
      { arithmetic: false, counting: false, words: true, shapes: false };
    const dom = boot('https://mathachoo.com/test/index.html',
      { seedConfig: wordsOnly });
    const doc = dom.window.document;
    const toggle = (id) => doc.querySelector(`[data-game-toggle="${id}"]`);
    toggle('solve').click();
    eq(toggle('solve').checked, true,
      'words only: Solve has to be on — its off is refused');
    eq(doc.querySelector('[data-game-note="solve"]').hidden, false,
      'words only: the reason shows at the Solve toggle');
    dom.window.close();
  }

  /* ---- the cross-layer guard: a subject change that would
   * empty play over the game toggles is refused at the
   * subject toggle, at both of its surfaces ---- */
  {
    const dom = boot('https://mathachoo.com/test/index.html',
      { seedConfig: CONFIG });
    const doc = dom.window.document;
    const S = dom.window.WordQuestSettings;
    const storedModes = () => JSON.parse(dom.window.localStorage
      .getItem('quest-config:/test/:default')).modes;
    const chip = (id) => doc.querySelector(`[data-subject-chip="${id}"]`);
    /* Numbers+Words on; Solve toggled off, Explore on. Numbers
     * is now the subject keeping the only on game in play. */
    chip('words').click();
    doc.querySelector('[data-game-toggle="solve"]').click();
    deep(storedModes(), { guided: false, free: true },
      'cross-layer setup: Solve off, Explore on');
    chip('arithmetic').click();
    eq(S.read().categories.arithmetic, true,
      'cross-layer: Arithmetic off would empty play — refused at the chip');
    eq(doc.querySelector('[data-chip-note]').hidden, false,
      'cross-layer: the reason shows under the subjects row');
    eq(doc.querySelector('[data-chip-note]').textContent,
      'One game stays on.', 'cross-layer: the note names the game guard');
    const master = doc.querySelector('[data-cat-toggle="arithmetic"]');
    master.click();
    eq(master.checked, true,
      'cross-layer: the card master refuses the same way');
    eq(S.read().categories.arithmetic, true,
      'cross-layer: the record never changes');
    eq(doc.querySelector('[data-cat-note="arithmetic"]').textContent,
      'One game stays on.', 'cross-layer: the card note names the game guard');
    /* Solve back on, Words off is fine (Arithmetic still
     * serves Explore); Arithmetic off is fine too — Counting
     * keeps Solve in play. After both, Counting is the last
     * subject and the subject guard takes over, with its own
     * note back in place. */
    doc.querySelector('[data-game-toggle="solve"]').click();
    chip('words').click();
    eq(S.read().categories.words, false,
      'cross-layer: Words off empties nothing — allowed');
    chip('arithmetic').click();
    eq(S.read().categories.arithmetic, false,
      'cross-layer: Arithmetic off — Counting keeps Solve in play');
    chip('counting').click();
    eq(S.read().categories.counting, true,
      'cross-layer: then the last-subject guard holds Counting');
    eq(doc.querySelector('[data-chip-note]').textContent,
      'One subject stays on.', 'cross-layer: the subject note is restored');
    dom.window.close();
  }

  /* An ARRIVED both-off record (an older save, a state link)
   * still derives honestly in settings — the guard governs
   * toggling, not what a stored record may say. */
  {
    const bothOff = JSON.parse(JSON.stringify(CONFIG));
    bothOff.wordQuest = JSON.parse(JSON.stringify(FULL_DEFAULTS));
    bothOff.wordQuest.categories =
      { arithmetic: false, counting: false, words: false, shapes: false };
    const dom = boot('https://mathachoo.com/test/index.html',
      { seedConfig: bothOff });
    const doc = dom.window.document;
    const storedModes = () => JSON.parse(dom.window.localStorage
      .getItem('quest-config:/test/:default')).modes;
    const gameState = (id) =>
      doc.querySelector(`[data-game-row="${id}"] [data-game-state]`).textContent;
    eq(gameState('solve'), 'Needs Arithmetic, Counting, Words or Shapes',
      'both off: Solve names every missing subject, generated from its declaration');
    eq(doc.querySelector('.parent-independent').hidden, true,
      'both off: independent answers hide with Solve');
    deep(storedModes(), { guided: true, free: true },
      'both off: the game toggles stand as stored — no derivation rewrites them');
    doc.querySelector('[data-subject-chip="arithmetic"]').click();
    eq(doc.querySelector('.parent-independent').hidden, false,
      'arithmetic back on: independent answers return with Solve');
    dom.window.close();
  }

  /* A Shapes-only record: Solve is ON and bright — Shapes is
   * part of Solve (Matt, 2026-12-29) — while Explore, which
   * does not declare Shapes, still names what it needs. */
  {
    const shapesOnly = JSON.parse(JSON.stringify(CONFIG));
    shapesOnly.wordQuest = JSON.parse(JSON.stringify(FULL_DEFAULTS));
    shapesOnly.wordQuest.categories =
      { arithmetic: false, counting: false, words: false, shapes: true };
    const dom = boot('https://mathachoo.com/test/index.html',
      { seedConfig: shapesOnly });
    const doc = dom.window.document;
    const gameState = (id) =>
      doc.querySelector(`[data-game-row="${id}"] [data-game-state]`).textContent;
    const gameRow = (id) => doc.querySelector(`[data-game-row="${id}"]`);
    eq(gameState('solve'), 'On',
      'shapes only: Solve derives On from the Shapes declaration');
    ok(!gameRow('solve').classList.contains('parent-game-off'),
      'shapes only: the Solve row is bright, not dulled');
    eq(gameState('explore'), 'Needs Arithmetic',
      'shapes only: Explore still names its missing subject');
    ok(gameRow('explore').classList.contains('parent-game-off'),
      'shapes only: the Explore row is dulled');
    eq(doc.querySelector('[data-game-toggle="explore"]').disabled, true,
      'shapes only: Explore cannot be turned on without Arithmetic');
    eq(doc.querySelector('[data-game-toggle="solve"]').disabled, false,
      'shapes only: Solve\u2019s toggle is live — Shapes makes it available');
    dom.window.close();
  }

  /* ---- the last-subject guard, at both toggle surfaces ---- */
  {
    const dom = boot('https://mathachoo.com/test/index.html',
      { seedConfig: CONFIG });
    const doc = dom.window.document;
    const S = dom.window.WordQuestSettings;
    const chip = (id) => doc.querySelector(`[data-subject-chip="${id}"]`);
    /* Counting off first, so Arithmetic is the only subject
     * on: its chip refuses. */
    chip('counting').click();
    eq(S.read().categories.counting, false,
      'guard: Counting off while Arithmetic is on — independent');
    chip('arithmetic').click();
    eq(S.read().categories.arithmetic, true,
      'guard: the last subject stays on (chip)');
    eq(doc.querySelector('[data-chip-note]').hidden, false,
      'guard: the row note shows under the chips');
    /* Its card master refuses the same way, at the card. */
    const master = doc.querySelector('[data-cat-toggle="arithmetic"]');
    master.click();
    eq(master.checked, true, 'guard: the card master stays checked');
    eq(S.read().categories.arithmetic, true,
      'guard: the last subject stays on (card master)');
    eq(doc.querySelector('[data-cat-note="arithmetic"]').hidden, false,
      'guard: the card note shows at the card');
    /* With a second subject on, turning one off works and the
     * refusal note clears. */
    chip('words').click();
    chip('arithmetic').click();
    eq(S.read().categories.arithmetic, false,
      'guard: two on — one turns off normally');
    eq(doc.querySelector('[data-chip-note]').hidden, true,
      'guard: a successful change clears the note');
    /* Shapes counts as a subject like any other: it toggles
     * freely, holds the floor for Numbers, and is itself
     * refused as the last subject on. */
    chip('arithmetic').click();
    chip('words').click();
    chip('shapes').click();
    eq(S.read().categories.shapes, true, 'guard: Shapes turns on');
    chip('arithmetic').click();
    eq(S.read().categories.arithmetic, false,
      'guard: with Shapes on, Arithmetic turns off normally');
    chip('shapes').click();
    eq(S.read().categories.shapes, true,
      'guard: Shapes as the last subject is refused too');
    eq(doc.querySelector('[data-chip-note]').hidden, false,
      'guard: the refusal shows under the row');
    dom.window.close();
  }

  /* A subject declared later joins the surface by declaration
   * alone: chip, persisted category, no settings-code change. */
  {
    const dom = boot('https://mathachoo.com/test/index.html',
      { seedConfig: CONFIG, extendMeta: [{ id: 'colors', title: 'Colors', glyphs: null }] });
    const doc = dom.window.document;
    const chip = doc.querySelector('[data-subject-chip="colors"]');
    ok(chip, 'declared later: the new subject renders a chip');
    eq(chip.getAttribute('aria-pressed'), 'false',
      'declared later: the new subject starts off');
    chip.click();
    eq(dom.window.WordQuestSettings.read().categories.colors, true,
      'declared later: toggling the chip persists its category');
    dom.window.close();
  }

  console.log(`word-quest-settings-games: ${checks} checks passed`);
})().catch((e) => { console.error(e); process.exit(1); });
