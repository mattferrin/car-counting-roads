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
 * Behaviour is the verbatim pre-extraction behaviour: same
 * theme-only URL choice, same gate release discipline, same
 * preload honesty rules. One declared change since (2026-12-29,
 * theme alignment): parseParams, when the URL carries no valid
 * theme and the quest has no stored session theme, now falls
 * back to the parent configuration's world — a fresh direct
 * arrival on a Mermaids profile no longer lands in Cars. A change here lands in both quests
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
      /* Theme is the only URL entry choice. Parent configuration
       * (operations, modes, independent answers, starting range)
       * comes only from the landing page's stored configuration;
       * level/a/b/powerProblem and any other URL values are ignored. */
      var q = new URLSearchParams(location.search);
      var t = q.get('theme');
      if (deps.themes[t]) deps.setTheme(t);
      else {
        /* No valid entry choice: the quest's stored session
         * theme (this journey's world, written by setTheme)
         * stands first; behind it, the parent configuration's
         * world — the same record the first-paint script read —
         * themes a fresh arrival that has no session yet, so a
         * direct landing on a Mermaids profile no longer falls
         * back to Cars. */
        var stored = deps.read('theme', null);
        if (deps.themes[stored]) deps.setTheme(stored);
        else {
          var cfgTheme = null;
          try {
            var loaded = window.QuestProfiles && window.QuestProfiles.loadConfig
              ? window.QuestProfiles.loadConfig(location.pathname) : null;
            if (loaded && loaded.config && deps.themes[loaded.config.theme]) {
              cfgTheme = loaded.config.theme;
            }
          } catch (e) {}
          deps.setTheme(cfgTheme || 'cars');
        }
      }
      if (!deps.themes[deps.getTheme()]) deps.setTheme('cars');
      return null;
    }

    function syncUrl() {
      var q = '?theme=' + deps.getTheme() + (deps.getInverse() ? deps.getInverse().query : '');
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
