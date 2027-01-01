'use strict';
/* Pressable registry — the page table (contract-first Step 2,
 * 2026-12-31). pressable-registry.cjs (the index) assembles the
 * per-family entry pieces under pressable-registry/ into the one
 * registry its suite reads; this file is the pressable
 * contract's shared DATA: the pages every piece resolves
 * against. A change here selects the pressable-shared piece's
 * scope (see scripts/map-data/contracts/).
 */

const RAISED = 'var(--pc-raised)';
const PRESSED = 'var(--pc-pressed)';

const PAGES = [
  { id: 'gate', html: 'index.html', features: [] },
  { id: 'games', html: 'games.html', features: [] },
  { id: 'install', html: 'install.html', features: [] },
  { id: 'privacy', html: 'privacy.html', features: ['main:not(.page)'] },
  { id: 'addition-quest', html: 'addition-quest.html', features: ['.page .stacked-garages'] },
  { id: 'cancellation-quest', html: 'cancellation-quest.html', features: ['.page .stacked-garages'] },
  { id: 'explore', html: 'free-play.html', features: ['.page .stacked-garages', '.page #operation-switch'] },
  { id: 'word-quest', html: 'word-quest.html', features: ['.page .wq-board'] },
  { id: 'count-quest', html: 'count-quest.html', features: ['.page .cq-board'] },
  { id: 'shape-quest', html: 'shape-quest.html', features: ['.page .sq-board'] },
];
const QUESTS = ['addition-quest', 'cancellation-quest'];
const NAV_PAGES = ['gate', 'games', 'addition-quest', 'cancellation-quest', 'explore', 'word-quest', 'count-quest', 'shape-quest'];

module.exports = { PAGES, NAV_PAGES, QUESTS, RAISED, PRESSED };
