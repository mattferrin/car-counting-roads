'use strict';
/* Pressable contract registry — every pressable element in the
 * codebase, declared once, with the face the cascade must resolve
 * for it: background, text colour, border and ledge (box-shadow),
 * in its rest, disabled and pressed states.
 *
 * Why this exists (Matt, 2026-12-24): Button Whites A — flat pure
 * white face, colour in text/icon/border, a raised 5px ledge, flat
 * when disabled, squashed to the pressed ledge when active — is
 * the cue a four-year-old learns as "this is the thing to tap".
 * But it was never one rule: it was ~30 hand-written one-off rules
 * in mathachoo-harmony.css plus two more hand-enumerated lists
 * (the disabled-flat list and the pressed list), kept in sync by
 * memory across 24 stylesheets. The face half was unified on
 * 2026-12-24, under this guard: one shared rule in
 * mathachoo-harmony.css now carries the white face for the whole
 * registered set (a plain selector list, so each selector keeps
 * its own specificity), the ownership rule carries the ledge,
 * and per-pressable rules declare only what genuinely differs;
 * the disabled/pressed lists remain hand-enumerated and claimed
 * below. The December ledger counts 12
 * cascade/layout bugs in this class, and the worst of them — the
 * banner Next that rendered solid world-colour whenever no
 * holiday was active (PR #85) — was a specificity accident in
 * exactly those hand-kept lists, invisible in every Christmas
 * play session and on a timer to surface in production on Jan 2.
 * The one suite that modelled the cascade (banner-next-whites)
 * covered exactly one button.
 *
 * pressable-contract.test.cjs generalises that suite's
 * specificity-faithful resolver to this whole registry: it
 * resolves background / color / box-shadow / border for every
 * registered pressable, on every page that links it, in holiday
 * and no-holiday states (with each holiday pack sheet appended,
 * as the runtime injects it), across every linked sheet in real
 * document order — and it statically scans every sheet for a
 * face declaration on an unregistered button-like selector.
 * A new pressable therefore cannot ship silently: it must be
 * registered, with its face class decided, in the same change
 * that introduces it (see AGENTS.md).
 *
 * Entry fields:
 *   id         stable name used in failure messages
 *   kind       pressable | surface | retired
 *   pages      page ids (see PAGES) the element appears on
 *   element    { tag, id?, classes, attrs? } — the element itself
 *   ancestors  chain slots between <body> and the element,
 *              outermost first: { tag?, id?, classes? }
 *   themes     true when the entry is also resolved under
 *              body[data-theme="mermaids"] (default cars)
 *   pattern    true when the entry is also resolved with
 *              body.pattern-choices set (banner entries)
 *   installStates true when also resolved under each
 *              body[data-install-state=...] (install page)
 *   exception  null, or the declared reason this pressable does
 *              not wear the plain Button Whites face (a selected
 *              segment tint, the semantic-green confirm, quiet
 *              adult text, an armed/emphasis state colour...)
 *   expect     { rest, disabled?, active? } — the resolved face:
 *              { background?, color?, borderWidth?, borderStyle?,
 *                borderColor?, shadow? }; a prop left out is not
 *              checked for that state; shadow 'none' means flat.
 *   variants   state variants of the same element (extra classes,
 *              attributes, body classes, a checked/disabled inner
 *              input, a theme): each is resolved as its own
 *              target with its expect merged over the base expect.
 *   claims     selector strings (whitespace-normalised, exactly
 *              as they appear in a sheet) or regexes claiming the
 *              face-declaring selectors this entry owns. Every
 *              button-like face selector in the scanned sheets
 *              must be claimed by exactly one entry; every claim
 *              must match a real selector. Shared :is(...) list
 *              selectors are claimed by one named entry and say
 *              so in a comment.
 *   anchors    literal strings that must appear in the HTML/JS
 *              source (proof the element exists; CSS alone does
 *              not prove an element).
 *   vocab      extra class/id names this entry contributes to the
 *              scanner's button-like vocabulary (variant classes
 *              are added automatically).
 *
 * Surfaces are the tappable/modal cards whose face grammar is
 * "ring or hairline only, never a ledge" (PRs #36–#38): the
 * adult-overlay card, the keypad card, the games-page cards and
 * the startup recovery card.
 *
 * Retired entries claim selectors whose element no longer exists
 * (the legacy level picker, the storybook theme pill): the rules
 * are still in the sheets, so they are declared here instead of
 * silently escaping the scan.
 *
 * Out of scope, deliberately: the legacy Play pages
 * (addition-play.html, cancellation-garage.html — unlinked, they
 * predate Button Whites and do not load mathachoo-harmony.css)
 * and their exclusive sheet cancellation-garage.css; the unlinked
 * themes.css; and the dev-only quest-celebration-preview.html.
 */

/* Step 2 split (2026-12-31): the page table lives in
 * pressable-registry/pages.cjs and the entries in per-family
 * pieces under pressable-registry/ (the pressable contract's
 * pieces, split along the entries' pages field); this index
 * assembles them in the registry's original order. Adding an
 * entry: put it in its page family's piece file (the shared
 * piece for an entry spanning families) and add its id to ORDER
 * here, in the same change. */
const { PAGES } = require('./pressable-registry/pages.cjs');
const PIECE_GATE_SITE = require('./pressable-registry/gate-site.cjs');
const PIECE_SHARED = require('./pressable-registry/shared.cjs');
const PIECE_QUEST_TWINS = require('./pressable-registry/quest-twins.cjs');
const PIECE_SUBJECT_PAGES = require('./pressable-registry/subject-pages.cjs');
const PIECE_EXPLORE = require('./pressable-registry/explore.cjs');
const ENTRIES_BY_ID = new Map([...PIECE_GATE_SITE, ...PIECE_SHARED, ...PIECE_QUEST_TWINS, ...PIECE_SUBJECT_PAGES, ...PIECE_EXPLORE].map((e) => [e.id, e]));
const ORDER = ["gate-start","world-toggle","world-choice","parent-choice","range-handle","parent-resolution-confirm","adult-link","choose-world-cars","choose-world-mermaids","choose-game-card","install-primary","install-play","privacy-return","adult-back","adult-overlay-card","banner-next","banner-next-regroup","banner-next-power","banner-next-transfer","banner-next-review","banner-super","banner-normal","i-know","super-peek","super-promise-go","choice-btn","sound-pill","top-home","keypad-key","keypad-confirm","keypad-close","keypad-peek","keypad-speaker","keypad-card","power-title-button","power-speak-button","visit-sing-button","celebration-sing-button","power-choices-button","pattern-eraser","pattern-token","pattern-play-choice","pattern-play-undo","down-cue","inverse-replay","startup-retry","startup-wait","startup-back","startup-recovery-card","wq-banner-next","chant-replay","wq-submit","wq-key-live","wq-key-small","wq-mod","wq-chip","wq-big-btn","wq-mic","cq-banner-next","cq-chant-replay","cq-entry-replay","cq-decode-replay","cq-key-live","cq-key-small","cq-chip","cq-submit","sq-banner-next","sq-chant-replay","sq-choice","sq-chip","sq-submit","subject-visit-sing-button","subject-celebration-sing-button","operation-switch","operation-switch-button","play-wheel","play-road-button","level-card-retired","theme-pill-retired"];
const ENTRIES = ORDER.map((id) => ENTRIES_BY_ID.get(id));

module.exports = { PAGES, ENTRIES };
