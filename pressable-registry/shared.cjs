'use strict';
/* Pressable registry — the 'shared' piece (contract-first
 * Step 2, 2026-12-31): the registered pressables of entries spanning page families, plus retired entries.
 * pressable-registry.cjs (the index) assembles every piece into
 * the one registry its suite reads; this file is the pressable
 * contract's DATA for this piece: a change here selects this
 * piece's registered areas plus the pressable suite (see
 * scripts/map-data/contracts/). Entry fields are documented in
 * the index header.
 */
const { NAV_PAGES, QUESTS, RAISED, PRESSED } = require('./pages.cjs');

module.exports = [
{
    id: 'adult-link', kind: 'pressable', pages: NAV_PAGES,
    element: { tag: 'button', classes: ['adult-link'] },
    ancestors: [],
    exception: 'quiet-adult-text — the Parental settings / Privacy entry point stays quiet text so it does not attract children (declared Button Whites exception)',
    expect: { rest: { background: 'none', borderWidth: '0', shadow: 'none' } },
    claims: ['.adult-link'],
    anchors: ['adult-link'],
  },
{
    id: 'adult-back', kind: 'pressable', pages: NAV_PAGES,
    element: { tag: 'button', classes: ['adult-back'] },
    ancestors: [],
    themes: true,
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: '#315f88', borderWidth: '3px', borderStyle: 'solid', borderColor: '#315f88', shadow: '0 5px 0 #66777d, 0 7px 10px rgba(35,63,84,.12)' },
      active: { shadow: '0 2px 0 #66777d' },
    },
    variants: [
      { name: 'mermaids', theme: 'mermaids',
        expect: { rest: { color: '#a34f78', borderColor: '#a34f78' } } },
    ],
    claims: ['.adult-back', '.adult-back:active', 'body[data-theme="mermaids"] .adult-back'],
    anchors: ['adult-back'],
  },
{
    id: 'adult-overlay-card', kind: 'surface', pages: NAV_PAGES,
    element: { tag: 'div', classes: ['adult-overlay-card'] },
    ancestors: [],
    exception: 'ring-only surface — any drop shadow renders as a square silhouette over the blurred backdrop (PRs #36–#38); definition is the 1px ring',
    expect: {
      rest: { background: '#fdf8ec', borderWidth: '3px', borderStyle: 'solid', borderColor: '#ffffff', shadow: '0 0 0 1px rgba(35,63,84,.28)' },
    },
    claims: ['.adult-overlay-card'],
    anchors: ['adult-overlay-card'],
  },
{
    id: 'banner-next-regroup', kind: 'pressable', pages: [...QUESTS, 'word-quest'],
    element: { tag: 'button', id: 'regroup-mystery', classes: ['new-mystery', 'regroup-mystery'] },
    ancestors: [{ id: 'celebrate-banner' }],
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-action)', borderWidth: '3px', borderStyle: 'solid', borderColor: 'var(--mh-action)', shadow: RAISED },
      disabled: { shadow: 'none' },
      active: { shadow: PRESSED },
    },
    claims: [],
    anchors: ["'regroup-mystery'"],
  },
{
    id: 'banner-next-review', kind: 'pressable', pages: [...QUESTS, 'word-quest'],
    element: { tag: 'button', classes: ['new-mystery', 'review-next'] },
    ancestors: [{ id: 'celebrate-banner' }],
    pattern: true,
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-action)', borderWidth: '3px', borderStyle: 'solid', borderColor: 'var(--mh-action)', shadow: RAISED },
      disabled: { shadow: 'none' },
      active: { shadow: PRESSED },
    },
    claims: ['body:has(> .page .stacked-garages) #celebrate-banner .new-mystery.review-next'],
    anchors: ['review-next'],
  },
{
    // The sound toggle on every page: one button, one set of
    // faces. The state faces are keyed ONLY on the button's
    // data-sound-state in mathachoo-harmony.css (universal
    // 2026-12-31): off (failed / muted / off / unavailable)
    // and loading wear the FLAT face — no raised ledge, the
    // speaker grey — so the state reads at a glance on every
    // page (Repro 11; before the unification the faces were
    // scoped to the Solve boards and the twins/Explore showed
    // the sprite's raw colours for the same states).
    id: 'sound-pill', kind: 'pressable', pages: [...QUESTS, 'explore', 'word-quest', 'count-quest', 'shape-quest'],
    element: { tag: 'button', id: 'sound-toggle', classes: ['pill', 'sound', 'sound-nav'] },
    ancestors: [],
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-ink)', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--pc-rim)', shadow: RAISED },
      disabled: { shadow: 'none' },
      active: { shadow: PRESSED },
    },
    // The generic .pill rules are claimed here: the only live
    // .pill in the game is the sound toggle.
    claims: [
      '.pill', '.pill:active', '.pill:disabled', '.pill.sound',
      'body:has(> .page .stacked-garages) .pill.sound',
      '#sound-toggle[data-sound-state="failed"]',
      '#sound-toggle[data-sound-state="muted"]',
      '#sound-toggle[data-sound-state="off"]',
      '#sound-toggle[data-sound-state="unavailable"]',
      '#sound-toggle[data-sound-state="loading"]',
    ],
    variants: [
      { name: 'sound-failed', attrs: { 'data-sound-state': 'failed' },
        expect: { rest: { shadow: 'none' } } },
      { name: 'sound-muted', attrs: { 'data-sound-state': 'muted' },
        expect: { rest: { shadow: 'none' } } },
      { name: 'sound-off', attrs: { 'data-sound-state': 'off' },
        expect: { rest: { shadow: 'none' } } },
      { name: 'sound-unavailable', attrs: { 'data-sound-state': 'unavailable' },
        expect: { rest: { shadow: 'none' } } },
      { name: 'sound-loading', attrs: { 'data-sound-state': 'loading' },
        expect: { rest: { shadow: 'none' } } },
    ],
    anchors: ['id="sound-toggle"'],
  },
{
    id: 'top-home', kind: 'pressable', pages: [...QUESTS, 'explore', 'word-quest', 'count-quest', 'shape-quest'],
    element: { tag: 'a', classes: ['top-home'] },
    ancestors: [],
    themes: true,
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-ink)', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--pc-rim)', shadow: RAISED },
      active: { shadow: PRESSED },
    },
    // Claims include the shared quest ownership :is(...) list,
    // the Button Whites :is(...) group and the shared pressed
    // :is(...) list, claimed once, here.
    claims: [
      '.top-home', '.top-home:active', 'body[data-theme="mermaids"] .top-home',
      'body:has(> .page .stacked-garages) .top-home',
      'body:has(> .page .stacked-garages) .top-home:active',
      'body:has(> .page .stacked-garages) :is(.top-home,.pill.sound,.keypad-key,.keypad-close,.keypad-peek,.choice-btn,.i-know,.super-peek-btn,.super-promise-go,.pattern-eraser,.qc-down-cue,.power-ten-title button,.power-ten-choices button)',
      'body:has(> .page .stacked-garages) :is(.top-home,.pill.sound,.keypad-key:not(.confirm))',
      'body:has(> .page .stacked-garages) :is(.top-home,.pill.sound,.keypad-key,.keypad-close,.keypad-peek,.choice-btn,.i-know,.super-peek-btn,.super-promise-go,.pattern-eraser,.qc-down-cue,.power-ten-title button,.power-ten-choices button):active:not(:disabled)',
      'body:has(> .page .wq-board) :is(.top-home,.pill.sound,.wq-key-live,.wq-key-small,.wq-mod,.wq-chip,.wq-big-btn,.wq-mic,.pattern-eraser)',
      'body:has(> .page .wq-board) :is(.top-home,.pill.sound,.wq-key-live,.wq-key-small,.wq-mod,.wq-chip,.wq-big-btn,.wq-mic)',
      'body:has(> .page .wq-board) :is(.top-home,.pill.sound)',
      'body:has(> .page .wq-board) :is(.top-home,.pill.sound,.wq-key-live,.wq-key-small,.wq-mod,.wq-chip,.wq-big-btn,.wq-mic,.pattern-eraser):active:not(:disabled)',
      'body:has(> .page .cq-board) :is(.top-home,.pill.sound,.cq-key-live,.cq-key-small,.cq-chip,.pattern-eraser)',
      'body:has(> .page .sq-board) :is(.top-home,.pill.sound,.sq-choice,.sq-chip,.pattern-eraser)',
      'body:has(> .page .cq-board) :is(.top-home,.pill.sound,.cq-key-live,.cq-key-small,.cq-chip)',
      'body:has(> .page .sq-board) :is(.top-home,.pill.sound,.sq-choice,.sq-chip)',
      'body:has(> .page .cq-board) :is(.top-home,.pill.sound)',
      'body:has(> .page .sq-board) :is(.top-home,.pill.sound)',
      'body:has(> .page .cq-board) :is(.top-home,.pill.sound,.cq-key-live,.cq-key-small,.cq-chip,.pattern-eraser):active:not(:disabled)',
      'body:has(> .page .sq-board) :is(.top-home,.pill.sound,.sq-choice,.sq-chip,.pattern-eraser):active:not(:disabled)',
    ],
    anchors: ['class="top-home"'],
  },
{
    id: 'pattern-eraser', kind: 'pressable', pages: [...QUESTS, 'word-quest', 'count-quest', 'shape-quest'],
    element: { tag: 'button', classes: ['pattern-eraser', 'pattern-pickup'] },
    ancestors: [],
    exception: null,
    expect: {
      rest: { background: '#ffffff', borderWidth: '2px', borderStyle: 'solid', borderColor: '#14919b', shadow: RAISED },
      disabled: { shadow: 'none' },
      active: { shadow: PRESSED },
    },
    variants: [
      { name: 'armed', addClasses: ['armed'],
        expect: { rest: { background: '#d9f4f1', borderColor: '#0e6e76', shadow: PRESSED } },
        exception: 'armed-state-colour — the armed pickup wears its teal state colour, pressed-flat, like a selected segment\u2019s tint (the later of power-of-ten.css\u2019s two armed rules wins the cascade: .pattern-pickup.armed over .pattern-eraser.armed)' },
    ],
    claims: [
      '.pattern-eraser', '.pattern-eraser.armed', '.pattern-eraser:active', '.pattern-eraser:disabled',
      '.pattern-pickup', '.pattern-pickup.armed',
      'body:has(> .page .stacked-garages) .pattern-eraser.armed',
      'body:has(> .page .stacked-garages) .pattern-eraser:not(.armed)',
      'body:has(> .page .wq-board) .pattern-eraser.armed',
      'body:has(> .page .wq-board) .pattern-eraser:not(.armed)',
      'body:has(> .page .cq-board) .pattern-eraser.armed',
      'body:has(> .page .sq-board) .pattern-eraser.armed',
      'body:has(> .page .cq-board) .pattern-eraser:not(.armed)',
      'body:has(> .page .sq-board) .pattern-eraser:not(.armed)',
    ],
    anchors: ['pattern-eraser'],
  },
{
    id: 'pattern-token', kind: 'pressable', pages: [...QUESTS, 'word-quest', 'count-quest', 'shape-quest'],
    element: { tag: 'button', classes: ['pattern-token'] },
    ancestors: [],
    exception: 'stamp-art face — a token\u2019s background is its stamp artwork, not a colour face; the contract checks only its ledge (flat until the eraser arms it, raised while erasable)',
    expect: { rest: { shadow: 'none' } },
    variants: [
      { name: 'armed-erasable', addClasses: ['erasable'],
        ancestors: [{ classes: ['pattern-active', 'eraser-armed'] }],
        expect: { rest: { shadow: RAISED } } },
      { name: 'armed-fusion', addClasses: ['erasable', 'fusion-next'],
        ancestors: [{ classes: ['pattern-active', 'eraser-armed'] }],
        expect: { rest: { shadow: 'var(--pc-raised), 0 2.5px 0 4px rgba(123,47,190,.45)' } },
        exception: 'fusion-ring — the ring is a regrouping cue on the token, kept with the ledge' },
    ],
    claims: [
      '.fusion-next',
      '.pattern-active.eraser-armed .pattern-token',
      'body:has(> .page .stacked-garages) .pattern-active.eraser-armed .pattern-token',
      'body:has(> .page .stacked-garages) .pattern-active.eraser-armed .pattern-token.fusion-next',
      'body:has(> .page .stacked-garages) .pattern-token:not(.erasable)',
      'body:has(> .page .wq-board) .pattern-active.eraser-armed .pattern-token',
      'body:has(> .page .wq-board) .pattern-active.eraser-armed .pattern-token.fusion-next',
      'body:has(> .page .wq-board) .pattern-token:not(.erasable)',
      'body:has(> .page .cq-board) .pattern-active.eraser-armed .pattern-token',
      'body:has(> .page .sq-board) .pattern-active.eraser-armed .pattern-token',
      'body:has(> .page .cq-board) .pattern-active.eraser-armed .pattern-token.fusion-next',
      'body:has(> .page .sq-board) .pattern-active.eraser-armed .pattern-token.fusion-next',
      'body:has(> .page .cq-board) .pattern-token:not(.erasable)',
      'body:has(> .page .sq-board) .pattern-token:not(.erasable)',
    ],
    anchors: ['pattern-token'],
  },
{
    /* Pattern Rework (2026-12-25): one palette button per icon in
     * the pattern tray. Flat pure white with the raised ledge,
     * like every other child-facing control. */
    id: 'pattern-play-choice', kind: 'pressable', pages: [...QUESTS, 'word-quest', 'count-quest', 'shape-quest'],
    element: { tag: 'button', classes: ['pattern-play-choice'] },
    ancestors: [],
    exception: null,
    expect: {
      rest: { background: '#ffffff', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--mh-control-line)', shadow: RAISED },
      disabled: { shadow: 'none' },
      active: { shadow: PRESSED },
    },
    claims: [
      '.pattern-play-choice', '.pattern-play-choice:active', '.pattern-play-choice:disabled',
    ],
    anchors: ['pattern-play-choice'],
  },
{
    /* Pattern Rework: the one button under the pattern, on the
     * pattern screen only (the exercise-page strip renders no
     * controls — Matt, 2026-12-25 15:43). Two modes,
     * one button (Matt, 2026-12-25, final wireframe): the
     * pickup mitten labelled "Undo", or — while a redo is
     * pending — an up-arrow with the removed icon overlapping
     * it, labelled "Redo", which puts the icon back into its
     * blank circle. The face is the same Button Whites face in
     * both modes; only the artwork and label change. No
     * confirmation exists anywhere on this control — Undo
     * itself is the safety net. */
    id: 'pattern-play-undo', kind: 'pressable', pages: [...QUESTS, 'word-quest', 'count-quest', 'shape-quest'],
    element: { tag: 'button', classes: ['pattern-play-undo'] },
    ancestors: [],
    exception: null,
    /* Demoted utility pressable (Matt, 2026-12-25): same white
     * Button Whites face, but the compact 44px size carries the
     * shallower --pc-raised-small ledge instead of RAISED, so it
     * reads as a utility control under the primary buttons. */
    expect: {
      rest: { background: '#ffffff', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--mh-control-line)', shadow: 'var(--pc-raised-small)' },
      disabled: { shadow: 'none' },
      active: { shadow: PRESSED },
    },
    /* Declared strip variant (Matt, 2026-12-27, contender
     * 3): on the exercise strip the same button is a
     * back-seat utility — 64×36 white pill, neutral
     * --pc-rim rim and slate word, never the themed berry
     * rim that read purple on device — while the pattern
     * step's face above stays as-is. Only the rim colour
     * is a face difference; the white face and the
     * --pc-raised-small ledge are the base's own. */
    variants: [
      { name: 'strip-small-white', ancestors: [{ classes: ['pattern-strip'] }],
        expect: { rest: { borderColor: 'var(--pc-rim)' } } },
    ],
    claims: [
      '.pattern-play-undo', '.pattern-play-undo:active', '.pattern-play-undo:disabled',
      '.pattern-strip .pattern-play-undo',
    ],
    anchors: ['pattern-play-undo'],
  },
/* ---------------- startup recovery (inline <style>) ---------------- */
  {
    id: 'startup-retry', kind: 'pressable', pages: [...QUESTS, 'explore', 'word-quest', 'count-quest', 'shape-quest'],
    element: { tag: 'button', id: 'startup-retry', classes: [] },
    ancestors: [{ classes: ['startup-recovery-actions'] }],
    exception: 'recovery-card — the startup guard\u2019s own documented face (PR #49): white face, cars-blue border, its own 3px ledge, inside the recovery card',
    expect: {
      rest: { background: '#ffffff', color: '#23405c', borderWidth: '2px', borderStyle: 'solid', borderColor: '#315f88', shadow: '0 3px 0 rgba(35,63,84,.35)' },
    },
    // The shared '.startup-recovery-actions button' rule is
    // claimed once, here; startup-wait resolves through it too.
    claims: ['.startup-recovery-actions button'],
    anchors: ['id="startup-retry"'],
  },
{
    id: 'startup-wait', kind: 'pressable', pages: [...QUESTS, 'explore', 'word-quest', 'count-quest', 'shape-quest'],
    element: { tag: 'button', id: 'startup-wait', classes: [] },
    ancestors: [{ classes: ['startup-recovery-actions'] }],
    exception: 'recovery-card — same declared face as startup-retry',
    expect: {
      rest: { background: '#ffffff', color: '#23405c', borderWidth: '2px', borderStyle: 'solid', borderColor: '#315f88', shadow: '0 3px 0 rgba(35,63,84,.35)' },
    },
    claims: [],
    anchors: ['id="startup-wait"'],
  },
{
    id: 'startup-back', kind: 'pressable', pages: [...QUESTS, 'explore', 'word-quest', 'count-quest', 'shape-quest'],
    element: { tag: 'a', id: 'startup-back', classes: [] },
    ancestors: [{ classes: ['startup-recovery-actions'] }],
    exception: 'recovery-card — same declared face as startup-retry',
    expect: {
      rest: { background: '#ffffff', color: '#23405c', borderWidth: '2px', borderStyle: 'solid', borderColor: '#315f88', shadow: '0 3px 0 rgba(35,63,84,.35)' },
    },
    claims: ['.startup-recovery-actions a'],
    anchors: ['id="startup-back"'],
  },
{
    id: 'startup-recovery-card', kind: 'surface', pages: [...QUESTS, 'explore', 'word-quest', 'count-quest', 'shape-quest'],
    element: { tag: 'div', classes: ['startup-recovery-card'] },
    ancestors: [],
    exception: 'recovery surface — warm paper with the universal 1px ring colour as its border, no shadow',
    expect: {
      rest: { background: '#fffdf5', borderWidth: '1px', borderStyle: 'solid', borderColor: 'rgba(35,63,84,.28)', shadow: 'none' },
    },
    claims: ['.startup-recovery-card'],
    anchors: ['startup-recovery-card'],
  },
/* ---------------- retired (rules survive, element gone) ---------------- */
  {
    id: 'level-card-retired', kind: 'retired', pages: [],
    reason: 'The legacy level picker is gone: no HTML or JS in the tree references level-card (verified by sweep); its rules survive in counting-worlds.css and mathachoo-harmony.css and are pinned by the porcelain-controls / interaction-grammar suites. Claimed here so the dead rules are declared, not silently outside the scan.',
    claims: [
      '.level-card', '.level-card:active', '.level-card[aria-pressed="true"]',
      '#gate .level-card', '#gate .level-card[aria-pressed="true"]',
    ],
    anchors: ['.level-card'],
    vocab: ['level-card'],
  },
{
    id: 'theme-pill-retired', kind: 'retired', pages: [],
    reason: 'The storybook theme-switch pill is gone from every page (the world switch is the segmented world-toggle now); its rules survive in storybook.css. Claimed here so they are declared, not silently outside the scan.',
    claims: [
      '.pill.theme-pill', '.pill.theme-pill:active', '.pill.theme-pill[aria-pressed="false"]',
    ],
    anchors: ['.pill.theme-pill'],
    vocab: ['theme-pill'],
  },
];
