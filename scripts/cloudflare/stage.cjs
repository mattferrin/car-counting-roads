'use strict';
/**
 * Stage the verified site/ artifact for Cloudflare Workers Static Assets.
 *
 *   node scripts/cloudflare/stage.cjs --site <verified site dir> --out <staging dir>
 *
 * Produces:
 *   <out>/wrangler.jsonc   (beside the staged site, never inside it)
 *   <out>/site/            private copy of the verified artifact plus
 *                          exactly two added control files at its root:
 *                          _redirects and _headers (templates from this
 *                          directory; Cloudflare parses them, it does not
 *                          serve them as assets).
 *
 * The shared artifact is never modified. Staging aborts if the artifact
 * already contains _redirects/_headers (rather than silently
 * overwriting), if the output directory already exists non-empty, on
 * symlinks, or if the staged assets exceed the Workers Static Assets
 * free-plan limits (20,000 files per version, 25 MiB per file).
 * _redirects/_headers are control files, not assets, so they are not
 * counted against the file limit; every other staged file is.
 */
const fs = require('node:fs');
const path = require('node:path');

const MAX_FILES = 20000;
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const CONTROL_FILES = ['_redirects', '_headers'];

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
  for (const key of ['site', 'out']) {
    if (!out[key]) throw new Error(`missing required --${key}`);
  }
  return out;
}

function walk(dir, prefix = '') {
  const entries = fs.readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : 1));
  const files = [];
  for (const entry of entries) {
    const rel = prefix + entry.name;
    const abs = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) throw new Error(`refusing to stage symlink: ${rel}`);
    if (entry.isDirectory()) files.push(...walk(abs, rel + '/'));
    else if (entry.isFile()) files.push({ rel, abs, size: fs.statSync(abs).size });
    else throw new Error(`refusing to stage non-regular file: ${rel}`);
  }
  return files;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const siteDir = path.resolve(args.site);
  const outDir = path.resolve(args.out);
  const stagedSite = path.join(outDir, 'site');
  const templateDir = __dirname;

  if (!fs.existsSync(path.join(siteDir, 'release.json'))) {
    throw new Error(`${siteDir} does not look like the verified artifact (no release.json at its root)`);
  }
  for (const name of CONTROL_FILES) {
    if (fs.existsSync(path.join(siteDir, name))) {
      throw new Error(`verified artifact already contains ${name}; refusing to overwrite it for Cloudflare`);
    }
  }
  if (fs.existsSync(outDir) && fs.readdirSync(outDir).length > 0) {
    throw new Error(`staging output ${outDir} already exists and is not empty; refusing to reuse it`);
  }

  const sourceFiles = walk(siteDir);
  fs.mkdirSync(stagedSite, { recursive: true });
  for (const file of sourceFiles) {
    const dest = path.join(stagedSite, file.rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(file.abs, dest);
  }
  for (const name of CONTROL_FILES) {
    fs.copyFileSync(path.join(templateDir, name), path.join(stagedSite, name));
  }
  fs.copyFileSync(path.join(templateDir, 'wrangler.jsonc'), path.join(outDir, 'wrangler.jsonc'));

  // Limits + leak checks over the staged copy (what Wrangler will upload).
  const staged = walk(stagedSite);
  const assets = staged.filter((f) => !CONTROL_FILES.includes(f.rel));
  const totalBytes = assets.reduce((sum, f) => sum + f.size, 0);
  const largest = [...assets].sort((a, b) => b.size - a.size).slice(0, 10);
  const oversize = assets.filter((f) => f.size > MAX_FILE_BYTES);

  console.log(`staged ${assets.length} asset files (${totalBytes} bytes total) + ${CONTROL_FILES.join(', ')}`);
  for (const f of largest) console.log(`  largest: ${f.rel} ${f.size} bytes`);
  if (assets.some((f) => f.rel === 'wrangler.jsonc' || f.rel.startsWith('node_modules/') || f.rel.includes('/node_modules/'))) {
    throw new Error('Cloudflare tooling leaked into the staged site');
  }
  if (assets.length > MAX_FILES) {
    throw new Error(`staged asset count ${assets.length} exceeds the Workers Static Assets limit of ${MAX_FILES} files per version`);
  }
  if (oversize.length > 0) {
    const list = oversize.map((f) => `${f.rel} (${f.size} bytes)`).join(', ');
    throw new Error(`staged files exceed the 25 MiB per-file limit: ${list}`);
  }
  console.log(`within limits: ${assets.length}/${MAX_FILES} files, largest ${largest[0].size}/${MAX_FILE_BYTES} bytes`);
}

main();
