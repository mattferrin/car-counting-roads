#!/usr/bin/env node
/* Resize-loop playtest (error precision, 2026-12-31): the
 * real-browser pin for the /test/ error trap's watcher naming.
 * The jsdom suites cannot produce a real ResizeObserver loop
 * (no layout), so this drives headless Chromium against the
 * repo tree served the way the assembler serves /test/ — the
 * trap tag and release-sha meta injected after <head>, the trap
 * bytes served from scripts/seasonal/error-trap.js.
 *
 * Two halves, on the inverse-pair page where the device error
 * fired (iPhone, 2026-12-31):
 *   1. Play a pair through its stage change and assert the trap
 *      log stays free of ResizeObserver loop errors — the
 *      inverse-layout fix, end to end.
 *   2. Deliberately provoke a loop through the named registry
 *      (a watcher whose callback grows its own target on every
 *      notification) and assert the trap entry NAMES the guilty
 *      watcher — the precision the bundle exists for.
 * Local only (like the other playtests); not a CI suite.
 * Shots land in $RESIZE_SHOTS or /tmp/resize-loop-playtest. */
const fs = require('fs');
const http = require('http');
const path = require('path');
const { launchChromium } = require('./playtest-rig.cjs');

const REPO = path.join(__dirname, '..');
const SHOTS = process.env.RESIZE_SHOTS || '/tmp/resize-loop-playtest';
const MIME = { '.html': 'text/html', '.js': 'text/javascript',
  '.css': 'text/css', '.mp3': 'audio/mpeg', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.json': 'application/json' };
const FAKE_SHA = '0123456789abcdef0123456789abcdef01234567';

function assert(cond, msg) { if (!cond) throw new Error(msg); }

function serve() {
  return new Promise(resolve => {
    const server = http.createServer((req, res) => {
      const p = decodeURIComponent(new URL(req.url, 'http://x').pathname)
        .replace(/^\/test\//, '/');
      let file = path.join(REPO, p);
      if (p === '/error-trap.js') {
        file = path.join(REPO, 'scripts', 'seasonal', 'error-trap.js');
      }
      if (!file.startsWith(REPO) || !fs.existsSync(file) ||
          fs.statSync(file).isDirectory()) {
        res.writeHead(404); res.end(); return;
      }
      if (file.endsWith('.html')) {
        let html = fs.readFileSync(file, 'utf8');
        const inject = '<meta name="release-sha" content="' + FAKE_SHA + '">' +
          '\n<script src="error-trap.js"></script>';
        html = html.replace(/<head(\s[^>]*)?>/i,
          (m) => m + '\n' + inject);
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(html);
        return;
      }
      res.writeHead(200, { 'Content-Type':
        MIME[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function trapLog(page) {
  return page.evaluate(() => {
    try {
      return JSON.parse(
        localStorage.getItem('mathachoo:/test/:errorTrapLog') || '[]');
    } catch (_) { return []; }
  });
}

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const server = await serve();
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await launchChromium();
  try {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 }, deviceScaleFactor: 3,
      hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    await page.goto(base + '/test/addition-quest.html#v=1&kind=inverse&op=add',
      { waitUntil: 'load' });
    await page.waitForSelector('.quantities.iv-board', { timeout: 30000 });
    await page.waitForFunction(
      () => window.ResizeObservers && window.ResizeObservers.snapshot()
        .observers.some((r) => r.name === 'inverse-layout'),
      null, { timeout: 15000 });

    /* Half 1: play the pair's first stage and cross the stage
     * change — the device error's moment. */
    const deadline = Date.now() + 170000;
    let crossed = false;
    while (Date.now() < deadline) {
      const s = await page.evaluate(() => {
        const board = document.querySelector('.quantities');
        const next = document.querySelector('#new-mystery');
        const nextVisible = !!next && next.offsetParent !== null &&
          !next.disabled;
        return {
          phase: document.body.dataset.phase || '',
          stage: board ? board.dataset.inverseStage || '' : '',
          canChoose: !!document.querySelector('[data-choice-k="1"]'),
          nextVisible
        };
      });
      if (s.stage === '2' && s.phase === 'ready') { crossed = true; break; }
      if (s.nextVisible) {
        await page.evaluate(
          () => document.querySelector('#new-mystery').click());
      } else if (s.canChoose && s.phase === 'ready') {
        await page.evaluate(
          () => document.querySelector('[data-choice-k="1"]').click());
      }
      await sleep(400);
    }
    assert(crossed, 'the pair never crossed its stage change');
    await sleep(1500);
    let log = await trapLog(page);
    const loopEntries = log.filter((e) => /ResizeObserver loop/.test(e.msg));
    assert(loopEntries.length === 0,
      'the stage change logged a ResizeObserver loop error: ' +
        JSON.stringify(loopEntries[0] || null));
    console.log('half 1 passed: inverse stage change is trap-clean');

    /* Half 2: provoke a real loop through the registry and
     * require the trap to name the guilty watcher. */
    await page.evaluate(() => {
      const div = document.createElement('div');
      div.style.cssText = 'position:fixed;left:0;top:0;width:40px;' +
        'height:40px;z-index:1;';
      document.body.appendChild(div);
      let n = 40;
      const watcher = window.ResizeObservers.create('playtest-loop', () => {
        n += 1;
        div.style.height = n + 'px';
      });
      watcher.observe(div);
      window.__playtestLoop = { watcher, div };
    });
    let named = null;
    const until = Date.now() + 30000;
    while (Date.now() < until && !named) {
      log = await trapLog(page);
      named = log.find((e) => /ResizeObserver loop/.test(e.msg) &&
        e.watchers && e.watchers.lastFired === 'playtest-loop') || null;
      if (!named) await sleep(500);
    }
    assert(named,
      'no trap entry named playtest-loop; log tail: ' +
        JSON.stringify(log.slice(-2)));
    const guilty = named.watchers.observers
      .find((w) => w.name === 'playtest-loop');
    assert(guilty && guilty.calls >= 1,
      'the guilty watcher shows its firing count: ' + JSON.stringify(guilty));
    assert(named.crumb && Array.isArray(named.crumb.view),
      'the entry carries its state breadcrumb');
    console.log('half 2 passed: the trap named the guilty watcher ' +
      '(playtest-loop, ×' + guilty.calls + ')');
    await page.evaluate(() => {
      window.__playtestLoop.watcher.disconnect();
      window.__playtestLoop.div.remove();
    });
    const badge = await page.$('#error-trap-badge') ||
      await page.$('button[aria-label="Errors captured on this test page"]');
    if (badge) {
      await badge.click();
      await sleep(300);
      await page.screenshot({ path: path.join(SHOTS, 'trap-panel.png') });
    }
    await ctx.close();
    console.log('Resize-loop playtest passed; shots in ' + SHOTS);
  } finally {
    await browser.close();
    server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
