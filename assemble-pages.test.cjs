/* NODE_PATH=/home/hatch/workspace/cancellation-quest/node_modules node assemble-pages.test.cjs
 * Assembler (scripts/assemble-pages.cjs): deterministic content-based
 * asset versioning + page identity, with strict verification.
 *
 * Covers, on fixtures and on the real repo:
 *   - ?v=N (and stale ?h=) replaced by ?h=<first 12 hex of sha256 of the
 *     referenced file's deployed bytes>; other query params, path
 *     spelling, ./ prefixes and #fragments preserved; non-asset URLs
 *     (page links, fragments, absolute URLs) untouched; HTML comments
 *     never rewritten; missing or escaping references fail loudly.
 *   - <meta name="release-sha"> injected immediately after <head> (or
 *     <html> for a page with no <head>), per-slice SHA.
 *   - SEO exception, explicit isProd flag only (fail-closed, never SHA
 *     inference): production index.html gets exactly one canonical,
 *     every nonproduction HTML page exactly one robots noindex, other
 *     production pages neither; source canonical/robots rejected;
 *     removed/altered SEO tags fail scope + artifact verification.
 *   - Assembler-generated production SEO files: sitemap.xml (exactly
 *     the SITEMAP_PAGES URLs, valid sitemap XML, loc only) and
 *     robots.txt (only the Sitemap line, no crawl directives) exist
 *     in the production slice only, byte-exact; a source-carried
 *     sitemap.xml/robots.txt is rejected, a listed page missing from
 *     the production source fails the build, and an edited or
 *     misplaced generated file fails verification. Absence from a
 *     production artifact is tolerated only so the verify job can
 *     cross-check artifacts from the previously pinned assembler,
 *     which predates the generation. On the real repo every source
 *     HTML page is either sitemap-listed or explicitly excluded, so
 *     a new page forces a sitemap decision.
 *   - Changed asset gets a new URL with no manual bump; unchanged asset
 *     keeps its URL; rollback works (an older slice's HTML names the old
 *     bytes and those URLs still resolve to them).
 *   - site.webmanifest icons gain ?h too, and the manifest URL in HTML
 *     names the hash of the *deployed* (transformed) manifest bytes.
 *   - Verification fails loudly on tampering: a flipped byte in a .js
 *     file, a wrong ?h, or a changed gameplay byte inside HTML.
 *   - Source containment: genuine modern/legacy roots assemble; a
 *     symlinked checkout, legacy `test` link (outside, internal, or
 *     dangling), non-directory `test`, nested link, or asset reference
 *     through a link / into excluded or sensitive paths is rejected
 *     before any outside file can be copied.
 *   - Audio stays deliberately unversioned (see the residual note in the
 *     assembler header): the clip-path construction has no query, and
 *     the assembler proves every .js file byte-identical.
 */
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const A = require('./scripts/assemble-pages.cjs');

const root = __dirname;
const SHA_A = 'a'.repeat(40);
const SHA_B = 'b'.repeat(40);

function sha12(buf) {
  return crypto.createHash('sha256').update(Buffer.isBuffer(buf) ? buf : Buffer.from(buf)).digest('hex').slice(0, 12);
}

function writeTree(dir, files) {
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
  }
}

function tmpdir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'assemble-test-'));
}

// Fixture slice, state 1. Asset bytes are short strings so their hashes
// are easy to recompute by hand in the assertions below.
function fixtureFiles(aJs = "console.log('a v1');\n", pic = 'PNG-BYTES-V1') {
  return {
    'index.html': '<!DOCTYPE html><html lang="en"><head>\n'
      + '<meta charset="utf-8">\n<title>Fixture</title>\n'
      + '<link rel="icon" href="./favicon.ico">\n'
      + '<link rel="apple-touch-icon" href="./apple-touch-icon.png">\n'
      + '<link rel="manifest" href="./site.webmanifest?v=2">\n'
      + '<link rel="stylesheet" href="a.css?v=3">\n'
      + '<link rel="stylesheet" href="sub/b.css?x=1&v=9">\n'
      + '</head><body>\n'
      + '<!-- a ghost.js reference in prose is not rewritten -->\n'
      + '<img src="art/pic.png?v=1">\n'
      + '<svg><image href="art/pic.png?v=1"/></svg>\n'
      + '<svg><use href="#thing"/></svg>\n'
      + '<a href="other.html?theme=cars">other</a>\n'
      + '<a href="https://example.test/x.js?v=1">ext</a>\n'
      + '<script src="a.js?v=7"></script>\n'
      + '<script src="a.js?h=deadbeefcafe"></script>\n'
      + '</body></html>\n',
    'sub/page.html': '<!DOCTYPE html><html lang="en"><head><title>Sub</title></head><body>'
      + '<script src="../a.js?v=7"></script><img src="../art/pic.png"></body></html>\n',
    'nohead.html': '<!doctype html><html lang="en"><meta charset="utf-8"><title>No head</title><p>hi</p></html>\n',
    'other.html': '<!DOCTYPE html><html lang="en"><head><title>Other</title></head><body>x</body></html>\n',
    'privacy.html': '<!DOCTYPE html><html lang="en"><head><title>Privacy</title></head><body>p</body></html>\n',
    'install.html': '<!DOCTYPE html><html lang="en"><head><title>Install</title></head><body>i</body></html>\n',
    'a.js': aJs,
    'a.css': 'body { color: red; }\n',
    'notes.md': 'fixture notes\n',
    'tool.cjs': '/* node-side fixture */\n',
    'scripts/seasonal/error-trap.js': '/* fixture error trap */\n',
    'scripts/seasonal/dev-config.html': '<!DOCTYPE html><html><head><title>Dev</title></head><body>d</body></html>\n',
    'scripts/seasonal/seasonal-clock.js': '/* fixture seasonal clock */\n',
    'seasonal-calendar.js': '/* fixture seasonal calendar */\n',
    'sub/b.css': 'p { margin: 0; }\n',
    'art/pic.png': pic,
    'favicon.ico': 'ICO',
    'apple-touch-icon.png': 'APPLE',
    'app-icon-192.png': 'ICON192',
    'app-icon-512.png': 'ICON512',
    'site.webmanifest': JSON.stringify({
      name: 'Fixture',
      icons: [
        { src: './app-icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: './app-icon-512.png', sizes: '512x512', type: 'image/png' },
      ],
    }, null, 2) + '\n',
  };
}

function assembleTwo(srcDir, outDir, shas) {
  // Mirror main(): copy + transform each slice, write release.json files,
  // then verify. The two slices share one fixture source here.
  A.copyTree(srcDir, outDir, true, shas.prod, A.analyticsReleaseFor(shas.prod, shas));
  A.copyTree(srcDir, path.join(outDir, 'test'), false, shas.test, A.analyticsReleaseFor(shas.test, shas));
  for (const [sub, env, sha] of [['', 'production', shas.prod], ['test', 'test', shas.test]]) {
    fs.writeFileSync(path.join(outDir, sub, 'release.json'),
      JSON.stringify({ environment: env, sha, test_sha: shas.test, built_at: '2026-01-01T00:00:00.000Z' }, null, 2) + '\n');
  }
  return A.verifyArtifact(outDir, { prod: srcDir, test: srcDir }, shas);
}

(async () => {
  let checks = 0;
  const tmp = tmpdir();
  try {
    // (1) transformHtml unit rules on fixtures.
    const srcDir = path.join(tmp, 'src1');
    writeTree(srcDir, fixtureFiles());
    const html = fs.readFileSync(path.join(srcDir, 'index.html'), 'utf8');
    const { text, rewritten } = A.transformHtml(html, 'index.html', srcDir, SHA_A, 'unattributed', true);
    const hJs = sha12("console.log('a v1');\n");
    const hCss = sha12('body { color: red; }\n');
    const hSubCss = sha12('p { margin: 0; }\n');
    const hPic = sha12('PNG-BYTES-V1');
    const hTrap = sha12('/* fixture error trap */\n');
    const hIco = sha12('ICO');
    const hApple = sha12('APPLE');
    const hManifest = A.deployHash12(path.join(srcDir, 'site.webmanifest'), srcDir);
    assert.equal(rewritten, 9, 'nine asset URLs rewritten (manifest, 2 css, 2 pic refs, favicon, apple icon, 2 script refs)');
    assert(text.includes(`<link rel="manifest" href="./site.webmanifest?h=${hManifest}">`), 'manifest ?v=2 replaced by deployed-manifest ?h');
    assert(text.includes(`<link rel="stylesheet" href="a.css?h=${hCss}">`), 'css ?v= replaced by ?h');
    assert(text.includes(`<link rel="stylesheet" href="sub/b.css?x=1&h=${hSubCss}">`), 'other query param preserved, ?v= replaced in place');
    assert(text.includes(`<img src="art/pic.png?h=${hPic}">`), 'png ?v= replaced by ?h');
    assert(text.includes(`<image href="art/pic.png?h=${hPic}"/>`), 'svg image href rewritten too');
    assert(text.includes(`<link rel="icon" href="./favicon.ico?h=${hIco}">`), './ prefix preserved, query appended');
    assert(text.includes(`<link rel="apple-touch-icon" href="./apple-touch-icon.png?h=${hApple}">`), 'unversioned asset gains ?h');
    assert(text.includes(`<script src="a.js?h=${hJs}"></script>`), 'js ?v= replaced by ?h');
    assert.equal((text.match(new RegExp(`a\\.js\\?h=${hJs}`, 'g')) || []).length, 2, 'stale ?h= replaced by the true hash (both script refs)');
    assert(text.includes('<a href="other.html?theme=cars">other</a>'), 'page link untouched');
    assert(text.includes('<a href="https://example.test/x.js?v=1">ext</a>'), 'absolute URL untouched');
    assert(text.includes('<use href="#thing"/>'), 'fragment-only href untouched');
    assert(text.includes('<!-- a ghost.js reference in prose is not rewritten -->'), 'HTML comment prose never rewritten');
    assert(!text.includes('ghost.js?h='), 'no ?h invented for a file named only in a comment');
    for (const m of text.matchAll(/(?:src|href)="([^"]*)"/g)) {
      const url = m[1];
      if (url.startsWith('http') || url.startsWith('#')) continue;
      assert(!url.includes('?v=') && !url.includes('&v='), `no stale ?v= on local URL ${url}`);
    }
    assert(text.includes(`<head>\n<meta name="release-sha" content="${SHA_A}">\n<meta name="analytics-release" content="unattributed">\n<link rel="canonical" href="https://mathachoo.com/">\n<meta charset="utf-8">`),
      'release-sha + analytics-release + canonical immediately after <head> on production index');
    assert.equal((text.match(/rel="canonical"/g) || []).length, 1, 'exactly one canonical on production index');
    assert(!text.includes('name="robots"'), 'no robots meta on production index');
    assert.equal((text.match(/release-sha/g) || []).length, 1, 'exactly one release-sha meta');
    assert(!text.includes('error-trap'), 'no error trap anywhere in the production transform');
    // Deterministic: same input, same bytes.
    assert.equal(A.transformHtml(html, 'index.html', srcDir, SHA_A, 'unattributed', true).text, text, 'transform is deterministic');
    // The transform touches nothing but queries and the meta line.
    A.assertHtmlScope(html, text, 'fixture index.html', 'index.html', true);
    checks++;

    // Subdirectory page: ../ resolves against the page's own directory.
    const subHtml = fs.readFileSync(path.join(srcDir, 'sub/page.html'), 'utf8');
    const subOut = A.transformHtml(subHtml, 'sub/page.html', srcDir, SHA_A, 'unattributed', false).text;
    assert(subOut.includes(`<script src="../a.js?h=${hJs}"></script>`), 'subdir page resolves ../ asset');
    assert(subOut.includes(`<img src="../art/pic.png?h=${hPic}">`), 'subdir page resolves ../ image');
    assert(subOut.includes(`<head>\n<meta name="release-sha" content="${SHA_A}">\n<meta name="analytics-release" content="unattributed">\n<meta name="robots" content="noindex">\n<script src="../error-trap.js?h=${hTrap}"></script>\n<title>Sub</title>`),
      'meta lines incl. noindex + error-trap tag inserted after mid-line <head>, own lines');
    assert(!subOut.includes('rel="canonical"'), 'no canonical on a nonproduction page');
    A.assertHtmlScope(subHtml, subOut, 'fixture sub/page.html', 'sub/page.html', false);
    checks++;

    // Page with no <head>: meta goes after <html>.
    const noHead = fs.readFileSync(path.join(srcDir, 'nohead.html'), 'utf8');
    const noHeadOut = A.transformHtml(noHead, 'nohead.html', srcDir, SHA_A, 'unattributed', false).text;
    assert(noHeadOut.includes(`<html lang="en">\n<meta name="release-sha" content="${SHA_A}">\n<meta name="analytics-release" content="unattributed">\n<meta name="robots" content="noindex">\n<script src="error-trap.js?h=${hTrap}"></script>\n<meta charset="utf-8">`),
      'no-<head> nonproduction page gets identity + noindex + error-trap tag after <html>');
    A.assertHtmlScope(noHead, noHeadOut, 'fixture nohead.html', 'nohead.html', false);
    checks++;

    // Missing asset and escaping reference fail loudly, before any copy.
    assert.throws(() => A.transformHtml('<html><head></head><body><script src="missing.js"></script></body></html>',
      'index.html', srcDir, SHA_A, 'unattributed', true), /has no file in this slice: missing\.js/, 'dangling asset reference throws');
    assert.throws(() => A.transformHtml('<html><head></head><body><script src="../escape.js"></script></body></html>',
      'index.html', srcDir, SHA_A, 'unattributed', true), /escapes the slice/, 'reference escaping the slice throws');
    assert.throws(() => A.transformHtml('<body>x</body>', 'index.html', srcDir, SHA_A, 'unattributed', true),
      /no <head> or <html> tag/, 'page with no head or html tag throws');
    checks++;

    // (2) Changed asset gets a new URL with no manual bump; unchanged
    // asset keeps its URL.
    const changed = A.transformHtml(html, 'index.html', srcDir, SHA_A, 'unattributed', true).text;
    const srcDir2 = path.join(tmp, 'src2');
    writeTree(srcDir2, fixtureFiles("console.log('a v2 — changed');\n", 'PNG-BYTES-V1'));
    const changed2 = A.transformHtml(fs.readFileSync(path.join(srcDir2, 'index.html'), 'utf8'), 'index.html', srcDir2, SHA_A, 'unattributed', true).text;
    const hJs2 = sha12("console.log('a v2 — changed');\n");
    assert.notEqual(hJs2, hJs, 'fixture sanity: changed bytes hash differently');
    assert(changed2.includes(`a.js?h=${hJs2}`) && !changed2.includes(`a.js?h=${hJs}`), 'changed asset gets a new URL');
    assert(changed2.includes(`art/pic.png?h=${hPic}`), 'unchanged asset keeps its URL');
    assert(changed.includes(`a.js?h=${hJs}`), 'old transform still names the old bytes');
    checks++;

    // (3) Rollback: assemble two different source states; the older
    // slice's HTML names the old bytes and those URLs still resolve.
    const outA = path.join(tmp, 'outA');
    const outB = path.join(tmp, 'outB');
    const rA = assembleTwo(srcDir, outA, { prod: SHA_A, test: SHA_A });
    const rB = assembleTwo(srcDir2, outB, { prod: SHA_B, test: SHA_B });
    assert.equal(rA.production.checked, rB.production.checked, 'both states assemble the same file count');
    const htmlA = fs.readFileSync(path.join(outA, 'index.html'), 'utf8');
    const htmlB = fs.readFileSync(path.join(outB, 'index.html'), 'utf8');
    assert.notEqual(htmlA, htmlB, 'new slice HTML differs from the old slice HTML');
    assert(htmlA.includes(`a.js?h=${hJs}`), 'old HTML names the old a.js hash');
    assert(htmlB.includes(`a.js?h=${hJs2}`), 'new HTML names the new a.js hash');
    assert.equal(fs.readFileSync(path.join(outA, 'a.js'), 'utf8'), "console.log('a v1');\n", 'old slice still deploys the old bytes');
    assert.equal(fs.readFileSync(path.join(outB, 'a.js'), 'utf8'), "console.log('a v2 — changed');\n", 'new slice deploys the new bytes');
    // Every ?h in the old HTML resolves to the old slice's actual bytes.
    assert.equal(A.checkArtifactAssetRefs(htmlA, 'index.html', outA, 'rollback'), 9, 'old HTML refs all hash-check against old bytes');
    // Rollback is just re-pointing: the old slice still verifies clean.
    A.verifyArtifact(outA, { prod: srcDir, test: srcDir }, { prod: SHA_A, test: SHA_A });
    checks++;

    // (4) Verification fails loudly on tampering.
    function expectVerifyThrows(outDir, sources, shas, label) {
      assert.throws(() => A.verifyArtifact(outDir, sources, shas), Error, label);
    }
    const sources = { prod: srcDir, test: srcDir };
    const shas = { prod: SHA_A, test: SHA_A };
    {
      const tampered = path.join(tmp, 'tamper-js');
      fs.cpSync(outA, tampered, { recursive: true });
      fs.appendFileSync(path.join(tampered, 'a.js'), '// tampered\n');
      expectVerifyThrows(tampered, sources, shas, 'flipped gameplay byte in a .js file must fail verification');
    }
    {
      const tampered = path.join(tmp, 'tamper-hash');
      fs.cpSync(outA, tampered, { recursive: true });
      const f = path.join(tampered, 'index.html');
      fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(`a.js?h=${hJs}`, `a.js?h=${'0'.repeat(12)}`));
      expectVerifyThrows(tampered, sources, shas, 'wrong ?h in HTML must fail verification');
    }
    {
      const tampered = path.join(tmp, 'tamper-html');
      fs.cpSync(outA, tampered, { recursive: true });
      const f = path.join(tampered, 'index.html');
      fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('<title>Fixture</title>', '<title>Forged</title>'));
      expectVerifyThrows(tampered, sources, shas, 'changed gameplay byte inside HTML must fail verification');
    }
    {
      const tampered = path.join(tmp, 'tamper-manifest');
      fs.cpSync(outA, tampered, { recursive: true });
      const f = path.join(tampered, 'site.webmanifest');
      fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(`app-icon-192.png?h=${sha12('ICON192')}`, `app-icon-192.png?h=${'0'.repeat(12)}`));
      expectVerifyThrows(tampered, sources, shas, 'wrong ?h in the manifest must fail verification');
    }
    {
      const tampered = path.join(tmp, 'tamper-meta');
      fs.cpSync(outA, tampered, { recursive: true });
      const f = path.join(tampered, 'index.html');
      fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(SHA_A, SHA_B));
      expectVerifyThrows(tampered, sources, shas, 'wrong release-sha meta must fail verification');
    }
    checks++;


    // (4b) SEO policy: explicit slice flag, fail-closed, tamper-proof.
    {
      const CANON = '<link rel="canonical" href="https://mathachoo.com/">';
      const NOINDEX = '<meta name="robots" content="noindex">';
      const count = (s, needle) => s.split(needle).length - 1;
      assert.equal(A.seoMeta('index.html', true), '\n' + CANON, 'prod index: canonical');
      assert.equal(A.seoMeta('games.html', true), '', 'prod other page: no SEO tag');
      assert.equal(A.seoMeta('nested/page.html', true), '', 'prod nested page: no SEO tag');
      for (const rel of ['index.html', 'games.html', 'nested/page.html']) {
        assert.equal(A.seoMeta(rel, false), '\n' + NOINDEX, `nonprod ${rel}: noindex`);
      }
      // Fail closed: a missing/non-boolean flag throws everywhere, so a
      // forgotten flag can never silently leak an indexable slice.
      for (const bad of [undefined, null, 'true', 1, 0]) {
        assert.throws(() => A.seoMeta('index.html', bad), /explicit boolean/, `seoMeta rejects isProd=${bad}`);
        assert.throws(() => A.transformHtml(html, 'index.html', srcDir, SHA_A, 'unattributed', bad),
          /explicit boolean/, `transformHtml rejects isProd=${bad}`);
        assert.throws(() => A.assertHtmlScope(html, text, 'x', 'index.html', bad),
          /explicit boolean/, `assertHtmlScope rejects isProd=${bad}`);
      }
      // Production non-index page: neither tag.
      const prodOther = A.transformHtml(subHtml, 'sub/page.html', srcDir, SHA_A, 'unattributed', true).text;
      assert.equal(count(prodOther, CANON), 0, 'prod sub page: no canonical');
      assert.equal(count(prodOther, NOINDEX), 0, 'prod sub page: no noindex');
      A.assertHtmlScope(subHtml, prodOther, 'prod sub', 'sub/page.html', true);
      // Source guard: pre-existing canonical/robots (any attribute
      // order/quoting) rejected; comment prose is not a tag.
      for (const [label, snippet] of [
        ['canonical', '<link rel="canonical" href="https://example.test/">'],
        ['canonical reversed', "<link href='https://example.test/' rel='canonical'>"],
        ['robots', '<meta name="robots" content="index">'],
        ['robots reversed', '<meta content="noindex" name="robots">'],
      ]) {
        const dirty = html.replace('<title>Fixture</title>', snippet + '<title>Fixture</title>');
        assert.throws(() => A.transformHtml(dirty, 'index.html', srcDir, SHA_A, 'unattributed', true),
          /source already contains/, `source ${label} rejected`);
        assert.throws(() => A.transformHtml(dirty, 'index.html', srcDir, SHA_A, 'unattributed', false),
          /source already contains/, `source ${label} rejected in nonprod too`);
      }
      const commented = html.replace('<title>Fixture</title>',
        '<!-- <link rel="canonical" href="https://example.test/"> <meta name="robots" content="index"> --><title>Fixture</title>');
      A.transformHtml(commented, 'index.html', srcDir, SHA_A, 'unattributed', true);
      // Scope tamper: removed/altered canonical or noindex, and a body
      // change, all fail assertHtmlScope directly.
      const nonprodIndex = A.transformHtml(html, 'index.html', srcDir, SHA_A, 'unattributed', false).text;
      assert.equal(count(nonprodIndex, NOINDEX), 1, 'nonprod index: exactly one noindex');
      assert.equal(count(nonprodIndex, CANON), 0, 'nonprod index: no canonical');
      for (const [label, src, out, rel, isProd] of [
        ['canonical removed', html, text.replace('\n' + CANON, ''), 'index.html', true],
        ['canonical altered', html, text.replace('https://mathachoo.com/', 'https://example.test/'), 'index.html', true],
        ['canonical duplicated', html, text.replace(CANON, CANON + CANON), 'index.html', true],
        ['noindex removed', html, nonprodIndex.replace('\n' + NOINDEX, ''), 'index.html', false],
        ['noindex altered to index', html, nonprodIndex.replace('content="noindex"', 'content="index"'), 'index.html', false],
        ['noindex leaked to prod', html, text.replace(CANON, CANON + NOINDEX), 'index.html', true],
        ['body changed', html, text.replace('<title>Fixture</title>', '<title>Forged</title>'), 'index.html', true],
      ]) {
        assert.throws(() => A.assertHtmlScope(src, out, label, rel, isProd), Error, `scope tamper: ${label}`);
      }
      // Identical SHA in every slice (outA): only the flag differs, so
      // prod index alone carries canonical and every nonprod HTML page
      // carries exactly one noindex with no canonical.
      const prodIndex = fs.readFileSync(path.join(outA, 'index.html'), 'utf8');
      assert.equal(count(prodIndex, CANON), 1, 'identical-SHA prod index: one canonical');
      assert.equal(count(prodIndex, NOINDEX), 0, 'identical-SHA prod index: no noindex');
      for (const page of ['other.html', 'nohead.html', 'sub/page.html']) {
        const s = fs.readFileSync(path.join(outA, page), 'utf8');
        assert.equal(count(s, CANON), 0, `identical-SHA prod ${page}: no canonical`);
        assert.equal(count(s, NOINDEX), 0, `identical-SHA prod ${page}: no noindex`);
      }
      for (const sub of ['test']) {
        for (const page of ['index.html', 'other.html', 'nohead.html', 'sub/page.html']) {
          const s = fs.readFileSync(path.join(outA, sub, page), 'utf8');
          assert.equal(count(s, NOINDEX), 1, `identical-SHA ${sub}/${page}: exactly one noindex`);
          assert.equal(count(s, CANON), 0, `identical-SHA ${sub}/${page}: no canonical`);
        }
      }
      // Artifact-level tamper: stripping SEO tags from a deployed slice
      // fails verifyArtifact (expected-transform + scope checks).
      for (const [label, file, from] of [
        ['prod canonical stripped', 'index.html', '\n' + CANON],
        ['test noindex stripped', path.join('test', 'index.html'), '\n' + NOINDEX],
        ['test other-page noindex altered', path.join('test', 'other.html'), 'content="noindex"'],
      ]) {
        const tampered = path.join(tmp, 'tamper-seo-' + label.replace(/\W+/g, '-'));
        fs.cpSync(outA, tampered, { recursive: true });
        const f = path.join(tampered, file);
        const beforeText = fs.readFileSync(f, 'utf8');
        assert(beforeText.includes(from), `${label}: fixture carries the tag`);
        fs.writeFileSync(f, beforeText.replace(from, from.includes('content=') ? 'content="index"' : ''));
        expectVerifyThrows(tampered, sources, shas, `${label} must fail verification`);
      }
    }
    checks++;

    // (4c) Assembler-generated production SEO files: sitemap.xml +
    // robots.txt, production slice only, byte-exact, tamper-proof.
    {
      const EXPECTED_SITEMAP = '<?xml version="1.0" encoding="UTF-8"?>\n'
        + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + '  <url>\n    <loc>https://mathachoo.com/</loc>\n  </url>\n'
        + '  <url>\n    <loc>https://mathachoo.com/privacy.html</loc>\n  </url>\n'
        + '  <url>\n    <loc>https://mathachoo.com/install.html</loc>\n  </url>\n'
        + '</urlset>\n';
      const EXPECTED_ROBOTS = 'Sitemap: https://mathachoo.com/sitemap.xml\n';
      assert.equal(A.buildSitemapXml(), EXPECTED_SITEMAP, 'sitemap bytes are exactly the generated document');
      assert.equal(A.buildRobotsTxt(), EXPECTED_ROBOTS, 'robots.txt is exactly the one Sitemap line');
      assert(!/user-agent|disallow|allow:/i.test(A.buildRobotsTxt()), 'robots.txt carries no crawl directives');
      assert(!/lastmod|changefreq|priority/.test(A.buildSitemapXml()), 'sitemap is loc only, no fabricated metadata');
      assert.deepEqual(A.SITEMAP_PAGES.map((rel) => A.sitemapUrlFor(rel)),
        ['https://mathachoo.com/', 'https://mathachoo.com/privacy.html', 'https://mathachoo.com/install.html'],
        'sitemap URL list is the production origin only — no /test/, /ayan/, or /aliya/');
      // The generated sitemap parses as XML and yields the same locs.
      const xmlDom = new JSDOM(A.buildSitemapXml(), { contentType: 'text/xml' });
      assert.equal(xmlDom.window.document.querySelector('parsererror'), null, 'sitemap is well-formed XML');
      assert.deepEqual([...xmlDom.window.document.querySelectorAll('loc')].map((el) => el.textContent),
        ['https://mathachoo.com/', 'https://mathachoo.com/privacy.html', 'https://mathachoo.com/install.html'],
        'parsed sitemap locs match the URL list');
      xmlDom.window.close();
      // Assembled fixture (outA): production carries both files with
      // the exact bytes; the test slice carries neither.
      assert.equal(fs.readFileSync(path.join(outA, 'sitemap.xml'), 'utf8'), EXPECTED_SITEMAP,
        'production slice carries the exact sitemap');
      assert.equal(fs.readFileSync(path.join(outA, 'robots.txt'), 'utf8'), EXPECTED_ROBOTS,
        'production slice carries the exact robots.txt');
      assert(!fs.existsSync(path.join(outA, 'test', 'sitemap.xml')), 'test slice has no sitemap');
      assert(!fs.existsSync(path.join(outA, 'test', 'robots.txt')), 'test slice has no robots.txt');
      // Tamper cases fail verification: an added nonproduction URL, a
      // crawl directive smuggled into robots.txt, a missing sitemap,
      // and a sitemap leaked into the test slice.
      for (const [label, mutate] of [
        ['sitemap gains a /test/ URL', (dir) => {
          const f = path.join(dir, 'sitemap.xml');
          fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('</urlset>',
            '  <url>\n    <loc>https://mathachoo.com/test/</loc>\n  </url>\n</urlset>'));
        }],
        ['sitemap lists a noindex-bound page', (dir) => {
          const f = path.join(dir, 'sitemap.xml');
          fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('privacy.html', 'games.html'));
        }],
        ['robots.txt gains a Disallow directive', (dir) => {
          fs.appendFileSync(path.join(dir, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
        }],
        ['sitemap leaked into the test slice', (dir) => {
          fs.writeFileSync(path.join(dir, 'test', 'sitemap.xml'), EXPECTED_SITEMAP);
        }],
        ['robots.txt leaked into the test slice', (dir) => {
          fs.writeFileSync(path.join(dir, 'test', 'robots.txt'), EXPECTED_ROBOTS);
        }],
      ]) {
        const tampered = path.join(tmp, 'tamper-gen-' + label.replace(/\W+/g, '-'));
        fs.cpSync(outA, tampered, { recursive: true });
        mutate(tampered);
        expectVerifyThrows(tampered, sources, shas, `generated-file tamper: ${label}`);
      }
      // Pinned-assembler compatibility: an artifact assembled by the
      // previously pinned assembler (which predates the generation)
      // carries neither file and still verifies — that cross-check is
      // exactly what the verify job's seasonal step performs. Once
      // the pinned tooling advances, its assemblies carry both files
      // and the byte-exact checks above apply to them.
      {
        const predated = path.join(tmp, 'predated-artifact');
        fs.cpSync(outA, predated, { recursive: true });
        fs.rmSync(path.join(predated, 'sitemap.xml'));
        fs.rmSync(path.join(predated, 'robots.txt'));
        A.verifyArtifact(predated, sources, shas);
      }
      // Source guard: a source tree carrying its own sitemap.xml or
      // robots.txt is rejected before anything is copied, in either
      // slice — the assembler is the single source of both files.
      for (const rel of ['sitemap.xml', 'robots.txt']) {
        const dirty = path.join(tmp, 'src-smuggled-' + rel);
        writeTree(dirty, { ...fixtureFiles(), [rel]: 'smuggled\n' });
        assert.throws(() => A.copyTree(dirty, path.join(tmp, 'out-smuggled-' + rel), true, SHA_A),
          /Reserved assembler-generated file/, `source ${rel} rejected for production`);
        assert.throws(() => A.copyTree(dirty, path.join(tmp, 'out-smuggled-t-' + rel), false, SHA_A),
          /Reserved assembler-generated file/, `source ${rel} rejected for test`);
      }
      // A listed page missing from the production source fails the
      // build instead of silently dropping out of the sitemap.
      const incomplete = path.join(tmp, 'src-incomplete');
      const incompleteFiles = fixtureFiles();
      delete incompleteFiles['install.html'];
      writeTree(incomplete, incompleteFiles);
      assert.throws(() => A.copyTree(incomplete, path.join(tmp, 'out-incomplete'), true, SHA_A),
        /sitemap page missing from the production source: install\.html/,
        'missing sitemap page fails the production build');
      A.copyTree(incomplete, path.join(tmp, 'out-incomplete-test'), false, SHA_A);
    }
    checks++;

    // (4e) Option G offline keeper: sw.js is assembler-generated in
    // EVERY slice, byte-exact, with a sealed manifest naming the
    // full sha256 of each shell file's deployed bytes (audio,
    // release.json and sw.js itself excluded); a source-carried
    // sw.js is rejected, a tampered worker fails verification, and
    // absence is tolerated only for previously pinned artifacts.
    {
      const fullHash = (buf) => crypto.createHash('sha256')
        .update(Buffer.isBuffer(buf) ? buf : Buffer.from(buf)).digest('hex');
      for (const [sub, isProd] of [['', true], ['test', false]]) {
        const swPath = path.join(outA, sub, 'sw.js');
        assert(fs.existsSync(swPath), `${sub || 'prod'}: slice carries the generated sw.js`);
        const swText = fs.readFileSync(swPath, 'utf8');
        assert.equal(swText, A.buildServiceWorker(srcDir, isProd, SHA_A, SHA_A),
          `${sub || 'prod'}: sw.js is the assembler's exact bytes`);
        assert(swText.includes(`var BUILD_SHA = '${SHA_A}';`),
          `${sub || 'prod'}: worker names its slice SHA`);
        assert(swText.includes(`var ENV_NAME = '${isProd ? 'production' : 'test'}';`)
          && swText.includes("var CACHE = 'mathachoo-shell:' + ENV_NAME + ':' + BUILD_SHA;"),
          `${sub || 'prod'}: cache is keyed by slice + SHA`);
        const manifest = JSON.parse(/var MANIFEST = (\[.*\]);/.exec(swText)[1]);
        const byUrl = Object.fromEntries(manifest.map((e) => [e.u, e.h]));
        assert.equal(byUrl['a.js'], fullHash("console.log('a v1');\n"),
          `${sub || 'prod'}: manifest hashes a.js's deployed bytes`);
        assert.equal(byUrl['index.html'],
          fullHash(fs.readFileSync(path.join(outA, sub, 'index.html'))),
          `${sub || 'prod'}: manifest hashes the TRANSFORMED index.html bytes`);
        assert(!('sw.js' in byUrl) && !('release.json' in byUrl),
          `${sub || 'prod'}: manifest excludes the worker and release.json`);
        assert(manifest.every((e) => !e.u.endsWith('.mp3')),
          `${sub || 'prod'}: manifest excludes audio (pass-through)`);
        assert(!('notes.md' in byUrl) && !('tool.cjs' in byUrl),
          `${sub || 'prod'}: manifest excludes node-side files (docs, .cjs suites) — the shell is what pages load`);
        assert(swText.includes('url.pathname.endsWith("/release.json")'),
          `${sub || 'prod'}: worker passes release.json through`);
        assert(swText.includes('url.pathname.endsWith(".mp3")'),
          `${sub || 'prod'}: worker passes audio through`);
        assert(swText.includes('req.mode === "navigate"'),
          `${sub || 'prod'}: worker navigations are network-first`);
        assert(!swText.includes('clients.claim'),
          `${sub || 'prod'}: worker never force-controls open pages`);
      }
      // Tampered worker bytes fail verification.
      {
        const tampered = path.join(tmp, 'tamper-sw');
        fs.cpSync(outA, tampered, { recursive: true });
        fs.appendFileSync(path.join(tampered, 'test', 'sw.js'), '// tampered\n');
        expectVerifyThrows(tampered, sources, shas, 'tampered sw.js must fail verification');
      }
      // Absence tolerated (previously pinned assembler artifacts).
      {
        const predated = path.join(tmp, 'predated-sw');
        fs.cpSync(outA, predated, { recursive: true });
        fs.rmSync(path.join(predated, 'sw.js'));
        fs.rmSync(path.join(predated, 'test', 'sw.js'));
        A.verifyArtifact(predated, sources, shas);
      }
      // A source tree carrying its own sw.js is rejected.
      {
        const dirty = path.join(tmp, 'src-smuggled-sw');
        writeTree(dirty, { ...fixtureFiles(), 'sw.js': 'smuggled\n' });
        assert.throws(() => A.copyTree(dirty, path.join(tmp, 'out-smuggled-sw'), false, SHA_A),
          /Reserved assembler-generated file/, 'source sw.js rejected');
      }
      // release.json gains the assembler-written kill field.
      {
        const relFile = path.join(tmp, 'release-out.json');
        A.writeRelease(relFile, 'test', SHA_A, SHA_A);
        const rel = JSON.parse(fs.readFileSync(relFile, 'utf8'));
        assert.equal(rel.kill, false, 'release.json carries kill: false until a kill is ordered');
        assert.equal(rel.environment, 'test', 'release.json environment unchanged');
        assert.equal(rel.sha, SHA_A, 'release.json sha unchanged');
      }
    }
    checks++;

    // (5) Manifest: icons gain ?h; the manifest URL in HTML names the
    // hash of the deployed (transformed) manifest bytes.
    const manifestOut = A.transformManifest(
      fs.readFileSync(path.join(srcDir, 'site.webmanifest'), 'utf8'), 'site.webmanifest', srcDir);
    assert.equal(manifestOut.rewritten, 2, 'both manifest icons rewritten');
    const manifestData = JSON.parse(manifestOut.text);
    assert.equal(manifestData.icons[0].src, `./app-icon-192.png?h=${sha12('ICON192')}`, 'icon 192 ?h names its bytes');
    assert.equal(manifestData.icons[1].src, `./app-icon-512.png?h=${sha12('ICON512')}`, 'icon 512 ?h names its bytes');
    assert.equal(manifestData.name, 'Fixture', 'manifest content otherwise unchanged');
    assert.equal(A.deployHash12(path.join(srcDir, 'site.webmanifest'), srcDir),
      sha12(manifestOut.text), 'manifest deploy hash is the hash of the transformed bytes');
    assert(text.includes(`site.webmanifest?h=${sha12(manifestOut.text)}`), 'HTML manifest URL names the deployed manifest hash');
    checks++;

    // (6) Real repo end to end: assemble the canonical root as both
    // slices with distinct SHAs, verify, and prove the source is untouched.
    const before = {};
    for (const f of ['index.html', 'games.html', 'addition-quest.html', 'cancellation-quest.html', 'quest-celebration-preview.html', 'site.webmanifest', 'strategic-moves.js', 'profiles.js', 'games.js', 'parent-settings.js', 'quest-range.js']) {
      before[f] = sha12(fs.readFileSync(path.join(root, f)));
    }
    const outReal = path.join(tmp, 'outReal');
    const realShas = { prod: SHA_A, test: SHA_B };
    const rReal = assembleTwo(root, outReal, realShas);
    assert(rReal.production.checked > 100, 'real repo assembles over 100 files per slice');
    assert.equal(rReal.production.transformed, 12, '12 transformed files per slice (11 HTML + manifest; the ninth HTML is the test-only Word Solve page, word-quest.html, the tenth the test-only Count Solve page, count-quest.html, and the eleventh the test-only Shape Solve page, shape-quest.html)');
    assert(rReal.production.refs > 50, 'dozens of asset refs hash-checked per slice');
    // Both slices verify, each naming its own SHA, and the artifact
    // contains no other environment directory. Slice file counts:
    // the production slice's two assembler-generated files
    // (sitemap.xml, robots.txt) against the test slice's three dev
    // files (dev-config.html, seasonal-clock.js, error-trap.js) —
    // the test slice checks exactly one more file.
    assert.equal(rReal.test.checked, rReal.production.checked + 1);
    // The real production slice carries the exact generated sitemap
    // and robots.txt, and every source HTML page is accounted for:
    // either sitemap-listed or explicitly excluded here (app screens
    // behind the Play entry marker, and dev/preview pages), so adding
    // a page to the repo forces a deliberate sitemap decision.
    assert.equal(fs.readFileSync(path.join(outReal, 'sitemap.xml'), 'utf8'), A.buildSitemapXml(),
      'real production slice carries the exact generated sitemap');
    assert.equal(fs.readFileSync(path.join(outReal, 'robots.txt'), 'utf8'), A.buildRobotsTxt(),
      'real production slice carries the exact generated robots.txt');
    assert(!fs.existsSync(path.join(outReal, 'test', 'sitemap.xml')), 'real test slice has no sitemap');
    assert(!fs.existsSync(path.join(outReal, 'test', 'robots.txt')), 'real test slice has no robots.txt');
    const SITEMAP_EXCLUDED = ['games.html', 'addition-quest.html',
      'cancellation-quest.html', 'free-play.html', 'word-quest.html',
      'count-quest.html', 'shape-quest.html', 'quest-celebration-preview.html'];
    const sourceHtmlPages = fs.readdirSync(root, { withFileTypes: true })
      .filter((e) => e.isFile() && e.name.endsWith('.html')).map((e) => e.name);
    assert.deepEqual([...sourceHtmlPages].sort(), [...A.SITEMAP_PAGES, ...SITEMAP_EXCLUDED].sort(),
      'every source HTML page is sitemap-listed or explicitly excluded');
    for (const rel of A.SITEMAP_PAGES) {
      assert(sourceHtmlPages.includes(rel), `sitemap page exists in the real source: ${rel}`);
    }
    for (const file of A.listFiles(outReal)) {
      assert(!/(^|\/)(scripts|node_modules|panchang-ts)(\/|$)|almanacs\.csv|generate\.cjs/.test(file), file);
    }
    const same = path.join(tmp, 'same-source-and-sha');
    assembleTwo(root, same, { prod: SHA_A, test: SHA_A });
    for (const sub of ['', 'test']) {
      const dir = path.join(same, sub);
      const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
      for (const name of ['dev-config.html', 'seasonal-clock.js', 'error-trap.js']) {
        assert.equal(fs.existsSync(path.join(dir, name)), !!sub);
      }
      assert.equal(html.includes('seasonal-clock.js'), !!sub,
        'the seasonal clock script rides the test slice landing page only');
      assert.equal((html.match(/error-trap\.js\?h=[a-f0-9]{12}/g) || []).length, sub ? 1 : 0,
        'exactly one error-trap tag on a test-slice page, none in production');
      assert.equal(html.includes('dev-config.html'), false,
        'the landing page never links the dev-config preview (no Seasonal clock in Parental settings)');
      const assets = [...html.matchAll(/data-src="([^"?]+)\?h=([a-f0-9]{12})" data-integrity="sha256-([^"]+)"/g)];
      assert.equal(assets.length, 9, 'three packs x three assets each');
      for (const [, file, hash, integrity] of assets) {
        const bytes = fs.readFileSync(path.join(dir, file));
        assert.equal(sha12(bytes), hash);
        assert.equal(crypto.createHash('sha256').update(bytes).digest('base64'), integrity);
      }
    }
    const dev = path.join(same, 'test', 'dev-config.html');
    assert.match(fs.readFileSync(dev, 'utf8'), /name="robots" content="noindex"/);
    fs.copyFileSync(dev, path.join(same, 'dev-config.html'));
    assert.throws(() => A.verifySlice(same, root, 'prod', true, SHA_A, SHA_A), /artifact file has no source/);
    const linked = path.join(tmp, 'linked-dev');
    fs.mkdirSync(linked);
    fs.writeFileSync(path.join(linked, 'seasonal-calendar.js'), '');
    fs.symlinkSync(path.join(root, 'scripts'), path.join(linked, 'scripts'), 'dir');
    assert.throws(() => A.copyTree(linked, path.join(tmp, 'bad-dev'), false, SHA_A), /symlink/);
    checks++;

    // Error trap behaviour (error-capture part 2): the real trap
    // source, booted alone in jsdom. Invisible until an error
    // fires; then a badge appears, expands to the latest message,
    // and the error lands in the local log with its fields. The
    // deliberate probe errors are excused in
    // scripts/error-capture-allowlist.cjs for this suite only.
    {
      const trapSource = fs.readFileSync(path.join(root, 'scripts', 'seasonal', 'error-trap.js'), 'utf8');
      assert(!/fetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket/.test(trapSource),
        'the trap contains no network mechanism of any kind');
      const dom = new JSDOM(
        '<!DOCTYPE html><html><head><meta name="release-sha" content="' + SHA_A + '"></head><body></body></html>',
        { url: 'https://mathachoo.com/test/index.html#probe', runScripts: 'dangerously' });
      const w = dom.window;
      const script = w.document.createElement('script');
      script.textContent = trapSource;
      w.document.head.appendChild(script);
      assert.equal(w.document.querySelector('button'), null, 'no badge before any error');
      w.dispatchEvent(new w.ErrorEvent('error', {
        message: 'error-trap deliberate probe',
        error: new Error('error-trap deliberate probe'),
      }));
      const badge = w.document.querySelector('button');
      assert(badge, 'badge appears after the first error');
      assert(badge.querySelector('svg'), 'badge draws its warning triangle');
      assert(!badge.textContent.includes('⚠'),
        'badge has no OS warning glyph');
      assert.match(badge.textContent, /1 error/, 'badge shows the count');
      const rejection = new w.Event('unhandledrejection');
      rejection.reason = new Error('error-trap deliberate probe');
      w.dispatchEvent(rejection);
      assert.match(badge.textContent, /2 errors/, 'badge counts the rejection too');
      badge.click();
      const panels = [...w.document.querySelectorAll('div')];
      const panel = panels[panels.length - 1];
      assert.equal(panel.style.display, 'block', 'panel expands on tap');
      assert(panel.textContent.includes('error-trap deliberate probe'), 'panel shows the latest message');
      assert(panel.textContent.includes('/test/index.html#probe'), 'panel shows page + state fragment');
      const log = JSON.parse(w.localStorage.getItem('mathachoo:/test/:errorTrapLog'));
      assert.equal(log.length, 2, 'both errors are in the local log');
      for (const entry of log) {
        assert(entry.t && entry.page === '/test/index.html' && entry.hash === '#probe'
          && entry.msg === 'error-trap deliberate probe' && entry.sha === SHA_A
          && typeof entry.stack === 'string' && entry.stack.includes('error-trap deliberate probe'),
          'log entry carries timestamp, page, hash, message, stack and build SHA');
      }
      badge.click();
      assert.equal(panel.style.display, 'none', 'panel collapses on second tap');
      w.close();
      checks++;
    }
    assert(!fs.existsSync(path.join(outReal, 'ayan')) && !fs.existsSync(path.join(outReal, 'aliya')),
      'artifact carries no kid-environment slices');
    assert(!fs.existsSync(path.join(outReal, 'art', 'berry-star.png')),
      'artifact carries no Berry Star asset');
    for (const f of Object.keys(before)) {
      assert.equal(sha12(fs.readFileSync(path.join(root, f))), before[f], `source untouched by assembly: ${f}`);
    }
    for (const [sub, sha] of [['', SHA_A], ['test', SHA_B]]) {
      const dir = path.join(outReal, sub);
      for (const page of ['index.html', 'games.html', 'addition-quest.html', 'cancellation-quest.html', 'quest-celebration-preview.html', 'privacy.html', 'install.html']) {
        const pageHtml = fs.readFileSync(path.join(dir, page), 'utf8');
        const metas = [...pageHtml.matchAll(/<meta name="release-sha" content="([0-9a-f]{40})">/g)];
        assert.equal(metas.length, 1, `${sub || 'prod'}/${page}: exactly one release-sha meta`);
        assert.equal(metas[0][1], sha, `${sub || 'prod'}/${page}: meta names this slice's SHA`);
        const canonCount = (pageHtml.match(/<link rel="canonical" href="https:\/\/mathachoo\.com\/">/g) || []).length;
        const noindexCount = (pageHtml.match(/<meta name="robots" content="noindex">/g) || []).length;
        if (sub === '') {
          assert.equal(canonCount, page === 'index.html' ? 1 : 0,
            `prod/${page}: canonical only on the homepage`);
          assert.equal(noindexCount, 0, `prod/${page}: never noindex`);
        } else {
          assert.equal(noindexCount, 1, `${sub}/${page}: exactly one noindex`);
          assert.equal(canonCount, 0, `${sub}/${page}: no canonical`);
        }
        assert(pageHtml.indexOf('<meta name="release-sha"') > pageHtml.indexOf('<head') || pageHtml.indexOf('<meta name="release-sha"') > pageHtml.indexOf('<html'),
          `${sub || 'prod'}/${page}: meta follows <head> or <html>`);
        // No asset URL still carries the old manual ?v= pin.
        for (const m of pageHtml.matchAll(/(?:src|href)="([^"]*)"/g)) {
          const url = m[1];
          if (/\.(js|css|png|webmanifest|ico)(\?|#|$)/.test(url.split('?')[0])) {
            assert(!url.includes('?v=') && !url.includes('&v='), `${sub || 'prod'}/${page}: no stale ?v= on ${url}`);
            assert(url.includes('?h=') || url.includes('&h='), `${sub || 'prod'}/${page}: asset URL carries ?h: ${url}`);
          }
        }
        // Page links keep their meaningful query params, and the
        // split holds after assembly: the gate is Start/splash plus
        // the Parental settings parent configuration with no game list, the
        // game list links at the board page with no way back to the
        // gate and no capacity/difficulty controls.
        if (page === 'index.html') {
          assert(pageHtml.includes('gate-start-label">Play</span>'), `${sub || 'prod'}/index.html: the gate carries Play`);
          assert(pageHtml.includes('Parental settings'), `${sub || 'prod'}/index.html: the gate carries the parent configuration`);
          assert(pageHtml.includes('data-range-handle="lower"') && pageHtml.includes('data-range-handle="upper"'),
            `${sub || 'prod'}/index.html: dual-handle range survives assembly`);
          assert(!pageHtml.includes('Pick a game'), `${sub || 'prod'}/index.html: the gate carries no game list`);
          assert(!pageHtml.includes('data-level='), `${sub || 'prod'}/index.html: no level cards`);
        }
        if (page === 'games.html') {
          assert(pageHtml.includes('addition-quest.html"'), 'picker Play link present');
          assert(!/href="[^"]*\?theme=/.test(pageHtml), 'no page link carries a theme query (theme-consistency redesign: ?theme= is dead as a theme input)');
          assert(pageHtml.includes('free-play.html"'), 'Explore card links the unified free-play page');
          assert(!pageHtml.includes('max='), `${sub || 'prod'}/games.html: no capacity in card links`);
          assert(!pageHtml.includes('data-max='), `${sub || 'prod'}/games.html: no capacity picker`);
          assert(!/href="index\.html/.test(pageHtml), `${sub || 'prod'}/games.html: no link back to the gate`);
        }
      }
      // Non-HTML, non-manifest files are byte-identical to source.
      assert.equal(sha12(fs.readFileSync(path.join(dir, 'strategic-moves.js'))), before['strategic-moves.js'],
        `${sub || 'prod'}: gameplay JS byte-identical`);
      for (const f of ['profiles.js', 'games.js', 'parent-settings.js', 'quest-range.js']) {
        assert.equal(sha12(fs.readFileSync(path.join(dir, f))), before[f],
          `${sub || 'prod'}: parent-config JS byte-identical: ${f}`);
      }
    }
    // Classic E is the only mermaid in every slice: no runtime swap
    // remains, and each slice names its own release SHA.
    for (const [url, mermaid, sha, sub] of [
      ['https://example.test/test/cancellation-quest.html', 'classic-e-mermaid.png', SHA_B, 'test'],
      ['https://example.test/cancellation-quest.html', 'classic-e-mermaid.png', SHA_A, ''],
    ]) {
      const dom = new JSDOM(fs.readFileSync(path.join(outReal, sub, 'cancellation-quest.html'), 'utf8'),
        { url, runScripts: 'dangerously',
          /* A configured device: the assembled page's resolver
           * reads the parent configuration at first paint; with
           * no world configured it would forward to the gate
           * (theme-consistency redesign) instead of painting. */
          beforeParse(window) {
            const env = url.includes('/test/') ? '/test/' : '/';
            window.localStorage.setItem('quest-config:' + env + ':default',
              JSON.stringify({ version: 2, theme: 'cars' }));
          } });
      const d = dom.window.document;
      const refs = [...d.querySelectorAll('image')].map((el) => el.getAttribute('href'))
        .concat([...d.querySelectorAll('img')].map((el) => el.getAttribute('src')))
        .filter((ref) => ref && ref.includes('mermaid.png') || ref && ref.includes('berry-star.png'));
      assert(refs.length >= 2, `${url}: mermaid refs present after assembly`);
      assert(refs.every((ref) => ref.includes(mermaid)), `${url}: every mermaid ref is ${mermaid}, got ${refs.join(', ')}`);
      assert.equal(d.querySelector('meta[name="release-sha"]').getAttribute('content'),
        sha, `${url}: release-sha meta readable in the DOM`);
      // The assembled quest page resolves its first-paint profile too.
      assert.equal(dom.window.__questProfile, 'default',
        `${url}: first-paint profile resolves to default after assembly`);
      assert(!fs.readFileSync(path.join(outReal, sub, 'cancellation-quest.html'), 'utf8').includes('berry-star'),
        `${url}: assembled page carries no Berry Star reference`);
      dom.window.close();
    }
    // The assembled slices render the split, too: the gate
    // shows Start plus the collapsed Parental settings configuration and no
    // game cards, and the game list cards start hidden until games.js
    // applies the parent configuration.
    {
      const testGate = new JSDOM(fs.readFileSync(path.join(outReal, 'test', 'index.html'), 'utf8'),
        { url: 'https://example.test/test/index.html', runScripts: 'dangerously' });
      const gd = testGate.window.document;
      assert.equal(gd.querySelector('#gate-start-wrap').hidden, false, 'assembled test gate: Start shows');
      assert.equal(gd.querySelector('#gate-splash').hidden, true, 'assembled test gate: no splash for General');
      assert(gd.querySelector('.parent-settings'), 'assembled test gate: Parental settings configuration present');
      assert.equal(gd.querySelector('.parent-settings').open, false, 'assembled test gate: Parental settings collapsed');
      assert.equal(gd.querySelector('article.choose-game'), null, 'assembled test gate: no game cards');
      assert.equal(gd.querySelector('[data-level]'), null, 'assembled test gate: no level cards');
      testGate.window.close();
      const testGames = new JSDOM(fs.readFileSync(path.join(outReal, 'test', 'games.html'), 'utf8'),
        { url: 'https://example.test/test/games.html', runScripts: 'dangerously',
          beforeParse(window) {
            window.localStorage.setItem('quest-config:/test/:default',
              JSON.stringify({ version: 2, theme: 'cars' }));
          } });
      const td = testGames.window.document;
      assert.equal(td.querySelectorAll('article.choose-game').length, 2, 'assembled test games: two game cards in markup — the one unified Solve and Explore');
      assert([...td.querySelectorAll('article.choose-game')].every((c) => c.hidden),
        'assembled test games: cards hidden until games.js applies the parent configuration');
      assert.equal(td.querySelectorAll('a[href*="index.html"]').length, 0, 'assembled test games: no link to index.html');
      testGames.window.close();
      const prodGate = new JSDOM(fs.readFileSync(path.join(outReal, 'index.html'), 'utf8'),
        { url: 'https://example.test/index.html', runScripts: 'dangerously' });
      const pd = prodGate.window.document;
      assert.equal(pd.querySelector('#gate-start-wrap').hidden, false, 'assembled production gate: Start shows');
      assert.equal(pd.querySelector('#gate-splash').hidden, true, 'assembled production gate: no splash');
      assert(pd.querySelector('.parent-settings'), 'assembled production gate: Parental settings configuration present');
      assert.equal(pd.querySelector('article.choose-game'), null, 'assembled production gate: no game cards');
      prodGate.window.close();
    }
    checks++;

    // (7) Audio stays deliberately unversioned (residual, see the
    // assembler header): clip paths are constructed with no query, and
    // the assembler proves the JS that builds them byte-identical.
    const voice = fs.readFileSync(path.join(root, 'counting-voice.js'), 'utf8');
    assert(voice.includes("return 'audio/' + item.kind + '/' + item.place + '-' + item.count + '.mp3';"),
      'counting-voice clip paths carry no query (deliberate residual)');
    assert(!/audio\/.*\?h=/.test(voice), 'no content hash is constructed for audio paths');
    checks++;

    // (8) Source containment. Synthetic fixtures only: an outside tree
    // with a marker file must never reach an assembled slice.
    {
      const page = '<html><head></head><body>fixture</body></html>\n';
      const outside = path.join(tmp, 'outside-tree');
      writeTree(outside, { 'index.html': page, 'synthetic.txt': 'SYNTHETIC-EXTERNAL\n' });

      // Valid modern layout: no test/ entry, root is the app tree.
      const modern = path.join(tmp, 'modern-checkout');
      writeTree(modern, { 'index.html': page, 'a.js': 'modern\n' });
      assert.equal(A.appTree(modern), modern, 'modern checkout: root is the app tree');
      // Valid legacy layout: genuine test/ directory is the app tree,
      // and its files (not the checkout root's) are copied.
      const legacy = path.join(tmp, 'legacy-checkout');
      writeTree(legacy, {
        'index.html': '<html><head></head><body>root</body></html>\n',
        'test/index.html': page,
        'test/a.js': 'legacy\n',
      });
      assert.equal(A.appTree(legacy), path.join(legacy, 'test'), 'legacy checkout: test/ is the app tree');
      const legacyOut = path.join(tmp, 'legacy-out');
      A.copyTree(A.appTree(legacy), legacyOut, false, SHA_A);
      assert.equal(fs.readFileSync(path.join(legacyOut, 'a.js'), 'utf8'), 'legacy\n',
        'legacy layout still assembles from test/');
      checks++;

      // Outside-checkout directory link as the legacy root: rejected
      // at selection, at direct copy, and the marker is never copied.
      const linked = path.join(tmp, 'linked-checkout');
      writeTree(linked, { 'index.html': page });
      fs.symlinkSync(outside, path.join(linked, 'test'), 'dir');
      assert.throws(() => A.appTree(linked), /symlinked legacy test tree/,
        'outside test link rejected at selection');
      const linkedOut = path.join(tmp, 'linked-out');
      assert.throws(() => A.copyTree(path.join(linked, 'test'), linkedOut, false, SHA_A),
        /symlinked slice source root/, 'direct copy from a symlinked root rejected');
      assert(!fs.existsSync(path.join(linkedOut, 'synthetic.txt')),
        'previously reproducible external-file copy cannot occur');
      // Internal links are rejected too: containment of the target
      // does not make a linked root a genuine directory.
      for (const [name, target] of [['internal', 'subdir'], ['self', '.']]) {
        const c = path.join(tmp, name + '-link-checkout');
        writeTree(c, { 'index.html': page, 'subdir/index.html': page });
        fs.symlinkSync(path.join(c, target), path.join(c, 'test'), 'dir');
        assert.throws(() => A.appTree(c), /symlinked legacy test tree/,
          `${name} test link rejected`);
      }
      // Dangling link: rejected, never a silent fallback to the root.
      const dangling = path.join(tmp, 'dangling-checkout');
      writeTree(dangling, { 'index.html': page });
      fs.symlinkSync(path.join(tmp, 'does-not-exist'), path.join(dangling, 'test'), 'dir');
      assert.throws(() => A.appTree(dangling), /symlinked legacy test tree/,
        'dangling test link rejected instead of falling back');
      // A regular file named test is not a layout: rejected.
      const fileTest = path.join(tmp, 'file-test-checkout');
      writeTree(fileTest, { 'index.html': page, 'test': 'not a directory\n' });
      assert.throws(() => A.appTree(fileTest), /not a directory/,
        'non-directory test entry rejected instead of falling back');
      // The checkout root itself must be genuine.
      const checkoutLink = path.join(tmp, 'checkout-link');
      fs.symlinkSync(modern, checkoutLink, 'dir');
      assert.throws(() => A.appTree(checkoutLink), /symlinked checkout/,
        'symlinked checkout rejected');
      assert.throws(() => A.copyTree(checkoutLink, path.join(tmp, 'cl-out'), false, SHA_A),
        /symlinked slice source root/, 'copy from a symlinked checkout rejected');
      checks++;

      // Nested links inside a genuine root are rejected during
      // traversal, whether they point outside or inside, and whether
      // they sit in a modern root or a legacy test/ tree.
      for (const [name, build] of [
        ['nested-outside', (c) => {
          writeTree(c, { 'index.html': page });
          fs.symlinkSync(outside, path.join(c, 'art'), 'dir');
          return c;
        }],
        ['nested-inside', (c) => {
          writeTree(c, { 'index.html': page, 'real/a.js': 'x\n' });
          fs.symlinkSync(path.join(c, 'real'), path.join(c, 'linkdir'), 'dir');
          return c;
        }],
        ['nested-legacy', (c) => {
          writeTree(c, { 'index.html': page, 'test/index.html': page });
          fs.mkdirSync(path.join(c, 'test', 'art'), { recursive: true });
          fs.symlinkSync(path.join(outside, 'synthetic.txt'),
            path.join(c, 'test', 'art', 'synthetic.txt'), 'file');
          return A.appTree(c);
        }],
      ]) {
        const c = path.join(tmp, name + '-checkout');
        const tree = build(c);
        const out = path.join(tmp, name + '-out');
        assert.throws(() => A.copyTree(tree, out, false, SHA_A), /refusing to copy symlink/,
          `${name}: nested link rejected`);
        assert(!fs.existsSync(path.join(out, 'synthetic.txt')),
          `${name}: outside marker never copied`);
      }
      checks++;

      // Asset resolution cannot circumvent containment: references
      // through a link, to a dangling link, into excluded tooling
      // (even via a link hidden in the pruned scripts/ tree), to a
      // sensitive file, or (production) into the legacy staging
      // folder all fail before anything is hashed or copied.
      const assetSrc = path.join(tmp, 'asset-checkout');
      writeTree(assetSrc, {
        'index.html': page,
        'a.js': 'real\n',
        'sub/b.js': 'sub\n',
        'test/a.js': 'staging\n',
        '.env.js': 'synthetic\n',
        'scripts/placeholder.js': 'tooling\n',
      });
      fs.symlinkSync(path.join(assetSrc, 'sub'), path.join(assetSrc, 'linkdir'), 'dir');
      fs.symlinkSync(path.join(tmp, 'missing.js'), path.join(assetSrc, 'dangling.js'), 'file');
      fs.symlinkSync(path.join(outside, 'synthetic.txt'),
        path.join(assetSrc, 'scripts', 'evil.js'), 'file');
      const pageWith = (src) => `<html><head></head><body><script src="${src}"></script></body></html>`;
      for (const [src, isProd, pattern, label] of [
        ['linkdir/b.js', false, /symlink/, 'asset through internal directory link'],
        ['dangling.js', false, /symlink/, 'asset naming a dangling link'],
        ['scripts/evil.js', false, /outside the deployable slice/, 'asset into excluded tooling'],
        ['scripts/placeholder.js', false, /outside the deployable slice/, 'asset into genuine tooling file'],
        ['.env.js', false, /outside the deployable slice/, 'asset naming a sensitive file'],
        ['test/a.js', true, /outside the deployable slice/, 'production asset into staging folder'],
        ['../outside.js', false, /escapes the slice/, 'asset escaping the slice'],
      ]) {
        assert.throws(() => A.transformHtml(pageWith(src), 'index.html', assetSrc, SHA_A, 'unattributed', isProd),
          pattern, `${label} rejected`);
      }
      // The same reference is legitimate in a nonproduction slice,
      // where test/ is an ordinary deployed subdirectory.
      A.transformHtml(pageWith('test/a.js'), 'index.html', assetSrc, SHA_A, 'unattributed', false);
      checks++;
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  // Theme resolver inline (theme-consistency redesign): a page
  // carrying the token gets the source tree's resolver bytes
  // verbatim, in BOTH slices (the resolver is not dev-gated), the
  // scope check re-derives the tag exactly, and tampered resolver
  // bytes in an artifact fail verification.
  {
    const dir = tmpdir();
    try {
      const resolverSrc = "try { window.__theme = null; } catch (e) {}\n";
      writeTree(dir, {
        'index.html': '<!DOCTYPE html><html><head>\n<title>T</title></head>'
          + '<body><!--theme-resolver--><p>x</p></body></html>\n',
        'theme-resolver.js': resolverSrc,
        'favicon.ico': 'ICO',
      });
      for (const isProd of [false, true]) {
        const out = A.transformHtml(fs.readFileSync(path.join(dir, 'index.html'), 'utf8'),
          'index.html', dir, SHA_A, 'unattributed', isProd).text;
        assert(out.includes('<script data-theme-resolver>\n' + resolverSrc.replace(/\n$/, '') + '\n</script>'),
          `resolver bytes inlined verbatim (isProd=${isProd})`);
        assert(!out.includes('<!--theme-resolver-->'), 'token replaced');
        A.assertHtmlScope(fs.readFileSync(path.join(dir, 'index.html'), 'utf8'),
          out, 'fixture', 'index.html', isProd, dir);
        const tampered = out.replace('__theme = null', '__theme = "cars"');
        assert.throws(() => A.assertHtmlScope(
          fs.readFileSync(path.join(dir, 'index.html'), 'utf8'),
          tampered, 'fixture', 'index.html', isProd, dir),
          /theme resolver bytes/, 'tampered resolver bytes fail scope');
      }
      // A token with no resolver source in the tree fails the build.
      const bare = tmpdir();
      try {
        writeTree(bare, {
          'index.html': '<!DOCTYPE html><html><head></head><body><!--theme-resolver--></body></html>\n',
          'favicon.ico': 'ICO',
        });
        assert.throws(() => A.transformHtml(
          fs.readFileSync(path.join(bare, 'index.html'), 'utf8'),
          'index.html', bare, SHA_A, 'unattributed', false),
          /Missing theme resolver source/, 'token without resolver source fails');
      } finally { fs.rmSync(bare, { recursive: true, force: true }); }
      checks++;
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }

  console.log(`Assemble pages passed: ${checks} cases — ?h rewriting, release-sha meta, changed/unchanged URLs, rollback, tamper detection, manifest, real-repo assembly, audio residual, source containment, theme-resolver inline.`);
})().catch((e) => { console.error(e); process.exitCode = 1; });
