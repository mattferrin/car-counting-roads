'use strict';
/* Standing measurement (contract-first Step 2, 2026-12-31; Matt's
 * standing practice: always measure so bottlenecks are obvious).
 *
 * The selector (scripts/affected-tests.cjs) and the suite runner
 * (scripts/run-tests.cjs) each append ONE JSONL row per run:
 *   { kind, date, sha, mode, suites, wall_ms, escalations }
 * kind is 'select' (the selector's pick; wall_ms is the
 * selector's own wall time) or 'run' (a suite run; wall_ms is the
 * run's wall time — the number bottleneck ranking reads). `suites`
 * is the suite count picked / run. `escalations` names why a
 * selection widened, in the selector's reason vocabulary (every
 * FULL-forcing reason, plus contract-data and map-data picks).
 *
 * The record is PRIVATE and lives OUTSIDE the repo, beside the
 * private telemetry material: ~/workspace/mathachoo-telemetry/
 * selector-runs.jsonl (override with MATHACHOO_TELEMETRY_DIR).
 * It is never committed and never published. Appending is
 * fail-soft in every direction: a missing workspace (CI runners),
 * a scratch tree under the OS temp dir (the map lock's fixtures),
 * or any I/O error simply skips the row — measurement must never
 * fail, slow, or alter a selection or a run.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

function logPath() {
  const dir = process.env.MATHACHOO_TELEMETRY_DIR ||
    path.join(os.homedir(), 'workspace', 'mathachoo-telemetry');
  return path.join(dir, 'selector-runs.jsonl');
}

function appendRun(row, root) {
  try {
    if (root && path.resolve(root).startsWith(path.resolve(os.tmpdir()))) return;
    const file = logPath();
    const dir = path.dirname(file);
    // Only ever write beside an existing workspace: on a CI runner
    // (no ~/workspace) the record simply does not exist there.
    if (!fs.existsSync(path.dirname(dir))) return;
    fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(file, JSON.stringify(row) + '\n');
  } catch {
    // Measurement is an observer, never a failure mode.
  }
}

module.exports = { appendRun, logPath };
