'use strict';
/* Counting waiting room contract: the shared startup guard's slow
 * surface hosts a complements-to-ten trade while a game is merely
 * slow to start. Two rings of the page's own themed objects (cars
 * or mermaids, from the body's data-theme the first-paint script
 * set) travel around the numeral that names their group; one
 * traveller at a time steps the split 10|0, 9|1, … 0|10 and back
 * with no skipped steps, and the traveller counts in its source
 * group until the landing tick moves it and updates both numerals
 * in the same task — so at every observable moment the displayed
 * numerals equal the group sizes and sum to ten. The room is
 * silent, unscored and ungated; it exists only in slow mode (the
 * failure surface is the honest one, unchanged), readiness
 * replaces it mid-cycle, and Keep waiting restarts the trade
 * from 10|0.
 *
 * Boots the real pages in jsdom with the inline guard live and
 * external scripts never loaded (the surface exists for exactly
 * that world), on virtual time at production durations.
 * Run: NODE_PATH=<jsdom> node waiting-room.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM, VirtualConsole } = require('jsdom');
const { installVirtualTime } = require('./quest-test-harness.cjs');

const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };

const ALL_PAGES = ['addition-quest.html', 'cancellation-quest.html',
  'count-quest.html', 'shape-quest.html', 'word-quest.html', 'free-play.html'];
const SLOW_MS = 5000, FAIL_GRACE_MS = 2000;
const NEW_BACK = '<a href="games.html" id="startup-back">' +
  '<span class="startup-back-badge" aria-hidden="true">' +
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" ' +
  'stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H6"/>' +
  '<path d="m11 6-6 6 6 6"/></svg></span>Back</a>';

function guardSlice(html) {
  const start = html.indexOf('<!-- Startup resilience:');
  const end = html.indexOf('</script>', start) + '</script>'.length;
  return html.slice(start, end);
}
function cardSlice(html) {
  const start = html.indexOf('<div id="startup-recovery"');
  const end = html.indexOf('</div>\n</div>', start) + '</div>\n</div>'.length;
  return html.slice(start, end);
}

function boot(file, theme) {
  const vc = new VirtualConsole();
  vc.on('jsdomError', () => {});
  let vt = null;
  /* A configured device (theme-consistency redesign): the world
   * the room paints comes from the parent configuration, read
   * by the assembler-inlined resolver at first paint — an
   * unconfigured page forwards to the gate and never stands
   * here at all. The boot assembles the page exactly as the
   * deploy does and seeds the configuration in beforeParse. */
  const html = require('./scripts/assemble-pages.cjs')
    .themeResolverInline(read(file), __dirname);
  const dom = new JSDOM(html, {
    url: 'https://example.org/test/' + file,
    runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      vt = installVirtualTime(w);
      w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
      try { w.sessionStorage.setItem('mathachoo:entered:/test/', '1'); } catch (e) {}
      w.localStorage.setItem('quest-config:/test/:default',
        JSON.stringify({ version: 2, theme: theme || 'cars' }));
    },
  });
  return { dom, w: dom.window, d: dom.window.document, vt,
    close: () => dom.window.close() };
}

const region = (b) => b.d.querySelector('#startup-waiting');
const recovery = (b) => b.d.querySelector('#startup-recovery');
const nums = (b) => [Number(b.d.querySelector('#startup-wait-a-num').textContent),
  Number(b.d.querySelector('#startup-wait-b-num').textContent)];
const sizes = (b) => [b.d.querySelectorAll('#startup-wait-a .startup-wait-obj').length,
  b.d.querySelectorAll('#startup-wait-b .startup-wait-obj').length];
function invariant(b, tag) {
  const [a, n] = [nums(b), sizes(b)];
  eq(a[0], n[0], tag + ': numeral A equals group A size');
  eq(a[1], n[1], tag + ': numeral B equals group B size');
  eq(a[0] + a[1], 10, tag + ': the two numerals sum to ten');
  ok(b.d.querySelectorAll('.startup-wait-fly').length <= 1,
    tag + ': at most one traveller in flight');
}

(async () => {
  /* ---- static contract: one shared surface, all six pages ---- */
  const cards = ALL_PAGES.map((file) => {
    const html = read(file);
    const guard = guardSlice(html);
    ok(guard.includes('startup-waiting'), file + ': guard drives the waiting room');
    ok(guard.includes("getAttribute('data-theme')"),
      file + ': theme read from the body dataset at show time');
    ok(guard.includes('@media (prefers-reduced-motion:reduce)'),
      file + ': reduced motion stills the travel');
    ok(!/localStorage|sessionStorage/.test(guard),
      file + ': guard never reads or writes storage');
    ok(!/Audio|\.mp3|\.play\(/.test(guard),
      file + ': the waiting room is silent — no audio code at all');
    eq(guard.split('location.reload').length - 1, 1,
      file + ': exactly one reload (the Retry tap)');
    ok(html.includes(NEW_BACK),
      file + ': Back carries the standard arrow badge, still a plain link');
    ok(!html.includes('<a href="games.html" id="startup-back">Back</a>'),
      file + ': the old text-only Back literal is gone');
    ok(html.includes('<div id="startup-waiting" hidden'),
      file + ': waiting region starts hidden in the static card');
    ok(html.includes('id="startup-wait-a-num">10<') &&
       html.includes('id="startup-wait-b-num">0<'),
      file + ': static numerals start at 10 and 0');
    return cardSlice(html);
  });
  ok(cards.every(c => c === cards[0]),
    'the recovery card (waiting room included) is byte-identical on all six pages');
  const guards = ALL_PAGES.map(f => guardSlice(read(f)));
  eq(new Set(guards).size, 2,
    'the guard still exists in exactly its two pre-existing comment variants');

  /* ---- dynamic: cars page, the full trade ---- */
  {
    const b = boot('addition-quest.html');
    const tag = 'cars slow';
    eq(b.d.body.getAttribute('data-theme'), 'cars', tag + ': body theme is cars');
    await b.vt.advance(SLOW_MS - 1);
    ok(recovery(b).hidden, tag + ': nothing shown before the slow boundary');
    await b.vt.advance(1);
    ok(!recovery(b).hidden, tag + ': slow surface shown');
    ok(!region(b).hidden, tag + ': waiting room visible in slow mode');
    eq(region(b).getAttribute('data-theme'), 'cars', tag + ': room follows the cars theme');
    eq(nums(b).join('|'), '10|0', tag + ': trade starts at 10|0');
    eq(sizes(b).join('|'), '10|0', tag + ': groups start at 10 and 0');
    for (const use of b.d.querySelectorAll('#startup-waiting use')) {
      ok(['#car-blue', '#car-gold'].includes(use.getAttribute('href')),
        tag + ': every traveller is a car symbol');
    }
    invariant(b, tag);
    /* Sample the whole down-trade and the turn: numerals move by
     * exactly one per landing, reach 0|10, and come back. */
    const seen = [10];
    for (let t = 0; t < 340; t++) {
      await b.vt.advance(100);
      invariant(b, tag + ' @' + (t + 1) * 100 + 'ms');
      const a = nums(b)[0];
      if (a !== seen[seen.length - 1]) seen.push(a);
    }
    for (let i = 1; i < seen.length; i++) {
      eq(Math.abs(seen[i] - seen[i - 1]), 1,
        tag + ': the split steps by exactly one (' + seen[i - 1] + ' -> ' + seen[i] + ')');
    }
    ok(seen.includes(0), tag + ': the trade reaches 0|10');
    ok(seen.indexOf(0) < seen.length - 1 && seen[seen.length - 1] > 0,
      tag + ': the trade turns and walks back up');
    /* A tap on a traveller is a bounce only — unscored, ungated. */
    const obj = b.d.querySelector('#startup-wait-a .startup-wait-obj') ||
      b.d.querySelector('#startup-wait-b .startup-wait-obj');
    const beforeNums = nums(b).join('|');
    obj.click();
    ok(obj.classList.contains('bump'), tag + ': tapping a traveller bounces it');
    eq(nums(b).join('|'), beforeNums, tag + ': the tap changes no count');
    await b.vt.advance(600);
    ok(!obj.classList.contains('bump'), tag + ': the bounce settles');
    b.close();
  }

  /* ---- dynamic: mermaids page, theme follows the dataset ---- */
  {
    const b = boot('count-quest.html', 'mermaids');
    const tag = 'mermaids slow';
    eq(b.d.body.getAttribute('data-theme'), 'mermaids', tag + ': body theme is mermaids');
    await b.vt.advance(SLOW_MS);
    ok(!region(b).hidden, tag + ': waiting room visible');
    eq(region(b).getAttribute('data-theme'), 'mermaids', tag + ': room follows the mermaids theme');
    eq(sizes(b).join('|'), '10|0', tag + ': groups start at 10 and 0');
    for (const use of b.d.querySelectorAll('#startup-waiting use')) {
      ok(['#mermaid-teal', '#mermaid-pink'].includes(use.getAttribute('href')),
        tag + ': every traveller is a mermaid symbol');
    }
    invariant(b, tag);
    b.close();
  }

  /* ---- readiness replaces the wait mid-cycle ---- */
  {
    const b = boot('free-play.html');
    const tag = 'ready mid-cycle';
    await b.vt.advance(SLOW_MS + 3000);
    ok(!region(b).hidden, tag + ': room standing before ready');
    ok(nums(b)[0] < 10, tag + ': the trade is under way');
    b.w.__mathachooStartup.ready();
    ok(recovery(b).hidden, tag + ': readiness dismisses the surface at once');
    ok(region(b).hidden, tag + ': readiness dismisses the room');
    const frozenNums = nums(b).join('|'), frozenSizes = sizes(b).join('|');
    await b.vt.advance(30000);
    eq(nums(b).join('|'), frozenNums, tag + ': the stepper is stopped after ready');
    eq(sizes(b).join('|'), frozenSizes, tag + ': no traveller moves after ready');
    eq(b.d.querySelectorAll('.startup-wait-fly').length, 0,
      tag + ': no traveller left in flight after ready');
    b.close();
  }

  /* ---- Keep waiting restarts the trade from 10|0 ---- */
  {
    const b = boot('addition-quest.html');
    const tag = 'keep waiting';
    await b.vt.advance(SLOW_MS + 3000);
    ok(nums(b)[0] < 10, tag + ': trade under way before the tap');
    b.d.querySelector('#startup-wait').click();
    ok(recovery(b).hidden, tag + ': surface dismissed');
    await b.vt.advance(SLOW_MS - 1);
    ok(recovery(b).hidden, tag + ': quiet for another slow period');
    await b.vt.advance(1);
    ok(!recovery(b).hidden, tag + ': surface returns');
    eq(nums(b).join('|'), '10|0', tag + ': the trade restarts from 10|0');
    eq(sizes(b).join('|'), '10|0', tag + ': the groups restart from 10 and 0');
    await b.vt.advance(2000);
    ok(nums(b)[0] < 10, tag + ': the restarted trade is walking again');
    invariant(b, tag);
    b.close();
  }

  /* ---- failure mode: the honest surface, no waiting room ---- */
  {
    const b = boot('addition-quest.html');
    const tag = 'failed mode';
    b.w.dispatchEvent(new b.w.ErrorEvent('error', { message: 'injected failure' }));
    await b.vt.advance(FAIL_GRACE_MS - 1);
    ok(recovery(b).hidden, tag + ': grace not yet elapsed');
    await b.vt.advance(1);
    eq(b.w.__mathachooStartup.state(), 'failed', tag + ': failure confirmed');
    ok(!recovery(b).hidden, tag + ': failure surface shown');
    ok(region(b).hidden, tag + ': no waiting room on the failure surface');
    eq(b.w.getComputedStyle(region(b)).display, 'none',
      tag + ': the room is not painted on failure');
    ok(b.d.querySelector('#startup-wait').hidden, tag + ': no keep-waiting on failure');
    ok(!b.d.querySelector('#startup-retry').hidden, tag + ': Retry offered on failure');
    eq(sizes(b).join('|'), '0|0', tag + ': the room was never built for a failure');
    await b.vt.advance(20000);
    ok(region(b).hidden, tag + ': the room never appears late on failure');
    b.close();
  }

  console.log('waiting-room: ' + checks + ' checks passed');
})().catch((error) => { console.error(error); process.exit(1); });
