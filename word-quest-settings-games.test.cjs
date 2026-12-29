'use strict';
/* The Subjects row and the derived Games list in Parental
 * Settings (split from word-quest-settings.test.cjs at the size
 * cap, the word-quest-settings-harmony.test.cjs precedent): the
 * subject chips render from the capability registry's declared
 * subjects (Numbers / Words / Shapes), the Games list below is
 * pure derived status with no per-game toggles, the modes mirror
 * follows the subjects, an arrived both-off record derives
 * honestly, the last enabled subject refuses to turn off at
 * either toggle surface, and a subject declared later joins by
 * declaration alone.
 * Run: NODE_PATH=<jsdom> node word-quest-settings-games.test.cjs */
const assert = require('node:assert/strict');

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
      .map((c) => c.dataset.subjectChip), ['numbers', 'words', 'shapes'],
      'subjects row: one chip per declared subject, Shapes by declaration');
    eq(chip('numbers').getAttribute('aria-pressed'), 'true',
      'subjects row: Numbers starts on');
    eq(chip('words').getAttribute('aria-pressed'), 'false',
      'subjects row: Words starts off');
    eq(chip('shapes').getAttribute('aria-pressed'), 'false',
      'subjects row: Shapes starts off');
    /* No per-game toggles remain anywhere in the panel. */
    eq(doc.querySelectorAll('[data-mode]').length, 0,
      'games list: the per-game toggles are gone');
    /* Defaults: both games derived On; the modes mirror agrees. */
    eq(gameState('solve'), 'On', 'games list: Solve derived On');
    eq(gameState('explore'), 'On', 'games list: Explore derived On');
    deep(storedModes(), { guided: true, free: true },
      'games list: the derived modes mirror is persisted');
    /* Words only: the chip drives the same category as the
     * card master; Explore dulls and names what it needs in
     * settings, while Solve stays On. */
    chip('words').click();
    chip('numbers').click();
    eq(gameState('explore'), 'Needs Numbers',
      'words only: Explore is labelled with its missing subject');
    ok(gameRow('explore').classList.contains('parent-game-off'),
      'words only: the Explore row is dulled in settings');
    eq(gameState('solve'), 'On', 'words only: Solve stays On');
    deep(storedModes(), { guided: true, free: false },
      'words only: the modes mirror follows the subjects');
    eq(doc.querySelector('[data-cat-toggle="numbers"]').checked, false,
      'words only: the card master mirrors the chip');
    /* The last subject cannot be turned off: with Words the
     * only subject on, its chip refuses and says so at the
     * chip itself; the record never changes. */
    chip('words').click();
    eq(gameState('solve'), 'On', 'last subject: the refusal changes nothing');
    eq(chip('words').getAttribute('aria-pressed'), 'true',
      'last subject: the chip stays on');
    eq(doc.querySelector('[data-chip-note="words"]').hidden, false,
      'last subject: the reason shows at the chip');
    eq(doc.querySelector('[data-chip-note="words"]').textContent,
      'One subject stays on.', 'last subject: the note copy');
    dom.window.close();
  }

  /* An ARRIVED both-off record (an older save, a state link)
   * still derives honestly in settings — the guard governs
   * toggling, not what a stored record may say. */
  {
    const bothOff = JSON.parse(JSON.stringify(CONFIG));
    bothOff.wordQuest = JSON.parse(JSON.stringify(FULL_DEFAULTS));
    bothOff.wordQuest.categories =
      { numbers: false, words: false, shapes: false };
    const dom = boot('https://mathachoo.com/test/index.html',
      { seedConfig: bothOff });
    const doc = dom.window.document;
    const storedModes = () => JSON.parse(dom.window.localStorage
      .getItem('quest-config:/test/:default')).modes;
    const gameState = (id) =>
      doc.querySelector(`[data-game-row="${id}"] [data-game-state]`).textContent;
    eq(gameState('solve'), 'Needs Numbers or Words',
      'both off: Solve names every missing subject');
    eq(doc.querySelector('.parent-independent').hidden, true,
      'both off: independent answers hide with Solve');
    deep(storedModes(), { guided: false, free: false },
      'both off: the modes mirror is fully derived off');
    doc.querySelector('[data-subject-chip="numbers"]').click();
    eq(doc.querySelector('.parent-independent').hidden, false,
      'numbers back on: independent answers return with Solve');
    dom.window.close();
  }

  /* ---- the last-subject guard, at both toggle surfaces ---- */
  {
    const dom = boot('https://mathachoo.com/test/index.html',
      { seedConfig: CONFIG });
    const doc = dom.window.document;
    const S = dom.window.WordQuestSettings;
    const chip = (id) => doc.querySelector(`[data-subject-chip="${id}"]`);
    /* Numbers is the only subject on: its chip refuses. */
    chip('numbers').click();
    eq(S.read().categories.numbers, true,
      'guard: the last subject stays on (chip)');
    eq(doc.querySelector('[data-chip-note="numbers"]').hidden, false,
      'guard: the chip note shows at the chip');
    /* Its card master refuses the same way, at the card. */
    const master = doc.querySelector('[data-cat-toggle="numbers"]');
    master.click();
    eq(master.checked, true, 'guard: the card master stays checked');
    eq(S.read().categories.numbers, true,
      'guard: the last subject stays on (card master)');
    eq(doc.querySelector('[data-cat-note="numbers"]').hidden, false,
      'guard: the card note shows at the card');
    /* With a second subject on, turning one off works and the
     * refusal note clears. */
    chip('words').click();
    chip('numbers').click();
    eq(S.read().categories.numbers, false,
      'guard: two on — one turns off normally');
    eq(doc.querySelector('[data-chip-note="numbers"]').hidden, true,
      'guard: a successful change clears the note');
    /* Shapes counts as a subject like any other: it toggles
     * freely, holds the floor for Numbers, and is itself
     * refused as the last subject on. */
    chip('numbers').click();
    chip('words').click();
    chip('shapes').click();
    eq(S.read().categories.shapes, true, 'guard: Shapes turns on');
    chip('numbers').click();
    eq(S.read().categories.numbers, false,
      'guard: with Shapes on, Numbers turns off normally');
    chip('shapes').click();
    eq(S.read().categories.shapes, true,
      'guard: Shapes as the last subject is refused too');
    eq(doc.querySelector('[data-chip-note="shapes"]').hidden, false,
      'guard: the refusal shows at the Shapes chip');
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
