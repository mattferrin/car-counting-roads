'use strict';
/* Visual-harmony contract: one calm sibling-world language across
 * gate, chooser, Parental settings, Solve, Explore and privacy, without
 * flattening semantic colour or touching geometry/interaction.
 * Direction B world actions are Cars blue / Mermaids berry; place
 * value is the ONLY hue system (tens blue / ones rust / hundreds
 * plum-magenta, thousands deep forest reserved) and operations
 * wear one slate ink — no green/orange operation colours since
 * Matt's 2026-12-27 colour-semantics pass. The
 * opaque garage/count-lane match and tactile Explore states are
 * load-bearing, so this suite pins the final cascade layer. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = f => fs.readFileSync(__dirname + '/' + f, 'utf8');
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

const css = read('mathachoo-harmony.css');
const active = ['index.html', 'games.html', 'addition-quest.html',
  'cancellation-quest.html', 'free-play.html', 'privacy.html', 'install.html'];
for (const page of active) {
  const html = read(page);
  const link = '<link rel="stylesheet" href="mathachoo-harmony.css">';
  ok(html.split(link).length === 2, `${page}: harmony stylesheet linked once`);
  const head = html.slice(0, html.indexOf('</head>'));
  /* adult-nav.css loads after harmony on the pages carrying the
   * adult navigation, so its quiet links and inviting Back win
   * their own cascade; harmony remains final everywhere else. */
  const adult = '<link rel="stylesheet" href="adult-nav.css">';
  const last = html.includes(adult) ? adult : link;
  ok(head.lastIndexOf('rel="stylesheet"') === head.indexOf(last) + 6,
     `${page}: ${last === adult ? 'adult-nav' : 'harmony'} is the final stylesheet in the cascade`);
}
/* World identity and semantic separation. */
for (const token of ['--mh-car-action: #315F88', '--mh-mer-action: #A34F78',
  '--mh-digit-ten: #245CA8', '--mh-digit-one: #A64C0A',
  '--mh-digit-hundred: #9C2B7A', '--mh-digit-thousand: #14532D',
  '--mh-op-ink: #2F3E50', '--mh-op-tint: #EAE6DA'])
  ok(css.includes(token), `harmony token ${token}`);
ok(css.includes('--mh-action: var(--mh-car-action)') &&
   css.includes('--mh-action: var(--mh-mer-action)'),
   'primary action follows the selected world');

/* One effective place palette on every sheet that defines one:
 * counting-base.css's legacy digit tokens carry the SAME values
 * as the harmony tokens (no brighter legacy variant may render
 * a digit anywhere), hundreds is the plum-magenta that separates
 * from tens blue for colourblind eyes, and the thousands place
 * is reserved in both palettes. Operator ink is a single slate
 * variable; no per-operation ink variable may reappear in any
 * sheet, so add and sub can never diverge again. */
{
  const base = read('counting-base.css');
  for (const [baseTok, harmTok, val] of [
    ['--tens:', '--mh-digit-ten:', '#245CA8'], ['--ones:', '--mh-digit-one:', '#A64C0A'],
    ['--huns:', '--mh-digit-hundred:', '#9C2B7A'], ['--thou:', '--mh-digit-thousand:', '#14532D']])
    ok(base.includes(baseTok + ' ' + val) && css.includes(harmTok + ' ' + val),
       `place token ${baseTok}/${harmTok} unified at ${val}`);
  for (const legacy of ['--tens: #1668d6', '--ones: #e8710a', '--huns: #7c4dff'])
    ok(!base.includes(legacy), `legacy bright digit value ${legacy} is gone`);
  const sheets = ['quest-shared.css', 'mathachoo-harmony.css', 'free-play.css',
    'counting-worlds.css', 'addition-quest.css', 'cancellation-quest.css', 'inverse-quest.css'];
  for (const f of sheets) {
    const s = read(f);
    ok(!s.includes('--op-add-ink') && !s.includes('--op-sub-ink') &&
       !s.includes('--mh-add-ink') && !s.includes('--mh-sub-ink'),
       `${f}: no per-operation ink variable survives`);
  }
}
ok(!/(^|[;{])\s*--(left|right|ones|tens|huns)\s*:/m.test(css),
   'legacy identity/effect tokens are not globally recoloured');
ok(css.includes('#gate .gate-start { color:var(--mh-action); border:3px solid var(--mh-action); }'),
   'gate Play is the inverted raised object (Button Whites A): white face, world colour in text/border');

/* Board/lane: one opaque token paints both, and this layer changes
 * no lane geometry or stacking. */
ok(css.includes('--mh-board: #FDF8EC') && css.includes('--mh-board: #F0F8F6'),
   'both board surfaces are opaque hex colours');
ok(/:is\(\.stacked-garages \.side,\.stacked-garages \.count-lane\) \{background:var\(--mh-board\);\}/
     .test(css),
   'garage and count lane paint the identical board token');
ok(!/\.count-lane[^{]*\{[^}]*(z-index|position|margin|padding|width|height)\s*:/.test(css),
   'harmony does not alter count-lane geometry or z-order');
ok(/\.count-bracket \{\s*opacity:1;/.test(css) &&
   css.includes('.count-cell.count-continuity {opacity:1;}'),
   'interval and continuity numbers are not faded below readability');

/* Explore (Porcelain I): harmony owns the white porcelain movement
 * faces and semantic arrow inks; free-play.css still owns geometry,
 * receiving rim and the underlying state mechanics. */
for (const token of ['--move-add:#2F3E50', '--move-remove:#2F3E50',
  '--move-transfer:var(--mh-car-action)', '--move-transfer:var(--mh-mer-action)'])
  ok(css.includes(token), `Explore token ${token}`);
ok(/\.play-road button:not\(:disabled\) \{\s*color:var\(--mh-action\);/.test(css),
   'movement faces are white porcelain with semantic arrow colour');
ok(css.includes('.play-road button.is-executing:disabled') &&
   !css.includes('.is-receiving'),
   'executing is held-down porcelain; receiving rim stays in free-play.css');
ok(css.includes('.play-wheel {color:var(--mh-digit-ten);}') &&
   css.includes('.play-wheel[data-step="1"] {color:var(--mh-digit-one);}'),
   'quantity wheels encode place value, not world identity');

/* Rewards: ordinary next action is world-coloured; Power, transfer,
 * pattern and holiday treatments are explicitly excluded. */
ok(css.includes('#celebrate-banner .new-mystery:not(.power-next,.transfer-next)'),
   'ordinary completion next action uses the world action');
ok(css.includes(':not(.pattern-choices):not([data-holiday])'),
   'pattern and holiday reward treatments are preserved');
ok(css.includes('.power-ten:not(.power-ten-complete)') &&
   css.includes('--mh-power-ink: #6633A1'),
   'Power of Ten keeps its purple teaching identity');
ok(css.includes('@media (prefers-reduced-motion:reduce)'),
   'harmony reward pulse respects reduced motion');

/* Privacy continuity is paint-only and scoped away from gameplay. */
ok(css.includes('body:has(> main:not(.page))') &&
   css.includes('body:has(> main:not(.page)) a {color:#00687F;}'),
   'privacy shares paper/ink/brand-link language');

/* Contrast of the actual foreground/background pairs this layer
 * introduces, including every stop behind white action text. */
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
const lum = hex => {
  const c = rgb(hex).map(x => x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contrast = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const pairs = [
  ['#FFFFFF', '#46749B', 'Cars action highlight'], ['#FFFFFF', '#315F88', 'Cars action'],
  ['#FFFFFF', '#264D71', 'Cars action deep'], ['#FFFFFF', '#A9547E', 'Mermaids action highlight'],
  ['#FFFFFF', '#A34F78', 'Mermaids action'], ['#FFFFFF', '#823B60', 'Mermaids action deep'],
  ['#315F88', '#E3EDF5', 'Cars chooser'], ['#8B3E64', '#F4E5EC', 'Mermaids chooser'],
  ['#245CA8', '#FDF8EC', 'tens on Cars board'], ['#A64C0A', '#FDF8EC', 'ones on Cars board'],
  ['#9C2B7A', '#F0F8F6', 'hundreds on Mermaids board'],
  ['#0A7081', '#F0F8F6', 'Mermaids top trail'], ['#8B3E64', '#F0F8F6', 'Mermaids bottom trail'],
  ['#926400', '#FDF8EC', 'Cars bottom trail'],
  ['#2F3E50', '#EAE6DA', 'operation switch (both operations, one ink)'],
  ['#17643F', '#FFF5DC', 'reward cheer'], ['#79500B', '#FFF5DC', 'idle unknown'],
  ['#FFFFFF', '#A64C0A', 'ones echo tile'], ['#FFFFFF', '#245CA8', 'tens echo tile'],
  ['#FFFFFF', '#9C2B7A', 'hundreds echo tile'], ['#FFFFFF', '#2F3E50', 'operator slate highlight'],
];
for (const [fg, bg, name] of pairs)
  ok(contrast(fg, bg) >= 4.5,
     `${name} contrast >= 4.5:1 (${contrast(fg, bg).toFixed(2)})`);

/* The armed submit's invitation (Matt, 2026-12-30 16:22:
 * when a selection stands that can be submitted, the
 * submit looks inviting — and the treatment is ONE shared
 * token, defined once, so changing it changes it
 * everywhere): a slow, soft pulse on the shared armed
 * face's green ring, defined once in this sheet and
 * carried BY REFERENCE on every surface whose submit can
 * stand armed — Count's pad Enter (cq-armed), Word's
 * Enter-✓ (wq-submit-ready), Shapes' ✓ (wq-submit-ready),
 * Count's decoding ✓ (shown only armed) and Arithmetic's
 * dialog confirm (:not(:disabled) — quest-keypad.js's one
 * derivation: never disabled, hidden exactly while no
 * submit is possible, so presence and pulse are one state).
 * A second copy of the definition anywhere fails here. */
{
  for (const f of fs.readdirSync(__dirname)) {
    if (!/\.(css|js|html)$/.test(f) || f.endsWith('.test.cjs')) continue;
    const text = read(f);
    ok(f === 'mathachoo-harmony.css' || !text.includes('wq-submit-pulse'),
       `${f}: the submit invitation pulse is never copied out of its one source`);
    if (f !== 'mathachoo-harmony.css')
      ok(!text.includes('@keyframes wq-submit-pulse'),
         `${f}: no second definition of the invitation pulse`);
  }
  ok((css.match(/@keyframes wq-submit-pulse/g) || []).length === 1,
     'the invitation pulse keyframes are defined exactly once, in harmony');
  const kf = /@keyframes wq-submit-pulse \{[^}]*\}[^}]*\}/.exec(css);
  ok(kf && (kf[0].match(/var\(--tap-edge\)/g) || []).length >= 2,
     'the invitation pulse keeps the ledge as its first shadow at both stops, over the glow');
  const ruleBody = (sel, fromEnd) => {
    const at = fromEnd ? css.lastIndexOf(sel) : css.indexOf(sel);
    return at === -1 ? '' : css.slice(at, css.indexOf('}', at));
  };
  for (const [surface, sel, fromEnd] of [
    ['Count pad Enter', '.cq-key-live.cq-key-act.cq-armed {', false],
    ['Word Enter-✓', '#wq-submit.wq-submit-ready {', false],
    ['Shapes ✓', '#sq-submit.wq-submit-ready {', false],
    /* The decoding ✓ shares its rule head with its own
     * border rule above; its pulse rule is the later one. */
    ['Count decoding ✓', '#cq-submit {', true],
    ['Arithmetic dialog confirm', '.keypad-key.confirm:not(:disabled) {', false],
  ])
    ok(ruleBody(sel, fromEnd).includes('animation:wq-submit-pulse 2.2s ease-in-out infinite'),
       `${surface}: the armed face carries the shared invitation pulse by reference`);
  const reduced = css.slice(css.lastIndexOf('@media (prefers-reduced-motion: reduce)'));
  for (const sel of ['#wq-submit.wq-submit-ready', '#sq-submit.wq-submit-ready',
    '.cq-key-live.cq-key-act.cq-armed', '#cq-submit', '.keypad-key.confirm:not(:disabled)'])
    ok(reduced.includes(sel) && reduced.includes('animation: none'),
       `reduced motion stills the invitation on ${sel} (the ring stands, still)`);
  ok(read('quest-keypad.js').includes("keypadOk.hidden = !(deps.getKeypadValue() !== '' && !deps.getConvergingGuess())"),
     'the dialog confirm’s presence is quest-keypad.js’s one derivation (hidden exactly while no submit is possible — empty entry or convergence in flight — and never disabled), so its pulse rides the very state that presents the key');
}

console.log(`Visual harmony passed: ${checks} checks (final cascade on active pages + privacy, Direction B actions, semantic place/operation colours, opaque lane match, tactile Explore preservation, reward exclusions, armed-submit invitation, contrast).`);
