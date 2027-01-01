const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { JSDOM } = require('jsdom');
const source = readFileSync('inverse-quest.js', 'utf8');

function setup(path) {
  const {window} = new JSDOM(readFileSync(path.includes('addition') ? 'addition-quest.html' : 'cancellation-quest.html', 'utf8'), {
    url: 'https://mathachoo.com' + path, runScripts: 'outside-only'
  });
  window.QuestGeometry = require('./quest-geometry.js');
  window.QuestRange = require('./quest-range.js');
  window.CountingPlan = require('./counting-plan.js');
  window.CountingPresentation = require('./counting-presentation.js');
  window.QuestProfiles = require('./profiles.js');
  /* quest-celebration.js loads before the pair, as on the pages: its Speak is the shared component. */
  window.eval(readFileSync('quest-celebration.js', 'utf8'));
  window.eval(readFileSync('arrow-render.js', 'utf8')); window.eval(source);
  return window;
}

async function verify(add, second, moves, ones = 3) {
  const op = add ? 'addition' : 'cancellation';
  const route = '/' + op + '-quest.html?inverse=' + (add ? 'add' : 'sub');
  const production = setup(route);
  assert.equal(production.InverseQuest.preview, false);
  production.close();
  const w = setup('/test' + route);
  const doc = w.document;
  assert.equal(w.InverseQuest.preview, true);
  const total = 10 + ones;
  const step = Math.min(0.9, 2.7 / Math.max(3, ones));
  const a = add ? 10 : total;
  const view = w.InverseQuest.mount({a, b:ones, operation:op, inverse:second ? 2 : 1},
    {leftSym:'car-blue', rightSym:'car-gold'}, () => true, doc.querySelector('#choice-row'));
  const lane = doc.querySelector(second ? '[data-stage="2"]' : '[data-stage="1"]');
  assert.equal(doc.querySelectorAll('.iv-mark').length, ones,
    'one cancellation mark per inverse pair');
  assert.ok([...doc.querySelectorAll('.iv-mark')].every(mark =>
    mark.textContent === '×'),
    'without the sprite, inverse marks fall back to the standard cross character');
  let left = a, right = ones;
  function check() {
    for (const [side, value] of [['left', left], ['right', right]]) {
      assert.equal(doc.querySelectorAll('[data-slot^="' + side + '"]:not(.iv-empty)').length, value);
      assert.equal(view.term(side).textContent, String(value));
    }
    assert.equal(lane.querySelectorAll('.iv-fixed').length, ones + 1 - right);
    for (const term of lane.querySelectorAll('.iv-fixed')) assert.equal(term.textContent, '?');
  }
  check();
  for (const amount of moves) {
    const plan = w.CountingPlan.plan({operation:add ? 'addition' : 'subtraction',
      left, right, destSide:'left', amount});
    for (const beat of plan.beats) {
      view.beat(beat);
      // Count from clip start through landing. For an arrival the
      // moving car must carry the new unit until its slot takes over.
      view.highlight('left');
      const spoken = beat.after.left;
      const lit = () => doc.querySelectorAll('.iv-car.speaking').length;
      assert.equal(lit(), spoken, 'spoken quantity at departure');
      assert.equal(doc.querySelectorAll('.iv-empty.speaking').length, 0);
      assert.equal(doc.querySelectorAll('.iv-car.speaking:not([data-slot])').length, add ? 1 : 0);
      const interrupted = moves.length === 3;
      const clear = () => doc.querySelectorAll('.speaking').forEach(n => n.classList.remove('speaking'));
      if (interrupted) clear();
      await Promise.resolve();
      await Promise.resolve();
      assert.equal(lit(), interrupted ? 0 : spoken, 'landing respects current speech');
      assert.equal(doc.querySelectorAll('[data-slot^="left"].speaking').length, lit());
      clear();
      view.highlight('right');
      assert.equal(lit(), beat.after.right);
      clear();
      left += add ? 1 : -1;
      right--;
      check();
    }
  }
  // The strip carries exactly one medallion (the inverse +/−
  // stamp) during play, in both stages.
  assert.equal(doc.querySelectorAll('.iv-medal').length, 1,
    'one strip medallion during play');
  view.complete();
  assert.equal(doc.querySelectorAll('.iv-compare .iv-row').length,
    second ? 2 * (ones + 1) : 0);
  if (second) {
    const rows = [...doc.querySelectorAll('.iv-compare .iv-row')];
    // At pair completion the medallion flies off to become the reward
    // (immediate under reduced motion): Sing stands beside Next.
    assert.equal(doc.querySelectorAll('.iv-medal').length, 0,
      'strip medallion flew off at completion');
    const replayEl = doc.querySelector('.iv-replay');
    assert.ok(replayEl && replayEl.nextElementSibling === doc.querySelector('#new-mystery'), 'Sing sits in the banner, directly before Next (the right-cluster seat)');
    doc.querySelector('.iv-replay').click();
    assert.ok(rows.every(line => line.isConnected));
    for (const line of rows) {
      const [x, sign, y, , z] = [...line.children].map(t => t.textContent);
      assert.equal(+x, +y + +z);
      assert.ok(['−', '='].includes(sign));
    }
    // Fixed places while counting, shift only at completion: every
    // numeric term carries its own value (--val) and a step grouped
    // by value, so in the completion shift identical values receive
    // identical offsets in both lanes and successive values differ
    // by exactly one step. During counting every term sits on its
    // fixed place: the row grid is one fixed five-place template
    // (same columns in every row and lane), and the value offset
    // (translateX(var(--off))) applies only under .iv-compare, as
    // plain resting declarations plus the shift keyframes' end
    // state — never an animation fill (inverse-colour-resting).
    const css = readFileSync('inverse-quest.css', 'utf8');
    assert.ok(css.includes('@keyframes iv-shift'), 'completion shift keyframes exist');
    assert.ok(!css.includes('@keyframes iv-group'), 'old completion excursion is gone');
    assert.ok(!css.includes('iv-indent'), 'whole-row indent stagger is gone');
    assert.ok(css.includes('grid-template-columns:13cqw 7cqw 9cqw 7cqw 13cqw'),
      'rows use one fixed five-place grid');
    assert.ok(css.includes('column-gap:2cqw'), 'places keep a fixed gap so pills clear operators');
    assert.equal((css.match(/translateX\(var\(--off\)\)/g) || []).length, 3,
      'value offset is used only by the completion resting declarations and the shift keyframes');
    assert.ok(!/\.iv-row[^{]*\{[^}]*transform/.test(css.replace(/\.iv-compare[^{]*\{[^}]*\}/g, '')),
      'no transform on rows or terms outside the completion shift');
    // Operator colour-coding: the arithmetic sign is painted by
    // the ONE shared derivation — class op-sign plus the data-operation
    // of the row's own operation, coloured by the single rule in
    // quest-shared.css from the inks defined there; '=' stays neutral.
    for (const line of rows) {
      const ops = [...line.children].filter(t => !/iv-(left|right|fixed)/.test(t.className));
      assert.equal(ops.length, 2);
      const [first, second] = ops.map(t => t.textContent);
      const arith = first === '=' ? ops[1] : ops[0];
      const eq = first === '=' ? ops[0] : ops[1];
      assert.equal(eq.className, 'iv-op-eq', "'=' stays neutral");
      assert.equal(eq.dataset.operation, undefined, "'=' carries no operation");
      assert.equal(arith.className, 'op-sign', 'operator painted by the shared derivation');
      assert.equal(arith.dataset.operation,
        arith.textContent === '+' ? 'addition' : 'subtraction',
        'operator ' + arith.textContent + ' stamped with its own operation');
    }
    const sharedCss = readFileSync('quest-shared.css', 'utf8');
    assert.ok(sharedCss.includes('--op-ink: #2F3E50') && !sharedCss.includes('--op-add-ink') && !sharedCss.includes('--op-sub-ink'),
      'the ONE operator ink is defined once, in the shared sheet — no per-operation ink variables remain');
    assert.ok(sharedCss.includes('.op-sign[data-operation="addition"] { color: var(--op-ink); font-weight: 900; }') &&
      sharedCss.includes('.op-sign[data-operation="subtraction"] { color: var(--op-ink); font-weight: 900; }'),
      'both sign colours come from the one shared ink, so add and sub can never diverge');
    assert.ok(!css.includes('.iv-op-add') && !css.includes('.iv-op-sub'),
      'the inverse sheet carries no operator colour rules of its own');
    // Completion-shift sign centring: every operator/equals sign
    // carries --off equal to the average of its two neighbours'
    // value offsets (gold anchors at the pair's ones part,
    // blue/fixed at 10, the pair's step size per step), so in the
    // shifted resting state each sign sits centred
    // between the shifted boxes around it; the shift animation
    // applies to signs only under .iv-compare.
    assert.ok(css.includes('.iv-compare .iv-row > :is(.op-sign,.iv-op-eq)'),
      'signs take the completion shift under .iv-compare only');
    // Lane-edge clipping (device-found): a live pill's painted ring
    // and speaking outline extend past its layout box; the lane
    // keeps a clear strip inside both edges and paints above the
    // opaque count lane, the row height floor never drops to the
    // pill height, and the short-viewport override keeps the floor.
    assert.ok(css.includes('--line:clamp(26px,3.2svh,31px)'), 'row height floor keeps live pills inside their row');
    assert.ok(css.includes('.iv-board {--line:26px}'), 'short-viewport override keeps the row floor');
    assert.ok(/\.iv-lane \{[^}]*padding-block:5px/.test(css), 'lane keeps a clear strip inside its edges');
    assert.ok(/\.iv-lane \{[^}]*z-index:70/.test(css), 'lane paints above the count lane background');
    // Strip fly-off + replay attention cue: the replay face
    // itself is the shared Sing component's
    // (.qc-sing in quest-celebration.css) since the Power
    // lesson's song pill unified onto it — its face pins (rim,
    // ledge, pulse, halo) live with the component's pins in
    // power-song.test.cjs. What stays here: this sheet
    // carries no copy of the face.
    assert.ok(!css.includes('.iv-replay'), 'the inverse sheet carries no replay face rules of its own any more');
    assert.ok(/\.iv-progress \{[^}]*padding:7px/.test(css),
      'progress strip padding gives the centred ring breathing room');
    assert.ok(css.includes('.iv-medal-fly'), 'fly-off clone is styled');
    assert.ok(source.includes("badge('inverse')") && !source.includes("'outward','inverse'"),
      'strip carries only the inverse medallion');
    const offOf = el => {
      const role = (el.className.match(/iv-(left|right|fixed)/) || [])[1];
      const v = +el.textContent;
      return role === 'right' ? (ones - v) * step : (v - 10) * step;
    };
    for (const line of rows) {
      const els = [...line.children];
      for (const i of [1, 3]) {
        const want = (offOf(els[i - 1]) + offOf(els[i + 1])) / 2;
        const got = parseFloat(els[i].style.getPropertyValue('--off'));
        assert.ok(Math.abs(got - want) < 1e-9,
          `sign ${els[i].textContent} centred: --off ${got}cqw = neighbours' average ${want}cqw`);
      }
    }
    const byRoleValue = new Map();
    for (const line of rows) {
      for (const term of line.children) {
        const role = (term.className.match(/iv-(left|right|fixed)/) || [])[1];
        if (!role) continue;
        const value = +term.textContent;
        assert.equal(term.style.getPropertyValue('--val'), String(value),
          role + ' term carries its value ' + value);
        const step = term.style.getPropertyValue('--step');
        if (role === 'fixed') assert.equal(step, String(total + 1 - value), 'fixed step groups by value');
        const key = role + ':' + value;
        if (byRoleValue.has(key)) assert.equal(step, byRoleValue.get(key),
          'same ' + key + ' shares one step across lanes');
        else byRoleValue.set(key, step);
      }
    }
  } else {
    const retained = [...doc.querySelectorAll('.iv-row, [data-slot]')];
    await view.restore(add); /* the direction of the stage that played, as advance captures it */
    assert.equal(doc.querySelectorAll('.iv-return').length, ones); assert.equal(doc.querySelectorAll('.iv-row').length, ones + 1);
    view.advance({a:left, b:ones, operation:add ? 'cancellation' : 'addition', inverse:2});
    await Promise.resolve(); await Promise.resolve(); /* advance's start is deferred until its restore lands */
    assert.ok(retained.every(node => node.isConnected));
    assert.equal(doc.querySelectorAll('.iv-row').length, ones + 2);
    // Stage 1 completion does not earn the strip medallion: the
    // single inverse medallion is still present and unearned.
    assert.equal(doc.querySelectorAll('.iv-medal').length, 1);
    assert.equal(doc.querySelectorAll('.iv-medal.earned').length, 0);
    assert.equal(doc.querySelector('.iv-live').textContent,
      add ? total + '−' + ones + '=?' : '?=' + ones + '+10');
    for (const term of lane.querySelectorAll('.iv-fixed')) assert.equal(term.textContent, String(left));
  }
  view.remove();
  assert.equal(doc.querySelector('.iv-board'), null);
  w.close();
}

async function danceTest(soundOff, reducedMotion) {
  const w = setup('/test/cancellation-quest.html?inverse=sub');
  const doc = w.document;
  if (soundOff) w.localStorage.setItem('aq-sound', 'off');
  const view = w.InverseQuest.mount({a:13, b:3, operation:'cancellation', inverse:2},
    {leftSym:'car-blue', rightSym:'car-gold'}, () => reducedMotion, doc.querySelector('#choice-row'));
  let left = 13, right = 3;
  const plan = w.CountingPlan.plan({operation:'subtraction',
    left, right, destSide:'left', amount:3});
  for (const beat of plan.beats) {
    view.beat(beat);
    view.highlight('left');
    await Promise.resolve();
    await Promise.resolve();
    left = beat.after.left; right = beat.after.right;
  }
  view.complete();
  const board = doc.querySelector('.iv-board');
  if (soundOff || reducedMotion) {
    // No celebration stage exists in this harness, so the dance
    // would begin on the fallback path after its watch window;
    // wait past it and confirm the gate held.
    await new Promise(r => setTimeout(r, 3600));
    assert.equal(board.classList.contains('iv-dancing'), false,
      'no dance when ' + (soundOff ? 'sound is off' : 'reduced motion'));
    assert.equal(doc.querySelectorAll('.iv-dance-a,.iv-dance-b').length, 0);
  } else {
    // Fallback path (no celebration stage in the harness): the
    // dance begins once the song-hook watch window elapses.
    for (let i = 0; i < 40 && !board.classList.contains('iv-dancing'); i++)
      await new Promise(r => setTimeout(r, 150));
    assert.equal(board.classList.contains('iv-dancing'), true, 'dance begins after the hook watch window');
    const phases = stage => {
      const lane = doc.querySelector('[data-stage="' + stage + '"]');
      const grab = role => [...lane.querySelectorAll('.iv-' + role)].map(n =>
        n.classList.contains('iv-dance-a') ? 'a' : n.classList.contains('iv-dance-b') ? 'b' : '?');
      return {left: grab('left'), right: grab('right'), fixed: grab('fixed')};
    };
    const one = phases('1'), two = phases('2');
    // Every term of a group carries the group's phase (rigid unit).
    for (const p of [one, two]) for (const role of ['left','right','fixed'])
      assert.ok(p[role].length > 0 && p[role].every(x => x === p[role][0]), 'group moves as one unit');
    // Inverse counterparts in opposite phase; results together.
    assert.notEqual(one.left[0], two.left[0], 'blue groups dance in opposite phase');
    assert.notEqual(one.right[0], two.right[0], 'gold mirror groups dance in opposite phase');
    assert.equal(one.fixed[0], two.fixed[0], 'result groups dance together');
    // Replay stops the dance at once.
    doc.querySelector('.iv-replay').click();
    assert.equal(board.classList.contains('iv-dancing'), false, 'replay tap stops the dance');
    assert.equal(doc.querySelectorAll('.iv-dance-a,.iv-dance-b').length, 0, 'dance classes removed on stop');
  }
  view.remove();
  w.close();
}

async function danceSoundToggleTest() {
  // The sound toggle is exempt from the dance's any-button-tap
  // stopper: its hurry/retry tap is how a parent revives the
  // audio the dance rides on, so it must not kill the dance it
  // is trying to save. Other buttons still stop it at once.
  const w = setup('/test/cancellation-quest.html?inverse=sub');
  const doc = w.document;
  const view = w.InverseQuest.mount({a:13, b:3, operation:'cancellation', inverse:2},
    {leftSym:'car-blue', rightSym:'car-gold'}, () => false, doc.querySelector('#choice-row'));
  const plan = w.CountingPlan.plan({operation:'subtraction',
    left:13, right:3, destSide:'left', amount:3});
  for (const beat of plan.beats) { view.beat(beat); view.highlight('left'); await Promise.resolve(); }
  view.complete();
  const board = doc.querySelector('.iv-board');
  for (let i = 0; i < 40 && !board.classList.contains('iv-dancing'); i++)
    await new Promise(r => setTimeout(r, 150));
  assert.equal(board.classList.contains('iv-dancing'), true, 'dance running before the toggle tap');
  doc.querySelector('#sound-toggle').click();
  assert.equal(board.classList.contains('iv-dancing'), true,
    'sound-toggle (audio revive) tap does NOT stop the dance');
  assert.ok(doc.querySelectorAll('.iv-dance-a,.iv-dance-b').length > 0,
    'dance classes survive the sound-toggle tap');
  const other = doc.createElement('button');
  doc.body.append(other);
  other.click();
  assert.equal(board.classList.contains('iv-dancing'), false,
    'any other button tap still stops the dance at once');
  view.remove();
  w.close();
}

async function danceScrollTest() {
  // The celebration deviation (Matt, 2026-12-25): while the
  // numbers dance, the view travels to them — at the dance's
  // start the page scrolls the two equation lanes to the centre
  // of the viewport; at its end it scrolls back to the position
  // the celebration's framing chose (captured live at the
  // dance's start). A deliberate scroll during the dance cancels
  // the trip back, and teardown never scrolls.
  async function scenario() {
    const w = setup('/test/cancellation-quest.html?inverse=sub');
    const doc = w.document;
    const stage = doc.createElement('div');
    stage.className = 'qc-stage qc-look-again';
    doc.body.append(stage);
    const view = w.InverseQuest.mount({a:13, b:3, operation:'cancellation', inverse:2},
      {leftSym:'car-blue', rightSym:'car-gold'}, () => false, doc.querySelector('#choice-row'));
    /* Synthetic geometry: the celebration left the view at
     * scrollY 120; the two lanes sit at viewport 900..1028 in a
     * 844px-tall viewport, so centring them means scrolling to
     * (900 + 120) − (844 − 128) / 2 = 662. */
    let y = 120;
    const calls = [];
    Object.defineProperty(w, 'scrollY', { configurable: true, get: () => y });
    Object.defineProperty(w, 'innerHeight', { configurable: true, value: 844 });
    w.scrollTo = (a, b) => { const top = typeof a === 'object' ? a.top : b; calls.push(top); y = top; };
    const lanes = doc.querySelectorAll('.iv-lane');
    lanes[0].getBoundingClientRect = () => ({ top: 900, bottom: 956, height: 56, left: 0, right: 300, width: 300 });
    lanes[1].getBoundingClientRect = () => ({ top: 972, bottom: 1028, height: 56, left: 0, right: 300, width: 300 });
    const plan = w.CountingPlan.plan({operation:'subtraction',
      left:13, right:3, destSide:'left', amount:3});
    for (const beat of plan.beats) { view.beat(beat); view.highlight('left'); await Promise.resolve(); }
    view.complete();
    const board = doc.querySelector('.iv-board');
    // The colour gate (2026-12-27) holds the dance until the colouring settles (~3.22s).
    for (let i = 0; i < 40 && !board.classList.contains('iv-dancing'); i++)
      await new Promise(r => setTimeout(r, 150));
    assert.equal(board.classList.contains('iv-dancing'), true, 'dance running');
    return { w, doc, view, board, stage, calls };
  }
  {
    const s = await scenario();
    assert.deepEqual(s.calls, [662],
      'dance start scrolls the equation lanes to the viewport centre');
    s.stage.classList.remove('qc-look-again');
    for (let i = 0; i < 20 && s.calls.length < 2; i++)
      await new Promise(r => setTimeout(r, 150));
    assert.deepEqual(s.calls, [662, 120],
      'dance end scrolls back to the celebration framing position');
    s.view.remove();
    s.w.close();
  }
  {
    const s = await scenario();
    assert.deepEqual(s.calls, [662], 'scrolled to the numbers');
    /* A scroll stamped during the dance (offset past any
     * same-millisecond race with the dance's start stamp). */
    s.w.__lastUserScrollAt = Date.now() + 5000;
    s.stage.classList.remove('qc-look-again');
    for (let i = 0; i < 20 && s.board.classList.contains('iv-dancing'); i++)
      await new Promise(r => setTimeout(r, 150));
    assert.equal(s.board.classList.contains('iv-dancing'), false, 'dance stopped');
    assert.deepEqual(s.calls, [662],
      'a deliberate scroll during the dance cancels the trip back');
    s.view.remove();
    s.w.close();
  }
  {
    const s = await scenario();
    assert.deepEqual(s.calls, [662], 'scrolled to the numbers');
    s.view.remove();
    assert.deepEqual(s.calls, [662], 'teardown never scrolls');
    s.w.close();
  }
}

async function danceHookedTest() {
  // Hooked path: with a celebration stage present, the dance
  // starts when the .qc-look-again mark appears (the song
  // actually sounding — the mark the celebration controller
  // sets at playback start) and stops the moment it goes.
  const w = setup('/test/cancellation-quest.html?inverse=sub');
  const doc = w.document;
  const stage = doc.createElement('div');
  stage.className = 'qc-stage';
  doc.body.append(stage);
  const view = w.InverseQuest.mount({a:13, b:3, operation:'cancellation', inverse:2},
    {leftSym:'car-blue', rightSym:'car-gold'}, () => false, doc.querySelector('#choice-row'));
  const plan = w.CountingPlan.plan({operation:'subtraction',
    left:13, right:3, destSide:'left', amount:3});
  for (const beat of plan.beats) { view.beat(beat); view.highlight('left'); await Promise.resolve(); }
  view.complete();
  const board = doc.querySelector('.iv-board');
  // Stage present but the song has not sounded: no dance yet
  // (the fallback path is only for pages with no stage at all).
  await new Promise(r => setTimeout(r, 700));
  assert.equal(board.classList.contains('iv-dancing'), false,
    'stage present, song not sounding: dance waits for the song hook');
  stage.classList.add('qc-look-again');
  // Colour first (Matt, 2026-12-27): the colouring settles
  // 3.22s after this pair's reveal, so the dance waits for it.
  await new Promise(r => setTimeout(r, 400));
  assert.equal(board.classList.contains('iv-dancing'), false,
    'song sounding but colouring still landing: dance waits for the colour');
  for (let i = 0; i < 40 && !board.classList.contains('iv-dancing'); i++)
    await new Promise(r => setTimeout(r, 150));
  assert.equal(board.classList.contains('iv-dancing'), true,
    'dance starts once the colouring has settled, song still sounding');
  stage.classList.remove('qc-look-again');
  for (let i = 0; i < 20 && board.classList.contains('iv-dancing'); i++)
    await new Promise(r => setTimeout(r, 150));
  assert.equal(board.classList.contains('iv-dancing'), false,
    'dance stops when the song hook goes (song ended)');
  view.remove();
  w.close();
}

// Inert hooks for driving the pair's own move() (the live
// path the controllers use) without a counting view or audio.
function quietMoveHooks() {
  const view = { beginMove() {}, setDirections() {}, revealInitial() {},
    revealBeat() {}, finish() {}, clearDirections() {} };
  const audio = { beginMove() {}, stopSpeech() {},
    markSequenceSpeechFailed() {}, state: {} };
  return { audio, view, auto: true, voiced: false, previous: null,
    cancelled: () => false, speak: () => Promise.resolve(), render: () => {} };
}

async function completionTimingTest() {
  // Matt (2026-12-25): the mirror equations' colouring/shifting
  // sequence begins at the earliest opportunity after the
  // exercise is completed — not after the win sequence, not
  // gated on the jingle. Drive a pair completion through
  // move() and check the reveal has ALREADY happened when the
  // move settles: complete() (reached only after celebrate()
  // resolves) is never called before these assertions, and
  // no celebration stage or song exists in the page.
  const hooks = quietMoveHooks();
  const w = setup('/test/cancellation-quest.html?inverse=sub');
  const doc = w.document;
  const view = w.InverseQuest.mount({a:13, b:3, operation:'cancellation', inverse:2},
    {leftSym:'car-blue', rightSym:'car-gold'}, () => false, doc.querySelector('#choice-row'));
  const board = doc.querySelector('.iv-board');
  const lane2 = doc.querySelector('[data-stage="2"]');
  const result = await view.move({left:13, right:3}, 3, hooks);
  assert.equal(result.state.right, 0, 'the move solves the pair');
  assert.ok(board.classList.contains('iv-compare'),
    'colour/shift sequence starts when the completing move lands, not after the win sequence');
  assert.ok([...lane2.querySelectorAll('.iv-fixed')].every(t => t.textContent === '10'),
    'fixed terms filled at the completing move');
  assert.equal(doc.querySelectorAll('.iv-medal.earned').length, 1,
    'medallion earned at the reveal');
  // The fly-off is the one piece that still waits for the
  // celebration (its target is the celebration's own stamp):
  // the medallion is still in the strip until complete().
  assert.equal(doc.querySelectorAll('.iv-medal').length, 1,
    'medallion still in the strip before complete()');
  assert.equal(doc.querySelector('.iv-replay'), null, 'no replay before the fly-off');
  // The dance watch armed at the reveal too: with no
  // celebration stage in the page, the fallback path starts
  // the dance on its own — complete() is never called here.
  for (let i = 0; i < 40 && !board.classList.contains('iv-dancing'); i++)
    await new Promise(r => setTimeout(r, 150));
  assert.equal(board.classList.contains('iv-dancing'), true,
    'dance watch armed at the reveal: the dance begins without complete()');
  view.remove();
  w.close();
}

async function completeAfterRevealTest() {
  // complete() after an early (move-driven) reveal only adds
  // the fly-off, exactly once; a second complete() is inert.
  const w = setup('/test/addition-quest.html?inverse=add');
  const doc = w.document;
  const view = w.InverseQuest.mount({a:10, b:3, operation:'addition', inverse:2},
    {leftSym:'car-blue', rightSym:'car-gold'}, () => true, doc.querySelector('#choice-row'));
  await view.move({left:10, right:3}, 3, quietMoveHooks());
  assert.ok(doc.querySelector('.iv-board').classList.contains('iv-compare'),
    'addition pair reveals at the completing move too');
  view.complete();
  assert.equal(doc.querySelectorAll('.iv-medal').length, 0,
    'complete() after the reveal flies the medallion off');
  assert.ok(doc.querySelector('.iv-replay'), 'replay appears at the fly-off');
  view.complete();
  assert.equal(doc.querySelectorAll('.iv-medal').length, 0,
    'a second complete() is inert');
  view.remove();
  w.close();
}

async function dancePatternPrecedenceTest(hook) {
  // Pattern-completion precedence (Matt, 2026-12-25 17:49):
  // when the pair-completing win's landing completes the
  // icon pattern, the pattern celebration owns the
  // celebration slot (the pattern dances in the display
  // instead of the vehicle scene) and the inverse number
  // dance + scroll deviation stands down entirely. The
  // pattern stage carries .qc-stage and gains .qc-look-again
  // when its song plays, so the guard must precede both of
  // the watch's probes — pinned here with the hook absent
  // and with the hook already showing.
  const w = setup('/test/cancellation-quest.html?inverse=sub');
  const doc = w.document;
  const stage = doc.createElement('div');
  stage.className = 'qc-stage' + (hook ? ' qc-look-again' : '');
  stage.dataset.patternPlay = 'true';
  doc.body.append(stage);
  const view = w.InverseQuest.mount({a:13, b:3, operation:'cancellation', inverse:2},
    {leftSym:'car-blue', rightSym:'car-gold'}, () => false, doc.querySelector('#choice-row'));
  const plan = w.CountingPlan.plan({operation:'subtraction',
    left:13, right:3, destSide:'left', amount:3});
  for (const beat of plan.beats) { view.beat(beat); view.highlight('left'); await Promise.resolve(); }
  view.complete();
  const board = doc.querySelector('.iv-board');
  // Past every watch window (the fallback window included):
  // the dance must never have begun.
  await new Promise(r => setTimeout(r, 3600));
  assert.equal(board.classList.contains('iv-dancing'), false,
    'no number dance when the pattern celebration owns the slot' +
    (hook ? ' (song hook showing)' : ''));
  assert.equal(doc.querySelectorAll('.iv-dance-a,.iv-dance-b').length, 0,
    'no dance classes when the pattern celebration owns the slot');
  view.remove();
  w.close();
}

(async () => {
  for (const add of [false,true]) for (const second of [false,true]) {
    for (const moves of [[3],[1,2],[2,1],[1,1,1]]) await verify(add,second,moves);
  }
  /* Drawn pairs beyond the original ones part of 3: the board,
   * rows, steps and completion shift follow the pair's own ones
   * part (totals 12 and 15 here), in both lead operations. */
  for (const add of [false,true]) for (const second of [false,true]) {
    for (const moves of [[2],[1,1]]) await verify(add,second,moves,2);
  }
  for (const add of [false,true]) {
    for (const moves of [[5],[2,3],[1,1,1,1,1]]) await verify(add,true,moves,5);
  }
  await verify(true,false,[5],5);
  await danceTest(false, false);
  await danceTest(true, false);
  await danceTest(false, true);
  await danceSoundToggleTest();
  await danceHookedTest();
  await dancePatternPrecedenceTest(false);
  await dancePatternPrecedenceTest(true);
  await danceScrollTest();
  await completionTimingTest();
  await completeAfterRevealTest();
  const css = readFileSync('inverse-quest.css', 'utf8');
  assert.ok(css.includes('@keyframes iv-dance {0%,100% {translate:0 0; scale:.95; rotate:y -10deg} 50% {translate:0 -3px; scale:1.08; rotate:y 10deg}}'),
    'dance bobs gently on the independent translate property, in and out in depth on the independent scale/rotate properties');
  assert.ok(css.includes('.iv-dancing .iv-dance-a {animation:iv-dance var(--iv-dance-period, 1.17s) ease-in-out var(--iv-dance-cycles, 6) both}'),
    'the dance period and cycles ride the board variables the playing song sets');
  assert.ok(css.includes('.iv-dancing .iv-dance-b {animation:iv-dance var(--iv-dance-period, 1.17s) ease-in-out calc(var(--iv-dance-period, 1.17s) / -2) var(--iv-dance-cycles, 6) both}'),
    'phase B sits half a two-beat period out of phase');
  // Voice-wave geometry in live rows: the canonical strip, not
  // the squished override that hung a 6px wave below the pill
  // into the next row.
  assert.ok(!css.includes('bottom:-5px'), 'the squished below-the-pill wave override is gone');
  const waveRule = css.match(/\.iv-live \.voice-wave \{([^}]*)\}/);
  assert.ok(waveRule && waveRule[1].includes('height:8px') && waveRule[1].includes('bottom:0'),
    'live wave is the canonical 8px strip sitting inside the pill at its base');
  assert.ok(/\.iv-live \.iv-left,\.iv-live \.iv-right \{padding-bottom:5px\}/.test(css),
    'live pills carry descender room so the wave sits under the glyphs, not over the row below');
  assert.ok(source.includes("LT.available('controls/cross')") &&
    source.includes("LT.html('controls/cross', 'iv-cross-icon')"),
    'inverse mark renders the custom cross artwork when available');
  assert.ok(source.includes("mark.textContent = '×'"),
    'inverse mark keeps the standard cross character as fallback');
  assert.ok(css.includes('.iv-mark .lt-icon.iv-cross-icon') &&
    css.includes('width:23px; height:23px') &&
    css.includes('drop-shadow(0 0 3px white)'),
    'inverse cross artwork keeps the 23px seat and white halo');
  assert.ok(css.includes('.iv-half .iv-mark {display:none}'),
    'half inverse marks still hide the cross');
  // Cross centring + pairing cue (2026-12-29): see pins below.
  assert.ok(css.includes('.iv-cross {display:none; position:absolute; left:50%; top:50%;') &&
    css.includes('.iv-path:has(> .iv-cross.iv-pair) {width:4px; margin-left:-1px}') &&
    css.includes('.iv-car.iv-paired {box-shadow:0 0 0 2px rgba(82,100,115,.55)}') &&
    source.includes('function pairRing(route, on)') && (source.match(/pairRing\(/g) || []).length >= 6,
    'centred cross, strengthened path, pairRing at every show/hide site');
  console.log('Inverse Solve passed all order, stage, move-partition and drawn ones-part cases.');
})().catch(error => {console.error(error); process.exitCode = 1;});
