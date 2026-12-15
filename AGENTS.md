# Release safety

One canonical source: the repo root. The site deploys it as four
environments from four snapshots, via `.github/workflows/deploy-pages.yml`
(GitHub Actions; the Pages source is Actions, not branch deploy):

- `/` production, from the `PRODUCTION_SHA` pointer commit — Classic E mermaid.
- `/test/` staging, from the workflow run's HEAD commit — Classic E.
- `/ayan/` Ayan's environment, from the `AYAN_SHA` pointer commit — Classic E.
- `/aliya/` Aliya's environment, from the `ALIYA_SHA` pointer commit — Berry Star.

The slices are byte-identical copies of their snapshot's tree; the
only difference is the serving path. The mermaid is a small runtime branch
in each HTML page (`index.html`, `games.html`, `addition-play.html`,
`addition-quest.html`, `cancellation-quest.html`,
`cancellation-garage.html`): when the serving path contains `/aliya/`, Classic E references (the SVG symbols and the
theme button) are swapped to Berry Star before any game script runs. In the
Quest pages the branch lives inside the first-paint inline script; in
Addition Play and Subtraction Play it is a standalone inline script just
before the game scripts, and on the gate and the game list it is a
standalone inline script of its own. Titles carry no environment marker anywhere.
Keep the branch in the pages, not in the build: the assembler
(`scripts/assemble-pages.cjs`) applies exactly one deterministic
build-time transform — local asset URLs in HTML become
`?h=<hash of that file's bytes in that slice>`, the manifest's icon
URLs the same, and one `<meta name="release-sha">` line naming the
slice SHA is injected after `<head>` — and its verifier re-derives
that transform exactly from the source bytes. Non-HTML/non-manifest
bytes stay identical to source; HTML/manifest equal the deterministic
transform of source, nothing else. Never bump `?v=N` by hand any
more: the pins still in the source are inert input the assembler
replaces. If a future environment needs a different rendering, extend
this same path branch; do not fork the files or add another transform.
The Pages artifact is named per attempt
(`github-pages-<run_attempt>`) so re-running a failed run cannot
collide with an earlier attempt's artifact, and freshness (HEAD +
all three pointers) is checked twice — early and immediately before
upload — so a stale run can never publish. `release-check.js`
compares the running page's own embedded release SHA against fresh
`release.json` for its own environment (storage keys are
per-environment, including `/ayan/`); it never reloads after interaction and never
reloads when the fetch fails.

Quest profiles (`profiles.js`): each quest resolves a profile at first
paint from the serving path — `/ayan/` plays `ayan`, `/aliya/` plays
`aliya`, everywhere else plays `default`. (The stored-choice override
under `quest-profile:/test/` is still honoured by the quest pages if
one exists, but nothing writes it any more — the gate has no profile
picker and clears any stale stored choice on load.) The level lives
in the profile:
`ayan` plays Medium, `aliya` plays Easy, `default` plays the parent's
level, picked once on the landing gate and remembered per environment
under `quest-level:<env>`. The gate (`index.html`) is a gate, not the
game list: for the General setup it shows only big level cards in the
game-card style (range + grade hint per card), themed from the profile
(cars for General and Ayan, mermaids for Aliya), and one tap stores the
level and moves forward to the game list (`games.html`) at once via
`location.replace`, so Back never returns the child to the gate; the
gate shows again on every fresh arrival, with the current level marked.
Below the level cards / splash sits the collapsed Grown-ups disclosure
(`parent-settings.js`, checkboxes for Quest/Free Play ×
Addition/Subtraction, remembered per environment + profile): the parent
config lives on this first page, deliberately not on the game list
where the kids are. There is no profile picker and no text links on
the gate. On `/ayan/` / `/aliya/` there is no level selection at all —
a brief themed splash (cars for Ayan, mermaids for Aliya) moves forward
by itself after about 1.5 seconds, or sooner on any tap outside
Grown-ups; tapping Grown-ups pauses the splash (auto-forward cancelled)
until a tap outside the box forwards. The game list has no
picker, no profile switcher, no parent settings, and no link back to
the gate; the Quest
and Play pages' home links point at `games.html`, and the Addition
Play board lives on its own page (`addition-play.html`). The only way
back to the gate is a fresh navigation to the index URL. Precedence at
quest boot:
profile-hardcoded level > stored parent choice > `?level=` > Medium,
so a URL can never override a kid's level. The resolved NAME is exposed as
`window.__questProfile`; game code reads the capabilities via
`QuestProfiles.getProfile(window.__questProfile)`. The first-paint
inline script in each quest page inlines the same path check (no
script-src dependency before first paint). For the `aliya` profile the
picker is hidden at first paint — Aliya never sees the Treasure Chest
choice — and the theme is forced to mermaids; Ayan keeps the picker
and Classic E. Profile storage keys are namespaced per environment
path, so a `/test/` choice can never leak into `/ayan/` or `/aliya/`.
The gate records its forward decision as `window.__gateForward`
(the same first-paint-state convention as `window.__questProfile`).
The release checker (`release-check.js`) runs only on the four game
pages — the gate and the game list carry no game state to heal, so
they load neither it nor a version tag.

Promotion is updating a pointer (`PRODUCTION_SHA`, `AYAN_SHA` or `ALIYA_SHA`) to a
verified HEAD commit; rollback is pointing it back. `/test/` follows
HEAD, so iterating there is free; Ayan, Aliya and production only move when
their pointer moves. Each pointer update is an ordinary commit to `main`. Never edit
production by hand — change the pointer or the source and let the workflow
deploy. A workflow run whose pointers or HEAD are no longer current when
it reaches the deploy step skips the deploy, so a stale run can never
overwrite a newer release. The deploy gate runs the full suite once, on
that run's HEAD source; a pinned snapshot was suite-verified when it was
promoted, and the assembler byte-verifies it again at deploy time.

Run the full suite from the repo root: `node test.cjs` and
`node test-themes.cjs`, then `for f in *.test.cjs; do node "$f"; done` —
with `NODE_PATH` pointing at a jsdom install for the jsdom suites.
`environment.test.cjs` covers the four environments (Classic E at `/`,
`/test/` and `/ayan/`, Berry Star at `/aliya/`, no "(Test)" titles;
profiles resolve at first paint and the aliya picker stays hidden;
the gate is the level-card picker / kid splash plus the collapsed
Grown-ups disclosure, the game list is
`games.html`, the board is `addition-play.html`).
After a deploy, verify the live `release.json` files at `/`, `/test/`,
`/ayan/` and `/aliya/` name the expected SHAs.
