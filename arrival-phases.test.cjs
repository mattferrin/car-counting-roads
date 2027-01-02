'use strict';
/* ARRIVAL PHASES (Matt, 2026-12-31) — the F-pins for the
 * subject pages (Count / Word / Shapes), REVISED-PREP.md §6.
 * The rule (solve-framing.js's header): Pick → Ask → Play →
 * Party. The pattern page is the universal arrival: the
 * opening song sings DURING pattern selection and only
 * there; the next exercise is not shown or dealt; Next is
 * Begin and stops the song that instant; the question then
 * asks in quiet. Start is retired — no page renders it.
 *
 * Driven on the suites' own fake-audio harnesses: song and
 * speech are asserted on the audio sources themselves,
 * never on timings. Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise(setImmediate); };
async function until(fn, what, cap) {
  const t0 = Date.now();
  while (!fn()) {
    if (Date.now() - t0 > (cap || 9000)) throw new Error('until: ' + what);
    await new Promise((r) => setTimeout(r, 25));
  }
}

/* A legacy Solve plan in sessionStorage, as SolveSession
 * writes it: the cross-page handoff marks (pendingCount /
 * pendingWord / pendingShapes) are how a subject page knows
 * its first exercise is a session entry. */
function planSeed(subject) {
  const plan = { v: 1, subjects: [subject], turn: 0,
    mathPage: 'addition-quest.html', theme: 'cars',
    wordMode: 'encoding', wordSnapshot: null, pendingWord: subject === 'words',
    countMode: 'encoding', countSnapshot: null, pendingCount: subject === 'counting',
    shapesSnapshot: null, pendingShapes: subject === 'shapes' };
  return JSON.stringify(plan);
}

/* ================= Count (count-fake-audio harness) ================= */
const { FakeAudioContext, fakeFetch, makeEndAllSpeech } =
  require('./test-helpers/count-fake-audio.cjs');
function startedSources(from, voicesWanted) {
  const out = [];
  for (const ctx of FakeAudioContext.instances.slice(from || 0)) {
    if (!!ctx.voicesCtx !== voicesWanted) continue;
    for (const s of ctx.sources) if (s.started) out.push(s);
  }
  return out;
}
const speechSources = (from) => startedSources(from, true);
const liveSpeech = (from) => speechSources(from).filter((s) => s.live);
const songSources = (from) => startedSources(from, false)
  .filter((s) => s.buffer && String(s.buffer.__file).includes('lets-find-out-why'));
const liveSong = (from) => songSources(from).filter((s) => s.live);
const endAllSpeech = makeEndAllSpeech(liveSpeech);

const countHtml = read('count-quest.html');
const countScripts = ['profiles.js', 'word-quest-settings.js',
  'counting-numbers.js', 'counting-bank.js', 'reading-rotation.js',
  'counting-session.js', 'counting-decode.js', 'narration-hold.js', 'counting-transport.js', 'counting-voices.js',
  'pattern-victories.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js',
  'little-treasures-registry.js', 'little-treasures-controls.js', 'little-treasures-quest.js',
  'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js', 'quest-range.js', 'addition-engine.js',
  'cancellation-engine.js', 'quest-progression.js', 'power-of-ten.js',
  'quest-pattern-entry.js', 'solve-pattern-host.js', 'count-quest-pattern.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'solve-framing.js',
  'counting-cars.js', 'counting-alpha.js', 'solve-submit-ledger.js', 'count-entry-display.js', 'count-pad.js', 'count-arrival.js', 'count-seed.js', 'count-next.js', 'solve-session.js', 'solve-stage.js', 'count-prompt.js', 'count-quest.js']
  .map(read);

function bootCount(url, plan, fetchImpl) {
  const dom = new JSDOM(countHtml, { url, runScripts: 'dangerously',
    pretendToBeVisual: true });
  dom.window.Math.random = () => 0;
  dom.window.AudioContext = FakeAudioContext;
  dom.window.fetch = fetchImpl || fakeFetch;
  if (plan) {
    dom.window.sessionStorage.setItem('solve-session:/test/', plan);
  }
  for (const src of countScripts) dom.window.eval(src);
  return dom;
}
const cState = (dom) => dom.window.CountingQuest.arrivalState();
const banner = (doc) => doc.getElementById('celebrate-banner');
const visitStands = (doc) => !banner(doc).hidden &&
  !!doc.querySelector('#celebrate-banner .victory-shelf');
async function spritesReady(dom) {
  await until(() => dom.window.CountingQuest.chantVoices &&
    dom.window.CountingQuest.chantVoices.sprites === 'ready',
    'count sprites ready');
}

/* F12 + F1 (Count): a session entry — bare or a planner
 * handoff landing — presents the pattern visit BEFORE any
 * exercise exists; the song sings on the visit; no Start. */
async function countEntryVisit(plan, label) {
  const from = FakeAudioContext.instances.length;
  const dom = bootCount('https://mathachoo.com/test/count-quest.html', plan);
  const doc = dom.window.document;
  await spritesReady(dom);
  await until(() => liveSong(from).length === 1, label + ': the song sounds on the visit');
  ok(visitStands(doc), label + ': F12/F1 the pattern visit stands at entry');
  eq(cState(dom), 'none', label + ': F1 no arrival has begun — nothing dealt');
  eq(doc.querySelectorAll('#question-box .cq-car').length, 0,
    label + ': F1 no counted scene is shown during Pick');
  eq(doc.getElementById('digit-zone').hidden, true,
    label + ': F1 the input zone is absent during Pick');
  eq(doc.body.textContent.includes('Start'), false,
    label + ': no Start is rendered anywhere');
  eq(speechSources(from).length, 0,
    label + ': no question is spoken during Pick');
  dom.window.close();
}

/* F5 (Count): the song ending on its own advances nothing —
 * the visit still stands, undealt, until Next. */
async function countSongEndWaits() {
  const from = FakeAudioContext.instances.length;
  const dom = bootCount('https://mathachoo.com/test/count-quest.html', null);
  const doc = dom.window.document;
  await spritesReady(dom);
  await until(() => liveSong(from).length === 1, 'F5: the song sounds');
  liveSong(from)[0].finish(); // the song ends, on its own
  await flush();
  await new Promise((r) => setTimeout(r, 300));
  ok(visitStands(doc), 'F5: the pattern page still stands after the song ends');
  eq(cState(dom), 'none', 'F5: nothing was dealt by the song ending');
  eq(speechSources(from).length, 0, 'F5: no question followed the song on its own');
  dom.window.close();
}

/* F2 + F3 + F6 + F10 (Count): Next stops the song that
 * instant; the deal happens exactly once, at the exit; the
 * question asks only after the song is off the air; the
 * exercise that plays is the rotation's recorded opening. */
async function countNextBegins() {
  const from = FakeAudioContext.instances.length;
  const dom = bootCount('https://mathachoo.com/test/count-quest.html', null);
  const doc = dom.window.document;
  await spritesReady(dom);
  await until(() => liveSong(from).length === 1, 'F2: the song sounds on the visit');
  const song = liveSong(from)[0];
  eq(speechSources(from).length, 0,
    'F3: no question is spoken while the song sounds (Pick is song-only)');
  doc.getElementById('new-mystery').click(); // Next, with no pick
  eq(song.stopped, true, 'F2: Next stops the song that instant (fade initiated on the tap)');
  eq(liveSong(from).length, 0, 'F2: no song audio remains on the air');
  eq(cState(dom), 'question', 'F6: Next with no pick still begins — the Ask follows');
  await until(() => liveSpeech(from).length === 1, 'F3: the question asks in quiet');
  ok(songSources(from).every((s) => !s.live), 'F3: the song is off the air while the question sounds');
  const rotation = dom.window.CountingQuest.rotationText();
  ok(/last played: \S+/.test(rotation), 'F10: exactly one exercise was dealt at the exit');
  await endAllSpeech(from);
  await until(() => cState(dom) === 'open', 'the exercise opens when the question ends');
  eq(doc.getElementById('digit-zone').hidden, false, 'Play: the input stands');
  /* F9: Hear again replays the question only — the song
   * door is never invoked (no new song source, ever). */
  const songsBefore = songSources(from).length;
  const speechBefore = speechSources(from).length;
  doc.getElementById('entry-replay').click();
  await until(() => speechSources(from).length > speechBefore,
    'F9: Hear again replays the question');
  eq(songSources(from).length, songsBefore,
    'F9: Hear again never invokes the song door');
  await endAllSpeech(from);
  dom.window.close();
}

/* F8 (Count): sound off — the visit is silent, Next still
 * begins, the Ask is visual, the sound-off note stands, and
 * there is no Start. Driven by failing every song fetch so
 * the shared verdict lands failed, the sound-state suites'
 * own device condition. */
async function countSoundFailed() {
  const from = FakeAudioContext.instances.length;
  const notFound = { ok: false, status: 404,
    arrayBuffer: () => Promise.reject(new Error('404')) };
  const dom = bootCount('https://mathachoo.com/test/count-quest.html', null,
    (url) => String(url).includes('lets-find-out-why')
      ? Promise.resolve(notFound) : fakeFetch(url));
  const doc = dom.window.document;
  await spritesReady(dom);
  await flush();
  eq(liveSong(from).length, 0, 'F8: no song sounds when sound has failed');
  ok(visitStands(doc), 'F8: the pattern visit still stands, silent');
  doc.getElementById('new-mystery').click();
  await until(() => cState(dom) === 'open' || cState(dom) === 'question',
    'F8: Next still begins');
  await endAllSpeech(from);
  await until(() => cState(dom) === 'open', 'F8: the exercise opens, visual only');
  eq(doc.getElementById('digit-zone').hidden, false, 'F8: Play is unchanged');
  eq(doc.body.textContent.includes('Start'), false, 'F8: no Start anywhere');
  dom.window.close();
}

/* ================= Word (framing-harness boot, seeded) =================
 * The framing harness's own boot cannot seed storage before
 * its scripts run, so this suite stands up the same boot
 * (its AudioContext kit, the page's scripts in document
 * order) with the plan written first — a picker entry and a
 * handoff landing are the same boot on this page: the
 * plan's pendingWord mark is in force. */
const wordHtml = read('word-quest.html');
const { makeAudioKit } =
  require('./test-helpers/word-quest-framing-harness.cjs');
function bootWord(plan) {
  const dom = new JSDOM(wordHtml, {
    url: 'https://mathachoo.com/test/word-quest.html',
    runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window;
  const audio = makeAudioKit('running');
  audio.kit.unlocked = true;
  w.fetch = audio.fetchImpl;
  w.AudioContext = audio.AudioContext;
  if (plan) w.sessionStorage.setItem('solve-session:/test/', plan);
  const doc = w.document;
  for (const script of doc.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (filename !== 'release-check.js') w.eval(read(filename));
  }
  return { dom, w, doc, sounded: audio.sounded,
    sources: audio.sources, kit: audio.kit };
}
const songOf = (sounded) => sounded.filter((u) => /lets-find-out-why/.test(u));
const clipsOf = (sounded) => sounded.filter((u) => /audio\/(girl|boy)\//.test(u));

/* F12 + F1 + F3 + F10 (Word): a session entry (the plan's
 * pendingWord mark in force) presents the pattern visit
 * before any word exists; the opening song sings on the
 * visit; Next stops it, and only then is the recorded
 * opening dealt — exactly once — and its chant asks in
 * quiet. */
async function wordEntryVisit() {
  const { dom, doc, sounded, sources } = bootWord(planSeed('words'));
  await until(() => songOf(sounded).length === 1, 'Word: the song sounds on the visit');
  ok(visitStands(doc), 'Word F12/F1: the pattern visit stands at entry');
  eq(doc.getElementById('encounter').hidden, true,
    'Word F1: the first encounter is NOT dealt behind the visit');
  eq(doc.getElementById('pic-zone').hidden, true,
    'Word F1: no picture is shown during Pick');
  eq(clipsOf(sounded).length, 0, 'Word: no chant is spoken during Pick');
  const seat = doc.getElementById('chant-replay');
  ok(seat.querySelector('span').textContent !== 'Start',
    'Word: the seat never reads Start');
  const song = sources.find((s) => s.buffer && /lets-find-out-why/.test(s.buffer.__url));
  doc.getElementById('new-mystery').click(); // Next is Begin
  eq(song.stopped, true, 'Word F2: Next stops the song that instant');
  await until(() => doc.getElementById('encounter').hidden === false,
    'Word F10: leaving the visit deals the first encounter');
  await until(() => clipsOf(sounded).length >= 4, 'Word F3: the chant asks in quiet');
  ok(sounded.indexOf(songOf(sounded)[0]) < sounded.indexOf(clipsOf(sounded)[0]),
    'Word F3: the song came first and finished before the chant — no overlap');
  eq(songOf(sounded).length, 1,
    'Word F10: the song sounded once, on the visit — the deal attempts none');
  dom.window.close();
}

/* ================= Shapes (shape-quest harness) ================= */
const shapeHarness = require('./shape-quest-harness.cjs');
function bootShape(plan) {
  const dom = shapeHarness.bootDom('https://mathachoo.com/test/shape-quest.html');
  dom.window.Math.random = () => 0;
  dom.window.AudioContext = FakeAudioContext;
  dom.window.fetch = fakeFetch;
  if (plan) {
    dom.window.sessionStorage.setItem('solve-session:/test/', plan);
  }
  for (const src of shapeHarness.scripts) dom.window.eval(src);
  return dom;
}

/* F12 + F1 (Shapes): a session entry presents the pattern
 * visit before any shape exists. */
async function shapeEntryVisit() {
  const dom = bootShape(planSeed('shapes'));
  const doc = dom.window.document;
  await flush();
  ok(visitStands(doc), 'Shapes F12/F1: the pattern visit stands at entry');
  eq(doc.getElementById('encounter').hidden, true,
    'Shapes F1: the encounter is stepped aside — no shape card is shown');
  eq(doc.body.textContent.includes('Start'), false,
    'Shapes: no Start is rendered anywhere');
  doc.getElementById('new-mystery').click();
  await flush();
  eq(doc.getElementById('encounter').hidden, false,
    'Shapes: leaving the visit presents the first exercise');
  ok(doc.querySelectorAll('#shape-choices .shape-card, #shape-choices > *').length > 0 ||
     doc.getElementById('shape-choices').style.visibility !== 'hidden',
    'Shapes: the first exercise stands after the exit');
  dom.window.close();
}

/* ================= Visit sound follow-up (2026-12-31) =================
 * Matt's device report on the landed build, one visit on
 * the pattern page: (1) the opening song did not play
 * reliably; (2) a tap on the sound icon did not mute, did
 * not show muted, and the music turned ON; (3) selecting
 * a pattern did not stop the music. The drives below pin
 * the root causes and the new rule (a pick stops the
 * song) — see the fix sites for the mechanisms. The
 * locked drives boot Count with the page's FULL script
 * order (preload + judge included, as served) and an
 * unlockable context: created suspended, its resume takes
 * only once the suite says a gesture happened — the iOS
 * entry shape the fake running context cannot model. */
const { UnlockableClockCtx } =
  require('./test-helpers/sound-state-harness.cjs');
const countFullScripts = ['profiles.js', 'word-quest-settings.js',
  'counting-numbers.js', 'counting-bank.js', 'reading-rotation.js',
  'counting-session.js', 'counting-decode.js', 'narration-hold.js', 'counting-transport.js', 'counting-voices.js',
  'pattern-victories.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js',
  'little-treasures-registry.js', 'little-treasures-controls.js', 'little-treasures-quest.js',
  'quest-songs.js', 'quest-clip-preload.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js', 'quest-range.js', 'addition-engine.js',
  'cancellation-engine.js', 'quest-progression.js', 'power-of-ten.js',
  'quest-pattern-entry.js', 'solve-pattern-host.js', 'count-quest-pattern.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-sound-judge.js',
  'solve-party.js', 'solve-framing.js',
  'counting-cars.js', 'counting-alpha.js', 'solve-submit-ledger.js', 'count-entry-display.js', 'count-pad.js',
  'count-arrival.js', 'count-seed.js', 'solve-stage.js', 'count-next.js', 'solve-session.js', 'count-prompt.js', 'count-quest.js']
  .map(read);
function bootCountLocked() {
  UnlockableClockCtx.gesture = false;
  const dom = new JSDOM(countHtml, {
    url: 'https://mathachoo.com/test/count-quest.html',
    runScripts: 'dangerously', pretendToBeVisual: true });
  dom.window.Math.random = () => 0;
  dom.window.AudioContext = UnlockableClockCtx;
  dom.window.fetch = fakeFetch;
  for (const src of countFullScripts) dom.window.eval(src);
  return dom;
}
const anySongSources = (from) => {
  const out = [];
  for (const ctx of FakeAudioContext.instances.slice(from || 0)) {
    for (const s of ctx.sources) {
      if (s.buffer && String(s.buffer.__file).includes('lets-find-out-why')) out.push(s);
    }
  }
  return out;
};
const startedSongs = (from) => anySongSources(from).filter((s) => s.started);
function pointerdown(dom, el) {
  el.dispatchEvent(new dom.window.MouseEvent('pointerdown', { bubbles: true }));
}
async function lockedVisitStands(dom, from) {
  const doc = dom.window.document;
  await until(() => visitStands(doc) && doc.querySelector('.pattern-play-choice'),
    'the locked entry visit stands with its palette');
  /* The visit's attempt gets its whole defer window to die
   * against the locked context (2500 ms from its buffer):
   * what remains owed after this is the owed attempt the
   * first real unlock is supposed to rescue. */
  await new Promise((r) => setTimeout(r, 3200));
  eq(startedSongs(from).length, 0,
    'locked visit: the song cannot sound before a gesture');
  return doc;
}

/* Symptom 1, subject pages: the rescue itself was dead.
 * The visit attempt's own resume kick settles without
 * running and latches the transport's unlock refusal;
 * the subject pages' tap unlock never cleared that latch
 * (the arithmetic pages' and Explore's tap listeners
 * do), so no tap ever unlocked the context and the owed
 * song never retried. A plain background tap — no button,
 * no command — must unlock and start it. */
async function countVisitRescue() {
  const from = FakeAudioContext.instances.length;
  const dom = bootCountLocked();
  const doc = await lockedVisitStands(dom, from);
  UnlockableClockCtx.gesture = true;
  pointerdown(dom, doc.getElementById('celebrate-banner'));
  await until(() => startedSongs(from).some((s) => s.live),
    'the owed song starts on the first background tap');
  ok(true, 'symptom 1: a background tap unlocks and the visit song starts');
  dom.window.close();
}

/* Symptom 2, subject pages: the toggle tap on a locked
 * visit must never turn the music ON (the owed retry is
 * gated on the gesture not being a button tap). With
 * the visit judged (see countVisitFaceTruth), the face
 * over the silent visit is the OFF face, so the first
 * tap is the failed face's retry: it proves the channel
 * on the tap's own gesture (the face settles WORKING on
 * that demonstrated evidence) while the song itself —
 * an order's answer — stays unstarted. The next tap,
 * on a WORKING face with the context running, is a real
 * mute and lands as muted; the un-mute after it settles
 * back through the visit's own retry instead of
 * wedging at LOADING. */
async function countVisitToggle() {
  const from = FakeAudioContext.instances.length;
  const dom = bootCountLocked();
  const doc = await lockedVisitStands(dom, from);
  const btn = doc.getElementById('sound-toggle');
  await until(() => btn.dataset.soundState === 'failed',
    'symptom 2 setup: the silent visit stands judged failed');
  UnlockableClockCtx.gesture = true;
  pointerdown(dom, btn);
  btn.click();
  await new Promise((r) => setTimeout(r, 1200));
  eq(startedSongs(from).length, 0,
    'symptom 2: the toggle tap never starts the visit song');
  eq(btn.dataset.soundState, 'ready',
    'symptom 2: the retry tap proves the channel on its own gesture');
  pointerdown(dom, btn);
  btn.click();
  await new Promise((r) => setTimeout(r, 400));
  eq(btn.dataset.soundState, 'muted',
    'symptom 2: a tap on the WORKING face mutes, and lands as muted');
  pointerdown(dom, btn);
  btn.click();
  await new Promise((r) => setTimeout(r, 1200));
  eq(btn.dataset.soundState, 'ready',
    'symptom 2: an un-mute during the visit settles — no LOADING wedge');
  eq(startedSongs(from).length, 0,
    'symptom 2: no toggle tap ever starts the visit song');
  dom.window.close();
}

/* The pick as the visit's quiet signal, locked case: the
 * pick's own tap must not start the owed song on its way
 * to registering, and once a pick has been made the owed
 * song is spent — a later re-lock and background tap
 * cannot resurrect it on that visit. */
async function countVisitPickGate() {
  const from = FakeAudioContext.instances.length;
  const dom = bootCountLocked();
  const doc = await lockedVisitStands(dom, from);
  UnlockableClockCtx.gesture = true;
  const pick = doc.querySelector('.pattern-play-choice');
  pointerdown(dom, pick);
  pick.click();
  await new Promise((r) => setTimeout(r, 900));
  eq(startedSongs(from).length, 0,
    'pick gate: the pick tap does not start the owed song');
  ok(!doc.querySelector('.pattern-play-choice') ||
     !!doc.querySelector('.pattern-play-undo'),
    'pick gate: the pick registered');
  for (const ctx of FakeAudioContext.instances.slice(from)) {
    if (ctx.suspend) ctx.suspend();
  }
  pointerdown(dom, doc.getElementById('celebrate-banner'));
  await new Promise((r) => setTimeout(r, 1500));
  eq(startedSongs(from).length, 0,
    'pick gate: no resurrection after the pick — the owed song is spent');
  dom.window.close();
}

/* A PICK STOPS THE SONG (Matt, 2026-12-31): with the song
 * sounding on the visit, a palette pick stops it (the
 * shared pick handler in power-of-ten.js — one place, all
 * four Solve pages); unpicking does not restart it and a
 * second pick does not revive it. */
async function countPickStopsSong() {
  const from = FakeAudioContext.instances.length;
  const dom = bootCount('https://mathachoo.com/test/count-quest.html', null);
  const doc = dom.window.document;
  await spritesReady(dom);
  await until(() => liveSong(from).length === 1, 'pick: the song sounds on the visit');
  await until(() => doc.querySelector('.pattern-play-choice'), 'pick: the palette stands');
  const song = liveSong(from)[0];
  doc.querySelector('.pattern-play-choice').click();
  await flush();
  eq(song.stopped, true, 'pick: a pattern pick stops the visit song (Count)');
  eq(liveSong(from).length, 0, 'pick: no song audio remains on the air (Count)');
  doc.querySelector('.pattern-play-undo').click();
  await new Promise((r) => setTimeout(r, 400));
  eq(songSources(from).length, 1, 'pick: unpicking does not restart the song (Count)');
  const repick = doc.querySelector('.pattern-play-choice');
  ok(!!repick, 'pick: the palette returns after the unpick (Count)');
  repick.click();
  await new Promise((r) => setTimeout(r, 400));
  eq(songSources(from).length, 1, 'pick: a second pick does not revive the song (Count)');
  dom.window.close();
}

async function wordPickStopsSong() {
  const { dom, doc, sounded, sources } = bootWord(planSeed('words'));
  await until(() => songOf(sounded).length === 1, 'pick: the song sounds on the Word visit');
  await until(() => doc.querySelector('.pattern-play-choice'), 'pick: the Word palette stands');
  const song = sources.find((s) => s.buffer && /lets-find-out-why/.test(s.buffer.__url));
  doc.querySelector('.pattern-play-choice').click();
  await flush();
  eq(song.stopped, true, 'pick: a pattern pick stops the visit song (Word)');
  doc.querySelector('.pattern-play-undo').click();
  await new Promise((r) => setTimeout(r, 400));
  eq(songOf(sounded).length, 1, 'pick: unpicking does not restart the song (Word)');
  dom.window.close();
}

async function shapePickStopsSong() {
  const from = FakeAudioContext.instances.length;
  const dom = bootShape(planSeed('shapes'));
  const doc = dom.window.document;
  await until(() => startedSongs(from).some((s) => s.live),
    'pick: the song sounds on the Shapes visit');
  await until(() => doc.querySelector('.pattern-play-choice'), 'pick: the Shapes palette stands');
  const song = startedSongs(from).find((s) => s.live);
  doc.querySelector('.pattern-play-choice').click();
  await flush();
  eq(song.stopped, true, 'pick: a pattern pick stops the visit song (Shapes)');
  eq(startedSongs(from).filter((s) => s.live).length, 0,
    'pick: no song audio remains on the air (Shapes)');
  dom.window.close();
}

/* THE NAMED SEQUENCE (Matt, 2026-12-31 21:42, device):
 * open the app -> tap Play -> tap Solve -> the pattern
 * page comes up. On the landed build the sound icon sat
 * grey for about a second, then turned to its WORKING
 * face — over total silence: the visit's song never
 * played at any point, yet the icon claimed demonstrated
 * sound. Nothing judged the visit: on the subject pages
 * the detector keys its verdicts to dealt exercises, so
 * before the first deal the toggle stood at its standing
 * 'ready' whatever the visit's song had done. The rule
 * this pins: on a visit, either the song actually plays,
 * or the icon must not claim WORKING over the silence.
 * Locked drive: the attempt dies against the locked
 * context, the face falls to the OFF face (never settles
 * WORKING), and the first background tap — the one that
 * starts the owed song — heals it to WORKING on the
 * demonstrated playback. */
async function countVisitFaceTruth() {
  const from = FakeAudioContext.instances.length;
  const dom = bootCountLocked();
  const doc = await lockedVisitStands(dom, from);
  const btn = doc.getElementById('sound-toggle');
  await until(() => btn.dataset.soundState === 'failed',
    'visit face: the silent visit is judged — the face falls to OFF, never WORKING');
  eq(startedSongs(from).length, 0,
    'visit face: no song has sounded under the judged face');
  UnlockableClockCtx.gesture = true;
  pointerdown(dom, doc.getElementById('celebrate-banner'));
  await until(() => startedSongs(from).some((s) => s.live),
    'visit face: the background tap starts the owed song');
  await until(() => btn.dataset.soundState === 'ready',
    'visit face: demonstrated playback heals the face to WORKING');
  dom.window.close();
}

/* The warm counterpart: a visit whose song demonstrably
 * sounds keeps the WORKING face — the visit judgement
 * must never demote a song that is playing. */
async function countVisitFaceWarm() {
  const from = FakeAudioContext.instances.length;
  const dom = bootCount('https://mathachoo.com/test/count-quest.html', null);
  const doc = dom.window.document;
  await spritesReady(dom);
  await until(() => liveSong(from).length === 1,
    'warm visit face: the song sounds on the visit');
  eq(doc.getElementById('sound-toggle').dataset.soundState, 'ready',
    'warm visit face: WORKING while the song demonstrably sounds');
  dom.window.close();
}

(async () => {
  await countEntryVisit(null, 'Count bare entry');
  await countEntryVisit(planSeed('counting'), 'Count handoff landing');
  await countSongEndWaits();
  await countNextBegins();
  await countSoundFailed();
  await wordEntryVisit();
  await shapeEntryVisit();
  await countVisitRescue();
  await countVisitToggle();
  await countVisitPickGate();
  await countPickStopsSong();
  await wordPickStopsSong();
  await shapePickStopsSong();
  await countVisitFaceTruth();
  await countVisitFaceWarm();
  console.log('arrival-phases: ' + checks + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
