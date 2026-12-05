/* NODE_PATH=/tmp/cq-test-deps/node_modules node environment.test.cjs
 * Environments: the canonical pages render Classic E everywhere except
 * under /aliya/, where a small runtime branch swaps in Aliya's Berry Star
 * (the SVG symbols and the theme button) before any game script runs.
 * /test/ is pure staging and renders exactly like production. Titles carry
 * no environment marker anywhere. Each page is booted with only its inline
 * scripts running (jsdom never loads the external scripts without
 * resources:'usable'), so this is the page exactly as it first paints.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const PAGES = ['index.html', 'addition-quest.html', 'cancellation-quest.html', 'cancellation-garage.html'];
const ENVS = [
  { path: '', mermaid: 'classic-e-mermaid.png', label: 'production' },
  { path: '/test', mermaid: 'classic-e-mermaid.png', label: 'test' },
  { path: '/aliya', mermaid: 'berry-star.png', label: 'aliya' },
];

function boot(page, envPath, query = '') {
  const html = fs.readFileSync(path.join(__dirname, page), 'utf8');
  const dom = new JSDOM(html, {
    url: `https://example.test${envPath}/${page}${query}`,
    runScripts: 'dangerously',
  });
  return dom;
}

function mermaidRefs(d) {
  const hrefs = [...d.querySelectorAll('image')].map((el) => el.getAttribute('href'));
  const srcs = [...d.querySelectorAll('img')].map((el) => el.getAttribute('src'));
  return [...hrefs, ...srcs].filter((ref) => ref && (ref.includes('mermaid.png') || ref.includes('berry-star.png')));
}

(async () => {
  let checks = 0;
  for (const page of PAGES) {
    for (const env of ENVS) {
      const dom = boot(page, env.path);
      const d = dom.window.document;
      const refs = mermaidRefs(d);
      assert(refs.length >= 3, `${page} ${env.label}: expected mermaid refs, found ${refs.length}`);
      assert(refs.every((ref) => ref.includes(env.mermaid)),
        `${page} ${env.label}: every mermaid ref is ${env.mermaid}, got ${refs.join(', ')}`);
      assert(!d.title.includes('(Test)'), `${page} ${env.label}: title carries no (Test) marker`);
      checks++;
      dom.window.close();
    }
  }

  // The merged first-paint script still applies the visit's theme at /aliya/.
  for (const game of ['addition', 'cancellation']) {
    const dom = boot(`${game}-quest.html`, '/aliya', '?theme=mermaids&a=47&b=26');
    const d = dom.window.document;
    assert.equal(d.body.dataset.theme, 'mermaids', `${game}: first-paint theme follows ?theme= at /aliya/`);
    assert.equal(d.querySelector('#mode-picker').hidden, false, `${game}: picker visible on first paint at /aliya/`);
    assert(d.querySelector('#mode-normal-name').textContent.includes('See the mermaids'),
      `${game}: first-paint picker names the mermaids at /aliya/`);
    checks++;
    dom.window.close();
  }

  console.log(`Environments: ${checks} checks passed; Classic E at / and /test/, Berry Star at /aliya/, no (Test) titles.`);
})().catch((e) => { console.error(e); process.exitCode = 1; });
