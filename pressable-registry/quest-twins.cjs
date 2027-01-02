'use strict';
/* Pressable registry — the 'quest-twins' piece (contract-first
 * Step 2, 2026-12-31): the registered pressables of the Addition and Cancellation quest pages.
 * pressable-registry.cjs (the index) assembles every piece into
 * the one registry its suite reads; this file is the pressable
 * contract's DATA for this piece: a change here selects this
 * piece's registered areas plus the pressable suite (see
 * scripts/map-data/contracts/). Entry fields are documented in
 * the index header.
 */
const { NAV_PAGES, QUESTS, RAISED, PRESSED } = require('./pages.cjs');

module.exports = [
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
    /* The completed lesson's song pill (2026-12-28; the
     * Sing build, 2026-12-31): the shared Sing component
     * (QuestCelebration.buildSing) wearing the lesson's own
     * class as its declared variant, seated in the
     * celebration banner's right cluster immediately before
     * the banner's Next — the seat modelled here. Between
     * lessons the same button is parked hidden in the
     * lesson's title row, where it renders nothing. */
    id: 'power-speak-button', kind: 'pressable', pages: QUESTS,
    element: { tag: 'button', classes: ['power-ten-speak', 'qc-sing'] },
    ancestors: [{ id: 'celebrate-banner', classes: ['celebrate-banner'] }],
    exception: null,
    expect: {
      rest: { background: '#ffffff', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--pc-rim,#a1adb1)', shadow: 'var(--pc-raised,0 5px 0 #66777d,0 7px 10px rgba(35,63,84,.12)), 0 2.5px 0 2px #f2b23466' },
      active: { shadow: 'var(--pc-pressed,0 2px 0 #66777d)' },
    },
    // No claims of its own: the pill's face is the shared
    // '.qc-sing' face the inverse-replay entry claims — one
    // component, one face source, two declared variants.
    claims: [],
    anchors: ['power-ten-speak', 'qc-sing'],
  },
{
    /* The pattern visit's Sing (the Sing build,
     * 2026-12-31): the shared Sing component wearing its
     * visit class, seated in the celebration banner's right
     * cluster immediately before the banner's Next, standing
     * exactly while a pattern visit stands on either quest
     * page. Its face is the shared '.qc-sing' face the
     * inverse-replay entry claims. */
    id: 'visit-sing-button', kind: 'pressable', pages: QUESTS,
    element: { tag: 'button', classes: ['visit-sing', 'qc-sing'] },
    ancestors: [{ id: 'celebrate-banner', classes: ['celebrate-banner'] }],
    exception: null,
    expect: {
      rest: { background: '#ffffff', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--pc-rim,#a1adb1)', shadow: 'var(--pc-raised,0 5px 0 #66777d,0 7px 10px rgba(35,63,84,.12)), 0 2.5px 0 2px #f2b23466' },
      active: { shadow: 'var(--pc-pressed,0 2px 0 #66777d)' },
    },
    claims: [],
    anchors: ['visit-sing', 'qc-sing'],
  },
{
    /* The celebration's own Sing (the Sing build,
     * 2026-12-31; removed with the seat by the 2027-01-01
     * One Sing re-scope and restored by Matt's 2027-01-02
     * ruling): the shared Sing component seated by the
     * celebration controller in the banner's right cluster
     * immediately before its Next, standing exactly while a
     * presentation stands (and no lesson seat covers it).
     * Its face is the shared '.qc-sing' face the
     * inverse-replay entry claims. */
    id: 'celebration-sing-button', kind: 'pressable', pages: QUESTS,
    element: { tag: 'button', classes: ['qc-sing-celebration', 'qc-sing'] },
    ancestors: [{ id: 'celebrate-banner', classes: ['celebrate-banner'] }],
    exception: null,
    expect: {
      rest: { background: '#ffffff', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--pc-rim,#a1adb1)', shadow: 'var(--pc-raised,0 5px 0 #66777d,0 7px 10px rgba(35,63,84,.12)), 0 2.5px 0 2px #f2b23466' },
      active: { shadow: 'var(--pc-pressed,0 2px 0 #66777d)' },
    },
    claims: [],
    anchors: ['qc-sing-celebration', 'qc-sing'],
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
    /* The inverse pair's Sing: the shared Sing component
     * (QuestCelebration.buildSing) wearing the pair's own
     * class as its declared variant — this entry claims the
     * component's one face source, which the Power lesson's
     * Sing (power-speak-button), the visit's Sing and the
     * celebration's Sing resolve through unchanged. */
    id: 'inverse-replay', kind: 'pressable', pages: QUESTS,
    element: { tag: 'button', classes: ['iv-replay', 'qc-sing'] },
    ancestors: [],
    exception: null,
    expect: {
      rest: { background: '#ffffff', borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--pc-rim,#a1adb1)', shadow: 'var(--pc-raised,0 5px 0 #66777d,0 7px 10px rgba(35,63,84,.12)), 0 2.5px 0 2px #f2b23466' },
      active: { shadow: 'var(--pc-pressed,0 2px 0 #66777d)' },
    },
    claims: ['.qc-sing', '.qc-sing:active', '.qc-sing.qc-sing-singing'],
    anchors: ['iv-replay', 'qc-sing'],
  },
];
