/* Word Solve — the page's binding to the app's celebration
 * system.
 *
 * Word Solve has no arithmetic win receipts and no Power
 * obligations, so it cannot drive the Solve pages' win
 * sequence — but its completions celebrate through the same
 * system all the same:
 * this binding creates the shared QuestCelebration controller
 * over the page's banner, exactly as the quest controllers
 * create theirs, and presents an ordinary performance on it.
 * The banner carries no text on this page: the party's words
 * ride the page's speech, as the chant does.
 *
 * The app's shared jingles sing here too (Matt, 2026-12-28 —
 * the math songs, kept the same for now): this binding creates
 * the ONE shared QuestAudio transport over the same WebAudio
 * context the celebration controller runs on — no second
 * context, no copied song machinery. The opening song
 * (Let's Find Out Why) is attempted per encounter through
 * playOpening (the controller scopes it to the encounter and
 * calls it from nextTurn, the way Solve's startExerciseSong
 * works); the closing song (Look Again) reaches the
 * celebration through the controller's own celebrationSong
 * hook, exactly the hook the quest controllers pass theirs —
 * and present() pulls the controller's single trigger
 * (playCelebrationSong) once per completion, the way the
 * quest controllers' win path does, with the presentation
 * marked a final celebration so the song is its only music.
 * quest-clip-preload.js is deliberately NOT loaded on this
 * page: it would fetch the two counting sprites this page
 * never uses; the two songs warm through the transport
 * instead (warmJingles, called once at boot).
 *
 * Reserves, in the win sequence's own order: if the controller
 * is somehow absent, the illustrated CelebrationFallback
 * presents; if that is absent too, QuestCelebration's own
 * presentFallback; failing everything, the banner alone —
 * Next, with the stage — still celebrates, so a completion
 * can never strand the page. */
(function () {
  'use strict';

  /* The shared transport, when quest-audio.js is loaded:
   * created with only the page's sound state — every other
   * transport callback is optional and guarded inside the
   * factory. Its context is the page's one context. */
  function createTransport(soundOn) {
    if (!window.QuestAudio) return null;
    try {
      return window.QuestAudio.create({ isSoundOn: soundOn });
    } catch (e) { return null; }
  }

  /* A tap on any button fades the opening song — the math
   * controllers' tap-to-end listener, ported as-is: capture
   * phase (so it runs before the button's own handler and can
   * only ever fade the CURRENT encounter's song, never the
   * next one's), any button, the transport's own
   * fadeFindOutWhy; the sound toggle is exempt only while the
   * song is not sounding, exactly as in Solve (its own handler
   * decides the sound preference, and a genuine mute ends all
   * audio through the controller anyway). Speech — the chant,
   * the letter clips — is not music and is untouched; a tap
   * while nothing sounds is a no-op in the transport. */
  function bindTapToEndFade(transport) {
    document.addEventListener('click', function (e) {
      if (!transport) return;
      var t = e && e.target;
      if (t && t.closest && t.closest('button')) {
        if (t.closest('#sound-toggle') &&
            !(transport.findOutWhySounding &&
              transport.findOutWhySounding())) return;
        transport.fadeFindOutWhy();
      }
    }, true);
  }

  function create(deps) {
    var banner = deps.banner;
    var cheer = deps.cheer;
    var nextBtn = deps.next;
    var audioCtx = null;
    var fallbackCelebration = null;

    var transport = createTransport(deps.soundOn);

    function ensureAudioCtx() {
      if (transport) return transport.ensureAudioCtx();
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
    bindTapToEndFade(transport);

    var celebration = null;
    if (window.QuestCelebration) {
      celebration = window.QuestCelebration.createController({
        banner: banner,
        soundOn: deps.soundOn,
        audioContext: ensureAudioCtx,
        unlock: transport
          ? function () { return transport.unlockAudio(); }
          : ensureAudioCtx,
        celebrationSong: transport ? {
          play: function () { return transport.playLookAgain(); },
          isPlaying: function () { return transport.lookAgainPlaying(); }
        } : null,
        reducedMotion: deps.reducedMotion,
        seed: 7
      });
    }

    function showBanner() {
      banner.hidden = false;
      banner.classList.add('show');
      // The cheer is never unhidden here: it stays empty and
      // hidden for every completion, as on the Solve pages —
      // the banner carries no text on this page.
      nextBtn.hidden = false;
      nextBtn.disabled = false;
      nextBtn.classList.add('show');
    }

    /* A completion whose landing completed the pattern is
     * the pattern celebration — the same opts shape the Solve
     * win path presents (patternPlay rides the ordinary
     * presentation; the celebration builds the pattern stage
     * from it). Ordinary completions pass null and present
     * exactly as they always have. */
    function present(patternCompletion) {
      showBanner();
      if (celebration) {
        celebration.present({ kind: 'ordinary', theme: deps.theme(),
          finalCelebration: true, ready: Promise.resolve(),
          patternPlay: patternCompletion || null });
        /* Look Again, the celebration song: the controller's
         * one shared trigger, called once for this completion
         * immediately after the presentation is staged —
         * the quest controllers call it from their win path
         * the same way. Fire-and-forget: nothing waits on it,
         * and a song that cannot start is skipped silently.
         * The presentation is a final celebration (above),
         * so the song is its only music — no synthesized
         * motif, no seasonal slot — exactly as in Solve. */
        if (celebration.playCelebrationSong) {
          celebration.playCelebrationSong();
        }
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

    /* The two songs this page can start, faded through the
     * transport's exported per-song surfaces (its internal
     * all-jingles sweep is not part of its public API). */
    function fadeSongs() {
      if (!transport) return;
      transport.fadeFindOutWhy();
      transport.fadeLookAgain();
    }

    /* The exit choke point's audio duty, exposed on its own:
     * pagehide stops the celebration's sound without touching
     * the presentation, exactly as the Solve controllers call
     * their controller's cancelAudio — and the jingles fade
     * with it, so nothing of this page sounds after it goes. */
    function cancelAudio() {
      if (celebration && celebration.cancelAudio) celebration.cancelAudio();
      fadeSongs();
    }

    function cancel() {
      if (celebration) celebration.cancel();
      if (fallbackCelebration) {
        fallbackCelebration.cancel();
        fallbackCelebration = null;
      }
      fadeSongs();
      banner.hidden = true;
      banner.classList.remove('show');
      cheer.hidden = true;
      nextBtn.hidden = true;
      nextBtn.disabled = true;
      nextBtn.classList.remove('show');
    }

    /* ---------- the shared jingles ----------
     * The opening song attempt for one encounter: the
     * transport scopes the claim to the exercise id, so the
     * song can sound once per encounter, and a deferred
     * attempt (context not yet running) stays the transport's
     * own bounded business, as on the Solve pages. */
    function playOpening(id) {
      if (!transport) return;
      transport.setJingleExercise(id);
      transport.playFindOutWhy();
    }
    /* The chant has begun: the opening song yields, the same
     * narration-begins fade Solve applies. */
    function fadeOpening() {
      if (transport) transport.fadeFindOutWhy();
    }
    /* Fetch and decode both songs ahead of their moments. */
    function warmJingles() {
      if (!transport) return;
      transport.warmFindOutWhy();
      transport.warmLookAgain();
    }

    return { present: present, cancel: cancel, cancelAudio: cancelAudio,
      playOpening: playOpening, fadeOpening: fadeOpening,
      warmJingles: warmJingles };
  }

  window.WordQuestCelebration = { create: create };
})();
