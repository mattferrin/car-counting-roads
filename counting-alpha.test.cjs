'use strict';
/* Count Solve — the NUMBER BAND (counting-alpha.js, Count's
 * door to answer-band.js) and zero-serving. At a completion
 * the shared answer band opens beneath the committed
 * number in its question's home — the question box's band
 * for encoding, the equation bar's band for decoding —
 * carrying a symmetric window of three neighbouring
 * numbers either side of the answer, scattered around the
 * band's meandering line: the answer's own station beneath
 * the answer, wearing the burst and the most present grey;
 * tens deeper landmarks; boxes sized to their digits; and
 * past zero the negatives, spun a half-turn around the
 * station with the minus inside the box as normal
 * notation, turning with the glyph (no floating signs
 * anywhere: positives plain, zero unsigned). A station
 * that would fall off the band is not drawn.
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
const bandCss = fs.readFileSync(path.join(__dirname, 'answer-band.css'), 'utf8');
const bandSrc = fs.readFileSync(path.join(__dirname, 'answer-band.js'), 'utf8');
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
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'solve-framing.js', 'counting-cars.js', 'answer-band.js', 'counting-alpha.js', 'solve-submit-ledger.js', 'count-entry-display.js', 'count-pad.js', 'count-arrival.js', 'count-seed.js', 'count-next.js', 'solve-session.js', 'solve-stage.js', 'count-prompt.js', 'count-quest.js',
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

/* ---- the mechanism: two doors, one band ---- */
{
  ok(html.includes('counting-alpha.js'), 'page: the number band door is loaded');
  ok(html.indexOf('src="counting-alpha.js"') < html.indexOf('src="count-quest.js"'),
    'page: the number band door loads before the controller');
  ok(html.indexOf('src="answer-band.js"') < html.indexOf('src="counting-alpha.js"'),
    'page: the shared band loads before its Count door');
  ok(alphaSrc.includes('AnswerBand.render') && wordAlphaSrc.includes('AnswerBand.render'),
    'parity: both stream doors delegate to the one band — no per-subject layout copy');
  ok(alphaSrc.includes('numberStations') && wordAlphaSrc.includes('letterStations'),
    'parity: each door asks the band for its own window (numbers / letters)');
  ok(/var WINDOW = 3/.test(bandSrc),
    'band: the window is symmetric — three neighbours either side');
  ok(/setProperty\('--cq-num-u',/.test(bandSrc) &&
    /setProperty\('--wq-alpha-u',/.test(bandSrc),
    'band: the band publishes each stream\u2019s scale as a CSS property');
  ok(bandSrc.includes('translate(-50%, -50%) rotate('),
    'band: stations are placed by centre + turn');
  const greys = (sheet, prefix) => {
    const out = [];
    for (let i = 0; i < 6; i++) {
      const m = new RegExp('\\.' + prefix + '-g' + i +
        ' \\{ background: (#[0-9a-f]+); \\}').exec(sheet);
      out.push(m && m[1]);
    }
    return out;
  };
  deep(greys(bandCss, 'cq-num'), greys(wordCss, 'wq-alpha'),
    'parity: the varying pale fills are one palette across the band sheet and the word sheet');
  ok(bandCss.includes('stroke: rgba(122, 110, 85, .07)') &&
    wordCss.includes('stroke: rgba(122, 110, 85, .07)'),
    'parity: the band\u2019s line wears the same whisper stroke as the alphabet\u2019s');
  ok(/\.cq-num \{[^}]*z-index: 0/.test(bandCss),
    'css: the band wrap carries the number stream\u2019s stacking');
  ok(!css.includes('.cq-num-st'),
    'css: the number stations\u2019 palette has ONE home — the band sheet, not the Count sheet');
  ok(/neg \? 180/.test(bandSrc),
    'mechanism: a negative station turns a half-turn past its tilt');
  ok(bandCss.indexOf('.cq-num { animation: none; }') >
      bandCss.indexOf('@media (prefers-reduced-motion: reduce)'),
    'css: reduced motion stills the band');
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
  ok(wrap, 'ribbon-zero: the band paints');
  eq(wrap.getAttribute('aria-hidden'), 'true', 'band: decorative only');
  eq(wrap.closest('#cq-band') !== null, true,
    'band: the stream lives in the question box\u2019s band seat, beneath the number');
  eq(doc.getElementById('cq-band').classList.contains('on'), true,
    'band: the seat opens — the frame makes the room');
  deep(stations(doc).map((s) => s.textContent),
    ['-3', '-2', '-1', '0', '1', '2', '3'],
    'ribbon-zero: the window runs -3..3, the answer\u2019s own station among them');
  deep(stations(doc).map((s) => s.classList.contains('cq-num-neg')),
    [true, true, true, false, false, false, false],
    'ribbon-zero: the negative stations are the spun ones');
  deep(stations(doc).filter((s) => s.classList.contains('cq-num-near'))
    .map((s) => s.textContent), ['0'],
    'ribbon-zero: the answer\u2019s own station wears the near dress');
  ok(stationByLabel(doc, '0').classList.contains('ab-answer'),
    'ribbon-zero: the answer\u2019s station wears the burst');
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
  /* The scatter's spacing: station centres step by the
   * pitch — more than the station boxes themselves, so
   * nothing is compressed into mush. */
  const lefts = stations(doc).map(leftOf).sort((a, b) => a - b);
  let minStep = Infinity;
  for (let i = 1; i < lefts.length; i++) {
    minStep = Math.min(minStep, lefts[i] - lefts[i - 1]);
  }
  eq(minStep, 36,
    'ribbon-zero: the stations step by the band\u2019s pitch');
  ok(stationByLabel(doc, '3').classList.contains('cq-num-w1'),
    'band: a one-digit station is the narrow box');
  ok(doc.querySelector('.cq-num-path'),
    'ribbon-zero: the whisper path runs under the boxes');
  dom.window.close();
}

/* ---- the band's geometry, under measured geometry ----
 * jsdom reports no geometry, so stub the real boxes: the
 * revealed answer box (the band's anchor) and the band
 * seat's width. The answer's station must sit beneath the
 * answer, its neighbours a pitch either side — nothing
 * overlaps anything, ever, because the band is beneath
 * the content rather than behind it — and a station that
 * would fall off a narrow band is not drawn: the line
 * peters out. */
function stubGeometry(dom, bandW, box) {
  const doc = dom.window.document;
  const rect = (x, y, w, h) => ({ left: x, top: y, width: w, height: h,
    right: x + w, bottom: y + h, x, y, toJSON() { return {}; } });
  const station = doc.querySelector('#question-box .q.revealed');
  station.getBoundingClientRect = () => rect(box.x, box.y, box.w, box.h);
  const seat = doc.getElementById('cq-band');
  Object.defineProperty(seat, 'clientWidth', { configurable: true, get: () => bandW });
  dom.window.dispatchEvent(new dom.window.Event('resize'));
  return doc;
}
{
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=ribbon-zero', 0);
  const doc = stubGeometry(dom, 360, { x: 120, y: 40, w: 100, h: 76 });
  const cx = 120 + 50; // the answer box's centre — the band anchors on it
  ok(Math.abs(leftOf(stationByLabel(doc, '0')) - cx) < 1,
    'anchor: the answer\u2019s station sits directly beneath the answer');
  eq(leftOf(stationByLabel(doc, '1')) - cx, 36,
    'anchor: the +1 station stands one pitch to the right');
  eq(cx - leftOf(stationByLabel(doc, '-1', true)), 36,
    'anchor: the -1 station stands one pitch to the left — the window is symmetric');
  dom.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=ribbon-zero', 0);
  const doc = stubGeometry(dom, 200, { x: 50, y: 40, w: 100, h: 76 });
  deep(stations(doc).map((s) => s.textContent), ['-2', '-1', '0', '1', '2'],
    'petering: on a narrow band the \u00b13 stations fall off and are not drawn');
  dom.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=ribbon-zero', 0);
  const doc = stubGeometry(dom, 900, { x: 400, y: 162, w: 100, h: 76 });
  eq(stations(doc).length, 7, 'fit: a roomy band holds the whole window');
  ok(stations(doc).every((s) => leftOf(s) > 0 && leftOf(s) < 900),
    'fit: every station stands inside the band');
  ok(stations(doc).filter((s) => !s.classList.contains('cq-num-neg'))
    .every((s) => Math.abs(tiltOf(s)) <= 32),
    'fit: no positive station turns past the band\u2019s gentle tilt bound');
  dom.window.close();
}

/* ---- ribbon-47: two digits, tens as landmarks ---- */
{
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=ribbon-47', 0);
  const doc = dom.window.document;
  eq(doc.querySelector('#question-box .q.revealed').textContent, '47',
    'ribbon-47: the finished 47 stands revealed — in the question box');
  deep(stations(doc).map((s) => s.textContent),
    ['44', '45', '46', '47', '48', '49', '50'],
    'ribbon-47: the window runs 44..50 around the answer');
  deep(stations(doc).filter((s) => s.classList.contains('cq-num-ten'))
    .map((s) => s.textContent), ['50'],
    'ribbon-47: the ten in the window wears the landmark shade');
  ok(stationByLabel(doc, '44').classList.contains('cq-num-w2'),
    'band: a two-digit station is the wider box');
  ok(stationByLabel(doc, '47').classList.contains('cq-num-near'),
    'band: the answer\u2019s own station stands a step larger');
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
  ok(doc.querySelector('.cq-num'), 'decode-ribbon: the band paints beneath the numeral');
  eq(doc.querySelector('.cq-num').closest('#cq-band-dec') !== null, true,
    'decode-ribbon: decoding\u2019s stream lives in the bar\u2019s band seat, beneath its numeral — its question\u2019s home');
  ok(doc.querySelector('#count-equation .q.revealed'),
    'decode-ribbon: the answered numeral wears the gold box, like every other answer');
  eq(doc.querySelector('#count-equation .q.revealed').textContent, '7',
    'decode-ribbon: the boxed numeral is the answer itself');
  deep(stations(doc).map((s) => s.textContent),
    ['4', '5', '6', '7', '8', '9', '10'],
    'decode-ribbon: the window runs 4..10 around 7');
  eq(doc.querySelectorAll('.cq-num-sgn').length, 0,
    'decode-ribbon: no floating signs anywhere');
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
  eq(doc.querySelector('.cq-num'), null, 'zero: no band while the question is open');
  zeroKey.click();
  eq(doc.querySelector('#question-box .q.revealed'), null,
    'zero: tapping 0 only previews it — the tap is not the answer');
  doc.querySelector('#digit-pad [data-action="ok"]').click();
  eq(doc.querySelector('#question-box .q.revealed').textContent, '0',
    'zero: the check commits the previewed 0 — in the question box');
  eq(dom.window.CountingQuest.chantText(), 'Zero — zero.',
    'zero: its chant is the name twice — the canonical zero, spoken whole');
  ok(doc.querySelector('.cq-num'), 'zero: the completion earns the band');
  ok(stationByLabel(doc, '-1', true), 'zero: the band runs into the negatives');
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
    'decode-zero: its completion earns the band, negatives and all');
  ok(doc.querySelector('#count-equation .q.revealed'),
    'decode-zero: the answered numeral wears the gold box');
  dom.window.close();
}

/* ---- the band belongs to the completion moment only ---- */
{
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=fresh', 0);
  const doc = dom.window.document;
  eq(doc.querySelector('.cq-num'), null, 'fresh: no band while the question is open');
  doc.querySelector('#digit-pad [data-digit="1"]').click();
  eq(doc.querySelector('.cq-num'), null,
    'fresh: a preview is not a completion — no band yet');
  doc.querySelector('#digit-pad [data-action="ok"]').click();
  ok(doc.querySelector('.cq-num'), 'fresh: the completion paints the band');
  eq(doc.querySelector('.cq-num').closest('#cq-band') !== null, true,
    'fresh: the stream lives in the question box\u2019s band, beneath the finished number');
  doc.getElementById('new-mystery').click();
  ok(doc.body.classList.contains('pattern-entry'),
    'fresh: the pattern step follows the win, as ever');
  ok(doc.querySelector('.cq-num'),
    'fresh: the band stays with the finished number through its party');
  doc.querySelector('.pattern-play-choice').click();
  doc.getElementById('new-mystery').click();
  eq(doc.body.classList.contains('pattern-entry'), false,
    'fresh: the visit is left');
  eq(doc.querySelector('.cq-num'), null,
    'fresh: the next exercise opens bandless — the moment has passed');
  eq(doc.getElementById('cq-band').classList.contains('on'), false,
    'fresh: the seat closes with the moment — no empty room is left standing');
  dom.window.close();
}

/* ---- theme-safe: the mermaids world bands identically ---- */
{
  const dom = boot('https://mathachoo.com/test/count-quest.html?theme=mermaids#v=1&kind=counting&scenario=ribbon-zero', 0);
  const doc = dom.window.document;
  eq(doc.body.dataset.theme, 'mermaids', 'mermaids: the world is mermaids');
  ok(doc.querySelector('.cq-num'), 'mermaids: the band paints the same');
  eq(stations(doc).length, 7, 'mermaids: the same window, the same stations');
  dom.window.close();
}

console.log('counting-alpha: ' + checks + ' checks passed');
