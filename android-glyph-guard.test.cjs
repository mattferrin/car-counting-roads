'use strict';
/* Android glyph guard: UI symbols must be Little Treasures artwork,
 * never OS-font glyphs. Some phone fonts (notably Android's) lack or
 * redraw these codepoints — the keypad ⌫ arrived broken on Android
 * while rendering fine on iPhone — so the six glyphs from the
 * 2026-12-27 Android audit are banned from rendered UI source:
 *   U+232B ⌫  U+26A1 ⚡  U+22EF ⋯  U+21BB ↻
 *   U+2190 ←  U+2191 ↑  U+2192 →  U+2193 ↓ (as rendered UI text)
 * Literal characters, \uXXXX escapes, CSS \XXXX escapes and HTML
 * numeric entities all count. Mathematical operators (+ − × ÷ =),
 * digits and ordinary punctuation are text and stay text.
 *
 * Scope mirrors the little-treasures emoji audit: root .js/.html/.css
 * source, comments stripped, test suites and the generated sprite
 * scripts excluded (their artwork comes from art/little-treasures/).
 *
 * Declared exemptions: prose typography where an arrow is sentence
 * punctuation rather than an icon, plus the Power of Ten fusion
 * equation's text fallback for when its custom arrow artwork is
 * unavailable. Each exemption names its
 * file, its codepoint and a marker that must appear on the hit line
 * or just above it; an exemption whose marker matches nothing fails
 * here, so the list cannot silently outlive its reason. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

const BANNED = [
  ['\u232b', '232b'], ['\u26a1', '26a1'], ['\u22ef', '22ef'],
  ['\u21bb', '21bb'], ['\u2190', '2190'], ['\u2191', '2191'],
  ['\u2192', '2192'], ['\u2193', '2193']
];
const DECIMAL = { '232b': 9003, '26a1': 9889, '22ef': 8943, '21bb': 8635,
  '2190': 8592, '2191': 8593, '2192': 8594, '2193': 8595 };

const EXEMPTIONS = [
  { file: 'counting-plan.js', hex: '2192', markers: ['Counting by '],
    reason: 'spoken-caption sentence separator: captions are sentences ' +
      '(read aloud, format pinned by counting-plan.test.cjs), not icons' },
  { file: 'install.js', hex: '2192', markers: ['Add to Dock', 'Add page to', 'App Pinning'],
    reason: 'menu-path separator in adult prose instructions ' +
      '(File → Add to Dock; the Fire tablet Settings → App Pinning ' +
      'path), typography rather than an icon' },
  { file: 'power-of-ten.js', hex: '2192', markers: ['equationText'],
    reason: 'incomplete-equation text fallback in the fusion equation: ' +
      'used only when the controls/arrow-right artwork is unavailable' },
  { file: 'word-quest-settings.js', hex: '2192', markers: ['Sounds →'],
    reason: 'adult settings heading typography: the approved ' +
      'Sounds → Letters (encoding) label — the arrow is the label\u2019s ' +
      'punctuation, not an icon or control' },
  { file: 'word-quest-settings.js', hex: '2192', markers: ['Letters →'],
    reason: 'adult settings heading typography: the approved ' +
      'Letters → Sounds (decoding) label — the same directional ' +
      'label family as its encoding inverse, punctuation not icon' },
  { file: 'counting-settings-ui.js', hex: '2192', markers: ['Number →'],
    reason: 'adult settings heading typography: the approved ' +
      'Number → <World> (decoding) label, built from the theme ' +
      'vocabulary — the same directional label family as its ' +
      'encoding inverse, punctuation not icon' }
,
  { file: 'shapes-settings-ui.js', hex: '2192', markers: ['Shape →'],
    reason: 'adult settings heading typography: the Shapes ' +
      'Shape → Name (find-name) label — the same directional ' +
      'label family as its find-shape inverse, punctuation not icon' },
  { file: 'shapes-settings-ui.js', hex: '2192', markers: ['Name →'],
    reason: 'adult settings heading typography: the Shapes ' +
      'Name → Shape (find-shape) label — the same directional ' +
      'label family as the Words pair, punctuation not icon' },
  { file: 'counting-settings-ui.js', hex: '2192', markers: [' → Number'],
    reason: 'adult settings heading typography: the approved ' +
      '<World> → Number (encoding) label, built from the theme ' +
      'vocabulary — the same directional label family as the ' +
      'Words pair, punctuation not icon' }
];

function stripComments(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/<!--[\s\S]*?-->/g, '');
}

function hitsIn(line, isCss) {
  const found = [];
  for (const [ch, hex] of BANNED) {
    if (line.includes(ch) ||
        new RegExp('\\\\u\\{?' + hex + '\\}?', 'i').test(line) ||
        new RegExp('&#x?' + hex + ';', 'i').test(line) ||
        new RegExp('&#' + DECIMAL[hex] + ';').test(line) ||
        (isCss && new RegExp('\\\\' + hex + '(?![0-9a-f])', 'i').test(line))) {
      found.push(hex);
    }
  }
  return found;
}

let checks = 0;
const exemptionUse = EXEMPTIONS.map(() => 0);
for (const file of fs.readdirSync(root)) {
  if (!/\.(js|html|css)$/.test(file) || file.endsWith('.test.cjs') ||
      file.startsWith('little-treasures-') &&
        file !== 'little-treasures-registry.js') continue;
  const lines = stripComments(read(file)).split('\n');
  lines.forEach((line, i) => {
    for (const hex of hitsIn(line, file.endsWith('.css'))) {
      const at = EXEMPTIONS.findIndex(e => e.file === file &&
        e.hex === hex && e.markers.some(m =>
          line.includes(m) ||
          (lines[i - 1] || '').includes(m) ||
          (lines[i - 2] || '').includes(m)));
      assert(at !== -1,
        file + ':' + (i + 1) + ' renders banned OS-font glyph U+' +
        hex.toUpperCase() + ' — use the Little Treasures artwork ' +
        '(art/little-treasures/controls/) or declare an exemption ' +
        'with its reason in android-glyph-guard.test.cjs');
      exemptionUse[at]++;
      checks++;
    }
  });
  checks++;
}
EXEMPTIONS.forEach((e, i) => {
  assert(exemptionUse[i] > 0,
    'stale exemption matches nothing: ' + e.file + ' U+' +
    e.hex.toUpperCase() + ' (' + e.reason + ')');
  checks++;
});

console.log('android glyph guard: ' + checks + ' checks passed — ' +
  'no OS-font glyphs in rendered UI source');
