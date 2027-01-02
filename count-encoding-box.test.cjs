'use strict';
/* Count Solve — the objects' box (2027-01-02, round 1).
 *
 * The counted objects live IN a box: a light frame around
 * the quantity zone, standing on every encoding deal, so
 * the objects have a home the child learns — and at zero
 * the box stands visibly empty, which is what says zero.
 * Before this build the encoding scene was open: objects
 * appeared on the bare question card, and a zero deal was
 * simply an empty card, whose emptiness read as nothing
 * happening rather than as a deliberate nothing.
 *
 * The box is the quantity zone's OWN frame (a rule on
 * .cq-quantity in count-quest.css), never a child element
 * and never a glyph: the standing pin elsewhere — "no
 * glyph stands in for the absence" — still holds, because
 * at zero the zone contains only the empty car group,
 * exactly as before. It is a frame, not a card (the
 * tenframe's quiet line and a whisper of the world's own
 * tint; no white ground, no shadow), and it RESERVES its
 * room: minimum width and height, declared once as the
 * rule's own properties (the iteration's steering
 * knobs), so the scene's layout is the same at zero, at
 * a small count, and at a framed ten — the layout never
 * grows or collapses as objects arrive or don't.
 *
 * One mechanism, both worlds: the rule speaks only in
 * harmony tokens (--mh-line, --mh-tint), which resolve
 * per world; the group builder is the same theme-driven
 * CountingCars either way. Decoding is untouched: its
 * zone stays hidden and its chips stand outside the box.
 * Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

const html = fs.readFileSync(path.join(__dirname, 'count-quest.html'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, 'count-quest.css'), 'utf8');
/* The page stack is the Count suites' ONE boot list
 * (test-helpers/count-span-boot.cjs — copies of it trip
 * the duplication ratchet); this suite adds only its own
 * arrival: the assembled page, a seeded world, a stubbed
 * draw. */
const spanBoot = require('./test-helpers/count-span-boot.cjs');

function boot(url, rngValue) {
  const theme = new URL(url).searchParams.get('theme') || 'cars';
  const dom = new JSDOM(
    require('./scripts/assemble-pages.cjs').themeResolverInline(html, __dirname),
    { url, runScripts: 'dangerously', pretendToBeVisual: true,
      beforeParse(window) {
        window.localStorage.setItem('quest-config:/test/:default',
          JSON.stringify({ version: 2, theme }));
      } });
  if (rngValue !== undefined) dom.window.Math.random = () => rngValue;
  for (const src of spanBoot.scripts) dom.window.eval(src);
  return dom;
}

/* The sheet's rule bodies for one selector, in order. */
function ruleBodies(sheet, selector) {
  const out = [];
  const re = new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') +
    ' \\{([^}]*)\\}', 'g');
  let m;
  while ((m = re.exec(sheet)) !== null) out.push(m[1]);
  return out;
}
function decl(body, prop) {
  const m = new RegExp('(?:^|;)\\s*' + prop + ':\\s*([^;]+)').exec(body);
  return m ? m[1].trim() : null;
}
function px(value) {
  const m = /^(-?[\d.]+)px/.exec(value || '');
  return m ? Number(m[1]) : null;
}

/* ---- the box rule: a reserved, quiet frame, declared once ---- */
const boxBodies = ruleBodies(css, '.cq-quantity')
  .filter((b) => b.includes('--cq-box-min-h'));
{
  eq(boxBodies.length, 1, 'box: exactly one rule declares the objects box');
  const body = boxBodies[0];
  const minH = decl(body, '--cq-box-min-h');
  const minW = decl(body, '--cq-box-min-w');
  ok(px(minH) > 0, 'box: the minimum height is a non-zero length');
  ok(/min\(\s*300px,\s*100%\)/.test(minW || ''),
    'box: the minimum width floors at 300px, capped by the card it stands in');
  eq(decl(body, 'min-height'), 'var(--cq-box-min-h)',
    'box: the reserved height is the declared knob, not a restated number');
  eq(decl(body, 'min-width'), 'var(--cq-box-min-w)',
    'box: the reserved width is the declared knob, not a restated number');
  eq((css.match(/--cq-box-min-h:/g) || []).length, 1,
    'box: the height knob is declared in exactly one place — the steering point');
  eq((css.match(/--cq-box-min-w:/g) || []).length, 1,
    'box: the width knob is declared in exactly one place — the steering point');
  ok(/2px solid var\(--mh-line\)/.test(decl(body, 'border') || ''),
    'box: the frame is the tenframe\u2019s own quiet line — the harmony line token');
  ok((decl(body, 'background') || '').includes('var(--mh-tint)'),
    'box: the wash is the world\u2019s own tint token, resolving per world');
  ok(!/#[0-9a-fA-F]{3,8}\b/.test(body),
    'box: no world literal in the rule — one mechanism serves both worlds');
  ok(!/box-shadow/.test(body) && !/background:\s*#fff/.test(body),
    'box: a frame, not a card — no shadow, no white ground competing with the question');
  ok(px(decl(body, 'border-radius')) >= 12,
    'box: the corners speak the app\u2019s container language');

  /* The reservation seats a full tenframe: recompute the
   * frame's outer height from this sheet's own measures
   * (two car rows, the row gap, the frame's padding and
   * border) and require the box's reserved CONTENT height
   * (min-height less its own padding and border) to hold
   * it — an empty box and a ten-full box stand the same. */
  const carH = px(/\.cq-car-svg \{ width: 52px; height: ([\d.]+)px/
    .exec(css)[1] + 'px');
  const frame = ruleBodies(css, '.cq-tenframe')[0];
  const framePad = px(decl(frame, 'padding'));
  const frameGap = px(decl(frame, 'gap'));
  const frameBorder = px(/(\d+)px solid/.exec(decl(frame, 'border'))[1] + 'px');
  const frameOuter = carH * 2 + frameGap + framePad * 2 + frameBorder * 2;
  const padParts = (decl(body, 'padding') || '').split(/\s+/).map(px);
  const padY = padParts[0] * 2;
  const boxBorder = px(/(\d+)px solid/.exec(decl(body, 'border'))[1] + 'px');
  const contentMin = px(minH) - padY - boxBorder * 2;
  ok(contentMin >= frameOuter,
    'box: the reserved height seats a full tenframe with air (' +
    contentMin + 'px reserved content vs the frame\u2019s ' + frameOuter + 'px)');

  /* State-independence: no other rule resizes the zone —
   * not the answered state, not the question card's
   * context — so the reservation cannot vary by state. */
  const others = ruleBodies(css, '.cq-quantity')
    .concat(ruleBodies(css, '.cq-question .cq-quantity'))
    .filter((b) => !b.includes('--cq-box-min-h'));
  ok(others.every((b) => !/min-height|min-width|padding/.test(b)),
    'box: no other rule sizes the zone — the reservation is state-independent');
}

/* ---- zero: the box stands, visibly empty ---- */
function seatOf(doc) {
  const zone = doc.getElementById('quantity-zone');
  return {
    zone,
    parent: zone.parentElement && zone.parentElement.id,
    before: zone.previousElementSibling && zone.previousElementSibling.id,
  };
}
{
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=zero', 0);
  const doc = dom.window.document;
  const { zone, parent, before } = seatOf(doc);
  eq(zone.hidden, false, 'zero: the box stands on the encoding scene');
  eq(parent, 'question-box', 'zero: the box stands in the question box, under the question');
  eq(before, 'question-reveal', 'zero: the box keeps its seat in the question box');
  ok(zone.querySelector('.cq-cars'), 'zero: the objects\u2019 group is seated in the box');
  eq(zone.querySelectorAll('.cq-car').length, 0,
    'zero: the box holds no objects — it stands visibly empty');
  eq(zone.textContent.trim(), '',
    'zero: nothing stands in for the absence — the empty box itself says zero');
  /* The box survives the answer: committing zero leaves
   * the scene standing in its frame. */
  doc.querySelector('#digit-pad [data-digit="0"]').click();
  doc.querySelector('#digit-pad [data-action="ok"]').click();
  eq(zone.hidden, false, 'zero: the box still stands after the commit');
  ok(zone.querySelector('.cq-cars'), 'zero: the group stays seated in the box after the commit');
  dom.window.close();
}

/* ---- an ordinary count: the objects sit in the same box ---- */
{
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=tens', 0);
  const doc = dom.window.document;
  const { zone, parent, before } = seatOf(doc);
  eq(zone.hidden, false, 'tens: the box stands on the encoding scene');
  eq(parent, 'question-box', 'tens: the box stands in the same seat as at zero');
  eq(before, 'question-reveal', 'tens: the box\u2019s seat matches the zero deal\u2019s seat');
  eq(zone.querySelectorAll('.cq-car').length, 34,
    'tens: the counted objects render inside the box');
  eq(doc.querySelectorAll('.cq-car').length, 34,
    'tens: no counted object renders outside the box');
  eq(zone.querySelectorAll('.cq-tenframe').length, 3,
    'tens: the tenframes stand inside the box, in their own frames as before');
  dom.window.close();
}

/* ---- the other world: same box, same mechanism ---- */
{
  const dom = boot('https://mathachoo.com/test/count-quest.html?theme=mermaids#v=1&kind=counting&scenario=zero', 0);
  const doc = dom.window.document;
  const { zone } = seatOf(doc);
  eq(zone.hidden, false, 'mermaids: the box stands on the encoding scene');
  ok(zone.querySelector('.cq-cars'), 'mermaids: the objects\u2019 group is seated in the box');
  eq(zone.querySelectorAll('.cq-car').length, 0,
    'mermaids: the box stands visibly empty at zero');
  dom.window.close();
}

/* ---- decoding: unchanged, outside the box ---- */
{
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=decode', 0);
  const doc = dom.window.document;
  eq(doc.getElementById('quantity-zone').hidden, true,
    'decode: the encoding box stays hidden — decoding has no box');
  eq(doc.getElementById('decode-zone').hidden, false,
    'decode: the choices stand as before');
  eq(doc.getElementById('quantity-zone').querySelectorAll('.cq-cars').length, 0,
    'decode: no choice group is seated in the encoding box');
  ok(doc.querySelectorAll('#decode-zone .cq-cars').length > 0,
    'decode: the choice groups stand in the decode zone, as before');
  dom.window.close();
}

console.log('count-encoding-box: ' + checks + ' checks passed');
