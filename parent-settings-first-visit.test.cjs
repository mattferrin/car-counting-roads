/* Parental settings, restructured (Matt, 2026-12-27; tier labels
 * 2026-12-31): the panel leads with the no-wrong-way line, then
 * three tier sections — "Quick setup" (the age presets), "Custom
 * setup" (Games that are on, Numbers they'll see, What they'll
 * practise), then "Additional settings" with everything else in
 * its previous order — the same layout on every visit. The three
 * headings are treated as headings: one shared rule, larger than
 * the legends under them, the ink token for all three, a hairline
 * under each. "Custom setup" is big, so it starts COLLAPSED on
 * every visit: the section is a disclosure in the panel's own
 * dialect (a details whose summary is the heading, chevron and
 * all, like the panel's own summary) and a tap on the heading
 * opens it; nothing about the open/closed state is stored. The
 * other two sections are small and are never collapsible.
 * Independent answers no
 * longer claim extra rewards. On an environment's first-ever
 * visit the panel opens on its own once; closing it saves the
 * configuration as shown (the stored configuration is the marker)
 * and confirms where the settings live from then on. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const root = __dirname;
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };

const indexHtml = read('index.html');
const installHtml = read('install.html');

/* ---- static markup: sections, order, copy ---- */
{
  const intro = "There's no wrong way to play. Every tap is meant to be fun.";
  ok(indexHtml.includes(`<p class="parent-settings-intro">${intro}</p>`),
    'panel: header line above the settings, verbatim');
  const at = (s) => indexHtml.indexOf(s);
  ok(at('parent-settings-intro') < at('id="parent-age-heading"'),
    'panel: header line leads, before Quick setup');
  /* The header is a band, not a nested card: one full-bleed tinted
   * region at the top of the panel carrying both header lines. */
  ok(indexHtml.includes('<div class="parent-settings-header-band">' +
    `<p class="parent-settings-intro">${intro}</p>`),
    'panel: header band wraps the header line');
  ok(at('parent-settings-header-band') < at('parent-first-visit-note') &&
     at('parent-first-visit-note') < at('id="parent-age-heading"'),
    'panel: first-visit line lives inside the header band');
  const worldsCss = read('counting-worlds.css');
  const bandAt = worldsCss.indexOf('.parent-settings-header-band{');
  const bandRule = worldsCss.slice(bandAt, worldsCss.indexOf('}', bandAt));
  ok(bandRule.includes('background:') && !bandRule.includes('border') &&
     !bandRule.includes('border-radius') && !bandRule.includes('box-shadow'),
    'panel: header band is a tinted region — no border, radius or shadow');
  ok(!indexHtml.includes('parent-settings-header-card') &&
     !worldsCss.includes('parent-settings-header-card'),
    'panel: no header card remains');
  eq(indexHtml.match(/id="parent-age-heading">Quick setup</g).length, 1,
    'panel: one Quick setup heading, on the age section id');
  eq(indexHtml.match(/<summary class="parent-section-heading" id="parent-start-heading">/g).length, 1,
    'panel: the Custom setup heading is the summary of its section disclosure');
  eq(indexHtml.match(/parent-section-title">Custom setup</g).length, 1,
    'panel: one Custom setup heading text, inside the summary');
  eq(indexHtml.match(/id="parent-additional-heading">Additional settings</g).length, 1,
    'panel: one Additional settings heading');
  ok(!indexHtml.includes('Start here') && !/>Child's age</.test(indexHtml),
    'panel: the old tier headings are gone');
  const order = [
    'id="parent-age-heading"',
    'id="parent-start-heading"',
    "<legend>What they'll practise</legend>",
    '<legend>Games that are on</legend>',
    "<legend>Numbers they'll see</legend>",
    'id="parent-additional-heading"',
    '<legend>World</legend>',
    '<legend>Sound</legend>',
    '<legend>Help improve Mathachoo!</legend>',
    'id="parent-install-heading"',
    'parent-install-link'
  ];
  for (let i = 1; i < order.length; i++) {
    ok(at(order[i - 1]) !== -1 && at(order[i - 1]) < at(order[i]),
      `panel order: ${order[i - 1]} before ${order[i]}`);
  }
  ok(!/less important/i.test(indexHtml) && !/fine as they are/i.test(indexHtml),
    'panel: no less-important / fine-as-they-are section language');
  ok(indexHtml.includes('<strong>Solve</strong><small>Every move helps solve the problem.</small>'),
    'games: Solve leads with its game name and the restored pre-Words description');
  ok(indexHtml.includes('<strong>Explore</strong><small>Move, transfer, and cancel numbers freely.</small>'),
    'games: Explore leads with its game name and approved description');
  ok(!/guided challenges|free exploration/i.test(indexHtml),
    'games: former mode aliases stay out of page copy (terminology rule)');
  const modes = indexHtml.slice(at('parent-modes'), at('parent-range'));
  ok(modes.indexOf('data-game-row="solve"') < modes.indexOf('data-independent-answers') &&
     modes.indexOf('data-independent-answers') < modes.indexOf('data-game-row="explore"'),
    'games: independent answers stay nested between Solve and Explore');
  ok(read('parent-games.js').includes("setAttribute('data-game-toggle', game.id)"),
    'games: the per-game toggles are back (built by parent-games.js into the rows) ' +
    '— parents choose games as well as subjects');

  /* The copy fix: no extra-rewards claim for independent answers
   * anywhere user-facing. The description itself was generalised
   * (Matt, 2026-12-28) to one subject-neutral sentence — Solve is
   * now Numbers and Words, so the keypad/three-tries specifics of
   * the old maths-only wording no longer appear in it. */
  ok(!indexHtml.includes('extra rewards'),
    'copy fix: index.html has no extra-rewards claim');
  ok(indexHtml.includes('Children may enter an answer with or without looking first.'),
    'copy fix: generalised description present verbatim');
  for (const f of ['games.html', 'games.js', 'parent-settings.js', 'profiles.js']) {
    ok(!read(f).includes('extra rewards'), `copy fix: ${f} has no extra-rewards claim`);
  }

  /* The range explanation, plainest form (Matt, 2026-12-27): the
   * minimum bounds starting numbers only; the maximum bounds
   * starting numbers AND the answer. The copy claims exactly that
   * — answers never exceed the higher number, and nothing claims
   * they stay above the lower one. */
  ok(indexHtml.includes('<p data-range-explanation>Problems start between these two numbers. ' +
    'Answers stay at or below the higher one.</p>'),
    'range copy: the two plain lines, verbatim, in the range section');
  ok(!indexHtml.includes('Solve starts with both numbers in this range'),
    'range copy: the old Solve/Explore explanation is gone');
}

/* ---- sections are the only cards; install is a plain footer ---- */
{
  const worldsCss = read('counting-worlds.css');
  const rule = (sel) => {
    const i = worldsCss.indexOf(sel + '{');
    return i === -1 ? '' : worldsCss.slice(i, worldsCss.indexOf('}', i));
  };
  ok(rule('.parent-section-age').includes('background:#fff'),
    'sections: Quick setup is a white card on the panel surface');
  ok(rule('.parent-section-start').includes('background:#fff'),
    'sections: Custom setup is a white card on the panel surface');
  ok(rule('.parent-section-additional').includes('background:#fff'),
    'sections: Additional settings is a white card on the panel surface');
  /* The tier headings are treated as headings (Matt, 2026-12-31):
   * one shared rule, 19px — above the 17px legends under them,
   * below the 20px panel title — sentence case, the ink token
   * for all three, a hairline in the line token under each, and
   * a uniform gap to the first control in every section. No
   * per-section colour override may come back. */
  const headingRule = rule('.parent-section-heading');
  for (const spec of ['font-size:19px', 'line-height:1.25',
      'font-weight:800', 'letter-spacing:-.2px',
      'color:var(--mh-ink)', 'margin:0 0 12px', 'padding:0 0 10px',
      'border-bottom:1px solid var(--mh-line)']) {
    ok(headingRule.includes(spec), `tier headings: the shared rule carries ${spec}`);
  }
  ok(!headingRule.includes('text-transform') &&
     !headingRule.includes('var(--mh-muted)'),
    'tier headings: no all-caps, no muted colour in the shared rule');
  ok(!worldsCss.includes('.parent-section-age .parent-section-heading') &&
     !worldsCss.includes('.parent-section-start .parent-section-heading'),
    'tier headings: no per-section colour override remains');
  ok(rule('.parent-section').includes('margin:28px 0 0'),
    'tier headings: 28px between section cards');
  for (const sel of ['.parent-section-age', '.parent-section-start',
      '.parent-section-additional']) {
    ok(rule(sel).includes('padding:16px 16px 16px'),
      `tier headings: ${sel} card padding is 16px`);
  }
  ok(rule('.parent-age-line').includes('margin:0 0 10px'),
    'tier headings: Quick setup gap to the age line is the heading rule alone');
  ok(rule('.parent-section-start fieldset:first-of-type').includes('margin-top:0'),
    'tier headings: Custom setup first group adds no extra top margin');
  ok(rule('.parent-section-additional fieldset:first-of-type').includes('margin-top:0'),
    'tier headings: Additional settings first group adds no extra top margin');
  /* Custom setup starts collapsed (Matt, 2026-12-31): the
   * section is a details in the panel's own disclosure dialect —
   * its summary IS the tier heading, chevron included, exactly
   * like the panel's own summary — with no open attribute in the
   * markup and nothing stored about the state, so every visit
   * opens with it closed. The other two sections stay plain
   * sections: no details, no summary, never collapsible. */
  eq(indexHtml.match(/<details class="parent-section parent-section-start">/g).length, 1,
    'collapse: Custom setup section is a details disclosure');
  ok(!/<details class="parent-section parent-section-start"[^>]*\sopen[\s>]/.test(indexHtml),
    'collapse: no open attribute — Custom setup starts closed');
  ok(indexHtml.includes('<section class="parent-section parent-section-age"') &&
     indexHtml.includes('<section class="parent-section parent-section-additional"'),
    'collapse: Quick setup and Additional settings stay plain sections');
  eq(indexHtml.match(/parent-section-chevron/g).length, 1,
    'collapse: exactly one section chevron, on the Custom summary');
  const summaryRule = rule('.parent-section-start summary.parent-section-heading');
  for (const spec of ['display:flex', 'align-items:center',
      'cursor:pointer', 'list-style:none', 'position:relative',
      'padding-right:42px']) {
    ok(summaryRule.includes(spec), `collapse: the summary carries ${spec}`);
  }
  ok(worldsCss.includes('.parent-section-start summary::-webkit-details-marker{display:none}'),
    'collapse: the summary marker is hidden, like the panel summary');
  /* The chevron rides ON the heading, never IN its measure
   * (Matt, 2027-01-01, on his device screenshot): in flow, the
   * 30px circle stretched the heading row past its neighbours'.
   * It sits absolutely, centred on the heading's text line, so
   * the heading measures exactly like Quick setup's and
   * Additional settings' — open or closed — and never jumps
   * between the two states. */
  const chevronRule = rule('.parent-section-chevron');
  for (const spec of ['border-radius:50%', 'display:grid',
      'place-items:center', 'box-shadow:var(--tap-shadow)',
      'transition:transform .2s ease', 'position:absolute',
      'right:0', 'top:12px', 'transform:translateY(-50%)']) {
    ok(chevronRule.includes(spec),
      `collapse: the chevron mirrors the panel chevron (${spec})`);
  }
  ok(!chevronRule.includes('margin-left:auto'),
    'collapse: the chevron is out of flow — no auto margin pushing it in the row');
  ok(rule('.parent-section-chevron::before').includes('transform:rotate(45deg)'),
    'collapse: the chevron glyph is the panel chevron glyph');
  ok(worldsCss.includes('.parent-section-start[open ] .parent-section-chevron{transform:translateY(-50%) rotate(180deg)}'),
    'collapse: the chevron turns when the section opens, like the panel chevron, without leaving the text line');
  ok(worldsCss.includes('.parent-section-start summary:active .parent-section-chevron{box-shadow:var(--tap-edge-pressed)}'),
    'collapse: the chevron presses like the panel chevron');
  ok(rule('.parent-section-start summary:focus-visible').includes('outline:3px solid var(--mh-focus)'),
    'collapse: the summary focus ring matches the panel summary');
  /* Closed, the heading is a plain bar (Matt, 2027-01-01): the
   * shared hairline separates a heading from the controls under
   * it, so while those controls are hidden the line and its
   * padding go too — nothing dangles under the bar. Open, the
   * base heading rule restores both untouched. */
  const closedHeading = rule('.parent-section-start:not([open]) .parent-section-heading');
  for (const spec of ['margin-bottom:0', 'padding-bottom:0',
      'border-bottom:0']) {
    ok(closedHeading.includes(spec),
      `collapse: closed, the heading drops ${spec} — a clean bar`);
  }
  /* The closed bar must also not inherit the PANEL summary's
   * height (Matt, 2027-01-01, second screenshot round): the
   * panel's own summary is a 56px header row, and a descendant
   * selector (.parent-settings summary) silently handed that
   * min-height and padding to the section's summary too, so
   * the closed card measured ~90px against the neighbours'
   * ~35px heading rows. Every panel-summary rule in this sheet
   * is scoped to the panel's own direct summary; the section
   * summary keeps only the shared heading rule and its own. */
  ok(!/\.parent-settings(?::not\(\[open\]\))?\s+summary/.test(worldsCss),
    'bar height: no descendant panel-summary rule reaches the section summary');
  ok(rule('.parent-settings > summary').includes('min-height:56px'),
    'bar height: the 56px header row belongs to the panel\u2019s own summary only');
  ok(read('mathachoo-harmony.css').includes('.parent-section-chevron'),
    'collapse: the harmony sheet themes the section chevron with the panel chevron');
  /* Install: last element in the panel, below the done line, a
   * plain footer block — no card treatment of its own. */
  const at = (s) => indexHtml.indexOf(s);
  ok(at('parent-section-additional') < at('parent-settings-done') &&
     at('parent-settings-done') < at('parent-install-footer'),
    'install footer: sits below every setting and the done line');
  const footer = indexHtml.slice(at('parent-install-footer'), indexHtml.lastIndexOf('</details>'));
  ok(!footer.includes('<section'), 'install footer: not a card/section block');
  ok(footer.includes('id="parent-install-heading">Install Mathachoo!</h2>'),
    'install footer: heading verbatim');
  ok(footer.includes('On your Home Screen it opens like an app.'),
    'install footer: the one line, verbatim');
  ok(footer.includes('<p class="parent-install-link"><a href="install.html">Install Mathachoo!</a></p>'),
    'install footer: the install link, unchanged');
  ok(!rule('.parent-install-footer').includes('background') &&
     !rule('.parent-install-footer').includes('border'),
    'install footer: no background or border of its own');
  ok(worldsCss.includes('.parent-install-link,.parent-install-footer{display:none}'),
    'install footer: hidden in standalone display modes');
  /* Seasonal clock: a dev preview tool, never a parent control.
   * The panel must not carry it — the assembler no longer injects
   * it into the landing page at all — while the dev-config page
   * itself keeps working. */
  ok(!indexHtml.includes('Seasonal clock') && !indexHtml.includes('dev-config.html'),
    'seasonal: no Seasonal clock anywhere in the landing page');
  ok(!read('scripts/assemble-pages.cjs').includes('Seasonal clock'),
    'seasonal: the assembler no longer injects it into the panel');
  ok(fs.existsSync(path.join(root, 'scripts', 'seasonal', 'dev-config.html')),
    'seasonal: the dev-config preview page itself remains');
}

/* ---- install page: the one line, and nothing about settings ---- */
{
  const line = "There's no wrong way to play.";
  eq(installHtml.split(line).length - 1, 1, 'install: the line appears exactly once');
  ok(installHtml.indexOf(line) < installHtml.indexOf('Put Mathachoo! on your Home Screen'),
    'install: the line sits before Put Mathachoo! on your Home Screen');
  ok(!/first time/i.test(installHtml),
    'install: no first-time settings note');
}

/* ---- behaviour: first visit, exactly once ---- */
function boot(envPath, seed) {
  const dom = new JSDOM(indexHtml, {
    url: `https://example.test${envPath}/index.html`,
    runScripts: 'dangerously',
    beforeParse(window) { if (seed) seed(window); }
  });
  const w = dom.window;
  for (const f of ['theme-switch.js', 'profiles.js', 'quest-range.js', 'dual-range.js', 'parent-settings.js']) {
    w.eval(read(f));
  }
  return dom;
}
const tick = () => new Promise((r) => setTimeout(r, 10));

async function firstVisitScenario() {
  const dom = boot('/test');
  const w = dom.window;
  const d = w.document;
  const settings = d.querySelector('.parent-settings');
  eq(settings.open, true, 'first visit: panel opens on its own');
  eq(settings.dataset.firstVisit, 'true', 'first visit: flagged on the panel');
  eq(d.querySelector('.parent-first-visit-note').hidden, false,
    'first visit: the first-time line shows');
  eq(d.querySelector('.parent-first-visit-confirmation').hidden, true,
    'first visit: no confirmation before closing');
  eq(w.localStorage.getItem('quest-config:/test/:default'), null,
    'first visit: nothing stored before the parent closes');
  d.querySelector('.parent-settings summary').click();
  await tick();
  eq(settings.open, false, 'first visit: summary click closes the panel');
  const savedRaw = w.localStorage.getItem('quest-config:/test/:default');
  ok(savedRaw, 'first visit: closing stored the configuration as shown');
  const saved = JSON.parse(savedRaw);
  eq(saved.version, 2, 'first visit: stored config is the normal v2 shape');
  assert.deepEqual(saved.range, { lower: 0, upper: 20 }); checks++;
  eq(saved.independentAnswers, true, 'first visit: defaults unchanged by the marker save');
  const confirmation = d.querySelector('.parent-first-visit-confirmation');
  eq(confirmation.hidden, false, 'first visit: confirmation shows after closing');
  eq(confirmation.textContent,
    "Saved. This won't open on its own again. Next time, find this under Parental settings in the top menu.",
    'first visit: confirmation wording');
  eq(d.querySelector('.parent-first-visit-note').hidden, true,
    'first visit: the first-time line hides again on close');
  dom.window.close();
  return savedRaw;
}

async function secondVisitScenario(savedRaw) {
  const dom = boot('/test', (w) => {
    w.localStorage.setItem('quest-config:/test/:default', savedRaw);
  });
  const d = dom.window.document;
  const settings = d.querySelector('.parent-settings');
  eq(settings.open, false, 'second visit: panel stays closed');
  eq(settings.dataset.firstVisit, undefined, 'second visit: no first-visit flag');
  eq(d.querySelector('.parent-first-visit-note').hidden, true,
    'second visit: first-time line stays hidden');
  settings.open = true;
  d.querySelector('.parent-settings summary').click();
  await tick();
  eq(settings.open, false, 'second visit: manual close works');
  eq(d.querySelector('.parent-first-visit-confirmation').hidden, true,
    'second visit: manual close shows no confirmation');
  dom.window.close();
}

async function existingConfigScenario() {
  const existing = JSON.stringify({
    version: 2,
    operations: { addition: true, cancellation: false },
    modes: { guided: true, free: true },
    independentAnswers: false, soundAllowed: false, theme: 'mermaids',
    range: { lower: 5, upper: 30 }
  });
  const dom = boot('', (w) => {
    w.localStorage.setItem('quest-config:/:default', existing);
  });
  const d = dom.window.document;
  eq(d.querySelector('.parent-settings').open, false,
    'existing config: no auto-open');
  eq(d.querySelector('[data-range-output="upper"]').textContent, '30',
    'existing config: stored range renders');
  eq(d.querySelector('[data-independent-answers]').checked, false,
    'existing config: stored independent-answers choice renders');
  eq(d.querySelector('[data-operation="cancellation"]').checked, false,
    'existing config: stored operations render');
  dom.window.close();
}

async function adoptedConfigScenario() {
  const legacy = JSON.stringify({
    version: 2,
    operations: { addition: true, cancellation: true },
    modes: { guided: true, free: true },
    independentAnswers: true, soundAllowed: true, theme: 'cars',
    range: { lower: 2, upper: 20 }
  });
  const dom = boot('', (w) => {
    w.localStorage.setItem('quest-config:/aliya/:aliya', legacy);
  });
  const d = dom.window.document;
  eq(d.querySelector('.parent-settings').open, false,
    'adopted config: no auto-open');
  eq(d.querySelector('.parent-settings').dataset.firstVisit, undefined,
    'adopted config: no first-visit flag');
  dom.window.close();
}

async function resolutionScenario() {
  const differing = JSON.stringify({
    quest: { addition: true, cancellation: false },
    play: { addition: false, cancellation: true }
  });
  const dom = boot('/test', (w) => {
    w.localStorage.setItem('quest-config:/test/:default', differing);
  });
  const d = dom.window.document;
  const settings = d.querySelector('.parent-settings');
  eq(settings.open, true, 'resolution: panel opens as before');
  eq(settings.dataset.firstVisit, undefined, 'resolution: no first-visit flag');
  eq(d.querySelector('.parent-first-visit-note').hidden, true,
    'resolution: first-time line stays hidden');
  dom.window.close();
}

/* Custom setup collapse: closed at first render on a fresh
 * visit AND on a returning visit (nothing stored about it), the
 * other two sections plain and open, and the summary toggles it
 * both ways — the activation a tap or a keyboard Enter/Space on
 * the summary produces. */
async function customCollapseScenario() {
  const dom = boot('/test');
  const d = dom.window.document;
  const custom = d.querySelector('.parent-section-start');
  eq(custom.tagName, 'DETAILS', 'collapse: the Custom section is a details');
  eq(custom.open, false, 'collapse: Custom setup starts closed on a first visit');
  eq(d.querySelector('.parent-section-age').tagName, 'SECTION',
    'collapse: Quick setup stays a plain section');
  eq(d.querySelector('.parent-section-additional').tagName, 'SECTION',
    'collapse: Additional settings stays a plain section');
  const summary = custom.querySelector('summary');
  summary.click();
  eq(custom.open, true, 'collapse: activating the heading opens Custom setup');
  summary.click();
  eq(custom.open, false, 'collapse: activating it again closes Custom setup');
  dom.window.close();
  const existing = JSON.stringify({
    version: 2,
    operations: { addition: true, cancellation: false },
    modes: { guided: true, free: true },
    independentAnswers: false, soundAllowed: false, theme: 'mermaids',
    range: { lower: 5, upper: 30 }
  });
  const dom2 = boot('/test', (w) => {
    w.localStorage.setItem('quest-config:/test/:default', existing);
  });
  eq(dom2.window.document.querySelector('.parent-section-start').open, false,
    'collapse: Custom setup starts closed on a returning visit too');
  dom2.window.close();
}

async function installVisibilityScenarios() {
  const browser = boot('/test');
  const footerInBrowser = browser.window.document.querySelector('.parent-install-footer');
  ok(footerInBrowser, 'install visibility: footer exists in a browser');
  eq(footerInBrowser.hidden, false,
    'install visibility: footer renders in a browser');
  browser.window.close();
  const standalone = boot('/test', (w) => {
    Object.defineProperty(w.navigator, 'standalone',
      { value: true, configurable: true });
  });
  eq(standalone.window.document.querySelector('.parent-install-footer').hidden, true,
    'install visibility: footer never renders when running standalone');
  standalone.window.close();
}

async function main() {
  await installVisibilityScenarios();
  const savedRaw = await firstVisitScenario();
  await secondVisitScenario(savedRaw);
  await existingConfigScenario();
  await adoptedConfigScenario();
  await resolutionScenario();
  await customCollapseScenario();

  console.log(`parent-settings-first-visit.test.cjs: ${checks} checks passed`);
}

main().catch((e) => { console.error(e); process.exit(1); });
