'use strict';
/* THE SING CONTROL on Count Solve — the Count-page half
 * of sing-control.test.cjs, split out at that file's
 * size cap the way sing-one-sing-math.test.cjs was split
 * from sing-control-math.test.cjs: the shared component
 * pins and the Word / Shapes pins stay in
 * sing-control.test.cjs; the Count pins (the visit seat,
 * the kid-mute cycle, the pad-tap un-mute, the hard
 * silence, the second visit, the failed visit) live
 * here, over the same shared Sing suite helpers
 * (test-helpers/sing-suite-helpers.cjs) and the Count
 * fake-audio harness. The design record is
 * ~/workspace/arrival-rule/SING-DESIGN.md; the rules
 * pinned are the ones sing-control.test.cjs's header
 * states. Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const { flush, sleep, until, singOf, celebSingOf, absent,
  faceOf, iconOf, FakeAudioContext, fakeFetch,
  speechSources, openingOf, closingOf, liveOf, endAllSpeech,
  banner, visitStands } = require('./test-helpers/sing-suite-helpers.cjs');

/* ================= Count (count-fake-audio harness) ================= */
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
async function spritesReady(dom) {
  await until(() => dom.window.CountingQuest.chantVoices &&
    dom.window.CountingQuest.chantVoices.sprites === 'ready',
    'count sprites ready');
}

/* The pattern-page seat: Sing stands in the visit's right
 * cluster, sings with the song, stops it, restarts it from
 * the top — and never pulses an invitation. */
async function countVisitOpening() {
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

  return { dom, doc, from, sing };
}

async function countVisitEndings(ctx) {
  const { dom, doc, from, sing } = ctx;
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
}

async function countVisitMuteCycle(ctx) {
  const { dom, doc, from, sing } = ctx;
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

async function countVisitSing() {
  const ctx = await countVisitOpening();
  await countVisitEndings(ctx);
  await countVisitMuteCycle(ctx);
}

/* The celebration seat (Count) — restored by Matt's
 * 2027-01-01 15:05 ruling ("Keep it — stop or replay the
 * party song"): on the subject party screens the party
 * song is the only song the screen has, so the Sing in
 * the standard seat is the PARTY song's — it stands
 * beside Next, wears the Stop face while the party song
 * sounds, a tap stops the song while the party stands,
 * and a tap when stopped replays the party song AND its
 * celebration — the same celebration (replay identity:
 * the re-staged composition is the one that stood). */
/* Drive a fresh Count page through its visit and exercise
 * to the standing party, its closing song sounding. */
async function driveToCountParty() {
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
  return { dom, doc, from };
}

async function countCelebrationSing() {
  const { dom, doc, from } = await driveToCountParty();
  const stage = doc.querySelector('#celebrate-banner .qc-stage');
  ok(!!stage, 'the party stage stands');
  const composition = stage.dataset.composition;
  ok(!!composition, 'the party stage names its composition');

  /* The seat: the party Sing stands in the standard seat,
   * the only Sing standing at the party. */
  const sing = celebSingOf(doc);
  ok(!!sing, 'Party Sing: the celebration carries its Sing seat again');
  ok(!absent(sing), 'Party Sing: the seat stands while the party stands');
  ok(banner(doc).contains(sing), 'Party Sing: the seat stands in the banner row');
  ok(!!sing.nextElementSibling &&
    (sing.nextElementSibling.id === 'review-next' ||
     sing.nextElementSibling.id === 'new-mystery'),
    'Party Sing: the seat stands immediately before the banner\u2019s Next (the standard seat)');
  ok(!sing.classList.contains('qc-sing-inviting'),
    'Party Sing: NO invitation pulse at the party seat');
  const standing = [...doc.querySelectorAll('#celebrate-banner .qc-sing')]
    .filter((b) => !b.classList.contains('qc-sing-absent'));
  eq(standing.length, 1, 'Party Sing: exactly one Sing stands at the party');
  eq(standing[0], sing, 'Party Sing: the standing Sing is the party seat');

  /* Stop face while the party song sounds. */
  await until(() => faceOf(sing) === 'singing', 'Party Sing: the face sings with the party song');
  eq(iconOf(sing), '#lt-controls-sing-stop',
    'Party Sing: the stop face while the party song sounds');
  eq(sing.querySelector('.qc-sing-label').textContent, 'Stop',
    'Party Sing: the label reads Stop while the party song sounds');

  /* Tap: the song stops; the party stands; the face settles quiet. */
  sing.click();
  await until(() => liveOf(closingOf(from)).length === 0, 'Party Sing: the tap stops the party song');
  ok(banner(doc).hidden === false && !!doc.querySelector('#celebrate-banner .qc-stage'),
    'Party Sing: the party stands after the stop');
  await until(() => faceOf(sing) === 'quiet', 'Party Sing: the face settles quiet after the stop');
  ok(!absent(celebSingOf(doc)), 'Party Sing: the control stands after a tap-stop');

  /* Tap again: the party song AND its celebration replay
   * from the top — the re-staged composition is the one
   * that stood (replay identity). */
  const closingsBefore = closingOf(from).length;
  sing.click();
  await until(() => closingOf(from).length > closingsBefore &&
    liveOf(closingOf(from)).length === 1,
    'Party Sing: the second tap replays the party song from the top');
  await until(() => {
    const s = doc.querySelector('#celebrate-banner .qc-stage');
    return !!s && s.dataset.composition === composition;
  }, 'Party Sing: the replay re-stages the SAME composition (replay identity)');
  await until(() => faceOf(celebSingOf(doc)) === 'singing',
    'Party Sing: the face sings again with the replayed song');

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

(async () => {
  await countVisitSing();
  await countCelebrationSing();
  await countPadTapUnmute();
  await countPadTapHardSilence();
  await countSecondVisitSeat();
  await countFailedNoSing();
  console.log('sing-control-count: ' + checks + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
