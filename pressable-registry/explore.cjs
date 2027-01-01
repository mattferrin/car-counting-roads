'use strict';
/* Pressable registry — the 'explore' piece (contract-first
 * Step 2, 2026-12-31): the registered pressables of the Explore page.
 * pressable-registry.cjs (the index) assembles every piece into
 * the one registry its suite reads; this file is the pressable
 * contract's DATA for this piece: a change here selects this
 * piece's registered areas plus the pressable suite (see
 * scripts/map-data/contracts/). Entry fields are documented in
 * the index header.
 */
const { NAV_PAGES, QUESTS, RAISED, PRESSED } = require('./pages.cjs');

module.exports = [
/* ---------------- Explore (free-play.html) ---------------- */
  {
    id: 'operation-switch', kind: 'pressable', pages: ['explore'],
    element: { tag: 'div', id: 'operation-switch', classes: [] },
    ancestors: [],
    exception: 'segmented-track — the raised track of the operation switch; its segment buttons are bare by design (operation-switch-button)',
    expect: {
      rest: { background: '#ffffff', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--pc-rim)', shadow: RAISED },
      active: { shadow: PRESSED },
    },
    claims: [
      '#operation-switch',
      'body:has(> .page .stacked-garages) #operation-switch',
      'body:has(> .page .stacked-garages) #operation-switch:active',
    ],
    anchors: ['id="operation-switch"'],
  },
{
    id: 'operation-switch-button', kind: 'pressable', pages: ['explore'],
    element: { tag: 'button', classes: [] },
    ancestors: [{ id: 'operation-switch' }],
    exception: 'segmented-child — a bare segment inside the raised operation-switch track; the sliding highlight behind it carries the selected state',
    expect: { rest: { background: 'transparent', shadow: 'none' } },
    claims: [
      '#operation-switch button',
      'body:has(> .page .stacked-garages) #operation-switch button',
    ],
    anchors: ['data-value="addition"'],
  },
{
    id: 'play-wheel', kind: 'pressable', pages: ['explore'],
    element: { tag: 'div', classes: ['play-wheel'] },
    ancestors: [{ classes: ['play-network'] }],
    exception: null,
    expect: {
      rest: { background: '#ffffff', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--pc-rim)', shadow: RAISED },
      active: { shadow: PRESSED },
    },
    variants: [
      { name: 'fixed', addClasses: ['is-fixed'],
        expect: { rest: { background: 'var(--mh-paper)', borderWidth: '1px', borderStyle: 'solid', borderColor: 'var(--mh-line)', shadow: 'none' },
          active: { shadow: 'none' } },
        exception: 'fixed-wheel — a wheel that cannot move reads as a flat printed drum, not a control; harmony\'s pressed rule explicitly excludes .is-fixed' },
      { name: 'aria-disabled', attrs: { 'aria-disabled': 'true' },
        expect: { rest: { shadow: 'none' }, active: { shadow: 'none' } },
        exception: 'aria-disabled-wheel — harmony\'s pressed rule explicitly excludes [aria-disabled="true"], and its flat rule applies in every state' },
    ],
    // Claims include the shared ownership :is(.play-wheel,
    // .play-road button) list selector, claimed once, here.
    claims: [
      '.play-wheel', '.play-wheel[data-step="1"]',
      '.play-network .play-wheel',
      'body:has(> .page .stacked-garages) .play-network .play-wheel',
      'body:has(> .page .stacked-garages) .play-network .play-wheel.is-fixed',
      'body:has(> .page .stacked-garages) .play-network .play-wheel[aria-disabled="true"]:not(.is-fixed)',
      'body:has(> .page .stacked-garages) .play-wheel:not(.is-fixed):not([aria-disabled="true"]):active',
      'body:has(> .page .stacked-garages) :is(.play-wheel,.play-road button)',
    ],
    anchors: ['play-wheel'],
  },
{
    id: 'play-road-button', kind: 'pressable', pages: ['explore'],
    element: { tag: 'button', classes: [] },
    ancestors: [{ classes: ['play-road'] }],
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-action)', borderWidth: '2px', borderStyle: 'solid', borderColor: 'currentColor', shadow: RAISED },
      disabled: { background: 'var(--flat-bg)', color: 'var(--flat-ink)', borderColor: 'var(--flat-border)', shadow: 'none' },
      active: { shadow: PRESSED },
    },
    variants: [
      { name: 'enter', attrs: { 'data-action': 'enterLeft' },
        expect: { rest: { color: 'var(--mh-op-ink)' } } },
      { name: 'leave', attrs: { 'data-action': 'leaveLeft' },
        expect: { rest: { color: 'var(--mh-op-ink)' } } },
      { name: 'executing', addClasses: ['is-executing'],
        expect: { disabled: { background: '#ffffff', color: 'var(--mh-action)', borderColor: 'currentColor', shadow: PRESSED } },
        exception: 'executing — a move in flight keeps the white face at the pressed depth so the press reads as held, not unavailable' },
    ],
    // The disabled expectation above is itself a declared
    // exception: 'flat-disabled-tint — an unavailable transfer
    // keeps its hue faintly (flat background/ink/border tokens)
    // so its meaning survives, with no ledge'.
    claims: [
      '.play-road button', '.play-road button:disabled', '.play-road button.is-executing:disabled',
      '.play-road button:not(:disabled):active',
      'body:has(> .page .stacked-garages) .play-road button:not(:disabled)',
      'body:has(> .page .stacked-garages) .play-road button:disabled:not(.is-executing)',
      'body:has(> .page .stacked-garages) .play-road button.is-executing:disabled',
      'body:has(> .page .stacked-garages) .play-road button:active:not(:disabled)',
    ],
    anchors: ['data-action="enterLeft"'],
  },
];
