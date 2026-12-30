'use strict';
/* Answer-keypad modal contract (Matt, Dec 19, reproduced on iOS at
 * 2d5ea3e with Christmas effects active): the keypad must live in a
 * viewport-level modal layer independent of .page — holiday-effects
 * gives .page a stacking context (position relative, z-index 2),
 * which trapped the old bottom sheet below the navigation (z 40),
 * branding footer (fixed, z 35) and garland (z 66). Both quest
 * stylesheets also bottom-aligned it, crowding the viewport foot.
 *
 * The fix: a native <dialog> opened with showModal() (browser top
 * layer, ::backdrop dims and inerts everything behind), centred in
 * the safe viewport, layout shared from keypad-modal.css by both
 * operations instead of duplicated per-quest rules. [hidden] stays
 * the visibility switch so the no-showModal fallback and the game
 * logic/tests keep one contract. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = f => fs.readFileSync(__dirname + '/' + f, 'utf8');
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

const modalCss = read('keypad-modal.css');
const pages = [
  { html: 'addition-quest.html', css: 'addition-quest.css', js: 'addition-quest.js' },
  { html: 'cancellation-quest.html', css: 'cancellation-quest.css', js: 'cancellation-quest.js' },
];

for (const { html, css, js } of pages) {
  const page = read(html);
  /* Native dialog, labelled, starts hidden. */
  ok(page.includes('<dialog class="keypad-sheet" id="keypad-sheet" aria-label="Enter your answer" hidden>'),
     `${html}: keypad is a native labelled dialog, initially hidden`);
  ok(!page.includes('<div class="keypad-sheet"'),
     `${html}: no plain-div keypad sheet remains`);
  ok(page.includes('<div class="keypad-card" tabindex="-1">'),
     `${html}: card is the programmatic focus target`);
  /* Independent of .page: the dialog sits after .page closes, so
   * even the no-showModal fallback is outside its stacking context. */
  const pageClose = page.indexOf('</main>\n\n</div>');
  const dialogAt = page.indexOf('<dialog class="keypad-sheet"');
  ok(pageClose !== -1 && dialogAt > pageClose,
     `${html}: dialog is outside .page`);
  /* Shared layout, linked after the per-quest sheet (so it wins
   * over nothing it shouldn't) and before the harmony cascade. */
  const questLink = page.indexOf(`href="${css}`);
  const modalLink = page.indexOf('href="keypad-modal.css"');
  const harmonyLink = page.indexOf('href="mathachoo-harmony.css"');
  ok(questLink !== -1 && modalLink > questLink && harmonyLink > modalLink,
     `${html}: keypad-modal.css linked between quest and harmony sheets`);
  ok(page.split('href="keypad-modal.css"').length === 2,
     `${html}: keypad-modal.css linked once`);
  /* Every control survives the move. */
  for (const digit of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'back', '0', 'ok'])
    ok(page.includes(`data-digit="${digit}"`), `${html}: key ${digit} present`);
  /* One keypad language (Matt, 2026-12-29): the arithmetic
   * keypad speaks the same layout as Count Solve's pad —
   * calculator order, DOM order = layout order, the wide
   * zero leading the bottom row, then backspace, then the
   * check. Phone order is retired. */
  const gridAt = page.indexOf('id="keypad-grid"');
  const order = [...page.slice(gridAt)
    .matchAll(/data-digit="([a-z0-9]+)"/g)].map((m) => m[1]);
  assert.deepEqual(order,
    ['7', '8', '9', '4', '5', '6', '1', '2', '3', '0', 'back', 'ok'],
    `${html}: keypad DOM order is calculator order, zero/back/check last`);
  checks++;
  ok(page.includes('class="keypad-key keypad-zero" data-digit="0"'),
     `${html}: the zero carries its wide seat class`);
  ok(page.includes('class="keypad-key keypad-back" data-digit="back"'),
     `${html}: backspace carries its seat class`);
  ok(page.indexOf('href="number-pad.css"') !== -1 &&
     page.indexOf('href="number-pad.css"') < modalLink,
     `${html}: number-pad.css (the shared keypad geometry) linked before the modal sheet`);
  ok(page.includes('id="keypad-close"') && page.includes('aria-label="Back to the objects"'),
     `${html}: return-to-objects control present`);
  /* Back pattern (Matt, 2026-12-25): like every other modal,
   * the keypad's Back sits at the top-left of its card — the
   * card's first child, before the equation — not centred
   * below the keys. */
  ok(page.indexOf('id="keypad-close"') !== -1 &&
     page.indexOf('id="keypad-close"') < page.indexOf('id="keypad-equation"') &&
     page.split('id="keypad-close"').length === 2,
     `${html}: Back is the keypad card's first control, above the equation`);
  /* Super Peek seat (Matt, 2026-12-28 revision): exactly one
   * Peek control in the dialog, seated with Back at the top of
   * the card — after Back, before the equation — and NOT under
   * the keys any more (its old seat after the keypad grid). */
  ok(page.split('id="keypad-peek"').length === 2 &&
     page.indexOf('id="keypad-peek"') > page.indexOf('id="keypad-close"') &&
     page.indexOf('id="keypad-peek"') < page.indexOf('id="keypad-equation"') &&
     page.indexOf('id="keypad-peek"') < page.indexOf('id="keypad-grid"'),
     `${html}: Peek is a single control in Back's seat at the card top, not under the keys`);
  /* Placement correction (Matt, 2026-12-29): Peek sits ABOVE
   * the treasure chest, in the corner — the Close/Peek row is
   * the card's first row and the Super chest follows it, still
   * before the equation. Before this, the chest was the card's
   * first child and pushed Peek to the second row in Super. */
  ok(page.split('id="keypad-super-chest"').length === 2 &&
     page.indexOf('id="keypad-close"') < page.indexOf('id="keypad-peek"') &&
     page.indexOf('id="keypad-peek"') < page.indexOf('id="keypad-super-chest"') &&
     page.indexOf('id="keypad-super-chest"') < page.indexOf('id="keypad-equation"'),
     `${html}: Close/Peek row first, Super chest below it and above the equation`);
  ok(page.includes('id="keypad-equation"') && page.includes('id="keypad-feedback"'),
     `${html}: equation clone and feedback line present`);
  ok(page.includes('id="attempt-treasures"') &&
     page.indexOf('id="attempt-treasures"') > page.indexOf('id="keypad-equation"') &&
     page.indexOf('id="attempt-treasures"') < page.indexOf('id="keypad-feedback"'),
     `${html}: attempt treasures row between equation and feedback`);

  /* No duplicated per-quest keypad layout rules. */
  const questCss = read(css);
  for (const rule of ['.keypad-sheet {', '.keypad-card {', '.keypad-grid {',
                      '.keypad-key {', '.keypad-close {', '.keypad-feedback {',
                      '.attempt-treasures {', '@keyframes attempt-back-pulse'])
    ok(!questCss.includes(rule), `${css}: ${rule} not duplicated (shared sheet owns it)`);

  /* Script contract: guarded native modal, [hidden] kept in sync,
   * native dismissal resynced, flight start captured pre-close. */
  const script = read(js);
  /* openKeypad/closeKeypad are single-source in quest-keypad.js
   * (slice 8): the modal open/close pins read the shared module —
   * pin intent unchanged. */
  const keypadScript = read('quest-keypad.js');
  ok(keypadScript.includes("typeof keypadSheet.showModal === 'function'"),
     `${js}: showModal feature-detected (fallback preserved)`);
  ok(keypadScript.includes('keypadSheet.showModal()'), `${js}: opens as native modal`);
  ok(keypadScript.includes("typeof keypadSheet.close === 'function'"),
     `${js}: dialog close feature-detected`);
  ok(script.includes("keypadSheet.addEventListener('close'"),
     `${js}: native Escape dismissal syncs game state`);
  ok(keypadScript.includes('keypadSheet.hidden = false') &&
     keypadScript.includes('keypadSheet.hidden = true'),
     `${js}: [hidden] remains the visibility switch`);
  const predictionScript = read('quest-prediction.js');
  const converge = predictionScript.indexOf('converge(answerEl)');
  const capture = predictionScript.indexOf('var flightFrom = deps.getKeypadEquation()');
  const flight = predictionScript.indexOf('flyGuessIntoEquation(value, flightFrom');
  const closeAfter = predictionScript.indexOf('deps.closeKeypad();', flight);
  ok(capture !== -1 && flight > capture && closeAfter > flight,
     `${js}: answer-flight start rect captured before the modal closes`);
  ok(converge !== -1 && converge < capture,
     `${js}: treasures converge in the dialog before the answer flight`);
  ok(!script.includes('speechSynthesis') && !script.includes('speakLine'),
     `${js}: no device speech in independent-answer feedback`);
}

/* Shared modal layout: centred in the safe viewport, dimmed
 * backdrop, short-viewport internal scroll, touch targets kept. */
ok(modalCss.includes('.keypad-sheet::backdrop'),
   'backdrop dims everything behind the modal');
/* Refined backdrop (design E): translucent navy + 10px blur on
 * both native and fallback paths; card never blurred. */
for (const selector of ['.keypad-sheet::backdrop', '.keypad-sheet:not([open])']) {
  const rule = modalCss.match(new RegExp(
    selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' \\{[^}]*\\}'));
  ok(rule && rule[0].includes('background: rgba(20, 40, 70, 0.47);'),
     `${selector} refined translucent navy`);
  ok(rule && rule[0].includes('-webkit-backdrop-filter: blur(10px);') &&
     rule[0].includes('backdrop-filter: blur(10px);'),
     `${selector} 10px background blur with iOS prefix`);
}
ok(!modalCss.includes('#142846'), 'opaque navy backdrop retired');
ok(!/(^|[^-])\bfilter:\s*blur/.test(modalCss),
   'card itself never blurred');
/* Same subtle outline as the adult-overlay card, as a border
 * (the grammar keeps this card flat: no drop-shadow ring). */
ok(/\.keypad-card \{[^}]*border: 1px solid rgba\(35, 63, 84, \.28\);/.test(modalCss),
   'keypad card has the shared subtle outline border');
ok(/\.keypad-sheet:not\(\[hidden\]\) \{ display: flex; \}/.test(modalCss),
   'sheet displays as flex centring layer when shown');
ok(modalCss.includes('margin: auto') && !modalCss.includes('align-items: flex-end'),
   'card centred, never bottom-aligned');
for (const inset of ['safe-area-inset-top', 'safe-area-inset-right',
                     'safe-area-inset-bottom', 'safe-area-inset-left'])
  ok(modalCss.includes(inset), `safe viewport: ${inset} honoured`);
ok(modalCss.includes('100dvh'), 'dynamic viewport height for iOS Safari chrome');
ok(modalCss.includes('max-height: 100%') && modalCss.includes('overflow-y: auto'),
   'short viewports scroll internally instead of clipping controls');
ok(modalCss.includes('@media (max-height: 560px)') &&
   modalCss.includes('@media (max-height: 430px)'),
   'short viewports compact the card before resorting to scroll');
ok(modalCss.slice(modalCss.indexOf('@media (max-height: 430px)'))
     .includes('.keypad-key { min-height: 44px; }'),
   'compact keys stay at the 44px touch-target floor');
ok(modalCss.includes('overscroll-behavior: contain'),
   'internal scroll does not chain to the page behind');
ok(/\.keypad-key \{[^}]*min-height: 56px/.test(modalCss),
   'digit keys keep 56px touch targets');
ok(/\.keypad-close, \.keypad-peek \{[^}]*min-height: 52px/.test(modalCss),
   'return control keeps 52px touch target (the shared seat rule Peek wears too)');
/* Back pattern (Matt, 2026-12-25): top-left, not centred below
 * the keys, and it carries the visible word "Back" (filled in by
 * the shared updateSuperUI, in the other modals' order: arrow,
 * word, themed artwork) instead of artwork alone. The equation
 * is the most prominent thing in the dialog, so it gets clear
 * air on both sides: 18px below Back and 18px below itself. */
ok(/\.keypad-close, \.keypad-peek \{[^}]*margin: 0 0 18px;/.test(modalCss) &&
   /\.keypad-close, \.keypad-peek \{[^}]*width: fit-content;/.test(modalCss),
   'Back sits at the card top-left with an 18px gap below it — and Peek shares that exact seat rule');
ok(/\.keypad-equation \{[^}]*margin: 2px 0 18px;/.test(modalCss),
   'equation keeps 18px of air below it, before the treasures');
/* Placement correction spacing (Matt, 2026-12-29): in Super the
 * chest carries the seat's 18px gap on to the equation. Peek's
 * gap to the chest was the chest's old 6px until Matt's
 * spacing tweak the same day ("a little more space between
 * the button and the treasure chest so they look separated"):
 * it is now 14px at full size, scaling to 10px / 8px in the
 * compact tiers alongside the chest's own gap, the card grows
 * by exactly that difference (reclaimed nowhere), and the
 * exhausted Peek emphasis margin stays 8px above the normal
 * gap at every tier (22px / 18px / 16px) so the emphasis
 * state never sits closer to the chest than the normal
 * state. Back's own emphasis margin (ordinary dialog, no
 * chest) stays 14px. */
ok(modalCss.includes('.keypad-super-chest { text-align: center; margin: 0 0 18px; }') &&
   modalCss.includes('.keypad-card:has(> .keypad-super-chest:not([hidden])) > .keypad-peek:not(.attempt-back-emphasis) { margin-bottom: 14px; }') &&
   modalCss.includes('.keypad-super-chest { margin-bottom: 10px; }') &&
   modalCss.includes('.keypad-card:has(> .keypad-super-chest:not([hidden])) > .keypad-peek:not(.attempt-back-emphasis) { margin-bottom: 10px; }') &&
   modalCss.includes('.keypad-card:has(> .keypad-super-chest:not([hidden])) > .keypad-peek:not(.attempt-back-emphasis) { margin-bottom: 8px; }') &&
   /\.keypad-peek\.attempt-back-emphasis \{[^}]*margin-bottom: 22px;/.test(modalCss) &&
   modalCss.includes('.keypad-peek.attempt-back-emphasis { margin-bottom: 18px; }') &&
   modalCss.includes('.keypad-peek.attempt-back-emphasis { margin-bottom: 16px; }'),
   'Super chest below Peek carries the 18px equation gap (10px compact); Peek-to-chest is 14px (10px / 8px compact), emphasis 8px above it at every tier (22px / 18px / 16px)');
ok(!modalCss.includes('margin: 18px auto 0'),
   'old centred below-the-keys Back placement retired');
ok(/\.keypad-back-label \{[^}]*font-weight: 800/.test(modalCss),
   'Back word is styled as part of the control');
const superScript = read('quest-super.js');
ok(superScript.includes('keypad-back-label') && superScript.includes('>Back</span>'),
   'shared keypad Back fill includes the visible word "Back"');
/* Super Peek fill (Matt, 2026-12-28 revision): just the peeking
 * eyes and the word "Peek" in Back's label span — no faded
 * chest, no world return art on the button any more. */
ok(superScript.includes("iconHtml('controls/eyes', 'keypad-peek-icon')") &&
   superScript.includes('>Peek</span>'),
   'shared Super Peek fill is eyes + the visible word "Peek" only');
ok(!superScript.includes('keypad-peek-art') && !superScript.includes('keypad-peek-chest-faded') &&
   !modalCss.includes('.keypad-peek-art') && !modalCss.includes('.keypad-peek-chest-faded'),
   'the retired under-keys Peek pill art (faded chest, world art) is gone from paint and sheet');
ok(/\.lt-icon\.keypad-peek-icon \{[^}]*width: 36px/.test(modalCss) &&
   /\.keypad-back-arrow \{[^}]*width: 26px/.test(modalCss),
   'Peek eyes wear 36px against the back arrow\u2019s 26px in the shared seat (perceived size, Matt 2026-12-29)');
ok(/\.keypad-peek\.attempt-back-emphasis \.keypad-peek-icon \{[^}]*width: 44px/.test(modalCss) &&
   /\.keypad-close\.attempt-back-emphasis \.keypad-back-arrow \{[^}]*width: 32px/.test(modalCss),
   'exhausted Peek emphasis grows the eyes to 44px from the 36px base (Back emphasis: 32px from 26px)');
ok(modalCss.includes('.lt-icon.keypad-peek-icon { width: 32px; height: 32px; }') &&
   modalCss.includes('.lt-icon.keypad-peek-icon { width: 28px; height: 28px; }') &&
   modalCss.includes('.keypad-peek.attempt-back-emphasis .keypad-peek-icon { width: 40px; height: 40px; }') &&
   modalCss.includes('.keypad-peek.attempt-back-emphasis .keypad-peek-icon { width: 34px; height: 34px; }'),
   'compact tiers step the Peek eyes down with the seat (32px / 28px; emphasis 40px / 34px)');
/* Cascade pin (2026-12-29): the eyes' svg carries BOTH classes
 * (lt-icon + keypad-peek-icon) and little-treasures.css is
 * linked after keypad-modal.css on both quest pages, so a
 * single-class .keypad-peek-icon rule ties .lt-icon and loses —
 * the eyes rendered ~15px whatever this sheet declared. The
 * size rules must stay compound (.lt-icon.keypad-peek-icon). */
const ltCss = read('little-treasures.css');
ok(/\.lt-icon \{[^}]*width: 1\.15em/.test(ltCss) &&
   !/^\.keypad-peek-icon \{/m.test(modalCss) &&
   /^\.lt-icon\.keypad-back-arrow \{ width: 26px; height: 26px;/m.test(modalCss) &&
   !/^\.keypad-back-arrow \{/m.test(modalCss),
   'Peek eyes and Back arrow size rules are compound (.lt-icon.*), outranking the later-linked .lt-icon rule');
ok(!/\.keypad-close\.attempt-back-emphasis \{[^}]*margin-top/.test(modalCss) &&
   /\.keypad-close\.attempt-back-emphasis \{[^}]*margin-bottom: 14px;/.test(modalCss),
   'exhausted-attempts Back emphasis grows downward from the top, not with a top margin');
ok(modalCss.includes('.keypad-key.confirm') && modalCss.includes('var(--good)'),
   'confirm key keeps its colour');
ok(!modalCss.includes('peek-nudge'),
   'old Super peek nudge retired with unlimited retries');
ok(/\.attempt-treasure\.dimmed \{ opacity: \.25; filter: grayscale\(1\); \}/.test(modalCss),
   'dimmed treasure is grayscale at 25% opacity, silhouette preserved');
ok(modalCss.includes('.keypad-grid[hidden] { display: none; }'),
   'exhausted attempts hide the keypad, never disable its keys');
ok(modalCss.includes('.keypad-close.attempt-back-emphasis') &&
   modalCss.includes('@keyframes attempt-back-pulse'),
   'exhausted Back is emphasised with a bounded pulse');
ok(modalCss.includes('0 2.5px 0 5px rgba(227, 179, 65, .5)') &&
   !modalCss.includes('0 0 0 5px rgba(227, 179, 65') &&
   !modalCss.includes('0 0 0 4px rgba(227, 179, 65'),
   'exhausted Back ring is centred on the face+ledge silhouette, not the flat box');
ok(modalCss.includes('.keypad-card .keypad-close.attempt-back-emphasis'),
   'garage-page Back emphasis outranks the harmony ownership paint (the .keypad-card step breaks the specificity tie the ring used to lose)');
ok(modalCss.includes('.attempt-phrase.attempt-speaking'),
   'whole-phrase reading highlight while the clip plays');
ok(modalCss.slice(modalCss.indexOf('@media (prefers-reduced-motion: reduce)'))
     .includes('.keypad-close.attempt-back-emphasis { animation: none; }'),
   'reduced motion keeps static Back emphasis, no pulse');
/* UA dialog box fully reset, or the card would sit in a bordered
 * 1em-padded box capped at calc(100% - 2em). */
for (const reset of ['border: 0', 'max-width: none', 'max-height: none',
                     'position: fixed', 'inset: 0'])
  ok(modalCss.includes(reset), `dialog UA reset: ${reset}`);

console.log(`Keypad modal passed: ${checks} checks (native dialog outside .page in both quests, shared centred safe-viewport layout, backdrop dim, short-viewport scroll, guarded showModal/close with [hidden] sync, flight rect pre-capture, no duplicated per-quest rules).`);
