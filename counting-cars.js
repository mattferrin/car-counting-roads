/* Counting board — one quantity of cars, built once for
 * every surface that shows one (the encoding given,
 * decoding's three choices), as a factory over the hosting
 * page's element builder and theme reader, the QuestDom
 * pattern: the board's DOM construction lives here, the
 * encounter state that deals it stays in the controller. */
(function (root) {
  'use strict';

  function create(deps) {
    var el = deps.el;
    var theme = deps.theme;
    /* ---------- small seeded rng (arrangements are stable
     * per encounter, so a state the suites describe is the
     * state that renders) ---------- */
    function mulberry32(seed) {
      var state = seed >>> 0;
      return function () {
        state = (state + 0x6D2B79F5) >>> 0;
        var t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }

    /* ---------- cars ----------
     * One quantity of cars, built once for every surface that
     * shows one (the encoding given, decoding's three choices).
     * Hue is place value, the app's colour rule: tens gold,
     * ones blue (mermaids: tens pink, ones teal). Counting
     * order rides each car as data-count (its rank in the
     * counted sequence, 1..n): in counting order the cars stand
     * in tens rows; scattered, the same ranks are dealt across
     * the group by the encounter's seeded draw, so the counted
     * light-up still counts the cars in a true sequence. */
    /* The counted objects' symbols come from the current
     * world's bundle, by ROLE (theme-consistency redesign):
     * tens take the tens role, ones the ones role; this file
     * names no symbol of either world. */
    function carSymbol(tens) {
      var rt = root.ThemeRuntime;
      var sym = rt ? rt.symFor(theme(), tens ? 'tens' : 'ones') : null;
      return sym ? '#' + sym.id : '';
    }
    function oneCar(tens, rank) {
      var wrap = el('span', 'cq-car');
      wrap.dataset.count = String(rank);
      var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'cq-car-svg');
      svg.setAttribute('aria-hidden', 'true');
      var use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
      use.setAttribute('href', carSymbol(tens));
      svg.appendChild(use);
      wrap.appendChild(svg);
      return wrap;
    }
    function carGroup(value, arranged, mini, seedKey) {
      var host = el('div', 'cq-cars' + (mini ? ' cq-cars-mini' : ''));
      var tensCount = Math.floor(value / 10), onesCount = value % 10;
      /* ranks[k] = the counting rank of the k-th displayed car. */
      var ranks = [];
      var i;
      for (i = 1; i <= value; i++) ranks.push(i);
      if (!arranged && value > 1) {
        var rand = mulberry32((seedKey || value) * 31 + value);
        for (i = ranks.length - 1; i > 0; i--) {
          var j = Math.floor(rand() * (i + 1));
          var t = ranks[i]; ranks[i] = ranks[j]; ranks[j] = t;
        }
      }
      var display = [];
      for (i = 0; i < tensCount * 10; i++) display.push(true);
      for (i = 0; i < onesCount; i++) display.push(false);
      if (arranged) {
        var pos = 0;
        for (var g = 0; g < tensCount; g++) {
          var frame = el('div', 'cq-tenframe');
          for (var k = 0; k < 10; k++, pos++) {
            frame.appendChild(oneCar(true, ranks[pos]));
          }
          host.appendChild(frame);
        }
        if (onesCount) {
          var onesRow = el('div', 'cq-onesrow');
          for (var m = 0; m < onesCount; m++, pos++) {
            onesRow.appendChild(oneCar(false, ranks[pos]));
          }
          host.appendChild(onesRow);
        }
      } else {
        display.forEach(function (tens, idx) {
          host.appendChild(oneCar(tens, ranks[idx]));
        });
      }
      /* Zero is an empty group (Matt, 2026-12-30): say
       * "zero", show NOTHING — the encoding scene stands
       * empty under "How many?" and a decoding chip for
       * zero is an empty chip. No glyph stands in for the
       * absence; the absence is the quantity. */
      return host;
    }

    return { carGroup: carGroup };
  }

  root.CountingCars = { create: create };
})(typeof window === 'undefined' ? globalThis : window);
