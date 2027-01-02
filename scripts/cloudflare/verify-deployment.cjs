'use strict';
/**
 * Verify a published deployment against the verified site/ artifact.
 *
 *   node scripts/cloudflare/verify-deployment.cjs BASE_URL SITE_DIR [--cloudflare]
 *
 * Node >= 22. SITE_DIR must be the verified artifact for this run (the
 * shared site/ both providers publish), not a fresh checkout and not
 * the Cloudflare staging copy. BASE_URL is the site root: the
 * canonical public domain https://mathachoo.com for Cloudflare (with
 * --cloudflare, which additionally asserts the _headers/_redirects
 * adapter behavior), or the GitHub Pages URL including its repository
 * prefix (without the flag; Pages has no _headers, so no
 * noindex/no-store assertions there).
 *
 * Per slice (production /, test /test/):
 * release.json identity, the slice index (including a query-bearing
 * navigation), every root HTML page byte-for-byte with its release-sha
 * identity, manifest/icon/release-check assets, one real hashed script
 * URL (query included, hash re-derived from local bytes), one sample
 * audio clip per voice, and 404 for a missing asset and a missing page.
 * Cloudflare mode also asserts: release.json Cache-Control no-store,
 * X-Robots-Tag noindex on the non-production slice (and its absence
 * on production), the slash redirect for /test, and
 * that the _redirects/_headers/wrangler.jsonc control files are not
 * served as assets. It also asserts the Option G header contract
 * per slice: the assembler-generated sw.js is present in the
 * artifact, served byte-for-byte with Cache-Control exactly
 * no-store (a joined "immutable, no-store" fails), and the one
 * real hashed script URL is served with Cache-Control exactly
 * "public, max-age=31536000, immutable" (a duplicated joined
 * value fails). The 2027-01-01 release check found sw.js 404ing
 * and ?h= assets still on the default revalidate header because
 * the deploy ran the previously pinned tooling; these assertions
 * are what catch that class live.
 *
 * Bounded retry for deployment propagation: Cloudflare documents
 * that deployment changes take time to reach every location, and
 * observed runs still served the previous release identity (or one
 * stale asset) more than ten seconds after a successful upload,
 * while the same deployment verified correctly later. The first
 * attempt runs immediately with no unconditional waiting; only a
 * failed attempt waits, with delays of 3/6/12/20/20s between six
 * attempts (61s of delay at most, failure path only). Every attempt
 * is a complete verification of both slices, so success always
 * establishes coherent release identity and byte integrity for the
 * exact artifact — a persistent mismatch, a routing failure, or a
 * superseded deployment (live identity newer than the artifact)
 * still fails after the budget is exhausted. Each failed attempt
 * logs its reason and elapsed time; the final error states that
 * live verification, not the earlier upload step, is what failed.
 * The cache-busting nonce is regenerated per attempt so a retry
 * cannot be answered from a cached pre-propagation response.
 * Callers hold their destination's publication lock while this runs.
 */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');

const slices = [['production', ''], ['test', 'test/']];
const sha = (b) => createHash('sha256').update(b).digest('hex');
// Set by main() from the command line; module scope so the slice
// verification below can share them. Requiring this file (tests)
// runs nothing.
let base;
let dir;
let cf = false;
let expectedHead;
const read = (p) => fs.readFileSync(path.join(dir, p));
const exists = (p) => fs.existsSync(path.join(dir, p));
const json = (p) => JSON.parse(read(p));
let nonce = Date.now();

const RETRY_DELAYS_MS = [3000, 6000, 12000, 20000, 20000];

// Run one complete verification attempt, retrying only on failure
// within the bounded delay budget. verifyOnce must establish the
// full result on its own; a retry never combines partial results
// from different attempts.
async function runWithRetry(verifyOnce, {
  delays = RETRY_DELAYS_MS,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  now = Date.now,
  log = console.log,
} = {}) {
  const attempts = delays.length + 1;
  const start = now();
  const elapsed = () => ((now() - start) / 1000).toFixed(1);
  let last;
  for (let i = 0; i < attempts; i++) {
    try {
      await verifyOnce(i + 1);
      log(i === 0
        ? 'Deployment verified'
        : `Deployment verified on attempt ${i + 1}/${attempts} after ${elapsed()}s`);
      return { attempts: i + 1, elapsedMs: now() - start };
    } catch (e) {
      last = e;
      const reason = String((e && e.message) || e).split('\n')[0];
      if (i < delays.length) {
        log(`verify attempt ${i + 1}/${attempts} failed after ${elapsed()}s: ${reason}; `
          + `retrying in ${delays[i] / 1000}s (deployment propagation can cause this; `
          + 'a persistent failure will still fail)');
        await sleep(delays[i]);
      }
    }
  }
  const reason = String((last && last.message) || last).split('\n')[0];
  throw new Error(
    `live verification failed after ${attempts} attempts over ${elapsed()}s: ${reason} `
    + '(upload and live verification are separate steps; this failure is in live '
    + 'delivery verification, not the upload)',
    { cause: last });
}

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

  // Every root HTML page in the slice, byte-for-byte. The four app
  // pages must be present. (The legacy separate Explore pages,
  // addition-play.html and cancellation-garage.html, were retired;
  // the unified Explore is free-play.html.)
  const pages = fs.readdirSync(path.join(dir, p || '.'))
    .filter((f) => f.endsWith('.html')).sort();
  for (const required of ['index.html', 'games.html',
    'addition-quest.html', 'cancellation-quest.html']) {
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
  const scriptRes = await exact(`${p}${script.file}?${script.query}`, p + script.file, false);
  if (cf) {
    assert.equal((scriptRes.headers.get('cache-control') || '').trim(),
      'public, max-age=31536000, immutable',
      `${p}${script.file}: ?h= asset Cache-Control must be exactly immutable`);
  }

  // Option G keeper: the artifact must carry the generated worker
  // and Cloudflare must serve it no-store. Absence in the artifact
  // is a failure here, not a skip: this verifier runs only against
  // artifacts assembled by the pinned assembler of the same
  // tooling generation, which always generates sw.js.
  if (cf) {
    assert(exists(p + 'sw.js'), `${p}sw.js: missing from artifact`);
    const swRes = await exact(p + 'sw.js');
    assert.equal((swRes.headers.get('cache-control') || '').trim(), 'no-store',
      `${p}sw.js: Cache-Control must be exactly no-store`);
  }

  // Sample audio per voice. The pinned slice (1923d17) and HEAD both ship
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

async function verifyOnce(attempt) {
  nonce = Date.now() + attempt;
  const results = await Promise.allSettled(slices.map(verifySlice));
  const failure = results.find((x) => x.status === 'rejected');
  if (failure) throw failure.reason;
  if (cf) {
    for (const control of ['_redirects', '_headers', 'wrangler.jsonc']) {
      const { r } = await get(control);
      assert.equal(r.status, 404, `${control} must not be served (HTTP ${r.status})`);
    }
  }
}

function main() {
  const [baseArg, dirArg, mode] = process.argv.slice(2);
  assert(baseArg && dirArg && (!mode || mode === '--cloudflare'),
    'Usage: node verify-deployment.cjs BASE_URL SITE_DIR [--cloudflare]');
  base = new URL(baseArg.replace(/\/+$/, '') + '/');
  assert(['https:', 'http:'].includes(base.protocol), `BASE_URL must be http(s): ${baseArg}`);
  dir = dirArg;
  cf = mode === '--cloudflare';
  expectedHead = json('test/release.json').sha;
  runWithRetry(verifyOnce)
    .catch((e) => { console.error(e); process.exitCode = 1; });
}

if (require.main === module) main();

module.exports = { runWithRetry, RETRY_DELAYS_MS };
