'use strict';
/* Word Solve — the page itself (word-quest.html): arrival and
 * state-link semantics, the persisted Parental Settings record
 * shaping the session, free case keys, the Back anchor, and the
 * state-link catalog. Split from word-quest.test.cjs at the
 * size cap (the data/engine half — word data, rotation, stages,
 * naked words — stays there). Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

/* ---- the page and its state links ---- */
const html = fs.readFileSync(path.join(__dirname, 'word-quest.html'), 'utf8');
const scripts = ['profiles.js', 'word-quest-settings.js',
  'reading-words.js', 'reading-rotation.js', 'reading-session.js',
  'reading-glyph-centre.js',
  'solve-submit-ledger.js', 'arrow-render.js', 'reading-trace-geometry.js', 'reading-trace.js', 'reading-decode.js', 'reading-naked.js', 'reading-alpha.js', 'reading-keyboard.js', 'solve-framing.js', 'reading-chant.js', 'word-arrival.js', 'reading-word-clips.js', 'reading-voice-warm.js', 'narration-hold.js', 'reading-letter-channel.js', 'reading-plans.js', 'reading-voices.js', 'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js',
  'quest-range.js', 'addition-engine.js',
  'cancellation-engine.js', 'pattern-victories.js', 'pattern-units.js',
  'pattern-state.js', 'pattern-play.js', 'quest-progression.js',
  'power-of-ten.js', 'quest-pattern-entry.js', 'solve-pattern-host.js',
  'word-quest-pattern.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'reading-submit.js', 'solve-stage.js', 'word-stage.js', 'word-equation.js', 'word-quest.js']
  .map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8'));
const controllerSrc = scripts[scripts.length - 1];

function boot(url, rngValue) {
  const dom = new JSDOM(html, { url, runScripts: 'dangerously',
    pretendToBeVisual: true });
  if (rngValue !== undefined) dom.window.Math.random = () => rngValue;
  for (const src of scripts) dom.window.eval(src);
  return dom;
}
function start(dom) {
  // No start gate: booting the page IS starting the game.
  return dom.window.document;
}

{
  eq(fs.existsSync(path.join(__dirname, 'product-flags.js')), false,
    'there is no product-flag file — the page is part of the app');
  ok(!controllerSrc.includes('ProductFlags') &&
    !controllerSrc.includes('flagOnForSession'),
    'the controller carries no flag gate: it boots on any arrival');
  ok(!html.includes('test-only'),
    'the page carries no not-on-this-site notice — it plays everywhere');
  ok(html.includes('quest-shared.css') && html.includes('mathachoo-harmony.css'),
    'the page wears the shared quest sheets and the harmony token system');
  ok(html.includes('quest-celebration.js') && html.includes('word-quest-celebration.js'),
    'celebrations run on the shared QuestCelebration system via the page binding');
  ok(!/rq-/.test(html + controllerSrc), 'no silo rq- classes survive on the unified page');
  ok(!controllerSrc.includes('caseBudget') && !controllerSrc.includes('resetCaseBudget'),
    'no case-key budget survives: the case keys are free');
  ok(!controllerSrc.includes('top-home'),
    'the controller never touches the Back chip: it stays a plain JS-free anchor (E4)');
  ok(scripts.join('\n').includes('pagehide') && scripts.join('\n').includes('cancelAudio'),
    'exit stop-duties sit at the one pagehide choke point, celebration audio included (the shared solve-party.js)');
}
{
  // Production path: the game starts — it is part of the app, and
  // a state link is only a /test/ test affordance, so this arrival
  // is an ordinary one and plays the ordinary session.
  const dom = boot('https://mathachoo.com/word-quest.html#v=1&kind=reading&scenario=fresh');
  eq(dom.window.document.querySelector('.page').hidden, false,
    'production path: the page plays');
  eq(dom.window.document.getElementById('encounter').hidden, false,
    'production path: the first exercise is already up');
  dom.window.close();
}
{
  // Malformed link on /test/: no half-applied state — the arrival
  // is an ordinary one and plays the ordinary session from the top.
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=bogus');
  eq(dom.window.document.querySelector('.page').hidden, false,
    'an unknown scenario starts the ordinary session, never a seeded one');
  ok(dom.window.ReadingQuest.chantText().includes('CAT'),
    'an unknown scenario: the first word is the bank\u2019s first (CAT)');
  dom.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh');
  const doc = dom.window.document;
  eq(doc.getElementById('start-btn'), null, 'entry: there is no start button — no start gate');
  eq(doc.getElementById('encounter').hidden, false, 'entry: the first exercise is already up');
  eq(doc.getElementById('chant-line'), null, 'fresh: there is no chant text element — the chant is spoken only');
  eq(doc.getElementById('route-step'), null, 'fresh: there is no chant line above the board');
  eq(doc.getElementById('grownup'), null, 'fresh: there is no grown-up corner on the page');
  ok(dom.window.ReadingQuest.chantText().includes('CAT'), 'fresh: the chant names CAT (as data; it is never displayed)');
  const slots = doc.querySelectorAll('#word-equation > span');
  eq(slots[0].textContent, '?', 'fresh: stage 1 blanks the first letter');
  ok(slots[0].classList.contains('q'), 'fresh: the blank is the equation\'s own dashed ? box');
  eq(slots[1].textContent, 'a', 'fresh: the rest of the word is given');
  const askGlyph = slots[0].querySelector('.wq-glyph');
  ok(askGlyph && askGlyph.textContent === '?',
    'fresh: the boxed glyph rides in the centring span (.wq-glyph) — the box centres its ink, not its text box');
  ok(typeof dom.window.ReadingGlyphCentre.centreAll === 'function',
    'fresh: the glyph-centring module is loaded with its one door');
  // The keyboard IS the buttons: all 26 letters on one surface, three of them blown up live in their true places.
  const opts = [...doc.querySelectorAll('.wq-key-live')];
  eq(opts.length, 3, 'fresh: three live choices blown up on the keyboard');
  ok(opts.some((b) => b.dataset.letter === 'c'), 'fresh: c is live');
  ok(opts.some((b) => b.dataset.letter === 'k'), 'fresh: the rival k is live for CAT (both K and C can be chosen)');
  const third = opts.find((b) => !['c', 'k'].includes(b.dataset.letter));
  ok(['x', 'v'].includes(third.dataset.letter), 'fresh: the third live key is a same-row neighbour of c');
  const kBtn = opts.find((b) => b.dataset.letter === 'k');
  const cBtn = opts.find((b) => b.dataset.letter === 'c');
  eq(kBtn.dataset.row, 'asdfghjkl', 'fresh: K blows up in the home row, its true place');
  eq(cBtn.dataset.row, 'zxcvbnm', 'fresh: C blows up in the bottom row');
  ok(Number(kBtn.dataset.col) > Number(cBtn.dataset.col), 'fresh: K sits to the right of C on the surface');
  eq(doc.querySelectorAll('#keyboard [data-letter]').length, 26, 'fresh: all 26 letters are on the one keyboard surface');
  const smalls = [...doc.querySelectorAll('.wq-key-small')];
  eq(smalls.length, 23, 'fresh: the other 23 letters stay small');
  eq(doc.getElementById('caps-btn').closest('.wq-krow').dataset.row, 'asdfghjkl', 'fresh: Caps is a key at the left of the home row');
  eq(doc.getElementById('shift-btn').closest('.wq-krow').dataset.row, 'zxcvbnm', 'fresh: Shift is a key at the left of the bottom row');
  const submitKey = doc.getElementById('wq-submit');
  eq(submitKey.closest('.wq-krow').dataset.row, 'asdfghjkl', 'fresh: the ✓ is a key in the home row — the Enter seat');
  eq(submitKey.closest('.wq-krow').lastElementChild, submitKey, 'fresh: the ✓ sits at the right end of the home row, after L');
  eq(submitKey.hidden, true,
    'fresh: no preview yet — the ✓ is absent from its seat (submit-visibility, both surfaces)');
  eq(submitKey.disabled, false,
    'fresh: the ✓ is never disabled — absence is its inert state');
  // A small key is exploration only: never a pick, never a
  // preview, never locks.
  const q = smalls.find((b) => b.dataset.letter === 'q');
  q.click();
  eq(q.disabled, false, 'a small key never locks');
  eq(doc.getElementById('celebrate-banner').hidden, true, 'a small key is never a pick');
  eq(doc.querySelector('.wq-preview-letter'), null, 'a small key never previews');
  // A tap only hears and previews (the separate-submit
  // model): the rival TAP locks nothing; the rival SUBMIT
  // locks like a wrong submit, and the round continues.
  kBtn.click();
  eq(kBtn.disabled, false, 'the rival tap locks nothing');
  eq(doc.querySelector('.wq-preview-letter').textContent, 'k',
    'the rival tap stands k as the preview');
  eq(doc.getElementById('wq-submit').disabled, false, 'the ✓ is live while a preview stands');
  eq(doc.getElementById('wq-submit').hidden, false,
    'the ✓ shows in its seat while a preview stands');
  eq(doc.getElementById('celebrate-banner').hidden, true, 'the rival tap does not complete the round');
  doc.getElementById('wq-submit').click();
  eq(kBtn.disabled, false,
    'the rival submit locks that letter out of submitting, never out of hearing');
  ok(kBtn.classList.contains('locked'), 'the rival submit: the locked class stands');
  eq(doc.getElementById('wq-submit').hidden, true,
    'the ✓ is gone from its seat once the preview is answered');
  third.click();
  eq(third.disabled, false, 'a wrong neighbour tap locks nothing either');
  doc.getElementById('wq-submit').click();
  eq(third.disabled, false,
    'a wrong neighbour submit locks too — out of submitting, not out of hearing');
  ok(third.classList.contains('locked'), 'a wrong neighbour submit: the locked class stands');
  // The right submit completes IN PLACE: same screen, banner over it.
  cBtn.click();
  doc.getElementById('wq-submit').click();
  eq(doc.getElementById('encounter').hidden, false, 'completion stays on the encounter screen (no cut away)');
  eq(doc.getElementById('celebrate-banner').hidden, false, 'the celebration banner shows in context');
  ok(doc.getElementById('celebrate-banner').classList.contains('show'),
    'the banner presents through the shared celebration mechanics (.show)');
  eq(doc.getElementById('cheer').textContent, '', 'no visible celebratory words — the party is spoken only');
  eq(doc.getElementById('cheer').hidden, true, 'the cheer stays empty and hidden, as on the Solve pages');
  const revGlyph = doc.querySelector('#word-equation .q.revealed .wq-glyph');
  ok(revGlyph && revGlyph.textContent === 'c',
    'completion: the revealed box carries its letter in the centring span too — one treatment for both boxes');
  ok(!doc.body.textContent.includes('This would be a jingle'), 'no jingle-placeholder text anywhere on the page');
  dom.window.close();
}
{
  // The rival scenario drops straight onto the CAT rival trio.
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=rival');
  const doc = start(dom);
  eq(doc.getElementById('trio-zone').hidden, false, 'rival: the keyboard is already up (chant skipped)');
  const live = [...doc.querySelectorAll('.wq-key-live')].map((b) => b.dataset.letter);
  ok(live.includes('c') && live.includes('k'), 'rival: both c and k are live choices');
  dom.window.close();
}
{
  // Per-encounter randomness, pinned by stubbed draws: the rival neighbour side and the window position both follow the draw.
  const d1 = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh', 0);
  const live1 = [...start(d1).querySelectorAll('.wq-key-live')].map((b) => b.dataset.letter);
  ok(live1.includes('x') && !live1.includes('v'), 'draw 0: the neighbour beside c is x');
  d1.window.close();
  const d2 = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh', 0.999);
  const live2 = [...start(d2).querySelectorAll('.wq-key-live')].map((b) => b.dataset.letter);
  ok(live2.includes('v') && !live2.includes('x'), 'draw ~1: the neighbour beside c is v');
  d2.window.close();
  const d3 = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=rotation', 0);
  const win1 = [...start(d3).querySelectorAll('.wq-key-live')].map((b) => b.dataset.letter).sort().join('');
  eq(win1, 'ert', 'draw 0: the t window is ert (t sits 3rd)');
  d3.window.close();
  const d4 = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=rotation', 0.999);
  const win2 = [...start(d4).querySelectorAll('.wq-key-live')].map((b) => b.dataset.letter).sort().join('');
  eq(win2, 'tuy', 'draw ~1: the t window is tyu (t sits 1st)');
  d4.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=shift');
  const doc = start(dom);
  eq(doc.getElementById('shift-btn').getAttribute('aria-pressed'), 'true', 'shift link: Shift is armed');
  const opts = [...doc.querySelectorAll('.wq-key-live')];
  ok(opts.every((b) => b.textContent === b.dataset.letter.toUpperCase()), 'shift link: live keys show capitals');
  ok([...doc.querySelectorAll('.wq-key-small')].every((b) => b.textContent === b.dataset.letter.toUpperCase()),
    'shift link: every small key flips case too (iOS-style)');
  opts.find((b) => b.dataset.letter !== 'c').click();
  eq(doc.getElementById('shift-btn').getAttribute('aria-pressed'), 'false', 'any tap consumes Shift');
  dom.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=caps');
  const doc = start(dom);
  eq(doc.getElementById('caps-btn').getAttribute('aria-pressed'), 'true', 'caps link: Caps is on');
  const opts = [...doc.querySelectorAll('.wq-key-live')];
  opts.find((b) => b.dataset.letter === 'c').click();
  doc.getElementById('wq-submit').click();
  eq(doc.getElementById('celebrate-banner').hidden, false, 'caps link: a capital C still completes CAT (case never affects correctness)');
  dom.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=stage4');
  const doc = start(dom);
  const slots = [...doc.querySelectorAll('#word-equation > span')];
  ok(slots.every((s) => s.textContent === '?'), 'stage 4: the whole word is blank');
  const live4 = [...doc.querySelectorAll('.wq-key-live')].map((b) => b.dataset.letter).join('');
  ok('qwertyuiop'.includes(live4), 'stage 4: no rival for p — live keys are a consecutive window');
  dom.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=naked');
  const doc = start(dom);
  eq(doc.getElementById('naked').hidden, false, 'naked: the naked screen shows');
  eq(doc.getElementById('word-equation').textContent, 'sun', 'naked: SUN alone, in the equation bar');
  ok(doc.body.classList.contains('wq-naked'), 'naked: the page wears the naked presentation');
  eq(doc.getElementById('scaffold-pic').hidden, true, 'naked: no picture yet');
  eq(doc.getElementById('pic-zone').hidden, true, 'naked: the question card\u2019s picture is put away too — the word stands with nothing');
  doc.getElementById('notyet-btn').click();
  eq(doc.getElementById('scaffold-pic').hidden, false, 'naked: Not yet fades in the picture scaffold');
  dom.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=naked');
  const doc = start(dom);
  doc.getElementById('said-btn').click();
  eq(doc.getElementById('naked').hidden, false, 'naked: the celebration stays on the naked screen');
  eq(doc.getElementById('celebrate-banner').hidden, false, 'naked: She said it celebrates in place');
  ok(dom.window.ReadingQuest.statText().includes('Naked reads: 1'), 'naked: the read is recorded in the session state');
  dom.window.close();
}
{
  // Placement: the view exists only behind its link and frames the REAL
  // main page; the real games.html source carries the one unified
  // Solve card and no separate word card or link to the prototype.
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=placement');
  const doc = dom.window.document;
  eq(doc.getElementById('placement').hidden, false, 'placement: the view shows');
  eq(doc.getElementById('encounter').hidden, true, 'placement: the game itself does not start');
  const frame = doc.getElementById('placement-frame');
  ok(frame, 'placement: the frame exists');
  ok(frame.src.includes('/test/games.html'), 'placement: the frame loads the real main page');
  ok(frame.src.includes('wordQuest=session'), 'placement: the frame carries the session override');
  const games = fs.readFileSync(path.join(__dirname, 'games.html'), 'utf8');
  ok(!games.includes('Word Quest'), 'the real Pick-a-game screen has NO Word Quest card');
  ok(!games.includes('reading-quest'), 'the real Pick-a-game screen does not link to the prototype');
  dom.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=rotation');
  const doc = start(dom);
  ok(dom.window.ReadingQuest.chantText().includes('tuh, tuh'), 'rotation: the rescue word (CAT, stage 2) plays first');
  ok(dom.window.ReadingQuest.rotationText().includes('cat · stage 2'), 'rotation: the session state shows the mid-rotation state');
  dom.window.close();
}

/* ---- Parental Settings' Words block applies to the session ---- */
function bootWithSettings(url, record) {
  const dom = new JSDOM(html, { url, runScripts: 'dangerously',
    pretendToBeVisual: true });
  const w = dom.window;
  w.eval(scripts[0]);
  w.eval(scripts[1]);
  if (record) w.WordQuestSettings.write(record);
  for (const src of scripts.slice(2)) w.eval(src);
  return dom;
}
{
  // The range shapes the ordinary rotation, and every word starts at stage 1 — the start is automatic, not configured.
  const dom = bootWithSettings(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh',
    { minSounds: 3, maxSounds: 3 }, false);
  const doc = start(dom);
  const state = dom.window.ReadingQuest.rotationText();
  ok(state.includes('cat · stage 1') && state.includes('dog · stage 1') && state.includes('sun · stage 1'),
    'settings: the 3-to-3 span runs the starter words, all at stage 1');
  dom.window.close();
}
{
  // The 4–5 span used to fall back to the full bank (no word
  // stood inside it); with the grown bank it stands on its own.
  const dom = bootWithSettings(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh',
    { minSounds: 4, maxSounds: 5 }, false);
  const doc = start(dom);
  const state = dom.window.ReadingQuest.rotationText();
  ok(state.includes('taco · stage 1') && !state.includes('cat · stage 1'), 'settings: the 4–5 span runs its own words — no fallback');
  dom.window.close();
}
{
  // A pinned (seeded) scenario ignores the span entirely: the
  // digraph link deals FISH (4 sounds) even under a 3-to-3
  // span that would filter it out of an ordinary session.
  // The pinned classification is derived from the seed table
  // (reading-session.js), so this holds for every seed.
  const dom = bootWithSettings(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=digraph',
    { minSounds: 3, maxSounds: 3 }, false);
  const doc = start(dom);
  const state = dom.window.ReadingQuest.rotationText();
  ok(state.includes('fish · stage 2'),
    'settings: a pinned scenario deals its seeded word outside the span');
  dom.window.close();
}
{
  // A config section left in the retired bank/stage shape is
  // ignored, and a record under the retired session key is never
  // read at all: the game boots on the clean defaults.
  const dom = new JSDOM(html, {
    url: 'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh',
    runScripts: 'dangerously' });
  const w = dom.window;
  w.eval(scripts[0]);
  w.eval(scripts[1]);
  w.localStorage.setItem('quest-config:/test/:default', JSON.stringify(
    { version: 2, wordQuest: { chant: false, startStage: 3,
      words: ['pig', 'cat', 'hen'] } }));
  w.sessionStorage.setItem('word-quest:settings', JSON.stringify(
    { minSounds: 5, maxSounds: 5 }));
  for (const src of scripts.slice(2)) w.eval(src);
  const state = w.ReadingQuest.rotationText();
  ok(state.includes('cat · stage 1') && !state.includes('stage 3'),
    'settings: a retired-shape section is ignored — defaults, stage 1');
  ok(!state.includes('melon'),
    'settings: the retired session record\u2019s 5\u20135 span never applied');
  dom.window.close();
}
{
  // The chant always plays — no autoplay setting, and no skip
  // (Matt, 2026-12-28): Next is the game's only way on, and it
  // belongs to the completed word; the letters wait it out.
  // The 4–5 span pins it on the canonical clips: a clip chant
  // in flight (sources started, never ended) holds the letters.
  const dom = new JSDOM(html, { url: 'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh',
    runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window;
  w.fetch = () => Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(16)) });
  w.AudioContext = function () { this.state = 'running'; this.destination = {}; };
  w.AudioContext.prototype.resume = () => Promise.resolve();
  w.AudioContext.prototype.decodeAudioData = () => Promise.resolve({ duration: 30 });
  w.AudioContext.prototype.createBufferSource = () => ({ buffer: null, connect() {}, disconnect() {}, start() {}, stop() {} });
  w.eval(scripts[0]); w.eval(scripts[1]);
  w.WordQuestSettings.write({ minSounds: 4, maxSounds: 5 });
  for (const src of scripts.slice(2)) w.eval(src);
  const doc = start(dom);
  eq(doc.getElementById('trio-zone').hidden, true, 'chant: the letters wait while the chant plays');
  eq(doc.getElementById('chant-skip'), null, 'chant: no skip control exists on the page');
  ok(![...doc.querySelectorAll('button')].some((b) => /skip/i.test(b.textContent)), 'chant: no button offers to skip anything');
  eq(doc.getElementById('celebrate-banner').hidden, true, 'chant: Next is not presented before the word is complete');
  ok(!html.includes('chant-skip') && !controllerSrc.includes('chant-skip'), 'chant: the skip control is gone from page and controller alike');
  dom.window.close();
}

/* ---- Shift/Caps are free (Matt, 2026-12-28) ----
 * The prototype's anti-mash budget is gone: the case keys can
 * be pressed as often as she likes — never dimmed, never
 * disabled — because playing with case is exploration. If
 * mashing ever becomes a real problem, the fix is a parent
 * off-switch, not a budget. */
{
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh');
  const doc = start(dom);
  const shift = doc.getElementById('shift-btn');
  eq(shift.disabled, false, 'free keys: Shift starts enabled');
  for (let i = 0; i < 12; i++) shift.click();
  eq(shift.disabled, false, 'free keys: Shift is never disabled, however often it is pressed');
  eq(shift.getAttribute('aria-pressed'), 'false', 'free keys: an even run of presses leaves Shift disarmed');
  ok(!shift.className.includes('dim') && !shift.className.includes('spent'),
    'free keys: no dimming or spent styling exists on the key');
  shift.click();
  eq(shift.getAttribute('aria-pressed'), 'true', 'free keys: the next press still arms Shift');
  [...doc.querySelectorAll('.wq-key-live')]
    .find((b) => b.dataset.letter === 'c').click();
  doc.getElementById('wq-submit').click();
  eq(doc.getElementById('celebrate-banner').hidden, false, 'free keys: the word completes');
  doc.getElementById('new-mystery').click();
  // Pattern in the mix: the pattern step follows the counted
  // win, so the first Next presents it and the second leaves
  // it — the next encounter starts after the interlude.
  doc.getElementById('new-mystery').click();
  eq(doc.getElementById('shift-btn').disabled, false, 'free keys: the next encounter keeps Shift enabled');
  dom.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh');
  const doc = start(dom);
  const caps = doc.getElementById('caps-btn');
  caps.click(); caps.click(); caps.click(); caps.click(); caps.click();
  eq(caps.disabled, false, 'free keys: Caps is never spent');
  eq(caps.getAttribute('aria-pressed'), 'true', 'free keys: an odd run of presses leaves Caps on');
  ok([...doc.querySelectorAll('.wq-key-live')].every(
    (b) => b.textContent === b.dataset.letter.toUpperCase()),
    'free keys: labels stay capital while Caps is on');
  dom.window.close();
}

/* ---- Back: game selection, and the session survives it ---- */
{
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=rival');
  eq(dom.window.document.querySelector('.top-home').getAttribute('href'),
    'games.html#wordQuest=session',
    'back: the href carries the state-link fragment to the picker ' +
    '(the picker records that arrival as direct entry)');
  dom.window.close();
}
{
  const dom = new JSDOM(html, {
    url: 'https://mathachoo.com/test/word-quest.html',
    runScripts: 'dangerously' });
  const w = dom.window;
  w.eval(scripts[0]);
  w.eval(scripts[1]);
  for (const src of scripts.slice(2)) w.eval(src);
  eq(dom.window.document.querySelector('.page').hidden, false, 'back: an ordinary arrival boots without a state link');
  eq(dom.window.document.querySelector('.top-home').getAttribute('href'),
    'games.html#wordQuest=session',
    'back: the anchor is static and JS-free (exit inventory E4) — ' +
    'the same href stands on every arrival, where the fragment ' +
    'only records direct entry at the picker');
  dom.window.close();
}

/* ---- the catalog lists every reading link ---- */
{
  const catalog = JSON.parse(fs.readFileSync(
    path.join(__dirname, 'preview-catalog.json'), 'utf8'));
  const ids = catalog.preexisting.map((p) => p.id);
  for (const id of ['reading-fresh', 'reading-stage4', 'reading-naked',
    'reading-shift', 'reading-caps', 'reading-rotation', 'reading-rival',
    'reading-placement', 'reading-sounds4', 'reading-sounds5', 'reading-digraph', 'reading-decode',
    'reading-decode-rival', 'reading-decode-stage4', 'reading-decode-naked']) {
    ok(ids.includes(id), `catalog lists ${id}`);
    const link = catalog.preexisting.find((p) => p.id === id).link;
    ok(link.startsWith('https://mathachoo.com/test/word-quest.html#'),
      `${id} link targets the Word Solve page on /test/`);
  }
  const devConfig = fs.readFileSync(
    path.join(__dirname, 'scripts', 'seasonal', 'dev-config.html'), 'utf8');
  for (const p of catalog.preexisting) {
    ok(devConfig.includes(`data-scenario="${p.id}"`), `dev-config lists ${p.id}`);
  }
}

console.log(`word-quest-page: ${checks} checks passed`);
