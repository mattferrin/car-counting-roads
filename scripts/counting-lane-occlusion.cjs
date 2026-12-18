'use strict';
/* Real-browser counting-lane occlusion regression.
 *
 * NOT part of the CI suite (Actions installs jsdom only; the
 * deterministic stacking/geometry audit is
 * counting-lane-occlusion.test.cjs). Run locally where
 * playwright-core and a Chromium build are available:
 *
 *   PLAYWRIGHT_CORE=/path/to/playwright-core \
 *   CHROMIUM=/path/to/chrome-headless-shell \
 *   node scripts/counting-lane-occlusion.cjs [scenario ...]
 *
 * Defaults try the workspace install used by the redesign harness.
 * Screenshots land in $OCCLUSION_SHOTS or /tmp/counting-lane-occlusion.
 *
 * Method: seed a committed exercise (quest-test-harness storage),
 * drive real moves with sound off, and at EVERY animation frame
 * sample lane math elements (trail cells, bracket + label, arrow)
 * with elementFromPoint. Overlays carry pointer-events:none, so
 * the sampler temporarily re-enables pointer events on them —
 * hit-testing only, paint order is untouched. A frame fails if
 * the topmost element at a sampled lane point is a moving or
 * decorative overlay (flying/signal/dest-ring/trail/burst/
 * arrival-burst/shockwave/holiday-burst). Post-solve celebration
 * layers (stars, chest, answer flyer) are intentionally above the
 * board and excluded. Also asserts: no horizontal clipping of
 * lanes/corridor/seam, lane horizontal geometry stable (vertical
 * movement from garage/trail row growth and corridor expansion is
 * intended layout, reported as topLaneShift), no page errors.
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_CORE ||
  '/home/hatch/workspace/counting-worlds/pw/node_modules/playwright-core');
const { seedQuest } = require('../quest-test-harness.cjs');

const REPO = path.join(__dirname, '..');
const SHOTS = process.env.OCCLUSION_SHOTS || '/tmp/counting-lane-occlusion';
const MIME = { '.html': 'text/html', '.js': 'text/javascript',
  '.css': 'text/css', '.mp3': 'audio/mpeg', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.json': 'application/json' };

function serve() {
  return new Promise(resolve => {
    const server = http.createServer((req, res) => {
      const p = decodeURIComponent(new URL(req.url, 'http://x').pathname)
        .replace(/^\/(test|ayan|aliya)\//, '/');
      const file = path.join(REPO, p);
      if (!file.startsWith(REPO) || !fs.existsSync(file) ||
          fs.statSync(file).isDirectory()) {
        res.writeHead(404); res.end(); return;
      }
      res.writeHead(200, { 'Content-Type':
        MIME[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

function seedEntries(quest, a, b) {
  const store = { local: {}, session: {} };
  const fake = {
    localStorage: { setItem: (k, v) => { store.local[k] = v; } },
    sessionStorage: { setItem: (k, v) => { store.session[k] = v; } },
  };
  seedQuest(fake, { path: '/test/', quest,
    range: { lower: 0, upper: 100 }, independentAnswers: true,
    active: { operation: quest, a, b, mode: null } });
  return store;
}

async function open(browser, base, quest, a, b, opts = {}) {
  const ctx = await browser.newContext({
    viewport: { width: opts.width || 390, height: opts.height || 844 },
    deviceScaleFactor: 2,
    reducedMotion: opts.reduced ? 'reduce' : 'no-preference',
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const seed = seedEntries(quest, a, b);
  await page.addInitScript(({ local, session }) => {
    for (const [k, v] of Object.entries(local)) localStorage.setItem(k, v);
    for (const [k, v] of Object.entries(session)) sessionStorage.setItem(k, v);
    localStorage.setItem('aq-sound', 'off');
    localStorage.setItem('cq-sound', 'off');
  }, seed);
  await page.goto(`${base}/test/${quest}-quest.html?theme=${opts.theme || 'cars'}`,
    { waitUntil: 'load' });
  await page.waitForSelector('.choice-btn', { timeout: 15000, state: 'attached' });
  await page.waitForTimeout(600);
  const normal = page.locator('#mode-normal');
  if (await normal.isVisible().catch(() => false)) {
    await normal.click({ force: true });
    await page.waitForTimeout(500);
  }
  return { ctx, page, errors };
}

const SAMPLER = `(() => {
  const st = document.createElement('style');
  st.textContent = '.flying,.signal,.dest-ring,.trail,.burst,' +
    '.arrival-burst,.shockwave,.holiday-burst' +
    '{pointer-events:auto !important}';
  document.head.appendChild(st);
  window.__occ = { frames: 0, flyingFrames: 0, maxCovered: 0,
    events: [], maxOverlapArea: 0, clip: [] };
  const OVERLAY = '.flying,.signal,.dest-ring,.trail,.burst,' +
    '.arrival-burst,.shockwave,.holiday-burst';
  function sample() {
    const o = window.__occ; o.frames++;
    const ov = [...document.querySelectorAll(OVERLAY)]
      .filter(e => { const r = e.getBoundingClientRect();
        return r.width > 0 && r.height > 0; });
    if (ov.some(e => e.classList.contains('flying'))) o.flyingFrames++;
    let covered = 0; const hits = [];
    const laneEls = [...document.querySelectorAll(
      '.count-lane .count-cell, .count-lane .count-bracket,' +
      ' .count-lane .count-bracket b, .count-lane .count-arrow')]
      .filter(e => e.getBoundingClientRect().width > 0);
    for (const el of laneEls) {
      const r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) continue;
      for (const [fx, fy] of [[.5,.5],[.25,.5],[.75,.5],[.5,.25],[.5,.75]]) {
        const x = r.left + r.width * fx, y = r.top + r.height * fy;
        const top = document.elementFromPoint(x, y);
        if (top && !top.closest('.count-lane') && top.closest(OVERLAY)) {
          covered++;
          hits.push({ lane: el.textContent.trim().slice(0, 12),
            by: String(top.closest(OVERLAY).className),
            x: Math.round(x), y: Math.round(y) });
          break;
        }
      }
    }
    for (const f of ov) {
      const fr = f.getBoundingClientRect();
      for (const lane of document.querySelectorAll('.count-lane')) {
        const lr = lane.getBoundingClientRect();
        const ix = Math.max(0, Math.min(fr.right, lr.right) -
          Math.max(fr.left, lr.left));
        const iy = Math.max(0, Math.min(fr.bottom, lr.bottom) -
          Math.max(fr.top, lr.top));
        o.maxOverlapArea = Math.max(o.maxOverlapArea, Math.round(ix * iy));
      }
    }
    if (covered > o.maxCovered) {
      o.maxCovered = covered; o.events = hits.slice(0, 12);
    }
    for (const sel of ['#left-lane', '#right-lane',
                       '#cancel-corridor', '.quest-seam']) {
      const e = document.querySelector(sel);
      if (!e) continue;
      const r = e.getBoundingClientRect();
      if (r.width && (r.left < -1 || r.right > innerWidth + 1)) {
        o.clip.push(sel + ' x:' + Math.round(r.left) + '..' +
          Math.round(r.right) + ' vw=' + innerWidth);
      }
    }
    requestAnimationFrame(sample);
  }
  requestAnimationFrame(sample);
})()`;

async function run(browser, base, label, quest, a, b, moves, opts = {}) {
  const { ctx, page, errors } = await open(browser, base, quest, a, b, opts);
  await page.evaluate(SAMPLER);
  const topLaneDocTop = () => page.evaluate(() => {
    const r = document.querySelector('#left-lane').getBoundingClientRect();
    return { top: Math.round(r.top + scrollY),
      left: Math.round(r.left), width: Math.round(r.width) };
  });
  const before = await topLaneDocTop();
  for (let i = 0; i < moves.length; i++) {
    if (await page.evaluate(() =>
        document.body.dataset.phase === 'complete')) break;
    let k = moves[i];
    if (k === 'max') {
      k = await page.$$eval('.choice-btn:not([disabled])',
        els => Math.max(...els.filter(e => e.offsetParent !== null)
          .map(e => Number(e.dataset.choiceK))));
    }
    const btn = page.locator(
      `.choice-btn[data-choice-k="${k}"]:not([disabled])`).first();
    await btn.waitFor({ timeout: 10000 });
    await btn.click({ force: true });
    if (i === 0) {
      /* Freeze at the first frame a flight overlaps a lane. */
      const overlapped = await page.waitForFunction(() => {
        const lanes = [...document.querySelectorAll('.count-lane')];
        return [...document.querySelectorAll('.flying')].some(f => {
          const r = f.getBoundingClientRect();
          return lanes.some(l => { const q = l.getBoundingClientRect();
            return r.bottom > q.top + 6 && r.top < q.bottom - 6 &&
              r.right > q.left && r.left < q.right; });
        });
      }, null, { timeout: 30000 }).then(() => true).catch(() => false);
      if (overlapped) {
        await page.evaluate(() =>
          document.getAnimations().forEach(an => { try { an.pause(); } catch (e) {} }));
        await page.screenshot({ path: path.join(SHOTS, label + '-mid.png') });
        await page.evaluate(() =>
          document.getAnimations().forEach(an => { try { an.play(); } catch (e) {} }));
      }
    }
    await page.waitForFunction(
      () => ['ready', 'complete'].includes(document.body.dataset.phase),
      null, { timeout: 90000 });
    await page.waitForTimeout(300);
  }
  const occ = await page.evaluate(() => window.__occ);
  const after = await topLaneDocTop();
  const state = await page.evaluate(() => ({
    laneProtrusion: Math.max(...[...document.querySelectorAll('.count-lane')]
      .map(lane => {
        const l = lane.getBoundingClientRect();
        const s = lane.closest('.side').getBoundingClientRect();
        return Math.round(Math.max(s.left - l.left, l.right - s.right));
      })),
    phase: document.body.dataset.phase, scrollY: Math.round(scrollY),
    docH: document.documentElement.scrollHeight,
    lanes: [...document.querySelectorAll('.count-lane')]
      .map(e => e.textContent.replace(/\s+/g, ' ').trim()),
  }));
  await page.screenshot({ path: path.join(SHOTS, label + '-settled.png'),
    fullPage: true });
  const result = { label, quest, a, b, moves, opts,
    maxCovered: occ.maxCovered, events: occ.events,
    maxOverlapArea: occ.maxOverlapArea, flyingFrames: occ.flyingFrames,
    clip: [...new Set(occ.clip)], topLaneShift: after.top - before.top,
    laneLeftShift: after.left - before.left,
    laneWidthShift: after.width - before.width,
    ...state, errors };
  console.log(JSON.stringify(result));
  await ctx.close();
  const bad = [];
  if (result.maxCovered > 0) bad.push(`lane covered x${result.maxCovered}`);
  if (result.clip.length) bad.push('clipping ' + result.clip.join(';'));
  /* Lane left/width/top shifts are reported, not asserted: garage
   * and trail row growth, corridor expansion and the annotation
   * outer reservation legitimately move/resize the board between
   * the initial and settled states. Clipping (above) is the
   * failure condition. */
  if (errors.length) bad.push('page errors ' + errors.join(';'));
  if (!opts.reduced && result.flyingFrames === 0) {
    bad.push('no flying frames sampled (scenario did not exercise flight)');
  }
  if (!opts.reduced && result.maxOverlapArea === 0) {
    bad.push('flights never overlapped a lane (vacuous scenario)');
  }
  if (result.laneProtrusion > 1) {
    bad.push(`lane protrudes ${result.laneProtrusion}px past its panel`);
  }
  if (bad.length) throw new Error(label + ': ' + bad.join(', '));
  return result;
}

const SCENARIOS = {
  /* Acceptance core: 22 - 4, four single-unit cancellations. */
  'sub-singles': (br, base) =>
    run(br, base, 'sub-22-4-singles', 'cancellation', 22, 4, [1, 1, 1, 1]),
  'add-singles': (br, base) =>
    run(br, base, 'add-18-4-singles', 'addition', 18, 4, [1, 1, 1, 1]),
  /* Tens + corridor expansion/contraction + multiple trail rows. */
  'sub-tens': (br, base) =>
    run(br, base, 'sub-78-35-tens', 'cancellation', 78, 35, [10, 10, 10, 5]),
  /* Regrouping across a ten, mermaids. */
  'add-regroup': (br, base) =>
    run(br, base, 'add-47-3-regroup', 'addition', 47, 3, [3]),
  'sub-mermaids': (br, base) =>
    run(br, base, 'sub-43-28-mermaids', 'cancellation', 43, 28, ['max', 'max', 'max', 'max'],
      { width: 360, theme: 'mermaids' }),
  'add-mermaids': (br, base) =>
    run(br, base, 'add-96-4-mermaids', 'addition', 96, 4, [4],
      { width: 360, theme: 'mermaids' }),
  /* Narrow + short viewports (focusMeeting / corridor clipping). */
  'sub-narrow-short': (br, base) =>
    run(br, base, 'sub-78-35-320x500', 'cancellation', 78, 35, [10],
      { width: 320, height: 500 }),
  'add-narrow': (br, base) =>
    run(br, base, 'add-47-26-320', 'addition', 47, 26, [3], { width: 320 }),
  /* Reduced motion: no flight, lane still intact. */
  'add-reduced': (br, base) =>
    run(br, base, 'add-18-4-reduced', 'addition', 18, 4, [1],
      { reduced: true }),
  'sub-reduced': (br, base) =>
    run(br, base, 'sub-22-4-reduced', 'cancellation', 22, 4, [1],
      { reduced: true }),
};

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const names = process.argv.slice(2).length
    ? process.argv.slice(2) : Object.keys(SCENARIOS);
  const server = await serve();
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || process.env.HOME +
      '/.cache/ms-playwright/chromium_headless_shell-1248/' +
      'chrome-headless-shell-linux64/chrome-headless-shell',
    args: ['--autoplay-policy=no-user-gesture-required'],
  });
  let failed = 0;
  try {
    for (const name of names) {
      if (!SCENARIOS[name]) { console.error('unknown scenario', name); failed++; continue; }
      try { await SCENARIOS[name](browser, base); }
      catch (e) { failed++; console.error('FAIL', e.message); }
    }
  } finally {
    await browser.close();
    server.close();
  }
  console.log(failed ? `${failed} scenario(s) FAILED`
    : `All ${names.length} occlusion scenarios passed; shots in ${SHOTS}`);
  process.exitCode = failed ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
