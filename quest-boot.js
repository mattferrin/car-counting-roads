/* Quest Boot — the shared boot/config/presentation-gate core of
 * the two Solve quests, extracted from the twin controllers
 * (addition-quest.js / cancellation-quest.js) on 2026-12-24
 * (twin-controller unification slice 11, planners/routes/
 * presentation residue).
 *
 * What lives here, single-source: the profile refresh
 * (refreshProfile), the URL entry choice (parseParams), the
 * URL sync (syncUrl), the initial-presentation gate release
 * (releaseInitialPresentation), the boot entry (init) and the
 * audio preload gate (startPreloadGate). These functions were
 * byte-identical in both controllers.
 *
 * State: theme / profile / preloadGateArmed stay controller
 * slots — other controller code reads and writes them
 * directly — so the factory reaches them through get/set deps
 * accessor pairs over the hosting controller's own var slots:
 * one slot per variable, never a copy, and every accessor is a
 * direct slot read or write in the same call order and on the
 * same synchronous paths as the mirrored bodies, so no call
 * timing changes by construction. The remaining live slots
 * (profileName, exercise, solved, inverse, powerChallenge,
 * powerFollowUp, pageEl) arrive through plain getters. THEMES,
 * the QuestStorage read alias, the QuestAudio transport and
 * its preloadClips / markDegraded aliases, and the hosting
 * controller's QuestPrediction independentAnswersEnabled are
 * stable per page and passed as values; onClipsReady and
 * initQuest — controller functions (initQuest is a declared
 * twin difference, hash-pinned in the controllers) — arrive
 * apply-wrapped in the WinSequence pattern.
 *
 * refreshProfile's original `typeof exercise !== 'undefined'`
 * guard is the one body adaptation: exercise is a declared
 * controller var slot on every page (null until a problem
 * starts), so the guard was always true; the shared body reads
 * the slot through its getter, which is the same test.
 *
 * Behaviour is the verbatim pre-extraction behaviour, with
 * the gate release discipline and preload honesty rules
 * unchanged. One declared change since (2027-01-01,
 * theme-consistency redesign): theme resolution left this file
 * entirely — parseParams no longer reads ?theme= or the stored
 * session theme; a journey receives the resolver's world
 * (window.__theme, from the parent configuration) at begin(),
 * and syncUrl no longer writes ?theme= into the URL. A change here lands in both quests
 * at once; the twin-parity registry declares these functions
 * shared (hash-pinned in quest-boot.js) and its suite fails
 * if a controller re-introduces a private copy of any of them.
 */
(function (root) {
  'use strict';

  function createQuestBoot(deps) {
    function refreshProfile() {
      if (window.QuestProfiles && window.QuestProfiles.getProfile) {
        var base = window.QuestProfiles.getProfile(deps.getProfileName());
        deps.setProfile(Object.assign({}, base, { mentalAnswer: deps.independentAnswersEnabled() ||
          !!(deps.getExercise() && deps.getExercise().mode === 'super' && !deps.getSolved()) }));
      }
      return deps.getProfile();
    }

    function parseParams() {
      /* Theme is NOT a URL entry choice any more
       * (theme-consistency redesign, 2027-01-01): ?theme= is
       * ignored entirely, and the quest's stored session theme
       * is deleted as a resolution input. A journey receives its
       * world from the theme resolver — the parent
       * configuration's theme, resolved at first paint into
       * window.__theme — here, at begin(). Mid-journey continuity
       * is the controller's live theme slot (presentation state),
       * never a storage source for a new arrival. When no world
       * is resolved the resolver has already forwarded to the
       * gate, and boot simply leaves the slot untouched. */
      if (window.__theme && deps.themes[window.__theme]) {
        deps.setTheme(window.__theme);
      }
      return null;
    }

    function syncUrl() {
      /* The URL carries no theme (theme-consistency redesign):
       * the world is the parent configuration's, never an
       * entry choice a link can carry. */
      var q = deps.getInverse() ? deps.getInverse().query : '';
      var powerStage = deps.getPowerChallenge() ? 'challenge' : deps.getPowerFollowUp() ? 'follow-up' : null;
      try { history.replaceState(powerStage ? { powerStage: powerStage } : null, '', q); } catch (e) {}
    }

    /* Initial-presentation gate: static HTML starts .page inert and
     * visibility-hidden (geometry preserved) so no speculative shell
     * or example numbers paint while deferred scripts load. Release
     * only in the synchronous task that resolved the actual entry
     * activity; a forwarding page keeps the gate closed. PR 2: this
     * release is reached ONLY as the Solve Stage's releaseGate dep
     * (quest-stage.js) — the Stage's first commit is the release,
     * and no controller calls this function directly. An init
     * error keeps the gate closed and hands over to the startup
     * guard's recovery surface instead: the speculative shell is
     * not a playable game, and navigation was never gated. */
    function releaseInitialPresentation(force) {
      if (window.__questForward && !force) return;
      document.body.classList.remove('quest-initializing');
      var page = deps.getPageEl() || document.querySelector('.page');
      if (page) page.removeAttribute('inert');
      window.__questPresentationReady = true;
      if (window.__mathachooStartup) window.__mathachooStartup.ready();
    }

    function init() {
      try {
        deps.initQuest();
      } catch (error) {
        if (window.__mathachooStartup) window.__mathachooStartup.fail(error);
        throw error;
      }
    }

    function startPreloadGate() {
      if (deps.getPreloadGateArmed()) return;
      deps.setPreloadGateArmed(true);
      /* The number sprites lazy-load in the background; the game opens
       * at once and the first counting sequence awaits them bounded,
       * counting visually in silence until they land — never a
       * loading gate on the sprites, and never a substitute voice. */
      var preloads = deps.preloadClips();
      deps.onClipsReady(true);
      /* The opening song warms at the same moment: its only
       * trigger is the first exercise's first instant, so a
       * fetch+decode that begins there lands mid-exercise on a
       * cold page (device report, 2026-12-25: the entry song
       * still singing over the solved first exercise, while on
       * later exercises — their loads long landed — the first
       * tap stops it). Warming never plays and never claims the
       * exercise slot; the win path re-warms it too, so a failed
       * first load retries there (a failed load never latches). */
      if (deps.questAudio.warmFindOutWhy) deps.questAudio.warmFindOutWhy();
      /* Honesty: counting has no substitute voice, so if both
       * sprites are genuinely missing (or there is no audio
       * capability at all) nothing can sound — mark degraded
       * (retry on the toggle) instead of leaving "Sound on" up
       * silently. A transient failure stays a loading state while
       * background retry continues. */
      if (!preloads.length) {
        if (deps.isSoundOn()) { deps.questAudio.state.audioNeverStarted = true; deps.markDegraded(); }
      } else if (deps.isSoundOn()) {
        Promise.all(preloads).then(function (buffers) {
          if (deps.isSoundOn() && deps.questAudio.state.spriteMissing &&
              buffers.every(function (b) { return !b; })) {
            deps.questAudio.state.audioNeverStarted = true;
            deps.markDegraded();
          }
        });
      }
    }

    return {
      refreshProfile: refreshProfile,
      parseParams: parseParams,
      syncUrl: syncUrl,
      releaseInitialPresentation: releaseInitialPresentation,
      init: init,
      startPreloadGate: startPreloadGate
    };
  }

  var api = { create: createQuestBoot };
  root.QuestBoot = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
