/* Word Quest (prototype) — the word rotation, exactly as decided.
 *
 * Three active words. Each word carries a waiting counter (turns
 * since it last appeared; counters are always all different).
 * Each turn: the candidates are the two words NOT just played; if
 * a candidate's counter is 3 it plays (the rescue — a deadline,
 * not an elimination); otherwise a fair coin-flip decides. The
 * played word's counter resets to 0, the others increment (a
 * counter never needs to pass 3: the rescue always fires first).
 * Every gap therefore lands in {1, 2, 3} and no word ever plays
 * back-to-back.
 *
 * A newly drawn word enters at counter 3 and debuts next via the
 * rescue. Entry edge: if another word already holds 3 when a word
 * enters, the older word is rescued first (it earned the deadline
 * earlier) and the new word's counter is frozen at 3 for that one
 * turn, so it debuts immediately after; distinctness is restored
 * as soon as it plays.
 *
 * Stages ("The Blank Grows"): 1 first letter blank, 2 last, 3
 * middle, 4 whole word, 5 naked (mastered words only). Three
 * consecutive first-tap completions at a stage promote to the
 * next stage; at stage 4 they retire the word. A retired word
 * drawn back into a slot arrives naked (stage 5). Park rule: a
 * word with 10 encounters and no first-tap completion parks
 * (leaves the rotation, eligible another day) and its slot
 * refills by random draw — usually a new word, occasionally a
 * retired one.
 *
 * Pure logic: no DOM, no storage. The page keeps all state in
 * memory; state links seed a snapshot through restore().
 */
(function (root) {
  'use strict';

  var ACTIVE_COUNT = 3;
  var PROMOTE_STREAK = 3;
  var PARK_ENCOUNTERS = 10;
  var RETIRED_DRAW_CHANCE = 0.25;

  function create(options) {
    options = options || {};
    var rng = options.rng || Math.random;
    var allIds = options.wordIds.slice();
    /* The stage a NEW word enters at (Parental Settings' Words
     * block sets it for the session; default 1, the first sound).
     * Retired words drawn back still arrive naked (stage 5). */
    var startStage = Math.min(3, Math.max(1, options.startStage || 1));
    var active = [];        // {id, stage, streak, encounters, firstTaps, read}
    var counters = {};      // id -> 0..3
    var retired = [];       // ids, mastered (stage 4 streak complete)
    var parked = [];        // ids, parked by the park rule
    var lastPlayed = null;
    var debutId = null;     // word that entered and has not debuted yet
    var log = [];

    function note(msg) { log.push(msg); if (log.length > 60) log.shift(); }

    function isActive(id) {
      return active.some(function (w) { return w.id === id; });
    }
    function entry(id) {
      for (var i = 0; i < active.length; i++) if (active[i].id === id) return active[i];
      return null;
    }
    function pick(list) { return list[Math.floor(rng() * list.length)]; }

    /* Random draw for a refill: fresh words first; when both a
     * fresh and a retired word are available, the retired word is
     * drawn only occasionally. Parked words come back only when
     * nothing else is left (another day, in the real product). */
    function drawWord() {
      var fresh = allIds.filter(function (id) {
        return !isActive(id) && retired.indexOf(id) < 0 && parked.indexOf(id) < 0;
      });
      var back = retired.filter(function (id) { return !isActive(id); });
      if (fresh.length && back.length) {
        return rng() < RETIRED_DRAW_CHANCE ? pick(back) : pick(fresh);
      }
      if (fresh.length) return pick(fresh);
      if (back.length) return pick(back);
      var unpark = parked.filter(function (id) { return !isActive(id); });
      if (unpark.length) return pick(unpark);
      return null;
    }

    function addWord(id) {
      var stage = retired.indexOf(id) >= 0 ? 5 : startStage;
      active.push({ id: id, stage: stage, streak: 0, encounters: 0,
        firstTaps: 0, read: false });
      counters[id] = 3;
      debutId = id;
      note('enter ' + id + ' at counter 3 (stage ' + stage + ')');
    }

    function refill() {
      var id = drawWord();
      if (id) addWord(id);
      return id;
    }

    function removeActive(id) {
      active = active.filter(function (w) { return w.id !== id; });
      delete counters[id];
      if (debutId === id) debutId = null;
    }

    /* Seed the opening rotation: the first three words, dealt so
     * the counters start distinct and the third counts as just
     * played (the warm-up deal in the design trace). */
    function seed(ids) {
      active = []; counters = {}; retired = []; parked = [];
      lastPlayed = null; debutId = null; log = [];
      var first = ids && ids.length ? ids.slice() : allIds.slice(0, ACTIVE_COUNT);
      first.slice(0, ACTIVE_COUNT).forEach(function (id, i) {
        active.push({ id: id, stage: startStage, streak: 0, encounters: 0,
          firstTaps: 0, read: false });
        counters[id] = ACTIVE_COUNT - 1 - i; // 2, 1, 0
      });
      lastPlayed = first[ACTIVE_COUNT - 1];
      note('seed ' + first.slice(0, ACTIVE_COUNT).join(','));
    }

    /* Choose the next word. Returns {id, via} where via is
     * 'rescue', 'debut', 'flip' or 'first'. */
    function next() {
      if (!active.length) return null;
      var cands = active.filter(function (w) { return w.id !== lastPlayed; });
      if (!cands.length) cands = active.slice();
      var chosen = null, via = null;
      var due = cands.filter(function (w) { return counters[w.id] >= 3; });
      if (due.length) {
        due.sort(function (a, b) {
          return (a.id === debutId ? 1 : 0) - (b.id === debutId ? 1 : 0);
        });
        chosen = due[0];
        via = chosen.id === debutId ? 'debut' : 'rescue';
      } else if (cands.length === 1) {
        chosen = cands[0]; via = 'flip';
      } else {
        chosen = pick(cands); via = 'flip';
      }
      active.forEach(function (w) {
        counters[w.id] = w.id === chosen.id ? 0
          : Math.min(3, counters[w.id] + 1);
      });
      lastPlayed = chosen.id;
      if (debutId === chosen.id) debutId = null;
      note('next ' + chosen.id + ' via ' + via);
      return { id: chosen.id, via: via };
    }

    /* Play a specific word now (state links force the first
     * encounter), applying the same counter bookkeeping as next(). */
    function forcePlay(id) {
      var w = entry(id);
      if (!w) return null;
      active.forEach(function (o) {
        counters[o.id] = o.id === id ? 0 : Math.min(3, counters[o.id] + 1);
      });
      lastPlayed = id;
      if (debutId === id) debutId = null;
      note('next ' + id + ' via forced (state link)');
      return { id: id, via: 'forced' };
    }

    /* Record a completed encounter. outcome: {firstTap, naked}.
     * Returns the list of events that fired ('promoted',
     * 'retired', 'parked', 'naked-read', 'naked-missed'). */
    function record(id, outcome) {
      var w = entry(id);
      if (!w) return [];
      var events = [];
      w.encounters++;
      if (outcome.firstTap) { w.firstTaps++; w.streak++; } else { w.streak = 0; }

      if (w.stage === 5) {
        // A naked encounter: success is the strongest completion
        // state; a scaffolded finish sends the word back into
        // ordinary stage-4 work until it retires again.
        removeActive(id);
        if (outcome.naked && outcome.firstTap) {
          w.read = true;
          events.push('naked-read');
          note(id + ' read naked — strongest completion');
        } else {
          retired = retired.filter(function (r) { return r !== id; });
          events.push('naked-missed');
          note(id + ' needed scaffolds — back to stage 4 work');
          active.push({ id: id, stage: 4, streak: 0, encounters: w.encounters,
            firstTaps: w.firstTaps, read: false });
          counters[id] = 3; debutId = id;
          return events;
        }
        refill();
        return events;
      }

      if (w.encounters >= PARK_ENCOUNTERS && w.firstTaps === 0) {
        removeActive(id);
        parked.push(id);
        events.push('parked');
        note(id + ' parked after ' + w.encounters + ' encounters, no first-tap');
        refill();
        return events;
      }

      if (w.streak >= PROMOTE_STREAK) {
        if (w.stage < 4) {
          w.stage++; w.streak = 0;
          events.push('promoted');
          note(id + ' promoted to stage ' + w.stage);
        } else {
          removeActive(id);
          retired.push(id);
          events.push('retired');
          note(id + ' retired — mastered');
          refill();
        }
      }
      return events;
    }

    function snapshot() {
      return JSON.parse(JSON.stringify({
        active: active, counters: counters, retired: retired,
        parked: parked, lastPlayed: lastPlayed, debutId: debutId,
        log: log }));
    }

    function restore(snap) {
      active = snap.active || [];
      counters = snap.counters || {};
      retired = snap.retired || [];
      parked = snap.parked || [];
      lastPlayed = snap.lastPlayed || null;
      debutId = snap.debutId || null;
      log = snap.log || [];
    }

    return { seed: seed, next: next, forcePlay: forcePlay, record: record,
      snapshot: snapshot, restore: restore, entry: entry,
      note: note,
      get log() { return log; },
      get active() { return active; },
      get counters() { return counters; },
      get retired() { return retired; },
      get parked() { return parked; },
      get lastPlayed() { return lastPlayed; } };
  }

  var api = { create: create, ACTIVE_COUNT: ACTIVE_COUNT,
    PROMOTE_STREAK: PROMOTE_STREAK, PARK_ENCOUNTERS: PARK_ENCOUNTERS };
  root.ReadingRotation = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
