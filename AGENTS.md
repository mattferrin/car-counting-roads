# Release safety

Deployment is GitHub Pages via Actions (`.github/workflows/deploy-pages.yml`),
not branch deploy. The workflow assembles three slices from two snapshots:

- `/` production, from the `PRODUCTION_SHA` pointer commit
- `/test/` staging, from the workflow run's HEAD commit
- `/aliya/` Aliya's environment, from the same HEAD commit (byte-identical to
  `/test/`; the mermaid difference is a runtime branch on the serving path)

Promotion is updating `PRODUCTION_SHA` to a verified HEAD commit; rollback is
pointing it back. Never edit production by hand — change the pointer or the
source and let the workflow deploy. A workflow run whose pointer or HEAD is
no longer current when it reaches the deploy step skips the deploy, so a stale
run can never overwrite a newer release.

TRANSITION (Dec 2026): the repo still has a `test/` folder. Until the
canonical refactor lands, the workflow takes the test/Aliya slices from HEAD's
`test/` subdirectory and the production slice from the pointer commit's root.
New game development still belongs in `test/` until then; after the refactor
the canonical source is the repo root, `test/` is gone, and the slices come
from the canonical root at their respective SHAs.

Run the full suite in each folder that will be deployed (root and `test/` for
now): `node test.cjs` and `node test-themes.cjs`, then
`for f in *.test.cjs; do node "$f"; done` — with `NODE_PATH` pointing at a
jsdom install for the jsdom suites. After a deploy, verify the live
`release.json` files at `/`, `/test/` and `/aliya/` name the expected SHAs.
