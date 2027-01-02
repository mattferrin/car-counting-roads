'use strict';
/* Choice rows at phone width (Matt's device verdict,
 * 2026-12-31, build 1d9afe7): Count Solve's "Find this
 * many: 34" decoding screen rendered WIDER than his
 * phone — the three answer cards sat at their 150px
 * max-width in a centred row, the left card clipped off
 * the left edge, because a card's min-content was its
 * tenframe at a fixed 137px (five 25px cars that could
 * not shrink), so three cards plus gaps came to 470px
 * on a 390px phone whose content column is 366px. The
 * same screenshot carried his second verdict: the cards
 * were so large and pale-rimmed he did not realise they
 * were buttons.
 *
 * The fix, pinned here as arithmetic over the declared
 * measures (the count-calculator-box containment
 * precedent — the numbers are read out of the sheets,
 * so a future fixed width fails THIS, not a lucky
 * viewport):
 *
 *  - a tenframe is one unit: it stands at its natural
 *    width and scales down with the width it is given
 *    (width: min(natural, 100%); its cars width:100% in
 *    1fr columns), so the 2-rows-of-5 grouping never
 *    breaks and a frame is never wider than its card;
 *  - the whole flex chain down to the frame can shrink
 *    (min-width: 0 on the column, the chip and the car
 *    group), so the row's width is the column's width,
 *    never the content's min-content;
 *  - the mini ones row is the frame's own grid without
 *    the frame, so loose ones match the framed tens;
 *  - the Count chip wears the live choice key's 3px ink
 *    boundary (cq-key-live's), one raised boundary per
 *    card — the card IS the button, no select button
 *    beneath it (the pressable registry pins the same
 *    face against the cascade);
 *  - Word Solve's decoding chips carried the same
 *    fixed-width row (112px chips: measured off-screen
 *    at 360px and 320px the same day) and take the same
 *    share-of-the-row treatment, their picture scaling
 *    as one unit inside them.
 *
 * Shapes' choice rows were measured the same day and
 * needed nothing: find-shape's cards are already a
 * viewport share (width: min(28vw, 128px)) and
 * find-name's chips wrap.
 * Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const rule = (css, sel) => {
  /* Anchored at a line start, so a compound rule that
   * merely ends in the same class (.cq-chip-col .cq-chip)
   * is never mistaken for the standalone rule. */
  const m = new RegExp('^' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' \\{([^}]*)\\}', 'm').exec(css);
  assert.ok(m, 'rule present: ' + sel);
  return m[1];
};
const px = (decl, re, m) => {
  const hit = re.exec(decl);
  assert.ok(hit, m);
  return Number(hit[1]);
};

/* The page column the rows live in (counting-base.css). */
const base = read('counting-base.css');
const pageRule = rule(base, '.page');
const pagePad = px(pageRule, /padding: \d+px (\d+)px/, 'page: horizontal padding declared');
const pageMax = px(pageRule, /max-width: (\d+)px/, 'page: max-width declared');
const columnAt = (viewport) => Math.min(pageMax, viewport) - 2 * pagePad;

/* ---- Count decoding: the row fits by construction ---- */
const cq = read('count-quest.css');
const chipsRule = rule(cq, '.cq-chips');
const chipsGap = px(chipsRule, /gap: (\d+)px/, 'count chips: gap declared');
const colRule = rule(cq, '.cq-chip-col');
ok(/min-width: 0/.test(colRule), 'count chips: the column can shrink below its content (min-width: 0)');
const colMax = px(colRule, /max-width: (\d+)px/, 'count chips: column cap declared');
const chipRule = rule(cq, '.cq-chip');
ok(/min-width: 0/.test(chipRule), 'count chips: the chip can shrink below its content (min-width: 0)');
const chipPadX = px(chipRule, /padding: \d+px (\d+)px/, 'count chips: horizontal padding declared');
const chipBorder = px(chipRule, /border: (\d+)px solid var\(--mh-ink\)/,
  'count chips: the chip wears the live choice key\u2019s 3px ink boundary — the card reads as the button it is');
eq(chipBorder, 3, 'count chips: the boundary is the choice key\u2019s 3px, not the pale 2px panel rim');
const groupRule = rule(cq, '.cq-chip .cq-cars');
ok(/width: 100%/.test(groupRule) && /min-width: 0/.test(groupRule),
  'count chips: the car group takes the chip\u2019s width, so the frame cap resolves against the card');

/* The tenframe as one scaling unit, both measures. */
const frameRule = rule(cq, '.cq-tenframe');
const frameNatural = px(frameRule, /width: min\((\d+)px, 100%\)/,
  'tenframe: its width is its natural measure, capped at the width it is given');
const frameCar = rule(cq, '.cq-tenframe .cq-car-svg');
ok(/width: 100%/.test(frameCar) && /aspect-ratio:/.test(frameCar),
  'tenframe: its cars scale with the frame (width: 100%, fixed aspect) — the grouping scales as one unit');
const miniFrameRule = rule(cq, '.cq-cars-mini .cq-tenframe');
const miniNatural = px(miniFrameRule, /width: min\((\d+)px, 100%\)/,
  'mini tenframe: its width is its natural measure, capped at the width it is given');
const miniFramePad = px(miniFrameRule, /padding: (\d+)px/, 'mini tenframe: padding declared');
const miniFrameGap = px(miniFrameRule, /gap: (\d+)px/, 'mini tenframe: gap declared');
const miniFrameBorder = px(miniFrameRule, /border-width: (\d+)px/, 'mini tenframe: border declared');
const onesRule = rule(cq, '.cq-cars-mini .cq-onesrow');
ok(/grid-template-columns: repeat\(5, 1fr\)/.test(onesRule),
  'mini ones: the loose ones stand in the frame\u2019s own five columns, at the frame\u2019s measure');

/* The arithmetic, over the phone design range: three
 * columns at their flex share (never above their cap),
 * the frame the smaller of its natural width and the
 * chip's content box, and the framed car — the unit a
 * child must tell apart — still legible at the floor. */
for (const viewport of [320, 360, 390, 430, 768]) {
  const column = columnAt(viewport);
  const share = Math.min(colMax, (column - 2 * chipsGap) / 3);
  ok(3 * share + 2 * chipsGap <= column + 1e-9,
    'count decode-tens at ' + viewport + 'px: the three cards and their gaps fit the column');
  const chipContent = share - 2 * chipPadX - 2 * chipBorder;
  const frame = Math.min(miniNatural, chipContent);
  ok(frame <= chipContent + 1e-9,
    'count decode-tens at ' + viewport + 'px: the tenframe is never wider than its card');
  const car = (frame - 2 * miniFramePad - 2 * miniFrameBorder - 4 * miniFrameGap) / 5;
  ok(car >= 12, 'count decode-tens at ' + viewport + 'px: a framed car stays legible (' + car.toFixed(1) + 'px wide)');
}
/* And the natural measures are the historical ones, so
 * nothing grew or shrank where there was room all along. */
eq(frameNatural, 288, 'tenframe: the full-size natural width is unchanged (five 52px cars, gaps, padding, border)');
eq(miniNatural, 137, 'tenframe: the mini natural width is unchanged (five 25px cars, gaps, padding, border)');

/* ---- Word decoding: the same share of the row ---- */
const wq = read('word-quest.css');
const wqChipsRule = rule(wq, '.wq-chips');
const wqGap = px(wqChipsRule, /gap: (\d+)px/, 'word chips: gap declared');
const wqCellRule = rule(wq, '.wq-chip-cell');
ok(/flex: 1 1 0/.test(wqCellRule) && /min-width: 0/.test(wqCellRule),
  'word chips: each chip\u2019s cell is a shrinkable share of the row, not a fixed width');
const wqChipRule = rule(wq, '.wq-chip');
ok(/width: 100%/.test(wqChipRule) && /min-width: 0/.test(wqChipRule),
  'word chips: the chip fills its cell\u2019s share at every width');
const wqChipMax = px(wqChipRule, /max-width: (\d+)px/, 'word chips: the historical cap is kept');
eq(wqChipMax, 112, 'word chips: the cap is the historical 112px — full size where the room allows');
const wqSvgRule = rule(wq, '.wq-chip-svg');
ok(/width: 100%/.test(wqSvgRule) && /max-width: 92px/.test(wqSvgRule) && /aspect-ratio:/.test(wqSvgRule),
  'word chips: the picture scales with the chip as one unit, capped at its natural 92px');
for (const viewport of [320, 360, 390]) {
  const column = columnAt(viewport);
  const share = Math.min(wqChipMax, (column - 2 * wqGap) / 3);
  ok(3 * share + 2 * wqGap <= column + 1e-9,
    'word decode at ' + viewport + 'px: the three chips and their gaps fit the column');
}

/* ---- The count-off's emphasis: the counted OBJECT
 * grows (Matt's device verdict, 2027-01-01, on the build
 * #424 shipped): tapping a decoding card counted its
 * group aloud with each object lighting — but the lit
 * objects in the cards' mini frames did not grow: a
 * standing rule zeroed the lit transform at the mini
 * measure, so the only emphasis left was the CONTAINER's
 * (the previewed card's own scale), and the count read
 * as the boxes wiggling while the mermaids stayed the
 * same size. The settled design (the count-aloud build,
 * PR #363) is the opposite: the emphasis belongs on the
 * object being counted, never on its container. Pinned
 * here as the declared transform in both measures: the
 * lit rule must scale the object UP, at the full measure
 * and at the cards' mini measure alike — 'none' or a
 * missing rule fails this suite, not a lucky viewport. */
const litScale = (sel) => {
  const body = rule(cq, sel);
  const hit = /transform: scale\(([\d.]+)\)/.exec(body);
  assert.ok(hit, sel + ': the lit object carries a growing scale, not ' +
    JSON.stringify(body.trim().slice(0, 60)));
  return Number(hit[1]);
};
ok(litScale('.cq-car-lit') > 1,
  'count-off emphasis: a lit object grows at the full measure');
ok(litScale('.cq-cars-mini .cq-car-lit') > 1,
  'count-off emphasis: a lit object grows at the cards\u2019 mini measure too — the emphasis is on the object being counted, never its container');

/* ---- The entry preview stands full-strength (Matt's
 * device verdict, 2027-01-01, on the encoding-by-tens
 * exercise): digits she has entered read DIMMED — the
 * preview slot wore muted ink at .55 opacity, the app's
 * dimmed = unavailable language (the grey word letters
 * ruling), for the very digits she is about to submit.
 * His ruling: the entered digits stand full-strength and
 * live; the not-yet-submitted signal is carried by the
 * dashed box around them and by the check key's state
 * (plain until a preview arms it, green ring when
 * armed) — never by fading the entry. Pinned as the
 * declared rule: no reduced opacity, no muted colour. */
const previewRule = rule(cq, '.equation .q.cq-preview');
ok(!/opacity:\s*0?\.\d+/.test(previewRule),
  'entry preview: the entered digits carry no reduced opacity — they stand full-strength');
ok(!/var\(--mh-muted\)/.test(previewRule),
  'entry preview: the entered digits are not muted — dimmed reads as unavailable');

/* ---- Word keyboard: the blown-up keys fund their rows
 * (Matt's device, via the VCR chat, 2027-01-01): on the
 * encoding screens the three live choice keys render
 * hugely enlarged in their true QWERTY places — that IS
 * the design (the choices blow up in place; every other
 * letter stays small for exploration) — but at phone
 * width the rows could not pay for them: the top and
 * bottom rows' blown-up keys were rigid (flex: none at
 * 86px), the home row's funding floor was 66px, and the
 * home row's worst case (Caps 52 + the Enter seat + three
 * blown-up keys, the fish digraph's s/d/f) measured 388px
 * of minimum content in a 336px column at 360px wide —
 * the minor keys crushed to 0px wide (a, g, h, j, k, l
 * invisible) and the row pushed past the column, at
 * 360/320 past the viewport itself. The fix is one
 * funding rule on the blown-up keys themselves, every
 * row alike: flex from the 86px basis down to a floor,
 * with the Enter's own flex as the home row's other
 * funder. Pinned here as arithmetic over the declared
 * measures, like everything in this suite. */
const liveRule = rule(wq, '.wq-key-live');
const wordRule = rule(wq, '.wq-key-small.wq-key-word');
const blownFlex = (decl, m) => {
  const hit = /flex: 0 1 (\d+)px/.exec(decl);
  assert.ok(hit, m);
  return Number(hit[1]);
};
eq(blownFlex(liveRule, 'live keys: shrinkable from their basis'), 86,
  'live keys: the basis is the historical 86px — full size wherever the row has room');
eq(blownFlex(wordRule, 'word keys: shrinkable from their basis'), 86,
  'word keys: the basis is the historical 86px');
const blownFloor = px(liveRule, /min-width: (\d+)px/, 'live keys: a floor is declared');
eq(px(wordRule, /min-width: (\d+)px/, 'word keys: a floor is declared'), blownFloor,
  'blown-up keys: one floor for both kinds — one funding rule, every row');
const submitRule = rule(wq, '.wq-submit');
eq(blownFlex(submitRule, 'submit: shrinkable from its basis'), 118,
  'submit: the basis is its historical 118px seat');
const submitFloor = px(submitRule, /min-width: (\d+)px/, 'submit: a floor is declared');
const modRule = rule(wq, '.wq-mod');
const modW = px(modRule, /width: (\d+)px/, 'mod keys: width declared');
const krowGap = px(rule(wq, '.wq-krow'), /gap: (\d+)px/, 'keyboard rows: gap declared');
const homeGap = px(rule(wq, '.wq-krow[data-row="asdfghjkl"]'), /gap: (\d+)px/, 'home row: its tightened gap is declared');
for (const viewport of [320, 360, 390, 430]) {
  const column = columnAt(viewport);
  ok(3 * blownFloor + 9 * krowGap <= column,
    'word keyboard at ' + viewport + 'px: the top row\u2019s worst case (three blown-up keys at their floor, nine gaps) fits the column');
  ok(modW + submitFloor + 3 * blownFloor + 10 * homeGap <= column,
    'word keyboard at ' + viewport + 'px: the home row\u2019s worst case (Caps + the Enter at its floor + three blown-up keys at theirs) fits the column');
  ok(modW + 3 * blownFloor + 7 * krowGap <= column,
    'word keyboard at ' + viewport + 'px: the bottom row\u2019s worst case (Shift + three blown-up keys at their floor) fits the column');
}

console.log('choice-width.test.cjs: ' + checks + ' checks passed');
