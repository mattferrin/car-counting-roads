# Silo restructure — audit and plan (2026-12-25)

Decision (Matt, 2026-12-25): files are organized into **folders that
act as silos**. Structure, not more code: same files, same behaviour,
filed properly. Each folder is a silo — a subject and the checks that
cover it live together in its folder; the folder is the subset unit
(change in a folder → that folder's checks pre-merge, full set
post-merge); the map lock enforces it for NEW files — a genuinely
new file in the wrong place fails CI. Existing files are
grandfathered and move only in dedicated restructure PRs
(decoupled model, 2026-12-25 — see "Enforcement" below).

## Where things stand (measured on main 55de0d9)

466 tracked files. 268 sit at the flat root: 131 suites, 125 subject
files (JS/CSS/HTML/assets), 5 whole-tree registries + `ui-contracts.cjs`
+ the shared quest harness, and repo prose/pointer files. Real
folders already exist for `audio/` (75), `art/` (74), `scripts/` (47),
`test-helpers/` (1). The map (`scripts/test-map.cjs`) partitions the
root into 10 declared areas:

| Area | Subjects at root | Suites listed | Notes |
|---|---|---|---|
| addition | 7 | 13 | prefix family `addition-` + `strategic-moves.js` |
| cancellation | 9 | 11 | prefix family `cancellation-` |
| counting | 9 | 10 | prefix family `counting-` + `game.js` |
| quest | 44 | 59 | the twin Solve quests and everything they share; the big one |
| explore | 6 | 9 | incl. the `free-play.*` files (its page stays, see category 2) |
| inverse | 2 | 3 | smallest silo |
| power | 5 | 5 | prefix family `power-` |
| seasonal | 17 | 9 | `holiday-`, `little-treasures-` + calendar files |
| site | 31 | 33 | pages + root contract assets — mostly category 2 |
| tooling | 0 | 11 | subjects already live in `scripts/`; its suites move first |

Suites overlap areas (integration suites boot other areas' pages);
125 subjects are claimed by an area, 5 by two areas
(`little-treasures.js`, `pattern-victories.js`, `quest-range.js`,
`quest-progression.js`, `counting-worlds.css`) — a shared file gets
ONE home folder, in the area that owns it, and the map records the
cross-area scopes exactly as it does today.

## What points at the root files (the cost of a move)

- **Pages**: 8 root HTML pages carry 355 local asset references
  (addition-quest 91, cancellation-quest 92, free-play 53, games 39,
  index 38, install 23, privacy 14, preview 5). The map's
  `PAGE_LOADS` tables pin each page's load set (81 / 82 / 42 files).
- **Suites**: 95 of 131 suites contain root-file literals (1,312
  distinct literal instances); 81 use `__dirname`, 51 require the
  shared quest harness. A suite mostly names its own silo's files —
  those references stay bare when subject and suite move together;
  references to pages (which stay at root) and to other silos become
  relative paths.
- **Runner**: `scripts/run-tests.cjs` discovered suites only at the
  root. It now also discovers one level down (silo folders), and
  `--only` matches a suite's bare name or its silo path.
- **Registries**: the whole-tree registries name files by bare name
  (twin-parity, stylesheet-parity, storage, pressable). They are
  truly shared, stay at the top (allowed list), and their entries
  gain folder paths as subjects move.
- **Node `require('./…')`** between subjects: 13 files, almost all
  self/same-silo; the real cross-silo edges are few
  (`quest-grouping.js` → both layouts, `game.js` →
  `explore-engine.js`, `cancellation-garage-engine.js` →
  `explore-engine.js`) and become `../<silo>/…` paths on a move.

## The (1)/(2) split — what can move without a pin, what cannot

**Category (1) — internal only, no public URL, no pin.** Subject
JS/CSS and suites of the game areas. Proof this stands alone:

- The pinned assembler (`TRUSTED_TOOLING_SHA` 536d354, byte-identical
  to HEAD for `scripts/assemble-pages.cjs`, `scripts/deployment/`,
  `scripts/cloudflare/`) resolves asset URLs **relative to the
  referencing file's directory**, generically — a page at the root
  pointing at `addition/addition-engine.js` assembles and
  hash-verifies exactly like a bare name.
- The pinned deployment verifier checks named pages and named root
  assets at the slice root, and takes its one hashed-script sample
  from whatever path the page names (path-generic).
- The artifact validator is tree-generic (paths compared, not
  named). No runtime code loads a JS/CSS file by a hard-coded root
  path (checked: no dynamic script/link injection by bare name;
  CSS `url(…)` references point at `art/…` and gain `../` on a move).

**Category (2) — Matt-only decision packet. NOT done here, no pin
merged.** Moving any of these changes a public URL or needs the
pin advance:

- **The 8 root pages themselves.** The pinned verifier enumerates
  `.html` files **at the slice root** and requires `index.html`,
  `games.html`, `addition-quest.html`, `cancellation-quest.html`
  there; the pinned assembler's sitemap names `index.html`,
  `privacy.html`, `install.html` at the root. Moving a page also
  changes its public URL (bookmarks, the install link, `og:` URLs).
- **Root contract assets**: `site.webmanifest` (root URL, verifier
  checks it at root; its icon URLs are the install contract),
  `app-icon-*.png`, `apple-touch-icon.png`, `favicon.ico`,
  `og-image.png` (absolute og:image URL), `release-check.js`
  (verifier checks it at root; every page loads that path).
- **The pinned tooling files themselves** (`scripts/assemble-pages.cjs`,
  `scripts/deployment/*`, `scripts/cloudflare/*`): the workflow's
  sparse checkouts name these paths **at the pinned SHA**; moving
  them only takes effect through a pin advance.
- Cost/risk of the packet, for when Matt takes it: one reviewed
  workflow change advancing `TRUSTED_TOOLING_SHA` past a tree in
  which the verifier/assembler have first been taught folder pages
  (or the pages move and the tooling updates land in the same
  reviewed change), plus redirects for every moved public URL.
  Until then these files are on the gate's allowed list, flagged
  pin-blocked — a routine page change is never trapped by the gate.

Consequence, stated plainly: the **site** silo can only ever be
partial without category (2) — its subjects are the pages and root
assets. Its suites can move to `site/`; its subjects stay at the
top, allowed and flagged. Every other area's subjects are
category (1).

## Enforcement: gradual, DECOUPLED from ordinary fixes

As first built (2026-12-25 11:08–11:09), the top-level error
applied to any file a change touched, so touching a flat file
forced its silo move in the same change. **Superseded the same
day (Matt, 2026-12-25 11:58): "Decouple the gates so the fixes
land first."** The rule now:

- A file **not** touched by a change never fails — the existing
  flat files are grandfathered; no big-bang failure, no forced
  mass move up front.
- A change that touches an **existing** top-level file never
  fails for that reason either — existing files are touchable
  for ordinary fixes, and silo moves happen **only in dedicated
  restructure PRs**.
- Only a **genuinely new** top-level file not on the allowed
  list **fails CI**, with a message naming its silo folder; the
  author files it there (or adds it to the allowed list with a
  one-line reason) in the change that introduces it.
- The size caps follow the same decoupled rule, by the same
  mechanism: both checks run on the merge-base tree (before)
  and the head tree (after), in parallel, and only the diff
  fails a change. A file/function over cap in both trees never
  fails, edited or not; one that crosses a cap because of this
  change fails; shrinks happen only in dedicated shrink PRs.
  The before tree IS the baseline — computed fresh on every
  PR, it cannot go stale, and no hand-maintained baseline list
  is kept (the earlier `scripts/size-baseline.json` mechanism,
  which inferred "new" from being touched, was retired the
  same day: a check that claims to catch only new violations
  must prove newness by comparison, not by touch).
- Backstop: the same full inventory runs on main after merge,
  and production promotion requires main's full verify green —
  anything the pre-merge comparison misses is caught on main
  before production, which is why the pre-merge gates are safe
  to make non-forcing.
- The allowed list (`TOP_LEVEL_ALLOWED` in `scripts/test-map.cjs`,
  24 entries, one reason each) is exactly the category-(2) files
  plus the truly shared registries/harness plus `PRODUCTION_SHA`.
- Interaction with delta-subset: the selector already computes
  the PR's own touched set for subset selection (merge-base
  diff), and the gates evaluate **that** set — not the delta
  files main brought in for re-verify, which are not the PR
  author's touches. Post-merge
  full runs never run the selector, so untouched files cannot
  fail there either. The gates are the map function
  `topLevelViolations` + `sizeViolations` in
  `scripts/size-caps.cjs` + two selector output lines + a fail
  check in the existing select step + lock tests. No new
  workflow step, no new dependency.
- **First silo**: `tooling/` — PR #131 moved the map lock
  suite itself (`affected-tests.test.cjs` → `tooling/`) to prove
  discovery, selection, and the lock all work from a silo folder.

Expected migration order for the dedicated restructure PRs
(smallest first when a choice exists): inverse → cancellation →
addition → counting → explore → power → seasonal → quest → site
suites. Quest is last deliberately: 44 subjects, both pages'
load sets, and the most cross-references.

## No ride-alongs: the gates are decoupled (2026-12-25)

Earlier versions of this plan linked two fixes to silo moves:
PR #133 (scheduler Inverse-starvation fix) to the quest move,
and PR #132 (pattern-entry bug fix) to the power + quest moves.
That linkage is **removed and must not be revived** (Matt,
2026-12-25 11:58: he had agreed to the ride-alongs without
understanding why they were required, and instructed instead:
"Decouple the gates so the fixes land first").

The rule now: the silo and size gates never block an ordinary
fix. Touching an existing top-level file, or a file/function
already over cap in the base tree, is allowed in any change;
silo moves and size shrinks happen only in dedicated
restructure PRs.
PR #133 and PR #132 therefore merge **standalone**, on their
own merits, with no restructure in the same change.

## Per-area adversarial check (strongest reason NOT to move it)

- **addition** — its page loads both engines and half the quest
  silo; a move touches `PAGE_LOADS` for both quest pages.
  *Do-later-by-touch*: references are mechanical and lock-pinned;
  no facts dismiss the risk, the subset proves it per move.
- **cancellation** — the twin-parity registry hash-pins its
  controller against addition's; moving files without updating
  registry paths breaks the lock. *Dismiss-on-facts*: registry
  entries are paths the same change updates, and the lock fails
  closed if one is missed.
- **counting** — `game.js` is claimed as the counting model but is
  loaded far beyond counting. *Do later*: it moves with counting
  and its cross-loads are recorded in the map, as today.
- **quest** — 44 subjects and 59 listed suites; the quest move
  is the largest single change this restructure will ever
  produce, and both pages' entire load sets change at once.
  *Fix-first for sequencing, not for the move*: quest goes last,
  after the mechanism has been proven on five smaller silos.
- **explore** — its page stays (category 2), so its silo is
  subjects+suites under a root page — a half-silo. *Dismiss*: the
  same is true of every area (all pages stay); the folder still
  gains the subset unit and the co-location.
- **inverse** — its subjects live inside the quest pages' load
  sets, so even the smallest move edits both quest pages' tables.
  *Dismiss-on-facts*: those edits are two lock-pinned table rows.
- **power** — `power-of-ten.js` is the largest file in the repo
  (5,331 lines) and over the file cap at the last census. *Do later*: the
  move itself is path-only; size work is a separate dedicated
  shrink PR — under the decoupled model no gate forces it as a
  side effect of a touch.
- **seasonal** — build tooling for it already lives in
  `scripts/seasonal/` while its subjects sit at root, so the silo
  has two homes during migration. *Dismiss*: the map already
  treats `scripts/seasonal/` as seasonal scope; the folder move
  unifies, not splits.
- **site** — cannot complete without category (2). *Fix-first —
  for the packet, not the suites*: suites move; subjects wait for
  Matt's pin decision, flagged on the allowed list meanwhile.
- **tooling** — its suites' subjects are `scripts/*`, so the silo
  folder holds checks whose subjects live elsewhere. *Dismiss*:
  tooling is the pipeline's own silo; `scripts/` is its subject
  folder, and the map says so.

## Size caps (same gradual model, built with this plan)

Measured 2026-12-25 (scanner in `scripts/size-caps.cjs`). The
standard: a cap is right when a whole file (or function) fits
comfortably in one read and can be reasoned about as one unit.

First set at the measured p95 (file 1,200 / function 100 /
complexity 25), then tightened the same day: 1,200 was a loose
outlier ceiling, not a good size — a 1,200-line file does not
fit one read. Re-measured at the tightening (245 code files,
2,998 functions; file p95 1,030, function p95 52 own lines /
17 complexity):

- **File ≤ 600 lines** — fits in one comfortable read; 40 files
  over at the last census.
- **Function ≤ 60 own lines** (nested bodies excluded) — one
  unit of logic; just above p95 (52).
- **Function complexity ≤ 15** (own decision points + 1) — the
  most branching a single unit should hold; just below p95
  (17), deliberately, because branching is the first thing
  that stops a function being one unit of reasoning.

Legacy over-cap entries at the last census: 40 files, 194
functions (was 10 files, 79 functions under the first caps).
They never fail, touched or not (decoupled before/after model,
above — the census lives here as a measurement only; there is
no baseline file, the before tree is the baseline); only a
crossing caused by a change fails, and shrinks happen in
dedicated shrink PRs. Stated preference:
**one clear purpose per file, related functions together, size
capped** — one-function-per-file was rejected (Matt-delegated
call): it multiplies file count and path/reference overhead and
scatters functions that belong together, making the codebase
harder, not easier, for an AI to process.

## Other gradual-on-touch candidates (complete list, no more)

1. **New duplication / new dead files** — already follows this
   model (Phase B hygiene gate: new only, legacy baselined).
2. **Over-budget files (Phase B size/runtime/complexity budgets,
   not yet built)** — when built, it follows the decoupled form
   of this model: new crossings fail, baselined legacy is
   shrunk only in dedicated PRs. NOT built in this track (the
   size caps above are the static form, built here).
3. **Prettier / formatter-on-changed-files** — considered and
   declined by Matt (sole developer). Not built.
