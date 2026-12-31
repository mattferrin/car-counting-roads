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
 *   stores   ['session'], ['local'], or both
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
module.exports = [
  {
    id: 'journey-session',
    pattern: 'counting-worlds:quest-profile:<env>:<profile>[:inverse]',
    stores: ['session'],
    cls: 'gameplay',
    group: 'quest-session',
    lifetime: 'session-mirrored',
    mirrored: 'progress-gated',
    gateAction: 'cleared',
    mirrorEvidence: ['root.localStorage.setItem(durableKey'],
    servedBack: true,
    validators: [{ name: 'validSession', file: 'power-of-ten.js', contains: ['validSession(stored)', 'validSession(durable)'] }, { name: 'validFollowUp', file: 'power-of-ten.js', contains: ['validFollowUp: function'], callFile: 'quest-progression.js', callContains: 'options.validFollowUp(exercise, stored)' }],
    scope: 'environment + profile; the :inverse suffix scopes an inverse pair',
    shapes: [/^counting-worlds:§$/],
    sites: [
      'adult-nav.js::questSession::keys[i]',
      'power-of-ten.js::loadSession::sessionKey',
      'power-of-ten.js::persist::sessionKey',
    ],
    anchors: ['counting-worlds:', 'counting-worlds:quest-profile:', 'quest-profile:/:'],
    boundary: {
      mirror: 'Mirrored under durable-mirror while the journey has work in progress; the mirror is removed when the journey settles idle.',
      gate: 'Cleared at gate arrival: the gate clears the whole tab session before anything reads state, so no journey survives a gate arrival and adult-nav\u2019s continuation derivation only ever applies to returns that land on a gameplay page (which never load the gate).',
      restore: 'The live session copy wins; the durable mirror rehydrates the session after an iOS discard only while its journey is still in progress, otherwise the mirror is discarded whole.',
      claim: 'n/a',
    },
  },
  {
    id: 'durable-mirror',
    pattern: 'mathachoo:durable:<any registered session key>',
    stores: ['local'],
    cls: 'gameplay',
    group: 'quest-session',
    lifetime: 'mirror-store',
    bridge: 'This entry IS the mirror store for the quest-session group: its primary store is local by definition, but its endpoint is the group endpoint — the gate loop removes this environment’s mirrors at the same arrival that clears the session copies, and a mirror is only ever read as a fallback for a session record that is itself validated on serve.',
    mirrored: 'itself',
    gateAction: 'cleared',
    gatePrefix: 'mathachoo:durable:',
    servedBack: false,
    scope: 'Prefix mirror of the inner key, which carries the env + profile scope',
    shapes: [/^mathachoo:durable:§$/, /^mathachoo:durable:counting-worlds:§$/],
    sites: [
      'quest-storage.js::mirrorRecord::durableRecordKey(key)',
      'quest-storage.js::clearDurableRecord::durableRecordKey(key)',
      'quest-storage.js::readRecord::durableRecordKey(key)',
      'power-of-ten.js::loadSession::durableKey',
      'power-of-ten.js::persist::durableKey',
    ],
    anchors: ['mathachoo:durable:', 'mathachoo:durable:counting-worlds:'],
    boundary: {
      mirror: 'This entry IS the mirror mechanism: mirrorRecord/persist write it, clearDurableRecord and the journey-settles-idle path remove it, so a completed exercise or settled session leaves nothing behind.',
      gate: 'Removed at gate arrival, this environment only: the gate\u2019s collect-then-remove loop deletes local keys starting \u2018mathachoo:durable:\u2019 that contain this env\u2019s full \u2018quest-profile:<env>:\u2019 segment; the other environment\u2019s mirrors can never match (claimed under gate-clear).',
      restore: 'Read only as a fallback when the session copy is gone (readRecord, loadSession, adult-nav, inverse continuation check).',
      claim: 'n/a',
    },
  },
  {
    id: 'attempt-records',
    pattern: 'mathachoo:attempts:quest-profile:<env>:<profile>:<exId>',
    stores: ['session'],
    cls: 'gameplay',
    group: 'quest-session',
    lifetime: 'session-mirrored',
    mirrored: 'progress-gated',
    gateAction: 'cleared',
    mirrorEvidence: ['mirrorRecord(key, attemptValue)'],
    servedBack: true,
    validators: [{ name: 'validateAttemptState', file: 'prediction-engine.js', contains: ['function validateAttemptState'], callFile: 'quest-attempt.js', callContains: 'P.validateAttemptState(JSON.parse(readRecord(key)))' }],
    scope: 'environment + profile + exercise id',
    shapes: [],
    sites: [
      'quest-attempt.js::persistAttemptState::key',
      'quest-attempt.js::persistAttemptState::k',
      'quest-storage.js::readRecord::key',
    ],
    anchors: ['mathachoo:attempts:'],
    boundary: {
      mirror: 'Mirrored via durable-mirror while the exercise is unfinished; pruned to the current exercise in this scope on every persist.',
      gate: 'Cleared at gate arrival in both stores: the session copy goes with the wholesale session clear, and the durable mirror goes with the gate\u2019s prefix-plus-segment loop (see durable-mirror).',
      restore: 'Session copy first, mirror fallback (the shared readRecord helper, also used by board-records); the parsed state is validated before use and discarded whole if invalid.',
      claim: 'n/a — attempt treasures reroll only for a genuinely new exercise id.',
    },
  },
  {
    id: 'board-records',
    pattern: 'mathachoo:board:quest-profile:<env>:<profile>:<exId>',
    stores: ['session'],
    cls: 'gameplay',
    group: 'quest-session',
    lifetime: 'session-mirrored',
    mirrored: 'progress-gated',
    gateAction: 'cleared',
    mirrorEvidence: ['mirrorRecord(key, boardValue)'],
    servedBack: true,
    validators: [{ name: 'restoreBoardProgress', file: 'addition-quest.js', contains: ['function restoreBoardProgress', 'Array.isArray(saved.moves)'] }, { name: 'restoreBoardProgress', file: 'cancellation-quest.js', contains: ['function restoreBoardProgress', 'Array.isArray(saved.moves)'] }],
    scope: 'environment + profile + exercise id',
    shapes: [],
    sites: [
      'quest-storage.js::persistBoardProgress::key',
      'quest-storage.js::persistBoardProgress::k',
      'quest-storage.js::clearBoardProgress::key',
    ],
    anchors: ['mathachoo:board:'],
    boundary: {
      mirror: 'Mirrored via durable-mirror while the exercise is unfinished; pruned to the current exercise in this scope on every persist.',
      gate: 'Cleared at gate arrival in both stores: the session copy goes with the wholesale session clear, and the durable mirror goes with the gate\u2019s prefix-plus-segment loop (see durable-mirror).',
      restore: 'Loaded through the shared readRecord helper (claimed under attempt-records); a resumed exercise replays the persisted moves, and any inconsistency discards the whole record. A solved exercise clears its record instead of saving, so it never resurrects.',
      claim: 'n/a',
    },
  },
  {
    id: 'explore-state',
    pattern: 'mathachoo:explore:quest-profile:<env>:<profile>',
    stores: ['session'],
    cls: 'gameplay',
    group: 'quest-session',
    lifetime: 'session-mirrored',
    mirrored: 'unconditional',
    gateAction: 'cleared',
    mirrorEvidence: ['root.localStorage.setItem(\'mathachoo:durable:\'+exploreKey'],
    servedBack: true,
    validators: [{ name: 'restoreExplore', file: 'free-play-controller.js', contains: ['restoreExplore', 'Number.isInteger(saved.left)', 'enabled.includes(saved.operation)'] }],
    scope: 'environment + profile',
    shapes: [],
    sites: [
      'free-play-controller.js::persistExplore::exploreKey',
      'free-play-controller.js::restoreExplore::exploreKey',
      'adult-nav.js::sessionEstablished::exploreKey',
    ],
    anchors: ['mathachoo:explore:'],
    boundary: {
      mirror: 'Mirrored unconditionally under durable-mirror (Explore has no finished state), unlike the journey mirror which is progress-gated.',
      gate: 'Cleared at gate arrival in both stores: the session copy goes with the wholesale session clear, and the unconditional durable mirror goes with the gate\u2019s prefix-plus-segment loop. adult-nav counts surviving Explore state as an established session only on gameplay-page returns, which never load the gate.',
      restore: 'Session copy first, mirror fallback; quantities and operation are range-checked before adoption.',
      claim: 'n/a',
    },
  },
  {
    id: 'song-claims',
    pattern: 'mathachoo:(ten-in-one|still-ten|here-to-stay|find-out-why|look-again)-played:<dir>[#<exId>]',
    stores: ['session'],
    cls: 'gameplay',
    group: 'quest-session',
    lifetime: 'session-only',
    bridge: 'Claims are session-only by design and are NOT mirrored: a claim is a once-per-exercise flag, not progress, and the gate’s wholesale session clear already gives every gate-passed session a fully unclaimed set — the group endpoint. Mirroring claims would resurrect spent song slots after an iOS discard, the opposite of the group’s restore semantics.',
    mirrored: 'none',
    gateAction: 'cleared',
    servedBack: false,
    scope: 'Serving directory (so /test/ and production never share a claim) + exercise id when the controllers supply one',
    shapes: [],
    sites: [
      'quest-audio.js::played::key',
      'quest-audio.js::markPlayed::key',
      'quest-audio.js::unclaim::key',
    ],
    anchors: [
      /* The five prefixes are constructed at one site, in
       * quest-songs.js, from each song's key — the anchor is
       * that derivation, not five restated literals. */
      "'mathachoo:' + key + '-played:'",
    ],
    boundary: {
      mirror: 'No durable mirror — deliberately: claims live in sessionStorage, so a genuinely new tab session starts unclaimed. An in-realm memory mirror covers storage failure within the page only.',
      gate: 'Cleared at gate arrival: claims live only in sessionStorage, which the gate clears wholesale before Play, so a gate-passed session starts with every song unclaimed.',
      restore: 'A reload or restore of the same exercise keeps its claim, because the claim is keyed by the persisted exercise identity; a new exercise starts unclaimed. One exception (Matt, 2026-12-24): an exercise restored untouched — no moves made, no answer entered — has its Find Out Why claim removed at presentation (quest-audio.js::unclaim, driven by the Solve controllers) so the opening song plays on the return as if new; the other four songs\u2019 claims survive every restore.',
      claim: 'Once per exercise per song — each of the five songs has its OWN claim and playing one never consumes another\u2019s slot. With no exercise identity supplied, the claim falls back to the serving directory alone (once per session at most). A fade caused by answer entry also claims the slot (closeOnFade / closeSongWindows), so a superseded song can never start late.',
    },
  },
  {
    id: 'sound-proof',
    pattern: 'mathachoo:sound-proven',
    stores: ['session'],
    cls: 'gameplay',
    group: 'quest-session',
    lifetime: 'session-only',
    bridge: 'Session-only by design and NOT mirrored: the proof is a fact about THIS tab session\u2019s audio (playback was demonstrated on a Solve page), not progress. A new tab session must re-prove its own sound.',
    mirrored: 'none',
    gateAction: 'cleared',
    servedBack: false,
    scope: 'Tab session: written by any Solve page whose sound judge landed a demonstrated ready (or a playback heal), read once at judge creation by every Solve page in the session',
    shapes: [],
    sites: [
      'solve-sound-judge.js::proofRead::PROOF_KEY',
      'solve-sound-judge.js::proofWrite::PROOF_KEY',
    ],
    anchors: ['mathachoo:sound-proven'],
    boundary: {
      mirror: 'No durable mirror — deliberately: the proof lives in sessionStorage, so a genuinely new tab session starts unproven and its first pages judge cold.',
      gate: 'Cleared at gate arrival with the wholesale session clear, so a gate-passed session re-proves on its first demonstrated exercise; state-link entries bypass the gate and keep the proof within the tab session, which is exactly the inheritance Repro 16 requires.',
      restore: 'A page booting with the proof standing inherits WORKING (solve-sound-judge.js): its cold judgement may not convict the session, and demotion is by observation only (a play on that page settling silent, or the next deal\u2019s judgement). Proof a page writes itself never shields its own cold failures — the read happens once, at judge creation.',
      claim: 'n/a',
    },
  },
  {
    id: 'entered-marker',
    pattern: 'mathachoo:entered:<env>',
    stores: ['session'],
    cls: 'gameplay',
    group: 'quest-session',
    lifetime: 'session-only',
    bridge: 'The marker is session-only and never mirrored — the #62 failure shape (marker in one lifetime, journey in another, Back bouncing to the gate) is bridged by re-derivation, not by mirroring the marker: after an iOS discard, adult-nav re-derives entry from a surviving journey (live or mirrored) and never from this marker alone, so the marker’s shorter lifetime can never strand a restored journey.',
    mirrored: 'none',
    gateAction: 'cleared',
    servedBack: false,
    scope: 'environment',
    shapes: [/^mathachoo:entered:§$/],
    sites: [
      'adult-nav.js::hasEntered::enteredKey()',
      'adult-nav.js::markEntered::enteredKey()',
    ],
    anchors: ['mathachoo:entered:'],
    boundary: {
      mirror: 'None — and deliberately not needed: entry after an iOS discard is re-derived from a surviving journey (live or mirrored), never from this marker alone.',
      gate: 'The gate\u2019s wholesale session clear removes any previous marker on arrival; the gate\u2019s own Play forward() then re-sets it on the way out. The marker never locks the gate itself.',
      restore: 'Absence on a fresh navigation to a post-Play page bounces to the gate; reload, history and BFCache never bounce; storage failure fails open. One declared direct-entry writer besides Play: games.js, for an arrival carrying a state-link fragment \u2014 #wordQuest=session (the Word Solve page\u2019s Back chip target and the placement state link) or #countQuest=session (the Count Solve page\u2019s Back chip target and its placement state link) — state links are direct entry, so such an arrival records the marker for its session exactly as Play does; ordinary arrivals never write it.',
      claim: 'n/a',
    },
  },
  {
    id: 'solve-session-plan',
    pattern: 'solve-session:<env>',
    stores: ['session'],
    cls: 'gameplay',
    group: 'quest-session',
    lifetime: 'session-only',
    bridge: 'The unified Solve plan is session-only and never mirrored, like the entered marker in this group: it is a dealing schedule for the current tab session, not progress. If it is lost (iOS discard, storage failure) nothing strands — every Solve page plays its own subject standalone without a plan, and the word rotation snapshot the plan carries is a convenience copy whose loss only restarts the word rotation, exactly as a Back-to-picker word visit always has.',
    mirrored: 'none',
    gateAction: 'cleared',
    servedBack: true,
    validators: [{ name: 'read', file: 'solve-session.js', contains: ['plan.v !== PLAN_VERSION'] }],
    scope: 'environment',
    shapes: [/^solve-session:§$/],
    sites: [
      'solve-session.js::read::planKey()',
      'solve-session.js::save::planKey()',
    ],
    anchors: ['solve-session:'],
    boundary: {
      mirror: 'None — deliberately: the plan schedules one tab session\u2019s mix; a discarded plan degrades the session to single-subject play on whichever page returns, never to a bounce or a broken restore.',
      gate: 'Cleared at gate arrival with the wholesale session clear, so a new human play session at the gate always starts without a plan; the picker writes a fresh plan on Play.',
      restore: 'Read back by the Solve pages at their Next-boundary handoff and by the word page at a plan-driven arrival (solve-session.js::wordArrival consumes the pending-word mark once); a malformed or stale-version record reads as no plan and play continues single-subject.',
      claim: 'n/a',
    },
  },
  {
    id: 'entered-probe',
    pattern: 'mathachoo:entered-probe',
    stores: ['session'],
    cls: 'deploy-bookkeeping',
    group: null,
    lifetime: 'transient',
    mirrored: 'none',
    gateAction: 'self-removed',
    servedBack: false,
    scope: 'none (fixed key)',
    shapes: [/^mathachoo:entered-probe$/],
    sites: [],
    anchors: ['mathachoo:entered-probe'],
    boundary: {
      mirror: 'n/a',
      gate: 'Written and removed inside adult-nav\u2019s bounce check itself, so nothing persists to clear; any remnant would go with the gate\u2019s wholesale session clear.',
      restore: 'Transient writability probe: set and immediately removed; if the write throws, the gate fails open instead of looping.',
      claim: 'n/a',
    },
  },
  {
    id: 'power-observations',
    pattern: 'power-ten:(addition|cancellation):quest-profile:<env>:<profile>:(regrouping|other)',
    stores: ['local'],
    cls: 'gameplay',
    group: 'quest-session',
    lifetime: 'local-gate-cleared',
    bridge: 'Power’s last-three observations are local, not session, because they must survive the addition↔subtraction page forwards that carry a session through mixed Solve — but their endpoint is the group endpoint: the gate loop deletes this environment’s power-ten: keys at arrival, so per-child history starts at zero for each gate-passed session exactly like the rest of the group. This entry is in the gate-clear set by its registered class, not by its naming pattern (the #86 near-miss).',
    mirrored: 'none',
    gateAction: 'cleared',
    gatePrefix: 'power-ten:',
    servedBack: true,
    validators: [{ name: 'observations', file: 'power-of-ten.js', contains: ['function observations', 'typeof value === \'boolean\''] }],
    scope: 'operation + environment + profile + regrouping kind',
    shapes: [/^§:§$/],
    sites: [],
    anchors: ['power-ten:addition:', 'power-ten:cancellation:', "'regrouping'", "'other'"],
    boundary: {
      mirror: 'None — localStorage is the primary store (the last three correctness observations per operation and kind). NOTE: this family does NOT follow the mathachoo:durable: naming pattern; it was found only by a full-repo sweep in the gate-clear audit, which is exactly the failure this registry exists to prevent.',
      gate: 'Removed at gate arrival: the gate\u2019s loop deletes local keys starting \u2018power-ten:\u2019 that contain this env\u2019s full \u2018quest-profile:<env>:\u2019 segment, so per-child Power performance history starts at zero for each gate-passed session; the other environment\u2019s history is untouched.',
      restore: 'Read directly on lesson selection; non-boolean entries are filtered and the list is truncated to the last three.',
      claim: 'n/a',
    },
  },
  {
    id: 'quest-config',
    pattern: 'quest-config:<env>:<profile>',
    stores: ['local'],
    cls: 'settings',
    group: 'parent-config',
    lifetime: 'local-kept',
    mirrored: 'none',
    gateAction: 'kept',
    servedBack: true,
    validators: [{ name: 'normalizeConfig', file: 'profiles.js', contains: ['function normalizeConfig', 'normalizeConfig(stored, name'] }],
    scope: 'environment + profile',
    shapes: [/^quest-config:§:§$/],
    sites: [
      'profiles.js::loadConfig::configStorageKeyFor(pathname, name)',
      'profiles.js::saveConfig::configStorageKeyFor(pathname, name)',
    ],
    anchors: ['quest-config:'],
    boundary: {
      mirror: 'n/a — localStorage is the primary store.',
      gate: 'Kept, always: parent configuration is a setting, not gameplay. The gate\u2019s removal loop only targets \u2018mathachoo:durable:\u2019/\u2018power-ten:\u2019 keys, and the gate reads config (theme, resolution-pending) after the clear; Parental settings writes it.',
      restore: 'Read at every entry point through profiles.loadConfig, the one read path; normalized against the default profile on load. The record also carries the Word Solve settings as its `wordQuest` section (the section rides this key — there is no separate Words key), and Count Solve\u2019s spans and operation switches ride that same section as its `counting` / `countOperations` fields: word-quest-settings.js\u2019s store is the section\u2019s only writer, validating it with its validSettings on every read and falling back to the Words defaults on any defect or absence; profiles.normalizeConfig preserves the section untouched, and parent-settings.js takes it from storage at save time so the two writers cannot clobber each other.',
      claim: 'n/a',
    },
  },
  {
    id: 'quest-config-legacy',
    pattern: 'quest-config:/ayan/:ayan | quest-config:/aliya/:aliya',
    stores: ['local'],
    cls: 'settings',
    group: 'parent-config',
    lifetime: 'local-kept',
    mirrored: 'none',
    gateAction: 'kept',
    servedBack: true,
    validators: [{ name: 'normalizeConfig', file: 'profiles.js', contains: ['function normalizeConfig'], callFile: 'profiles.js', callContains: 'normalizeConfig(legacyStored, name' }],
    scope: 'retired kid environments (fixed keys)',
    shapes: [],
    sites: ['profiles.js::loadConfig::LEGACY_KID_CONFIG_KEYS[i]'],
    anchors: ['quest-config:/ayan/:ayan', 'quest-config:/aliya/:aliya'],
    boundary: {
      mirror: 'n/a',
      gate: 'Kept — read once by loadConfig\u2019s adoption, never written.',
      restore: 'One-time adoption only: when this environment has no stored config, the first legacy config found is normalized and saved under quest-config; no other storage migrates.',
      claim: 'n/a',
    },
  },
  {
    id: 'quest-level',
    pattern: 'quest-level:<env>',
    stores: ['local'],
    cls: 'settings',
    group: 'parent-config',
    lifetime: 'local-kept',
    mirrored: 'none',
    gateAction: 'kept',
    servedBack: false,
    scope: 'environment',
    shapes: [],
    sites: ['profiles.js::loadConfig::levelStorageKeyFor(pathname)'],
    anchors: ['quest-level:'],
    boundary: {
      mirror: 'n/a',
      gate: 'Kept.',
      restore: 'Read-only in this tree: the legacy Easy/Medium/Big level feeds config normalization in loadConfig. Nothing writes it any more. (Missed by the gate-clear audit\u2019s starting checklist; caught by this registry\u2019s source scan.)',
      claim: 'n/a',
    },
  },
  {
    id: 'quest-prefixed-settings',
    pattern: '(aq|cq)-<name>',
    stores: ['local'],
    cls: 'settings',
    group: 'parent-config',
    lifetime: 'local-kept',
    mirrored: 'none',
    gateAction: 'kept',
    servedBack: false,
    scope: 'Per-quest prefix (aq = addition quest page, cq = cancellation quest page); the store()/read() helpers are single-source in quest-storage.js (slice 4) with the prefix as the factory’s one declared parameter (deps.prefix, passed as a literal by each quest)',
    shapes: [],
    sites: [
      'quest-storage.js::store::prefix + k',
      'quest-storage.js::read::prefix + k',
    ],
    anchors: ['aq-', 'cq-'],
    boundary: {
      mirror: 'n/a — localStorage is the primary store.',
      gate: 'Kept (settings).',
      restore: 'Read through the shared read() helper (quest-storage.js, instantiated per quest with its own prefix) with a default; this entry is the carrier for theme-keys, sound-prefs and victory-voice-flip, whose specific keys are registered separately below.',
      claim: 'n/a',
    },
  },
  {
    id: 'theme-keys',
    pattern: '(aq|cq)-theme',
    stores: ['local'],
    cls: 'settings',
    group: 'parent-config',
    lifetime: 'local-kept',
    mirrored: 'none',
    gateAction: 'kept',
    servedBack: false,
    scope: 'Per-quest prefix; values cars | mermaids',
    shapes: [/^aq-theme$/, /^cq-theme$/],
    sites: [],
    anchors: ['aq-theme', 'cq-theme'],
    via: 'quest-prefixed-settings',
    boundary: {
      mirror: 'n/a',
      gate: 'Kept. Parent config\u2019s theme wins where present; these are the per-page fallback read by the quest pages\u2019 inline pre-paint script.',
      restore: 'Read before first paint; an unrecognized value falls back to the default world.',
      claim: 'n/a',
    },
  },
  {
    id: 'sound-prefs',
    pattern: '(aq|cq|cp)-sound',
    stores: ['local'],
    cls: 'settings',
    group: 'parent-config',
    lifetime: 'local-kept',
    mirrored: 'none',
    gateAction: 'kept',
    servedBack: false,
    scope: 'Per-surface prefix: aq/cq for the two Solve quests, cp for Explore and the legacy game',
    shapes: [/^aq-sound$/, /^cq-sound$/, /^cp-sound$/, /cq-sound§aq-sound/],
    sites: [
      'holiday-engine.js::soundOn::keys[i]',
      'quest-clip-preload.js::soundOn::k',
    ],
    anchors: ['aq-sound', 'cq-sound', 'cp-sound'],
    boundary: {
      mirror: 'n/a — localStorage is the primary store.',
      gate: 'Kept (setting).',
      restore: 'Each Solve quest reads its own prefix first, then the other quest\u2019s (dual-write on toggle keeps them in step, because the unified Quest crosses pages). Holiday effects and the clip preload read all three as evidence of sound-on. A missing value means on (except holiday soundOn(), which treats no evidence as off).',
      claim: 'n/a',
    },
  },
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
  {
    id: 'release-sha',
    pattern: 'cq-release-sha:<env> | cq-reloaded-for-sha:<env>[:nav]',
    stores: ['session'],
    cls: 'deploy-bookkeeping',
    group: null,
    lifetime: 'session-only',
    mirrored: 'none',
    gateAction: 'cleared',
    servedBack: false,
    scope: 'environment (storage keys are per-environment; release-check never compares across slices)',
    shapes: [],
    sites: [
      'release-check.js::getStored::key',
      'release-check.js::setStored::key',
    ],
    anchors: ['cq-release-sha:', 'cq-reloaded-for-sha:'],
    boundary: {
      mirror: 'n/a',
      gate: 'Cleared at gate arrival, wholesale with sessionStorage — safe, per the gate script\u2019s own reasoning: the no-stored-SHA fallback is \u201cdo nothing\u201d, the stale decision compares the page\u2019s embedded SHA (never the stored one), and release-check\u2019s store-and-reload are synchronous inside its own callback, so the clear cannot interleave. Gameplay pages never load the gate, so their stale-tab heal is unchanged.',
      restore: 'A stored SHA that differs from the page\u2019s embedded SHA marks the tab stale; the reloaded-for marker suppresses a second heal. A failed fetch never reloads, whatever the keys hold.',
      claim: 'n/a',
    },
  },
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
    id: 'telemetry-probe',
    pattern: 'mathachoo:analytics-probe',
    stores: ['local'],
    cls: 'consent',
    group: null,
    lifetime: 'transient',
    mirrored: 'none',
    gateAction: 'self-removed',
    servedBack: false,
    scope: 'none (fixed key)',
    shapes: [],
    sites: [
      'telemetry.js::persistenceProven::PROBE_KEY',
    ],
    anchors: ['mathachoo:analytics-probe'],
    boundary: {
      mirror: 'n/a',
      gate: 'Kept.',
      restore: 'Transient: written to prove persistence, read back, and removed in the same check.',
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
  {
    id: 'seasonal-offset',
    pattern: 'mathachoo:/test/:seasonalOffsetMs',
    stores: ['local'],
    cls: 'test-tooling',
    group: null,
    lifetime: 'local-kept',
    mirrored: 'none',
    gateAction: 'kept',
    servedBack: false,
    scope: 'Test environment only (fixed key; the tooling page exists only in the test slice)',
    shapes: [],
    sites: [
      'scripts/seasonal/seasonal-clock.js::now::key',
      'scripts/seasonal/seasonal-clock.js::save::key',
    ],
    anchors: ['mathachoo:/test/:seasonalOffsetMs'],
    boundary: {
      mirror: 'n/a',
      gate: 'Kept (test tooling; outside the gate loop\u2019s two target prefixes).',
      restore: 'Read by the seasonal clock on the test slice to offset the calendar; removed on reset.',
      claim: 'n/a',
    },
  },
  {
    id: 'error-trap-log',
    pattern: 'mathachoo:/test/:errorTrapLog',
    stores: ['local'],
    cls: 'test-tooling',
    group: null,
    lifetime: 'local-kept',
    mirrored: 'none',
    gateAction: 'kept',
    servedBack: false,
    scope: 'Test environment only (fixed key; the trap script exists only in the test slice)',
    shapes: [],
    sites: [
      'scripts/seasonal/error-trap.js::read::key',
      'scripts/seasonal/error-trap.js::record::key',
    ],
    anchors: ['mathachoo:/test/:errorTrapLog'],
    boundary: {
      mirror: 'n/a',
      gate: 'Kept (test tooling; outside the gate loop\u2019s two target prefixes).',
      restore: 'Read by the /test/ error trap to append the next captured error; capped at the last 20 entries, never transmitted anywhere.',
      claim: 'n/a',
    },
  },
  {
    id: 'gate-clear',
    pattern: '(no key — the gate\u2019s whole-store constructs in index.html)',
    stores: ['session', 'local'],
    cls: 'gameplay',
    group: null,
    lifetime: 'mechanism',
    mirrored: 'none',
    gateAction: 'mechanism',
    servedBack: false,
    scope: 'This environment: the session side is the whole tab session; the local side is filtered to this env\u2019s full \u2018quest-profile:<env>:\u2019 segment under the \u2018mathachoo:durable:\u2019 / \u2018power-ten:\u2019 prefixes',
    shapes: [],
    sites: ['index.html::<top>::doomed[j]'],
    constructs: [
      'index.html::<top>::sessionStorage.clear()',
      'index.html::<top>::localStorage.key(i)',
    ],
    anchors: ['sessionStorage.clear()', 'quest-profile:'],
    boundary: {
      mirror: 'This entry IS the anti-mirror boundary: it deletes this environment\u2019s durable mirrors at gate arrival. Returns that land on a gameplay page never load the gate, so in-session mirror restore is untouched.',
      gate: 'Runs at the very start of the gate\u2019s inline script, before any element or config read and before Play can be pressed: sessionStorage.clear() wholesale, then collect-then-remove over localStorage.key(i) — collect first, so removal cannot disturb the iteration — deleting the keys the loop matches. The removeItem(doomed[j]) site is claimed here; the keys it removes belong to durable-mirror and power-observations, whose entries declare this behaviour.',
      restore: 'n/a — the constructs read no gameplay state; Play re-sets the entered marker after the clear.',
      claim: 'n/a',
    },
  },
  {
    id: 'record-pruning',
    pattern: '(no key — sessionStorage.key(i) prune loops in the two Solve quests)',
    stores: ['session'],
    cls: 'gameplay',
    group: null,
    lifetime: 'mechanism',
    mirrored: 'none',
    gateAction: 'mechanism',
    servedBack: false,
    scope: 'The calling record\u2019s own scope (environment + profile, via the attempt scope key)',
    shapes: [],
    sites: [],
    constructs: [
      'quest-attempt.js::persistAttemptState::sessionStorage.key(i)',
      'quest-storage.js::persistBoardProgress::sessionStorage.key(i)',
    ],
    anchors: [],
    boundary: {
      mirror: 'A pruned record also clears its durable mirror (clearDurableRecord), so a prune can never leave a mirror behind to resurrect a stale exercise.',
      gate: 'n/a — pruning runs inside gameplay pages; a gate arrival clears the whole session anyway.',
      restore: 'The loop enumerates session keys but removes only records under the caller\u2019s own registered prefix (\u2018mathachoo:attempts:\u2019 / \u2018mathachoo:board:\u2019) whose key differs from the current exercise\u2019s — the current exercise is the only one that can resume.',
      claim: 'n/a',
    },
  },
];
