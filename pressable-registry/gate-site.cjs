'use strict';
/* Pressable registry — the 'gate-site' piece (contract-first
 * Step 2, 2026-12-31): the registered pressables of the gate / game-list / install / privacy pages.
 * pressable-registry.cjs (the index) assembles every piece into
 * the one registry its suite reads; this file is the pressable
 * contract's DATA for this piece: a change here selects this
 * piece's registered areas plus the pressable suite (see
 * scripts/map-data/contracts/). Entry fields are documented in
 * the index header.
 */
const { NAV_PAGES, QUESTS, RAISED, PRESSED } = require('./pages.cjs');

module.exports = [
/* ---------------- the gate (index.html) ---------------- */
  {
    id: 'gate-start', kind: 'pressable', pages: ['gate'],
    element: { tag: 'button', id: 'gate-start', classes: ['gate-start'] },
    ancestors: [{ id: 'gate' }],
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-action)', borderWidth: '3px', borderStyle: 'solid', borderColor: 'var(--mh-action)', shadow: RAISED },
      disabled: { shadow: 'none' },
      active: { shadow: PRESSED },
    },
    // Claims include the three shared #gate :is(...) lists
    // (ownership ledge, disabled-flat, pressed), which name this
    // entry's siblings too; they are claimed once, here.
    claims: [
      '.gate-start', '.gate-start:active',
      '#gate .gate-start', '#gate .gate-start:active',
      'body[data-theme="cars"] .gate-start',
      '#gate :is(.gate-start,.world-toggle,.parent-choice,.range-handle,.parent-resolution-confirm,.level-card)',
      '#gate :is(.gate-start,.parent-resolution-confirm,.level-card):disabled',
      '#gate :is(.gate-start,.world-toggle,.parent-choice,.range-handle,.parent-resolution-confirm,.level-card):active',
    ],
    anchors: ['id="gate-start"'],
  },
{
    id: 'world-toggle', kind: 'pressable', pages: ['gate'],
    element: { tag: 'div', classes: ['world-toggle'] },
    ancestors: [{ id: 'gate' }],
    exception: 'segmented-track — the raised track of the Cars/Mermaids switch; its segment buttons are bare by design (world-choice)',
    expect: {
      rest: { background: '#ffffff', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--pc-rim)', shadow: RAISED },
      active: { shadow: PRESSED },
    },
    claims: ['.world-toggle', '#gate .world-toggle'],
    anchors: ['world-toggle'],
  },
{
    id: 'world-choice', kind: 'pressable', pages: ['gate'],
    element: { tag: 'button', classes: ['world-choice'] },
    ancestors: [{ id: 'gate' }, { classes: ['world-toggle'] }],
    exception: 'segmented-child — a bare segment inside the raised world-toggle track; selected state is the track highlight, not a face',
    expect: { rest: { shadow: 'none' } },
    claims: ['.world-choice', '#gate .world-toggle .world-choice'],
    anchors: ['class="world-choice"'],
  },
{
    id: 'parent-choice', kind: 'pressable', pages: ['gate'],
    element: { tag: 'label', classes: ['parent-choice'] },
    ancestors: [{ id: 'gate' }, { classes: ['parent-analytics'] }],
    exception: null,
    expect: {
      rest: { background: '#ffffff', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--pc-rim)', shadow: RAISED },
    },
    variants: [
      { name: 'checked', descendantChecked: true,
        expect: { rest: { borderColor: 'var(--mh-control-line)' } } },
      { name: 'addition-checked', addClasses: ['parent-choice-addition'], descendantChecked: true,
        expect: { rest: { borderColor: '#2f3e50' } } },
      { name: 'subtraction-checked', addClasses: ['parent-choice-subtraction'], descendantChecked: true,
        expect: { rest: { borderColor: '#2f3e50' } } },
      { name: 'input-disabled', descendantDisabled: true,
        expect: { rest: { shadow: 'none' } } },
    ],
    claims: [
      '.parent-choice', '.parent-choice:active', '.parent-choice:has(input:checked)',
      '.parent-analytics .parent-choice',
      '#gate .parent-choice', '#gate .parent-choice:has(input:checked)',
      '#gate .parent-choice:has(input:disabled)',
      '#gate .parent-choice-addition:has(input:checked)',
      '#gate .parent-choice-subtraction:has(input:checked)',
      '.parent-choice-addition:has(input:checked)',
      '.parent-choice-subtraction:has(input:checked)',
      'body[data-theme="mermaids"] .parent-choice-addition:has(input:checked)',
      'body[data-theme="mermaids"] .parent-choice-subtraction:has(input:checked)',
      'body[data-theme="mermaids"] .parent-choice:has(input:checked)',
    ],
    anchors: ['class="parent-choice"'],
  },
{
    id: 'range-handle', kind: 'pressable', pages: ['gate'],
    element: { tag: 'button', classes: ['range-handle'] },
    ancestors: [{ id: 'gate' }],
    exception: null,
    expect: {
      rest: { background: '#ffffff', borderWidth: '3px', borderStyle: 'solid', borderColor: 'var(--mh-action)', shadow: RAISED },
      active: { shadow: PRESSED },
    },
    claims: ['.range-handle', '#gate .range-handle', 'body[data-theme="mermaids"] .range-handle',
      '#gate :is(.range-fill,.range-handle)'],
    anchors: ['class="range-handle"'],
  },
{
    id: 'parent-resolution-confirm', kind: 'pressable', pages: ['gate'],
    element: { tag: 'button', classes: ['parent-resolution-confirm'] },
    ancestors: [{ id: 'gate' }],
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-control-ink)', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--mh-control-line)', shadow: RAISED },
      disabled: { shadow: 'none' },
      active: { shadow: PRESSED },
    },
    claims: ['.parent-resolution-confirm', '#gate .parent-resolution-confirm'],
    anchors: ['parent-resolution-confirm'],
  },
/* ---------------- the game list (games.html) ---------------- */
  {
    id: 'choose-world-cars', kind: 'pressable', pages: ['games'],
    element: { tag: 'a', classes: ['choose-world', 'cars'] },
    ancestors: [{ id: 'games' }],
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-car-action)', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--mh-car-action)', shadow: RAISED },
      active: { shadow: PRESSED },
    },
    // '#games .choose-world' (the shared ledge rule) and the
    // generic counting-worlds rules are claimed once, here.
    claims: [
      '.choose-world', '.choose-world:active', '.choose-world.cars', '.choose-world.is-default',
      '#games .choose-world', '#games .choose-world.cars', '#games .choose-world:active',
    ],
    anchors: ['choose-world cars'],
  },
{
    id: 'choose-world-mermaids', kind: 'pressable', pages: ['games'],
    element: { tag: 'a', classes: ['choose-world', 'mermaids'] },
    ancestors: [{ id: 'games' }],
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-mer-ink)', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--mh-mer-action)', shadow: RAISED },
      active: { shadow: PRESSED },
    },
    claims: ['.choose-world.mermaids', '#games .choose-world.mermaids'],
    anchors: ['choose-world mermaids'],
  },
{
    id: 'choose-game-card', kind: 'surface', pages: ['games'],
    element: { tag: 'a', classes: ['choose-game'] },
    ancestors: [{ id: 'games' }],
    exception: 'game-card surface — a large navigation card, not a button: hairline shade only, never a ledge',
    expect: {
      rest: { background: 'var(--mh-paper)', borderWidth: '1px', borderStyle: 'solid', borderColor: '#ffffff', shadow: '0 1px 0 rgba(35,63,84,.08)' },
    },
    claims: ['.choose-game', '#games .choose-game'],
    anchors: ['choose-game'],
  },
/* ---------------- install (install.html) ---------------- */
  {
    id: 'install-primary', kind: 'pressable', pages: ['install'],
    element: { tag: 'button', id: 'install-button', classes: ['install-primary'] },
    ancestors: [{ id: 'install' }],
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: '#00687f', borderWidth: '2px', borderStyle: 'solid', borderColor: '#00687f', shadow: RAISED },
      disabled: { shadow: 'none' },
      active: { shadow: PRESSED },
    },
    // Claims include the two shared #install :is(...) lists
    // (ownership ledge, pressed), claimed once, here.
    claims: [
      '.install-primary', '.install-primary:active', '.install-primary:disabled',
      '#install .install-primary', '#install .install-primary:disabled',
      '#install :is(.install-primary,.install-play)',
      '#install :is(.install-primary,.install-play):active',
    ],
    anchors: ['id="install-button"'],
  },
{
    id: 'install-play', kind: 'pressable', pages: ['install'],
    element: { tag: 'a', classes: ['install-play'] },
    ancestors: [{ id: 'install' }],
    installStates: true,
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: '#00687f', borderWidth: '2px', borderStyle: 'solid', borderColor: '#7fa8b4', shadow: RAISED },
      active: { shadow: PRESSED },
    },
    claims: [
      '.install-play', '.install-play:active', '#install .install-play',
      'body[data-install-state="standalone"] .install-play',
      'body[data-install-state="installed"] .install-play',
      'body[data-install-state="accepted"] .install-play',
      'body[data-install-state="standalone"] .install-play:active',
      'body[data-install-state="installed"] .install-play:active',
      'body[data-install-state="accepted"] .install-play:active',
    ],
    anchors: ['install-play'],
  },
/* ---------------- privacy + the adult overlay ---------------- */
  {
    id: 'privacy-return', kind: 'pressable', pages: ['privacy'],
    element: { tag: 'a', classes: ['privacy-return'] },
    ancestors: [],
    themes: true,
    exception: null,
    expect: {
      rest: { background: '#ffffff', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--pc-rim)', shadow: RAISED },
      active: { shadow: PRESSED },
    },
    variants: [
      { name: 'overlay-back', addClasses: ['adult-back'],
        expect: { rest: { color: '#315f88', borderWidth: '3px', borderColor: '#315f88', shadow: RAISED } } },
      { name: 'overlay-back-mermaids', addClasses: ['adult-back'], theme: 'mermaids',
        expect: { rest: { color: '#a34f78', borderWidth: '3px', borderColor: '#a34f78', shadow: RAISED } } },
    ],
    claims: [
      'body:has(> main:not(.page)) .privacy-return',
      'body:has(> main:not(.page)) .privacy-return:active',
      'body:has(> main:not(.page)) .privacy-return.adult-back',
      'body[data-theme="mermaids"]:has(> main:not(.page)) .privacy-return.adult-back',
    ],
    anchors: ['privacy-return'],
  },
];
