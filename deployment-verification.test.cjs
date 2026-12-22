/* node deployment-verification.test.cjs
 * Retry policy of scripts/cloudflare/verify-deployment.cjs, exercised
 * with synthetic verification attempts and a fake clock: a correct
 * deployment succeeds on the first attempt with no waiting, a
 * transient propagation inconsistency recovers within the bounded
 * budget, and a persistent integrity/routing failure or a superseded
 * deployment (live identity newer than the artifact) still fails.
 * Diagnostics name the failed attempt and distinguish live
 * verification from the earlier upload step. */
'use strict';
const assert = require('node:assert/strict');
const { runWithRetry, RETRY_DELAYS_MS } =
  require('./scripts/cloudflare/verify-deployment.cjs');

let checks = 0;
const check = (cond, label) => { assert(cond, label); checks++; };

// Fake clock: each attempt takes attemptMs, sleep advances by the delay.
function harness({ failTimes, message, attemptMs = 400 }) {
  let clock = 0;
  const sleeps = [];
  const logs = [];
  let calls = 0;
  const verifyOnce = async () => {
    calls++;
    clock += attemptMs;
    if (calls <= failTimes) throw new Error(message);
  };
  const options = {
    sleep: async (ms) => { sleeps.push(ms); clock += ms; },
    now: () => clock,
    log: (line) => logs.push(line),
  };
  return { verifyOnce, options, sleeps, logs, calls: () => calls, clock: () => clock };
}

(async () => {
  check(RETRY_DELAYS_MS.reduce((a, b) => a + b, 0) === 61000,
    'total retry delay budget is 61s');
  check(RETRY_DELAYS_MS.length === 5, 'six attempts in total');

  // 1. Correct deployment: first attempt, no waiting.
  {
    const h = harness({ failTimes: 0, message: 'unused' });
    const result = await runWithRetry(h.verifyOnce, h.options);
    check(result.attempts === 1, 'first-attempt success');
    check(h.sleeps.length === 0, 'no unconditional waiting');
    check(h.logs.length === 1 && h.logs[0] === 'Deployment verified',
      'plain success line on first attempt');
  }

  // 2. Transient propagation: stale identity, then a stale asset,
  //    then coherent success within the budget.
  {
    const messages = [
      'test/release.json sha: live aaaa != artifact bbbb',
      'test/install.html: bytes differ from verified artifact',
    ];
    let clock = 0;
    const sleeps = [];
    const logs = [];
    let calls = 0;
    const result = await runWithRetry(async () => {
      calls++;
      clock += 400;
      if (calls <= messages.length) throw new Error(messages[calls - 1]);
    }, {
      sleep: async (ms) => { sleeps.push(ms); clock += ms; },
      now: () => clock,
      log: (line) => logs.push(line),
    });
    check(result.attempts === 3, 'transient inconsistency recovers');
    check(JSON.stringify(sleeps) === JSON.stringify([3000, 6000]),
      'backoff delays before recovery');
    check(logs[0].includes('attempt 1/6') && logs[0].includes('test/release.json'),
      'first failure diagnostic names the check');
    check(logs[1].includes('attempt 2/6') && logs[1].includes('test/install.html'),
      'second failure diagnostic names the check');
    check(logs[2].includes('verified on attempt 3/6'),
      'recovery diagnostic names the successful attempt');
  }

  // 3. Persistent integrity failure: exhausts the budget and fails.
  {
    const h = harness({
      failTimes: Infinity,
      message: 'production/index.html: bytes differ from verified artifact',
    });
    let error = null;
    try {
      await runWithRetry(h.verifyOnce, h.options);
    } catch (e) { error = e; }
    check(error !== null, 'persistent failure remains a failure');
    check(h.calls() === 6, 'all six attempts run');
    check(JSON.stringify(h.sleeps) === JSON.stringify(RETRY_DELAYS_MS),
      'full bounded delay budget, no more');
    check(error.message.includes('live verification failed after 6 attempts'),
      'final diagnostic counts attempts');
    check(error.message.includes('not the upload'),
      'final diagnostic distinguishes verification from upload');
    check(error.cause && error.cause.message.includes('bytes differ'),
      'original assertion preserved as cause');
    check(h.clock() === 6 * 400 + 61000,
      'maximum additional failure-path delay is the 61s budget plus attempt time');
  }

  // 4. Superseded deployment: live identity is a newer release than
  //    the artifact on every attempt; it must never be reported as
  //    the current release.
  {
    const h = harness({
      failTimes: Infinity,
      message: 'test/release.json sha: live cccc != artifact bbbb',
    });
    let error = null;
    try {
      await runWithRetry(h.verifyOnce, h.options);
    } catch (e) { error = e; }
    check(error !== null && error.message.includes('live cccc != artifact bbbb'),
      'superseded deployment fails with the identity mismatch named');
  }

  console.log(`Deployment verification passed: ${checks} cases — first-attempt `
    + 'success without waiting, transient propagation recovery within the 61s '
    + 'bounded budget, persistent and superseded failures remain failures, '
    + 'per-attempt diagnostics distinguish live verification from upload.');
})().catch((e) => { console.error(e); process.exitCode = 1; });
