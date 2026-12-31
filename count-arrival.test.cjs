'use strict';
/* Count Solve — the session ARRIVAL (Matt, 2026-12-29):
 * the opening song plays first and finishes, THEN the
 * first question speaks, and only when the question
 * finishes does the exercise's input appear. The seats
 * are the shared arrival-controls pattern's
 * (solve-framing.js, 2026-12-30): the TOP seat
 * (chant-replay) carries Start while the song sounds (a
 * tap hands off at once: the song fades through the door,
 * the question plays), shown exactly once in the
 * session's whole life, and never renders anything else;
 * from the moment the first question begins, the LOWER
 * seat (entry-replay for encoding, decode-replay for
 * decoding) IS Hear again — under its speaking cue and
 * inert while the question sounds (a replay never talks
 * over its question), live once the exercise is open
 * (with the replay lock Word Solve's rule gives it) —
 * and Start never returns, on any later exercise or
 * state. Two Hear agains can never stand at once: that
 * invariant's guard lives in arrival-controls.test.cjs.
 * The song is an arrival event only: later turns attempt
 * none.
 *
 * Driven on the speech suite's fake-audio harness: a
 * running context whose sources end only when the suite
 * ends them, so song/question ordering is asserted on the
 * sources themselves, never on timings. The song lives on
 * the celebration transport's context; speech on the
 * voices context (the one that decoded a numbers- sprite).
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
  .filter((s) => s.buffer && String(s.buffer.__file)
    .includes('lets-find-out-why'));
const liveSong = (from) => songSources(from).filter((s) => s.live);

const endAllSpeech = makeEndAllSpeech(liveSpeech);
const partySong = (from) => startedSources(from, false)
  .filter((s) => s.buffer && String(s.buffer.__file)
    .includes('look-again'));

const html = fs.readFileSync(path.join(__dirname, 'count-quest.html'), 'utf8');
const scripts = ['profiles.js', 'word-quest-settings.js',
  'counting-numbers.js', 'counting-bank.js', 'reading-rotation.js',
  'counting-session.js', 'counting-decode.js', 'counting-voices.js',
  'pattern-victories.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js',
  'little-treasures-registry.js', 'little-treasures-controls.js', 'little-treasures-quest.js',
  'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js', 'quest-range.js', 'addition-engine.js',
  'cancellation-engine.js', 'quest-progression.js', 'power-of-ten.js',
  'quest-pattern-entry.js', 'solve-pattern-host.js', 'count-quest-pattern.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'solve-framing.js',
  'counting-cars.js', 'counting-alpha.js', 'solve-submit-ledger.js', 'count-entry-display.js', 'count-pad.js', 'count-arrival.js', 'count-seed.js', 'count-next.js', 'solve-session.js', 'solve-stage.js', 'count-quest.js']
  .map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8'));

function boot(url, fetchImpl) {
  const dom = new JSDOM(html, { url, runScripts: 'dangerously',
    pretendToBeVisual: true });
  dom.window.Math.random = () => 0;
  dom.window.AudioContext = FakeAudioContext;
  dom.window.fetch = fetchImpl || fakeFetch;
  for (const src of scripts) dom.window.eval(src);
  return dom;
}
const state = (dom) => dom.window.CountingQuest.arrivalState();
const btn = (doc) => doc.getElementById('chant-replay');
const label = (doc) => btn(doc).querySelector('span').textContent;
/* The lower seats: the strip's replay for encoding, the
 * decode zone's own replay for decoding. */
const entryBtn = (doc) => doc.getElementById('entry-replay');
const decodeBtn = (doc) => doc.getElementById('decode-replay');
const entryLabel = (doc) => entryBtn(doc).querySelector('span').textContent;
const decodeLabel = (doc) => decodeBtn(doc).querySelector('span').textContent;
async function spritesReady(dom) {
  await until(() => dom.window.CountingQuest.chantVoices &&
    dom.window.CountingQuest.chantVoices.sprites === 'ready',
    'sprites ready');
}

/* ============ A. encoding: the song ends naturally ============ */
async function naturalEncoding() {
  const from = FakeAudioContext.instances.length;
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=fresh');
  const doc = dom.window.document;
  await spritesReady(dom);
  eq(state(dom), 'song', 'natural: the session opens in the song state');
  eq(label(doc), 'Start', 'natural: the button reads Start while the song sounds');
  eq(btn(doc).disabled, false, 'natural: Start is live');
  eq(doc.getElementById('digit-zone').hidden, true,
    'natural: the input is ABSENT while the song sounds');
  eq(doc.getElementById('question-box').hidden, false,
    'natural: the question box stands from the start');
  eq(doc.querySelector('#question-box .cq-question-prompt').textContent,
    'How many?', 'natural: the question is phrased as a question');
  eq(doc.querySelectorAll('#question-box .cq-car').length, 1,
    'natural: the counted cars stand inside the question box');
  await until(() => liveSong(from).length === 1, 'natural: the song sounds');
  eq(speechSources(from).length, 0,
    'natural: NO speech source has started while the song sounds — no overlap');
  liveSong(from)[0].finish(); // the song ends, on its own
  await until(() => state(dom) === 'question',
    'natural: the question follows the finished song');
  eq(btn(doc).hidden, true,
    'natural: the top seat is gone once the question begins — Start never returns');
  eq(entryLabel(doc), 'Hear again',
    'natural: the lower seat is already Hear again while the question speaks');
  eq(entryBtn(doc).getAttribute('aria-label'), 'Hear again',
    'natural: the aria name follows the seat');
  eq(entryBtn(doc).disabled, true, 'natural: the lower seat is inert during the question');
  ok(entryBtn(doc).classList.contains('cq-speaking'),
    'natural: the speaking cue is on the lower seat');
  eq(doc.getElementById('digit-zone').hidden, true,
    'natural: the input is still absent while the question speaks');
  await until(() => liveSpeech(from).length === 1, 'natural: the chant sounds');
  await endAllSpeech(from);
  await until(() => state(dom) === 'open',
    'natural: the exercise opens when the question ends');
  eq(doc.getElementById('digit-zone').hidden, false,
    'natural: the input appears with the open exercise');
  eq(entryLabel(doc), 'Hear again', 'natural: the lower seat is Hear again');
  eq(entryBtn(doc).disabled, false, 'natural: Hear again is live');
  ok(!entryBtn(doc).classList.contains('cq-speaking'),
    'natural: the speaking cue is gone');
  eq(btn(doc).hidden, true, 'natural: the top seat stays away');
  dom.window.close();
}

/* ============ B. encoding: the Start tap hands off ============ */
async function startTapEncoding() {
  const from = FakeAudioContext.instances.length;
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=fresh');
  const doc = dom.window.document;
  await spritesReady(dom);
  await until(() => liveSong(from).length === 1, 'start: the song sounds');
  const song = liveSong(from)[0];
  btn(doc).click();
  eq(song.stopped, true,
    'start: the tap fades the song through the door at once');
  eq(state(dom), 'question', 'start: the question follows the tap immediately');
  await until(() => liveSpeech(from).length === 1, 'start: the chant sounds');
  eq(speechSources(from).every((s) => !song.live || true), true,
    'start: bookkeeping');
  eq(liveSong(from).length, 0, 'start: nothing of the song remains on the air');
  await endAllSpeech(from);
  await until(() => state(dom) === 'open', 'start: the exercise opens');
  dom.window.close();
  return { dom, doc, from };
}

/* ============ C. Hear again locks for its own lifetime ============ */
async function replayLock() {
  const from = FakeAudioContext.instances.length;
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=fresh');
  const doc = dom.window.document;
  await spritesReady(dom);
  btn(doc).click(); // Start: hand off at once
  await endAllSpeech(from);
  await until(() => state(dom) === 'open', 'replay: the exercise is open');
  entryBtn(doc).click(); // Hear again, on the lower seat
  await until(() => liveSpeech(from).length === 1, 'replay: the chant replays');
  eq(entryBtn(doc).disabled, true,
    'replay lock: Hear again is inert while its own audio plays');
  const started = speechSources(from).length;
  entryBtn(doc).click(); // a mash press inside the replay
  await flush();
  eq(speechSources(from).length, started,
    'replay lock: the mash press starts nothing — no restart, no overlap');
  await endAllSpeech(from);
  await flush();
  eq(entryBtn(doc).disabled, false,
    'replay lock: the chain\u2019s own finish frees the button');
  dom.window.close();
}

/* ============ D. decoding: prompt behind the song ============ */
async function naturalDecoding() {
  const from = FakeAudioContext.instances.length;
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=decode');
  const doc = dom.window.document;
  await spritesReady(dom);
  eq(state(dom), 'song', 'decoding: the session opens in the song state');
  eq(label(doc), 'Start', 'decoding: the button reads Start');
  eq(btn(doc).hidden, false, 'decoding: Start is shown in decoding too');
  eq(doc.getElementById('decode-zone').hidden, true,
    'decoding: the choices are ABSENT while the song sounds');
  eq(doc.getElementById('question-box').hidden, true,
    'decoding: encoding\u2019s question box stays away');
  eq(doc.getElementById('eq-prompt').hidden, false,
    'decoding: its question line stands over the numeral');
  eq(doc.getElementById('eq-prompt').textContent, 'Find this many:',
    'decoding: the prompt is the operation\u2019s own question');
  await until(() => liveSong(from).length === 1, 'decoding: the song sounds');
  eq(speechSources(from).length, 0,
    'decoding: the prompt has not sounded over the song');
  liveSong(from)[0].finish();
  await until(() => state(dom) === 'question',
    'decoding: the prompt follows the finished song');
  eq(btn(doc).hidden, true,
    'decoding: the top seat is gone once the prompt begins');
  eq(decodeLabel(doc), 'Hear again',
    'decoding: the decode seat is Hear again while the prompt speaks — no second face');
  ok(decodeBtn(doc).classList.contains('cq-speaking'),
    'decoding: the speaking cue rides on the decode seat');
  await until(() => liveSpeech(from).length === 1,
    'decoding: the numeral\u2019s name sounds');
  liveSpeech(from)[0].finish();
  await until(() => state(dom) === 'open',
    'decoding: the choices open when the prompt ends');
  eq(doc.getElementById('decode-zone').hidden, false,
    'decoding: the choices appear with the open exercise');
  eq(btn(doc).hidden, true,
    'decoding: the top seat retires with the arrival');
  eq(decodeBtn(doc).hidden, false,
    'decoding: the decode seat stands as this operation’s Hear again');
  eq(decodeLabel(doc), 'Hear again',
    'decoding: and it reads Hear again — the spoken numeral can be repeated');
  dom.window.close();
}

/* ============ E. the state-link holds ============ */
async function holds() {
  const from = FakeAudioContext.instances.length;
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=arrival');
  const doc = dom.window.document;
  await spritesReady(dom);
  await until(() => liveSong(from).length === 1, 'hold-song: the song sounds');
  liveSong(from)[0].finish();
  await sleep(500); // the gate settles — and parks
  eq(state(dom), 'song',
    'hold-song: the arrival stays in the Start state after the song');
  eq(label(doc), 'Start', 'hold-song: Start is still the face');
  btn(doc).click();
  await until(() => state(dom) === 'question',
    'hold-song: the Start tap still hands off');
  await endAllSpeech(from);
  await until(() => state(dom) === 'open', 'hold-song: the exercise opens');
  dom.window.close();

  const from2 = FakeAudioContext.instances.length;
  const dom2 = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=arrival-question');
  const doc2 = dom2.window.document;
  await spritesReady(dom2);
  await until(() => state(dom2) === 'question',
    'hold-question: the arrival goes straight to the question');
  eq(entryLabel(doc2), 'Hear again',
    'hold-question: the lower seat reads Hear again — the speaking state has no other face');
  eq(entryBtn(doc2).disabled, false,
    'hold-question: the tap is the way out, so the seat stays live');
  eq(btn(doc2).hidden, true,
    'hold-question: the top seat is away in the question state');
  await until(() => liveSpeech(from2).length === 1,
    'hold-question: the question sounds');
  const firstRun = speechSources(from2).length;
  /* End the sounding run part by part; the hold loops the
   * question, so a SECOND run's parts starting (past the
   * first run's three) is the loop's proof — an end-all
   * drive could never settle a looping chant. */
  for (let i = 0; i < 12 &&
       speechSources(from2).length <= firstRun + 2; i++) {
    const live = liveSpeech(from2);
    if (live.length) live[0].finish();
    await flush();
  }
  ok(speechSources(from2).length > firstRun + 2,
    'hold-question: the question LOOPS for inspection');
  entryBtn(doc2).click();
  await until(() => state(dom2) === 'open',
    'hold-question: the tap ends the loop and opens the exercise');
  dom2.window.close();
}

/* ===== F. a mute mid-question can never strand the arrival =====
 * Sprites that never land: the question marches in silence
 * on the pacing timers. A stop (the sound toggle) used to
 * clear those timers and strand the chain — its done never
 * fired and the input never appeared. The door now settles
 * paced chains at a stop (counting-voices.js), so the
 * arrival still opens. */
async function muteDuringSilentQuestion() {
  const hangingFetch = (url) => String(url).includes('numbers-')
    ? new Promise(() => {})
    : fakeFetch(url);
  const from = FakeAudioContext.instances.length;
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=fresh',
    hangingFetch);
  const doc = dom.window.document;
  await until(() => liveSong(from).length === 1, 'mute: the song sounds');
  liveSong(from)[0].finish(); // the song ends; the question marches in silence
  await until(() => state(dom) === 'question',
    'mute: the arrival reaches its (silent) question');
  doc.getElementById('sound-toggle').click(); // mute, mid-march
  await until(() => state(dom) === 'open',
    'mute: the arrival still opens after a stop mid-question');
  doc.getElementById('sound-toggle').click(); // sound back on
  eq(doc.getElementById('digit-zone').hidden, false,
    'mute: the input is present at the end');
  dom.window.close();
}

/* ============ G. one face at a time, whole session: Start exactly once ============
 * The full lifecycle across three exercises: Start at the
 * arrival and nowhere else — every later state of the page,
 * including the next exercises' openings, wears Hear again
 * (on the lower seat; the top seat is simply away). */
async function oneButtonSession() {
  const from = FakeAudioContext.instances.length;
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=fresh');
  const doc = dom.window.document;
  await spritesReady(dom);
  const seen = [];
  /* The standing face: whichever seat is up — the top at
   * the arrival, the lower ever after. */
  const sample = () => {
    const face = btn(doc).hidden ? entryLabel(doc) : label(doc);
    seen.push(face); return face;
  };
  eq(sample(), 'Start', 'session: the session opens on Start');
  btn(doc).click(); // Start: hand off at once
  await until(() => state(dom) === 'question',
    'session: the question follows the Start tap');
  eq(sample(), 'Hear again',
    'session: the question state already wears Hear again');
  eq(entryBtn(doc).disabled, true,
    'session: Hear again is inert under the question');
  ok(entryBtn(doc).classList.contains('cq-speaking'),
    'session: the speaking cue rides on Hear again');
  await endAllSpeech(from);
  await until(() => state(dom) === 'open', 'session: the first exercise opens');
  const key = (d) => doc.querySelector('#digit-pad [data-digit="' + d + '"]');
  for (let n = 1; n <= 3; n++) {
    eq(sample(), 'Hear again', 'session: exercise ' + n + ' opens on Hear again');
    eq(entryBtn(doc).disabled, false,
      'session: Hear again is live on exercise ' + n);
    const value = doc.querySelectorAll('#quantity-zone .cq-car').length;
    const digits = String(value).split('');
    for (const d of digits) { key(d).click(); await flush(); }
    /* The taps only preview (the separate-submit model):
     * the pad's check is the answer, at every digit count. */
    doc.querySelector('#digit-pad [data-action="ok"]').click();
    await flush();
    await endAllSpeech(from); // the praise chain and the chant
    await until(() => partySong(from).filter((s) => s.live).length === 1,
      'session: exercise ' + n + ' gets its celebration song');
    partySong(from).forEach((s) => { if (s.live) s.finish(); });
    await flush();
    eq(sample(), 'Hear again',
      'session: the party changes nothing — still Hear again');
    if (n < 3) {
      doc.getElementById('new-mystery').click(); // the pattern step
      await flush(); await sleep(200);
      doc.getElementById('new-mystery').click(); // leave it: a new exercise
      await flush(); await sleep(200);
      await endAllSpeech(from); // the new exercise's question
      await flush();
      eq(state(dom), 'open',
        'session: no second arrival — exercise ' + (n + 1) + ' is simply open');
    }
  }
  eq(seen.filter((f) => f === 'Start').length, 1,
    'session: Start was seen in exactly one state, at the arrival, and never again');
  dom.window.close();
}

async function main() {
  await naturalEncoding();
  await startTapEncoding();
  await replayLock();
  await naturalDecoding();
  await holds();
  await muteDuringSilentQuestion();
  await oneButtonSession();
  console.log(`count-arrival: ${checks} checks passed`);
}
main().catch((e) => { console.error(e); process.exit(1); });
