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
 *   solve-add / solve-sub — the ordinary Solve links land on
 *     their fixed problems (12+7 / 17-6) and stay on the page;
 *   landing-add / landing-sub — the landing-on-a-ten links
 *     land on their problems (20+15 / 44-26), the named move
 *     button is clicked for real, the board settles on the
 *     landing numbers (30/5 / 40/22), play continues unsolved,
 *     and NO move-jingle claim (ten-in-one / still-ten /
 *     here-to-stay / look-again) exists in storage afterwards:
 *     the landing moment is silent today, which is the point
 *     of the links;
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

async function activeOf(page) {
  return page.evaluate((key) => {
    const raw = window.sessionStorage.getItem(key);
    const session = raw ? JSON.parse(raw) : null;
    return session && session.journey && session.journey.active;
  }, SESSION_KEY);
}

function solveScenario(id, pageFile, fragment, a, b) {
  return async (browser, base) => {
    const { ctx, page } = await openFresh(browser, base, `/test/${pageFile}${fragment}`);
    try {
      await page.waitForFunction(
        () => window.QuestPreview && window.QuestPreview.active,
        null, { timeout: 15000 });
      assert(page.url().includes(pageFile) && !page.url().includes('index.html'),
        id + ': link bounced off the quest page: ' + page.url());
      const active = await activeOf(page);
      assert(active && active.a === a && active.b === b,
        `${id}: active problem is ${active && active.a}+${active && active.b}, expected ${a}+${b}`);
      await page.screenshot({ path: `${SHOTS}/${id}.png` });
    } finally { await ctx.close(); }
  };
}

const MOVE_JINGLE_CLAIMS = ['ten-in-one-played', 'still-ten-played',
  'here-to-stay-played', 'look-again-played'];

function landingScenario(id, pageFile, fragment, a, b, k, leftAfter, rightAfter) {
  return async (browser, base) => {
    const { ctx, page } = await openFresh(browser, base, `/test/${pageFile}${fragment}`);
    try {
      await page.waitForFunction(
        () => window.QuestPreview && window.QuestPreview.active,
        null, { timeout: 15000 });
      assert(page.url().includes(pageFile) && !page.url().includes('index.html'),
        id + ': link bounced off the quest page: ' + page.url());
      const active = await activeOf(page);
      assert(active && active.a === a && active.b === b,
        `${id}: active problem is ${active && active.a}/${active && active.b}, expected ${a}/${b}`);
      const nums = () => page.evaluate(() => ({
        left: document.querySelector('#left-num').textContent.trim(),
        right: document.querySelector('#right-num').textContent.trim() }));
      const before = await nums();
      assert(before.left === String(a) && before.right === String(b),
        `${id}: board starts at ${before.left}/${before.right}, expected ${a}/${b}`);
      const button = page.locator(`.choice-btn[data-choice-k="${k}"]`);
      await button.waitFor({ state: 'visible', timeout: 15000 });
      await page.waitForFunction(
        (sel) => { const b = document.querySelector(sel); return b && !b.disabled; },
        `.choice-btn[data-choice-k="${k}"]`, { timeout: 30000 });
      /* The step-0 choice row runs its nudge animation, so the
       * button never reads as "stable" to Playwright's
       * actionability checks; a child's tap is not gated on
       * that, so the click is dispatched on the element
       * itself — the same handler a tap fires. */
      await button.evaluate((b) => b.click());
      await page.waitForFunction(
        ([l, r]) => document.querySelector('#left-num').textContent.trim() === l &&
          document.querySelector('#right-num').textContent.trim() === r,
        [String(leftAfter), String(rightAfter)], { timeout: 60000 });
      /* A claim is written when a song starts, and a start
       * would have happened during the move; give any late
       * attempt a beat to land before reading storage. */
      await page.waitForTimeout(2000);
      const after = await nums();
      assert(after.left === String(leftAfter) && after.right === String(rightAfter),
        `${id}: board settled at ${after.left}/${after.right}, expected ${leftAfter}/${rightAfter}`);
      const claims = await page.evaluate(() => {
        const out = [];
        for (let i = 0; i < window.sessionStorage.length; i++) {
          out.push(window.sessionStorage.key(i));
        }
        return out;
      });
      for (const claim of MOVE_JINGLE_CLAIMS) {
        assert(!claims.some((key) => key && key.includes(claim)),
          id + ': a move jingle claimed its slot (' + claim + ') — the landing was not silent');
      }
      const offers = await page.locator('.choice-btn').count();
      assert(offers > 0, id + ': no moves offered after the landing — play did not continue');
      await page.screenshot({ path: `${SHOTS}/${id}.png` });
    } finally { await ctx.close(); }
  };
}

const scenarios = {
  'power-add': powerScenario('add', 'addition-quest.html', 9, 7),
  'power-sub': powerScenario('sub', 'cancellation-quest.html', 11, 7),
  'solve-add': solveScenario('solve-add', 'addition-quest.html',
    '#v=1&kind=solve&op=add', 12, 7),
  'solve-sub': solveScenario('solve-sub', 'cancellation-quest.html',
    '#v=1&kind=solve&op=sub', 17, 6),
  'landing-add': landingScenario('landing-add', 'addition-quest.html',
    '#v=1&kind=landing&op=add&range=0-40', 20, 15, 10, 30, 5),
  'landing-sub': landingScenario('landing-sub', 'cancellation-quest.html',
    '#v=1&kind=landing&op=sub&range=0-50', 44, 26, 4, 40, 22),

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
