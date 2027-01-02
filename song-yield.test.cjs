'use strict';
/* A tap's sound fades the song — the one shared cut rule
 * (Matt, 2026-12-31, from his Drop 8 play on Word Solve
 * decoding: the exercise completed, the closing song was
 * playing, and tapping the picture buttons to hear their
 * words sang the words OVER the song — the song never
 * yielded).
 *
 * THE RULE, as Matt stated it: whenever you tap a button
 * to hear a sound, the thing currently playing — a song —
 * fades out and stops, quickly, in the one shared way,
 * everywhere. Not a hard cut: a quick fade, then stop. A
 * song is ambience until interrupted; a tap's sound is
 * intent, and intent wins immediately. A song cut by a tap
 * is never lost — the deliberate replay path (the Sing
 * work) can always bring it back.
 *
 * THE LINE (drawn explicitly, reconciling PR #404):
 *  - SONGS yield: the createJingle music enumerated in
 *    quest-songs.js (opening Find Out Why, closing Look
 *    Again, the move jingles; the inverse/Power families
 *    keep their existing dominance rules, untouched here).
 *    The yield is the shared facade's fadeMusic
 *    (word-quest-celebration.js): 150 ms for Look Again
 *    and the other default-fade songs, 400 ms for Find
 *    Out Why (its established tap fade). The tapped sound
 *    starts as the fade begins — no dead wait.
 *  - SHORT SPEECH CLIPS never yield to this rule: the
 *    canonical word/name/digit/letter clips AND the short
 *    praise/chant clip sequences are not songs. One clip
 *    cutting another stays the token supersession (#388).
 *    PR #404's settlement stands for clips: a settled
 *    Shapes tap may speak over the praise sequence (the
 *    praise source is NOT stopped — pinned below). What
 *    #404 could not license is the song: the celebration
 *    song starts only AFTER the praise chain completes
 *    (solve-party.js: praise first, present after), so a
 *    settled tap during the song interrupts music, not
 *    praise — and the song fades and stops.
 *
 * THE BUILD: the narration paths already faded at their
 * begin (chant / correct-response chains). The gap was
 * the deliberate tap-to-hear dispatches in the three
 * Solve controllers, which spoke without ever calling
 * fadeMusic. Each now yields first, through the ONE
 * facade: Word's speakLetter / speakWordClip / speakBlend,
 * Count's speakWrongName / speakCountAloud /
 * speakPromptName, Shapes' speakItemName / tapPop and
 * the Hear again seat. (Count's settled-board taps are
 * being made live by a parallel build; they will speak
 * through these same dispatches, so the yield covers
 * them by construction.)
 *
 * PINS, two levels:
 *  - AT THE DOOR (every tap path): the transport's
 *    fadeFindOutWhy + fadeLookAgain are recorded at the
 *    facade's own transport, the speech door's calls
 *    beside them, in order — a tap's fades land BEFORE
 *    its sound.
 *  - ON THE SOURCES (Word decoding — Matt's screen —
 *    and Shapes find-name): with the song's own buffer
 *    source live, a settled tap STOPS it (the fade's
 *    stop) and starts the tapped word's/name's source;
 *    and a settled Shapes tap during the PRAISE leaves
 *    the praise source sounding (the clip line).
 * On the pre-fix tree the door pins fail (no fades on the
 * tap paths at all) and the source pins fail (the song
 * source stays live over the settled tap).
 * Mocked transport / jsdom establish control flow, not
 * device audio fidelity: the ear verdict is Matt's
 * natural-entry check on device.
 * Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const { FakeAudioContext, fakeFetch, flush, sleep, until,
  makeEndAllSpeech } = require('./test-helpers/count-fake-audio.cjs');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');

/* ---------- sources (the celebration suite's scheme) ---------- */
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
const speech = (from) => started(from)
  .filter((s) => !fileOf(s).includes('look-again') &&
    !fileOf(s).includes('lets-find-out-why'));
const liveSpeech = (from) => speech(from).filter((s) => s.live);
const endAllSpeech = makeEndAllSpeech(liveSpeech);

/* End speech sources one at a time until the celebration
 * song's source stands (the praise ladder runs first, by
 * the commit contract — the song can only follow it). */
async function drainToSong(from, label) {
  for (let i = 0; i < 400; i++) {
    await flush();
    if (lookAgain(from).some((s) => s.live)) return;
    const live = liveSpeech(from);
    if (live.length) { live[0].finish(); }
    await sleep(10);
  }
  throw new Error(label + ': the celebration song never started');
}

/* ---------- the door recorder ----------
 * Wrap the ONE QuestAudio transport create (the facade's
 * song transport) and one speech door's create, into a
 * single ordered event log. */
function wrapTransport(w, events) {
  const create = w.QuestAudio.create;
  w.QuestAudio.create = function (deps) {
    const t = create(deps);
    const fadeO = t.fadeFindOutWhy, fadeC = t.fadeLookAgain,
      playC = t.playLookAgain;
    t.fadeFindOutWhy = function () { events.push('fade:opening'); return fadeO(); };
    t.fadeLookAgain = function () { events.push('fade:closing'); return fadeC(); };
    t.playLookAgain = function () { events.push('song:closing'); return playC.apply(null, arguments); };
    return t;
  };
}
function wrapDoor(w, globalName, methods, events) {
  const create = w[globalName].create;
  w[globalName].create = function (deps) {
    const v = create(deps);
    for (const [method, label] of Object.entries(methods)) {
      if (typeof v[method] !== 'function') continue;
      const orig = v[method];
      v[method] = function () { events.push(label); return orig.apply(null, arguments); };
    }
    return v;
  };
}
/* From a mark in the log, the tap's yield (both song
 * fades) must land before the tap's own sound. */
function expectYield(events, mark, speakLabel, label) {
  const tap = events.slice(mark);
  const at = (x) => tap.indexOf(x);
  ok(at(speakLabel) >= 0, label + ': the tap sounds (' + speakLabel + ')');
  ok(at('fade:opening') >= 0 && at('fade:closing') >= 0,
    label + ': the tap yields BOTH songs (the shared fadeMusic)');
  ok(at('fade:opening') < at(speakLabel) && at('fade:closing') < at(speakLabel),
    label + ': the fades land before the tapped sound starts');
}

/* ================= Word Solve ================= */
const wordHtml = read('word-quest.html');
const wordScripts = ['profiles.js', 'word-quest-settings.js',
  'theme-bundle-cars.js', 'theme-bundle-mermaids.js', 'theme-bundle-shared.js', 'theme-runtime.js', 'theme-vocab.js', 'reading-words.js', 'reading-rotation.js', 'reading-session.js',
  'solve-submit-ledger.js', 'arrow-render.js', 'reading-trace-geometry.js', 'reading-trace.js', 'reading-decode.js', 'reading-naked.js', 'reading-alpha.js',
  'reading-keyboard.js', 'solve-framing.js', 'reading-chant.js', 'word-arrival.js', 'reading-submit.js', 'reading-word-clips.js', 'reading-letter-clips.js',
  'reading-voice-warm.js', 'narration-hold.js', 'reading-letter-channel.js', 'reading-plans.js', 'reading-voices.js', 'little-treasures-registry.js',
  'little-treasures-controls.js', 'little-treasures-quest.js',
  'quest-songs.js', 'tap-speech-dedupe.js', 'quest-audio.js',
  'celebration-fallback.js', 'quest-celebration.js',
  'quest-range.js', 'addition-engine.js',
  'cancellation-engine.js', 'pattern-victories.js', 'pattern-units.js',
  'pattern-state.js', 'pattern-play.js', 'quest-progression.js',
  'power-of-ten.js', 'quest-pattern-entry.js', 'solve-pattern-host.js',
  'word-quest-pattern.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'solve-stage.js', 'word-stage.js', 'word-equation.js', 'word-quest.js']
  .map(read);
const WORD_VOICES_IDX = wordScripts.indexOf(read('reading-voices.js'));
const WORD_AUDIO_IDX = wordScripts.indexOf(read('quest-audio.js'));

function bootWord(url) {
  const events = [];
  const dom = new JSDOM(wordHtml, { url, runScripts: 'dangerously',
    pretendToBeVisual: true });
  let seed = 987654321;
  dom.window.Math.random = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  dom.window.AudioContext = FakeAudioContext;
  dom.window.fetch = fakeFetch;
  dom.window.scrollTo = () => {};
  wordScripts.forEach((src, i) => {
    dom.window.eval(src);
    if (i === WORD_VOICES_IDX) wrapDoor(dom.window, 'ReadingVoices', {
      speakWord: 'speak:word', speakLetter: 'speak:letter',
      speakBlend: 'speak:blend' }, events);
    if (i === WORD_AUDIO_IDX) wrapTransport(dom.window, events);
  });
  return { dom, events };
}

async function wordDecoding() {
  const from = FakeAudioContext.instances.length;
  const { dom, events } = bootWord(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode');
  const doc = dom.window.document;
  doc.getElementById('chant-replay').click(); // the arrival handoff
  await flush();
  await until(() => doc.querySelectorAll('.wq-chip').length >= 3,
    'word decode: the picture choices stand');
  await endAllSpeech(from); await flush();

  /* Pre-answer: a picture tap hears its word — and yields. */
  const other = [...doc.querySelectorAll('.wq-chip')]
    .find((b) => b.dataset.role === 'other');
  let mark = events.length;
  other.click(); await flush();
  expectYield(events, mark, 'speak:word',
    'word decode, pre-answer picture tap');
  await endAllSpeech(from); await flush();

  /* Complete the exercise; the closing song starts. */
  const target = [...doc.querySelectorAll('.wq-chip')]
    .find((b) => b.dataset.role === 'target');
  target.click(); await flush();
  doc.getElementById('wq-submit').click(); await flush();
  await drainToSong(from, 'word decode');
  const song = lookAgain(from).find((s) => s.live);
  ok(!!song, 'word decode: the closing song is sounding');
  eq(doc.getElementById('celebrate-banner').hidden, false,
    'word decode: the party has presented');

  /* MATT'S SCREEN: a settled picture tap during the song.
   * The song's source stops (the fade), the tapped word's
   * source starts, and no new song starts behind it. */
  const songsBefore = lookAgain(from).length;
  const speechBefore = speech(from).length;
  mark = events.length;
  other.click(); await flush();
  expectYield(events, mark, 'speak:word',
    'word decode, settled picture tap (Matt\'s screen)');
  eq(song.live, false,
    'word decode: the settled tap stops the sounding song');
  ok(speech(from).length > speechBefore,
    'word decode: the settled tap starts the tapped word');
  await sleep(50); await flush();
  eq(lookAgain(from).length, songsBefore,
    'word decode: no new song starts behind the settled tap');
  await endAllSpeech(from);
  dom.window.close();
}

async function wordEncodingKey() {
  const from = FakeAudioContext.instances.length;
  const { dom, events } = bootWord(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh');
  const doc = dom.window.document;
  doc.getElementById('chant-replay').click(); // the arrival handoff
  await flush();
  /* The encounter's chant plays out first. */
  for (let i = 0; i < 80; i++) {
    await flush();
    const live = liveSpeech(from);
    if (!live.length) break;
    live[0].finish(); await sleep(5);
  }
  const keyBtn = doc.querySelector('.wq-key-live');
  ok(!!keyBtn, 'word encoding: a live key stands');
  const mark = events.length;
  keyBtn.click(); await flush();
  expectYield(events, mark, 'speak:letter',
    'word encoding, key tap');
  await endAllSpeech(from);
  dom.window.close();
}

/* ================= Count Solve ================= */
const countHtml = read('count-quest.html');
const countScripts = ['profiles.js', 'word-quest-settings.js',
  'theme-bundle-cars.js', 'theme-bundle-mermaids.js', 'theme-bundle-shared.js', 'theme-runtime.js', 'theme-vocab.js', 'counting-numbers.js', 'counting-bank.js', 'reading-rotation.js',
  'counting-session.js', 'counting-decode.js', 'narration-hold.js', 'counting-transport.js', 'counting-voices.js',
  'pattern-victories.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js',
  'little-treasures-registry.js', 'little-treasures-controls.js', 'little-treasures-quest.js',
  'quest-songs.js', 'tap-speech-dedupe.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js', 'quest-range.js', 'addition-engine.js',
  'cancellation-engine.js', 'quest-progression.js', 'power-of-ten.js',
  'quest-pattern-entry.js', 'solve-pattern-host.js', 'count-quest-pattern.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'solve-framing.js',
  'counting-cars.js', 'counting-alpha.js', 'solve-submit-ledger.js', 'count-entry-display.js', 'count-pad.js', 'count-arrival.js', 'count-seed.js', 'count-next.js', 'solve-stage.js', 'count-prompt.js', 'count-quest.js']
  .map(read);
const COUNT_VOICES_IDX = countScripts.indexOf(read('counting-voices.js'));
const COUNT_AUDIO_IDX = countScripts.indexOf(read('quest-audio.js'));

function bootCount(url) {
  const events = [];
  const dom = new JSDOM(countHtml, { url, runScripts: 'dangerously',
    pretendToBeVisual: true });
  dom.window.Math.random = () => 0;
  dom.window.AudioContext = FakeAudioContext;
  dom.window.fetch = fakeFetch;
  dom.window.scrollTo = () => {};
  countScripts.forEach((src, i) => {
    dom.window.eval(src);
    if (i === COUNT_VOICES_IDX) wrapDoor(dom.window, 'CountingVoices', {
      speakName: 'speak:name', speakPrompt: 'speak:name',
      speakStepsFor: 'speak:steps' }, events);
    if (i === COUNT_AUDIO_IDX) wrapTransport(dom.window, events);
  });
  return { dom, events };
}
async function countReady(dom, from) {
  await until(() => dom.window.CountingQuest.chantVoices &&
    dom.window.CountingQuest.chantVoices.sprites === 'ready',
    'count: sprites ready');
  await until(() => started(from).length > 0,
    'count: the arrival question sounds');
  await endAllSpeech(from); await flush();
}

async function countEncodingPad() {
  const from = FakeAudioContext.instances.length;
  const { dom, events } = bootCount(
    'https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=fresh');
  const doc = dom.window.document;
  await countReady(dom, from);
  const keyBtn = doc.querySelector('#digit-pad [data-digit="2"]') ||
    doc.querySelector('#digit-pad [data-digit]');
  ok(!!keyBtn, 'count encoding: a pad key stands');
  const mark = events.length;
  keyBtn.click(); await flush();
  expectYield(events, mark, 'speak:name', 'count encoding, pad key tap');
  await endAllSpeech(from);
  dom.window.close();
}

async function countDecoding() {
  const from = FakeAudioContext.instances.length;
  const { dom, events } = bootCount(
    'https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=decode');
  const doc = dom.window.document;
  await countReady(dom, from);
  /* A chip tap counts its group aloud — and yields. */
  const chip = doc.querySelector('.cq-chip');
  ok(!!chip, 'count decode: a chip stands');
  let mark = events.length;
  chip.click(); await flush();
  expectYield(events, mark, 'speak:steps', 'count decode, chip tap');
  await endAllSpeech(from); await flush();
  /* The decode zone's Hear again seat repeats the spoken
   * numeral — a tap to hear a sound, so it yields too. */
  mark = events.length;
  doc.getElementById('decode-replay').click(); await flush();
  expectYield(events, mark, 'speak:name', 'count decode, Hear again tap');
  await endAllSpeech(from);
  dom.window.close();
}

/* ================= Shape Solve ================= */
const shapeHarness = require('./shape-quest-harness.cjs');
const SHAPE_VOICES_IDX = shapeHarness.SHAPES_VOICES_IDX;
const SHAPE_AUDIO_IDX = 21; // quest-audio.js in the harness list's order (after the theme stack)

function bootShape(url) {
  const events = [];
  const dom = new JSDOM(shapeHarness.html, { url, runScripts: 'dangerously',
    pretendToBeVisual: true });
  dom.window.AudioContext = FakeAudioContext;
  dom.window.fetch = fakeFetch;
  dom.window.scrollTo = () => {};
  shapeHarness.scripts.forEach((src, i) => {
    dom.window.eval(src);
    if (i === SHAPE_VOICES_IDX) wrapDoor(dom.window, 'ShapesVoices', {
      speakShapeName: 'speak:name', speakPromptSentence: 'speak:sentence',
      tapPop: 'pop' }, events);
    if (i === SHAPE_AUDIO_IDX) wrapTransport(dom.window, events);
  });
  return { dom, events };
}

async function shapeFindName() {
  const from = FakeAudioContext.instances.length;
  const { dom, events } = bootShape(
    'https://mathachoo.com/test/shape-quest.html#v=1&kind=shapes&shape=circle&dir=find-name');
  const doc = dom.window.document;
  await until(() => started(from).length > 0,
    'shapes find-name: the arrival prompt sounds');
  await endAllSpeech(from); await flush();

  /* Hear again: a tap to hear a sound — it yields. */
  let mark = events.length;
  doc.getElementById('chant-replay').click(); await flush();
  expectYield(events, mark, 'speak:sentence',
    'shapes find-name, Hear again tap');
  await endAllSpeech(from); await flush();

  /* A name chip tap speaks its name — and yields. */
  const chips = [...doc.querySelectorAll('.sq-chip')];
  const wrong = chips.find((b) => b.dataset.shapeId !== 'circle');
  mark = events.length;
  wrong.click(); await flush();
  expectYield(events, mark, 'speak:name', 'shapes find-name, chip tap');
  await endAllSpeech(from); await flush();

  /* Complete it: target chip, then the ✓. */
  const target = chips.find((b) => b.dataset.shapeId === 'circle');
  target.click(); await flush();
  doc.getElementById('sq-submit').click(); await flush();

  /* THE CLIP LINE (PR #404), narrowed by ONE VOICE AT A TIME (Matt, 2027-01-01): a settled tap DURING the praise starts NO name of its own (the narration owns the voice; tap speech yields at the door) and leaves every praise source sounding. The tap speaks again in the song's window, below. */
  await until(() => liveSpeech(from).length >= 1,
    'shapes find-name: the praise chain is sounding');
  const praiseSources = liveSpeech(from);
  const speechBefore = speech(from).length;
  wrong.click(); await flush();
  eq(speech(from).length, speechBefore,
    'shapes find-name: the settled tap speaks nothing during the praise (one voice at a time)');
  ok(praiseSources.every((s) => s.live),
    'shapes find-name: no praise clip is stopped by the settled tap (clips are not songs)');

  /* The song follows the praise — and a settled tap in
   * the song's window stops the song, not the clips. */
  await drainToSong(from, 'shapes find-name');
  const song = lookAgain(from).find((s) => s.live);
  ok(!!song, 'shapes find-name: the closing song is sounding');
  const speechBefore2 = speech(from).length;
  mark = events.length;
  wrong.click(); await flush();
  expectYield(events, mark, 'speak:name',
    'shapes find-name, settled chip tap in the song');
  eq(song.live, false,
    'shapes find-name: the settled tap stops the sounding song');
  ok(speech(from).length > speechBefore2,
    'shapes find-name: the settled tap starts the tapped name');
  await endAllSpeech(from);
  dom.window.close();
}

async function shapeFindShapePop() {
  const from = FakeAudioContext.instances.length;
  const { dom, events } = bootShape(
    'https://mathachoo.com/test/shape-quest.html#v=1&kind=shapes&shape=circle&dir=find-shape');
  const doc = dom.window.document;
  await until(() => started(from).length > 0,
    'shapes find-shape: the arrival prompt sounds');
  await endAllSpeech(from); await flush();
  const tile = doc.querySelector('.sq-choice');
  ok(!!tile, 'shapes find-shape: a tile stands');
  const mark = events.length;
  tile.click(); await flush();
  expectYield(events, mark, 'pop', 'shapes find-shape, tile tap (the pop)');
  dom.window.close();
}

/* ================= run ================= */
(async () => {
  await wordDecoding();
  await wordEncodingKey();
  await countEncodingPad();
  await countDecoding();
  await shapeFindName();
  await shapeFindShapePop();
  console.log('song-yield: ' + checks + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
