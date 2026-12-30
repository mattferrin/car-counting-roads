'use strict';
/* The Solve card's subtitle (games.html + games.js +
 * solve-session.js), split from unified-solve.test.cjs at
 * the size cap: the picker subtitle is composed by the
 * capability registry from the actually-enabled subjects —
 * "Puzzles with {list}." over the enabled subjects' plain
 * nouns, Oxford-joined (Matt, 2026-12-30) — from the ONE
 * derivation (SolveSession.enabledSubjectMeta) the Settings
 * Games-list Solve description reads its titles from.
 * Pins:
 *  - the composition, exactly: the four adopted worked
 *    examples (all on; Shapes off; Numbers+Words; Words
 *    only), two further subsets beyond them (a two-item and
 *    a three-item subset), the single-subject and empty
 *    cases, and the derivation's registry order;
 *  - the negative control, standing: the line VARIES with
 *    the enabled subjects — a fixed string in place of the
 *    derivation fails every case but one (demonstrated at
 *    build time: the fixed all-on string failed first at
 *    "subtitle: Shapes off", suite exit 1);
 *  - the source: one subtitle seat, in Explore's seat on
 *    the card, and no subtitle copy in the page or the
 *    picker wiring — the registry composes it alone;
 *  - the picker end to end, through the shared boot: the
 *    rendered line for eight configurations.
 * Run: NODE_PATH=<jsdom> node solve-subtitle.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => {
  assert.deepEqual(JSON.parse(JSON.stringify(a)), b, m); checks++;
};
const ok = (v, m) => { assert.ok(v, m); checks++; };

const SS = require('./solve-session.js');
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const { boot, visibleCards, solveSubtitleEl, html } =
  require('./test-helpers/games-picker-harness.cjs');
const line = (doc) => solveSubtitleEl(doc).textContent;

/* ---- the composition, from the derivation alone ---- */
{
  eq(SS.solveSubtitle({ arithmetic: true, counting: true, words: true, shapes: true }),
    'Puzzles with numbers, counting, words, and shapes.',
    'subtitle: all on — the full line');
  eq(SS.solveSubtitle({ arithmetic: true, counting: true, words: true, shapes: false }),
    'Puzzles with numbers, counting, and words.',
    'subtitle: Shapes off — the list shrinks, the sentence stands');
  eq(SS.solveSubtitle({ arithmetic: true, counting: false, words: true, shapes: false }),
    'Puzzles with numbers and words.', 'subtitle: Numbers and Words only');
  eq(SS.solveSubtitle({ arithmetic: false, counting: false, words: true, shapes: false }),
    'Puzzles with words.', 'subtitle: Words only — one item, plain');
  eq(SS.solveSubtitle({ arithmetic: false, counting: true, words: false, shapes: true }),
    'Puzzles with counting and shapes.',
    'subtitle: Counting and Shapes — a two-item subset beyond the examples');
  eq(SS.solveSubtitle({ arithmetic: false, counting: true, words: true, shapes: true }),
    'Puzzles with counting, words, and shapes.',
    'subtitle: Counting, Words and Shapes — a three-item subset beyond the examples, Oxford comma without Numbers');
  eq(SS.solveSubtitle({ arithmetic: true, counting: false, words: false, shapes: false }),
    'Puzzles with numbers.', 'subtitle: Numbers only — Arithmetic by its plain noun');
  eq(SS.solveSubtitle({ arithmetic: false, counting: false, words: false, shapes: true }),
    'Puzzles with shapes.', 'subtitle: Shapes only');
  eq(SS.solveSubtitle({ arithmetic: false, counting: false, words: false, shapes: false }),
    '', 'subtitle: no subject on — no line (the card itself is hidden then)');
  ok(SS.solveSubtitle({ words: true }) !== SS.solveSubtitle({ shapes: true }),
    'subtitle: the line varies with the subjects — a fixed string fails this pin');
  deep(SS.enabledSubjectMeta({ arithmetic: true, counting: false, words: true })
    .map((m) => m.id), ['arithmetic', 'words'],
    'derivation: registry order, enabled only — the same list the settings description reads titles from');
  deep(SS.enabledSubjectMeta({ arithmetic: true, words: true })
    .map((m) => m.title), ['Arithmetic', 'Words'],
    'derivation: the settings titles and the subtitle nouns come off the same filtered declarations');
}

/* ---- the source: one seat, no copy outside the registry ---- */
{
  eq((html.match(/data-solve-subtitle/g) || []).length, 1,
    'source: exactly one Solve subtitle seat in games.html');
  ok(/<h2>Solve<\/h2><p data-solve-subtitle hidden><\/p>/.test(html),
    'source: the subtitle sits in Explore\u2019s seat — the <p> under the card title, styled by the same .choose-game > p rule');
  ok(!html.includes('Puzzles with') && !read('games.js').includes('Puzzles with'),
    'source: no subtitle copy in the page or the picker wiring — the registry composes it alone');
  ok(read('games.js').includes('SS.solveSubtitle(enabled)'),
    'source: the picker asks the registry for the subtitle from the same enabled record that drives visibility');
  ok(read('parent-games.js').includes('SS.enabledSubjectMeta(cats)'),
    'source: the settings Solve description reads the same derivation — one list, two surfaces');
}

/* ---- the picker, booted whole ---- */
{
  const dom = boot();
  eq(line(dom.window.document), 'Puzzles with numbers.',
    'picker defaults: the subtitle names the one enabled subject');
  eq(solveSubtitleEl(dom.window.document).hidden, false,
    'picker defaults: the subtitle shows');
  dom.window.close();
}
{
  const dom = boot({ cats: { arithmetic: true, counting: true, words: true, shapes: true } });
  const doc = dom.window.document;
  deep(visibleCards(doc), ['solve', 'free-play'], 'all four: both cards show');
  eq(line(doc), 'Puzzles with numbers, counting, words, and shapes.',
    'all four: the subtitle is the full composed line');
  dom.window.close();
}
{
  const dom = boot({ cats: { arithmetic: true, counting: true, words: true, shapes: false } });
  eq(line(dom.window.document), 'Puzzles with numbers, counting, and words.',
    'shapes off: the rendered line drops Shapes and still reads whole');
  dom.window.close();
}
{
  const dom = boot({ cats: { arithmetic: true, counting: false, words: true, shapes: false } });
  eq(line(dom.window.document), 'Puzzles with numbers and words.',
    'numbers+words: the rendered line joins the pair with "and"');
  dom.window.close();
}
{
  const dom = boot({ cats: { arithmetic: false, counting: false, words: true, shapes: false } });
  eq(line(dom.window.document), 'Puzzles with words.',
    'words only: the rendered line is the one subject, plain');
  dom.window.close();
}
{
  const dom = boot({ cats: { arithmetic: false, counting: true, words: false, shapes: true } });
  eq(line(dom.window.document), 'Puzzles with counting and shapes.',
    'counting+shapes: a two-item subset beyond the examples, rendered');
  dom.window.close();
}
{
  const dom = boot({ cats: { arithmetic: false, counting: true, words: true, shapes: true } });
  eq(line(dom.window.document), 'Puzzles with counting, words, and shapes.',
    'counting+words+shapes: a three-item subset beyond the examples, rendered');
  dom.window.close();
}
{
  const dom = boot({ cats: { arithmetic: false, counting: true, words: false, shapes: false } });
  eq(line(dom.window.document), 'Puzzles with counting.',
    'counting only: the rendered line names Counting alone');
  dom.window.close();
}
{
  const dom = boot({ cats: { arithmetic: false, counting: false, words: false, shapes: true } });
  eq(line(dom.window.document), 'Puzzles with shapes.',
    'shapes only: the rendered line names Shapes alone');
  dom.window.close();
}

console.log(`solve-subtitle: ${checks} checks passed`);
