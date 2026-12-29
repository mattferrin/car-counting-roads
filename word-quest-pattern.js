/* Word Solve — the page's binding to the shared Solve
 * session's Pattern strand.
 *
 * Pattern is not a Numbers strand (Matt, 2026-12-29: "not
 * 100% subject isolation"): the pattern step, the victory
 * ledger and the top-right counter are ONE shared session
 * across every Solve page, so this page hosts the same
 * PowerTen instance the Solve pages host, over the same
 * session key their controllers compute — no copy of the
 * board, the ledger or the celebration exists here. The
 * arithmetic journey is simply never presented on this
 * page; word wins settle into the shared session at the
 * party (the page's showParty calls settle), and the
 * pattern step that follows a counted win is presented
 * and left through the shared pattern entry
 * (quest-pattern-entry.js), exactly as on the Solve pages.
 * The word rotation lives outside the shared session and
 * is never touched by an interlude.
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

  /* The host over the shared session: the controllers'
   * own hook shapes, fed from the parent configuration
   * this page's settings already read — the enabled
   * operations mirror theirs, so the pattern cadence this
   * host deals is gated exactly as it is on their pages. */
  function createHost(deps) {
    return window.PowerOfTen.create(deps.eqbar, 'addition', {
      gentle: false,
      sessionKey: 'counting-worlds:' +
        window.QuestProfiles.storageKeyFor(location.pathname) + ':default',
      engine: window.AdditionEngine || null,
      engines: {
        addition: window.AdditionEngine || null,
        cancellation: window.CancellationEngine || null
      },
      enabledOperations: function () {
        var config = parentConfig();
        if (!config || config.needsResolution || !config.modes.guided) return [];
        return window.QuestProfiles.enabledOperations(config);
      },
      range: function () {
        var config = parentConfig();
        return config ? config.range : { lower: 0, upper: 20 };
      },
      guidedEnabled: function () {
        var config = parentConfig();
        return !!config && !config.needsResolution && !!config.modes.guided;
      },
      mentalAnswer: function () {
        var config = parentConfig();
        return !!config && window.QuestProfiles
          .effectiveIndependentAnswers(config, 'default');
      },
      canStartChoice: function () { return true; },
      soundOn: deps.soundOn,
      reducedMotion: deps.reducedMotion
    });
  }

  /* The pattern entry's controller slots (patternEntry /
   * solved / the prediction control) belong to the Solve
   * controllers' solving state, which this page does not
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
    var host = null;
    var entryUi = null;
    var visitDue = false;
    var inVisit = false;
    if (window.PowerOfTen && window.QuestProfiles && window.QuestPatternEntry) {
      host = createHost(deps);
      entryUi = createEntry(host, deps);
    }
    /* A word completion settles as a counted win in the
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
      visitDue = host.patternVisitDue();
      return completion;
    }
    /* Present the owed pattern step, when one is due and
     * the shared entry accepts it; the page steps its
     * encounter sections aside on a true return. */
    function presentVisit() {
      if (!visitDue || !entryUi || !entryUi.showPatternEntry()) return false;
      visitDue = false;
      inVisit = true;
      return true;
    }
    /* Leaving the pattern screen settles the visit through
     * the shared door the Solve pages leave it by.
     * (The controllers clear the pattern-entry phase in
     * their newProblem; the next encounter is this page's,
     * so the clear lives here.) */
    function leaveVisit() {
      inVisit = false;
      entryUi.openContinuation('');
      deps.doc.body.classList.remove('pattern-entry');
    }
    return { settle: settle, presentVisit: presentVisit,
      leaveVisit: leaveVisit,
      inVisit: function () { return inVisit; },
      clearDue: function () { visitDue = false; } };
  }

  window.WordQuestPattern = { create: create };
})();
