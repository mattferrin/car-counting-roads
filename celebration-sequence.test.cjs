'use strict';
/* Celebration sequence — praise BEFORE the celebration
 * song, on every Solve page, on every exercise (the commit
 * contract, solve-party.js celebrateCommitted).
 *
 * Matt's device report (2026-12-30): the celebration
 * (closing) song was not sounding in Count Solve encoding.
 * Root cause, proven by the first version of this suite:
 * the song's once-per-exercise claim is scoped by
 * setJingleExercise, and the Count page only ever scoped
 * its ARRIVAL (the opening song's playOpening) — so the
 * first exercise's song played, and every later exercise's
 * celebration attempt read the arrival exercise's spent
 * claim and was refused in silence. (The praise ordering
 * itself was sound; the song was never preempted — it was
 * never allowed.) The fix keys the sequence off each
 * subject's committed-answer event through the shared
 * contract: the contract scopes the song to the committed
 * exercise, runs the subject's praise chain, and presents
 * the party (whose binding holds the one song trigger)
 * only when the chain completes.
 *
 * Pins here:
 *  - Count encoding: three exercises in one session EACH
 *    get exactly one celebration song, started only after
 *    that exercise's praise chain has fully ended (asserted
 *    on the audio sources themselves, never on timings),
 *    under three distinct claim scopes.
 *  - Count encoding, rapid taps during the praise: the
 *    mashing changes nothing — one chain, no early song,
 *    the song still follows the chain.
 *  - Word encoding: two completions each get their song,
 *    after their correct plans.
 *  - The contract's shape, statically: both Solve
 *    controllers route their commits through
 *    celebrateCommitted; the song trigger lives only in
 *    the shared binding; neither controller calls it.
 * Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

const { FakeAudioContext, fakeFetch, flush, sleep, until,
  makeEndAllSpeech } = require('./test-helpers/count-fake-audio.cjs');

/* Source classification across both pages' contexts: the
 * two songs are recognised by their decoded file; every
 * other started source is speech (Count's slices carry no
 * file; its phrases and all of Word's clips do). */
function started(from) {
  const out = [];
  for (const ctx of FakeAudioContext.instances.slice(from || 0)) {
    for (const s of ctx.sources) if (s.started) out.push(s);
  }
  return out;
}
const fileOf = (s) => (s.buffer && s.buffer.__file) || '';
const lookAgain = (from) => started(from)
  .filter((s) => fileOf(s).includes('look-again'));
const openingSong = (from) => started(from)
  .filter((s) => fileOf(s).includes('lets-find-out-why'));
const speech = (from) => started(from)
  .filter((s) => !fileOf(s).includes('look-again') &&
    !fileOf(s).includes('lets-find-out-why'));
const liveSpeech = (from) => speech(from).filter((s) => s.live);
const endAllSpeech = makeEndAllSpeech(liveSpeech);

/* Drain a praise/correct chain one source at a time,
 * asserting at every step that no celebration song starts
 * while speech from the chain is still sounding. */
async function drainChain(from, songsBefore, label) {
  for (let i = 0; i < 60; i++) {
    await flush();
    eq(lookAgain(from).length, songsBefore,
      label + ': no celebration song starts while the praise chain sounds');
    const live = liveSpeech(from);
    if (!live.length) return;
    live[0].finish();
    await sleep(5);
  }
  throw new Error(label + ': the praise chain never settled');
}

/* After the chain: the party presents and the song starts,
 * alone on the air. */
async function expectSong(from, total, label) {
  await until(() => lookAgain(from).length === total,
    label + ': the celebration song starts after the praise');
  await flush();
  eq(liveSpeech(from).length, 0,
    label + ': the song starts with no speech still sounding');
  const live = lookAgain(from).filter((s) => s.live);
  eq(live.length, 1, label + ': exactly one song is sounding');
}

const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');

/* ================= Count encoding ================= */
const countHtml = read('count-quest.html');
const countScripts = ['profiles.js', 'word-quest-settings.js',
  'theme-bundle-cars.js', 'theme-bundle-mermaids.js', 'theme-bundle-shared.js', 'theme-runtime.js', 'theme-vocab.js',
  'counting-numbers.js', 'counting-bank.js', 'reading-rotation.js',
  'counting-session.js', 'counting-decode.js', 'narration-hold.js', 'counting-transport.js', 'counting-voices.js',
  'pattern-victories.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js',
  'little-treasures-registry.js', 'little-treasures-controls.js', 'little-treasures-quest.js',
  'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js', 'quest-range.js', 'addition-engine.js',
  'cancellation-engine.js', 'quest-progression.js', 'power-of-ten.js',
  'quest-pattern-entry.js', 'solve-pattern-host.js', 'count-quest-pattern.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'solve-framing.js',
  'counting-cars.js', 'counting-alpha.js', 'solve-submit-ledger.js', 'count-entry-display.js', 'count-pad.js', 'count-arrival.js', 'count-seed.js', 'count-next.js', 'solve-stage.js', 'count-prompt.js', 'count-quest.js']
  .map(read);

function bootCount() {
  const dom = new JSDOM(countHtml, {
    url: 'https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=fresh',
    runScripts: 'dangerously', pretendToBeVisual: true });
  dom.window.Math.random = () => 0;
  dom.window.AudioContext = FakeAudioContext;
  dom.window.fetch = fakeFetch;
  dom.window.scrollTo = () => {};
  for (const src of countScripts) dom.window.eval(src);
  return dom;
}
const key = (doc, d) => doc.querySelector(`#digit-pad [data-digit="${d}"]`);

async function countExercise(dom, from, n) {
  const doc = dom.window.document;
  const value = doc.querySelectorAll('#quantity-zone .cq-car').length;
  const label = 'count exercise ' + n + ' (value ' + value + ')';
  const digits = String(value).split('');
  for (const d of digits) { key(doc, d).click(); await flush(); }
  /* The taps only preview; the pad's check commits, at
   * every digit count (the separate-submit model). */
  doc.querySelector('#digit-pad [data-action="ok"]').click();
  await flush();
  await drainChain(from, n - 1, label);
  eq(doc.getElementById('celebrate-banner').hidden, false,
    label + ': the party presents when the praise chain completes');
  await expectSong(from, n, label);
  const claims = Object.keys(dom.window.sessionStorage)
    .filter((k) => k.includes('look-again-played'));
  eq(claims.length, n,
    label + ': the song claim is scoped to this exercise (' +
    claims.join(', ') + ')');
  lookAgain(from).forEach((s) => { if (s.live) s.finish(); });
  await flush();
}

async function countMain() {
  const from = FakeAudioContext.instances.length;
  const dom = bootCount();
  const doc = dom.window.document;
  await until(() => dom.window.CountingQuest.chantVoices &&
    dom.window.CountingQuest.chantVoices.sprites === 'ready',
    'count: sprites ready');
  /* The arrival (Arrival Phases): a state-link entry is
   * dealt at once in quiet — no Start, no gate — and the
   * question chant plays out on its own once the voices
   * are ready; drain it to its finish. */
  await until(() => FakeAudioContext.instances.slice(from)
      .some((c) => c.sources.some((s) => s.started)),
    'count: the question chant sounds');
  await endAllSpeech(from);
  await flush();
  eq(dom.window.CountingQuest.arrivalState(), 'open',
    'count: the first exercise is open');
  for (let n = 1; n <= 3; n++) {
    await countExercise(dom, from, n);
    if (n < 3) {
      doc.getElementById('new-mystery').click(); // the pattern step
      await flush(); await sleep(200);
      doc.getElementById('new-mystery').click(); // leave it: a new exercise
      await flush(); await sleep(200);
      await endAllSpeech(from); // the new exercise's chant
      await flush();
    }
  }
  dom.window.close();
}

/* Rapid taps during the praise: nothing extra sounds, the
 * song is not early, and it still follows the chain. */
async function countRapidTap() {
  const from = FakeAudioContext.instances.length;
  const dom = bootCount();
  const doc = dom.window.document;
  await until(() => dom.window.CountingQuest.chantVoices &&
    dom.window.CountingQuest.chantVoices.sprites === 'ready',
    'rapid: sprites ready');
  /* Arrival Phases: no Start handoff — the dealt question
   * sounds on its own; drain it to its finish. */
  await until(() => FakeAudioContext.instances.slice(from)
      .some((c) => c.sources.some((s) => s.started)),
    'rapid: the question chant sounds');
  await endAllSpeech(from);
  await flush();
  key(doc, '1').click(); // the correct digit previews (fresh value is 1)
  await flush();
  const speechBefore = speech(from).length; // the preview's own name is not the chain
  doc.querySelector('#digit-pad [data-action="ok"]').click(); // the check answers
  await flush();
  ok(liveSpeech(from).length >= 1, 'rapid: the praise chain is sounding');
  /* The mash: pad keys and the Hear again seat, repeatedly.
   * (The top seat is hidden in the arrival's steady state —
   * Start is retired — so it is not a tappable surface.) */
  for (let r = 0; r < 3; r++) {
    for (const d of ['2', '5', '9', '1']) {
      const k = key(doc, d);
      if (k) k.click();
    }
    const strip = doc.getElementById('entry-replay');
    if (strip) strip.click();
    await flush();
  }
  eq(lookAgain(from).length, 0,
    'rapid: no celebration song during the praise, however much tapping');
  await drainChain(from, 0, 'rapid');
  /* The chain was exactly the undisturbed ladder: praise-good,
   * praise-right, and the count-off for 1 (zero, one) — the
   * encoding correct response is the pure count from zero
   * (2027-01-02 ruling), not the chant plan's bookends. */
  eq(speech(from).length - speechBefore, 4,
    'rapid: the mash started no extra speech — one chain of four parts');
  await expectSong(from, 1, 'rapid');
  dom.window.close();
}

/* ================= Word encoding ================= */
const wordHtml = read('word-quest.html');
const wordScripts = ['profiles.js', 'word-quest-settings.js',
  'theme-bundle-cars.js', 'theme-bundle-mermaids.js', 'theme-bundle-shared.js', 'theme-runtime.js', 'theme-vocab.js',
  'reading-words.js', 'reading-rotation.js', 'reading-session.js',
  'solve-submit-ledger.js', 'arrow-render.js', 'reading-trace-geometry.js', 'reading-trace.js', 'reading-decode.js', 'reading-naked.js', 'reading-alpha.js',
  'reading-keyboard.js', 'solve-framing.js', 'reading-chant.js', 'word-arrival.js', 'reading-submit.js', 'reading-word-clips.js', 'reading-letter-clips.js',
  'reading-voice-warm.js', 'narration-hold.js', 'reading-letter-channel.js', 'reading-plans.js', 'reading-voices.js', 'little-treasures-registry.js',
  'little-treasures-controls.js', 'little-treasures-quest.js',
  'quest-songs.js', 'quest-audio.js',
  'celebration-fallback.js', 'quest-celebration.js',
  'quest-range.js', 'addition-engine.js',
  'cancellation-engine.js', 'pattern-victories.js', 'pattern-units.js',
  'pattern-state.js', 'pattern-play.js', 'quest-progression.js',
  'power-of-ten.js', 'quest-pattern-entry.js', 'solve-pattern-host.js',
  'word-quest-pattern.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'solve-stage.js', 'word-stage.js', 'word-equation.js', 'word-quest.js']
  .map(read);

function bootWord() {
  const dom = new JSDOM(wordHtml, {
    url: 'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh',
    runScripts: 'dangerously', pretendToBeVisual: true });
  let seed = 987654321;
  dom.window.Math.random = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  dom.window.AudioContext = FakeAudioContext;
  dom.window.fetch = fakeFetch;
  dom.window.scrollTo = () => {};
  for (const src of wordScripts) dom.window.eval(src);
  return dom;
}
function currentWordId(dom) {
  const w = dom.window;
  const chant = w.ReadingQuest.chantText().toUpperCase();
  const lines = w.ReadingQuest.rotationText().split('\n').slice(0, 3);
  for (const line of lines) {
    const id = line.split(' · ')[0];
    if (chant.includes(id.toUpperCase())) return id;
  }
  return null;
}
async function wordExercise(dom, from, n) {
  const doc = dom.window.document;
  /* The encounter's own chant plays out first (the opening
   * song's source ends with the narration fade). */
  for (let i = 0; i < 80; i++) {
    await flush();
    const songs = openingSong(from).filter((s) => s.live);
    if (songs.length) { songs[0].finish(); continue; }
    const live = liveSpeech(from);
    if (!live.length) break;
    live[0].finish();
    await sleep(5);
  }
  const id = currentWordId(dom);
  ok(!!id, 'word exercise ' + n + ': the current word is known');
  const word = dom.window.ReadingWords.wordById(id);
  const letter = word.units[0].g;
  const keyBtn = [...doc.querySelectorAll('.wq-key-live')]
    .find((b) => b.dataset.letter === letter);
  ok(!!keyBtn, 'word exercise ' + n + ': the target key is live');
  keyBtn.click(); // a tap only hears + previews now (separate submit)
  doc.getElementById('wq-submit').click(); // the check button answers
  await drainChain(from, n - 1, 'word exercise ' + n + ' (' + id + ')');
  eq(doc.getElementById('celebrate-banner').hidden, false,
    'word exercise ' + n + ': the party presents when the plan completes');
  await expectSong(from, n, 'word exercise ' + n);
  lookAgain(from).forEach((s) => { if (s.live) s.finish(); });
  await flush();
}
async function wordMain() {
  const from = FakeAudioContext.instances.length;
  const dom = bootWord();
  const doc = dom.window.document;
  /* The arrival: Start hands off, the encounter is dealt,
   * and its chant plays out inside the first exercise's own
   * preamble below — the same handoff countMain makes. */
  doc.getElementById('chant-replay').click();
  await flush();
  for (let n = 1; n <= 2; n++) {
    await wordExercise(dom, from, n);
    if (n < 2) {
      doc.getElementById('new-mystery').click(); // the pattern step
      await flush(); await sleep(200);
      doc.getElementById('new-mystery').click(); // leave it: a new word
      await flush(); await sleep(200);
    }
  }
  dom.window.close();
}

/* ================= the contract's shape ================= */
function contractPins() {
  const party = read('solve-party.js');
  ok(party.includes('celebrateCommitted') &&
     party.includes("party.scopeExercise(commit.exerciseId + '/' + (++commitSeq))"),
    'contract: SolveParty scopes the song at the commit event, sequenced by the contract itself');
  const binding = read('word-quest-celebration.js');
  ok(binding.includes('function scopeExercise(id)') &&
     binding.includes('transport.setJingleExercise(id)'),
    'contract: the shared binding scopes the transport');
  const count = read('count-quest.js');
  eq(count.split('solveParty.celebrateCommitted').length - 1, 2,
    'contract: Count commits through the contract in both operations');
  const word = read('word-quest.js');
  eq(word.split('solveParty.celebrateCommitted({').length - 1, 2,
    'contract: Word commits through the contract in both operations');
  const naked = read('reading-naked.js');
  ok(naked.includes('S.celebrateCommitted') &&
     word.includes('celebrateCommitted: solveParty.celebrateCommitted'),
    'contract: the naked capstone commits through the contract too');
  ok(!count.includes('playCelebrationSong') &&
     !word.includes('playCelebrationSong'),
    'contract: neither Solve controller touches the song trigger — it lives in the shared binding alone');
  const mathA = read('addition-quest.js');
  const mathC = read('cancellation-quest.js');
  for (const [name, src] of [['addition', mathA], ['cancellation', mathC]]) {
    ok(src.indexOf('await narrateVictory(answer);') !== -1 &&
       src.indexOf('celebration.playCelebrationSong()') >
         src.indexOf('await narrateVictory(answer);'),
      'contract: ' + name + ' keeps its commit-keyed order (narration, then the song trigger)');
  }
}

/* ================= the bounded fallback =================
 * The contract's rescue (Matt, 2026-12-30, the Shapes
 * soft-lock): a praise chain that NEVER reports — dead
 * audio, a hung clip load — must still reach its
 * presentation, as an interrupted one, within the bound;
 * a chain that reports in time presents exactly once,
 * uninterrupted, and the bound never re-presents it; a
 * chain that throws setting out presents at once. Driven
 * against SolveParty alone, with a stub celebration
 * binding, so the pin is the shared contract itself —
 * every subject routing through it (Word, Count, Shapes)
 * carries the same protection. */
async function watchdogMain() {
  const src = read('solve-party.js');
  function bootParty(boundMs) {
    const dom = new JSDOM('<!DOCTYPE html><body>' +
      '<div id="banner" hidden></div><p id="cheer" hidden></p>' +
      '<button id="next" hidden></button></body>', {
      url: 'https://mathachoo.com/test/shape-quest.html',
      runScripts: 'dangerously', pretendToBeVisual: true });
    dom.window.WordQuestCelebration = { create: () => ({
      cancel() {}, cancelAudio() {}, present() {}, scopeExercise() {} }) };
    dom.window.eval(src);
    dom.window.SolveParty.COMMIT_BOUND_MS = boundMs;
    const party = dom.window.SolveParty.create({
      banner: dom.window.document.getElementById('banner'),
      cheer: dom.window.document.getElementById('cheer'),
      next: dom.window.document.getElementById('next'),
      soundOn: () => true, stopSpeech: () => {} });
    return { dom, party };
  }
  /* Never-reporting chain: presented by the bound, as
   * interrupted, not before it. */
  {
    const { dom, party } = bootParty(250);
    let presented = null;
    party.celebrateCommitted({ exerciseId: 'wd-never',
      praise: () => {}, present: (i) => { presented = i; } });
    await sleep(80);
    eq(presented, null, 'watchdog: a live chain is not cut early');
    await until(() => presented !== null,
      'watchdog: the bound presents a chain that never reports');
    eq(presented, true,
      'watchdog: the bound presentation is the interrupted kind');
    dom.window.close();
  }
  /* In-time chain: presents once, uninterrupted; the
   * bound stays silent afterwards. */
  {
    const { dom, party } = bootParty(250);
    let calls = 0, presented = null;
    party.celebrateCommitted({ exerciseId: 'wd-intime',
      praise: (done) => setTimeout(() => done(false), 40),
      present: (i) => { calls++; presented = i; } });
    await until(() => presented !== null, 'watchdog: an in-time chain presents');
    eq(presented, false, 'watchdog: an in-time presentation is uninterrupted');
    await sleep(400);
    eq(calls, 1, 'watchdog: the bound never re-presents a settled commit');
    dom.window.close();
  }
  /* Throwing chain: presented at once, as interrupted. */
  {
    const { dom, party } = bootParty(250);
    let presented = null;
    party.celebrateCommitted({ exerciseId: 'wd-throw',
      praise: () => { throw new Error('door dead'); },
      present: (i) => { presented = i; } });
    eq(presented, true,
      'watchdog: a chain that throws setting out presents at once, interrupted');
    dom.window.close();
  }
}

async function main() {
  contractPins();
  await watchdogMain();
  await countMain();
  await countRapidTap();
  await wordMain();
  console.log(`celebration-sequence: ${checks} checks passed`);
}

const watchdog = setTimeout(() => {
  console.error('celebration-sequence: timed out');
  process.exit(1);
}, 240000);
main().then(() => clearTimeout(watchdog))
  .catch((e) => { console.error(e); process.exit(1); });
