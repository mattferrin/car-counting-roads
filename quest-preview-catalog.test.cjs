'use strict';
/* Quest Preview — the scenario catalog and the generated
 * index page, split from quest-preview.test.cjs at the
 * size cap (the power-song split precedent): the
 * dev-config.html Test-links block is generated from
 * preview-catalog.json and must never drift from it, and
 * the catalog's pre-existing entries are pinned link by
 * link, in order. The preview kinds' own behaviour stays
 * pinned in quest-preview.test.cjs and
 * quest-preview-pattern.test.cjs.
 * Run: NODE_PATH=<jsdom> node quest-preview-catalog.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const drive = require('./preview-scenario-drive.cjs');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

const catalog = JSON.parse(fs.readFileSync(
  path.join(__dirname, 'preview-catalog.json'), 'utf8'));

(async () => {
  /* ---- index page is generated from the catalog ---- */
  {
    const page = fs.readFileSync(
      path.join(__dirname, 'scripts', 'seasonal', 'dev-config.html'), 'utf8');
    const block = /<!--preview-links:start-->\n([\s\S]*)\n<!--preview-links:end-->/.exec(page);
    ok(block, 'dev-config.html carries the generated links block');
    eq(block[1], drive.renderLinksHtml(catalog),
      'dev-config.html list equals the catalog rendering (no drift)');
    deep(catalog.preexisting.map((p) => p.link), [
      'https://mathachoo.com/test/addition-quest.html#v=1&kind=inverse&op=add',
      'https://mathachoo.com/test/cancellation-quest.html#v=1&kind=inverse&op=sub',
      'https://mathachoo.com/test/addition-quest.html#v=1&kind=planner&op=add',
      'https://mathachoo.com/test/cancellation-quest.html#v=1&kind=planner&op=sub',
      'https://mathachoo.com/test/addition-quest.html#v=1&kind=planner&op=add&stage=pair',
      'https://mathachoo.com/test/cancellation-quest.html#v=1&kind=planner&op=sub&stage=pair',
      'https://mathachoo.com/test/addition-quest.html#v=1&kind=planner&op=add&stage=due',
      'https://mathachoo.com/test/cancellation-quest.html#v=1&kind=planner&op=sub&stage=due',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=stage4',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=naked',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=shift',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=caps',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=rotation',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=rival',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=sounds4',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=sounds5',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=digraph',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=cake-middle',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=sun-middle',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=hammer-final',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=pig-middle',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=placement',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode-rival',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode-stage4',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode-naked',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode-sun',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=alpha',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=arrival',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=robot',
      'https://mathachoo.com/test/index.html#wordQuest=session',
      'https://mathachoo.com/test/addition-quest.html#v=1&kind=solve&op=add',
      'https://mathachoo.com/test/cancellation-quest.html#v=1&kind=solve&op=sub',
      'https://mathachoo.com/test/addition-quest.html#v=1&kind=solved&op=add',
      'https://mathachoo.com/test/addition-quest.html#v=1&kind=super&op=add',
      'https://mathachoo.com/test/cancellation-quest.html#v=1&kind=super&op=sub',
      'https://mathachoo.com/test/addition-quest.html#v=1&kind=super&op=add&stage=dialog',
      'https://mathachoo.com/test/cancellation-quest.html#v=1&kind=super&op=sub&stage=dialog',
      'https://mathachoo.com/test/addition-quest.html#v=1&kind=landing&op=add&range=0-40',
      'https://mathachoo.com/test/cancellation-quest.html#v=1&kind=landing&op=sub&range=0-50',
      'https://mathachoo.com/test/addition-quest.html#v=1&kind=pattern&op=add',
      'https://mathachoo.com/test/cancellation-quest.html#v=1&kind=pattern&op=sub',
      'https://mathachoo.com/test/addition-quest.html#v=1&kind=pattern&op=add&stage=stash',
      'https://mathachoo.com/test/cancellation-quest.html#v=1&kind=pattern&op=sub&stage=stash',
      ...['fresh', 'decode', 'tens', 'decode-tens', 'arrival', 'arrival-question', 'fresh']
        .map((s) => 'https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=' + s),
      'https://mathachoo.com/test/index.html#countQuest=session',
      ...['zero', 'decode-zero', 'ribbon-zero', 'ribbon-47', 'decode-ribbon',
        'preview', 'preview-zero', 'decode-preview']
        .map((s) => 'https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=' + s),
      ...['circle', 'square', 'triangle', 'rectangle', 'oval', 'diamond', 'heart', 'star', 'pentagon']
        .flatMap((s) => ['find-shape', 'find-name'].map((d) => 'https://mathachoo.com/test/shape-quest.html#v=1&kind=shapes&shape=' + s + '&dir=' + d)),
      'https://mathachoo.com/test/shape-quest.html#v=1&kind=shapes&shape=circle&dir=find-shape&preview=circle',
      'https://mathachoo.com/test/index.html#agePreset=4',
      'https://mathachoo.com/test/index.html#agePreset=4-6',
      'https://mathachoo.com/test/index.html#agePreset=custom'],
      'pre-existing entries listed unchanged (inverse first, then the Word Quest prototype links, then the Any tap is good fresh Solve views, then the solved-standing link, then the Super Mystery promise/dialog links, then the landing-on-a-ten links, then the pattern strip-return links, then the Count Solve links, then the Shape Solve links, then the age-preset settings links)');
  }


  console.log('quest-preview-catalog: ' + checks + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
