'use strict';
/* Pressable registry — the 'subject-pages' piece (contract-first
 * Step 2, 2026-12-31): the registered pressables of the Word, Count and Shape Solve pages.
 * pressable-registry.cjs (the index) assembles every piece into
 * the one registry its suite reads; this file is the pressable
 * contract's DATA for this piece: a change here selects this
 * piece's registered areas plus the pressable suite (see
 * scripts/map-data/contracts/). Entry fields are documented in
 * the index header.
 */
const { NAV_PAGES, QUESTS, RAISED, PRESSED } = require('./pages.cjs');

module.exports = [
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
    // decoding the word's keys (the wq-key-word class) are
    // enlarged in place (geometry in word-quest.css) and wear
    // THIS SAME live face — no variant (Matt, 2026-12-31):
    // they can't be grey, grey reads as disabled in this
    // app's language, and they are the live path of the
    // exercise; the enlargement, the trace and the lit
    // letter mark them as the prompt.
    exception: null,
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-muted)', borderWidth: '2px', borderStyle: 'solid', borderColor: 'transparent', shadow: RAISED },
      disabled: { shadow: 'none' },
      active: { shadow: PRESSED },
    },
    // The pair variant (stage-4 guided steps): the word key
    // bound to the word's current letter wears the world's
    // action colour on its border seat and its glyph, with
    // the pair glow — an outline treatment over this same
    // live face, never a fill (the face stays Button Whites,
    // per the entry above). The colour half lives in
    // word-quest.css; the glow is a filter, not a face
    // property in this registry's vocabulary.
    variants: [
      { name: 'pair', addClasses: ['wq-key-word', 'wq-key-pair'],
        expect: { rest: { borderColor: 'var(--mh-action)', color: 'var(--mh-action)' } } },
    ],
    claims: [
      '.wq-key-small',
      '.wq-key-small.wq-key-word.wq-key-pair',
    ],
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
    // The rim is the live choice key's (cq-key-live's) 3px ink
    // boundary, not the shared pale rim (Matt, 2026-12-31: at
    // panel size the pale rim read as a display card, not a
    // button). The raised ledge below is the shared one.
    expect: {
      rest: { background: '#ffffff', color: 'var(--mh-ink)', borderWidth: '3px', borderStyle: 'solid', borderColor: 'var(--mh-ink)', shadow: RAISED },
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
/* ---------------- the Sing control (all three Solve pages) ---------------- */
{
    /* The pattern visit's Sing (the Sing build,
     * 2026-12-31): the shared Sing component
     * (QuestCelebration.buildSing) wearing its visit class,
     * seated in the celebration banner's right cluster
     * immediately before the banner's Next on every Solve
     * subject page, standing exactly while a pattern visit
     * stands. Its face is the shared '.qc-sing' face the
     * quest-twins piece's inverse-replay entry claims. */
    id: 'subject-visit-sing-button', kind: 'pressable',
    pages: ['word-quest', 'count-quest', 'shape-quest'],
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
     * 2026-12-31; removed by the One-Sing build and
     * restored for the subject party screens by Matt's
     * 2027-01-01 15:05 ruling): the shared Sing component
     * seated by the celebration controller in the banner's
     * right cluster immediately before its Next on every
     * Solve subject page, standing exactly while a
     * presentation stands. Its face is the shared
     * '.qc-sing' face the quest-twins piece's
     * inverse-replay entry claims. */
    id: 'subject-celebration-sing-button', kind: 'pressable',
    pages: ['word-quest', 'count-quest', 'shape-quest'],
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
];
