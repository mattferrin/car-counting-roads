'use strict';
/* Count Solve — the session ARRIVAL (Arrival Phases,
 * 2026-12-31): the pattern visit is the arrival — the
 * opening song sings there, over the pick — and the first
 * exercise is dealt only as the visit's exit, when its
 * question speaks in quiet and only when the question
 * finishes does the input appear. Where no visit stands
 * in front (a direct/state-link entry), the same Ask runs
 * with no song and no gate. Start is RETIRED: the TOP
 * seat (chant-replay) never stands; from the moment the
 * first question begins, the LOWER seat (entry-replay
 * for encoding, decode-replay for decoding) IS Hear
 * again — under its speaking cue and inert while the
 * question sounds (a replay never talks over its
 * question), live once the exercise is open (with the
 * replay lock Word Solve's rule gives it). Two Hear
 * agains can never stand at once: that invariant's guard
 * lives in arrival-controls.test.cjs. Later turns attempt
 * no arrival at all.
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
  'counting-cars.js', 'counting-alpha.js', 'solve-submit-ledger.js', 'count-entry-display.js', 'count-pad.js', 'count-arrival.js', 'count-seed.js', 'count-next.js', 'solve-session.js', 'solve-stage.js', 'count-prompt.js', 'count-quest.js']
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
/* The bar itself: in encoding it renders no box in any
 * state (its last tenant, Start, is retired, and its
 * equation was never encoding's); in decoding it is
 * the question surface and the arrival never writes
 * its flag. */
const bar = (doc) => doc.querySelector('.eqbar');
/* The lower seats: the question box's replay for
 * encoding, the question bar's own replay for decoding. */
const entryBtn = (doc) => doc.getElementById('entry-replay');
const decodeBtn = (doc) => doc.getElementById('decode-replay');
const entryLabel = (doc) => entryBtn(doc).querySelector('span').textContent;
const decodeLabel = (doc) => decodeBtn(doc).querySelector('span').textContent;
async function spritesReady(dom) {
  await until(() => dom.window.CountingQuest.chantVoices &&
    dom.window.CountingQuest.chantVoices.sprites === 'ready',
    'sprites ready');
}

/* ============ A. encoding: a direct entry asks in quiet ============
 * Arrival Phases (2026-12-31): a direct/state-link entry
 * stands in front of no pattern visit, so there is no song
 * and no gate — the exercise is dealt at once and the Ask
 * runs in quiet: question first, then open. No Start face
 * exists anywhere in the session. */
async function naturalEncoding() {
  const from = FakeAudioContext.instances.length;
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=fresh');
  const doc = dom.window.document;
  await spritesReady(dom);
  eq(state(dom), 'question', 'natural: the session opens in the question state');
  eq(btn(doc).hidden, true, 'natural: the top seat is away from the start — Start is retired');
  eq(bar(doc).hidden, true,
    'natural: the bar renders no box while the question speaks — the shell has no tenant left');
  eq(doc.getElementById('digit-zone').hidden, true,
    'natural: the input is ABSENT while the question speaks');
  eq(doc.getElementById('question-box').hidden, false,
    'natural: the question box stands from the start');
  eq(doc.querySelector('#question-box .cq-question-prompt').textContent,
    'How many?', 'natural: the question is phrased as a question');
  eq(doc.querySelectorAll('#question-box .cq-car').length, 1,
    'natural: the counted cars stand inside the question box');
  await sleep(300);
  eq(liveSong(from).length, 0, 'natural: no song sounds at a direct entry — the Ask is quiet');
  eq(entryLabel(doc), 'Hear again',
    'natural: the lower seat is already Hear again while the question speaks');
  eq(entryBtn(doc).getAttribute('aria-label'), 'Hear again',
    'natural: the aria name follows the seat');
  eq(entryBtn(doc).disabled, true, 'natural: the lower seat is inert during the question');
  ok(entryBtn(doc).classList.contains('cq-speaking'),
    'natural: the speaking cue is on the lower seat');
  await until(() => liveSpeech(from).length === 1, 'natural: the chant sounds');
  await endAllSpeech(from);
  await until(() => state(dom) === 'open',
    'natural: the exercise opens when the question ends');
  eq(doc.getElementById('digit-zone').hidden, false,
    'natural: the input appears with the open exercise');
  eq(bar(doc).hidden, true,
    'natural: no empty box stands over the open exercise');
  eq(entryLabel(doc), 'Hear again', 'natural: the lower seat is Hear again');
  eq(entryBtn(doc).disabled, false, 'natural: Hear again is live');
  ok(!entryBtn(doc).classList.contains('cq-speaking'),
    'natural: the speaking cue is gone');
  eq(btn(doc).hidden, true, 'natural: the top seat stays away');
  dom.window.close();
}

/* ============ B. encoding: the pattern visit hands off ============
 * The dev arrival hold (scenario=arrival) parks the pattern
 * page: the song sounds over the pick, the exercise waits
 * concealed, and the visit's Next stops the song at the
 * deal and hands off to the quiet Ask. */
async function startTapEncoding() {
  const from = FakeAudioContext.instances.length;
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=arrival');
  const doc = dom.window.document;
  await spritesReady(dom);
  await until(() => doc.body.classList.contains('pattern-entry'),
    'visit: the pattern page stands first');
  await until(() => liveSong(from).length === 1, 'visit: the song sounds over the pick');
  const song = liveSong(from)[0];
  eq(doc.getElementById('encounter').hidden, true,
    'visit: the exercise waits concealed behind the pick');
  doc.getElementById('new-mystery').click();
  await flush();
  eq(song.stopped, true,
    'visit: Next stops the song at the deal, in the same beat');
  eq(state(dom), 'question', 'visit: the question follows the deal immediately');
  eq(bar(doc).hidden, true,
    'visit: the bar renders no box over the dealt exercise either');
  await until(() => liveSpeech(from).length === 1, 'visit: the chant sounds');
  eq(liveSong(from).length, 0, 'visit: nothing of the song remains on the air');
  await endAllSpeech(from);
  await until(() => state(dom) === 'open', 'visit: the exercise opens');
  dom.window.close();
}

/* ============ C. Hear again locks for its own lifetime ============ */
async function replayLock() {
  const from = FakeAudioContext.instances.length;
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=fresh');
  const doc = dom.window.document;
  await spritesReady(dom);
  await until(() => liveSpeech(from).length === 1, 'replay: the question sounds');
  await endAllSpeech(from); // the direct entry's question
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

/* ============ D. decoding: the prompt asks in quiet ============ */
async function naturalDecoding() {
  const from = FakeAudioContext.instances.length;
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=decode');
  const doc = dom.window.document;
  await spritesReady(dom);
  eq(state(dom), 'question', 'decoding: the session opens in the question state');
  eq(btn(doc).hidden, true, 'decoding: no Start face in decoding either');
  eq(bar(doc).hidden, false,
    'decoding: the bar stands while the prompt speaks — it is the question surface');
  eq(doc.getElementById('decode-zone').hidden, true,
    'decoding: the choices are ABSENT while the prompt speaks');
  eq(doc.getElementById('question-box').hidden, true,
    'decoding: encoding\u2019s question box stays away');
  eq(doc.getElementById('eq-prompt').hidden, false,
    'decoding: its question line stands over the numeral');
  eq(doc.getElementById('eq-prompt').textContent, 'Tap',
    'decoding: the prompt is the one word — the number under it is the instruction');
  /* The seats' homes (Matt, 2026-12-31): each operation's
   * Hear again stands INSIDE its question box, under the
   * question's content — decoding's in the bar, after the
   * numeral (with the answer band's seat between them
   * since the 2027-01-02 build: numeral, band, Hear
   * again); encoding's in the question box, after the
   * counted things. */
  const dSeat = doc.getElementById('decode-seat');
  eq(dSeat.parentElement, doc.querySelector('.eqbar'),
    'decoding: the decode seat stands in the question bar');
  eq(dSeat.previousElementSibling, doc.getElementById('cq-band-dec'),
    'decoding: the decode seat stands under the answer band');
  eq(doc.getElementById('cq-band-dec').previousElementSibling,
    doc.getElementById('count-equation'),
    'decoding: the answer band stands under the numeral');
  const eSeat = doc.getElementById('entry-seat');
  eq(eSeat.parentElement, doc.getElementById('question-box'),
    'encoding: the entry seat stands in the question box');
  eq(eSeat.previousElementSibling, doc.getElementById('quantity-zone'),
    'encoding: the entry seat stands under the counted things');
  eq(doc.querySelector('.cq-entry-strip').contains(doc.getElementById('entry-replay')), false,
    'encoding: the entry strip no longer carries the replay');
  await sleep(300);
  eq(liveSong(from).length, 0, 'decoding: no song sounds — the Ask is quiet');
  eq(decodeLabel(doc), 'Hear again',
    'decoding: the decode seat is Hear again while the prompt speaks — no second face');
  ok(decodeBtn(doc).classList.contains('cq-speaking'),
    'decoding: the speaking cue rides on the decode seat');
  dom.window.close();
}

/* The prompt's two beats, each glowing its own written
 * part while it sounds (Matt, 2026-12-31): "Tap" first,
 * on the prompt line; then the name, on the numeral —
 * the harness's fetch serves a tap clip, so both beats
 * sound here; with no clip in hand the first beat
 * collapses and the name beat stands alone. */
async function decodingPromptGlow() {
  const from = FakeAudioContext.instances.length;
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=decode');
  const doc = dom.window.document;
  await spritesReady(dom);
  const numeral = doc.getElementById('count-equation').querySelector('span');
  await until(() => liveSpeech(from).length === 1,
    'decoding: the prompt\u2019s first beat sounds');
  ok(doc.getElementById('eq-prompt').classList.contains('speaking'),
    'decoding: "Tap" glows while "tap" is spoken');
  ok(!numeral.classList.contains('speaking'),
    'decoding: the numeral waits for its own beat');
  liveSpeech(from)[0].finish();
  await until(() => liveSpeech(from).length === 1,
    'decoding: the numeral\u2019s name sounds');
  ok(numeral.classList.contains('speaking'),
    'decoding: the numeral glows while its name is spoken');
  ok(!doc.getElementById('eq-prompt').classList.contains('speaking'),
    'decoding: "Tap" lets go as the name lands');
  liveSpeech(from)[0].finish();
  await until(() => state(dom) === 'open',
    'decoding: the choices open when the prompt ends');
  ok(!numeral.classList.contains('speaking') &&
     !doc.getElementById('eq-prompt').classList.contains('speaking'),
    'decoding: the glow is gone with the prompt');
  eq(doc.getElementById('decode-zone').hidden, false,
    'decoding: the choices appear with the open exercise');
  eq(bar(doc).hidden, false,
    'decoding: the bar stands in every state — its flag is never written');
  eq(btn(doc).hidden, true,
    'decoding: the top seat stays away');
  eq(decodeBtn(doc).hidden, false,
    'decoding: the decode seat stands as this operation\u2019s Hear again');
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
  await until(() => doc.body.classList.contains('pattern-entry'),
    'hold-visit: the pattern page stands');
  await until(() => liveSong(from).length === 1, 'hold-visit: the song sounds');
  liveSong(from)[0].finish();
  await sleep(500); // the song ended — the visit simply waits
  ok(doc.body.classList.contains('pattern-entry'),
    'hold-visit: the visit still stands after the song — the ceiling, never a floor');
  eq(doc.getElementById('encounter').hidden, true,
    'hold-visit: the exercise still waits behind the pick');
  doc.getElementById('new-mystery').click();
  await until(() => state(dom) === 'question',
    'hold-visit: the Next tap hands off to the question');
  await endAllSpeech(from);
  await until(() => state(dom) === 'open', 'hold-visit: the exercise opens');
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
  await until(() => state(dom) === 'question',
    'mute: the arrival reaches its (silent) question — no song precedes it at a direct entry');
  doc.getElementById('sound-toggle').click(); // mute, mid-march
  await until(() => state(dom) === 'open',
    'mute: the arrival still opens after a stop mid-question');
  doc.getElementById('sound-toggle').click(); // sound back on
  eq(doc.getElementById('digit-zone').hidden, false,
    'mute: the input is present at the end');
  dom.window.close();
}

/* ============ G. one face at a time, whole session: Start never ============
 * The full lifecycle across three exercises: Start is
 * retired — every state of the page wears Hear again (on
 * the lower seat; the top seat is simply away), from the
 * first question on. */
async function oneButtonSession() {
  const from = FakeAudioContext.instances.length;
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=fresh');
  const doc = dom.window.document;
  await spritesReady(dom);
  const seen = [];
  /* The standing face: whichever seat is up — the top seat
   * never stands now, so it is the lower seat throughout. */
  const sample = () => {
    const face = btn(doc).hidden ? entryLabel(doc) : label(doc);
    seen.push(face); return face;
  };
  eq(state(dom), 'question', 'session: the session opens in the question state');
  eq(sample(), 'Hear again', 'session: the session opens on Hear again');
  eq(entryBtn(doc).disabled, true,
    'session: Hear again is inert under the question');
  ok(entryBtn(doc).classList.contains('cq-speaking'),
    'session: the speaking cue rides on Hear again');
  await until(() => liveSpeech(from).length === 1, 'session: the question sounds');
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
        'session: no second arrival gate — exercise ' + (n + 1) + ' asks in quiet and opens');
    }
  }
  eq(seen.filter((f) => f === 'Start').length, 0,
    'session: Start was seen in no state, ever — it is retired');
  dom.window.close();
}

async function main() {
  await naturalEncoding();
  await startTapEncoding();
  await replayLock();
  await naturalDecoding();
  await decodingPromptGlow();
  await holds();
  await muteDuringSilentQuestion();
  await oneButtonSession();
  console.log(`count-arrival: ${checks} checks passed`);
}
main().catch((e) => { console.error(e); process.exit(1); });
