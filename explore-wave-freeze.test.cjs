'use strict';
/* Explore wave + freeze regressions (Matt device, 2026-12-22, /test/
 * 5c5f30b, 7 + 7): (1) Explore's speaking number got the highlight/box
 * but never the squiggly voice-wave underline Solve has, because
 * free-play-controller's emphasize() only added classes and never
 * built the wave; (2) a selector drag whose pointerup never reached
 * its wheel (iOS dropped the pointer / pointer capture failed) left
 * `gesture` set forever — every move arrow flat-disabled and, via
 * the stray-press guard recording a later press on the Back link,
 * even Back's click was swallowed. No recovery short of reload.
 *
 * Boots the real free-play.html stack with canonical recorded audio
 * and a virtual clock at production durations, per TESTING.md. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const { seedParentConfig, installVirtualTime, installCanonicalAudio } =
  require('./quest-test-harness.cjs');
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise(setImmediate); };

const SCRIPTS = ['quest-range.js', 'profiles.js', 'theme-switch.js',
  'quest-geometry.js', 'cancellation-board.js', 'counting-plan.js',
  'counting-presentation.js', 'counting-numbers.js', 'quest-songs.js', 'quest-audio.js',
  'free-play-state.js', 'road-controls.js', 'road-motion.js',
  'road-transit.js', 'free-play-board.js', 'free-play-controller.js'];

function boot(opts = {}) {
  const dom = new JSDOM(fs.readFileSync(path.join(__dirname, 'free-play.html'), 'utf8'),
    { url: 'https://example.org/test/free-play.html', runScripts: 'outside-only' });
  const w = dom.window, d = w.document, pending = [];
  Object.defineProperty(d, 'readyState', { value: 'complete', configurable: true });
  let hidden = false;
  Object.defineProperty(d, 'hidden', { get: () => hidden, configurable: true });
  w.matchMedia = () => ({ matches: true, addEventListener() {}, addListener() {} });
  w.HTMLElement.prototype.animate = function () {
    return { finished: Promise.resolve(), cancel() {} };
  };
  const vt = installVirtualTime(w);
  installCanonicalAudio(w, pending);
  seedParentConfig(w, { path: '/test/', range: { lower: 0, upper: 20 } });
  if (opts.soundOff) w.localStorage.setItem('cp-sound', 'off');
  for (const name of SCRIPTS) w.eval(fs.readFileSync(path.join(__dirname, name), 'utf8'));
  return { w, d, pending, vt, close: () => dom.window.close(),
           setHidden: v => { hidden = v; } };
}

function pointer(t, type, target, { id = 1, y = 0 } = {}) {
  const e = new t.w.MouseEvent(type,
    { bubbles: true, cancelable: true, button: 0, clientY: y });
  Object.defineProperty(e, 'pointerId', { value: id });
  target.dispatchEvent(e);
  return e;
}
const legalActions = d =>
  [...d.querySelectorAll('[data-action]')].filter(b => !b.disabled && !b.hidden)
    .map(b => b.dataset.action);
const waves = d => [...d.querySelectorAll('.voice-wave')].map(n => ({
  host: n.parentElement.id,
  side: n.classList.contains('speak-left') ? 'left'
      : n.classList.contains('speak-right') ? 'right' : '?',
  bars: n.children.length
}));

/* Drive a move to completion on the virtual clock, ending each
 * recorded clip as it starts (exactly the real onended path). */
async function driveMove(t, onStep) {
  for (let i = 0; i < 400; i++) {
    await t.vt.advance(50); await flush();
    if (onStep) onStep();
    const u = t.pending.shift(); if (u) u.onend();
    await flush();
    if (!t.w.FreePlayView.snapshot().busy && i > 10) return;
  }
  throw new Error('move did not settle within bounded virtual time');
}

(async () => {
  /* (a) Voiced transfer move (10 + 5, down 2 -> 8 + 7): the wave
   * appears under each speaking number in turn, in that side's
   * colour, exactly while its clip plays — never both sides, never
   * in the gap between clips, never after the move. */
  {
    const t = boot(), d = t.d; await flush();
    eq(d.querySelector('.equation').getAttribute('aria-label'),
       '10 plus 5 equals 15', 'boot state is 10 + 5');
    d.querySelector('[data-action="down"]').click(); await flush();
    let sawLeft = false, sawRight = false, sawGap = false;
    await driveMove(t, () => {
      const wv = waves(d);
      ok(wv.length <= 1, 'at most one voice wave at a time');
      if (wv.length === 1) {
        eq(wv[0].bars, 7, 'wave is the seven-bar strip');
        if (wv[0].host === 'left-num') {
          eq(wv[0].side, 'left', 'left wave carries speak-left');
          sawLeft = true;
        }
        if (wv[0].host === 'right-num') {
          eq(wv[0].side, 'right', 'right wave carries speak-right');
          sawRight = true;
        }
      } else if (!t.pending.length) sawGap = true;
      if (t.pending.length)
        eq(wv.length, 1, 'a playing clip always has its wave');
    });
    ok(sawLeft, 'wave appeared under the left/top number while it spoke');
    ok(sawRight, 'wave appeared under the right/bottom number while it spoke');
    ok(sawGap, 'wave is gone in the gap between clips (clip-synced, not timed)');
    eq(waves(d).length, 0, 'no wave left after the move');
    eq(d.querySelector('.equation').getAttribute('aria-label'),
       '8 plus 7 equals 15', 'transfer move landed 8 + 7');
    t.close();
  }

  /* (a2) Muted move: no clip ever starts, so no wave ever appears. */
  {
    const t = boot({ soundOff: true }), d = t.d; await flush();
    d.querySelector('[data-action="down"]').click(); await flush();
    let waveSeen = false, clipSeen = false;
    await driveMove(t, () => {
      if (d.querySelector('.voice-wave')) waveSeen = true;
      if (t.pending.length) clipSeen = true;
    });
    ok(!waveSeen, 'muted move shows no voice wave');
    ok(!clipSeen, 'muted move starts no clips');
    eq(d.querySelector('.equation').getAttribute('aria-label'),
       '8 plus 7 equals 15', 'muted transfer still lands');
    t.close();
  }

  /* (a3) Interruption mid-speech (page hidden): the wave is removed
   * with the speech, the move unwinds, and controls come back. */
  {
    const t = boot(), d = t.d; await flush();
    d.querySelector('[data-action="down"]').click(); await flush();
    let midSpeech = false;
    for (let i = 0; i < 200 && !midSpeech; i++) {
      await t.vt.advance(50); await flush();
      midSpeech = t.pending.length > 0 && !!d.querySelector('.voice-wave');
    }
    ok(midSpeech, 'wave present mid-speech before interruption');
    t.setHidden(true);
    d.dispatchEvent(new t.w.Event('visibilitychange'));
    await flush();
    eq(d.querySelectorAll('.voice-wave').length, 0,
       'interruption removes the wave with the speech');
    await driveMove(t);
    eq(t.w.FreePlayView.snapshot().busy, false, 'interrupted move unwound');
    eq(legalActions(d).length, 6, 'controls re-enabled after interruption');
    eq(d.querySelectorAll('.voice-wave').length, 0, 'no wave after interruption');
    t.close();
  }

  /* (b1) Freeze regression: pointerdown on a wheel, then the
   * pointerup lands on the document (never on the wheel — capture
   * failed / pointer dropped). The gesture must end and every legal
   * control must come back. On the pre-fix controller this left all
   * six actions disabled forever. */
  {
    const t = boot(), d = t.d; await flush();
    const wheel = d.querySelector('.play-wheel[data-kind="enterLeft"]');
    pointer(t, 'pointerdown', wheel, { id: 7, y: 60 });
    eq([...d.querySelectorAll('[data-action]')].filter(b => b.disabled).length, 6,
       'all actions disabled while the gesture owns the page');
    pointer(t, 'pointerup', d.body, { id: 7, y: 60 });
    await flush();
    eq(legalActions(d).length, 6,
       'document-level pointerup outside the wheel re-enables legal controls');
    t.close();
  }

  /* (b2) During an active gesture, a press on the Back link must
   * still click through (top navigation is never a board press),
   * and a document-level pointercancel ends the gesture. */
  {
    const t = boot(), d = t.d; await flush();
    const wheel = d.querySelector('.play-wheel[data-kind="enterLeft"]');
    const back = d.querySelector('a.top-home');
    let backClicks = 0;
    back.addEventListener('click', () => backClicks++);
    pointer(t, 'pointerdown', wheel, { id: 8, y: 60 });
    pointer(t, 'pointerdown', back, { id: 9, y: 10 });
    pointer(t, 'pointerup', back, { id: 9, y: 10 });
    const click = new t.w.MouseEvent('click',
      { bubbles: true, cancelable: true, detail: 1 });
    back.dispatchEvent(click);
    eq(backClicks, 1, 'Back click is not swallowed during a board gesture');
    eq(click.defaultPrevented, false, 'Back click is not prevented');
    pointer(t, 'pointercancel', d.body, { id: 8 });
    await flush();
    eq(legalActions(d).length, 6,
       'document-level pointercancel re-enables legal controls');
    t.close();
  }

  /* (b3) Hiding the page mid-drag cancels the gesture: the dragged
   * quantity is restored and controls come back on return. */
  {
    const t = boot(), d = t.d; await flush();
    const wheel = d.querySelector('.play-wheel[data-kind="enterLeft"]');
    eq(wheel.getAttribute('aria-valuenow'), '2', 'wheel starts at default 2');
    pointer(t, 'pointerdown', wheel, { id: 10, y: 60 });
    pointer(t, 'pointermove', wheel, { id: 10, y: 20 });
    eq(wheel.getAttribute('aria-valuenow'), '3', 'drag moved the selection');
    t.setHidden(true);
    d.dispatchEvent(new t.w.Event('visibilitychange'));
    await flush();
    eq(legalActions(d).length, 6, 'visibilitychange frees the controls');
    eq(wheel.getAttribute('aria-valuenow'), '2',
       'cancelled drag restores the pre-drag quantity');
    t.setHidden(false);
    d.dispatchEvent(new t.w.Event('visibilitychange'));
    await flush();
    t.close();
  }

  console.log(`Explore wave/freeze passed: ${checks} checks (voice wave both sides, clip-synced, muted silent, interruption cleanup, document pointerup/cancel recovery, Back never swallowed, visibilitychange recovery).`);
})().catch(e => { console.error(e); process.exitCode = 1; });
