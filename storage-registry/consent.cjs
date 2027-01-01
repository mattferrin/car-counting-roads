'use strict';
/* Storage registry — the 'consent' group piece (contract-first
 * Step 2, 2026-12-31). storage-registry.cjs (the index) assembles
 * every group piece into the one registry its suite reads; this
 * file is the storage contract's DATA for the 'consent' piece: a
 * change here selects that piece's registered areas plus the
 * storage suite (see scripts/map-data/contracts/). Entry fields
 * and the growth rules are documented in the index header.
 */
module.exports = [
{
    id: 'telemetry-opt-out',
    pattern: 'mathachoo:analytics-opt-out',
    stores: ['local'],
    cls: 'consent',
    group: 'consent',
    lifetime: 'local-kept',
    mirrored: 'none',
    gateAction: 'kept',
    servedBack: false,
    scope: 'none (fixed key, per origin)',
    shapes: [],
    sites: [
      'telemetry.js::readPreference::OPT_OUT_KEY',
      'telemetry.js::write::key',
    ],
    anchors: ['mathachoo:analytics-opt-out'],
    boundary: {
      mirror: 'n/a',
      gate: 'Kept, always: a consent choice is not gameplay, and the gate\u2019s removal loop never targets it.',
      restore: 'Read on telemetry init; the shared write() helper claimed here is also the write path for gpc-ack.',
      claim: 'n/a',
    },
  },
{
    id: 'gpc-ack',
    pattern: 'mathachoo:gpc-notice-ack',
    stores: ['local'],
    cls: 'consent',
    group: 'consent',
    lifetime: 'local-kept',
    mirrored: 'none',
    gateAction: 'kept',
    servedBack: false,
    scope: 'none (fixed key)',
    shapes: [],
    sites: ['telemetry.js::acknowledged::ACK_KEY'],
    anchors: ['mathachoo:gpc-notice-ack'],
    boundary: {
      mirror: 'n/a',
      gate: 'Kept, always (consent record).',
      restore: 'Read to decide whether the GPC notice still needs showing; written through telemetry\u2019s write() helper (claimed under telemetry-opt-out).',
      claim: 'n/a',
    },
  },
];
