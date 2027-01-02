'use strict';
/* Word Solve — the ANSWER BAND (split from
 * word-quest-chant.test.cjs at the size cap, 2027-01-02):
 * the post-answer alphabet band the shared renderer
 * (answer-band.js, through Word's door reading-alpha.js)
 * paints beneath a completed word, and the digraph
 * reveal's split box (the FISH ruling). The chant itself
 * stays with word-quest-chant.test.cjs. Run with
 * NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

const html = fs.readFileSync(path.join(__dirname, 'word-quest.html'), 'utf8');
const scripts = ['profiles.js', 'word-quest-settings.js', 'reading-words.js', 'reading-rotation.js', 'reading-session.js',
  'reading-glyph-centre.js', 'solve-submit-ledger.js', 'arrow-render.js', 'reading-trace-geometry.js', 'reading-trace.js', 'reading-decode.js', 'reading-naked.js', 'answer-band.js', 'reading-alpha.js',
  'reading-keyboard.js', 'solve-framing.js', 'reading-chant.js', 'word-arrival.js', 'reading-word-clips.js', 'reading-letter-clips.js', 'reading-voice-warm.js', 'narration-hold.js', 'reading-letter-channel.js', 'reading-plans.js', 'reading-voices.js',
  'theme-bundle-cars.js', 'theme-bundle-mermaids.js', 'theme-bundle-shared.js', 'theme-runtime.js', 'theme-vocab.js', 'celebration-fallback.js', 'quest-celebration.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'reading-submit.js', 'solve-stage.js', 'word-stage.js', 'word-equation.js', 'word-quest.js']
  .map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8'));

function start(dom) { return dom.window.document; }

/* Boot with a speech backend whose utterances end as soon
 * as they are spoken: the chant chain runs to completion
 * inside the boot, and every utterance is in `heard`, in
 * order. (The chant suite's boot, carried with the split.) */
function bootVoices(url, voices, settings) {
  const dom = new JSDOM(html, { url, runScripts: 'dangerously',
    pretendToBeVisual: true });
  const w = dom.window;
  const heard = [];
  w.SpeechSynthesisUtterance = function (text) { this.text = text; };
  w.speechSynthesis = {
    speak(u) { heard.push(u); if (u.onstart) u.onstart(); if (u.onend) u.onend(); },
    cancel() {},
    getVoices() { return voices; }
  };
  w.eval(scripts[0]);
  w.eval(scripts[1]);
  if (settings) w.WordQuestSettings.write(settings);
  for (const src of scripts.slice(2)) w.eval(src);
  return { dom, heard };
}
/* ---- the alphabet band (Matt, 2026-12-28; the band
 * build, 2027-01-02): post-answer ----
 * Never there while the question is open; when the word
 * is completed the shared answer band opens beneath the
 * card's content, its line running the band's full width
 * with the alphabet scattered around it — a symmetric
 * window of three neighbours either side of the answered
 * letter, the letter's own station beneath its box
 * wearing the burst (answer-band.js; reading-alpha.js is
 * Word's door). The alpha link completes its CAT on
 * arrival; geometry measures zero here, so the band
 * centres the answer's station and the pins pin structure
 * at the band's nominal width. */
function pickLive(doc, letter) {
  [...doc.querySelectorAll('.wq-key-live')]
    .find((b) => b.dataset.letter === letter).click();
  doc.getElementById('wq-submit').click();
}
{
  const { dom } = bootVoices(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=alpha',
    [{ name: 'Samantha', lang: 'en-US' }, { name: 'Daniel', lang: 'en-GB' }]);
  const doc = start(dom);
  const w = dom.window;
  eq(w.ReadingSession.parseScenario('#v=1&kind=reading&scenario=alpha', '/test/word-quest.html').scenario, 'alpha', 'alpha: the link parses');
  ok(w.ReadingSession.SCENARIOS.includes('alpha'), 'alpha: scenario registered');
  eq(doc.getElementById('trio-zone').hidden, false, 'alpha: lands on the encounter');
  eq(doc.querySelector('.q.revealed').textContent, 'c', 'alpha: lands completed, c revealed');
  eq(doc.getElementById('celebrate-banner').hidden, false, 'alpha: completed on arrival');
  const line = doc.querySelector('.wq-alpha');
  ok(line, 'alpha: the alphabet band stands beneath the completed word');
  eq(line.closest('#wq-band') !== null, true,
    'alpha: the stream lives in the card\u2019s band seat, beneath its content');
  eq(doc.getElementById('wq-band').classList.contains('on'), true,
    'alpha: the seat opens — the frame makes the room');
  eq(line.style.getPropertyValue('--wq-alpha-u'), '0.8', 'alpha: the band\u2019s letter scale');
  eq(doc.querySelector('#wq-band .wq-pic-scatter'), null,
    'alpha: an encoding completion carries no picture scatter — its foot is the letter window’s (the picture there is the question, not the revealed answer)');
  const spans = [...line.querySelectorAll('.wq-alpha-cell')];
  ok(spans.length === 6 && spans.map((s) => s.textContent).join('') === 'abcdef',
    'alpha: the symmetric window — three neighbours either side of c, c\u2019s own station among them');
  eq(spans[2].className, 'wq-alpha-cell wq-alpha-g2 wq-alpha-near ab-answer',
    'alpha: c\u2019s station wears the near dress and the burst');
  eq(spans[1].className, 'wq-alpha-cell wq-alpha-g1', 'alpha: b stands plain beside it');
  eq(spans[3].className, 'wq-alpha-cell wq-alpha-g3', 'alpha: d stands plain beside it');
  ok(spans[0].className === 'wq-alpha-cell wq-alpha-g0' &&
    spans[5].className === 'wq-alpha-cell wq-alpha-g5 wq-alpha-far',
    'alpha: the window\u2019s far end recedes (a stands at distance 2, full strength), the pale fills varying by letter');
  const lefts = spans.map((s) => parseFloat(s.style.left));
  ok(lefts.every((v, i) => i === 0 || v > lefts[i - 1]), 'alpha: boxes scatter in order');
  ok(lefts.every((v, i) => i === 0 || v - lefts[i - 1] === 36),
    'alpha: the pitch is even either side of the answer — the window is symmetric');
  const tops = spans.map((s) => parseFloat(s.style.top));
  ok(tops.every((t) => t > 16 && t < 56) && new Set(tops.map((t) => t.toFixed(1))).size > 1,
    'alpha: the scatter rides around the line, inside the band');
  const tilt = (s) => parseFloat(s.style.transform.match(/rotate\((-?[\d.]+)deg\)/)[1]);
  ok(spans.every((s) => Math.abs(tilt(s)) <= 32),
    'alpha: boxes turn gently, never past the band\u2019s bound');
  const dAttr = (line.querySelector('.wq-alpha-path path') || { getAttribute: () => '' }).getAttribute('d');
  ok(dAttr.split(' L').length === 33, 'alpha: the soft path runs the band\u2019s full width');
  dom.window.close();
}
{
  // The band is the game's, not the link's: an ordinary encounter earns it too, and Next leaves it behind.
  const { dom } = bootVoices(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh',
    [{ name: 'Samantha', lang: 'en-US' }, { name: 'Daniel', lang: 'en-GB' }]);
  const doc = start(dom);
  eq(doc.querySelector('.wq-alpha'), null, 'alpha: no band while the question is open');
  pickLive(doc, 'c');
  ok(doc.querySelector('.wq-alpha'), 'alpha: the ordinary completion earns the band');
  doc.getElementById('new-mystery').click();
  eq(doc.getElementById('celebrate-banner').hidden, true, 'alpha: Next moves on');
  eq(doc.querySelector('.wq-alpha'), null, 'alpha: the next question opens without the band');
  eq(doc.getElementById('wq-band').classList.contains('on'), false,
    'alpha: the seat closes with the moment');
  dom.window.close();
}

/* ---- the digraph reveal (Matt, 2027-01-02 — the FISH
 * ruling): a two-letter unit's letters are boxed
 * SEPARATELY — one of them, chosen at random for the
 * encounter, wears the revealed box; the other stands
 * plain beside it; and the alphabet band keys to the
 * letter that was actually boxed. The digraph scenario
 * deals FISH at stage 2, whose missing unit is 'sh'. */
function pickDigraph(doc) {
  const key = (l) => [...doc.querySelectorAll('.wq-key-live')]
    .find((b) => b.dataset.letter === l);
  key('s').click();
  doc.getElementById('wq-submit').click();
  key('h').click();
  doc.getElementById('wq-submit').click();
}
for (const [rng, boxedLetter, plainLetter, windowLetters] of [
  [0, 's', 'h', 'pqrstuv'], [0.99, 'h', 's', 'efghijk']]) {
  const { dom } = bootVoices(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=digraph',
    [{ name: 'Samantha', lang: 'en-US' }, { name: 'Daniel', lang: 'en-GB' }]);
  dom.window.Math.random = () => rng;
  const doc = start(dom);
  pickDigraph(doc);
  const revealed = doc.querySelector('#word-equation .q.revealed');
  ok(revealed, 'digraph: the completed sh reveals a box');
  eq(revealed.textContent, boxedLetter,
    'digraph: the draw (' + rng + ') boxes the ' + boxedLetter + ' alone');
  const spans = [...doc.querySelectorAll('#word-equation > span')];
  eq(spans.map((s) => s.textContent).join(''), 'fish',
    'digraph: the word still reads whole — f, i, and the split pair');
  ok(spans.some((s) => s.textContent === plainLetter && !s.classList.contains('q')),
    'digraph: the ' + plainLetter + ' stands plain beside the box, unboxed');
  const cells = [...doc.querySelectorAll('#wq-band .wq-alpha-cell')];
  eq(cells.map((s) => s.textContent).join(''), windowLetters,
    'digraph: the band windows the BOXED letter (' + boxedLetter + '), not the unit\u2019s first letter by rote');
  eq(cells.find((s) => s.classList.contains('ab-answer')).textContent, boxedLetter,
    'digraph: the burst stands on the boxed letter\u2019s station');
  dom.window.close();
}


/* ---- the visible-population rule (Matt, 2027-01-01,
 * the alphabet-line note; the band build is its home):
 * the band is populated only by stations actually
 * visible in the frame — a station whose centre would
 * fall off the band is not drawn, so an answer boxed
 * near the card's edge peters its window on that side
 * instead of running letters off-screen. Driven on the
 * band module directly, with a narrow seat and the
 * anchor near its left edge. */
{
  const { dom } = bootVoices(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=alpha',
    [{ name: 'Samantha', lang: 'en-US' }, { name: 'Daniel', lang: 'en-GB' }]);
  const doc = start(dom);
  const w = dom.window;
  const seat = doc.createElement('div');
  Object.defineProperty(seat, 'clientWidth', { value: 200 });
  Object.defineProperty(seat, 'clientHeight', { value: 72 });
  seat.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 72, right: 200, bottom: 72 });
  const anchor = doc.createElement('span');
  anchor.getBoundingClientRect = () => ({ left: 24, top: 0, width: 12, height: 20, right: 36, bottom: 20 });
  doc.body.appendChild(seat);
  w.AnswerBand.render({
    seat: seat, anchor: anchor,
    stations: w.AnswerBand.letterStations('c'),
    wrapCls: 'wq-alpha', pathCls: 'wq-alpha-path',
    u: w.AnswerBand.ALPHA_U });
  const cells = [...seat.querySelectorAll('.wq-alpha-cell')];
  eq(cells.map((s) => s.textContent).join(''), 'cdef',
    'alpha petering: with the anchor near the edge, only the stations inside the frame are drawn — a and b peter off, never painted off-screen');
  ok(cells.every((s) => { const x = parseFloat(s.style.left); return x >= 4 && x <= 196; }),
    'alpha petering: every drawn station’s centre lies inside the band');
  eq(cells.find((s) => s.classList.contains('ab-answer')).textContent, 'c',
    'alpha petering: the answer’s own station always stands');
  dom.window.close();
}

/* ---- the picture scatter's dress (Matt, 2027-01-02 —
 * the DOG ruling): the scatter wears the band's
 * standard neutral, in the band's own sheet — a warm
 * stone monochrome (greyscale warmed back), never the
 * picture's own colours softened, and no Word-side
 * dress rule remains to drift from it. */
{
  const bandCss = fs.readFileSync(path.join(__dirname, 'answer-band.css'), 'utf8');
  const wordCss = fs.readFileSync(path.join(__dirname, 'word-quest.css'), 'utf8');
  ok(bandCss.includes('.ab-pic-scatter .ab-shape') && bandCss.includes('grayscale(1)'),
    'dress: the band’s sheet carries the picture scatter’s standard neutral (a stone monochrome)');
  ok(!wordCss.includes('pic-scatter'),
    'dress: no picture-scatter dress remains on the Word sheet — the neutral lives in the band’s one home');
}

console.log('word-quest-band: ' + checks + ' checks passed');
