'use strict';
/* Storage registry — the 'voice-parity' group piece (contract-first
 * Step 2, 2026-12-31). storage-registry.cjs (the index) assembles
 * every group piece into the one registry its suite reads; this
 * file is the storage contract's DATA for the 'voice-parity' piece: a
 * change here selects that piece's registered areas plus the
 * storage suite (see scripts/map-data/contracts/). Entry fields
 * and the growth rules are documented in the index header.
 */
module.exports = [
{
    id: 'victory-voice-flip',
    pattern: '(aq|cq)-victory-voice-flip:<profile>',
    stores: ['local'],
    cls: 'cosmetic',
    group: 'voice-parity',
    lifetime: 'local-kept',
    mirrored: 'none',
    gateAction: 'kept',
    servedBack: false,
    scope: 'Per-quest prefix + profile',
    shapes: [],
    sites: [],
    anchors: ['victory-voice-flip:'],
    via: 'quest-prefixed-settings',
    boundary: {
      mirror: 'n/a',
      gate: 'Kept (cosmetic: the gate\u2019s removal loop only targets \u2018mathachoo:durable:\u2019/\u2018power-ten:\u2019 prefixes, and this key lives in localStorage, not the cleared session).',
      restore: 'Read and flipped through the quests\u2019 store()/read() helpers so victory narration alternates voices; carries no progress content.',
      claim: 'n/a',
    },
  },
{
    id: 'attempt-voice-flip',
    pattern: 'mathachoo:attempt-voice-flip:quest-profile:<env>:<profile>',
    stores: ['local'],
    cls: 'cosmetic',
    group: 'voice-parity',
    lifetime: 'local-kept',
    mirrored: 'none',
    gateAction: 'kept',
    servedBack: false,
    scope: 'environment + profile (the attempt scope)',
    shapes: [],
    sites: [
      'quest-attempt.js::ensureAttemptState::flipKey',
    ],
    anchors: ['mathachoo:attempt-voice-flip:'],
    boundary: {
      mirror: 'n/a — written directly to localStorage, not through the durable mirror, despite living beside the attempt records.',
      gate: 'Kept (cosmetic: a localStorage key outside the gate loop\u2019s two target prefixes).',
      restore: 'Read and flipped when an attempt state is ensured, so attempt feedback alternates voices; carries no progress content.',
      claim: 'n/a',
    },
  },
];
