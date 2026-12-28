/* Word Solve — the page's binding to the app's celebration
 * system.
 *
 * Word Solve has no win receipts, no Power obligations and no
 * recorded celebration song, so it cannot drive the Solve
 * pages' win sequence — but its completions celebrate through
 * the same system all the same: this binding creates the
 * shared QuestCelebration controller over the page's banner,
 * exactly as the quest controllers create theirs, and presents
 * an ordinary performance on it. The controller's motif music
 * runs on this page's own WebAudio context (created lazily and
 * resumed on taps — the same unlock shape every quest uses);
 * the party's words ride the page's speech, as the chant does.
 *
 * Reserves, in the win sequence's own order: if the controller
 * is somehow absent, the illustrated CelebrationFallback
 * presents; if that is absent too, QuestCelebration's own
 * presentFallback; failing everything, the banner alone —
 * cheer and Next — still celebrates, so a completion can never
 * strand the page. */
(function () {
  'use strict';

  function create(deps) {
    var banner = deps.banner;
    var cheer = deps.cheer;
    var nextBtn = deps.next;
    var audioCtx = null;
    var fallbackCelebration = null;

    function ensureAudioCtx() {
      if (!audioCtx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (AC) { try { audioCtx = new AC(); } catch (e) { audioCtx = null; } }
      }
      if (audioCtx && audioCtx.state === 'suspended') {
        try { audioCtx.resume(); } catch (e) { /* settles on its own */ }
      }
      return audioCtx;
    }
    document.addEventListener('pointerdown', function () { ensureAudioCtx(); });

    var celebration = null;
    if (window.QuestCelebration) {
      celebration = window.QuestCelebration.createController({
        banner: banner,
        soundOn: deps.soundOn,
        audioContext: ensureAudioCtx,
        unlock: ensureAudioCtx,
        reducedMotion: deps.reducedMotion,
        seed: 7
      });
    }

    function showBanner() {
      banner.hidden = false;
      banner.classList.add('show');
      cheer.hidden = false;
      nextBtn.hidden = false;
      nextBtn.disabled = false;
      nextBtn.classList.add('show');
    }

    function present() {
      showBanner();
      if (celebration) {
        celebration.present({ kind: 'ordinary', theme: deps.theme(),
          ready: Promise.resolve() });
        return;
      }
      var FB = window.CelebrationFallback;
      var QC = window.QuestCelebration;
      var presentFb = FB && FB.present
        ? function (opts) { return FB.present(document, opts); }
        : QC && QC.presentFallback
          ? function (opts) { return QC.presentFallback(document, opts); }
          : null;
      if (presentFb) {
        fallbackCelebration = presentFb({ banner: banner, before: null,
          achievement: null, theme: deps.theme(),
          still: deps.reducedMotion() });
      }
    }

    /* The exit choke point's audio duty, exposed on its own:
     * pagehide stops the celebration's sound without touching
     * the presentation, exactly as the Solve controllers call
     * their controller's cancelAudio. */
    function cancelAudio() {
      if (celebration && celebration.cancelAudio) celebration.cancelAudio();
    }

    function cancel() {
      if (celebration) celebration.cancel();
      if (fallbackCelebration) {
        fallbackCelebration.cancel();
        fallbackCelebration = null;
      }
      banner.hidden = true;
      banner.classList.remove('show');
      cheer.hidden = true;
      nextBtn.hidden = true;
      nextBtn.disabled = true;
      nextBtn.classList.remove('show');
    }

    return { present: present, cancel: cancel, cancelAudio: cancelAudio };
  }

  window.WordQuestCelebration = { create: create };
})();
