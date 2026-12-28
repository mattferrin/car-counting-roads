'use strict';
/* Shared rig for the local real-browser playtest scripts
 * (transfer-framing.cjs, counting-lane-occlusion.cjs,
 * preview-playtest.cjs).
 *
 * NOT part of the CI suite: these scripts run locally only, where
 * playwright-core and a Chromium build are available. This module
 * holds the parts the scripts had byte-identical copies of — the
 * static file server for the repo tree, the Chromium launch, the
 * scenario runner, and the setItem-only storage fake used to seed
 * a committed quest exercise via quest-test-harness.cjs (the
 * sharing precedent both scripts already followed for seedQuest).
 * Each script keeps its own scenarios, samplers and seed records.
 *
 * Runtime-error capture (error-capture strategy part 1, 2026-12-27):
 * runScenarios attaches pageerror and console-error listeners to
 * every page created from the launched browser (via newContext or
 * newPage), tagged with the running scenario. A scenario whose
 * pages produced any runtime error is reported and counted as
 * FAILED even if its own assertions passed — the real-browser
 * counterpart of the suite gate in scripts/error-capture-preload.cjs.
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_CORE ||
  '/home/hatch/workspace/counting-worlds/pw/node_modules/playwright-core');
const { seedQuest } = require('../quest-test-harness.cjs');

const REPO = path.join(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript',
  '.css': 'text/css', '.mp3': 'audio/mpeg', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.json': 'application/json' };

function serve() {
  return new Promise(resolve => {
    const server = http.createServer((req, res) => {
      const p = decodeURIComponent(new URL(req.url, 'http://x').pathname)
        .replace(/^\/test\//, '/');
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

function launchChromium() {
  return chromium.launch({
    executablePath: process.env.CHROMIUM || process.env.HOME +
      '/.cache/ms-playwright/chromium_headless_shell-1248/' +
      'chrome-headless-shell-linux64/chrome-headless-shell',
    args: ['--autoplay-policy=no-user-gesture-required'] });
}

/* Seed one committed exercise into a plain { local, session }
 * store. The seeded record (the seedQuest options, including its
 * active exercise) is the caller's declared parameter; the fake
 * is the setItem-only superset both scripts used (location is
 * included because seedQuest reads location.search when a record
 * carries no theme). Returns the filled store. */
function seedStore(seedRecord) {
  const store = { local: {}, session: {} };
  const fake = { location: { search: '' },
    localStorage: { setItem: (k, v) => { store.local[k] = v; } },
    sessionStorage: { setItem: (k, v) => { store.session[k] = v; } } };
  seedQuest(fake, seedRecord);
  return store;
}

/* Run the named scenarios (default: all) against a fresh server
 * and browser. `shots` is the caller's screenshot directory
 * (resolved by the caller from its own env var / default) and
 * `label` is the noun in the final pass line, e.g.
 * "All 5 transfer-framing scenarios passed; shots in …". */
async function runScenarios(scenarios, shots, label) {
  fs.mkdirSync(shots, { recursive: true });
  const names = process.argv.slice(2).length
    ? process.argv.slice(2) : Object.keys(scenarios);
  const server = await serve();
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await launchChromium();
  /* Runtime-error capture: every page created from this browser
   * (through a context or directly) reports pageerror and console
   * errors, tagged with the scenario running when it was created. */
  const pageErrors = [];
  let currentScenario = null;
  const attachPageCapture = (page, scenario) => {
    if (page.__errorCaptureAttached) return;
    page.__errorCaptureAttached = true;
    page.on('pageerror', (err) => pageErrors.push(
      { scenario, kind: 'pageerror', text: (err && err.stack) || String(err) }));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        pageErrors.push({ scenario, kind: 'console', text: msg.text() });
      }
    });
  };
  const originalNewContext = browser.newContext.bind(browser);
  browser.newContext = async (...args) => {
    const context = await originalNewContext(...args);
    context.on('page', (page) => attachPageCapture(page, currentScenario));
    return context;
  };
  const originalNewPage = browser.newPage.bind(browser);
  browser.newPage = async (...args) => {
    const page = await originalNewPage(...args);
    attachPageCapture(page, currentScenario);
    return page;
  };
  let failed = 0;
  const failedNames = new Set();
  try {
    for (const name of names) {
      if (!scenarios[name]) { console.error('unknown scenario', name); failed++; failedNames.add(name); continue; }
      currentScenario = name;
      try { await scenarios[name](browser, base); }
      catch (e) { failed++; failedNames.add(name); console.error('FAIL', e.message); }
    }
  } finally {
    currentScenario = null;
    await browser.close();
    server.close();
  }
  for (const entry of pageErrors) {
    console.error(`[error-capture] scenario '${entry.scenario}': [${entry.kind}] ${entry.text}`);
  }
  const errorOnlyFailures = [...new Set(pageErrors.map((e) => e.scenario))]
    .filter((name) => !failedNames.has(name)).length;
  failed += errorOnlyFailures;
  console.log(failed ? `${failed} scenario(s) FAILED`
    : `All ${names.length} ${label} scenarios passed; shots in ${shots}`);
  process.exitCode = failed ? 1 : 0;
}

module.exports = { serve, launchChromium, runScenarios, seedStore };
