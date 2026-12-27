'use strict';
/* Real-browser Quest Preview regression: a preview state link
 * must land DIRECTLY on its state in a fresh browser session.
 *
 * NOT part of the CI suite (Actions installs jsdom only). Run
 * locally where playwright-core and a Chromium build are
 * available:
 *
 *   node scripts/preview-playtest.cjs [scenario ...]
 *
 * The jsdom preview suite missed the original failure because
 * its harness boot does not reproduce a real fresh navigation in
 * true script order: adult-nav.js's entry bounce fired before
 * quest-preview.js ever ran, and the link redirected to the
 * landing gate with its fragment gone. These scenarios drive
 * the actual pages through the shared playtest rig (fresh
 * storage, real navigation, real script order):
 *   power-add / power-sub — the Power link stays on the quest
 *     page and the guided lesson is the active exercise;
 *   inverse-add — the pre-existing inverse link still works;
 *   plain-bounce — a quest page with NO preview fragment still
 *     bounces to the gate (the child-safety entry rule intact).
 * Screenshots land in $PREVIEW_SHOTS or /tmp/preview-playtest.
 */
const { runScenarios } = require('./playtest-rig.cjs');

const SHOTS = process.env.PREVIEW_SHOTS || '/tmp/preview-playtest';
const SESSION_KEY = 'counting-worlds:quest-profile:/test/:default';

function assert(cond, msg) { if (!cond) throw new Error(msg); }

async function openFresh(browser, base, target) {
  const ctx = await browser.newContext({
    viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await page.goto(base + target, { waitUntil: 'load' });
  return { ctx, page };
}

function powerScenario(op, pageFile, a, b) {
  return async (browser, base) => {
    const { ctx, page } = await openFresh(browser, base,
      `/test/${pageFile}#v=1&kind=power&op=${op}`);
    try {
      await page.waitForFunction(
        () => window.QuestPreview && window.QuestPreview.active,
        null, { timeout: 15000 });
      assert(page.url().includes(pageFile),
        'URL left the quest page: ' + page.url());
      assert(!page.url().includes('index.html'),
        'preview link bounced to the gate: ' + page.url());
      const state = await page.evaluate((key) => {
        const raw = window.sessionStorage.getItem(key);
        const session = raw ? JSON.parse(raw) : null;
        const active = session && session.journey && session.journey.active;
        return { active, inert: document.querySelector('.page').hasAttribute('inert'),
          initializing: document.body.classList.contains('quest-initializing') };
      }, SESSION_KEY);
      assert(state.active && state.active.kind === 'power',
        'active exercise is not the Power lesson: ' + JSON.stringify(state.active));
      assert(state.active.a === a && state.active.b === b,
        `lesson problem is ${state.active.a}+${state.active.b}, expected ${a}+${b}`);
      assert(!state.inert && !state.initializing,
        'quest page stayed behind its initial-presentation gate');
      await page.screenshot({ path: `${SHOTS}/power-${op}.png` });
    } finally { await ctx.close(); }
  };
}

const scenarios = {
  'power-add': powerScenario('add', 'addition-quest.html', 9, 7),
  'power-sub': powerScenario('sub', 'cancellation-quest.html', 11, 7),

  'inverse-add': async (browser, base) => {
    const { ctx, page } = await openFresh(browser, base,
      '/test/addition-quest.html?inverse=add');
    try {
      await page.waitForFunction(
        () => window.InverseQuest && window.InverseQuest.preview,
        null, { timeout: 15000 });
      assert(page.url().includes('addition-quest.html') &&
        !page.url().includes('index.html'),
        'inverse link bounced: ' + page.url());
      await page.screenshot({ path: `${SHOTS}/inverse-add.png` });
    } finally { await ctx.close(); }
  },

  'plain-bounce': async (browser, base) => {
    const { ctx, page } = await openFresh(browser, base,
      '/test/addition-quest.html');
    try {
      await page.waitForURL(/\/test\/index\.html/, { timeout: 15000 });
      await page.screenshot({ path: `${SHOTS}/plain-bounce.png` });
    } finally { await ctx.close(); }
  },
};

runScenarios(scenarios, SHOTS, 'preview-playtest');
