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

const ENTRIES = [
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
  {
    id: 'adult-link', kind: 'pressable', pages: NAV_PAGES,
    element: { tag: 'button', classes: ['adult-link'] },
    ancestors: [],
    exception: 'quiet-adult-text — the Parental settings / Privacy entry point stays quiet text so it does not attract children (declared Button Whites exception)',
    expect: { rest: { background: 'none', borderWidth: '0', shadow: 'none' } },
    claims: ['.adult-link'],
    anchors: ['adult-link'],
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

  /* ---------------- the celebration banner ---------------- */
  {
    id: 'banner-next', kind: 'pressable', pages: QUESTS,
    element: { tag: 'button', id: 'new-mystery', classes: ['new-mystery'] },
    ancestors: [{ id: 'celebrate-banner' }],
    pattern: true,
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-action)', borderWidth: '3px', borderStyle: 'solid', borderColor: 'var(--mh-action)', shadow: RAISED },
      disabled: { shadow: 'none' },
      active: { shadow: PRESSED },
    },
    variants: [
      { name: 'pattern-peer', bodyClasses: ['pattern-choices'],
        expect: { rest: { color: '#5a3a00', borderColor: '#b97e06' } } },
    ],
    // Claims include the shared banner :is(...) lists (ownership
    // ledge, disabled-flat, pressed), claimed once, here.
    claims: [
      '.new-mystery',
      'body:has(> .page .stacked-garages):not(.pattern-choices) #celebrate-banner .new-mystery:not(.power-next,.transfer-next)',
      'body:has(> .page .stacked-garages) #celebrate-banner :is(.new-mystery,.normal-mystery,.super-mystery)',
      'body.pattern-choices:has(> .page .stacked-garages) #celebrate-banner :is(.new-mystery,.super-mystery,.normal-mystery)',
      'body.pattern-choices #celebrate-banner :is(.new-mystery, .super-mystery, .normal-mystery)',
      'body.pattern-choices #celebrate-banner :is(.new-mystery, .super-mystery, .normal-mystery):active',
      'body:has(> .page .stacked-garages) #celebrate-banner :is(.new-mystery,.normal-mystery,.super-mystery):disabled',
      'body:has(> .page .stacked-garages) #celebrate-banner :is(.new-mystery,.normal-mystery,.super-mystery):active:not(:disabled)',
    ],
    anchors: ['id="new-mystery"'],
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
    id: 'banner-next-power', kind: 'pressable', pages: QUESTS,
    element: { tag: 'button', classes: ['new-mystery', 'power-next'] },
    ancestors: [{ id: 'celebrate-banner' }],
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: '#925006', borderWidth: '3px', borderStyle: 'solid', borderColor: '#925006', shadow: RAISED },
      disabled: { shadow: 'none' },
      active: { shadow: PRESSED },
    },
    claims: [
      '.celebrate-banner .new-mystery.power-next',
      'body:has(> .page .stacked-garages) #celebrate-banner .new-mystery.power-next',
    ],
    anchors: ['power-next'],
  },
  {
    id: 'banner-next-transfer', kind: 'pressable', pages: QUESTS,
    element: { tag: 'button', classes: ['new-mystery', 'transfer-next'] },
    ancestors: [{ id: 'celebrate-banner' }],
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-action)', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--mh-action)', shadow: RAISED },
      disabled: { shadow: 'none' },
      active: { shadow: PRESSED },
    },
    claims: [
      '.celebrate-banner .new-mystery.transfer-next',
      'body:has(> .page .stacked-garages) #celebrate-banner .new-mystery.transfer-next',
    ],
    anchors: ['transfer-next'],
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
    id: 'banner-super', kind: 'pressable', pages: QUESTS,
    element: { tag: 'button', id: 'super-mystery', classes: ['super-mystery'] },
    ancestors: [{ id: 'celebrate-banner' }],
    pattern: true,
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-power-ink)', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--mh-power-ink)', shadow: RAISED },
      disabled: { shadow: 'none' },
      active: { shadow: PRESSED },
    },
    variants: [
      { name: 'pattern-peer', bodyClasses: ['pattern-choices'],
        expect: { rest: { color: '#5a3a00', borderWidth: '3px', borderColor: '#b97e06' } } },
    ],
    claims: [
      '.super-mystery',
      'body:has(> .page .stacked-garages):not(.pattern-choices) #celebrate-banner .super-mystery',
    ],
    anchors: ['id="super-mystery"'],
  },
  {
    id: 'banner-normal', kind: 'pressable', pages: QUESTS,
    element: { tag: 'button', id: 'normal-mystery', classes: ['normal-mystery'] },
    ancestors: [{ id: 'celebrate-banner' }],
    pattern: true,
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: '#1668d6', borderWidth: '2px', borderStyle: 'solid', borderColor: '#1668d6', shadow: RAISED },
      disabled: { shadow: 'none' },
      active: { shadow: PRESSED },
    },
    variants: [
      { name: 'pattern-peer', bodyClasses: ['pattern-choices'],
        expect: { rest: { color: '#5a3a00', borderWidth: '3px', borderColor: '#b97e06' } } },
    ],
    claims: [
      '.normal-mystery',
      'body:has(> .page .stacked-garages):not(.pattern-choices) #celebrate-banner .normal-mystery',
    ],
    anchors: ['id="normal-mystery"'],
  },

  /* ---------------- Solve controls ---------------- */
  {
    id: 'i-know', kind: 'pressable', pages: QUESTS,
    element: { tag: 'button', id: 'i-know', classes: ['i-know'] },
    ancestors: [{ classes: ['route-step'] }],
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-action)', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--mh-action)', shadow: RAISED },
      disabled: { shadow: 'none' },
      active: { shadow: PRESSED },
    },
    claims: [
      '.route-step .i-know', '.route-step .i-know:active', '.route-step .i-know:disabled',
      'body:has(> .page .stacked-garages) .route-step .i-know',
    ],
    anchors: ['id="i-know"'],
  },
  {
    id: 'super-peek', kind: 'pressable', pages: QUESTS,
    element: { tag: 'button', id: 'super-peek-btn', classes: ['super-peek-btn'] },
    ancestors: [],
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-power-ink)', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--mh-power-edge)', shadow: RAISED },
      disabled: { shadow: 'none' },
      active: { shadow: PRESSED },
    },
    claims: [
      '.super-peek-btn', '.super-peek-btn:active',
      'body:has(> .page .stacked-garages) .super-peek-btn',
    ],
    anchors: ['id="super-peek-btn"'],
  },
  {
    id: 'super-promise-go', kind: 'pressable', pages: QUESTS,
    element: { tag: 'button', id: 'super-promise-go', classes: ['super-promise-go'] },
    ancestors: [{ classes: ['super-promise'] }, { classes: ['super-promise-card'] }],
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--ink)', shadow: RAISED },
      active: { shadow: PRESSED },
    },
    claims: [
      '.super-promise-go', '.super-promise-go:active',
    ],
    anchors: ['id="super-promise-go"'],
  },
  {
    id: 'choice-btn', kind: 'pressable', pages: QUESTS,
    element: { tag: 'button', classes: ['choice-btn'] },
    ancestors: [],
    exception: null,
    expect: {
      rest: { background: '#ffffff', borderWidth: '3px', borderStyle: 'solid', borderColor: '#f2b705', shadow: RAISED },
      disabled: { shadow: 'none' },
      active: { shadow: PRESSED },
    },
    variants: [
      { name: 'need-choice', addClasses: ['need-choice'],
        expect: { rest: { borderColor: '#b36608', borderStyle: 'dashed', shadow: 'var(--pc-raised), 0 2.5px 14px 1px rgba(232,163,61,.55)' } },
        exception: 'need-choice — the dashed dark-gold border is a math cue (a ten must be completed/opened), kept with the ledge' },
    ],
    // Claims include the shared quest disabled :is(...) list,
    // claimed once, here.
    claims: [
      '.choice-btn', '.choice-btn:disabled', '.choice-btn.need-choice',
      'body:has(> .page .stacked-garages) .choice-btn',
      'body:has(> .page .stacked-garages) .choice-btn.need-choice',
      'body:has(> .page .stacked-garages) .choice-btn.need-choice:disabled',
      'body:has(> .page .stacked-garages) :is(.choice-btn,.keypad-key,.keypad-close,.i-know,.super-peek-btn,.pattern-eraser,.power-ten-title button,.power-ten-choices button,.qc-down-cue,.pill.sound):disabled',
    ],
    anchors: ['choice-btn'],
  },
  {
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
    ],
    anchors: ['id="sound-toggle"'],
  },
  {
    // The same toggle on the Solve boards, where solve-sound.js
    // paints the truthful state as data-sound-state: off
    // (failed / muted) and loading wear the FLAT face — no
    // raised ledge — so the state reads at a glance (Repro
    // 11). A separate entry because the twins' pages never
    // paint these values and must not resolve against them.
    id: 'sound-pill-solve', kind: 'pressable', pages: ['word-quest', 'count-quest', 'shape-quest'],
    element: { tag: 'button', id: 'sound-toggle', classes: ['pill', 'sound', 'sound-nav'] },
    ancestors: [],
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-ink)', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--pc-rim)', shadow: RAISED },
      disabled: { shadow: 'none' },
      active: { shadow: PRESSED },
    },
    claims: [
      'body:has(> .page .cq-board) .pill.sound[data-sound-state="failed"]',
      'body:has(> .page .wq-board) .pill.sound[data-sound-state="failed"]',
      'body:has(> .page .sq-board) .pill.sound[data-sound-state="failed"]',
      'body:has(> .page .cq-board) .pill.sound[data-sound-state="muted"]',
      'body:has(> .page .wq-board) .pill.sound[data-sound-state="muted"]',
      'body:has(> .page .sq-board) .pill.sound[data-sound-state="muted"]',
      'body:has(> .page .cq-board) .pill.sound[data-sound-state="loading"]',
      'body:has(> .page .wq-board) .pill.sound[data-sound-state="loading"]',
      'body:has(> .page .sq-board) .pill.sound[data-sound-state="loading"]',
    ],
    variants: [
      { name: 'sound-failed', attrs: { 'data-sound-state': 'failed' },
        expect: { rest: { shadow: 'none' } } },
      { name: 'sound-muted', attrs: { 'data-sound-state': 'muted' },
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

  /* ---------------- the keypad ---------------- */
  {
    id: 'keypad-key', kind: 'pressable', pages: QUESTS,
    element: { tag: 'button', classes: ['keypad-key'] },
    ancestors: [],
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-ink)', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--pc-rim)', shadow: RAISED },
      active: { shadow: PRESSED },
    },
    claims: [
      '.keypad-key', '.keypad-key:active',
      'body:has(> .page .stacked-garages) .keypad-key:not(.confirm)',
    ],
    anchors: ['keypad-key'],
  },
  {
    id: 'keypad-confirm', kind: 'pressable', pages: QUESTS,
    element: { tag: 'button', id: 'keypad-ok', classes: ['keypad-key', 'confirm'] },
    ancestors: [],
    exception: 'semantic-green-confirm — the keypad check keeps its green identity in text and border on the white face; it exists only while a submit is possible (digits standing and no convergence in flight — submit-visibility, Matt, 2026-12-30), hidden rather than disabled, so the armed face below is the only face it wears',
    expect: {
      rest: { background: '#ffffff', color: '#17643f', borderWidth: '2px', borderStyle: 'solid', borderColor: '#17643f', shadow: RAISED },
      active: { shadow: PRESSED },
    },
    claims: [
      '.keypad-key.confirm',
      'body:has(> .page .stacked-garages) .keypad-key.confirm',
    ],
    anchors: ['id="keypad-ok"'],
  },
  {
    id: 'keypad-close', kind: 'pressable', pages: QUESTS,
    element: { tag: 'button', id: 'keypad-close', classes: ['keypad-close'] },
    ancestors: [],
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-control-ink)', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--mh-control-line)', shadow: RAISED },
      disabled: { shadow: 'none' },
      active: { shadow: PRESSED },
    },
    variants: [
      { name: 'attempt-back-emphasis', addClasses: ['attempt-back-emphasis'],
        ancestors: [{ classes: ['keypad-card'] }],
        expect: { rest: { background: '#ffedb3', borderWidth: '3px', borderStyle: 'solid', borderColor: '#d99a16', shadow: 'var(--tap-shadow), 0 2.5px 0 5px rgba(227,179,65,.5)' } },
        exception: 'attempts-exhausted-emphasis — when the attempt treasures run out the keypad hides and Back is deliberately emphasised in gold so the child\u2019s way out is unmissable' },
    ],
    claims: [
      '.keypad-close', '.keypad-close:active', '.keypad-close.attempt-back-emphasis',
      'body:has(> .page .stacked-garages) .keypad-close',
      'body:has(> .page .stacked-garages) .keypad-card .keypad-close.attempt-back-emphasis',
    ],
    anchors: ['id="keypad-close"'],
  },
  {
    id: 'keypad-peek', kind: 'pressable', pages: QUESTS,
    element: { tag: 'button', id: 'keypad-peek', classes: ['keypad-peek'] },
    ancestors: [],
    /* No exception (2026-12-28 revision): Peek sits in Back's
     * seat at the top of the Super dialog card and wears Back's
     * exact face — the shared .keypad-close, .keypad-peek seat
     * rule in keypad-modal.css and Back's own harmony entries —
     * so it resolves identically to keypad-close. It is never
     * disabled (outside Super it is hidden, not disabled). */
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-control-ink)', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--mh-control-line)', shadow: RAISED },
      active: { shadow: PRESSED },
    },
    variants: [
      { name: 'attempt-back-emphasis', addClasses: ['attempt-back-emphasis'],
        ancestors: [{ classes: ['keypad-card'] }],
        expect: { rest: { background: '#ffedb3', borderWidth: '3px', borderStyle: 'solid', borderColor: '#d99a16', shadow: 'var(--tap-shadow), 0 2.5px 0 5px rgba(227,179,65,.5)' } },
        exception: 'attempts-exhausted-emphasis — in the Super dialog the Peek button takes the gold emphasis Back gets outside Super, so the way on is unmissable when the attempt treasures run out' },
    ],
    claims: [
      '.keypad-peek', '.keypad-peek:active', '.keypad-peek.attempt-back-emphasis',
      'body:has(> .page .stacked-garages) .keypad-peek',
      'body:has(> .page .stacked-garages) .keypad-card .keypad-peek.attempt-back-emphasis',
      'body:has(> .page .stacked-garages) .keypad-card .keypad-peek.attempt-back-emphasis:active',
    ],
    anchors: ['id="keypad-peek"'],
  },
  {
    id: 'keypad-speaker', kind: 'pressable', pages: QUESTS,
    element: { tag: 'button', classes: ['keypad-answer-speaker'] },
    ancestors: [],
    exception: 'tap-grammar-ledge — the entered-number speaker shipped (PRs #42/#79) in keypad-modal.css with the root tap grammar ledge (var(--tap-shadow)) rather than the Porcelain token; white face, rim and flat-when-disabled all hold, and its disabled behaviour is pinned by the speaker suites',
    expect: {
      rest: { background: '#ffffff', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--pc-rim,#a1adb1)', shadow: 'var(--tap-shadow)' },
      disabled: { shadow: 'none' },
      active: { shadow: 'var(--tap-edge-pressed)' },
    },
    claims: [
      '.keypad-answer-speaker', '.keypad-answer-speaker:active',
      '.keypad-answer-speaker:disabled', '.keypad-answer-speaker:disabled:active',
    ],
    anchors: ['keypad-answer-speaker'],
  },
  {
    id: 'keypad-card', kind: 'surface', pages: QUESTS,
    element: { tag: 'div', classes: ['keypad-card'] },
    ancestors: [],
    exception: 'ring-as-border surface — the keypad card carries the overlay card\u2019s outline as a border and stays shadow-flat (PRs #36–#38 grammar)',
    expect: {
      rest: { background: 'var(--mh-paper)', borderWidth: '1px', borderStyle: 'solid', borderColor: '#ffffff', shadow: '0 1px 0 rgba(35,63,84,.08)' },
    },
    claims: ['.keypad-card', 'body:has(> .page .stacked-garages) .keypad-card'],
    anchors: ['keypad-card'],
  },

  /* ---------------- Power of Ten + pattern ---------------- */
  {
    id: 'power-title-button', kind: 'pressable', pages: QUESTS,
    element: { tag: 'button', classes: [] },
    ancestors: [{ classes: ['power-ten-title'] }],
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-power-ink)', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--mh-power-edge)', shadow: RAISED },
      disabled: { shadow: 'none' },
      active: { shadow: PRESSED },
    },
    claims: [
      '.power-ten-title button', '.power-ten-title button:active',
      'body:has(> .page .stacked-garages) .power-ten-title button',
    ],
    anchors: ['power-ten-title'],
  },
  {
    /* The completed lesson's speak pill (2026-12-28): the
     * shared completion Speak component
     * (QuestCelebration.buildSpeak) wearing the lesson's own
     * class as its declared variant, seated in the
     * celebration banner beside the banner's Next — the seat
     * modelled here. Between lessons the same button is
     * parked hidden in the lesson's title row, where it
     * renders nothing. */
    id: 'power-speak-button', kind: 'pressable', pages: QUESTS,
    element: { tag: 'button', classes: ['power-ten-speak', 'qc-speak'] },
    ancestors: [{ id: 'celebrate-banner', classes: ['celebrate-banner'] }],
    exception: null,
    expect: {
      rest: { background: '#ffffff', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--pc-rim,#a1adb1)', shadow: 'var(--pc-raised,0 5px 0 #66777d,0 7px 10px rgba(35,63,84,.12)), 0 2.5px 0 2px #f2b23466' },
      active: { shadow: 'var(--pc-pressed,0 2px 0 #66777d)' },
    },
    // No claims of its own: the pill's face is the shared
    // '.qc-speak' face the inverse-replay entry claims — one
    // component, one face source, two declared variants.
    claims: [],
    anchors: ['power-ten-speak', 'qc-speak'],
  },
  {
    id: 'power-choices-button', kind: 'pressable', pages: QUESTS,
    element: { tag: 'button', classes: [] },
    ancestors: [{ classes: ['power-ten-choices'] }],
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--power-accent)', borderWidth: '3px', borderStyle: 'solid', borderColor: 'var(--power-accent)', shadow: RAISED },
      disabled: { shadow: 'none' },
      active: { shadow: PRESSED },
    },
    variants: [
      { name: 'retry', attrs: { 'data-retry': '' },
        expect: { rest: { borderStyle: 'solid' } },
        exception: 'retry-dashed-shadowed — power-of-ten.css declares a dashed border for [data-retry] at (0,2,0), but harmony\'s Whites border for .power-ten-choices button at (0,3,2) wins, so the rendered border is solid; the retry cue that actually renders is the white face plus the wiggle animation. Registered as resolved; whether the dash should be restored is a design call, not a Whites violation.' },
    ],
    claims: [
      '.power-ten-choices button', '.power-ten-choices button:active', '.power-ten-choices button:disabled',
      '.power-ten-choices [data-retry]',
      'body:has(> .page .stacked-garages) .power-ten-choices button',
    ],
    anchors: ['power-ten-choices'],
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
  {
    id: 'down-cue', kind: 'pressable', pages: QUESTS,
    element: { tag: 'button', classes: ['qc-down-cue'] },
    ancestors: [],
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-control-ink)', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--mh-control-line)', shadow: RAISED },
      disabled: { shadow: 'none' },
      active: { shadow: PRESSED },
    },
    claims: [
      '.qc-down-cue', '.qc-down-cue:active',
      'body:has(> .page .stacked-garages) .qc-down-cue',
    ],
    anchors: ['qc-down-cue'],
  },
  {
    /* The inverse pair's Speak: the shared completion Speak
     * component (QuestCelebration.buildSpeak) wearing the
     * pair's own class as its declared variant — this entry
     * claims the component's one face source, which the
     * Power lesson's Speak (power-speak-button) resolves
     * through unchanged. */
    id: 'inverse-replay', kind: 'pressable', pages: QUESTS,
    element: { tag: 'button', classes: ['iv-replay', 'qc-speak'] },
    ancestors: [],
    exception: null,
    expect: {
      rest: { background: '#ffffff', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--pc-rim,#a1adb1)', shadow: 'var(--pc-raised,0 5px 0 #66777d,0 7px 10px rgba(35,63,84,.12)), 0 2.5px 0 2px #f2b23466' },
      active: { shadow: 'var(--pc-pressed,0 2px 0 #66777d)' },
    },
    claims: ['.qc-speak', '.qc-speak:active', '.qc-speak.qc-speak-seen'],
    anchors: ['iv-replay', 'qc-speak'],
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

  /* ---------------- Word Solve (word-quest.html) ---------------- */
  {
    id: 'wq-banner-next', kind: 'pressable', pages: ['word-quest'],
    element: { tag: 'button', id: 'new-mystery', classes: ['new-mystery'] },
    ancestors: [{ id: 'celebrate-banner' }],
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-action)', borderWidth: '3px', borderStyle: 'solid', borderColor: 'var(--mh-action)', shadow: RAISED },
      disabled: { shadow: 'none' },
      active: { shadow: PRESSED },
    },
    // The word page's banner has no pattern peers, so its Next
    // treatment needs no :not(.pattern-choices) guard; it is a
    // separate entry from banner-next for exactly that reason.
    claims: [
      'body:has(> .page .wq-board) #celebrate-banner .new-mystery',
      'body:has(> .page .wq-board) #celebrate-banner .new-mystery:disabled',
      'body:has(> .page .wq-board) #celebrate-banner .new-mystery:active:not(:disabled)',
    ],
    anchors: ['id="new-mystery"'],
  },

  {
    id: 'chant-replay', kind: 'pressable', pages: ['word-quest'],
    element: { tag: 'button', id: 'chant-replay', classes: ['pill'] },
    ancestors: [{ classes: ['toggles'] }],
    // Standardized (Matt, 2026-12-28): Hear again is a standard
    // app button — Button Whites face, raised ledge, the shared
    // 2px rim — like every other pressable; the bare .pill face
    // it used to wear was the last one-off on the page. It is
    // never disabled, so no disabled face is declared.
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-ink)', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--pc-rim)', shadow: RAISED },
      active: { shadow: PRESSED },
    },
    claims: [
      'body:has(> .page .wq-board) #chant-replay',
      'body:has(> .page .wq-board) #chant-replay:active:not(:disabled)',
    ],
    anchors: ['id="chant-replay"'],
  },
  {
    id: 'wq-submit', kind: 'pressable', pages: ['word-quest'],
    element: { tag: 'button', id: 'wq-submit', classes: ['wq-submit'] },
    ancestors: [{ id: 'board' }],
    // The ✓ submit (the separate-submit model, 2026-12-30):
    // Button Whites face and raised ledge like every other
    // pressable, wearing math's confirm green (#17643F — the
    // keypad ✓ family's own border and ink, green being the
    // app's correct/go colour) so the answer button reads as
    // the same gesture in both games. It is a keyboard key
    // (Matt, 2026-12-30): seated permanently at the Enter
    // seat — the right end of the home row — so the other
    // keys never shift, and inert until a preview stands:
    // disabled, flat like every disabled key (the house
    // rule's stated exception for a keyboard key), its
    // disabled face declared below. Its one live state is
    // the ready variant (Matt, 2026-12-30: it must "look
    // active, or selected, so they can submit it" — with
    // the face kept white, per the button language): the
    // white face unchanged, the prepared check asset in its
    // own colours, the green ring, and the slow glow pulse
    // (shadow only) declared after the whites list.
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: '#17643F', borderWidth: '2px', borderStyle: 'solid', borderColor: '#17643F', shadow: RAISED },
      disabled: { shadow: 'none' },
      active: { shadow: PRESSED },
    },
    variants: [
      { name: 'ready', addClasses: ['wq-submit-ready'],
        expect: { rest: { background: '#ffffff', color: '#17643F' } } },
    ],
    // (No claim for the ready rule: it declares no face
    // property — the glow is shadow inside its keyframes —
    // so it is not a face selector. The ready variant above
    // still resolves, and its expect pins the face white
    // under the class, so a future repaint fails here.)
    claims: [
      'body:has(> .page .wq-board) #wq-submit',
      'body:has(> .page .wq-board) #wq-submit:active:not(:disabled)',
      'body:has(> .page .wq-board) #wq-submit:disabled',
    ],
    anchors: ['id="wq-submit"'],
  },
  {
    id: 'wq-key-live', kind: 'pressable', pages: ['word-quest'],
    element: { tag: 'button', classes: ['wq-key-live'] },
    ancestors: [{ id: 'keyboard' }],
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-ink)', borderWidth: '3px', borderStyle: 'solid', borderColor: 'var(--mh-ink)', shadow: RAISED },
      disabled: { shadow: 'none' },
      active: { shadow: PRESSED },
    },
    // The selected variant (Matt, 2026-12-30): the key of
    // the letter currently standing as the preview wears
    // the button language's pressed ledge, held — the face
    // stays Button Whites, and the dashed outline half of
    // the treatment (word-quest.css, beside the previewed
    // chip's) is not a face property, so only the ledge
    // rule is claimed, here.
    variants: [
      { name: 'selected', addClasses: ['wq-key-selected'],
        expect: { rest: { background: '#ffffff', shadow: PRESSED } } },
    ],
    // Claims include the shared Word Solve disabled-flat list,
    // claimed once, here.
    claims: [
      '.wq-key-live',
      'body:has(> .page .wq-board) .wq-key-live.wq-key-selected',
      'body:has(> .page .wq-board) :is(.wq-key-live,.wq-key-small,.wq-mod,.wq-chip,.wq-big-btn,.wq-mic,.pill.sound,.pattern-eraser):disabled',
    ],
    anchors: ['wq-key-live'],
  },
  {
    id: 'wq-key-small', kind: 'pressable', pages: ['word-quest'],
    element: { tag: 'button', classes: ['wq-key-small'] },
    ancestors: [{ id: 'keyboard' }],
    // Standardized (Matt, 2026-12-28): every keyboard key is a
    // standard app button — Button Whites with the raised
    // ledge; the small keys stay small and muted-inked. In
    // decoding the same keys are the prompt: the word's keys
    // are enlarged in place (geometry in word-quest.css) and
    // repainted to the minor face by the declared variant
    // below, so the prompt never wears the answer's language.
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-muted)', borderWidth: '2px', borderStyle: 'solid', borderColor: 'transparent', shadow: RAISED },
      disabled: { shadow: 'none' },
      active: { shadow: PRESSED },
    },
    variants: [
      { name: 'word', addClasses: ['wq-key-word'],
        expect: { rest: { background: 'var(--mh-track)', color: 'var(--mh-muted)', borderColor: 'transparent', shadow: 'none' } } },
    ],
    claims: ['.wq-key-small',
      'body:has(> .page .wq-board) .wq-key-small.wq-key-word'],
    anchors: ['wq-key-small'],
  },
  {
    id: 'wq-mod', kind: 'pressable', pages: ['word-quest'],
    element: { tag: 'button', classes: ['wq-mod'] },
    ancestors: [{ id: 'keyboard' }],
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-ink)', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--pc-rim)', shadow: RAISED },
      disabled: { shadow: 'none' },
      active: { shadow: PRESSED },
    },
    variants: [
      { name: 'armed', attrs: { 'aria-pressed': 'true' },
        expect: { rest: { borderColor: 'var(--mh-control-line)', color: 'var(--mh-control-ink)', shadow: PRESSED } } },
    ],
    claims: [
      '.wq-mod',
      'body:has(> .page .wq-board) .wq-mod[aria-pressed="true"]',
    ],
    anchors: ['class="wq-mod"'],
  },
  {
    id: 'wq-chip', kind: 'pressable', pages: ['word-quest'],
    element: { tag: 'button', classes: ['wq-chip'] },
    ancestors: [{ id: 'decode-choices' }],
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-ink)', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--pc-rim)', shadow: RAISED },
      disabled: { shadow: 'none' },
      active: { shadow: PRESSED },
    },
    variants: [],
    claims: [
      '.wq-chip',
    ],
    anchors: ['wq-chip'],
  },
  {
    id: 'wq-big-btn', kind: 'pressable', pages: ['word-quest'],
    element: { tag: 'button', classes: ['wq-big-btn'] },
    ancestors: [{ id: 'naked' }],
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-action)', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--pc-rim)', shadow: RAISED },
      disabled: { shadow: 'none' },
      active: { shadow: PRESSED },
    },
    variants: [
      { name: 'secondary', addClasses: ['wq-secondary'],
        expect: { rest: { color: 'var(--mh-ink)' } } },
    ],
    claims: ['.wq-big-btn'],
    anchors: ['wq-big-btn'],
  },
  {
    id: 'wq-mic', kind: 'pressable', pages: ['word-quest'],
    element: { tag: 'button', id: 'mic-btn', classes: ['wq-mic'] },
    ancestors: [{ id: 'naked' }],
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-action)', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--pc-rim)', shadow: RAISED },
      disabled: { shadow: 'none' },
      active: { shadow: PRESSED },
    },
    variants: [
      { name: 'listening', addClasses: ['listening'],
        expect: { rest: { background: 'var(--mh-action)', color: '#ffffff', borderColor: 'var(--mh-action)' } } },
    ],
    claims: [
      '.wq-mic',
      'body:has(> .page .wq-board) .wq-mic.listening',
    ],
    anchors: ['id="mic-btn"'],
  },

  /* ---------------- Count Solve (count-quest.html) ----------------
   * The counting page wears the same chrome and the same faces
   * as Word Solve, scoped by its own board marker (.cq-board):
   * the harmony rules are the wq rules' twins, and these entries
   * are the wq entries' twins. */
  {
    id: 'cq-banner-next', kind: 'pressable', pages: ['count-quest'],
    element: { tag: 'button', id: 'new-mystery', classes: ['new-mystery'] },
    ancestors: [{ id: 'celebrate-banner' }],
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-action)', borderWidth: '3px', borderStyle: 'solid', borderColor: 'var(--mh-action)', shadow: RAISED },
      disabled: { shadow: 'none' },
      active: { shadow: PRESSED },
    },
    claims: [
      'body:has(> .page .cq-board) #celebrate-banner .new-mystery',
      'body:has(> .page .cq-board) #celebrate-banner .new-mystery:disabled',
      'body:has(> .page .cq-board) #celebrate-banner .new-mystery:active:not(:disabled)',
    ],
    anchors: ['id="new-mystery"'],
  },
  {
    id: 'cq-chant-replay', kind: 'pressable', pages: ['count-quest'],
    element: { tag: 'button', id: 'chant-replay', classes: ['pill'] },
    ancestors: [{ classes: ['toggles'] }],
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-ink)', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--pc-rim)', shadow: RAISED },
      active: { shadow: PRESSED },
    },
    claims: [
      'body:has(> .page .cq-board) :is(#chant-replay, #entry-replay, #decode-replay)',
      'body:has(> .page .cq-board) :is(#chant-replay, #entry-replay, #decode-replay):active:not(:disabled)',
    ],
    anchors: ['id="chant-replay"'],
  },
  {
    /* The calculator box's entry-strip seat of the SAME
     * replay control (Matt, 2026-12-30): one handler, one
     * replay — the face selectors are the shared ones
     * claimed once by cq-chant-replay above, so this entry
     * claims none of its own. */
    id: 'cq-entry-replay', kind: 'pressable', pages: ['count-quest'],
    element: { tag: 'button', id: 'entry-replay', classes: ['pill'] },
    ancestors: [{ classes: ['cq-entry-strip'] }],
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-ink)', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--pc-rim)', shadow: RAISED },
      active: { shadow: PRESSED },
    },
    claims: [],
    anchors: ['id="entry-replay"'],
  },
  {
    /* The decode zone's own seat of the same replay
     * control (the shared arrival-controls pattern,
     * 2026-12-30): decoding's lower seat, wearing the same
     * face through the shared selectors claimed once by
     * cq-chant-replay above, so this entry claims none of
     * its own. */
    id: 'cq-decode-replay', kind: 'pressable', pages: ['count-quest'],
    element: { tag: 'button', id: 'decode-replay', classes: ['pill'] },
    ancestors: [{ classes: ['cq-decode-seat'] }],
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-ink)', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--pc-rim)', shadow: RAISED },
      active: { shadow: PRESSED },
    },
    claims: [],
    anchors: ['id="decode-replay"'],
  },
  {
    id: 'cq-key-live', kind: 'pressable', pages: ['count-quest'],
    element: { tag: 'button', classes: ['cq-key-live'] },
    ancestors: [{ id: 'digit-pad' }],
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-ink)', borderWidth: '3px', borderStyle: 'solid', borderColor: 'var(--mh-ink)', shadow: RAISED },
      disabled: { shadow: 'none' },
      active: { shadow: PRESSED },
    },
    // The pad's Enter check key, armed (the separate-
    // submit model, 2026-12-30): the key exists only
    // while a submit is possible (submit-visibility,
    // Matt, 2026-12-30 19:41 — its seat, a named grid
    // area in the numpad layout, always stands; the key
    // renders only while a preview stands and the
    // exercise is live), so this variant — its armed
    // state — is the only state it is ever seen in. Its
    // face ADOPTS
    // the ✓ submit's ready treatment (Matt, 2026-12-30,
    // after Word #321 and Shapes #322): the #320 green
    // fill is deleted — the face stays Button Whites,
    // ready reads from the confirm-green ring (#17643F)
    // and the shared glow pulse (shadow only, inside its
    // keyframes, so the armed rule's claim below covers
    // its ring and ink declarations, not a face repaint).
    variants: [
      { name: 'check-armed', addClasses: ['cq-key-act', 'cq-armed'],
        expect: { rest: { background: '#ffffff', color: '#17643F', borderColor: '#17643F', shadow: RAISED } } },
    ],
    // Claims include the shared Count Solve disabled-flat list,
    // claimed once, here.
    claims: [
      '.cq-key-live',
      'body:has(> .page .cq-board) .cq-key-live.cq-key-act.cq-armed',
      'body:has(> .page .cq-board) :is(.cq-key-live,.cq-key-small,.cq-chip,.pattern-eraser,.pill.sound):disabled',
    ],
    anchors: ['cq-key-live'],
  },
  {
    id: 'cq-key-small', kind: 'pressable', pages: ['count-quest'],
    element: { tag: 'button', classes: ['cq-key-small'] },
    ancestors: [{ id: 'digit-pad' }],
    exception: null,
    // The rim border is the key-state fix (Matt, 2026-12-30):
    // the small key previously declared a transparent border,
    // so on the white calculator box its white face had no
    // visible boundary at all once the disabled rule stripped
    // its ledge — bare numerals in the done state. It wears
    // the rim every other Count pressable wears.
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-muted)', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--pc-rim)', shadow: RAISED },
      disabled: { shadow: 'none' },
      active: { shadow: PRESSED },
    },
    claims: ['.cq-key-small'],
    anchors: ['cq-key-small'],
  },
  {
    id: 'cq-chip', kind: 'pressable', pages: ['count-quest'],
    element: { tag: 'button', classes: ['cq-chip'] },
    ancestors: [{ id: 'decode-choices' }],
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-ink)', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--pc-rim)', shadow: RAISED },
      disabled: { shadow: 'none' },
      active: { shadow: PRESSED },
    },
    claims: ['.cq-chip'],
    anchors: ['cq-chip'],
  },
  {
    id: 'cq-submit', kind: 'pressable', pages: ['count-quest'],
    element: { tag: 'button', id: 'cq-submit', classes: ['cq-submit'] },
    ancestors: [{ id: 'board' }],
    // The decoding ✓ submit (the separate-submit model,
    // 2026-12-30): Word Solve's #wq-submit's twin in
    // behaviour and now in face — hidden whenever no
    // preview stands, never disabled, so no disabled face
    // is declared — and because it only ever appears
    // armed, it wears the ✓ submit's ready treatment in
    // its rest state (Matt, 2026-12-30, after Word #321
    // and Shapes #322): Button Whites face, the
    // confirm-green ring and ink (#17643F), and the
    // shared glow pulse (an animation, not a face
    // declaration — the new-mystery precedent). The #320
    // semantic-green exception is retired with the fill
    // it excused. Claims mirror the wq-submit entry's:
    // the one selector text covers its ownership, whites
    // and border rules in the harmony sheet.
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: '#17643F', borderWidth: '2px', borderStyle: 'solid', borderColor: '#17643F', shadow: RAISED },
      active: { shadow: PRESSED },
    },
    claims: [
      'body:has(> .page .cq-board) #cq-submit',
      'body:has(> .page .cq-board) #cq-submit:active:not(:disabled)',
    ],
    anchors: ['id="cq-submit"'],
  },

  /* ---------------- Shape Solve (shape-quest.html) ----------------
   * The shapes page wears the same chrome and the same faces
   * as Count Solve, scoped by its own board marker (.sq-board):
   * these entries are the cq entries' twins. */
  {
    id: 'sq-banner-next', kind: 'pressable', pages: ['shape-quest'],
    element: { tag: 'button', id: 'new-mystery', classes: ['new-mystery'] },
    ancestors: [{ id: 'celebrate-banner' }],
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-action)', borderWidth: '3px', borderStyle: 'solid', borderColor: 'var(--mh-action)', shadow: RAISED },
      disabled: { shadow: 'none' },
      active: { shadow: PRESSED },
    },
    claims: [
      'body:has(> .page .sq-board) #celebrate-banner .new-mystery',
      'body:has(> .page .sq-board) #celebrate-banner .new-mystery:disabled',
      'body:has(> .page .sq-board) #celebrate-banner .new-mystery:active:not(:disabled)',
    ],
    anchors: ['id="new-mystery"'],
  },
  {
    id: 'sq-chant-replay', kind: 'pressable', pages: ['shape-quest'],
    element: { tag: 'button', id: 'chant-replay', classes: ['pill'] },
    ancestors: [{ classes: ['toggles'] }],
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-ink)', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--pc-rim)', shadow: RAISED },
      active: { shadow: PRESSED },
    },
    claims: [
      'body:has(> .page .sq-board) #chant-replay',
      'body:has(> .page .sq-board) #chant-replay:active:not(:disabled)',
    ],
    anchors: ['id="chant-replay"'],
  },
  {
    id: 'sq-choice', kind: 'pressable', pages: ['shape-quest'],
    element: { tag: 'button', classes: ['sq-choice'] },
    ancestors: [{ id: 'shape-choices' }],
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-ink)', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--pc-rim)', shadow: RAISED },
      disabled: { shadow: 'none' },
      active: { shadow: PRESSED },
    },
    claims: [
      '.sq-choice',
      'body:has(> .page .sq-board) :is(.sq-choice,.sq-chip,.pattern-eraser,.pill.sound):disabled',
    ],
    anchors: ['sq-choice'],
  },
  {
    id: 'sq-chip', kind: 'pressable', pages: ['shape-quest'],
    element: { tag: 'button', classes: ['sq-chip'] },
    ancestors: [{ id: 'name-choices' }],
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-ink)', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--pc-rim)', shadow: RAISED },
      disabled: { shadow: 'none' },
      active: { shadow: PRESSED },
    },
    claims: ['.sq-chip'],
    anchors: ['sq-chip'],
  },
  {
    id: 'sq-submit', kind: 'pressable', pages: ['shape-quest'],
    element: { tag: 'button', id: 'sq-submit', classes: ['sq-submit'] },
    ancestors: [{ id: 'board' }],
    // The ✓ submit (the separate-submit model, shared with
    // Word Solve, 2026-12-30): Button Whites face and raised
    // ledge like every other pressable, wearing math's
    // confirm green (#17643F — the keypad ✓ family's own
    // border and ink, green being the app's correct/go
    // colour) so the answer button reads as the same gesture
    // in both games. It is hidden whenever no preview stands,
    // never disabled, so no disabled face is declared. Its
    // one visible state is the ready variant below — the
    // shared factory raises the same wq-submit-ready class
    // here, and Shapes ADOPTS Word's ready treatment
    // (Matt, 2026-12-30 09:00): the #319 filled-green face
    // is deleted; the face stays white, ready reads from
    // the green ring (its border rule) and the slow glow
    // pulse, and the check asset keeps its own colours.
    // There is no shapes-specific ready variant.
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: '#17643F', borderWidth: '2px', borderStyle: 'solid', borderColor: '#17643F', shadow: RAISED },
      active: { shadow: PRESSED },
    },
    variants: [
      { name: 'ready', addClasses: ['wq-submit-ready'],
        expect: { rest: { background: '#ffffff', color: '#17643F' } } },
    ],
    // (No claim for the ready rule, exactly as Word's entry
    // above: it declares no face property — the glow is
    // shadow inside its keyframes — so it is not a face
    // selector. The ready variant still resolves, and its
    // expect pins the face white under the class.)
    claims: [
      'body:has(> .page .sq-board) #sq-submit',
      'body:has(> .page .sq-board) #sq-submit:active:not(:disabled)',
    ],
    anchors: ['id="sq-submit"'],
  },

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

module.exports = { PAGES, ENTRIES };
