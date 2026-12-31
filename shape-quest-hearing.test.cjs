'use strict';
/* Shape Solve — HEARING NEVER ENDS (Matt, 2026-12-30): every
 * choice speaks its name on EVERY tap — before submit, at
 * submit, and after it is spent — in both directions. Spent
 * means unsubmittable (the shared submit ledger's exclusion),
 * never unhearable and never unclickable: the spent item is
 * NOT disabled, wears the `locked` face, and its taps speak
 * while standing no preview and arming no ✓. Word decoding
 * (#351) and Count (#353) converged on the same rule; these
 * pins are Shapes' — speech counted AT THE DOOR (the page's
 * one voice, shapes-voices.js, wrapped at create so every
 * speakShapeName call is recorded with its shape id), with
 * sound working throughout: the door is always called, and
 * what it plays is the canonical clip or paced silence.
 *
 * The clips themselves: the nine shape names exist as
 * canonical clips in both voices (audio/<voice>/shape-<id>.mp3,
 * generated and Whisper-verified by
 * scripts/generate-shape-clips.py through the word clips'
 * door) — pinned below by existence, so the names the door
 * reaches for are really there to sound. Before this build
 * they did not exist, and every name on the page was paced
 * silence even with sound working (Matt's device: "When I
 * click on circle and triangle I hear nothing"). The
 * celebration silence in the same report is the dead-audio
 * page's, owned by the sound work — not pinned here.
 * Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

const html = fs.readFileSync(path.join(__dirname, 'shape-quest.html'), 'utf8');
const scripts = ['profiles.js', 'word-quest-settings.js', 'counting-numbers.js', 'counting-bank.js',
  'reading-rotation.js', 'shapes-bank.js', 'shapes-session.js', 'shapes-voices.js',
  'pattern-victories.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js',
  'little-treasures-registry.js', 'little-treasures-controls.js', 'little-treasures-quest.js',
  'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js', 'quest-celebration.js',
  'quest-range.js', 'addition-engine.js', 'cancellation-engine.js', 'quest-progression.js',
  'power-of-ten.js', 'quest-pattern-entry.js', 'solve-pattern-host.js', 'shape-quest-pattern.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'solve-framing.js',
  'solve-session.js', 'counting-voices.js', 'solve-submit-ledger.js', 'reading-submit.js',
  'solve-stage.js', 'shape-stage.js', 'shape-quest.js']
  .map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8'));
const VOICES_IDX = 7; // shapes-voices.js, in the list's order

/* Boot with the door wrapped: every name the page speaks is
 * recorded, in order, and every correct response counted. */
function bootHeard(url) {
  const dom = new JSDOM(html, { url, runScripts: 'dangerously',
    pretendToBeVisual: true });
  const heard = [];
  const correct = [];
  scripts.forEach((src, i) => {
    dom.window.eval(src);
    if (i === VOICES_IDX) {
      const create = dom.window.ShapesVoices.create;
      dom.window.ShapesVoices.create = function (deps) {
        const v = create(deps);
        const speakName = v.speakShapeName;
        v.speakShapeName = function (token, id, voice, done) {
          heard.push(id);
          return speakName(token, id, voice, done);
        };
        const speakCorrect = v.speakCorrectResponse;
        v.speakCorrectResponse = function (token, id, a, b, cbs) {
          correct.push(id);
          return speakCorrect(token, id, a, b, cbs);
        };
        return v;
      };
    }
  });
  return { dom, heard, correct };
}
function settle() { return new Promise((r) => setTimeout(r, 30)); }
async function until(fn, label) {
  for (let i = 0; i < 200; i++) { if (fn()) return; await settle(); }
  throw new Error('timed out waiting: ' + label);
}
function choices(doc) { return [...doc.querySelectorAll('.sq-choice')]; }
function chips(doc) { return [...doc.querySelectorAll('.sq-chip')]; }
function stat(dom) { return dom.window.ShapeQuest.statText(); }

/* One tap, one name: the door's record grows by exactly the
 * tapped shape's id — no more (no prompt, no response rides
 * a tap), no less (the tap is never silent at the door). */
async function tapSpeaks(heard, btn, id, label) {
  const before = heard.length;
  btn.click();
  await settle();
  eq(heard.length, before + 1, label + ': the tap speaks exactly once');
  eq(heard[heard.length - 1], id, label + ': the tap speaks its own name');
}

/* The clip inventory: every Stage 1 name, both voices, on
 * disk at the transport's phrase path — the door's fetches
 * land on real clips, not on the missing-file silence. */
function clipInventory() {
  for (const id of ['circle', 'square', 'triangle', 'rectangle', 'oval',
      'diamond', 'heart', 'star', 'pentagon']) {
    for (const voice of ['boy', 'girl']) {
      const file = path.join(__dirname, 'audio', voice, 'shape-' + id + '.mp3');
      ok(fs.existsSync(file) && fs.statSync(file).size > 2000,
        'clips: ' + voice + '/shape-' + id + '.mp3 exists (Whisper-verified at generation)');
    }
  }
}

/* Direction A (find-shape), Circle: fresh taps speak and
 * repeat; a wrong submit speaks once and spends its card;
 * the spent card speaks on every re-tap, stands no preview,
 * steals no standing preview, and can never be submitted;
 * the other cards keep speaking; the target completes. */
async function hearingFindShape() {
  const { dom, heard, correct } = bootHeard(
    'https://mathachoo.com/test/shape-quest.html' +
    '#v=1&kind=shapes&shape=circle&dir=find-shape');
  const doc = dom.window.document;
  await settle();
  /* The arrival prompt speaks the target's name once; wait
   * for it so the tap deltas below are the taps' alone. */
  await until(() => heard.includes('circle'), 'find-shape: the arrival prompt');
  const list = choices(doc);
  eq(list.length, 3, 'find-shape: three choices stand');
  const target = list.find((b) => b.dataset.shapeId === 'circle');
  const wrongs = list.filter((b) => b.dataset.shapeId !== 'circle');
  const w1 = wrongs[0], w2 = wrongs[1];
  await tapSpeaks(heard, w1, w1.dataset.shapeId, 'find-shape: a fresh choice tap');
  await tapSpeaks(heard, w1, w1.dataset.shapeId, 'find-shape: the same choice tapped again');
  await tapSpeaks(heard, target, 'circle', 'find-shape: the target tap');
  await tapSpeaks(heard, w1, w1.dataset.shapeId, 'find-shape: swapping back');
  eq(correct.length, 0, 'find-shape: taps alone earn no response');
  /* The wrong submit: the name speaks once more, at submit. */
  const beforeSubmit = heard.length;
  doc.getElementById('sq-submit').click();
  await settle();
  eq(heard.length, beforeSubmit + 1, 'find-shape: the wrong submit speaks once');
  eq(heard[heard.length - 1], w1.dataset.shapeId,
    'find-shape: the wrong submit speaks the submitted name');
  ok(!w1.disabled && w1.classList.contains('locked'),
    'find-shape: the spent card is locked, never disabled');
  eq(doc.getElementById('submit-row').hidden, true,
    'find-shape: the wrong submit consumes the preview and hides the ✓');
  /* Spent: every re-tap speaks; nothing else happens. */
  await tapSpeaks(heard, w1, w1.dataset.shapeId, 'find-shape: a spent card re-tap');
  await tapSpeaks(heard, w1, w1.dataset.shapeId, 'find-shape: a spent card re-tap again');
  ok(!doc.querySelector('.sq-preview') && doc.getElementById('submit-row').hidden,
    'find-shape: a spent card stands no preview and arms no ✓');
  eq(stat(dom).includes('Encounters completed: 0'), true,
    'find-shape: a spent card completes nothing');
  /* The others keep speaking; a spent tap steals no preview. */
  await tapSpeaks(heard, w2, w2.dataset.shapeId, 'find-shape: another choice after the spend');
  ok(w2.classList.contains('sq-preview') && !doc.getElementById('submit-row').hidden,
    'find-shape: the live choice previews and arms the ✓');
  await tapSpeaks(heard, w1, w1.dataset.shapeId, 'find-shape: the spent card beside a standing preview');
  ok(w2.classList.contains('sq-preview'),
    'find-shape: the spent tap leaves the standing preview alone');
  const beforeSubmit2 = heard.length;
  doc.getElementById('sq-submit').click();
  await settle();
  eq(heard.length, beforeSubmit2 + 1, 'find-shape: the second wrong submit speaks once');
  ok(!w2.disabled && w2.classList.contains('locked'),
    'find-shape: the second spent card is locked, never disabled');
  /* The target still completes, its credit spent. */
  await tapSpeaks(heard, target, 'circle', 'find-shape: the target tap after two spends');
  doc.getElementById('sq-submit').click();
  await settle(); await settle();
  eq(correct.length, 1, 'find-shape: the correct submit runs the correct response, once');
  ok(stat(dom).includes('Encounters completed: 1'), 'find-shape: the exercise completes');
  ok(stat(dom).includes('First-submit completions: 0'),
    'find-shape: the wrong submits spent the first-submit credit');
  dom.window.close();
}

/* Direction B (find-name), Triangle: the same law on the
 * name chips — the direction Matt's report came from (the
 * chips are the choices whose names a tap must speak). */
async function hearingFindName() {
  const { dom, heard, correct } = bootHeard(
    'https://mathachoo.com/test/shape-quest.html' +
    '#v=1&kind=shapes&shape=triangle&dir=find-name');
  const doc = dom.window.document;
  await settle();
  const list = chips(doc);
  eq(list.length, 3, 'find-name: three chips stand');
  const target = list.find((b) => b.dataset.shapeId === 'triangle');
  const wrongs = list.filter((b) => b.dataset.shapeId !== 'triangle');
  const w1 = wrongs[0], w2 = wrongs[1];
  await tapSpeaks(heard, w1, w1.dataset.shapeId, 'find-name: a fresh chip tap');
  await tapSpeaks(heard, w1, w1.dataset.shapeId, 'find-name: the same chip tapped again');
  const beforeSubmit = heard.length;
  doc.getElementById('sq-submit').click();
  await settle();
  eq(heard.length, beforeSubmit + 1, 'find-name: the wrong submit speaks once');
  eq(heard[heard.length - 1], w1.dataset.shapeId,
    'find-name: the wrong submit speaks the submitted name');
  ok(!w1.disabled && w1.classList.contains('locked'),
    'find-name: the spent chip is locked, never disabled');
  await tapSpeaks(heard, w1, w1.dataset.shapeId, 'find-name: a spent chip re-tap');
  await tapSpeaks(heard, w1, w1.dataset.shapeId, 'find-name: a spent chip re-tap again');
  ok(!doc.querySelector('.sq-preview') && doc.getElementById('submit-row').hidden,
    'find-name: a spent chip stands no preview and arms no ✓');
  eq(stat(dom).includes('Encounters completed: 0'), true,
    'find-name: a spent chip completes nothing');
  await tapSpeaks(heard, w2, w2.dataset.shapeId, 'find-name: another chip after the spend');
  await tapSpeaks(heard, w1, w1.dataset.shapeId, 'find-name: the spent chip beside a standing preview');
  ok(w2.classList.contains('sq-preview'),
    'find-name: the spent tap leaves the standing preview alone');
  doc.getElementById('sq-submit').click();
  await settle();
  ok(!w2.disabled && w2.classList.contains('locked'),
    'find-name: the second spent chip is locked, never disabled');
  await tapSpeaks(heard, target, 'triangle', 'find-name: the target tap after two spends');
  doc.getElementById('sq-submit').click();
  await settle(); await settle();
  eq(correct.length, 1, 'find-name: the correct submit runs the correct response, once');
  ok(stat(dom).includes('Encounters completed: 1'), 'find-name: the exercise completes');
  ok(stat(dom).includes('First-submit completions: 0'),
    'find-name: the wrong submits spent the first-submit credit');
  dom.window.close();
}

(async () => { clipInventory(); await hearingFindShape(); await hearingFindName();
  console.log(`shape-quest-hearing.test.cjs: ${checks} checks passed`);
})().catch((e) => { console.error(e); process.exit(1); });
