'use strict';
/* The unified toggle-group contract (Matt, 2026-12-29): every
 * level of Parental Settings — subjects, games, and the
 * operations inside each subject — is the same kind of group,
 * rendered and enforced by the one mechanism (the UI kit's
 * toggle group for operations; the registry derivations for
 * subjects and games). Pins:
 *  - the fixture-item property: an item added to a group's
 *    declaration gets its toggle, its generated off line, its
 *    place in the at-least-one guard and its notice in the
 *    shared colour class, with no new settings code;
 *  - the notice colour: ONE theme token (--mh-notice-ink),
 *    the harmony palette's reward ink, used by every refusal
 *    note class and by no other element;
 *  - the legacy migration: a stored Numbers on/off record
 *    becomes Arithmetic and Counting with the same value, so
 *    no parent's effective setup changes silently;
 *  - the four-subject registry and the Explore declaration
 *    (Arithmetic only — free play operates on numbers;
 *    quantity-only play is Count Solve's own card).
 * Run: NODE_PATH=<jsdom> node settings-groups.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const { boot, card, CONFIG, FULL_DEFAULTS, WORDS_ON_RECORD } =
  require('./test-helpers/word-quest-settings-harness.cjs');
const SS = require('./solve-session.js');

/* ---- the registry after the split ---- */
{
  eq(SS.subjectMeta().map((m) => m.id).join(','),
    'arithmetic,counting,words,shapes',
    'registry: four subjects — Arithmetic, Counting, Words, Shapes');
  const solve = SS.GAMES.find((g) => g.id === 'solve');
  const explore = SS.GAMES.find((g) => g.id === 'explore');
  eq(solve.subjects.join(','), 'arithmetic,counting,words,shapes',
    'registry: Solve declares all four subjects');
  eq(explore.subjects.join(','), 'arithmetic',
    'registry: Explore declares Arithmetic only — free play ' +
    'operates on numbers; quantities alone are Count Solve');
}

/* ---- the fixture-item property, on a bare kit group ---- */
{
  const dom = new JSDOM('<!DOCTYPE html><body></body>',
    { url: 'https://mathachoo.com/test/index.html', runScripts: 'dangerously' });
  const w = dom.window;
  w.eval(read('settings-ui-kit.js'));
  const doc = w.document;
  const kit = w.SettingsUIKit.create({
    document: doc, read: () => ({}), config: () => ({}), write: () => {},
    QuestProfiles: null, refresh: () => {}, fieldset: doc.body });
  const state = { alpha: true, beta: true };
  const group = kit.createToggleGroup({ noteText: 'One part stays on.' });
  const host = doc.createElement('div');
  for (const id of ['alpha', 'beta']) {
    const item = group.addItem({ id, label: 'Part ' + id,
      isOn: () => state[id], setOn: (on) => { state[id] = on; } });
    const section = doc.createElement('section');
    const row = doc.createElement('div');
    const input = doc.createElement('input');
    input.type = 'checkbox';
    input.checked = true;
    input.setAttribute('data-op-toggle', id);
    row.appendChild(input);
    section.appendChild(row);
    group.chrome(item, section, row);
    group.bind(input, item);
    host.appendChild(section);
  }
  doc.body.appendChild(host);
  group.render();
  const toggle = (id) => host.querySelector(`[data-op-toggle="${id}"]`);
  const off = (id) => host.querySelector(`[data-op-off="${id}"]`);
  const note = (id) => host.querySelector(`[data-group-note="${id}"]`);
  ok(toggle('alpha') && off('alpha') && note('alpha'),
    'fixture: a declared item renders toggle, off line and note — no new code');
  ok(off('alpha').classList.contains('parent-op-off'),
    'fixture: the off line carries the shared off-line class');
  ok(note('alpha').classList.contains('parent-group-note'),
    'fixture: the note carries the one shared notice class');
  toggle('alpha').click();
  eq(state.alpha, false, 'fixture: the item turns off while a sibling is on');
  eq(off('alpha').hidden, false, 'fixture: the off line shows');
  eq(off('alpha').textContent,
    'Part alpha off — hidden in play. Progress kept.',
    'fixture: the off line is generated from the declaration label');
  toggle('beta').click();
  eq(state.beta, true, 'fixture: the last item on refuses to turn off');
  eq(toggle('beta').checked, true, 'fixture: the refused switch reverts on');
  eq(note('beta').hidden, false, 'fixture: the refusal note shows at the toggle');
  eq(note('beta').textContent, 'One part stays on.',
    'fixture: the note is the group\u2019s declared wording');
  dom.window.close();
}

/* ---- range copy is declaration-driven (Matt, 2026-12-29) ----
 * A cloned range carries an explanation only when its own
 * subject's declaration supplies one: Arithmetic's
 * range-contract text lived in the template fieldset and
 * leaked into Counting's selectors by cloning alone. */
{
  const dom = new JSDOM('<!DOCTYPE html><body></body>',
    { url: 'https://mathachoo.com/test/index.html', runScripts: 'dangerously' });
  const w = dom.window;
  w.eval(read('settings-ui-kit.js'));
  const doc = w.document;
  const kit = w.SettingsUIKit.create({
    document: doc, read: () => ({}), config: () => ({}), write: () => {},
    QuestProfiles: null, refresh: () => {}, fieldset: doc.body });
  const tpl = doc.createElement('fieldset');
  tpl.innerHTML = '<legend>Numbers they\u2019ll see</legend>' +
    '<p data-range-explanation>Template explanation.</p>' +
    '<div data-range-line></div><p class="parent-range-examples"></p>';
  const withText = kit.cloneRange(tpl, 'fixa',
    { explanation: 'Fixture subject words.' });
  eq(withText.querySelector('[data-range-explanation]').textContent,
    'Fixture subject words.',
    'range copy: a declaration\u2019s explanation is the clone\u2019s');
  const clean = kit.cloneRange(tpl, 'fixb', { explanation: null });
  ok(!clean.querySelector('[data-range-explanation]'),
    'range copy: a declaration with no explanation clones clean');
  ok(!clean.textContent.includes('Fixture subject words.'),
    'range copy: one subject\u2019s explanation never appears in another\u2019s clone');
  ok(!clean.textContent.includes('Template explanation.'),
    'range copy: the template\u2019s explanation is not inherited');
  const undeclared = kit.cloneRange(tpl, 'fixc');
  ok(!undeclared.querySelector('[data-range-explanation]'),
    'range copy: no declaration, no explanation — leaking requires declaring');
  dom.window.close();
}

/* ---- the one notice colour ---- */
{
  const harmony = read('mathachoo-harmony.css');
  const worlds = read('counting-worlds.css');
  ok(harmony.includes('--mh-notice-ink: #855C00'),
    'notice: the token is declared in the theme (both token blocks)');
  eq((harmony.match(/--mh-notice-ink:/g) || []).length, 3,
    'notice: one token, a value per theme — the two base blocks ' +
    'carry the Cars amber, the Mermaids block the berry ink ' +
    '(theme-nouns.test.cjs pins the values themselves)');
  ok(worlds.includes(':is(#gate,#games) .parent-settings .parent-group-note{' +
    'font-size:13px;font-weight:700;color:var(--mh-notice-ink)}'),
    'notice: the shared note class paints from the token');
  ok(worlds.includes(':is(#gate,#games) .parent-settings .parent-settings-note{' +
    'font-weight:700;color:var(--mh-notice-ink)}'),
    'notice: the panel note paints from the same token');
  ok(!/\.parent-(chip|cat|game|group)-note\{[^}]*color:(?!var\(--mh-notice-ink\))/
    .test(worlds), 'notice: no note class hard-codes another colour');
}

/* ---- the legacy migration: Numbers → Arithmetic + Counting ---- */
{
  const legacy = JSON.parse(JSON.stringify(CONFIG));
  legacy.wordQuest = JSON.parse(JSON.stringify(FULL_DEFAULTS));
  legacy.wordQuest.categories = { numbers: false, words: true };
  legacy.wordQuest.sync = { numbers: true, words: false, counting: false };
  const dom = boot('https://mathachoo.com/test/index.html',
    { seedConfig: legacy });
  const S = dom.window.WordQuestSettings;
  eq(S.read().categories.arithmetic, false,
    'migration: Numbers off → Arithmetic off');
  eq(S.read().categories.counting, false,
    'migration: Numbers off → Counting off (the same parent choice)');
  eq(S.read().categories.words, true, 'migration: Words untouched');
  eq(S.read().sync.arithmetic, true,
    'migration: the numbers sync preference becomes the arithmetic one');
  dom.window.close();
  const legacyOn = JSON.parse(JSON.stringify(CONFIG));
  legacyOn.wordQuest = JSON.parse(JSON.stringify(FULL_DEFAULTS));
  legacyOn.wordQuest.categories = { numbers: true, words: false };
  const dom2 = boot('https://mathachoo.com/test/index.html',
    { seedConfig: legacyOn });
  const S2 = dom2.window.WordQuestSettings;
  eq(S2.read().categories.arithmetic, true,
    'migration: Numbers on → Arithmetic on');
  eq(S2.read().categories.counting, true,
    'migration: Numbers on → Counting on — the effective setup is unchanged');
  dom2.window.close();
}

/* ---- subtraction off with counting on, at the subject level ---- */
{
  const dom = boot('https://mathachoo.com/test/index.html',
    { seedConfig: CONFIG });
  const doc = dom.window.document;
  const stored = () => JSON.parse(dom.window.localStorage
    .getItem('quest-config:/test/:default'));
  /* Subtraction off while Counting is on: the arithmetic
   * group still holds Addition, and Counting is untouched. */
  doc.querySelector('[data-operation="cancellation"]').click();
  eq(stored().operations.cancellation, false,
    'independence: Subtraction off while Counting (and Addition) are on');
  eq(stored().operations.addition, true, 'independence: Addition untouched');
  eq(doc.querySelector('[data-op-off="cancellation"]').hidden, false,
    'independence: Subtraction shows its generated off line');
  eq(doc.querySelector('[data-op-off="cancellation"]').textContent,
    'Subtraction off — hidden in play. Progress kept.',
    'independence: the off line is the shared generated form');
  /* Addition off now would empty the Arithmetic group: refused
   * at its toggle, note in place — Counting does not rescue
   * the Arithmetic group, it is a different subject. */
  doc.querySelector('[data-operation="addition"]').click();
  eq(stored().operations.addition, true,
    'guard: the last Arithmetic part refuses while Arithmetic is kept on');
  eq(doc.querySelector('[data-group-note="addition"]').hidden, false,
    'guard: the note shows at the Addition toggle');
  eq(doc.querySelector('[data-group-note="addition"]').textContent,
    'One part stays on.', 'guard: the operations wording, same as Words/Counting');
  dom.window.close();
}

/* ---- the Solve badge follows the masters; Words examples ---- */
{
  const dom = boot('https://mathachoo.com/test/index.html#wordQuest=session',
    { seedConfig: CONFIG, seedSettings: WORDS_ON_RECORD });
  const doc = dom.window.document;
  const badge = () => doc.querySelector('.parent-modes [data-game-row="solve"] .wq-badge');
  const words = card(doc, 'words');
  const decEx = words.querySelector('[data-dec-examples]');
  const encEx = words.querySelector('[data-wq-examples]');
  ok(decEx && encEx, 'words examples: each Words operation has its pill');
  eq(decEx.textContent, 'Examples: bed · train',
    'words examples: decoding shows whole words from its own span (3–4)');
  eq(encEx.textContent, 'Examples: _us · _ish',
    'words examples: encoding blanks the first letter, its own span (3–3)');
  const key = (h, k) => h.dispatchEvent(new dom.window.KeyboardEvent(
    'keydown', { key: k, bubbles: true }));
  key(words.querySelector('[data-wq-handle="upper"]'), 'ArrowRight');
  eq(encEx.textContent, 'Examples: _ed · _rain',
    'words examples: encoding re-renders when its own slider moves (3–4)');
  eq(decEx.textContent, 'Examples: bed · train',
    'words examples: decoding is untouched by encoding\u2019s slider');
  key(words.querySelector('[data-dec-handle="upper"]'), 'ArrowRight');
  eq(decEx.textContent, 'Examples: moon · nest',
    'words examples: decoding re-renders when its own slider moves (3–5)');
  words.querySelector('[data-cat-toggle]').click();
  eq(badge().querySelectorAll('circle').length, 1,
    'badges: Words off — the Solve badge narrows to one circle');
  eq(badge().textContent, '3', 'badges: Words off — the digit alone');
  words.querySelector('[data-cat-toggle]').click();
  card(doc, 'arithmetic').querySelector('[data-cat-toggle]').click();
  card(doc, 'counting').querySelector('[data-cat-toggle]').click();
  eq(badge().textContent, 'a',
    'badges: both number subjects off — the Solve badge is the letter alone');
  words.querySelector('[data-cat-toggle]').click();
  eq(badge().textContent, 'a',
    'badges: the last subject refuses — the letter alone stands');
  eq(badge().hidden, false, 'badges: the badge stays with Solve on');
  dom.window.close();
}

/* An arrived both-off record hides the Solve badge with the
 * description. */
{
  const bothOffRecord = JSON.parse(JSON.stringify(FULL_DEFAULTS));
  bothOffRecord.categories = { arithmetic: false, counting: false, words: false, shapes: false };
  const dom = boot('https://mathachoo.com/test/index.html#wordQuest=session',
    { seedConfig: CONFIG, seedSettings: bothOffRecord });
  const doc = dom.window.document;
  const badge = doc.querySelector('.parent-modes [data-game-row="solve"] .wq-badge');
  eq(badge.hidden, true,
    'badges: both off — the Solve badge hides with the description');
  dom.window.close();
}

console.log(`settings-groups: ${checks} checks passed`);
