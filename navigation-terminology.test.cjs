'use strict';
/* Terminology + privacy-navigation contract: parents and children see
 * exactly Solve / Explore (internal Quest / Free Play identifiers,
 * storage keys and telemetry IDs are untouched), and the privacy
 * notice returns only to an allowlisted same-directory page. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = f => fs.readFileSync(__dirname + '/' + f, 'utf8');
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

/* Exact mode labels and descriptions, picker and Grown-ups alike. */
const index = read('index.html');
ok(index.includes('<strong>Solve</strong><small>Every move helps solve the problem.</small>'),
   'index: Solve label + description');
ok(index.includes('<strong>Explore</strong><small>Move, transfer, and cancel numbers freely.</small>'),
   'index: Explore label + description');
ok(index.includes('Solve starts with both numbers in this range. In Explore, each side can hold 0 up to the upper number.'),
   'index: starting-numbers explanation');
ok(index.includes('across Solve and Explore'), 'index: migration explanation');
ok(index.includes('Parental settings') && !index.includes('For grown-ups'),
   'index: Parental settings wording, no For grown-ups');
const games = read('games.html');
ok(games.includes('<h2>Solve</h2><p>Every move helps solve the problem.</p>'),
   'games: Solve card matches Grown-ups');
ok(games.includes('<h2>Explore</h2><p>Move, transfer, and cancel numbers freely.</p>'),
   'games: Explore card matches Grown-ups');
const settings = read('parent-settings.js');
for (const s of ["'Explore numbers: 0 to '", "'Before: Solve offered '",
                 "'; Explore offered '",
                 'apply to Solve and Explore.'])
  ok(settings.includes(s), 'parent-settings: ' + s);

/* No former mode alias remains where a human sees or hears it.
 * (Comments, filenames, data attributes and internal identifiers in
 * other files are deliberately not scanned.) */
for (const f of ['index.html', 'games.html', 'privacy.html', 'install.html',
                 'addition-quest.html', 'cancellation-quest.html',
                 'free-play.html', 'addition-play.html',
                 'cancellation-garage.html'])
  ok(!/guided challenges|free exploration|free play|addition play|subtraction play/i.test(read(f)),
     f + ': no former mode alias in page copy');
ok(!read('game.js').includes('Addition Play —') &&
   read('game.js').includes("doc.title='Addition Explore — Mathachoo!';") &&
   read('game.js').includes("+' · Addition Explore'"),
   'game.js: runtime title/world-line say Addition Explore');
ok(read('cancellation-garage.js').includes("+' · Subtraction Explore'"),
   'cancellation-garage.js: runtime world-line says Subtraction Explore');
ok(read('addition-play.html').includes('<title>Addition Explore — Mathachoo!</title>'),
   'addition-play: title');
ok(read('cancellation-garage.html').includes('<title>Subtraction Explore — Mathachoo!</title>') &&
   read('cancellation-garage.html').includes('Explore positive and negative differences.'),
   'cancellation-garage: title + description');
const privacy = read('privacy.html');
ok(privacy.includes('a problem started or completed') &&
   !privacy.includes('a quest started'),
   'privacy: generic event example');

/* Every privacy link carries its explicit return destination:
 * landing/install return to themselves, picker and gameplay
 * (including unified Explore and the legacy pages) to the picker. */
const links = {
  'index.html': ['index.html', 'index.html'],
  'install.html': ['install.html'],
  'games.html': ['games.html'],
  'addition-quest.html': ['games.html'],
  'cancellation-quest.html': ['games.html'],
  'free-play.html': ['games.html'],
  'addition-play.html': ['games.html'],
  'cancellation-garage.html': ['games.html'],
};
for (const [page, targets] of Object.entries(links)) {
  const found = [...read(page).matchAll(/href="privacy\.html\?return=([a-z]+\.html)"/g)]
    .map(m => m[1]);
  assert.deepEqual(found, targets, page + ': privacy return targets');
  checks++;
  ok(!read(page).includes('href="privacy.html"'),
     page + ': no bare privacy link');
}

/* Privacy page: top Back above the heading plus the bottom return,
 * both defaulting to index.html with no JS. */
const backAt = privacy.indexOf('class="privacy-return"');
ok(backAt !== -1 && backAt < privacy.indexOf('<h1>'),
   'privacy: Back link above heading');
ok(privacy.includes('<span aria-hidden="true">←</span> Back'),
   'privacy: Back label with decorative arrow');
ok((privacy.match(/data-privacy-return href="index\.html"/g) || []).length === 2,
   'privacy: top and bottom returns default to index.html (no-JS safe)');
ok((privacy.match(/> Back<\/a>/g) || []).length === 2,
   'privacy: top and bottom Back returns retained');
const harmony = read('mathachoo-harmony.css');
ok(/\.privacy-return \{[^}]*min-height:44px/.test(harmony),
   'harmony: Back target at least 44px');
ok(harmony.includes('body:has(> main:not(.page)) :is(a,input):focus-visible'),
   'harmony: privacy focus ring covers Back');

/* Return routing: run the page's own inline script against stubs.
 * Only the three allowlisted same-directory pages are honoured;
 * anything else (external, traversal, unknown, absent) keeps the
 * index.html default — no open redirect, no environment escape. */
const script = [...privacy.matchAll(/<script>([\s\S]*?)<\/script>/g)]
  .map(m => m[1]).find(s => s.includes('data-privacy-return'));
ok(script, 'privacy: inline return-routing script present');
function route(search) {
  const links2 = [0, 1].map(() => ({
    href: 'index.html',
    setAttribute(name, value) { if (name === 'href') this.href = value; },
  }));
  vm.runInNewContext(script, {
    location: { search },
    URLSearchParams,
    document: { querySelectorAll: () => links2 },
  });
  return links2.map(l => l.href);
}
for (const target of ['index.html', 'games.html', 'install.html'])
  assert.deepEqual(route('?return=' + target), [target, target],
    'route: allowlisted ' + target), checks++;
for (const bad of ['', '?return=', '?return=privacy.html',
                   '?return=https://evil.example/', '?return=//evil.example',
                   '?return=../index.html', '?return=/test/games.html',
                   '?return=games.html%3Fx%3D1', '?return=GAMES.HTML',
                   '?other=games.html'])
  assert.deepEqual(route(bad), ['index.html', 'index.html'],
    'route: fallback for ' + JSON.stringify(bad)), checks++;

console.log(`Navigation terminology passed: Solve/Explore labels, privacy Back + allowlisted returns (${checks}/${checks}).`);
