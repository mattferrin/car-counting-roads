/* Twin-parity guard (Matt, 2026-12-24).
 *
 * The two Solve controllers are hand-mirrored copies — 161 shared
 * function names — and the December retrospective's claim that
 * there was "no documented divergence bug" was wrong: on
 * 2026-12-05 Addition's guided-mode fix was never mirrored to
 * Subtraction and a child found it live (25-11: the button still
 * said 10 after the game had moved 1). This suite makes controller
 * parity a test, not a memory, in the storage/pressable pattern:
 *
 *   Static half — every function defined in addition-quest.js or
 *   cancellation-quest.js must be registered in
 *   twin-parity-registry.cjs as mirrored (bodies equivalent under
 *   the normalization below), declared-difference (reason written,
 *   both bodies hash-pinned: any one-sided change fails until the
 *   difference is re-declared in the same change), or operation-
 *   only (reason written), or shared (extracted single-source
 *   into a shared module — today win-sequence.js — with the body
 *   hash-pinned in that file; a function definition with a
 *   shared name reappearing in either controller fails, as does
 *   an undeclared change to the shared body). A registry entry
 *   that matches nothing fails. Negative controls prove the
 *   guard can fail, including the Dec 5 mechanism itself.
 *
 *   Behavioural half — the registry's SCENARIOS map names the
 *   suites that drive each shared scenario class on each
 *   operation, and this file fails if a named suite disappears or
 *   stops referencing its operation. The guided-multi-move class
 *   is driven HERE, on both real pages, as the permanent Dec 5
 *   scenario (25+11 / 25-11, guided: after moving 10 the single
 *   choice button must offer 1).
 *
 * Normalization (documented, deliberately conservative): comments
 * are stripped (string and template contents are preserved), then
 * the operation vocabulary is folded to the addition side —
 * Addition<->Cancellation, addition<->cancellation, aq-<->cq-, and
 * the song families TenInOne<->StillTen and TenInOne<->HereToStay
 * (with their camel/kebab forms) — then whitespace collapses.
 * Anything the fold cannot reconcile is a difference, and a
 * difference is only legal when declared.
 *
 * The scan is purely static plus the two guided page drives;
 * runtime behaviour is untouched. Run:
 *   NODE_PATH=/tmp/jsdom-deps/node_modules node twin-parity.test.cjs
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
/* Extract every `function name(...)` definition (declarations and
 * named function expressions) with its body, via brace matching
 * that skips strings, template literals and comments. */

function extractFunctions(src) {
  const out = [];
  const n = src.length;
  let i = 0;
  // scanner state stack for template literals
  function skipString(j, quote) {
    j++;
    while (j < n) {
      const c = src[j];
      if (c === '\\') { j += 2; continue; }
      if (c === quote) return j + 1;
      j++;
    }
    return j;
  }
  function skipTemplate(j) {
    j++; // opening backtick
    while (j < n) {
      const c = src[j];
      if (c === '\\') { j += 2; continue; }
      if (c === '`') return j + 1;
      if (c === '$' && src[j + 1] === '{') {
        // skip interpolation with brace matching
        let depth = 1; j += 2;
        while (j < n && depth > 0) {
          const d = src[j];
          if (d === '{') depth++;
          else if (d === '}') depth--;
          else if (d === "'" || d === '"') { j = skipString(j, d); continue; }
          else if (d === '`') { j = skipTemplate(j); continue; }
          j++;
        }
        continue;
      }
      j++;
    }
    return j;
  }
  function skipComment(j) {
    if (src[j + 1] === '/') { const e = src.indexOf('\n', j); return e < 0 ? n : e; }
    const e = src.indexOf('*/', j + 2); return e < 0 ? n : e + 2;
  }
  // find body extent from an opening brace index
  function bodyEnd(openIdx) {
    let depth = 0; let j = openIdx;
    while (j < n) {
      const c = src[j];
      if (c === "'" || c === '"') { j = skipString(j, c); continue; }
      if (c === '`') { j = skipTemplate(j); continue; }
      if (c === '/' && (src[j + 1] === '/' || src[j + 1] === '*')) { j = skipComment(j); continue; }
      if (c === '{') depth++;
      else if (c === '}') { depth--; if (depth === 0) return j; }
      j++;
    }
    return n - 1;
  }
  const kw = /\bfunction\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*\(/y;
  while (i < n) {
    const c = src[i];
    if (c === "'" || c === '"') { i = skipString(i, c); continue; }
    if (c === '`') { i = skipTemplate(i); continue; }
    if (c === '/' && (src[i + 1] === '/' || src[i + 1] === '*')) { i = skipComment(i); continue; }
    if (c === 'f') {
      kw.lastIndex = i;
      const m = kw.exec(src);
      if (m && (i === 0 || !/[A-Za-z0-9_$]/.test(src[i - 1]))) {
        const name = m[1];
        // params: from '(' at kw.lastIndex-1 to matching ')'
        let pOpen = kw.lastIndex - 1;
        let depth = 0; let j = pOpen;
        while (j < n) {
          const d = src[j];
          if (d === "'" || d === '"') { j = skipString(j, d); continue; }
          if (d === '`') { j = skipTemplate(j); continue; }
          if (d === '/' && (src[j + 1] === '/' || src[j + 1] === '*')) { j = skipComment(j); continue; }
          if (d === '(') depth++;
          else if (d === ')') { depth--; if (depth === 0) break; }
          j++;
        }
        const params = src.slice(pOpen + 1, j);
        // next '{' after params
        let b = j + 1;
        while (b < n && src[b] !== '{') {
          if (src[b] === "'" || src[b] === '"') { b = skipString(b, src[b]); continue; }
          b++;
        }
        const end = bodyEnd(b);
        const line = src.slice(0, i).split('\n').length;
        out.push({ name, params: params.trim(), body: src.slice(b, end + 1), start: i, end: end + 1, line });
        i = b + 1; // continue INSIDE the body to catch nested functions
        continue;
      }
    }
    i++;
  }
  return out;
}

function stripComments(s) {
  let out = ''; let j = 0; const n = s.length;
  while (j < n) {
    const c = s[j];
    if (c === "'" || c === '"') {
      let k = j + 1;
      while (k < n) { if (s[k] === '\\') { k += 2; continue; } if (s[k] === c) { k++; break; } k++; }
      out += s.slice(j, k); j = k; continue;
    }
    if (c === '`') {
      let k = j + 1;
      while (k < n) { if (s[k] === '\\') { k += 2; continue; } if (s[k] === '`') { k++; break; } if (s[k] === '$' && s[k+1] === '{') { /* keep interp verbatim-ish */ } k++; }
      out += s.slice(j, k); j = k; continue;
    }
    if (c === '/' && s[j + 1] === '/') { const e = s.indexOf('\n', j); j = e < 0 ? n : e; continue; }
    if (c === '/' && s[j + 1] === '*') { const e = s.indexOf('*/', j + 2); j = e < 0 ? n : e + 2; out += ' '; continue; }
    out += c; j++;
  }
  return out;
}

/* Token swaps, longest first, on word boundaries. Canonical form is
 * written from the ADDITION side: cancellation vocabulary maps to
 * addition vocabulary. */
const SWAPS = [
  ['Cancellation', 'Addition'], ['cancellation', 'addition'],
  ['CANCELLATION', 'ADDITION'],
  ['cq-', 'aq-'],
  ['StillTen', 'TenInOne'], ['stillTen', 'tenInOne'], ['still-ten', 'ten-in-one'],
  ['HereToStay', 'TenInOne'], ['hereToStay', 'tenInOne'], ['here-to-stay', 'ten-in-one'],
  ['cancel', 'add'], ['Cancel', 'Add'], ['CANCEL', 'ADD'],
];
function normalize(text) {
  let s = stripComments(text);
  for (const [from, to] of SWAPS) {
    s = s.split(from).join('\u0001' + to + '\u0002');
  }
  s = s.replace(/\u0001/g, '').replace(/\u0002/g, '');
  s = s.replace(/\s+/g, ' ').trim();
  return s;
}
function normalizeParams(p) { return normalize(p); }




const crypto = require('node:crypto');
/* Canonical text for one name on one side: every definition with
 * that name, in source order, params + body, normalized. */
function canonicalText(defs) {
  return defs.map((f) => normalize(f.params) + ' ' + normalize(f.body)).join('\n');
}
function defHash(defs) {
  return crypto.createHash('sha256').update(canonicalText(defs)).digest('hex').slice(0, 16);
}
function inventory(src) {
  const byName = new Map();
  for (const f of extractFunctions(src)) {
    if (!byName.has(f.name)) byName.set(f.name, []);
    byName.get(f.name).push(f);
  }
  return byName;
}


/* ------------------------------------------------------------------ */
/* The guard                                                             */
/* ------------------------------------------------------------------ */

const { ENTRIES, SCENARIOS } = require('./twin-parity-registry.cjs');
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');

let checks = 0;
function ok(cond, msg) { assert.ok(cond, msg); checks++; }
function expectFail(failures, needle, label) {
  ok(failures.some((f) => f.includes(needle)),
    label + ' — expected a failure mentioning ' + needle + ', got: ' +
    (failures.length ? failures.join(' | ') : '(no failures)'));
}

/* checkParity(addSrc, canSrc, entries, sharedSrcs) -> array of
 * failure strings. sharedSrcs maps a shared module filename to
 * its source text (for 'shared' entries). Pure text in, failures
 * out, so the negative controls below can run the exact same
 * guard against mutated in-memory sources. */
function checkParity(addSrc, canSrc, entries, sharedSrcs) {
  const failures = [];
  const A = inventory(addSrc), C = inventory(canSrc);
  const sharedInv = {};
  for (const f of Object.keys(sharedSrcs || {})) sharedInv[f] = inventory(sharedSrcs[f]);
  const seen = new Set();
  for (const e of entries) {
    if (seen.has(e.name)) failures.push(e.name + ': duplicate registry entry');
    seen.add(e.name);
    const aDefs = A.get(e.name) || [], cDefs = C.get(e.name) || [];
    if (aDefs.length !== e.counts.addition || cDefs.length !== e.counts.cancellation) {
      failures.push(e.name + ': registry counts ' + e.counts.addition + '/' + e.counts.cancellation +
        ' but the controllers define ' + aDefs.length + '/' + cDefs.length);
      continue;
    }
    if (e.kind === 'mirrored') {
      if (!aDefs.length || !cDefs.length) {
        failures.push(e.name + ': mirrored entry matches nothing on one side');
      } else if (canonicalText(aDefs) !== canonicalText(cDefs)) {
        failures.push(e.name + ': mirrored bodies differ under normalization and the difference is not declared');
      }
    } else if (e.kind === 'declared-difference') {
      if (!aDefs.length || !cDefs.length) {
        failures.push(e.name + ': declared-difference entry matches nothing on one side');
      } else if (canonicalText(aDefs) === canonicalText(cDefs)) {
        failures.push(e.name + ': declared difference no longer exists — the bodies are identical; reclassify as mirrored');
      } else {
        if (defHash(aDefs) !== e.addHash) failures.push(e.name + ': addition body changed since the difference was declared — re-declare it in twin-parity-registry.cjs in the same change');
        if (defHash(cDefs) !== e.canHash) failures.push(e.name + ': cancellation body changed since the difference was declared — re-declare it in twin-parity-registry.cjs in the same change');
      }
    } else if (e.kind === 'shared') {
      const sDefs = (sharedInv[e.sharedIn] && sharedInv[e.sharedIn].get(e.name)) || [];
      if (sDefs.length !== 1) {
        failures.push(e.name + ': shared entry must match exactly one definition in ' + e.sharedIn + ', found ' + sDefs.length);
      } else if (defHash(sDefs) !== e.sharedHash) {
        failures.push(e.name + ': shared body in ' + e.sharedIn + ' changed since it was declared — re-declare sharedHash in twin-parity-registry.cjs in the same change');
      }
    } else if (e.kind === 'addition-only') {
      if (!aDefs.length || cDefs.length) failures.push(e.name + ': registered addition-only but the definition counts do not match that');
    } else if (e.kind === 'cancellation-only') {
      if (!cDefs.length || aDefs.length) failures.push(e.name + ': registered cancellation-only but the definition counts do not match that');
    } else {
      failures.push(e.name + ': unknown registry kind ' + e.kind);
    }
  }
  for (const name of A.keys()) if (!seen.has(name)) failures.push(name + ': defined in addition-quest.js but not registered');
  for (const name of C.keys()) if (!seen.has(name)) failures.push(name + ': defined in cancellation-quest.js but not registered');
  /* Fail-closed shape tripwire: the inventory only sees
   * `function name(...)` definitions, which is every named
   * definition in either controller today. An arrow-function
   * assignment would be invisible to it, so its appearance in
   * either controller fails loudly instead of shipping
   * unregistered code. (Anonymous `var x = function () {...}`
   * closures need no tripwire: they live inside an extracted
   * function's body, so parity and the hash pins cover them.) */
  const ARROW_DEF = /(?:const|let|var)\s+[A-Za-z_$][A-Za-z0-9_$]*\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][A-Za-z0-9_$]*)\s*=>/;
  if (ARROW_DEF.test(stripComments(addSrc))) failures.push('addition-quest.js: an arrow-function definition appeared — the twin-parity inventory cannot see it; extend the extractor in twin-parity.test.cjs');
  if (ARROW_DEF.test(stripComments(canSrc))) failures.push('cancellation-quest.js: an arrow-function definition appeared — the twin-parity inventory cannot see it; extend the extractor in twin-parity.test.cjs');
  return failures;
}

/* ------------------------------------------------------------------ */
/* Static half: the real tree must satisfy the registry                */
/* ------------------------------------------------------------------ */

const addSrc = read('addition-quest.js');
const canSrc = read('cancellation-quest.js');
const SHARED_SRCS = { 'win-sequence.js': read('win-sequence.js'), 'quest-dom.js': read('quest-dom.js'), 'quest-sounds.js': read('quest-sounds.js'), 'quest-resize.js': read('quest-resize.js'), 'quest-storage.js': read('quest-storage.js'), 'quest-attempt.js': read('quest-attempt.js'), 'quest-prediction.js': read('quest-prediction.js'), 'quest-chest.js': read('quest-chest.js'), 'quest-keypad.js': read('quest-keypad.js'), 'quest-counting.js': read('quest-counting.js'), 'quest-status.js': read('quest-status.js'), 'quest-song-dance.js': read('quest-song-dance.js'), 'quest-solve-routes.js': read('quest-solve-routes.js'), 'quest-emphasis.js': read('quest-emphasis.js'), 'quest-pattern-entry.js': read('quest-pattern-entry.js'), 'quest-super.js': read('quest-super.js'), 'quest-planners.js': read('quest-planners.js'), 'quest-boot.js': read('quest-boot.js') };
const realFailures = checkParity(addSrc, canSrc, ENTRIES, SHARED_SRCS);
ok(realFailures.length === 0,
  'twin-parity violations in the real controllers:\n  ' + realFailures.join('\n  '));
const kindCounts = {};
for (const e of ENTRIES) kindCounts[e.kind] = (kindCounts[e.kind] || 0) + 1;
/* Sanity counts the mirrored-or-shared population together:
 * every successful extraction slice moves names from mirrored
 * to shared (126 mirrored at the guard's birth, 99 after
 * unification slices 1-3), so a mirrored-only floor would fail
 * precisely when the unification succeeds. */
ok(kindCounts.mirrored + kindCounts.shared > 100, 'sanity: over a hundred mirrored-or-shared functions, got ' + (kindCounts.mirrored + kindCounts.shared) + ' (' + kindCounts.mirrored + ' mirrored, ' + kindCounts.shared + ' shared)');
ok(kindCounts['declared-difference'] >= 25, 'sanity: the declared differences are enumerated, got ' + kindCounts['declared-difference']);
ok(kindCounts.shared >= 1, 'sanity: the shared (extracted) functions are enumerated, got ' + kindCounts.shared);
for (const e of ENTRIES) {
  if (e.kind !== 'mirrored') ok(typeof e.reason === 'string' && e.reason.length > 20,
    e.name + ': every non-mirrored entry carries a written reason');
}

/* ------------------------------------------------------------------ */
/* Negative controls: the guard must provably be able to fail          */
/* ------------------------------------------------------------------ */

/* (i) The Dec 5 mechanism: remove the guided buildChoices() branch
 * from cancellation's onChoice, in memory. onChoice is a declared
 * difference, so this is caught by its hash pin — a one-sided edit
 * to a declared difference is a new difference until re-declared. */
const GUIDED_BRANCH = 'else if (!strategicMode && !E.isSolved(st)) buildChoices();';
ok(canSrc.includes(GUIDED_BRANCH), 'control (i) premise: the guided branch exists in cancellation-quest.js');
expectFail(checkParity(addSrc, canSrc.replace(GUIDED_BRANCH, ''), ENTRIES, SHARED_SRCS),
  'onChoice', 'control (i): removing the guided buildChoices() branch from one controller');

/* (ii) Delete a declared-difference entry: the onChoice difference
 * becomes undeclared and the name unregistered. */
expectFail(checkParity(addSrc, canSrc, ENTRIES.filter((e) => e.name !== 'onChoice'), SHARED_SRCS),
  'onChoice', 'control (ii): registry minus the onChoice entry');

/* (iii) A dummy function defined in one controller only. */
expectFail(checkParity(addSrc + '\nfunction twinParityDummyShared() { return 1; }\n', canSrc, ENTRIES, SHARED_SRCS),
  'twinParityDummyShared', 'control (iii): dummy function in one controller only');

/* (iv) A stale registry entry that matches nothing. */
expectFail(checkParity(addSrc, canSrc, ENTRIES.concat([
  { name: 'twinParityNoSuchFunction', kind: 'mirrored', counts: { addition: 1, cancellation: 1 } },
]), SHARED_SRCS), 'twinParityNoSuchFunction', 'control (iv): registry entry matching nothing');

/* (v) A definition shape the inventory cannot see (arrow
 * assignment) must fail closed, not ship unregistered. */
expectFail(checkParity(addSrc + '\nconst twinParityArrow = () => 1;\n', canSrc, ENTRIES, SHARED_SRCS),
  'arrow', 'control (v): arrow-function definition in one controller');

/* (vi) The extraction control: a controller re-introducing its
 * own private copy of an extracted (shared) function must fail —
 * the shared entry expects zero definitions in the controllers. */
expectFail(checkParity(addSrc + '\nfunction narrateVictory(answer) { return answer; }\n', canSrc, ENTRIES, SHARED_SRCS),
  'narrateVictory', 'control (vi): private copy of a shared function re-introduced in one controller');

/* (vii) An undeclared change to a shared body in the shared
 * module itself must fail on its hash pin. */
expectFail(checkParity(addSrc, canSrc, ENTRIES,
  { 'win-sequence.js': SHARED_SRCS['win-sequence.js'].replace('victory-got-it', 'victory-got-it-x') }),
  'narrateVictory', 'control (vii): shared body changed without re-declaring sharedHash');

/* ------------------------------------------------------------------ */
/* Behavioural half, part 1: the scenario map stays real               */
/* ------------------------------------------------------------------ */

const driven = SCENARIOS.filter((s) => s.drivenHere);
ok(driven.length === 1 && driven[0].id === 'guided-multi-move',
  'exactly one scenario is driven in this suite: guided-multi-move');
for (const s of SCENARIOS) {
  ok(typeof s.contract === 'string' && s.contract.length > 40, s.id + ': scenario carries a written contract');
  for (const side of ['addition', 'cancellation']) {
    const files = (s.coverage && s.coverage[side]) || [];
    ok(files.length > 0, s.id + ': coverage names at least one suite for ' + side);
    for (const f of files) {
      const text = read(f);
      ok(text.includes(side), s.id + ': ' + f + ' still references ' + side);
      ok(text.includes('quest'), s.id + ': ' + f + ' still drives quest code');
    }
  }
}

/* ------------------------------------------------------------------ */
/* Behavioural half, part 2: the Dec 5 scenario, driven on both pages  */
/* ------------------------------------------------------------------ */

const { JSDOM } = require('jsdom');
const { seedQuest, installVirtualTime, installCanonicalAudio } = require('./quest-test-harness.cjs');
const tick = () => new Promise(setImmediate);
let activeVt = null;

function bootGuided(game) {
  const dom = new JSDOM(read(game + '-quest.html'), {
    url: 'https://example.test/test/' + game + '-quest.html?theme=cars',
    runScripts: 'outside-only', pretendToBeVisual: true,
  });
  const w = dom.window, d = w.document, pending = [];
  const vt = installVirtualTime(w); activeVt = vt;
  Object.defineProperty(d, 'readyState', { value: 'complete' });
  w.matchMedia = () => ({ matches: true }); // reduced motion: compressed playback
  w.HTMLElement.prototype.animate = () => ({ finished: Promise.resolve() });
  installCanonicalAudio(w, pending);
  w.__questProfile = 'default';
  /* A committed active exercise (honoured across settings), Power
   * cadence parked by the harness defaults. The policy modules
   * (addition-moves.js / strategic-moves.js) are deliberately NOT
   * loaded: without them the controllers play guided only, which
   * is the mode the Dec 5 divergence lived in. */
  seedQuest(w, { path: '/test/', quest: game, range: { lower: 0, upper: 100 },
    independentAnswers: true,
    active: { operation: game, a: 25, b: 11, mode: 'normal' } });
  for (const f of ['little-treasures.js', 'profiles.js', 'quest-range.js',
    'addition-engine.js', 'cancellation-engine.js', game + '-layout.js',
    ...(game === 'cancellation' ? ['cancellation-board.js'] : []),
    'quest-geometry.js', 'theme-switch.js', 'prediction-engine.js',
    'pattern-victories.js', 'quest-progression.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js', 'power-of-ten.js',
    'quest-celebration.js', 'counting-plan.js', 'counting-numbers.js',
    'counting-presentation.js', 'quest-songs.js', 'quest-audio.js', 'quest-dom.js', 'quest-sounds.js', 'quest-resize.js', 'quest-storage.js', 'quest-attempt.js', 'quest-prediction.js', 'quest-chest.js', 'quest-keypad.js', 'quest-counting.js', 'quest-boot.js', 'quest-planners.js', 'quest-super.js', 'quest-pattern-entry.js', 'quest-emphasis.js', 'quest-solve-routes.js', 'quest-status.js', 'quest-song-dance.js', 'win-sequence.js', game + '-quest.js']) {
    w.eval(read(f));
  }
  return { w, d, pending, vt, close: () => w.close() };
}

async function driveToReady(t, label) {
  activeVt = t.vt;
  for (let elapsed = 0; elapsed < 120000; elapsed += 100) {
    await t.vt.advance(100);
    const u = t.pending.shift();
    if (u) u.onend();
    await tick();
    const btn = t.d.querySelector('.choice-btn');
    if (t.d.body.dataset.phase === 'ready' && !t.pending.length && btn && !btn.disabled) return;
  }
  throw new Error(label + ': quest never settled to ready (phase=' + t.d.body.dataset.phase + ')');
}

async function guidedScenario(game) {
  const t = bootGuided(game);
  try {
    await driveToReady(t, game + ' boot');
    let buttons = t.d.querySelectorAll('.choice-btn');
    ok(buttons.length === 1, game + ': guided mode shows exactly one choice button, got ' + buttons.length);
    ok(buttons[0].dataset.choiceK === '10',
      game + ': first guided move offered is 10, got ' + buttons[0].dataset.choiceK);
    buttons[0].click();
    await driveToReady(t, game + ' after the first guided move');
    buttons = t.d.querySelectorAll('.choice-btn');
    ok(buttons.length === 1, game + ': still exactly one choice button after the move, got ' + buttons.length);
    /* The Dec 5 assertion: the button must offer the NEXT engine
     * move (1), not stay on the move already played (10). */
    ok(buttons[0].dataset.choiceK === '1',
      game + ': after moving 10 the guided button offers the next move 1, got ' + buttons[0].dataset.choiceK);
    ok(t.d.body.dataset.phase === 'ready', game + ': exercise is unsolved and back at ready');
  } finally {
    t.close();
  }
}

(async () => {
  await guidedScenario('addition');
  await guidedScenario('cancellation');
  console.log('twin-parity: ' + checks + ' checks passed (' +
    kindCounts.mirrored + ' mirrored, ' + kindCounts.shared + ' shared, ' +
    kindCounts['declared-difference'] +
    ' declared differences, ' + kindCounts['addition-only'] + ' addition-only, ' +
    kindCounts['cancellation-only'] + ' cancellation-only; guided Dec 5 scenario green on both quests)');
})().catch((err) => { console.error(err); process.exit(1); });
