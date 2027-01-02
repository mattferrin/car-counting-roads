'use strict';
/* Scenario driver for the Quest Preview state-link catalog
 * (preview-catalog.json). Shared by quest-preview.test.cjs (fast
 * and verify modes) and scripts/preview-regenerate.cjs (golden
 * regeneration), so the three can never drift apart.
 *
 * A scenario reaches its state by driving the REAL app surfaces:
 * verify mode seeds the game's own storage records through the
 * shared quest-test-harness (the same surfaces every Quest suite
 * seeds), boots the real page, lets the game's own planning run,
 * and captures a link from the resulting live records with
 * QuestPreview.captureFragment. Fast mode does the opposite: it
 * opens the golden link itself in a clean page whose real storage
 * holds sentinel records, and reports the resulting state — the
 * sentinels must survive untouched (preview isolation).
 *
 * Golden links are GENERATED here from real execution, never
 * hand-written: regeneration replays the actions, recaptures,
 * and also records the fast-mode outcome as the scenario's
 * expectation. */
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM, VirtualConsole } = require('jsdom');
const PV = require('./pattern-victories.js');
const QuestPreview = require('./quest-preview.js');
const { seedQuest, installVirtualTime } = require('./quest-test-harness.cjs');

const ROOT = __dirname;
const SESSION_KEY = 'counting-worlds:quest-profile:/test/:default';
const CONFIG_KEY = 'quest-config:/test/:default';
const DURABLE_KEY = 'mathachoo:durable:' + SESSION_KEY;

const SCENARIOS = [
  { id: 'reset', page: 'addition-quest.html', kind: 'reset' },
  { id: 'power-add', page: 'addition-quest.html', kind: 'power', operation: 'addition' },
  { id: 'power-sub', page: 'cancellation-quest.html', kind: 'power', operation: 'cancellation' },
  /* Acted scenarios (2026-12-28, for the "Make a Ten" lesson
   * song): the link itself still names only the entry state —
   * Phase 1 capture deliberately names no mid-play state — so
   * the cassette reaches the states worth sanity-checking for
   * the song (question 1 answered, question 2 answered: the
   * two taps that sing) by REPLAYING the answers after entry,
   * the action script being the durable truth and the golden
   * link its regenerable recording. `act` is the number of
   * correct answers the fast path taps in the loaded lesson;
   * the recorded expectation is the panel state after them. */
  { id: 'power-add-q1', page: 'addition-quest.html', kind: 'power', operation: 'addition', act: 1 },
  { id: 'power-add-q2', page: 'addition-quest.html', kind: 'power', operation: 'addition', act: 2 },
  { id: 'power-sub-q1', page: 'cancellation-quest.html', kind: 'power', operation: 'cancellation', act: 1 },
  { id: 'power-sub-q2', page: 'cancellation-quest.html', kind: 'power', operation: 'cancellation', act: 2 },
];

const PREEXISTING = [
  { id: 'inverse-add', label: 'Inverse pair — addition first',
    link: 'https://mathachoo.com/test/addition-quest.html#v=1&kind=inverse&op=add' },
  { id: 'inverse-sub', label: 'Inverse pair — subtraction first',
    link: 'https://mathachoo.com/test/cancellation-quest.html#v=1&kind=inverse&op=sub' },
  { id: 'planner-lesson-add', label: 'Solve Planner — Power lesson standing for Addition: the pattern visit stands first — press Next, and the planner directive raises the lesson on this page',
    link: 'https://mathachoo.com/test/addition-quest.html#v=1&kind=planner&op=add' },
  { id: 'planner-lesson-sub', label: 'Solve Planner — Power lesson standing for Subtraction: the pattern visit stands first — press Next, and the planner directive raises the lesson on this page',
    link: 'https://mathachoo.com/test/cancellation-quest.html#v=1&kind=planner&op=sub' },
  { id: 'planner-pair-add', label: 'Solve Planner — Inverse pair first half standing for Addition: press Next to plant the pair request; the pair itself starts after the following completion',
    link: 'https://mathachoo.com/test/addition-quest.html#v=1&kind=planner&op=add&stage=pair' },
  { id: 'planner-pair-sub', label: 'Solve Planner — Inverse pair first half standing for Subtraction: press Next to plant the pair request; the pair itself starts after the following completion',
    link: 'https://mathachoo.com/test/cancellation-quest.html#v=1&kind=planner&op=sub&stage=pair' },
  { id: 'planner-due-add', label: 'Solve Planner — Addition never served, its first service standing at the coverage deadline edge',
    link: 'https://mathachoo.com/test/addition-quest.html#v=1&kind=planner&op=add&stage=due' },
  { id: 'planner-due-sub', label: 'Solve Planner — Subtraction never served, its first service standing at the coverage deadline edge',
    link: 'https://mathachoo.com/test/cancellation-quest.html#v=1&kind=planner&op=sub&stage=due' },
  { id: 'reading-fresh', label: 'Word Solve — fresh start, CAT stage 1 (dealt at once, like every direct entry — no song, no gate)',
    link: 'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh' },
  { id: 'reading-stage4', label: 'Word Solve — PIG stage 4, whole word',
    link: 'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=stage4' },
  { id: 'reading-naked', label: 'Word Solve — naked word, SUN mastered, bare word to say',
    link: 'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=naked' },
  { id: 'reading-shift', label: 'Word Solve — Shift armed',
    link: 'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=shift' },
  { id: 'reading-caps', label: 'Word Solve — Caps on',
    link: 'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=caps' },
  { id: 'reading-rotation', label: 'Word Solve — mid-rotation, rescue due',
    link: 'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=rotation' },
  { id: 'reading-rival', label: 'Word Solve — rival trio, CAT with K blown up in place',
    link: 'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=rival' },
  { id: 'reading-sounds4', label: 'Word Solve — 4-sound encounter, TACO (the link sets the range 4–4)',
    link: 'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=sounds4' },
  { id: 'reading-sounds5', label: 'Word Solve — 5-sound encounter, MELON (the link sets the range 5–5)',
    link: 'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=sounds5' },
  { id: 'reading-digraph', label: 'Word Solve — digraph target, FISH stage 2 (spell sh letter by letter)',
    link: 'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=digraph' },
  { id: 'reading-cake-middle', label: 'Word Solve — middle-sound chant, CAKE stage 3 (the ay repeats — won in the edge-case experiment)',
    link: 'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=cake-middle' },
  { id: 'reading-sun-middle', label: 'Word Solve — middle-sound chant, SUN stage 3 (the uh repeats — won in the edge-case experiment)',
    link: 'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=sun-middle' },
  { id: 'reading-hammer-final', label: 'Word Solve — final-sound chant, HAMMER stage 2 (the er repeats — won in the edge-case experiment)',
    link: 'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=hammer-final' },
  { id: 'reading-pig-middle', label: 'Word Solve — silent-sound middle, PIG stage 3 (the ih never sounds; the correct tap speaks the name I)',
    link: 'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=pig-middle' },
  { id: 'reading-placement', label: 'Word Solve — placement, Word Solve inside Solve on Pick a game',
    link: 'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=placement' },
  { id: 'reading-decode', label: 'Word Solve — decoding (Letters → Sounds), fresh CAT stage 1, arrow trace over the keys',
    link: 'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode' },
  { id: 'reading-decode-rival', label: 'Word Solve — decoding rival moment, CAT with KITE among the pictures',
    link: 'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode-rival' },
  { id: 'reading-decode-stage4', label: 'Word Solve — decoding stage 4, CAT tapped out key by key and blended',
    link: 'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode-stage4' },
  { id: 'reading-decode-naked', label: 'Word Solve — decoding naked word, CAT mastered, bare word to say',
    link: 'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode-naked' },
  { id: 'reading-decode-sun', label: 'Word Solve — decoding (Letters → Sounds), fresh SUN stage 1, the word on one baseline',
    link: 'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode-sun' },
  { id: 'reading-alpha', label: 'Word Solve — alpha experiment: alphabet line crossing CAT at C',
    link: 'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=alpha' },
  { id: 'reading-arrival', label: 'Word Solve — the arrival: the pattern page stands with the opening song over the pick (the word and picture wait behind Next)',
    link: 'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=arrival' },
  { id: 'reading-robot', label: 'Word Solve — ROBOT stage 1, R first: complete it and Q and S stand clear around the R box',
    link: 'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=robot' },
  { id: 'reading-settings', label: 'Word Solve — Parental Settings, Words: Letters → Sounds (decoding) and Sounds → Letters (encoding)',
    link: 'https://mathachoo.com/test/index.html#wordQuest=session' },
  { id: 'any-tap-add', label: 'Any tap is good — fresh addition Solve view',
    link: 'https://mathachoo.com/test/addition-quest.html#v=1&kind=solve&op=add' },
  { id: 'any-tap-sub', label: 'Any tap is good — fresh subtraction Solve view',
    link: 'https://mathachoo.com/test/cancellation-quest.html#v=1&kind=solve&op=sub' },
  { id: 'solved-add', label: 'Solved standing — addition, 8 + 5 worked to the finish: the completed board stands (source side empty, 13 on the destination side, the equation answered) with the celebration presented over it and the forward Next in place — a committed win re-presented, as on a return to a finished exercise (no answer flyer or victory narration replays)',
    link: 'https://mathachoo.com/test/addition-quest.html#v=1&kind=solved&op=add' },
  { id: 'super-add', label: 'Super Mystery — promise screen, addition',
    link: 'https://mathachoo.com/test/addition-quest.html#v=1&kind=super&op=add' },
  { id: 'super-sub', label: 'Super Mystery — promise screen, subtraction',
    link: 'https://mathachoo.com/test/cancellation-quest.html#v=1&kind=super&op=sub' },
  { id: 'super-add-dialog', label: 'Super Mystery — keypad dialog, addition: the answer keypad in its numpad layout — the tall ✓ Enter at the right, the wide 0 along the bottom, Delete under the 3',
    link: 'https://mathachoo.com/test/addition-quest.html#v=1&kind=super&op=add&stage=dialog' },
  { id: 'super-sub-dialog', label: 'Super Mystery — keypad dialog, subtraction: the answer keypad in its numpad layout — the tall ✓ Enter at the right, the wide 0 along the bottom, Delete under the 3',
    link: 'https://mathachoo.com/test/cancellation-quest.html#v=1&kind=super&op=sub&stage=dialog' },
  { id: 'landing-add', label: 'Landing on a ten — addition, 20 + 15: tap Move 10, the destination lands on 30, no ten composes, no jingle',
    link: 'https://mathachoo.com/test/addition-quest.html#v=1&kind=landing&op=add&range=0-40' },
  { id: 'landing-sub', label: 'Landing on a ten — subtraction, 44 − 26: tap Cancel 4, the top lands on 40, no ten splits, no jingle',
    link: 'https://mathachoo.com/test/cancellation-quest.html#v=1&kind=landing&op=sub&range=0-50' },
  { id: 'pattern-redo-add', label: 'Pattern — the empty slot, addition: the exercise in progress, its pattern visit left without a pick — the strip\u2019s empty circle carries the Redo return; tap it to go back and make the pick',
    link: 'https://mathachoo.com/test/addition-quest.html#v=1&kind=pattern&op=add' },
  { id: 'pattern-redo-sub', label: 'Pattern — the empty slot, subtraction: the exercise in progress, its pattern visit left without a pick — the strip\u2019s empty circle carries the Redo return; tap it to go back and make the pick',
    link: 'https://mathachoo.com/test/cancellation-quest.html#v=1&kind=pattern&op=sub' },
  { id: 'pattern-undo-add', label: 'Pattern — the standing stash, addition: a pick stands for the exercise in progress — the strip\u2019s pending circle carries the Undo return; tap it to go back and choose again',
    link: 'https://mathachoo.com/test/addition-quest.html#v=1&kind=pattern&op=add&stage=stash' },
  { id: 'pattern-undo-sub', label: 'Pattern — the standing stash, subtraction: a pick stands for the exercise in progress — the strip\u2019s pending circle carries the Undo return; tap it to go back and choose again',
    link: 'https://mathachoo.com/test/cancellation-quest.html#v=1&kind=pattern&op=sub&stage=stash' },
  { id: 'counting-encode', label: 'Count Solve — encoding (Cars → Number), fresh start, pattern step first: the pad is a numpad — the tall ✓ Enter key stands in its seat at the right, plain until a digit is tapped and previewed (then it rings green); the wide 0 spans the bottom row and Delete sits under the 3',
    link: 'https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=fresh' },
  { id: 'counting-decode', label: 'Count Solve — decoding (Number → Cars), fresh start, pattern step first',
    link: 'https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=decode' },
  { id: 'counting-tens', label: 'Count Solve — encoding by tens, 34 counted by tens then ones (the link sets the range 11–40)',
    link: 'https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=tens' },
  { id: 'counting-decode-tens', label: 'Count Solve — decoding by tens, find 34 cars (the link sets the range 11–40)',
    link: 'https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=decode-tens' },
  { id: 'counting-arrival', label: 'Count Solve — the arrival: the pattern page stands with the opening song over the pick (the exercise waits behind Next)',
    link: 'https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=arrival' },
  { id: 'counting-arrival-question', label: 'Count Solve — the arrival\u2019s question state (dealt at once; the question loops with Hear again up under its speaking cue; tap Hear again to open the exercise)',
    link: 'https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=arrival-question' },
  { id: 'counting-celebration-sequence', label: 'Count Solve — the celebration sequence proof: complete the encoding exercise and listen — the praise and the chant finish first, THEN the celebration song plays; complete a second and a third exercise the same way — each one sings',
    link: 'https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=fresh' },
  { id: 'counting-settings', label: 'Count Solve — Parental Settings, Numbers: Cars → Number (encoding) and Number → Cars (decoding)',
    link: 'https://mathachoo.com/test/index.html#countQuest=session' },
  { id: 'counting-zero', label: 'Count Solve — zero serves: encoding with NOTHING to count — the empty scene under “How many?”, answered 0 on the pad',
    link: 'https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=zero' },
  { id: 'counting-decode-zero', label: 'Count Solve — zero serves in decoding: find 0 — the empty chip among the quantities',
    link: 'https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=decode-zero' },
  { id: 'counting-ribbon-zero', label: 'Count Solve — the number ribbon at zero: lands on the finished 0, its window running into the negatives, spun around it',
    link: 'https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=ribbon-zero' },
  { id: 'counting-ribbon-47', label: 'Count Solve — the number ribbon at 47: lands on the finished 47, the tens 40 and 50 standing as landmarks in its window',
    link: 'https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=ribbon-47' },
  { id: 'counting-ribbon-decode', label: 'Count Solve — the number ribbon in decoding: lands on the finished 7, its window streaming behind the numeral',
    link: 'https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=decode-ribbon' },
  { id: 'counting-preview', label: 'Count Solve — the preview: a digit tapped and standing faint in the answer place, the tall ✓ Enter key ringed green at the pad\u2019s right — taps only hear, the ✓ is the answer',
    link: 'https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=preview' },
  { id: 'counting-preview-zero', label: 'Count Solve — the preview at zero: the empty scene, 0 tapped and standing faint, the tall ✓ Enter key ringed green at the pad\u2019s right',
    link: 'https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=preview-zero' },
  { id: 'counting-decode-preview', label: 'Count Solve — the decoding preview: a quantity tapped and ringed as the preview, the ✓ ringed green beneath the choices — the ✓ commits it',
    link: 'https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=decode-preview' },
  { id: 'shapes-circle-find-shape', label: 'Shape Solve — Circle, find the shape (first encounter)',
    link: 'https://mathachoo.com/test/shape-quest.html#v=1&kind=shapes&shape=circle&dir=find-shape' },
  { id: 'shapes-circle-find-name', label: 'Shape Solve — Circle, find the name (first encounter)',
    link: 'https://mathachoo.com/test/shape-quest.html#v=1&kind=shapes&shape=circle&dir=find-name' },
  { id: 'shapes-square-find-shape', label: 'Shape Solve — Square, find the shape (first encounter)',
    link: 'https://mathachoo.com/test/shape-quest.html#v=1&kind=shapes&shape=square&dir=find-shape' },
  { id: 'shapes-square-find-name', label: 'Shape Solve — Square, find the name (first encounter)',
    link: 'https://mathachoo.com/test/shape-quest.html#v=1&kind=shapes&shape=square&dir=find-name' },
  { id: 'shapes-triangle-find-shape', label: 'Shape Solve — Triangle, find the shape (first encounter)',
    link: 'https://mathachoo.com/test/shape-quest.html#v=1&kind=shapes&shape=triangle&dir=find-shape' },
  { id: 'shapes-triangle-find-name', label: 'Shape Solve — Triangle, find the name (first encounter)',
    link: 'https://mathachoo.com/test/shape-quest.html#v=1&kind=shapes&shape=triangle&dir=find-name' },
  { id: 'shapes-rectangle-find-shape', label: 'Shape Solve — Rectangle, find the shape (first encounter)',
    link: 'https://mathachoo.com/test/shape-quest.html#v=1&kind=shapes&shape=rectangle&dir=find-shape' },
  { id: 'shapes-rectangle-find-name', label: 'Shape Solve — Rectangle, find the name (first encounter)',
    link: 'https://mathachoo.com/test/shape-quest.html#v=1&kind=shapes&shape=rectangle&dir=find-name' },
  { id: 'shapes-oval-find-shape', label: 'Shape Solve — Oval, find the shape (first encounter)',
    link: 'https://mathachoo.com/test/shape-quest.html#v=1&kind=shapes&shape=oval&dir=find-shape' },
  { id: 'shapes-oval-find-name', label: 'Shape Solve — Oval, find the name (first encounter)',
    link: 'https://mathachoo.com/test/shape-quest.html#v=1&kind=shapes&shape=oval&dir=find-name' },
  { id: 'shapes-diamond-find-shape', label: 'Shape Solve — Diamond, find the shape (first encounter)',
    link: 'https://mathachoo.com/test/shape-quest.html#v=1&kind=shapes&shape=diamond&dir=find-shape' },
  { id: 'shapes-diamond-find-name', label: 'Shape Solve — Diamond, find the name (first encounter)',
    link: 'https://mathachoo.com/test/shape-quest.html#v=1&kind=shapes&shape=diamond&dir=find-name' },
  { id: 'shapes-heart-find-shape', label: 'Shape Solve — Heart, find the shape (first encounter)',
    link: 'https://mathachoo.com/test/shape-quest.html#v=1&kind=shapes&shape=heart&dir=find-shape' },
  { id: 'shapes-heart-find-name', label: 'Shape Solve — Heart, find the name (first encounter)',
    link: 'https://mathachoo.com/test/shape-quest.html#v=1&kind=shapes&shape=heart&dir=find-name' },
  { id: 'shapes-star-find-shape', label: 'Shape Solve — Star, find the shape (first encounter)',
    link: 'https://mathachoo.com/test/shape-quest.html#v=1&kind=shapes&shape=star&dir=find-shape' },
  { id: 'shapes-star-find-name', label: 'Shape Solve — Star, find the name (first encounter)',
    link: 'https://mathachoo.com/test/shape-quest.html#v=1&kind=shapes&shape=star&dir=find-name' },
  { id: 'shapes-pentagon-find-shape', label: 'Shape Solve — Pentagon, find the shape (first encounter)',
    link: 'https://mathachoo.com/test/shape-quest.html#v=1&kind=shapes&shape=pentagon&dir=find-shape' },
  { id: 'shapes-pentagon-find-name', label: 'Shape Solve — Pentagon, find the name (first encounter)',
    link: 'https://mathachoo.com/test/shape-quest.html#v=1&kind=shapes&shape=pentagon&dir=find-name' },
  { id: 'shapes-circle-find-shape-preview', label: 'Shape Solve — Circle, find the shape, the correct preview standing: tap the ✓ once to submit it — the celebration and Next must present even with sound off or dead (the soft-lock check)',
    link: 'https://mathachoo.com/test/shape-quest.html#v=1&kind=shapes&shape=circle&dir=find-shape&preview=circle' },
  { id: 'age-preset-4', label: 'Age presets — Parental Settings, age 4 applied: Counting and Shapes on, counting to 10, the Age 4 chip lit',
    link: 'https://mathachoo.com/test/index.html#agePreset=4' },
  { id: 'age-preset-4-6', label: 'Age presets — Parental Settings, ages 4–6 span applied: everything on at the older range, independent answers held off by the younger age, the 4, 5 and 6 chips lit',
    link: 'https://mathachoo.com/test/index.html#agePreset=4-6' },
  { id: 'age-preset-custom', label: 'Age presets — Parental Settings, Custom: age 4 with one range narrowed below, no chip lit, Custom showing',
    link: 'https://mathachoo.com/test/index.html#agePreset=custom' },
];

function bootWindow(page, url) {
  const vc = new VirtualConsole();
  vc.on('jsdomError', () => {});
  const dom = new JSDOM(fs.readFileSync(path.join(ROOT, page), 'utf8'), {
    url, runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: vc });
  const w = dom.window, d = w.document;
  Object.defineProperty(d, 'readyState', { value: 'complete' });
  w.matchMedia = () => ({ matches: true, addEventListener() {} });
  const vt = installVirtualTime(w);
  w.SpeechSynthesisUtterance = function () {};
  w.speechSynthesis = { getVoices: () => [], cancel() {},
    speak: (u) => queueMicrotask(() => u.onend && u.onend()) };
  w.HTMLElement.prototype.animate = function () {
    return { finished: Promise.resolve(), cancel() {}, finish() {} }; };
  w.Math.random = () => 0.42;
  w.__questProfile = 'default';
  return { dom, w, d, vt, close: () => dom.window.close() };
}

function evalScripts(game) {
  for (const script of game.d.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (filename !== 'release-check.js') {
      game.w.eval(fs.readFileSync(path.join(ROOT, filename), 'utf8'));
    }
    if (filename === 'quest-preview.js' &&
        game.w.QuestPreview && game.w.QuestPreview.active) {
      /* First paint, simulated the harness's way (cf.
       * quest-test-harness's seedParentConfig): production's
       * assembler inlines theme-resolver.js ahead of every
       * deferred script, where it names the configured world
       * or forwards to the gate — a page it forwards never
       * deals a journey. This drive boots SOURCE pages (the
       * token uninlined), so in fast mode nothing resolved
       * the world before the overlay's committed journey
       * dealt, a boot production never serves. With the
       * overlay installed, storage IS the sealed preview
       * space's storage, so running the resolver here reads
       * the preview config — that space's declared world —
       * and leaves exactly the verdict production leaves
       * (window.__theme, the body stamp, __themeSyms) ahead
       * of every consumer script: all quest modules load
       * after quest-preview.js. Verify mode installs no
       * overlay (no fragment), so this stays inert there
       * and seedQuest's own resolver run stands. */
      game.w.eval(fs.readFileSync(path.join(ROOT, 'theme-resolver.js'), 'utf8'));
    }
  }
}

async function settle(game, ms) {
  const total = ms || 1000;
  for (let i = 0; i < total / 25; i++) await game.vt.advance(25);
}

function recordsOf(game) {
  const raw = (store, key) => { try { return JSON.parse(store.getItem(key)); } catch (e) { return null; } };
  return { config: raw(game.w.localStorage, CONFIG_KEY),
    session: raw(game.w.sessionStorage, SESSION_KEY) };
}

/* Verify path: seed the real surfaces, boot the real page, let
 * its own planning run, capture from the live records. For the
 * reset scenario the actions are the seeding itself and capture
 * reads the seeded records before any play begins. */
async function runActions(scenario) {
  const game = bootWindow(scenario.page,
    'https://example.org/test/' + scenario.page + '?theme=cars');
  try {
    if (scenario.kind === 'reset') {
      // The defined defaults: the profile's defaultConfig range
      // (0-20), not the harness's wider seeding convenience.
      seedQuest(game.w, { path: '/test/', range: { lower: 0, upper: 20 } });
      const session = require('./quest-progression.js').freshSession(false);
      session.pattern = PV.createState();
      game.w.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
      const records = recordsOf(game);
      return { fragment: QuestPreview.captureFragment(records, game.w.QuestProfiles),
        records };
    }
    seedQuest(game.w, { path: '/test/',
      operations: { addition: true, cancellation: true },
      range: { lower: 0, upper: 20 }, independentAnswers: true,
      session: { wins: 2, powerCount: 0, dueIn: 0, interval: 6, pending: true,
        powerDueOperation: scenario.operation, sincePower: 99, collection: [],
        pattern: PV.createState(),
        operationRun: { operation: null, count: 0 }, nextOrdinaryOperation: null } });
    evalScripts(game);
    await settle(game);
    const records = recordsOf(game);
    return { fragment: QuestPreview.captureFragment(records, game.w.QuestProfiles),
      records };
  } finally { game.close(); }
}

async function settleUntil(game, pred, label) {
  for (let i = 0; i < 2400; i++) {
    if (pred()) return;
    await game.vt.advance(25);
  }
  throw new Error('preview drive did not reach: ' + label);
}

/* Replay an acted scenario's correct answers in the loaded
 * lesson: the lesson's own plan names each answer (distance
 * for question 1, remainder for question 2), and each tap
 * settles through the lesson's choreography before the next. */
async function actAnswers(game, scenario) {
  const d = game.d;
  const panel = () => d.querySelector('.power-ten');
  const choices = () => [...d.querySelectorAll('.power-ten-choices button')];
  const session = JSON.parse(game.w.sessionStorage.getItem(SESSION_KEY));
  const plan = game.w.PowerOfTen.plan(scenario.operation,
    session.journey.active.a, session.journey.active.b);
  const answers = [plan.distance, plan.remainder];
  for (let q = 0; q < scenario.act; q++) {
    await settleUntil(game,
      () => panel() && !panel().hidden && choices().length > 0,
      scenario.id + ': question ' + (q + 1) + ' presented');
    const button = choices().find((c) => Number(c.dataset.value) === answers[q]);
    if (!button) throw new Error(scenario.id + ': no choice for answer ' + answers[q]);
    button.click();
    if (q === 0 && scenario.act > 1) {
      await settleUntil(game,
        () => panel().dataset.stage === '1' && choices().length > 0,
        scenario.id + ': question 2 presented');
    }
  }
  if (scenario.act > 1) {
    await settleUntil(game,
      () => panel().classList.contains('power-ten-complete'),
      scenario.id + ': lesson complete');
  } else {
    await settleUntil(game,
      () => panel().dataset.stage === '1',
      scenario.id + ': question 1 answered');
  }
}

/* Fast path: open the golden link in a clean page. Real storage
 * holds sentinel records under the journey/config/durable keys;
 * the preview overlay must leave every one of them untouched. */
async function loadGolden(scenario, fragment) {
  const game = bootWindow(scenario.page,
    'https://example.org/test/' + scenario.page + (fragment || ''));
  const realSession = game.w.sessionStorage, realLocal = game.w.localStorage;
  const sentinels = {};
  try {
    realSession.setItem(SESSION_KEY, 'REAL-SESSION-SENTINEL');
    realLocal.setItem(CONFIG_KEY, 'REAL-CONFIG-SENTINEL');
    realLocal.setItem(DURABLE_KEY, 'REAL-DURABLE-SENTINEL');
    evalScripts(game);
    await settle(game, 2000);
    sentinels.session = realSession.getItem(SESSION_KEY);
    sentinels.config = realLocal.getItem(CONFIG_KEY);
    sentinels.durable = realLocal.getItem(DURABLE_KEY);
    sentinels.localKeys = []; sentinels.sessionKeys = [];
    for (let i = 0; i < realLocal.length; i++) sentinels.localKeys.push(realLocal.key(i));
    for (let i = 0; i < realSession.length; i++) sentinels.sessionKeys.push(realSession.key(i));
    const records = game.w.QuestPreview && game.w.QuestPreview.active
      ? { config: JSON.parse(game.w.localStorage.getItem(CONFIG_KEY)),
          session: JSON.parse(game.w.sessionStorage.getItem(SESSION_KEY)) }
      : recordsOf(game);
    const panel = game.d.querySelector('.power-ten');
    let powerPanel = panel ? { hidden: panel.hidden, beat: panel.dataset.beat } : null;
    if (scenario.act && panel) {
      /* The records above are the entry state the link names;
       * the panel snapshot below is the acted state the
       * scenario exists to sanity-check. The capture in the
       * return is read after the acts: in-panel progress is
       * not a record state, so it still names the entry link —
       * the acts are a replay, not a new link. */
      await actAnswers(game, scenario);
      const acted = game.d.querySelector('.power-ten');
      const win = acted.querySelector('.power-ten-micro-win');
      /* The speak button is measured wherever the shared
       * completion seat put it — never assumed in the panel. */
      const speak = game.d.querySelector('.power-ten-speak');
      powerPanel = { hidden: acted.hidden, beat: acted.dataset.beat,
        stage: acted.dataset.stage,
        earned: win ? win.dataset.earned : null,
        speakHidden: speak ? speak.hidden : null };
      /* The isolation claim covers the replay too: re-read the
       * sentinels after the acts, so a write-back during play
       * inside the preview would fail the suite. */
      sentinels.session = realSession.getItem(SESSION_KEY);
      sentinels.config = realLocal.getItem(CONFIG_KEY);
      sentinels.durable = realLocal.getItem(DURABLE_KEY);
      sentinels.localKeys = []; sentinels.sessionKeys = [];
      for (let i = 0; i < realLocal.length; i++) sentinels.localKeys.push(realLocal.key(i));
      for (let i = 0; i < realSession.length; i++) sentinels.sessionKeys.push(realSession.key(i));
    }
    return { game, records,
      previewActive: !!(game.w.QuestPreview && game.w.QuestPreview.active),
      previewFallback: !!(game.w.QuestPreview && game.w.QuestPreview.fallback),
      capture: game.w.QuestPreview && game.w.QuestPreview.capture
        ? game.w.QuestPreview.capture() : null,
      powerPanel,
      sentinels };
  } catch (e) { game.close(); throw e; }
}

/* The index page's scenario list, rendered from the catalog —
 * the one rendering both the regenerate script and the suite
 * use, so the shipped page cannot drift from the catalog. */
function renderLinksHtml(catalog) {
  const lines = ['<ul id="preview-links">'];
  for (const s of catalog.scenarios) {
    const href = 'https://mathachoo.com/test/' + s.page + (s.golden || '');
    lines.push(`  <li data-scenario="${s.id}"><a href="${href}">${s.id}</a> — ${href}</li>`);
  }
  for (const p of catalog.preexisting) {
    /* Word Solve and Count Solve are experimental (Matt,
     * 2026-12-28): their test links carry the tag in their
     * labels, like the picker card and the settings header
     * carry the component. */
    const exp = (p.link.includes('word-quest.html')
      || p.link.includes('#wordQuest=session')
      || p.link.includes('count-quest.html')
      || p.link.includes('#countQuest=session')) ? '' : '';
    lines.push(`  <li data-scenario="${p.id}"><a href="${p.link}">${p.id}</a> — ${p.link}${exp} (pre-existing preview entry)</li>`);
  }
  lines.push('</ul>');
  return lines.join('\n');
}

module.exports = { SCENARIOS, PREEXISTING, SESSION_KEY, CONFIG_KEY, DURABLE_KEY,
  runActions, loadGolden, renderLinksHtml, bootWindow, evalScripts, settle, recordsOf };
