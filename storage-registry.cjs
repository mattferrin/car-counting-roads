'use strict';
/* Storage registry — every Web Storage key pattern in the codebase,
 * declared once, with its class and its behaviour at the three
 * hand-maintained boundaries:
 *
 *   mirror  — the durable mirror / restore boundary: is the record
 *             copied into localStorage under 'mathachoo:durable:'
 *             so it survives iOS discarding a backgrounded tab, and
 *             what happens on return?
 *   gate    — the landing-gate boundary: what happens to the key
 *             when a session arrives at the gate and presses Play?
 *             Gate-clear (PR #86) HAS landed: arriving at the gate
 *             is a new human play session, so the gate's inline
 *             script — before anything reads state and before Play
 *             can be pressed — clears the whole tab session
 *             (sessionStorage.clear()) and removes this
 *             environment's durable mirrors and Power history
 *             (local keys starting 'mathachoo:durable:' or
 *             'power-ten:' that contain the full
 *             'quest-profile:<env>:' segment). Settings, consent,
 *             tooling and cosmetic keys are never touched. The
 *             `gate` fields below describe that landed behaviour,
 *             verified entry by entry against the gate script.
 *   restore — read semantics on load: which copy wins, what is
 *             validated, what is discarded.
 *   claim   — once-per-exercise semantics, where the key is a
 *             claim rather than a record (songs only).
 *
 * storage-registry.test.cjs statically scans the source for every
 * storage call and every key-shaped literal and fails when a key
 * pattern has no entry here, or an entry here matches nothing in
 * the source. A new storage key therefore cannot ship silently:
 * it must be registered, with its boundary behaviour decided, in
 * the same change that introduces it.
 *
 * Entry fields:
 *   id       stable name used in failure messages
 *   pattern  human-readable key shape (<env> is '/' or '/test/',
 *            <profile> the profile name, <exId> an exercise id)
 *   stores   ['session'], ['local'], ['cache'], or a combination
 *            ('cache' is Cache Storage — the offline keeper's
 *            sealed shell caches, claimed under release-sha)
 *   cls      gameplay | settings | consent | deploy-bookkeeping |
 *            test-tooling | cosmetic
 *   scope    how the key is namespaced
 *   shapes   regexes matched against scanner call shapes (literal
 *            chunks kept, dynamic chunks collapsed to §)
 *   sites    opaque call sites claimed by this entry, written
 *            'file::function::firstArg' exactly as the scanner
 *            reports them (key built in a variable or accessor)
 *   constructs whole-store constructs claimed by this entry,
 *            written 'file::function::receiver.method(arg)'
 *            exactly as the scanner reports them — every
 *            storage.clear() call and every storage.key(...)
 *            iteration in the non-test source must be claimed
 *            by exactly one entry, like a call site
 *   anchors  literal strings that must appear in the non-test
 *            source (key-construction sites the scanner cannot
 *            shape, e.g. a prefix built in a helper)
 *   via      optional: id of the entry whose shapes carry this
 *            entry's calls (helper-mediated access)
 *   boundary { mirror, gate, restore, claim } — prose, decided
 *            per key; 'n/a' where a boundary does not apply.
 *
 * Growth rules (2026-12-24, from the bug-cause retrospective —
 * the registry is the one declaration point, not a list other
 * code copies by hand):
 *   group / lifetime / bridge — one logical state = one
 *            lifetime. Entries in a group must share a lifetime;
 *            an entry whose lifetime differs must name the
 *            bridging rule in `bridge` (the #62 shape: a marker
 *            in one lifetime, its journey in another, with entry
 *            re-derived from the journey — bridged, not mirrored).
 *   mirrored / gateAction / gatePrefix / mirrorEvidence — the
 *            boundary sets are DERIVED from these fields: the
 *            gate-clear set is every entry with
 *            gateAction 'cleared' (session entries go with the
 *            wholesale session clear; local entries must each
 *            carry the gatePrefix the gate loop in index.html
 *            actually matches), and the durable-mirror set is
 *            every entry with mirrored 'progress-gated' or
 *            'unconditional', each pinned by mirrorEvidence
 *            found in the real mirror code. The suite verifies
 *            the parsed gate/mirror code produces exactly these
 *            derived sets — no hand-maintained second list.
 *   servedBack / validators — a stored record that can be
 *            served back to the game must name its validator(s);
 *            the suite asserts each validator exists and its
 *            read-path call actually appears in the source
 *            (the #31 shape: a stored Power follow-up served
 *            unvalidated — here pinned by validFollowUp, which
 *            power-of-ten supplies and quest-progression calls).
 */
/* Step 2 split (2026-12-31): the entries live in per-group data
 * files under storage-registry/ (the storage contract's pieces);
 * this index assembles them in the registry's original order.
 * Adding an entry: put it in its group's piece file and add its
 * id to ORDER here, in the same change. */
const GROUP_QUEST_SESSION = require('./storage-registry/quest-session.cjs');
const GROUP_UNGROUPED = require('./storage-registry/ungrouped.cjs');
const GROUP_PARENT_CONFIG = require('./storage-registry/parent-config.cjs');
const GROUP_VOICE_PARITY = require('./storage-registry/voice-parity.cjs');
const GROUP_CONSENT = require('./storage-registry/consent.cjs');
const BY_ID = new Map([...GROUP_QUEST_SESSION, ...GROUP_UNGROUPED, ...GROUP_PARENT_CONFIG, ...GROUP_VOICE_PARITY, ...GROUP_CONSENT].map((e) => [e.id, e]));
const ORDER = ["journey-session","durable-mirror","attempt-records","board-records","explore-state","song-claims","sound-proof","entered-marker","solve-session-plan","entered-probe","power-observations","quest-config","quest-config-legacy","quest-level","quest-prefixed-settings","theme-keys","sound-prefs","victory-voice-flip","attempt-voice-flip","release-sha","telemetry-opt-out","telemetry-probe","gpc-ack","seasonal-offset","error-trap-log","gate-clear","record-pruning","rotation-progress"];
module.exports = ORDER.map((id) => BY_ID.get(id));
