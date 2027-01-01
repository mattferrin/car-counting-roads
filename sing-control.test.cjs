'use strict';
/* THE SING CONTROL (Matt, approved 2026-12-31 21:09) — the
 * pins for the subject pages (Count / Word / Shapes) and for
 * the shared component itself. The design record is
 * ~/workspace/arrival-rule/SING-DESIGN.md: one reusable song
 * control — the Speak kid with musical notes — in the right
 * cluster immediately before Next on every song surface;
 * two faces driven by REAL sound state (singing: a tap
 * stops; quiet: a tap plays from the top); absent while
 * sound is off or failed; the invitation pulse only at the
 * two lesson-completion seats, never on the pattern page.
 * Driven on the suites' own fake-audio harnesses, like
 * arrival-phases.test.cjs. Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise(setImmediate); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, what, cap) {
  const t0 = Date.now();
  while (!fn()) {
    if (Date.now() - t0 > (cap || 9000)) throw new Error('until: ' + what);
    await new Promise((r) => setTimeout(r, 25));
  }
}
function planSeed(subject) {
  const plan = { v: 1, subjects: [subject], turn: 0,
    mathPage: 'addition-quest.html', theme: 'cars',
    wordMode: 'encoding', wordSnapshot: null, pendingWord: subject === 'words',
    countMode: 'encoding', countSnapshot: null, pendingCount: subject === 'counting',
    shapesSnapshot: null, pendingShapes: subject === 'shapes' };
  return JSON.stringify(plan);
}
const singOf = (doc) => doc.querySelector('.qc-sing.visit-sing');
const celebSingOf = (doc) => doc.querySelector('.qc-sing.qc-sing-celebration');
const absent = (btn) => !btn || btn.classList.contains('qc-sing-absent');
const faceOf = (btn) => btn && btn.dataset.singFace;
const iconOf = (btn) => {
  const use = btn && btn.querySelector('use');
  return use ? use.getAttribute('href') : null;
};

/* ================= the shared component ================= */
function bootComponent() {
  const dom = new JSDOM('<!DOCTYPE html><body></body>', {
    url: 'https://mathachoo.com/test/', runScripts: 'dangerously',
    pretendToBeVisual: true });
  dom.window.scrollTo = () => {}; /* jsdom: not implemented */
  const w = dom.window;
  for (const f of ['little-treasures-registry.js',
      'little-treasures-controls.js', 'quest-celebration.js']) {
    w.eval(read(f));
  }
  return { dom, w, doc: w.document, QC: w.QuestCelebration };
}
function fakeSong() {
  return { live: false, starts: 0, stops: 0,
    playing() { return this.live; },
    start() { this.starts++; },
    stop() { this.stops++; this.live = false; } };
}

async function componentPins() {
  const { dom, doc, QC } = bootComponent();
  ok(typeof QC.buildSing === 'function', 'Sing: buildSing exists on the shared celebration module');
  ok(typeof QC.seatSing === 'function', 'Sing: seatSing exists on the shared celebration module');
  ok(doc.querySelector('#lt-controls-sing'), 'Sing: the filled-notes icon is in the sprite');
  ok(doc.querySelector('#lt-controls-sing-quiet'), 'Sing: the outline-notes icon is in the sprite');

  const song = fakeSong();
  const btn = QC.buildSing(doc, { ariaLabel: 'Play the song', song });
  doc.body.appendChild(btn);
  eq(btn.tagName, 'BUTTON', 'Sing: the control is a button');
  ok(btn.classList.contains('qc-sing'), 'Sing: the button wears the shared qc-sing class');
  eq(btn.querySelector('.qc-sing-label').textContent, 'Sing',
    'Sing: the pill carries the word Sing');
  eq(faceOf(btn), 'quiet', 'Sing: a silent song reads the quiet face');
  eq(iconOf(btn), '#lt-controls-sing-quiet', 'Sing: the quiet face shows outline notes');
  eq(btn.getAttribute('aria-label'), 'Play the song', 'Sing: the quiet face names the play');

  /* The face follows REAL sound state, never tap bookkeeping:
   * the song starts sounding (the transport's own report) and
   * the face follows; it stops and the face follows back. */
  song.live = true;
  btn.singRefresh();
  eq(faceOf(btn), 'singing', 'Sing: real playback shows the singing face');
  eq(iconOf(btn), '#lt-controls-sing', 'Sing: the singing face shows filled notes');
  ok(btn.classList.contains('qc-sing-singing'), 'Sing: the singing face wears its class');
  eq(btn.getAttribute('aria-label'), 'Stop the song', 'Sing: the singing face names the stop');

  /* Tap while singing = stop, never a restart. */
  btn.click();
  eq(song.stops, 1, 'Sing: a tap while singing stops the song');
  eq(song.starts, 0, 'Sing: a tap while singing never starts it');
  eq(faceOf(btn), 'quiet', 'Sing: the face settles quiet after the stop');

  /* Tap while quiet = play from the top (the owner facade's
   * fresh start); a start that fails leaves the quiet face —
   * no singing face over silence. */
  btn.click();
  eq(song.starts, 1, 'Sing: a tap while quiet starts the song');
  await sleep(50);
  btn.singRefresh();
  eq(faceOf(btn), 'quiet', 'Sing: a failed start falls back to the quiet face');
  song.live = true;
  btn.singRefresh();
  eq(faceOf(btn), 'singing', 'Sing: once sound really starts the face sings');
  song.live = false;
  dom.window.close();
}

async function componentAbsencePins() {
  const { dom, doc, QC } = bootComponent();

  /* Muted / inactive: the control is absent, and a tap on an
   * absent control does nothing — Sing is never an un-mute
   * backdoor. */
  let muted = true;
  const song2 = fakeSong();
  const btn2 = QC.buildSing(doc, { ariaLabel: 'Play the song',
    song: song2, muted: () => muted });
  doc.body.appendChild(btn2);
  btn2.singRefresh();
  ok(absent(btn2), 'Sing: while sound is off the control is absent');
  btn2.click();
  eq(song2.starts, 0, 'Sing: an absent control starts nothing');
  muted = false;
  btn2.singRefresh();
  ok(!absent(btn2), 'Sing: the control returns when sound does');
  let activeFlag = false;
  const btn3 = QC.buildSing(doc, { ariaLabel: 'Play the song',
    song: fakeSong(), active: () => activeFlag });
  doc.body.appendChild(btn3);
  btn3.singRefresh();
  ok(absent(btn3), 'Sing: an inactive surface stands no control');
  activeFlag = true;
  btn3.singRefresh();
  ok(!absent(btn3), 'Sing: the control stands when its surface does');
  dom.window.close();
}

async function componentSeatPins() {
  const { dom, doc, QC } = bootComponent();

  /* The invitation pulse: a declared property of the two
   * lesson-completion seats only — the component carries it
   * only when the seat declares it, one pulse, settled by a
   * press. */
  const plain = QC.buildSing(doc, { ariaLabel: 'Play the song', song: fakeSong() });
  doc.body.appendChild(plain);
  plain.singInvite();
  ok(!plain.classList.contains('qc-sing-inviting'),
    'Sing: a seat that does not declare the invitation never pulses');
  const inviting = QC.buildSing(doc, { ariaLabel: 'Play the song',
    song: fakeSong(), invite: true });
  doc.body.appendChild(inviting);
  inviting.singInvite();
  ok(inviting.classList.contains('qc-sing-inviting'),
    'Sing: a declared seat gives its one invitation pulse');
  inviting.click();
  ok(!inviting.classList.contains('qc-sing-inviting'),
    'Sing: a press settles the invitation');

  /* The seat: immediately BEFORE the banner's Next — the
   * first of the row's two actions — preferring the review
   * Next when the banner carries one. */
  const banner = doc.createElement('div');
  banner.id = 'celebrate-banner';
  const next = doc.createElement('button');
  next.id = 'new-mystery';
  banner.appendChild(next);
  doc.body.appendChild(banner);
  const seated = QC.buildSing(doc, { ariaLabel: 'Play the song', song: fakeSong() });
  eq(QC.seatSing(doc, seated, null), banner, 'Sing: seatSing lands in the banner');
  eq(seated.nextElementSibling, next,
    'Sing: the control stands immediately before Next');
  /* With a review Next also standing in the banner, the
   * control precedes the review Next — the Next the child
   * actually sees in the settled review state. */
  banner.id = 'celebrate-banner-old';
  const host = doc.createElement('div');
  host.id = 'celebrate-banner';
  const plainNext = doc.createElement('button');
  plainNext.id = 'new-mystery';
  const reviewNext = doc.createElement('button');
  reviewNext.id = 'review-next';
  host.appendChild(plainNext);
  host.appendChild(reviewNext);
  doc.body.appendChild(host);
  const seated2 = QC.buildSing(doc, { ariaLabel: 'Play the song', song: fakeSong() });
  QC.seatSing(doc, seated2, null);
  eq(seated2.nextElementSibling, reviewNext,
    'Sing: with a review Next standing, the control precedes the visible Next');
  dom.window.close();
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
const songSources = (from, file) => startedSources(from, false)
  .filter((s) => s.buffer && String(s.buffer.__file).includes(file));
const openingOf = (from) => songSources(from, 'lets-find-out-why');
const closingOf = (from) => songSources(from, 'look-again');
const liveOf = (list) => list.filter((s) => s.live);
const endAllSpeech = makeEndAllSpeech(
  (from) => speechSources(from).filter((s) => s.live));

const countHtml = read('count-quest.html');
const countScripts = ['profiles.js', 'word-quest-settings.js',
  'counting-numbers.js', 'counting-bank.js', 'reading-rotation.js',
  'counting-session.js', 'counting-decode.js', 'counting-transport.js', 'counting-voices.js',
  'pattern-victories.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js',
  'little-treasures-registry.js', 'little-treasures-controls.js', 'little-treasures-quest.js',
  'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js', 'quest-range.js', 'addition-engine.js',
  'cancellation-engine.js', 'quest-progression.js', 'power-of-ten.js',
  'quest-pattern-entry.js', 'solve-pattern-host.js', 'count-quest-pattern.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'solve-framing.js',
  'counting-cars.js', 'counting-alpha.js', 'solve-submit-ledger.js', 'count-entry-display.js', 'count-pad.js', 'count-arrival.js', 'count-seed.js', 'count-next.js', 'solve-session.js', 'solve-stage.js', 'count-quest.js']
  .map(read);
function bootCount(url, plan) {
  const dom = new JSDOM(countHtml, { url, runScripts: 'dangerously',
    pretendToBeVisual: true });
  dom.window.scrollTo = () => {}; /* jsdom: not implemented */
  dom.window.Math.random = () => 0;
  dom.window.AudioContext = FakeAudioContext;
  dom.window.fetch = fakeFetch;
  if (plan) dom.window.sessionStorage.setItem('solve-session:/test/', plan);
  for (const src of countScripts) dom.window.eval(src);
  return dom;
}
const banner = (doc) => doc.getElementById('celebrate-banner');
const visitStands = (doc) => !banner(doc).hidden &&
  !!doc.querySelector('#celebrate-banner .victory-shelf');
async function spritesReady(dom) {
  await until(() => dom.window.CountingQuest.chantVoices &&
    dom.window.CountingQuest.chantVoices.sprites === 'ready',
    'count sprites ready');
}

/* The pattern-page seat: Sing stands in the visit's right
 * cluster, sings with the song, stops it, restarts it from
 * the top — and never pulses an invitation. */
async function countVisitSing() {
  const from = FakeAudioContext.instances.length;
  const dom = bootCount('https://mathachoo.com/test/count-quest.html', null);
  const doc = dom.window.document;
  await spritesReady(dom);
  await until(() => liveOf(openingOf(from)).length === 1, 'the song sounds on the visit');
  ok(visitStands(doc), 'the pattern visit stands');
  const sing = singOf(doc);
  ok(!!sing, 'Sing: the visit carries its Sing control');
  ok(banner(doc).contains(sing), 'Sing: the visit control stands in the banner row');
  eq(sing.nextElementSibling, doc.getElementById('new-mystery'),
    'Sing: the visit control stands immediately before Next');
  ok(!sing.classList.contains('qc-sing-inviting'),
    'Sing: the pattern page gives NO invitation pulse');
  await until(() => faceOf(sing) === 'singing', 'Sing: the face sings with the song');
  eq(iconOf(sing), '#lt-controls-sing', 'Sing: filled notes while the song sounds');

  /* Tap Sing: the song stops; the face settles quiet. */
  sing.click();
  await until(() => liveOf(openingOf(from)).length === 0, 'Sing: the tap stops the song');
  await until(() => faceOf(sing) === 'quiet', 'Sing: the face settles quiet after the stop');

  /* Tap again: the song restarts — a NEW source from the top. */
  const before = openingOf(from).length;
  sing.click();
  await until(() => openingOf(from).length === before + 1,
    'Sing: the second tap restarts the song from the top');
  await until(() => faceOf(sing) === 'singing', 'Sing: the face sings again');

  /* A pick stops the song too — and Sing's face follows it
   * (the settled pick rule; Sing is its deliberate mirror). */
  await until(() => doc.querySelector('.pattern-play-choice'),
    'the palette stands');
  doc.querySelector('.pattern-play-choice').click();
  await until(() => liveOf(openingOf(from)).length === 0, 'the pick stops the song');
  await until(() => faceOf(sing) === 'quiet',
    'Sing: after a pick-stop the face stands quiet — unpicking restarts nothing');
  ok(visitStands(doc), 'the visit still stands after the pick-stop');

  /* Next retires the visit's Sing with the visit, and no
   * Sing stands over the exercise that deals. */
  doc.getElementById('new-mystery').click();
  await until(() => dom.window.CountingQuest.arrivalState() !== 'none',
    'the exercise deals at the exit');
  await until(() => absent(singOf(doc)),
    'Sing: Next retires the visit control');
  await endAllSpeech(from);
  await until(() => dom.window.CountingQuest.arrivalState() === 'open',
    'the exercise opens');
  const standing = [...doc.querySelectorAll('.qc-sing')]
    .filter((b) => !b.classList.contains('qc-sing-absent'));
  eq(standing.length, 0, 'Sing: no Sing stands mid-exercise on Count');
  dom.window.close();
}

/* The celebration seat (Count): Sing beside the party's
 * Next; a tap stops the closing song while the party stands;
 * a second tap replays the whole celebration and its song. */
async function countCelebrationSing() {
  const from = FakeAudioContext.instances.length;
  const dom = bootCount('https://mathachoo.com/test/count-quest.html', null);
  const doc = dom.window.document;
  await spritesReady(dom);
  await until(() => liveOf(openingOf(from)).length === 1, 'the visit song sounds');
  doc.getElementById('new-mystery').click(); // leave the visit, deal
  await until(() => speechSources(from).some((s) => s.live),
    'the question asks');
  await endAllSpeech(from);
  await until(() => dom.window.CountingQuest.arrivalState() === 'open',
    'the exercise opens');
  const value = doc.querySelectorAll('#quantity-zone .cq-car').length;
  ok(value > 0, 'the exercise has a countable scene');
  for (const d of String(value).split('')) {
    doc.querySelector('#digit-pad [data-digit="' + d + '"]').click();
    await flush();
  }
  doc.querySelector('#digit-pad [data-action="ok"]').click();
  await flush();
  await endAllSpeech(from);
  await until(() => banner(doc).hidden === false, 'the party presents');
  await until(() => liveOf(closingOf(from)).length === 1,
    'the closing song sounds at the party');
  const sing = celebSingOf(doc);
  ok(!!sing, 'Sing: the celebration carries its Sing control');
  const after = sing.nextElementSibling;
  ok(!!after && (after.id === 'review-next' || after.id === 'new-mystery'),
    'Sing: the celebration control stands immediately before the banner\'s Next');
  await until(() => faceOf(sing) === 'singing',
    'Sing: the celebration face sings with the closing song');
  const stage = doc.querySelector('#celebrate-banner .qc-stage');
  ok(!!stage, 'the party stage stands');

  /* Stop: the song ends, the party visuals stand — the
   * moment does not re-run for a stop. */
  sing.click();
  await until(() => liveOf(closingOf(from)).length === 0,
    'Sing: the tap stops the closing song');
  await until(() => faceOf(sing) === 'quiet', 'Sing: the face settles quiet');
  ok(doc.querySelector('#celebrate-banner .qc-stage') === stage,
    'Sing: the party visuals stand after the stop (no re-run)');

  /* Replay: the celebration AND its song from the top — a
   * fresh stage and a fresh closing-song source. */
  const songsBefore = closingOf(from).length;
  sing.click();
  await until(() => closingOf(from).length === songsBefore + 1,
    'Sing: the replay starts the closing song from the top');
  await until(() => faceOf(sing) === 'singing', 'Sing: the replay face sings');

  /* Next retires the celebration's Sing by leaving. */
  doc.getElementById('new-mystery').click();
  await until(() => absent(celebSingOf(doc)),
    'Sing: Next retires the celebration control');
  dom.window.close();
}

/* Sound failed (Count): the visit's song 404s. At the visit
 * the exercise is not judged yet — sound is neither muted
 * nor failed there — so the visit Sing stands in its QUIET
 * face as the retry door, and a press retries and falls
 * back to quiet when the start fails again (no song ever
 * sounds). Next deals the exercise, which opens silently
 * with no Sing standing anywhere. (The judge's failed
 * verdict itself, and the failed rendering it paints, are
 * pinned in sound-state-pages.test.cjs in its own harness;
 * Sing's absence under an effective mute is pinned at the
 * component above and reads the same effectiveMuted door
 * that paints that rendering.) */
async function countFailedNoSing() {
  const from = FakeAudioContext.instances.length;
  const notFound = { ok: false, status: 404,
    arrayBuffer: () => Promise.reject(new Error('404')) };
  const dom = new JSDOM(countHtml, {
    url: 'https://mathachoo.com/test/count-quest.html',
    runScripts: 'dangerously', pretendToBeVisual: true });
  dom.window.scrollTo = () => {}; /* jsdom: not implemented */
  dom.window.Math.random = () => 0;
  dom.window.AudioContext = FakeAudioContext;
  dom.window.fetch = (url) => String(url).includes('lets-find-out-why')
    ? Promise.resolve(notFound) : fakeFetch(url);
  for (const src of countScripts) dom.window.eval(src);
  const doc = dom.window.document;
  const t = { d: doc, w: dom.window };
  await spritesReady(dom);
  await flush();
  ok(visitStands(doc), 'the failed visit still stands');
  eq(liveOf(openingOf(from)).length, 0, 'Sing: no song sounds on the failed visit');
  const sing = singOf(doc);
  ok(!!sing, 'Sing: the visit Sing stands as the retry door');
  eq(sing.dataset.singFace, 'quiet',
    'Sing: a failed start falls back to the quiet face');
  sing.click();
  await flush(); await sleep(60);
  eq(liveOf(openingOf(from)).length, 0,
    'Sing: the retry press sings nothing while the song is missing');
  /* The failed start falls back to the quiet face on the
   * transport's own clock (the attempt resolves as failed
   * within the judgement bound). */
  const fallbackDeadline = Date.now() + 8000;
  while (singOf(doc).dataset.singFace !== 'quiet' &&
         Date.now() < fallbackDeadline) {
    await sleep(25); await flush();
  }
  eq(singOf(doc).dataset.singFace, 'quiet',
    'Sing: the failed start falls back to the quiet face');
  doc.getElementById('new-mystery').click();
  await until(() => dom.window.CountingQuest.arrivalState() === 'open',
    'Sing: the dealt exercise opens');
  await endAllSpeech(from);
  eq(liveOf(openingOf(from)).length, 0,
    'Sing: the dealt exercise is silent too');
  const standing = [...doc.querySelectorAll('.qc-sing')]
    .filter((b) => !b.classList.contains('qc-sing-absent'));
  eq(standing.length, 0,
    'Sing: no Sing stands on the silently dealt exercise');
  dom.window.close();
}

/* ================= Word / Shapes spot pins ================= */
const wordHtml = read('word-quest.html');
const { makeAudioKit } =
  require('./test-helpers/word-quest-framing-harness.cjs');
function bootWord(plan) {
  const dom = new JSDOM(wordHtml, {
    url: 'https://mathachoo.com/test/word-quest.html',
    runScripts: 'dangerously', pretendToBeVisual: true });
  dom.window.scrollTo = () => {}; /* jsdom: not implemented */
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
  return { dom, doc, sounded: audio.sounded };
}
async function wordNoMidExerciseSing() {
  const { dom, doc, sounded } = bootWord(planSeed('words'));
  await until(() => sounded.filter((u) => /lets-find-out-why/.test(u)).length === 1,
    'Word: the song sounds on the visit');
  ok(!!singOf(doc), 'Sing: the Word visit carries its Sing control');
  doc.getElementById('new-mystery').click();
  await until(() => doc.getElementById('encounter').hidden === false,
    'Word: leaving the visit deals the encounter');
  /* The visit retires a beat after the encounter reveals;
   * the designed end state is no Sing standing. */
  await until(() => [...doc.querySelectorAll('.qc-sing')]
      .filter((b) => !b.classList.contains('qc-sing-absent')).length === 0,
    'Sing: no Sing stands mid-exercise on Word');
  dom.window.close();
}
const shapeHarness = require('./shape-quest-harness.cjs');
async function shapeVisitSing() {
  const dom = shapeHarness.bootDom('https://mathachoo.com/test/shape-quest.html');
  dom.window.Math.random = () => 0;
  dom.window.AudioContext = FakeAudioContext;
  dom.window.fetch = fakeFetch;
  dom.window.sessionStorage.setItem('solve-session:/test/', planSeed('shapes'));
  for (const src of shapeHarness.scripts) dom.window.eval(src);
  const doc = dom.window.document;
  await flush();
  ok(visitStands(doc), 'Shapes: the pattern visit stands at entry');
  await until(() => { const s = singOf(doc); return !!s && !absent(s); },
    'Sing: the Shapes visit carries its Sing control');
  const sing = singOf(doc);
  eq(sing.nextElementSibling, doc.getElementById('new-mystery'),
    'Sing: the Shapes visit control stands immediately before Next');
  dom.window.close();
}

(async () => {
  await componentPins();
  await componentAbsencePins();
  await componentSeatPins();
  await countVisitSing();
  await countCelebrationSing();
  await countFailedNoSing();
  await wordNoMidExerciseSing();
  await shapeVisitSing();
  console.log('sing-control: ' + checks + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
