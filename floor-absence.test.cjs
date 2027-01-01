'use strict';
/* FLOOR ENGINE AGE — absence boots (floor-fire-hd8-v1, 2026-12-31).
 *
 * The runtime half of the engine-age gate: every game page boots
 * with the post-floor globals DELETED from its window (the
 * denylist's declared absence set in scripts/floor-profile.cjs —
 * Object.hasOwn, Array.prototype.at, structuredClone, findLast,
 * groupBy, withResolvers, representative change-by-copy and Set
 * methods, Array.fromAsync; the scan suite is the exhaustive
 * half, covering every denylist pattern), and must still reach
 * its first exercise with zero runtime errors (the runner's
 * error capture fails this suite on any captured error).
 *
 * Founding case: free-play-state.js's Object.hasOwn call killed
 * Explore's controller at boot wherever the engine predates
 * Chromium 93 — proven in the harness 2026-12-31 by exactly this
 * deletion, and this suite failed-first on that call until the
 * Explore build's hardening landed (PR #375). The Explore boot
 * below is the standing pin that it never comes back. */
const assert = require('node:assert/strict');
const { seedParentConfig, seedQuest } = require('./quest-test-harness.cjs');
const { bootQuest, flush, ADDITION_SCRIPTS, EXPLORE_SCRIPTS,
  DOCUMENT_SCRIPT_EXCLUSIONS } = require('./test-helpers/base.cjs');
const { DENYLIST } = require('./scripts/floor-profile.cjs');

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };

function resolveObj(w, spec) {
  if (spec === 'window') return w;
  return spec.split('.').reduce((o, k) => (o ? o[k] : o), w);
}
function deleteAbsent(w) {
  for (const entry of DENYLIST) {
    for (const a of [entry.absent, entry.absentAlso]) {
      if (!a) continue;
      const obj = resolveObj(w, a.object);
      if (obj) delete obj[a.key];
    }
  }
}
function assertAbsent(t, page) {
  eq(typeof t.w.Object.hasOwn, 'undefined',
    page + ': Object.hasOwn is absent for this boot');
  eq(typeof t.w.Array.prototype.at, 'undefined',
    page + ': Array.prototype.at is absent for this boot');
  eq(typeof t.w.Array.prototype.findLast, 'undefined',
    page + ': Array.prototype.findLast is absent for this boot');
}
async function settle(t, pred, label) {
  for (let i = 0; i < 400; i++) {
    await t.vt.advance(50);
    const u = t.pending.shift(); if (u) u.onend();
    await flush();
    if (pred()) return;
  }
  throw new Error('absence boot did not reach: ' + label);
}
const EXCLUDE = [...DOCUMENT_SCRIPT_EXCLUSIONS, 'release-check.js'];

(async () => {
  /* ---- the two quest pages ---- */
  for (const [page, quest, a, b] of [
    ['addition-quest.html', 'addition', 47, 26],
    ['cancellation-quest.html', 'cancellation', 47, 26],
  ]) {
    const t = bootQuest({
      page, url: 'https://example.org/test/' + page +
        (quest === 'cancellation' ? '?theme=cars' : ''),
      pretendToBeVisual: true, matchMediaMatches: true,
      viewport: { width: 390, height: 844 }, audio: 'canonical',
      setup(w) {
        deleteAbsent(w);
        for (const id of ['left-grid', 'right-grid']) {
          const el = w.document.getElementById(id);
          if (el) Object.defineProperty(el, 'clientWidth',
            { value: 250, configurable: true });
        }
        w.__questProfile = 'default';
      },
      seed(w) {
        seedQuest(w, { path: '/test/', quest,
          range: { lower: 0, upper: 100 },
          active: { operation: quest, a, b, mode: null } });
      },
      scripts: quest === 'addition'
        ? { mode: 'list', list: ADDITION_SCRIPTS }
        : { mode: 'document', exclude: [...EXCLUDE, 'strategic-moves.js'] },
    });
    assertAbsent(t, page);
    await settle(t, () =>
      ['ready', 'complete'].includes(t.d.body.dataset.phase),
      page + ' first exercise');
    ok(t.d.querySelector('.quantities') !== null,
      page + ': the board is live under the floor engine');
    t.close();
  }

  /* ---- Explore (the founding hasOwn case) ---- */
  {
    const t = bootQuest({
      page: 'free-play.html',
      url: 'https://example.org/test/free-play.html',
      readyStateConfigurable: true, matchMediaMatches: true,
      matchMediaListeners: true, animateCancel: true, audio: 'canonical',
      setup(w) { deleteAbsent(w); },
      seed(w) {
        seedParentConfig(w, { path: '/test/', range: { lower: 0, upper: 20 } });
      },
      scripts: { mode: 'list', list: EXPLORE_SCRIPTS },
    });
    assertAbsent(t, 'free-play.html');
    await flush();
    eq(t.d.querySelector('.equation').getAttribute('aria-label'),
      '10 plus 5 equals 15',
      'Explore boots to its first board under the floor engine');
    t.close();
  }

  /* ---- the three Solve subject pages ---- */
  for (const [page, alive] of [
    ['count-quest.html', (d) => !!d.querySelector('#digit-pad')],
    ['word-quest.html', (d) =>
      (d.querySelector('.equation') || {}).textContent.trim().length > 0],
    ['shape-quest.html', (d) =>
      (d.querySelector('#eq-prompt') || {}).textContent.trim().length > 0],
  ]) {
    const t = bootQuest({
      page, url: 'https://example.org/test/' + page,
      pretendToBeVisual: true, matchMediaMatches: true, audio: 'canonical',
      setup(w) { deleteAbsent(w); },
      seed(w) {
        seedParentConfig(w, { path: '/test/', range: { lower: 0, upper: 20 } });
        w.sessionStorage.setItem('mathachoo:entered:/test/', '1');
      },
      scripts: { mode: 'document', exclude: EXCLUDE },
    });
    assertAbsent(t, page);
    /* Arrival Phases (2026-12-31): a subject page's first
     * exercise now stands behind its entry pattern visit —
     * leave the visit (its Next) as part of reaching it. */
    await settle(t, () => {
      if (t.d.body.classList.contains('pattern-entry')) {
        const next = t.d.querySelector('#new-mystery');
        if (next && !next.disabled) next.click();
        return false;
      }
      return alive(t.d);
    }, page + ' first exercise');
    ok(true, page + ': first exercise presents under the floor engine');
    t.close();
  }

  console.log('floor-absence: ' + checks + ' checks passed — every game ' +
    'page boots to its first exercise with the post-floor globals deleted');
})().catch((e) => { console.error(e); process.exit(1); });
