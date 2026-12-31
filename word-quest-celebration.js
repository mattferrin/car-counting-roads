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
 * quest-clip-preload.js IS loaded on this page (since
 * the 2026-12-30 truthful-sound build): it fetches and
 * decodes both songs from the page's first parse — the
 * twin quests' boot discipline — and the transport adopts
 * its context and its decoded song buffers, so the
 * opening song no longer races a cold fetch+decode at
 * the arrival. It also warms the two counting sprites;
 * that cost is the price of the adoption, paid on the
 * game list already. The transport's own warm remains
 * the fallback (warmJingles, called once at boot).
 *
 * The page's audio framing duties live here too, as the one
 * facade every Solve page's shape shares: the per-tap unlock
 * (the Solve controllers' pointerdown duty — the transport's
 * shared unlockAudio, never a bare context ensure: a context
 * nobody resumes stays suspended and every deferred attempt
 * on it dies inside its window), the narration-begins fade
 * (fadeMusic: when the chant or a response begins, EVERY song
 * yields — the transport's own rule for new narration, so a
 * Hear again replay interrupts the celebration song instead
 * of duetting with it), and the interrupt guard (once a
 * presentation's audio has been stopped — Hear again, mute,
 * pagehide — its celebration song can never (re)start for
 * that presentation: the celebration controller retries a
 * failed song attempt once, and the retry must not sing over
 * a chant the child asked to hear; present() re-arms it).
 *
 * Reserves, in the win sequence's own order: if the controller
 * is somehow absent, the illustrated CelebrationFallback
 * presents; if that is absent too, QuestCelebration's own
 * presentFallback; failing everything, the banner alone —
 * Next, with the stage — still celebrates, so a completion
 * can never strand the page. */
(function () {
  'use strict';

  /* Point the transport's once-per-exercise jingle claim
   * at an exercise scope. (Count Solve once scoped only
   * its arrival, through the opening song, so every later
   * exercise's celebration attempt read the arrival
   * exercise's spent claim and was refused in silence —
   * the missing celebration song of Matt's 2026-12-30
   * report; the commit contract now scopes at every
   * committed answer, on both Solve pages.) */
  function scopeJingle(transport, id) {
    if (transport && id) transport.setJingleExercise(id);
  }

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

  /* The shared celebration controller over the page's
   * banner, created exactly as the quest controllers create
   * theirs. The song hook's play is guarded by the caller's
   * interrupt latch (isInterrupted): once a presentation's
   * audio has been stopped, its song refuses to (re)start —
   * the celebration controller retries a failed song attempt
   * once, and the retry must not sing over a chant the child
   * asked to hear, or over the encounter Next advanced to. */
  function createController(deps, transport, ensureAudioCtx, isInterrupted) {
    if (!window.QuestCelebration) return null;
    return window.QuestCelebration.createController({
      banner: deps.banner,
      soundOn: deps.soundOn,
      audioContext: ensureAudioCtx,
      unlock: transport
        ? function () { return transport.unlockAudio(); }
        : ensureAudioCtx,
      celebrationSong: transport ? {
        play: function () {
          if (isInterrupted()) return null;
          return transport.playLookAgain();
        },
        isPlaying: function () { return transport.lookAgainPlaying(); }
      } : null,
      reducedMotion: deps.reducedMotion,
      seed: 7
    });
  }

  function create(deps) {
    var banner = deps.banner, cheer = deps.cheer, nextBtn = deps.next;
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
    /* The first tap anywhere is the page's audio unlock,
     * re-run on every tap — the Solve controllers'
     * pointerdown duty, through the transport's shared
     * unlock machinery, not a bare context ensure. */
    document.addEventListener('pointerdown', onTapUnlock);
    function onTapUnlock() {
      if (transport && transport.unlockAudio) {
        try { transport.unlockAudio(); } catch (e) { /* settles on its own */ }
        return;
      }
      ensureAudioCtx();
    }
    bindTapToEndFade(transport);
    /* The interrupt guard: latched when a presentation's
     * audio is stopped (cancelAudio / cancel), cleared
     * when the next presentation is staged (present).
     * While latched, the song's play surface refuses. */
    var songInterrupted = false;
    var celebration = createController(deps, transport, ensureAudioCtx,
      function () { return songInterrupted; });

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

    /* patternCompletion: the pattern celebration rides the
     * ordinary presentation; ordinary completions pass null.
     * opts.quietSong — an interrupted presentation (a press
     * cut the sequence; its sound owns the air): the song
     * latch is set, never cleared; the trigger never pulled. */
    function present(patternCompletion, opts) {
      songInterrupted = false; // a new presentation re-arms its song
      showBanner();
      if (celebration) {
        celebration.present({ kind: 'ordinary', theme: deps.theme(),
          finalCelebration: true, ready: Promise.resolve(),
          patternPlay: patternCompletion || null });
        if (opts && opts.quietSong) { songInterrupted = true; return; }
        /* Look Again, the celebration song: the controller's
         * one shared trigger, called once for this completion
         * immediately after the presentation is staged —
         * the quest controllers call it from their win path
         * the same way. Fire-and-forget: nothing waits on it,
         * and a song that cannot start is skipped silently.
         * The presentation is a final celebration (above),
         * so the song is its only music — no synthesized
         * motif, no seasonal slot — exactly as in Solve. */
        if (celebration.playCelebrationSong) celebration.playCelebrationSong();
        return;
      }
      var FB = window.CelebrationFallback;
      var QC = window.QuestCelebration;
      var presentFb = FB && FB.present ? function (opts) { return FB.present(document, opts); }
        : QC && QC.presentFallback ? function (opts) { return QC.presentFallback(document, opts); }
        : null;
      if (presentFb) {
        fallbackCelebration = presentFb({ banner: banner, before: null,
          achievement: null, theme: deps.theme(),
          still: deps.reducedMotion() });
      }
    }

    function scopeExercise(id) { scopeJingle(transport, id); }

    /* The two songs this page can start, faded through
     * the transport's exported per-song surfaces. */
    function fadeSongs() {
      if (!transport) return;
      transport.fadeFindOutWhy();
      transport.fadeLookAgain();
    }

    /* The exit choke point's audio duty, exposed on its
     * own: pagehide stops the celebration's sound without
     * touching the presentation, as the Solve controllers
     * call their cancelAudio — and the jingles fade too. */
    function cancelAudio() {
      songInterrupted = true;
      if (celebration && celebration.cancelAudio) celebration.cancelAudio();
      fadeSongs();
    }

    function cancel() {
      songInterrupted = true;
      if (celebration) celebration.cancel();
      if (fallbackCelebration) {
        fallbackCelebration.cancel();
        fallbackCelebration = null;
      }
      fadeSongs();
      banner.hidden = true; banner.classList.remove('show');
      cheer.hidden = true;
      nextBtn.hidden = true; nextBtn.disabled = true;
      nextBtn.classList.remove('show');
    }

    /* ---------- the shared jingles ----------
     * The opening song attempt for one encounter: the
     * transport scopes the claim to the exercise id, so
     * the song sounds once per encounter, and a deferred
     * attempt stays the transport's bounded business.
     * The handle is returned: the first-tap rescue
     * re-attempts an attempt that died in its window. */
    function playOpening(id) {
      if (!transport) return null;
      transport.setJingleExercise(id);
      return transport.playFindOutWhy();
    }
    /* The arrival attempt, still in flight: when the
     * rescue's re-attempt is refused because that attempt
     * is live, the rescue gates on this handle instead. */
    function openingAttempt() {
      if (!transport || !transport.findOutWhyAttempt) return null;
      return transport.findOutWhyAttempt();
    }
    function openingPlaying() {
      if (!transport || !transport.findOutWhyPlaying) return false;
      return transport.findOutWhyPlaying();
    }
    function songLoaded() {
      /* The sound judge's song probes (solve-sound-
       * judge.js): songLoaded settles the opening song's
       * load without playing or claiming it;
       * celebrationSongLoaded does the same for the
       * celebration song — the song a LATER exercise will
       * actually play (its win), and so the later
       * exercises' judged song; openingClock reports the
       * transport clock and whether the opening song is
       * actually sounding, so the judge can tell a playing
       * song from a suspended start. */
      if (!transport || !transport.findOutWhyLoaded) {
        return Promise.resolve(false);
      }
      return transport.findOutWhyLoaded();
    }
    function celebrationSongLoaded() {
      if (!transport || !transport.lookAgainLoaded) {
        return Promise.resolve(false);
      }
      return transport.lookAgainLoaded();
    }
    function openingClock() {
      if (!transport || !transport.audioClock) {
        return { state: 'none', currentTime: 0, sounding: false };
      }
      return transport.audioClock();
    }
    /* Narration has begun: EVERY song yields — the
     * transport's own rule (in Solve, new narration fades
     * the jingles wholesale). This page's port once faded
     * only the opening song, leaving the closing song
     * playing over a Hear again replay: the chant and the
     * song are different channels, and only this fade
     * joins them. fadeJingles, or the per-song fades. */
    function fadeMusic() {
      if (!transport) return;
      if (transport.fadeJingles) transport.fadeJingles();
      else fadeSongs();
    }
    /* Fetch and decode both songs ahead of their moments. */
    function warmJingles() {
      if (!transport) return;
      transport.warmFindOutWhy();
      transport.warmLookAgain();
    }

    return { present: present, cancel: cancel, cancelAudio: cancelAudio, scopeExercise: scopeExercise,
      playOpening: playOpening, openingAttempt: openingAttempt,
      openingPlaying: openingPlaying, songLoaded: songLoaded, celebrationSongLoaded: celebrationSongLoaded, openingClock: openingClock, fadeMusic: fadeMusic, warmJingles: warmJingles };
  }

  window.WordQuestCelebration = { create: create };
})();
