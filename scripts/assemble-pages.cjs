'use strict';
/**
 * Assemble the site artifact from two snapshots for publication to
 * Cloudflare Workers Static Assets (the only host; GitHub Pages is
 * retired).
 *
 *   node scripts/assemble-pages.cjs --prod <dir> --test <dir> \
 *     --out <dir> --prod-sha <40-hex> --test-sha <40-hex>
 *
 * Layout of the artifact:
 *   /          production slice, from the --prod checkout's root
 *   /test/     staging slice, from the --test checkout (this run's HEAD)
 *
 * Each slice uses its own snapshot. Seasonal markers expand only into
 * verified asset descriptors and, in test, the dev files and link.
 * Every nonproduction page additionally gets the /test/-only
 * error-trap script tag injected beside the identity metas (part 2
 * of the development-time error-capture strategy); production
 * pages never reference it and the verifier rejects one that does.
 * Classic E is the only mermaid, in both slices. The test tree is
 * the checkout's `test/` subdirectory while the transitional
 * root+test/ layout is still in the repo, and the checkout's root
 * once the canonical refactor lands (the root is then the single
 * canonical source). The production tree is always the --prod
 * checkout's root, ignoring any `test/` it contains.
 *
 * Source containment: every checkout and selected application root must
 * be a genuine directory inside its intended checkout. A symlinked root
 * (including a dangling or internal link, and a legacy `test` link) is
 * rejected rather than followed or silently replaced by the checkout
 * root, nested links are rejected during traversal, and asset
 * references must resolve to a regular, deployable file inside the
 * slice without passing through a link or an excluded/sensitive path.
 *
 * Excluded from every slice: .git, .github, .gitignore, PRODUCTION_SHA,
 * scripts/ (deployment tooling, not part of the app),
 * and credential/database/export/report files wherever they appear
 * (.env*, .dev.vars*, *.sqlite*, *.db, *.export.sql, telemetry reports).
 *
 * Deterministic content-based asset versioning (assemble time only — the
 * source files on disk are never modified):
 *
 *   - Every *.html file in each slice is transformed: each local asset URL
 *     in a src/href attribute (same-slice .js/.css/.png/.svg/.webmanifest/.ico)
 *     has its query rewritten to ?h=<first 12 hex chars of the sha256 of
 *     the referenced file's deployed bytes in that slice>. Any existing
 *     ?v=N (the old manual pin) or stale ?h= is replaced; any other query
 *     parameter is preserved in place, as is the path spelling (including
 *     a ./ prefix) and any #fragment. A reference to a file that does not
 *     exist in the slice, or that escapes the slice, fails the build.
 *     Non-asset URLs are untouched: page links (addition-quest.html?
 *     theme=cars), fragment-only hrefs (#car-gold), absolute URLs.
 *   - Every *.html file also gets page-identity lines immediately
 *     after its opening <head...> tag (after <html...> for a page with no
 *     <head>): <meta name="release-sha" content="<40-hex slice SHA>">
 *     and the analytics-release meta.
 *   - Explicit SEO exception to slice byte-identity, driven only by the
 *     assembler's isProd slice flag (never inferred from a SHA): the
 *     production slice's index.html gets
 *     <link rel="canonical" href="https://mathachoo.com/">, and every
 *     HTML page in a nonproduction slice gets
 *     <meta name="robots" content="noindex">. Nonproduction pages stay
 *     crawlable so crawlers can read that noindex; it is not access
 *     control. Source pages must not carry their own canonical or
 *     robots meta — the transform fails closed if they do, so the
 *     deployed tag is always exactly the one derived here.
 *   - The production slice additionally gets two assembler-generated
 *     files, written only there (never in a nonproduction slice, and
 *     rejected if a source tree tries to carry its own — the same
 *     guard pattern as the SEO tags): sitemap.xml, listing exactly
 *     SITEMAP_PAGES (the standalone public pages a visitor or crawler
 *     can arrive at directly: the gate, the privacy notice, and the
 *     shareable install page — session-gated app screens behind Play
 *     and dev/preview pages are deliberately not listed), and
 *     robots.txt, whose only line points at that sitemap. No
 *     User-agent/Allow/Disallow directives are ever emitted:
 *     nonproduction exclusion stays with the noindex mechanism above.
 *     Cloudflare prepends its content-signals comment preamble to the
 *     served robots.txt; that preamble is serve-time only and is not
 *     part of these bytes. Verification re-derives both files' exact
 *     bytes, so an edited or misplaced one fails the build. Absence
 *     from a production artifact is tolerated for exactly one reason:
 *     the verify job cross-checks artifacts assembled by the pinned
 *     TRUSTED_TOOLING_SHA assembler, which predates this generation
 *     until that SHA is advanced in a separate reviewed workflow
 *     change. This assembler's own copyTree always generates them,
 *     and the assembler test pins their presence in its assemblies;
 *     once the pinned tooling advances past this change, every
 *     production artifact carries them.
 *   - site.webmanifest is transformed the same way: each icon src gains
 *     ?h=<hash of the icon's bytes>, so a changed icon changes the
 *     manifest bytes, which changes the manifest's own ?h= in the HTML.
 *     The ?h= on a manifest URL therefore names the hash of the
 *     *deployed* (transformed) manifest bytes, not the source bytes.
 *   - No other file changes: every non-HTML, non-manifest file is copied
 *     byte-for-byte, including all .js gameplay code.
 *
 * Verification stays strict: the assembler re-derives the expected
 * transformed bytes from the source files + their hashes and compares
 * byte-for-byte, so a transformation that silently changed gameplay bytes
 * fails loudly. Concretely, per slice it proves (a) every non-HTML,
 * non-manifest file is byte-identical to its source, (b) every HTML file
 * equals exactly the deterministic transform of its source, and the
 * transform touched nothing but asset-query params and the injected
 * identity/SEO lines (a scope check that normalizes those away and
 * requires the rest to be identical), and (c) every local asset
 * referenced by the deployed HTML
 * exists in the slice and its ?h matches the deployed file's actual
 * bytes. The manifest gets the same treatment (b/c for its icon srcs).
 *
 * Residuals, recorded deliberately rather than silently ignored:
 *
 *   - Audio (audio/boy|girl/*.mp3, 63 clips) is fetched by JS through a
 *     constructed path ('audio/' + kind + '/' + place + '-' + count +
 *     '.mp3') with no query, and is NOT versioned: rewriting it would
 *     mean transforming .js bytes, which would break the byte-identity
 *     rule for gameplay code. Bound: the host serves max-age=600,
 *     so a re-recorded clip can play stale for at most 10 minutes in a
 *     browser that already cached it, and only for that clip; the voice
 *     fallback (device speech) still covers a missing clip. The clips
 *     have never been re-recorded in repo history (only the two original
 *     promotion commits touch audio/), and the HTML comment in the quest
 *     pages already records the intent. If clips ever start changing
 *     regularly, version them explicitly instead of widening this
 *     transform silently.
 *   - The footer .version-tag spans are empty in the repo (in the
 *     pages' HTML, or in brand-footer.js's FOOTER_HTML for the
 *     games/privacy footers it injects) and are filled
 *     at runtime by release-check.js from the injected release-sha meta
 *     (Worker C's contract): the meta this assembler stamps in is the
 *     tag's only source. The repo HTML must therefore contain no
 *     'release-sha' string at all outside the assembler's output —
 *     including in comments — because release-check.test.cjs asserts its
 *     absence from the committed pages.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      const key = argv[i].slice(2);
      const value = argv[i + 1];
      if (value === undefined || value.startsWith('--')) throw new Error(`missing value for --${key}`);
      out[key] = value;
      i++;
    }
  }
  for (const key of ['prod', 'test', 'out', 'prod-sha', 'test-sha']) {
    if (!out[key]) throw new Error(`missing required --${key}`);
  }
  for (const key of ['prod-sha', 'test-sha']) {
    if (!/^[0-9a-f]{40}$/.test(out[key])) throw new Error(`--${key} is not a full commit SHA: ${out[key]}`);
  }
  return out;
}

function sha256Hex(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function sha256File(file) {
  return sha256Hex(fs.readFileSync(file));
}

// First 12 hex chars of the sha256 of a file's bytes.
function contentHash12(file) {
  const stat = lstatOrNull(file);
  if (!stat || stat.isSymbolicLink() || !stat.isFile()) {
    throw new Error(`refusing to hash a non-regular or symlinked file: ${file}`);
  }
  return sha256File(file).slice(0, 12);
}

// --- Source containment -------------------------------------------------
// Snapshot trees are data from a commit; a committed symlink must never
// let assembly read outside the checkout it was selected from. These
// checks use lstat (which does not follow the final component) plus
// canonical-path containment. They are not a defence against a
// concurrent process mutating the tree mid-assembly; no snapshot code
// runs in the assembly job, so the committed tree is static there.

function lstatOrNull(file) {
  try {
    return fs.lstatSync(file);
  } catch (e) {
    if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return null;
    throw e;
  }
}

function isWithinDir(parent, child) {
  return child === parent || child.startsWith(parent.endsWith(path.sep) ? parent : parent + path.sep);
}

// A deployment source root must itself be a genuine directory, not a
// link to one. Returns its canonical path.
function assertGenuineDirectory(dir, label) {
  const resolved = path.resolve(dir);
  const stat = lstatOrNull(resolved);
  if (!stat) throw new Error(`${label} does not exist: ${resolved}`);
  if (stat.isSymbolicLink()) throw new Error(`refusing symlinked ${label}: ${resolved}`);
  if (!stat.isDirectory()) throw new Error(`${label} is not a directory: ${resolved}`);
  return fs.realpathSync(resolved);
}

// Walk the components of absPath below root (lexically) and reject any
// symlink component. Returns whether absPath itself exists.
function assertNoSymlinkComponents(root, absPath, label) {
  const rel = path.relative(root, absPath);
  if (rel === '') return true;
  if (rel.startsWith('..' + path.sep) || path.isAbsolute(rel)) {
    throw new Error(`${label} escapes its root: ${absPath}`);
  }
  let current = root;
  for (const part of rel.split(path.sep)) {
    current = path.join(current, part);
    const stat = lstatOrNull(current);
    if (!stat) return false;
    if (stat.isSymbolicLink()) throw new Error(`refusing symlink in ${label}: ${current}`);
  }
  return true;
}

// Select a checkout's application tree: the legacy `test/` subdirectory
// while that transitional layout exists, otherwise the checkout root.
// A `test` entry that is a symlink (dangling, internal, or pointing
// outside) or a non-directory is rejected outright: following it could
// copy files from outside the checkout, and silently falling back to
// the root would deploy a different tree than the snapshot names.
function appTree(checkout, label = 'checkout') {
  const checkoutDir = path.resolve(checkout);
  const canonicalCheckout = assertGenuineDirectory(checkoutDir, label);
  const transitional = path.join(checkoutDir, 'test');
  const stat = lstatOrNull(transitional);
  if (!stat) return checkoutDir;
  if (stat.isSymbolicLink()) {
    throw new Error(`refusing symlinked legacy test tree in ${label}: ${transitional}`);
  }
  if (!stat.isDirectory()) {
    throw new Error(`legacy test entry in ${label} is not a directory: ${transitional}`);
  }
  if (fs.realpathSync(transitional) !== path.join(canonicalCheckout, 'test')) {
    throw new Error(`legacy test tree escapes its checkout in ${label}: ${transitional}`);
  }
  return transitional;
}

const ASSET_EXTS = ['.js', '.css', '.png', '.svg', '.webmanifest', '.ico'];
// src/href attributes, either quote style. Matches the whole attribute so
// the replacement can preserve its exact spelling.
const ATTR_RE = /((?:src|href)\s*=\s*)(["'])([^"']*)\2/g;

// Split a URL into pathname / query (without '?', null when absent) /
// fragment (with '#', '' when absent).
function splitUrl(url) {
  let rest = url;
  let fragment = '';
  const hashAt = rest.indexOf('#');
  if (hashAt !== -1) { fragment = rest.slice(hashAt); rest = rest.slice(0, hashAt); }
  let query = null;
  let pathname = rest;
  const qAt = rest.indexOf('?');
  if (qAt !== -1) { pathname = rest.slice(0, qAt); query = rest.slice(qAt + 1); }
  return { pathname, query, fragment };
}

// Parse a raw query string into ordered [name, value|null] pairs, keeping
// the separator style (& vs the HTML-escaped &amp;) for re-emission.
function parseQuery(raw) {
  if (!raw) return { pairs: [], amp: '&' };
  const amp = raw.includes('&amp;') ? '&amp;' : '&';
  const pairs = raw.split(amp).filter((p) => p !== '').map((p) => {
    const eq = p.indexOf('=');
    return eq === -1 ? [p, null] : [p.slice(0, eq), p.slice(eq + 1)];
  });
  return { pairs, amp };
}

function buildQuery(parsed) {
  return parsed.pairs.map(([k, v]) => (v === null ? k : k + '=' + v)).join(parsed.amp);
}

function isLocalUrl(url) {
  if (!url || url.startsWith('#') || url.startsWith('data:')) return false;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(url)) return false; // absolute URL / scheme
  return true;
}

// Resolver: map a URL pathname to the absolute source file it names.
// Paths resolve relative to the referencing file's directory inside the
// slice; a leading '/' resolves from the slice root. Throws when the path
// escapes the slice.
function makeResolver(sliceDir, refDirRel, options = {}) {
  const sliceRoot = path.resolve(sliceDir);
  const canonicalSlice = assertGenuineDirectory(sliceRoot, 'slice root');
  // The referencing page's own directory must not be reached through a
  // link either (a page under a symlinked directory is outside data,
  // even when its asset reference climbs back into the slice).
  if (refDirRel && refDirRel !== '.') {
    assertNoSymlinkComponents(sliceRoot, path.join(sliceRoot, refDirRel), 'asset reference directory');
  }
  return (pathname) => {
    const base = pathname.startsWith('/') ? sliceRoot : path.join(sliceRoot, refDirRel);
    const resolved = path.normalize(path.join(base, pathname));
    if (!isWithinDir(sliceRoot, resolved)) {
      throw new Error(`asset reference escapes the slice: ${pathname}`);
    }
    const rel = path.relative(sliceRoot, resolved).split(path.sep).join('/');
    const top = rel.split('/')[0];
    // An asset must name a file that is actually deployed in this
    // slice: not deployment tooling, not a sensitive file, and (for
    // production) not the legacy staging folder. Hashing an excluded
    // file would leak its content hash into deployed HTML.
    if (EXCLUDE_TOP.has(top) || isSensitiveFile(rel) || (options.isProd && top === 'test')) {
      throw new Error(`asset reference is outside the deployable slice: ${pathname}`);
    }
    if (assertNoSymlinkComponents(sliceRoot, resolved, 'asset reference')) {
      if (!isWithinDir(canonicalSlice, fs.realpathSync(resolved))) {
        throw new Error(`asset reference escapes the slice: ${pathname}`);
      }
    }
    return resolved;
  };
}

// Hash of the bytes that will actually be deployed for a file. For a
// manifest that is its transformed bytes (its icon URLs gain ?h); for
// anything else it is the source bytes, because only HTML and manifests
// are transformed and HTML is never referenced as an asset.
function deployHash12(absPath, sliceDir, isProd = false) {
  const sliceRoot = path.resolve(sliceDir);
  const canonicalSlice = assertGenuineDirectory(sliceRoot, 'slice root');
  if (!assertNoSymlinkComponents(sliceRoot, path.resolve(absPath), 'asset file')
      || !isWithinDir(canonicalSlice, fs.realpathSync(absPath))) {
    throw new Error(`asset file escapes the slice: ${absPath}`);
  }
  const rel = path.relative(sliceRoot, absPath).split(path.sep).join('/');
  if (rel.endsWith('.webmanifest')) {
    const { text } = transformManifest(fs.readFileSync(absPath, 'utf8'), rel, sliceDir, isProd);
    return sha256Hex(Buffer.from(text, 'utf8')).slice(0, 12);
  }
  return contentHash12(absPath);
}

// Rewrite one src/href attribute value. Returns the rewritten value, or
// null when the value is not a local asset reference (absolute URL,
// fragment-only, non-asset path such as a page link). Throws when a local
// asset reference names a file that does not exist in the slice.
function rewriteAssetUrl(url, resolve, hashFor) {
  if (!isLocalUrl(url)) return null;
  const { pathname, query, fragment } = splitUrl(url);
  if (!pathname) return null; // fragment-only, e.g. <use href="#car-gold">
  if (!ASSET_EXTS.includes(path.posix.extname(pathname))) return null;
  const target = resolve(pathname);
  const targetStat = lstatOrNull(target);
  if (targetStat && targetStat.isSymbolicLink()) {
    throw new Error(`refusing symlinked asset reference: ${url}`);
  }
  if (!targetStat || !targetStat.isFile()) {
    throw new Error(`asset reference has no file in this slice: ${url}`);
  }
  const parsed = parseQuery(query);
  parsed.pairs = parsed.pairs.filter(([k]) => k !== 'v' && k !== 'h');
  parsed.pairs.push(['h', hashFor(target)]);
  return pathname + '?' + buildQuery(parsed) + fragment;
}

// Split text into [isComment, chunk] pairs so attribute rewriting never
// touches <!-- ... --> prose.
function splitComments(text) {
  const parts = [];
  let i = 0;
  while (i < text.length) {
    const start = text.indexOf('<!--', i);
    if (start === -1) { parts.push([false, text.slice(i)]); break; }
    if (start > i) parts.push([false, text.slice(i, start)]);
    const end = text.indexOf('-->', start + 4);
    if (end === -1) { parts.push([true, text.slice(start)]); break; }
    parts.push([true, text.slice(start, end + 3)]);
    i = end + 3;
  }
  return parts;
}

// Deployment-only SEO policy. isProd is the explicit slice flag from
// copyTree/verifySlice — never inferred from a SHA, so identical-SHA
// slices still differ correctly. Fail closed: anything but a boolean
// throws, because a forgotten flag must never silently leave a
// nonproduction page indexable (or stamp canonical/noindex wrongly).
const SITE_ORIGIN = 'https://mathachoo.com';
function seoMeta(htmlRel, isProd) {
  if (typeof isProd !== 'boolean') {
    throw new Error(`isProd must be an explicit boolean slice flag, got: ${isProd}`);
  }
  if (!isProd) return '\n<meta name="robots" content="noindex">';
  return htmlRel === 'index.html'
    ? `\n<link rel="canonical" href="${SITE_ORIGIN}/">`
    : '';
}

// Assembler-generated production-only SEO files (see the header note).
// SITEMAP_PAGES is the deliberate inclusion list: standalone public
// pages a visitor or crawler can arrive at directly. Every other HTML
// page in the source is an app screen behind the Play entry marker
// (a fresh direct arrival is replaced to the gate, so listing it
// would advertise a bounce) or a dev/preview page; the assembler test
// enumerates the source pages and requires each one to be either
// listed here or explicitly excluded there, so a new page forces a
// deliberate sitemap decision. loc only, no lastmod: nothing in the
// pipeline maintains a truthful per-page modification date, and a
// fabricated one is worse than none.
const SITEMAP_PAGES = ['index.html', 'privacy.html', 'install.html'];
const GENERATED_FILES = ['sitemap.xml', 'robots.txt'];

function sitemapUrlFor(htmlRel) {
  return htmlRel === 'index.html' ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}/${htmlRel}`;
}

function buildSitemapXml() {
  const urls = SITEMAP_PAGES.map((rel) =>
    `  <url>\n    <loc>${sitemapUrlFor(rel)}</loc>\n  </url>\n`).join('');
  return '<?xml version="1.0" encoding="UTF-8"?>\n'
    + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + urls
    + '</urlset>\n';
}

function buildRobotsTxt() {
  return `Sitemap: ${SITE_ORIGIN}/sitemap.xml\n`;
}

function generatedFileBytes(rel) {
  if (rel === 'sitemap.xml') return buildSitemapXml();
  if (rel === 'robots.txt') return buildRobotsTxt();
  throw new Error(`not an assembler-generated file: ${rel}`);
}

// --- Option G offline keeper: the assembler-generated service worker ---
// sw.js is a generated file in EVERY slice (unlike the production-only
// SEO files above): the assembler is its single source, a source tree
// carrying its own sw.js is rejected, and verification re-derives its
// exact bytes. Absence from an artifact is tolerated only for artifacts
// assembled by the previously pinned assembler, the same rationale as
// GENERATED_FILES. The worker seals one build: its manifest names
// every deployed shell file (all slice files except audio — audio
// passes through untouched — release.json, the SEO files, and sw.js
// itself) with the full sha256 of that file's DEPLOYED bytes. At
// install the worker fetches and hash-verifies every entry; any miss
// or mismatch deletes the cache and fails the install, so a build is
// served offline only whole, never mixed. See buildServiceWorker.
// The manifest is the app SHELL: the browser-loaded file classes
// (html/js/css/images/manifest/json data). Node-side files that
// ride the slice (.cjs suites and registries, .md/.txt documents)
// are deployed bytes, not shell — no page ever loads them, and
// sealing them would make a weak tablet hash megabytes of test
// code before the keeper could prove anything.
const SW_FILE = 'sw.js';
const SW_EXCLUDED_RELS = new Set([SW_FILE, 'release.json', ...GENERATED_FILES]);
const SW_SHELL_EXTS = new Set(['.html', '.js', '.css', '.png', '.svg', '.ico', '.webmanifest', '.json']);

function deployedBytesFor(rel, sourceDir, isProd, sliceSha, analyticsRelease) {
  const from = sourcePath(sourceDir, rel, isProd);
  if (rel.endsWith('.html')) {
    return Buffer.from(transformHtml(fs.readFileSync(from, 'utf8'), rel, sourceDir, sliceSha, analyticsRelease, isProd).text, 'utf8');
  }
  if (rel.endsWith('.webmanifest')) {
    return Buffer.from(transformManifest(fs.readFileSync(from, 'utf8'), rel, sourceDir, isProd).text, 'utf8');
  }
  return fs.readFileSync(from);
}

function swManifestEntries(sourceDir, isProd, sliceSha, analyticsRelease) {
  return expectedSourceFiles(sourceDir, isProd)
    .filter((rel) => !SW_EXCLUDED_RELS.has(rel) && !rel.endsWith('.mp3')
      && SW_SHELL_EXTS.has(path.posix.extname(rel)))
    .map((rel) => ({
      u: rel,
      h: sha256Hex(deployedBytesFor(rel, sourceDir, isProd, sliceSha, analyticsRelease)),
    }))
    .sort((a, b) => (a.u < b.u ? -1 : 1));
}

function swCoreLines(env, sliceSha, entries) {
  return [
    "'use strict';",
    '/* Mathachoo! offline keeper (Option G) — ASSEMBLER-GENERATED.',
    ' * Sealed per-build shell cache: this worker serves its build',
    ' * offline only when the full manifest below is verified cached;',
    ' * any miss invalidates the whole build cache. Navigations are',
    ' * network-first, always; the cache is an offline fallback, never',
    ' * an online shortcut. release.json, telemetry and audio pass',
    ' * through untouched. The worker never claims open pages: a',
    ' * running session finishes on its starting build. */',
    `var BUILD_SHA = '${sliceSha}';`,
    `var ENV_NAME = '${env}';`,
    `var CACHE = 'mathachoo-shell:' + ENV_NAME + ':' + BUILD_SHA;`,
    `var MANIFEST = ${JSON.stringify(entries)};`,
    'var BY_URL = {};',
    'MANIFEST.forEach(function (e) { BY_URL[e.u] = e.h; });',
    'function keyFor(rel) { return new URL(rel, self.registration.scope).href; }',
    'function hexOf(buf) {',
    '  return Array.from(new Uint8Array(buf)).map(function (b) {',
    "    return ('0' + b.toString(16)).slice(-2); }).join(''); }",
    'function digestHex(buffer) {',
    '  return crypto.subtle.digest("SHA-256", buffer).then(hexOf); }',
    'function invalidate() { return caches.delete(CACHE); }',
    'function sealed() {',
    '  return caches.open(CACHE).then(function (cache) {',
    '    return Promise.all(MANIFEST.map(function (e) {',
    '      return cache.match(keyFor(e.u));',
    '    })).then(function (rs) { return rs.every(Boolean); });',
    '  });',
    '}',
    'function seal() {',
    '  return caches.open(CACHE).then(function (cache) {',
    '    var chain = Promise.resolve();',
    '    MANIFEST.forEach(function (e) {',
    '      chain = chain.then(function () {',
    "        return fetch(keyFor(e.u), { cache: 'no-store' })",
    '          .then(function (res) {',
    '            if (!res.ok) throw new Error("seal fetch " + res.status + " " + e.u);',
    '            return res.arrayBuffer();',
    '          })',
    '          .then(function (buf) {',
    '            return digestHex(buf).then(function (hex) {',
    '              if (hex !== e.h) throw new Error("seal hash mismatch " + e.u);',
    '              return cache.put(keyFor(e.u), new Response(buf, {',
    '                headers: { "Content-Type": resType(e.u) } }));',
    '            });',
    '          });',
    '      });',
    '    });',
    '    return chain;',
    '  }).catch(function (err) {',
    '    return invalidate().then(function () { throw err; });',
    '  });',
    '}',
    'function resType(rel) {',
    '  if (rel.endsWith(".html")) return "text/html; charset=utf-8";',
    '  if (rel.endsWith(".js")) return "text/javascript; charset=utf-8";',
    '  if (rel.endsWith(".css")) return "text/css; charset=utf-8";',
    '  if (rel.endsWith(".json")) return "application/json";',
    '  if (rel.endsWith(".webmanifest")) return "application/manifest+json";',
    '  if (rel.endsWith(".svg")) return "image/svg+xml";',
    '  if (rel.endsWith(".png")) return "image/png";',
    '  if (rel.endsWith(".ico")) return "image/x-icon";',
    '  return "application/octet-stream";',
    '}',
  ];
}

function swFetchLines() {
  return [
    'self.addEventListener("install", function (event) {',
    '  event.waitUntil(seal().then(function () { return self.skipWaiting(); }));',
    '});',
    'self.addEventListener("activate", function (event) {',
    '  event.waitUntil(caches.keys().then(function (keys) {',
    '    return Promise.all(keys.filter(function (k) {',
    '      return k.indexOf("mathachoo-shell:") === 0 && k !== CACHE;',
    '    }).map(function (k) { return caches.delete(k); }));',
    '  }));',
    '});',
    'function relOf(url) {',
    '  var scope = new URL(self.registration.scope).pathname;',
    '  if (url.pathname.indexOf(scope) !== 0) return null;',
    '  var rel = url.pathname.slice(scope.length);',
    '  return rel === "" ? "index.html" : rel;',
    '}',
    'self.addEventListener("fetch", function (event) {',
    '  var req = event.request;',
    '  if (req.method !== "GET") return;',
    '  var url = new URL(req.url);',
    '  if (url.origin !== self.location.origin) return;',
    '  if (url.pathname.endsWith("/release.json")) return;',
    '  if (url.pathname.endsWith(".mp3")) return;',
    '  if (url.pathname.endsWith("/__offline_probe__") ||',
    '      url.pathname.endsWith("__offline_probe__")) {',
    '    event.respondWith(sealed().then(function (ok) {',
    '      var body = JSON.stringify(ok',
    '        ? { sha: BUILD_SHA, sealed: true }',
    '        : { sha: BUILD_SHA, sealed: false });',
    '      return new Response(body, { status: ok ? 200 : 503,',
    '        headers: { "Content-Type": "application/json",',
    '          "Cache-Control": "no-store" } });',
    '    }));',
    '    return;',
    '  }',
    '  var rel = relOf(url);',
    '  if (req.mode === "navigate") {',
    '    event.respondWith(fetch(req).catch(function () {',
    '      return caches.open(CACHE).then(function (cache) {',
    '        return cache.match(keyFor(rel || "index.html"))',
    '          .then(function (hit) {',
    '            if (hit) return hit;',
    '            return invalidate().then(function () {',
    '              throw new Error("offline: page not in sealed build");',
    '            });',
    '          });',
    '      });',
    '    }));',
    '    return;',
    '  }',
    '  if (rel && Object.prototype.hasOwnProperty.call(BY_URL, rel)) {',
    '    event.respondWith(caches.open(CACHE).then(function (cache) {',
    '      return cache.match(keyFor(rel)).then(function (hit) {',
    '        if (hit) return hit;',
    '        return invalidate().then(function () { return fetch(req); });',
    '      });',
    '    }));',
    '  }',
    '});',
    '',
  ];
}

function buildServiceWorker(sourceDir, isProd, sliceSha, analyticsRelease = 'unattributed') {
  if (typeof isProd !== 'boolean') throw new Error(`buildServiceWorker isProd must be an explicit boolean, got: ${isProd}`);
  const env = isProd ? 'production' : 'test';
  const entries = swManifestEntries(sourceDir, isProd, sliceSha, analyticsRelease);
  return swCoreLines(env, sliceSha, entries).concat(swFetchLines()).join('\n');
}

// Source pages carry no SEO tags of their own; the assembler is the
// single source of canonical/noindex. A pre-existing tag would
// duplicate or conflict with the injected one, so fail the build.
// Comment prose is ignored, like asset rewriting.
function assertNoSourceSeoTags(sourceText, htmlRel) {
  for (const [isComment, chunk] of splitComments(sourceText)) {
    if (isComment) continue;
    if (/<link\b[^>]*\brel\s*=\s*(?:"[^"]*\bcanonical\b[^"]*"|'[^']*\bcanonical\b[^']*'|canonical\b)/i.test(chunk)) {
      throw new Error(`${htmlRel}: source already contains a canonical link; the assembler injects it`);
    }
    if (/<meta\b[^>]*\bname\s*=\s*(?:"robots"|'robots'|robots\b)/i.test(chunk)) {
      throw new Error(`${htmlRel}: source already contains a robots meta; the assembler injects it`);
    }
  }
}

// Test assets live under scripts so even an older, pinned assembler
// excludes them. Only these fixed paths can cross that boundary.
// error-trap.js (error-capture strategy part 2, 2026-12-27) joins
// them: the transform below injects it into every nonproduction
// page so runtime errors are visible during device playtests on
// /test/; it can never reach a production slice.
const DEV_FILES = ['dev-config.html', 'seasonal-clock.js', 'error-trap.js'];
function sourcePath(root, rel, isProd) {
  if (!DEV_FILES.includes(rel)) return path.join(root, rel);
  if (isProd || lstatOrNull(path.join(root, rel))) throw new Error('Reserved test asset: ' + rel);
  const file = path.join(root, 'scripts', 'seasonal', rel);
  if (!assertNoSymlinkComponents(path.resolve(root), file, 'test asset') ||
      !fs.lstatSync(file).isFile()) throw new Error('Missing regular test asset: ' + rel);
  return file;
}

function seasonalMarkup(source, rel, root, isProd) {
  if (isProd && /dev-config\.html|seasonal-clock\.js|error-trap\.js/.test(source))
    throw new Error('Test reference in production HTML: ' + rel);
  return source.replace('<!--seasonal-assets-->', () => {
    const resolve = makeResolver(root, '.', { isProd });
    const tags = [];
    if (!isProd) {
      const hash = contentHash12(sourcePath(root, 'seasonal-clock.js', false));
      tags.push(`<script defer src="seasonal-clock.js?h=${hash}"></script>`);
    }
    // Inert metadata. The browser also verifies the full digest on load,
    // even if a later release is already serving the same filename.
    const manifest = resolve('seasonal-packs.json');
    if (!fs.lstatSync(manifest).isFile() || fs.statSync(manifest).size > 4096)
      throw new Error('Invalid seasonal manifest');
    const ids = JSON.parse(fs.readFileSync(manifest, 'utf8'));
    if (!Array.isArray(ids) || new Set(ids).size !== ids.length ||
        ids.some(id => typeof id !== 'string' || !/^[a-z][a-z0-9-]{0,39}$/.test(id)))
      throw new Error('Invalid seasonal pack IDs');
    for (const id of ids) {
      for (const [kind, file] of Object.entries({
        style: id === 'christmas' ? 'holiday-effects.css' : 'holiday-' + id + '.css',
        sprite: 'little-treasures-holiday-' + id + '.js',
        effects: 'holiday-' + id + '.js'
      })) {
        const target = resolve(file);
        const hash = contentHash12(target);
        const integrity = Buffer.from(sha256File(target), 'hex').toString('base64');
        tags.push(`<meta data-pack="${id}" data-kind="${kind}" data-src="${file}?h=${hash}" data-integrity="sha256-${integrity}">`);
      }
    }
    return tags.join('\n');
  });
}

// --- Theme resolver inline (theme-consistency redesign, 2027-01-01) --
// Source pages carry the token <!--theme-resolver--> in their
// first-paint slot and NO theme-resolution logic of their own. The
// transform replaces the token with the verbatim bytes of
// theme-resolver.js (the one resolver: Parental Settings' config is
// the only theme input; no answer serves no world) wrapped in a
// script tag, on every slice — the resolver is an app mechanism,
// not a dev asset, so the error-trap's nonproduction gating does
// NOT apply. Deterministic and byte-verifiable like every other
// transform step: assertHtmlScope re-derives the tag from the
// source tree's resolver bytes.
const THEME_RESOLVER_TOKEN = '<!--theme-resolver-->';
function themeResolverTag(root) {
  const file = path.join(root, 'theme-resolver.js');
  if (!lstatOrNull(file)) throw new Error('Missing theme resolver source: theme-resolver.js');
  const src = fs.readFileSync(file, 'utf8').replace(/\n$/, '');
  if (src.includes('</script')) throw new Error('theme-resolver.js must not contain a script close tag');
  return '<script data-theme-resolver>\n' + src + '\n</script>';
}
function themeResolverInline(source, root) {
  if (!source.includes(THEME_RESOLVER_TOKEN)) return source;
  return source.replace(THEME_RESOLVER_TOKEN, () => themeResolverTag(root));
}

// Dev assets (the DEV_FILES above) ride into a nonproduction slice
// only when the source tree is the full app tree — the same rule
// expectedSourceFiles applies, keyed on the seasonal calendar's
// presence. The error-trap injection follows that rule exactly, so
// a partial fixture tree assembles without dev assets and the full
// tree can never silently lose them (verifySlice re-derives the
// tag from the same rule and fails in its absence).
function devAssetsPresent(root) {
  return !!lstatOrNull(path.join(root, 'seasonal-calendar.js'));
}

// The /test/-only error trap tag for one page: the trap asset lives
// at the slice root, so a page in a subdirectory climbs back to it.
// The ?h names the trap's actual bytes, like every other asset.
function errorTrapTag(root, htmlRel) {
  const hash = contentHash12(sourcePath(root, 'error-trap.js', false));
  const depth = htmlRel.split('/').length - 1;
  return `<script src="${'../'.repeat(depth)}error-trap.js?h=${hash}"></script>`;
}

// Deterministic transform of one HTML source file. Returns { text,
// rewritten } where rewritten counts the asset URLs rewritten. Throws on a
// dangling asset reference or a page with neither <head> nor <html>.
function transformHtml(sourceText, htmlRel, sliceDir, sliceSha, analyticsRelease, isProd) {
  const seo = seoMeta(htmlRel, isProd);
  assertNoSourceSeoTags(sourceText, htmlRel);
  /* The operator mailing address is injected from deployment
   * configuration (OPERATOR_MAILING_ADDRESS) and never committed to
   * this public repository. It appears only in the privacy notice.
   * Without it, the notice says collection has not started. */
  if (htmlRel === 'privacy.html') {
    const address = process.env.OPERATOR_MAILING_ADDRESS;
    const replacement = address
      ? address.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      : 'Mailing address published before statistics collection begins.';
    sourceText = sourceText.replace('<!--OPERATOR_MAILING_ADDRESS-->', replacement);
  }
  if (!(analyticsRelease === 'unattributed' || /^[0-9a-f]{40}$/.test(analyticsRelease))) {
    throw new Error(`analytics release is not a SHA or unattributed: ${analyticsRelease}`);
  }
  if (!/^[0-9a-f]{40}$/.test(sliceSha)) throw new Error(`release SHA is not 40 hex: ${sliceSha}`);
  const refDir = path.posix.dirname(htmlRel);
  const resolve = makeResolver(sliceDir, refDir, { isProd });
  const hashFor = (target) => deployHash12(target, sliceDir, isProd);
  let rewritten = 0;
  let rewrittenText = splitComments(sourceText).map(([isComment, chunk]) => {
    if (isComment) return chunk;
    return chunk.replace(ATTR_RE, (m, pre, quote, url) => {
      const next = rewriteAssetUrl(url, resolve, hashFor);
      if (next === null) return m;
      rewritten++;
      return pre + quote + next + quote;
    });
  }).join('');
  rewrittenText = seasonalMarkup(rewrittenText, htmlRel, sliceDir, isProd);
  rewrittenText = themeResolverInline(rewrittenText, sliceDir);
  // Page identity: one meta line immediately after the opening <head...>,
  // or after <html...> for a page with no <head>.
  // Exactly one new line: no blank line when a newline already follows.
  // Nonproduction slices additionally carry the error-trap script tag
  // on the next line: it must load before any page script so its
  // error listeners are installed first. Production never gets it.
  const meta = `<meta name="release-sha" content="${sliceSha}">\n<meta name="analytics-release" content="${analyticsRelease}">` + seo
    + (!isProd && devAssetsPresent(sliceDir) ? '\n' + errorTrapTag(sliceDir, htmlRel) : '');
  const headMatch = /<head(\s[^>]*)?>/i.exec(rewrittenText);
  const anchor = headMatch || /<html(\s[^>]*)?>/i.exec(rewrittenText);
  if (!anchor) throw new Error(`${htmlRel}: no <head> or <html> tag to carry the release-sha meta`);
  const at = anchor.index + anchor[0].length;
  const sep = rewrittenText[at] === '\n' ? '' : '\n';
  return { text: rewrittenText.slice(0, at) + '\n' + meta + sep + rewrittenText.slice(at), rewritten };
}

// Deterministic transform of one webmanifest source file: each icon src
// gains ?h=<hash of the icon's bytes>. Returns { text, rewritten }.
function transformManifest(sourceText, manifestRel, sliceDir, isProd = false) {
  if (typeof isProd !== 'boolean') {
    throw new Error(`transformManifest isProd must be an explicit boolean, got: ${isProd}`);
  }
  let data;
  try {
    data = JSON.parse(sourceText);
  } catch (e) {
    throw new Error(`${manifestRel}: not valid JSON: ${e.message}`);
  }
  const refDir = path.posix.dirname(manifestRel);
  const resolve = makeResolver(sliceDir, refDir, { isProd });
  const hashFor = (target) => contentHash12(target);
  let rewritten = 0;
  if (Array.isArray(data.icons)) {
    for (const icon of data.icons) {
      if (icon && typeof icon.src === 'string') {
        const next = rewriteAssetUrl(icon.src, resolve, hashFor);
        if (next === null) throw new Error(`${manifestRel}: icon src is not a local asset: ${icon.src}`);
        if (next !== icon.src) { icon.src = next; rewritten++; }
      }
    }
  }
  return { text: JSON.stringify(data, null, 2) + '\n', rewritten };
}

// --- Verification helpers (independent of the transform where it matters) ---

// Strip the v/h version params from one URL (path, other params and any
// #fragment preserved). Used only by the scope checks.
function stripVersionParamsFromUrl(url) {
  const { pathname, query, fragment } = splitUrl(url);
  if (query === null) return url;
  const parsed = parseQuery(query);
  const kept = parsed.pairs.filter(([k]) => k !== 'v' && k !== 'h');
  if (kept.length === 0) return pathname + fragment;
  return pathname + '?' + buildQuery({ pairs: kept, amp: parsed.amp }) + fragment;
}

// Normalize HTML for the scope check: strip v/h params from every
// src/href. The release-sha meta line is removed by assertHtmlScope,
// which knows exactly what the transform inserted (it depends on the
// source byte after <head>). If the transform touched anything else (a
// path, another param, a gameplay byte), the normalized source and
// artifact differ and verification fails.
function normalizeHtmlForScope(text) {
  return splitComments(text).map(([isComment, chunk]) => {
    if (isComment) return chunk;
    return chunk.replace(ATTR_RE, (m, pre, quote, url) => pre + quote + stripVersionParamsFromUrl(url) + quote);
  }).join('');
}

/* Theme resolver scope: the transform inlines the resolver bytes
 * at the source token. Re-derive the same tag from the source tree
 * when it is known (and require the artifact's block to be exactly
 * it); with no source tree, assertHtmlScope collapses the
 * artifact's block back to the token so the remaining comparison
 * is token-to-token. Returns the source text to compare. */
function assertThemeResolverScope(sourceText, artifactText, label, sourceDir) {
  if (sourceText.includes(THEME_RESOLVER_TOKEN) && sourceDir) {
    const tag = themeResolverTag(sourceDir);
    if (!artifactText.includes(tag)) {
      throw new Error(`${label}: deployed HTML does not carry this source's theme resolver bytes`);
    }
    return themeResolverInline(sourceText, sourceDir);
  }
  return sourceText;
}

/* Nonproduction artifacts carry the error-trap tag as the last
 * inserted line. Extract it from the artifact (path depth and ?h
 * shape checked); when the source dir is given, require it to be
 * exactly the tag this source's trap bytes produce. Returns the
 * inserted text ('' when none). */
function errorTrapInserted(artifactText, label, htmlRel, isProd, sourceDir) {
  let trapInserted = '';
  if (!isProd) {
    const depth = htmlRel.split('/').length - 1;
    const trapRe = new RegExp('\\n(<script src="'
      + '\\.\\./'.repeat(depth) + 'error-trap\\.js\\?h=[a-f0-9]{12}"></script>)');
    const trapMatch = trapRe.exec(artifactText);
    if (trapMatch) {
      if (sourceDir && trapMatch[1] !== errorTrapTag(sourceDir, htmlRel)) {
        throw new Error(`${label}: error-trap tag does not name this source's trap bytes`);
      }
      trapInserted = '\n' + trapMatch[1];
    } else if (sourceDir && devAssetsPresent(sourceDir)) {
      throw new Error(`${label}: deployed HTML is missing the test-slice error-trap tag`);
    }
  }
  if (isProd && artifactText.includes('error-trap')) {
    throw new Error(`${label}: production HTML must not reference the error trap`);
  }
  return trapInserted;
}

function assertHtmlScope(sourceText, artifactText, label, htmlRel, isProd, sourceDir) {
  const seo = seoMeta(htmlRel, isProd);
  assertNoSourceSeoTags(sourceText, htmlRel);
  sourceText = seasonalMarkup(sourceText, htmlRel, sourceDir, isProd);
  sourceText = assertThemeResolverScope(sourceText, artifactText, label, sourceDir);
  // The transform inserts "\n<meta name="release-sha" ...>" after the
  // opening <head...> (or <html...>), plus a trailing "\n" when the source
  // has no newline there already — so the meta is always its own line.
  // Re-derive that exact inserted string from the source and remove its
  // one occurrence from the artifact; what remains must be the source
  // with only v/h query params changed.
  const metaMatch = /<meta name="release-sha" content="([0-9a-f]{40})">\n<meta name="analytics-release" content="([0-9a-f]{40}|unattributed)">/.exec(artifactText);
  if (!metaMatch) throw new Error(`${label}: deployed HTML has no release-sha meta`);
  const anchor = /<head(\s[^>]*)?>/i.exec(sourceText) || /<html(\s[^>]*)?>/i.exec(sourceText);
  if (!anchor) throw new Error(`${label}: source has no <head> or <html> tag`);
  const at = anchor.index + anchor[0].length;
  const trapInserted = errorTrapInserted(artifactText, label, htmlRel, isProd, sourceDir);
  const inserted = '\n<meta name="release-sha" content="' + metaMatch[1] + '">'
    + '\n<meta name="analytics-release" content="' + metaMatch[2] + '">'
    + seo
    + trapInserted
    + (sourceText[at] === '\n' ? '' : '\n');
  let stripped = artifactText.replace(inserted, '');
  if (!sourceDir && sourceText.includes(THEME_RESOLVER_TOKEN)) {
    stripped = stripped.replace(
      /<script data-theme-resolver>\n[\s\S]*?\n<\/script>/, THEME_RESOLVER_TOKEN);
  }
  /* Privacy notice only: the deployment-injected operator address
   * (or its pre-collection fallback) replaces the source token. */
  if (sourceText.includes('<!--OPERATOR_MAILING_ADDRESS-->')) {
    const address = process.env.OPERATOR_MAILING_ADDRESS;
    const replacement = address
      ? address.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      : 'Mailing address published before statistics collection begins.';
    stripped = stripped.replace(replacement, '<!--OPERATOR_MAILING_ADDRESS-->');
  }
  if (stripped === artifactText) {
    throw new Error(`${label}: deployed HTML does not contain the expected release-sha meta line`);
  }
  if (normalizeHtmlForScope(sourceText) !== normalizeHtmlForScope(stripped)) {
    throw new Error(`${label}: transformed HTML differs from source by more than the injected identity/SEO lines and ?v/?h params`);
  }
}

function normalizeManifestForScope(text) {
  const data = JSON.parse(text);
  if (Array.isArray(data.icons)) {
    for (const icon of data.icons) {
      if (icon && typeof icon.src === 'string') icon.src = stripVersionParamsFromUrl(icon.src);
    }
  }
  return JSON.stringify(data);
}

function assertManifestScope(sourceText, artifactText, label) {
  if (normalizeManifestForScope(sourceText) !== normalizeManifestForScope(artifactText)) {
    throw new Error(`${label}: transformed manifest differs from source by more than icon ?v/?h params`);
  }
}

// Independent of the transform: read the deployed HTML, resolve every
// local asset reference in it against the deployed slice, and prove the
// ?h on the URL is the hash of the bytes actually deployed.
function checkArtifactAssetRefs(artifactText, htmlRel, artifactDir, label) {
  const refDir = path.posix.dirname(htmlRel);
  const resolve = makeResolver(artifactDir, refDir);
  let refs = 0;
  for (const [isComment, chunk] of splitComments(artifactText)) {
    if (isComment) continue;
    for (const m of chunk.matchAll(ATTR_RE)) {
      const url = m[3];
      if (!isLocalUrl(url)) continue;
      const { pathname, query } = splitUrl(url);
      if (!pathname) continue;
      if (!ASSET_EXTS.includes(path.posix.extname(pathname))) continue;
      const target = resolve(pathname);
      const targetStat = lstatOrNull(target);
      if (!targetStat || targetStat.isSymbolicLink() || !targetStat.isFile()) {
        throw new Error(`${label}: deployed HTML references a missing file: ${url}`);
      }
      const actual = contentHash12(target);
      const h = parseQuery(query).pairs.find(([k]) => k === 'h');
      if (!h || h[1] !== actual) {
        throw new Error(`${label}: ?h mismatch for ${url}: URL names ${h ? h[1] : '(none)'}, deployed file hashes to ${actual}`);
      }
      refs++;
    }
  }
  return refs;
}

// Same check for a deployed manifest's icon srcs.
function checkManifestAssetRefs(artifactText, manifestRel, artifactDir, label) {
  const data = JSON.parse(artifactText);
  const refDir = path.posix.dirname(manifestRel);
  const resolve = makeResolver(artifactDir, refDir);
  let refs = 0;
  if (Array.isArray(data.icons)) {
    for (const icon of data.icons) {
      if (!icon || typeof icon.src !== 'string') continue;
      const { pathname, query } = splitUrl(icon.src);
      const target = resolve(pathname);
      const targetStat = lstatOrNull(target);
      if (!targetStat || targetStat.isSymbolicLink() || !targetStat.isFile()) {
        throw new Error(`${label}: deployed manifest references a missing file: ${icon.src}`);
      }
      const actual = contentHash12(target);
      const h = parseQuery(query).pairs.find(([k]) => k === 'h');
      if (!h || h[1] !== actual) {
        throw new Error(`${label}: ?h mismatch for ${icon.src}: URL names ${h ? h[1] : '(none)'}, deployed file hashes to ${actual}`);
      }
      refs++;
    }
  }
  return refs;
}

const EXCLUDE_TOP = new Set(['.git', '.github', '.gitignore', 'PRODUCTION_SHA', 'scripts']);

// Credential files, local databases, database exports, and private
// telemetry reports must never reach a published slice, even if one is
// accidentally created in the source tree. Matches any path segment.
function isSensitiveFile(rel) {
  return rel.split('/').some((segment) => {
    const name = segment.toLowerCase();
    return name === '.env' || name.startsWith('.env.') ||
      name === '.dev.vars' || name.startsWith('.dev.vars.') ||
      name === '.npmrc' || name === '.netrc' ||
      name === '.wrangler' || name === 'node_modules' ||
      name === '.aws' || name === '.ssh' ||
      name === 'credentials' || name === 'credentials.json' ||
      name.startsWith('id_rsa') || name.startsWith('id_ed25519') ||
      /\.(pem|key|p12|pfx)$/.test(name) ||
      /\.(sqlite3?|db)(-.+)?$/.test(name) ||
      /\.sql$/.test(name) ||
      /(report|export|telemetry).*\.json$/.test(name);
  });
}

// Relative paths (forward slashes) of every regular file under dir, sorted.
// With pruneExcludedTop (source walks), excluded top-level entries are not
// descended into at all: deployment tooling under scripts/ may contain a
// local node_modules (scripts/cloudflare/) full of symlinks, and excluded
// files must neither reach a slice nor break assembly. Artifact walks do
// not prune, so a leaked scripts/ in the artifact is still caught.
function listFiles(dir, base = dir, pruneExcludedTop = false) {
  if (dir === base) assertGenuineDirectory(dir, 'source root');
  const found = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (pruneExcludedTop && dir === base && EXCLUDE_TOP.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) throw new Error(`refusing to copy symlink: ${full}`);
    if (entry.isDirectory()) found.push(...listFiles(full, base, pruneExcludedTop));
    else if (entry.isFile()) found.push(path.relative(base, full).split(path.sep).join('/'));
    else throw new Error(`refusing non-regular entry in source tree: ${full}`);
  }
  return found.sort();
}

// Copy src into dest, skipping deployment-only top-level entries. When
// isProd is true, a top-level `test/` in the source is also skipped: a
// production checkout from before the canonical refactor still contains
// the old staging folder, and it must never reach the production slice.
// HTML and manifest files are transformed deterministically (content-hash
// URLs + release-sha meta); every other file is copied byte-for-byte.
function copyTree(src, dest, isProd, sliceSha, analyticsRelease = 'unattributed') {
  if (typeof isProd !== 'boolean') throw new Error(`copyTree isProd must be an explicit boolean, got: ${isProd}`);
  assertGenuineDirectory(src, 'slice source root');
  const files = expectedSourceFiles(src, isProd);
  for (const rel of files) {
    const from = sourcePath(src, rel, isProd);
    const to = path.join(dest, rel);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    if (rel.endsWith('.html')) {
      fs.writeFileSync(to, transformHtml(fs.readFileSync(from, 'utf8'), rel, src, sliceSha, analyticsRelease, isProd).text);
    } else if (rel.endsWith('.webmanifest')) {
      fs.writeFileSync(to, transformManifest(fs.readFileSync(from, 'utf8'), rel, src, isProd).text);
    } else {
      fs.copyFileSync(from, to);
    }
  }
  if (isProd) {
    // A sitemap that silently drops a listed page is worse than a
    // loud failure: every SITEMAP_PAGES entry must exist in this
    // slice's source, or the build stops.
    for (const rel of SITEMAP_PAGES) {
      if (!files.includes(rel)) {
        throw new Error(`sitemap page missing from the production source: ${rel}`);
      }
    }
    fs.mkdirSync(dest, { recursive: true });
    for (const rel of GENERATED_FILES) {
      fs.writeFileSync(path.join(dest, rel), generatedFileBytes(rel));
    }
  }
  // The Option G offline keeper is generated for every slice.
  fs.mkdirSync(dest, { recursive: true });
  fs.writeFileSync(path.join(dest, SW_FILE),
    buildServiceWorker(src, isProd, sliceSha, analyticsRelease));
}

function expectedSourceFiles(sourceDir, isProd) {
  const files = listFiles(sourceDir, sourceDir, true).filter((rel) => {
    if (DEV_FILES.includes(rel)) throw new Error('Reserved test asset: ' + rel);
    if (GENERATED_FILES.includes(rel)) throw new Error('Reserved assembler-generated file: ' + rel);
    if (rel === SW_FILE) throw new Error('Reserved assembler-generated file: ' + rel);
    const top = rel.split('/')[0];
    if (EXCLUDE_TOP.has(top)) return false;
    if (isSensitiveFile(rel)) return false;
    if (isProd && top === 'test') return false;
    return true;
  });
  if (!isProd && files.includes('seasonal-calendar.js')) {
    for (const rel of DEV_FILES) {
      sourcePath(sourceDir, rel, false);
      files.push(rel);
    }
  }
  return files;
}

function writeRelease(file, environment, sha, testSha) {
  const data = {
    environment,
    sha,
    test_sha: testSha,
    built_at: new Date().toISOString(),
    // Option G kill switch: when a later release.json sets this
    // true, release-check unregisters the offline keeper and
    // deletes its sealed caches (see release-check.js). Validators
    // read release.json field by field and tolerate the added field.
    kill: false,
  };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
}

function verifySlice(artifactDir, sourceDir, label, isProd, sliceSha, analyticsRelease = 'unattributed') {
  if (typeof isProd !== 'boolean') throw new Error(`verifySlice isProd must be an explicit boolean, got: ${isProd}`);
  assertGenuineDirectory(artifactDir, 'artifact slice root');
  assertGenuineDirectory(sourceDir, 'slice source root');
  // The production artifact directory also holds the test/
  // subdirectory; it belongs to its own slice, not this one.
  const artifactFiles = listFiles(artifactDir)
    .filter((f) => f !== 'release.json')
    .filter((f) => !isProd || !f.startsWith('test/'));
  let checked = 0;
  let transformed = 0;
  let refs = 0;
  const allowed = new Set(expectedSourceFiles(sourceDir, isProd));
  if (isProd) for (const rel of GENERATED_FILES) allowed.add(rel);
  allowed.add(SW_FILE);
  for (const rel of artifactFiles) {
    if (!allowed.has(rel)) throw new Error(label + ': artifact file has no source: ' + rel);
    const artifactFile = path.join(artifactDir, rel);
    if (rel === SW_FILE) {
      // Assembler-generated in every slice: when present, the bytes
      // must be exactly the generated worker for this slice's SHA
      // and manifest. Absence is tolerated only for artifacts from
      // the previously pinned assembler (see the header note).
      const expected = buildServiceWorker(sourceDir, isProd, sliceSha, analyticsRelease);
      if (fs.readFileSync(artifactFile, 'utf8') !== expected) {
        throw new Error(`${label}: generated file is not the assembler's exact bytes: ${rel}`);
      }
      checked++;
      continue;
    }
    if (GENERATED_FILES.includes(rel)) {
      // Assembler-generated (production only; a nonproduction slice
      // carrying one already failed the allowed check above): when
      // present, the deployed bytes must be exactly the generated
      // bytes. Absence is tolerated only for artifacts assembled by
      // the previously pinned assembler (see the header note).
      if (fs.readFileSync(artifactFile, 'utf8') !== generatedFileBytes(rel)) {
        throw new Error(`${label}: generated file is not the assembler's exact bytes: ${rel}`);
      }
      checked++;
      continue;
    }
    const sourceFile = sourcePath(sourceDir, rel, isProd);
    const sourceStat = lstatOrNull(sourceFile);
    if (!sourceStat) {
      throw new Error(`${label}: artifact file has no source: ${rel}`);
    }
    if (sourceStat.isSymbolicLink() || !sourceStat.isFile()
        || !assertNoSymlinkComponents(path.resolve(sourceDir), sourceFile, 'source file')) {
      throw new Error(`${label}: artifact file source is not a regular contained file: ${rel}`);
    }
    if (rel.endsWith('.html')) {
      // (b) The deployed HTML is exactly the deterministic transform of
      // its source, and the transform touched nothing but asset-query
      // params and the one meta line; (c) every ?h names the deployed
      // file's actual bytes.
      const sourceText = fs.readFileSync(sourceFile, 'utf8');
      const artifactText = fs.readFileSync(artifactFile, 'utf8');
      const expected = transformHtml(sourceText, rel, sourceDir, sliceSha, analyticsRelease, isProd).text;
      if (artifactText !== expected) {
        throw new Error(`${label}: HTML is not the deterministic transform of its source: ${rel}`);
      }
      assertHtmlScope(sourceText, artifactText, `${label}: ${rel}`, rel, isProd, sourceDir);
      refs += checkArtifactAssetRefs(artifactText, rel, artifactDir, `${label}: ${rel}`);
      transformed++;
    } else if (rel.endsWith('.webmanifest')) {
      const sourceText = fs.readFileSync(sourceFile, 'utf8');
      const artifactText = fs.readFileSync(artifactFile, 'utf8');
      const expected = transformManifest(sourceText, rel, sourceDir, isProd).text;
      if (artifactText !== expected) {
        throw new Error(`${label}: manifest is not the deterministic transform of its source: ${rel}`);
      }
      assertManifestScope(sourceText, artifactText, `${label}: ${rel}`);
      refs += checkManifestAssetRefs(artifactText, rel, artifactDir, `${label}: ${rel}`);
      transformed++;
    } else {
      // (a) Every other file is byte-identical to its source.
      if (sha256File(artifactFile) !== sha256File(sourceFile)) {
        throw new Error(`${label}: byte mismatch vs source: ${rel}`);
      }
    }
    checked++;
  }
  for (const rel of allowed) {
    // Generated files are permitted in a production artifact but not
    // required of one (previously pinned assembler; see above).
    if (GENERATED_FILES.includes(rel)) continue;
    if (rel === SW_FILE) continue;
    if (!artifactFiles.includes(rel)) throw new Error(`${label}: source file missing from artifact: ${rel}`);
  }
  // (The artifact root also holds the test/ subdirectory; that is
  // the other slice, verified separately below, not production
  // files. The byte comparison above already
  // proves the production files are exactly the production checkout's
  // root files: a file smuggled in from the production checkout's own
  // test/ folder would have no source at the production root and fail
  // the check.)
  for (const rel of artifactFiles) {
    if (isSensitiveFile(rel)) {
      throw new Error(`${label}: artifact must not contain sensitive file ${rel}`);
    }
  }
  for (const bad of ['.github', '.gitignore', 'PRODUCTION_SHA', 'scripts']) {
    if (fs.existsSync(path.join(artifactDir, bad))) {
      throw new Error(`${label}: artifact must not contain ${bad}`);
    }
  }
  const release = JSON.parse(fs.readFileSync(path.join(artifactDir, 'release.json'), 'utf8'));
  if (release.environment !== label) throw new Error(`${label}: release.json environment is ${release.environment}`);
  return { checked, transformed, refs };
}

// Verify an already-assembled artifact directory against its four
// sources. Exported for tests: assemble once, tamper, re-verify, expect a
// loud failure.
function analyticsReleaseFor(sliceSha, shas) {
  /* Both slices are public (production and test), so a slice SHA
   * names its own public release. Anything else fails closed to the
   * unattributed cohort (also the assembler's default for callers
   * that do not pass a release; see copyTree/verifySlice defaults). */
  return (sliceSha === shas.prod || sliceSha === shas.test)
    ? sliceSha : 'unattributed';
}

function verifyArtifact(outDir, sources, shas) {
  return {
    production: verifySlice(outDir, sources.prod, 'production', true, shas.prod,
      analyticsReleaseFor(shas.prod, shas)),
    test: verifySlice(path.join(outDir, 'test'), sources.test, 'test', false, shas.test,
      analyticsReleaseFor(shas.test, shas)),
  };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const prodDir = path.resolve(args.prod);
  const testCheckout = path.resolve(args.test);
  const outDir = path.resolve(args.out);
  const prodSha = args['prod-sha'];
  const testSha = args['test-sha'];

  // The app tree is the checkout's `test/` subdirectory while the
  // transitional root+test/ layout is still in the repo, and the
  // checkout's root once the canonical refactor lands. Production is
  // always its checkout root. Every root is containment-checked
  // before assembly reads its contents (see appTree).
  assertGenuineDirectory(prodDir, 'production checkout');
  const testDir = appTree(testCheckout, 'test checkout');
  console.log(`test tree: ${testDir}`);
  console.log(`prod tree: ${prodDir}`);

  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  const shas = { prod: prodSha, test: testSha };
  copyTree(prodDir, outDir, true, prodSha, analyticsReleaseFor(prodSha, shas));
  copyTree(testDir, path.join(outDir, 'test'), false, testSha, analyticsReleaseFor(testSha, shas));

  writeRelease(path.join(outDir, 'release.json'), 'production', prodSha, testSha);
  writeRelease(path.join(outDir, 'test', 'release.json'), 'test', testSha, testSha);

  const result = verifyArtifact(outDir, { prod: prodDir, test: testDir },
    { prod: prodSha, test: testSha });

  for (const [label, r] of Object.entries(result)) {
    console.log(`verified: ${label} ${r.checked} files (${r.transformed} transformed, ${r.refs} asset refs hash-checked)`);
  }
  console.log(`production sha ${prodSha}, test sha ${testSha}`);
}

if (require.main === module) main();

module.exports = {
  appTree,
  assertGenuineDirectory,
  seoMeta,
  SITE_ORIGIN,
  SITEMAP_PAGES,
  GENERATED_FILES,
  SW_FILE,
  buildServiceWorker,
  swManifestEntries,
  writeRelease,
  sitemapUrlFor,
  buildSitemapXml,
  buildRobotsTxt,
  generatedFileBytes,
  transformHtml,
  errorTrapTag,
  THEME_RESOLVER_TOKEN,
  themeResolverTag,
  themeResolverInline,
  transformManifest,
  rewriteAssetUrl,
  contentHash12,
  deployHash12,
  normalizeHtmlForScope,
  assertHtmlScope,
  checkArtifactAssetRefs,
  verifyArtifact,
  verifySlice,
  copyTree,
  listFiles,
  isSensitiveFile,
  analyticsReleaseFor,
};
