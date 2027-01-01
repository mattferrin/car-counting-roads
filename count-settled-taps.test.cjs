'use strict';
/* Count Solve — AFTER THE ANSWER (Matt, 2026-12-31, the
 * Shapes post-correct rule brought to Count): a completed
 * exercise's board does not go dead. On the settled board
 * every pad key speaks its digit's name and every decoding
 * chip counts its group aloud, on every tap — exactly the
 * hearing each surface's pre-answer taps already gave —
 * while the settled answer, the recorded completion and
 * the advance never move. Hearing never ends; only
 * submitting was ever once-only.
 *
 * The pad is driven as a factory over stub state and
 * decoding as a module over stub state (the suites' ONE
 * drives, in test-helpers/); speech is counted at each
 * surface's own door, so a settled tap's hearing is
 * pinned on the calls themselves.
 * The same behaviour at the page's real speech door —
 * settled taps during the correct sequence itself — is
 * pinned in count-quest-speech.test.cjs. This suite is
 * the settled board's own home because the entry-package
 * suite stands at its size cap. Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

/* ---- the pad, driven as a factory over stub state ----
 * The suites' ONE pad drive lives in
 * test-helpers/count-pad-drive.cjs (shared with
 * count-submit-exclusion.test.cjs). */
const { padDrive } = require('./test-helpers/count-pad-drive.cjs');

/* ---- the settled pad, direct ---- */
{
  const cur = { staged: false, value: 5, digits: ['5'], pos: 0, filled: '',
    rival: null, entry: '', preview: '5', clean: true, complete: true };
  const d = padDrive(cur);
  ok(!d.key('5').disabled && !d.key('3').disabled && !d.key('7').disabled,
    'settled pad: no key is disabled on a settled board');
  eq(d.act('ok'), null, 'settled pad: no check stands once the exercise is complete');
  d.key('3').click();
  d.key('5').click();
  d.key('7').click();
  d.key('5').click();
  deep(d.spoken, [3, 5, 7, 5],
    'settled pad: every key — small, target, choice — speaks its digit’s name on every tap');
  eq(cur.preview, '5', 'settled pad: a settled tap moves no preview — the committed answer stands');
  eq(d.act('ok'), null, 'settled pad: a settled tap arms no check');
  eq(d.completed(), 0, 'settled pad: the completion never runs again');
  d.dom.window.close();
}

/* ---- the settled pad under the result lock, and the
 * lock's surviving half: an unsettled board ---- */
{
  const base = { staged: false, value: 5, digits: ['5'], pos: 0, filled: '',
    rival: null, entry: '', preview: '5', clean: true, complete: false };
  const dLock = padDrive({ ...base, complete: true }, { digit: '5', ok: true });
  ok(!dLock.key('5').disabled,
    'settled pad: the result lock does not disable a settled board’s keys');
  dLock.key('5').click();
  deep(dLock.spoken, [5], 'settled pad: a tap under the result lock still speaks');
  eq(dLock.completed(), 0, 'settled pad: a tap under the lock completes nothing again');
  dLock.dom.window.close();
  const dPre = padDrive(base, { digit: '5', ok: true });
  ok(dPre.key('5').disabled && dPre.key('3').disabled,
    'result lock: on a board not yet settled the lock still disables the keys');
  eq(dPre.act('ok'), null, 'result lock: no check stands during the result beat');
  dPre.dom.window.close();
}

/* ---- the settled pad, staged: composition taps were
 * silent while they composed; on the settled board
 * they speak too — the answer is known now. ---- */
{
  const cur = { staged: true, value: 60, digits: ['6', '0'], pos: 0,
    filled: '', rival: null, entry: '60', preview: null, clean: true,
    complete: true };
  const d = padDrive(cur);
  ok(!d.key('6').disabled && !d.key('0').disabled,
    'settled staged: no key is disabled on a settled board');
  d.key('6').click();
  d.key('0').click();
  deep(d.spoken, [6, 0],
    'settled staged: every key speaks its digit’s name on a settled board');
  eq(cur.entry, '60', 'settled staged: a settled tap composes nothing — the committed entry stands');
  eq(d.completed(), 0, 'settled staged: the completion never runs again');
  d.dom.window.close();
}

/* ---- decoding, driven as a module over stub state ----
 * The suites' ONE decoding drive lives in
 * test-helpers/count-decode-drive.cjs (shared with
 * count-submit-exclusion.test.cjs): the stub door
 * speaks the bank's counted steps for the requested
 * value and records them; the trio is 5 the target,
 * 6 its rival, 3 the other. */
const { decodeDrive } = require('./test-helpers/count-decode-drive.cjs');

{
  const d = decodeDrive();
  const rival = d.chip(6), target = d.chip(5), other = d.chip(3);
  /* Reach the settled board the child's way: a wrong
   * submit (the rival is spent), then the target's. */
  rival.click();
  d.submit().click();
  target.click();
  d.submit().click();
  eq(d.parties(), 1, 'settled decode drive: the target completes the exercise');
  eq(d.cur().done, true, 'settled decode drive: the encounter is done');
  deep(d.counts, [6, 6, 5], 'settled decode drive: the road here counted as it always does');
  /* The committed preview (the target's, from its own
   * submit) is the standing state settled taps must not
   * move — a settled tap stands no NEW preview. */
  const committedPreview = d.cur().preview;
  ok(committedPreview && committedPreview.value === 5,
    'settled decode: the committed preview is the target’s, as its submit left it');
  rival.click();
  target.click();
  other.click();
  target.click();
  deep(d.counts, [6, 6, 5, 6, 5, 3, 5],
    'settled decode: every chip — spent, target, other — counts its group aloud on every settled tap');
  eq(d.litOn(5), 5, 'settled decode: the settled count lights the tapped chip’s objects in turn');
  eq(d.cur().preview, committedPreview,
    'settled decode: a settled tap moves no preview — the committed one stands');
  ok(!rival.classList.contains('cq-preview') && !other.classList.contains('cq-preview'),
    'settled decode: a settled tap puts the preview ring on no other chip');
  eq(d.submit().parentNode.id, 'cq-submit-home',
    'settled decode: the ✓ stays parked at home — a settled tap seats nothing');
  eq(d.parties(), 1, 'settled decode: the completion never runs again');
  d.dom.window.close();
}

console.log(`count-settled-taps: ${checks} checks passed`);
