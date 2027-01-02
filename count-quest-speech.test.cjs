'use strict';
/* Count Solve — the speech door and the tap-result lock
 * (Matt's device verdict, 2026-12-29, second round; the
 * lock refined by his near-miss correction, same day).
 *
 * Three behaviours, pinned with a fake AudioContext whose
 * sources the suite ends by hand, so playback lifetimes are
 * exact rather than timed:
 *
 *  1. THE DOOR (counting-voices.js, module level): one
 *     utterance at a time. A new entry — a digit's name,
 *     the correct response, a fresh chant — stops the
 *     previous utterance's sources and retires its chain,
 *     so two of the page's sounds can never be heard
 *     together, whatever the controller's token does
 *     (tap results reuse the chant's token; the token
 *     alone could not serialise them, and the pile-up was
 *     real: five rapid wrong taps sounded four names at
 *     once). The module carries no rival response at all.
 *  2. THE SPLIT (the page, encoding + decoding): a WRONG
 *     ENCODING pick — the rival included — speaks only the
 *     picked number's name, UNLOCKED: every input stays
 *     live, no key wears .cq-result, and any next tap cuts
 *     the name at the door and lands (a speaking tap
 *     supersedes it — and since 2027-01-02 the staged
 *     intermediate-digit taps are speaking taps too: each
 *     speaks its digit through the same door). A
 *     wrong DECODING pick instead counts its group aloud —
 *     the counted steps alone, no whole bookends, no bare
 *     total (Matt, 2026-12-30: the bare name was the
 *     prompt's own token, and echo-matching it replaced
 *     the counting the exercise exists to elicit) —
 *     likewise UNLOCKED, its objects lighting in turn,
 *     and a new tap cuts the count at the door the same
 *     way. The tap-result LOCK holds for the correct
 *     answer's sequence alone: inputs disabled, the
 *     tapped key or chip wearing .cq-result, releasing
 *     from the sequence's own done — never a fixed
 *     delay. A wrong encoding key still retires itself
 *     (the ordinary wrong-tap rule); that is the key's
 *     own state, not the lock.
 *  3. THE TRANSITION: answering through to the party and
 *     taking Next leaves nothing of the outgoing exercise
 *     sounding or yet to start — beginTurn stops the
 *     speech, and the party only ever presents after the
 *     correct response has ended.
 *
 * The icon half of the same verdict (the banner Next's
 * unconstrained sparkles) is pinned in count-quest.test.cjs
 * (the page links the icon sheet) and measured in the
 * real-browser acceptance drive; jsdom applies no
 * stylesheets here, so no geometry is asserted in this
 * suite. Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

/* ---------- fake audio ----------
 * The Count suites' one shared harness
 * (test-helpers/count-fake-audio.cjs): a running context
 * whose sources end only when the suite ends them. */
const { FakeAudioContext, fakeFetch, flush, until, sleep,
  makeEndAllSpeech } = require('./test-helpers/count-fake-audio.cjs');
/* The page's speech sources: everything the voices
 * context started (its slices and its praise phrases —
 * both are made on that one context). */
function speechSources(fromInstance) {
  const out = [];
  for (const ctx of FakeAudioContext.instances.slice(fromInstance || 0)) {
    if (!ctx.voicesCtx) continue;
    for (const s of ctx.sources) if (s.started) out.push(s);
  }
  return out;
}
const liveSpeech = (from) => speechSources(from).filter((s) => s.live);

const endAllSpeech = makeEndAllSpeech(liveSpeech);
/* The arrival's Start handoff: the tap fades the song and
 * the exercise's question sounds (count-arrival.js). */
async function startHandoff(doc, from) {
  /* Arrival Phases (2026-12-31): no Start tap exists — a
   * direct entry's question sounds on its own. */
  await until(() => liveSpeech(from).length === 1,
    'arrival: the question sounds on its own');
}
/* ---------- the page boot (count-quest.test.cjs's own
 * script list, with the fake audio installed) ---------- */
const html = fs.readFileSync(path.join(__dirname, 'count-quest.html'), 'utf8');
const scripts = ['profiles.js', 'word-quest-settings.js',
  'theme-bundle-cars.js', 'theme-bundle-mermaids.js', 'theme-bundle-shared.js', 'theme-runtime.js', 'theme-vocab.js',
  'counting-numbers.js', 'counting-bank.js', 'reading-rotation.js',
  'counting-session.js', 'counting-decode.js', 'narration-hold.js', 'counting-transport.js', 'counting-voices.js',
  'pattern-victories.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js',
  'little-treasures-registry.js', 'little-treasures-controls.js', 'little-treasures-quest.js',
  'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js', 'quest-range.js', 'addition-engine.js',
  'cancellation-engine.js', 'quest-progression.js', 'power-of-ten.js',
  'quest-pattern-entry.js', 'solve-pattern-host.js', 'count-quest-pattern.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'solve-framing.js', 'counting-cars.js', 'counting-alpha.js', 'solve-submit-ledger.js', 'count-entry-display.js', 'count-pad.js', 'count-arrival.js', 'count-seed.js', 'count-next.js', 'solve-session.js', 'solve-stage.js', 'count-prompt.js', 'count-quest.js']
  .map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8'));

function boot(url) {
  const dom = new JSDOM(html, { url, runScripts: 'dangerously',
    pretendToBeVisual: true });
  dom.window.Math.random = () => 0;
  dom.window.AudioContext = FakeAudioContext;
  dom.window.fetch = fakeFetch;
  for (const src of scripts) dom.window.eval(src);
  return dom;
}
function key(doc, d) {
  return doc.querySelector(`#digit-pad [data-digit="${d}"]`);
}
const allKeysDisabled = (doc) =>
  [...doc.querySelectorAll('#digit-pad [data-digit]')].every((b) => b.disabled);

/* ================= 1. the door, module level ================= */
async function doorSection() {
    const from = FakeAudioContext.instances.length;
    globalThis.CountingBank = require('./counting-bank.js');
    globalThis.CountingNumbers = require('./counting-numbers.js');
    const savedFetch = globalThis.fetch;
    const savedAC = globalThis.AudioContext;
    globalThis.fetch = fakeFetch;
    globalThis.AudioContext = FakeAudioContext;
    try {
      require('./counting-transport.js');
      require('./narration-hold.js');
      require('./counting-voices.js');
      const CountingVoices = globalThis.CountingVoices;
      let token = 0;
      const voices = CountingVoices.create({
        soundOn: () => true, chantToken: () => token, report: () => {} });
      voices.warm();
      await until(() => voices.spritesReady(), 'door: sprites ready');

      // A chant starts; a digit's name supersedes it — the
      // chant's sounding buffer is stopped, never overlapped.
      voices.speakChantFor(token, 5, 'boy', 'girl', {});
      await until(() => liveSpeech(from).length === 1, 'door: chant sounding');
      const chantSrc = liveSpeech(from)[0];
      let nameDone = false;
      voices.speakName(token, 3, 'boy', () => { nameDone = true; });
      eq(chantSrc.stopped, true,
        'door: the name stops the chant\u2019s sounding buffer at once');
      await until(() => liveSpeech(from).length === 1 && !nameDone,
        'door: the name is sounding, alone');
      eq(liveSpeech(from).length, 1, 'door: exactly one utterance at a time');
      liveSpeech(from)[0].finish();
      await flush();
      eq(nameDone, true, 'door: the name\u2019s done fires when it ends');

      await doorSupersedeSection(voices, from, token);
    } finally {
      globalThis.fetch = savedFetch;
      globalThis.AudioContext = savedAC;
    }
}

/* A wrong pick's name is sounding; the correct response
 * supersedes it — the name is cut at the door and its done
 * still answers, so nothing that tracked the name can be
 * stranded. And the module surface itself is pinned: no
 * rival response exists to wire up. */
async function doorSupersedeSection(voices, from, token) {
  eq(typeof voices.speakRivalResponse, 'undefined',
    'door: the module carries no rival response');
  let nameDone = false;
  voices.speakName(token, 2, 'boy', () => { nameDone = true; });
  await until(() => liveSpeech(from).length === 1,
    'door: the wrong pick\u2019s name is sounding');
  const nameSrc = liveSpeech(from)[0];
  let correctDone = false;
  voices.speakCorrectResponse(token, 2, 'boy', 'girl',
    { done: () => { correctDone = true; } });
  eq(nameSrc.stopped, true,
    'door: the correct response stops the name at once');
  await flush();
  eq(nameDone, true,
    'door: a cut name\u2019s done still fires');
  await endAllSpeech(from);
  eq(correctDone, true,
    'door: the correct response’s done fires at its end');
  eq(liveSpeech(from).length, 0, 'door: quiet at the end');
}

/* ============ 1b. the count-aloud, module level ============
 * Decoding's tap speech (speakStepsFor): the counted
 * steps alone — no whole bookends, so no bare total —
 * through the same door discipline as the chant: onStep
 * per step, done at the end, a new utterance cuts it
 * mid-march. Zero's count is the single zero step. */
async function stepsDoorCtx() {
    const from = FakeAudioContext.instances.length;
    globalThis.CountingBank = require('./counting-bank.js');
    globalThis.CountingNumbers = require('./counting-numbers.js');
    const savedFetch = globalThis.fetch;
    const savedAC = globalThis.AudioContext;
    globalThis.fetch = fakeFetch;
    globalThis.AudioContext = FakeAudioContext;
    require('./counting-transport.js');
      require('./narration-hold.js');
      require('./counting-voices.js');
    let lastInfo = null;
    const voices = globalThis.CountingVoices.create({
      soundOn: () => true, chantToken: () => 0,
      report: (info) => { lastInfo = info; } });
    voices.warm();
    await until(() => voices.spritesReady(), 'steps: sprites ready');
    return { from: from, voices: voices,
      plan: () => lastInfo.lastPlan,
      restore: () => {
        globalThis.fetch = savedFetch;
        globalThis.AudioContext = savedAC;
      } };
}

async function doorStepsSection() {
    const ctx = await stepsDoorCtx();
    try {
      await stepsPlanChecks(ctx);
      await stepsZeroChecks(ctx);
      await stepsCutChecks(ctx);
    } finally { ctx.restore(); }
}

async function stepsPlanChecks(ctx) {
    const stepsHeard = [];
    let stepsDone = false;
    ctx.voices.speakStepsFor(0, 3, 'boy', 'girl', {
      onStep: (v) => stepsHeard.push(v),
      done: () => { stepsDone = true; } });
    deep(ctx.plan(), [1, 2, 3],
      'steps: the plan is the counted steps alone — no whole bookends, no bare total');
    await endAllSpeech(ctx.from);
    await flush();
    deep(stepsHeard, [1, 2, 3], 'steps: onStep fires per step, in order');
    eq(stepsDone, true, 'steps: the count\u2019s done fires at its end');

    // The chant for the same number keeps its bookends —
    // the contrast is the rule: the reward may state the
    // total (it is the answer, celebrated); a choice
    // tap may not.
    ctx.voices.speakChantFor(0, 3, 'boy', 'girl', {});
    deep(ctx.plan(), [3, 1, 2, 3, 3],
      'steps: the chant plan still opens and closes on the whole number');
    await endAllSpeech(ctx.from);
    await flush();
}

async function stepsZeroChecks(ctx) {
    // Zero: the lone zero step — say "zero", once, and
    // its onStep lights nothing (there is nothing to
    // light; the step's value is 0).
    const zeroSteps = [];
    let zeroDone = false;
    const beforeZero = speechSources(ctx.from).length;
    ctx.voices.speakStepsFor(0, 0, 'boy', 'girl', {
      onStep: (v) => zeroSteps.push(v),
      done: () => { zeroDone = true; } });
    deep(ctx.plan(), [0], 'steps: zero\u2019s plan is the single zero step');
    await until(() => liveSpeech(ctx.from).length === 1, 'steps: the zero sounds');
    await endAllSpeech(ctx.from);
    await flush();
    eq(speechSources(ctx.from).length - beforeZero, 1,
      'steps: zero sounds exactly once — one step, one clip');
    deep(zeroSteps, [0], 'steps: the zero step fires onStep with 0');
    eq(zeroDone, true, 'steps: zero\u2019s done fires');
}

async function stepsCutChecks(ctx) {
    // A new utterance cuts a count mid-march, the door's
    // rule: the count's done still answers, and no
    // further step starts.
    let cutDone = false;
    ctx.voices.speakStepsFor(0, 5, 'boy', 'girl',
      { done: () => { cutDone = true; } });
    await until(() => liveSpeech(ctx.from).length === 1, 'steps: the count is marching');
    const marching = liveSpeech(ctx.from)[0];
    const startedAtCut = speechSources(ctx.from).length;
    ctx.voices.speakName(0, 2, 'boy', () => {});
    eq(marching.stopped, true,
      'steps: a new utterance stops the count\u2019s sounding step');
    await flush();
    eq(cutDone, true, 'steps: a cut count\u2019s done still fires');
    await endAllSpeech(ctx.from);
    await flush();
    eq(speechSources(ctx.from).length, startedAtCut + 1,
      'steps: the cut count starts no further step — only the name sounded');
}

/* ================= 2. the split, encoding ================= */
async function encodingSection() {
    const from = FakeAudioContext.instances.length;
    const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=fresh');
    const doc = dom.window.document;
    await until(() => dom.window.CountingQuest.chantVoices &&
      dom.window.CountingQuest.chantVoices.sprites === 'ready',
      'encoding: sprites ready');
    // The arrival owns the first exercise (count-arrival.js):
    // a direct entry asks in quiet; ending the question opens.
    eq(dom.window.CountingQuest.arrivalState(), 'question',
      'arrival: the session opens in the question state');
    await startHandoff(doc, from);
    await endAllSpeech(from);
    await flush();
    eq(dom.window.CountingQuest.arrivalState(), 'open',
      'arrival: the exercise opens when its question ends');

    // A small key tap: its name sounds, UNLOCKED — and the
    // key itself stays live (the separate-submit model:
    // a tap is a preview, and nothing about a preview can
    // retire a key).
    key(doc, '7').click();
    await until(() => liveSpeech(from).length === 1, 'encoding: the name sounds');
    const name7 = liveSpeech(from)[0];
    eq(key(doc, '8').disabled, false,
      'unlocked: the pad stays live while a name sounds');
    eq(key(doc, '1').disabled, false,
      'unlocked: the correct key stays live, above all');
    eq(key(doc, '7').disabled, false,
      'unlocked: the tapped key itself stays live — nothing retires');
    eq(doc.querySelectorAll('.cq-result').length, 0,
      'unlocked: no key wears the result emphasis for a preview');

    // A mash tap LANDS now: it cuts the sounding name at
    // the door and speaks its own.
    key(doc, '8').click();
    await flush();
    eq(name7.stopped, true,
      'interrupt: the next tap cuts the sounding name at the door');
    await until(() => liveSpeech(from).length === 1,
      'interrupt: the new name sounds, alone');
    eq(key(doc, '8').disabled, false,
      'interrupt: the second tapped key stays live too');
    eq(key(doc, '1').disabled, false,
      'interrupt: the pad is still live');
    liveSpeech(from)[0].finish();
    await flush();

    // A stop ends the name: the sound toggle mid-name.
    key(doc, '3').click(); // a near digit: its name sounds
    await until(() => liveSpeech(from).length === 1, 'mute: the name sounds');
    doc.getElementById('sound-toggle').click();
    await flush();
    eq(liveSpeech(from).length, 0, 'mute: the name is stopped');
    doc.getElementById('sound-toggle').click(); // sound back on

    await encodingRivalSection(doc, from);
    return { dom, doc, from };
}

/* The rival key: no ceremony at all — its name alone,
 * unlocked, exactly like any other key's preview. The
 * correct tap lands DURING the name: it cuts the name at
 * the door and swaps the preview — and still nothing is
 * answered. The CHECK press is what engages the lock,
 * for the correct sequence alone; the check itself
 * stands inert on the pad for the lock's duration (the
 * settled pad is the live pad, 2027-01-02) and the
 * party presents. */
async function encodingRivalSection(doc, from) {
  const before = speechSources(from).length;
  key(doc, '2').click();
  await until(() => liveSpeech(from).length === 1, 'rival: its name sounds');
  const nameSrc = liveSpeech(from)[0];
  const started = speechSources(from).slice(before);
  eq(started.length, 1, 'rival: exactly one sound starts for the pick');
  ok(!started[0].buffer || !started[0].buffer.__file,
    'rival: the one sound is a number name, not a phrase clip');
  eq(key(doc, '1').disabled, false,
    'rival: the pad stays live — no lock for a preview');
  eq(doc.querySelectorAll('.cq-result').length, 0,
    'rival: no emphasis for a preview');
  key(doc, '1').click(); // the correct tap, mid-name
  await flush();
  eq(nameSrc.stopped, true,
    'interrupt: the correct tap cuts the rival\u2019s name at once');
  ok(!allKeysDisabled(doc),
    'preview: the correct tap alone takes no lock — it is not the answer');
  doc.querySelector('#digit-pad [data-action="ok"]').click();
  await until(() => liveSpeech(from).length >= 1, 'correct: the ladder sounds');
  ok(allKeysDisabled(doc),
    'correct lock: every pad key is disabled during the correct sequence');
  ok(doc.querySelector('#digit-pad [data-action="ok"]') &&
    doc.querySelector('#digit-pad [data-action="ok"]').disabled,
    'correct lock: the check stands inert during the result beat — the settled pad keeps the whole keypad (layout identity, 2027-01-02)');
  await endAllSpeech(from);
  await flush();
  eq(doc.querySelectorAll('.cq-result').length, 0,
    'correct lock: the emphasis is gone with the sequence');
}

/* ============ 3. the transition, same page ============ */
async function transitionSection({ dom, doc, from }) {
    // The encoding section ended with the correct sequence
    // finished and the party presented.
    await flush();
    eq(doc.getElementById('celebrate-banner').hidden, false,
      'transition: the party presents after the correct response');
    const preNext = speechSources(from);
    ok(preNext.length > 0 && preNext.every((s) => !s.live),
      'transition: nothing is sounding when Next is offered');
    doc.getElementById('new-mystery').click();
    await flush();
    ok(doc.body.classList.contains('pattern-entry'),
      'transition: Next presents the pattern step, as after every win');
    ok(preNext.every((s) => !s.live),
      'transition: nothing from the outgoing exercise is live after Next');
    const startedAtNext = speechSources(from).length;
    doc.getElementById('new-mystery').click(); // leave the visit: a new exercise
    await flush();
    ok(speechSources(from).slice(0, startedAtNext).every((s) => !s.live),
      'transition: no outgoing source starts late, either');
    eq(dom.window.CountingQuest.statText().includes('Encounters completed: 1'),
      true, 'transition: the completed exercise stands counted');
    dom.window.close();
}

/* ================= 2b. the split, decoding ================= */
async function decodingSection() {
    const from = FakeAudioContext.instances.length;
    const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=decode');
    const doc = dom.window.document;
    await until(() => dom.window.CountingQuest.chantVoices &&
      dom.window.CountingQuest.chantVoices.sprites === 'ready',
      'decoding: sprites ready');
    // The arrival, decoding side: the prompt sounds on its own.
    await startHandoff(doc, from);
    /* The prompt is two beats now ("Tap", then the name —
     * Matt, 2026-12-31): end the whole utterance, not its
     * first beat, before the choices can open. */
    await endAllSpeech(from);
    await flush();
    eq(dom.window.CountingQuest.arrivalState(), 'open', 'decoding arrival: the choices open when the prompt ends');
    const chips = [...doc.querySelectorAll('.cq-chip')];
    const rival = chips.find((c) => c.dataset.role === 'rival');
    const other = chips.find((c) => c.dataset.role === 'other');
    const target = chips.find((c) => c.dataset.role === 'target');
    const Bank = dom.window.CountingBank;
    const lastPlan = () => dom.window.CountingQuest.chantVoices.lastPlan;

    // A wrong quantity: it COUNTS aloud — the counted
    // steps alone, no bookends, no bare name (the
    // giveaway ruling) — UNLOCKED, its objects lighting
    // in turn.
    const rivalSteps = Bank.countSteps(Number(rival.dataset.value));
    const beforeRival = speechSources(from).length;
    rival.click();
    await until(() => liveSpeech(from).length === 1, 'decoding: the rival\u2019s count sounds');
    deep(lastPlan(), rivalSteps,
      'decoding: the tap\u2019s plan is the counted steps alone — the bare total is never stated');
    ok(chips.every((c) => !c.disabled),
      'decoding unlocked: every choice stays live during the count');
    eq(doc.querySelectorAll('.cq-result').length, 0,
      'decoding unlocked: no chip wears the emphasis for a wrong pick');
    eq(rival.querySelectorAll('.cq-car-lit').length, rivalSteps[0],
      'decoding: the count\u2019s first step lights the rival\u2019s objects up to that step');
    // The count marches through every step: exactly one
    // clip per counted step, each ending into the next.
    await endAllSpeech(from);
    await flush();
    eq(speechSources(from).length - beforeRival, rivalSteps.length,
      'decoding: the count sounds exactly one clip per counted step');
    eq(rival.querySelectorAll('.cq-car-lit').length, Number(rival.dataset.value),
      'decoding: at the count\u2019s end the rival\u2019s objects all stand lit');
    eq(rival.disabled, false, 'decoding unlocked: the rival choice is live again after its count');

    await decodingInterruptSection({ doc, from, chips, rival, other, target, Bank, lastPlan });
    dom.window.close();
}

/* ============ the correct response's count lights in step ============
 * Matt's device verdict (2027-01-01, encoding-by-tens):
 * after the right answer "it counts but it doesn't
 * highlight the entities being counted, like it does in
 * the beginning". Mechanism: the opening chant leaves
 * the whole group lit (its lights accumulate and nothing
 * resets them), so the correct response's count re-lit a
 * saturated group and no march was visible. Every count
 * presentation starts from a dark group — the question
 * chant and its Hear again already unlight at their
 * start; the correct response's dispatch is the same
 * presentation and takes the same reset. Pinned here as
 * the lit count's course through the correct sequence:
 * full from the question, back to dark as the response
 * begins, then the counted steps in order to the whole. */
async function encodingCorrectLightSection() {
  const from = FakeAudioContext.instances.length;
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=tens');
  const doc = dom.window.document;
  const lit = () => doc.querySelectorAll('#quantity-zone .cq-car-lit').length;
  const cars = () => doc.querySelectorAll('#quantity-zone .cq-car').length;
  await until(() => dom.window.CountingQuest.chantVoices &&
    dom.window.CountingQuest.chantVoices.sprites === 'ready',
    'correct-light: sprites ready');
  await until(() => liveSpeech(from).length === 1, 'correct-light: the question chant sounds');
  await endAllSpeech(from);
  await flush();
  eq(lit(), cars(), 'correct-light: the question chant leaves the group fully lit');
  await until(() => dom.window.CountingQuest.arrivalState() === 'open',
    'correct-light: the exercise opens');
  const value = cars();
  for (const d of String(value)) key(doc, d).click();
  await endAllSpeech(from);
  await flush();
  doc.querySelector('#digit-pad [data-action="ok"]').click();
  await flush();
  const course = [];
  for (let i = 0; i < 160; i++) {
    const live = liveSpeech(from);
    if (course[course.length - 1] !== lit()) course.push(lit());
    if (!live.length) {
      await flush(); await sleep(20);
      if (!liveSpeech(from).length) break;
      continue;
    }
    live[0].finish();
    await flush(); await sleep(20);
  }
  ok(course.includes(0),
    'correct-light: the correct response starts from a dark group (the reset) — course ' + course.join(','));
  const steps = [...new Set(course.filter((v) => v > 0))];
  deep(steps, [...steps].sort((a, b) => a - b),
    'correct-light: the count lights the entities in step order — course ' + course.join(','));
  eq(course[course.length - 1], value,
    'correct-light: the count ends with the whole group lit');
  deep(dom.window.CountingQuest.chantVoices.lastPlan,
    dom.window.Array.from({ length: value + 1 }, (_, v) => v),
    'correct-light: the page\u2019s encoding response ran the pure count-off plan — zero to the answer, by ones (2027-01-02)');
  dom.window.close();
}

async function main() {
  await doorSection();
  await doorStepsSection();
  const ctx = await encodingSection();
  await transitionSection(ctx);
  await encodingCorrectLightSection();
  await decodingSection();
  console.log(`count-quest-speech: ${checks} checks passed`);
}

const watchdog = setTimeout(() => {
  console.error('count-quest-speech: timed out');
  process.exit(1);
}, 60000);
main().then(() => clearTimeout(watchdog))
  .catch((e) => { console.error(e); process.exit(1); });


async function decodingInterruptSection(ctx) {
    const { doc, from, chips, rival, other, target, Bank, lastPlan } = ctx;
    // The other wrong quantity behaves identically — and the target
    // tap lands DURING its count, cuts it, and moves the preview.
    // The ✓ press takes the lock, for the correct sequence alone.
    other.click();
    await until(() => liveSpeech(from).length === 1, 'decoding: the other count sounds');
    deep(lastPlan(), Bank.countSteps(Number(other.dataset.value)),
      'decoding: the other chip counts its own steps');
    eq(rival.querySelectorAll('.cq-car-lit').length, 0,
      'decoding: the new count clears the previous chip\u2019s light');
    const otherStep = liveSpeech(from)[0];
    target.click();
    await flush();
    eq(otherStep.stopped, true,
      'decoding interrupt: the target tap cuts the sounding count');
    ok(chips.every((c) => !c.disabled),
      'decoding preview: the target tap alone takes no lock');
    ok(target.classList.contains('cq-preview'),
      'decoding preview: the target chip stands ringed as the preview');
    doc.getElementById('cq-submit').click();
    await flush();
    ok(chips.every((c) => c.disabled),
      'decoding lock: every choice is disabled during the correct sequence');
    ok(target.classList.contains('cq-result'),
      'decoding lock: the target chip wears the emphasis');
    await endAllSpeech(from);
    await flush();
    eq(doc.getElementById('celebrate-banner').hidden, false, 'decoding: the party presents after the correct sequence');
    eq(rival.disabled, false, 'decoding lock: the lock released with the sequence');
    eq(doc.querySelectorAll('.cq-result').length, 0, 'decoding lock: the emphasis is gone with the sequence');
}