'use strict';
/* Count Solve (count-quest.html): a first-class Solve page —
 * numbers as the subject of the shared machinery. Encoding
 * shows a quantity of cars and asks for its numeral on the
 * digit pad (Word Solve's keyboard grammar); decoding shows
 * the numeral and asks which car group IS that many. The chant
 * is whole → counted → whole, spoken only. Pattern is
 * the shared session's strand, hosted exactly as Word Solve
 * hosts it (count-quest-pattern.test.cjs pins the weave); the
 * shared victory chip is the page's counter. Entry model:
 * a state link seeds the session, anything else plays the
 * ordinary session. Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

const html = fs.readFileSync(path.join(__dirname, 'count-quest.html'), 'utf8');
const scripts = ['profiles.js', 'word-quest-settings.js', 'theme-bundle-cars.js',
  'theme-bundle-mermaids.js', 'theme-bundle-shared.js', 'theme-runtime.js', 'theme-vocab.js',
  'counting-numbers.js', 'counting-bank.js', 'reading-rotation.js',
  'counting-session.js', 'counting-decode.js', 'narration-hold.js', 'counting-transport.js', 'counting-voices.js',
  'pattern-victories.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js',
  'little-treasures-registry.js', 'little-treasures-controls.js', 'little-treasures-quest.js',
  'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js', 'quest-range.js', 'addition-engine.js',
  'cancellation-engine.js', 'quest-progression.js', 'power-of-ten.js',
  'quest-pattern-entry.js', 'solve-pattern-host.js', 'count-quest-pattern.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'solve-framing.js', 'counting-cars.js', 'counting-alpha.js', 'solve-submit-ledger.js', 'count-entry-display.js', 'count-pad.js', 'count-arrival.js', 'count-seed.js', 'count-next.js', 'solve-session.js', 'solve-stage.js', 'count-prompt.js', 'count-quest.js',
  /* The page's seasonal stack, in its page order (2026-12-31):
   * the palette's atomic-reveal gate settles on the loader's
   * marker, so a boot without it leaves the palette waiting. */
  'seasonal-calendar.js', 'holiday-engine.js', 'holiday-effects.js']
  .map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8'));
const controllerSrc = scripts[scripts.length - 1];

function boot(url, rngValue) {
  const dom = new JSDOM(require('./scripts/assemble-pages.cjs').themeResolverInline(html, __dirname),
    { url, runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(window) {
      window.localStorage.setItem('quest-config:/test/:default', JSON.stringify({ version: 2, theme: 'cars' })); } });
  if (rngValue !== undefined) dom.window.Math.random = () => rngValue;
  for (const src of scripts) dom.window.eval(src);
  return dom;
}
function chipLabel(doc) { const chip = doc.querySelector('.victory-chip');
  return chip ? chip.getAttribute('aria-label') : null; }
function liveDigits(doc) {
  return [...doc.querySelectorAll('.cq-key-live[data-digit]')]
    .map((b) => b.dataset.digit);
}
function key(doc, d) {
  return doc.querySelector(`#digit-pad [data-digit="${d}"]`);
}
function actKey(doc, a) {
  return doc.querySelector(`#digit-pad [data-action="${a}"]`);
}
/* The answer, under the separate-submit model: tap the
 * digits (they only preview), then press the pad's check. */
function answerEncoding(doc, digits) {
  for (const d of String(digits)) key(doc, d).click();
  actKey(doc, 'ok').click();
}

{
  ok(!fs.existsSync(path.join(__dirname, 'product-flags.js')), 'there is no product-flags.js: Count Solve has no flag, like Word Solve');
  ok(!controllerSrc.includes('ProductFlags'), 'the page consults no product flag — it boots on any arrival');
  ok(!html.includes('test-only'), 'the page carries no test-only notice: every arrival plays');
  ok(html.includes('quest-shared.css') && html.includes('mathachoo-harmony.css'), 'the page wears the shared quest sheets and the harmony token system');
  ok(html.includes('little-treasures.css'),
    'the page links the icon sheet: its banner Next carries the shared ' +
    'sparkles lt-icon, whose size rule (.lt-icon, 1.15em) lives only in ' +
    'little-treasures.css — unlinked, the icon rendered at its intrinsic ' +
    'size and the Next button stood ~3x too tall (Matt, 2026-12-29)');
  ok(html.includes('quest-celebration.js') && html.includes('word-quest-celebration.js'),
    'celebrations run on the shared QuestCelebration system via the page binding');
  ok(!controllerSrc.includes('speechSynthesis'),
    'no device voice anywhere on the page: canonical clips or silence');
  ok(!controllerSrc.includes('top-home'),
    'the controller never touches the Back chip: it stays a plain JS-free anchor');
  ok(scripts.join('\n').includes('pagehide'),
    'exit stop-duties sit at the pagehide choke point (the shared solve-party.js)');
}
{
  // Production path: the fragment seeds nothing there, and the
  // page plays its ordinary session (encoding, from defaults).
  // Arrival Phases (2026-12-31): an ordinary session entry
  // opens on the pattern visit — the exercise waits behind it.
  const dom = boot('https://mathachoo.com/count-quest.html#v=1&kind=counting&scenario=fresh');
  eq(dom.window.document.getElementById('encounter').hidden, true, 'production: the ordinary session opens on the pattern visit');
  ok(dom.window.document.body.classList.contains('pattern-entry'),
    'production: the pattern visit stands at entry');
  dom.window.close();
}
{
  // Malformed link on /test/: not a state link at all — the
  // arrival is an ordinary one and plays the ordinary session,
  // which opens on the pattern visit like any ordinary entry.
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=bogus');
  eq(dom.window.document.getElementById('encounter').hidden, true,
    'an unknown scenario is no state link: the ordinary session opens on its visit');
  ok(dom.window.document.body.classList.contains('pattern-entry'),
    'an unknown scenario stands the entry visit');
  dom.window.close();
  const dup = boot('https://mathachoo.com/test/count-quest.html#v=1&v=1&kind=counting&scenario=fresh');
  eq(dup.window.document.getElementById('encounter').hidden, true,
    'a duplicated key is not a state link: the ordinary session opens on its visit');
  dup.window.close();
}

/* ---- encoding, fresh: straight onto ONE car ---- */
{
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=fresh', 0);
  const doc = dom.window.document;
  eq(doc.getElementById('start-btn'), null, 'entry: no start button — no start gate');
  eq(doc.getElementById('pattern-step'), null,
    'entry: no pattern-step section exists on this page — the step is the shared session\u2019s');
  eq(doc.getElementById('encounter').hidden, false,
    'entry: every session opens on the exercise, as in Solve');
  eq(chipLabel(doc), '0 victories this session',
    'entry: the shared victory chip renders at zero');
  ok(!!doc.getElementById('quest-pattern-strip'),
    'entry: the page carries the shared pattern strip element');
  eq(dom.window.CountingQuest.chantText(), 'One — one — one.',
    'the chant is whole → counted → whole (as data; spoken only, never displayed)');
  const cars = doc.querySelectorAll('#quantity-zone .cq-car');
  eq(cars.length, 1, 'one car for one');
  eq(cars[0].dataset.count, '1', 'the car carries its counting rank');
  deep([...doc.querySelectorAll('#entry-slots > span')].map((s) => s.textContent),
    ['?'], 'the entry strip asks for the missing digit — where she types');
  deep([...doc.querySelectorAll('#count-equation > span')].map((s) => s.textContent),
    [], 'the bar carries no "?" copy of the question (2026-12-31: exactly one "?" on the page)');
  eq(doc.getElementById('count-equation').hidden, true,
    'the bar equation is hidden while the question is open');
  deep(liveDigits(doc).sort(), ['1', '2', '3'],
    'live keys: the target, its rival (2), and one near digit');
  eq(doc.querySelectorAll('#digit-pad [data-digit]').length, 10,
    'all ten digits are on the one pad surface');
  eq(doc.querySelectorAll('.cq-key-small').length, 7,
    'the other seven digits stay small');
  // A small key is LISTEN-ONLY exploration (the entry
  // package, 2026-12-30): its tap only hears — it composes
  // nothing, previews nothing, arms nothing, locks nothing
  // and completes nothing. (Under #320 it previewed like a
  // choice; the universal submit rule reserves the preview
  // to choices — only actual choices are submittable.)
  const small = doc.querySelector('.cq-key-small');
  const smallDigit = small.dataset.digit;
  small.click();
  eq(key(doc, smallDigit).disabled, false,
    'a small tap locks nothing — taps are exploration');
  deep([...doc.querySelectorAll('#entry-slots > span')].map((s) => s.textContent),
    ['?'], 'a small tap composes nothing — the question stands');
  ok(!doc.querySelector('#entry-slots > span').classList.contains('cq-preview'),
    'a small tap stands no preview in the answer place');
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'a tap never completes the round');
  eq(actKey(doc, 'ok'), null,
    'the check is absent from the pad while no preview stands (submit-visibility)');
  // The rival tap swaps the preview; the round continues.
  key(doc, '2').click();
  eq(key(doc, '2').disabled, false, 'the rival tap locks nothing either');
  deep([...doc.querySelectorAll('#entry-slots > span')].map((s) => s.textContent),
    ['2'], 'the rival tap swaps the preview');
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'the rival tap does not complete the round');
  // Even the right tap is only a preview: the check is the
  // answer, and it completes IN PLACE and counts.
  key(doc, '1').click();
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'the right tap alone does not complete — the ✓ is the answer');
  actKey(doc, 'ok').click();
  eq(doc.getElementById('encounter').hidden, false,
    'completion stays on the encounter screen');
  eq(doc.getElementById('celebrate-banner').hidden, false,
    'the celebration banner shows in context');
  ok(doc.getElementById('celebrate-banner').classList.contains('show'),
    'the banner presents through the shared celebration mechanics');
  eq(chipLabel(doc), '1 victories this session',
    'the shared counter counts the completed exercise');
  eq(doc.querySelector('#question-box .q.revealed').textContent, '1', 'the answer stands revealed in the question box, where the question was asked');
  eq(doc.getElementById('question-prompt').hidden, false, 'the question STAYS standing over the answer');
  eq(doc.getElementById('question-prompt').textContent, 'How many?', 'the standing line is the question itself');
  eq(doc.getElementById('count-equation').hidden, true, 'the bar stays hidden at the reveal — no tenant outside the song phase');
  ok(actKey(doc, 'ok') && actKey(doc, 'ok').disabled && !actKey(doc, 'ok').classList.contains('cq-armed'),
    'settled: the check stands inert once the exercise is complete — Next is the live control (2027-01-02)');
  ok(dom.window.CountingQuest.statText().includes('Encounters completed: 1'),
    'the encounter is recorded');
  eq(doc.getElementById('cheer').textContent, '',
    'no visible celebratory words — the party is spoken only');
  // Next presents the shared pattern step the win planned —
  // the encounter steps aside and the page is in the shared
  // pattern-entry state, exactly as after a Solve win.
  doc.getElementById('new-mystery').click();
  ok(doc.body.classList.contains('pattern-entry'),
    'Next opens the shared pattern step');
  eq(doc.getElementById('encounter').hidden, true,
    'the encounter steps aside for the pattern step');
  ok(doc.querySelectorAll('.pattern-play-choice').length >= 2,
    'the shared palette offers the pattern continuations');
  dom.window.close();
}

/* ---- decoding, fresh: the numeral asks, the cars answer ---- */
{
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=decode', 0);
  const doc = dom.window.document;
  eq(doc.getElementById('encounter').hidden, false, 'decode: the exercise is up');
  eq(doc.getElementById('digit-zone').hidden, true, 'decode: no digit pad');
  eq(doc.getElementById('quantity-zone').hidden, true,
    'decode: no given quantity — the quantity is the answer');
  eq(doc.getElementById('decode-zone').hidden, false, 'decode: the choices show');
  const eqEl = doc.getElementById('count-equation');
  eq(eqEl.textContent, '1', 'decode: the numeral stands in the bar');
  ok(eqEl.classList.contains('cq-eq-centred'),
    'decode: the numeral sits centred, one group');
  eq(dom.window.CountingQuest.chantText(), '',
    'decode: no chant exists before the answer');
  const chips = [...doc.querySelectorAll('.cq-chip')];
  eq(chips.length, 3, 'decode: three car groups');
  deep(chips.map((c) => c.dataset.value).sort(), ['1', '2', '3'],
    'decode: target 1, rival 2, one other (3)');
  for (const chip of chips) {
    eq(chip.querySelectorAll('.cq-car').length, Number(chip.dataset.value),
      `the ${chip.dataset.value} group carries exactly that many cars`);
  }
  const rival = chips.find((c) => c.dataset.role === 'rival');
  const other = chips.find((c) => c.dataset.role === 'other');
  const target = chips.find((c) => c.dataset.role === 'target');
  const submitHome = doc.getElementById('cq-submit-home');
  const submit = doc.getElementById('cq-submit');
  eq(submitHome.hidden, true,
    'decode: the ✓ home is hidden while no preview stands');
  ok(submitHome.contains(submit),
    'decode: no ✓ stands under any chip while no preview stands');
  rival.click();
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'decode: the rival tap is a preview, never a completion');
  eq(rival.disabled, false, 'decode: the rival choice stays live');
  ok(rival.classList.contains('cq-preview'),
    'decode: the tapped chip stands ringed as the preview');
  ok(rival.closest('.cq-chip-col').contains(submit),
    'decode: the ✓ stands under the PREVIEWED chip (the co-location rule)');
  ok(!submitHome.contains(submit),
    'decode: and it has left its parked home');
  eq(chipLabel(doc), '0 victories this session',
    'decode: nothing counted yet');
  // A wrong SUBMIT: the name sounds, only the first-try
  // credit is spent — and the chip is SPENT (the entry
  // package, 2026-12-30, superseding #320's standing
  // preview): the preview clears off it, the ✓ goes
  // home, and the chip can never be previewed or
  // submitted again this exercise. It is not locked,
  // though: it stays tappable for its one remaining
  // hearing (hearing is never revoked by a submit).
  submit.click();
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'decode: a wrong submit does not complete');
  ok(!rival.classList.contains('cq-preview'),
    'decode: the wrong submit clears the preview off the spent chip');
  ok(rival.classList.contains('cq-spent'),
    'decode: the wrong-submitted chip stands spent');
  ok(submitHome.contains(submit),
    'decode: with no preview standing, the ✓ is back in its hidden home');
  eq(rival.disabled, false, 'decode: a wrong submit locks nothing');
  rival.click();
  ok(!rival.classList.contains('cq-preview'),
    'decode: the spent chip cannot be previewed again');
  other.click();
  ok(other.classList.contains('cq-preview') &&
    !rival.classList.contains('cq-preview'),
    'decode: tapping another chip moves the preview');
  ok(other.closest('.cq-chip-col').contains(submit) &&
    !rival.closest('.cq-chip-col').contains(submit),
    'decode: and the ✓ moves with it, under the newly previewed chip');
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'decode: a plain-wrong tap is only a preview too');
  target.click();
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'decode: even the target tap is only a preview');
  submit.click();
  eq(doc.getElementById('celebrate-banner').hidden, false,
    'decode: the ✓ on the target group completes the exercise');
  eq(chipLabel(doc), '1 victories this session',
    'decode: the exercise counts');
  ok(dom.window.CountingQuest.statText().includes('First-tap completions: 0'),
    'decode: the first SUBMIT was wrong, so no first-try credit — taps never score');
  eq(dom.window.CountingQuest.chantText(), 'One — one — one.',
    'decode: the reward is the number\u2019s own chant, in full');
  dom.window.close();
}

/* ---- encoding by tens: 34, counted by tens then ones ---- */
{
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=tens', 0);
  const doc = dom.window.document;
  eq(dom.window.CountingQuest.chantText(),
    'Thirty-four — ten, twenty, thirty, thirty-one, thirty-two, ' +
    'thirty-three, thirty-four — thirty-four.',
    'tens: the chant counts by tens to the last full ten, then by ones');
  eq(doc.querySelectorAll('#quantity-zone .cq-car').length, 34,
    'tens: thirty-four individual cars, never a badge');
  eq(doc.querySelectorAll('#quantity-zone .cq-tenframe').length, 3,
    'tens: three frames of ten');
  eq(doc.querySelectorAll('#quantity-zone .cq-car use[href="#car-gold"]').length, 30,
    'tens: the tens are gold — hue is place value');
  eq(doc.querySelectorAll('#quantity-zone .cq-car use[href="#car-blue"]').length, 4,
    'tens: the ones are blue');
  deep([...doc.querySelectorAll('#entry-slots > span')].map((s) => s.textContent),
    ['?', '?'], 'tens: two missing digits, place by place, in the strip');
  eq(doc.getElementById('count-equation').hidden, true, 'tens: the bar equation is hidden while the question is open');
  /* A two-digit answer takes STAGED entry (Matt, 2026-12-29):
   * the digits compose, backspace edits, the check submits —
   * nothing is judged per digit; the Enter check appears in
   * its seat only once a number stands composed. */
  const act = (a) => doc.querySelector(`#digit-pad [data-action="${a}"]`);
  deep([...doc.querySelectorAll('#digit-pad [data-digit]')]
    .map((b) => b.dataset.digit).join(''), '7894561230',
    'tens: the staged pad is the same calculator-order grid');
  eq(act('back'), null,
    'tens: the backspace is absent while nothing is composed (delete-visibility) — its seat stands empty');
  eq(act('ok'), null,
    'tens: the Enter check is absent while nothing is composed (submit-visibility) — its seat stands empty');
  deep([...doc.querySelectorAll('#entry-slots > span')].map((s) => s.textContent),
    ['?', '?'], 'tens: with no Enter on the pad there is nothing to submit — the question stands');
  key(doc, '3').click();
  deep([...doc.querySelectorAll('#entry-slots > span')].map((s) => s.textContent),
    ['3', '?'], 'tens: the composed digit fills its place and stays');
  ok(act('ok') && act('ok').classList.contains('cq-armed'),
    'tens: the check stands lit once a number stands composed');
  key(doc, '5').click();
  deep([...doc.querySelectorAll('#entry-slots > span')].map((s) => s.textContent),
    ['3', '5'], 'tens: the composition stands whole, unjudged');
  act('ok').click();
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'tens: 35 is not 34 — the wrong submission does not complete');
  eq(key(doc, '5').disabled, false,
    'tens: a wrong submission locks nothing — the digit stays live');
  /* CLEAR (the entry package, 2026-12-30, superseding
   * #320's stands-for-editing): the wrong composition
   * clears to empty and the check disarms; the next tap
   * starts the entry fresh (auto-replace). */
  deep([...doc.querySelectorAll('#entry-slots > span')].map((s) => s.textContent),
    ['?', '?'], 'tens: CLEAR — the wrong composition clears to empty');
  eq(act('ok'), null,
    'tens: the check leaves the pad on the cleared entry');
  eq(act('back'), null,
    'tens: the backspace leaves with the cleared entry too');
  key(doc, '3').click();
  deep([...doc.querySelectorAll('#entry-slots > span')].map((s) => s.textContent),
    ['3', '?'], 'tens: a fresh tap starts a fresh entry');
  act('back').click();
  deep([...doc.querySelectorAll('#entry-slots > span')].map((s) => s.textContent),
    ['?', '?'], 'tens: backspace takes the last digit back — manual clearing unchanged');
  key(doc, '3').click();
  key(doc, '4').click();
  act('ok').click();
  /* The revealed span is the read (the word page's own for
   * completed states): the number ribbon shares the
   * question box behind it as aria-hidden decoration. */
  eq(doc.querySelector('#question-box .q.revealed').textContent, '34',
    'tens: the numeral stands revealed whole — in the question box, where the question was asked');
  eq(doc.getElementById('count-equation').hidden, true,
    'tens: the bar stays hidden at the reveal — the answer lives in the question box, with its ribbon');
  deep([...doc.querySelectorAll('#count-equation > span')].map((s) => s.textContent),
    [], 'tens: the bar carries no copy of the answer');
  eq(chipLabel(doc), '1 victories this session',
    'tens: the exercise counts');
  ok(act('ok') && act('ok').disabled,
    'tens settled: the check stands inert once the exercise is complete (2027-01-02)');
  dom.window.close();
}

/* ---- decoding by tens: find 34 cars ---- */
{
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=decode-tens', 0);
  const doc = dom.window.document;
  eq(doc.getElementById('count-equation').textContent, '34',
    'decode-tens: the numeral is 34');
  const chips = [...doc.querySelectorAll('.cq-chip')];
  eq(chips.length, 3, 'decode-tens: three groups');
  const target = chips.find((c) => c.dataset.role === 'target');
  eq(target.dataset.value, '34', 'decode-tens: the target group is 34');
  eq(target.querySelectorAll('.cq-car').length, 34,
    'decode-tens: the target group carries 34 cars');
  target.click();
  doc.getElementById('cq-submit').click();
  eq(chipLabel(doc), '1 victories this session',
    'decode-tens: the exercise counts');
  eq(dom.window.CountingQuest.chantText(),
    'Thirty-four — ten, twenty, thirty, thirty-one, thirty-two, ' +
    'thirty-three, thirty-four — thirty-four.',
    'decode-tens: the reward chant counts by tens then ones');
  dom.window.close();
}

/* ---- the unified plan: arrival, restore, handoff ---- */
{
  const { sessionState } = require('./test-helpers/solve-pattern-suite-helpers.cjs');
  function bootWithPlan(url, plan) {
    const dom = new JSDOM(html, { url, runScripts: 'dangerously',
      pretendToBeVisual: true });
    if (plan) {
      dom.window.sessionStorage.setItem('solve-session:/test/',
        JSON.stringify(plan));
    }
    for (const src of scripts) dom.window.eval(src);
    return dom;
  }
  const storedPlan = (dom) => JSON.parse(
    dom.window.sessionStorage.getItem('solve-session:/test/'));
  const SNAP = { active: [
      { id: '1', stage: 3, streak: 1, encounters: 2, firstTaps: 1,
        read: false, tenure: 1 },
      { id: '2', stage: 1, streak: 0, encounters: 0, firstTaps: 0,
        read: false, tenure: 0 },
      { id: '3', stage: 1, streak: 0, encounters: 0, firstTaps: 0,
        read: false, tenure: 0 }],
    counters: { '1': 0, '2': 1, '3': 2 }, retired: [], resting: [],
    parked: [], lastPlayed: '3', debutId: null, log: [] };
  const PLAN = { v: 1, subjects: ['numbers', 'counting'], turn: 1,
    mathPage: 'addition-quest.html', theme: 'cars',
    wordMode: 'encoding', wordSnapshot: null, pendingWord: false,
    countMode: 'decoding', countSnapshot: SNAP, pendingCount: true };

  // A plan-driven arrival (no fragment): the plan's operation
  // plays, the pending mark is consumed, and the rotation
  // resumes from the snapshot the plan carried.
  {
    const dom = bootWithPlan('https://mathachoo.com/test/count-quest.html',
      JSON.parse(JSON.stringify(PLAN)));
    const stat = dom.window.CountingQuest.statText();
    ok(stat.includes('Mode: decoding') && stat.includes('Scenario: decode'),
      'plan arrival: the plan\u2019s operation names the session');
    eq(storedPlan(dom).pendingCount, false,
      'plan arrival: the pending counting turn is consumed, once');
    ok(dom.window.CountingQuest.rotationText().includes('1 \u00b7 stage 3'),
      'plan arrival: the rotation resumes from the carried snapshot');
    dom.window.close();
  }

  // A valid state link always wins: the link's session plays
  // and the plan is left exactly as it stood.
  {
    const dom = bootWithPlan(
      'https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=fresh',
      JSON.parse(JSON.stringify(PLAN)));
    const stat = dom.window.CountingQuest.statText();
    ok(stat.includes('Mode: encoding') && stat.includes('Scenario: fresh'),
      'state link: the link wins over a pending plan turn');
    eq(storedPlan(dom).pendingCount, true,
      'state link: the plan is untouched \u2014 its turn is still pending');
    dom.window.close();
  }

  // The handoff at the Next boundary: complete the counting
  // exercise, take the pattern step the win planned, and
  // leaving the visit hands the session to the math turn —
  // the page does not deal another counting exercise.
  {
    const plan = { v: 1, subjects: ['counting', 'numbers'], turn: 0,
      mathPage: 'addition-quest.html', theme: 'cars',
      wordMode: 'encoding', wordSnapshot: null, pendingWord: false,
      countMode: 'encoding', countSnapshot: null, pendingCount: true };
    const dom = bootWithPlan('https://mathachoo.com/test/count-quest.html', plan);
    const doc = dom.window.document;
    eq(storedPlan(dom).pendingCount, false,
      'handoff: the arrival consumed the counting turn');
    /* Arrival Phases (2026-12-31): a plan-driven entry stands
     * the entry pattern visit first — leave it to reach the
     * exercise the plan dealt. */
    ok(doc.body.classList.contains('pattern-entry'),
      'handoff: the entry visit stands before the dealt exercise');
    doc.getElementById('new-mystery').click();
    answerEncoding(doc, '1');
    eq(doc.getElementById('celebrate-banner').hidden, false,
      'handoff: the counting exercise completes in place');
    doc.getElementById('new-mystery').click();
    ok(doc.body.classList.contains('pattern-entry'),
      'handoff: the pattern step still follows the counted win');
    const icon = dom.window.PatternPlay
      .analyze(sessionState(dom).patternPlay).expectedNext;
    const btn = [...doc.querySelectorAll('.pattern-play-choice')]
      .find((b) => b.dataset.icon === icon);
    ok(!!btn, 'handoff: the palette offers the continuation');
    btn.click();
    doc.getElementById('new-mystery').click();
    eq(dom.window.__solveForward, 'addition-quest.html',
      'handoff: leaving the visit forwards to the math page (no ?theme= — the world travels by configuration, never by link)');
    eq(storedPlan(dom).turn, 1, 'handoff: the plan turn advanced');
    ok(storedPlan(dom).countSnapshot,
      'handoff: the counting rotation snapshot is stored for the return');
    dom.window.close();
  }
}

/* ---- the game list: one Solve, no Count card (games.html) ---- */
{
  const gamesHtml = fs.readFileSync(path.join(__dirname, 'games.html'), 'utf8');
  const cardScripts = ['profiles.js', 'word-quest-settings.js',
    'solve-session.js', 'games.js']
    .map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8'));
  const SETTINGS = { minSounds: 3, maxSounds: 3,
    decoding: { minSounds: 3, maxSounds: 4 },
    categories: { numbers: true, words: false },
    operations: { decoding: true, encoding: true },
    sync: { numbers: false, words: false, counting: false },
    numbersRanges: null,
    counting: { encoding: { lower: 0, upper: 10 },
      decoding: { lower: 0, upper: 10 } },
    countOperations: { encoding: true, decoding: true } };
  function bootGames(url, opts) {
    opts = opts || {};
    const dom = new JSDOM(gamesHtml, { url, runScripts: 'dangerously' });
    const w = dom.window;
    if (opts.seedSettings) {
      const cfg = { version: 2,
        operations: { addition: true, cancellation: true },
        modes: { guided: true, free: true },
        wordQuest: JSON.parse(JSON.stringify(opts.seedSettings)) };
      w.localStorage.setItem('quest-config:/test/:default', JSON.stringify(cfg));
      w.localStorage.setItem('quest-config:/:default', JSON.stringify(cfg));
    }
    for (const src of cardScripts) w.eval(src);
    return dom;
  }
  ok(!gamesHtml.includes('data-card="count-quest"'),
    'games.html source carries no Count Solve card markup');
  ok(!gamesHtml.includes('count-quest-card.js'),
    'games.html no longer loads the retired count-card script');
  eq(fs.existsSync(path.join(__dirname, 'count-quest-card.js')), false,
    'the count-card script is deleted, not bypassed');

  // Untouched defaults: both counting operations off, no card —
  // the list is exactly as it ships.
  let dom = bootGames('https://mathachoo.com/games.html');
  eq(dom.window.document.querySelector('[data-card="count-quest"]'), null,
    'card: defaults (operations off), no card');
  dom.window.close();

  // The fragment alone changes nothing about the list; its one
  // effect is the direct-entry marker (games.js records it now,
  // as it does for the word fragment).
  dom = bootGames('https://mathachoo.com/test/games.html#countQuest=session');
  eq(dom.window.document.querySelector('[data-card="count-quest"]'), null,
    'card: the placement fragment alone shows no card');
  eq(dom.window.sessionStorage.getItem('mathachoo:entered:/test/'), '1',
    'card: the fragment arrival records the direct-entry marker');
  dom.window.close();

  // Counting operations on: still NO second card — the one
  // Solve card stands, and its Play writes a plan that deals
  // counting turns (the fold this build makes).
  dom = bootGames('https://mathachoo.com/test/games.html',
    { seedSettings: SETTINGS });
  eq(dom.window.document.querySelector('[data-card="count-quest"]'), null,
    'card: a counting operation on, no Count card is injected');
  eq(dom.window.document.querySelectorAll('.wq-exp-tag').length, 0,
    'card: no EXPERIMENTAL tag anywhere on the picker');
  const solve = dom.window.document.querySelector('[data-card="solve"]');
  ok(solve && !solve.hidden, 'card: the one Solve card stands');
  const order = [...dom.window.document.querySelectorAll('article.choose-game')]
    .map((c) => c.dataset.card);
  deep(order, ['solve', 'free-play'],
    'card: the list is Solve and Explore, nothing between');
  solve.querySelector('a.choose-world.cars').click();
  const plan = JSON.parse(dom.window.sessionStorage
    .getItem('solve-session:/test/'));
  deep(plan.subjects, ['numbers', 'counting'],
    'card: Play writes a plan dealing counting turns');
  dom.window.close();

  // Counting only: the one Solve card's Play enters the count
  // page directly, fragment-free (the plan door marks it).
  const countOnly = JSON.parse(JSON.stringify(SETTINGS));
  countOnly.categories = { arithmetic: false, counting: true, words: false };
  dom = bootGames('https://mathachoo.com/test/games.html',
    { seedSettings: countOnly });
  eq(dom.window.document.querySelector('[data-card="count-quest"]'), null,
    'card: counting only, still no Count card');
  eq(dom.window.document.querySelector('[data-card="solve"] a.choose-world.cars')
    .getAttribute('href'), 'count-quest.html',
    'card: counting only, Solve Play enters the count page (no ?theme= — the world travels by configuration)');
  dom.window.close();

  const numbersOff = JSON.parse(JSON.stringify(SETTINGS));
  numbersOff.categories = { numbers: false, words: false };
  dom = bootGames('https://mathachoo.com/test/games.html',
    { seedSettings: numbersOff });
  eq(dom.window.document.querySelector('[data-card="count-quest"]'), null,
    'card: Numbers off, no card — as ever, absent rather than greyed');
  dom.window.close();
}

console.log(`count-quest: ${checks} checks passed`);
