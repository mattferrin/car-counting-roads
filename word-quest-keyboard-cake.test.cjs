'use strict';
/* Word Solve — the CAKE-middle keyboard drives (split from
 * word-quest-keyboard.test.cjs, 2027-01-02, at the size
 * cap, through the shared keyboard harness): the uniform
 * tap/submit discipline on the encounter Matt himself
 * reported — a wrong neighbour speaks its sound, previews,
 * and names itself as it greys on submit; the correct A
 * speaks ay and leads its completion with its NAME; the
 * settled board keeps its voice (an in-word sound, ay in
 * CAKE, never the letter's default).
 * Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const { bootClips, until, start, keyByLetter } =
  require('./test-helpers/word-quest-keyboard-harness.cjs');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };
const pending = [];

const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
pending.push((async () => {
  // CAKE at its middle (Matt's own report: the far key said
  // nothing, another said something — the correct key was
  // the silent one). A wrong neighbour's tap speaks its
  // NAME and previews it; its SUBMIT speaks its name as it
  // greys. The correct A's tap speaks its name too (the
  // sound ay belongs to the submit, where it arrives in
  // the completion sequence the name leads).
  const { dom, played } = bootClips(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=cake-middle');
  const doc = start(dom);
  await until(() => !doc.getElementById('trio-zone').hidden &&
    played.length >= 5, 'the CAKE chant completes and the keys are up');
  deep(played.slice(-5), ['audio/girl/word-cake.mp3', 'audio/boy/letter-sound-ay.mp3',
      'audio/boy/letter-sound-ay.mp3', 'audio/boy/letter-sound-ay.mp3',
      'audio/girl/word-cake.mp3'],
    'uniform taps: the opening chant is unchanged — whole / ay x3 (boy) / whole');
  const wrong = [...doc.querySelectorAll('.wq-key-live')]
    .find((b) => b.dataset.letter !== 'a');
  const base = played.length;
  wrong.click();
  await until(() => played.length > base, 'the wrong tap sounds');
  /* One alternation state for the whole page (2026-12-29):
   * the chant's lead flip carries into the taps — the wrong
   * tap is boy-led because the girl led the chant. (Two
   * flip-flops once made this tap girl-led regardless.) */
  eq(played[base], 'audio/boy/letter-name-s.mp3',
    'uniform taps: a wrong tap speaks the letter\u2019s NAME');
  eq(wrong.disabled, false, 'uniform taps: the wrong tap locks nothing');
  eq(doc.querySelector('.wq-preview-letter').textContent, wrong.dataset.letter,
    'uniform taps: the wrong tap stands as the preview');
  const baseW = played.length;
  doc.getElementById('wq-submit').click();
  await until(() => played.length > baseW, 'the wrong submit sounds');
  eq(played[baseW], 'audio/girl/letter-name-' + wrong.dataset.letter + '.mp3',
    'uniform submits: a wrong submit speaks its letter\u2019s name');
  eq(wrong.disabled, false,
    'uniform submits: the wrong submit greys and locks — out of submitting, not out of hearing');
  ok(wrong.classList.contains('locked'), 'uniform submits: the locked class stands');
  /* Hearing is never revoked by a submit (Matt, 2026-12-30):
   * the locked key keeps its voice — its NAME, on every
   * tap — while never previewing or re-arming the ✓. */
  for (let tap = 0; tap < 2; tap++) {
    const baseL = played.length;
    wrong.click();
    await until(() => played.length > baseL, 'the locked tap sounds');
    ok(played[baseL].endsWith('letter-name-' + wrong.dataset.letter + '.mp3'),
      'locked taps: the locked key speaks its name, repeatably');
    eq(doc.querySelector('.wq-preview-letter'), null,
      'locked taps: no preview stands for a locked key');
    eq(doc.getElementById('wq-submit').hidden, true,
      'locked taps: the ✓ never re-arms for a locked key — the seat stays empty');
  }
  const base2 = played.length;
  keyByLetter(doc, 'a').click();
  await until(() => played.length > base2, 'the A tap sounds');
  eq(played[base2], 'audio/boy/letter-name-a.mp3',
    'uniform taps: the correct A tap speaks its NAME — ay is the submit\u2019s, not the tap\u2019s');
  const base3 = played.length;
  doc.getElementById('wq-submit').click();
  await until(() => played.length >= base3 + 8, 'the correct response plays');
  /* The name A is boy-only in the bank (the girl's take is
   * a flat vowel, not the name — the spelling gate cannot
   * hear it; Matt's CAKE report, 2027-01-01): whichever
   * voice leads the encounter, the name that sounds is the
   * boy's, the one vouched take. */
  deep(played.slice(base3), ['audio/boy/letter-name-a.mp3',
      'audio/boy/praise-good.mp3', 'audio/girl/praise-right.mp3',
      'audio/boy/word-cake.mp3',
      'audio/boy/letter-sound-ay.mp3', 'audio/boy/letter-sound-ay.mp3',
      'audio/boy/letter-sound-ay.mp3', 'audio/boy/word-cake.mp3'],
    'uniform submits: the correct A speaks its name first, then the praise and CAKE\u2019s sequence');
  eq(doc.getElementById('celebrate-banner').hidden, false,
    'uniform submits: the party still presents when the sequence ends');
  /* The settled board keeps its voice (Matt, 2026-12-30):
   * a tap on the finished board hears the letter's sound
   * and nothing more — no preview stands, and the Enter's
   * seat stands empty. */
  eq(doc.getElementById('wq-submit').hidden, true,
    'settled board: the Enter is absent at the completion');
  const baseDone = played.length;
  keyByLetter(doc, 'a').click();
  await until(() => played.length > baseDone, 'the settled tap sounds');
  /* Re-pinned on purpose (Matt's device, 2027-01-01): the
   * settled A key used to speak the standalone ah on a
   * page teaching ay — the finished board now speaks the
   * word's own sound for a letter of the word, the
   * decoding keyboard's standing rule. The 2026-12-30
   * ruling stands: the board keeps its voice. */
  ok(played[baseDone].endsWith('letter-sound-ay.mp3'),
    'settled board: the finished board\u2019s A key speaks its sound in this word (ay in CAKE)');
  eq(doc.querySelector('.wq-preview-letter'), null,
    'settled board: no preview stands on a finished board');
  ok(!played.some((p) => p.indexOf('device:') === 0),
    'uniform taps: no device speech sounds');
  dom.window.close();
})());

Promise.all(pending).then(() => {
  console.log(`word-quest-keyboard-cake: ${checks} checks passed`);
}, (err) => { console.error(err); process.exit(1); });
