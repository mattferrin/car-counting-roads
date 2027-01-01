/* Word Solve — the word rotation, exactly as decided.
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
 * first-tap completions at a stage promote to the next stage;
 * at stage 4 they retire the word. The three are BANKED, not
 * consecutive: a slip never erases them, it just doesn't add
 * one (the original consecutive-streak bar, plus a park rule
 * that demanded zero lifetime first-taps, sealed the rotation
 * under real play — no word ever left, so no new word ever
 * entered; measured 2026-12-29: three distinct words in 60
 * mixed-play encounters). A retired word drawn back into a
 * slot arrives naked (stage 5). Rest rule: a word that has
 * had REST_TENURE encounters at its stage without promoting
 * rests — it leaves the rotation WITH its progress (stage and
 * banked completions) kept, eligible to resume — and its slot
 * refills by draw, fresh words first, so a player keeps
 * meeting new words even before anything is mastered. A
 * rested word resumes once the draw reaches it (no fresh word
 * standing, no retired word waiting).
 *
 * Pure logic: no DOM, no storage. The page keeps all state in
 * memory; state links seed a snapshot through restore().
 */
(function (root) {
  'use strict';

  var ACTIVE_COUNT = 3;
  var PROMOTE_STREAK = 3;
  var REST_TENURE = 5;
  var RETIRED_DRAW_CHANCE = 0.25;

  function create(options) {
    options = options || {};
    var rng = options.rng || Math.random;
    var allIds = options.wordIds.slice();
    /* The stage a NEW word enters at (Parental Settings' Words
     * block sets it for the session; default 1, the first sound).
     * Retired words drawn back still arrive naked (stage 5). */
    var startStage = Math.min(3, Math.max(1, options.startStage || 1));
    var active = [];        // {id, stage, streak, encounters, firstTaps, read, tenure}
    var counters = {};      // id -> 0..3
    var retired = [];       // ids, mastered (stage 4 complete)
    var resting = [];       // entries, rested by the rest rule (progress kept)
    var parked = [];        // ids, parked (legacy rest state; draws still honour it)
    var lastPlayed = null;
    var debutId = null;     // word that entered and has not debuted yet
    /* The recorded opening deal (Solve Stage, 2026-12-30):
     * a seed records the first exercise here and next()
     * consumes it as a rotation decision (see seedOpening). */
    var openingId = null;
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

    function isResting(id) {
      return resting.some(function (w) { return w.id === id; });
    }

    /* Random draw for a refill: fresh words first; when both a
     * fresh and a retired word are available, the retired word is
     * drawn only occasionally. Rested words resume once no fresh
     * or retired word is standing; parked words come back only
     * when nothing else is left (another day, in the real
     * product). */
    function drawWord() {
      var fresh = allIds.filter(function (id) {
        return !isActive(id) && retired.indexOf(id) < 0 &&
          parked.indexOf(id) < 0 && !isResting(id) &&
          /* A subject may gate a fresh introduction (Shapes'
           * Diamond spacing, shapes-session.js): a gated id
           * is simply not fresh yet. Absent the option, every
           * subject's draw is exactly as before. */
          (!options.freshGate || options.freshGate(id));
      });
      var back = retired.filter(function (id) { return !isActive(id); });
      if (fresh.length && back.length) {
        return rng() < RETIRED_DRAW_CHANCE ? pick(back)
          : (options.freshFirst ? fresh[0] : pick(fresh));
      }
      /* A subject whose bank order IS an introduction order
       * (Shapes) may ask for fresh draws in bank order; the
       * default remains the random draw every other subject
       * has always had. */
      if (fresh.length) return options.freshFirst ? fresh[0] : pick(fresh);
      if (back.length) return pick(back);
      var rest = resting.filter(function (w) { return !isActive(w.id); });
      if (rest.length) return pick(rest).id;
      var unpark = parked.filter(function (id) { return !isActive(id); });
      if (unpark.length) return pick(unpark);
      return null;
    }

    function addWord(id) {
      var stage = retired.indexOf(id) >= 0 ? 5 : startStage;
      active.push({ id: id, stage: stage, streak: 0, encounters: 0,
        firstTaps: 0, read: false, tenure: 0 });
      counters[id] = 3;
      debutId = id;
      note('enter ' + id + ' at counter 3 (stage ' + stage + ')');
    }

    function refill() {
      var id = drawWord();
      if (!id) return null;
      var ri = -1;
      for (var i = 0; i < resting.length; i++) {
        if (resting[i].id === id) { ri = i; break; }
      }
      if (ri >= 0) {
        /* A rested word resumes with its progress intact: the
         * same entry, its stage and banked completions kept,
         * only the stage tenure restarted. */
        var e = resting.splice(ri, 1)[0];
        e.tenure = 0;
        active.push(e);
        counters[id] = 3;
        debutId = id;
        note('resume ' + id + ' at counter 3 (stage ' + e.stage + ')');
      } else {
        addWord(id);
      }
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
      active = []; counters = {}; retired = []; resting = []; parked = [];
      lastPlayed = null; debutId = null; openingId = null; log = [];
      var first = ids && ids.length ? ids.slice() : allIds.slice(0, ACTIVE_COUNT);
      first.slice(0, ACTIVE_COUNT).forEach(function (id, i) {
        active.push({ id: id, stage: startStage, streak: 0, encounters: 0,
          firstTaps: 0, read: false, tenure: 0 });
        counters[id] = ACTIVE_COUNT - 1 - i; // 2, 1, 0
      });
      lastPlayed = first[ACTIVE_COUNT - 1];
      note('seed ' + first.slice(0, ACTIVE_COUNT).join(','));
    }

    function seedOpening(id) { openingId = id || null; }
    /* Choose the next word. Returns {id, via} where via is
     * 'rescue', 'debut', 'flip' or 'first' — or 'forced',
     * a recorded opening deal, consumed before all else. */
    function next() {
      if (openingId) {
        var opening = openingId;
        openingId = null;
        /* forcePlay applies the bookkeeping when the
         * opening stands in the active trio; a state link
         * may seed AT an item past the trio (Shapes seeds
         * at its target shape, introduced but not active),
         * and the deal is the link's regardless — the old
         * controller dealt the pick and forcePlay simply
         * had nothing to record. The deal stands either
         * way; only the bookkeeping is conditional. */
        return forcePlay(opening) || { id: opening, via: 'forced' };
      }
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
     * 'retired', 'rested', 'naked-read', 'naked-missed'). */
    function record(id, outcome) {
      var w = entry(id);
      if (!w) return [];
      var events = [];
      w.encounters++;
      w.tenure = (w.tenure || 0) + 1;
      /* The stage's first-tap completions are BANKED: a slip
       * adds nothing but erases nothing. (The field keeps its
       * original name, streak, in the saved state shape.) */
      if (outcome.firstTap) { w.firstTaps++; w.streak++; }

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
            firstTaps: w.firstTaps, read: false, tenure: 0 });
          counters[id] = 3; debutId = id;
          return events;
        }
        refill();
        return events;
      }

      if (w.streak >= PROMOTE_STREAK) {
        if (w.stage < 4) {
          w.stage++; w.streak = 0; w.tenure = 0;
          events.push('promoted');
          note(id + ' promoted to stage ' + w.stage);
        } else {
          removeActive(id);
          retired.push(id);
          events.push('retired');
          note(id + ' retired — mastered');
          refill();
        }
        return events;
      }

      /* The rest rule (restWord below): REST_TENURE encounters
       * at this stage without promoting and the word rests.
       * Promotion is checked first, so a word whose tenure runs
       * out on the very encounter that banks its third first-tap
       * completion promotes, never rests. */
      if (w.tenure >= REST_TENURE) { restWord(id, w, events); }
      return events;
    }

    /* Rest a word: it leaves the rotation with its progress
     * (stage and banked completions) kept on the resting list,
     * and its slot refills. */
    function restWord(id, w, events) {
      removeActive(id);
      resting.push({ id: id, stage: w.stage, streak: w.streak,
        encounters: w.encounters, firstTaps: w.firstTaps,
        read: false, tenure: 0 });
      events.push('rested');
      note(id + ' rests after ' + w.tenure + ' encounters at stage ' +
        w.stage + ' — progress kept');
      refill();
    }

    function snapshot() {
      return JSON.parse(JSON.stringify({
        active: active, counters: counters, retired: retired,
        resting: resting, parked: parked, lastPlayed: lastPlayed,
        debutId: debutId, log: log }));
    }

    function restore(snap) {
      active = snap.active || [];
      counters = snap.counters || {};
      retired = snap.retired || [];
      resting = snap.resting || [];
      parked = snap.parked || [];
      lastPlayed = snap.lastPlayed || null;
      debutId = snap.debutId || null;
      /* A snapshot carries no opening deal (see seedOpening):
       * restoring one retires any opening the seed recorded,
       * so a plan return's first deal is this rotation's own
       * pick — the specimen defect of the old factory
       * firstPick, which survived restore on the session
       * object, cannot recur here. */
      openingId = null;
      log = snap.log || [];
      /* Snapshots seeded before the rest rule carry no tenure;
       * a seeded word simply starts a fresh stage tenure. */
      active.forEach(function (w) { if (w.tenure == null) w.tenure = 0; });
      resting.forEach(function (w) { if (w.tenure == null) w.tenure = 0; });
    }

    return { seed: seed, seedOpening: seedOpening, next: next,
      forcePlay: forcePlay, record: record,
      snapshot: snapshot, restore: restore, entry: entry,
      note: note, get openingId() { return openingId; },
      get log() { return log; },
      get active() { return active; },
      get counters() { return counters; },
      get retired() { return retired; },
      get resting() { return resting; },
      get parked() { return parked; },
      get lastPlayed() { return lastPlayed; } };
  }

  /* The working band's plan for one session, shared by every
   * rotation subject (the age-presets audit, 2026-12-31).
   * A band is a list of rungs on the subject bank's ladder;
   * the plan answers the two questions a session asks of it:
   *
   *   seedIds — the band's items in the bank's own deal
   *   order, entry rung first: the opening trio is dealt
   *   from here, so a fresh session opens at the child's
   *   working level, not at the front of the bank.
   *
   *   gate(id) — whether a FRESH draw may bring this id in.
   *   The window starts as the band itself and widens rung
   *   by rung up the ladder while the window's top rung
   *   stands fully graduated (every one of its items
   *   retired): a child who has finished the band's top
   *   works into the next rung by design, while a band with
   *   standing work never leaks draws outside it. Resting,
   *   parked and never-dealt items all count as standing —
   *   only graduation empties a rung. Empty rungs (declared
   *   ahead of their content) are stepped over.
   *
   * The rotation itself is untouched by all of this: the
   * plan only chooses the seed list and rides the existing
   * freshGate seam, the same seam Shapes' introduction
   * spacing already uses. */
  function bandPlan(spec) {
    var rotation = spec.rotation, order = spec.order || [];
    var band = (spec.band || []).filter(function (id) {
      return order.indexOf(id) !== -1;
    });
    function rungItems(rungId) { return spec.itemsOf([rungId]); }
    var seedIds = spec.itemsOf(band);
    function gate(id) {
      var window = band.slice();
      for (;;) {
        if (spec.itemsOf(window).indexOf(id) !== -1) return true;
        if (!window.length) return false;
        var top = window[window.length - 1];
        var topItems = rungItems(top);
        var standing = topItems.some(function (item) {
          return !rotation.retired[item];
        });
        if (standing || !topItems.length) return false;
        var next = null;
        for (var i = order.indexOf(top) + 1; i < order.length; i++) {
          if (rungItems(order[i]).length) { next = order[i]; break; }
        }
        if (!next) return false;
        window.push(next);
      }
    }
    return { seedIds: seedIds, gate: gate };
  }

  var api = { create: create, bandPlan: bandPlan, ACTIVE_COUNT: ACTIVE_COUNT,
    PROMOTE_STREAK: PROMOTE_STREAK, REST_TENURE: REST_TENURE };
  root.ReadingRotation = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
