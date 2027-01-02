'use strict';
/* Word Solve — session framing and the audio interrupt
 * (Matt, 2026-12-29, from his own play through Parental
 * Settings → the picker → Word Solve):
 *
 *  1. NO OPENING, NO ANNOUNCEMENT. Entering through the picker,
 *     the session began silently: no opening song, and the
 *     first encoding chant never sounded — he had to press the
 *     speaker button. Root causes, found by audit: (a) the
 *     chant channel settled VISUAL-ONLY whenever its context
 *     was not running inside the acquire grace — a fresh page
 *     before its first tap always is — and the settle fired
 *     the controller's begin, disarming the held-chant rescue
 *     the page was designed around; the transport's songs,
 *     facing the same suspended context, are never dropped
 *     (the attempt stays live and starts when the context
 *     returns). The chant now follows that discipline: HELD,
 *     not settled, and the first tap anywhere — the rescue,
 *     never the speaker button — starts it. (b) The opening
 *     song's attempt died inside its bounded window while the
 *     page waited for that tap, and nothing re-attempted it;
 *     the rescue now re-attempts the framing whole, song first
 *     (an aborted attempt never claims its slot), the chant
 *     replayed as the song starts, its begin fading the song.
 *     (c) The page's per-tap unlock called only a context
 *     ensure, which never resumes; it now runs the transport's
 *     shared unlockAudio, the Solve controllers' own duty.
 *  2. NO INTERRUPT. Hear again during the celebration replayed
 *     the chant UNDER the celebration song: the chant's begin
 *     faded only the opening song. Now the narration-begins
 *     fade is the transport's full sweep (fadeMusic), and Hear
 *     again first stops the celebration's audio through the
 *     binding's cancelAudio — the surface pagehide and mute
 *     already used — whose guard also keeps the stopped song
 *     from restarting over the replay (the celebration
 *     controller retries a failed song attempt once).
 *  3. THE SILENT ARRIVAL, AGAIN (same day, iOS — Drive H).
 *     The held branch covered decoded clips on a stopped
 *     context; on the settings → picker entry the DECODE
 *     itself is gated on the lock, the grace expired with
 *     the clips pending, and the chant settled visual-only.
 *     "Not ready" while locked now concludes nothing — the
 *     chant holds, the rescue re-acquires live, and clip
 *     and song loads are bounded, never life sentences.
 *  4. THE REPLAY MASH (same day, later — Drive I). Aliya
 *     mashes Hear again, and every press restarted the chant
 *     from the top. The replay now locks for its own
 *     lifetime: the accepted press disables the button,
 *     presses landing inside the replay are ignored whole —
 *     no restart, no queue, no overlap — and the chain's
 *     finish frees it, played out or cut by the advance, so
 *     no lock survives its audio. The interrupt (item 2) is
 *     unchanged: the first press still stops the celebration.
 *  5. THE ARRIVAL (2026-12-30 — Drives A, B, H, K rewritten).
 *     Matt, from the ROBOT screenshot: no Hear again at
 *     arrival — the session opens behind its opening song
 *     on the question card's one button reading START, the
 *     picture and keyboard not yet up, Count's one-button
 *     lifecycle (count-arrival.js) on the same shared
 *     framing gate at its 'finished' settle. The song
 *     finishes, or Start is tapped (the song fades, the
 *     encounter is dealt at once), and only then is the
 *     first encounter dealt and its chant framed as before
 *     — the held-chant discipline of items 1 and 3 is
 *     untouched inside the session: a chant dealt onto a
 *     locked context still holds for the rescue tap. What
 *     changed is only what stands before the deal: nothing
 *     is dealt, and nothing can be spent, behind Start.
 *  6. THE KEYBOARD THAT WAITED FOR HEAR AGAIN (2026-12-30,
 *     Drive M). On build 3b4662b the arrival completed and
 *     the word dealt, but the keyboard rendered only when
 *     Matt tapped Hear again: the dealt chant held on the
 *     locked context with no bound, and the board renders
 *     from a chant's finish — no finish, no keyboard. The
 *     hold now settles silent at its bound (no begin
 *     claimed, the rescue still armed): the board renders
 *     unaided, the chant stays owed, and the first tap
 *     still replays it whole.
 *
 * The drives below boot the REAL page stack (transport
 * included) on the harness's AudioContext stub, whose resume
 * lands only inside a user gesture — the iOS condition the
 * defects lived in. Mocked audio establishes control flow
 * and order, not device fidelity; the device drive is
 * reported with the change. */
const assert = require('node:assert/strict');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };


/* The harness — the real page stack on the gesture-gated
 * AudioContext stub, and the clip-shape readers the drives
 * assert with — lives in test-helpers/, extracted when the
 * replay-lock drive (I) outgrew this file’s size cap. */
const { bootFraming, sleep, until, clipsOf, chantWindow,
  newChantHeard, songSrc, read, CAT_CHANT, SONG_OPEN,
  SONG_CLOSE } =
  require('./test-helpers/word-quest-framing-harness.cjs');
const { registerArrivalDrives } =
  require('./test-helpers/word-quest-arrival-drives.cjs');
const pending = [];

/* ---- Drives A + H + K: the arrival (test-helpers/) -----
 * The Start lifecycle's cold-entry, locked-entry and hold
 * drives live in test-helpers/word-quest-arrival-drives.cjs
 * (extracted at this file's size cap, like the harness). */
registerArrivalDrives(pending, { eq, deep, ok, bootFraming,
  sleep, until, clipsOf, songSrc, CAT_CHANT, SONG_OPEN });

/* ---- Drive B: warm entry, and Hear again interrupts ---------
 * The context runs from the start: a direct entry deals at
 * once in quiet (Arrival Phases — the opening song lives
 * only on the pattern visit, and this harness boots no
 * visit), and the dealt chant plays whole, no tap at all.
 * After the completion, Hear again stops the celebration
 * song and the chant replays in the clear — banner
 * untouched, the song never restarting. */
pending.push(async () => {
  const { dom, doc, sounded, sources } =
    bootFraming('https://mathachoo.com/test/word-quest.html', 'running');
  eq(doc.getElementById('encounter').hidden, false,
    'warm entry: the encounter is dealt at once — no Start gate');
  eq(doc.getElementById('chant-replay').querySelector('span').textContent,
    'Hear again', 'warm entry: the button is Hear again from the deal');
  await until(() => clipsOf(sounded).length >= 4,
    'the dealt chant plays', 25000);
  deep(clipsOf(sounded), CAT_CHANT,
    'warm entry: the dealt chant plays whole');
  ok(!sounded.includes(SONG_OPEN),
    'warm entry: no opening song sounds at a direct entry');
  await until(() => doc.getElementById('trio-zone').hidden === false,
    'the choices reveal when the arrival chant ends');
  ok(true, 'warm entry: the choices reveal when the arrival chant ends');
  const cKey = [...doc.querySelectorAll('.wq-key-live')]
    .find((b) => b.dataset.letter === 'c');
  cKey.click();
  doc.getElementById('wq-submit').click();
  await until(() => !doc.getElementById('celebrate-banner').hidden &&
      sounded.includes(SONG_CLOSE),
    'the completion presents and the celebration song sounds', 15000);
  const closeSrc = songSrc(sources, SONG_CLOSE);
  eq(closeSrc.stopped, false,
    'interrupt: the celebration song is sounding before Hear again');
  const clipsBefore = clipsOf(sounded).length;
  doc.getElementById('chant-replay').click();
  await until(() => clipsOf(sounded).length >= clipsBefore + 4,
    'the replayed chant plays');
  /* Boy-led, not the arrival's girl: the completing tap's
   * hearing and the correct plan each drew the shared lead
   * on the way (one alternation state — Drive I spells the
   * arithmetic out). */
  deep(clipsOf(sounded).slice(-4), ['audio/boy/word-cat.mp3',
      'audio/girl/letter-sound-kuh.mp3', 'audio/boy/letter-sound-kuh.mp3',
      'audio/girl/word-cat.mp3'],
    'interrupt: Hear again replays the chant — whole / kuh / kuh / whole');
  eq(closeSrc.stopped, true,
    'interrupt: the celebration song stopped for the replay');
  eq(doc.getElementById('celebrate-banner').hidden, false,
    'interrupt: the celebration\u2019s visuals and Next are untouched — only its music stops');
  await sleep(900);
  eq(sounded.filter((u) => u === SONG_CLOSE).length, 1,
    'interrupt: the stopped song never restarts over the replay (the guard holds)');
  dom.window.close();
});

/* ---- Drive C: Next while the celebration song is still
 * loading (Matt, 2026-12-29, first amendment) ---------------
 * The song's decode can outlast the tap on Next: the tap
 * must retire the in-flight attempt for good. The shared
 * controller's cancel — the advance door on every Solve
 * page, reached here through the binding's cancel — now
 * retires the presentation's song lifecycle itself; before,
 * whether a late start followed the advance depended on
 * abort/retry/teardown ordering. (Solve's Next is gated
 * until its presentation settles; the word page's is live
 * from frame one — the wide-open window was its to hit.) */
pending.push(async () => {
  const { dom, doc, sounded } = bootFraming(
    'https://mathachoo.com/test/word-quest.html', 'running',
    { slowCloseMs: 6000 });
  await until(() => clipsOf(sounded).length >= 4, 'the arrival chant plays');
  await until(() => doc.getElementById('trio-zone').hidden === false,
    'the choices reveal when the arrival chant ends');
  const cKey = [...doc.querySelectorAll('.wq-key-live')]
    .find((b) => b.dataset.letter === 'c');
  cKey.click();
  doc.getElementById('wq-submit').click();
  await until(() => !doc.getElementById('celebrate-banner').hidden,
    'the completion presents (its song still decoding)', 15000);
  eq(sounded.includes(SONG_CLOSE), false,
    'advance: the celebration song has not started yet — it is still loading');
  const clipsBefore = clipsOf(sounded).length;
  doc.getElementById('new-mystery').click();
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'advance: Next dismisses the celebration');
  await until(() => newChantHeard(clipsOf(sounded).slice(clipsBefore)),
    'the next encounter\u2019s chant plays', 15000);
  ok(true,
    'advance: the next encounter frames clean — a whole chant of its own');
  // Well past the slow decode and every retry window.
  await sleep(5000);
  eq(sounded.includes(SONG_CLOSE), false,
    'advance: the retired celebration song never starts over the next encounter');
  dom.window.close();
});

/* ---- Drive D: Hear again, then Next mid-replay (Matt,
 * 2026-12-29, second amendment — the generalised rule) -----
 * Advancing cancels WHATEVER is playing, whichever control
 * started it. The word page's speech had no advance stop at
 * all — Next silenced the celebration and left a replay
 * stepping into the new encounter; the advance now runs
 * the page's one speech stopper alongside the celebration
 * cancel, at Next and at startEncounter's head. */
pending.push(async () => {
  const { dom, doc, sounded, sources } =
    bootFraming('https://mathachoo.com/test/word-quest.html', 'running');
  await until(() => clipsOf(sounded).length >= 4, 'the arrival chant plays');
  await until(() => doc.getElementById('trio-zone').hidden === false,
    'the choices reveal when the arrival chant ends');
  const cKey = [...doc.querySelectorAll('.wq-key-live')]
    .find((b) => b.dataset.letter === 'c');
  cKey.click();
  doc.getElementById('wq-submit').click();
  await until(() => !doc.getElementById('celebrate-banner').hidden &&
      sounded.includes(SONG_CLOSE),
    'the completion presents and the celebration song sounds', 15000);
  const clipsBase = clipsOf(sounded).length;
  doc.getElementById('chant-replay').click();
  await until(() => clipsOf(sounded).length >= clipsBase + 1,
    'the Hear again replay begins');
  eq(songSrc(sources, SONG_CLOSE).stopped, true,
    'advance: the replay interrupted the celebration song (Drive B\u2019s contract)');
  /* The replay clip sounding at this moment: the advance
   * must stop IT, not merely supersede the chain — a token
   * bump alone (the next chant's registration) leaves the
   * sounding clip to ring out over the new encounter, which
   * is exactly what Matt heard. */
  const replaySrc = sources[sources.length - 1];
  const atAdvance = sounded.length;
  doc.getElementById('new-mystery').click();
  /* Synchronous on purpose: the advance stop runs inside
   * the tap itself. A stop that only arrives later — when
   * the next chant's takeover supersedes the chain — leaves
   * the clip ringing for exactly that gap, which on device
   * is the song-gated wait Matt heard it play through. */
  eq(replaySrc.stopped, true,
    'advance: the sounding replay clip is stopped by the advance itself, not left to ring out');
  await until(() => newChantHeard(clipsOf(sounded.slice(atAdvance))),
    'the next encounter\u2019s chant plays after the advance', 15000);
  ok(true, 'advance: the next encounter\u2019s chant plays after the advance');
  deep(sounded.slice(atAdvance).filter((u) => /word-cat|letter-sound-kuh/.test(u)),
    [],
    'advance: no replay clip sounds after Next — the replay cancelled with the advance');
  await sleep(1200);
  deep(sounded.slice(atAdvance).filter((u) => /word-cat|letter-sound-kuh/.test(u)),
    [],
    'advance: the cancelled replay never resumes over the new encounter');
  dom.window.close();
});

/* ---- Drive E: Hear again DURING the correct sequence
 * (Matt, 2026-12-29, the overlap itself) ----------------------
 * The replay supersedes the still-stepping sequence, whose
 * ending used to fire its completion callback as if played
 * out: the party presented and its song started under the
 * replay — a duet. A cut chain now ends INTERRUPTED: the
 * party still presents, its song suppressed. */
pending.push(async () => {
  const { dom, doc, sounded } =
    bootFraming('https://mathachoo.com/test/word-quest.html', 'running');
  await until(() => clipsOf(sounded).length >= 4, 'the arrival chant plays');
  await until(() => doc.getElementById('trio-zone').hidden === false,
    'the choices reveal when the arrival chant ends');
  const cKey = [...doc.querySelectorAll('.wq-key-live')]
    .find((b) => b.dataset.letter === 'c');
  cKey.click();
  doc.getElementById('wq-submit').click();
  await until(() => sounded.some((u) => /praise-good/.test(u)),
    'the correct sequence begins (praise heard)');
  const clipsAtPress = clipsOf(sounded).length;
  doc.getElementById('chant-replay').click();
  await until(() => clipsOf(sounded).length >= clipsAtPress + 4,
    'the replayed chant plays out', 15000);
  eq(doc.getElementById('celebrate-banner').hidden, false,
    'interrupt mid-sequence: the completion still lands — the party presents');
  deep(clipsOf(sounded).slice(-4), ['audio/boy/word-cat.mp3',
      'audio/girl/letter-sound-kuh.mp3', 'audio/boy/letter-sound-kuh.mp3',
      'audio/girl/word-cat.mp3'],
    'interrupt mid-sequence: the replay is the whole chant, in the clear (boy-led — the tap\u2019s hearing drew a lead, as in Drive B)');
  await sleep(1200);
  eq(sounded.includes(SONG_CLOSE), false,
    'interrupt mid-sequence: the celebration song NEVER starts over the replay');
  dom.window.close();
});

/* ---- Drive F: a minor key DURING the rival response
 * (Matt, 2026-12-29: "ignore button presses") ----------------
 * Key speech used to pass the LIVE chant token — the rival
 * chain's own — and the same-token guard swallowed the tap
 * whole. It now takes its own token: heard, and pre-empting. */
pending.push(async () => {
  const { dom, doc, sounded } =
    bootFraming('https://mathachoo.com/test/word-quest.html', 'running');
  await until(() => clipsOf(sounded).length >= 4, 'the arrival chant plays');
  await until(() => doc.getElementById('trio-zone').hidden === false,
    'the choices reveal when the arrival chant ends');
  const kKey = [...doc.querySelectorAll('.wq-key-live')]
    .find((b) => b.dataset.letter === 'k');
  kKey.click();
  doc.getElementById('wq-submit').click();
  await until(() => sounded.some((u) => /almost-k-ka/.test(u)),
    'the rival response begins at the submit (the almost line heard)');
  /* Any minor key — the trio's neighbour is random. */
  const xKey = doc.querySelector('.wq-key-small');
  const xName = 'letter-name-' + xKey.dataset.letter;
  xKey.click();
  await sleep(2500);
  const clips = clipsOf(sounded);
  ok(clips.some((u) => u.includes(xName)),
    'ignored press: the minor key\u2019s letter name IS heard during the rival response');
  eq(clips.slice(clips.findIndex((u) => u.includes(xName)) + 1)
      .filter((u) => /word-kite|letter-sound-kuh/.test(u)).length, 0,
    'ignored press: the rival response stops at the tap — none of it sounds after');
  dom.window.close();
});

/* ---- Drive G: a key tap DURING decoding's correct
 * sequence ---------------------------------------------------
 * The same swallow on the inverse operation: the tap now
 * pre-empts — its sound heard, the sequence cut, and the
 * party that lands the interrupted, songless kind. */
pending.push(async () => {
  const { dom, doc, sounded } = bootFraming(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode',
    'running');
  ok(!sounded.includes(SONG_OPEN),
    'decode arrival: no opening song sounds at a direct entry');
  await until(() => doc.getElementById('decode-zone').hidden === false,
    'the decode choices appear — dealt at once, no Start tap');
  const target = doc.querySelector('.wq-chip[data-role="target"]');
  target.click();
  doc.getElementById('wq-submit').click();
  await until(() => sounded.some((u) => /praise-good/.test(u)),
    'the correct sequence begins at the submit (praise heard)');
  const dKey = [...doc.querySelectorAll('.wq-key-small')]
    .find((b) => b.dataset.letter === 'd');
  dKey.click();
  await sleep(3000);
  ok(clipsOf(sounded).some((u) => /letter-sound-duh/.test(u)),
    'decode interrupt: the tapped key\u2019s sound IS heard during the sequence');
  eq(doc.getElementById('celebrate-banner').hidden, false,
    'decode interrupt: the completion still lands — the party presents');
  eq(sounded.includes(SONG_CLOSE), false,
    'decode interrupt: the celebration song never starts over the tap');
  dom.window.close();
});

/* ---- Drive I: the Hear again mash (Matt, 2026-12-29,
 * from Aliya's play) ------------------------------------------
 * She hits Hear again over and over, and every press used to
 * restart the chant from the top. The accepted press now
 * locks the button for the replay's own lifetime: presses
 * landing inside it are ignored whole — no restart, no
 * queue, no overlap — and the chain's finish frees it,
 * played out or cut. The celebration posture keeps Drive
 * B's contract (the first press interrupts, then locks),
 * and Next mid-replay keeps Drive D's (the advance stops
 * the replay) — and frees the button on the new encounter. */
pending.push(async () => {
  const { dom, w, doc, sounded, sources } =
    bootFraming('https://mathachoo.com/test/word-quest.html', 'running');
  await until(() => clipsOf(sounded).length >= 4, 'the arrival chant plays');
  await until(() => doc.getElementById('trio-zone').hidden === false,
    'the choices reveal when the arrival chant ends');
  const replayBtn = doc.getElementById('chant-replay');
  eq(replayBtn.disabled, false, 'replay lock: Hear again starts unlocked');
  /* The chant's lead voice flips per plan: the arrival was
   * girl-led (CAT_CHANT), so the first replay is boy-led. */
  const BOY_CAT = ['audio/boy/word-cat.mp3',
    'audio/girl/letter-sound-kuh.mp3',
    'audio/boy/letter-sound-kuh.mp3', 'audio/girl/word-cat.mp3'];

  /* The mash: one accepted press, then more landing across
   * the replay's whole flight — a same-tick burst, then a
   * press every 200 ms while the clips sound (a toddler's
   * presses are spread over the chant, and a spread press
   * is the one that used to cut a sounding clip and restart
   * the chant). Plain clicks the disabled button swallows,
   * and dispatched clicks that reach the handler anyway.
   * Exactly one replay may sound. */
  const base = clipsOf(sounded).length;
  replayBtn.click();
  eq(replayBtn.disabled, true,
    'replay lock: the accepted press locks the button at once');
  replayBtn.click();
  replayBtn.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  for (let i = 0; i < 6; i++) {
    await sleep(200);
    if (i % 2) {
      replayBtn.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
    } else replayBtn.click();
    eq(replayBtn.disabled, true,
      'replay lock: still locked mid-replay — the mash is ignored whole');
  }
  await until(() => clipsOf(sounded).length >= base + 4,
    'the locked replay plays out');
  await sleep(700);
  deep(clipsOf(sounded).slice(base), BOY_CAT,
    'replay lock: exactly one replay sounded — no restart, no queue, no overlap');
  await until(() => replayBtn.disabled === false,
    'the finish frees the button');
  ok(true, 'replay lock: the button frees when the replay ends');

  /* A press after the finish replays normally — girl-led
   * again, the lead having flipped twice more. */
  const base2 = clipsOf(sounded).length;
  replayBtn.click();
  eq(replayBtn.disabled, true, 'replay lock: the next press locks again');
  await until(() => clipsOf(sounded).length >= base2 + 4,
    'the second replay plays out');
  deep(clipsOf(sounded).slice(base2), CAT_CHANT,
    'replay lock: the post-finish press replays the whole chant');
  await until(() => replayBtn.disabled === false,
    'the second finish frees the button');
  ok(true, 'replay lock: the second finish frees the button');

  /* From the celebration: the first press still interrupts
   * (Drive B), then locks; Next mid-replay cuts the replay
   * (Drive D) and the lock dies with it. */
  const cKey = [...doc.querySelectorAll('.wq-key-live')]
    .find((b) => b.dataset.letter === 'c');
  cKey.click();
  doc.getElementById('wq-submit').click();
  await until(() => !doc.getElementById('celebrate-banner').hidden &&
      sounded.includes(SONG_CLOSE),
    'the completion presents and the celebration song sounds', 15000);
  const base3 = clipsOf(sounded).length;
  replayBtn.click();
  eq(replayBtn.disabled, true,
    'replay lock: the interrupting press locks for its own replay');
  eq(songSrc(sources, SONG_CLOSE).stopped, true,
    'replay lock: the celebration song still stops for that first press');
  for (let i = 0; i < 5; i++) replayBtn.click();
  await until(() => clipsOf(sounded).length >= base3 + 1,
    'the celebration replay begins');
  const replaySrc = sources[sources.length - 1];
  const atAdvance = sounded.length;
  doc.getElementById('new-mystery').click();
  eq(replaySrc.stopped, true,
    'replay lock: Next stops the sounding replay (Drive D\u2019s contract)');
  await until(() => newChantHeard(clipsOf(sounded.slice(atAdvance))),
    'the next encounter\u2019s chant plays', 15000);
  await until(() => doc.getElementById('trio-zone').hidden === false,
    'the next encounter\u2019s choices reveal');
  eq(replayBtn.disabled, false,
    'replay lock: no lock survives its cut replay — the new encounter\u2019s Hear again is free');
  dom.window.close();
});

/* ---- the wiring, pinned statically --------------------------
 * The contracts above are only as strong as their call sites:
 * the unlock duty, the full-sweep fade, the interrupt call,
 * and the held branch itself. */
{
  const voices = read('reading-voices.js');
  const binding = read('word-quest-celebration.js');
  ok(voices.includes('HELD, not settled') &&
     voices.includes('heldChain = my'),
    'wiring: the chant channel holds a decoded chant on a non-running context');
  ok(binding.includes('transport.unlockAudio()'),
    'wiring: the per-tap unlock runs the transport\u2019s shared unlockAudio');
  ok(binding.includes('transport.fadeJingles()') &&
     binding.includes('function fadeMusic()'),
    'wiring: the narration-begins fade is the transport\u2019s full song sweep');
  /* Re-pinned to the restructured binding (the
   * createBindingController extraction): the guard call
   * stands verbatim inside createController, which takes
   * the interrupt reading as its isInterrupted dep, and
   * createBindingController wires that dep to the shared
   * state box's latch. The old local name this pin used
   * to assert (songInterrupted) was the extraction's
   * casualty — the guard and its wiring never moved. */
  ok(binding.includes('if (isInterrupted()) return null;') &&
     binding.includes('function createController(deps, transport, ensureAudioCtx, isInterrupted, replay)') &&
     binding.includes('function () { return state.interrupted; }'),
    'wiring: an interrupted presentation\u2019s celebration song cannot (re)start — the guard reads the state latch through the isInterrupted dep');
  const chant = read('reading-chant.js');
  const replayAt = chant.indexOf('function createReplay');
  ok(replayAt !== -1 &&
     chant.slice(replayAt, replayAt + 1600).includes('party.cancelAudio()'),
    'wiring: Hear again stops the celebration\u2019s audio before replaying');
  const rescueAt = chant.indexOf("addEventListener('pointerdown'");
  ok(rescueAt !== -1 &&
     chant.slice(rescueAt, rescueAt + 1800).includes('framedChant(tok, true)') &&
     !chant.slice(rescueAt, rescueAt + 1800).includes('playOpening'),
    'wiring: the first-tap rescue replays the held chant only — no song is re-attempted (its home is the pattern visit)');
  ok(rescueAt !== -1 &&
     chant.slice(rescueAt, rescueAt + 1800).includes('tok !== token()') &&
     !chant.slice(rescueAt, rescueAt + 1800).includes('openingAttempt'),
    'wiring: the rescue gates on the pending chant\u2019s own token, never on an arrival song attempt');
  const controller = read('quest-celebration.js');
  const cancelAt = controller.indexOf('function cancel()');
  ok(cancelAt !== -1 &&
     controller.slice(cancelAt, cancelAt + 600).includes('songRetired = true;'),
    'wiring: the shared controller\u2019s public cancel retires the celebration song');
  const fireAt = controller.indexOf('function fireSongAttempt');
  ok(fireAt !== -1 &&
     controller.slice(fireAt, fireAt + 200).includes('if (songRetired) return;'),
    'wiring: no song attempt or retry fires for a retired presentation');
  ok(voices.includes('onend(interrupted === true)') &&
     voices.includes('chain.finish(true)'),
    'wiring: a cut clip chain ends interrupted — its completion callback hears the cut');
  ok(voices.includes('CLIP_LOAD_TIMEOUT_MS') &&
     voices.includes('my.reacquired = true'),
    'wiring: clip loads are bounded (a locked decode cannot wedge a clip) and a held chant re-acquires on the live context');
  const transportSrc = read('quest-audio.js');
  ok(transportSrc.includes('SONG_LOAD_TIMEOUT_MS'),
    'wiring: song loads are bounded too — a wedged decode resolves as a retryable failure, never a silent life sentence');
  /* The same restructure, the latch's write side: the
   * interrupted staging sets the shared state box's
   * latch (state.interrupted) where the old local
   * (songInterrupted) stood — the behaviour (the song
   * suppressed for that presentation) is unchanged. */
  ok(binding.includes('opts.quietSong') &&
     binding.includes('if (opts && opts.quietSong) { state.interrupted = true; return; }'),
    'wiring: an interrupted presentation is staged with its song suppressed — the staging sets the state latch');
  ok(chant.includes('speakRivalResponse(deps.bumpToken(), rivalId') &&
     chant.includes('runChant.activeTok === tok'),
    'wiring: the rival answer takes its own token; a chant\u2019s finish settles its own encounter');
  const hearAt = chant.indexOf('function onHearAgain');
  const hearBody = chant.slice(hearAt, hearAt + 1500);
  ok(hearAt !== -1 &&
     hearBody.indexOf('replayToken !== null') !== -1 &&
     hearBody.indexOf('replayToken !== null') <
       hearBody.indexOf('party.cancelAudio()'),
    'wiring: a locked Hear again press is ignored before it can interrupt or restart anything');
  ok(hearBody.includes('replayToken = env.bumpToken();') &&
     hearBody.indexOf('replayToken = env.bumpToken();') <
       hearBody.indexOf('env.runChant(replayToken'),
    'wiring: the replay lock engages with the accepted press, ahead of the chain\u2019s start');
  ok(chant.includes('replay.releaseFor(tok);') &&
     chant.includes('if (replayToken === tok) releaseReplay();') &&
     chant.includes('locked: function () { return replayToken !== null; }') &&
     chant.includes('locked: deps.locked') &&
     !chant.includes("el('chant-replay').disabled"),
    'wiring: the replay chain\u2019s own finish releases the lock, and the seat\u2019s disabled state is the arrival controls\u2019 render of the one lock slot through their locked dep \u2014 no direct write of it remains in the chant module');
  ok(chant.includes('function createArrival') &&
     chant.includes('gate.arm({ attempt: null, run: gateRun })') &&
     chant.includes('top: null, lower: btn') &&
     chant.includes('SolveFraming.arrivalControls'),
    'wiring: the arrival is the chant module\u2019s own factory, arming the shared gate with NO song attempt (the gate survives only as the Ask sequencer), its one seat the lower Hear again rendered by the ONE shared arrival-controls pattern \u2014 Start is retired, no top seat stands');
  ok(chant.includes('if (env.arrivalPress && env.arrivalPress()) return;') &&
     chant.indexOf('if (env.arrivalPress && env.arrivalPress()) return;') <
       chant.indexOf("env.mode() !== 'encoding'"),
    'wiring: the arrival answers the button\u2019s press before the replay, in either mode');
  const page = read('word-quest.js');
  const arrivalBinding = read('word-arrival.js');
  ok(page.includes('window.WordArrival.create') &&
     page.includes('if (arrival) arrival.start();'),
    'wiring: the page boots into the arrival binding and starts it at boot');
  ok(arrivalBinding.includes('ReadingChant.createArrival') &&
     arrivalBinding.includes('cover(true);') &&
     arrivalBinding.includes('cover(false);'),
    'wiring: the binding builds the chant module\u2019s arrival and works the cover at start and at the deal');
  const stageWiring = read('word-stage.js');
  ok(!page.includes("$('chant-replay').hidden") &&
     page.includes("var ids = ['encounter', 'naked'];") &&
     page.includes('arrival.setSuspended(aside)') &&
     stageWiring.includes('arrival2.setSuspended(true)') &&
     page.includes('arrival.setSuspended(false); arrival.renderSeats()') &&
     page.includes('locked: function () { return chant.replayLocked(); }') &&
     page.includes('seatRender: function () { if (arrival) arrival.renderSeats(); }') &&
     arrivalBinding.includes('locked: deps.locked') &&
     arrivalBinding.includes('setSuspended: function (on) { arrival.setSuspended(on); }'),
    'wiring: no seat writer remains in the page \u2014 the set-aside and the Next pattern visit suspend the seat through the arrival controls, the show of an encounter lifts the suspension, and the replay lock reaches the seat as the controls\u2019 locked dep through the binding');
  ok(page.includes('voices.speakLetter(chantToken, kind, key'),
    'wiring: key speech passes the standing token — the channel bumps it at the sound point, so a tap pre-empts outside a hold and yields inside one (2027-01-02)');
  /* The Next handler moved to the Stage wiring (2027-01-02,
   * at the size cap): the page binds it, the stage module
   * owns it — and it still runs the advance stop first on
   * every path. */
  const nextAt = stageWiring.indexOf("addEventListener('click'");
  ok(page.includes('window.WordStage.bindNext') && nextAt !== -1 &&
     stageWiring.slice(nextAt, nextAt + 1600).includes('deps.stopForAdvance()'),
    'wiring: Next runs the advance stop — speech and celebration together');
  const startAt = page.indexOf('function startEncounter');
  ok(startAt !== -1 &&
     page.slice(startAt, startAt + 200).includes('stopSpeech();'),
    'wiring: a new encounter\u2019s framing begins with the speech stop');
}

/* The drives run one at a time: each models wall-clock
 * races at production durations, and pages racing one
 * contended loop would measure the machine, not the contract. */
(async () => {
  for (const run of pending) await run();
})().then(() => {
  console.log(`word-quest-framing: ${checks} checks passed`);
}, (err) => { console.error(err); process.exit(1); });
