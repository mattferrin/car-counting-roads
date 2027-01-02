/* Solve Pattern Host — the ONE binding by which a Solve
 * subject page outside the arithmetic journey (Word Solve,
 * Count Solve) hosts the shared Solve session's Pattern
 * strand.
 *
 * Pattern is not a Numbers strand (Matt, 2026-12-29: "not
 * 100% subject isolation"): the pattern step, the victory
 * ledger and the top-right counter are ONE shared session
 * across every Solve page, so each subject page hosts the
 * same PowerTen instance the Solve pages host, over the same
 * session key their controllers compute — no copy of the
 * board, the ledger or the celebration exists on any subject
 * page. The arithmetic journey is simply never presented on
 * these pages; subject wins settle into the shared session
 * at the party (the page's showParty calls settle), and the
 * pattern step that follows a counted win is presented and
 * left through the shared pattern entry
 * (quest-pattern-entry.js), exactly as on the Solve pages.
 * The subject's own rotation lives outside the shared
 * session and is never touched by an interlude.
 *
 * This binding is the single source for that hosting: the
 * per-page files (word-quest-pattern.js, count-quest-pattern.js)
 * are thin wrappers that hand this factory their page's
 * elements. A subject page must never grow its own pattern
 * presentation — Count Solve's forked pattern step (its own
 * strip, palette and Undo/Redo over the same pure model) is
 * the defect this module exists to make impossible
 * (Matt, 2026-12-29: state-by-state identical to Numbers,
 * not "similar").
 *
 * The binding is optional by construction: absent the
 * shared stack, create returns an inert host and the page
 * plays exactly as it did before Pattern joined the mix. */
(function () {
  'use strict';

  function parentConfig() {
    if (!window.QuestProfiles) return null;
    return window.QuestProfiles.loadConfig(location.pathname).config;
  }

  /* The host's configuration hooks, fed from the parent
   * configuration the subject page's settings already
   * read — the enabled operations mirror the controllers',
   * so the pattern cadence this host deals is gated
   * exactly as it is on their pages. They read the live
   * config on every call and close over nothing of the
   * host's, so they stand as plain functions here. */
  function enabledOperations() {
    var config = parentConfig();
    if (!config || config.needsResolution || !config.modes.guided) return [];
    return window.QuestProfiles.enabledOperations(config);
  }
  function configRange() {
    var config = parentConfig();
    return config ? config.range : { lower: 0, upper: 20 };
  }
  function guidedEnabled() {
    var config = parentConfig();
    return !!config && !config.needsResolution && !!config.modes.guided;
  }
  function mentalAnswer() {
    var config = parentConfig();
    return !!config && window.QuestProfiles
      .effectiveIndependentAnswers(config, 'default');
  }

  /* The host over the shared session: the controllers'
   * own hook shapes. */
  function createHost(deps, hostHooks) {
    return window.PowerOfTen.create(deps.eqbar, 'addition', {
      gentle: false,
      sessionKey: 'counting-worlds:' +
        window.QuestProfiles.storageKeyFor(location.pathname) + ':default',
      engine: window.AdditionEngine || null,
      engines: {
        addition: window.AdditionEngine || null,
        cancellation: window.CancellationEngine || null
      },
      enabledOperations: enabledOperations,
      range: configRange,
      guidedEnabled: guidedEnabled,
      mentalAnswer: mentalAnswer,
      canStartChoice: function () { return true; },
      /* The opening song's home (Arrival Phases,
       * 2026-12-31): a visit presented on this page sings
       * through the page's own facade — attempted fresh under
       * a visit-scoped claim, faded the instant the visit is
       * left; absent the facade, visits are silent. */
      patternSong: function (key) {
        return deps.visitSong ? deps.visitSong.attempt(key) : null;
      },
      patternSongStop: function () {
        if (deps.visitSong) deps.visitSong.stop();
      },
      /* The visit Sing's truth, relayed from the page's facade:
       * real sounding state, and effectiveMuted for absence. */
      patternSongPlaying: function () {
        return !!(deps.visitSong && deps.visitSong.playing &&
          deps.visitSong.playing());
      },
      patternSongMuted: function () {
        return !!(deps.songMuted && deps.songMuted());
      },
      patternSongHardMuted: function () {
        return !!(deps.songHardMuted && deps.songHardMuted());
      },
      patternSongUnmute: function () {
        if (deps.songUnmute) deps.songUnmute();
      },
      /* The visit Sing start's speech preemption (Matt,
       * 2027-01-01): the page's one speech stopper, relayed
       * from the page's deps exactly as the visit song's
       * own doors are — a Sing start silences a sounding
       * Hear again replay before the song. */
      patternSpeechStop: function () {
        if (deps.stopSpeech) deps.stopSpeech();
      },
      visitSingCovered: hostHooks.visitSingCovered,
      /* The strip Undo's return visit, hosted: presenting
       * the visit is the binding's own entry — the same
       * contract the Solve controllers fulfil through
       * their onPatternReturnVisit. */
      hostPatternReturnAvailable: hostHooks.returnAvailable,
      onPatternReturnVisit: hostHooks.presentReturnVisit,
      soundOn: deps.soundOn,
      reducedMotion: deps.reducedMotion
    });
  }

  /* The pattern entry's controller slots (patternEntry /
   * solved / the prediction control) belong to the Solve
   * controllers' solving state, which subject pages do not
   * have; the visit state here is this binding's own, and
   * refreshProfile has nothing profile-driven to repaint —
   * the host reads the parent configuration live through
   * its hooks on every call. */
  function createEntry(host, deps) {
    return window.QuestPatternEntry.create({
      getPowerTen: function () { return host; },
      refreshProfile: function () {},
      getCelebrateBanner: function () { return deps.$('celebrate-banner'); },
      getCheerEl: function () { return deps.$('cheer'); },
      getNewMysteryBtn: function () { return deps.$('new-mystery'); },
      getNormalMysteryBtn: function () { return null; },
      setPatternEntry: function () {},
      setSolved: function () {},
      updatePredictionControl: function () {}
    });
  }

  function create(deps) {
    /* The visit song's truth is the page toggle's, stated
     * once: a page hands its toggle over (deps.soundToggle)
     * instead of restating the three relays every subject
     * page used to spell out identically; an explicit
     * songMuted / songHardMuted / songUnmute dep, where a
     * page passes one, still wins. */
    var toggle = deps.soundToggle;
    if (toggle) {
      if (!deps.songMuted) deps.songMuted = function () { return toggle.effectiveMuted(); };
      if (!deps.songHardMuted) deps.songHardMuted = function () { return toggle.hardMuted(); };
      if (!deps.songUnmute) deps.songUnmute = function () { toggle.unmuteOrRecover(); };
    }
    var host = null;
    var state = { entryUi: null, visitDue: false,
      inVisit: false, returnVisit: false, entryVisit: false };
    if (window.PowerOfTen && window.QuestProfiles && window.QuestPatternEntry) {
      host = createHost(deps, {
        returnAvailable: function () {
          return !!(deps.returnAvailable && deps.returnAvailable());
        },
        /* One post-win screen (2027-01-02): on the merged
         * screen the page's celebration seat serves the
         * opening song, so the visit's own Sing stands
         * down there — the page states the cover. */
        visitSingCovered: function () {
          return !!(deps.celebrationSeatCovers &&
            deps.celebrationSeatCovers());
        },
        /* PowerOfTen has already set the stash aside and
         * planned the return visit; presenting it is the
         * shared entry, exactly as a post-win visit. The
         * page steps its encounter aside (onReturnVisit)
         * and resumes the SAME exercise when the visit is
         * left — leaveVisit reports 'return'. */
        presentReturnVisit: function () {
          if (!state.entryUi || !state.entryUi.showPatternEntry()) return false;
          state.inVisit = true;
          state.returnVisit = true;
          if (deps.onReturnVisit) deps.onReturnVisit();
          return true;
        }
      });
      state.entryUi = createEntry(host, deps);
    }
    return makeBinding(deps, host, state);
  }

  function makeBinding(deps, host, state) {
    /* A subject completion settles as a counted win in the
     * shared session: the win records in the shared victory
     * ledger (the top-right counter counts it exactly as it
     * counts a Solve win), the standing pattern stash lands
     * on it, and a completing landing returns the pattern
     * completion the party presents as the pattern
     * celebration. The pattern step the win plans is owed
     * to the page's Next handler (presentVisit). */
    function settle() {
      if (!host) return null;
      var completion = host.settleSharedWin('star').completion;
      state.visitDue = host.patternVisitDue();
      return completion;
    }
    /* Present the owed pattern step, when one is due and
     * the shared entry accepts it; the page steps its
     * encounter sections aside on a true return. */
    function presentVisit() {
      if (!state.visitDue || !state.entryUi ||
          !state.entryUi.showPatternEntry()) return false;
      state.visitDue = false;
      state.inVisit = true;
      return true;
    }
    /* The ENTRY visit (Arrival Phases, 2026-12-31): the
     * pattern page is the universal arrival, so a session
     * entry on a subject page — the picker's Play, a
     * cross-page planner handoff landing — presents the
     * visit BEFORE any exercise exists on the page, exactly
     * as the arithmetic pages' boot fork does. Leaving it
     * reports 'entry': the page then deals its first
     * exercise through its arrival, never a second deal.
     * Refused (no shared stack, pattern play disabled, no
     * opportunity) the page deals at once — no visit, no
     * song, no gate. */
    function presentEntryVisit() {
      if (!state.entryUi ||
          !state.entryUi.showPatternEntry()) return false;
      state.inVisit = true;
      state.entryVisit = true;
      return true;
    }
    /* Leaving the pattern screen settles the visit through
     * the shared door the Solve pages leave it by.
     * (The controllers clear the pattern-entry phase in
     * their newProblem; the next encounter is the subject
     * page's, so the clear lives here.) Reports 'return'
     * when the visit was the strip Undo's return visit:
     * the page then resumes the exercise it came from
     * instead of dealing the next one. */
    function leaveVisit() {
      var wasReturn = state.returnVisit;
      var wasEntry = state.entryVisit;
      state.inVisit = false;
      state.returnVisit = false;
      state.entryVisit = false;
      if (host && host.closePatternReturnVisit) {
        host.closePatternReturnVisit();
      }
      state.entryUi.openContinuation('');
      /* openContinuation SETTLES the visit (its ledger duty)
       * but also PRESENTS a continuation banner — shown,
       * with its Next standing. A subject page leaving the
       * visit is about to deal or resume its own exercise,
       * so that presentation must not survive the leave:
       * on device it stood over the next exercise's question
       * (Shape Solve, 2026-12-30 — the previous exercise's
       * banner and Next still up over a find-name question).
       * The settle stays; the presentation is closed here,
       * at the shared door every subject page leaves by, so
       * no caller has to remember to re-hide it. */
      var banner = deps.$('celebrate-banner');
      if (banner) { banner.hidden = true; banner.classList.remove('show'); }
      var cheer = deps.$('cheer');
      if (cheer) { cheer.hidden = true; cheer.textContent = ''; }
      var next = deps.$('new-mystery');
      if (next) {
        next.hidden = true; next.disabled = true;
        next.classList.remove('show');
      }
      deps.doc.body.classList.remove('pattern-entry');
      return wasReturn ? 'return' : wasEntry ? 'entry' : 'next';
    }
    /* An exercise of the page's own begins: seat the shelf
     * on the pattern strip, as a Solve exercise's draw
     * does, so the pattern being built rides the exercise
     * at the top — visible, with its strip return —
     * instead of waiting inside the hidden banner. A
     * return visit's resume calls this too, on every host
     * page: the resumed exercise is presented again, so
     * the pick the visit made (or restored) rides it with
     * the return's other face beside it, never leaving the
     * strip hidden until the next exercise is dealt. */
    function presentExercise() {
      if (host && host.showPatternStrip) host.showPatternStrip();
    }
    /* One post-win screen (2027-01-02): the merged-visit and owed-step readings, and the visit song's relay doors. */
    function mergedVisit() { return state.inVisit && !state.entryVisit && !state.returnVisit; }
    function visitDueNow() { return state.visitDue; }
    function attemptVisitSong() {
      if (host && host.attemptVisitSong) host.attemptVisitSong();
    }
    function stopVisitSong() {
      if (host && host.stopVisitSong) host.stopVisitSong();
    }
    function visitSongPlaying() {
      return !!(host && host.visitSongPlaying && host.visitSongPlaying());
    }
    return { settle: settle, presentVisit: presentVisit,
      /* Submit beat (Matt, 2026-12-31): see settlePatternSlot. */
      noteCommitted: function () {
        if (host && host.settlePatternSlot) host.settlePatternSlot();
      },
      presentEntryVisit: presentEntryVisit,
      leaveVisit: leaveVisit, presentExercise: presentExercise,
      mergedVisit: mergedVisit, visitDueNow: visitDueNow, visitSongPlaying: visitSongPlaying,
      attemptVisitSong: attemptVisitSong, stopVisitSong: stopVisitSong,
      /* The shared session's state, read through the host —
       * subject pages never construct the session key
       * themselves (the key has exactly one owner). */
      sessionState: function () {
        return host ? host.sessionState() : null;
      },
      inVisit: function () { return state.inVisit; },
      clearDue: function () { state.visitDue = false; } };
  }

  window.SolvePatternHost = { create: create };
})();
