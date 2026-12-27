/* Parental settings, restructured (Matt, 2026-12-27): the panel
 * leads with the no-wrong-way line, then a "Start here" section
 * (Games that are on, Numbers they'll see, What they'll practise),
 * then "Additional settings" with everything else in its previous
 * order — the same layout on every visit. Independent answers no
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
  ok(at('parent-settings-intro') < at('id="parent-start-heading"'),
    'panel: header line leads, before Start here');
  eq(indexHtml.match(/id="parent-start-heading">Start here</g).length, 1,
    'panel: one Start here heading');
  eq(indexHtml.match(/id="parent-additional-heading">Additional settings</g).length, 1,
    'panel: one Additional settings heading');
  const order = [
    'id="parent-start-heading"',
    '<legend>Games that are on</legend>',
    "<legend>Numbers they'll see</legend>",
    "<legend>What they'll practise</legend>",
    'id="parent-additional-heading"',
    '<legend>World</legend>',
    '<legend>Sound</legend>',
    '<legend>Help improve Mathachoo!</legend>',
    '<!--seasonal-nav-->',
    'parent-install-link'
  ];
  for (let i = 1; i < order.length; i++) {
    ok(at(order[i - 1]) !== -1 && at(order[i - 1]) < at(order[i]),
      `panel order: ${order[i - 1]} before ${order[i]}`);
  }
  ok(!/less important/i.test(indexHtml) && !/fine as they are/i.test(indexHtml),
    'panel: no less-important / fine-as-they-are section language');
  ok(indexHtml.includes('<strong>Solve</strong><small>Every move helps solve the problem.</small>'),
    'games: Solve leads with its game name and approved description');
  ok(indexHtml.includes('<strong>Explore</strong><small>Move, transfer, and cancel numbers freely.</small>'),
    'games: Explore leads with its game name and approved description');
  ok(!/guided challenges|free exploration/i.test(indexHtml),
    'games: former mode aliases stay out of page copy (terminology rule)');
  const modes = indexHtml.slice(at('parent-modes'), at('parent-range'));
  ok(modes.indexOf('data-mode="guided"') < modes.indexOf('data-independent-answers') &&
     modes.indexOf('data-independent-answers') < modes.indexOf('data-mode="free"'),
    'games: independent answers stay nested between Solve and Explore');

  /* The copy fix: no extra-rewards claim for independent answers
   * anywhere user-facing, and the replacement keeps its three
   * facts (keypad, three tries, back to moving and counting). */
  ok(!indexHtml.includes('extra rewards'),
    'copy fix: index.html has no extra-rewards claim');
  ok(indexHtml.includes('Children may enter an answer on a keypad. ' +
    'Three tries, then they go back to moving and counting, and can try again.'),
    'copy fix: replacement description present verbatim');
  for (const f of ['games.html', 'games.js', 'parent-settings.js', 'profiles.js']) {
    ok(!read(f).includes('extra rewards'), `copy fix: ${f} has no extra-rewards claim`);
  }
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
  for (const f of ['theme-switch.js', 'profiles.js', 'quest-range.js', 'parent-settings.js']) {
    w.eval(read(f));
  }
  return dom;
}
const tick = () => new Promise((r) => setTimeout(r, 10));

async function main() {
  /* First visit (test env, empty storage): auto-open, first-visit
   * line shown, and closing saves the shown configuration and
   * shows the confirmation outside the panel. */
  let savedRaw;
  {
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
    savedRaw = w.localStorage.getItem('quest-config:/test/:default');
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
  }

  /* Second visit (the stored configuration from the first):
   * no auto-open, no first-visit lines, and a manual open/close
   * shows no confirmation. */
  {
    const dom = boot('/test', (w) => {
      w.localStorage.setItem('quest-config:/test/:default', savedRaw);
    });
    const w = dom.window;
    const d = w.document;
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

  /* An existing stored configuration (production env) loads
   * exactly as before and is never treated as a first visit. */
  {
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

  /* A retired kid-environment configuration is adopted, not a
   * first visit: no auto-open, no first-visit flag. */
  {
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

  /* The legacy resolution draft still opens the panel through its
   * own flow, without the first-visit treatment. */
  {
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

  console.log(`parent-settings-first-visit.test.cjs: ${checks} checks passed`);
}

main().catch((e) => { console.error(e); process.exit(1); });
