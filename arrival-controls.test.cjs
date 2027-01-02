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
 *      effectiveMuted (solve-sound.js) — but WHICH silence
 *      it is decides the seats (the two silences, Matt,
 *      2027-01-01): the parent's HARD silence hides both
 *      buttons and stands the passive sound-off note; a
 *      SOFT kid mute keeps the seat standing as the PLAIN
 *      button — no muted face (Matt, 2027-01-01: Hear
 *      again is an action, not a state display; Sing
 *      keeps its muted face because it reports state,
 *      this seat does not) — and a FAILED verdict keeps
 *      the seat standing in its muted face
 *      (ss-seat-muted). Either way its tap is live — it
 *      runs the unmute/recovery door and then does its
 *      job (under a failure, once the state heals).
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
  let hard = false;
  const c = SF.arrivalControls({ top, lower, note,
    muted: () => muted,
    hardMuted: () => hard,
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

  /* SOFT muted, in every phase: the seat STANDS as the
   * PLAIN button — no muted face (Matt, 2027-01-01:
   * Hear again acts, it does not report state) — its
   * tap is the unmute door, and the passive note stays
   * down. */
  for (const p of ['question', 'open', 'none']) {
    muted = true; c.setPhase(p);
    eq(top.hidden, true, 'soft-muted/' + p + ': the top seat never stands');
    eq(lower.hidden, false, 'soft-muted/' + p + ': Hear again stands');
    eq(lower.classList.contains('ss-seat-muted'), false,
      'soft-muted/' + p + ': the seat stands PLAIN — no muted face');
    eq(lower.disabled, false, 'soft-muted/' + p + ': the plain seat is tappable');
    eq(note.hidden, true, 'soft-muted/' + p + ': the passive note stays down');
    SF.assertSeatInvariant(dom.window.document.body); checks++;
  }
  /* HARD muted (the parent's silence), in every phase:
   * neither button, the note stands. */
  for (const p of ['question', 'open', 'none']) {
    hard = true; c.setPhase(p);
    eq(top.hidden, true, 'hard-muted/' + p + ': the top seat never stands');
    eq(lower.hidden, true, 'hard-muted/' + p + ': no Hear again anywhere');
    eq(note.hidden, false, 'hard-muted/' + p + ': the passive sound-off note stands');
    SF.assertSeatInvariant(dom.window.document.body); checks++;
  }
  hard = false; muted = false; c.setPhase('open');
  eq(note.hidden, true, 'unmuted: the note retires');
  eq(lower.hidden, false, 'unmuted: the buttons restore');
  eq(lower.classList.contains('ss-seat-muted'), false,
    'unmuted: the muted face retires with the mute');
}

/* ============ 1b. the single-seat variant (Word, Shapes) ============ */
{
  const dom = boot();
  const SF = dom.window.SolveFraming;
  const lower = seat(dom, 'chant-replay', 'lower');
  const note = noteEl(dom, 'wq-muted-note');
  let muted = false, hard = false;
  const c = SF.arrivalControls({ top: null, lower, note,
    muted: () => muted, hardMuted: () => hard });
  c.setPhase('none');
  eq(label(lower) === 'Start', false,
    'single-seat/none: no Start stands before the deal — Start is retired');
  c.setPhase('open');
  eq(label(lower), 'Hear again', 'single-seat/open: Hear again from the deal on');
  muted = true; c.render();
  eq(lower.hidden, false, 'single-seat/soft-muted: the seat stands');
  eq(lower.classList.contains('ss-seat-muted'), false,
    'single-seat/soft-muted: the seat stands PLAIN — no muted face');
  eq(lower.disabled, false,
    'single-seat/soft-muted: the plain seat is tappable');
  eq(note.hidden, true, 'single-seat/soft-muted: the note stays down');
  hard = true; c.render();
  eq(lower.hidden, true, 'single-seat/hard-muted: the seat retires');
  eq(note.hidden, false, 'single-seat/hard-muted: the note stands');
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
  eq(note.hidden, true,
    'suspension: a soft mute stands no note while the seat is set aside');
  c.setSuspended(false);
  eq(lower.hidden, false,
    'suspension: the restored seat follows the mute — standing, as the plain button');
  eq(lower.classList.contains('ss-seat-muted'), false,
    'suspension: the restored seat follows the CURRENT mute — plain, no muted face');
  eq(note.hidden, true, 'suspension: the note stays down after the restore');
  muted = false; c.render();
  eq(lower.hidden, false, 'suspension: unmuted, the seat returns');
  eq(lower.disabled, false, 'suspension: and it is live again');
  SF.assertSeatInvariant(dom.window.document.body); checks++;
}

/* ============ 1d. the muted seat's tap (the two silences) ============ */
{
  const dom = boot();
  const SF = dom.window.SolveFraming;
  const lower = seat(dom, 'chant-replay', 'lower');
  const note = noteEl(dom, 'wq-muted-note');
  let muted = true, hard = false, failed = false, unmuteCalls = 0;
  const c = SF.arrivalControls({ top: null, lower, note,
    muted: () => muted, hardMuted: () => hard, failed: () => failed,
    seatUnmute: () => { unmuteCalls++; } });
  let pageClicks = 0;
  dom.window.document.body.addEventListener('click', () => { pageClicks++; });
  c.setPhase('open');
  eq(lower.hidden, false, 'tap: the soft-muted seat stands');

  /* Soft: the door runs AND the click passes on to the
   * page's own handler (the replay) in the same tap. */
  lower.click();
  eq(unmuteCalls, 1, 'tap/soft: the unmute door runs');
  eq(pageClicks, 1, 'tap/soft: the page handler still hears the tap');

  /* Failed: the door runs, the click is swallowed (the
   * replay must not fire into the failure), and once the
   * state heals the render fires the seat itself. The
   * failed verdict is the ONE state whose seat still
   * wears the muted face — it reports the system's
   * verdict, not a preference (Matt, 2027-01-01). */
  failed = true; pageClicks = 0;
  c.render();
  eq(lower.classList.contains('ss-seat-muted'), true,
    'tap/failed: the seat wears its muted face under a failed verdict');
  lower.click();
  eq(unmuteCalls, 2, 'tap/failed: the recovery door runs');
  eq(pageClicks, 0, 'tap/failed: the tap is swallowed while failed');
  muted = false; failed = false; c.render();
  eq(pageClicks, 1, 'tap/failed: the healed state replays through the seat');

  /* Hard: no tap reaches anything (the seat is hidden;
   * the capture guard swallows a synthetic one too). */
  hard = true; muted = true; c.render();
  eq(lower.hidden, true, 'tap/hard: the seat is hidden');
  pageClicks = 0;
  lower.click();
  eq(unmuteCalls, 2, 'tap/hard: no unmute path exists under the parent\'s silence');
  eq(pageClicks, 0, 'tap/hard: the tap reaches nothing');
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

  twoSilencesAtToggle(dom);
}

/* The two silences at the toggle itself: the parent's
 * hard silence (deps.allowed) closes the one gate over
 * the preference, hides the button, and no affordance
 * door lifts it; the soft door (unmuteOrRecover) lifts
 * a kid mute globally and runs a failed verdict's
 * retry. */
function twoSilencesAtToggle(dom) {
  const doc = dom.window.document;
  const btn2 = doc.createElement('button');
  btn2.innerHTML = '<svg><use href="#lt-controls-sound-on"></use></svg>';
  doc.body.appendChild(btn2);
  let retries = 0;
  const hard = dom.window.SolveSound.create({
    button: () => btn2,
    voices: () => null,
    party: () => ({ cancelAudio: () => {} }),
    allowed: () => false,
    retry: () => { retries++; } });
  hard.update();
  eq(hard.hardMuted(), true, 'hard: the parent\'s silence reads hard');
  eq(hard.on(), false, 'hard: the one gate is closed over the preference');
  eq(hard.effectiveMuted(), true, 'hard: the rendering is muted');
  eq(btn2.hidden, true, 'hard: the sound icon itself hides');
  hard.unmuteOrRecover();
  eq(retries, 0, 'hard: no door runs a recovery under the parent\'s silence');
  eq(hard.on(), false, 'hard: still closed after the door');

  const btn3 = doc.createElement('button');
  btn3.innerHTML = '<svg><use href="#lt-controls-sound-on"></use></svg>';
  doc.body.appendChild(btn3);
  const soft = dom.window.SolveSound.create({
    button: () => btn3,
    voices: () => null,
    party: () => ({ cancelAudio: () => {} }),
    retry: () => { retries++; } });
  btn3.click();
  eq(soft.on(), false, 'soft: the kid mute lands');
  soft.unmuteOrRecover();
  eq(soft.on(), true, 'soft: the door un-mutes globally');
  soft.setSoundFailed(true);
  const before = retries;
  soft.unmuteOrRecover();
  eq(retries, before + 1, 'failed: the door runs the recovery retry');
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
