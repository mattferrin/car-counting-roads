/* Synchronized counting presentation — the shared lifecycle both
 * Quest controllers drive from one CountingPlan.
 *
 * One coordinated sequence owns anticipation, per-beat movement
 * hooks, digit changes, spatial count labels and alternating
 * voices. Controllers supply only what differs: how a denomination
 * unit moves (transfer flight vs cancellation flight), how a count
 * word is played in a side's voice, and how panel digits are
 * written. Nothing here calculates mathematics.
 *
 * Labels: two side-colored chips per pair on opposite corners of
 * the participating objects (left chip at the left group's top-left
 * corner, right chip at the right group's top-right), revealed
 * progressively, current pair emphasized, previous pairs retained
 * readable until the next mathematical action. Placement is
 * collision-aware against already-placed chips and the board; a
 * chip that cannot sit on its corner steps down its own side's
 * lane rather than obscuring objects or the other side.
 *
 * Zero is a celebration, not just another count: a zero chip gets
 * the gold zero treatment with a radiating ring, and the side's
 * panel number is emphasized, so "zero remaining" reads as
 * completion with or without sound.
 *
 * Timing: the voices set the rhythm when sound is on (each word
 * awaited, never overlapped); muted and reduced-motion keep the
 * same sequence on a visual clock; silent auto-play (after a
 * correct independent answer) compresses to fast visual beats.
 * Audio failure degrades to the visual clock — a word that never
 * starts resolves through the controller's bounded playback and
 * the beat floor keeps counting uninterrupted.
 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.CountingPresentation = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var TIMING = {
    voice: { initialMs: 0, beatFloorMs: 540 },
    muted: { initialMs: 380, beatFloorMs: 460 },
    reduced: { initialMs: 380, beatFloorMs: 460 },
    auto: { initialMs: 60, beatFloorMs: 120 }
  };

  function sleep(ms) {
    return ms > 0 ? new Promise(function (res) { setTimeout(res, ms); })
      : Promise.resolve();
  }

  function intersects(a, b) {
    return a.left < b.right - 1 && a.right > b.left + 1 &&
      a.top < b.bottom - 1 && a.bottom > b.top + 1;
  }

  /* A label view over one board (.quantities). anchors(side, beat)
   * returns the viewport rect of that side's participating objects
   * for the beat (null beat = the segment's initial pair), or null
   * when unavailable (jsdom, hidden) — labels then line up in a
   * lane along the top of each side instead of disappearing. */
  function createView(options) {
    var board = options.board;
    var doc = board.ownerDocument;
    var layer = doc.createElement('div');
    layer.className = 'counting-labels';
    layer.setAttribute('aria-hidden', 'true');
    board.appendChild(layer);
    var placed = [];
    var chips = [];
    var laneY = { left: 0, right: 0 };

    function boardRect() { return board.getBoundingClientRect(); }

    function place(chip, side, anchor) {
      var boardBox = boardRect();
      var width = chip.offsetWidth || 30;
      var height = chip.offsetHeight || 24;
      var x, y;
      if (anchor && boardBox.width) {
        // Opposite corners: left chip hangs off the group's top-left,
        // right chip off its top-right.
        x = side === 'left'
          ? anchor.left - boardBox.left - width + 10
          : anchor.right - boardBox.left - 10;
        y = anchor.top - boardBox.top - height + 8;
      } else {
        x = side === 'left' ? 4 : Math.max(4, boardBox.width - width - 4);
        y = laneY[side];
        laneY[side] += height + 4;
      }
      // Collision-aware candidate search around the corner: step
      // down, then up, then inward, always clamped inside the board
      // so retained chips never spill over the rail or off-screen.
      var inward = side === 'left' ? 1 : -1;
      var obstacles = typeof options.obstacles === 'function'
        ? options.obstacles() || [] : [];
      var chosen = null;
      for (var ring = 0; ring < 16 && !chosen; ring++) {
        var offsets = ring === 0 ? [[0, 0]] : [
          [0, ring * (height + 3)],
          [0, -ring * (height + 3)],
          [inward * ring * (width + 3), 0],
          [inward * ring * (width + 3), ring * (height + 3)],
          [inward * ring * (width + 3), -ring * (height + 3)]
        ];
        for (var i = 0; i < offsets.length; i++) {
          var cx = x + offsets[i][0];
          var cy = y + offsets[i][1];
          if (boardBox.width) {
            cx = Math.min(Math.max(2, cx), Math.max(2, boardBox.width - width - 2));
          }
          if (boardBox.height) {
            cy = Math.min(Math.max(2, cy), Math.max(2, boardBox.height - height - 2));
          }
          var rect = { left: cx, top: cy, right: cx + width, bottom: cy + height };
          var boardBox2 = boardBox;
          var blocked = placed.some(function (p) { return intersects(rect, p); }) ||
            obstacles.some(function (o) {
              return intersects(rect, {
                left: o.left - boardBox2.left, top: o.top - boardBox2.top,
                right: o.right - boardBox2.left, bottom: o.bottom - boardBox2.top
              });
            });
          if (!blocked) {
            chosen = rect;
            break;
          }
        }
      }
      if (!chosen) {
        chosen = {
          left: Math.min(Math.max(2, x), Math.max(2, boardBox.width - width - 2)),
          top: Math.min(Math.max(2, y), Math.max(2, boardBox.height - height - 2)),
          right: 0, bottom: 0
        };
        chosen.right = chosen.left + width;
        chosen.bottom = chosen.top + height;
      }
      chip.style.left = chosen.left + 'px';
      chip.style.top = chosen.top + 'px';
      // The zero ring extends past the chip; reserve its space too.
      if (chip.classList.contains('count-zero')) {
        placed.push({
          left: chosen.left - 6, top: chosen.top - 6,
          right: chosen.right + 6, bottom: chosen.bottom + 6
        });
      } else placed.push(chosen);
    }

    function addChip(side, count, anchor, denomination, initial, celebrateZero) {
      var chip = doc.createElement('span');
      // Gold zero is completion (denomination exhausted / exercise
      // done), never an initial or re-established zero.
      chip.className = 'counting-chip count-' + side + ' count-current' +
        (celebrateZero ? ' count-zero' : '') + (initial ? ' count-initial' : '');
      chip.dataset.side = side;
      chip.dataset.count = String(count);
      var num = doc.createElement('span');
      num.className = 'counting-chip-num';
      num.textContent = String(count);
      chip.appendChild(num);
      if (initial && side === 'left' && denomination) {
        var tag = doc.createElement('span');
        tag.className = 'counting-chip-tag';
        tag.textContent = denomination === 1 ? 'ones'
          : denomination === 10 ? 'tens' : 'hundreds';
        chip.appendChild(tag);
      }
      layer.appendChild(chip);
      place(chip, side, anchor);
      chips.push(chip);
      return chip;
    }

    function emphasize(pair) {
      chips.forEach(function (chip) { chip.classList.remove('count-current'); });
      pair.forEach(function (chip) { chip.classList.add('count-current'); });
    }

    return {
      layer: layer,
      /* Anticipation: direction arrows on both panel numbers. */
      setDirections: function (plan, leftNum, rightNum) {
        [['left', leftNum], ['right', rightNum]].forEach(function (pair) {
          if (!pair[1]) return;
          pair[1].dataset.countDirection =
            plan.beats[0].direction[pair[0]] > 0 ? 'up' : 'down';
          pair[1].classList.add('count-anticipate');
        });
      },
      clearDirections: function (leftNum, rightNum) {
        [leftNum, rightNum].forEach(function (num) {
          if (!num) return;
          delete num.dataset.countDirection;
          num.classList.remove('count-anticipate');
        });
      },
      revealInitial: function (segment, anchors) {
        var pair = [
          addChip('left', segment.initialCounts.left,
            anchors && anchors.left, segment.denomination, true),
          addChip('right', segment.initialCounts.right,
            anchors && anchors.right, segment.denomination, true)
        ];
        emphasize(pair);
        return pair;
      },
      revealBeat: function (beat, anchors) {
        var pair = [
          addChip('left', beat.countsAfter.left, anchors && anchors.left, null, false,
            beat.celebrateZero && beat.celebrateZero.left),
          addChip('right', beat.countsAfter.right, anchors && anchors.right, null, false,
            beat.celebrateZero && beat.celebrateZero.right)
        ];
        emphasize(pair);
        return pair;
      },
      finish: function () {
        chips.forEach(function (chip) { chip.classList.remove('count-current'); });
        layer.dataset.complete = 'true';
      },
      remove: function () { layer.remove(); }
    };
  }

  /* Run one plan. Hooks (all optional except speak when voiced):
   *   onInitial(segment, spoken)  — reveal initial pair, telegraph
   *   onBeat(beat)                — start this unit's movement,
   *                                 write digits, reveal its pair
   *   speak(side, count, denomination) -> Promise, resolves when
   *                                 the word ends or is cancelled
   *   isCancelled()               — stale lifecycle check
   * mode: 'voice' | 'muted' | 'reduced' | 'auto'. In voice/reduced
   * with sound, words are awaited in exact speech order; other
   * modes never call speak. Returns a promise resolving true when
   * the sequence completed, false when cancelled mid-sequence. */
  async function run(options) {
    var plan = options.plan;
    var mode = options.mode || 'voice';
    var timing = TIMING[mode] || TIMING.voice;
    var voiced = (mode === 'voice' || mode === 'reduced') &&
      typeof options.speak === 'function';
    var speech = voiced && options.speechEvents
      ? options.speechEvents : [];
    var speechAt = 0;
    function cancelled() {
      return typeof options.isCancelled === 'function' && options.isCancelled();
    }
    async function speakPair(kind, segmentIndex, beatIndex, established) {
      var started = Date.now();
      if (voiced) {
        while (speechAt < speech.length &&
            speech[speechAt].kind === kind &&
            speech[speechAt].segmentIndex === segmentIndex &&
            speech[speechAt].beatIndex === beatIndex) {
          var event = speech[speechAt++];
          if (cancelled()) return false;
          await options.speak(event.side, event.count, event.denomination);
        }
      }
      // A continuing sequence still reveals its initial pair (the
      // retained labels were cleared at the tap) but does not pay
      // the full establishment hold again.
      var floor = kind === 'initial'
        ? (established === false ? Math.min(60, timing.initialMs) : timing.initialMs)
        : timing.beatFloorMs;
      var remaining = floor - (Date.now() - started);
      if (remaining > 0) await sleep(remaining);
      return !cancelled();
    }

    for (var s = 0; s < plan.segments.length; s++) {
      var segment = plan.segments[s];
      var willSpeakInitial = voiced && speechAt < speech.length &&
        speech[speechAt].kind === 'initial' &&
        speech[speechAt].segmentIndex === s;
      if (options.onInitial) options.onInitial(segment, willSpeakInitial);
      var established = s > 0 || !options.speechEvents ||
        options.speechEvents.some(function (e) {
          return e.kind === 'initial' && e.segmentIndex === s;
        });
      if (!await speakPair('initial', s, null, established)) return false;
      for (var b = 0; b < segment.beats.length; b++) {
        var beat = segment.beats[b];
        if (cancelled()) return false;
        if (options.onBeat) options.onBeat(beat);
        if (!await speakPair('beat', s, beat.index)) return false;
      }
    }
    return !cancelled();
  }

  return { createView: createView, run: run, TIMING: TIMING };
});
