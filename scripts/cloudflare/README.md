# Mathachoo on Cloudflare Workers Static Assets

Additive second publisher for the exact same verified four-slice
release that GitHub Pages serves. No Worker code, no separate build,
no custom domain, no paid plan. GitHub Pages stays canonical until
the owner explicitly approves removing it; user-facing URLs do not
change. Everything in this directory is deployment tooling: the
assembler excludes `scripts/` from every slice, so none of it is
published.

## How a deploy flows

`.github/workflows/deploy-pages.yml`:

1. `verify` (cancellable per PR/ref) — the only job executing
   HEAD-controlled code. It runs on pull requests and `main`, with
   no secrets, environment, or Actions cache and checkout
   credentials not persisted. On `main` it also checks freshness
   and runs the full test suite.
2. `prepare` (main only, needs `verify`) — executes the assembler
   and artifact validator only from the workflow's immutable
   `TRUSTED_TOOLING_SHA`, checks out the verified SHA and three
   pointer snapshots as data, assembles and byte-verifies the four
   slices once, validates release identity/path safety/limits/tree
   hash, and uploads one shared artifact (`site-<run_id>`, dotfiles
   included, overwrite on re-run, 7-day retention). It outputs the
   immutable artifact ID/digest and tree hash.
3. `deploy-pages` and `deploy-cloudflare` — independent main-only
   publication jobs (neither needs the other), each downloading the
   shared artifact by immutable ID with `merge-multiple: true`
   (required for direct extraction with download-artifact v4),
   revalidating it as data, serialized under its own stable
   concurrency group
   (`pages` / `cloudflare`, `cancel-in-progress: false`), each
   re-checking freshness (remote `main` HEAD + all three pointers)
   after acquiring its lock and immediately before publishing, and
   each verifying its live URL against the shared artifact
   (`verify-deployment.cjs`) before releasing the lock. A stale run
   skips publishing; a newer push landing after the check may let
   the current publication finish, and the next run converges to the
   latest eligible release. No instantaneous global atomicity is
   claimed.

Cloudflare staging (`stage.cjs`) copies the shared artifact
privately, adds only `_redirects` and `_headers` at the staged root
(aborting if they already exist in the artifact), puts
`wrangler.jsonc` beside the staged `site/`, and enforces the Workers
Static Assets free limits (≤ 20,000 asset files, ≤ 25 MiB each) with
diagnostics. The shared artifact is never modified.

Adapter choices: `html_handling: "none"` + explicit `_redirects`
rewrites (`/`, `/test/`, `/ayan/`, `/aliya/` → their `index.html`,
slash-less slice paths 302 to the slashed form, query strings
preserved) so URLs match GitHub Pages exactly, including explicit
`.html` paths; `not_found_handling: "none"` so missing assets/pages
stay 404. `_headers` sets `Cache-Control: no-store` on the four
`release.json` files and `X-Robots-Tag: noindex` on `/test/*`,
`/ayan/*`, `/aliya/*` (production stays indexable). No blanket cache
headers: default ETag/revalidation (`public, max-age=0,
must-revalidate`) is kept. Noindex is not access control — the
personalized paths and this public repo are already public; review
before wide sharing.

Wrangler is pinned exactly (`package.json` + `package-lock.json`,
installed with `npm ci --ignore-scripts` from the trusted tooling
checkout, without an npm cache) and Node is pinned to 24 in CI
(Wrangler 4.176.0 requires Node ≥ 22.19.0). Credentials are scoped
to the Cloudflare job's config-check and deploy steps only; Pages
permissions live only on the Pages job. Ordinary HEAD changes to
deployment scripts, Wrangler configuration/templates, or lockfiles
do not affect privileged execution until `TRUSTED_TOOLING_SHA` is
explicitly advanced in a workflow change through the owner's
authenticated GitHub session. Main-only environments hold the
operator address (`site-assembly`) and Cloudflare token
(`cloudflare-production`); `github-pages` is likewise main-only.
No recurring reviewer approval is configured, and the owner can
temporarily adjust and restore these reversible safeguards through
the authenticated browser for authorized administration.

## One-time account setup (owner, in a browser)

1. Use the existing Cloudflare account or create a free one (owner
   handles MFA/verification/consent). No payment, domain purchase or
   paid plan.
2. Choose the persistent `workers.dev` account subdomain. The
   Worker name is `mathachoo` (from `wrangler.jsonc`); if it is
   unavailable in the account, stop and report alternatives before
   adopting a different name.
3. Bootstrap the Worker once with an owner/Admin login using the
   real prepared artifact (locally: assemble, `stage.cjs`, then
   `wrangler deploy --config <staging>/wrangler.jsonc` while logged
   in). Do not activate Workers Builds and do not connect the
   repository — GitHub Actions is the only automatic publisher.
   Confirm `workers.dev` is enabled for the Worker and preview URLs
   are off.
4. Create an account-owned API token with Editor permission scoped
   to this Worker only, and confirm `wrangler deploy` works with it.
   If a Worker-scoped token is unavailable, stop and report the
   blocker rather than silently broadening permissions.
5. In GitHub, create main-only environments `site-assembly`,
   `cloudflare-production`, and `github-pages` (no required
   reviewers, admin bypass disallowed), then store:
   - environment secret `CLOUDFLARE_API_TOKEN` in
     `cloudflare-production` — the scoped token (never paste it
     into chat, logs or commits);
   - environment secret `OPERATOR_MAILING_ADDRESS` in
     `site-assembly`;
   - variable `CLOUDFLARE_ACCOUNT_ID` — the account ID;
   - variable `CLOUDFLARE_SITE_URL` — the HTTPS base URL, e.g.
     `https://mathachoo.<subdomain>.workers.dev`.
6. Only then set variable `CLOUDFLARE_DEPLOY_ENABLED` to exactly
   `true`. Until then the Cloudflare job is skipped and Pages is
   unaffected. If enabled with any of the three settings missing,
   the job fails visibly naming what is missing.
7. Manually dispatch the workflow on current `main` and watch both
   publication jobs verify green.

## Local check before first deploy

```sh
# assemble the four slices (see workflow prepare job), then:
node scripts/cloudflare/stage.cjs --site site --out cloudflare-staging
cd scripts/cloudflare && npm ci --ignore-scripts && cd ../..
scripts/cloudflare/node_modules/.bin/wrangler dev \
  --config cloudflare-staging/wrangler.jsonc --port 8787
node scripts/cloudflare/verify-deployment.cjs \
  http://127.0.0.1:8787 "$PWD/site" --cloudflare
# GitHub Pages equivalent (repository-prefix base URL, no flag):
node scripts/cloudflare/verify-deployment.cjs \
  https://<owner>.github.io/car-counting-roads "$PWD/site"
```

## After first deploy — checks that need live CI/Cloudflare

- Timing per provider on representative pushes: push-to-job,
  preparation, queue, upload, publish, verified URL; cold vs warm;
  failure reasons. Cloudflare must not block on Pages.
- A test-only push updates `/test/` on both providers while pinned
  slices stay put; pointer promotion/rollback behaviour via
  previously approved pointer changes only — do not move the
  children's pointers just to test.
- Stale-run rejection (push again mid-run), re-run of a failed
  publish job only, one-provider failure (other still publishes),
  failed verification (last good release stays), disabled vs
  enabled configuration, enabled-but-missing-credentials failure.
- Physical iPhone Safari / installed web app on the Cloudflare
  origin, including old pinned slices: query-bearing navigation,
  manifest install, profile/default settings, voice playback,
  refresh. Browser storage is origin-specific — do not auto-copy or
  erase it; original installations/URLs stay intact.

## Rollback / disable

- Cloudflare failure: GitHub Pages remains the fallback. Set
  `CLOUDFLARE_DEPLOY_ENABLED` to anything other than `true` to
  disable the job, fix, re-enable, and re-run current `main`
  (manual dispatch is the recovery path if the latest eligible run
  was stranded).
- Broken Cloudflare release: under the same publication discipline,
  roll back to a previously verified Cloudflare version
  (`wrangler rollback` / dashboard version rollback) or disable the
  `workers.dev` URL; reconcile with the canonical pointers before
  re-enabling. Never roll back by silently changing pinned SHAs.
