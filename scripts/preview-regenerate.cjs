'use strict';
/* Regenerate the Quest Preview scenario catalog's golden links
 * from REAL app execution — the snapshot-update path for the
 * state-link system. Run after an intentional link-format change
 * (or any change to the planning/seeding machinery) and review
 * the resulting diff like a snapshot update:
 *
 *   NODE_PATH=/tmp/jsdom-deps/node_modules node scripts/preview-regenerate.cjs
 *
 * For each scenario it replays the action script through the
 * real app (verify path), recaptures the golden link, then loads
 * that link (fast path) and records the resulting state/screen
 * as the scenario's expectation. It rewrites preview-catalog.json
 * and the generated scenario list in scripts/seasonal/dev-config.html
 * (between the preview-links markers) from the same catalog, so
 * the index page can never drift from the fixtures. */
const fs = require('node:fs');
const path = require('node:path');
const drive = require('../preview-scenario-drive.cjs');

const ROOT = path.join(__dirname, '..');
const CATALOG = path.join(ROOT, 'preview-catalog.json');
const PAGE = path.join(ROOT, 'scripts', 'seasonal', 'dev-config.html');

(async () => {
  const scenarios = [];
  for (const scenario of drive.SCENARIOS) {
    const verified = await drive.runActions(scenario);
    if (verified.fragment === null) {
      throw new Error(scenario.id + ': action script produced no capturable state');
    }
    const loaded = await drive.loadGolden(scenario, verified.fragment);
    try {
      const journey = (loaded.records.session && loaded.records.session.journey) || {};
      const power = journey.active && journey.active.kind === 'power'
        ? journey.active
        : journey.obligation && journey.obligation.kind === 'power'
          ? journey.obligation : null;
      const expect = scenario.kind === 'reset'
        ? { kind: 'reset' }
        : { kind: 'power', operation: scenario.operation,
            problem: power && power.problem
              ? { a: power.problem.a, b: power.problem.b }
              : power ? { a: power.a, b: power.b } : null,
            transfer: journey.obligation && journey.obligation.transfer
              ? { a: journey.obligation.transfer.a, b: journey.obligation.transfer.b }
              : null,
            powerPanel: loaded.powerPanel };
      scenarios.push({ id: scenario.id, page: scenario.page,
        golden: verified.fragment, expect });
      console.log(scenario.id + ': ' + (verified.fragment || '(empty link)'));
    } finally { loaded.game.close(); }
  }
  const catalog = { version: 1, scenarios, preexisting: drive.PREEXISTING };
  fs.writeFileSync(CATALOG, JSON.stringify(catalog, null, 2) + '\n');
  const html = fs.readFileSync(PAGE, 'utf8');
  const block = drive.renderLinksHtml(catalog);
  const replaced = html.replace(
    /<!--preview-links:start-->[\s\S]*<!--preview-links:end-->/,
    '<!--preview-links:start-->\n' + block + '\n<!--preview-links:end-->');
  if (replaced === html && !html.includes(block)) {
    throw new Error('dev-config.html: preview-links markers not found');
  }
  fs.writeFileSync(PAGE, replaced);
  console.log('wrote preview-catalog.json and dev-config.html scenario list');
})().catch((e) => { console.error(e); process.exit(1); });
