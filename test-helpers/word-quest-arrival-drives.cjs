'use strict';
/* Word Solve arrival drives — the Arrival Phases drives
 * (A: the ordinary picker entry on a suspended context,
 * dealt at once in quiet; H: the locked entry with decodes
 * gated on the unlock; K: the arrival state link, which
 * parks the pattern visit; L: the hung-decode handoff;
 * M: the no-tap entry), extracted from
 * word-quest-framing.test.cjs at its size cap, the way the
 * harness was. The suite registers them into its own
 * pending queue with its own assert helpers and harness
 * readers passed as t.
 *
 * Arrival Phases (2026-12-31): Start is retired. A direct
 * entry (no plan, no state link) deals at once in quiet —
 * no song, no gate; the opening song lives only on the
 * pattern visit, which the arrival state link parks (K).
 * The first-tap rescue replays the held CHANT only. */

/* ---- Drive A: the ordinary picker entry, cold ---------------
 * No state link, no gesture: the page loads the way it loads
 * from the picker. The encounter is dealt at once — there is
 * no Start and no song on a direct entry — and the chant that
 * is dealt onto the locked context HOLDS for the rescue tap,
 * not spent. The tap replays the chant whole; no song sounds
 * (its home is the pattern visit, and this entry has none). */
async function driveColdEntry(t) {
  const { eq, deep, ok, bootFraming, sleep, until, clipsOf,
    CAT_CHANT, SONG_OPEN } = t;
  const { dom, w, doc, sounded, kit } =
    bootFraming('https://mathachoo.com/test/word-quest.html', 'suspended');
  await sleep(500);
  deep(sounded, [], 'cold entry: nothing sounds before a gesture');
  const startBtn = doc.getElementById('chant-replay');
  eq(doc.getElementById('encounter').hidden, false,
    'cold entry: the first encounter is dealt at once — no Start gate');
  eq(startBtn.querySelector('span').textContent, 'Hear again',
    'cold entry: the button is Hear again from the deal — Start never stands');
  eq(doc.getElementById('trio-zone').hidden, true,
    'cold entry: the choices wait while the dealt chant holds');
  // Inside the hold bound (~2.5s): the chant is still
  // holding, unspent — no silent settle yet.
  await sleep(700);
  deep(sounded, [], 'cold entry: the dealt chant has NOT sounded — it holds');
  eq(doc.getElementById('trio-zone').hidden, true,
    'cold entry: the held chant has NOT settled — no silent reveal of the choices');
  eq(w.ReadingQuest.chantVoices, undefined,
    'cold entry: the chant has not reported a silent settle');
  // The hold settles silent at its bound (the board stands
  // unaided, Drive M's rule) — and the chant stays OWED.
  await until(() => w.ReadingQuest.chantVoices &&
      w.ReadingQuest.chantVoices.mode === 'clips-silent',
    'the held chant settles silent at its bound', 10000);
  await until(() => doc.getElementById('trio-zone').hidden === false,
    'the choices reveal on the silent settle', 8000);
  // The first tap anywhere: on the page body, not a button —
  // the owed-chant rescue, never the speaker button. The
  // settled attempt already drew the shared lead, so the
  // rescued chant takes the other voice (Drive L's shape).
  kit.unlocked = true;
  doc.body.dispatchEvent(new w.MouseEvent('pointerdown', { bubbles: true }));
  await until(() => clipsOf(sounded).length >= 4, 'the rescued chant plays');
  deep(clipsOf(sounded), ['audio/boy/word-cat.mp3',
      'audio/girl/letter-sound-kuh.mp3', 'audio/boy/letter-sound-kuh.mp3',
      'audio/girl/word-cat.mp3'],
    'cold entry: the first tap plays the owed chant — whole / kuh / kuh / whole');
  ok(!sounded.includes(SONG_OPEN),
    'cold entry: no opening song sounds at a direct entry — the song lives on the pattern visit only');
  eq(w.ReadingQuest.chantVoices.mode, 'clips',
    'cold entry: the chant reports the canonical-clip mode, not silence');
  dom.window.close();
}

/* ---- Drive H: the locked entry, decodes gated on the
 * unlock (Matt, 2026-12-29 — the silent arrival recurs) -----
 * Decodes pending until the unlock. The encounter is dealt
 * at once in quiet (no Start, no song); the chant's loads
 * hang, so it settles visual-only, and the first tap — the
 * unlock itself — frees the decodes and the rescue replays
 * the chant whole. */
async function driveLockedEntry(t) {
  const { eq, deep, bootFraming, until, clipsOf } = t;
  const { dom, w, doc, sounded, kit } =
    bootFraming('https://mathachoo.com/test/word-quest.html', 'suspended',
      { gateDecode: true });
  await until(() => w.ReadingQuest.chantVoices &&
      w.ReadingQuest.chantVoices.mode === 'clips-silent',
    'the dealt chant settles visual-only under the gated decodes', 25000);
  eq(doc.getElementById('encounter').hidden, false,
    'locked entry: the encounter is dealt at once — no Start gate');
  deep(sounded, [], 'locked entry: nothing has sounded — the decodes never landed');
  await until(() => doc.getElementById('trio-zone').hidden === false,
    'the choices reveal on the silent settle', 8000);
  // The first tap anywhere is the unlock: the decodes free
  // and the rescue replays the chant. The silent attempt
  // already drew the shared lead, so the rescued chant
  // takes the other voice (Drive L's shape).
  kit.unlocked = true;
  doc.body.dispatchEvent(new w.MouseEvent('pointerdown', { bubbles: true }));
  await until(() => clipsOf(sounded).length >= 4,
    'the rescued chant plays after the unlock tap', 20000);
  deep(clipsOf(sounded), ['audio/boy/word-cat.mp3',
      'audio/girl/letter-sound-kuh.mp3', 'audio/boy/letter-sound-kuh.mp3',
      'audio/girl/word-cat.mp3'],
    'locked entry: the unlock tap replays the chant — whole / kuh / kuh / whole');
  eq(w.ReadingQuest.chantVoices.mode, 'clips',
    'locked entry: the chant now reports the canonical-clip mode');
  dom.window.close();
}

/* ---- Drive K: the arrival state link (the hold) ------------
 * The arrival scenario's hold moved house under Arrival
 * Phases: the link parks the pattern VISIT (Phase 1), and
 * that parking is pinned where the pattern machinery boots
 * (arrival-phases.test.cjs's reading-arrival drive and the
 * sound-state suites' plan-landing boots). This harness
 * boots the chant stack only — no pattern host — so here
 * the link pins its other half: with no visit able to
 * stand, the encounter is dealt at once (no Start, no
 * gate), the dealt chant holds and settles silent at its
 * bound, and the first tap still replays it whole. */
async function driveArrivalHold(t) {
  const { eq, deep, bootFraming, sleep, until, clipsOf } = t;
  const { dom, w, doc, sounded, kit } = bootFraming(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=arrival',
    'suspended');
  await sleep(500);
  deep(sounded, [], 'arrival hold: nothing sounds');
  eq(doc.getElementById('encounter').hidden, false,
    'arrival hold: with no visit able to stand, the encounter is dealt at once — no Start');
  eq(doc.getElementById('chant-replay').querySelector('span').textContent,
    'Hear again', 'arrival hold: the button is Hear again — Start never stands');
  await until(() => w.ReadingQuest.chantVoices &&
      w.ReadingQuest.chantVoices.mode === 'clips-silent',
    'the dealt chant settles silent at its bound', 10000);
  kit.unlocked = true;
  doc.body.dispatchEvent(new w.MouseEvent('pointerdown', { bubbles: true }));
  await until(() => clipsOf(sounded).length >= 4,
    'the owed chant plays at the first tap', 20000);
  deep(clipsOf(sounded), ['audio/boy/word-cat.mp3',
      'audio/girl/letter-sound-kuh.mp3', 'audio/boy/letter-sound-kuh.mp3',
      'audio/girl/word-cat.mp3'],
    'arrival hold: the first tap replays the owed chant — whole / kuh / kuh / whole');
  dom.window.close();
}

/* ---- Drive L: the running context whose decodes hang
 * until the first gesture (Matt, 2026-12-30 — the Count →
 * Word handoff) ---------------------------------------------
 * The transition case: the previous page sounded, this page's
 * context reports RUNNING, but every decode issued before the
 * first gesture on THIS page stays pending (the locked-
 * context iOS decode, worst case). The encounter is dealt at
 * once, and the chant's loads time out through the reacquire
 * — it settles visual-only. Pre-fix that settle fired the
 * chant's begin and its finish cleared the first-tap rescue's
 * pending mark: the exercise stood dealt, choices up, and NO
 * tap could ever replay the chant — silent from its start,
 * taps included. The settle now leaves the rescue armed
 * (reading-voices.js's skipBegin settle + reading-chant.js's
 * finish), and the first tap anywhere replays the framing
 * whole: the chant, on the live context. */
async function driveHungDecodeHandoff(t) {
  const { eq, deep, ok, bootFraming, until, clipsOf } = t;
  const { dom, w, doc, sounded, kit } =
    bootFraming('https://mathachoo.com/test/word-quest.html', 'running',
      { gateDecode: true });
  await until(() => w.ReadingQuest.chantVoices &&
      w.ReadingQuest.chantVoices.mode === 'clips-silent',
    'the arrival chant settles visual-only under the hung decodes', 25000);
  eq(doc.getElementById('encounter').hidden, false,
    'handoff: the encounter is dealt despite the dead audio');
  await until(() => doc.getElementById('trio-zone').hidden === false,
    'the choices reveal on the silent settle', 8000);
  ok(true, 'handoff: silent mode still reads — the choices reveal, nothing stalls');
  deep(clipsOf(sounded), [],
    'handoff: no chant has sounded — its loads never landed');
  // The first tap anywhere, on the page body: the rescue.
  kit.unlocked = true;
  doc.body.dispatchEvent(new w.MouseEvent('pointerdown', { bubbles: true }));
  await until(() => clipsOf(sounded).length >= 4,
    'the rescued chant plays after the first tap', 20000);
  /* Boy-led: the silent attempt already drew the shared
   * lead when it built its plan (the one alternation state),
   * so the rescued chant takes the other voice — the shape
   * is the chant's own, whole / kuh / kuh / whole. */
  deep(clipsOf(sounded), ['audio/boy/word-cat.mp3',
      'audio/girl/letter-sound-kuh.mp3', 'audio/boy/letter-sound-kuh.mp3',
      'audio/girl/word-cat.mp3'],
    'handoff: the first tap replays the chant — whole / kuh / kuh / whole');
  eq(w.ReadingQuest.chantVoices.mode, 'clips',
    'handoff: the chant now reports the canonical-clip mode');
  dom.window.close();
}

/* ---- Drive M: the cold entry with NO tap at all
 * (Matt, 2026-12-30 — the arrival defect on build
 * 3b4662b) --------------------------------------------------
 * Drive A's entry, but the child never taps: on his
 * device the word dealt and the keyboard never rendered
 * until Hear again was tapped. The strand was one layer
 * below the arrival: the dealt chant HELD on the locked
 * context with no bound, and the keyboard renders only
 * from a chant's finish — so no finish, no keyboard, and
 * the tap that finally unlocked the context was the
 * ignition (the #279 rule broken in effect). The hold
 * now settles silent at its bound (the hold bound armed
 * in reading-voices.js's holdUnlessClosed — the
 * reacquire-exhausted semantics: no begin claimed), so
 * the board renders unaided while the
 * chant stays OWED: nothing has sounded, the settle
 * reports clips-silent, and the first tap afterwards
 * still replays the chant whole through the rescue. */
async function driveNoTapEntry(t) {
  const { eq, deep, ok, bootFraming, until, clipsOf,
    CAT_CHANT } = t;
  const { dom, w, doc, sounded, kit } =
    bootFraming('https://mathachoo.com/test/word-quest.html', 'suspended');
  await until(() => doc.getElementById('encounter').hidden === false,
    'the encounter is dealt at once', 8000);
  // No tap, ever: past the chant's acquire grace and the
  // hold bound, the board must stand on its own.
  await until(() => doc.getElementById('trio-zone').hidden === false,
    'the choices reveal at the hold bound, with no tap at all', 20000);
  ok(true, 'no-tap entry: the keyboard renders unaided — no tap is the ignition');
  deep(sounded, [], 'no-tap entry: nothing has sounded — the chant was not spent');
  deep(clipsOf(sounded), [],
    'no-tap entry: no clip of the chant sounded behind the reveal');
  eq(w.ReadingQuest.chantVoices.mode, 'clips-silent',
    'no-tap entry: the held chant settled silent at its bound and reported so');
  eq(doc.getElementById('chant-replay').querySelector('span').textContent,
    'Hear again', 'no-tap entry: the button is Hear again — Start never returns');
  // The chant is still owed: the first tap anywhere
  // replays it whole through the rescue — with the
  // settled attempt's lead already drawn, the rescued
  // chant takes the other voice (Drive L's shape). No
  // song sounds: a direct entry has no visit.
  kit.unlocked = true;
  doc.body.dispatchEvent(new w.MouseEvent('pointerdown', { bubbles: true }));
  await until(() => clipsOf(sounded).length >= 4, 'the rescued chant plays');
  deep(clipsOf(sounded), ['audio/boy/word-cat.mp3',
      'audio/girl/letter-sound-kuh.mp3', 'audio/boy/letter-sound-kuh.mp3',
      'audio/girl/word-cat.mp3'],
    'no-tap entry: the first tap still replays the owed chant — whole / kuh / kuh / whole');
  eq(w.ReadingQuest.chantVoices.mode, 'clips',
    'no-tap entry: the chant now reports the canonical-clip mode');
  dom.window.close();
}

function registerArrivalDrives(pending, t) {
  pending.push(() => driveColdEntry(t));
  pending.push(() => driveLockedEntry(t));
  pending.push(() => driveArrivalHold(t));
  pending.push(() => driveHungDecodeHandoff(t));
  pending.push(() => driveNoTapEntry(t));
}

module.exports = { registerArrivalDrives };
