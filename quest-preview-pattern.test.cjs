'use strict';
/* Quest Preview — kind=pattern (2026-12-30), split from
 * quest-preview.test.cjs at the size cap (the power-song
 * split precedent): the symmetric strip return's state
 * links. Each link commits the solve kinds' fixed problem
 * with a pattern-play record already standing, so the
 * exercise strip shows one face of the strip's return.
 * The empty stage (the default) leaves the current slot
 * unresolved — one icon landed, nothing stashed or held —
 * so the strip shows the empty circle beside the Redo
 * return; the stash stage stands a pick for the exercise,
 * so the strip shows the pending circle beside the Undo
 * return. Entry-only like solve: capture names no pattern
 * state. The general preview contract (catalog goldens,
 * round trip, production ignoring the mechanism) stays
 * pinned in quest-preview.test.cjs.
 * Run: NODE_PATH=<jsdom> node quest-preview-pattern.test.cjs */
const assert = require('node:assert/strict');
const QP = require('./quest-preview.js');
const Profiles = require('./profiles.js');
const drive = require('./preview-scenario-drive.cjs');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

/* ---- pure link format ---- */
{
  deep(QP.parseFragment('#v=1&kind=pattern&op=add'),
    { kind: 'pattern', operation: 'addition', range: null, seed: 1, theme: null, stage: 'empty' },
    'parse pattern-add (the empty stage is the default)');
  deep(QP.parseFragment('#v=1&kind=pattern&op=sub&stage=stash'),
    { kind: 'pattern', operation: 'cancellation', range: null, seed: 1, theme: null, stage: 'stash' },
    'parse pattern-sub with the stash stage');
  deep(QP.parseFragment('#v=1&stage=stash&kind=pattern&op=add'),
    { kind: 'pattern', operation: 'addition', range: null, seed: 1, theme: null, stage: 'stash' },
    'pattern stage is honoured whatever order the keys arrive in');
  eq(QP.parseFragment('#v=1&kind=pattern'), null, 'pattern without op rejected');
  eq(QP.parseFragment('#v=1&kind=pattern&op=add&stage=dialog'), null,
    'the super dialog stage is not a pattern stage');
  eq(QP.parseFragment('#v=1&kind=super&op=add&stage=stash'), null,
    'the pattern stash stage is not a super stage');
  eq(QP.parseFragment('#v=1&kind=pattern&op=add&stage=sideways'), null,
    'an unknown pattern stage rejected');
  eq(QP.buildFragment({ kind: 'pattern', operation: 'addition' }, Profiles),
    '#v=1&kind=pattern&op=add', 'pattern-add canonical link (empty stage omitted)');
  eq(QP.buildFragment({ kind: 'pattern', operation: 'addition', stage: 'empty' }, Profiles),
    '#v=1&kind=pattern&op=add', 'an explicit empty stage is still the canonical short link');
  eq(QP.buildFragment({ kind: 'pattern', operation: 'cancellation', stage: 'stash' }, Profiles),
    '#v=1&kind=pattern&op=sub&stage=stash', 'pattern-sub stash canonical link');
}

/* ---- pure session: the solve problem committed with a
 * standing pattern-play record ---- */
{
  const deps = {
    freshSession: require('./quest-progression.js').freshSession,
    createPatternState: require('./pattern-victories.js').createState,
    createPatternPlayState: require('./pattern-state.js').createState,
    powerPair: () => null, rand: () => 0.5 };
  for (const [fragment, operation, stage] of [
    ['#v=1&kind=pattern&op=add', 'addition', 'empty'],
    ['#v=1&kind=pattern&op=sub&stage=stash', 'cancellation', 'stash']]) {
    const built = QP.sessionFor(QP.parseFragment(fragment), deps);
    const active = built.session.journey.active;
    eq(active.kind, 'ordinary', 'pattern session: an ordinary-kind exercise');
    eq(active.mode, 'normal', 'pattern session: committed in normal mode');
    eq(active.operation, operation, 'pattern session: operation');
    deep({ a: active.a, b: active.b }, QP.SOLVE_PROBLEMS[operation],
      'pattern session: the fixed solve problem');
    const play = built.session.patternPlay;
    ok(!!play, 'pattern session: a pattern-play record stands');
    deep(play.proposal.core, ['worlds/octopus', 'celebrations/heart'],
      'pattern session: the seeded proposal');
    if (stage === 'empty') {
      deep(play.icons, ['worlds/octopus'],
        'pattern session (empty): one icon landed from an earlier win');
      eq(play.stash, null, 'pattern session (empty): no stash stands');
      eq(play.stashHeld, null, 'pattern session (empty): nothing held');
      eq(play.redoIcon, null, 'pattern session (empty): no redo held');
    } else {
      eq(play.stash, 'worlds/flame',
        'pattern session (stash): the pick stands for the exercise');
      deep(play.icons, [], 'pattern session (stash): nothing landed yet');
    }
    eq(built.pair, null, 'pattern session: no Power pair');
  }
}

(async () => {
  /* ---- loaded: the strip shows the stage's face ---- */
  for (const [page, opKey, operation] of [
    ['addition-quest.html', 'add', 'addition'],
    ['cancellation-quest.html', 'sub', 'cancellation']]) {
    const emptyLoad = await drive.loadGolden(
      { id: 'pattern-redo-' + opKey, page, kind: 'pattern' },
      '#v=1&kind=pattern&op=' + opKey);
    try {
      eq(emptyLoad.previewActive, true, 'pattern-' + opKey + ': preview active');
      const journey = emptyLoad.records.session.journey;
      eq(journey.active.kind, 'ordinary', 'pattern-' + opKey + ': ordinary exercise committed');
      eq(journey.active.mode, 'normal', 'pattern-' + opKey + ': normal mode');
      eq(journey.active.operation, operation, 'pattern-' + opKey + ': operation');
      deep({ a: journey.active.a, b: journey.active.b },
        QP.SOLVE_PROBLEMS[operation], 'pattern-' + opKey + ': the fixed problem');
      const play = emptyLoad.records.session.patternPlay;
      deep(play.icons, ['worlds/octopus'],
        'pattern-' + opKey + ': one icon landed from an earlier win');
      eq(play.stash, null, 'pattern-' + opKey + ': no stash stands');
      eq(play.stashHeld, null, 'pattern-' + opKey + ': nothing held');
      eq(play.redoIcon, null, 'pattern-' + opKey + ': no redo held');
      const d = emptyLoad.game.d;
      eq(d.body.classList.contains('pattern-entry'), false,
        'pattern-' + opKey + ': on the exercise, not in a visit');
      const strip = d.getElementById('quest-pattern-strip');
      eq(strip.hidden, false,
        'pattern-' + opKey + ': the strip stands for the unresolved slot');
      ok(d.querySelector('#quest-pattern-strip .pattern-play-slot'),
        'pattern-' + opKey + ': the empty circle rides the strip');
      eq(d.querySelector('#quest-pattern-strip .pattern-play-pending-icon'), null,
        'pattern-' + opKey + ': no pending piece rides the circle');
      const redoBtn = d.querySelector('#quest-pattern-strip .pattern-play-undo');
      ok(!!redoBtn, 'pattern-' + opKey + ': the strip carries the return');
      eq(redoBtn.dataset.mode, 'redo',
        'pattern-' + opKey + ': the return wears the Redo face');
      eq(redoBtn.dataset.surface, 'strip',
        'pattern-' + opKey + ': the Redo is the strip surface');
      eq(redoBtn.querySelector('.pattern-play-undo-label').textContent, 'Redo',
        'pattern-' + opKey + ': the button says Redo');
      eq(emptyLoad.capture, null,
        'pattern-' + opKey + ': capture names no pattern state (entry-only)');
      eq(emptyLoad.sentinels.session, 'REAL-SESSION-SENTINEL',
        'pattern-' + opKey + ': real session record untouched');
      eq(emptyLoad.sentinels.config, 'REAL-CONFIG-SENTINEL',
        'pattern-' + opKey + ': real parent config untouched');
    } finally { emptyLoad.game.close(); }
    const stashLoad = await drive.loadGolden(
      { id: 'pattern-undo-' + opKey, page, kind: 'pattern' },
      '#v=1&kind=pattern&op=' + opKey + '&stage=stash');
    try {
      eq(stashLoad.previewActive, true, 'pattern-stash-' + opKey + ': preview active');
      const play = stashLoad.records.session.patternPlay;
      eq(play.stash, 'worlds/flame',
        'pattern-stash-' + opKey + ': the pick stands for the exercise');
      deep(play.icons, [], 'pattern-stash-' + opKey + ': nothing landed yet');
      const d = stashLoad.game.d;
      eq(d.body.classList.contains('pattern-entry'), false,
        'pattern-stash-' + opKey + ': on the exercise, not in a visit');
      ok(d.querySelector('#quest-pattern-strip .pattern-play-pending-icon'),
        'pattern-stash-' + opKey + ': the pending piece rides its circle');
      const undoBtn = d.querySelector('#quest-pattern-strip .pattern-play-undo');
      ok(!!undoBtn, 'pattern-stash-' + opKey + ': the strip carries the return');
      eq(undoBtn.dataset.mode, 'undo',
        'pattern-stash-' + opKey + ': the return wears the Undo face');
      eq(undoBtn.dataset.surface, 'strip',
        'pattern-stash-' + opKey + ': the Undo is the strip surface');
      eq(undoBtn.querySelector('.pattern-play-undo-label').textContent, 'Undo',
        'pattern-stash-' + opKey + ': the button says Undo');
      eq(stashLoad.capture, null,
        'pattern-stash-' + opKey + ': capture names no pattern state (entry-only)');
      eq(stashLoad.sentinels.session, 'REAL-SESSION-SENTINEL',
        'pattern-stash-' + opKey + ': real session record untouched');
      eq(stashLoad.sentinels.config, 'REAL-CONFIG-SENTINEL',
        'pattern-stash-' + opKey + ': real parent config untouched');
    } finally { stashLoad.game.close(); }
  }

  console.log('quest-preview-pattern: ' + checks + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
