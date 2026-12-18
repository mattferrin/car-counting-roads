'use strict';
/* Interaction grammar (Increment 3): reading-independent affordances.
 * Pressable = thick bottom edge (--tap-shadow) that squashes on press;
 * flat = picture (no drop shadow). Colour/glow stays reserved for the
 * next action. This is a CSS contract over the sheets in load order:
 * counting-base -> page sheet -> storybook -> power-of-ten ->
 * quest-celebration -> holiday (complete-state glow is the documented
 * exception). Shadow/outline only: no geometry may ride on the edge.
 * Run: NODE_PATH=~/workspace/cancellation-quest/node_modules node interaction-grammar.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = f => fs.readFileSync(__dirname + '/' + f, 'utf8');
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

const base = read('counting-base.css');
const worlds = read('counting-worlds.css');
const story = read('storybook.css');
const garage = read('cancellation-garage.css');
const power = read('power-of-ten.css');
const qc = read('quest-celebration.css');
const quests = [['addition-quest.css', read('addition-quest.css')],
                ['cancellation-quest.css', read('cancellation-quest.css')]];
const allSheets = [['counting-base.css', base], ['counting-worlds.css', worlds],
  ['storybook.css', story],
  ['cancellation-garage.css', garage], ['power-of-ten.css', power],
  ['quest-celebration.css', qc], ...quests];

/* Bodies of every rule whose selector list contains `sel` as a whole
 * selector (pragmatic regex contract, like the other CSS tests). */
function bodies(css, sel) {
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp('(^|[},])\\s*' + esc + '\\s*(,[^{]*)?\\{([^}]*)\\}', 'g');
  return [...bare.matchAll(re)].map(m => m[3]);
}
const has = (css, sel, needle, file) =>
  ok(bodies(css, sel).some(b => b.includes(needle)),
     `${file}: ${sel} contains ${needle}`);
const flatShadow = b => {
  const m = /box-shadow:\s*([^;]+);/.exec(b);
  return !m || m[1].trim() === 'none' ||
    m[1].trim() === '0 1px 0 rgba(35, 63, 84, .08)';
};
const isFlat = (css, sel, file) => {
  const bs = bodies(css, sel).filter(b => b.includes('box-shadow'));
  ok(bs.length > 0 && bs.every(flatShadow),
     `${file}: ${sel} is flat (no drop shadow), got ${JSON.stringify(bs)}`);
};

/* ---- Tokens, once, in the base sheet ---- */
for (const token of [
  '--tap-edge: 0 4px 0 rgba(35, 63, 84, .28);',
  '--tap-lift: 0 6px 14px rgba(20, 40, 70, .16);',
  '--tap-shadow: var(--tap-edge), var(--tap-lift);',
  '--tap-edge-pressed: 0 1px 0 rgba(35, 63, 84, .28);',
]) ok(base.includes(token), 'counting-base.css defines ' + token);
for (const [file, css] of allSheets.slice(1))
  ok(!/--tap-(edge|lift|shadow)\s*:/.test(css), file + ' does not redefine tap tokens');

/* ---- Tier 2: edge + squash ---- */
has(worlds, '.choose-world', 'box-shadow:var(--tap-shadow)', 'counting-worlds.css');
has(worlds, '.gate-start', 'min-height:76px', 'counting-worlds.css');
has(worlds, '.gate-start', 'animation:gate-start-breathe', 'counting-worlds.css');
ok(worlds.includes('.choose-world:active{transform:scale(.98);filter:brightness(.97);box-shadow:var(--tap-edge-pressed)}') ||
   worlds.includes('.level-card:active,.choose-world:active{transform:scale(.98);filter:brightness(.97);box-shadow:var(--tap-edge-pressed)}'),
   'counting-worlds: choose-world squash keeps scale, adds pressed edge');
has(worlds, '.gate-start:active', 'box-shadow:0 2px 0', 'counting-worlds.css');
has(worlds, '.gate-start:focus-visible', 'outline:3px solid #1668d6', 'counting-worlds.css');
has(worlds, '.gate-start:disabled', 'opacity:.55', 'counting-worlds.css (unresolved draft flattens Start)');
has(base, '.pill', 'box-shadow: var(--tap-shadow);', 'counting-base.css');
has(base, '.pill:active', 'box-shadow: var(--tap-edge-pressed); filter: brightness(.97);', 'counting-base.css');
has(story, '.footer-nav .footer-home', 'var(--tap-shadow)', 'storybook.css');
ok(!story.includes('0 8px 0 #18394c24'), 'storybook: dock container slab removed');

/* ---- All-games: one compact bottom-right pill, every page/state ---- */
has(story, '.quest-footer', 'position: fixed; z-index: 40; left: auto; right: 10px;', 'storybook.css');
has(story, '.quest-footer', 'bottom: calc(12px + env(safe-area-inset-bottom));', 'storybook.css');
has(story, '.quest-footer', 'transform: translateZ(0);', 'storybook.css');
has(story, '.quest-footer', 'width: auto;', 'storybook.css');
has(story, 'body:has(> .quest-footer) .page', 'padding-bottom: calc(76px + env(safe-area-inset-bottom));', 'storybook.css');
for (const f of ['addition-quest.html','cancellation-quest.html','addition-play.html','cancellation-garage.html']) {
  const html = read(f);
  const foot = html.indexOf('class="quest-footer"');
  const mainEnd = html.indexOf('</main>');
  ok(foot > mainEnd, f + ': All-games footer is a direct body child, outside .page');
}
has(story, '.footer-nav', 'padding: 0;', 'storybook.css');
has(story, '.footer-nav', 'background: transparent;', 'storybook.css');
has(story, '.footer-nav', 'box-shadow: none;', 'storybook.css');
has(story, '.footer-nav a', 'flex-direction: row;', 'storybook.css');
has(story, '.footer-nav a', 'min-height: 44px;', 'storybook.css');
has(story, '.footer-nav a', 'padding: 6px 14px;', 'storybook.css');
has(story, '.footer-nav a', 'border-radius: 999px; border: none;', 'storybook.css');
has(story, '.footer-nav svg', 'width: 22px; height: 22px; padding: 3px;', 'storybook.css');
ok(!story.includes('154px'), 'storybook: big-dock bottom padding gone');
ok(!/\.quest-footer\s*\{[^}]*left:\s*50%/.test(story),
   'storybook: footer is not a centred dock');
/* No page/state variant may restyle the footer: the banner-state
 * block and the cancellation sheets' static/full-width overrides
 * are deleted, leaving storybook as the only footer sheet. */
ok(!qc.includes('#celebrate-banner.show) .quest-footer') &&
   !qc.includes('#celebrate-banner.show) .footer-nav'),
   'quest-celebration: no banner-state footer block');
for (const [file, css] of [['cancellation-quest.css', quests[1][1]],
                           ['cancellation-garage.css', garage],
                           ['addition-quest.css', quests[0][1]],
                           ['counting-worlds.css', worlds],
                           ['power-of-ten.css', power]]) {
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');
  ok(!/quest-footer|footer-nav|footer-home/.test(bare),
     file + ': no footer override (shared corner pill only)');
}
has(story, '.eqbar .theme-switch', 'box-shadow: var(--tap-shadow);', 'storybook.css');
has(story, '.pill.theme-pill[aria-pressed="false"]',
    'border-color: transparent; background: transparent;', 'storybook.css');
has(story, '.pill.theme-pill', 'box-shadow: none;', 'storybook.css (track carries the edge)');
/* The capacity picker is retired: no sheet, no markup, no grammar.
 * The theme switch is the one remaining segmented slider and keeps
 * the shared slider tokens/geometry. */
for (const f of ['index.html','games.html','addition-play.html','cancellation-garage.html',
                 'addition-quest.html','cancellation-quest.html']) {
  const html = read(f);
  ok(!html.includes('play-capacity') && !html.includes('capacity-picker') &&
     !html.includes('data-max='),
     f + ': no capacity picker markup or sheet');
}
for (const token of ['--slider-track-bg:', '--slider-track-border:',
  '--slider-thumb-bg:', '--slider-thumb-border:', '--slider-ink:',
  '--slider-muted:'])
  ok(base.includes(token), 'counting-base.css defines ' + token);
has(story, '.eqbar .theme-switch', 'background: var(--slider-track-bg)', 'storybook.css');
has(story, '.eqbar .theme-switch', 'border: 1px solid var(--slider-track-border)', 'storybook.css');
has(story, '.eqbar .theme-switch', 'border-radius: 999px', 'storybook.css');
has(story, '.eqbar .theme-switch', 'padding: 3px', 'storybook.css');
has(story, '.theme-switch .theme-highlight', 'background: var(--slider-thumb-bg)', 'storybook.css');
has(story, '.theme-switch .theme-highlight', 'border: 2px solid var(--slider-thumb-border)', 'storybook.css');
has(story, '.theme-switch .theme-highlight', 'border-radius: 999px', 'storybook.css');
has(story, '.pill.theme-pill', 'min-height: 36px', 'storybook.css');
has(story, '.pill.theme-pill', 'font-size: 15px; font-weight: 800', 'storybook.css');
ok(!worlds.includes('.home-capacity button{'),
   'counting-worlds: no card-specific capacity button treatment');
for (const [file, css] of quests) {
  for (const sel of ['.history-toggle', '.keypad-key', '.mode-choice-normal', '.super-peek-btn']) {
    has(css, sel, 'box-shadow: var(--tap-shadow);', file);
    has(css, sel + ':active', 'box-shadow: var(--tap-edge-pressed); filter: brightness(.97);', file);
  }
}
has(power, '.pattern-eraser', 'box-shadow: var(--tap-shadow);', 'power-of-ten.css');
has(power, '.power-ten-choices button', 'box-shadow: var(--tap-shadow);', 'power-of-ten.css');
has(power, '.pattern-eraser:active', 'var(--tap-edge-pressed)', 'power-of-ten.css');
has(power, '.power-ten-choices button:active', 'var(--tap-edge-pressed)', 'power-of-ten.css');
has(qc, '.qc-down-cue', 'box-shadow: var(--tap-shadow);', 'quest-celebration.css');
has(qc, '.qc-down-cue:active', 'var(--tap-edge-pressed)', 'quest-celebration.css');

/* Play SVG plates carry the edge as a drop-shadow, both sheets. */
for (const [file, css] of [['counting-worlds.css', worlds], ['cancellation-garage.css', garage]])
  ok(css.includes('.route-plate{') &&
     css.includes('.route-plate-edge{fill:rgba(35,63,84,.55)}'),
     file + ': route plate has a drawn bottom edge (no filter reliance)');
ok(worlds.includes('.route[aria-disabled="true"] .route-plate-edge{opacity:.18}'),
   'counting-worlds: disabled route plate is flat');
ok(garage.includes('.garage-route[aria-disabled=true] .route-plate-edge{opacity:.18}'),
   'cancellation-garage: disabled route plate is flat');

/* ---- Tier 1: edge prepended inside pulse keyframes + base ---- */
for (const [file, css] of quests) {
  for (const kf of ['banner-pulse', 'super-pulse', 'choice-glow']) {
    const block = new RegExp('@keyframes ' + kf + ' \\{[^}]*\\}[^}]*\\}').exec(css);
    ok(block && (block[0].match(/var\(--tap-edge\)/g) || []).length >= 2,
       `${file}: ${kf} keyframes keep the edge at both stops`);
  }
  has(css, '.new-mystery', 'box-shadow: var(--tap-edge),', file);
  has(css, '.super-mystery', 'box-shadow: var(--tap-edge),', file);
  has(css, '.normal-mystery', 'box-shadow: var(--tap-edge),', file);
  has(css, '.choice-btn', 'box-shadow: var(--tap-edge),', file);
  has(css, '.equation .q.predictable', 'box-shadow: var(--tap-edge),', file);
  /* Predictable "?" animation strings stay byte-identical. */
  ok(css.includes('animation: q-bounce 2s ease-in-out infinite;'),
     file + ': q-bounce animation string unchanged');
  ok(css.includes('animation: q-point 2s ease-in-out infinite;'),
     file + ': q-point animation string unchanged');
  /* Non-predictable "?" is a flat dashed picture: no q-pulse at all. */
  ok(!css.includes('@keyframes q-pulse') && !/animation:\s*q-pulse/.test(css),
     file + ': non-predictable ? does not pulse');
  has(css, '.equation .q.locked', 'animation: none;', file);
}
{
  const block = /@keyframes power-next-pulse \{[^}]*\}[^}]*\}/.exec(power);
  ok(block && (block[0].match(/var\(--tap-edge\)/g) || []).length >= 2,
     'power-of-ten.css: power-next-pulse keyframes keep the edge');
  has(power, '.celebrate-banner .new-mystery.power-next', 'box-shadow: var(--tap-edge),', 'power-of-ten.css');
}

/* ---- Inverse fix: keypad-close is a real pill button ---- */
for (const [file, css] of quests) {
  const b = bodies(css, '.keypad-close')[0] || '';
  ok(b.includes('background: #f2f7fc;') && b.includes('border: 2px solid #d7e3ef;') &&
     b.includes('border-radius: 999px;') && b.includes('box-shadow: var(--tap-shadow);') &&
     b.includes('padding: 6px 10px;'),
     file + ': keypad-close pill with edge, padding trimmed for the border');
  has(css, '.keypad-close:active', 'var(--tap-edge-pressed)', file);
}
/* The resume link was deleted in Increment 2: no markup/JS, no grammar. */
for (const f of ['addition-quest.html', 'cancellation-quest.html',
                 'addition-quest.js', 'cancellation-quest.js', 'power-of-ten.js'])
  ok(!read(f).includes('quest-resume-link'), f + ': no quest-resume-link');

/* ---- Flatten non-buttons (winning sheet per selector) ---- */
isFlat(story, '.eqbar', 'storybook.css');
isFlat(base, '.eqbar', 'counting-base.css');
isFlat(story, '.side', 'storybook.css');
isFlat(worlds, '.choose-game', 'counting-worlds.css');
has(worlds, '.gate-start', 'box-shadow:0 6px 0',
    'counting-worlds.css (Start carries the thickest raised edge on the gate)');
has(worlds, '.parent-settings:not([open])', 'background:transparent',
    'counting-worlds.css (collapsed Grown-ups is quiet; the card appears on open)');
for (const [file, css] of quests) {
  isFlat(css, '.side', file);
  isFlat(css, '.caption-bar', file);
  isFlat(css, '.celebrate-banner', file);
  isFlat(css, '.keypad-card', file);
  isFlat(css, '.super-peek', file);
  has(css, '.keypad-display', 'box-shadow: inset 0 2px 5px rgba(35, 63, 84, .14);', file);
}
isFlat(power, '.victory-shelf', 'power-of-ten.css');
ok(bodies(power, '.shelf-banked').some(b => b.includes('box-shadow: none;')),
   'power-of-ten.css: banked tray has no shadow');
/* Operator medallions are prominent pictures, not buttons:
 * saturated colour + ambient shadow, never a tap edge. */
has(quests[0][1], '.plus-badge', 'box-shadow: 0 3px 10px rgba(20, 83, 45, .45);', 'addition-quest.css');
has(quests[1][1], '.minus-badge', 'box-shadow: 0 3px 10px rgba(122, 60, 0, .45);', 'cancellation-quest.css');
for (const [file, css] of quests) {
  has(css, '.caption-bar .who-tag', 'border: none; box-shadow: none;', file);
  has(css, '.history-tag', 'border: none; box-shadow: none;', file);
  const num = bodies(css, '.choice-num')[0] || '';
  ok(num.includes('border: 1.5px solid transparent;') && num.includes('box-shadow: none;') &&
     num.includes('background: transparent;') && num.includes('font-size: 22px;'),
     file + ': choice-num is plain 22px text, no nested chip inside the button');
}
has(quests[0][1], '.side .who .size-badge', 'border: none; box-shadow: none;', 'addition-quest.css');
ok(worlds.includes('.free-play .free-total{background:transparent'),
   'counting-worlds: free-total background transparent');
ok(garage.includes('.garage-result{background:transparent') &&
   garage.includes('.garage-result.negative{background:transparent') &&
   garage.includes('body[data-theme=mermaids] .garage-result.negative{background:transparent'),
   'cancellation-garage: garage-result transparent in every state');
{
  const stamp = bodies(qc, '.qc-achievement-stamp')[0] || '';
  ok(stamp.includes('box-shadow: none;') && stamp.includes('border: 1.5px solid #b97e06;'),
     'quest-celebration: achievement stamp drops ring+shadow, keeps thin border');
}
for (const [file, css] of quests)
  ok(css.includes('.super-peek .super-chest-mini svg { animation: none; }'),
     file + ': chest stops bobbing inside super-peek (picture there)');
/* Pattern examples are dimmed dotted ghosts; future holes stay dashed. */
ok(power.includes('border: 2px dotted #a98a35;'), 'power: pattern example stays dotted');
ok(/\.pattern-empty \{[^}]*outline: 2px dashed/.test(power), 'power: pattern hole stays dashed');

/* ---- Disabled flattens ---- */
for (const [file, css] of quests) {
  const b = bodies(css, '.choice-btn:disabled').join(' ');
  ok(b.includes('animation: none;') && b.includes('box-shadow: var(--tap-edge-pressed);') &&
     b.includes('filter: saturate(.5);'),
     file + ': disabled choice-btn stops glowing, flattens, desaturates');
  has(css, '.keypad-key:disabled', 'box-shadow: var(--tap-edge-pressed);', file);
}

/* ---- Idle attention cue ---- */
ok((base.match(/@keyframes tap-cue \{/g) || []).length === 1,
   'counting-base: tap-cue keyframes defined once');
ok((base.match(/@keyframes tap-cue-static \{/g) || []).length === 1,
   'counting-base: tap-cue-static keyframes defined once');
for (const [file, css] of allSheets.slice(1))
  ok(!css.includes('@keyframes tap-cue'), file + ' does not redefine tap-cue');
ok(base.includes('outline-offset: 7px'), 'tap-cue ring expands to 7px offset');
for (const [file, css] of quests) {
  has(css, '.choice-btn', 'tap-cue 1.2s ease-in-out 6s 2', file);
  has(css, '.celebrate-banner .new-mystery', 'tap-cue 1.2s ease-in-out 5s 2', file);
  has(css, '.celebrate-banner .super-mystery', 'tap-cue 1.2s ease-in-out 5s 2', file);
  has(css, '.celebrate-banner .normal-mystery', 'tap-cue 1.2s ease-in-out 5s 2', file);
  has(css, '.mode-choice-normal', 'tap-cue 1.2s ease-in-out 6s 2', file);
  /* Reduced motion: explicit still ring after the same delay. */
  ok(css.includes('.choice-btn { animation: tap-cue-static .01s linear 6s 1 forwards; }'),
     file + ': RM choice cue is static after 6s');
  ok(css.includes('animation: tap-cue-static .01s linear 5s 1 forwards;'),
     file + ': RM banner cue is static after 5s');
  ok(css.includes('.mode-choice-normal { animation: tap-cue-static .01s linear 6s 1 forwards; }'),
     file + ': RM mode cue is static after 6s');
}
has(power, '.celebrate-banner .new-mystery.power-next', 'tap-cue 1.2s ease-in-out 5s 2', 'power-of-ten.css');
ok(power.includes('animation: tap-cue 1.2s ease-in-out 5s 2;'),
   'power-of-ten: pattern-choice buttons get the idle cue');
ok(power.includes('animation: tap-cue-static .01s linear 5s 1 forwards;'),
   'power-of-ten: RM pattern/power cue is static after 5s');
has(worlds, '.choose-world', 'animation:tap-cue 1.2s ease-in-out 8s 2', 'counting-worlds.css');
ok(worlds.includes('animation:tap-cue-static .01s linear 8s 1 forwards'),
   'counting-worlds: RM cue is static after 8s');
/* Not on Play routes or secondary controls. */
ok(!worlds.includes('.route{cursor:pointer;outline:none;animation') &&
   !/\.route[^{]*\{[^}]*tap-cue/.test(worlds) && !/\.garage-route[^{]*\{[^}]*tap-cue/.test(garage),
   'Play routes get no idle cue');

/* ---- Guess control + choice hit areas: the bordered box is the
 * button, gap included; glow halo stays inside the row gap ---- */
for (const [file, css] of quests) {
  has(css, '.choice-btn', 'position: relative;', file);
  has(css, '.choice-btn::before', 'inset: -4px;', file);
  has(css, '.choice-btn::before', 'border-radius: 20px;', file);
  has(css, '.choice-btn', '0 0 12px 1px rgba(242, 183, 5, .55)', file);
  const glow = /@keyframes choice-glow \{[^}]*\}[^}]*\}/.exec(css);
  ok(glow && glow[0].includes('0 0 12px 1px rgba(242, 183, 5, .55)') &&
     glow[0].includes('0 0 18px 3px rgba(242, 183, 5, .8)') &&
     !glow[0].includes('0 0 0 3px #fff'),
     file + ': choice-glow is ambient only, no white ring boundary');
  has(css, '.equation .q.predictable::before', 'inset: -6px -4px;', file);
  has(css, '.guess-invite', 'pointer-events: none;', file);
  has(css, '.guess-invite.invite-active', 'pointer-events: auto;', file);
  has(css, '.guess-invite.invite-active', 'cursor: pointer;', file);
  has(css, '.guess-invite.invite-active',
      'box-shadow: inset 0 -2px 0 rgba(242, 183, 5, .45);', file);
}
has(base, '.equation .q:focus-visible', 'outline: 3px solid #1668d6;', 'counting-base.css');
has(base, '.equation .q:focus-visible', 'outline-offset: 2px;', 'counting-base.css');

/* ---- One boundary per button + Power choice contrast ----
 * The tap edge sits under the button's own border; no lighter
 * outer ring creates a second boundary the edge doesn't reach.
 * Power choices: soft light fill + accent border + accent
 * numeral (the dark fill + brown numeral was unreadable once
 * the choice-num chip went transparent). */
for (const [file, css] of quests) {
  ok(!css.includes('0 0 0 3px #fff'),
     file + ': no white ring second boundary on choice/? buttons');
  ok(!/banner-pulse|super-pulse/.test(css) ||
     !/@keyframes (banner|super)-pulse \{[^}]*0 0 0 6px/.test(css),
     file + ': pulse keyframes glow only, no expanding ring');
  has(css, '.equation .q.predictable',
      'box-shadow: var(--tap-edge), 0 0 12px 2px rgba(242, 183, 5, .65);', file);
}
{
  const btn = bodies(power, '.power-ten-choices button').join(' ');
  ok(btn.includes('color: var(--power-accent);') &&
     btn.includes('background: linear-gradient(135deg, #ffffff, var(--power-soft));') &&
     btn.includes('border: 3px solid var(--power-accent);') &&
     btn.includes('border-radius: 16px;') &&
     !btn.includes('background: var(--power-accent);'),
     'power-of-ten: choices are soft-fill accent-border, not dark accent fill');
  has(power, '.power-ten-choices .choice-num',
      'color: var(--power-accent);', 'power-of-ten.css');
  const retry = bodies(power, '.power-ten-choices [data-retry]').join(' ');
  ok(retry.includes('background: #ffffff;') &&
     retry.includes('border-style: dashed;') &&
     retry.includes('color: var(--power-accent);'),
     'power-of-ten: retry is white dashed accent, distinct from soft base');
  const need = bodies(power, '.choice-btn.need-choice').join(' ');
  ok(need.includes('border-color: #b36608;') &&
     need.includes('border-style: dashed;') &&
     !need.includes('outline:') && !need.includes('0 0 0 5px'),
     'power-of-ten: need cue is the border itself, no outer dashed ring');
  const ringFree = ['.celebrate-banner .new-mystery.power-next',
    '.pattern-eraser.armed', '.pattern-pickup.armed']
    .every(sel => !bodies(power, sel).join(' ').includes('0 0 0 3px'));
  ok(ringFree && !power.includes('0 0 0 7px rgba(255, 217, 77'),
     'power-of-ten: power-next/armed buttons have no ring boundary');
}

/* ---- Parent settings: grown-up but clearly pressable ----
 * The panel is a game-card-style cream card; the summary is its
 * header row (whole row tappable, raised chevron affordance) and
 * every choice is a raised card. The world toggle is a raised
 * segmented track whose highlight carries the selection. */
has(worlds, '.parent-settings summary', 'min-height:56px', 'counting-worlds.css');
has(worlds, '.parent-settings-chevron', 'box-shadow:var(--tap-shadow)', 'counting-worlds.css');
has(worlds, '.parent-choice', 'min-height:58px', 'counting-worlds.css');
has(worlds, '.parent-choice', 'box-shadow:var(--tap-shadow)', 'counting-worlds.css');
has(worlds, '.parent-settings summary:active .parent-settings-chevron', 'box-shadow:var(--tap-edge-pressed)', 'counting-worlds.css');
has(worlds, '.parent-choice:active', 'box-shadow:var(--tap-edge-pressed)', 'counting-worlds.css');
has(worlds, '.world-toggle', 'box-shadow:var(--tap-shadow)', 'counting-worlds.css');
has(worlds, '.world-choice', 'min-height:58px', 'counting-worlds.css');
has(worlds, '.parent-settings summary:focus-visible', 'outline:3px solid #1668d6', 'counting-worlds.css');
has(worlds, '.parent-resolution-confirm', 'box-shadow:var(--tap-shadow)', 'counting-worlds.css');
has(worlds, '.parent-resolution-confirm', 'min-height:48px', 'counting-worlds.css');
has(worlds, '.parent-resolution-confirm:focus-visible', 'outline:3px solid #1668d6', 'counting-worlds.css');
/* Dual-handle range: 44px touch handles with a drawn bottom edge,
 * track/fill/ticks are pictures (pointer-events none), the line
 * itself owns the drag (touch-action none). */
has(worlds, '.range-line', 'touch-action:none', 'counting-worlds.css');
has(worlds, '.range-handle', 'width:44px;height:44px', 'counting-worlds.css');
has(worlds, '.range-handle', 'border-radius:50%', 'counting-worlds.css');
has(worlds, '.range-handle', 'box-shadow:0 3px 0 rgba(35,63,84,.35)', 'counting-worlds.css (handle edge)');
has(worlds, '.range-handle', 'touch-action:none', 'counting-worlds.css');
has(worlds, '.range-handle:active', 'transform:scale(.96)', 'counting-worlds.css');
has(worlds, '.range-handle:focus-visible', 'outline:3px solid #1668d6', 'counting-worlds.css');
ok(worlds.includes('.range-track,.range-fill{position:absolute;top:25px;height:10px;border-radius:999px;pointer-events:none}'),
   'counting-worlds: range track/fill are pictures, not pressable');
has(worlds, '.range-tick', 'pointer-events:none', 'counting-worlds.css');
has(worlds, '.range-values output', 'border-radius:999px', 'counting-worlds.css');

/* ---- No grammar built on dead .landmark ---- */
for (const [file, css] of allSheets)
  ok(!/\.landmark[^{]*\{[^}]*(tap-shadow|tap-edge|tap-cue)/.test(css),
     file + ': no tap grammar on .landmark');

// Operator medallions + switch cue contracts.
{
  const add = quests[0][1], sub = quests[1][1];
  ok(/\.plus-badge \{[^}]*width: 38px; height: 38px/.test(add) &&
     add.includes('#1c7a38') && /\.plus-badge \{[^}]*color: #ffffff/.test(add) &&
     /\.plus-badge \{[^}]*pointer-events: none/.test(add),
     'plus medallion: 38px saturated green, white sign, not pressable');
  ok(/\.minus-badge \{[^}]*width: 38px; height: 38px/.test(sub) &&
     sub.includes('#c25e00') && /\.minus-badge \{[^}]*color: #ffffff/.test(sub) &&
     /\.minus-badge \{[^}]*pointer-events: none/.test(sub),
     'minus medallion: 38px saturated orange, white sign, not pressable');
  ok(!/\.(plus|minus)-badge \{[^}]*--tap-edge/.test(add + sub),
     'medallions carry no tap edge (sign grammar preserved)');
  ok(read('addition-quest.html').includes('class="plus-badge"') &&
     read('cancellation-quest.html').includes('class="minus-badge"'),
     'both boards carry operator medallion markup');
  ok(add.includes('.equation .op-sign { color: #1c7a38') &&
     sub.includes('.equation .op-sign { color: #c25e00'),
     'equation operator colour matches its medallion');
  ok(power.includes('animation: operator-pulse 2.4s ease') &&
     /prefers-reduced-motion[\s\S]*operator-pulse \{ animation: none/.test(power),
     'switch pulse syncs with 2.4s cue; reduced motion static');
  ok(/\.plus-badge \{[^}]*left: 50%;/.test(add) && !add.includes('calc(50% - 8px)'),
     'plus medallion centred on the true seam (equal flex panels)');
  ok(read('addition-quest.html').includes('M12 5v14M5 12h14') &&
     read('cancellation-quest.html').includes('M5 12h14'),
     'medallion signs are drawn SVG bars, geometrically centred');
  has(power, '.operation-badge svg', 'width: 58%', 'power-of-ten.css');
  ok(/\.quest-reservation:not\(\[hidden\]\) \{[^}]*display: flex;[^}]*margin: 8px auto 2px;[^}]*white-space: nowrap;/.test(power),
     'reservation chip is a centred row with breathing room below toggles');
  ok(/\.operation-cue \{[^}]*font-size: clamp\(20px, 6vw, 27px\)/.test(power) &&
     /\.operation-cue \{[^}]*pointer-events: none/.test(power),
     'cue text larger and non-blocking');
}
console.log(`Interaction grammar passed: ${checks} checks (tokens, tier1/tier2 edges, flatten list, keypad pill, disabled, idle cue + RM static, plates, gate Start, parent settings + range handles, no capacity picker, no landmark grammar).`);
