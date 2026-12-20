'use strict';
/* Real-browser transfer-framing regression (17 + 7, split 3 then 4).
 *
 * NOT part of the CI suite (Actions installs jsdom only; the pure
 * scroll-delta math is covered in quest-geometry.test.cjs). Run
 * locally where playwright-core and a Chromium build are available:
 *
 *   node scripts/transfer-framing.cjs [scenario ...]
 *
 * At 375x667 the ordinary first move used to push its source
 * mermaids below the fold (preview layout shifts the source grid
 * down; no framing scroll ran), and the Power first transfer
 * landed at the very top edge with its arc above the viewport.
 * Both transfers, ordinary and Power, must keep every moving
 * object in the viewport for (nearly) every sampled frame.
 * Screenshots land in $TRANSFER_SHOTS or /tmp/transfer-framing.
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_CORE ||
  '/home/hatch/workspace/counting-worlds/pw/node_modules/playwright-core');
const { seedQuest } = require('../quest-test-harness.cjs');

const REPO = path.join(__dirname, '..');
const SHOTS = process.env.TRANSFER_SHOTS || '/tmp/transfer-framing';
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

function seed(kind, theme) {
  const store = { local: {}, session: {} };
  const fake = { location: { search: '' },
    localStorage: { setItem: (k, v) => { store.local[k] = v; } },
    sessionStorage: { setItem: (k, v) => { store.session[k] = v; } } };
  seedQuest(fake, { path: '/test/', quest: 'addition', theme,
    range: { lower: 0, upper: 100 }, independentAnswers: true,
    active: { kind, operation: 'addition', a: 17, b: 7, mode: null } });
  store.local['aq-sound'] = 'off';
  return store;
}

/* Sample every animation frame: moving-object centres in view. */
const SAMPLER = `(() => {
  window.__frame = { total: 0, inView: 0, worstTop: 1e9, worstBottom: -1e9,
    segments: [], cur: null };
  function sample() {
    const f = window.__frame;
    const objs = [...document.querySelectorAll('.flying .obj')];
    if (objs.length) {
      if (!f.cur) f.cur = { total: 0, inView: 0 };
      for (const o of objs) {
        const r = o.getBoundingClientRect();
        const cy = r.top + r.height / 2;
        f.total++; f.cur.total++;
        if (cy >= 0 && cy <= innerHeight) { f.inView++; f.cur.inView++; }
        f.worstTop = Math.min(f.worstTop, r.top);
        f.worstBottom = Math.max(f.worstBottom, r.bottom);
      }
    } else if (f.cur) { f.segments.push(f.cur); f.cur = null; }
    requestAnimationFrame(sample);
  }
  requestAnimationFrame(sample);
})()`;

async function run(browser, base, label, kind, opts = {}) {
  const ctx = await browser.newContext({
    viewport: { width: opts.width || 375, height: opts.height || 667 },
    deviceScaleFactor: 2, hasTouch: true, isMobile: true,
    reducedMotion: opts.reduced ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const s = seed(kind, opts.theme || 'mermaids');
  await page.addInitScript(({ local, session }) => {
    for (const [k, v] of Object.entries(local)) localStorage.setItem(k, v);
    for (const [k, v] of Object.entries(session)) sessionStorage.setItem(k, v);
  }, s);
  await page.goto(`${base}/test/addition-quest.html?theme=${opts.theme || 'mermaids'}`,
    { waitUntil: 'load' });
  await page.waitForTimeout(1200);
  await page.evaluate(SAMPLER);
  for (const ans of [3, 4]) {
    await page.waitForFunction(a => {
      const btns = [...document.querySelectorAll('button')]
        .filter(e => !e.disabled && e.getBoundingClientRect().width > 0);
      const m = btns.find(e => e.dataset.choiceK === String(a)) ||
        btns.find(e => e.closest('.power-ten-choices') &&
          e.textContent.trim() === String(a));
      if (!m) return false;
      m.scrollIntoView({ block: 'center' });
      return true;
    }, ans, { timeout: 30000 });
    await page.waitForTimeout(300);
    await page.evaluate(a => {
      const btns = [...document.querySelectorAll('button')]
        .filter(e => !e.disabled && e.getBoundingClientRect().width > 0);
      const m = btns.find(e => e.dataset.choiceK === String(a)) ||
        btns.find(e => e.closest('.power-ten-choices') &&
          e.textContent.trim() === String(a));
      m.click();
    }, ans);
    await page.waitForTimeout(1600);
    await page.screenshot({ path: path.join(SHOTS, `${label}-move${ans}.png`) });
    await page.waitForFunction(() =>
      document.querySelectorAll('.flying').length === 0 &&
      ['ready', 'complete'].includes(document.body.dataset.phase),
      null, { timeout: 90000 });
    await page.waitForTimeout(400);
  }
  const frame = await page.evaluate(() => window.__frame);
  const settled = await page.evaluate(() => ({
    phase: document.body.dataset.phase,
    destObjs: document.querySelectorAll('.quantities .grid')[0]
      .querySelectorAll('.obj').length }));
  const result = { label, kind, ...opts, errors, settled,
    total: frame.total, inView: frame.inView,
    ratio: frame.total ? +(frame.inView / frame.total).toFixed(3) : 0,
    segments: frame.segments.map(sg =>
      +(sg.inView / Math.max(1, sg.total)).toFixed(3)),
    worstTop: Math.round(frame.worstTop),
    worstBottom: Math.round(frame.worstBottom) };
  console.log(JSON.stringify(result));
  await ctx.close();
  const bad = [];
  if (errors.length) bad.push('page errors ' + errors.join(';'));
  if (!opts.reduced && frame.total === 0) bad.push('no flying objects sampled');
  if (result.ratio < 0.98) {
    bad.push(`moving objects in view only ${result.ratio} of frames`);
  }
  if (settled.destObjs !== 24) bad.push(`destination holds ${settled.destObjs}, want 24`);
  if (bad.length) throw new Error(label + ': ' + bad.join(', '));
  return result;
}

const SCENARIOS = {
  'ord-375': (br, base) => run(br, base, 'ord-375', 'ordinary'),
  'power-375': (br, base) => run(br, base, 'power-375', 'power'),
  'ord-375-cars': (br, base) =>
    run(br, base, 'ord-375-cars', 'ordinary', { theme: 'cars' }),
  'ord-390': (br, base) =>
    run(br, base, 'ord-390', 'ordinary', { width: 390, height: 844 }),
  'power-390': (br, base) =>
    run(br, base, 'power-390', 'power', { width: 390, height: 844 }),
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
    args: ['--autoplay-policy=no-user-gesture-required'] });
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
    : `All ${names.length} transfer-framing scenarios passed; shots in ${SHOTS}`);
  process.exitCode = failed ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
