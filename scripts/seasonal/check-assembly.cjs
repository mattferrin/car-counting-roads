'use strict';
// Exercise the actual pinned tools in the unprivileged verify job. Use
// HEAD in both positions to catch slice isolation errors before promotion.
// No real operator details, production code execution or publishable output.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { verifyArtifact } = require('../assemble-pages.cjs');
const root = path.resolve(__dirname, '../..');
const pages = ['index', 'games', 'addition-quest', 'cancellation-quest',
  'free-play', 'install'];

function checkWiring(read, staging) {
  // Parse as inert HTML. No snapshot script execution or resource loading.
  // Source order only guarantees execution order for deferred classic scripts.
  const { JSDOM } = require('jsdom');
  const candidate = staging === undefined;
  if (candidate) {
    const packs = JSON.parse(read('seasonal-packs.json'));
    assert(Array.isArray(packs) && packs.includes('christmas'), 'Missing Christmas pack');
  }
  for (const name of staging ? [...pages, 'dev-config'] : pages) {
    const raw = read(name + '.html');
    const html = candidate ? raw.replace('<!--seasonal-assets-->', '<meta data-seasonal-placeholder>') : raw;
    const doc = JSDOM.fragment(html);
    const scripts = [...doc.querySelectorAll('script[src]')].filter(s => !s.closest('noscript'));
    function position(file) {
      const matches = scripts.filter(s => s.getAttribute('src').split('?')[0] === file);
      assert.equal(matches.length, 1, name + ': expected one ' + file);
      const [script] = matches;
      assert(script.hasAttribute('defer') && !script.hasAttribute('async') &&
        !script.hasAttribute('nomodule') && !script.getAttribute('type'),
        name + ': expected deferred classic script ' + file);
      return scripts.indexOf(script);
    }
    const calendar = position('seasonal-calendar.js');
    const loader = position('holiday-effects.js');
    assert(calendar < loader, name + ': calendar must precede loader');
    if (name === 'dev-config') assert(doc.querySelector('form#seasonal-form'), 'Missing test clock form');
    else assert(position('little-treasures-registry.js') < loader, name + ': registry must precede loader');
    if (candidate) {
      const marker = doc.querySelector('meta[data-seasonal-placeholder]');
      assert(marker && !marker.closest('noscript') &&
        (marker.compareDocumentPosition(scripts[calendar]) & marker.DOCUMENT_POSITION_FOLLOWING),
        name + ': missing or misplaced seasonal assets');
      continue;
    }
    if (staging) assert(position('seasonal-clock.js') < calendar, name + ': wrong clock order');
    else assert(!raw.includes('seasonal-clock.js'), name + ': test clock in production');
    if (name === 'index') assert(!doc.querySelector('a[href="dev-config.html"]'),
      'index: the dev-config preview is never linked from a served page (no Seasonal clock in Parental settings)');
    assert(!html.includes('<!--seasonal-assets-->'), 'Unexpanded pack marker on ' + name);
    for (const kind of ['style', 'sprite', 'effects']) {
      const tags = doc.querySelectorAll('meta[data-pack="christmas"][data-kind="' + kind + '"]');
      assert.equal(tags.length, 1, name + ': expected one Christmas ' + kind);
    }
  }
}

function checkAssembly(tooling, sha) {
  assert(/^[0-9a-f]{40}$/.test(sha));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seasonal-check-'));
  const out = path.join(dir, 'site');
  try {
    execFileSync(process.execPath, [path.resolve(tooling, 'assemble-pages.cjs'),
      '--prod', root, '--test', root, '--prod-sha', sha, '--test-sha', sha, '--out', out]);
    for (const staging of [false, true]) {
      const slice = staging ? path.join(out, 'test') : out;
      for (const file of ['seasonal-clock.js', 'dev-config.html', 'error-trap.js']) {
        assert.equal(fs.existsSync(path.join(slice, file)), staging,
          'Pinned assembler produced incorrect slice for ' + file);
      }
      checkWiring(file => fs.readFileSync(path.join(slice, file), 'utf8'), staging);
    }
    // Compare against the current source contract, including all hashes,
    // integrity descriptors and the exact allowlist of test files.
    verifyArtifact(out, { prod: root, test: root }, { prod: sha, test: sha });
    execFileSync(process.execPath, [path.resolve(tooling, 'deployment/validate-artifact.cjs'), out],
      { env: { GITHUB_SHA: sha, EXPECTED_PROD_SHA: sha } });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
if (require.main === module) {
  checkAssembly(process.argv[2], process.env.GITHUB_SHA);
  console.log('Pinned assembler and validator passed both seasonal slices.');
}
module.exports = { checkWiring, checkAssembly };
