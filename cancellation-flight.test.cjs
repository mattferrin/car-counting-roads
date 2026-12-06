/* NODE_PATH=/tmp/cq-test-deps/node_modules node test/cancellation-flight.test.cjs
 * Flight-to-gap-midpoint tests (DECISION.md 2026-12-06): the matching
 * objects highlight in place, then the REAL objects lift off together
 * — one whole group per side — and fly to the gap midpoint between the
 * panels (NOT the tapped button — the button's role ends at the tap),
 * arriving together, full-size and never fading, to hold there as two
 * visibly distinct groups and cancel together into the burst. Only
 * then do the survivors slide up together. jsdom gives every rect as
 * zero, so the boot stubs distinct rects (grids, button, objects) to
 * pin the target geometry; the real geometry (rows airborne together,
 * heading for the midpoint) needs the live browser check after deploy.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');
const path = require('node:path');
const E = require('./cancellation-engine');
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise(setImmediate); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Distinct live geometry, so the gap midpoint (250, 200) is
// distinguishable from the tapped button's centre (440, 30).
// `flyingRect` (optional) is the rect the flying wrappers report:
// jsdom gives every rect as zero, so a hundred-scale group needs an
// explicit tall rect to pin the scaled paired-hold offset.
function boot(a, b, reduced, flyingRect, strategic) {
  const dom = new JSDOM(fs.readFileSync(path.join(__dirname, 'cancellation-quest.html'), 'utf8'),
    { url: `https://example.org/?a=${a}&b=${b}`, runScripts: 'outside-only' });
  const w = dom.window, pending = [], watchdogs = [], anims = [];
  Object.defineProperty(w.document, 'readyState', { value: 'complete' });
  w.matchMedia = () => ({ matches: !!reduced });
  // Controllable animations: every animate() call records its element,
  // keyframes and options, and waits until the test resolves it, so
  // mid-flight state is observable.
  w.HTMLElement.prototype.animate = function (keyframes, options) {
    const rec = { el: this, keyframes, options: options || {} };
    rec.finished = new Promise(function (res) { rec.resolve = res; });
    anims.push(rec);
    return rec;
  };
  w.Element.prototype.getBoundingClientRect = function () {
    if (this.id === 'left-grid') return { left: 0, top: 100, right: 200, bottom: 300, width: 200, height: 200 };
    if (this.id === 'right-grid') return { left: 300, top: 100, right: 500, bottom: 300, width: 200, height: 200 };
    if (this.classList && this.classList.contains('choice-btn')) return { left: 400, top: 10, right: 480, bottom: 50, width: 80, height: 40 };
    if (this.classList && this.classList.contains('obj')) return { left: 10, top: 110, right: 30, bottom: 130, width: 20, height: 20 };
    if (flyingRect && this.classList && this.classList.contains('flying')) return flyingRect;
    return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
  };
  const timer = w.setTimeout.bind(w);
  w.setTimeout = (f, ms) => ms === 8000 ? (watchdogs.push(f), 0) : timer(f, ms);
  w.SpeechSynthesisUtterance = function (text) { this.text = text; };
  w.speechSynthesis = { getVoices: () => [], cancel: () => { pending.length = 0; }, speak: u => { pending.push(u); u.onstart && u.onstart(); } };
  const scripts = ['cancellation-engine.js', 'cancellation-layout.js', 'theme-switch.js', 'prediction-engine.js'];
  if (strategic) scripts.push('strategic-moves.js');
  scripts.push('cancellation-quest.js');
  for (const name of scripts)
    w.eval(fs.readFileSync(path.join(__dirname, name), 'utf8'));
  return { w, pending, watchdogs, anims, close: () => dom.window.close() };
}

function drainSpeech(t) {
  let u;
  while ((u = t.pending.shift())) { if (u.onend) u.onend(); }
}
function resolveAnims(t, pred) {
  for (let i = t.anims.length - 1; i >= 0; i--) {
    if (!pred || pred(t.anims[i])) { t.anims[i].resolve(); t.anims.splice(i, 1); }
  }
}
async function settle(t) {
  for (let i = 0; i < 60 && !['ready', 'complete'].includes(t.w.document.body.dataset.phase); i++) {
    await flush(); drainSpeech(t); resolveAnims(t);
  }
  await flush();
  assert(['ready', 'complete'].includes(t.w.document.body.dataset.phase));
}
const ids = (t, side) => [...t.w.document.querySelectorAll('#' + side + '-grid .obj')].map(n => Number(n.dataset.id));
const flying = t => [...t.w.document.querySelectorAll('.flying')];
const flightAnims = t => t.anims.filter(r => r.el.classList.contains('flying'));

async function playOneMove(t, a, b, moveIndex) {
  const sol = E.solve(a, b);
  const amount = sol.moves[moveIndex];
  const d = t.w.document;
  const preLeft = ids(t, 'left'), preRight = ids(t, 'right');
  const expected = amount === 1
    ? { left: preLeft.slice(-1), right: preRight.slice(-1) }
    : { left: preLeft.slice(0, amount), right: preRight.slice(0, amount) };
  d.querySelector('.choice-btn').click();
  await flush(); drainSpeech(t); await flush();
  assert.equal(d.body.dataset.phase, 'moving');
  // Anticipation beat: one non-countable signal pulse (never for
  // 1-moves) and the destination ring at the gap midpoint.
  const signalAnims = t.anims.filter(r => r.el.classList.contains('signal'));
  if (amount > 1) {
    assert(d.querySelector('.signal'), 'one signal pulse travels button -> objects');
    assert.equal(signalAnims.length, 1, 'signal is ONE animation, not one per object');
    assert.equal(signalAnims[0].keyframes.length, 2, 'signal is a straight path');
    assert.equal(signalAnims[0].options.duration, 280, 'signal travels in 280 ms');
    assert.equal(signalAnims[0].keyframes[1].transform, 'translate(-420px,90px) scale(1)',
      'signal goes from the button centre (440, 30) to the picked centroid (20, 120)');
  } else {
    assert(!d.querySelector('.signal'), 'no signal for a 1-move');
    assert.equal(signalAnims.length, 0, 'no signal animation for a 1-move');
  }
  const ring = d.querySelector('.dest-ring');
  assert(ring, 'destination ring marks the meeting point');
  assert.equal(ring.style.left, '230px', 'ring rect is the gap-midpoint rect (autoTargetRect)');
  assert.equal(ring.style.top, '180px');
  assert.equal(ring.style.width, '40px');
  assert.equal(ring.style.height, '40px');
  // Both groups are airborne at the same time, carrying the real nodes.
  const wraps = flying(t);
  assert.equal(wraps.length, 2, 'one flying group per side');
  for (const [i, side] of ['left', 'right'].entries()) {
    const nodes = [...wraps[i].querySelectorAll('.obj')];
    assert.equal(nodes.length, amount, side + ' group size');
    assert.deepEqual(nodes.map(n => Number(n.dataset.id)), expected[side], side + ' group is the picked objects');
  }
  // Both flights started before either finished: simultaneity, not stagger.
  // Target is the gap midpoint (250, 200) — never the button (440, 30) —
  // and the flight stays full-size, never fading.
  const flights = flightAnims(t);
  assert.equal(flights.length, 2, 'both flights started together');
  for (const [i, dy] of [[0, 186], [1, 214]]) {
    const end = flights[i].keyframes[flights[i].keyframes.length - 1];
    assert.equal(flights[i].options.duration, 660, 'flight is 660 ms');
    assert.equal(flights[i].options.delay, 300, 'flight starts after the 300 ms telegraph');
    assert.equal(end.transform, `translate(250px,${dy}px) scale(1)`,
      'flight ends at the gap midpoint, full size, left/right offset apart');
    assert.equal(end.opacity, 1, 'flight never fades');
  }
  // Nothing is cancelled yet mid-flight: survivors + flyers still add up.
  assert.equal(ids(t, 'left').length + wraps[0].querySelectorAll('.obj').length, sol.states[moveIndex].left);
  // Let both flights land together: the paired hold keeps both groups
  // visible as two distinct groups before anything is removed.
  const burstsBefore = d.querySelectorAll('.burst').length;
  resolveAnims(t, r => r.el.classList.contains('flying'));
  await flush();
  assert.equal(flying(t).length, 2, 'wrappers hold at the meeting point after landing');
  const holds = flightAnims(t);
  assert.equal(holds.length, 2, 'one paired-hold animation per group');
  assert.equal(holds[0].options.duration, 200, 'paired hold is 200 ms');
  assert.equal(holds[0].keyframes[0].transform, holds[0].keyframes[1].transform,
    'hold keeps the end position, it does not move the groups again');
  // The bonds appear for the hold: one dashed link + gold spark per
  // column of the facing rows, showing the groups are aligned.
  const cols = Math.min(10, amount);
  assert.equal(d.querySelectorAll('.cq-bonds').length, 1, 'one bond overlay at the hold');
  assert.equal(d.querySelectorAll('.cq-bond-link').length, cols, `${cols} bond links at the hold`);
  assert.equal(d.querySelectorAll('.cq-bond-spark').length, cols, `${cols} bond sparks at the hold`);
  // The hold frame is bonds-only: the destination ring leaves at
  // landing, so nothing sits over the central bonds while they are
  // the pairing cue. The sparks are solid 8px gold dots (r=4), not
  // pluses — a plus is the addition sign.
  assert(!d.querySelector('.dest-ring'), 'destination ring leaves at landing; the hold frame is bonds-only');
  const spark = d.querySelector('.cq-bond-spark');
  assert.equal(spark.tagName, 'circle', 'bond spark is a dot, not a plus');
  assert.equal(spark.getAttribute('r'), '4', 'bond spark is an 8px dot');
  resolveAnims(t, r => r.el.classList.contains('flying'));
  await flush();
  assert.equal(flying(t).length, 0, 'wrappers removed together after the hold');
  assert.equal(d.querySelectorAll('.cq-bonds').length, 0, 'bonds removed with the wrappers');
  assert(!d.querySelector('.dest-ring'), 'destination ring removed after landing');
  // The collision fires at the gap midpoint: burst spans for every move,
  // and the button thump for big moves (ones keep the small burst only).
  assert.equal(d.querySelectorAll('.burst').length, burstsBefore + 14, 'burst fires at the meeting point');
  const burstSpan = d.querySelector('.burst');
  assert.equal(burstSpan.style.left, '250px', 'burst is centred on the gap midpoint, not the button');
  assert.equal(burstSpan.style.top, '200px');
  if (amount >= 10) assert(d.querySelector('.choice-btn.boom'), 'button thumps at the collision');
  resolveAnims(t); await flush(); drainSpeech(t);
  await settle(t);
  const st = sol.states[moveIndex + 1];
  assert.equal(+d.querySelector('#left-num').textContent, st.left);
  assert.equal(+d.querySelector('#right-num').textContent, st.right);
  assert.deepEqual(ids(t, 'left'), preLeft.filter(id => !expected.left.includes(id)), 'left survivors keep identity');
  assert.deepEqual(ids(t, 'right'), preRight.filter(id => !expected.right.includes(id)), 'right survivors keep identity');
  return st;
}

(async () => {
  let checks = 0;
  // Ten-move: 78-35, first move cancels one whole row of 10 per side.
  let t = boot(78, 35);
  await settle(t);
  await playOneMove(t, 78, 35, 0); checks++;
  t.close();
  // One-move: 9-5, a single object per side flies to the midpoint.
  t = boot(9, 5);
  await settle(t);
  await playOneMove(t, 9, 5, 0); checks++;
  t.close();
  // Hundred-move: 100-100 solves in one move, 100 objects per side.
  t = boot(100, 100);
  await settle(t);
  await playOneMove(t, 100, 100, 0); checks++;
  assert.equal(t.w.document.querySelector('#eq-q').textContent, '0');
  assert.equal(t.w.document.body.dataset.phase, 'complete');
  t.close();

  // Phase table as data: normal / auto / reduced-motion durations.
  t = boot(78, 35);
  await settle(t);
  const hook = t.w.CancellationQuestAnimation;
  assert(hook, 'animation test hook is exposed');
  // Phase tables live in the jsdom realm; JSON round-trips them into
  // plain Node objects before deep-comparing.
  const phases = auto => JSON.parse(JSON.stringify(hook.phasesFor(auto)));
  assert.deepEqual(phases(false), { signal: 280, telegraph: 300, flight: 660, pairHold: 200, settle: 300 },
    'normal variant phase table');
  assert.deepEqual(phases(true), { signal: 0, telegraph: 140, flight: 460, pairHold: 140, settle: 140 },
    'auto variant: same beats, collapsed, no signal');
  assert(phases(false).signal >= 180, 'signal floor 180 ms');
  assert(phases(false).pairHold >= 120, 'paired-hold floor 120 ms');
  // Move token: a stale callback is a no-op, a current one runs.
  const before = hook.token();
  await playOneMove(t, 78, 35, 0); checks++;
  assert(hook.token() !== before, 'a move advances the token');
  let staleRan = false, liveRan = false;
  hook.guarded(before, () => { staleRan = true; })();
  assert.equal(staleRan, false, 'stale token callback is a no-op');
  hook.guarded(hook.token(), () => { liveRan = true; })();
  assert.equal(liveRan, true, 'current token callback runs');
  t.close();

  // Reduced motion: a real no-motion variant — zero flight/signal
  // animations, instant swap to the final state, no bursts, the
  // meeting point statically marked until the next tap.
  t = boot(78, 35, true);
  await settle(t);
  assert.equal(t.anims.length, 0, 'no animations recorded at rest');
  assert.deepEqual(JSON.parse(JSON.stringify(t.w.CancellationQuestAnimation.phasesFor(false))),
    { signal: 0, telegraph: 0, flight: 0, pairHold: 0, settle: 0 }, 'reduced-motion phase table is all zero');
  let d = t.w.document;
  d.querySelector('.choice-btn').click();
  await settle(t);
  assert.equal(t.anims.length, 0, 'reduced-motion move records zero flight/signal animations');
  assert.equal(d.querySelectorAll('.flying').length, 0, 'no flight in reduced motion');
  assert.equal(d.querySelectorAll('.signal').length, 0, 'no signal in reduced motion');
  assert.equal(d.querySelectorAll('.burst').length, 0, 'bursts suppressed in reduced motion');
  assert.equal(+d.querySelector('#left-num').textContent, 68, 'reduced-motion move reaches the final state');
  assert.equal(+d.querySelector('#right-num').textContent, 25);
  assert.equal(d.querySelectorAll('.dest-ring.static').length, 1, 'meeting point statically marked until the next tap');
  assert.equal(d.querySelectorAll('.cq-bonds').length, 1, 'static bonds held with the static ring');
  assert.equal(d.querySelectorAll('.cq-bond-link').length, 10, 'static bonds link all ten columns');
  d.querySelector('.choice-btn').click();
  await settle(t);
  assert.equal(d.querySelectorAll('.dest-ring.static').length, 1, 'marker replaced, not duplicated, on the next tap');
  assert.equal(d.querySelectorAll('.cq-bonds').length, 1, 'static bonds replaced, not duplicated, on the next tap');
  assert.equal(+d.querySelector('#left-num').textContent, 58);
  assert.equal(+d.querySelector('#right-num').textContent, 15);
  checks++;
  t.close();

  // Auto-demo: a correct guess plays the remaining moves itself —
  // same beats, collapsed, and never a button-origin signal (no
  // button was tapped). Drive in real time: the auto loop sleeps
  // 150 ms before the first move and the celebration flies first.
  t = boot(78, 35);
  await settle(t);
  d = t.w.document;
  d.querySelector('#eq-q').click();
  for (const ch of '43') d.querySelector(`.keypad-key[data-digit="${ch}"]`).click();
  d.querySelector('.keypad-key[data-digit="ok"]').click();
  let autoFlightsSeen = 0;
  const start = Date.now();
  while (Date.now() - start < 15000) {
    await sleep(30);
    assert(!d.querySelector('.signal'), 'no button-origin signal in auto-demo');
    assert(!t.anims.some(r => r.el.classList && r.el.classList.contains('signal')), 'no signal animation in auto-demo');
    if (t.anims.some(r => r.el.classList.contains('flying'))) autoFlightsSeen++;
    drainSpeech(t);
    resolveAnims(t);
    if (d.body.dataset.phase === 'complete') break;
  }
  assert.equal(d.body.dataset.phase, 'complete', 'auto-completion finishes the problem');
  assert(autoFlightsSeen > 0, 'auto moves flew');
  assert.equal(d.querySelector('#eq-q').textContent, '43', 'the guessed answer ends up in the equation');
  checks++;
  t.close();

  // Paired-hold offset clears the group (defect: two-row overlap): each
  // side offsets by half its own height plus a 6px gap, so the facing
  // edges sit 12px apart instead of overlapping — a fixed ±14px is
  // invisible against a tall block, and the old quarter-height rule
  // (capped at 90px) left a 20-cancel overlapping by ~8px and a
  // 50-cancel by ~63px. The boot's flying rect stands in for the real
  // wrapper box liftObjects sizes from the objects. The end transforms
  // pin the rule; the spans derived from them must be disjoint with a
  // 12px gap. Target centre is the gap midpoint (250, 200).
  function endDy(transform) {
    const m = /translate\(\d+px,(-?\d+)px\)/.exec(transform);
    return Number(m[1]);
  }
  function assertClear(ends, rectH, rectCy, what) {
    // Wrapper centres land at rectCy + endDy; spans are ±rectH/2.
    const lSpan = [rectCy + ends[0] - rectH / 2, rectCy + ends[0] + rectH / 2];
    const rSpan = [rectCy + ends[1] - rectH / 2, rectCy + ends[1] + rectH / 2];
    assert.equal(rSpan[0] - lSpan[1], 12, `${what}: facing edges sit 12px apart (left ${lSpan}, right ${rSpan})`);
  }
  // Hundred: wrapper 360px tall -> offset 186px. Wrapper centre
  // (100, 180) -> dx 150, dy 20.
  t = boot(100, 100, false, { left: 0, top: 0, right: 200, bottom: 360, width: 200, height: 360 });
  await settle(t);
  d = t.w.document;
  d.querySelector('.choice-btn').click();
  await flush(); drainSpeech(t); await flush();
  {
    const flights = t.anims.filter(r => r.el.classList.contains('flying') && r.options.duration === 660);
    assert.equal(flights.length, 2, 'hundred-move: two flights recorded');
    const ends = flights.map(r => r.keyframes[r.keyframes.length - 1].transform);
    assert.equal(ends[0], 'translate(150px,-166px) scale(1)', 'hundred left group holds 186px above the midpoint');
    assert.equal(ends[1], 'translate(150px,206px) scale(1)', 'hundred right group holds 186px below the midpoint');
    assertClear(ends.map(endDy), 360, 180, 'hundred-move');
  }
  checks++;
  t.close();
  // Two-row cancel (20): a real strategic 20-move — two ten-rows per
  // side — so the wrappers are two rows tall. The stubbed rect (48px:
  // two 22px rows, 8px slack) stands in for the real wrapper box, so
  // the offset reads 30px. Wrapper centre (100, 24) -> dx 150, dy 176.
  // The old rule gave ±14px here and the facing rows overlapped.
  t = boot(40, 20, false, { left: 0, top: 0, right: 200, bottom: 48, width: 200, height: 48 }, true);
  await settle(t);
  d = t.w.document;
  {
    const btn20 = d.querySelector('.choice-btn[data-choice-k="20"]');
    assert(btn20, 'strategic 20 button renders for 40-20');
    btn20.click();
  }
  await flush(); drainSpeech(t); await flush();
  {
    const flights = t.anims.filter(r => r.el.classList.contains('flying') && r.options.duration === 660);
    assert.equal(flights.length, 2, 'two-row move: two flights recorded');
    const ends = flights.map(r => r.keyframes[r.keyframes.length - 1].transform);
    assert.equal(ends[0], 'translate(150px,146px) scale(1)', 'two-row left group holds 30px above the midpoint');
    assert.equal(ends[1], 'translate(150px,206px) scale(1)', 'two-row right group holds 30px below the midpoint');
    assertClear(ends.map(endDy), 48, 24, 'two-row move');
    // The hold links the two rows: ten bonds, one per column.
    resolveAnims(t, r => r.el.classList.contains('flying'));
    await flush();
    assert.equal(d.querySelectorAll('.cq-bonds').length, 1, 'two-row hold shows one bond overlay');
    assert.equal(d.querySelectorAll('.cq-bond-link').length, 10, 'two-row hold links ten columns');
    assert.equal(d.querySelectorAll('.cq-bond-spark').length, 10, 'two-row hold sparks ten columns');
    resolveAnims(t, r => r.el.classList.contains('flying'));
    await flush();
    assert.equal(d.querySelectorAll('.cq-bonds').length, 0, 'two-row bonds removed with the wrappers');
  }
  checks++;
  t.close();
  // Ten-move control: a 1-row (36px) wrapper -> offset 24px.
  t = boot(78, 35, false, { left: 0, top: 0, right: 200, bottom: 36, width: 200, height: 36 });
  await settle(t);
  d = t.w.document;
  d.querySelector('.choice-btn').click();
  await flush(); drainSpeech(t); await flush();
  {
    const flights = t.anims.filter(r => r.el.classList.contains('flying') && r.options.duration === 660);
    assert.equal(flights.length, 2, 'ten-move: two flights recorded');
    const ends = flights.map(r => r.keyframes[r.keyframes.length - 1].transform);
    assert.equal(ends[0], 'translate(150px,158px) scale(1)', 'ten-move left group holds 24px above the midpoint');
    assert.equal(ends[1], 'translate(150px,206px) scale(1)', 'ten-move right group holds 24px below the midpoint');
    assertClear(ends.map(endDy), 36, 18, 'ten-move');
  }
  checks++;
  t.close();

  // Captions are visible by design — sound-off carries the words — so
  // the caption bar must NOT live inside .game-announcements, which
  // storybook.css clips to 1px for screen readers only (a caption
  // nested there renders nothing, whatever its own styles say).
  {
    const storybook = fs.readFileSync(path.join(__dirname, 'storybook.css'), 'utf8');
    const wrapperRule = /\.game-announcements\s*\{[^}]*\}/.exec(storybook);
    assert(wrapperRule && /clip:\s*rect\(0,\s*0,\s*0,\s*0\)/.test(wrapperRule[0]),
      'test sanity: .game-announcements is the clipped sr-only wrapper');
    const cqCss = fs.readFileSync(path.join(__dirname, 'cancellation-quest.css'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '');
    const capRule = /\.caption-bar\s*\{[^}]*\}/.exec(cqCss);
    assert(capRule, '.caption-bar rule exists in cancellation-quest.css');
    assert(/background:/.test(capRule[0]) && /min-height:/.test(capRule[0]),
      'caption bar is styled visibly (card background, min-height)');
    assert(!/display\s*:\s*none/.test(capRule[0]) && !/visibility\s*:\s*hidden/.test(capRule[0]),
      'caption bar is not hidden by its own rule');
    t = boot(78, 35);
    await settle(t);
    d = t.w.document;
    const cap = d.querySelector('#captions');
    assert(cap, 'caption bar exists');
    assert(cap.classList.contains('caption-bar'), 'caption bar carries the visible .caption-bar styles');
    assert(!cap.closest('.game-announcements'),
      'caption bar lives OUTSIDE the clipped .game-announcements wrapper');
    assert.equal(cap.getAttribute('aria-live'), 'polite', 'captions keep aria-live="polite"');
    assert(d.querySelector('.game-announcements #next-chip'), 'next-move chip stays in the sr-only wrapper');
    assert(d.querySelector('.game-announcements #progress-status'), 'progress status stays in the sr-only wrapper');
    assert(d.querySelector('.game-announcements #cancelled-tally'), 'cancelled tally stays in the sr-only wrapper');
    checks++;
    t.close();
  }

  // Slots are centred in their rows (Play parity): the object box is
  // rowHeight-8 tall inside a rowHeight row, so its translate carries
  // +4px — every object sits on its band centre, never 4px high.
  // (jsdom reports clientWidth 0, so rowHeight is its 22px floor.)
  {
    t = boot(78, 35);
    await settle(t);
    d = t.w.document;
    const rowH = 22;
    for (const side of ['left', 'right']) {
      const nodes = Array.from(d.querySelectorAll('#' + side + '-grid .obj'));
      assert(nodes.length > 0, side + ': objects rendered');
      nodes.forEach(n => {
        const m = /translate\(\s*(-?[\d.]+)px\s*,\s*(-?[\d.]+)px\s*\)/.exec(n.style.transform || '');
        assert(m, side + ': object has a translate transform');
        const expectY = Number(n.dataset.y) * rowH + 4;
        assert(Math.abs(parseFloat(m[2]) - expectY) < 0.01,
          `${side}: object y ${m[2]} == row ${n.dataset.y} centred (${expectY})`);
        assert(Math.abs(parseFloat(n.style.height) - (rowH - 8)) < 0.01,
          `${side}: slot is rowHeight-8 tall (${n.style.height})`);
      });
    }
    checks++;
    t.close();
  }

  // Bonds are unmistakable, not faint decoration (P3): the links are
  // 2px dark slate, mostly opaque, with longer dashes; the sparks are
  // 8px gold dots with a heavier outline. The quest's bond CSS
  // deliberately diverges from the garage's .pair-link values, and
  // the dot deliberately diverges from the garage's plus spark.
  {
    const cqCss = fs.readFileSync(path.join(__dirname, 'cancellation-quest.css'), 'utf8');
    const linkRule = /\.cq-bond-link\s*\{[^}]*\}/.exec(cqCss);
    assert(linkRule, '.cq-bond-link rule exists');
    assert(/stroke:\s*#4a6a78/.test(linkRule[0]), 'bond link is dark slate, not pale grey');
    assert(/stroke-width:\s*2/.test(linkRule[0]), 'bond link is 2px, not 1px');
    assert(/stroke-dasharray:\s*4 2/.test(linkRule[0]), 'bond link dashes read as a connector');
    assert(/opacity:\s*\.8/.test(linkRule[0]), 'bond link is mostly opaque');
    const sparkRule = /\.cq-bond-spark\s*\{[^}]*\}/.exec(cqCss);
    assert(sparkRule, '.cq-bond-spark rule exists');
    assert(/stroke-width:\s*1\.5/.test(sparkRule[0]), 'bond spark outline is 1.5px');
    checks++;
  }

  console.log(`Flight: ${checks} moves passed; whole groups fly together to the gap midpoint full-size, hold as a pair, cancel into the burst there, survivors keep identity.`);
})().catch(e => { console.error(e); process.exitCode = 1; });
