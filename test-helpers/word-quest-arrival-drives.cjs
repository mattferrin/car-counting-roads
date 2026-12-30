'use strict';
/* Word Solve arrival drives — the Start lifecycle's
 * cold/locked/hold drives (A: the ordinary picker entry
 * on a suspended context; H: the locked entry with decodes
 * gated on the unlock; K: the arrival state link's hold),
 * extracted from word-quest-framing.test.cjs at its size
 * cap, the way the harness was. The suite registers them
 * into its own pending queue with its own assert helpers
 * and harness readers passed as t. */

/* ---- Drive A: the ordinary picker entry, cold ---------------
 * No state link, no gesture: the page loads the way it loads
 * from the picker. Nothing can sound (the context cannot run
 * before a gesture — that is physics, shared with Solve), but
 * nothing may be SPENT either: the encounter is not even
 * dealt behind Start. The Start tap is the session's
 * beginning: it deals the encounter, and the chant that is
 * dealt onto the just-unlocked context plays whole. */
async function driveColdEntry(t) {
  const { eq, deep, ok, bootFraming, sleep, until, clipsOf,
    songSrc, CAT_CHANT, SONG_OPEN } = t;
  const { dom, w, doc, sounded, sources, kit } =
    bootFraming('https://mathachoo.com/test/word-quest.html', 'suspended');
  // While the song attempt lives, Start is the arrival's
  // face and nothing is dealt behind it.
  await sleep(500);
  deep(sounded, [], 'cold entry: nothing sounds before a gesture');
  const startBtn = doc.getElementById('chant-replay');
  eq(startBtn.hidden, false, 'cold entry: the one button is up');
  eq(startBtn.querySelector('span').textContent, 'Start',
    'cold entry: the button reads Start — there is no Hear again at arrival');
  eq(doc.getElementById('encounter').hidden, true,
    'cold entry: the first encounter is NOT dealt behind Start');
  eq(doc.getElementById('pic-zone').hidden, true,
    'cold entry: the picture waits for Start');
  // The song attempt dies inside its bounded window (the
  // context never ran): the gate's settle deals the
  // encounter — and its chant is HELD for the rescue tap,
  // not spent, exactly the discipline of header item 1.
  await until(() => doc.getElementById('encounter').hidden === false,
    'the encounter is dealt when the song attempt dies', 8000);
  // Past the dealt chant's watchdog (1.2s) and the dealt
  // encounter's own song-attempt window: the encounter's
  // attempt, made on the same locked context, dies in its
  // turn, so the rescue tap below re-attempts it clean —
  // a tap landing inside that window gates on the dying
  // attempt instead, and the chant (never the song) is
  // what it can promise. The chant must be holding.
  await sleep(3200);
  deep(sounded, [], 'cold entry: the dealt chant has NOT sounded — it holds');
  eq(doc.getElementById('trio-zone').hidden, true,
    'cold entry: the held chant has NOT settled — no silent reveal of the choices');
  eq(w.ReadingQuest.chantVoices, undefined,
    'cold entry: the chant has not reported a silent settle');
  eq(startBtn.querySelector('span').textContent, 'Hear again',
    'cold entry: once dealt, the button is Hear again — Start never returns');
  // The first tap anywhere: on the page body, not a button —
  // the held-chant rescue, never the speaker button.
  kit.unlocked = true;
  doc.body.dispatchEvent(new w.MouseEvent('pointerdown', { bubbles: true }));
  await until(() => clipsOf(sounded).length >= 4, 'the rescued chant plays');
  deep(clipsOf(sounded), CAT_CHANT,
    'cold entry: the first tap plays the chant — whole / kuh / kuh / whole');
  ok(sounded.includes(SONG_OPEN),
    'cold entry: the opening song sounded at the same tap (its re-attempt)');
  ok(sounded.indexOf(SONG_OPEN) < sounded.indexOf(CAT_CHANT[0]),
    'cold entry: the song leads, the chant follows — the session\u2019s order');
  eq(songSrc(sources, SONG_OPEN).stopped, true,
    'cold entry: the chant\u2019s begin faded the song — it yields, never duets');
  await until(() => doc.getElementById('trio-zone').hidden === false,
    'the choices reveal when the rescued chant ends');
  ok(true, 'cold entry: the choices reveal when the rescued chant ends');
  eq(w.ReadingQuest.chantVoices.mode, 'clips',
    'cold entry: the chant reports the canonical-clip mode, not silence');
  dom.window.close();
}

/* ---- Drive H: the locked entry, decodes gated on the
 * unlock (Matt, 2026-12-29 — the silent arrival recurs) -----
 * Header item 3's path, modelled exactly: decodes pending
 * until the unlock. Pre-fix the chant settled visual-only
 * inside the grace. Under the arrival nothing is dealt
 * behind Start at all; the Start tap deals the encounter
 * onto the live context and its chant plays whole. */
async function driveLockedEntry(t) {
  const { eq, deep, ok, bootFraming, sleep, until, clipsOf,
    songSrc, CAT_CHANT, SONG_OPEN } = t;
  const { dom, w, doc, sounded, sources, kit } =
    bootFraming('https://mathachoo.com/test/word-quest.html', 'suspended',
      { gateDecode: true });
  // Inside the arrival gate's no-start bound (6s) and past
  // every pre-fix settle window: nothing may have happened.
  await sleep(5500);
  deep(sounded, [], 'locked entry: nothing sounds before Start');
  eq(doc.getElementById('encounter').hidden, true,
    'locked entry: the encounter is not dealt behind Start');
  eq(doc.getElementById('trio-zone').hidden, true,
    'locked entry: no silent reveal of the choices');
  eq(w.ReadingQuest.chantVoices, undefined,
    'locked entry: no chant has been framed, let alone settled');
  kit.unlocked = true;
  doc.getElementById('chant-replay').click();
  await until(() => clipsOf(sounded).length >= 4,
    'the dealt chant plays', 20000);
  deep(clipsOf(sounded), CAT_CHANT,
    'locked entry: Start deals the encounter and its chant plays — whole / kuh / kuh / whole');
  ok(!sounded.slice(sounded.indexOf(CAT_CHANT[0])).includes(SONG_OPEN),
    'locked entry: the opening song never sounds over the chant — no duet');
  const openSrc = songSrc(sources, SONG_OPEN);
  if (openSrc) eq(openSrc.stopped, true,
    'locked entry: a song that started at the unlock was faded by the chant\u2019s begin');
  await until(() => doc.getElementById('trio-zone').hidden === false,
    'the choices reveal when the dealt chant ends');
  dom.window.close();
}

/* ---- Drive K: the arrival state link (the hold) ------------
 * The arrival scenario parks the session in its Start state
 * after the song leg settles — the state Matt's link lands
 * on — and Start still begins it. On a suspended context
 * the gate's no-start bound is the settle that parks. */
async function driveArrivalHold(t) {
  const { eq, deep, bootFraming, sleep, until, clipsOf,
    CAT_CHANT } = t;
  const { dom, doc, sounded, kit } = bootFraming(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=arrival',
    'suspended');
  await sleep(7000);
  deep(sounded, [], 'arrival hold: nothing sounds');
  const btn = doc.getElementById('chant-replay');
  eq(btn.hidden, false, 'arrival hold: the button is up');
  eq(btn.querySelector('span').textContent, 'Start',
    'arrival hold: Start stays up after the song leg settles');
  eq(doc.getElementById('encounter').hidden, true,
    'arrival hold: the encounter is still not dealt');
  kit.unlocked = true;
  btn.click();
  await until(() => clipsOf(sounded).length >= 4,
    'the held arrival begins at Start', 20000);
  deep(clipsOf(sounded), CAT_CHANT,
    'arrival hold: Start deals CAT and its chant plays whole');
  await until(() => doc.getElementById('trio-zone').hidden === false,
    'the choices reveal when the chant ends');
  dom.window.close();
}

function registerArrivalDrives(pending, t) {
  pending.push(() => driveColdEntry(t));
  pending.push(() => driveLockedEntry(t));
  pending.push(() => driveArrivalHold(t));
}

module.exports = { registerArrivalDrives };
