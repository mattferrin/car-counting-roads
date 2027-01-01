'use strict';
/* Startup resilience contract: a missing, stalled or throwing
 * gameplay script must never strand a player on a blank or
 * half-initialized game.
 *
 * Boots the real Explore and both Solve pages in jsdom with the
 * inline startup guard live (runScripts:'dangerously') and the
 * external scripts evaluated by hand in document order, so each
 * scenario can omit, stall or corrupt exactly one script — the
 * jsdom mirror of the real-browser route-interception checks.
 * A skipped script that a browser would report is signalled with
 * the same error event the browser fires; a script that throws
 * during evaluation is reported as a window error event, again as
 * a browser reports it. Timers are virtual (quest-test-harness),
 * production durations kept: SLOW 5000ms, failure grace 2000ms,
 * both boundary-checked.
 * Run: NODE_PATH=<jsdom> node startup-resilience.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM, VirtualConsole } = require('jsdom');
const { seedQuest, installVirtualTime } = require('./quest-test-harness.cjs');

const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };

const PAGES = [
  { file: 'addition-quest.html', controller: 'addition-quest.js', solve: true },
  { file: 'cancellation-quest.html', controller: 'cancellation-quest.js', solve: true },
  { file: 'free-play.html', controller: 'free-play-controller.js', solve: false },
];
const SLOW_MS = 5000, FAIL_GRACE_MS = 2000;

function boot(page, options = {}) {
  const vc = new VirtualConsole();
  const navErrors = [];
  vc.on('jsdomError', (e) => { navErrors.push(String(e && e.message || e)); });
  let vt = null;
  const dom = new JSDOM(read(page.file), {
    url: 'https://example.org/test/' + page.file + '?theme=cars',
    runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      vt = installVirtualTime(w);
      w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
    },
  });
  const w = dom.window, d = w.document;
  Object.defineProperty(d, 'readyState', { value: 'complete' });
  w.SpeechSynthesisUtterance = function () {};
  w.speechSynthesis = { getVoices: () => [], cancel() {},
    speak: (u) => queueMicrotask(() => u.onend && u.onend()) };
  w.HTMLElement.prototype.animate = function () {
    return { finished: Promise.resolve(), cancel() {}, addEventListener() {} };
  };
  seedQuest(w, { path: '/test/',
    operations: { addition: true, cancellation: true },
    modes: options.modes || { guided: true, free: true },
    range: { lower: 10, upper: 50 } });
  try { w.sessionStorage.setItem('mathachoo:entered:/test/', '1'); } catch (e) {}

  const evalErrors = [];
  const stalled = [];
  const scripts = [...d.querySelectorAll('script[src]')].map((el) => ({
    el, file: new URL(el.src).pathname.split('/').pop(),
  }));
  function evalScript(file, source) {
    try { w.eval(source); }
    catch (error) {
      evalErrors.push({ file, error });
      /* A browser reports an uncaught script exception as a window
       * error event; reproduce that signal for the guard. */
      try { w.dispatchEvent(new w.ErrorEvent('error', { message: String(error && error.message || error) })); }
      catch (e) {}
    }
  }
  function runScripts() {
    for (const { el, file } of scripts) {
      if (file === 'release-check.js') continue; // freshness checker: not gameplay startup
      if ((options.stall || []).includes(file)) { stalled.push({ el, file }); continue; }
      if ((options.skip || []).includes(file)) {
        if ((options.signalSkip || []).includes(file)) {
          try { el.dispatchEvent(new w.Event('error')); } catch (e) {}
        }
        continue;
      }
      if ((options.corrupt || []).includes(file)) {
        evalScript(file, 'throw new Error("injected failure in ' + file + '");');
        continue;
      }
      evalScript(file, read(file));
    }
  }
  return { dom, w, d, vt, navErrors, evalErrors, stalled, runScripts,
    evalStalled() { for (const { file } of stalled.splice(0)) evalScript(file, read(file)); },
    close: () => dom.window.close() };
}

const recovery = (b) => b.d.querySelector('#startup-recovery');
const guardState = (b) => b.w.__mathachooStartup && b.w.__mathachooStartup.state();
function gameplayRevealed(b, page) {
  if (page.solve) {
    return !b.d.body.classList.contains('quest-initializing') &&
      !b.d.querySelector('.page').hasAttribute('inert') &&
      !!b.w.__questPresentationReady;
  }
  return b.d.body.hidden === false && !b.d.body.classList.contains('startup-blocked') &&
    !b.d.querySelector('.page').hasAttribute('inert');
}
function gameplayHeld(b, page) {
  if (page.solve) {
    return b.d.body.classList.contains('quest-initializing') &&
      b.d.querySelector('.page').hasAttribute('inert') && !b.w.__questPresentationReady;
  }
  /* Explore: either the body is still fully hidden (guard has not
   * needed to act) or the guard revealed nav + recovery only, with
   * gameplay visibility-hidden by the guard's own inline rule and
   * inert. */
  if (b.d.body.hidden) return true;
  return b.d.body.classList.contains('startup-blocked') &&
    b.d.querySelector('.page').hasAttribute('inert') &&
    b.w.getComputedStyle(b.d.querySelector('.page')).visibility === 'hidden';
}
function storageSnapshot(w) {
  const dump = (store) => {
    const out = {};
    for (let i = 0; i < store.length; i++) { const k = store.key(i); out[k] = store.getItem(k); }
    return out;
  };
  return JSON.stringify({ local: dump(w.localStorage), session: dump(w.sessionStorage) });
}

(async () => {
  /* ---- static contract: one identical guard, before stylesheets,
   * recovery outside the gameplay region on all three pages ---- */
  const snippets = PAGES.map(({ file }) => {
    const html = read(file);
    const start = html.indexOf('<!-- Startup resilience:');
    const end = html.indexOf('</script>', start) + '</script>'.length;
    ok(start > 0, file + ': guard present');
    ok(start < html.indexOf('<link rel="stylesheet"'),
      file + ': guard loads before every stylesheet');
    eq(html.split('id="startup-recovery"').length - 1, 1, file + ': exactly one recovery surface');
    ok(html.indexOf('id="startup-recovery"') > html.indexOf('</nav>'),
      file + ': recovery sits after the navigation');
    ok(html.indexOf('id="startup-recovery"') < html.indexOf('<div class="page"'),
      file + ': recovery is outside the gameplay region');
    for (const id of ['startup-retry', 'startup-wait', 'startup-back']) {
      ok(html.includes('id="' + id + '"'), file + ': has #' + id);
    }
    ok(html.includes('<a href="games.html" id="startup-back"><span class="startup-back-badge" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H6"/><path d="m11 6-6 6 6 6"/></svg></span>Back</a>'),
      file + ': Back is a plain link to the game list, carrying the standard arrow badge');
    return html.slice(start, end);
  });
  ok(snippets[0] === snippets[1] && snippets[1] === snippets[2],
    'the guard is byte-identical on Explore and both Solve pages');
  ok(!/localStorage|sessionStorage/.test(snippets[0]),
    'the guard never reads or writes storage');
  eq(snippets[0].split('location.reload').length - 1, 1,
    'the guard reloads in exactly one place (the Retry tap)');
  for (const game of ['addition', 'cancellation']) {
    const js = read('quest-boot.js');
    ok(js.includes('window.__mathachooStartup.ready();'),
      game + ': successful reveal signals startup ready');
    ok(js.includes('window.__mathachooStartup.fail(error);'),
      game + ': init exception signals startup failure');
  }
  const exploreJs = read('free-play-controller.js');
  ok(exploreJs.includes('__mathachooStartup.ready();'),
    'Explore: successful reveal signals startup ready');
  ok(exploreJs.includes('__questForward'),
    'Explore: intentional redirects record __questForward');

  for (const page of PAGES) {
    const tag = page.file;

    /* ---- normal startup is unchanged and never shows recovery ---- */
    {
      const b = boot(page);
      b.runScripts();
      eq(guardState(b), 'ready', tag + ' normal: guard ready');
      ok(gameplayRevealed(b, page), tag + ' normal: gameplay revealed');
      ok(recovery(b).hidden, tag + ' normal: recovery hidden');
      await b.vt.advance(20000);
      ok(recovery(b).hidden, tag + ' normal: recovery never appears late');
      eq(b.navErrors.length, 0, tag + ' normal: no reload/navigation attempts');
      b.close();
    }

    /* ---- missing controller: confirmed failure, never a blank ---- */
    {
      const f = boot(page, { skip: [page.controller], signalSkip: [page.controller] });
      f.runScripts();
      const before = storageSnapshot(f.w);
      await f.vt.advance(FAIL_GRACE_MS - 1);
      eq(guardState(f), 'loading', tag + ' missing controller: grace not yet elapsed');
      ok(recovery(f).hidden, tag + ' missing controller: no premature failure surface');
      await f.vt.advance(1);
      eq(guardState(f), 'failed', tag + ' missing controller: failure confirmed after grace');
      ok(!recovery(f).hidden, tag + ' missing controller: recovery shown');
      eq(f.d.querySelector('#startup-recovery-title').textContent, "This game couldn't start.",
        tag + ' missing controller: failure wording');
      ok(!f.d.querySelector('#startup-retry').hidden, tag + ' missing controller: Retry offered');
      ok(f.d.querySelector('#startup-wait').hidden, tag + ' missing controller: no keep-waiting on failure');
      /* The hidden attribute must actually hide: the actions' own
       * display rule would otherwise resurrect hidden buttons. */
      ok(f.w.getComputedStyle(f.d.querySelector('#startup-retry')).display !== 'none',
        tag + ' missing controller: Retry is painted');
      eq(f.w.getComputedStyle(f.d.querySelector('#startup-wait')).display, 'none',
        tag + ' missing controller: keep-waiting is not painted');
      eq(f.d.querySelector('#startup-back').getAttribute('href'), 'games.html',
        tag + ' missing controller: Back escapes to the game list');
      ok(gameplayHeld(f, page), tag + ' missing controller: gameplay never revealed');
      ok(f.d.querySelector('.top-nav'), tag + ' missing controller: navigation present');
      eq(storageSnapshot(f.w), before, tag + ' missing controller: settings/progress untouched');
      await f.vt.advance(60000);
      eq(guardState(f), 'failed', tag + ' missing controller: failure is stable');
      eq(f.navErrors.length, 0, tag + ' missing controller: guard never reloads on its own');
      const navBefore = f.navErrors.length;
      f.d.querySelector('#startup-retry').click();
      ok(f.navErrors.length > navBefore, tag + ' missing controller: Retry tap attempts the reload');
      f.close();
    }

    /* ---- stalled controller: prolonged loading, then late success ---- */
    {
      const b = boot(page, { stall: [page.controller] });
      b.runScripts();
      await b.vt.advance(SLOW_MS - 1);
      ok(recovery(b).hidden, tag + ' stalled: nothing shown before the slow boundary');
      await b.vt.advance(1);
      eq(guardState(b), 'loading', tag + ' stalled: still loading, not failed');
      ok(!recovery(b).hidden, tag + ' stalled: escape surface shown');
      eq(b.d.querySelector('#startup-recovery-title').textContent, 'Still loading…',
        tag + ' stalled: prolonged loading is not declared a failure');
      ok(b.d.querySelector('#startup-retry').hidden, tag + ' stalled: no Retry while merely slow');
      ok(!b.d.querySelector('#startup-wait').hidden, tag + ' stalled: keep-waiting offered');
      eq(b.w.getComputedStyle(b.d.querySelector('#startup-retry')).display, 'none',
        tag + ' stalled: Retry is not painted while slow');
      ok(b.w.getComputedStyle(b.d.querySelector('#startup-wait')).display !== 'none',
        tag + ' stalled: keep-waiting is painted');
      ok(gameplayHeld(b, page), tag + ' stalled: gameplay still held');
      b.evalStalled();
      eq(guardState(b), 'ready', tag + ' stalled: late initialization readies the guard');
      ok(recovery(b).hidden, tag + ' stalled: late success dismisses the surface');
      ok(gameplayRevealed(b, page), tag + ' stalled: late success reveals gameplay, no conflict');
      await b.vt.advance(20000);
      ok(recovery(b).hidden, tag + ' stalled: surface stays dismissed');
      b.close();
    }

    /* ---- keep waiting re-arms the slow surface ---- */
    {
      const b = boot(page, { stall: [page.controller] });
      b.runScripts();
      await b.vt.advance(SLOW_MS);
      ok(!recovery(b).hidden, tag + ' keep-waiting: slow surface shown');
      b.d.querySelector('#startup-wait').click();
      ok(recovery(b).hidden, tag + ' keep-waiting: surface dismissed');
      eq(guardState(b), 'loading', tag + ' keep-waiting: still loading');
      await b.vt.advance(SLOW_MS - 1);
      ok(recovery(b).hidden, tag + ' keep-waiting: quiet for another slow period');
      await b.vt.advance(1);
      ok(!recovery(b).hidden, tag + ' keep-waiting: surface returns if still loading');
      b.evalStalled();
      eq(guardState(b), 'ready', tag + ' keep-waiting: eventual success readies');
      b.close();
    }

    /* ---- optional failures are never fatal ---- */
    {
      const optional = ['holiday-effects.js', 'seasonal-calendar.js', 'telemetry.js', 'telemetry-registry.js'];
      const b = boot(page, { skip: optional, signalSkip: optional });
      b.runScripts();
      eq(guardState(b), 'ready', tag + ' optional-missing: startup succeeds');
      ok(gameplayRevealed(b, page), tag + ' optional-missing: gameplay revealed');
      await b.vt.advance(20000);
      eq(guardState(b), 'ready', tag + ' optional-missing: never reclassified as failure');
      ok(recovery(b).hidden, tag + ' optional-missing: recovery never shown');
      b.close();
    }
  }

  /* ---- Solve: an initialization exception keeps the gate closed ---- */
  for (const page of PAGES.filter(p => p.solve)) {
    const b = boot(page, { skip: ['prediction-engine.js'] });
    b.runScripts();
    ok(b.evalErrors.some(e => e.file === page.controller),
      page.file + ' init exception: controller init threw');
    eq(guardState(b), 'failed',
      page.file + ' init exception: failure signalled synchronously by the controller');
    ok(!recovery(b).hidden, page.file + ' init exception: recovery shown');
    ok(gameplayHeld(b, page),
      page.file + ' init exception: speculative shell stays hidden and inert');
    b.close();

    /* Solve: a load-time throwing dependency strands nothing either */
    const c = boot(page, { skip: ['quest-audio.js'] });
    c.runScripts();
    ok(c.evalErrors.some(e => e.file === page.controller),
      page.file + ' audio-missing: controller died at load');
    await c.vt.advance(FAIL_GRACE_MS);
    eq(guardState(c), 'failed', page.file + ' audio-missing: failure confirmed after grace');
    ok(!recovery(c).hidden, page.file + ' audio-missing: recovery shown');
    ok(gameplayHeld(c, page), page.file + ' audio-missing: gate stays closed');
    c.close();

    /* Solve: forwarding pages never grow a recovery surface */
    const f = boot(page, { stall: [page.controller] });
    f.runScripts();
    f.w.__questForward = 'games.html';
    await f.vt.advance(20000);
    ok(recovery(f).hidden, page.file + ' forwarding: recovery suppressed');
    eq(guardState(f), 'loading', page.file + ' forwarding: guard leaves the redirect alone');
    f.close();
  }

  /* ---- Explore: a missing state module is a confirmed failure ---- */
  {
    const page = PAGES[2];
    const b = boot(page, { skip: ['free-play-state.js'] });
    b.runScripts();
    ok(b.evalErrors.some(e => e.file === page.controller),
      'Explore dependency-missing: controller threw');
    await b.vt.advance(FAIL_GRACE_MS);
    eq(guardState(b), 'failed', 'Explore dependency-missing: failure confirmed');
    ok(!recovery(b).hidden, 'Explore dependency-missing: recovery shown');
    ok(gameplayHeld(b, page), 'Explore dependency-missing: gameplay held behind nav + recovery');
    eq(b.d.body.hidden, false, 'Explore dependency-missing: guard revealed the page shell (nav + recovery)');
    b.close();
  }

  /* ---- Explore: an intentional redirect is preserved ---- */
  {
    const page = PAGES[2];
    const b = boot(page, { modes: { guided: true, free: false } });
    b.runScripts();
    eq(b.w.__questForward, 'games.html', 'Explore redirect: forward recorded');
    await b.vt.advance(20000);
    ok(recovery(b).hidden, 'Explore redirect: recovery never competes with the redirect');
    eq(guardState(b), 'loading', 'Explore redirect: guard stays out of the way');
    b.close();
  }

  console.log('startup-resilience: ' + checks + ' checks passed');
})().catch((error) => { console.error(error); process.exit(1); });
