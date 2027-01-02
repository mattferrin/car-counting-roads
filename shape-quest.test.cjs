'use strict';
/* Shape Solve (shape-quest.html): a first-class Solve page — shapes as
 * the subject of the shared machinery. Direction A (find-shape): the name
 * is shown and spoken, three shapes stand as choices (target + true rival
 * + one other, introduced only). Direction B (find-name): the shape is
 * shown, three NAME chips (name text only, no artwork) stand as choices,
 * and NO tap answers: taps hear + preview, the ✓ alone submits (the
 * separate-submit model, Word Solve #312's, applied 2026-12-30) — the
 * first shipped build's speak-and-select model and its surviving banner
 * were Matt's 2026-12-30 device verdict ("all messed up"); the pins below
 * are that verdict's. A wrong submit speaks the picked shape's name once
 * and spends that item in the shared submit ledger (locked/greyed, never
 * disabled: hearing never ends); the correct answer takes the praise +
 * chant sequence under the tap-result lock, then the shared party.
 * Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

const html = fs.readFileSync(path.join(__dirname, 'shape-quest.html'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, 'shape-quest.css'), 'utf8');
const harmony = fs.readFileSync(path.join(__dirname, 'mathachoo-harmony.css'), 'utf8');
const NAMES = { circle: 'Circle', square: 'Square', triangle: 'Triangle', rectangle: 'Rectangle',
  oval: 'Oval', diamond: 'Diamond', heart: 'Heart', star: 'Star', pentagon: 'Pentagon' };
const RIVALS = { circle: 'oval', square: 'rectangle', triangle: 'square', rectangle: 'square',
  oval: 'circle', diamond: 'square', heart: 'star', star: 'heart', pentagon: 'square' };
const ORDER = Object.keys(NAMES);
const scripts = ['profiles.js', 'word-quest-settings.js', 'theme-bundle-cars.js', 'theme-bundle-mermaids.js', 'theme-bundle-shared.js', 'theme-runtime.js', 'theme-vocab.js', 'counting-numbers.js', 'counting-bank.js',
  'reading-rotation.js', 'shapes-bank.js', 'shapes-session.js', 'narration-hold.js', 'shapes-voices.js',
  'pattern-victories.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js',
  'little-treasures-registry.js', 'little-treasures-controls.js', 'little-treasures-quest.js',
  'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js', 'quest-celebration.js',
  'quest-range.js', 'addition-engine.js', 'cancellation-engine.js', 'quest-progression.js',
  'power-of-ten.js', 'quest-pattern-entry.js', 'solve-pattern-host.js', 'shape-quest-pattern.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'solve-framing.js',
  'solve-session.js', 'narration-hold.js', 'counting-transport.js', 'counting-voices.js', 'solve-submit-ledger.js', 'reading-submit.js', 'solve-stage.js', 'shape-stage.js', 'shape-quest.js']
  .map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8'));
const controllerSrc = scripts[scripts.length - 1];
const voicesSrc = scripts[7]; // shapes-voices.js, in the list's order

function boot(url) {
  const dom = new JSDOM(html, { url, runScripts: 'dangerously',
    pretendToBeVisual: true });
  for (const src of scripts) dom.window.eval(src);
  return dom;
}
/* Dead audio (Matt, 2026-12-30, build b048142): a context that exists but
 * never runs, and a fetch that never answers — every speech await in the
 * praise chain hangs forever (the post-submit soft-lock's device state).
 * The shared bounds are shortened through their exposed seams. */
function bootDead(url) {
  const dom = new JSDOM(html, { url, runScripts: 'dangerously',
    pretendToBeVisual: true });
  dom.window.AudioContext = class {
    constructor() { this.state = 'suspended'; this.destination = {}; }
    resume() { return Promise.resolve(); }
    decodeAudioData() { return new Promise(() => {}); }
    createBuffer() { return { duration: 1, numberOfChannels: 1,
      sampleRate: 100, length: 100,
      getChannelData: () => new Float32Array(100), copyToChannel() {} }; }
    createBufferSource() { return { buffer: null, onended: null,
      connect() {}, disconnect() {}, start() {}, stop() {} }; }
    createGain() { return { gain: { value: 1, setValueAtTime() {},
        exponentialRampToValueAtTime() {}, cancelScheduledValues() {} },
      connect() {}, disconnect() {} }; }
  };
  dom.window.fetch = () => new Promise(() => {});
  for (const src of scripts) dom.window.eval(src);
  dom.window.SolveParty.COMMIT_BOUND_MS = 900;
  /* (The loader bound is #326's, fixed; the party bound above is the seam.) */
  return dom;
}
function settle() { return new Promise((r) => setTimeout(r, 30)); }
async function until(fn, label) {
  for (let i = 0; i < 200; i++) { if (fn()) return; await settle(); }
  throw new Error('timed out waiting: ' + label);
}
function choices(doc) { return [...doc.querySelectorAll('.sq-choice')]; }
function chips(doc) { return [...doc.querySelectorAll('.sq-chip')]; }
function stat(dom) { return dom.window.ShapeQuest.statText(); }
function done(dom, n) { return stat(dom).includes('Encounters completed: ' + n); }
/* The arrival-state pins, shared by every arrival below. */
function noStale(doc, label) {
  eq(doc.getElementById('celebrate-banner').hidden, true, label + ': no banner stands');
  ok(!doc.querySelector('.sq-result'), label + ': no result mark stands');
  ok(!doc.querySelector('#board [aria-pressed="true"]'), label + ': nothing is pressed');
  ok(!doc.querySelector('.sq-preview'), label + ': no preview stands');
  eq(doc.getElementById('submit-row').hidden, true, label + ': the ✓ is hidden');
}

/* The ✓ ready face (Matt, 2026-12-30 09:00): Shapes ADOPTS Word's white-face
 * treatment from the shared source (#321) — its ready rule declares no face
 * at all (the whites list paints it; the green ring is its border rule),
 * the check asset is never recoloured, and no filled-green ready variant
 * survives. Plus the spent treatment's static half. */
function submitFaceContracts() {
  const readyRule = harmony.slice(
    harmony.indexOf('#sq-submit.wq-submit-ready'),
    harmony.indexOf('}', harmony.indexOf('#sq-submit.wq-submit-ready')));
  ok(readyRule.includes('animation:wq-submit-pulse') && !readyRule.includes('background'),
    'the shapes ready rule adopts Word\u2019s: glow only, no face repaint');
  ok(!harmony.includes('background:#17643F'), 'no filled-green ready face remains in the harmony sheet');
  ok(!harmony.includes('brightness(0) invert(1)'), 'no rule recolours the prepared check asset');
  ok(css.includes('.sq-choice.locked') && css.includes('.sq-chip.locked') && css.includes('opacity: .35'),
    'a spent item wears Word\u2019s locked grey (.35) in both directions');
  ok(controllerSrc.includes('SolveSubmitLedger.forCur') && controllerSrc.includes('recordWrong'),
    'the controller spends a wrong submit in the shared ledger, not a page-local book');
  ok(html.includes('solve-submit-ledger.js'), 'the page loads the shared submit ledger');
}

/* A spent item's pins, shared by every wrong-submit drive: NOT disabled
 * (hearing never ends — it stays tappable, and its tap speaks; the speech
 * itself is counted at the door in shape-quest-hearing.test.cjs), marked
 * locked, and clicking it stands no preview and completes nothing. */
async function retiredCannotReturn(dom, btn, doneN, label) {
  const doc = dom.window.document;
  ok(!btn.disabled && btn.classList.contains('locked'),
    label + ': the wrong-submitted item is spent — locked, never disabled');
  btn.click();
  await settle();
  ok(!doc.querySelector('.sq-preview') && doc.getElementById('submit-row').hidden,
    label + ': a spent item cannot be previewed again');
  eq(done(dom, doneN), true, label + ': a spent item cannot be submitted again');
}

function contracts() {
  /* ---- static contracts ---- */
  {
    ok(!controllerSrc.includes('speechSynthesis') && !voicesSrc.includes('speechSynthesis'),
      'no device voice anywhere: canonical clips or silence');
    ok(html.includes('quest-shared.css') && html.includes('mathachoo-harmony.css'),
      'the page wears the shared quest sheets and the harmony token system');
    ok(html.includes('solve-pattern-host.js') && html.includes('shape-quest-pattern.js'),
      'Pattern is the shared session strand, hosted — not a page fork');
    ok(html.includes('solve-framing.js'),
      'the arrival runs through the shared framing gate');
    ok(!html.includes('car-group') && !controllerSrc.includes('CountingCars'),
      'no car machinery on the shapes page: shapes are the content in every theme');
    /* The hidden-zone guard (Matt, 2026-12-30): both answer zones carry a
     * [hidden] rule that beats the sheets' display:flex — without it the zone
     * not in play stays visible in a real browser. And name chips carry no
     * pressed-state rule at all: a tap answers, never selects. */
    ok(css.includes('.sq-choices[hidden]'),
      'the shape zone has a [hidden] rule defeating its display:flex');
    ok(css.includes('.sq-chips[hidden]'),
      'the chip zone keeps its [hidden] rule');
    ok(!css.includes('aria-pressed'),
      'no pressed-state styling for name chips: taps answer, not select');
    ok(!controllerSrc.includes('aria-pressed'),
      'the controller sets no pressed state on any choice');
    /* The separate-submit model (shared with Word Solve):
     * the ✓ door is reading-submit.js's button factory, the
     * page loads it, and the preview paint is the dashed
     * not-yet-real outline. */
    ok(html.includes('reading-submit.js') && html.includes('id="sq-submit"'),
      'the page loads the shared submit door and carries its ✓ button');
    ok(controllerSrc.includes('ReadingSubmit.createButton'),
      'the ✓ button is the shared ReadingSubmit factory, not a page copy');
    ok(css.includes('.sq-preview') && css.includes('dashed'),
      'the preview wears the dashed outline in the page sheet');
    submitFaceContracts();
  }

  stateLinkParsing();
}

/* ---- state-link parsing ---- */
function stateLinkParsing() {
  const dom = boot('https://mathachoo.com/test/shape-quest.html');
  const P = dom.window.ShapeQuest.parseScenario;
  eq(P('#v=1&kind=shapes&shape=star&dir=find-name', '/test/shape-quest.html').shape,
    'star', 'a well-formed link seeds its shape');
  eq(P('#v=1&kind=shapes&shape=star&dir=find-name', '/shape-quest.html'),
    null, 'state links are /test/ only');
  eq(P('#v=1&kind=shapes&shape=hexagon&dir=find-name', '/test/shape-quest.html'),
    null, 'hexagon is not a Stage 1 link');
  eq(P('#v=1&kind=shapes&shape=star&shape=star&dir=find-name', '/test/shape-quest.html'),
    null, 'a duplicated key is not a state link');
  eq(P('#v=1&kind=shapes&shape=star', '/test/shape-quest.html'),
    null, 'a link without a direction is not a state link');
  eq(P('#v=1&kind=shapes&shape=circle&dir=find-shape&preview=circle',
      '/test/shape-quest.html').preview,
    'circle', 'a preview key naming a bank shape seeds a standing preview');
  eq(P('#v=1&kind=shapes&shape=circle&dir=find-shape&preview=hexagon',
      '/test/shape-quest.html'),
    null, 'a preview key naming no bank shape is not a state link');
  eq(P('#v=1&kind=shapes&shape=circle&dir=find-shape&preview=circle&preview=circle',
      '/test/shape-quest.html'),
    null, 'a duplicated preview key is not a state link');
  dom.window.close();
}

async function main() {
  contracts();
  /* ---- Direction A, ordinary arrival: Circle first ---- */
  {
    const dom = boot('https://mathachoo.com/test/shape-quest.html');
    const doc = dom.window.document;
    await settle();
    /* Arrival Phases (2026-12-31): an ordinary entry opens on
     * the pattern visit; the exercise is dealt at its exit. */
    eq(doc.getElementById('encounter').hidden, true, 'the ordinary session opens on the pattern visit');
    ok(doc.body.classList.contains('pattern-entry'), 'the entry visit stands');
    doc.getElementById('new-mystery').click();
    await settle();
    eq(doc.getElementById('encounter').hidden, false, 'the exercise is dealt at the visit exit');
    eq(doc.getElementById('eq-prompt').textContent, 'Tap circle', 'the first shape is Circle; the ONE-LINE prompt reads Tap + name, no period'); eq(doc.querySelector('#eq-prompt use').getAttribute('href'), '#lt-controls-point-up', 'find-shape: the point-up icon stands before the word Tap');
    ok(doc.getElementById('shape-prompt') === null && doc.getElementById('eq-prompt').getAttribute('aria-label') === 'Tap circle' && doc.querySelectorAll('#sq-string .sq-string-item').length === 0 && doc.querySelectorAll('#sq-string-display .sq-string-item').length === 0, 'no second prompt line; no echo scatter stands before the answer in either host (Matt, 2027-01-01: after they answer, not before)');
    eq(choices(doc).length, 3, 'three shape choices stand');
    ok(choices(doc).some((b) => b.dataset.shapeId === 'circle'), 'the target is among the choices');
    ok(!choices(doc).some((b) => b.dataset.shapeId === 'oval'), 'the rival Oval is absent before its introduction');
    /* The separate-submit model: at arrival the ✓ is hidden (no preview
     * stands). A tap only hears + previews — even the TARGET's tap answers
     * nothing — and changing or repeating the preview is free. */
    eq(doc.getElementById('submit-row').hidden, true, 'arrival: the ✓ is hidden until a preview stands');
    const wrong = choices(doc).find((b) => b.dataset.shapeId !== 'circle');
    wrong.click();
    await settle();
    ok(wrong.classList.contains('sq-preview'), 'a tap stands the tapped shape as the dashed preview');
    eq(doc.getElementById('submit-row').hidden, false, 'a standing preview shows the ✓');
    ok(doc.getElementById('sq-submit').classList.contains('wq-submit-ready'), 'a standing preview raises the ✓\u2019s ready face (the shared #318 derivation)');
    eq(doc.getElementById('celebrate-banner').hidden, true, 'a tap earns no celebration');
    ok(choices(doc).every((b) => !b.disabled), 'a tap locks nothing: every choice stays live');
    eq(dom.window.ShapeQuest.statText().includes('Encounters completed: 0'), true, 'a tap completes nothing — taps never answer');
    const targetBtn = choices(doc).find((b) => b.dataset.shapeId === 'circle');
    targetBtn.click();
    await settle();
    ok(targetBtn.classList.contains('sq-preview') && !wrong.classList.contains('sq-preview'),
      'tapping another shape swaps the preview freely');
    eq(dom.window.ShapeQuest.statText().includes('Encounters completed: 0'), true, 'even the target\u2019s tap answers nothing without the ✓');
    targetBtn.click();
    await settle();
    eq(dom.window.ShapeQuest.statText().includes('Encounters completed: 0'), true, 'repeating the preview tap is listening, not a signal');
    /* The ✓ submits: praise + chant under the lock, then the
     * shared party; the chant is whole–whole (circle does not
     * count); the scored signal is this first submit (taps
     * never dirtied it, however many landed wrong first). */
    doc.getElementById('sq-submit').click();
    await settle(); await settle();
    eq(dom.window.ShapeQuest.chantText(), 'Circle — circle!',
      'the correct submit runs the shape\u2019s chant');
    ok(dom.window.ShapeQuest.statText().includes('Encounters completed: 1'), 'the completion counts as an exercise');
    ok(dom.window.ShapeQuest.statText().includes('First-submit completions: 1'), 'scoring reads the first submit, not any tap');
    await until(() => !doc.getElementById('celebrate-banner').hidden, 'the party presents');
    eq(doc.getElementById('celebrate-banner').hidden, false, 'the shared party presents after the praise chain settles (the commit contract)');
    await transition(dom);
    dom.window.close();
  }
}

/* ---- session transition (Matt, 2026-12-30): advance via Next — through
 * the pattern visit when one is due — and land in the NEXT exercise
 * (directions alternate, so find-name) with nothing stale standing. ---- */
async function transition(dom) {
    const doc = dom.window.document;
    let arrived = false;
    for (let i = 0; i < 4 && !arrived; i++) {
      const next = doc.getElementById('new-mystery');
      if (next.hidden) break;
      next.click();
      await settle(); await settle();
      arrived = !doc.getElementById('encounter').hidden &&
        doc.getElementById('eq-prompt').textContent === 'Tap the name';
    }
    ok(arrived, 'advancing via Next lands in the find-name exercise');
    eq(doc.getElementById('eq-prompt').getAttribute('aria-label'), 'Tap the name', 'find-name: the prompt line carries no period, written or in its aria-label'); eq(doc.querySelector('#eq-prompt use').getAttribute('href'), '#lt-controls-point-up', 'find-name: the point-up icon stands before the word Tap');
    noStale(doc, 'transition arrival');
    eq(doc.getElementById('new-mystery').hidden, true, 'transition arrival: no Next button stands');
    eq(doc.getElementById('new-mystery').disabled, true, 'transition arrival: the Next button is disabled');
    eq(choices(doc).length, 0, 'transition arrival: the shape zone is emptied — no stale cards');
    eq(chips(doc).length, 3, 'transition arrival: three name chips stand');
    eq(doc.getElementById('display-zone').hidden, false, 'transition arrival: the target shape is shown once, in the display');
    const shown = doc.querySelector('#display-art svg').getAttribute('aria-label').toLowerCase();
    eq(chips(doc).filter((b) => b.dataset.shapeId === shown).length, 1, 'transition arrival: exactly one chip names the shown shape');
    ok(chips(doc).every((b) => b.textContent === b.dataset.shapeId && !b.querySelector('svg, img')),
      'transition arrival: chips are name text only, labels agreeing with ids');
    /* The new exercise runs the submit model too: a wrong
     * chip tapped then submitted spends the clean first
     * submit and completes nothing; the target chip tapped
     * (still nothing) then submitted completes it. */
    const wrongChip = chips(doc).find((b) => b.dataset.shapeId !== shown);
    wrongChip.click();
    await settle();
    eq(done(dom, 1), true, 'a chip tap alone completes nothing after the transition');
    doc.getElementById('sq-submit').click();
    await settle();
    eq(done(dom, 1), true, 'a wrong submit completes nothing');
    ok(!doc.querySelector('.sq-preview') && doc.getElementById('submit-row').hidden,
      'a wrong submit consumes the preview and hides the ✓');
    ok(chips(doc).filter((b) => b !== wrongChip).every((b) => !b.disabled && !b.classList.contains('locked')),
      'the rest stay live when one chip is spent');
    await retiredCannotReturn(dom, wrongChip, 1, 'transition');
    chips(doc).find((b) => b.dataset.shapeId === shown).click();
    await settle();
    eq(done(dom, 1), true, 'the target chip\u2019s tap alone still completes nothing');
    doc.getElementById('sq-submit').click();
    await settle(); await settle();
    ok(stat(dom).includes('Encounters completed: 2'), 'the transitioned find-name exercise completes on its ✓ submit');
    ok(stat(dom).includes('First-submit completions: 1'), 'the wrong submit spent this exercise\u2019s first-submit credit');
}

async function main2() {
  /* ---- Direction B via state link: Pentagon, find-name ---- */
  {
    const dom = boot('https://mathachoo.com/test/shape-quest.html' +
      '#v=1&kind=shapes&shape=pentagon&dir=find-name');
    const doc = dom.window.document;
    await settle();
    eq(doc.getElementById('display-zone').hidden, false, 'find-name shows the shape itself');
    eq(doc.querySelectorAll('#display-art .sq-seg').length, 5, 'the displayed pentagon carries five traceable sides');
    eq(chips(doc).length, 3, 'three name chips stand');
    ok(chips(doc).some((b) => b.dataset.shapeId === 'pentagon'), 'the target name is among the chips');
    /* Arrival state (Matt, 2026-12-30): the shape zone is emptied AND
     * hidden — no stale shape cards over the chips — and nothing anywhere
     * is selected, pressed or result-marked, and no banner or Next stands. */
    eq(choices(doc).length, 0, 'find-name arrival: the shape zone is emptied, no stale cards');
    eq(doc.getElementById('shape-choices').hidden, true, 'find-name arrival: the shape zone is hidden');
    noStale(doc, 'find-name arrival');
    ok(chips(doc).every((b) => !b.querySelector('svg, img') && b.textContent === b.dataset.shapeId),
      'name chips are name text only, and each label agrees with its id');
    await main2Finish(dom);
    dom.window.close();
  }
}

/* Direction B, the submit half: a wrong chip tapped completes
 * nothing, locks nothing; submitted, it runs the shared wrong
 * response once, consumes the preview, and spends the clean
 * first submit AND that chip in the shared ledger. */
async function main2Finish(dom) {
    const doc = dom.window.document;
    const other = chips(doc).find((b) => b.dataset.shapeId !== 'pentagon');
    other.click();
    await settle();
    ok(other.classList.contains('sq-preview'), 'a chip tap stands the chip as the dashed preview');
    eq(done(dom, 0), true, 'a chip tap alone completes nothing — taps never answer');
    ok(chips(doc).every((b) => !b.disabled), 'a chip tap locks nothing');
    eq(doc.getElementById('celebrate-banner').hidden, true, 'a chip tap earns no celebration');
    /* Preview taps BEFORE any submit are free, however
     * often repeated: re-tapping the previewed chip spends
     * nothing. */
    other.click(); other.click();
    await settle();
    ok(chips(doc).every((b) => !b.disabled && !b.classList.contains('locked')),
      'repeated preview taps spend nothing — only a wrong submit does');
    doc.getElementById('sq-submit').click();
    await settle();
    eq(done(dom, 0), true, 'a wrong submit completes nothing');
    ok(!doc.querySelector('.sq-preview') && doc.getElementById('submit-row').hidden &&
        !doc.getElementById('sq-submit').classList.contains('wq-submit-ready'),
      'a wrong submit consumes the preview, hides the ✓ and drops its ready face');
    /* The spent treatment (the shared ledger's exclusion, Word's spent
     * face): the wrong-submitted chip can never preview or submit again,
     * while every other chip, the target included, stays live. */
    ok(chips(doc).filter((b) => b !== other).every((b) => !b.disabled && !b.classList.contains('locked')),
      'the other chips stay live after a wrong submit');
    await retiredCannotReturn(dom, other, 0, 'find-name');
    /* The target chip tapped is still not an answer; its
     * ✓ submit completes the encounter. */
    const target = chips(doc).find((b) => b.dataset.shapeId === 'pentagon');
    target.click();
    await settle();
    eq(done(dom, 0), true, 'the target chip\u2019s tap alone completes nothing');
    doc.getElementById('sq-submit').click();
    await settle(); await settle();
    eq(dom.window.ShapeQuest.chantText(), 'Pentagon — zero, one, two, three, four, five sides — pentagon!',
      'the committed correct name runs the pentagon chant');
    ok(done(dom, 1), 'the find-name completion counts as an exercise');
    ok(stat(dom).includes('First-submit completions: 0'), 'the earlier wrong submit spent the first-submit credit');
}

/* ---- Direction A wrong submit: the spent treatment ----
 * Preview taps are free and unlimited; a wrong ✓ submit spends exactly
 * that shape card in the shared ledger (locked/greyed — never disabled)
 * for the rest of the exercise; the rest stay live, and the NEXT
 * exercise starts with a clean ledger. */
async function mainWrongA() {
  const dom = boot('https://mathachoo.com/test/shape-quest.html' +
    '#v=1&kind=shapes&shape=circle&dir=find-shape');
  const doc = dom.window.document;
  await settle();
  eq(choices(doc).length, 3, 'wrong-A: three shape choices stand');
  const wrong = choices(doc).find((b) => b.dataset.shapeId !== 'circle');
  wrong.click(); wrong.click(); wrong.click();
  await settle();
  ok(choices(doc).every((b) => !b.disabled && !b.classList.contains('locked')),
    'wrong-A: repeated preview taps spend nothing');
  doc.getElementById('sq-submit').click();
  await settle();
  eq(done(dom, 0), true, 'wrong-A: a wrong submit completes nothing');
  ok(choices(doc).filter((b) => b !== wrong).every((b) => !b.disabled && !b.classList.contains('locked')),
    'wrong-A: the remaining cards, the target included, stay live');
  await retiredCannotReturn(dom, wrong, 0, 'wrong-A');
  const target = choices(doc).find((b) => b.dataset.shapeId === 'circle');
  target.click();
  await settle();
  doc.getElementById('sq-submit').click();
  await settle(); await settle();
  ok(done(dom, 1), 'wrong-A: the correct submit after a wrong one completes normally');
  ok(stat(dom).includes('First-submit completions: 0'), 'wrong-A: the wrong submit spent the first-submit credit');
  /* Reset: advance to the next exercise and find nothing spent standing there. */
  await until(() => !doc.getElementById('celebrate-banner').hidden, 'wrong-A: the party presents');
  let fresh = false;
  for (let i = 0; i < 6 && !fresh; i++) {
    const next = doc.getElementById('new-mystery');
    if (!next.hidden) next.click();
    await settle(); await settle();
    fresh = !doc.getElementById('encounter').hidden &&
      doc.getElementById('eq-prompt').textContent === 'Tap the name' &&
      chips(doc).length === 3;
  }
  ok(fresh, 'wrong-A: advancing lands in the next exercise');
  ok(chips(doc).every((b) => !b.disabled && !b.classList.contains('locked')) && !doc.querySelector('.locked'),
    'wrong-A: the new exercise resets — nothing stands spent');
  dom.window.close();
}

/* ---- production arrival: the fragment seeds nothing ---- */
async function prodArrival() {
    const dom = boot('https://mathachoo.com/shape-quest.html' +
      '#v=1&kind=shapes&shape=pentagon&dir=find-name');
    const doc = dom.window.document;
    await settle();
    /* The fragment seeds nothing on production: the ordinary
     * session opens on its entry visit (Arrival Phases,
     * 2026-12-31), and leaving it deals Circle first. */
    ok(doc.body.classList.contains('pattern-entry'),
      'production: the entry visit stands — the fragment seeded nothing');
    doc.getElementById('new-mystery').click();
    await settle();
    eq(doc.getElementById('eq-prompt').textContent, 'Tap circle', 'production plays the ordinary session from Circle');
    dom.window.close();
}

async function main3() {
  /* ---- trio integrity, every shape × both directions: each choice's
   * label, data id, spoken name and (A) artwork name the SAME shape;
   * Direction B chips carry no artwork at all. */
  for (const id of ORDER) {
    for (const dir of ['find-shape', 'find-name']) {
      const dom = boot('https://mathachoo.com/test/shape-quest.html' +
        '#v=1&kind=shapes&shape=' + id + '&dir=' + dir);
      const doc = dom.window.document;
      await settle();
      const rivalIn = ORDER.indexOf(RIVALS[id]) <= ORDER.indexOf(id);
      if (dir === 'find-shape') {
        eq(doc.getElementById('eq-prompt').textContent, 'Tap ' + id, id + ' find-shape: the one-line prompt names the target (Tap + name, no period)');
        eq(choices(doc).length, 3, id + ' find-shape: three choices');
        ok(choices(doc).every((b) => {
          const svg = b.querySelector('svg');
          return svg && svg.getAttribute('aria-label') === NAMES[b.dataset.shapeId] &&
            b.textContent.trim() === '';
        }), id + ' find-shape: every choice\u2019s artwork agrees with its id');
        eq(chips(doc).length, 0, id + ' find-shape: the chip zone is emptied');
      } else {
        eq(doc.querySelector('#display-art svg').getAttribute('aria-label'), NAMES[id],
          id + ' find-name: the display shows the target, unnamed in the prompt');
        ok(doc.getElementById('eq-prompt').textContent === 'Tap the name' && doc.getElementById('sq-prompt-name').textContent === 'the name', id + ' find-name: the one-line prompt gives no name away');
        eq(chips(doc).length, 3, id + ' find-name: three chips');
        ok(chips(doc).every((b) => b.textContent === b.dataset.shapeId &&
            b.getAttribute('aria-label') === NAMES[b.dataset.shapeId] &&
            !b.querySelector('svg, img')),
          id + ' find-name: every chip\u2019s label and id agree, with no artwork');
        eq(choices(doc).length, 0, id + ' find-name: the shape zone is emptied');
      }
      const stood = (dir === 'find-shape' ? choices(doc) : chips(doc)).map((b) => b.dataset.shapeId);
      ok(stood.includes(id), id + ' ' + dir + ': the target stands');
      eq(stood.includes(RIVALS[id]), rivalIn, id + ' ' + dir + ': the true rival stands exactly when introduced');
      eq(new Set(stood).size, 3, id + ' ' + dir + ': the trio is three distinct shapes');
      noStale(doc, id + ' ' + dir + ' arrival');
      dom.window.close();
    }
  }
}

/* ---- dead audio: a correct submit can NEVER soft-lock
 * (Matt, 2026-12-30, build b048142). With every speech await hanging,
 * the celebration must still present in bounded time; Next advances. */
async function deadDrive(url, targetId, listFn, label) {
  const dom = bootDead(url);
  const doc = dom.window.document;
  await settle();
  const list = listFn(doc);
  eq(list.length, 3, label + ': three choices stand');
  const target = list.find((b) => b.dataset.shapeId === targetId);
  ok(!!target, label + ': the target stands');
  target.click();
  await settle();
  doc.getElementById('sq-submit').click();
  await until(() => !doc.getElementById('celebrate-banner').hidden,
    label + ': the celebration presents despite dead audio');
  eq(doc.getElementById('celebrate-banner').hidden, false,
    label + ': the celebration presents within the bound');
  const next = doc.getElementById('new-mystery');
  ok(!next.hidden && !next.disabled, label + ': Next stands present and enabled with sound dead');
  let advanced = false;
  for (let i = 0; i < 4 && !advanced; i++) {
    if (!next.hidden) next.click();
    await settle(); await settle();
    advanced = doc.getElementById('celebrate-banner').hidden;
  }
  ok(advanced, label + ': Next advances past the completed exercise');
  dom.window.close();
}
async function deadAudio() {
  await deadDrive('https://mathachoo.com/test/shape-quest.html' +
    '#v=1&kind=shapes&shape=circle&dir=find-shape',
    'circle', choices, 'dead-audio find-shape');
  await deadDrive('https://mathachoo.com/test/shape-quest.html' +
    '#v=1&kind=shapes&shape=triangle&dir=find-name',
    'triangle', chips, 'dead-audio find-name');
}

/* ---- the moving ✓: it stands under the PREVIEWED choice
 * (Matt, 2026-12-30). jsdom has no layout, so the drive
 * stubs measured geometry: choices at fixed rects and the
 * button as a REAL browser renders it — its rect INCLUDES
 * the translate it currently renders at, and the rendered
 * translate LAGS the applied one by one settle (the .18s
 * travel means a tap-time read sees the OLD seat, the
 * condition the first build mis-measured: it read the raw
 * rect and set the delta as the absolute seat, so each
 * re-seat landed at target − previous seat and a far
 * previous seat walked the ✓ off screen). The seat must be
 * computed from the UNTRANSFORMED centre, absolutely. ---- */
function stubRect(el, left, width) {
  el.getBoundingClientRect = () => ({ left, width, right: left + width, top: 0, bottom: 64, height: 64 });
  Object.defineProperty(el, 'offsetWidth', { value: width, configurable: true });
}
function submitDx(doc) {
  const m = /translateX\((-?\d+)px\)/.exec(doc.getElementById('sq-submit').style.transform || '');
  return m ? Number(m[1]) : 0;
}
async function colocationDrive(url, listFn, widths, label, matrixForm) {
  const dom = boot(url);
  const doc = dom.window.document;
  await settle();
  const list = listFn(doc);
  eq(list.length, 3, label + ': three choices stand');
  let left = 100;
  const centres = list.map((b, i) => { stubRect(b, left, widths[i]); const c = left + widths[i] / 2; left += widths[i] + 12; return c; });
  const btn = doc.getElementById('sq-submit');
  Object.defineProperty(btn, 'offsetWidth', { value: 84, configurable: true });
  let rendered = 0; // the translate the button renders at NOW (lags the applied one)
  btn.getBoundingClientRect = () => ({ left: 262 + rendered, width: 84,
    right: 346 + rendered, top: 0, bottom: 64, height: 64 }); // rest centre 304, under the middle choice
  const realCS = dom.window.getComputedStyle.bind(dom.window);
  dom.window.getComputedStyle = (elm, pseudo) => (elm === btn
    ? { transform: !rendered ? 'none' : (matrixForm
      ? 'matrix(1, 0, 0, 1, ' + rendered + ', 0)' : 'translateX(' + rendered + 'px)') }
    : realCS(elm, pseudo));
  eq(btn.style.transform, '', label + ': no preview, no travel');
  for (const i of [0, 1, 2, 0, 2, 0]) { // L→M→R→L, then R↔L alternation (the walk-off case)
    list[i].click();
    await settle();
    eq(304 + submitDx(doc), centres[i],
      label + ': the ✓ centre stands under choice ' + (i + 1) + ' (dx ' + submitDx(doc) + ')');
    rendered = submitDx(doc); // the travel has settled by the next tap
  }
  dom.window.dispatchEvent(new dom.window.Event('resize'));
  dom.window.dispatchEvent(new dom.window.Event('resize'));
  eq(submitDx(doc), rendered, label + ': repeated re-seats (resize) do not drift');
  dom.window.close();
}
async function colocation() {
  await colocationDrive('https://mathachoo.com/test/shape-quest.html' +
    '#v=1&kind=shapes&shape=circle&dir=find-shape', choices, [128, 128, 128], 'colocation find-shape', true);
  await colocationDrive('https://mathachoo.com/test/shape-quest.html' +
    '#v=1&kind=shapes&shape=circle&dir=find-name', chips, [90, 150, 110], 'colocation find-name', false);
}

/* ---- the preview state link: a correct preview stands on arrival, so ONE ✓ tap reproduces the post-submit state. ---- */
async function previewScenario() {
  const dom = boot('https://mathachoo.com/test/shape-quest.html' +
    '#v=1&kind=shapes&shape=circle&dir=find-shape&preview=circle');
  const doc = dom.window.document;
  await settle();
  const target = choices(doc).find((b) => b.dataset.shapeId === 'circle');
  ok(target && target.classList.contains('sq-preview'),
    'preview link: the seeded preview stands on the target choice');
  eq(doc.getElementById('submit-row').hidden, false,
    'preview link: the ✓ stands with the preview');
  doc.getElementById('sq-submit').click();
  await settle(); await settle();
  ok(done(dom, 1), 'preview link: one ✓ tap submits the standing preview');
  await until(() => !doc.getElementById('celebrate-banner').hidden,
    'preview link: the celebration presents');
  dom.window.close();
}

(async () => { await main(); await main2(); await mainWrongA(); await prodArrival(); await main3();
  await deadAudio(); await previewScenario(); await colocation();
  console.log(`shape-quest.test.cjs: ${checks} checks passed`);
})().catch((e) => { console.error(e); process.exit(1); });
