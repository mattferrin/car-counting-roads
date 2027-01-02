'use strict';
/* Count Solve — the NUMBER RIBBON (counting-alpha.js) and
 * zero-serving. The ribbon is the alphabet line's analogue
 * on the SAME mechanism (reading-alpha.js's walk-and-nudge
 * layout, mirrored as a numbers provider): at a completion,
 * a subdued window of neighbouring numbers streams behind
 * the committed number in its question's home — the
 * question box for encoding, the equation bar for
 * decoding — neighbours a
 * step more present, tens deeper landmarks, boxes sized to
 * their digits, a gentle climb on a loose walk, and past
 * zero the negatives, spun a half-turn around the station
 * with the minus inside the box as normal notation, turning
 * with the glyph (no floating signs anywhere: positives
 * plain, zero unsigned).
 * Zero serves as an answer in both operations: encoding
 * shows NOTHING under "How many?", decoding offers an
 * empty chip. Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

const html = fs.readFileSync(path.join(__dirname, 'count-quest.html'), 'utf8');
const alphaSrc = fs.readFileSync(path.join(__dirname, 'counting-alpha.js'), 'utf8');
const wordAlphaSrc = fs.readFileSync(path.join(__dirname, 'reading-alpha.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, 'count-quest.css'), 'utf8');
const wordCss = fs.readFileSync(path.join(__dirname, 'word-quest.css'), 'utf8');
const carsSrc = fs.readFileSync(path.join(__dirname, 'counting-cars.js'), 'utf8');
const scripts = ['profiles.js', 'word-quest-settings.js',
  'theme-bundle-cars.js', 'theme-bundle-mermaids.js', 'theme-bundle-shared.js', 'theme-runtime.js', 'theme-vocab.js', 'counting-numbers.js', 'counting-bank.js', 'reading-rotation.js',
  'counting-session.js', 'counting-decode.js', 'narration-hold.js', 'counting-transport.js', 'counting-voices.js',
  'pattern-victories.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js',
  'little-treasures-registry.js', 'little-treasures-controls.js', 'little-treasures-quest.js',
  'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js', 'quest-range.js', 'addition-engine.js',
  'cancellation-engine.js', 'quest-progression.js', 'power-of-ten.js',
  'quest-pattern-entry.js', 'solve-pattern-host.js', 'count-quest-pattern.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'solve-framing.js', 'counting-cars.js', 'counting-alpha.js', 'solve-submit-ledger.js', 'count-entry-display.js', 'count-pad.js', 'count-arrival.js', 'count-seed.js', 'count-next.js', 'solve-session.js', 'solve-stage.js', 'count-prompt.js', 'count-quest.js',
  /* The page's seasonal stack, in its page order (2026-12-31):
   * the pattern palette's atomic-reveal gate settles on the
   * loader's marker, so a boot without the loader would leave
   * the palette waiting on a season that can never settle. */
  'seasonal-calendar.js', 'holiday-engine.js', 'holiday-effects.js']
  .map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8'));

function boot(url, rngValue) {
  /* The world comes from the parent configuration, never the
   * link (theme-consistency redesign): a ?theme= in the boot URL
   * names the world this suite means to exercise, so seed it as
   * the device's configuration and boot the assembled page,
   * whose inlined resolver reads it at first paint. A boot URL
   * with no ?theme= exercises the cars world these scenario
   * drives have always run in — seeded as a configuration too,
   * since an unconfigured page now forwards to the gate instead
   * of painting a default world. */
  const theme = new URL(url).searchParams.get('theme') || 'cars';
  const dom = new JSDOM(
    require('./scripts/assemble-pages.cjs').themeResolverInline(html, __dirname),
    { url, runScripts: 'dangerously', pretendToBeVisual: true,
      beforeParse(window) {
        window.localStorage.setItem('quest-config:/test/:default',
          JSON.stringify({ version: 2, theme }));
      } });
  if (rngValue !== undefined) dom.window.Math.random = () => rngValue;
  for (const src of scripts) dom.window.eval(src);
  return dom;
}
function stations(doc) {
  return [...doc.querySelectorAll('.cq-num-st')];
}
function stationByLabel(doc, label, neg) {
  return stations(doc).find((s) => s.textContent === label &&
    s.classList.contains('cq-num-neg') === !!neg);
}
const leftOf = (el) => parseFloat(el.style.left);
function tiltOf(el) {
  const m = /rotate\((-?[\d.]+)deg\)/.exec(el.style.transform || '');
  return m ? Number(m[1]) : null;
}

/* ---- the mechanism: one source shape, shared constants ---- */
{
  ok(html.includes('counting-alpha.js'), 'page: the ribbon module is loaded');
  ok(html.indexOf('src="counting-alpha.js"') < html.indexOf('src="count-quest.js"'),
    'page: the ribbon module loads before the controller');
  const grab = (src, name) => {
    const m = new RegExp('var ' + name + ' = ([\\d.]+)').exec(src);
    return m && Number(m[1]);
  };
  for (const name of ['NUDGE', 'FAR_AT', 'MAX_TILT']) {
    eq(grab(alphaSrc, name), grab(wordAlphaSrc, name),
      'parity: ' + name + ' is one constant across both ribbons');
    ok(grab(alphaSrc, name) !== null, 'parity: the number ribbon declares ' + name);
  }
  ok(alphaSrc.includes("closest('.eqbar')") && alphaSrc.includes("closest('.cq-question')") &&
    wordAlphaSrc.includes("closest('.eqbar')"),
    'parity: both ribbons measure against their question\u2019s card — the eqbar, or counting\u2019s question box');
  ok(alphaSrc.includes('offsetWidth') && wordAlphaSrc.includes('offsetWidth'),
    'parity: both ribbons take the box size from its layout size');
  ok(/setProperty\('--cq-num-u',/.test(alphaSrc) &&
    /setProperty\('--wq-alpha-u',/.test(wordAlphaSrc),
    'parity: both ribbons publish their scale as a CSS property');
  ok(alphaSrc.includes('translate(-50%, -50%) rotate(') &&
    wordAlphaSrc.includes('translate(-50%, -50%) rotate('),
    'parity: both ribbons place stations by centre + turn');
  const greys = (sheet, prefix) => {
    const out = [];
    for (let i = 0; i < 6; i++) {
      const m = new RegExp('\\.' + prefix + '-g' + i +
        ' \\{ background: (#[0-9a-f]+); \\}').exec(sheet);
      out.push(m && m[1]);
    }
    return out;
  };
  deep(greys(css, 'cq-num'), greys(wordCss, 'wq-alpha'),
    'parity: the varying pale fills are one palette across both sheets');
  ok(css.includes('stroke: rgba(122, 110, 85, .07)') &&
    wordCss.includes('stroke: rgba(122, 110, 85, .07)'),
    'parity: the underlay path wears the same whisper stroke');
  ok(/\.cq-num \{[^}]*z-index: 0/.test(css),
    'css: the ribbon wrap sits behind the equation spans');
  ok(/neg \? 180/.test(alphaSrc),
    'mechanism: a negative station turns a half-turn past its tilt');
  ok(css.indexOf('.cq-num { animation: none; }') >
      css.indexOf('@media (prefers-reduced-motion: reduce)'),
    'css: reduced motion stills the ribbon');
  ok(!carsSrc.includes('cq-zero') && !css.includes('.cq-zero'),
    'zero: no glyph stands in for the absence anywhere');
}

/* ---- the scenario parser admits the new links ---- */
{
  const bare = new JSDOM('', { url: 'https://mathachoo.com/test/count-quest.html',
    runScripts: 'outside-only' });
  for (const f of ['counting-bank.js', 'reading-rotation.js', 'counting-session.js']) {
    bare.window.eval(fs.readFileSync(path.join(__dirname, f), 'utf8'));
  }
  const S = bare.window.CountingSession;
  ok(['zero', 'decode-zero', 'ribbon-zero', 'ribbon-47', 'decode-ribbon']
    .every((s) => S.SCENARIOS.includes(s)), 'session: the new scenarios are declared');
  for (const s of ['zero', 'decode-zero', 'ribbon-zero', 'ribbon-47', 'decode-ribbon']) {
    eq(S.parseScenario('#v=1&kind=counting&scenario=' + s, '/test/count-quest.html').scenario, s,
      'session: the ' + s + ' link parses on /test/');
    eq(S.parseScenario('#v=1&kind=counting&scenario=' + s, '/count-quest.html'), null,
      'session: the ' + s + ' link seeds nothing on production');
  }
  bare.window.close();
}

/* ---- ribbon-zero: the completion at 0, on arrival ---- */
{
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=ribbon-zero', 0);
  const doc = dom.window.document;
  eq(doc.querySelector('#question-box .q.revealed').textContent, '0',
    'ribbon-zero: the finished 0 stands revealed — in the question box');
  eq(doc.getElementById('count-equation').hidden, true,
    'ribbon-zero: the bar stays hidden at the reveal — it never carries the answer');
  eq(doc.getElementById('celebrate-banner').hidden, false,
    'ribbon-zero: the completion presents its party');
  const wrap = doc.querySelector('.cq-num');
  ok(wrap, 'ribbon-zero: the ribbon paints');
  eq(wrap.getAttribute('aria-hidden'), 'true', 'ribbon: decorative only');
  eq(wrap.closest('#question-box') !== null, true,
    'ribbon: the stream lives in the question box, behind the number');
  deep(stations(doc).map((s) => s.textContent),
    ['-7', '-6', '-5', '-4', '-3', '-2', '-1', '1', '2', '3', '4', '5', '6', '7'],
    'ribbon-zero: the window runs -7..7, the answer itself never duplicated');
  deep(stations(doc).map((s) => s.classList.contains('cq-num-neg')),
    [true, true, true, true, true, true, true, false, false, false, false, false, false, false],
    'ribbon-zero: the negative stations are the spun ones');
  deep(stations(doc).filter((s) => s.classList.contains('cq-num-near'))
    .map((s) => s.textContent), ['-1', '1'],
    'ribbon-zero: the two neighbours of 0 are the near stations');
  /* The signs (Matt, 2026-12-30): a negative number is
   * marked normally — the minus INSIDE its box, part of the
   * station's own glyph, turning with the flip. No floating
   * signs exist anywhere: no plus over a positive, no minus
   * under a negative, nothing outside the boxes. */
  eq(doc.querySelectorAll('.cq-num-sgn').length, 0,
    'ribbon-zero: no floating sign elements exist');
  ok(!css.includes('.cq-num-sgn'),
    'ribbon-zero: the floating-sign CSS is gone with them');
  ok(stations(doc).every((s) => !s.textContent.includes('+')),
    'ribbon-zero: no station carries a plus — positives are plain');
  ok(stations(doc).filter((s) => s.classList.contains('cq-num-neg'))
    .every((s) => /^-\d+$/.test(s.textContent)),
    'ribbon-zero: every negative glyph is its minus and digits together');
  ok(stations(doc).filter((s) => s.classList.contains('cq-num-neg'))
    .every((s) => tiltOf(s) > 90 && s.textContent.startsWith('-')),
    'ribbon-zero: the minus turns WITH its station — it is the glyph, not an overlay');
  ok(stations(doc).filter((s) => s.classList.contains('cq-num-neg'))
    .every((s) => tiltOf(s) > 90),
    'ribbon-zero: a negative station turns a half-turn past its tilt');
  ok(stations(doc).filter((s) => !s.classList.contains('cq-num-neg'))
    .every((s) => Math.abs(tiltOf(s)) <= 32),
    'ribbon-zero: positive stations turn only to the curve\u2019s tilt');
  /* Loose walk: same-side station centres are spaced by
   * more than the station boxes themselves — never
   * compressed into mush. */
  const lefts = stations(doc).map(leftOf).sort((a, b) => a - b);
  let minStep = Infinity;
  for (let i = 1; i < lefts.length; i++) {
    if (lefts[i - 1] < 0 && lefts[i] > 0) continue; // across the answered box
    minStep = Math.min(minStep, lefts[i] - lefts[i - 1]);
  }
  ok(minStep >= 35,
    'ribbon-zero: the walk stays loose (tightest step ' + minStep.toFixed(1) +
    'px beats the 30px box), tails leave instead');
  ok(stationByLabel(doc, '3').classList.contains('cq-num-w1'),
    'ribbon: a one-digit station is the narrow box');
  ok(doc.querySelector('.cq-num-path'),
    'ribbon-zero: the whisper path runs under the boxes');
  dom.window.close();
}

/* ---- the overlap rule, under measured geometry ----
 * jsdom reports no geometry, so stub the real boxes: a
 * 100x76 answer box in a phone-width card, then a roomy
 * card. The neighbour's glyph must clear the answer box's
 * face (the walk's nudge guarantees it), and a tail too
 * long for the card must leave it, uncompressed. */
function stubGeometry(dom, cardW, cardH, box) {
  const doc = dom.window.document;
  const rect = (x, y, w, h) => ({ left: x, top: y, width: w, height: h,
    right: x + w, bottom: y + h, x, y, toJSON() { return {}; } });
  const station = doc.querySelector('#question-box .q.revealed');
  const host = doc.getElementById('question-box');
  const card = doc.querySelector('.cq-question');
  station.getBoundingClientRect = () => rect(box.x, box.y, box.w, box.h);
  Object.defineProperty(station, 'offsetWidth', { configurable: true, get: () => box.w });
  Object.defineProperty(station, 'offsetHeight', { configurable: true, get: () => box.h });
  host.getBoundingClientRect = () => rect(0, 0, cardW, cardH);
  card.getBoundingClientRect = () => rect(0, 0, cardW, cardH);
  dom.window.dispatchEvent(new dom.window.Event('resize'));
  return doc;
}
{
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=ribbon-zero', 0);
  const doc = stubGeometry(dom, 340, 150, { x: 120, y: 40, w: 100, h: 76 });
  const cx = 120 + 50; // the box's centre in host coordinates
  const plus1 = stationByLabel(doc, '1');
  const gh = 35 / 2 * 0.55 + 1.5; // the module's neighbour glyph half-extent at u=1
  ok(leftOf(plus1) - cx - gh >= 50 - 0.6,
    'overlap: the +1 glyph clears the answer box\u2019s face (nudged, never covered)');
  const plus7 = stationByLabel(doc, '7');
  ok(leftOf(plus7) > 340,
    'overlap: at phone width the far tail leaves the card, uncompressed');
  dom.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=ribbon-zero', 0);
  const doc = stubGeometry(dom, 900, 400, { x: 400, y: 162, w: 100, h: 76 });
  ok(stations(doc).every((s) => leftOf(s) > 0 && leftOf(s) < 900),
    'fit: a roomy card holds the whole window');
  const rights = stations(doc).filter((s) => leftOf(s) > 450);
  ok(rights.every((s) => tiltOf(s) < 0 && tiltOf(s) > -32),
    'fit: stations right of centre tilt up the climb');
  dom.window.close();
}

/* ---- ribbon-47: two digits, tens as landmarks ---- */
{
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=ribbon-47', 0);
  const doc = dom.window.document;
  eq(doc.querySelector('#question-box .q.revealed').textContent, '47',
    'ribbon-47: the finished 47 stands revealed — in the question box');
  deep(stations(doc).map((s) => s.textContent),
    ['40', '41', '42', '43', '44', '45', '46', '48', '49', '50', '51', '52', '53', '54'],
    'ribbon-47: the window runs 40..54 around the answer');
  deep(stations(doc).filter((s) => s.classList.contains('cq-num-ten'))
    .map((s) => s.textContent), ['40', '50'],
    'ribbon-47: the tens in the window wear the landmark shade');
  ok(stationByLabel(doc, '42').classList.contains('cq-num-w2'),
    'ribbon: a two-digit station is the wider box');
  ok(stationByLabel(doc, '46').classList.contains('cq-num-near'),
    'ribbon: a two-digit neighbour stands a step larger');
  eq(doc.querySelectorAll('.cq-num-sgn').length, 0,
    'ribbon-47: no floating signs — positives are plain');
  ok(stations(doc).every((s) => !/[-+]/.test(s.textContent)),
    'ribbon-47: no positive station carries a sign, in or out of its box');
  dom.window.close();
}

/* ---- decode-ribbon: a decoding completion earns it too ---- */
{
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=decode-ribbon', 0);
  const doc = dom.window.document;
  ok(dom.window.CountingQuest.statText().includes('Encounters completed: 1'),
    'decode-ribbon: the seeded decoding completes on arrival');
  ok(doc.querySelector('.cq-num'), 'decode-ribbon: the ribbon paints behind the numeral');
  eq(doc.querySelector('.cq-num').closest('#count-equation') !== null, true,
    'decode-ribbon: decoding\u2019s stream stays in the bar, behind its numeral — its question\u2019s home');
  deep(stations(doc).map((s) => s.textContent),
    ['0', '1', '2', '3', '4', '5', '6', '8', '9', '10', '11', '12', '13', '14'],
    'decode-ribbon: the window runs 0..14 around 7');
  eq(doc.querySelectorAll('.cq-num-sgn').length, 0,
    'decode-ribbon: no floating signs anywhere');
  const zeroStation = stationByLabel(doc, '0');
  eq(zeroStation.textContent, '0',
    'decode-ribbon: the zero station is unsigned — a plain 0');
  dom.window.close();
}

/* ---- zero serves: encoding shows nothing ---- */
{
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=zero', 0);
  const doc = dom.window.document;
  eq(doc.querySelectorAll('#quantity-zone .cq-car').length, 0,
    'zero: the scene holds no cars');
  eq(doc.getElementById('quantity-zone').textContent.trim(), '',
    'zero: the scene shows NOTHING — no glyph stands in for the absence');
  const zeroKey = doc.querySelector('#digit-pad [data-digit="0"]');
  ok(zeroKey.classList.contains('cq-key-live') && !zeroKey.disabled,
    'zero: the 0 key is a live choice in this exercise');
  eq(doc.querySelector('.cq-num'), null, 'zero: no ribbon while the question is open');
  zeroKey.click();
  eq(doc.querySelector('#question-box .q.revealed'), null,
    'zero: tapping 0 only previews it — the tap is not the answer');
  doc.querySelector('#digit-pad [data-action="ok"]').click();
  eq(doc.querySelector('#question-box .q.revealed').textContent, '0',
    'zero: the check commits the previewed 0 — in the question box');
  eq(dom.window.CountingQuest.chantText(), 'Zero — zero.',
    'zero: its chant is the name twice — the canonical zero, spoken whole');
  ok(doc.querySelector('.cq-num'), 'zero: the completion earns the ribbon');
  ok(stationByLabel(doc, '-1', true), 'zero: the ribbon runs into the negatives');
  dom.window.close();
}

/* ---- zero serves: decoding offers an empty chip ---- */
{
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=decode-zero', 0);
  const doc = dom.window.document;
  const chips = [...doc.querySelectorAll('.cq-chip')];
  eq(chips.length, 3, 'decode-zero: the trio stands');
  const target = chips.find((c) => c.dataset.role === 'target');
  eq(target.dataset.value, '0', 'decode-zero: the target is zero');
  eq(target.querySelectorAll('.cq-car').length, 0,
    'decode-zero: the zero chip is an EMPTY chip');
  eq(target.textContent.trim(), '', 'decode-zero: the empty chip carries no glyph');
  target.click();
  eq(dom.window.CountingQuest.statText().includes('Encounters completed: 1'), false,
    'decode-zero: tapping the empty chip only previews it');
  doc.getElementById('cq-submit').click();
  ok(dom.window.CountingQuest.statText().includes('Encounters completed: 1'),
    'decode-zero: the ✓ commits the empty chip');
  ok(doc.querySelector('.cq-num'),
    'decode-zero: its completion earns the ribbon, negatives and all');
  dom.window.close();
}

/* ---- the ribbon belongs to the completion moment only ---- */
{
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=fresh', 0);
  const doc = dom.window.document;
  eq(doc.querySelector('.cq-num'), null, 'fresh: no ribbon while the question is open');
  doc.querySelector('#digit-pad [data-digit="1"]').click();
  eq(doc.querySelector('.cq-num'), null,
    'fresh: a preview is not a completion — no ribbon yet');
  doc.querySelector('#digit-pad [data-action="ok"]').click();
  ok(doc.querySelector('.cq-num'), 'fresh: the completion paints the ribbon');
  eq(doc.querySelector('.cq-num').closest('#question-box') !== null, true,
    'fresh: the stream lives in the question box, behind the finished number');
  doc.getElementById('new-mystery').click();
  ok(doc.body.classList.contains('pattern-entry'),
    'fresh: the pattern step follows the win, as ever');
  ok(doc.querySelector('.cq-num'),
    'fresh: the ribbon stays with the finished number through its party');
  doc.querySelector('.pattern-play-choice').click();
  doc.getElementById('new-mystery').click();
  eq(doc.body.classList.contains('pattern-entry'), false,
    'fresh: the visit is left');
  eq(doc.querySelector('.cq-num'), null,
    'fresh: the next exercise opens ribbonless — the moment has passed');
  dom.window.close();
}

/* ---- theme-safe: the mermaids world ribbons identically ---- */
{
  const dom = boot('https://mathachoo.com/test/count-quest.html?theme=mermaids#v=1&kind=counting&scenario=ribbon-zero', 0);
  const doc = dom.window.document;
  eq(doc.body.dataset.theme, 'mermaids', 'mermaids: the world is mermaids');
  ok(doc.querySelector('.cq-num'), 'mermaids: the ribbon paints the same');
  eq(stations(doc).length, 14, 'mermaids: the same window, the same stations');
  dom.window.close();
}

console.log('counting-alpha: ' + checks + ' checks passed');
