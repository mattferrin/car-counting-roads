'use strict';
/* Shape Solve — THE CHANT'S TWO VOICES (Matt, 2026-12-31):
 * an intentional successive repetition gets a real pause
 * and its second saying in the OTHER canonical voice —
 * call-and-response, never one voice stuttering.
 *
 * The audit behind this suite counted every phrase the
 * Shapes page plays, at the speech door: the ONLY
 * successive double-name in the app was the celebration
 * chant of the three shapes that do not count. For
 * Circle, Oval and Heart the bank's plan has no counted
 * steps (countKind 'none'), so the chant ran whole →
 * whole — the name in voice A, then the name in voice A
 * again, back to back with no pause — and on device it
 * read as a glitch ("when I tap circle, it says circle
 * twice; my kids think it's buggy"). The counting shapes
 * were never the problem: name (A) → counted steps (B) →
 * name (A), the count itself the separation.
 *
 * The settled fix, pinned here: in shapes-voices.js's
 * speakChant, when the counted-step list is EMPTY, a
 * ~400ms pause stands between the two wholes and the
 * closing whole sounds in voice B. When steps exist,
 * nothing changes. The pause rides the transport's
 * later() and follows the chain's alive() discipline:
 * reached with the token moved or the sound off, it
 * resolves at once — muted play gains no stall, and every
 * chain still settles its done exactly once.
 *
 * Method: CountingVoices.transport is wrapped at its
 * factory, so every loadPhrase(voice, kind) the Shapes
 * door asks for and every later(ms) it schedules is
 * recorded, in order, in one log. loadPhrase is stubbed
 * to a truthy buffer stand-in so a play takes the
 * playBuffer branch (which resolves at once in jsdom —
 * no context) and never the paced-silence branch: the
 * later() calls in the log are then exactly the chant's
 * own pacing — the counted steps' paces, and (post-fix)
 * the successive-whole pause. Voices are asserted
 * RELATIVELY (the two wholes differ; the praise pair
 * carries the first whole's voice), never as a fixed
 * gender: voiceA alternates per encounter by design.
 * Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const { scripts, COUNTING_VOICES_IDX, bootDom } =
  require('./shape-quest-harness.cjs');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

/* The boot itself — page, scripts, JSDOM — is the shared
 * harness (shape-quest-harness.cjs); this suite's own
 * machinery is the transport wrap below. */

/* Wrap the shared transport factory on a window: every
 * transport the Shapes door builds from it records its
 * phrase loads and its pacing into `log`, in order. */
function wrapTransport(dom, log) {
  const realFactory = dom.window.CountingVoices.transport;
  dom.window.CountingVoices.transport = function (deps) {
    const t = realFactory(deps);
    t.loadPhrase = function (voice, kind) {
      log.push({ ev: 'phrase', voice, kind });
      return Promise.resolve({ stubBuffer: true });
    };
    const realLater = t.later;
    t.later = function (fn, ms) {
      log.push({ ev: 'later', ms });
      return realLater(fn, ms);
    };
    return t;
  };
}

/* Boot the real page with the transport wrapped. */
function bootHeard(url) {
  const dom = bootDom(url);
  const log = [];
  scripts.forEach((src, i) => {
    dom.window.eval(src);
    if (i === COUNTING_VOICES_IDX) wrapTransport(dom, log);
  });
  return { dom, log };
}
function settle(ms) { return new Promise((r) => setTimeout(r, ms || 30)); }
async function until(fn, label, tries) {
  for (let i = 0; i < (tries || 200); i++) { if (fn()) return; await settle(); }
  throw new Error('timed out waiting: ' + label);
}
function phrases(events, kind) {
  return events.filter((e) => e.ev === 'phrase' && (!kind || e.kind === kind));
}
function latersBetween(events, firstIdx, secondIdx) {
  return events.slice(firstIdx + 1, secondIdx).filter((e) => e.ev === 'later');
}

/* Drive one correct submit on the booted page and return
 * the door's record from the submit click on: tap the
 * target (preview), snapshot the log, click ✓, and wait
 * for the chant's two wholes of the target's name. */
async function correctSubmit(rec, id, dir, label) {
  const { dom, log } = rec;
  const doc = dom.window.document;
  /* The arrival sentence sounds first (the prompt's own
   * clip), and the seat opens — the submit's record below
   * starts after both, so it is the response's alone. */
  const sentence = dir === 'find-name' ? 'tap-the-name' : 'tap-shape-' + id;
  await until(() => phrases(log, sentence).length >= 1, label + ': the arrival sentence');
  const seat = doc.getElementById('chant-replay');
  await until(() => !seat.hidden && !seat.disabled, label + ': the seat opens');
  const btns = [...doc.querySelectorAll(dir === 'find-name' ? '.sq-chip' : '.sq-choice')];
  const target = btns.find((b) => b.dataset.shapeId === id);
  ok(!!target, label + ': the target stands among the choices');
  target.click();
  await settle();
  const mark = log.length;
  doc.getElementById('sq-submit').click();
  await until(() => phrases(log.slice(mark), 'shape-' + id).length >= 2,
    label + ': the chant’s two wholes');
  await settle();
  return log.slice(mark);
}

/* The no-count pattern, asserted on one correct submit's
 * record: praise (voice A) → whole (A) → a real pause →
 * whole (the OTHER voice). */
function assertTwoVoiceSong(events, id, label) {
  const seq = phrases(events);
  eq(seq.map((p) => p.kind).join(','),
    'praise-good,praise-right,shape-' + id + ',shape-' + id,
    label + ': the response is praise, praise, whole, whole — nothing else speaks');
  const a = seq[0].voice;
  eq(seq[1].voice, a, label + ': the praise pair carries voice A');
  eq(seq[2].voice, a, label + ': the opening whole is voice A');
  ok(seq[3].voice !== a,
    label + ': the closing whole is the OTHER voice, not voice A again');
  const firstWhole = events.indexOf(seq[2]);
  const secondWhole = events.indexOf(seq[3]);
  const between = latersBetween(events, firstWhole, secondWhole);
  eq(between.length, 1,
    label + ': exactly one pacing step stands between the two wholes');
  ok(between[0].ms >= 300 && between[0].ms <= 600,
    label + ': the pause between the wholes is a real pause (300–600ms), got ' +
      (between[0] && between[0].ms));
}

/* Pin 1 + 2: the no-count shapes' songs, both directions. */
async function twoVoiceSongs() {
  const fs1 = bootHeard('https://mathachoo.com/test/shape-quest.html' +
    '#v=1&kind=shapes&shape=circle&dir=find-shape');
  assertTwoVoiceSong(await correctSubmit(fs1, 'circle', 'find-shape'),
    'circle', 'circle find-shape');
  fs1.dom.window.close();

  const fn1 = bootHeard('https://mathachoo.com/test/shape-quest.html' +
    '#v=1&kind=shapes&shape=circle&dir=find-name');
  assertTwoVoiceSong(await correctSubmit(fn1, 'circle', 'find-name'),
    'circle', 'circle find-name');
  fn1.dom.window.close();

  const ov = bootHeard('https://mathachoo.com/test/shape-quest.html' +
    '#v=1&kind=shapes&shape=oval&dir=find-name');
  assertTwoVoiceSong(await correctSubmit(ov, 'oval', 'find-name'),
    'oval', 'oval find-name');
  ov.dom.window.close();
}

/* Pin 3 (regression — passes before AND after): a
 * counting shape's chant is untouched. Both wholes stay
 * in voice A, the counted steps pace between them, and
 * no successive-whole pause is inserted: the count is
 * the separation. */
async function countingSongUntouched() {
  const rec = bootHeard('https://mathachoo.com/test/shape-quest.html' +
    '#v=1&kind=shapes&shape=triangle&dir=find-shape');
  const events = await correctSubmit(rec, 'triangle', 'find-shape');
  const seq = phrases(events);
  eq(seq.map((p) => p.kind).join(','),
    'praise-good,praise-right,shape-triangle,shape-triangle',
    'triangle: the response is praise, praise, whole, whole — nothing else speaks');
  eq(seq[3].voice, seq[2].voice,
    'triangle: both wholes stay in voice A — the count separates them');
  const firstWhole = events.indexOf(seq[2]);
  const secondWhole = events.indexOf(seq[3]);
  const between = latersBetween(events, firstWhole, secondWhole);
  eq(between.length, 4,
    'triangle: exactly the four counted steps (0,1,2,3) pace between the wholes — no pause is added');
  rec.dom.window.close();
}

/* A door of one's own, in a window where the page never
 * boots: speakChant driven directly, for the settle pins
 * that need a sound switch the page does not offer. */
function bootDoor(soundOn) {
  const dom = bootDom('https://mathachoo.com/test/shape-quest.html');
  const log = [];
  scripts.forEach((src, i) => {
    if (i === scripts.length - 1) return; // shape-quest.js: the page stays unbooted
    dom.window.eval(src);
    if (i === COUNTING_VOICES_IDX) wrapTransport(dom, log);
  });
  const voices = dom.window.ShapesVoices.create({
    soundOn: () => soundOn,
    chantToken: () => 0,
    report: () => {}
  });
  return { dom, log, voices };
}

/* Pin 4: the chain settles its done exactly once — with
 * sound on (through the new pause) and with sound off
 * (no phrases, no pause scheduled, no stall) — and at
 * page level the settled chain presents the celebration. */
async function chainSettles() {
  /* Sound on, at the door. */
  {
    const { dom, log, voices } = bootDoor(true);
    let dones = 0;
    voices.speakChant(0, 'circle', 'boy', 'girl', { done: () => { dones++; } });
    await until(() => dones >= 1, 'door, sound on: the chant settles', 200);
    await settle(120);
    eq(dones, 1, 'door, sound on: done fires exactly once');
    const seq = phrases(log);
    eq(seq.map((p) => p.voice + ':' + p.kind).join(','),
      'boy:shape-circle,girl:shape-circle',
      'door, sound on: the wholes are boy then girl — call and response');
    dom.window.close();
  }
  /* Sound off, at the door: silence, and the pause must
   * not stall the settle. */
  {
    const { dom, log, voices } = bootDoor(false);
    let dones = 0;
    const started = Date.now();
    voices.speakChant(0, 'circle', 'boy', 'girl', { done: () => { dones++; } });
    await until(() => dones >= 1, 'door, sound off: the chant settles', 100);
    const elapsed = Date.now() - started;
    await settle(60);
    eq(dones, 1, 'door, sound off: done fires exactly once');
    eq(phrases(log).length, 0, 'door, sound off: no phrase is even loaded');
    eq(log.filter((e) => e.ev === 'later' && e.ms >= 300 && e.ms <= 600).length, 0,
      'door, sound off: no successive-whole pause is scheduled');
    ok(elapsed < 300,
      'door, sound off: the settle gains no 400ms stall (took ' + elapsed + 'ms)');
    dom.window.close();
  }
  /* Page level: the settled chain presents the
   * celebration banner (the commit contract hands over
   * to present() only at the praise chain's done). */
  {
    const rec = bootHeard('https://mathachoo.com/test/shape-quest.html' +
      '#v=1&kind=shapes&shape=circle&dir=find-shape');
    await correctSubmit(rec, 'circle', 'find-shape');
    const doc = rec.dom.window.document;
    await until(() => !doc.getElementById('celebrate-banner').hidden,
      'page: the celebration banner stands after the chant settles', 400);
    ok(true, 'page: the celebration is presented — the chain settled end to end');
    rec.dom.window.close();
  }
}

(async () => {
  await twoVoiceSongs();
  await countingSongUntouched();
  await chainSettles();
  console.log(`shape-quest-chant-voices.test.cjs: ${checks} checks passed`);
})().catch((e) => { console.error(e); process.exit(1); });
