/* Quest Emphasis — the shared speech-emphasis / focal-visibility
 * core of the two Solve quests, extracted from the twin
 * controllers (addition-quest.js / cancellation-quest.js) on
 * 2026-12-24 (twin-controller unification slice 11,
 * planners/routes/presentation residue).
 *
 * What lives here, single-source: clearing speech emphasis
 * (clearEmphasis), applying it (emphasize) and framing the
 * focal elements before a flight (ensureFocalVisible). These
 * functions were byte-identical in both controllers.
 *
 * The module holds no live state of its own: the inverse pair
 * handle and the two counting numbers are the hosting
 * controller's own slots, read through deps getters at call
 * time — the same objects the mirrored bodies read, in the
 * same order, on the same synchronous paths, so no call
 * timing changes by construction. $all, attachWave
 * (quest-counting.js, slice 9), reducedMotion and sleep
 * (quest-dom.js, slice 1) are the same function objects the
 * controllers held. QuestAudio reaches emphasize /
 * clearEmphasis through its existing apply-wrapped deps,
 * unchanged.
 *
 * Behaviour is the verbatim pre-extraction behaviour: speech
 * attribution still fails closed (no attribution, no
 * indicator — voice identity is never quantity attribution),
 * the inverse pair's boxed counting number still lights at
 * the same time as its equation-row term, and focal scrolling
 * still stands down when the focal elements are already
 * framed. A change here lands in both quests at once; the
 * twin-parity registry declares these functions shared
 * (hash-pinned in quest-emphasis.js) and its suite fails if a
 * controller re-introduces a private copy of any of them.
 */
(function (root) {
  'use strict';

  function createQuestEmphasis(deps) {
    function clearEmphasis() {
      deps.$all('.voice-wave').forEach(function (n) { n.remove(); });
      deps.$all('.speaking').forEach(function (n) { n.classList.remove('speaking'); n.classList.remove('speak-left'); n.classList.remove('speak-right'); });
    }

    /* Speech attribution: a localized speaking indicator belongs
     * only to speech about a specific quantity, and the caller must
     * say which quantity that is (p.attribution). Counting words
     * attribute to their side's whole quantity and the beat's actual
     * objects; the spoken answer attributes to the equation answer.
     * General narration — congratulations, "The answer is…" — passes
     * no attribution and gets no localized indicator, however the
     * voice is cast: voice identity (kind/countSide, which place the
     * voice left/right) is not quantity attribution, and must never
     * light whichever panel that voice happens to map to (after a
     * completion that panel is often the depleted zero). Failing
     * closed here keeps future narration from inheriting a panel. */
    function emphasize(p, frag) {
      clearEmphasis();
      if (!p.attribution) return;
      var pair = deps.getPair();
      var side = p.attribution.side || p.countSide;
      if (pair && p.countSide && !p.attribution.target) pair.highlight(side);
      var num = p.attribution.target || (pair && p.countSide && pair.term(side)) ||
        (side === 'left' ? deps.getLeftNum() : deps.getRightNum());
      /* Whole-number speech emphasizes the whole quantity, not one
       * denomination digit. */
      num.classList.add('speaking');
      num.classList.add('speak-' + side);
      deps.attachWave(num, side);
      /* Inverse pair: the equation-row term above REPLACED the
       * boxed counting number as the emphasis target, so the same
       * number in the count trail's current box never lit and the
       * two displays read as different numbers. In pair mode the
       * boxed number lights AT THE SAME TIME, in the same side
       * colour with its own wave — it is the same number, and the
       * child must see that. clearEmphasis strips every .speaking
       * element, so both clear together. */
      if (pair && p.countSide && !p.attribution.target) {
        var boxed = side === 'left' ? deps.getLeftNum() : deps.getRightNum();
        if (boxed && boxed !== num) {
          boxed.classList.add('speaking');
          boxed.classList.add('speak-' + side);
          deps.attachWave(boxed, side);
        }
      }
      ((p.attribution && p.attribution.objects) || []).forEach(function (n) { n.classList.add('speaking'); });
    }

    /* Focal visibility: a brief effect whose focal point is offscreen
     * is an effect the child never sees. Before such moments (answer
     * flight, guess flight), scroll just enough to frame the focal
     * elements; no scroll when already visible. */
    async function ensureFocalVisible(els) {
      var rects = (els || []).filter(Boolean).map(function (e) { return e.getBoundingClientRect(); })
        .filter(function (r) { return r.width || r.height; });
      if (!rects.length || !window.innerHeight) return;
      var top = Math.min.apply(null, rects.map(function (r) { return r.top; }));
      var bottom = Math.max.apply(null, rects.map(function (r) { return r.bottom; }));
      var margin = 10;
      if (top >= margin && bottom <= window.innerHeight - margin) return;
      var dest = Math.max(0, window.scrollY + top - margin);
      if (Math.abs(dest - window.scrollY) < 4) return;
      try { window.scrollTo({ top: dest, behavior: deps.reducedMotion() ? 'auto' : 'smooth' }); }
      catch (e) { window.scrollTo(0, dest); }
      if (!deps.reducedMotion()) await deps.sleep(480);
    }

    return {
      clearEmphasis: clearEmphasis,
      emphasize: emphasize,
      ensureFocalVisible: ensureFocalVisible
    };
  }

  var api = { create: createQuestEmphasis };
  root.QuestEmphasis = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
