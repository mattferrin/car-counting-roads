# Mathachoo on Cloudflare Workers Static Assets

Sole publisher of the verified two-slice release, served
canonically at `https://mathachoo.com`. No Worker code, no separate
build, no paid plan; there is no second publisher or fallback host.
Everything in this directory is deployment tooling: the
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
   pointer snapshots as data, assembles and byte-verifies the two
   slices once, validates release identity/path safety/limits/tree
   hash, and uploads one shared artifact (`site-<run_id>`, dotfiles
   included, overwrite on re-run, 7-day retention). It outputs the
   immutable artifact ID/digest and tree hash.
3. `deploy-cloudflare` — the only publication job (main only, needs
   `verify` and `prepare`, unconditional on `main` subject to
   freshness; there is no enablement variable, and missing
   configuration fails the job visibly). It downloads the shared
   artifact by immutable ID with `merge-multiple: true`
   (required for direct extraction with download-artifact v4),
   revalidates it as data, is serialized under the stable
   `cloudflare` concurrency group (`cancel-in-progress: false`),
   re-checks freshness (remote `main` HEAD + the production pointer)
   after acquiring its lock and immediately before publishing, and
   verifies the live URL against the shared artifact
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
rewrites (`/`, `/test/` → their `index.html`,
slash-less slice paths 302 to the slashed form, query strings
preserved) so the established URLs are preserved exactly, including explicit
`.html` paths; `not_found_handling: "none"` so missing assets/pages
stay 404. `_headers` sets `Cache-Control: no-store` on the two
`release.json` files and `X-Robots-Tag: noindex` on `/test/*`
(production stays indexable). Option G adds the cache contract:
one `/*.<ext>` splat rule per hashed-asset extension serves
`Cache-Control: public, max-age=31536000, immutable` (a splat
matches `/` too, so one rule covers both slices and every
subdirectory; per-asset exact rules would need several hundred
rules, over the file's 100-rule cap), and the two `sw.js` rules
detach `Cache-Control` before setting `no-store`, so the worker
script is served with exactly `no-store` rather than the joined
`immutable, no-store` that two matching rules would produce.
Everything else keeps the default ETag/revalidation
(`public, max-age=0, must-revalidate`). Noindex is not access
control — the personalized paths and this public repo are
already public; review before wide sharing. `_headers` is a
trusted-checkout template like the rest of this directory: a
change here takes effect only when `TRUSTED_TOOLING_SHA`
advances to a commit containing it (the 2027-01-01 Option G
release defect was exactly a missing advance — the pinned
assembler generated no `sw.js` and the pinned `_headers` had
no immutable or worker rules, while HEAD carried both).

Wrangler is pinned exactly (`package.json` + `package-lock.json`,
installed with `npm ci --ignore-scripts` from the trusted tooling
checkout, without an npm cache) and Node is pinned to 24 in CI
(Wrangler 4.176.0 requires Node ≥ 22.19.0). Credentials are scoped
to the Cloudflare job's config-check and deploy steps only; no job
holds Pages or OIDC permissions. Ordinary HEAD changes to
deployment scripts, Wrangler configuration/templates, or lockfiles
do not affect privileged execution until `TRUSTED_TOOLING_SHA` is
explicitly advanced in a workflow change through the owner's
authenticated GitHub session. The only main-only environments hold the
operator address (`site-assembly`) and Cloudflare token
(`cloudflare-production`).
No recurring reviewer approval is configured, and the owner can
temporarily adjust and restore these reversible safeguards through
the authenticated browser for authorized administration.

## One-time account setup (owner, in a browser)

1. Use the existing Cloudflare account or create a free one (owner
   handles MFA/verification/consent). No payment, domain purchase or
   paid plan.
2. The Worker name is `mathachoo` (from `wrangler.jsonc`); if it is
   unavailable in the account, stop and report alternatives before
   adopting a different name. Attach the canonical custom domain
   `mathachoo.com` to the Worker.
3. Bootstrap the Worker once with an owner/Admin login using the
   real prepared artifact (locally: assemble, `stage.cjs`, then
   `wrangler deploy --config <staging>/wrangler.jsonc` while logged
   in). Do not activate Workers Builds and do not connect the
   repository — GitHub Actions is the only automatic publisher.
   Confirm `mathachoo.com` serves the Worker and preview URLs
   are off.
4. Create an account-owned API token with Editor permission scoped
   to this Worker only, and confirm `wrangler deploy` works with it.
   If a Worker-scoped token is unavailable, stop and report the
   blocker rather than silently broadening permissions.
5. In GitHub, create the main-only environments `site-assembly`
   and `cloudflare-production` (no required
   reviewers, admin bypass disallowed), then store:
   - environment secret `CLOUDFLARE_API_TOKEN` in
     `cloudflare-production` — the scoped token (never paste it
     into chat, logs or commits);
   - environment secret `OPERATOR_MAILING_ADDRESS` in
     `site-assembly`;
   - variable `CLOUDFLARE_ACCOUNT_ID` — the account ID;
   - variable `CLOUDFLARE_SITE_URL` — the HTTPS base URL,
     `https://mathachoo.com`.
   There is no enablement variable: deployment is unconditional on
   `main`, so if any of the three settings is missing the
   Cloudflare job fails visibly naming what is missing, and the
   last good release stays live.
6. Manually dispatch the workflow on current `main` and watch the
   Cloudflare publication job verify green.

## Local check before first deploy

```sh
# assemble the two slices (see workflow prepare job), then:
node scripts/cloudflare/stage.cjs --site site --out cloudflare-staging
cd scripts/cloudflare && npm ci --ignore-scripts && cd ../..
scripts/cloudflare/node_modules/.bin/wrangler dev \
  --config cloudflare-staging/wrangler.jsonc --port 8787
node scripts/cloudflare/verify-deployment.cjs \
  http://127.0.0.1:8787 "$PWD/site" --cloudflare
```

## After first deploy — checks that need live CI/Cloudflare

- Timing on representative pushes: push-to-job,
  preparation, queue, upload, publish, verified URL; cold vs warm;
  failure reasons.
- A test-only push updates `/test/` while the pinned
  production slice stays put; pointer promotion/rollback behaviour
  via previously approved pointer changes only — do not move the
  production pointer just to test.
- Stale-run rejection (push again mid-run), re-run of a failed
  publish job only,
  failed verification (last good release stays),
  missing-credentials failure (job fails visibly, nothing skips
  silently).
- Physical iPhone Safari / installed web app on the Cloudflare
  origin, including the pinned production slice: query-bearing navigation,
  manifest install, profile/default settings, voice playback,
  refresh. Browser storage is origin-specific — do not auto-copy or
  erase it.

## Rollback

There is no fallback host and no disable switch; the last good
Cloudflare release stays live until a newer verified publication
replaces it.

- Broken release: revert the production pointer to the previously
  verified SHA in a pull request merged to `main`; the resulting run
  republishes that release. `/test/` follows `main` HEAD, so fix
  forward there.
- Or, under the same publication discipline, roll back to a
  previously verified Worker version (`wrangler rollback` /
  dashboard version rollback); reconcile with the canonical
  pointer immediately afterwards so the next run does not
  republish the broken release. Never roll back by silently
  changing the pinned SHA.
- Stranded or failed run: manually dispatch the workflow on
  current `main` (`workflow_dispatch`, main only) to republish the
  latest eligible release.
