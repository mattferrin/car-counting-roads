'use strict';
/* dual-range.js — the ONE two-ended range slider mechanism.
 *
 * Every range control in Parental Settings runs on this
 * component: the numbers range (parent-settings.js) and the
 * Word Quest sounds range (word-quest-settings.js). One
 * mechanism, one behaviour, no second implementation to drift:
 *
 *   - Values are integers. A pointer position becomes a value
 *     by rounding to the nearest step of 1, so a drag latches
 *     point to point — the value changes exactly at the latch,
 *     never continuously — and the thumbs and fill render from
 *     the integers alone.
 *   - Values are bounded by the owner's global min/max: a
 *     thumb cannot go below the min or above the max.
 *   - The span never inverts, with the numbers slider's clamp
 *     semantics: the lower thumb stops at the upper value, the
 *     upper thumb stops at the lower value (or the owner's
 *     upperFloor, whichever is higher — the numbers range
 *     passes its guided-mode floor of 1).
 *   - Pointer drag per thumb, a track tap jumps the nearer
 *     thumb (ties go to the lower), and the keyboard map is
 *     the numbers slider's: arrows step 1, PageUp/PageDown
 *     step the page step, Home/End go to the ends.
 *
 * The owner keeps the state: options.get() returns
 * {lower, upper}; options.onChange(which, value) is called
 * with the already-clamped integer whenever a gesture asks to
 * move a thumb, and the owner writes it and calls sync(). */
(function (root) {
  function clampTo(value, lo, hi) {
    return Math.min(hi, Math.max(lo, value));
  }

  function clampValue(range, value) {
    var o = range.options;
    return clampTo(Math.round(value), o.min, o.max);
  }

  function percentOf(range, value) {
    var o = range.options;
    return ((value - o.min) / (o.max - o.min)) * 100;
  }

  function valueAt(range, clientX) {
    var rect = range.elements.line.getBoundingClientRect();
    if (!rect.width) return range.options.get().lower;
    return clampValue(range,
      range.options.min + ((clientX - rect.left) / rect.width) *
        (range.options.max - range.options.min));
  }

  /* Apply one thumb's requested value with the clamp
   * semantics: rounded, bounded by the global span, and
   * stopped by the other thumb (and the upper floor). */
  function apply(range, which, raw) {
    var o = range.options;
    var state = o.get();
    var value = clampValue(range, raw);
    if (which === 'lower') {
      value = Math.min(value, state.upper);
    } else {
      value = Math.max(value, Math.max(state.lower, o.upperFloor()));
    }
    if (value !== state[which]) o.onChange(which, value);
  }

  function setHandle(range, handle, which, value) {
    var o = range.options;
    handle.style.left = percentOf(range, value) + '%';
    /* The upper thumb's aria floor is the owner's upperFloor,
     * as the numbers slider always declared it (guided: 1). */
    handle.setAttribute('aria-valuemin', String(which === 'upper'
      ? Math.max(o.min, o.upperFloor()) : o.min));
    handle.setAttribute('aria-valuemax', String(o.max));
    handle.setAttribute('aria-valuenow', String(value));
    handle.setAttribute('aria-valuetext', String(value));
  }

  function sync(range, state) {
    var e = range.elements;
    e.fill.style.left = percentOf(range, state.lower) + '%';
    e.fill.style.width =
      (percentOf(range, state.upper) - percentOf(range, state.lower)) + '%';
    setHandle(range, e.handles.lower, 'lower', state.lower);
    setHandle(range, e.handles.upper, 'upper', state.upper);
    if (e.outputs) {
      e.outputs.lower.textContent = String(state.lower);
      e.outputs.upper.textContent = String(state.upper);
    }
  }

  function bindDrag(range, handle, which) {
    var drag = null;
    handle.addEventListener('pointerdown', function (event) {
      drag = event.pointerId;
      try { handle.setPointerCapture(drag); } catch (ignore) { /* noop */ }
      handle.focus();
    });
    handle.addEventListener('pointermove', function (event) {
      if (drag === event.pointerId) {
        apply(range, which, valueAt(range, event.clientX));
      }
    });
    function end(event) { if (drag === event.pointerId) drag = null; }
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  }

  var STEP_KEYS = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 };

  function keyTarget(range, which, key) {
    var o = range.options;
    var state = o.get();
    if (Object.prototype.hasOwnProperty.call(STEP_KEYS, key)) {
      return state[which] + STEP_KEYS[key];
    }
    if (key === 'PageUp') return state[which] + o.pageStep;
    if (key === 'PageDown') return state[which] - o.pageStep;
    if (key === 'Home') {
      return which === 'lower' ? o.min : Math.max(o.min, o.upperFloor());
    }
    if (key === 'End') return o.max;
    return null;
  }

  function bindKeys(range, handle, which) {
    handle.addEventListener('keydown', function (event) {
      var target = keyTarget(range, which, event.key);
      if (target === null) return;
      event.preventDefault();
      apply(range, which, target);
    });
  }

  function bindTrack(range) {
    range.elements.line.addEventListener('pointerdown', function (event) {
      if (event.target.classList &&
          event.target.classList.contains('range-handle')) return;
      var state = range.options.get();
      var value = valueAt(range, event.clientX);
      var which = Math.abs(value - state.lower) <=
        Math.abs(value - state.upper) ? 'lower' : 'upper';
      apply(range, which, value);
      range.elements.handles[which].focus();
    });
  }

  function create(elements, options) {
    var range = { elements: elements, options: options };
    range.valueAt = function (clientX) { return valueAt(range, clientX); };
    range.apply = function (which, raw) { apply(range, which, raw); };
    range.sync = function (state) { sync(range, state); };
    bindDrag(range, elements.handles.lower, 'lower');
    bindDrag(range, elements.handles.upper, 'upper');
    bindKeys(range, elements.handles.lower, 'lower');
    bindKeys(range, elements.handles.upper, 'upper');
    bindTrack(range);
    return range;
  }

  root.DualRange = { create: create };
})(typeof window === 'undefined' ? globalThis : window);
