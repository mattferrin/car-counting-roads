'use strict';
/* THE SING CONTROL (Matt, approved 2026-12-31 21:09) — the
 * pins for the subject pages (Count / Word / Shapes) and for
 * the shared component itself. The design record is
 * ~/workspace/arrival-rule/SING-DESIGN.md: one reusable song
 * control — the Speak kid with musical notes — in the right
 * cluster immediately before Next on every song surface;
 * two faces driven by REAL sound state (singing: a tap
 * stops; quiet: a tap plays from the top); presence under
 * the two-silences rule (Matt, 2027-01-01): absent only
 * under the parent's hard silence — under a soft kid
 * mute or a failed verdict it stands in its muted face
 * and a tap un-mutes/retries through the sound icon's own
 * door, then sings if the state heals; the invitation
 * pulse only at the two lesson-completion seats, never
 * on the pattern page.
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
const { flush, sleep, until, planSeed, singOf, celebSingOf, absent,
  faceOf, iconOf, bootWord } = require('./test-helpers/sing-suite-helpers.cjs');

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
  ok(doc.querySelector('#lt-controls-sing-stop'), 'Sing: the stop icon is in the sprite');
  /* Legibility (Matt's device, 2027-01-01): the singing face
   * differs in SHAPE, not fill — a real stop square. */
  const stopSym = doc.querySelector('#lt-controls-sing-stop');
  ok(stopSym && stopSym.innerHTML.includes('<rect'),
    'Sing: the stop face carries a real stop square');
  const quietSym = doc.querySelector('#lt-controls-sing-quiet');
  ok(quietSym && !quietSym.innerHTML.includes('<rect'),
    'Sing: the quiet face carries no stop square — the faces differ in shape');

  const song = fakeSong();
  const btn = QC.buildSing(doc, { ariaLabel: 'Play the song', song });
  doc.body.appendChild(btn);
  const label = btn.querySelector('.qc-sing-label');
  eq(btn.tagName, 'BUTTON', 'Sing: the control is a button');
  ok(btn.classList.contains('qc-sing'), 'Sing: the button wears the shared qc-sing class');
  eq(label.textContent, 'Sing', 'Sing: the pill carries the word Sing');
  eq(faceOf(btn), 'quiet', 'Sing: a silent song reads the quiet face');
  eq(iconOf(btn), '#lt-controls-sing-quiet', 'Sing: the quiet face shows outline notes');
  eq(btn.getAttribute('aria-label'), 'Play the song', 'Sing: the quiet face names the play');

  /* The face follows REAL sound state, never tap bookkeeping:
   * the song starts sounding (the transport's own report) and
   * the face follows; it stops and the face follows back. */
  song.live = true;
  btn.singRefresh();
  eq(faceOf(btn), 'singing', 'Sing: real playback shows the singing face');
  eq(iconOf(btn), '#lt-controls-sing-stop', 'Sing: the singing face is the STOP face');
  eq(label.textContent, 'Stop', 'Sing: while the song sounds the label reads Stop');
  ok(btn.classList.contains('qc-sing-singing'), 'Sing: the singing face wears its class');
  eq(btn.getAttribute('aria-label'), 'Stop the song', 'Sing: the singing face names the stop');

  /* Tap while singing = stop, never a restart. */
  btn.click();
  eq(song.stops, 1, 'Sing: a tap while singing stops the song');
  eq(song.starts, 0, 'Sing: a tap while singing never starts it');
  eq(faceOf(btn), 'quiet', 'Sing: the face settles quiet after the stop');
  eq(label.textContent, 'Sing', 'Sing: the label reads Sing again once the song stops');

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

async function componentPresencePins() {
  const { dom, doc, QC } = bootComponent();

  /* SOFT MUTE (the two-silences rule): the control STANDS
   * in its muted face, and a tap runs the owner's unmute
   * door; a state that heals at once sings from the top. */
  let softMuted = true;
  let unmuteCalls = 0;
  const song2 = fakeSong();
  const btn2 = QC.buildSing(doc, { ariaLabel: 'Play the song',
    song: song2, muted: () => softMuted, hardMuted: () => false,
    unmute: () => { unmuteCalls++; softMuted = false; } });
  doc.body.appendChild(btn2);
  btn2.singRefresh();
  ok(!absent(btn2), 'Sing: under a soft mute the control stands');
  eq(faceOf(btn2), 'muted', 'Sing: the soft-muted face reads muted');
  ok(btn2.classList.contains('qc-sing-muted'),
    'Sing: the muted face wears its class');
  eq(btn2.querySelector('.qc-sing-label').textContent, 'Sing',
    'Sing: the muted face still offers Sing');
  btn2.click();
  eq(unmuteCalls, 1, 'Sing: a muted tap runs the unmute door');
  eq(song2.starts, 1, 'Sing: a healed state sings from the top');
  softMuted = true;
  btn2.singRefresh();
  eq(faceOf(btn2), 'muted', 'Sing: the muted face returns with the mute');

  /* FAILED, healing late: the tap retries through the
   * door and the song starts when the state heals inside
   * the window — the component's poll carries it. */
  let failed = true;
  const song3 = fakeSong();
  const btn3 = QC.buildSing(doc, { ariaLabel: 'Play the song',
    song: song3, muted: () => failed, hardMuted: () => false,
    unmute: () => { setTimeout(() => { failed = false; }, 300); } });
  doc.body.appendChild(btn3);
  btn3.singRefresh();
  eq(faceOf(btn3), 'muted', 'Sing: a failed state reads the muted face');
  btn3.click();
  eq(song3.starts, 0, 'Sing: no song pretends over an unhealed failure');
  await until(() => song3.starts === 1,
    'Sing: the healed failure sings from the top');

  /* FAILED, never healing: no song, and the muted face
   * stands — the honest outcome. */
  const song4 = fakeSong();
  const btn4 = QC.buildSing(doc, { ariaLabel: 'Play the song',
    song: song4, muted: () => true, hardMuted: () => false,
    unmute: () => {} });
  doc.body.appendChild(btn4);
  btn4.singRefresh();
  btn4.click();
  await sleep(700);
  eq(song4.starts, 0, 'Sing: an unhealed failure sings nothing');
  eq(faceOf(btn4), 'muted', 'Sing: the muted face stands unhealed');

  /* HARD SILENCE (the parent's settings choice): the one
   * absence — no control, no unmute path, and it returns
   * only when the parent lifts it. */
  let hard = true;
  let hardUnmuteCalls = 0;
  const song5 = fakeSong();
  const btn5 = QC.buildSing(doc, { ariaLabel: 'Play the song',
    song: song5, muted: () => true, hardMuted: () => hard,
    unmute: () => { hardUnmuteCalls++; } });
  doc.body.appendChild(btn5);
  btn5.singRefresh();
  ok(absent(btn5), 'Sing: under the parent\'s silence the control is absent');
  btn5.click();
  eq(hardUnmuteCalls, 0, 'Sing: no tap lifts the parent\'s silence');
  eq(song5.starts, 0, 'Sing: an absent control starts nothing');
  hard = false;
  btn5.singRefresh();
  ok(!absent(btn5), 'Sing: the control returns when the parent lifts it');

  /* Inactive surface: no control, whatever the sound. */
  let activeFlag = false;
  const btn6 = QC.buildSing(doc, { ariaLabel: 'Play the song',
    song: fakeSong(), active: () => activeFlag });
  doc.body.appendChild(btn6);
  btn6.singRefresh();
  ok(absent(btn6), 'Sing: an inactive surface stands no control');
  activeFlag = true;
  btn6.singRefresh();
  ok(!absent(btn6), 'Sing: the control stands when its surface does');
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
  'counting-session.js', 'counting-decode.js', 'counting-transport.js', 'counting-voices.js', 'count-prompt.js',
  'pattern-victories.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js',
  'little-treasures-registry.js', 'little-treasures-controls.js', 'little-treasures-quest.js',
  'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js', 'quest-range.js', 'addition-engine.js',
  'cancellation-engine.js', 'quest-progression.js', 'power-of-ten.js',
  'quest-pattern-entry.js', 'solve-pattern-host.js', 'count-quest-pattern.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'solve-framing.js',
  'counting-cars.js', 'counting-alpha.js', 'solve-submit-ledger.js', 'count-entry-display.js', 'count-pad.js', 'count-arrival.js', 'count-seed.js', 'count-next.js', 'solve-session.js', 'solve-stage.js', 'count-quest.js']
  .map(read);
function bootCount(url, plan, opts) {
  const dom = new JSDOM(countHtml, { url, runScripts: 'dangerously',
    pretendToBeVisual: true });
  dom.window.scrollTo = () => {}; /* jsdom: not implemented */
  dom.window.Math.random = () => 0;
  dom.window.AudioContext = FakeAudioContext;
  dom.window.fetch = fakeFetch;
  if (plan) dom.window.sessionStorage.setItem('solve-session:/test/', plan);
  if (opts && opts.hard) {
    /* The parent's hard silence, stored the way the
     * settings page stores it (loadConfig normalizes the
     * rest of the config over its defaults). */
    dom.window.localStorage.setItem('quest-config:/test/:default',
      JSON.stringify({ version: 2, soundAllowed: false }));
  }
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
  eq(iconOf(sing), '#lt-controls-sing-stop',
    'Sing: the stop face while the song sounds');
  eq(sing.querySelector('.qc-sing-label').textContent, 'Stop',
    'Sing: the label reads Stop while the song sounds');

  /* Tap Sing: the song stops; the face settles quiet —
   * and the control STANDS (defect 3: stopping never
   * retires it). */
  sing.click();
  await until(() => liveOf(openingOf(from)).length === 0, 'Sing: the tap stops the song');
  await until(() => faceOf(sing) === 'quiet', 'Sing: the face settles quiet after the stop');
  ok(!absent(singOf(doc)), 'Sing: the control stands after a tap-stop');
  eq(sing.querySelector('.qc-sing-label').textContent, 'Sing',
    'Sing: the label reads Sing again after the stop');

  /* Tap again: the song restarts — a NEW source from the top. */
  const before = openingOf(from).length;
  sing.click();
  await until(() => openingOf(from).length === before + 1,
    'Sing: the second tap restarts the song from the top');
  await until(() => faceOf(sing) === 'singing', 'Sing: the face sings again');

  /* The song ending on its own (the source's own end —
   * defect 3's first candidate): the control stands in
   * its quiet face, ready to sing again. */
  liveOf(openingOf(from))[0].stop();
  await until(() => faceOf(singOf(doc)) === 'quiet',
    'Sing: a natural song end settles the quiet face');
  ok(!absent(singOf(doc)), 'Sing: the control stands after a natural song end');
  sing.click();
  await until(() => liveOf(openingOf(from)).length === 1, 'the song restarts for the pick');

  /* A pick stops the song too — and Sing's face follows it
   * (the settled pick rule; Sing is its deliberate mirror);
   * the control stands through it (defect 3). */
  await until(() => doc.querySelector('.pattern-play-choice'),
    'the palette stands');
  doc.querySelector('.pattern-play-choice').click();
  await until(() => liveOf(openingOf(from)).length === 0, 'the pick stops the song');
  await until(() => faceOf(sing) === 'quiet',
    'Sing: after a pick-stop the face stands quiet — unpicking restarts nothing');
  ok(!absent(singOf(doc)), 'Sing: the control stands after a pick-stop');
  ok(visitStands(doc), 'the visit still stands after the pick-stop');

  /* The kid-mute cycle on the visit: restart the song,
   * mute from the sound icon — the control STANDS in its
   * muted face — and its press un-mutes the whole page
   * and sings from the top. */
  sing.click();
  await until(() => faceOf(singOf(doc)) === 'singing',
    'Sing: the restarted song wears the stop face');
  await until(() => doc.getElementById('sound-toggle').dataset.soundState === 'ready',
    'Count: the toggle reads ready');
  const beforeMute = openingOf(from).length;
  doc.getElementById('sound-toggle').click();
  await until(() => faceOf(singOf(doc)) === 'muted',
    'Sing: a kid mute leaves the visit control standing, muted');
  ok(!absent(singOf(doc)), 'Sing: the muted visit control is present');
  singOf(doc).click();
  await until(() => doc.getElementById('sound-toggle').dataset.soundState !== 'muted',
    'Sing: the press un-mutes globally');
  await until(() => openingOf(from).length > beforeMute,
    'Sing: the song sings again from the top');
  await until(() => faceOf(singOf(doc)) === 'singing',
    'Sing: the face sings again');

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
    .filter((b) => !b.classList.contains('qc-sing-absent') && !b.hidden);
  eq(standing.length, 0, 'Sing: no Sing stands mid-exercise on Count');
  dom.window.close();
}

/* The celebration seat (Count): Sing beside the party's
 * Next; a tap stops the closing song while the party stands;
 * a second tap replays the whole celebration and its song. */
/* One Sing at the Count celebration (Matt, Jan 1): the
 * closing song still sounds at the party — it has NO
 * Sing seat any more. The celebration-Sing pins this
 * function used to carry (seat, stop face, replay
 * identity, muted-face un-mute) are retired WITH the
 * seat by the ruling; the replay door they measured no
 * longer exists. What remains pinned: the party presents,
 * the closing song sounds, no celebration Sing exists,
 * and Next leaves to the pattern visit. */
async function countCelebrationNoSing() {
  const from = FakeAudioContext.instances.length;
  const dom = bootCount('https://mathachoo.com/test/count-quest.html', null);
  const doc = dom.window.document;
  await spritesReady(dom);
  await until(() => liveOf(openingOf(from)).length === 1, 'the visit song sounds');
  doc.getElementById('new-mystery').click(); // leave the visit, deal
  await until(() => speechSources(from).some((s) => s.live), 'the question asks');
  await endAllSpeech(from);
  await until(() => dom.window.CountingQuest.arrivalState() === 'open', 'the exercise opens');
  const value = doc.querySelectorAll('#quantity-zone .cq-car').length;
  ok(value > 0, 'the exercise has a countable scene');
  for (const d of String(value).split('')) {
    doc.querySelector('#digit-pad [data-digit="' + d + '"]').click(); await flush();
  }
  doc.querySelector('#digit-pad [data-action="ok"]').click();
  await flush(); await endAllSpeech(from);
  await until(() => banner(doc).hidden === false, 'the party presents');
  await until(() => liveOf(closingOf(from)).length === 1, 'the closing song sounds at the party');
  const stage = doc.querySelector('#celebrate-banner .qc-stage');
  ok(!!stage, 'the party stage stands');
  eq(celebSingOf(doc), null,
    'One Sing: the Count celebration carries NO Sing seat');
  eq(doc.querySelector('.qc-sing-celebration'), null,
    'One Sing: no celebration Sing element exists on the page');
  /* Next leaves the party for the pattern visit. */
  doc.getElementById('new-mystery').click();
  await until(() => visitStands(doc), 'the pattern visit follows the party');
  dom.window.close();
}

/* Ruling A on the Count pad (Matt, Jan 1): under a kid
 * (soft) mute, a tap on a pad digit un-mutes the one
 * global sound state and then speaks the digit; under a
 * parent (hard) silence the same tap produces nothing
 * and un-mutes nothing. */
async function countPadTapUnmute() {
  const from = FakeAudioContext.instances.length;
  const dom = bootCount('https://mathachoo.com/test/count-quest.html', null);
  const doc = dom.window.document;
  await spritesReady(dom);
  await until(() => liveOf(openingOf(from)).length === 1, 'the visit song sounds');
  doc.getElementById('new-mystery').click();
  await until(() => speechSources(from).some((s) => s.live), 'the question asks');
  await endAllSpeech(from);
  await until(() => dom.window.CountingQuest.arrivalState() === 'open', 'the exercise opens');
  doc.getElementById('sound-toggle').click();
  await until(() => doc.getElementById('sound-toggle').dataset.soundState === 'muted',
    'the kid mute stands');
  const speechBefore = speechSources(from).length;
  const digit = doc.querySelector('#digit-pad [data-digit]');
  ok(!!digit, 'the pad digit stands');
  digit.click(); await flush();
  await until(() => doc.getElementById('sound-toggle').dataset.soundState !== 'muted',
    'Ruling A: a Count pad digit tap un-mutes globally');
  await until(() => speechSources(from).length > speechBefore,
    'Ruling A: the digit speaks after the un-mute');
  dom.window.close();
}
async function countPadTapHardSilence() {
  const from = FakeAudioContext.instances.length;
  const dom = bootCount('https://mathachoo.com/test/count-quest.html', null,
    { hard: true });
  const doc = dom.window.document;
  await spritesReady(dom);
  doc.getElementById('new-mystery').click();
  await until(() => dom.window.CountingQuest.arrivalState() === 'open',
    'the exercise opens under a parent silence');
  eq(doc.getElementById('sound-toggle').hidden, true,
    'Ruling A/hard: the parent silence hides the toggle');
  const speechBefore = speechSources(from).length;
  const digit = doc.querySelector('#digit-pad [data-digit]');
  ok(!!digit, 'the pad digit stands');
  digit.click(); await flush(); await sleep(300);
  eq(speechSources(from).length, speechBefore,
    'Ruling A/hard: the digit tap produces no sound');
  eq(doc.getElementById('sound-toggle').hidden, true,
    'Ruling A/hard: the tap un-mutes nothing');
  dom.window.close();
}

/* The pattern visit's seat on the SECOND visit (Count):
 * after a full round trip — exercise, party, Next — the
 * visit's Sing still stands immediately before Next, not
 * stranded above the shelf. */
async function countSecondVisitSeat() {
  const from = FakeAudioContext.instances.length;
  const dom = bootCount('https://mathachoo.com/test/count-quest.html', null);
  const doc = dom.window.document;
  await spritesReady(dom);
  await until(() => visitStands(doc), 'the first visit stands');
  doc.getElementById('new-mystery').click();
  await until(() => speechSources(from).some((s) => s.live), 'the question asks');
  await endAllSpeech(from);
  await until(() => dom.window.CountingQuest.arrivalState() === 'open', 'the exercise opens');
  const value = doc.querySelectorAll('#quantity-zone .cq-car').length;
  for (const d of String(value).split('')) {
    doc.querySelector('#digit-pad [data-digit="' + d + '"]').click(); await flush();
  }
  doc.querySelector('#digit-pad [data-action="ok"]').click();
  await flush(); await endAllSpeech(from);
  await until(() => banner(doc).hidden === false, 'the party presents');
  doc.getElementById('new-mystery').click();
  await until(() => visitStands(doc), 'the second visit stands');
  /* The component re-derives its face on its light poll;
   * the standing assertion waits for that derivation. */
  await until(() => { const s = singOf(doc); return !!s && !absent(s); },
    'Second visit: the visit Sing stands again');
  const sing = singOf(doc);
  eq(sing.nextElementSibling, doc.getElementById('new-mystery'),
    'One Sing: on the second visit the Sing still stands immediately before Next');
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
  /* The failed VISIT does not fail the dealt exercise
   * (its own essential set is healthy): its Hear again
   * seat stands in its ordinary face — the failed-seat
   * rendering is pinned where an exercise itself judges
   * failed (sound-state-pages, arrival-controls). */
  const seat = doc.getElementById('entry-replay');
  ok(!!seat && !seat.hidden,
    'Hear again: the dealt exercise\'s seat stands');
  ok(!!seat && !seat.classList.contains('ss-seat-muted'),
    'Hear again: the seat is un-muted — the exercise judged ready');
  const standing = [...doc.querySelectorAll('.qc-sing')]
    .filter((b) => !b.classList.contains('qc-sing-absent') && !b.hidden);
  eq(standing.length, 0,
    'Sing: no Sing stands on the silently dealt exercise');
  dom.window.close();
}

/* ================= Word / Shapes spot pins ================= */
/* Defect 3's own scene (Matt, 2027-01-01): on the Word
 * arrival the Sing button "went away" — the app thought
 * it was muted. Under the two-silences rule a kid mute
 * leaves the control standing in its muted face, its
 * press un-mutes the whole page and sings again; Hear
 * again at the arrival follows the same model. */
async function wordVisitTwoSilences() {
  const { dom, doc, sounded } = bootWord(planSeed('words'));
  const songs = () => sounded.filter((u) => /lets-find-out-why/.test(u)).length;
  await until(() => songs() === 1, 'Word: the song sounds on the visit');
  await until(() => { const s = singOf(doc); return !!s && !absent(s); },
    'Sing: the Word visit carries its control');
  await until(() => faceOf(singOf(doc)) === 'singing',
    'Sing: the face sings on the Word visit');

  /* In this harness the visit's judgement lands FAILED
   * while the song sounds (the kit's clock never proves
   * it) — defect 3's exact weather: the old rule withdrew
   * the control the moment the state settled. Now the
   * face follows the song while it sounds, and once it
   * stops the control STANDS in its muted face. */
  await until(() => dom.window.ReadingQuest.soundState() === 'failed',
    'Word: the visit judgement lands failed');
  eq(faceOf(singOf(doc)), 'singing',
    'Sing: a sounding song wears the stop face even under a failed verdict');
  singOf(doc).click();
  await until(() => songs() === 1 && faceOf(singOf(doc)) === 'muted',
    'Sing: stopped under a failure, the control stands muted');
  ok(!absent(singOf(doc)), 'Sing: the failed state never retires the control');

  /* Its press runs the recovery (the toggle leaves the
   * failed state to re-judge); the harness's clock never
   * proves playback, so the verdict lands failed again
   * and the control stands honestly muted. */
  singOf(doc).click();
  await until(() => dom.window.ReadingQuest.soundState() !== 'failed',
    'Sing: the muted press runs the recovery');
  await sleep(600);
  ok(!absent(singOf(doc)),
    'Sing: the control stands through the recovery attempt');
  dom.window.close();
}

/* Hear again under a kid mute (Word): once the dealt
 * exercise judges ready, mute from the sound icon — the
 * seat stands in its muted face; its press un-mutes the
 * whole page and the question replays. */
async function wordHearAgainSoftMute() {
  const { dom, doc, sounded } = bootWord(planSeed('words'));
  await until(() => sounded.filter((u) => /lets-find-out-why/.test(u)).length === 1,
    'Word: the song sounds on the visit');
  doc.getElementById('new-mystery').click();
  await until(() => dom.window.ReadingQuest.soundState() === 'ready',
    'Word: the dealt exercise judges ready');
  await until(() => doc.getElementById('sound-toggle').dataset.soundState === 'ready',
    'Word: the toggle reads ready');
  doc.getElementById('sound-toggle').click();
  const seat = doc.getElementById('chant-replay');
  await until(() => !!seat && !seat.hidden &&
      seat.classList.contains('ss-seat-muted'),
    'Hear again: the seat stands in its muted face under a kid mute');
  const heardBefore = sounded.length;
  seat.click();
  await until(() => doc.getElementById('sound-toggle').dataset.soundState !== 'muted',
    'Hear again: its press un-mutes globally');
  await until(() => sounded.length > heardBefore,
    'Hear again: the question replays into working sound');
  dom.window.close();
}

/* The parent's hard silence on Word: nothing on the
 * surface offers noise — no Sing, no sound icon, no
 * Hear again; the passive note shows instead. */
async function wordHardSilence() {
  const { dom, doc, sounded } = bootWord(planSeed('words'),
    { soundAllowed: false });
  await flush(); await sleep(400);
  eq(sounded.filter((u) => /lets-find-out-why/.test(u)).length, 0,
    'Hard silence: no song sounds on the Word visit');
  ok(absent(singOf(doc)), 'Hard silence: no Sing stands on the visit');
  eq(doc.getElementById('sound-toggle').hidden, true,
    'Hard silence: the sound icon itself is hidden');
  doc.getElementById('new-mystery').click();
  await until(() => doc.getElementById('encounter').hidden === false,
    'Hard silence: the encounter still deals');
  const seat = doc.getElementById('chant-replay');
  ok(!!seat && seat.hidden, 'Hard silence: no Hear again seat stands');
  const note = doc.getElementById('wq-muted-note');
  ok(!!note && !note.hidden, 'Hard silence: the passive sound-off note shows');
  dom.window.close();
}

/* Ruling A on the Word keyboard (Matt, Jan 1): under a
 * kid (soft) mute, a tap on a letter key un-mutes the
 * one global sound state and then sounds the letter;
 * under a parent (hard) silence the same tap produces
 * nothing and un-mutes nothing. */
async function wordKeyTapUnmute() {
  const { dom, doc, sounded } = bootWord(planSeed('words'));
  const clips = () => sounded.filter((u) => /audio\/(girl|boy)\//.test(u)).length;
  await until(() => sounded.filter((u) => /lets-find-out-why/.test(u)).length === 1,
    'Word: the song sounds on the visit');
  doc.getElementById('new-mystery').click();
  await until(() => doc.getElementById('encounter').hidden === false,
    'Word: the encounter deals');
  await until(() => dom.window.ReadingQuest.soundState() === 'ready',
    'Word: the dealt exercise judges ready');
  doc.getElementById('sound-toggle').click();
  await until(() => doc.getElementById('sound-toggle').dataset.soundState === 'muted',
    'Word: the kid mute stands');
  const key = doc.querySelector('[data-letter]');
  ok(!!key, 'Word: a letter key stands');
  const clipsBefore = clips();
  key.click(); await flush();
  await until(() => doc.getElementById('sound-toggle').dataset.soundState !== 'muted',
    'Ruling A: a letter key tap un-mutes globally');
  await until(() => clips() > clipsBefore,
    'Ruling A: the letter sounds after the un-mute');
  dom.window.close();
}
async function wordKeyTapHardSilence() {
  const { dom, doc, sounded } = bootWord(planSeed('words'),
    { soundAllowed: false });
  await flush(); await sleep(400);
  doc.getElementById('new-mystery').click();
  await until(() => doc.getElementById('encounter').hidden === false,
    'Hard silence: the encounter still deals');
  const key = doc.querySelector('[data-letter]');
  ok(!!key, 'Word: a letter key stands');
  const clipsBefore = sounded.filter((u) => /audio\/(girl|boy)\//.test(u)).length;
  key.click(); await flush(); await sleep(300);
  eq(sounded.filter((u) => /audio\/(girl|boy)\//.test(u)).length, clipsBefore,
    'Ruling A/hard: the letter key tap produces no sound');
  eq(doc.getElementById('sound-toggle').hidden, true,
    'Ruling A/hard: the tap un-mutes nothing');
  dom.window.close();
}

async function wordNoMidExerciseSing() {
  const { dom, doc, sounded } = bootWord(planSeed('words'));
  await until(() => sounded.filter((u) => /lets-find-out-why/.test(u)).length === 1,
    'Word: the song sounds on the visit');
  await until(() => { const s = singOf(doc); return !!s && !absent(s); },
    'Sing: the Word visit carries its Sing control');
  doc.getElementById('new-mystery').click();
  await until(() => doc.getElementById('encounter').hidden === false,
    'Word: leaving the visit deals the encounter');
  /* The visit retires a beat after the encounter reveals;
   * the designed end state is no Sing standing. */
  await until(() => [...doc.querySelectorAll('.qc-sing')]
      .filter((b) => !b.classList.contains('qc-sing-absent') && !b.hidden).length === 0,
    'Sing: no Sing stands mid-exercise on Word');
  dom.window.close();
}
const shapeHarness = require('./shape-quest-harness.cjs');
function bootShape(hard) {
  const dom = shapeHarness.bootDom('https://mathachoo.com/test/shape-quest.html');
  dom.window.Math.random = () => 0;
  dom.window.AudioContext = FakeAudioContext;
  dom.window.fetch = fakeFetch;
  dom.window.sessionStorage.setItem('solve-session:/test/', planSeed('shapes'));
  if (hard) {
    dom.window.localStorage.setItem('quest-config:/test/:default',
      JSON.stringify({ version: 2, soundAllowed: false }));
  }
  for (const src of shapeHarness.scripts) dom.window.eval(src);
  return dom;
}
/* Ruling A on the Shapes chips (Matt, Jan 1): under a
 * kid (soft) mute, a tap on a shape chip — it speaks the
 * shape's name, or pops on a find-shape choice — un-mutes
 * the one global sound state and then makes its sound;
 * under a parent (hard) silence the same tap produces
 * nothing and un-mutes nothing. */
async function shapeChipTapUnmute() {
  const from = FakeAudioContext.instances.length;
  const dom = bootShape(false);
  const doc = dom.window.document;
  await flush();
  doc.getElementById('new-mystery').click();
  await until(() => !!doc.querySelector('.sq-chip, .sq-choice'),
    'Shapes: the encounter chips stand');
  doc.getElementById('sound-toggle').click();
  await until(() => doc.getElementById('sound-toggle').dataset.soundState === 'muted',
    'Shapes: the kid mute stands');
  const totalBefore = startedSources(from, true).length +
    startedSources(from, false).length;
  doc.querySelector('.sq-chip, .sq-choice').click();
  await flush();
  await until(() => doc.getElementById('sound-toggle').dataset.soundState !== 'muted',
    'Ruling A: a Shapes chip tap un-mutes globally');
  await until(() => startedSources(from, true).length +
      startedSources(from, false).length > totalBefore,
    'Ruling A: the chip makes its sound after the un-mute');
  dom.window.close();
}
async function shapeChipTapHardSilence() {
  const from = FakeAudioContext.instances.length;
  const dom = bootShape(true);
  const doc = dom.window.document;
  await flush();
  eq(doc.getElementById('sound-toggle').hidden, true,
    'Ruling A/hard: the parent silence hides the Shapes toggle');
  doc.getElementById('new-mystery').click();
  await until(() => !!doc.querySelector('.sq-chip, .sq-choice'),
    'Shapes: the encounter chips stand under a parent silence');
  const totalBefore = startedSources(from, true).length +
    startedSources(from, false).length;
  doc.querySelector('.sq-chip, .sq-choice').click();
  await flush(); await sleep(300);
  eq(startedSources(from, true).length + startedSources(from, false).length,
    totalBefore, 'Ruling A/hard: the chip tap produces no sound');
  eq(doc.getElementById('sound-toggle').hidden, true,
    'Ruling A/hard: the tap un-mutes nothing');
  dom.window.close();
}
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
  await componentPresencePins();
  await componentSeatPins();
  await countVisitSing();
  await countCelebrationNoSing();
  await countPadTapUnmute();
  await countPadTapHardSilence();
  await countSecondVisitSeat();
  await countFailedNoSing();
  await wordVisitTwoSilences();
  await wordHearAgainSoftMute();
  await wordKeyTapUnmute();
  await wordKeyTapHardSilence();
  await wordHardSilence();
  await wordNoMidExerciseSing();
  await shapeVisitSing();
  await shapeChipTapUnmute();
  await shapeChipTapHardSilence();
  console.log('sing-control: ' + checks + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
