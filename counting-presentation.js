/* Unified vertical counting presentation — the shared lifecycle and
 * counting lanes both Quest controllers drive from one CountingPlan.
 *
 * One mathematical event sequence owns selection, pairing, every
 * counting beat and settle, for visuals and voices together:
 *   selection — starting quantities + exact objects emphasized, the
 *               starting whole-number pair spoken (first voice,
 *               short pause, second voice, long pause);
 *   pairing   — preparation only, never a fixed hold: subtraction
 *               expands and frames the central cancellation space
 *               (compact through the initial pair) and the first
 *               beat waits only for that visual readiness;
 *               addition/explore emphasize the selection during
 *               preparation and the initial pair, so they need no
 *               pairing phase at all;
 *   beats     — both whole quantities change simultaneously on each
 *               denomination beat, old quantities shrink into aligned
 *               trails, the spoken whole-number pair follows;
 *   settle    — the completed interval rests before landing/fusion.
 * Counting runs on a fixed beat grid (Matt-approved Q1 sample,
 * 2026-12-17): each spoken pair starts on a 2.0 s pulse, the
 * left/top voice on the beat and the right/bottom voice on the
 * +0.85 s offbeat; clips never overlap, so an overrunning
 * clip delays the next onset minimally and the grid re-locks.
 * Pitch contour mirrors direction (0.7 semitone per step,
 * centred and capped): an increasing quantity ascends, a
 * decreasing one descends, both descend in subtraction. Voices
 * sit left/right in stereo. Muted/reduced-motion runs keep the
 * same grid on the visual clock. Silent auto-play (independent-answer
 * verification) compresses every phase and never speaks.
 *
 * The lanes replace object counting chips entirely. Each garage's
 * counting display sits at its seam edge: the top garage's trail is
 * at its lower edge with interval brackets above the trail
 * (outward), the bottom garage's trail is at its upper edge with
 * brackets below it. Corresponding steps share grid columns, so the
 * trails align step for step. A bracket spans the actual counted
 * interval endpoints — five steps span six endpoints — and its label
 * is the quantity counted across that interval so far. Rows wrap at
 * segment (transfer) boundaries where practical; a wrapped row
 * repeats its starting endpoint as continuity, never a new count.
 * Only the last few rows are kept, so the trail cannot grow without
 * bound; the current segment is always fully visible.
 *
 * Current whole quantities are the panels' own bignum elements,
 * seated in the current trail cell: equally large and bold on both
 * sides, rolling directionally (up increment, down decrement) while
 * the previous quantity shrinks into the trail. Zero is gold and
 * ringed. Nothing here calculates mathematics — CountingPlan owns
 * every quantity, step size and direction.
 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.CountingPresentation = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* Fixed-beat grid (approved sample Q1-gentle-E1tempo): pair
   * period 2000 ms, second voice at +850 ms, contour 70 cents
   * per step capped at +-210. There is no pairing hold: the
   * first beat follows the initial pair on the grid, or starts
   * as soon as pairing preparation reports visual readiness
   * when the initial pair was already spoken. */
  var SLOW = {
    initialMs: 2000, beatFloorMs: 2000, settleMs: 1200,
    pairPeriodMs: 2000, offbeatMs: 850,
    contourCentsPerStep: 70, contourCapCents: 210,
    shortGapMs: 125, longGapMs: 600
  };
  var TIMING = {
    voice: Object.assign({}, SLOW),
    muted: Object.assign({}, SLOW),
    reduced: Object.assign({}, SLOW),
    auto: {
      initialMs: 60, beatFloorMs: 120, settleMs: 60,
      pairPeriodMs: 120, offbeatMs: 0,
      contourCentsPerStep: 0, contourCapCents: 0,
      shortGapMs: 0, longGapMs: 0
    }
  };
  /* Safety bound on a pairing-readiness promise, not a hold:
   * the subtraction corridor height transition is 450 ms and
   * normally resolves on transitionend well inside this cap.
   * A preparation that never reports readiness must not stall
   * the mathematics. Auto verification never waits for
   * readiness at all: its compressed schedule gains no wait
   * and preparation expands concurrently. */
  var PAIRING_READY_CAP_MS = 600;
  var MAX_STEPS_PER_ROW = 10;
  /* A spoken word must actually START within this grace of its
   * scheduled onset, or the rest of the sequence goes silent and
   * the visual beats continue on the normal grid. A word that has
   * started is never cut by this grace: healthy long clips finish
   * naturally (the audio transport bounds completion from the
   * clip's real duration). */
  var SPEECH_START_GRACE_MS = 350;
  var MAX_ROWS = 3;

  function sleep(ms) {
    return ms > 0 ? new Promise(function (res) { setTimeout(res, ms); })
      : Promise.resolve();
  }

  /* Pure trail geometry. endpoints: [{left,right}, ...] — endpoint 0
   * is the current move start, each beat appends one. brackets:
   * [{fromStep,toStep,label,denomination}] over endpoint indices.
   * Rows hold at most maxSteps steps (maxSteps+1 endpoints); a
   * bracket that would overflow a partly-filled row wraps whole to
   * the next row, whose first cell repeats the bracket's starting
   * endpoint. A bracket longer than a row (the denomination plan's
   * segments are at most nine beats, so this is defensive) splits
   * across rows with its label on the final piece. Only the last
   * maxRows rows survive; omittedSteps reports what collapsed. */
  function trailLayout(endpoints, brackets, maxSteps, maxRows) {
    maxSteps = maxSteps || MAX_STEPS_PER_ROW;
    maxRows = maxRows || MAX_ROWS;
    var rows = [];
    var row = null;
    function openRow(startStep) {
      row = { startStep: startStep, endStep: startStep, brackets: [] };
      rows.push(row);
      return row;
    }
    if (!endpoints.length) return { rows: [], omittedSteps: 0 };
    openRow(0);
    var sorted = (brackets || []).slice().sort(function (a, b) {
      return a.fromStep - b.fromStep || a.toStep - b.toStep;
    });
    sorted.forEach(function (bracket) {
      var from = bracket.fromStep;
      var to = bracket.toStep;
      if (to <= from) return;
      if (from > row.endStep) {
        if (from - row.startStep > maxSteps) openRow(from);
        else row.endStep = from;
      }
      if (to - row.startStep > maxSteps && row.endStep > row.startStep) {
        openRow(from);
      }
      var pieceFrom = from;
      while (pieceFrom < to) {
        var pieceTo = Math.min(to, row.startStep + maxSteps);
        if (pieceTo <= pieceFrom) { openRow(pieceFrom); continue; }
        row.brackets.push({
          fromStep: pieceFrom, toStep: pieceTo,
          label: pieceTo === to ? bracket.label : '',
          denomination: bracket.denomination,
          complete: pieceTo === to && pieceFrom === from
        });
        row.endStep = Math.max(row.endStep, pieceTo);
        pieceFrom = pieceTo;
        if (pieceFrom < to) openRow(pieceFrom);
      }
    });
    var last = endpoints.length - 1;
    if (last > row.endStep) {
      if (last - row.startStep > maxSteps) openRow(last);
      else row.endStep = last;
    }
    var omittedSteps = 0;
    if (rows.length > maxRows) {
      var dropped = rows.splice(0, rows.length - maxRows);
      omittedSteps = dropped[dropped.length - 1].endStep;
    }
    return { rows: rows, omittedSteps: omittedSteps };
  }

  /* The lane view. options: { board, lanes: {left,right},
   * numbers: {left,right} }. Lanes are persistent DOM in each garage
   * at its seam edge (data-position="top"|"bottom"); the bignum
   * elements seat into the current cell on every render. Without
   * lanes (unit tests, degraded markup) lanes are created inside
   * the board so counting still renders. */
  function createView(options) {
    var board = options.board;
    var doc = board.ownerDocument;
    var lanes = options.lanes || {};
    var numbers = options.numbers || {};
    ['left', 'right'].forEach(function (side) {
      if (!lanes[side]) {
        lanes[side] = doc.createElement('div');
        lanes[side].className = 'count-lane';
        lanes[side].dataset.side = side;
        lanes[side].dataset.position = side === 'left' ? 'top' : 'bottom';
        board.appendChild(lanes[side]);
      }
      if (!numbers[side]) {
        numbers[side] = doc.createElement('div');
        numbers[side].className = 'bignum';
      }
    });

    var endpoints = [];
    var brackets = [];
    var directions = { left: 0, right: 0 };
    var moveSeq = 0;
    var activeBracketKey = null;
    var rollSide = null;

    function current() { return endpoints[endpoints.length - 1] || null; }

    /* Retained lane rendering (Stage 2, 2026-12-31): render()
     * used to empty both lanes and rebuild every row, bracket
     * and cell on every beat — on the floor tablet each rebuild
     * removed and re-inserted the whole trail, and the style
     * recalculation that dirt repaid dwarfed the move itself
     * (Stage 0's pin: RecalcStyle dominated the move window
     * while Layout and Script stayed small). The lanes now
     * keep their nodes for the whole trail: rows, brackets and
     * cells are reconciled against the same layout the rebuild
     * produced — created once, updated only where class,
     * dataset, position or text actually changed, removed only
     * when the layout no longer carries them — so the DOM
     * after every render is exactly the tree the rebuild
     * produced, reached without the churn. The one deliberate
     * exception is the number's roll restart below, which is
     * the animation contract itself, not churn. */
    function setDataText(node, key, text) {
      if (node.dataset[key] !== text) node.dataset[key] = text;
    }
    function setStyleText(node, prop, text) {
      if (node.style[prop] !== text) node.style[prop] = text;
    }
    /* Keep `nodes` standing in `parent` in the given relative
     * order (the QuestDom.retainOrder discipline, kept local:
     * this module also serves pages that load no QuestDom).
     * No writes at all when the order already stands. */
    function keepOrder(parent, nodes) {
      var present = [];
      var children = parent.children || parent.childNodes;
      for (var i = 0; i < children.length; i++) {
        if (nodes.indexOf(children[i]) !== -1) present.push(children[i]);
      }
      var inOrder = present.length === nodes.length;
      for (var j = 0; inOrder && j < nodes.length; j++) {
        if (present[j] !== nodes[j]) inOrder = false;
      }
      if (inOrder) return;
      nodes.forEach(function (n) { parent.appendChild(n); });
    }
    /* A cell that held the number/arrow as the current cell
     * becomes a plain history cell: drop its element children
     * (what the old rebuild's text assignment did implicitly). */
    function clearElementChildren(node) {
      if (!node.children) return;
      while (node.children.length) node.removeChild(node.children[0]);
    }
    /* Remove through the parent (the module's original DOM
     * surface) rather than node.remove(), which the minimal
     * DOM doubles in the suites do not all implement. */
    function removeFrom(parent, node) {
      if (!node) return;
      if (node.parentNode === parent && parent.removeChild) {
        parent.removeChild(node);
      } else if (node.remove) node.remove();
      else if (node.parentNode && node.parentNode.removeChild) {
        node.parentNode.removeChild(node);
      }
    }
    var laneState = { left: null, right: null };
    function freshLaneState() { return { initialized: false, rows: [] }; }

    function renderSide(side, layout) {
      var lane = lanes[side];
      var num = numbers[side];
      var st = laneState[side] ||
        (laneState[side] = freshLaneState());
      if (!st.initialized) {
        /* First render of this view over a lane: the lane may
         * still carry its static seat (the number) or a torn-
         * down trail; start from the same empty lane the old
         * rebuild started from, once. */
        lane.innerHTML = '';
        st.rows = [];
        st.initialized = true;
      }
      setDataText(lane, 'direction', directions[side] > 0 ? 'up'
        : directions[side] < 0 ? 'down' : '');
      lane.classList.toggle('count-truncated', layout.omittedSteps > 0);
      var rowEls = [];
      layout.rows.forEach(function (row, rowIndex) {
        rowEls.push(renderRow(st, row, rowIndex, side));
      });
      while (st.rows.length > layout.rows.length) {
        removeFrom(lane, st.rows.pop().rowEl);
      }
      keepOrder(lane, rowEls);
      if (!layout.rows.length && num.parentNode !== lane) {
        lane.appendChild(num);
      }
    }

    function renderRow(st, row, rowIndex, side) {
      var rec = st.rows[rowIndex];
      if (!rec) {
        rec = { brackets: new Map(), cells: new Map() };
        rec.rowEl = doc.createElement('div');
        rec.rowEl.className = 'count-row';
        rec.bracketRow = doc.createElement('div');
        rec.bracketRow.className = 'count-brackets';
        rec.bracketRow.setAttribute('aria-hidden', 'true');
        rec.trailRow = doc.createElement('div');
        rec.trailRow.className = 'count-trail';
        rec.rowEl.appendChild(rec.bracketRow);
        rec.rowEl.appendChild(rec.trailRow);
        st.rows[rowIndex] = rec;
      }
      reconcileBrackets(rec, row, side);
      reconcileCells(rec, row, rowIndex, side);
      return rec.rowEl;
    }

    /* Brackets: keyed by their step span and denomination, so a
     * growing bracket updates in place. */
    function reconcileBrackets(rec, row, side) {
      var wantedBrackets = new Map();
      row.brackets.forEach(function (bracket) {
        if (endpoints[bracket.fromStep][side] === endpoints[bracket.toStep][side]) return;
        wantedBrackets.set(bracket.fromStep + ':' + bracket.toStep +
          ':' + (bracket.denomination || ''), bracket);
      });
      rec.brackets.forEach(function (bel, key) {
        if (!wantedBrackets.has(key)) {
          removeFrom(rec.bracketRow, bel);
          rec.brackets.delete(key);
        }
      });
      var bracketEls = [];
      wantedBrackets.forEach(function (bracket, key) {
        var bel = rec.brackets.get(key);
        if (!bel) {
          bel = doc.createElement('div');
          bel.className = 'count-bracket';
          bel.appendChild(doc.createElement('b'));
          rec.brackets.set(key, bel);
        }
        setDataText(bel, 'fromStep', String(bracket.fromStep));
        setDataText(bel, 'toStep', String(bracket.toStep));
        setDataText(bel, 'denomination',
          String(bracket.denomination || ''));
        /* Endpoint centres: step i sits in trail column i+1 of
         * 11, so on the doubled bracket grid its centre is
         * column (i-start)*2+2. Five steps span six endpoints. */
        setStyleText(bel, 'gridColumn',
          ((bracket.fromStep - row.startStep) * 2 + 2) + ' / ' +
          ((bracket.toStep - row.startStep) * 2 + 2));
        var label = bracket.label === '' || bracket.label == null
          ? '' : String(bracket.label);
        var labelEl = bel.children && bel.children[0];
        if (labelEl && labelEl.textContent !== label) {
          labelEl.textContent = label;
        }
        bracketEls.push(bel);
      });
      keepOrder(rec.bracketRow, bracketEls);
    }

    /* Cells: keyed by step, so a beat appends one cell and
     * re-seats the number instead of rebuilding the row. */
    function reconcileCells(rec, row, rowIndex, side) {
      var wantedCells = new Map();
      for (var step = row.startStep; step <= row.endStep; step++) {
        var isCurrent = step === endpoints.length - 1;
        if (!isCurrent && step < row.endStep && endpoints[step][side] === endpoints[step + 1][side]) continue;
        wantedCells.set(step, isCurrent);
      }
      rec.cells.forEach(function (cel, stepKey) {
        if (!wantedCells.has(stepKey)) {
          removeFrom(rec.trailRow, cel);
          rec.cells.delete(stepKey);
        }
      });
      var cellEls = [];
      wantedCells.forEach(function (cellIsCurrent, step) {
        cellEls.push(reconcileCell(rec, row, rowIndex, side, step, cellIsCurrent));
      });
      keepOrder(rec.trailRow, cellEls);
    }

    function reconcileCell(rec, row, rowIndex, side, step, cellIsCurrent) {
      var cell = rec.cells.get(step);
      if (!cell) {
        cell = doc.createElement('span');
        rec.cells.set(step, cell);
      }
      var cls = 'count-cell' +
        (cellIsCurrent ? ' count-current-cell' : '') +
        (rowIndex > 0 && step === row.startStep
          ? ' count-continuity' : '') +
        (rollSide && rollSide[side] && step === endpoints.length - 2
          ? ' count-shrink' : '') +
        (cellIsCurrent && endpoints[step][side] === 0
          ? ' count-zero' : '');
      if (cell.className !== cls) cell.className = cls;
      if (rollSide && rollSide[side] &&
          step === endpoints.length - 2 &&
          cls.indexOf('count-shrink') !== -1) {
        /* The rebuild this replaces created a fresh cell on
         * every render, so the shrink animation restarted on
         * every render that carried a roll — including the
         * finish render. A retained cell reproduces that
         * restart exactly: drop the class, force the style
         * flush the old code's number-roll already performs,
         * re-add. Same animation, same moments. */
        cell.classList.remove('count-shrink');
        void cell.offsetWidth;
        cell.classList.add('count-shrink');
      }
      setDataText(cell, 'step', String(step));
      setStyleText(cell, 'gridColumn', String(step - row.startStep + 1));
      if (cellIsCurrent) {
        reconcileCurrentCell(cell, side);
      } else {
        cell.setAttribute('aria-hidden', 'true');
        clearElementChildren(cell);
        var text = String(endpoints[step][side]);
        if (cell.textContent !== text) cell.textContent = text;
      }
      return cell;
    }

    /* The current cell: seat the side's number (with its roll
     * restart, the animation contract itself) and its direction
     * arrow, exactly as the rebuild seated them. */
    function reconcileCurrentCell(cell, side) {
      var num = numbers[side];
      if (cell.removeAttribute && cell.hasAttribute &&
          cell.hasAttribute('aria-hidden')) {
        cell.removeAttribute('aria-hidden');
      }
      num.classList.add('count-current-num');
      num.classList.remove('count-roll-up', 'count-roll-down');
      if (rollSide && rollSide[side]) {
        void num.offsetWidth;
        num.classList.add(rollSide[side] > 0
          ? 'count-roll-up' : 'count-roll-down');
      }
      if (num.parentNode !== cell) {
        cell.textContent = '';
        cell.appendChild(num);
      }
      /* Direction arrow co-located with the live number: it
       * rides in the current cell, immediately beside the
       * number, and follows it as the trail develops. Future
       * columns to the right are always empty, so it never
       * covers trail numbers or brackets. */
      var arrow = null;
      for (var ci = 0; ci < cell.children.length; ci++) {
        if ((cell.children[ci].className || '').split(' ').indexOf('count-arrow') !== -1) {
          arrow = cell.children[ci];
          break;
        }
      }
      if (directions[side]) {
        var arrowCls = 'count-arrow ' + (directions[side] > 0
          ? 'count-arrow-up' : 'count-arrow-down');
        var arrowSvg = '<svg class="lt-icon count-arrow-icon" ' +
          'aria-hidden="true" focusable="false"><use href="#lt-controls-direction-' +
          (directions[side] > 0 ? 'up' : 'down') + '"></use></svg>';
        if (!arrow) {
          arrow = doc.createElement('span');
          arrow.setAttribute('aria-hidden', 'true');
          arrow.innerHTML = arrowSvg;
          cell.appendChild(arrow);
        }
        if (arrow.className !== arrowCls) {
          arrow.className = arrowCls;
          arrow.innerHTML = arrowSvg;
        }
        keepOrder(cell, [num, arrow]);
      } else if (arrow) {
        removeFrom(cell, arrow);
      }
    }

    function render() {
      var layout = trailLayout(endpoints, brackets);
      var cur = current();
      if (cur) {
        /* Widest quantity anywhere in the visible trail, not just
         * the current cell: a 100 -> 99 trail still carries a
         * three-digit history cell that must fit its column. */
        var digits = 1;
        layout.rows.forEach(function (row) {
          for (var st = row.startStep; st <= row.endStep; st++) {
            digits = Math.max(digits,
              String(endpoints[st].left).length,
              String(endpoints[st].right).length);
          }
        });
        setDataText(board, 'countDigits', String(digits));
      }
      ['left', 'right'].forEach(function (side) {
        renderSide(side, layout);
      });
    }

    var view = {
      lanes: lanes,
      /* Accepted mathematical move: retire both old lanes before any
       * anticipation or geometry measurement. One plan may have many
       * denomination segments; those stay in this same trail. */
      beginMove: function (plan) {
        view.reset(plan.start.left, plan.start.right);
      },
      /* A fresh problem (or a continuity break): one endpoint, no
       * brackets, no direction yet. */
      reset: function (left, right) {
        endpoints = [{ left: left, right: right }];
        brackets = [];
        directions = { left: 0, right: 0 };
        activeBracketKey = null;
        rollSide = null;
        render();
      },
      /* Reconcile after a non-counting move (Power secrecy, peek):
       * re-establish the current quantity without disclosing an
       * interval. A matching current endpoint is left untouched. */
      sync: function (left, right) {
        var cur = current();
        if (!cur || cur.left !== left || cur.right !== right) {
          view.reset(left, right);
        }
      },
      setDirections: function (plan, leftNum, rightNum) {
        directions = {
          left: plan.beats[0].direction.left,
          right: plan.beats[0].direction.right
        };
        [['left', leftNum], ['right', rightNum]].forEach(function (pair) {
          if (!pair[1]) return;
          if (!directions[pair[0]]) {
            delete pair[1].dataset.countDirection;
            pair[1].classList.remove('count-anticipate');
            return;
          }
          pair[1].dataset.countDirection =
            directions[pair[0]] > 0 ? 'up' : 'down';
          pair[1].classList.add('count-anticipate');
        });
        render();
      },
      clearDirections: function (leftNum, rightNum) {
        [leftNum, rightNum].forEach(function (num) {
          if (!num) return;
          delete num.dataset.countDirection;
          num.classList.remove('count-anticipate');
        });
      },
      /* First selection starts a new move, even if a caller missed
       * beginMove. Later denomination segments keep the same trail. */
      revealInitial: function (segment, plan) {
        if (plan && segment === plan.segments[0]) {
          moveSeq++;
          var cur = current();
          if (endpoints.length !== 1 || brackets.length || !cur ||
              cur.left !== plan.start.left || cur.right !== plan.start.right) {
            endpoints = [{ left: plan.start.left, right: plan.start.right }];
            brackets = [];
            activeBracketKey = null;
          }
        }
        rollSide = null;
        render();
      },
      /* One beat: the controller has already written both whole
       * quantities; append the shared endpoint and grow the segment
       * bracket to span the interval counted so far. */
      revealBeat: function (beat) {
        var cur = current();
        if (!cur || cur.left !== beat.before.left ||
            cur.right !== beat.before.right) {
          endpoints = [{ left: beat.before.left, right: beat.before.right }];
          brackets = [];
          activeBracketKey = null;
        }
        var fromStep = endpoints.length - 1;
        endpoints.push({ left: beat.after.left, right: beat.after.right });
        var key = moveSeq + ':' + beat.segmentIndex;
        var bracket = activeBracketKey === key
          ? brackets[brackets.length - 1] : null;
        if (!bracket || bracket.key !== key) {
          bracket = {
            key: key, fromStep: fromStep, toStep: fromStep,
            label: 0, denomination: beat.denomination
          };
          brackets.push(bracket);
          activeBracketKey = key;
        }
        bracket.toStep = endpoints.length - 1;
        bracket.label =
          (bracket.toStep - bracket.fromStep) * beat.denomination;
        rollSide = { left: beat.direction.left, right: beat.direction.right };
        render();
      },
      finish: function () {
        board.dataset.countComplete = 'true';
        render();
      },
      /* Test/degraded teardown: empty the lanes, keep the numbers. */
      remove: function () {
        ['left', 'right'].forEach(function (side) {
          lanes[side].innerHTML = '';
          lanes[side].appendChild(numbers[side]);
          laneState[side] = freshLaneState();
        });
      },
      snapshot: function () {
        return {
          endpoints: endpoints.map(function (e) {
            return { left: e.left, right: e.right };
          }),
          brackets: brackets.map(function (b) {
            return {
              fromStep: b.fromStep, toStep: b.toStep,
              label: b.label, denomination: b.denomination
            };
          }),
          directions: { left: directions.left, right: directions.right }
        };
      }
    };
    return view;
  }

  /* Run one plan as one event sequence. Hooks (all optional except
   * speak when voiced):
   *   onInitial(segment, spoken) — selection for this segment
   *   onPairing(plan)            — preparation before the first
   *                                beat (subtraction corridor
   *                                expand/frame); may return a
   *                                readiness promise, awaited
   *                                with a safety cap. No hook or
   *                                no promise means no wait.
   *   onBeforeBeat(beat)         — awaited immediately before
   *                                onBeat applies the beat: a
   *                                cue that must precede the
   *                                move itself (the inverse
   *                                direction phrase) resolves
   *                                first, then the beat lands
   *                                and its word speaks as
   *                                usual. Returning false
   *                                cancels the run exactly as
   *                                a stale lifecycle does.
   *   onSettle(plan)             — completed interval rests
   *   speak(side, value, denomination) -> Promise resolving when
   *                                the clip ends or is cancelled;
   *                                value is the WHOLE quantity
   *   isCancelled()              — stale lifecycle check
   * mode: 'voice' | 'muted' | 'reduced' | 'auto'. Resolves true on
   * completion, false when cancelled (pagehide/navigation) — the
   * controller then finishes the move deliberately. */
  async function run(options) {
    var plan = options.plan;
    var mode = options.mode || 'voice';
    var timing = TIMING[mode] || TIMING.voice;
    var voiced = (mode === 'voice' || mode === 'reduced') &&
      typeof options.speak === 'function';
    /* The speech plan is consulted in every mode, not only when
     * voiced: muted runs walk the same visual grid, and an
     * omitted initial pair (continuation) must spend no pulse
     * muted either. Callers that pass no plan keep the legacy
     * floors (muted/auto) or immediate pairs (voiced). */
    var hasSpeechPlan = Array.isArray(options.speechEvents) &&
      options.speechEvents.length > 0;
    var speech = hasSpeechPlan ? options.speechEvents : [];
    var speechAt = 0;
    var speechFailed = false;
    var speechVoiced = false;
    var speechSkipped = false;
    function failSpeech() {
      if (speechFailed) return;
      speechFailed = true;
      if (options.onSpeechFailure) options.onSpeechFailure();
    }
    /* One word, bounded at the start only. Resolves true when the
     * word started and finished (or settled cleanly without a
     * start signal, as simple adapters do); false when it failed,
     * rejected, or never started within the grace — in which case
     * the pending audio is cancelled for real, never merely
     * promise-raced, so no stale word can sound later. Resolves
     * 'skipped' when the transport reports retryNextPair (warm
     * recordings, context not yet running): the pair is skipped
     * without failing or cancelling the sequence, and the next
     * pair may voice on the unchanged grid. */
    async function speakOne(event, cents) {
      var started = false, settled = false, result = null;
      var signalStart;
      var startedPromise = new Promise(function (res) { signalStart = res; });
      var speakPromise = Promise.resolve().then(function () {
        return options.speak(event.side, event.count,
          event.denomination, {
            detuneCents: Math.round(cents) || 0,
            pan: event.side === 'left' ? -0.4 : 0.4,
            pairIndex: pairIndex,
            onStart: function () { started = true; signalStart(); }
          });
      }).then(function (r) {
        settled = true; result = r; signalStart(); return r;
      }, function () {
        settled = true; result = { failed: true }; signalStart();
        return result;
      });
      await Promise.race([startedPromise, sleep(SPEECH_START_GRACE_MS)]);
      if (!started && !settled) {
        failSpeech();
        if (options.cancelSpeech) {
          try { options.cancelSpeech(); } catch (e) {}
        }
        return false;
      }
      var done = settled ? result : await speakPromise;
      if (done && done.retryNextPair && !done.started) return 'skipped';
      if (done && done.failed) { failSpeech(); return false; }
      return true;
    }
    function cancelled() {
      return typeof options.isCancelled === 'function' && options.isCancelled();
    }
    /* Fixed beat grid state: next pair's scheduled start, and the
     * spoken-pair index driving the pitch contour. Total pairs is
     * known up front so the contour centres on natural pitch. */
    var gridStart = null;
    var pairIndex = 0;
    var totalPairs = 0;
    speech.forEach(function (e, i) {
      if (i === 0 || e.kind !== speech[i - 1].kind ||
          e.segmentIndex !== speech[i - 1].segmentIndex ||
          e.beatIndex !== speech[i - 1].beatIndex) totalPairs++;
    });
    /* The standing pair's events, kept whole for the one
     * re-presentation below: the initial pair names both
     * sides' standing counts, and nothing later in the
     * sequence ever names them again. */
    var initialEvents = speech.filter(function (e) {
      return e.kind === 'initial';
    });
    /* How many words of the most recent pair actually
     * voiced (a skipped word ends its pair early, so this
     * is how a half- or never-voiced pair is seen). */
    var pairVoicedCount = 0;
    function directionFor(kind, segmentIndex, beatIndex, side) {
      var beat = kind === 'initial'
        ? plan.segments[segmentIndex].beats[0]
        : plan.beats[beatIndex];
      return beat && beat.direction ? beat.direction[side] : 0;
    }
    /* One pair on the grid: left voice on the beat, right voice
     * at +offbeatMs. Onsets are scheduled from the pair start,
     * never from clip end; an overrunning clip delays the next
     * onset only until it finishes, then the grid re-locks to
     * the next pulse (or to now if a whole pulse was lost).
     * Muted runs walk the same grid silently. */
    async function speakPair(kind, segmentIndex, beatIndex, floorMs, explicitPair) {
      var pair = [];
      if (explicitPair) {
        pair = explicitPair.slice();
      } else {
        while (speechAt < speech.length &&
            speech[speechAt].kind === kind &&
            speech[speechAt].segmentIndex === segmentIndex &&
            speech[speechAt].beatIndex === beatIndex) {
          pair.push(speech[speechAt++]);
        }
      }
      pairVoicedCount = 0;
      /* Silent initial (continuation/segment change): no pulse
       * is spent, voiced or muted; the previous pair already
       * named these quantities. */
      if (!pair.length && (hasSpeechPlan || voiced)) {
        return !cancelled();
      }
      var now = Date.now();
      if (gridStart === null || gridStart < now - timing.pairPeriodMs) {
        gridStart = now;
      }
      if (gridStart > now) await sleep(gridStart - now);
      if (cancelled()) return false;
      var start = gridStart;
      if (voiced && !speechFailed) {
        for (var i = 0; i < pair.length; i++) {
          if (cancelled()) return false;
          if (i > 0) {
            var offbeatAt = start + timing.offbeatMs;
            if (offbeatAt > Date.now()) await sleep(offbeatAt - Date.now());
            if (cancelled()) return false;
          }
          var dir = directionFor(kind, segmentIndex, beatIndex, pair[i].side);
          var cents = dir * (pairIndex - (totalPairs - 1) / 2) *
            timing.contourCentsPerStep;
          cents = Math.max(-timing.contourCapCents,
            Math.min(timing.contourCapCents, cents));
          /* A failed word silences the rest of this sequence; the
           * visual grid below still walks every beat exactly once
           * at the normal silent pace. A skipped word ends only
           * this pair: no failure, no cancellation, and no grid
           * change — the next pair retries on schedule. */
          var outcome = await speakOne(pair[i], cents);
          if (outcome === 'skipped') { speechSkipped = true; break; }
          if (!outcome) break;
          speechVoiced = true;
          pairVoicedCount++;
          if (cancelled()) return false;
        }
        pairIndex++;
      }
      var endAt = start + Math.max(timing.pairPeriodMs, floorMs);
      if (endAt > Date.now()) await sleep(endAt - Date.now());
      gridStart = start + timing.pairPeriodMs;
      if (gridStart < Date.now()) gridStart = Date.now();
      return !cancelled();
    }
    /* Await pairing preparation's visual readiness, bounded and
     * cancellation-aware. Resolves true when the first beat may
     * start, false when cancelled meanwhile. A rejected
     * readiness promise counts as ready: a visual preparation
     * failure must not stall or abort the mathematics (the
     * synchronous preparation itself still runs, and throws,
     * exactly as before). */
    async function awaitPairingReady(readiness) {
      if (!readiness || typeof readiness.then !== 'function') {
        return !cancelled();
      }
      if (mode === 'auto') return !cancelled();
      var capMs = PAIRING_READY_CAP_MS;
      var done = false;
      var cancelWatch = (async function () {
        while (!done && !cancelled()) await sleep(25);
      })();
      try {
        await Promise.race([
          Promise.resolve(readiness).catch(function () {}),
          sleep(capMs),
          cancelWatch
        ]);
      } finally {
        done = true;
      }
      return !cancelled();
    }

    for (var s = 0; s < plan.segments.length; s++) {
      var segment = plan.segments[s];
      var willSpeakInitial = voiced && speechAt < speech.length &&
        speech[speechAt].kind === 'initial' &&
        speech[speechAt].segmentIndex === s;
      if (options.onInitial) options.onInitial(segment, willSpeakInitial);
      if (cancelled()) return false;
      var initialFloor = s === 0 ? timing.initialMs : timing.beatFloorMs;
      if (!await speakPair('initial', s, null, initialFloor)) return false;
      var initialVoiced = pairVoicedCount;
      if (s === 0) {
        /* Preparation only: no fixed hold. The first beat waits
         * solely for reported visual readiness (subtraction
         * corridor), then starts a fresh pulse — one pair period
         * after a spoken initial pair, immediately when the
         * initial pair was already spoken and nothing needs
         * preparing. */
        var readiness = options.onPairing ? options.onPairing(plan) : null;
        if (cancelled()) return false;
        if (!await awaitPairingReady(readiness)) return false;
        /* The standing pair, re-presented (Matt, 2027-01-01:
         * on 12 + 7 the move "says seven but it doesn't say
         * 12"). The initial pair is the ONLY seat that names
         * the two standing counts, and a skipped word ends
         * its pair — so a cold or interrupted first pass can
         * leave one side's standing count, or both, forever
         * unnamed while every later pair voices. Wherever a
         * side's standing count is spoken, the other side's
         * is spoken too: a first pass that did not voice the
         * whole pair is presented once more, whole and in
         * equation order, before the first beat. A hard
         * failure is exempt — the sequence is silent by
         * policy then, and its accounting below stands. */
        if (voiced && !speechFailed && initialEvents.length &&
            initialVoiced < initialEvents.length) {
          if (!await speakPair('initial', 0, null,
              timing.beatFloorMs, initialEvents)) return false;
        }
        gridStart = null; /* beats start a fresh pulse after pairing */
      }
      for (var b = 0; b < segment.beats.length; b++) {
        var beat = segment.beats[b];
        if (cancelled()) return false;
        if (options.onBeforeBeat) {
          var before = await options.onBeforeBeat(beat);
          if (before === false || cancelled()) return false;
        }
        if (options.onBeat) options.onBeat(beat);
        if (!await speakPair('beat', s, beat.index, timing.beatFloorMs)) {
          return false;
        }
      }
    }
    /* Every pair skipped and no word ever voiced: only now is
     * the sequence a speech failure, so continuation clears and
     * the next sequence re-establishes its initial pair. If any
     * later pair voiced, the skipped pairs were a recovery, not
     * a failure. */
    if (voiced && speechSkipped && !speechVoiced && !speechFailed) {
      failSpeech();
    }
    if (options.onSettle) options.onSettle(plan);
    await sleep(timing.settleMs);
    return !cancelled();
  }

  /* Complete a counting move even when the timed sequence is interrupted.
   * A recovery beat is intentionally silent and uses the operation adapter's
   * normal physical transition, without its transient emphasis effects.
   * Do not catch arbitrary exceptions here: a failed DOM operation is not
   * equivalent to normal cancellation and needs the controller's cleanup.
   */
  async function runMove(options) {
    var currentBeat = 0;
    var completed = new Set();
    var plan = options.plan;
    function apply(beat, recovering) {
      if (completed.has(beat.index)) return;
      completed.add(beat.index);
      currentBeat = beat.index;
      options.onBeat(beat, recovering);
    }
    var result = await run(Object.assign({}, options, {
      speak: options.speak && function (side, count, denomination, voiceOpts) {
        var beat = plan.beats[Math.min(currentBeat, plan.beats.length - 1)];
        return options.speak(side, count, denomination, voiceOpts, beat);
      },
      onInitial: function (segment, spoken) {
        currentBeat = segment.beats[0].index;
        if (options.onInitial) options.onInitial(segment, spoken);
      },
      onBeat: function (beat) { apply(beat, false); }
    }));
    if (!result) {
      plan.beats.forEach(function (beat) { apply(beat, true); });
      if (options.onRecovery) options.onRecovery();
    }
    return result;
  }

  /* Shared board DOM primitives. The layout policy supplies identity order;
   * this renderer never derives identity from the visible count. */
  function digitSpans(n) {
    var v = Math.abs(n);
    var hundreds = Math.floor(v / 100), tens = Math.floor(v / 10) % 10;
    var html = n < 0 ? '<span class="d-sign">−</span>' : '';
    if (hundreds > 0) html += '<span class="d-hun">' + hundreds + '</span>';
    if (hundreds > 0 || tens > 0) html += '<span class="d-tens">' + tens + '</span>';
    return html + '<span class="d-ones">' + (v % 10) + '</span>';
  }
  /* The current operation's sign, derived in ONE place. Every
   * surface that shows the operation's sign — the Solve and
   * Explore header equations, the inverse board's rows — paints
   * through paintOperationSign, so the glyph always comes from
   * the same live operation (a stage hosted on the other
   * operation's page included). The colour itself is the one
   * shared rule in quest-shared.css: a single slate ink for
   * every operation since 2026-12-27 — the data-operation
   * stamped here keys the glyph's identity for tests and
   * tooling, never a per-operation colour; 'cancellation',
   * the Solve pages' name for the operation, stamps as
   * 'subtraction', the shared vocabulary the rule is
   * written in. */
  function operationGlyph(operation) {
    return operation === 'addition' ? '+' : '−';
  }
  function paintOperationSign(el, operation) {
    if (!el) return;
    el.textContent = operationGlyph(operation);
    el.dataset.operation = operation === 'addition' ? 'addition' : 'subtraction';
  }
  function paintObject(obj, sym, emoji) {
    obj.classList.toggle('emoji', !!emoji);
    if (emoji) obj.textContent = emoji;
    else obj.innerHTML = '<svg viewBox="' + (sym.indexOf('mermaid') === 0 ? '0 0 460 266' : '0 0 44 26') + '" aria-hidden="true"><use href="#' + sym + '"></use></svg>';
  }
  function buildGrid(grid, ids, sym, emoji) {
    // Initialization only. Moves and operation switches reconcile existing nodes.
    grid.innerHTML = '';
    ids.forEach(function(id) {
      var obj = grid.ownerDocument.createElement('span');
      obj.className = 'obj'; obj.dataset.id = id;
      paintObject(obj, sym, emoji);
      grid.appendChild(obj);
    });
  }

  var SCENE_SVG = {
    cars: '<svg class="scene" viewBox="0 0 162 220" preserveAspectRatio="none" aria-hidden="true"><path d="M81 0 C 30 45 140 80 81 120 C 30 155 120 185 81 220" fill="none" stroke="#e8c98a" stroke-width="14" stroke-linecap="round" opacity="0.55"/><path d="M81 0 C 30 45 140 80 81 120 C 30 155 120 185 81 220" fill="none" stroke="#d9b36c" stroke-width="2" stroke-dasharray="7 9" opacity="0.7"/><g fill="#ff8fb3"><circle cx="12" cy="96" r="3"/><circle cx="150" cy="70" r="3"/><circle cx="140" cy="150" r="3"/></g><g fill="#fff"><circle cx="12" cy="96" r="1.2"/><circle cx="150" cy="70" r="1.2"/><circle cx="140" cy="150" r="1.2"/></g><g fill="#7fc96b"><circle cx="24" cy="130" r="3"/><circle cx="138" cy="104" r="3"/></g></svg>',
    mermaids: '<svg class="scene" viewBox="0 0 162 220" preserveAspectRatio="none" aria-hidden="true"><g stroke="#d9bd7a" stroke-width="2" fill="none" opacity="0.8"><path d="M0 190 Q 40 182 81 190 T 162 190"/><path d="M0 200 Q 40 192 81 200 T 162 200"/><path d="M0 210 Q 40 202 81 210 T 162 210"/></g><g fill="#ffb3c8"><path d="M18 92 l3 6 6 1 -4 5 1 6 -6 -3 -6 3 1 -6 -4 -5 6 -1z"/><path d="M142 128 l3 6 6 1 -4 5 1 6 -6 -3 -6 3 1 -6 -4 -5 6 -1z"/></g><g fill="#fff" opacity="0.85"><circle cx="130" cy="60" r="3.5"/><circle cx="140" cy="78" r="2.5"/><circle cx="26" cy="150" r="3"/><circle cx="36" cy="166" r="2.2"/></g><g fill="#ff9a3d"><path d="M148 88 l2.5 5 5 1 -3.5 4 1 5 -5 -2.5 -5 2.5 1 -5 -3.5 -4 5 -1z"/></g><g fill="#e85a9b"><circle cx="14" cy="60" r="4"/><circle cx="14" cy="60" r="1.6" fill="#fff"/></g></svg>'
  };
  function paintGarageDecorations(grid, theme, rows, hundreds) {
    /* Retained decorations (Stage 2, 2026-12-31): the scene and
     * its bands are rebuilt only when the decoration set
     * actually changes. A layout pass whose bands stand as the
     * plan already painted them writes nothing — removing and
     * re-parsing the scene SVG on every pass was remove/insert
     * churn over the whole backdrop. The check reads the
     * standing decorations' own classes and geometry (never a
     * remembered signature), so decorations removed or altered
     * by anything else repaint on the next pass, as before. */
    var spec = [{ cls: 'scene', top: null, height: null }];
    rows.forEach(function(entry) {
      var bandCls = entry.kind, row = entry.box;
      var boundaryCls = bandCls === 'empty' ? '' : ' group-boundary';
      spec.push({ cls: 'rowband ' + bandCls + boundaryCls,
        top: row.top + 'px', height: row.height + 'px' });
    });
    hundreds.forEach(function(hundred) {
      spec.push({ cls: 'hundred-band group-boundary',
        top: (hundred.top - 1) + 'px', height: (hundred.height + 2) + 'px' });
    });
    var standing = grid.querySelectorAll('.scene, .rowband, .hundred-band');
    var current = standing.length === spec.length;
    for (var i = 0; current && i < spec.length; i++) {
      var node = standing[i];
      if (node.getAttribute('class') !== spec[i].cls) current = false;
      else if (spec[i].top !== null &&
          (node.style.top !== spec[i].top ||
           node.style.height !== spec[i].height)) current = false;
    }
    if (current) return;
    standing.forEach(function(n) { n.remove(); });
    var html = SCENE_SVG[theme];
    rows.forEach(function(entry) {
      var bandCls=entry.kind, row=entry.box;
      var boundaryCls = bandCls === 'empty' ? '' : ' group-boundary';
      html += '<div class="rowband ' + bandCls + boundaryCls + '" style="top:' + row.top + 'px;height:' + row.height + 'px"></div>';
    });
    hundreds.forEach(function(hundred) {
      html += '<div class="hundred-band group-boundary" style="top:' + (hundred.top - 1) + 'px;height:' + (hundred.height + 2) + 'px"></div>';
    });
    grid.insertAdjacentHTML('afterbegin', html);
  }
  return {
    paintGarageDecorations: paintGarageDecorations,
    digitSpans: digitSpans, paintObject: paintObject, buildGrid: buildGrid,
    operationGlyph: operationGlyph, paintOperationSign: paintOperationSign,
    createView: createView, run: run, runMove: runMove, TIMING: TIMING,
    SPEECH_START_GRACE_MS: SPEECH_START_GRACE_MS,
    PAIRING_READY_CAP_MS: PAIRING_READY_CAP_MS,
    trailLayout: trailLayout
  };
});
