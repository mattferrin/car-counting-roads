'use strict';
/* FLOOR BUDGETS — the real-browser timing checks of
 * floor-fire-hd8-v1 (2026-12-31).
 *
 * NOT part of the CI suite: jsdom cannot measure real CPU time,
 * so the budgets run here, in the shared real-browser rig
 * (scripts/playtest-rig.cjs), under the ONE profile in
 * scripts/floor-profile.cjs — CDP CPU throttling at the profile
 * rate, the profile viewport, touch on. Declared in
 * scripts/test-map.cjs NON_WORKFLOW_CHECKS; the affected silo of
 * a touched area lists its scenario as a required local step.
 *
 * Run locally where playwright-core and a Chromium build exist:
 *   node scripts/floor-budgets.cjs [scenario ...]
 * Scenarios: explore-counting, power-lesson-add,
 * power-lesson-sub, solve-moves, arrival.
 *
 * THE METRIC is probe latency: every 200 ms the sampler asks
 * for an animation frame and records how long the answer took.
 * That is how long a child's tap would wait — the actual harm
 * on a weak tablet — and it is immune to the flows' deliberate
 * pacing (songs, choreography), which wall-clock and task
 * totals are not. (Longtask entries proved unusable in this
 * rig: delivery is batched and durations aggregate across the
 * flows' paced waits; frame gaps conflate pacing with
 * blocking. Probe latency measures blocking only.)
 *
 * ENFORCEMENT follows the house budget rule (TESTING.md:
 * budgets warn until measurements justify enforcement). The
 * deterministic gates are the inventory suites (engine-age
 * scan, absence boots, discard cases, and the Explore
 * beat-cost structural pin). This rig REPORTS timing in v1:
 * its host is shared with other work, and paired runs showed
 * host load swamping the pre/post-fix separation (below), so
 * a rig timing gate today would fail and pass with the
 * weather. The enforcement thresholds (worst-probe budget +
 * stall-share budget) are recorded in the profile; turning
 * them on is the phase-2 decision, alongside the CI browser
 * step, when a runner exists whose load does not swamp the
 * signal. What the rig does in v1 is make the problems
 * reproducible and quantified — which it immediately did:
 *
 *   - Paired quiet-host runs of explore-counting separated
 *     the trees the right way: pre-fix worst probe latency
 *     616 ms (over budget), post-fix (PR #375) 226 ms (pass).
 *     Under sibling load the same runs read 11% (post-fix)
 *     and 7% (pre-fix) stalled — inseparable; hence report.
 *   - Power lessons and Solve moves show genuine stall
 *     samples concentrated in the move beats (phase
 *     "moving") — the whole-board cost class again, now
 *     measured per flow and on record below.
 *
 * First-run baselines (this rig, 2026-12-31):
 *   explore-counting: pre-fix worst probe 616 ms, post-fix
 *     (PR #375) worst 226 ms on paired quiet-host runs;
 *     loaded-host runs inseparable (see ENFORCEMENT).
 *   power-lesson-add: p50 6-15 ms, 3 samples over 250 ms,
 *     worst 7.6-8.8 s across runs (stalls in the move beats
 *     after each answer).
 *   power-lesson-sub: p50 6 ms, 3 samples over 250 ms,
 *     worst 1.2 s.
 *   solve-moves: p50 13 ms, p95 606 ms, 9 samples over
 *     250 ms, worst 30.6 s (counting sync + win beats).
 *   arrival: ~22 s throttled / ~14 s unthrottled in this
 *     rig — reported, not gated (above).
 *
 * MOVE-COST PINS (Stage 0 of the retained-scene plan,
 * 2026-12-31): the solve-moves scenario additionally reports,
 * for its FIRST move only, the two counters the scene work is
 * judged by — (a) the CDP Performance diff across the move
 * (RecalcStyleDuration / LayoutDuration / ScriptDuration:
 * where the move's main-thread time actually sits), and
 * (b) a layout-read counter (Element.prototype
 * .getBoundingClientRect wrapped before any page script
 * runs; reset at the click, read when the move settles).
 * The scoping measurement (scene-perf-measure/PLAN.md) put
 * one Solve move at ~100 layout reads with style recalc
 * ~12x the script time; Stage 1 (cached board geometry)
 * is judged by these two numbers moving. Report-only, like
 * every v1 timing number here — no gate. */
const { runScenarios, seedStore } = require('./playtest-rig.cjs');
const { PROFILE } = require('./floor-profile.cjs');
const { seedParentConfig } = require('../quest-test-harness.cjs');
const PV = require('../pattern-victories.js');

const SHOTS = process.env.FLOOR_SHOTS || '/tmp/floor-budgets';
const B = PROFILE.budgets;

const SAMPLER = `(() => {
  window.__floor = { lat: [], rects: 0 };
  setInterval(() => {
    const t0 = performance.now();
    requestAnimationFrame(() => {
      window.__floor.lat.push(Math.round(performance.now() - t0));
    });
  }, 200);
})()`;

/* Layout-read counter for the move-cost pin: count every
 * getBoundingClientRect the PAGE makes (Playwright's own
 * injected reads go through the same prototype — the pin's
 * move is dispatched via element.click() inside the page and
 * its settle wait reads no rects, so the count is the page's).
 * Installed before any page script; harmless to every other
 * scenario (a counter increment per call). */
const RECT_COUNTER = `(() => {
  const orig = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function () {
    if (window.__floor) window.__floor.rects++;
    return orig.call(this);
  };
})()`;

async function openFloorPage(browser, seed) {
  const ctx = await browser.newContext({
    viewport: { width: PROFILE.viewport.width, height: PROFILE.viewport.height },
    isMobile: PROFILE.viewport.isMobile, hasTouch: PROFILE.viewport.hasTouch,
  });
  const page = await ctx.newPage();
  if (seed) {
    await page.addInitScript(({ local, session }) => {
      for (const [k, v] of Object.entries(local)) localStorage.setItem(k, v);
      for (const [k, v] of Object.entries(session)) sessionStorage.setItem(k, v);
    }, seed);
  }
  await page.addInitScript(SAMPLER);
  await page.addInitScript(RECT_COUNTER);
  /* The rig serves the source tree, which has no release.json
   * (the assembler writes it at deploy); release-check.js's
   * probe fetch would 404 and the rig's error capture would
   * fail every scenario on a deployment artifact's absence.
   * Answer it with a well-formed payload — with no embedded
   * release meta in source pages, the checker then does
   * nothing, exactly as designed. */
  await page.route('**/release.json*', (route) => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ environment: 'test',
      sha: '0'.repeat(40), test_sha: '0'.repeat(40) }),
  }));
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate',
    { rate: PROFILE.cpuThrottleRate });
  return { ctx, page, cdp };
}

/* CDP Performance counters as a name -> seconds map, for the
 * move-cost pin's before/after diff. */
async function perfMetrics(cdp) {
  const res = await cdp.send('Performance.getMetrics');
  const out = {};
  for (const m of res.metrics) out[m.name] = m.value;
  return out;
}

function configSeed(range) {
  const store = { local: {}, session: {} };
  const fake = { location: { search: '' },
    localStorage: { setItem: (k, v) => { store.local[k] = v; } },
    sessionStorage: { setItem: (k, v) => { store.session[k] = v; } } };
  seedParentConfig(fake, { path: '/test/', range });
  return store;
}

async function resetSampler(page) {
  await page.evaluate(() => { window.__floor.lat.length = 0; });
}
async function readLatency(page, label, enforce) {
  const lat = await page.evaluate(() => window.__floor.lat.slice());
  lat.sort((a, b) => a - b);
  const pick = (q) => lat.length ? lat[Math.min(lat.length - 1,
    Math.floor(lat.length * q))] : 0;
  const max = lat.length ? lat[lat.length - 1] : 0;
  const over = lat.filter((x) => x > B.maxLatencyMs).length;
  const share = lat.length ? over / lat.length : 0;
  const line = label + ': samples=' + lat.length +
    ' p50=' + pick(0.5) + 'ms p95=' + pick(0.95) + 'ms' +
    ' max=' + max + 'ms over' + B.maxLatencyMs + 'ms=' + over +
    ' (' + Math.round(share * 100) + '%)';
  /* The gate is the SHARE of stalled probes, not a single
   * worst sample: this rig shares a host with other work, and
   * one host hiccup must not fail a healthy flow — while a
   * flow whose beats genuinely block (the pre-fix counting:
   * most beats over budget on a big board) stalls a large
   * share of probes and fails decisively. */
  if (enforce && share > B.maxStallShare) {
    console.log('floor-budget ' + line + ' -> FAIL');
    throw new Error(line + ' -> ' + Math.round(share * 100) +
      '% of probes stalled over ' + B.maxLatencyMs + 'ms (budget ' +
      Math.round(B.maxStallShare * 100) + '%)');
  }
  console.log('floor-budget ' + line + (over
    ? ' -> REPORT: ' + over + ' stall sample(s) over ' +
      B.maxLatencyMs + 'ms (report-only in v1)'
    : ' -> PASS'));
  return { max, over, n: lat.length, share };
}

const scenarios = {
  /* Explore counting on a big board: 80 + 10 on the board, the
   * enter-top wheel set to 10, one enter move — ten counting
   * beats on a board growing to 90. The founding flow. */
  'explore-counting': async (browser, base) => {
    const seed = configSeed({ lower: 0, upper: 100 });
    const record = JSON.stringify(
      { left: 80, right: 10, operation: 'addition' });
    seed.session['mathachoo:explore:quest-profile:/test/:default'] = record;
    seed.local['mathachoo:durable:mathachoo:explore:quest-profile:/test/:default'] =
      record;
    seed.session['mathachoo:entered:/test/'] = '1';
    const { ctx, page } = await openFloorPage(browser, seed);
    try {
      await page.goto(base + '/test/free-play.html', { waitUntil: 'load' });
      await page.waitForSelector('.equation',
        { timeout: 30000, state: 'attached' });
      await page.waitForFunction(() =>
        window.FreePlayView && !window.FreePlayView.snapshot().busy,
        null, { timeout: 30000 });
      /* Three moves (enter 10, leave 10, enter 10) so the
       * probe count is large enough for the share gate to
       * mean something: ~30 counting beats on a board that
       * stays between 80 and 90 units. */
      for (const kind of ['enterLeft', 'leaveLeft']) {
        const wheel = page.locator('.play-wheel[data-kind="' + kind + '"]');
        await wheel.click({ force: true });
        const now = Number(await wheel.getAttribute('aria-valuenow'));
        for (let i = now; i < 10; i++) await page.keyboard.press('ArrowUp');
      }
      await resetSampler(page);
      for (const action of ['enterLeft', 'leaveLeft', 'enterLeft']) {
        await page.click('[data-action="' + action + '"]', { force: true });
        await page.waitForFunction(() =>
          !window.FreePlayView.snapshot().busy, null, { timeout: 120000 });
      }
      await readLatency(page,
        'explore-counting (board of 80-90, 3 moves of 10)', false);
    } finally { await ctx.close(); }
  },

  /* A Power lesson end to end, per operation. */
  'power-lesson-add': async (browser, base) =>
    powerLesson(browser, base, 'addition',
      { operation: 'addition', a: 65, b: 7 }),
  'power-lesson-sub': async (browser, base) =>
    powerLesson(browser, base, 'cancellation',
      { operation: 'cancellation', a: 72, b: 7 }),

  /* Ordinary Solve: 47 + 26 by 10, 10, 3, through the win. */
  'solve-moves': async (browser, base) => {
    const seed = seedStore({ path: '/test/', quest: 'addition',
      range: { lower: 0, upper: 100 }, independentAnswers: true,
      active: { operation: 'addition', a: 47, b: 26, mode: null } });
    seed.local['aq-sound'] = 'off';
    const { ctx, page, cdp } = await openFloorPage(browser, seed);
    try {
      await page.goto(base + '/test/addition-quest.html?theme=cars',
        { waitUntil: 'load' });
      await page.waitForSelector('.choice-btn', { timeout: 30000 });
      await resetSampler(page);
      /* Move-cost pin (Stage 0, report-only): the first move
       * is dispatched inside the page (element.click(), so
       * the layout-read counter sees only the page's own
       * reads) and bracketed by CDP Performance snapshots. */
      await cdp.send('Performance.enable');
      const perfBefore = await perfMetrics(cdp);
      await page.evaluate(() => { window.__floor.rects = 0; });
      await page.locator('.choice-btn[data-choice-k="10"]')
        .evaluate((b) => b.click());
      await page.waitForFunction(() =>
        document.body.dataset.phase === 'ready' ||
        document.body.dataset.phase === 'complete',
        null, { timeout: 60000 });
      const perfAfter = await perfMetrics(cdp);
      const rects = await page.evaluate(() => window.__floor.rects);
      const ms = (name) => Math.round(
        ((perfAfter[name] || 0) - (perfBefore[name] || 0)) * 1000);
      console.log('floor-budget solve-move-cost (first move of 10):' +
        ' layoutReads=' + rects +
        ' recalcStyleMs=' + ms('RecalcStyleDuration') +
        ' layoutMs=' + ms('LayoutDuration') +
        ' scriptMs=' + ms('ScriptDuration') +
        ' -> REPORT (report-only in v1)');
      for (const k of ['10', '3']) {
        await page.click('.choice-btn[data-choice-k="' + k + '"]',
          { force: true });
        await page.waitForFunction(() =>
          document.body.dataset.phase === 'ready' ||
          document.body.dataset.phase === 'complete',
          null, { timeout: 60000 });
      }
      await page.waitForTimeout(1000);
      await readLatency(page,
        'solve-moves (47 + 26, three moves + win)', false);
    } finally { await ctx.close(); }
  },

  /* Page arrival: gate -> Play -> game list -> Solve, cold
   * context, to the first live control. Wall time under
   * throttle against the arrival budget. */
  'arrival': async (browser, base) => {
    const seed = configSeed({ lower: 0, upper: 20 });
    const { ctx, page } = await openFloorPage(browser, seed);
    try {
      const started = Date.now();
      await page.goto(base + '/test/index.html', { waitUntil: 'load' });
      await page.waitForSelector('#gate-start',
        { timeout: 30000, state: 'visible' });
      await resetSampler(page);
      await page.click('#gate-start', { force: true });
      await page.waitForSelector('[data-card="solve"] .choose-world.cars',
        { timeout: 30000, state: 'visible' });
      await page.click('[data-card="solve"] .choose-world.cars',
        { force: true });
      /* Interactive = the first control the child can tap: a
       * fresh journey opens at the pattern step, whose Next
       * (#new-mystery) is that control. */
      await page.waitForFunction(() => {
        const n = document.querySelector('#new-mystery');
        return n && !n.hidden && !n.disabled &&
          n.getBoundingClientRect().width > 0;
      }, null, { timeout: 30000 });
      const elapsed = Date.now() - started;
      /* Report-only in v1 (see floor-profile.cjs): rig arrival
       * wall time is dominated by the designed gate splash,
       * clip preload and rig overhead (~22 s throttled / ~14 s
       * unthrottled at introduction), not by CPU work the
       * profile exists to catch. The device target stands at
       * PROFILE.budgets.arrivalMs, verified by device verdict. */
      console.log('floor-budget arrival: interactive in ' + elapsed +
        'ms in this rig (device target ' + B.arrivalMs +
        'ms; reported, not gated in v1)');
      await readLatency(page, 'arrival (gate -> Play -> Solve)', false);
    } finally { await ctx.close(); }
  },
};

async function powerLesson(browser, base, quest, problem) {
  const session = require('../quest-progression.js').freshSession(false);
  session.pattern = PV.createState();
  session.journey = { sessionId: 'seed', nextId: 10, active: null,
    obligation: { kind: 'power', operation: quest, problem },
    reservation: null, presentation: null, reservationOperation: null };
  const seed = seedStore({ path: '/test/', quest,
    range: { lower: 0, upper: 20 }, session });
  seed.local[quest === 'addition' ? 'aq-sound' : 'cq-sound'] = 'off';
  const { ctx, page } = await openFloorPage(browser, seed);
  try {
    await page.goto(base + '/test/' + quest + '-quest.html?theme=cars',
      { waitUntil: 'load' });
    await page.waitForSelector('#new-mystery[data-power-next="true"]',
      { timeout: 30000 });
    await resetSampler(page);
    await page.click('#new-mystery', { force: true });
    await page.waitForSelector('.power-ten-choices button',
      { timeout: 30000 });
    const plan = await page.evaluate((op) => {
      const a = Number(document.querySelector('.power-ten-base').textContent);
      const b = Number(document.querySelector('.power-ten-operand').textContent);
      return window.PowerOfTen.plan(op, a, b);
    }, quest);
    await page.click('.power-ten-choices button[data-value="' +
      plan.distance + '"]', { force: true });
    await page.waitForFunction(() =>
      document.querySelector('.power-ten') &&
      document.querySelector('.power-ten').dataset.stage === '1' &&
      document.querySelectorAll('.power-ten-choices button').length > 0,
      null, { timeout: 120000 });
    await page.click('.power-ten-choices button[data-value="' +
      plan.remainder + '"]', { force: true });
    await page.waitForFunction(() =>
      document.querySelector('.power-ten') &&
      document.querySelector('.power-ten').classList
        .contains('power-ten-complete'),
      null, { timeout: 120000 });
    await readLatency(page, 'power-lesson-' +
      (quest === 'addition' ? 'add' : 'sub') + ' (end to end)', false);
  } finally { await ctx.close(); }
}

if (require.main === module) {
  runScenarios(scenarios, SHOTS, 'floor budget');
}
module.exports = { scenarios };
