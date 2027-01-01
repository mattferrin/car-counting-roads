'use strict';
/* The shared ARRIVAL-CONTROLS pattern (solve-framing.js,
 * Matt, 2026-12-30) — the build-time guard for the defect
 * his device play found that day: TWO Hear again buttons
 * on screen at once, the upper dead, the lower working,
 * in a no-song arrival. The pattern's promises, pinned:
 *
 *   1. ONE phase state renders every seat. The top seat
 *      is never stood by the arrival at all — Start is
 *      retired (Arrival Phases, 2026-12-31: the pattern
 *      visit is the arrival) — and no visible control
 *      anywhere reads Start. The lower seat renders Hear
 *      again from the question phase on. No state —
 *      driven here through every phase × muted × seat
 *      configuration — ever shows two visible Hear again
 *      controls at once.
 *   2. The phase model's exits need no Hear again tap:
 *      the framing gate fires at once armed with no
 *      attempt (the Ask sequencer's shape), and its
 *      framed settles — a dead attempt, the bound — fire
 *      without any press: input revelation is never
 *      gated on a replay press (the model has no such
 *      state).
 *   3. Muted rendering keys on the ONE derived state,
 *      effectiveMuted (solve-sound.js): user-muted OR the
 *      audio layer's sound-failed mark. While it holds,
 *      neither button renders in any seat and the passive
 *      sound-off note stands in the lower seat.
 *   4. The faces have ONE source: no file but
 *      solve-framing.js assigns a seat face ('Start' /
 *      'Hear again' / the retired 'Listen') as a label.
 *
 * Negative controls close the suite: doctored DOMs that
 * violate the seat invariant MUST make the guard throw —
 * a guard that cannot fail is not a guard.
 * Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

const framingSrc = fs.readFileSync(path.join(__dirname, 'solve-framing.js'), 'utf8');
const soundSrc = fs.readFileSync(path.join(__dirname, 'solve-sound.js'), 'utf8');

function boot() {
  const dom = new JSDOM('<!DOCTYPE html><body></body>', {
    url: 'https://mathachoo.com/test/', runScripts: 'dangerously' });
  dom.window.eval(framingSrc);
  dom.window.eval(soundSrc);
  return dom;
}
function seat(dom, id, seatKind) {
  const b = dom.window.document.createElement('button');
  b.id = id;
  b.setAttribute('data-seat', seatKind);
  b.innerHTML = '<span>Hear again</span>';
  dom.window.document.body.appendChild(b);
  return b;
}
function noteEl(dom, id) {
  const s = dom.window.document.createElement('span');
  s.id = id; s.textContent = 'Sound off'; s.hidden = true;
  dom.window.document.body.appendChild(s);
  return s;
}
const label = (b) => b.querySelector('span').textContent;

/* ============ 1. the two-seat pattern, every phase ============ */
{
  const dom = boot();
  const SF = dom.window.SolveFraming;
  const top = seat(dom, 'chant-replay', 'top');
  const lower = seat(dom, 'entry-replay', 'lower');
  const note = noteEl(dom, 'entry-muted-note');
  let muted = false, lockedNow = false, appliesNow = true;
  const c = SF.arrivalControls({ top, lower, note,
    muted: () => muted,
    locked: () => lockedNow,
    applies: () => appliesNow });

  c.setPhase('question');
  eq(top.hidden, true, 'question: the top seat is gone');
  eq(lower.hidden, false, 'question: the lower seat stands');
  eq(label(lower), 'Hear again', 'question: the lower seat reads Hear again');
  eq(lower.disabled, true, 'question: Hear again is inert while the question sounds');
  SF.assertSeatInvariant(dom.window.document.body); checks++;

  c.setPhase('open');
  eq(top.hidden, true, 'open: the top seat never returns');
  eq(lower.hidden, false, 'open: the lower seat stands');
  eq(lower.disabled, false, 'open: Hear again is live');
  lockedNow = true; c.render();
  eq(lower.disabled, true, 'open: the page locks hold the lower seat');
  lockedNow = false; appliesNow = false; c.render();
  eq(lower.hidden, true, 'open: a seat that does not apply to this exercise hides');
  appliesNow = true; c.render();
  eq(lower.hidden, false, 'open: and returns when it applies again');
  SF.assertSeatInvariant(dom.window.document.body); checks++;

  /* Muted, in every phase: neither button, the note stands. */
  for (const p of ['question', 'open', 'none']) {
    muted = true; c.setPhase(p);
    eq(top.hidden, true, 'muted/' + p + ': the top seat never stands');
    eq(lower.hidden, true, 'muted/' + p + ': no Hear again anywhere');
    eq(note.hidden, false, 'muted/' + p + ': the passive sound-off note stands');
    SF.assertSeatInvariant(dom.window.document.body); checks++;
  }
  muted = false; c.setPhase('open');
  eq(note.hidden, true, 'unmuted: the note retires');
  eq(lower.hidden, false, 'unmuted: the buttons restore');
}

/* ============ 1b. the single-seat variant (Word, Shapes) ============ */
{
  const dom = boot();
  const SF = dom.window.SolveFraming;
  const lower = seat(dom, 'chant-replay', 'lower');
  const note = noteEl(dom, 'wq-muted-note');
  let muted = false;
  const c = SF.arrivalControls({ top: null, lower, note,
    muted: () => muted });
  c.setPhase('none');
  eq(label(lower) === 'Start', false,
    'single-seat/none: no Start stands before the deal — Start is retired');
  c.setPhase('open');
  eq(label(lower), 'Hear again', 'single-seat/open: Hear again from the deal on');
  muted = true; c.render();
  eq(lower.hidden, true, 'single-seat/muted: the seat retires');
  eq(note.hidden, false, 'single-seat/muted: the note stands');
  SF.assertSeatInvariant(dom.window.document.body); checks++;
}

/* ============ 1c. suspension + the lock dep (Word's shape) ============
 * The single-seat page with its replay lock passed as the
 * controls' locked dep, and its pattern set-aside carried
 * by suspension (the Word fold-in, 2026-12-30 — before it,
 * the page saved and restored the seat's hidden flag
 * verbatim, and its replay lock wrote the seat's disabled
 * state itself). The pins: while suspended, no render —
 * phase change, lock change, mute change — stands the seat
 * back up; and lifting the suspension re-derives the seat
 * from the CURRENT state, so a lock that engaged during
 * the visit, or a mute that landed during it, is what the
 * restored seat wears — never the state captured when the
 * encounter stepped aside. */
{
  const dom = boot();
  const SF = dom.window.SolveFraming;
  const lower = seat(dom, 'chant-replay', 'lower');
  const note = noteEl(dom, 'wq-muted-note');
  let muted = false, lockedNow = false;
  const c = SF.arrivalControls({ top: null, lower, note,
    muted: () => muted, locked: () => lockedNow });

  c.setPhase('open');
  eq(lower.hidden, false, 'suspension: the seat stands in the open phase');
  eq(lower.disabled, false, 'suspension: unlocked, the seat is live');

  c.setSuspended(true);
  eq(lower.hidden, true, 'suspension: the set-aside seat stands down');
  lockedNow = true; c.render();
  eq(lower.hidden, true,
    'suspension: a lock engaging mid-visit does not resurrect the seat');
  c.setSuspended(false);
  eq(lower.hidden, false, 'suspension: lifting it restores the seat');
  eq(lower.disabled, true,
    'suspension: the restored seat wears the CURRENT lock, not a captured one');

  lockedNow = false; c.setSuspended(true);
  muted = true; c.render();
  eq(lower.hidden, true, 'suspension: muted mid-visit, the seat stays down');
  eq(note.hidden, false, 'suspension: the sound-off note stands');
  c.setSuspended(false);
  eq(lower.hidden, true,
    'suspension: the restored seat follows the mute, not the captured flag');
  eq(note.hidden, false, 'suspension: the note still stands after the restore');
  muted = false; c.render();
  eq(lower.hidden, false, 'suspension: unmuted, the seat returns');
  eq(lower.disabled, false, 'suspension: and it is live again');
  SF.assertSeatInvariant(dom.window.document.body); checks++;
}

/* ============ 2. the gate's exits need no Hear again tap ============ */
async function gateExits() {
  const dom = boot();
  const SF = dom.window.SolveFraming;
  /* Armed with NO attempt (the Ask sequencer's shape —
   * the arrivals' only arm since the song moved to the
   * pattern visit): the gate fires at once, synchronously. */
  {
    const g = SF.gate();
    let fired = false;
    g.arm({ attempt: null, run: () => { fired = true; } });
    eq(fired, true, 'gate: armed with no attempt, it fires at once');
  }
  /* A song attempt that DIES (settled, never started):
   * the gate fires — the question, and with it the input,
   * is never gated on a replay press. */
  await new Promise((resolve) => {
    const g = SF.gate();
    g.arm({ attempt: { promise: Promise.reject(new Error('no song')),
      started: false }, settle: 'finished',
      isPlaying: () => false, boundMs: 60000,
      run: () => { checks++; resolve(); } });
  });
  /* A song attempt that never starts and never settles:
   * the bounded wait fires instead. */
  await new Promise((resolve) => {
    const g = SF.gate();
    g.arm({ attempt: { promise: new Promise(() => {}), started: false },
      settle: 'finished', isPlaying: () => false, boundMs: 25,
      run: () => { checks++; resolve(); } });
  });
  /* An early settle: release fires at once. */
  await new Promise((resolve) => {
    const g = SF.gate();
    g.arm({ attempt: { promise: new Promise(() => {}), started: true,
      startedAt: Date.now(), durationMs: 60000 },
      settle: 'finished', isPlaying: () => true, boundMs: 60000,
      run: () => { checks++; resolve(); } });
    g.release();
  });
}

/* ============ 3. effectiveMuted is ONE derived state ============ */
function mutedDerivation() {
  const dom = boot();
  const doc = dom.window.document;
  const btn = doc.createElement('button');
  btn.innerHTML = '<svg><use href="#lt-controls-sound-on"></use></svg>';
  doc.body.appendChild(btn);
  let renders = 0;
  const toggle = dom.window.SolveSound.create({
    button: () => btn,
    voices: () => null,
    party: () => ({ cancelAudio: () => {} }) });
  toggle.subscribe(() => { renders++; });
  eq(toggle.effectiveMuted(), false, 'derived: sound on, nothing failed — not muted');
  toggle.setSoundFailed(true);
  eq(toggle.effectiveMuted(), true, 'derived: the failed mark alone mutes the rendering');
  eq(btn.getAttribute('aria-label'), 'Sound off',
    'derived: the corner icon shows muted when the exercise sound failed');
  eq(btn.getAttribute('aria-pressed'), 'true',
    'derived: the user setting itself is untouched by the failed mark');
  ok(renders >= 1, 'derived: consumers are notified when the failed mark lands');
  toggle.setSoundFailed(false);
  eq(toggle.effectiveMuted(), false, 'derived: recovery restores normal rendering');
  btn.click();
  eq(toggle.effectiveMuted(), true, 'derived: the user mute alone mutes the rendering');
  toggle.setSoundFailed(true); toggle.setSoundFailed(false);
  eq(toggle.effectiveMuted(), true, 'derived: recovery from failure never unmutes the user');
}

/* ============ 4. the faces have one source ============ */
{
  const faceAssign = [
    /textContent\s*=\s*'(Start|Hear again|Listen)'/,
    /setAttribute\('aria-label',\s*'(Start|Hear again|Listen)'\)/];
  const offenders = [];
  for (const f of fs.readdirSync(__dirname)) {
    if (!f.endsWith('.js') || f.endsWith('.test.cjs')) continue;
    if (f === 'solve-framing.js') continue;
    const src = fs.readFileSync(path.join(__dirname, f), 'utf8');
    src.split('\n').forEach((line, i) => {
      if (faceAssign.some((re) => re.test(line))) {
        offenders.push(f + ':' + (i + 1) + ' ' + line.trim());
      }
    });
  }
  eq(offenders.length, 0,
    'one face source: no file but solve-framing.js assigns a seat face — ' +
    offenders.join(' | '));
}

/* ============ negative controls: the guard must be able to fail ============ */
{
  const dom = boot();
  const SF = dom.window.SolveFraming;
  const a = seat(dom, 'a', 'lower');
  const b = seat(dom, 'b', 'lower');
  a.hidden = false; b.hidden = false;
  assert.throws(() => SF.assertSeatInvariant(dom.window.document.body),
    /visible Hear again/, 'negative control: two visible Hear agains fail the guard');
  checks++;
  b.hidden = true;
  const top = seat(dom, 't', 'top');
  a.hidden = true;
  top.hidden = false;
  top.querySelector('span').textContent = 'Hear again';
  SF.assertSeatInvariant(dom.window.document.body);
  checks++;
  top.querySelector('span').textContent = 'Start';
  assert.throws(() => SF.assertSeatInvariant(dom.window.document.body),
    /Start/, 'negative control: a visible Start fails the guard — Start is retired');
  checks++;
}

(async () => {
  await gateExits();
  mutedDerivation();
  console.log('arrival-controls.test.cjs: ' + checks + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
