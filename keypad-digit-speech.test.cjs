/* Keypad digit speech — the Arithmetic keypad speaks the name
 * of each digit as it is tapped (Matt, 2026-12-31, from watching
 * Aliya play: the Count pad speaks its numbers on every tap, the
 * type-your-own-answer pad was silent). This is the
 * hearing-never-ends rule (Matt, 2026-12-30) closed on the one
 * pad that missed it: every digit tap speaks the tapped digit's
 * name, on every tap — repeats and taps at the entry's length
 * cap included — through the same canonical door and clips as
 * the entered-number speaker (num-<digit> in the exercise's
 * attempt voice, noSpeechFallback: a missing clip is silence,
 * never a device voice). ONLY the tapped digit speaks per tap;
 * the whole entry is never read back while typing (the speaker
 * button keeps that job). Delete stays silent and Enter keeps
 * its exact current behaviour (wrong: the feedback phrase only;
 * correct: the celebration) — both matching the Count pad's
 * treatment of its non-digit keys, per the approved spec.
 * Run:  NODE_PATH=/tmp/jsdom-deps/node_modules node keypad-digit-speech.test.cjs */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const { bootKeypadQuest, driveKeypadQuest, keypadQ, keypadDigits,
  keypadSpeaker, keypadKey, keypadDimmed, pumpSpeakerPlaying } =
  require('./quest-test-harness.cjs');
const tick = () => new Promise(setImmediate);
let activeVt = null;
const sleep = ms => activeVt.advance(ms);
const boot = (game, theme, a, b, opts) => { const t = bootKeypadQuest(__dirname, game, theme, a, b, opts); activeVt = t.vt; return t; };
const drive = async (t, maxMs, want) => { activeVt = t.vt; return driveKeypadQuest(t, maxMs, want); };
const q = keypadQ, digits = keypadDigits, speaker = keypadSpeaker,
  key = keypadKey, dimmed = keypadDimmed;
function calls(t, frag) { return t.playCalls.filter(c => c.frag === frag); }

/* Advance until at least n play calls for frag have landed,
 * ending harness clips along the way. */
async function pumpCalls(t, frag, n) {
  activeVt = t.vt;
  for (let elapsed = 0; elapsed < 20000; elapsed += 100) {
    await sleep(100);
    const u = t.pending.shift();
    if (u) u.onend();
    await tick();
    if (calls(t, frag).length >= n) return;
  }
  throw Error(`play call never landed: ${frag} x${n} (saw ${calls(t, frag).length})`);
}
async function settle(t, ms) {
  activeVt = t.vt;
  for (let elapsed = 0; elapsed < (ms || 300); elapsed += 100) {
    await sleep(100);
    const u = t.pending.shift();
    if (u) u.onend();
    await tick();
  }
}
const pumpUntilPlaying = async (t) => { activeVt = t.vt; return pumpSpeakerPlaying(t); };

(async () => {
  let checks = 0;
  const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

  /* ---------- source contract: one shared door, no copies ---------- */
  const keypadSrc = read('quest-keypad.js');
  ok(keypadSrc.includes('speakTappedDigit'),
     'digit speech lives in the shared quest-keypad.js');
  ok(!read('addition-quest.js').includes('speakTappedDigit') &&
     !read('cancellation-quest.js').includes('speakTappedDigit'),
     'neither controller grows a private copy of the digit speaker');
  ok(!keypadSrc.includes('speechSynthesis'),
     'no device speech in the keypad module');

  /* ---------- both games: tap-by-tap behaviour ---------- */
  for (const [game, a, b, wrong] of [['addition', 23, 18, '42'], ['cancellation', 38, 17, '22']]) {
    const t = boot(game, 'cars', a, b), d = t.d;
    await drive(t);
    const answer = String(game === 'addition' ? a + b : a - b);
    d.querySelector('#i-know').click();
    ok(d.querySelector('#keypad-sheet').hidden === false, `${game}: keypad opens`);

    /* Pin 1: a digit tap speaks that digit's name, once, in the
     * attempt voice, through the canonical door. */
    key(t, '7').click();
    await pumpCalls(t, 'num-7', 1);
    ok(calls(t, 'num-7').length === 1, `${game}: one tap makes exactly one num-7 play call`);
    const call = calls(t, 'num-7')[0];
    ok(call.p.kind === 'boy' || call.p.kind === 'girl',
       `${game}: digit voice is the attempt voice (boy/girl)`);
    ok(call.p.noSpeechFallback === true && call.p.detuneCents === 0 &&
       call.p.pan === (call.p.kind === 'boy' ? -0.4 : 0.4),
       `${game}: canonical fallback, detune 0, pan by voice — the speaker's door`);
    ok(typeof call.token === 'number', `${game}: digit playback rides the shared speech token`);
    ok(q(t).textContent === '7', `${game}: the tap still composes the entry`);
    ok(dimmed(t).every(x => !x) && d.querySelector('#keypad-feedback').textContent === '',
       `${game}: a digit tap consumes no attempt and gives no feedback`);

    /* Pin 2: a repeat tap speaks again, and only the tapped
     * digit ever speaks — never the whole entry. */
    key(t, '7').click();
    await pumpCalls(t, 'num-7', 2);
    ok(calls(t, 'num-7').length === 2, `${game}: a repeat tap speaks the digit again`);
    ok(q(t).textContent === '77', `${game}: the entry composes to 77`);
    ok(calls(t, 'num-77').length === 0,
       `${game}: typing never reads the whole entry back (no num-77)`);

    /* Pin 3: a tap at the length cap composes nothing and
     * still speaks the tapped digit (a tap that composes
     * nothing is listenable on the Count pad too). */
    key(t, '7').click();
    await pumpCalls(t, 'num-7', 3);
    ok(q(t).textContent === '777', `${game}: entry reaches the 3-digit cap`);
    key(t, '4').click();
    await pumpCalls(t, 'num-4', 1);
    ok(calls(t, 'num-4').length === 1, `${game}: a capped tap still speaks its digit`);
    ok(q(t).textContent === '777', `${game}: a capped tap changes no entry`);

    /* Pin 4: Delete is silent — it only edits. */
    const beforeBack = t.playCalls.length;
    key(t, 'back').click();
    await settle(t, 300);
    ok(t.playCalls.length === beforeBack, `${game}: Delete makes no play call at all`);
    ok(q(t).textContent === '77', `${game}: Delete still removes the last digit`);

    /* Pin 5: Enter keeps its exact current behaviour — a wrong
     * guess speaks the feedback phrase only, never the entered
     * number's name. */
    while (q(t).textContent !== '?') key(t, 'back').click();
    for (const ch of wrong) key(t, ch).click();
    await settle(t, 200);
    const beforeOk = t.playCalls.length;
    key(t, 'ok').click();
    await drive(t);
    const okCalls = t.playCalls.slice(beforeOk);
    ok(okCalls.some(c => /^(try-again|look-again)/.test(c.frag)),
       `${game}: a wrong Enter still speaks the feedback phrase`);
    ok(!okCalls.some(c => c.frag === 'num-' + wrong),
       `${game}: a wrong Enter does NOT speak the entered number's name`);
    ok(dimmed(t).filter(Boolean).length === 1,
       `${game}: the wrong guess (not the digit taps) dimmed exactly one treasure`);
    ok(q(t).textContent === '?', `${game}: the wrong entry clears as before`);

    /* Pin 5b: a correct Enter speaks no number name either —
     * the celebration owns that beat, as today. */
    for (const ch of answer) key(t, ch).click();
    await settle(t, 200);
    const beforeOk2 = t.playCalls.length;
    key(t, 'ok').click();
    await settle(t, 500);
    const okCalls2 = t.playCalls.slice(beforeOk2);
    ok(!okCalls2.some(c => c.frag === 'num-' + answer),
       `${game}: a correct Enter does NOT speak the entered number's name`);
    t.close();
  }

  /* ---------- Pin 6: the two silences (Matt, 2027-01-01).
   * The boot's `muted` setup is the KID's in-play mute (the
   * stored aq-/cq-sound preference) — a SOFT silence: the
   * digit keys are sound-tap marked (Ruling A), so the
   * first tap un-mutes the ONE global state and every tap
   * speaks. The parent's HARD silence (soundAllowed off in
   * the parent config) is the opposite: no play-surface tap
   * lifts it, taps compose in silence. ---------- */
  for (const game of ['addition', 'cancellation']) {
    const t = boot(game, 'cars', 23, 18, { muted: true }), d = t.d;
    await drive(t);
    d.querySelector('#i-know').click();
    key(t, '4').click();
    await pumpCalls(t, 'num-4', 1);
    key(t, '7').click();
    await pumpCalls(t, 'num-7', 1);
    ok(calls(t, 'num-4').length === 1 && calls(t, 'num-7').length === 1,
       `${game}: soft-muted digit taps un-mute and speak (Ruling A)`);
    ok(t.w.localStorage.getItem(game === 'addition' ? 'aq-sound' : 'cq-sound') === 'on',
       `${game}: the soft un-mute is global — the stored preference is on again`);
    ok(q(t).textContent === '47' && dimmed(t).every(x => !x),
       `${game}: soft-muted taps still compose and consume nothing`);
    t.close();
  }
  for (const game of ['addition', 'cancellation']) {
    const t = boot(game, 'cars', 23, 18, { hardSilent: true }), d = t.d;
    await drive(t);
    d.querySelector('#i-know').click();
    const beforeHard = t.playCalls.length;
    key(t, '4').click();
    key(t, '7').click();
    await settle(t, 300);
    ok(t.playCalls.length === beforeHard,
       `${game}: parent-silenced digit taps make no play call`);
    ok(q(t).textContent === '47' && dimmed(t).every(x => !x),
       `${game}: parent-silenced taps still compose and consume nothing`);
    t.close();
  }

  /* ---------- Pin 7: the speaker button is unchanged, and a
   * digit tap supersedes its utterance at the shared door
   * (a speaking tap cuts what is sounding, as on the Count
   * pad) — releasing its one-at-a-time latch. ---------- */
  for (const [game, a, b] of [['addition', 23, 18], ['cancellation', 38, 17]]) {
    const t = boot(game, 'cars', a, b), d = t.d;
    await drive(t);
    d.querySelector('#i-know').click();
    key(t, '4').click();
    await pumpCalls(t, 'num-4', 1);
    key(t, '7').click();
    await pumpCalls(t, 'num-7', 1);
    ok(q(t).textContent === '47', `${game}: entry is 47 before the speaker tap`);
    const beforeSpeaker = t.playCalls.length;
    speaker(t).click();
    await pumpUntilPlaying(t);
    ok(t.playCalls.slice(beforeSpeaker).filter(c => c.frag === 'num-47').length === 1,
       `${game}: the speaker still speaks the whole entered number (num-47)`);
    ok(speaker(t).disabled === true,
       `${game}: the speaker latch is held while its utterance sounds`);
    key(t, '5').click();
    await pumpCalls(t, 'num-5', 1);
    ok(calls(t, 'num-5').length === 1, `${game}: the digit tap speaks its own digit`);
    await settle(t, 300);
    ok(speaker(t).disabled === false,
       `${game}: the superseded speaker utterance releases its latch (no stuck disable)`);
    ok(!digits(t).classList.contains('keypad-speaking'),
       `${game}: the reading highlight clears with the superseded utterance`);
    ok(q(t).textContent === '475', `${game}: the digit still composed onto the entry`);
    t.close();
  }

  /* ---------- Pin 8: digit-to-digit supersession (Matt's
   * explicit addition, 2026-12-31: each number tap cancels the
   * previous one, or fast tapping would say all the numbers at
   * once). A rapid 7-2-9 sequence leaves exactly ONE sounding
   * utterance at a time — the last tapped digit — with each
   * earlier source stopped at the door: no overlap, no queue.
   * Sounding is read from the harness itself: a started clip's
   * unit sits in pending until it ends; a cut clip's source
   * carries stopped === true. ---------- */
  async function pumpUnit(t, text) {
    activeVt = t.vt;
    for (let elapsed = 0; elapsed < 20000; elapsed += 100) {
      await sleep(100);
      await tick();
      const u = t.pending.find(x => x.text === text);
      if (u) return u;
    }
    throw Error('clip never started: ' + text);
  }
  for (const [game, a, b] of [['addition', 23, 18], ['cancellation', 38, 17]]) {
    const t = boot(game, 'cars', a, b), d = t.d;
    await drive(t);
    d.querySelector('#i-know').click();
    key(t, '7').click();
    const seven = await pumpUnit(t, 'seven');
    ok(seven.source.stopped !== true, `${game}: seven is sounding after its tap`);
    key(t, '2').click();
    const two = await pumpUnit(t, 'two');
    ok(seven.source.stopped === true,
       `${game}: tapping 2 cuts the still-sounding seven at the door`);
    ok(two.source.stopped !== true, `${game}: two is the one sounding now`);
    key(t, '9').click();
    const nine = await pumpUnit(t, 'nine');
    ok(two.source.stopped === true,
       `${game}: tapping 9 cuts the still-sounding two at the door`);
    const digitUnits = t.pending.filter(u => ['seven', 'two', 'nine'].includes(u.text));
    ok(digitUnits.filter(u => u.source.stopped !== true).length === 1 &&
       digitUnits.find(u => u.source.stopped !== true) === nine,
       `${game}: exactly one digit utterance sounds at a time — the last tapped, nine`);
    ok(calls(t, 'num-7').length === 1 && calls(t, 'num-2').length === 1 &&
       calls(t, 'num-9').length === 1,
       `${game}: each rapid tap made exactly one play call — nothing queued or replayed`);
    nine.onend();
    const pendingAfter = t.pending.length;
    await settle(t, 400);
    ok(!t.pending.slice(pendingAfter).some(u => ['seven', 'two'].includes(u.text)),
       `${game}: no earlier digit sounds late after the last one ends`);
    ok(q(t).textContent === '729', `${game}: the rapid sequence still composed 729`);
    t.close();
  }

  console.log(`Keypad digit speech passed: ${checks} checks (every digit tap speaks its own name in the attempt voice through the canonical door — repeats and capped taps included, whole entry never read back while typing, Delete silent, Enter unchanged, muted silence, speaker button intact and superseded cleanly by a digit tap, and rapid taps supersede digit-to-digit: exactly one sounding utterance, the last tapped).`);
})().catch(e => { console.error(e); process.exit(1); });
