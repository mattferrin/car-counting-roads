#!/usr/bin/env node
'use strict';
/* sing-speech-preemption.test.cjs — Sing and Hear again
 * cancel each other (Matt, 2027-01-01, from device play):
 * tapping Hear again stopped the song, but tapping Sing
 * while a Hear again replay was sounding left BOTH
 * playing at once. The rule: each cancels the other;
 * they never play at the same time.
 *
 * The fix is ONE shared mechanism, not per-page patches.
 * Every Sing start — the direct press and the soft-mute
 * press's armed start alike — runs through the Sing
 * component's one start door (quest-celebration.js
 * buildSing), which first stops the owner's speech
 * through the owner's own stopSpeech relay: the page's
 * one speech stopper, handed down the same relay shape
 * as the component's unmute door (party Sing: page →
 * SolveParty → celebration binding → controller hook;
 * visit Sing: page → pattern host hook). The mirror
 * direction is the speech side's standing begin duty:
 * a Hear again replay fades the songs through the
 * celebration binding's fadeMusic / cancelAudio before
 * it speaks (the tap-yield door, song-yield.test.cjs).
 * These pins hold BOTH directions — at the component,
 * and end-to-end on the real pages the door serves
 * (Count and Word at their parties; Shapes at its
 * party). The two silences are untouched: a soft-mute
 * Sing press still un-mutes first (the component pins
 * below), and only its armed start preempts. */
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
let failures = 0;
function ok(cond, msg) {
  if (!cond) { failures++; console.error('  FAIL:', msg); }
}
function eq(a, b, msg) {
  if (a !== b) {
    failures++;
    console.error('  FAIL:', msg, '(got', JSON.stringify(a),
      ', want', JSON.stringify(b), ')');
  }
}
const flush = () => new Promise((r) => setTimeout(r, 0));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, what, cap) {
  const t0 = Date.now();
  while (!fn()) {
    if (Date.now() - t0 > (cap || 8000)) throw new Error('until: ' + what);
    await sleep(25);
  }
}

/* ================= the component =================
 * The bare Sing component with an order-recording speech
 * stopper: a start stops the speech BEFORE the song
 * starts, exactly once; a stop press is not a start and
 * preempts nothing; a surface with no speech door (the
 * arithmetic lesson seats) starts exactly as before. */
function bootComponent() {
  const dom = new JSDOM('<!DOCTYPE html><body></body>', {
    url: 'https://mathachoo.com/test/word-quest.html',
    runScripts: 'dangerously', pretendToBeVisual: true });
  for (const f of ['little-treasures-registry.js',
    'little-treasures-controls.js', 'quest-celebration.js']) {
    dom.window.eval(read(f));
  }
  return dom;
}
function fakeSong() {
  return { live: false, starts: 0, stops: 0,
    playing() { return this.live; },
    start() { this.live = true; this.starts++; },
    stop() { this.live = false; this.stops++; } };
}
async function componentDirectPins() {
  /* The direct press: the speech stop lands first. */
  {
    const dom = bootComponent();
    const doc = dom.window.document;
    const song = fakeSong();
    const events = [];
    const baseStart = song.start.bind(song);
    song.start = () => { events.push('song'); baseStart(); };
    const btn = dom.window.QuestCelebration.buildSing(doc, {
      song, ariaLabel: 'Play the party song',
      stopSpeech: () => { events.push('speech-stop'); } });
    doc.body.appendChild(btn);
    btn.click();
    eq(events.join(','), 'speech-stop,song',
      'preempt: a Sing start stops the speech first, then starts the song');
    eq(song.starts, 1, 'preempt: the song started once');
    /* The stop press is not a start: nothing preempts. */
    btn.click();
    eq(song.stops, 1, 'preempt: a second press stops the song');
    eq(events.filter((e) => e === 'speech-stop').length, 1,
      'preempt: the stop press runs no speech stop');
    dom.window.close();
  }
}
async function componentArmedPins() {
  /* The soft-mute press: un-mute first, and the armed
   * start — the one that fires when the state heals,
   * carried here by the component's own refresh poll —
   * preempts exactly like a direct start. */
  {
    const dom = bootComponent();
    const doc = dom.window.document;
    const song = fakeSong();
    let muted = true; let stops = 0;
    const btn = dom.window.QuestCelebration.buildSing(doc, {
      song, ariaLabel: 'Play the party song',
      muted: () => muted,
      /* The heal lands a beat after the press, as a real
       * recovery does — the press itself starts nothing. */
      unmute: () => { setTimeout(() => { muted = false; }, 200); },
      stopSpeech: () => { stops++; } });
    doc.body.appendChild(btn);
    btn.click();
    eq(song.starts, 0, 'preempt: the muted press alone starts nothing');
    eq(stops, 0, 'preempt: nothing preempts before a start exists');
    await sleep(700);
    eq(song.starts, 1, 'preempt: the healed state fires the armed start');
    eq(stops, 1, 'preempt: the armed start stops the speech too');
    dom.window.close();
  }
}
function componentEdgePins() {
  /* No speech door: the arithmetic seats' shape — the
   * start is exactly as before, and nothing throws. */
  {
    const dom = bootComponent();
    const doc = dom.window.document;
    const song = fakeSong();
    const btn = dom.window.QuestCelebration.buildSing(doc, {
      song, ariaLabel: 'Play the lesson song' });
    doc.body.appendChild(btn);
    btn.click();
    eq(song.starts, 1, 'preempt: a Sing with no speech door starts as before');
    dom.window.close();
  }
  /* A speech stopper that throws never breaks the start. */
  {
    const dom = bootComponent();
    const doc = dom.window.document;
    const song = fakeSong();
    const btn = dom.window.QuestCelebration.buildSing(doc, {
      song, ariaLabel: 'Play the party song',
      stopSpeech: () => { throw new Error('door down'); } });
    doc.body.appendChild(btn);
    btn.click();
    eq(song.starts, 1, 'preempt: a failing speech stop never breaks the start');
    dom.window.close();
  }
}

/* ================= the wiring =================
 * The relay is one shape on every surface: each Solve
 * page hands its one speech stopper to its pattern host;
 * the host relays it beside the visit song's doors;
 * SolveParty forwards the same stopper to the shared
 * celebration binding, which hands it to the party
 * Sing's controller hook. */
function wiringPins() {
  const host = read('solve-pattern-host.js');
  ok(host.includes('patternSpeechStop: function ()') &&
     host.includes('if (deps.stopSpeech) deps.stopSpeech();'),
    'wiring: the pattern host relays the page speech stopper to the visit Sing');
  const party = read('solve-party.js');
  ok(party.includes('stopSpeech: deps.stopSpeech,'),
    'wiring: SolveParty forwards the speech stopper to the celebration binding');
  const binding = read('word-quest-celebration.js');
  ok(binding.includes('singStopSpeech: function ()') &&
     binding.includes('if (deps.stopSpeech) deps.stopSpeech();'),
    'wiring: the binding hands the speech stopper to the party Sing hook');
  const qc = read('quest-celebration.js');
  ok(qc.includes('if (hooks.singStopSpeech) hooks.singStopSpeech();'),
    'wiring: the party seat relays its speech stopper into the component');
  const pot = read('power-of-ten.js');
  ok(pot.includes('if (hooks.patternSpeechStop) hooks.patternSpeechStop();'),
    'wiring: the visit seat relays its speech stopper into the component');
  for (const page of ['word-quest.js', 'count-quest.js', 'shape-quest.js']) {
    ok(read(page).includes('stopSpeech: stopSpeech,'),
      'wiring: ' + page + ' hands its one speech stopper to its pattern host');
  }
}

/* ================= Count, on the real page =================
 * The party drive is sing-control-count.test.cjs's: the
 * visit song sings, the deal is left, the answer typed and
 * submitted, the banner presents and the closing song
 * sounds. At that party: (b) a Hear again tap yields the
 * song and the chant sounds — the standing direction,
 * pinned so it cannot regress; (a) with the song stopped,
 * a Hear again replay sounds, and a party Sing tap stops
 * EVERY sounding speech source at once and starts the
 * seat's song — the direction this fix adds. On the merged
 * post-win screen (one-post-win-screen), the Next tap
 * lands the visit and the seat takes the opening song,
 * so the (a) tap starts THAT song; the preemption it
 * proves is unchanged. (Nothing settles the screen on
 * its own: a song's ending or stopping, and the
 * performance's ending too, never move the screen —
 * only the tap does, 2027-01-02.) */
const { FakeAudioContext, fakeFetch } =
  require('./test-helpers/count-fake-audio.cjs');
const H = require('./test-helpers/sing-suite-helpers.cjs');
const countHtml = read('count-quest.html');
const countScripts = ['profiles.js', 'word-quest-settings.js',
  'theme-bundle-cars.js', 'theme-bundle-mermaids.js', 'theme-bundle-shared.js', 'theme-runtime.js', 'theme-vocab.js',
  'counting-numbers.js', 'counting-bank.js', 'reading-rotation.js',
  'counting-session.js', 'counting-decode.js', 'narration-hold.js', 'counting-transport.js', 'counting-voices.js', 'count-prompt.js',
  'pattern-victories.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js',
  'little-treasures-registry.js', 'little-treasures-controls.js', 'little-treasures-quest.js',
  'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js', 'quest-range.js', 'addition-engine.js',
  'cancellation-engine.js', 'quest-progression.js', 'power-of-ten.js',
  'quest-pattern-entry.js', 'solve-pattern-host.js', 'count-quest-pattern.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'solve-framing.js',
  'counting-cars.js', 'counting-alpha.js', 'solve-submit-ledger.js', 'count-entry-display.js', 'count-pad.js', 'count-arrival.js', 'count-seed.js', 'count-next.js', 'solve-session.js', 'solve-stage.js', 'count-quest.js']
  .map(read);
function bootCount(plan) {
  const dom = new JSDOM(countHtml, {
    url: 'https://mathachoo.com/test/count-quest.html',
    runScripts: 'dangerously', pretendToBeVisual: true });
  dom.window.scrollTo = () => {};
  dom.window.Math.random = () => 0;
  dom.window.AudioContext = FakeAudioContext;
  dom.window.fetch = fakeFetch;
  if (plan) dom.window.sessionStorage.setItem('solve-session:/test/', plan);
  for (const src of countScripts) dom.window.eval(src);
  return dom;
}
async function spritesReady(dom) {
  await until(() => dom.window.CountingQuest.chantVoices &&
    dom.window.CountingQuest.chantVoices.sprites === 'ready',
    'count party: the sprites are ready');
}
async function driveToCountParty(from) {
  const dom = bootCount(null);
  const doc = dom.window.document;
  await spritesReady(dom);
  await until(() => H.liveOf(H.openingOf(from)).length === 1,
    'count party: the visit song sings');
  doc.getElementById('new-mystery').click();
  await until(() => H.liveOf(H.speechSources(from)).length >= 1,
    'count party: the question speaks');
  await H.endAllSpeech(from);
  await until(() => dom.window.CountingQuest.arrivalState() === 'open',
    'count party: the arrival opens');
  const value = doc.querySelectorAll('#quantity-zone .cq-car').length;
  ok(value > 0, 'count party: the exercise has a countable scene');
  for (const d of String(value)) {
    doc.querySelector('#digit-pad [data-digit="' + d + '"]').click();
    await flush();
  }
  doc.querySelector('#digit-pad [data-action="ok"]').click();
  await flush();
  await H.endAllSpeech(from);
  await until(() => !H.banner(doc).hidden &&
    H.liveOf(H.closingOf(from)).length === 1,
    'count party: the banner presents and the closing song sounds');
  return { dom, doc };
}
async function countPartyPins() {
  /* (b) the standing direction: Hear again yields the song. */
  {
    const from = FakeAudioContext.instances.length;
    const { dom, doc } = await driveToCountParty(from);
    doc.getElementById('entry-replay').click();
    await until(() => H.liveOf(H.closingOf(from)).length === 0,
      'count (b): the Hear again tap stops the closing song');
    ok(H.liveOf(H.speechSources(from)).length >= 1,
      'count (b): the chant sounds in the song\u2019s place');
    H.endAllSpeech(from);
    dom.window.close();
  }
  /* (a) the new direction: Sing stops the speech. */
  {
    const from = FakeAudioContext.instances.length;
    const { dom, doc } = await driveToCountParty(from);
    const sing = H.celebSingOf(doc);
    sing.click(); /* stop the song first: a quiet field */
    await until(() => H.liveOf(H.closingOf(from)).length === 0,
      'count (a): the party song stops');
    /* Nothing settles the screen on its own (2027-01-02):
     * the stop settled nothing, and the performance's end
     * would settle nothing either — the Next tap lands
     * the visit through the page's manual path. */
    doc.getElementById('new-mystery').click();
    await until(() => doc.body.classList.contains('pattern-entry'),
      'count (a): the Next tap lands the visit', 16000);
    doc.getElementById('entry-replay').click();
    await until(() => H.liveOf(H.speechSources(from)).length >= 1,
      'count (a): the Hear again replay sounds');
    sing.click();
    await until(() => H.liveOf(H.openingOf(from)).length === 1,
      'count (a): the Sing tap starts the opening song');
    eq(H.liveOf(H.speechSources(from)).length, 0,
      'count (a): every sounding speech source stops at the Sing tap');
    dom.window.close();
  }
}

/* ================= Word, on the real page =================
 * The same door, the page whose speech player is the
 * reading voices: boot under the framing kit (its sources
 * carry stopped flags), leave the visit, answer the
 * encounter letter by letter through the page's own
 * keyboard until the party presents and the closing song
 * sounds — then the same two directions as Count. */
const wordHtml = read('word-quest.html');
const { makeAudioKit } =
  require('./test-helpers/word-quest-framing-harness.cjs');
function bootWordPage() {
  const dom = new JSDOM(wordHtml, {
    url: 'https://mathachoo.com/test/word-quest.html',
    runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window;
  const audio = makeAudioKit('running');
  audio.kit.unlocked = true;
  w.fetch = audio.fetchImpl;
  w.AudioContext = audio.AudioContext;
  w.sessionStorage.setItem('solve-session:/test/', H.planSeed('words'));
  const doc = w.document;
  for (const script of doc.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (filename !== 'release-check.js') w.eval(read(filename));
  }
  return { dom, doc, sources: audio.sources };
}
const isSpeechSrc = (s) => s.buffer && /audio\/(girl|boy)\//.test(s.buffer.__url);
const isClosingSrc = (s) => s.buffer && /look-again/.test(s.buffer.__url);
const liveClosing = (sources) => sources.filter((s) => isClosingSrc(s) && !s.stopped);
const isOpeningSrc = (s) => s.buffer && /lets-find-out-why/.test(s.buffer.__url);
const liveOpening = (sources) => sources.filter((s) => isOpeningSrc(s) && !s.stopped);
/* The party presents while the completion chain's tail
 * is still stepping, and the replay lock is held until
 * it settles: a Hear again tap lands only once the page
 * is quiet (no new source for a beat). */
async function untilQuiet(sources) {
  let last = sources.length;
  let quietSince = Date.now();
  const t0 = Date.now();
  while (Date.now() - quietSince < 300) {
    if (Date.now() - t0 > 8000) throw new Error('until: page never quiet');
    await sleep(50);
    if (sources.length !== last) {
      last = sources.length;
      quietSince = Date.now();
    }
  }
}
async function driveToWordParty() {
  const { dom, doc, sources } = bootWordPage();
  await until(() => sources.some((s) => s.buffer &&
    /lets-find-out-why/.test(s.buffer.__url) && !s.stopped),
    'word party: the visit song sings');
  doc.getElementById('new-mystery').click();
  await until(() => doc.getElementById('sound-toggle') &&
    doc.getElementById('sound-toggle').dataset.soundState === 'ready',
    'word party: the encounter is dealt');
  const bannerEl = doc.getElementById('celebrate-banner');
  for (let guard = 0; guard < 40 && bannerEl.hidden; guard++) {
    const slots = [...doc.querySelectorAll('#word-equation > span')];
    const idx = slots.findIndex((s) => s.classList.contains('q'));
    if (idx === -1) { await sleep(100); continue; }
    const id = doc.getElementById('pic-use').getAttribute('href')
      .replace('#pic-', '');
    const unit = dom.window.ReadingWords.wordById(id).units[idx].g;
    const filled = slots[idx].textContent.replace(/\?/g, '').length;
    const letter = unit.charAt(filled);
    /* A slot already full is a stage mid-sequence: its
     * response plays out, then the stage advances — wait. */
    if (!letter) { await sleep(150); continue; }
    await until(() => [...doc.querySelectorAll('.wq-key-live')]
      .some((b) => b.dataset.letter === letter && !b.disabled),
      'word party: the key for ' + letter + ' stands', 6000);
    [...doc.querySelectorAll('.wq-key-live')]
      .find((b) => b.dataset.letter === letter && !b.disabled).click();
    doc.getElementById('wq-submit').click();
    await sleep(120);
  }
  eq(bannerEl.hidden, false, 'word party: the banner presents');
  await until(() => liveClosing(sources).length === 1,
    'word party: the closing song sounds');
  return { dom, doc, sources };
}
/* A Hear again tap at the party: if the completion
 * chain's tail still holds the replay lock, the tap is
 * spent fading the song and starts nothing — a child's
 * natural second tap, once the lock has released, is
 * what starts the replay. Returns the source mark from
 * before the tap. */
async function tapHearAgainWord(doc, sources) {
  const mark = sources.length;
  doc.getElementById('chant-replay').click();
  const t0 = Date.now();
  while (Date.now() - t0 < 700) {
    if (sources.slice(mark).some(isSpeechSrc)) return mark;
    await sleep(25);
  }
  doc.getElementById('chant-replay').click();
  return mark;
}
async function wordPartyPins() {
  /* (b) the standing direction. */
  {
    const { dom, doc, sources } = await driveToWordParty();
    await untilQuiet(sources);
    const mark = await tapHearAgainWord(doc, sources);
    await until(() => liveClosing(sources).length === 0,
      'word (b): the Hear again tap stops the closing song');
    ok(sources.slice(mark).some(isSpeechSrc),
      'word (b): the chant sounds in the song\u2019s place');
    dom.window.close();
  }
  /* (a) the new direction. */
  {
    const { dom, doc, sources } = await driveToWordParty();
    const sing = H.celebSingOf(doc);
    sing.click();
    await until(() => liveClosing(sources).length === 0,
      'word (a): the party song stops');
    /* Nothing settles the screen on its own (2027-01-02):
     * the Next tap lands the visit through the page's
     * manual path. */
    doc.getElementById('new-mystery').click();
    await until(() => doc.body.classList.contains('pattern-entry'),
      'word (a): the Next tap lands the visit', 16000);
    await untilQuiet(sources);
    const mark = await tapHearAgainWord(doc, sources);
    await until(() => sources.slice(mark).some(isSpeechSrc),
      'word (a): the Hear again replay sounds');
    const sounding = sources.slice(mark).filter(isSpeechSrc);
    sing.click();
    await until(() => liveOpening(sources).length === 1,
      'word (a): the Sing tap starts the opening song');
    ok(sounding.every((s) => s.stopped),
      'word (a): the sounding speech clip stops at the Sing tap');
    await sleep(900);
    eq(sources.slice(mark).filter(isSpeechSrc).length, sounding.length,
      'word (a): the chant chain stays cut — no further speech starts');
    dom.window.close();
  }
}

/* ================= Shapes, on the real page =================
 * The third page the door serves: its speech rides the
 * shapes voices over the shared counting transport, and
 * its stopper is the same one-line handoff. First
 * encounter under a zeroed random is Circle, find-shape
 * (shape-quest.test.cjs's standing drive). */
const shapeHarness = require('./shape-quest-harness.cjs');
/* Shapes speech rides its own voices context (its sprite
 * is not the numbers sprite the shared helpers key on),
 * so this section classifies sources itself: everything
 * started that is not a song is speech. */
function shapeSources(from) {
  const out = [];
  for (const ctx of FakeAudioContext.instances.slice(from)) {
    for (const s of ctx.sources) if (s.started) out.push(s);
  }
  return out;
}
const shapeSpeech = (from) => shapeSources(from)
  .filter((s) => s.buffer && !/lets-find-out-why|look-again/.test(String(s.buffer.__file)));
const liveShapeSpeech = (from) => shapeSpeech(from).filter((s) => s.live);
async function endShapeSpeech(from) {
  for (let i = 0; i < 40; i++) {
    await flush();
    const live = liveShapeSpeech(from);
    if (!live.length) return;
    live[0].finish();
  }
  throw new Error('shapes speech never settled');
}
function bootShapePage() {
  const dom = shapeHarness.bootDom(
    'https://mathachoo.com/test/shape-quest.html');
  dom.window.Math.random = () => 0;
  dom.window.AudioContext = FakeAudioContext;
  dom.window.fetch = fakeFetch;
  dom.window.sessionStorage.setItem('solve-session:/test/',
    H.planSeed('shapes'));
  for (const src of shapeHarness.scripts) dom.window.eval(src);
  return dom;
}
async function driveToShapeParty(from) {
  const dom = bootShapePage();
  const doc = dom.window.document;
  await until(() => H.liveOf(H.openingOf(from)).length === 1,
    'shapes party: the visit song sings');
  doc.getElementById('new-mystery').click();
  await until(() => [...doc.querySelectorAll('.sq-choice')]
    .some((b) => b.dataset.shapeId === 'circle'),
    'shapes party: the Circle encounter stands');
  await endShapeSpeech(from);
  [...doc.querySelectorAll('.sq-choice')]
    .find((b) => b.dataset.shapeId === 'circle').click();
  doc.getElementById('sq-submit').click();
  /* The praise chain steps on clip ends and timed beats
   * alike: drain speech as it sounds until the party
   * presents and its song is on the air. */
  {
    const t0 = Date.now();
    while ((H.banner(doc).hidden ||
      H.liveOf(H.closingOf(from)).length !== 1) &&
      Date.now() - t0 < 15000) {
      const live = liveShapeSpeech(from);
      if (live.length) live[0].finish();
      await sleep(100);
    }
  }
  eq(H.banner(doc).hidden, false, 'shapes party: the banner presents');
  eq(H.liveOf(H.closingOf(from)).length, 1,
    'shapes party: the closing song sounds');
  return { dom, doc };
}
async function shapePartyPins() {
  /* (b) the standing direction. */
  {
    const from = FakeAudioContext.instances.length;
    const { dom, doc } = await driveToShapeParty(from);
    doc.getElementById('chant-replay').click();
    await until(() => H.liveOf(H.closingOf(from)).length === 0,
      'shapes (b): the Hear again tap stops the closing song');
    ok(liveShapeSpeech(from).length >= 1,
      'shapes (b): the question sounds in the song\u2019s place');
    await endShapeSpeech(from);
    dom.window.close();
  }
  /* (a) the new direction. */
  {
    const from = FakeAudioContext.instances.length;
    const { dom, doc } = await driveToShapeParty(from);
    const sing = H.celebSingOf(doc);
    sing.click();
    await until(() => H.liveOf(H.closingOf(from)).length === 0,
      'shapes (a): the party song stops');
    /* Nothing settles the screen on its own (2027-01-02):
     * the Next tap lands the visit through the page's
     * manual path. */
    doc.getElementById('new-mystery').click();
    await until(() => doc.body.classList.contains('pattern-entry'),
      'shapes (a): the Next tap lands the visit', 16000);
    doc.getElementById('chant-replay').click();
    await until(() => liveShapeSpeech(from).length >= 1,
      'shapes (a): the Hear again replay sounds');
    sing.click();
    await until(() => H.liveOf(H.openingOf(from)).length === 1,
      'shapes (a): the Sing tap starts the opening song');
    eq(liveShapeSpeech(from).length, 0,
      'shapes (a): every sounding speech source stops at the Sing tap');
    dom.window.close();
  }
}

(async () => {
  await componentDirectPins();
  await componentArmedPins();
  componentEdgePins();
  wiringPins();
  await countPartyPins();
  await wordPartyPins();
  await shapePartyPins();
  if (failures) {
    console.error('sing-speech-preemption: ' + failures + ' failure(s)');
    process.exit(1);
  }
  console.log('sing-speech-preemption: all pins pass');
})().catch((e) => { console.error(e); process.exit(1); });
