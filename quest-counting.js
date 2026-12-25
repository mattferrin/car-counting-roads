/* Quest Counting — the shared counting sync of the two Solve
 * quests, extracted from the twin controllers
 * (addition-quest.js / cancellation-quest.js) on 2026-12-24
 * (twin-controller unification slice 9).
 *
 * What lives here, single-source: the counting-view lifecycle
 * (ensureCountingView, syncCounting, clearCounting,
 * resetCounting), the counting voice (speakCountWord), the
 * place-roll step arithmetic (rollUnit, rollSteps — rollDigits
 * itself stays in the controllers: it is a declared twin
 * difference there), the choice-badge grouping rule
 * (groupRows), the boundary focal discipline
 * (quietBoundaries), the shared road scene handle (roadScene)
 * and the speaking waveform (attachWave). These functions
 * were byte-identical in both controllers.
 *
 * Boards, not bodies (the slice's adversarial fact, from the
 * Dec 24 alignment lesson): the mirrored bodies are identical,
 * but the BOARDS they render onto are not — addition's garages
 * and subtraction's corridor have different display geometry,
 * so a shared sync that assumed one quest's geometry would
 * mis-render the other's board, and body parity alone would
 * never catch it. The module therefore consumes board and
 * geometry ONLY through deps accessors supplied per
 * controller: the counting view is created at call time from
 * the hosting controller's own leftGrid / leftNum / rightNum
 * slots (board = that grid's own .quantities ancestor, lanes
 * and numbers the hosting page's own elements), roadScene
 * resolves the scene from the hosting controller's own grid,
 * and nothing in this file names a layout, a corridor metric
 * or a display-row rule. The evidence is rendered-output
 * suites for BOTH quests — addition-rendered, cancellation-map
 * and the counting-lane suites — not just parity.
 *
 * State: countingView and countingToken STAY controller
 * slots — other controller code reads and writes them
 * directly (the counting sequences capture countingToken in
 * cancellation closures, assign countingView from
 * ensureCountingView's return, and read countingView for
 * finish/setDirections) — so the factory reaches them through
 * get/set deps accessor pairs over the hosting controller's
 * own var slots: one slot per variable, never a copy, and
 * clearCounting's increment is a direct read+write of that
 * slot in the same synchronous step as the mirrored body.
 * lastCounting is untouched here and stays a controller slot.
 * The QuestDom helpers ($, $all) and playFragment are the
 * same function objects the controllers held, the QuestAudio
 * transport is the hosting controller's stable instance
 * passed as a value, and popSound is the hosting controller's
 * QuestSounds (slice 2) function.
 *
 * Slice 12 (declared-differences parameterization, group (ii)
 * one-token): clearBoundaryMarks now lives here too, beside
 * quietBoundaries. Its two bodies differed ONLY by one class
 * token — cancellation additionally cleared
 * 'group-boundary--opening', addition has no opening boundary
 * state — now the ONE declared parameter
 * deps.extraBoundaryClass (addition null, cancellation
 * 'group-boundary--opening'), prepended to the same selector
 * list and removal list in the same order, so both quests'
 * selector strings and per-element removal orders are
 * byte-equivalent to the originals. The difference is
 * preserved as the parameter, never flattened.
 *
 * Behaviour is the verbatim pre-extraction behaviour: same
 * view lifecycle, same counting words, same roll steps, same
 * grouping rule. A change here lands in both quests at once;
 * the twin-parity registry declares these functions shared
 * (hash-pinned in quest-counting.js) and its suite fails if
 * a controller re-introduces a private copy of any of them.
 */
(function (root) {
  'use strict';

  function createQuestCounting(deps) {
    var questAudio = deps.questAudio;
    var playFragment = deps.playFragment;
    var popSound = deps.popSound;

    /* The counting lanes persist; each accepted visible mathematical
     * move starts a fresh trail. Lifecycle cancellation alone does not
     * erase the last completed trail. */
    function ensureCountingView() {
      var countingView = deps.getCountingView();
      if (!countingView && window.CountingPresentation) {
        var leftGrid = deps.getLeftGrid();
        countingView = window.CountingPresentation.createView({
          board: leftGrid.closest('.quantities'),
          lanes: { left: deps.$('#left-lane'), right: deps.$('#right-lane') },
          numbers: { left: deps.getLeftNum(), right: deps.getRightNum() }
        });
        deps.setCountingView(countingView);
      }
      return countingView;
    }
    function clearCounting() {
      deps.setCountingToken(deps.getCountingToken() + 1);
      var countingView = deps.getCountingView();
      if (countingView) countingView.clearDirections(deps.getLeftNum(), deps.getRightNum());
    }
    function resetCounting(left, right) {
      var view = ensureCountingView();
      if (view) view.reset(left, right);
    }
    function syncCounting(left, right) {
      var view = ensureCountingView();
      if (view) view.sync(left, right);
    }

    /* The waveform strip under the number being spoken: seven small bars
     * in the speaking side's colour, animated while the fragment really
     * plays. It is attached in emphasize() — which fires on clip start /
     * speech onstart — and removed by clearEmphasis() on end, so it is
     * exactly synchronized with the audio, never on a timer. It sits
     * under the whole speaking quantity — never under the caption
     * or the objects. */
    function attachWave(numEl, side) {
      if (!numEl || numEl.querySelector('.voice-wave')) return;
      var wave = document.createElement('span');
      wave.className = 'voice-wave';
      // The wave carries its own side colour.
      wave.classList.add('speak-' + side);
      wave.setAttribute('aria-hidden', 'true');
      for (var i = 0; i < 7; i++) wave.appendChild(document.createElement('i'));
      numEl.appendChild(wave);
    }

    /* One counting word in its side's voice (left male, right
     * female), synchronized with the beat's movement by the shared
     * presentation lifecycle. Never plays while hidden, muted or
     * in silent auto-play; a cancelled fragment resolves through
     * stopSpeech so visual counting continues uninterrupted. */
    function speakCountWord(side, value, denomination, objects, celebrateZero, voiceOpts) {
      if (!deps.isSoundOn() || deps.getSilentAuto() || document.hidden) return Promise.resolve();
      return playFragment({
        kind: side === 'left' ? 'boy' : 'girl',
        countSide: side, denomination: denomination, value: value,
        detuneCents: voiceOpts && voiceOpts.detuneCents,
        pan: voiceOpts && voiceOpts.pan,
        attribution: { side: side, objects: objects || [] },
        onStart: voiceOpts && voiceOpts.onStart
      }, 'num-' + value, questAudio.state.speechToken).then(function () {
        if (celebrateZero && deps.isSoundOn() && !document.hidden) popSound();
      });
    }

    /* The roll step unit (§8): an intact group steps once at its own
     * scale — a fifty arriving steps 50 -> 100 in one step, a hundred
     * 100 -> 200 in one — never five tens or ten tens for one intact
     * group. Smaller or mixed moves keep the place roll (tens then
     * ones), so a 35 still rolls 3 tens then 5 ones and a 5 still
     * rolls in ones. Grouping.numericSteps is the step list when the
     * script loaded; the local list is identical when it did not. */
    function rollUnit(k) {
      if (k % 100 === 0) return 100;
      if (k % 50 === 0) return 50;
      return 0;
    }
    function rollSteps(from, to, unit) {
      var G = (typeof Grouping !== 'undefined') ? Grouping : null;
      if (G && typeof G.numericSteps === 'function') {
        try { return G.numericSteps(from, to, unit); } catch (e) {}
      }
      var steps = [], dir = to > from ? 1 : -1, cur = from;
      while (cur !== to) { var nx = cur + dir * unit; steps.push({ from: cur, to: nx, unit: unit }); cur = nx; }
      return steps;
    }

    /* ---------- strategic choice badges ----------
     * groupRows(k): split a quantity into rows as equal as possible,
     * bigger row(s) on top — the grouping rule for a choice badge.
     * Pure and unit-testable. Returns { rows, tens, onesRow }:
     *   rows — row lengths (per-unit counts, or ten-block counts when
     *     tens is true); onesRow — a trailing row of single icons when
     *     k > 30 is not a multiple of ten (e.g. a HALF move of 35 is
     *     3 tens + 5 ones).
     *   k <= 15: 2 rows, ceil on top (5 -> [3,2], 7 -> [4,3]).
     *   16 <= k <= 30: 3 rows, as equal as possible (20 -> [7,7,6]).
     *   k > 30: ten-group blocks instead of per-unit icons — 2 rows
     *     when blocks <= 4, else 3 rows, as equal as possible
     *     (40 -> [2,2] blocks, 50 -> [2,2,1], 90 -> [3,3,3]).
     *   The numeral always carries the exact count. */
    function groupRows(k) {
      var rows;
      if (k <= 1) return { rows: [1], tens: false, onesRow: 0 };
      if (k <= 15) {
        var top = Math.ceil(k / 2);
        rows = [top, k - top];
      } else if (k <= 30) {
        var base = Math.floor(k / 3), rem = k % 3;
        rows = [base + (rem > 0 ? 1 : 0), base + (rem > 1 ? 1 : 0), base];
      } else {
        var blocks = Math.floor(k / 10);
        if (blocks <= 4) {
          var btop = Math.ceil(blocks / 2);
          rows = [btop, blocks - btop];
        } else {
          var bbase = Math.floor(blocks / 3), brem = blocks % 3;
          rows = [bbase + (brem > 0 ? 1 : 0), bbase + (brem > 1 ? 1 : 0), bbase];
        }
        return { rows: rows.filter(function (n) { return n > 0; }), tens: true, onesRow: k % 10 };
      }
      return { rows: rows.filter(function (n) { return n > 0; }), tens: false, onesRow: 0 };
    }

    /* Focal discipline for one beat: only the focal elements carry
     * --focal; every other completed boundary on the board carries
     * --quiet while the beat runs. */
    function quietBoundaries(focal) {
      deps.$all('.group-boundary').forEach(function (b) {
        if (focal.indexOf(b) < 0) b.classList.add('group-boundary--quiet');
      });
    }

    /* Clear a beat's boundary marks: quiet and focal on both
     * quests, plus the declared deps.extraBoundaryClass token
     * first where the quest has one (slice 12). */
    function clearBoundaryMarks() {
      var classes = deps.extraBoundaryClass
        ? [deps.extraBoundaryClass, 'group-boundary--quiet', 'group-boundary--focal']
        : ['group-boundary--quiet', 'group-boundary--focal'];
      deps.$all(classes.map(function (c) { return '.' + c; }).join(', ')).forEach(function (b) {
        classes.forEach(function (c) { b.classList.remove(c); });
      });
    }

    /* Shared road scene: gate facades over the seam slots, re-synced
     * after every layout because the seam moves as garages grow. */
    function roadScene() {
      var leftGrid = deps.getLeftGrid();
      if (!window.RoadTransit || !leftGrid || !leftGrid.closest) return null;
      return window.RoadTransit.sceneFor(leftGrid.closest('.quantities'));
    }

    return {
      ensureCountingView: ensureCountingView,
      syncCounting: syncCounting,
      clearCounting: clearCounting,
      resetCounting: resetCounting,
      speakCountWord: speakCountWord,
      rollSteps: rollSteps,
      rollUnit: rollUnit,
      groupRows: groupRows,
      quietBoundaries: quietBoundaries,
      clearBoundaryMarks: clearBoundaryMarks,
      roadScene: roadScene,
      attachWave: attachWave
    };
  }

  var api = { create: createQuestCounting };
  root.QuestCounting = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
