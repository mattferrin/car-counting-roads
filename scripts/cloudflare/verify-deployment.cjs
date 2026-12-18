'use strict';
/**
 * Verify a published deployment against the verified site/ artifact.
 *
 *   node scripts/cloudflare/verify-deployment.cjs BASE_URL SITE_DIR [--cloudflare]
 *
 * Node >= 22. SITE_DIR must be the verified artifact for this run (the
 * shared site/ both providers publish), not a fresh checkout and not
 * the Cloudflare staging copy. BASE_URL is the site root: the
 * workers.dev URL for Cloudflare (with --cloudflare, which additionally
 * asserts the _headers/_redirects adapter behavior), or the GitHub
 * Pages URL including its repository prefix (without the flag; Pages
 * has no _headers, so no noindex/no-store assertions there).
 *
 * Per slice (production /, test /test/, ayan /ayan/, aliya /aliya/):
 * release.json identity, the slice index (including a query-bearing
 * navigation), every root HTML page byte-for-byte with its release-sha
 * identity, manifest/icon/release-check assets, one real hashed script
 * URL (query included, hash re-derived from local bytes), one sample
 * audio clip per voice, and 404 for a missing asset and a missing page.
 * Cloudflare mode also asserts: release.json Cache-Control no-store,
 * X-Robots-Tag noindex on the non-production slices (and its absence
 * on production), the slash redirect for /test, /ayan, /aliya, and
 * that the _redirects/_headers/wrangler.jsonc control files are not
 * served as assets.
 *
 * Bounded retry (3 attempts) for propagation; the cache-busting nonce
 * is regenerated per attempt so a retry cannot be answered from a
 * cached pre-propagation response. Callers hold their destination's
 * publication lock while this runs.
 */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');

const [baseArg, dir, mode] = process.argv.slice(2);
assert(baseArg && dir && (!mode || mode === '--cloudflare'),
  'Usage: node verify-deployment.cjs BASE_URL SITE_DIR [--cloudflare]');
const base = new URL(baseArg.replace(/\/+$/, '') + '/');
assert(['https:', 'http:'].includes(base.protocol), `BASE_URL must be http(s): ${baseArg}`);
const cf = mode === '--cloudflare';
const slices = [['production', ''], ['test', 'test/'], ['ayan', 'ayan/'], ['aliya', 'aliya/']];
const sha = (b) => createHash('sha256').update(b).digest('hex');
const read = (p) => fs.readFileSync(path.join(dir, p));
const exists = (p) => fs.existsSync(path.join(dir, p));
const json = (p) => JSON.parse(read(p));
const expectedHead = json('test/release.json').sha;
let nonce = Date.now();

async function get(rel, bust = true) {
  const url = new URL(rel, base);
  if (bust) url.searchParams.set('_verify', String(nonce));
  const r = await fetch(url, { redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(12000) });
  return { r, bytes: Buffer.from(await r.arrayBuffer()) };
}

async function exact(rel, local = rel, bust = true) {
  const { r, bytes } = await get(rel, bust);
  assert.equal(r.status, 200, `${rel}: HTTP ${r.status}`);
  assert.equal(sha(bytes), sha(read(local)), `${rel}: bytes differ from verified artifact`);
  return r;
}

function walk(folder, prefix = '') {
  return fs.readdirSync(folder, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : 1))
    .flatMap((e) => (e.isDirectory()
      ? walk(path.join(folder, e.name), prefix + e.name + '/')
      : [prefix + e.name]));
}

// One real versioned script reference from a deployed page: the
// assembler rewrites asset queries to ?h=<sha256[:12] of deployed
// bytes>, preserving any other parameters, so h may not be the first
// parameter. Returns [path, fullQuery] and re-derives the hash.
function hashedScript(pageRel) {
  const html = read(pageRel).toString();
  const re = /(?:src|href)=["'](?:\.\/)?([\w./-]+\.js)\?([^"']*)["']/gi;
  for (const m of html.matchAll(re)) {
    const query = m[2].replace(/&amp;/g, '&');
    const h = new URLSearchParams(query).get('h');
    if (h && /^[a-f0-9]{12}$/.test(h)) return { file: m[1], query, h };
  }
  return null;
}

async function verifySlice([env, p]) {
  const manifest = json(p + 'release.json');
  assert.equal(manifest.environment, env, `${p}release.json: environment`);
  assert.match(manifest.sha, /^[0-9a-f]{40}$/, `${p}release.json: sha`);
  assert.equal(manifest.test_sha, expectedHead, `${p}release.json: test_sha`);
  const { r: releaseRes, bytes: releaseBytes } = await get(p + 'release.json');
  assert.equal(releaseRes.status, 200, `${p}release.json: HTTP ${releaseRes.status}`);
  const live = JSON.parse(releaseBytes);
  for (const k of ['environment', 'sha', 'test_sha']) {
    assert.equal(live[k], manifest[k], `${p}release.json ${k}: live ${live[k]} != artifact ${manifest[k]}`);
  }
  if (cf) {
    assert.match(releaseRes.headers.get('cache-control') || '', /no-store/i,
      `${p}release.json: Cache-Control must contain no-store`);
  }

  // Slice index, plain and query-bearing (theme entry links carry a
  // query; the adapter rewrite must not break them).
  const index = await exact(p, p + 'index.html');
  assert.match(index.headers.get('content-type') || '', /text\/html/i, `${p}: index content-type`);
  await exact(p + '?theme=cars', p + 'index.html', false);
  if (cf && p) {
    assert.match(index.headers.get('x-robots-tag') || '', /noindex/i, `${p}: missing noindex`);
  }
  if (cf && !p) {
    assert.doesNotMatch(index.headers.get('x-robots-tag') || '', /noindex/i,
      'production index must not be noindex');
  }

  // Every root HTML page in the slice, byte-for-byte. (Subtraction
  // play is addition-play.html with an operation parameter; there is
  // no subtraction-play.html.) The six app pages must be present.
  const pages = fs.readdirSync(path.join(dir, p || '.'))
    .filter((f) => f.endsWith('.html')).sort();
  for (const required of ['index.html', 'games.html', 'addition-play.html',
    'addition-quest.html', 'cancellation-quest.html', 'cancellation-garage.html']) {
    assert(pages.includes(required), `${p}: required page ${required} missing from artifact`);
  }
  for (const page of pages) {
    const local = p + page;
    const html = read(local).toString();
    assert(html.includes(`<meta name="release-sha" content="${manifest.sha}">`),
      `${local}: wrong local page identity`);
    await exact(local, local);
  }
  if (cf && p) {
    const { r } = await get(p + 'games.html');
    assert.match(r.headers.get('x-robots-tag') || '', /noindex/i, `${p}games.html: missing noindex`);
  }

  for (const asset of ['site.webmanifest', 'app-icon-192.png', 'release-check.js']) {
    if (exists(p + asset)) await exact(p + asset);
  }

  const script = hashedScript(p + 'addition-quest.html');
  assert(script, `${p}: no hashed script reference in addition-quest.html`);
  assert.equal(script.h, sha(read(p + script.file)).slice(0, 12),
    `${p}${script.file}: ?h does not match deployed bytes`);
  await exact(`${p}${script.file}?${script.query}`, p + script.file, false);

  // Sample audio per voice. Pinned slices (1923d17) and HEAD both ship
  // audio/{boy,girl}/ with count-*/ones-*/hundreds-* clips plus a
  // hashed numbers-*.mp3 bundle; sample deterministically.
  for (const voice of ['boy', 'girl']) {
    const ap = p + 'audio/' + voice + '/';
    assert(exists(ap), `${ap}: missing from artifact`);
    const files = walk(path.join(dir, ap)).filter((f) => f.endsWith('.mp3'));
    assert(files.length > 0, `${ap}: no mp3 clips in artifact`);
    const sample = files.find((f) => f === 'count-0.mp3')
      || files.find((f) => /^numbers-/.test(f)) || files[0];
    const a = await exact(ap + sample);
    assert.match(a.headers.get('content-type') || '', /audio\//i, `${ap}${sample}: content-type`);
  }

  if (cf && p) {
    const { r } = await get(p.slice(0, -1), false);
    assert([301, 302, 307, 308].includes(r.status), `${p}: missing slash redirect (HTTP ${r.status})`);
    assert.equal(new URL(r.headers.get('location'), base).pathname, new URL(p, base).pathname,
      `${p}: slash redirect target`);
  }

  const { r: missingAsset } = await get(p + '__mathachoo_missing_asset__.js');
  assert.equal(missingAsset.status, 404, `${p} missing asset: HTTP ${missingAsset.status}, want 404`);
  const { r: missingPage } = await get(p + '__mathachoo_missing_page__.html');
  assert.equal(missingPage.status, 404, `${p} missing page: HTTP ${missingPage.status}, want 404`);
  console.log(`${env}: ${manifest.sha} verified`);
}

(async () => {
  let last;
  for (let i = 0; i < 3; i++) {
    try {
      nonce = Date.now() + i;
      const results = await Promise.allSettled(slices.map(verifySlice));
      const failure = results.find((x) => x.status === 'rejected');
      if (failure) throw failure.reason;
      if (cf) {
        for (const control of ['_redirects', '_headers', 'wrangler.jsonc']) {
          const { r } = await get(control);
          assert.equal(r.status, 404, `${control} must not be served (HTTP ${r.status})`);
        }
      }
      console.log('Deployment verified');
      return;
    } catch (e) {
      last = e;
      if (i < 2) await new Promise((r) => setTimeout(r, 3000 * (i + 1)));
    }
  }
  throw last;
})().catch((e) => { console.error(e); process.exitCode = 1; });
