/* Quest Celebration — shared musical victory surprises for both quests.
 *
 * One compositional discovery system (primary actor + compatible
 * secondary prop + compatible dance + compatible musical motif +
 * stage), one dance vocabulary, one motif library, and one
 * celebration lifecycle coordinating mathematical narration,
 * victory accounting, pattern completion, collection fusion,
 * character performance and seasonal accents.
 *
 * Presentation only: this module never records a victory, never
 * touches problem generation, pattern eligibility or cadence, and
 * its randomness is a private seeded stream. A required presentation
 * reports a visible beat to the progression model. Starting another
 * exercise clears obsolete animation and scheduled audio.
 *
 * Audio: motifs schedule on the QUEST's existing AudioContext
 * (supplied by the quest, which owns gesture unlock / iOS
 * recovery). This module never creates a context of its own in
 * gameplay. The deterministic preview page is the one exception,
 * and it creates its context from an explicit tap.
 */
(function (root) {
  'use strict';

  /* ---------------- catalog ----------------
   * Curated compatibility, quality over quantity. Every secondary
   * carries a staging role so it behaves meaningfully: flame and
   * speed-puff trail behind, a flag is a destination, bubbles and
   * coins rise/emerge, sparkles burst, a glowing star glows
   * behind, a shell/heart/gem is a prop the actor plays to. */
  /* The actor table is bundle data now (theme-consistency
   * redesign, 2027-01-01): each world's bundle carries its own
   * actors (theme-bundle-cars.js / theme-bundle-mermaids.js)
   * and theme-bundle-shared.js the treasures at home in both;
   * ThemeRuntime tags each with its world, exactly the
   * membership this table used to declare inline. */
  /* Built lazily on first use, not at load: harness boots eval
   * this file in varying orders, and an empty table captured at
   * load would silently empty every celebration. */
  var ACTORS = null;
  function actors() {
    if (!ACTORS) {
      /* Node realm (suites require this file directly): pull the
       * bundle stack — it registers on the same root. Browser
       * pages load the bundles before this file. */
      if (!root.ThemeRuntime && typeof require === 'function') {
        try {
          require('./theme-bundle-cars.js');
          require('./theme-bundle-mermaids.js');
          require('./theme-bundle-shared.js');
          require('./theme-runtime.js');
        } catch (e) {}
      }
      ACTORS = root.ThemeRuntime ? root.ThemeRuntime.allActors() : [];
    }
    return ACTORS;
  }

  /* Dance vocabulary. `rhythm` is the musical family the dance
   * moves to; `beats` are the expressive accents (fractions of
   * the performance) the motif's strong notes land on. */
  var DANCES = {
    wheelie: { rhythm: 'rev', beats: [0, 0.38, 0.62, 0.84, 1] },
    launch: { rhythm: 'rising', beats: [0, 0.24, 0.5, 0.75, 1] },
    dash: { rhythm: 'driving', beats: [0, 0.25, 0.5, 0.68, 1] },
    bounce: { rhythm: 'hops', beats: [0, 0.28, 0.52, 0.76, 1] },
    hop: { rhythm: 'hops', beats: [0, 0.3, 0.55, 0.8, 1] },
    sway: { rhythm: 'alternating', beats: [0, 0.25, 0.5, 0.75, 1] },
    wiggle: { rhythm: 'alternating', beats: [0, 0.2, 0.4, 0.6, 0.8, 1] },
    spin: { rhythm: 'circular', beats: [0, 0.3, 0.55, 0.8, 1] },
    glide: { rhythm: 'gentle', beats: [0, 0.35, 0.65, 1] },
    leap: { rhythm: 'arc', beats: [0, 0.3, 0.55, 0.8, 1] },
    float: { rhythm: 'gentle', beats: [0, 0.33, 0.66, 1] },
    duet: { rhythm: 'call-response', beats: [0, 0.28, 0.52, 0.78, 1] }
  };

  /* Motif library: original miniature songs on a C-major
   * pentatonic ladder (degrees are ladder indices, so every
   * interval is consonant and every phrase resolves home).
   * notes: [degree, beat, lengthBeats]. cadence: chord degrees
   * sounded together at the landing. stepMs is the beat. */
  var LADDER = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
  var MOTIFS = [
    { id: 'playful-skip', personality: 'playful', rhythms: ['hops', 'alternating', 'driving'],
      base: 523.25, stepMs: 190, wave: 'triangle',
      notes: [[0, 0, 1], [2, 1, 1], [4, 2, 1], [2, 3, 1], [4, 4, 1], [5, 5, 1], [4, 6, 2]],
      cadence: [0, 2, 4] },
    { id: 'playful-answer', personality: 'playful', rhythms: ['call-response', 'alternating'],
      base: 523.25, stepMs: 210, wave: 'sine',
      notes: [[4, 0, 1], [2, 1, 1], [0, 2, 2], [2, 4, 1], [4, 5, 1], [5, 6, 2]],
      cadence: [0, 2, 4] },
    { id: 'bouncy-hops', personality: 'bouncy', rhythms: ['hops', 'rev'],
      base: 523.25, stepMs: 175, wave: 'triangle',
      notes: [[0, 0, 0.9], [0, 1, 0.9], [2, 2, 0.9], [2, 3, 0.9], [4, 4, 0.9], [5, 5, 0.9], [7, 6, 2]],
      cadence: [2, 4, 7] },
    { id: 'bouncy-boing', personality: 'bouncy', rhythms: ['hops', 'circular', 'alternating'],
      base: 493.88, stepMs: 185, wave: 'sine',
      notes: [[2, 0, 1], [5, 1, 1], [4, 2, 1], [5, 3, 1], [7, 4, 1], [5, 5, 1], [4, 6, 2]],
      cadence: [0, 2, 4] },
    { id: 'triumphant-climb', personality: 'triumphant', rhythms: ['rising', 'arc', 'rev'],
      base: 440, stepMs: 200, wave: 'triangle',
      notes: [[0, 0, 1], [2, 1, 1], [4, 2, 1], [5, 3, 1], [7, 4, 2], [5, 6, 1], [7, 7, 2]],
      cadence: [0, 2, 4, 7] },
    { id: 'triumphant-banner', personality: 'triumphant', rhythms: ['driving', 'call-response'],
      base: 523.25, stepMs: 200, wave: 'triangle',
      notes: [[4, 0, 1], [4, 1, 0.5], [4, 1.5, 0.5], [5, 2, 1], [7, 3, 2], [5, 5, 1], [4, 6, 2]],
      cadence: [0, 2, 4] },
    { id: 'gentle-drift', personality: 'gentle', rhythms: ['gentle', 'arc'],
      base: 523.25, stepMs: 240, wave: 'sine',
      notes: [[4, 0, 1.5], [5, 1.5, 0.5], [4, 2, 1.5], [2, 3.5, 0.5], [4, 4, 1.5], [5, 5.5, 0.5], [7, 6, 3]],
      cadence: [0, 2, 4] },
    { id: 'gentle-lullaby', personality: 'gentle', rhythms: ['gentle', 'alternating'],
      base: 587.33, stepMs: 230, wave: 'sine',
      notes: [[5, 0, 1.5], [4, 1.5, 1], [5, 2.5, 0.5], [4, 3, 1.5], [2, 4.5, 1], [4, 5.5, 0.5], [2, 6, 3]],
      cadence: [0, 2, 4] },
    { id: 'adventurous-launch', personality: 'adventurous', rhythms: ['rising', 'driving'],
      base: 392, stepMs: 180, wave: 'triangle',
      notes: [[0, 0, 0.75], [1, 0.75, 0.75], [2, 1.5, 0.75], [3, 2.25, 0.75], [4, 3, 1], [5, 4, 1], [7, 5, 2]],
      cadence: [0, 2, 4, 7] },
    { id: 'adventurous-trail', personality: 'adventurous', rhythms: ['driving', 'rev', 'arc'],
      base: 440, stepMs: 195, wave: 'triangle',
      notes: [[0, 0, 1], [3, 1, 1], [2, 2, 1], [4, 3, 1], [3, 4, 1], [5, 5, 1], [4, 6, 2]],
      cadence: [0, 2, 4] },
    { id: 'magical-sparkle', personality: 'magical', rhythms: ['circular', 'gentle'],
      base: 523.25, stepMs: 200, wave: 'sine',
      notes: [[7, 0, 1], [5, 1, 1], [4, 2, 1], [5, 3, 1], [7, 4, 1], [9, 5, 1], [7, 6, 2]],
      cadence: [2, 4, 7] },
    { id: 'magical-chime', personality: 'magical', rhythms: ['call-response', 'circular', 'arc'],
      base: 523.25, stepMs: 210, wave: 'sine',
      notes: [[9, 0, 1.5], [7, 1.5, 1], [9, 2.5, 0.5], [7, 3, 1.5], [5, 4.5, 1], [7, 5.5, 0.5], [9, 6, 2.5]],
      cadence: [2, 4, 7, 9] }
  ];

  /* The world a celebration paints for: the caller's declared
   * world when it is one, otherwise the resolver's verdict for
   * this page — never a silent cars for an undeclared world
   * (theme-consistency redesign). */
  function resolvedTheme(opts) {
    var t = opts && opts.theme;
    if (t === 'mermaids' || t === 'cars') return t;
    var rt = root.ThemeRuntime;
    return rt && rt.theme() ? rt.theme() : 'cars';
  }
  function actorById(id) {
    var all = actors();
    for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
    return null;
  }
  function motifById(id) {
    for (var i = 0; i < MOTIFS.length; i++) if (MOTIFS[i].id === id) return MOTIFS[i];
    return null;
  }
  function actorsForTheme(theme) {
    return actors().filter(function (a) { return a.theme === theme || a.theme === 'both'; });
  }
  function motifsFor(dance, personalities) {
    var rhythm = DANCES[dance] && DANCES[dance].rhythm;
    var pool = MOTIFS.filter(function (m) { return m.rhythms.indexOf(rhythm) !== -1; });
    var preferred = pool.filter(function (m) {
      return !personalities || personalities.indexOf(m.personality) !== -1;
    });
    return preferred.length ? preferred : pool;
  }
  function motifBeats(motif) {
    var end = 0;
    motif.notes.forEach(function (n) { end = Math.max(end, n[1] + n[2]); });
    return end + 1; /* the landing chord gets its own beat */
  }
  /* Duration experiment: phrases land in the ~2.5-3s window so
   * the math can be appreciated, by normalizing each motif's
   * beat to its phrase length — coherent tempo, not a stretched
   * tail or idle hold. Dance duration derives from the same
   * value, so movement and music stay synchronized. */
  function motifStepMs(motif) {
    var index = MOTIFS.indexOf(motif);
    var target = 2520 + (Math.max(0, index) % 5) * 110;
    return target / motifBeats(motif);
  }
  function motifDurationMs(motif) {
    return Math.round(motifBeats(motif) * motifStepMs(motif));
  }
  /* When the last scheduled note (cadence tail included) has
   * actually finished ringing — the true end of the motif. */
  function motifEndMs(motif) {
    var end = 0;
    motifEvents(motif).forEach(function (ev) {
      end = Math.max(end, ev.atMs + ev.durMs);
    });
    return end;
  }
  function degreeFreq(motif, degree) {
    return motif.base * Math.pow(2, LADDER[degree] / 12);
  }
  /* Pure event list — the same schedule the audio player uses,
   * so tests and offline renders hear exactly what the game
   * plays, aligned to the dance beats. */
  function motifEvents(motif) {
    var step = motifStepMs(motif);
    var events = motif.notes.map(function (n) {
      return { freq: degreeFreq(motif, n[0]), atMs: Math.round(n[1] * step),
        durMs: Math.round(n[2] * step * 1.15), kind: 'note' };
    });
    var landAt = Math.round((motifBeats(motif) - 1) * step);
    motif.cadence.forEach(function (d, i) {
      events.push({ freq: degreeFreq(motif, d), atMs: landAt + i * 45,
        durMs: 750, kind: 'cadence' });
    });
    return events;
  }

  /* Every supported actor x secondary x dance composition —
   * the preview fixture enumerates exactly this list. */
  function allCompositions() {
    var out = [];
    actors().forEach(function (actor) {
      actor.secondaries.forEach(function (sec) {
        actor.dances.forEach(function (dance) {
          out.push({ actor: actor.id, theme: actor.theme, secondary: sec.art,
            role: sec.role, dance: dance,
            motifs: motifsFor(dance, actor.personalities).map(function (m) { return m.id; }) });
        });
      });
    });
    return out;
  }

  /* ---------------- controlled randomness ----------------
   * Private seeded stream (mulberry32): celebration draws can
   * never perturb problem generation, cadence or pattern draws.
   * Shuffled actor bag per theme + recent-history exclusion for
   * secondary/dance/motif, so variety is substantial and no
   * identical combination repeats while alternatives remain. */
  function seededRandom(seed) {
    var s = (seed >>> 0) || 0x9e3779b9;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var FIRST_DELIGHT = {
    cars: { actor: 'truck', secondary: 'worlds/speed-puff', dance: 'wheelie' },
    mermaids: { actor: 'dolphin', secondary: 'worlds/water', dance: 'leap' }
  };

  function createSelector(options) {
    options = options || {};
    var rand = options.rand || seededRandom(
      options.seed != null ? options.seed : (Date.now() % 2147483647));
    var bags = {};       /* theme -> shuffled actor ids */
    var recent = { actor: [], secondary: [], dance: [], motif: [], combo: [] };
    var seenTheme = {};

    function shuffle(list) {
      var a = list.slice();
      for (var i = a.length - 1; i > 0; i--) {
        var j = Math.floor(rand() * (i + 1));
        var t = a[i]; a[i] = a[j]; a[j] = t;
      }
      return a;
    }
    function pick(list, recentList, keyOf) {
      var fresh = list.filter(function (item) {
        return recentList.indexOf(keyOf(item)) === -1;
      });
      var pool = fresh.length ? fresh : list;
      return pool[Math.floor(rand() * pool.length)];
    }
    function remember(list, value, cap) {
      list.push(value);
      while (list.length > cap) list.shift();
    }

    function next(theme, opts) {
      opts = opts || {};
      theme = resolvedTheme({ theme: theme });
      var actor, secondary, dance;
      if (!seenTheme[theme] && !opts.skipFirstDelight) {
        /* A particularly delightful discovery, early — the
         * preserved original stunts lead each theme. */
        var first = FIRST_DELIGHT[theme];
        actor = actorById(first.actor);
        secondary = actor.secondaries.filter(function (s) {
          return s.art === first.secondary;
        })[0];
        dance = first.dance;
        /* The rest of the bag follows without an immediate repeat
         * of the opening stunt's actor. */
        bags[theme] = shuffle(actorsForTheme(theme)
          .map(function (a) { return a.id; })
          .filter(function (id) { return id !== actor.id; }));
      } else {
        if (!bags[theme] || !bags[theme].length) {
          bags[theme] = shuffle(actorsForTheme(theme).map(function (a) { return a.id; }));
          /* A fresh bag never opens with the actor just seen. */
          if (bags[theme].length > 1 &&
              bags[theme][0] === recent.actor[recent.actor.length - 1]) {
            bags[theme].push(bags[theme].shift());
          }
        }
        actor = actorById(bags[theme].shift());
        secondary = pick(actor.secondaries, recent.secondary, function (s) { return s.art; });
        dance = pick(actor.dances, recent.dance, function (d) { return d; });
      }
      seenTheme[theme] = true;
      var motifPool = motifsFor(dance, actor.personalities);
      if (opts.personality) {
        var wanted = motifPool.filter(function (m) { return m.personality === opts.personality; });
        if (wanted.length) motifPool = wanted;
      }
      var motif = pick(motifPool, recent.motif, function (m) { return m.id; });
      var combo = actor.id + '|' + secondary.art + '|' + dance + '|' + motif.id;
      remember(recent.actor, actor.id, 3);
      remember(recent.secondary, secondary.art, 3);
      remember(recent.dance, dance, 2);
      remember(recent.motif, motif.id, 3);
      remember(recent.combo, combo, 8);
      return { actor: actor.id, theme: theme, secondary: secondary.art,
        role: secondary.role, dance: dance, motif: motif.id,
        personality: motif.personality, combo: combo,
        durationMs: motifDurationMs(motif) };
    }
    /* Motif-only draw for the pattern stage: triumphant/magical
     * personalities, recent-history exclusion, without consuming
     * an actor from the bag or the first-delight stunt. */
    function nextMotif(personalities) {
      var pool = MOTIFS.filter(function (m) {
        return !personalities ||
          personalities.indexOf(m.personality) !== -1;
      });
      var motif = pick(pool, recent.motif, function (m) { return m.id; });
      remember(recent.motif, motif.id, 3);
      return motif;
    }
    return { next: next, nextMotif: nextMotif, recent: recent,
      /* Record an externally-shown composition (theme switch)
       * so the next draw does not immediately repeat it. */
      note: function (composition) {
        remember(recent.actor, composition.actor, 3);
        remember(recent.secondary, composition.secondary, 3);
        remember(recent.dance, composition.dance, 2);
        remember(recent.motif, composition.motif, 3);
        remember(recent.combo, composition.combo, 8);
      } };
  }

  /* ---------------- celebration lifecycle ----------------
   * The authoritative sequence both quests report into:
   *   math -> narration -> accounting -> collection ->
   *   performance -> continuation (ready throughout once the
   *   banner shows; decorative beats never gate it).
   * Seasonal layers and other observers consult this instead of
   * independently deciding when to celebrate. */
  var lifecycle = {
    generation: 0,
    phase: 'idle',
    kind: null,
    begin: function (kind) {
      this.generation++;
      this.kind = kind || 'ordinary';
      this.phase = 'math';
      return this.generation;
    },
    mark: function (phase, generation) {
      if (generation != null && generation !== this.generation) return false;
      this.phase = phase;
      if (root.document && root.document.body) {
        root.document.body.dataset.celebrationPhase = phase;
      }
      return true;
    },
    isCurrent: function (generation) { return generation === this.generation; },
    cancel: function () {
      this.generation++;
      this.phase = 'idle';
      this.kind = null;
      if (root.document && root.document.body) {
        root.document.body.dataset.celebrationPhase = 'idle';
      }
    }
  };

  /* Guaranteed seasonal-music slot. When a holiday pack is
   * active — on the holiday itself included — its music always
   * gets its own deliberate moment in the lifecycle, sequenced
   * AFTER the victory motif (and after Super's chest cheer),
   * never overlapping narration, Power music or the motif, and
   * never suppressed by the random celebration system. Future
   * holidays plug into the same slot by registering
   * { name, icons, notes, stepMs }; no rotation/scheduling
   * architecture lives here. Mute and rapid continuation still
   * cancel audio — the guarantee holds within a normal
   * completion, it never traps the child.
   * The one exception is a FINAL exercise celebration
   * (opts.finalCelebration): there the celebration song is the
   * celebration's only music, so the slot is never scheduled
   * (scheduleSeasonal refuses); the seasonal visual accent —
   * the stage glow — still marks the season. */
  var seasonalAccent = null;
  const seasonalStops = new Set();
  function setSeasonalAccent(accent) {
    if (seasonalAccent === accent) return;
    seasonalAccent = accent || null;
    seasonalStops.forEach(stop => stop());
  }
  function getSeasonalAccent() { return seasonalAccent; }

  /* ---------------- Look Again: the celebration song ----------------
   * One shared hook for the celebration song (audio/look-again.mp3,
   * transported by quest-audio.js under its own per-exercise
   * claim). The quest controllers wire the transport in through
   * the createController hooks (celebrationSong: { play,
   * isPlaying }) and call the controller's playCelebrationSong()
   * once, from the live-win celebration path (showVictory),
   * immediately after the presentation is staged. Inverse-pair
   * exercises are ordinary controller exercises and finish
   * through this same path (their compare display is a
   * progression hook, not a celebration of its own); any future
   * celebration finish that bypasses showVictory calls that
   * same single method — there is no second trigger.
   *
   * Sequencing, by construction: a presentation the quests
   * mark as a final exercise celebration (opts.finalCelebration,
   * set only on the live-win path) has the song as its ONLY
   * music — the synthesized victory motif does not play and
   * the seasonal-music slot is not scheduled — and the attempt
   * fires at the performance start, with the dance, after the
   * victory narration (which always precedes present()). The
   * pattern stage is no exception: at a pattern final
   * celebration no motif is scheduled there either, the
   * attempt fires at the pattern performance start, the
   * pattern units and tokens beat-dance to the song, and
   * done() holds until the song has ended as well as the
   * performance, so the stage never settles to Next-only
   * mid-song. The ordinary stage is under the same gate —
   * one shared finishFinalDone for both stages — and on
   * both, a first attempt that never starts is retried at
   * the performance end, before done() (never at it), with
   * done() holding for the retried song too, so no song can
   * start over a presentation that has already settled.
   * Non-final pattern presentations (milestones,
   * replays) keep their motif and seasonal sequencing, and
   * there — as at the art-failure fallback beat and any
   * non-final presentation — a song attempt, if one is made
   * at all, fires at done().
   * The song can never overlap narration or a move jingle (a
   * move jingle has ended before the win sequence begins, and
   * the transport additionally refuses to start while any
   * tracked sound is playing). Nothing waits on the song: the
   * attempt is fire-and-forget from the win path, a song that
   * cannot start (sound off, context down, asset missing,
   * slot already claimed for this exercise) is skipped
   * silently — a final celebration whose song cannot start
   * is a silent visual performance, never a motif fallback —
   * and continuation, muting, hiding or a new presentation
   * ends it through the transport's usual fades.
   *
   * Beat dance: the song's beat is ~585ms (~103 BPM). While —
   * and only while — the song is actually sounding, the stage
   * actor and prop sway together on a shared 1170ms cycle (two
   * beats per full sway, a direction switch on every beat),
   * started at the moment playback begins, so every dancer
   * shares one duration and one start and flips in unison.
   * On the pattern stage the same class drives the pattern
   * units and tokens on the identical cycle, with the stage
   * builder's per-unit stagger delays overridden so the whole
   * pattern flips together on the beat.
   * When the song does not play, the dance keeps exactly the
   * timing it has today; reduced motion never beat-dances. */
  var LOOK_AGAIN_BEAT_MS = 585;
  var LOOK_AGAIN_CYCLE_MS = 1170;

  /* ---------------- audio scheduling ----------------
   * Schedules a motif on a supplied context. Returns a handle
   * whose cancel() silences notes already scheduled against the
   * audio clock (gain ramp + stop), so rapid continuation,
   * muting or hiding the page never leaves music behind. */
  function scheduleMotif(ctx, motif, opts) {
    opts = opts || {};
    var nodes = [];
    var cancelled = false;
    if (!ctx || typeof ctx.createOscillator !== 'function') {
      return { cancel: function () {}, scheduled: 0 };
    }
    var t0 = ctx.currentTime + (opts.delayMs || 0) / 1000 + 0.02;
    var master = null;
    try {
      master = ctx.createGain();
      master.gain.setValueAtTime(opts.volume != null ? opts.volume : 0.09, t0);
      master.connect(ctx.destination);
    } catch (e) { master = null; }
    function note(freq, atMs, durMs, wave, vol) {
      var start = t0 + atMs / 1000;
      var dur = Math.max(0.08, durMs / 1000);
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(vol, start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain);
      gain.connect(master || ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.05);
      nodes.push({ osc: osc, gain: gain });
    }
    try {
      motifEvents(motif).forEach(function (ev) {
        note(ev.freq, ev.atMs, ev.durMs, motif.wave,
          ev.kind === 'cadence' ? 0.55 : 0.8);
      });
    } catch (e) { /* audio failure never blocks gameplay */ }
    return {
      scheduled: nodes.length,
      cancel: function () {
        if (cancelled) return;
        cancelled = true;
        var now = ctx.currentTime;
        nodes.forEach(function (n) {
          try {
            n.gain.gain.cancelScheduledValues(now);
            n.gain.gain.setValueAtTime(Math.max(0.0001, n.gain.gain.value || 0.0001), now);
            n.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
          } catch (e) {}
          try { n.osc.stop(now + 0.07); } catch (e) {}
        });
        if (master) {
          try {
            master.gain.cancelScheduledValues(now);
            master.gain.setValueAtTime(0.0001, now + 0.06);
          } catch (e) {}
        }
      }
    };
  }

  /* Schedule a plain note sequence (the seasonal jingle) with
   * the same cancellation contract as scheduleMotif. */
  function scheduleSequence(ctx, notes, stepMs, opts) {
    opts = opts || {};
    var nodes = [];
    var cancelled = false;
    if (!ctx || typeof ctx.createOscillator !== 'function') {
      return { cancel: function () {}, scheduled: 0 };
    }
    var step = stepMs || 160;
    var t0 = ctx.currentTime + (opts.delayMs || 0) / 1000 + 0.02;
    try {
      notes.forEach(function (freq, i) {
        if (!freq) return;
        var start = t0 + i * step / 1000;
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = opts.wave || 'triangle';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(opts.volume || 0.07, start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.26);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.3);
        nodes.push({ osc: osc, gain: gain });
      });
    } catch (e) { /* audio failure never blocks gameplay */ }
    return {
      scheduled: nodes.length,
      cancel: function () {
        if (cancelled) return;
        cancelled = true;
        var now = ctx.currentTime;
        nodes.forEach(function (n) {
          try {
            n.gain.gain.cancelScheduledValues(now);
            n.gain.gain.setValueAtTime(0.0001, now + 0.05);
          } catch (e) {}
          try { n.osc.stop(now + 0.07); } catch (e) {}
        });
      }
    };
  }
  function seasonalDurationMs(accent) {
    return accent && accent.notes
      ? Math.round(accent.notes.length * (accent.stepMs || 160)) : 0;
  }

  /* ---------------- integrated framing ----------------
   * One framing plan per completion. The focal composition is
   * the solved equation (or the Power lesson conclusion), the
   * banner with its collection/stage, and the continuation
   * choices; the completed board follows in the same viewport
   * as far as it fits. Scroll the smallest useful distance,
   * never fight a deliberate user scroll, and only offer a
   * downward cue when the choices genuinely sit below the fold
   * after framing. All inputs are document coordinates. */
  function planFraming(input) {
    var vh = input.viewportH || 0;
    var scrollY = input.scrollY || 0;
    var margin = 8;
    /* The fixed All-games / down-cue pills own the bottom ~66px
     * of the viewport: bottom-aligning 8px from the edge parks
     * the choice row underneath them. Reserve pill clearance. */
    var bottomMargin = 76;
    if (!vh || input.focalTop == null || input.focalBottom == null) {
      return { mode: 'unmeasured', scrollTo: null, downCue: false,
        boardPartial: false };
    }
    var choicesBottom = input.choicesBottom != null
      ? input.choicesBottom : input.focalBottom;
    var boardBottom = input.boardBottom != null
      ? input.boardBottom : input.focalBottom;
    if (input.userScrolled) {
      return { mode: 'user-scroll', scrollTo: null,
        downCue: choicesBottom > scrollY + vh - bottomMargin,
        boardPartial: boardBottom > scrollY + vh - margin };
    }
    var avail = vh - margin - bottomMargin;
    var height = input.focalBottom - input.focalTop;
    var dest;
    var mode;
    if (height <= avail) {
      /* Whole composition fits: move only enough to include it. */
      var lo = input.focalBottom - vh + bottomMargin;
      var hi = input.focalTop - margin;
      dest = Math.max(0, Math.min(Math.max(scrollY, lo), Math.max(0, hi)));
      mode = boardBottom - input.focalTop <= avail ? 'fit' : 'board-partial';
    } else {
      /* Too tall for one viewport: the focal top (journey banner
       * above the equation, or the Power lesson) leads; if that
       * would strand the choices below the fold, bottom-align
       * instead so stage + choices are seen and the focal top
       * still peeks from the top. */
      dest = Math.max(0, input.focalTop - margin);
      if (choicesBottom > dest + vh - bottomMargin) {
        dest = Math.max(0, input.focalBottom - vh + bottomMargin);
        mode = 'choices-below';
      } else {
        mode = 'board-partial';
      }
    }
    return { mode: mode,
      scrollTo: Math.abs(dest - scrollY) > 4 ? Math.round(dest) : null,
      downCue: choicesBottom > dest + vh - bottomMargin,
      boardPartial: boardBottom > dest + vh - margin };
  }

  /* ---------------- celebration scroll guarantee ----------------
   * Matt, 2026-12-30: every time the celebration animation
   * plays, the view scrolls so the celebration is visible
   * and the continue button is obvious. This helper is the
   * guarantee's one mechanism: the two commit doors call it
   * exactly once per presentation, at the commit —
   * SolveParty.celebrateCommitted on the Solve subject
   * pages (Count, Word, Shapes) and WinSequence's
   * presentRequired on the math quests (Addition,
   * Cancellation) — with the page's banner (the
   * celebration's home: the stage is placed inside it) and
   * its Next button. The span framed is the union of the
   * two boxes: on every Solve surface Next is a child of
   * the banner, so the union is the banner's own box; the
   * union is computed anyway, so a surface whose Next ever
   * steps out of the banner is still framed whole.
   *
   * Unlike the integrated framing (frameComposition,
   * above), this guarantee does not defer to a recent user
   * scroll and does not aim at a wider focal composition:
   * it fires once, at the presentation, and never again
   * for that presentation, so it cannot fight the player's
   * own scrolling during the celebration — it simply
   * ensures the celebration never begins off-screen. The
   * only no-ops are when the span is already fully in view
   * (measured here, cheaply) and when it cannot be
   * measured at all (a banner not laid out has no box to
   * frame). Margins match planFraming's: 8px at the top,
   * and the fixed bottom pills' ~76px reserved at the
   * bottom, so Next never lands underneath them. A span
   * taller than one viewport cannot all fit: it is
   * bottom-aligned, so Next stands clear of the pills
   * with the celebration stage riding directly above it.
   * Reduced motion jumps instantly; otherwise the scroll
   * is smooth, like every framing scroll in this module.
   * Returns true when a scroll was issued. */
  /* The framed span: the union of the banner's box and
   * Next's, or null when the banner has no layout box. */
  function celebrationSpan(banner, next) {
    var b = banner.getBoundingClientRect();
    if (!b.height) return null;
    var top = b.top, bottom = b.bottom;
    if (next && next.getBoundingClientRect) {
      var n = next.getBoundingClientRect();
      if (n.height) {
        if (n.top < top) top = n.top;
        if (n.bottom > bottom) bottom = n.bottom;
      }
    }
    return { top: top, bottom: bottom };
  }
  function scrollToCelebration(banner, next, reducedMotion) {
    if (!banner || !banner.getBoundingClientRect) return false;
    var doc = banner.ownerDocument;
    var win = doc && doc.defaultView;
    if (!win || !win.innerHeight ||
        typeof win.scrollTo !== 'function') return false;
    var span = celebrationSpan(banner, next);
    if (!span) return false;
    var vh = win.visualViewport ? win.visualViewport.height
      : win.innerHeight;
    var margin = 8, pillClearance = 76;
    if (span.top >= margin && span.bottom <= vh - pillClearance) {
      return false;
    }
    var scrollY = win.scrollY || 0;
    var spanTop = span.top + scrollY, spanBottom = span.bottom + scrollY;
    var dest;
    if (spanBottom - spanTop <= vh - margin - pillClearance) {
      /* The whole span fits: move the smallest distance
       * that brings it fully into view. */
      var lo = spanBottom - vh + pillClearance;
      var hi = spanTop - margin;
      dest = Math.max(0, Math.min(Math.max(scrollY, lo),
        Math.max(0, hi)));
    } else {
      dest = Math.max(0, spanBottom - vh + pillClearance);
    }
    dest = Math.round(dest);
    if (Math.abs(dest - scrollY) < 1) return false;
    var reduced = false;
    try {
      reduced = !!(typeof reducedMotion === 'function'
        ? reducedMotion() : reducedMotion);
    } catch (e) { /* the reader is a courtesy; default smooth */ }
    try {
      win.scrollTo({ top: dest, behavior: reduced ? 'auto' : 'smooth' });
    } catch (e) { win.scrollTo(0, dest); }
    return true;
  }

  /* Compact truthful echo of the solved quantity, in the game's
   * established grouping vocabulary (100/50/10/5/1 tiles), for
   * viewports where the real board cannot fully fit beside the
   * celebration. Never a second board: one line, answer only. */
  function mathEchoModel(math) {
    if (!math || !isFinite(math.answer)) return null;
    var answer = Math.max(0, Math.round(math.answer));
    var tiles = [];
    var rest = answer;
    [100, 50, 10, 5, 1].forEach(function (d) {
      while (rest >= d) { tiles.push(d); rest -= d; }
    });
    return { a: math.a, b: math.b, op: math.op || '+', answer: answer,
      tiles: tiles, roundTen: answer > 0 && answer % 10 === 0,
      hundreds: Math.floor(answer / 100),
      tens: Math.floor(answer % 100 / 10), ones: answer % 10 };
  }
  function buildMathEcho(doc, math) {
    var model = mathEchoModel(math);
    if (!model) return null;
    /* Denomination badges only: the main equation already states
     * the problem and answer, so no duplicate equation or written
     * breakdown rides along. */
    var echo = doc.createElement('div');
    echo.className = 'qc-math-echo' + (model.roundTen ? ' qc-round-ten' : '');
    echo.setAttribute('aria-hidden', 'true');
    echo.dataset.answer = model.answer;
    var tiles = doc.createElement('span');
    tiles.className = 'qc-echo-tiles';
    model.tiles.forEach(function (d) {
      var t = doc.createElement('span');
      t.className = 'qc-echo-tile qc-echo-' + d;
      t.textContent = d;
      tiles.appendChild(t);
    });
    if (!model.tiles.length) {
      var z = doc.createElement('span');
      z.className = 'qc-echo-tile qc-echo-0';
      z.textContent = '0';
      tiles.appendChild(z);
    }
    echo.appendChild(tiles);
    return echo;
  }
  /* ---------------- the Sing control ----------------
   * The ONE song control (Matt, approved 2026-12-31): the
   * Speak kid with musical notes instead of speech marks,
   * offered by every surface that owns a song — the pattern
   * visit, the finished boards (inverse pair, Power lesson)
   * and the celebration itself. One component, one seat
   * (seatSing: the right cluster, immediately before Next),
   * two faces driven by the song's REAL state through the
   * owner's facade (opts.song: playing / start / stop) —
   * never by tap bookkeeping:
   *   singing (the STOP face — the same kid wearing a solid
   *     stop square where the notes were, the label reading
   *     Stop, a gentle pulse on the icon): the song is
   *     really playing; a tap stops it. The face must say
   *     "this stops it" to a child who cannot read — filled
   *     vs outline notes did not (Matt's device,
   *     2027-01-01: the singing face still read as Sing),
   *     so the singing face differs in SHAPE, not just fill.
   *   quiet (outline notes, the label reading Sing): a tap
   *     plays the song from the top — restart is always
   *     from the top; a start that fails leaves this face
   *     standing, so the control never wears a stop face
   *     over silence.
   * PRESENCE (Matt, 2027-01-01, the two-silences rule):
   * the control stands in EVERY sound state but one.
   * Under the parent's HARD silence (opts.hardMuted —
   * the Parental settings "Allow sound" choice) it is
   * ABSENT (.qc-sing-absent), like every noise
   * affordance. Under the kid's SOFT mute or a FAILED
   * verdict (opts.muted) it stands in its MUTED face —
   * the quiet icon dimmed flat, the label still Sing —
   * and a tap runs the owner's unmute door (opts.unmute:
   * the same unmute/recovery the sound icon performs):
   * a soft mute lifts globally and the song starts from
   * the top; a failed verdict retries, and the song
   * starts if the state heals inside the judgement
   * window. It never pretends: no heal, no song, and the
   * muted face stands. opts.active() is the owner's
   * standing gate (the visit stands, the presentation
   * stands); absence is a class, never the hidden
   * attribute, so an owner's own parking (the Power
   * pill's title-row park) composes with it instead of
   * fighting it. The face re-derives on a light poll
   * while the button is connected — the same poll
   * discipline the framing gate keeps — and on every
   * tap; singRefresh() lets an owner re-derive on demand.
   * The invitation pulse is a declared property of the two
   * lesson-completion seats only: a seat built with
   * invite:true may call singInvite() at the completion
   * moment for ONE gentle pulse; any other seat's
   * singInvite() is inert, and a press settles a standing
   * invitation. What a press DOES stays each surface's own,
   * behind the facade: start is the surface's fresh start
   * (a new claim, position zero), stop its own fade. One
   * press behaviour IS the component's own, on every
   * surface: a start first stops the owner's speech
   * (opts.stopSpeech, where the owner has a speech door) —
   * Sing and Hear again cancel each other (Matt,
   * 2027-01-01), so the song never starts over a sounding
   * question; the mirror direction (a Hear again replay
   * fading the songs) is the speech side's own begin duty,
   * through the celebration binding's fadeMusic. */
  function singIconHtml() {
    var LT = root.LittleTreasures;
    return LT && LT.has && LT.has('controls/sing-quiet')
      ? LT.html('controls/sing-quiet', 'qc-sing-icon') : '';
  }
  function buildSing(doc, opts) {
    opts = opts || {};
    var song = opts.song || {};
    var btn = doc.createElement('button');
    btn.type = 'button';
    btn.className = (opts.className ? opts.className + ' ' : '') + 'qc-sing';
    btn.innerHTML = singIconHtml() + '<span class="qc-sing-label">Sing</span>';
    var labelEl = btn.querySelector('.qc-sing-label');
    function probe(fn) {
      try { return !!fn(); } catch (e) { return false; }
    }
    /* A start preempts the owner's speech (Matt, 2027-01-01:
     * Sing and Hear again cancel each other — the song a
     * child asks for never starts over a sounding question,
     * exactly as a Hear again replay fades the songs through
     * the celebration binding's fadeMusic). The stop rides
     * the owner's own relay (opts.stopSpeech: the page's one
     * speech stopper), the same relay shape as the unmute
     * door; a surface with no speech door (the arithmetic
     * lesson seats) passes none and starts as before, and a
     * stop with nothing sounding is the owner's no-op.
     * Every start runs through here — the direct press and
     * the muted press's armed start alike — so no start
     * path can skip the preemption. */
    function startSong() {
      if (opts.stopSpeech) {
        try { opts.stopSpeech(); } catch (e) { /* the stop never breaks the start */ }
      }
      if (song.start) song.start();
    }
    var pendingStartUntil = 0;
    /* A muted tap armed a start (pendingStartUntil):
     * if the state healed inside the window, sing from
     * the top; if the window lapses unhealed, the arm
     * drops — the muted face was the honest outcome.
     * Takes and returns the face state refresh derived. */
    function settlePendingStart(s) {
      if (!pendingStartUntil || s.absent) return s;
      if (s.singing) { pendingStartUntil = 0; return s; }
      if (!s.muted && Date.now() <= pendingStartUntil) {
        pendingStartUntil = 0;
        startSong();
        s.singing = probe(function () {
          return song.playing && song.playing();
        });
        s.muted = !s.singing &&
          probe(function () { return opts.muted && opts.muted(); });
        return s;
      }
      if (Date.now() > pendingStartUntil) pendingStartUntil = 0;
      return s;
    }
    function refresh() {
      var absentNow =
        probe(function () { return opts.hardMuted && opts.hardMuted(); }) ||
        (opts.active ? !probe(function () { return opts.active(); }) : false);
      btn.classList.toggle('qc-sing-absent', absentNow);
      var singing = !absentNow &&
        probe(function () { return song.playing && song.playing(); });
      var mutedNow = !absentNow && !singing &&
        probe(function () { return opts.muted && opts.muted(); });
      var settled = settlePendingStart(
        { absent: absentNow, singing: singing, muted: mutedNow });
      singing = settled.singing;
      mutedNow = settled.muted;
      btn.dataset.singFace = singing ? 'singing'
        : mutedNow ? 'muted' : 'quiet';
      btn.classList.toggle('qc-sing-singing', singing);
      btn.classList.toggle('qc-sing-muted', mutedNow);
      var use = btn.querySelector('use');
      if (use) use.setAttribute('href',
        singing ? '#lt-controls-sing-stop' : '#lt-controls-sing-quiet');
      if (labelEl) labelEl.textContent = singing ? 'Stop' : 'Sing';
      btn.setAttribute('aria-label',
        singing ? 'Stop the song' : (opts.ariaLabel || 'Play the song'));
    }
    var inviteTimer = null;
    function singInvite() {
      if (!opts.invite) return;
      btn.classList.add('qc-sing-inviting');
      if (inviteTimer) root.clearTimeout(inviteTimer);
      inviteTimer = root.setTimeout(function () {
        inviteTimer = null;
        btn.classList.remove('qc-sing-inviting');
      }, 1700);
    }
    btn.singInvite = singInvite;
    btn.singRefresh = refresh;
    function onSingClick() {
      if (btn.classList.contains('qc-sing-absent')) return;
      btn.classList.remove('qc-sing-inviting');
      if (probe(function () { return song.playing && song.playing(); })) {
        pendingStartUntil = 0;
        if (song.stop) song.stop();
      } else if (probe(function () { return opts.muted && opts.muted(); })) {
        /* The muted tap: run the owner's unmute door —
         * the sound icon's own path — and arm the start;
         * refresh() sings if the state heals in window. */
        if (opts.unmute) opts.unmute();
        pendingStartUntil = Date.now() + 4000;
      } else startSong();
      refresh();
    }
    btn.addEventListener('click', onSingClick);
    refresh();
    var wasConnected = false;
    function pollTick() {
      if (btn.isConnected) wasConnected = true;
      else if (wasConnected) {
        root.clearInterval(poll);
        poll = null;
        return;
      }
      refresh();
    }
    var poll = root.setInterval(pollTick, 150);
    /* The poll is page-lifetime UI refresh; in a Node host
     * (the test harnesses) it must not keep the process
     * alive on its own — the guarded unref the transport's
     * own timers use (quest-audio.js). Inert in browsers,
     * where setInterval returns a number. */
    if (poll && typeof poll.unref === 'function') poll.unref();
    return btn;
  }
  /* The seat (the layout rule, Matt 2026-12-31): in every
   * control row the go-forward control is rightmost and
   * biggest, and the replay sits in the right cluster
   * immediately BEFORE it — the first of the row's two
   * actions. (The retired Speak seat placed its pill AFTER
   * Next; Sing's seat is that seat mirrored to the rule's
   * side.) The button precedes the Next the child actually
   * sees: the banner's ordinary Next, except while a review
   * standing is pending on the arithmetic pages — there the
   * review Next is the standing forward control, and the
   * seat placed for its celebration precedes it. (The
   * review element rides at the banner's end from birth on
   * every page, hidden outside its standing; anchoring on
   * its mere presence seated the Sing AFTER the ordinary
   * Next on every subject party — the flipped row, device
   * report 2027-01-02.) The caller's fallback parent serves
   * when the banner holds no Next of its own. */
  function seatSing(doc, button, fallbackParent) {
    var banner = doc.getElementById('celebrate-banner');
    var reviewNext = doc.getElementById('review-next');
    var plainNext = doc.getElementById('new-mystery');
    function inBanner(el) {
      return !!(el && banner && el.parentElement === banner);
    }
    /* A review is pending while its Next stands unhidden
     * (the ready beat) and through the waiting beat before
     * it, which the body's review classes mark — the seat
     * is placed during the celebration, for the standing
     * that follows it. */
    var reviewStanding = inBanner(reviewNext) &&
      (!reviewNext.hidden || !!(doc.body &&
        (doc.body.classList.contains('quest-review-waiting') ||
         doc.body.classList.contains('quest-review-ready'))));
    var next = reviewStanding ? reviewNext
      : inBanner(plainNext) ? plainNext
      : inBanner(reviewNext) ? reviewNext : null;
    if (next) { next.before(button); return banner; }
    if (fallbackParent) {
      fallbackParent.appendChild(button);
      return fallbackParent;
    }
    return null;
  }
  /* ---------------- stage rendering ---------------- */
  var _bundles = root.ThemeBundles || {};
  var _carsSymTens = (_bundles.cars && _bundles.cars.symTens) || {};
  var _mermaidsSymOnes = (_bundles.mermaids && _bundles.mermaids.symOnes) || {};
  var TRUCK = '<svg viewBox="0 0 90 60" width="90" height="60" focusable="false" aria-hidden="true">' +
    '<use href="#' + _carsSymTens.id + '" x="2" y="0" width="86" height="51"></use>' +
    '<path d="M24 44 H66" stroke="#433257" stroke-width="8"></path>' +
    '<circle cx="24" cy="44" r="14" fill="#212934" stroke="#654f69" stroke-width="3"></circle>' +
    '<circle cx="66" cy="44" r="14" fill="#212934" stroke="#654f69" stroke-width="3"></circle>' +
    '<circle cx="24" cy="44" r="5" fill="#c7dcf8"></circle>' +
    '<circle cx="66" cy="44" r="5" fill="#c7dcf8"></circle></svg>';
  var MERMAID = '<svg viewBox="0 0 460 266" width="104" height="60" focusable="false" aria-hidden="true">' +
    '<use href="#' + _mermaidsSymOnes.id + '"></use></svg>';

  /* Registry membership is not proof of artwork (see
   * elementArtResolves in the controller): prefer the
   * registry's actual-availability check when it offers one. */
  function ltArtAvailable(LT, name) {
    if (!LT) return false;
    return LT.available ? LT.available(name) : !!(LT.has && LT.has(name));
  }
  function actorHtml(actor) {
    if (actor.art === 'truck') return TRUCK;
    if (actor.art === 'mermaid') return MERMAID;
    var LT = root.LittleTreasures;
    return ltArtAvailable(LT, actor.art) ? LT.html(actor.art, 'qc-actor-icon') : '';
  }
  function propHtml(art) {
    var LT = root.LittleTreasures;
    return ltArtAvailable(LT, art) ? LT.html(art, 'qc-prop-icon') : '';
  }

  /* Build (but do not start) a stage for a composition. The
   * caller adds .qc-playing when the lifecycle reaches the
   * performance beat, so animation and music share one start. */
  function buildStage(doc, composition, opts) {
    opts = opts || {};
    var actor = actorById(composition.actor);
    var stage = doc.createElement('div');
    stage.className = 'qc-stage difference-stage qc-theme-' + composition.theme +
      ' qc-kind-' + (actor ? actor.kind : 'sky') +
      (opts.still ? ' qc-still difference-stage--still' : '');
    stage.dataset.discovery = composition.dance;
    stage.dataset.composition = composition.combo ||
      [composition.actor, composition.secondary, composition.dance, composition.motif].join('|');
    stage.dataset.actor = composition.actor;
    stage.dataset.secondary = composition.secondary;
    stage.dataset.dance = composition.dance;
    stage.dataset.motif = composition.motif;
    stage.setAttribute('aria-hidden', 'true');
    stage.style.setProperty('--qc-dur', (composition.durationMs || 1600) + 'ms');

    var prop = doc.createElement('span');
    prop.className = 'qc-prop qc-role-' + composition.role;
    prop.innerHTML = '<span class="qc-prop-inner">' + propHtml(composition.secondary) + '</span>';

    var actorEl = doc.createElement('span');
    actorEl.className = 'qc-actor difference-actor';
    actorEl.innerHTML = '<span class="qc-actor-inner qc-dance-' + composition.dance + '">' +
      actorHtml(actor) + '</span>';

    /* Seasonal particles ride inside the stage, in time with
     * the performance, instead of a separate snowfall. */
    if (opts.accentIcons && opts.accentIcons.length && !opts.still) {
      /* Shuffled per celebration: eight different seasonal
       * icons ride the stage, never an alternating pair. */
      var accentPool = opts.accentIcons.slice();
      for (var k = accentPool.length - 1; k > 0; k--) {
        var j = Math.floor(Math.random() * (k + 1));
        var tmp = accentPool[k]; accentPool[k] = accentPool[j]; accentPool[j] = tmp;
      }
      for (var i = 0; i < 8; i++) {
        var flake = doc.createElement('span');
        flake.className = 'qc-accent-flake';
        flake.style.left = (6 + i * 12) + '%';
        flake.style.animationDelay = (i * 0.14) + 's';
        flake.innerHTML = propHtml(accentPool[i % accentPool.length]);
        stage.appendChild(flake);
      }
    }
    /* Achievement component: the actual earned stamp (truthful,
     * never randomized) rides with the performance; on pattern
     * completion the actual repeating units replay rhythmically
     * across the stage. Presentation only — no ledger events. */
    var achievement = opts.achievement || null;
    if (achievement && achievement.stamp) {
      var STAMP_ART = { star: 'victories/star', regroup: 'victories/regroup',
        chest: 'victories/chest', hundred: 'victories/hundred',
        power: 'victories/power', transfer: 'victories/transfer',
        shell: 'victories/shell', pattern: 'victories/pattern',
        outward: 'victories/outward', inverse: 'victories/inverse' };
      stage.dataset.achievementStamp = achievement.stamp;
      if (achievement.completion && achievement.completion.core) {
        stage.dataset.achievementCore =
          achievement.completion.core.join(',');
        var units = doc.createElement('span');
        units.className = 'qc-achievement-units';
        for (var u = 0; u < 3; u++) {
          var unit = doc.createElement('span');
          unit.className = 'qc-achievement-unit';
          unit.style.animationDelay = (u * 0.45) + 's';
          achievement.completion.core.forEach(function (stamp, i) {
            var tok = doc.createElement('span');
            tok.className = 'qc-achievement-token';
            tok.dataset.stamp = stamp;
            tok.style.animationDelay = (u * 0.45 + i * 0.12) + 's';
            tok.innerHTML = propHtml(STAMP_ART[stamp] || STAMP_ART.star);
            unit.appendChild(tok);
          });
          units.appendChild(unit);
        }
        stage.appendChild(units);
      } else {
        var carried = doc.createElement('span');
        carried.className = 'qc-achievement-stamp';
        carried.dataset.stamp = achievement.stamp;
        carried.innerHTML = propHtml(
          STAMP_ART[achievement.stamp] || STAMP_ART.star);
        stage.appendChild(carried);
      }
    }
    stage.appendChild(prop);
    stage.appendChild(actorEl);
    return stage;
  }

  /* The pattern stage: the separate celebration display where
   * the PATTERN ITSELF is the actor, in both phases — discovery
   * (the first two complete units, recognized but unpaid: no
   * ghost examples, no plus, no rosette) and completion (three
   * units, ghost examples still ghosted on a generated
   * completion, rosette as the final beat). The actual units
   * dance rhythmically centre-stage with the performance's
   * music — the motif, or at a final celebration the
   * celebration song, to whose beat they then dance — no
   * character, no prop backdrop competing (that is what "focus
   * only on the pattern" means; the stage itself absolutely
   * still happens). Seasonal particles ride subdued.
   * Presentation only. */
  var STAMP_ART_ALL = { star: 'victories/star',
    regroup: 'victories/regroup', chest: 'victories/chest',
    hundred: 'victories/hundred', power: 'victories/power',
    transfer: 'victories/transfer', shell: 'victories/shell',
    pattern: 'victories/pattern', outward: 'victories/outward',
    inverse: 'victories/inverse' };
  function buildPatternStage(doc, achievement, opts) {
    opts = opts || {};
    var completion = achievement && achievement.completion;
    var discovery = !completion && achievement && achievement.discovery;
    var subject = completion || discovery;
    var phase = completion ? 'completion' : 'discovery';
    var core = (subject && subject.core) || [];
    var unitCount = completion ? 3 : 2;
    var cells = unitCount * core.length + (completion ? 1 : 0);
    var stage = doc.createElement('div');
    stage.className = 'qc-stage qc-pattern-stage qc-pattern-' + phase +
      (cells >= 13 ? ' qc-pattern-cells-13'
        : cells >= 9 ? ' qc-pattern-cells-9' : '') +
      ' qc-theme-' + resolvedTheme(opts) +
      (opts.still ? ' qc-still' : '');
    stage.dataset.patternStage = 'true';
    stage.dataset.patternPhase = phase;
    stage.dataset.achievementCore = core.join(',');
    stage.dataset.completionKind = completion ? completion.kind : '';
    stage.dataset.cells = String(cells);
    if (achievement && achievement.stamp) {
      stage.dataset.achievementStamp = achievement.stamp;
    }
    stage.dataset.motif = opts.motif || '';
    stage.setAttribute('aria-hidden', 'true');
    stage.style.setProperty('--qc-dur',
      (opts.durationMs || 2600) + 'ms');
    if (opts.accentIcons && opts.accentIcons.length && !opts.still) {
      var pool = opts.accentIcons.slice();
      for (var k = pool.length - 1; k > 0; k--) {
        var j = Math.floor(Math.random() * (k + 1));
        var tmp = pool[k]; pool[k] = pool[j]; pool[j] = tmp;
      }
      for (var i = 0; i < 6; i++) {
        var flake = doc.createElement('span');
        flake.className = 'qc-accent-flake qc-accent-subdued';
        flake.style.left = (8 + i * 16) + '%';
        flake.style.animationDelay = (i * 0.18) + 's';
        flake.innerHTML = propHtml(pool[i % pool.length]);
        stage.appendChild(flake);
      }
    }
    /* The individual earned stamp rides in its own left medallion
     * zone in both phases — the win that formed/completed the
     * pattern is part of the achievement, never overlapping the
     * units (they shift right when the medallion is present). */
    if (achievement && achievement.stamp) {
      var medallion = doc.createElement('span');
      medallion.className = 'qc-achievement-stamp';
      medallion.dataset.stamp = achievement.stamp;
      medallion.innerHTML = propHtml(
        STAMP_ART_ALL[achievement.stamp] || STAMP_ART_ALL.star);
      stage.appendChild(medallion);
    }
    var units = doc.createElement('span');
    units.className = 'qc-pattern-units';
    for (var u = 0; u < unitCount; u++) {
      var ghost = completion && completion.kind === 'invitation' && u < 2;
      var unit = doc.createElement('span');
      unit.className = 'qc-pattern-unit' + (ghost ? ' qc-pattern-ghost' : '');
      unit.style.animationDelay = (u * 0.45) + 's';
      core.forEach(function (stamp, idx) {
        var tok = doc.createElement('span');
        tok.className = 'qc-pattern-token';
        tok.dataset.stamp = stamp;
        tok.style.animationDelay = (u * 0.45 + idx * 0.14) + 's';
        tok.innerHTML = propHtml(STAMP_ART_ALL[stamp] || STAMP_ART_ALL.star);
        unit.appendChild(tok);
      });
      units.appendChild(unit);
    }
    if (completion) {
      var plus = doc.createElement('span');
      plus.className = 'qc-pattern-plus';
      plus.textContent = '+';
      units.appendChild(plus);
      var rosette = doc.createElement('span');
      rosette.className = 'qc-pattern-token qc-pattern-rosette';
      rosette.dataset.stamp = 'pattern';
      rosette.style.animationDelay = '1.5s';
      rosette.innerHTML = propHtml(STAMP_ART_ALL.pattern);
      units.appendChild(rosette);
    }
    stage.appendChild(units);
    return stage;
  }

  /* The Pattern Play completion stage: the completed icon
   * pattern, whole — its unit repeated the number of times
   * she completed it — as the dancing subject of the win
   * celebration display (Matt, 2026-12-25 17:49: "instead of
   * the truck it's supposed to be the pattern dancing in the
   * display"). The tokens are her chosen icons at their
   * Little Treasures paths; the units, dance and beat
   * machinery are the pattern stage's own (shared classes),
   * so the performance reads exactly like a stamp-pattern
   * completion's — only the subject differs. No medallion
   * and no rosette ride the stage: the win's stamp is
   * accounted in the shelf beat, and the pattern emblem is
   * flown to the rewards as the completion's bonus, not
   * staged twice. */
  function buildPatternPlayStage(doc, patternPlay, opts) {
    opts = opts || {};
    var core = (patternPlay && patternPlay.core) || [];
    var reps = (patternPlay && patternPlay.reps) || 1;
    var cells = core.length * reps;
    var stage = doc.createElement('div');
    stage.className = 'qc-stage qc-pattern-stage qc-pattern-play-stage' +
      (cells >= 13 ? ' qc-pattern-cells-13'
        : cells >= 9 ? ' qc-pattern-cells-9' : '') +
      ' qc-theme-' + resolvedTheme(opts) +
      (opts.still ? ' qc-still' : '');
    stage.dataset.patternPlay = 'true';
    stage.dataset.patternPlayCore = core.join(',');
    stage.dataset.patternPlayReps = String(reps);
    stage.dataset.patternPlayPath = (patternPlay && patternPlay.path) || '';
    stage.dataset.motif = opts.motif || '';
    stage.setAttribute('aria-hidden', 'true');
    stage.style.setProperty('--qc-dur',
      (opts.durationMs || 2600) + 'ms');
    var units = doc.createElement('span');
    units.className = 'qc-pattern-units';
    for (var u = 0; u < reps; u++) {
      var unit = doc.createElement('span');
      unit.className = 'qc-pattern-unit';
      unit.style.animationDelay = (u * 0.45) + 's';
      core.forEach(function (icon, idx) {
        var tok = doc.createElement('span');
        tok.className = 'qc-pattern-token';
        tok.dataset.icon = icon;
        tok.style.animationDelay = (u * 0.45 + idx * 0.14) + 's';
        /* Never a blank dancer: a seasonal icon whose lazy
         * sprite subset is not in the document (pack still
         * loading, failed, or the season turned since the icon
         * was placed) would leave an empty space in the dancing
         * pattern — the element keeps the true icon in
         * dataset.icon and wears the reserve fallback artwork
         * (the smiling star) until the real art can render. */
        tok.innerHTML = propHtml(icon) || fallbackSvg('star', 'qc-prop-icon');
        unit.appendChild(tok);
      });
      units.appendChild(unit);
    }
    stage.appendChild(units);
    return stage;
  }


  /* ---------------- emergency fallback stage ----------------
   * The reserve copy of the shared celebration fallback, used
   * only when celebration-fallback.js itself failed to load.
   * The canonical implementation lives in that file (full stamp
   * artwork); this reserve keeps an illustrated, truthful stage
   * — smiling star / pattern rosette / treasure chest artwork
   * inlined from the same Little Treasures sources, the earned
   * stamp named in the nonvisible (screen-reader-only) label
   * and dataset, the pattern sequence spelled out — never a
   * text-only, emoji or blank stage, and never visible
   * celebratory prose: celebrations are entirely nonverbal. */
  var FALLBACK_ART = {"star":{"viewBox":"0 0 64 64","body":"<defs><linearGradient id=\"g\" x1=\".18\" y1=\"0\" x2=\".84\" y2=\"1\" gradientUnits=\"objectBoundingBox\"><stop stop-color=\"#fff6b7\"/><stop offset=\".55\" stop-color=\"#ffc647\"/><stop offset=\"1\" stop-color=\"#ed8d1a\"/></linearGradient></defs><path d=\"M32 6 C34 6 35.1 7.8 36.6 11.2 L42.4 23.2 55.8 25.1 C61.3 25.9 61.9 29.9 57.8 33.7 L48 43 50.5 56.1 C51.5 61.1 47.9 63 43.4 60.5 L32 54.1 20.6 60.5 C16.1 63 12.5 61.1 13.5 56.1 L16 43 6.2 33.7 C2.1 29.9 2.7 25.9 8.2 25.1 L21.6 23.2 27.4 11.2 C28.9 7.8 30 6 32 6Z\" transform=\"translate(0 -2) scale(1 .96)\" fill=\"url(#g)\" stroke=\"#955015\" stroke-width=\"2.7\" stroke-linejoin=\"round\"/><path d=\"M12 29 25 27 31 14\" fill=\"none\" stroke=\"#fffce0\" stroke-width=\"3.4\" stroke-linecap=\"round\" opacity=\".93\"/><path d=\"M20 52 32 46 44 52\" fill=\"none\" stroke=\"#df8b23\" stroke-width=\"2.3\" stroke-linecap=\"round\" opacity=\".65\"/><ellipse cx=\"24.9\" cy=\"35\" rx=\"4.05\" ry=\"5.05\" fill=\"#623421\"/><ellipse cx=\"39.1\" cy=\"35\" rx=\"4.05\" ry=\"5.05\" fill=\"#623421\"/><ellipse cx=\"23.6\" cy=\"33.3\" rx=\"1.5\" ry=\"1.7\" fill=\"#fff9df\"/><ellipse cx=\"37.8\" cy=\"33.3\" rx=\"1.5\" ry=\"1.7\" fill=\"#fff9df\"/><circle cx=\"26.5\" cy=\"37\" r=\".65\" fill=\"#ffcb86\"/><circle cx=\"40.7\" cy=\"37\" r=\".65\" fill=\"#ffcb86\"/><ellipse cx=\"19.3\" cy=\"41\" rx=\"3.5\" ry=\"2\" fill=\"#f58b76\" opacity=\".79\"/><ellipse cx=\"44.7\" cy=\"41\" rx=\"3.5\" ry=\"2\" fill=\"#f58b76\" opacity=\".79\"/><path d=\"M28.2 42 Q32 46.7 35.8 42\" fill=\"none\" stroke=\"#733b22\" stroke-width=\"2.35\" stroke-linecap=\"round\"/><path d=\"M16 27 24 25\" stroke=\"#fffdf0\" stroke-width=\"1.6\" stroke-linecap=\"round\" opacity=\".55\"/>"},"pattern":{"viewBox":"0 0 64 64","body":"<defs><linearGradient id=\"teal\" x1=\"0.15\" y1=\"0\" x2=\"0.85\" y2=\"1\"><stop offset=\"0\" stop-color=\"#b7fbef\"/><stop offset=\"0.5\" stop-color=\"#47cab8\"/><stop offset=\"1\" stop-color=\"#258d98\"/></linearGradient><linearGradient id=\"amber\" x1=\"0.15\" y1=\"0\" x2=\"0.85\" y2=\"1\"><stop offset=\"0\" stop-color=\"#fff3b1\"/><stop offset=\"0.5\" stop-color=\"#ffc75d\"/><stop offset=\"1\" stop-color=\"#dd8f38\"/></linearGradient><linearGradient id=\"center\" x1=\"0.15\" y1=\"0\" x2=\"0.85\" y2=\"1\"><stop offset=\"0\" stop-color=\"#fff9da\"/><stop offset=\"0.65\" stop-color=\"#f6d278\"/><stop offset=\"1\" stop-color=\"#d99a41\"/></linearGradient></defs><g transform=\"rotate(0 32 32)\"><path d=\"M32 32 C24 25 21 19 24 12 Q27 6 32 3 Q37 6 40 12 C43 19 40 25 32 32Z\" fill=\"url(#teal)\" stroke=\"#176d75\" stroke-width=\"1.8\" stroke-linejoin=\"round\"/><path d=\"M27 14Q28 10 32 7\" fill=\"none\" stroke=\"#fff7d9\" stroke-opacity=\".85\" stroke-width=\"2\" stroke-linecap=\"round\"/></g><g transform=\"rotate(60 32 32)\"><path d=\"M32 32 C24 25 21 19 24 12 Q27 6 32 3 Q37 6 40 12 C43 19 40 25 32 32Z\" fill=\"url(#amber)\" stroke=\"#9b6328\" stroke-width=\"1.8\" stroke-linejoin=\"round\"/><path d=\"M27 14Q28 10 32 7\" fill=\"none\" stroke=\"#fff7d9\" stroke-opacity=\".85\" stroke-width=\"2\" stroke-linecap=\"round\"/></g><g transform=\"rotate(120 32 32)\"><path d=\"M32 32 C24 25 21 19 24 12 Q27 6 32 3 Q37 6 40 12 C43 19 40 25 32 32Z\" fill=\"url(#teal)\" stroke=\"#176d75\" stroke-width=\"1.8\" stroke-linejoin=\"round\"/><path d=\"M27 14Q28 10 32 7\" fill=\"none\" stroke=\"#fff7d9\" stroke-opacity=\".85\" stroke-width=\"2\" stroke-linecap=\"round\"/></g><g transform=\"rotate(180 32 32)\"><path d=\"M32 32 C24 25 21 19 24 12 Q27 6 32 3 Q37 6 40 12 C43 19 40 25 32 32Z\" fill=\"url(#amber)\" stroke=\"#9b6328\" stroke-width=\"1.8\" stroke-linejoin=\"round\"/><path d=\"M27 14Q28 10 32 7\" fill=\"none\" stroke=\"#fff7d9\" stroke-opacity=\".85\" stroke-width=\"2\" stroke-linecap=\"round\"/></g><g transform=\"rotate(240 32 32)\"><path d=\"M32 32 C24 25 21 19 24 12 Q27 6 32 3 Q37 6 40 12 C43 19 40 25 32 32Z\" fill=\"url(#teal)\" stroke=\"#176d75\" stroke-width=\"1.8\" stroke-linejoin=\"round\"/><path d=\"M27 14Q28 10 32 7\" fill=\"none\" stroke=\"#fff7d9\" stroke-opacity=\".85\" stroke-width=\"2\" stroke-linecap=\"round\"/></g><g transform=\"rotate(300 32 32)\"><path d=\"M32 32 C24 25 21 19 24 12 Q27 6 32 3 Q37 6 40 12 C43 19 40 25 32 32Z\" fill=\"url(#amber)\" stroke=\"#9b6328\" stroke-width=\"1.8\" stroke-linejoin=\"round\"/><path d=\"M27 14Q28 10 32 7\" fill=\"none\" stroke=\"#fff7d9\" stroke-opacity=\".85\" stroke-width=\"2\" stroke-linecap=\"round\"/></g><circle cx=\"32\" cy=\"32\" r=\"13.8\" fill=\"url(#center)\" stroke=\"#825a35\" stroke-width=\"2\"/><circle cx=\"32\" cy=\"32\" r=\"10.8\" fill=\"none\" stroke=\"#fff8dd\" stroke-width=\"1.5\"/><path d=\"M25.8 32.4 30.1 36.7 38.8 27.5\" fill=\"none\" stroke=\"#256c65\" stroke-width=\"3.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>"},"chest":{"viewBox":"0 0 64 64","body":"<defs><linearGradient id=\"wood\" x1=\".18\" y1=\"0\" x2=\".84\" y2=\"1\" gradientUnits=\"objectBoundingBox\"><stop stop-color=\"#d28a50\"/><stop offset=\".55\" stop-color=\"#9f4d35\"/><stop offset=\"1\" stop-color=\"#733329\"/></linearGradient><linearGradient id=\"gold\" x1=\".18\" y1=\"0\" x2=\".84\" y2=\"1\" gradientUnits=\"objectBoundingBox\"><stop stop-color=\"#fff4a2\"/><stop offset=\".55\" stop-color=\"#fbc34d\"/><stop offset=\"1\" stop-color=\"#d7841e\"/></linearGradient></defs><path d=\"M5 31Q5 11 20 10H44Q59 11 59 31L57 51Q56 56 51 57H13Q8 56 7 51Z\" fill=\"url(#wood)\" stroke=\"#542e2d\" stroke-width=\"2.8\"/><path d=\"M6 30H58V35H6Z\" fill=\"url(#gold)\" stroke=\"#8a4c21\" stroke-width=\"1.6\"/><path d=\"M14 14 20 11V56H14ZM44 11 50 14V56H44Z\" fill=\"url(#gold)\" stroke=\"#8a4c21\" stroke-width=\"1.6\"/><path d=\"M9 47H55\" stroke=\"#6c392b\" stroke-width=\"1.7\" opacity=\".7\"/><path d=\"M9 25Q10 15 20 15H43Q53 15 55 23\" fill=\"none\" stroke=\"#ffe1a2\" stroke-width=\"2.1\" stroke-linecap=\"round\"/><rect x=\"24\" y=\"28\" width=\"16\" height=\"19\" rx=\"5\" fill=\"url(#gold)\" stroke=\"#8a4c21\" stroke-width=\"2\"/><circle cx=\"32\" cy=\"35\" r=\"2.8\" fill=\"#5d3628\"/><path d=\"M32 37V41\" stroke=\"#5d3628\" stroke-width=\"2.6\" stroke-linecap=\"round\"/><path d=\"M28 31H35\" stroke=\"#fff9cf\" stroke-width=\"1.8\" stroke-linecap=\"round\"/><circle cx=\"17\" cy=\"49\" r=\"1.7\" fill=\"#fff0a4\"/><circle cx=\"47\" cy=\"49\" r=\"1.7\" fill=\"#fff0a4\"/>"}};
  var fallbackInstance = 0;
  function fallbackSvg(name, className) {
    var art = FALLBACK_ART[name] || FALLBACK_ART.star;
    fallbackInstance++;
    var suffix = '-qf' + fallbackInstance;
    var body = art.body
      .replace(/id="([^"]+)"/g, 'id="$1' + suffix + '"')
      .replace(/url\(#([^)]+)\)/g, 'url(#$1' + suffix + ')')
      .replace(/href="#([^"]+)"/g, 'href="#$1' + suffix + '"');
    return '<svg class="' + (className || '') + '" viewBox="' +
      art.viewBox + '" aria-hidden="true" focusable="false">' +
      body + '</svg>';
  }
  function buildFallbackStage(doc, opts) {
    opts = opts || {};
    /* One source (Phase B dedupe, 2026-12-25): when the canonical
     * builder loaded, this reserve DELEGATES to it — the stage is
     * built by celebration-fallback.js alone, exactly as
     * presentFallbackBeat already preferred. The reserve body
     * below runs only when celebration-fallback.js itself failed
     * to load, the one case delegation cannot cover; it is a
     * reduced emergency variant (three artworks, the pattern
     * spelled out in the label), not a second full copy. */
    var FB = root.CelebrationFallback;
    if (FB && FB.build) return FB.build(doc, opts);
    var achievement = opts.achievement || null;
    var pattern = achievement &&
      (achievement.completion || achievement.discovery);
    var subject = pattern &&
      (achievement.completion || achievement.discovery);
    var el = doc.createElement('div');
    /* Sink resolution (Phase B, 2026-12-25; the canonical builder
     * in celebration-fallback.js resolves through its STAMP_ART
     * the same way): only stamps this reserve can actually draw
     * (FALLBACK_ART keys) are named in dataset, data-stamp
     * attributes or the label; an unknown stamp names nothing and
     * unknown pattern core entries are dropped, so no
     * caller-supplied string reaches the markup unresolved. */
    var stamp = achievement && FALLBACK_ART[achievement.stamp]
      ? achievement.stamp : null;
    var core = [];
    if (subject && Array.isArray(subject.core)) {
      core = subject.core.filter(function (s) {
        return !!FALLBACK_ART[s];
      });
    }
    var wide = false;
    if (pattern) {
      var coreLen = core.length;
      wide = (achievement.completion ? 3 : 2) * coreLen +
        (achievement.completion ? 1 : 0) + (stamp ? 1 : 0) > 6;
    }
    el.className = 'qc-stage qc-static-fallback qc-fallback-celebration' +
      ' qc-theme-' + resolvedTheme(opts) +
      (wide ? ' qc-fallback-wide' : '') +
      (opts.still ? ' qc-fallback-still qc-still' : '');
    el.setAttribute('role', 'status');
    el.dataset.fallbackCelebration = 'true';
    el.dataset.fallbackReserve = 'true';
    if (stamp) {
      el.dataset.achievementStamp = stamp;
    }
    var label;
    var html = '<span class="qc-fallback-art">';
    if (pattern) {
      el.dataset.patternPhase = achievement.completion
        ? 'completion' : 'discovery';
      el.dataset.achievementCore = core.join(',');
      label = (achievement.completion
        ? 'Pattern complete! ' : 'Pattern discovered! ') +
        core.join(' \u00b7 ');
      if (stamp) {
        html += '<span class="qc-fallback-stamp" data-stamp="' +
          stamp + '">' +
          fallbackSvg(stamp === 'chest' ? 'chest' : 'star',
            'qc-fallback-icon') + '</span>';
      }
      var reps = achievement.completion ? 3 : 2;
      for (var u = 0; u < reps; u++) {
        html += '<span class="qc-fallback-unit">';
        core.forEach(function (entry, i) {
          html += '<span class="qc-fallback-token" data-stamp="' +
            entry + '" style="animation-delay:' +
            (u * 0.45 + i * 0.12).toFixed(2) + 's">' +
            fallbackSvg('star', 'qc-fallback-icon') + '</span>';
        });
        html += '</span>';
      }
      if (achievement.completion) {
        html += '<span class="qc-fallback-plus" aria-hidden="true">+</span>' +
          '<span class="qc-fallback-token" data-stamp="pattern" ' +
          'style="animation-delay:1.50s">' +
          fallbackSvg('pattern', 'qc-fallback-icon') + '</span>';
      }
    } else if (stamp) {
      label = 'You earned a ' + stamp + ' stamp!';
      html += '<span class="qc-fallback-stamp" data-stamp="' +
        stamp + '">' +
        fallbackSvg(stamp === 'chest' ? 'chest'
          : stamp === 'pattern' ? 'pattern' : 'star',
          'qc-fallback-icon') + '</span>';
    } else {
      el.dataset.achievementStamp = '';
      label = 'You did it!';
      html += '<span class="qc-fallback-stamp qc-fallback-neutral">' +
        fallbackSvg('star', 'qc-fallback-icon') + '</span>';
    }
    html += '</span><span class="qc-fallback-label">' + label + '</span>';
    el.innerHTML = html;
    return el;
  }
  /* Present a fallback stage with the same receipt contract as
   * CelebrationFallback.present: resolve 'fallback' only after
   * a foreground beat, 'cancelled' (with the element removed)
   * when cancel() runs first. */
  function presentFallbackStage(doc, opts) {
    opts = opts || {};
    var win = (doc && doc.defaultView) || root;
    var el = buildFallbackStage(doc, opts);
    var banner = opts.banner;
    if (banner) {
      if (opts.before && opts.before.parentNode === banner) {
        banner.insertBefore(el, opts.before);
      } else {
        banner.appendChild(el);
      }
    }
    try {
      var rect = el.getBoundingClientRect();
      var viewH = win.innerHeight || 0;
      if (rect && rect.height > 0 && viewH &&
          (rect.bottom <= 0 || rect.top >= viewH)) {
        el.classList.add('qc-fallback-in-view');
      }
    } catch (e) {}
    var settled = false;
    var timer = null;
    var resolvePromise;
    var promise = new Promise(function (resolve) {
      resolvePromise = resolve;
    });
    function cleanup() {
      if (timer) { win.clearTimeout(timer); timer = null; }
      if (doc) doc.removeEventListener('visibilitychange', onVisibility);
    }
    function finish(status) {
      if (settled) return;
      settled = true;
      cleanup();
      resolvePromise(status);
    }
    function startHold() {
      if (settled || !doc || doc.hidden) return;
      if (timer) win.clearTimeout(timer);
      timer = win.setTimeout(function () {
        timer = null;
        finish('fallback');
      }, opts.holdMs != null ? opts.holdMs : 500);
    }
    function onVisibility() {
      if (!doc) return;
      if (doc.hidden) {
        if (timer) { win.clearTimeout(timer); timer = null; }
      } else {
        startHold();
      }
    }
    if (doc) doc.addEventListener('visibilitychange', onVisibility);
    startHold();
    return {
      element: el,
      promise: promise,
      cancel: function () {
        if (el.parentNode) el.parentNode.removeChild(el);
        finish('cancelled');
      }
    };
  }

  /* ---------------- quest controller ----------------
   * One per quest page. The quest reports lifecycle beats and
   * hands over the banner; the controller owns selection,
   * staging, music, cancellation and theme re-rendering. */
  function createController(hooks) {
    var doc = hooks.document || root.document;
    var selector = createSelector({ seed: hooks.seed });
    var generation = 0;    /* performance identity */
    var audioEpoch = 0;    /* invalidates in-flight unlock scheduling */
    var stage = null;
    var echo = null;
    var downCue = null;
    var downCueFrame = 0;
    var downCueObserver = null;
    var lastUserScrollAt = 0;
    var audioHandles = [];
    var current = null;
    var startTimer = null;
    var seasonalTimer = null;
    var seasonalDone = false;
    var seasonalAudio = null;
    var motifDeadline = 0;
    // Remove only the optional tail. Preserve the core motif, stage,
    // presentation receipt, and any pending collection or fusion beat.
    function stopSeasonal() {
      seasonalStops.delete(stopSeasonal);
      if (stage) {
        stage.querySelectorAll('.qc-accent-flake').forEach(node => node.remove());
        stage.classList.remove('qc-seasonal');
      }
      if (seasonalTimer) {
        root.clearTimeout(seasonalTimer);
        seasonalTimer = null;
        finishDoneAfter(generation, Math.max(0, motifDeadline - root.performance.now()));
      } else if (seasonalDone) finishDone(generation);
      if (seasonalDone && lifecycle.phase === 'seasonal') lifecycle.mark('performance', lifeGen);
      if (seasonalAudio) seasonalAudio.cancel();
      seasonalAudio = null;
    }
    var donePromise = Promise.resolve();
    var doneResolve = null;
    var doneTimer = null;
    /* The performance's own finish line, beside done():
     * performanceDone() resolves when the performance has
     * run its course, whether or not the celebration song
     * has settled. It is a reading, never a trigger: no
     * screen moves on it (Matt, 2027-01-02, restated the
     * same day — nothing auto-continues on any finish;
     * the finished screen stands until a tap moves the
     * player on). The post-win settle arms that once
     * waited on this door were cut the same day; the door
     * remains the performance's finish line for any
     * reader that needs the beat without the song's.
     * At a final celebration the shared gate below
     * resolves it on the performance term alone; at any
     * other presentation done() is itself
     * performance-scheduled, so finishDone resolves it
     * alongside. A cancelled presentation resolves it as
     * cancelled (cancelStage), so a reader holding a
     * superseded presentation's door is never left
     * waiting on a performance that will not finish. */
    var perfPromise = Promise.resolve();
    var perfResolve = null;
    function finishPerf(gen) {
      if (gen != null && gen !== generation) return;
      if (perfResolve) { var resolve = perfResolve; perfResolve = null; resolve('finished'); }
    }
    function finishDone(gen, status) {
      if (gen != null && gen !== generation) return;
      if (doneTimer) { root.clearTimeout(doneTimer); doneTimer = null; }
      if (doneResolve) { var resolve = doneResolve; doneResolve = null; resolve(status || 'finished'); }
      if (!finalCelebration) finishPerf(gen);
    }
    function finishDoneAfter(gen, ms, status) {
      if (doneTimer) root.clearTimeout(doneTimer);
      doneTimer = root.setTimeout(function () {
        doneTimer = null; finishDone(gen, status);
      }, Math.max(0, ms));
    }
    /* Final-celebration done gate — ONE shared gate for both
     * stages (ordinary and pattern), replacing the pattern-only
     * gate and the ordinary stage's bare performance timer.
     * At a final celebration, done() — the presentation's
     * own finish line — resolves only when BOTH the
     * performance's own duration has elapsed AND the
     * celebration song is fully settled: ended after starting,
     * or definitively never started with no retry left, so no
     * stage ever clears away mid-song. The gate's poll ALSO
     * resolves the performance door (performanceDone()) on
     * the performance term alone — a reading other code may
     * take the beat from; nothing moves on it, and neither a
     * song's ending nor its stopping nor the performance's
     * own end moves the screen by itself (Matt, 2027-01-02 —
     * the finished screen stands until a tap). A song attempt still in
     * flight counts as live — its outcome decides. A first
     * attempt that never started leaves its one permitted
     * retry still to come: the gate fires that retry itself,
     * at the performance end, and holds done() for the retried
     * song too — the retry never fires AT done(), so a song
     * can never start over a presentation that has already
     * settled to Next-only (the pattern-final retry hole:
     * device report, 2026-12-24 evening — the pattern
     * celebration settled, only Next was left, and Look Again
     * then played over the settled banner). Polls the same
     * transport state the beat dance polls, on the same cap,
     * so a stuck song can never trap the presentation: past
     * the cap done() resolves regardless. */
    var finalDoneTimer = null;
    function finishFinalDone(gen, performanceMs) {
      var seq = presentSeq;
      var startedAt = Date.now();
      var deadline = startedAt + 7550 + 2500 + 1000;
      (function poll() {
        finalDoneTimer = null;
        if (gen !== generation) return;
        var playing = false;
        try {
          playing = !!(hooks.celebrationSong &&
            hooks.celebrationSong.isPlaying());
        } catch (e) {}
        var songLive = songInFlight || (songStarted && playing);
        /* The performance door resolves on the performance
         * term alone, in this same poll, whatever the song
         * is doing — sounding, stopped, or finished. The
         * gate's own cap bounds it too: past the deadline
         * the performance is over by any measure. */
        if (Date.now() - startedAt >= performanceMs ||
            Date.now() > deadline) finishPerf(gen);
        if (Date.now() - startedAt >= performanceMs && !songLive) {
          if (songAttempted && !songStarted && songAttempts < 2) {
            /* The retry is still to come: fire it now, from
             * the gate, and keep holding — its outcome (a start
             * the gate then waits out, or a second failure that
             * spends it) decides a later poll. */
            fireSongAttempt(seq);
            if (songInFlight || songStarted || songAttempts < 2) {
              /* In flight, started, or somehow still unspent:
               * hold for the next poll (the cap still bounds). */
            } else {
              finishDone(gen);
              return;
            }
          } else {
            finishDone(gen);
            return;
          }
        }
        if (Date.now() > deadline) { finishDone(gen); return; }
        finalDoneTimer = root.setTimeout(poll, 150);
      })();
    }
    var lastAchievement = null;
    var lifeGen = null;
    var fallbackHandle = null;
    /* True while the current presentation is a final exercise
     * celebration (opts.finalCelebration, live-win path only):
     * the celebration song is its only music — no synthesized
     * motif, no seasonal-music slot. Set by present(), kept
     * across a mid-presentation theme change, cleared when the
     * stage is cleared. */
    var finalCelebration = false;
    /* Look Again celebration song: one attempt per presentation,
     * plus one retry if the first attempt never started — at a
     * final celebration the shared done() gate fires that retry
     * at the performance end, before done(); elsewhere the
     * remaining trigger does (the transport's per-exercise
     * claim, taken only on an actual start, is the hard
     * guarantee), plus the beat-dance poll while it sounds.
     * The attempt is
     * keyed to the presentation sequence, NOT the audio
     * generation: presentRequired's art-failure fallback cancels
     * and re-stages within the same presentation, and the song
     * belongs to the presentation, whichever stage carries it. */
    var songAttempted = false;
    var songFired = false;
    var songStarted = false;
    var songAttempts = 0;
    var songInFlight = false;
    var songDoneSeen = false;
    var songResolve = null;
    var songLiveSeq = -1;
    /* Latched by the public cancel() — the advance door every
     * page leaves a presentation by: a cancelled presentation's
     * song can never (re)start. Without the latch, an attempt
     * still in flight at the cancel (loading, deferred behind
     * speech) settles as FAILED when the page's fade aborts
     * it, and the one permitted retry below — keyed to the
     * presentation, which the cancel deliberately leaves
     * current for the stage's sake — fires the song over
     * whatever the advance brought next. The internal stage
     * cancel (present()'s supersede, the art-failure re-stage)
     * does NOT latch it: the song belongs to the presentation,
     * whichever stage carries it. present() clears it with
     * the rest of the song state. */
    var songRetired = false;
    var songTimer = null;
    var presentSeq = 0;
    /* The celebration's Sing (Matt, approved 2026-12-31;
     * restored for the SUBJECT party screens by Matt's
     * 2027-01-01 15:05 ruling — "Keep it — stop or replay
     * the party song" — and for the ARITHMETIC celebrations
     * by his 2027-01-02 ruling: a standing celebration
     * carries its Sing, on every surface): the shared song
     * control seated in the banner before its Next, riding
     * the celebrationSong hooks. Its two presses are the celebration's own:
     * while the party song sounds, a press stops the SONG
     * only (the owner's stop hook) — the party visuals stand
     * and the moment does not re-run for a stop; while
     * quiet, a press REPLAYS the whole celebration from the
     * top — this presentation again, identical (the replay
     * snapshot below), and its song with it. It stands
     * exactly while a presentation stands (a stage is set
     * and no pattern visit stands over it — the visit
     * carries its own Sing), and retires when the
     * presentation is cancelled (Next, by leaving). On the
     * merged post-win screen (the selection hooks below) it
     * stands on through the selection beat instead, serving
     * the opening song as its second face, and the visit's
     * own Sing stands down — exactly one Sing on the screen.
     * The two silences (Matt, 2027-01-01) apply as to every
     * Sing: ABSENT under the owner's hard silence
     * (hooks.singHardMuted), the muted face under a soft
     * mute or a failed verdict (hooks.singMuted), and a
     * muted press runs the owner's unmute/recovery door
     * (hooks.singUnmute). No invitation pulse: the pulse
     * belongs to the two lesson-completion seats.
     * OWNERSHIP GATE: the seat is built only for an owner
     * that offers the party replay door
     * (hooks.celebrationReplay). The Solve subject pages'
     * binding offered it first; the arithmetic controllers
     * offer it too since Matt's 2027-01-02 ruling (a
     * standing celebration carries its Sing — a party
     * whose song cannot be replayed strands the child on
     * a silent party, the solved standing above all, whose
     * replay path attempts no song). ONE SING still holds
     * on the arithmetic pages: where a lesson seat stands
     * over this celebration (the Power lesson's pill at
     * its completion, the inverse pair's pill on its
     * completed board — each already covering the closing
     * song through its own facade), the owner's covered
     * reading (hooks.singCovered) keeps THIS seat down, so
     * the screen carries exactly one standing Sing.
     * Built once, at the controller's birth; the component's
     * poll keeps its face true. */
    var lastPresentOpts = null;
    var celebSing = null;
    /* One post-win screen (2027-01-02): an owner whose win
     * screen becomes the pattern-selection screen in place
     * hands the seat a second song (hooks.celebration
     * SelectionSong) and says when the selection stands
     * (hooks.celebrationSelectionActive). The seat is then a
     * two-song facade, the lesson seat's shape: while the
     * celebration song sounds it wears Stop for it; once the
     * selection stands, the seat is the opening song's —
     * Stop stops it, Sing replays it through the owner's own
     * attempt door. Owners without the hooks keep the
     * one-song seat exactly as before. */
    function selectionActive() {
      try {
        return !!(hooks.celebrationSelectionActive &&
          hooks.celebrationSelectionActive());
      } catch (e) { return false; }
    }
    function selectionSongPlaying() {
      try {
        return selectionActive() && !!hooks.celebrationSelectionSong &&
          !!hooks.celebrationSelectionSong.playing();
      } catch (e) { return false; }
    }
    if (hooks.celebrationSong && hooks.banner &&
        typeof hooks.celebrationReplay === 'function') {
      celebSing = buildSing(doc, {
        className: 'qc-sing-celebration',
        ariaLabel: 'Play the celebration song',
        song: {
          playing: function () {
            var celeb = false;
            try { celeb = !!hooks.celebrationSong.isPlaying(); }
            catch (e) { celeb = false; }
            return celeb || selectionSongPlaying();
          },
          start: function () {
            /* The replay goes through the owner's own
             * present door: re-presenting is the owner's act
             * (its interrupt latch re-arms and the song's
             * claim resets there — a raw present() here would
             * sing nothing). The door re-presents through
             * the replay snapshot, so the party that returns
             * is THIS party — same composition, same
             * background, same song, from the top. On the
             * merged screen the selection stands instead:
             * the start is the opening song's, through the
             * owner's selection attempt door. */
            try {
              if (selectionActive() && hooks.celebrationSelectionSong) {
                hooks.celebrationSelectionSong.start();
              } else {
                hooks.celebrationReplay();
              }
            } catch (e) {}
          },
          stop: function () {
            if (hooks.celebrationSong.stop) {
              try { hooks.celebrationSong.stop(); } catch (e) {}
            }
            if (hooks.celebrationSelectionSong &&
                hooks.celebrationSelectionSong.stop) {
              try { hooks.celebrationSelectionSong.stop(); }
              catch (e) {}
            }
          }
        },
        muted: function () {
          try { return !!(hooks.singMuted && hooks.singMuted()); }
          catch (e) { return false; }
        },
        hardMuted: function () {
          try { return !!(hooks.singHardMuted && hooks.singHardMuted()); }
          catch (e) { return false; }
        },
        unmute: function () {
          try { if (hooks.singUnmute) hooks.singUnmute(); }
          catch (e) { /* the door's own contract decides */ }
        },
        /* The start's speech preemption (Matt, 2027-01-01):
         * the owner's one speech stopper, relayed beside
         * the unmute door — a party Sing start silences a
         * sounding Hear again replay before the song. */
        stopSpeech: function () {
          try { if (hooks.singStopSpeech) hooks.singStopSpeech(); }
          catch (e) { /* the stop never breaks the start */ }
        },
        active: function () {
          /* The covered reading (the arithmetic owners'
           * lesson seats): while a lesson seat stands over
           * this celebration it is the surface's one Sing,
           * and this seat stays down — a standing
           * condition, re-derived on the component's poll
           * like every other face truth, never a birth
           * gate or an after-the-fact removal. Owners
           * without a lesson seat pass no hook and are
           * never covered. */
          var covered = false;
          try { covered = !!(hooks.singCovered && hooks.singCovered()); }
          catch (e) { covered = false; }
          return (!!stage && !covered &&
            !(doc.body && doc.body.classList.contains('pattern-entry'))) ||
            selectionActive();
        }
      });
      /* Park the newborn seat at the banner's end. It
       * cannot stand until a presentation stands (its
       * active() reads the stage), and present() re-seats
       * it through seatSing for the standing row; a park
       * inside the row would sit between the pattern
       * visit's own Sing and its Next on pages that build
       * that seat first. */
      var birthBanner = doc.getElementById('celebrate-banner');
      if (birthBanner) birthBanner.appendChild(celebSing);
    }
    /* The replay snapshot: what the standing presentation
     * DREW — the ordinary branch's composition, or the
     * pattern branches' motif — recorded by every present()
     * and re-used only by a replay present (opts.replay),
     * so a replay re-stages this celebration itself, never
     * a fresh draw. A fresh present always draws new and
     * replaces the snapshot. */
    var lastDraw = null;

    function stopBeatDance() {
      if (songTimer) { root.clearTimeout(songTimer); songTimer = null; }
      if (stage && stage.classList) stage.classList.remove('qc-look-again');
      if (stage && stage.dataset) delete stage.dataset.lookAgainBeat;
    }
    /* Start the shared beat sway on the current stage, anchored
     * to the moment playback actually began (this runs from the
     * transport handle's start resolution). The poll removes it
     * the moment the song stops — end, fade, cancel, mute, page
     * hide, or a superseding presentation — with an absolute
     * cap so it can never outlive the song by more than a grace. */
    function beginBeatDance(seq) {
      stopBeatDance();
      if (seq !== presentSeq || !stage) return;
      if (hooks.reducedMotion && hooks.reducedMotion()) return;
      if (stage.classList.contains('qc-still')) return;
      var danceStage = stage;
      danceStage.classList.add('qc-look-again');
      danceStage.dataset.lookAgainBeat = String(LOOK_AGAIN_CYCLE_MS);
      var deadline = Date.now() + 7550 + 2500 + 1000;
      var poll = function () {
        songTimer = null;
        var playing = false;
        try {
          playing = !!(hooks.celebrationSong &&
            hooks.celebrationSong.isPlaying());
        } catch (e) {}
        if (!playing || seq !== presentSeq || stage !== danceStage ||
            Date.now() > deadline) {
          danceStage.classList.remove('qc-look-again');
          delete danceStage.dataset.lookAgainBeat;
          return;
        }
        songTimer = root.setTimeout(poll, 150);
      };
      songTimer = root.setTimeout(poll, 150);
    }
    /* The single shared celebration-song trigger. Called once
     * per live win by the quest controllers (and by any future
     * celebration finish presenting through this controller);
     * resolves true only if the song actually started. Never
     * delays the celebration: callers fire and forget it.
     * The attempt fires at the first of two triggers: the final
     * celebration's performance start (start() — and, on the
     * pattern stage, startPattern() — calls fireSongAttempt
     * when the dance begins, or registration finds that start
     * already live), and this presentation's done() (the
     * fallback beat and non-final presentations). One
     * bounded exception to once-per-presentation: if the first
     * attempt NEVER STARTED (the transport returned no handle,
     * or its handle resolved not-started — a suspended context
     * that did not recover in its window, a cold asset that
     * failed), there is ONE second attempt. At a final
     * celebration that retry does NOT wait for done(): the
     * shared done() gate (finishFinalDone) fires it at the
     * performance end and holds done() until the retried song
     * has ended, so a song can never start over a presentation
     * that has already settled; elsewhere the remaining
     * trigger (done(), or the failed attempt's own tail when
     * done() already passed) makes it. The transport's
     * per-exercise claim is taken only on an actual start, so
     * a retry can never double-play; a song that started is
     * never re-attempted. A presentation cancelled through
     * the public cancel() is out of this lifecycle entirely:
     * its song is retired (see songRetired), and no trigger
     * or retry fires for it again. */
    function playCelebrationSong() {
      if (!hooks.celebrationSong || songAttempted || songRetired) {
        return Promise.resolve(false);
      }
      songAttempted = true;
      var seq = presentSeq;
      var promise = new Promise(function (resolve) {
        songResolve = resolve;
      });
      if (songLiveSeq === seq) fireSongAttempt(seq);
      donePromise.then(function () {
        songDoneSeen = true;
        fireSongAttempt(seq);
        /* If the attempt fired at the performance start and
         * the presentation was then re-staged (the art-failure
         * fallback beat cancels and replaces the stage within
         * this same presentation), the beat dance was stripped
         * with the old stage: re-anchor it on the stage that
         * now carries the presentation, while the song is
         * still sounding. */
        if (songStarted && seq === presentSeq && stage) {
          var playing = false;
          try { playing = !!hooks.celebrationSong.isPlaying(); }
          catch (e) {}
          if (playing) beginBeatDance(seq);
        }
      });
      return promise;
    }
    function fireSongAttempt(seq) {
      if (songRetired) return;
      if (!songAttempted || seq !== presentSeq) return;
      /* In flight, already sounding, or the one permitted
       * retry already spent: nothing more to fire. A FAILED
       * attempt unlatches songFired below, so the remaining
       * trigger (done(), or this function's own tail when
       * done() already passed) can make the second attempt. */
      if (songInFlight || songStarted || songAttempts >= 2) return;
      if (songFired && songAttempts > 0) return;
      songAttempts++;
      songFired = true;
      var resolve = songResolve;
      songResolve = null;
      function settle(value) { if (resolve) resolve(value); }
      function failed() {
        if (songAttempts < 2 && seq === presentSeq) {
          songFired = false;
          /* done() already passed while this attempt was in
           * flight: its trigger is gone, so the retry fires
           * from here instead of waiting for a trigger that
           * will never come again. */
          if (songDoneSeen) fireSongAttempt(seq);
        }
        settle(false);
      }
      if (!stage) { failed(); return; }
      var handle = null;
      try { handle = hooks.celebrationSong.play(); } catch (e) {}
      if (!handle) { failed(); return; }
      songInFlight = true;
      handle.promise.then(function (started) {
        songInFlight = false;
        if (!started) { failed(); return; }
        songStarted = true;
        beginBeatDance(seq);
        settle(true);
      }, function () { songInFlight = false; failed(); });
    }

    /* Actual SVG validation: an element's art counts only when
     * it contains drawing markup whose <use> references resolve
     * to elements really in this document. Registry membership
     * (LittleTreasures.has) is not proof — a subset can be
     * registered while its sprite never injected, or a single
     * symbol can be missing from the sprite that did. */
    function elementArtResolves(item) {
      if (!item) return false;
      var svgs = item.querySelectorAll ? item.querySelectorAll('svg') : [];
      var uses = item.querySelectorAll ? item.querySelectorAll('use') : [];
      var resolved = svgs.length > 0;
      uses.forEach(function (use) {
        var href = use.getAttribute && use.getAttribute('href');
        if (!href || href.charAt(0) !== '#' ||
            !doc.getElementById || !doc.getElementById(href.slice(1))) {
          resolved = false;
        }
      });
      if (item.tagName && item.tagName.toLowerCase() === 'svg') {
        resolved = uses.length >= 0;
        uses.forEach(function (use) {
          var href = use.getAttribute && use.getAttribute('href');
          if (!href || href.charAt(0) !== '#' ||
              !doc.getElementById || !doc.getElementById(href.slice(1))) {
            resolved = false;
          }
        });
        if (!uses.length) resolved = true;
      }
      return resolved;
    }
    /* The primary actor is repairable in place: if its sprite
     * art did not resolve, swap in the self-contained fallback
     * artwork so the dance still has a performer. Decorative
     * elements (prop, accent flakes) are never repaired and
     * never invalidate the celebration. */
    function repairActorArt(stageEl) {
      if (!stageEl || !stageEl.querySelector) return;
      var inner = stageEl.querySelector('.qc-actor-inner');
      if (inner && !elementArtResolves(inner)) {
        var FB = root.CelebrationFallback;
        inner.innerHTML = FB && FB.svgFor
          ? FB.svgFor('star', 'qc-actor-icon')
          : fallbackSvg('star', 'qc-actor-icon');
      }
      var stampEl = stageEl.querySelector('.qc-achievement-stamp');
      if (stampEl && stampEl.dataset && stampEl.dataset.stamp &&
          !elementArtResolves(stampEl)) {
        var FB2 = root.CelebrationFallback;
        stampEl.innerHTML = FB2 && FB2.stampSvg
          ? FB2.stampSvg(stampEl.dataset.stamp, 'qc-prop-icon')
          : fallbackSvg('star', 'qc-prop-icon');
      }
    }
    /* Show the shared illustrated fallback in the established
     * celebration location and hold it for one foreground beat.
     * CelebrationFallback (loaded before this module on quest
     * pages) is the canonical implementation; the reserve above
     * covers its own absence. */
    function presentFallbackBeat(opts) {
      var banner = hooks.banner;
      var before = banner && banner.querySelector
        ? banner.querySelector('.victory-shelf, #new-mystery') : null;
      var still = !!(hooks.reducedMotion && hooks.reducedMotion());
      var FB = root.CelebrationFallback;
      if (FB && FB.present) {
        return FB.present(doc, { banner: banner, before: before,
          achievement: opts.achievement || null, theme: opts.theme,
          still: still });
      }
      return presentFallbackStage(doc, { banner: banner,
        before: before, achievement: opts.achievement || null,
        theme: opts.theme, still: still });
    }

    function stopSounding() {
      audioHandles.forEach(function (h) { h.cancel(); });
      audioHandles = [];
    }
    /* Mute / hide: silence what is sounding and invalidate any
     * unlock still in flight, but do NOT cancel pending beats —
     * if sound returns before the seasonal slot, the guaranteed
     * holiday music still happens; if it stays muted, the slot
     * checks soundOn at fire time and stays silent. */
    function cancelAudio() {
      audioEpoch++;
      stopSounding();
    }
    /* The down cue is viewport-relative, so it must track actual
     * scrolling — including momentum after finger-lift, keyboard,
     * scrollbar and programmatic scroll — not just wheel/touchmove.
     * Measurement is coalesced to one animation frame; a burst of
     * scroll events never measures every banner button per event.
     * Only wheel/touchmove count as user-scroll intent: a scroll
     * event alone may be the game's own framing. */
    function scheduleDownCueRefresh() {
      if (!downCue || downCueFrame) return;
      var run = function () { downCueFrame = 0; refreshDownCue(); };
      if (root.requestAnimationFrame) {
        downCueFrame = root.requestAnimationFrame(run);
      } else {
        downCueFrame = root.setTimeout(run, 0);
      }
    }
    if (root.addEventListener) {
      ['wheel', 'touchmove'].forEach(function (type) {
        root.addEventListener(type, function () {
          lastUserScrollAt = Date.now();
          scheduleDownCueRefresh();
        }, { passive: true });
      });
      root.addEventListener('scroll', scheduleDownCueRefresh,
        { passive: true });
      root.addEventListener('resize', scheduleDownCueRefresh);
      if (root.visualViewport && root.visualViewport.addEventListener) {
        root.visualViewport.addEventListener('resize',
          scheduleDownCueRefresh);
        root.visualViewport.addEventListener('scroll',
          scheduleDownCueRefresh);
      }
    }
    function userScrolledRecently() {
      var questAt = root.__lastUserScrollAt || 0;
      return Date.now() - Math.max(lastUserScrollAt, questAt) < 2500;
    }
    function clearEmphasis() {
      if (!doc || !doc.querySelectorAll) return;
      doc.querySelectorAll('.math-emphasis').forEach(function (n) {
        n.classList.remove('math-emphasis');
      });
    }
    function applyEmphasis(math) {
      clearEmphasis();
      if (!doc || !doc.querySelectorAll) return;
      var targets = doc.querySelectorAll(
        '#eq-q, .side.done .bignum, .side.done .group-boundary, ' +
        '.side.done .rowband.ten, .side.done .hundred-band, ' +
        '.power-ten-anchor, .power-ten-anchor-2, .power-ten-result');
      targets.forEach(function (n) { n.classList.add('math-emphasis'); });
      if (echo) echo.classList.add('math-emphasis');
      if (math && math.answer > 0 && math.answer % 10 === 0 && doc.body) {
        doc.body.classList.add('qc-round-ten');
      }
    }
    function choicesRectDoc() {
      if (!hooks.banner || !hooks.banner.querySelectorAll) return null;
      var top = null, bottom = null;
      hooks.banner.querySelectorAll('button').forEach(function (b) {
        if (b.hidden || b.disabled || b.classList.contains('qc-down-cue') ||
            b.classList.contains('pattern-pickup')) return;
        var r = b.getBoundingClientRect();
        if (!r.height) return;
        var docTop = r.top + (root.scrollY || 0);
        var docBottom = r.bottom + (root.scrollY || 0);
        if (top == null || docTop < top) top = docTop;
        if (bottom == null || docBottom > bottom) bottom = docBottom;
      });
      return bottom == null ? null : { top: top, bottom: bottom };
    }
    function choicesBottomDoc() {
      var rect = choicesRectDoc();
      return rect ? rect.bottom : null;
    }
    /* Pill clearance: choices count as visible only when their
     * bottom clears the fixed bottom pills (~66px + gap). The cue
     * shows only when no part of the choice row is clear of that
     * zone yet — if a button already peeks above the pills it is
     * discoverable, and a fixed cue would only overlap it. At max
     * scroll with choices on screen the cue hides rather than
     * offering a click that cannot move anything. */
    var PILL_CLEARANCE = 76;
    function refreshDownCue() {
      if (!downCue || !root.innerHeight) return;
      var rect = choicesRectDoc();
      var viewport = root.visualViewport;
      var edge = viewport ? viewport.pageTop + viewport.height
        : (root.scrollY || 0) + root.innerHeight;
      var below = !!rect && rect.bottom > edge - PILL_CLEARANCE &&
        rect.top > edge - 24;
      if (below && doc && doc.documentElement) {
        var maxScroll = Math.max(0,
          doc.documentElement.scrollHeight - root.innerHeight);
        if ((root.scrollY || 0) >= maxScroll - 2 &&
            rect.bottom <= edge - 4) below = false;
      }
      downCue.hidden = !below;
    }
    /* Layout keeps settling after framing (stage, echo, shelf,
     * buttons enabling, fonts): re-measure on a short ladder so
     * the cue never outlives the state that justified it. */
    function scheduleSettledDownCueRefresh() {
      [350, 900, 1800].forEach(function (ms) {
        root.setTimeout(scheduleDownCueRefresh, ms);
      });
      [900, 1800].forEach(function (ms) {
        root.setTimeout(settleChoicesClearOfPills, ms);
      });
    }
    /* Framing measures before the banner finishes growing
     * (stage/echo/shelf), so the settled choice row can land
     * under the fixed All-games pill. Once settled, nudge just
     * enough to clear the pills — never against a deliberate
     * user scroll, and only while the banner is showing. */
    function settleChoicesClearOfPills() {
      if (!downCue || !root.innerHeight || userScrolledRecently()) return;
      if (!hooks.banner || !hooks.banner.classList ||
          !hooks.banner.classList.contains('show')) return;
      var rect = choicesRectDoc();
      if (!rect) return;
      var edge = (root.scrollY || 0) + root.innerHeight;
      if (rect.bottom <= edge - PILL_CLEARANCE || rect.top >= edge) return;
      var dest = Math.max(0, rect.bottom - root.innerHeight + 84);
      if (dest <= (root.scrollY || 0) + 2) return;
      try {
        root.scrollTo({ top: dest,
          behavior: hooks.reducedMotion && hooks.reducedMotion()
            ? 'auto' : 'smooth' });
      } catch (e) { root.scrollTo(0, dest); }
      root.setTimeout(scheduleDownCueRefresh, 600);
    }
    function ensureDownCue() {
      if (downCue) return downCue;
      downCue = doc.createElement('button');
      downCue.type = 'button';
      downCue.className = 'qc-down-cue';
      downCue.hidden = true;
      downCue.setAttribute('aria-label', 'Scroll down to the next choices');
      downCue.innerHTML = '<span class="qc-down-chevron" aria-hidden="true"></span>' +
        '<span>More below</span>';
      downCue.addEventListener('click', function () {
        var bottom = choicesBottomDoc();
        if (bottom == null || !root.innerHeight) return;
        var dest = Math.max(0, bottom - root.innerHeight + 84);
        try {
          root.scrollTo({ top: dest,
            behavior: hooks.reducedMotion && hooks.reducedMotion()
              ? 'auto' : 'smooth' });
        } catch (e) { root.scrollTo(0, dest); }
        root.setTimeout(refreshDownCue, 500);
        root.setTimeout(refreshDownCue, 950);
      });
      /* Body child, like the All-games footer: fixed elements
       * inside the scrolling column repaint late on iOS. */
      doc.body.appendChild(downCue);
      if (root.ResizeObservers && hooks.banner) {
        downCueObserver = root.ResizeObservers.create(
          'celebration-down-cue', scheduleDownCueRefresh);
        if (downCueObserver) downCueObserver.observe(hooks.banner);
      }
      return downCue;
    }
    /* Measure the settled layout and frame the focal composition
     * before animation/music begin. One plan per completion:
     * pattern/fusion have already had their focal moment inside
     * the same banner, so this never jumps between regions. */
    function frameComposition(gen, kind) {
      if (!doc || !root.innerHeight || !hooks.banner) {
        return Promise.resolve(null);
      }
      function rect(sel) {
        var n = doc.querySelector(sel);
        if (!n) return null;
        var r = n.getBoundingClientRect();
        return r.height ? r : null;
      }
      var bannerR = hooks.banner.getBoundingClientRect();
      if (!bannerR.height) return Promise.resolve(null);
      var scrollY = root.scrollY || 0;
      var viewportH = root.visualViewport ? root.visualViewport.height : root.innerHeight;
      var panelR = kind === 'power' ? rect('.power-ten') : null;
      var eqR = rect('.eqbar');
      /* The meaningful board portion is the completed/answer
       * side; the echo is only needed when that side itself
       * cannot fit, not merely because a cancelled/empty side
       * trails below the fold. */
      var boardR = rect('.side.done') || rect('.quantities');
      /* True union, order-agnostic: ordinary completion now puts
       * rewards/pattern and the banner ABOVE the equation, so the
       * focal span is min(top)..max(bottom) across the journey
       * pieces and the equation — never an assumed eq->banner
       * order (that made the span negative and parked Next above
       * the viewport). Power keeps its deliberate exception: the
       * lesson panel and the banner below it are the focal span,
       * the equation/board above are the preserved conclusion. */
      var focalTop, focalBottom;
      if (panelR) {
        focalTop = Math.min(panelR.top, bannerR.top) + scrollY;
        focalBottom = Math.max(panelR.bottom, bannerR.bottom) + scrollY;
      } else {
        var tops = [bannerR.top], bottoms = [bannerR.bottom];
        var rewardR = rect('.reward-row');
        var stripR = rect('#quest-pattern-strip');
        if (rewardR) { tops.push(rewardR.top); bottoms.push(rewardR.bottom); }
        if (stripR) { tops.push(stripR.top); bottoms.push(stripR.bottom); }
        if (eqR) { tops.push(eqR.top); bottoms.push(eqR.bottom); }
        focalTop = Math.min.apply(null, tops) + scrollY;
        focalBottom = Math.max.apply(null, bottoms) + scrollY;
      }
      var plan = planFraming({
        viewportH: viewportH, scrollY: scrollY,
        userScrolled: userScrolledRecently(),
        focalTop: focalTop,
        focalBottom: focalBottom,
        choicesBottom: choicesBottomDoc(),
        boardBottom: boardR ? boardR.bottom + scrollY : null
      });
      if (stage && !userScrolledRecently()) {
        var stageR = stage.getBoundingClientRect();
        var targetY = plan.scrollTo == null ? scrollY : plan.scrollTo;
        var top = stageR.top + scrollY, bottom = stageR.bottom + scrollY;
        if (stageR.height && (top < targetY || bottom > targetY + viewportH - 12)) {
          /* Clamp against the focal union: never scroll above the
           * journey top (hiding rewards/cheer), and never strand
           * the choices below the fold to frame the stage. */
          var stageDest = Math.max(0, Math.round(top - 85));
          stageDest = Math.max(stageDest, Math.max(0, Math.round(focalTop - 8)));
          var cb = choicesBottomDoc();
          if (cb == null || cb <= stageDest + viewportH - 76) {
            plan.scrollTo = stageDest;
            plan.boardPartial = true;
          }
        }
      }
      if (doc.body) {
        doc.body.classList.toggle('qc-board-partial', !!plan.boardPartial);
        doc.body.dataset.framingMode = plan.mode;
      }
      ensureDownCue();
      scheduleSettledDownCueRefresh();
      if (plan.scrollTo == null) { refreshDownCue(); return Promise.resolve(plan); }
      var reduced = hooks.reducedMotion && hooks.reducedMotion();
      var beforeScroll = lastUserScrollAt;
      try {
        root.scrollTo({ top: plan.scrollTo,
          behavior: reduced ? 'auto' : 'smooth' });
      } catch (e) { root.scrollTo(0, plan.scrollTo); }
      return new Promise(function (resolve) {
        var started = Date.now();
        (function poll() {
          if (gen !== generation || reduced ||
              Math.abs((root.scrollY || 0) - plan.scrollTo) < 3 ||
              lastUserScrollAt !== beforeScroll ||
              Date.now() - started > 550) {
            refreshDownCue();
            resolve(plan);
            return;
          }
          root.setTimeout(poll, 50);
        })();
      });
    }
    function clearStage() {
      stopBeatDance();
      finalCelebration = false;
      seasonalStops.delete(stopSeasonal);
      seasonalAudio = null;
      if (fallbackHandle) {
        var handle = fallbackHandle;
        fallbackHandle = null;
        handle.cancel();
      }
      if (startTimer) { root.clearTimeout(startTimer); startTimer = null; }
      if (seasonalTimer) { root.clearTimeout(seasonalTimer); seasonalTimer = null; }
      cancelAudio();
      if (stage && stage.parentNode) stage.parentNode.removeChild(stage);
      stage = null;
      if (echo && echo.parentNode) echo.parentNode.removeChild(echo);
      echo = null;
      if (downCueObserver) { downCueObserver.disconnect(); downCueObserver = null; }
      if (downCue && downCue.parentNode) downCue.parentNode.removeChild(downCue);
      downCue = null;
      clearEmphasis();
      if (doc && doc.body) doc.body.classList.remove('qc-pattern-dance');
      if (doc && doc.body) {
        doc.body.classList.remove('qc-board-partial');
        doc.body.classList.remove('qc-round-ten');
        delete doc.body.dataset.framingMode;
      }
      current = null;
      seasonalDone = false;
    }
    /* The stage cancel, internal: supersede the stage and
     * settle the presentation's receipt. The song lifecycle
     * is untouched — it belongs to the presentation, not the
     * stage (see the songRetired note). */
    function cancelStage() {
      generation++;
      clearStage();
      /* A cancelled performance has no presentation receipt. */
      finishDone(null, 'cancelled');
      /* Its performance door settles too, so a settle arm
       * holding this presentation's promise wakes, sees the
       * door has been superseded, and re-binds instead of
       * firing on a stage that no longer stands. */
      finishPerf(null);
    }

    /* The public cancel — the advance door: Next on every
     * page reaches the next exercise through here (the Solve
     * controllers' newProblem teardown, the word page's
     * banner binding), so the celebration-song contract is
     * settled HERE, once, for every page: advancing retires
     * the presentation's song. A pending song trigger
     * resolves not-started, an in-flight attempt's retry is
     * refused by the latch, and a sounding song is the
     * caller's fade (the transport's per-song surfaces) —
     * this controller holds no song handle to stop, by
     * design; what it owns is that the song can never start
     * again for this presentation. */
    function cancel() {
      songRetired = true;
      if (songResolve) {
        var settle = songResolve;
        songResolve = null;
        settle(false);
      }
      cancelStage();
    }

    function runningContext() {
      /* Audio is an enhancement, never a prerequisite: any
       * failure or throw in the sound hooks resolves null
       * (silent visual playback) instead of breaking or
       * stalling the performance start. */
      var soundOn = false;
      try { soundOn = !!(hooks.soundOn && hooks.soundOn()); } catch (e) {}
      if (!soundOn || !hooks.audioContext) {
        return Promise.resolve(null);
      }
      var ctx = null;
      try { ctx = hooks.audioContext(); } catch (e) {}
      if (!ctx) return Promise.resolve(null);
      if (ctx.state === 'running') return Promise.resolve(ctx);
      /* One bounded unlock attempt through the quest's gesture
       * recovery; if the context still is not running, stay
       * silent rather than bursting out late over the next
       * problem. */
      var unlock = hooks.unlock
        ? Promise.resolve().then(function () { return hooks.unlock(); })
            .catch(function () {})
        : (ctx.resume ? Promise.resolve().then(function () {
            return ctx.resume();
          }).catch(function () {})
                      : Promise.resolve());
      return Promise.race([unlock,
        new Promise(function (res) { root.setTimeout(res, 800); })])
        .then(function () {
          return ctx.state === 'running' ? ctx : null;
        });
    }

    /* The guaranteed seasonal slot: the holiday's full music,
     * exactly once, at its own deliberate time. A final
     * exercise celebration never takes the slot — the
     * celebration song is its only music — so this refuses
     * and callers resolve done() on the performance schedule,
     * exactly as when no season is active. */
    function scheduleSeasonal(gen, delayMs) {
      if (finalCelebration) return false;
      var accent = getSeasonalAccent();
      if (!accent || !accent.notes || !accent.notes.length || seasonalDone) {
        return false;
      }
      if (seasonalTimer) root.clearTimeout(seasonalTimer);
      seasonalStops.add(stopSeasonal);
      motifDeadline = root.performance.now() + delayMs - 280;
      seasonalTimer = root.setTimeout(function () {
        seasonalTimer = null;
        if (gen !== generation || seasonalDone) return;
        seasonalDone = true;
        lifecycle.mark('seasonal', lifeGen);
        if (stage) {
          stage.classList.remove('qc-waiting');
          stage.classList.add('qc-seasonal');
        }
        var epoch = audioEpoch;
        /* done() resolves after the seasonal music has fully
         * played — but only music that actually starts. Until a
         * running context schedules real notes, the slot is
         * brief: nobody waits out an unavailable, suspended or
         * stalled seasonal soundtrack, and a soundtrack that
         * becomes ready only after the visual beat is never
         * replayed late over the next problem. */
        finishDoneAfter(gen, 2000);
        runningContext().then(function (ctx) {
          if (gen !== generation) return;
          if (!ctx || epoch !== audioEpoch ||
              accent !== getSeasonalAccent()) {
            finishDoneAfter(gen, 300);
            return;
          }
          seasonalAudio = scheduleSequence(ctx, accent.notes,
            accent.stepMs || 160, { volume: 0.07 });
          audioHandles.push(seasonalAudio);
          finishDoneAfter(gen, seasonalAudio.scheduled > 0
            ? seasonalDurationMs(accent) + 120 : 300);
        }).catch(function () {
          if (gen === generation) finishDoneAfter(gen, 300);
        });
      }, delayMs);
      return true;
    }

    /* One start for both pattern performances (the
     * stamp-pattern achievement and the Pattern Play
     * completion): reveal, dance and music share the start.
     * At a final celebration the celebration song is the
     * pattern performance's ONLY music — no synthesized
     * motif is scheduled and the seasonal slot is refused
     * (scheduleSeasonal), so nothing beeps before — or
     * instead of — the song. The song attempt fires at this
     * same performance start, the pattern beat-dances to it
     * through .qc-look-again, and done() holds until the
     * song has ended as well as the performance, so the
     * stage never settles to Next-only mid-song. The
     * seasonal stage glow still marks the season. A song
     * that cannot start leaves a silent visual performance
     * — the motif is removed, never a fallback. */
    function beginPatternPerformance(gen, comp, accent, math) {
      var epoch = audioEpoch;
      runningContext().then(function (ctx) {
        if (gen !== generation || !stage) return;
        var motifObj = motifById(comp.motif);
        lifecycle.mark('performance', lifeGen);
        applyEmphasis(math);
        stage.classList.remove('qc-waiting');
        stage.classList.add('qc-playing');
        if (finalCelebration) {
          if (accent) stage.classList.add('qc-seasonal');
          finishFinalDone(gen, comp.durationMs);
          /* The song starts with the dance it accompanies:
           * the attempt fires at the performance start, and
           * the beat dance anchors to the transport's actual
           * start resolution (beginBeatDance), exactly as on
           * the ordinary stage. */
          songLiveSeq = presentSeq;
          fireSongAttempt(presentSeq);
          return;
        }
        if (ctx && epoch === audioEpoch) {
          audioHandles.push(scheduleMotif(ctx, motifObj,
            { volume: 0.09, delayMs: 0 }));
        }
        if (!scheduleSeasonal(gen, motifEndMs(motifObj) + 280)) {
          finishDoneAfter(gen, motifEndMs(motifObj));
        }
      });
    }

    /* Stage a completed win after its collection or pattern beat.
     * The returned composition describes the staged subject.
     * presentRequired() observes the meaningful beat. */
    function present(opts) {
      opts = opts || {};
      lastPresentOpts = opts;
      /* The stage this presentation builds may land in the
       * banner after the Sing's birth seat; re-seat so the
       * control stands immediately before Next in the
       * presented row, as the completion seats do. */
      if (celebSing) seatSing(doc, celebSing, null);
      /* A fresh present draws fresh from the selector and
       * replaces the replay snapshot; a replay present
       * (opts.replay — the party Sing's door, subject pages
       * only) re-uses the snapshot's draw, so the party
       * that returns is the party that stood. */
      cancelStage();
      songRetired = false;
      songAttempted = false;
      songFired = false;
      songStarted = false;
      songAttempts = 0;
      songInFlight = false;
      songDoneSeen = false;
      songResolve = null;
      songLiveSeq = -1;
      finalCelebration = !!opts.finalCelebration;
      presentSeq++;
      var gen = generation;
      if (getSeasonalAccent()) seasonalStops.add(stopSeasonal);
      donePromise = new Promise(function (resolve) { doneResolve = resolve; });
      perfPromise = new Promise(function (resolve) { perfResolve = resolve; });
      /* Stall guard: a gated continuation (Power after pattern
       * completion) can never be held hostage by a stuck beat. */
      finishDoneAfter(gen, 30000, 'timed-out');
      lifeGen = opts.lifeGen != null ? opts.lifeGen : null;
      var ready = opts.ready && typeof opts.ready.then === 'function'
        ? opts.ready : Promise.resolve();
      /* Pattern Play completion (Matt, 2026-12-25 17:49): a
       * landing that completed the icon pattern makes THIS
       * win's celebration the pattern celebration — the
       * completed pattern, whole, dancing in this display
       * instead of the vehicle scene. Same shape as the
       * stamp-pattern branch below: first the shelf
       * accounting beat (opts.ready — the win's +1 flight and
       * the pattern emblem's bonus flight), THEN the one
       * celebration display where the pattern itself dances
       * centre-stage with the performance's music. It takes
       * the celebration slot over a stamp achievement riding
       * the same win: the icon pattern is the pattern the
       * child just finished (its emblem is still awarded
       * exactly once — the stamp completion's bonus when one
       * committed, the Pattern Play bonus otherwise). */
      if (opts.patternPlay && opts.patternPlay.core &&
          opts.patternPlay.core.length) {
        var ppTheme = resolvedTheme(opts);
        lastAchievement = opts.achievement || null;
        var ppMotif = (opts.replay && lastDraw && lastDraw.motif)
          ? lastDraw.motif
          : selector.nextMotif(opts.personality
            ? [opts.personality] : ['triumphant', 'magical']);
        lastDraw = { motif: ppMotif };
        var ppComp = { motif: ppMotif.id,
          personality: ppMotif.personality,
          durationMs: motifDurationMs(ppMotif) };
        current = { patternPlay: true,
          phase: 'completion',
          theme: ppTheme,
          motif: ppComp.motif, personality: ppComp.personality,
          durationMs: ppComp.durationMs,
          core: opts.patternPlay.core.slice(),
          reps: opts.patternPlay.reps || 1,
          kind: 'pattern-play' };
        var ppAccent = getSeasonalAccent();
        var ppStill = !!(hooks.reducedMotion && hooks.reducedMotion());
        stage = buildPatternPlayStage(doc, opts.patternPlay, {
          theme: ppTheme, still: ppStill,
          motif: ppComp.motif, durationMs: ppComp.durationMs
        });
        stage.classList.add('qc-waiting');
        echo = buildMathEcho(doc, opts.math);
        placeStage(stage, echo);
        if (doc && doc.body) doc.body.classList.add('qc-pattern-dance');
        var ppStarted = false;
        var startPatternPlay = function () {
          if (ppStarted || gen !== generation || !stage) return;
          ppStarted = true;
          beginPatternPerformance(gen, ppComp, ppAccent, opts.math);
        };
        Promise.race([ready.catch(function () {}),
          new Promise(function (res) { root.setTimeout(res, 30000); })])
          .then(function () {
            if (gen !== generation || !stage) return null;
            stage.classList.remove('qc-waiting');
            return frameComposition(gen, opts.kind);
          })
          .then(function () {
            if (gen !== generation) return;
            startTimer = root.setTimeout(startPatternPlay,
              ppStill ? 60 : 160);
          });
        return current;
      }
      /* Pattern completion/discovery: first the shelf accounting
       * beat (stamp arrival, reward transforms and travels,
       * rosette bonus, collapse, fusion — opts.ready), THEN the
       * one celebration display where the pattern itself dances
       * centre-stage with the performance's music. The shelf
       * beat no longer performs the pattern a first time (it
       * used to outline/shake the whole structure with notes
       * and a hold before this stage danced it again — Matt,
       * 2026-12-24: one pattern, one dance). No character/prop
       * backdrop competes; Christmas particles ride subdued and
       * the guaranteed seasonal music keeps its own slot after
       * the motif, never overlapping (at a final celebration the
       * slot is suppressed AND the motif is too — the
       * celebration song is the pattern performance's only
       * music there, and the pattern beat-dances to it).
       * Suppressing the stage entirely was an over-correction:
       * "focus only on the pattern" means the pattern is the
       * actor, not that the celebration display disappears. */
      if (opts.achievement &&
          (opts.achievement.completion || opts.achievement.discovery)) {
        var pCompletion = opts.achievement.completion;
        var pSubject = pCompletion || opts.achievement.discovery;
        var pTheme = resolvedTheme(opts);
        lastAchievement = opts.achievement;
        /* Discovery is gentler than completion: magical/gentle
         * motif even when the caller asked for triumphant (the
         * repair hook does); completion is unchanged. */
        var pMotif = (opts.replay && lastDraw && lastDraw.motif)
          ? lastDraw.motif
          : selector.nextMotif(pCompletion
            ? (opts.personality ? [opts.personality]
                : ['triumphant', 'magical'])
            : ['magical', 'gentle']);
        lastDraw = { motif: pMotif };
        var pComp = { motif: pMotif.id,
          personality: pMotif.personality,
          durationMs: motifDurationMs(pMotif) };
        current = { pattern: true,
          phase: pCompletion ? 'completion' : 'discovery',
          theme: pTheme,
          motif: pComp.motif, personality: pComp.personality,
          durationMs: pComp.durationMs,
          core: pSubject.core.slice(),
          kind: pCompletion ? pCompletion.kind : 'discovery' };
        var pAccent = getSeasonalAccent();
        var pStill = !!(hooks.reducedMotion && hooks.reducedMotion());
        stage = buildPatternStage(doc, opts.achievement, {
          theme: pTheme, still: pStill,
          accentIcons: pAccent && pAccent.icons,
          motif: pComp.motif, durationMs: pComp.durationMs
        });
        stage.classList.add('qc-waiting');
        echo = buildMathEcho(doc, opts.math);
        placeStage(stage, echo);
        if (doc && doc.body) doc.body.classList.add('qc-pattern-dance');
        var pStarted = false;
        var startPattern = function () {
          if (pStarted || gen !== generation || !stage) return;
          pStarted = true;
          beginPatternPerformance(gen, pComp, pAccent, opts.math);
        };
        Promise.race([ready.catch(function () {}),
          new Promise(function (res) { root.setTimeout(res, 30000); })])
          .then(function () {
            if (gen !== generation || !stage) return null;
            stage.classList.remove('qc-waiting');
            return frameComposition(gen, opts.kind);
          })
          .then(function () {
            if (gen !== generation) return;
            /* Backdrop stays dimmed through the stage dance;
             * clearStage restores it. */
            startTimer = root.setTimeout(startPattern,
              pStill ? 60 : 160);
          });
        return current;
      }
      var theme = resolvedTheme(opts);
      lastAchievement = opts.achievement || null;
      var composition = (opts.replay && lastDraw && lastDraw.composition)
        ? lastDraw.composition
        : selector.next(theme, { personality: opts.personality });
      lastDraw = { composition: composition };
      current = composition;
      var accent = getSeasonalAccent();
      var still = !!(hooks.reducedMotion && hooks.reducedMotion());
      stage = buildStage(doc, composition, {
        still: still,
        accentIcons: accent && accent.icons,
        achievement: opts.achievement || null
      });
      repairActorArt(stage);
      /* While pattern/fusion is the focal point, the stage does
       * not compete for space or attention; it appears when its
       * own beat begins. */
      if (opts.priority) stage.classList.add('qc-waiting');
      echo = buildMathEcho(doc, opts.math);
      placeStage(stage, echo);

      var started = false;
      function start() {
        if (started || gen !== generation || !stage) return;
        started = true;
        var epoch = audioEpoch;
        /* Resolve the audio context first (bounded unlock):
         * the performance below never waits on a late context. */
        runningContext().then(function (ctx) {
          if (gen !== generation || !stage) return;
          var celebrationMotif = motifById(composition.motif);
          function playCelebrationMusic() {
            if (finalCelebration) {
              /* A final exercise celebration: the celebration
               * song is the only music. No synthesized motif
               * is scheduled and the seasonal slot is refused
               * (scheduleSeasonal), so nothing beeps before —
               * or instead of — the song. done() is held by
               * the one shared final gate (finishFinalDone)
               * until the song has ended as well as the
               * performance, so this stage never settles to
               * Next-only mid-song either; the gate waits, it
               * does not stretch the dance — the visual
               * performance keeps exactly its length and
               * choreography; the seasonal stage glow still
               * marks the season (a visual accent, not music).
               * The song attempt itself fires just below, at
               * this same performance start. */
              if (accent) stage.classList.add('qc-seasonal');
              finishFinalDone(gen, composition.durationMs);
              return;
            }
            if (ctx && epoch === audioEpoch) {
              audioHandles.push(scheduleMotif(ctx, celebrationMotif, {
                volume: opts.kind === 'power' ? 0.075 : 0.09,
                delayMs: 0
              }));
            }
            /* Victory motif first — including its cadence
             * tail — a breath, then the holiday music in full.
             * Two musical things, different times, neither
             * cancelling the other. */
            if (!scheduleSeasonal(gen, motifEndMs(celebrationMotif) + 280)) {
              finishDoneAfter(gen, motifEndMs(celebrationMotif));
            }
          }
          /* The performance itself: dance and music share one
           * start — resolve the audio context first (bounded
           * unlock), then reveal + play together. A suspended
           * context means a silent dance, never music bursting
           * in late against it. */
          lifecycle.mark('performance', lifeGen);
          applyEmphasis(opts.math);
          stage.classList.remove('qc-waiting');
          stage.classList.add('qc-playing');
          playCelebrationMusic();
          if (finalCelebration) {
            /* The song starts with the dance it accompanies:
             * the attempt fires at the performance start, and
             * the beat dance anchors to the transport's actual
             * start resolution (beginBeatDance), so a song
             * that takes a moment to start still lands its
             * sway on the playback. A song that cannot start
             * leaves a silent visual performance — the motif
             * is removed, never a fallback. */
            songLiveSeq = presentSeq;
            fireSongAttempt(presentSeq);
          }
        });
      }
      /* The performance waits for the meaningful beats: answer
       * narration is already done before present() is called;
       * collection arrival (and pattern/fusion, when priority)
       * resolves opts.ready. The bound is only a stall guard. */
      var bound = new Promise(function (resolve) {
        root.setTimeout(resolve, opts.priority ? 30000 : 2600);
      });
      Promise.race([ready.catch(function () {}), bound]).then(function () {
        if (gen !== generation) return null;
        /* Reveal the stage into the settled layout, frame the
         * whole composition once, and only then begin the
         * synchronized dance + motif. */
        if (stage) stage.classList.remove('qc-waiting');
        return frameComposition(gen, opts.kind);
      }).then(function () {
        if (gen !== generation) return;
        startTimer = root.setTimeout(start, still ? 60 : 160);
      });
      return composition;
    }

    function placeStage(node, mathEcho) {
      var anchor = hooks.banner.querySelector('.victory-shelf, #new-mystery');
      hooks.banner.insertBefore(node, anchor);
      if (mathEcho) {
        /* Badges sit directly beneath the main answer, centred
         * around it: the equation is left-aligned, so the row is
         * offset to the answer's centre and clamped inside the
         * equation card — it never pushes the answer right. */
        var eqbar = doc.querySelector('.eqbar');
        var equation = eqbar && eqbar.querySelector('.equation');
        if (eqbar && equation && equation.parentNode === eqbar) {
          eqbar.insertBefore(mathEcho, equation.nextSibling);
          var q = doc.querySelector('#eq-q');
          if (q && q.getBoundingClientRect && mathEcho.getBoundingClientRect) {
            var barR = eqbar.getBoundingClientRect();
            var qR = q.getBoundingClientRect();
            var echoW = mathEcho.getBoundingClientRect().width;
            if (barR.width && qR.width && echoW) {
              var padL = parseFloat(root.getComputedStyle(eqbar).paddingLeft) || 0;
              var padR = parseFloat(root.getComputedStyle(eqbar).paddingRight) || 0;
              var centre = qR.left + qR.width / 2 - barR.left - padL;
              var left = Math.max(0, Math.min(centre - echoW / 2,
                barR.width - padL - padR - echoW));
              mathEcho.style.marginLeft = Math.round(left) + 'px';
            }
          }
        } else {
          hooks.banner.insertBefore(mathEcho, node);
        }
      }
    }

    function visible(node) {
      if (!node || !node.isConnected || doc.hidden) return false;
      var rect = node.getBoundingClientRect();
      var viewport = root.visualViewport;
      var top = viewport ? viewport.offsetTop : 0;
      var left = viewport ? viewport.offsetLeft : 0;
      var height = viewport ? viewport.height : root.innerHeight;
      var width = viewport ? viewport.width : root.innerWidth;
      return rect.height > 0 && rect.width > 0 &&
        Math.min(rect.bottom, top + height) - Math.max(rect.top, top) >= rect.height * 0.65 &&
        Math.min(rect.right, left + width) - Math.max(rect.left, left) >= rect.width * 0.65;
    }

    /* Model receipts are acknowledged only after a visible beat. A completed
     * animation, even one that was interrupted offscreen, carries no receipt.
     * The beat is the same for every celebration kind — character,
     * pattern completion, pattern discovery: the receipt lands once
     * the performance has visibly started, never at its end, so the
     * continuation gate (Next / review Next) releases at performance
     * start in every place. (Device report, 2026-12-24: a pattern
     * celebration's Next stayed locked for the whole dance while an
     * ordinary win's went live at the start — the pattern branch
     * used to wait for done === 'finished' here.) */
    async function presentRequired(opts, acknowledge) {
      var done = false;
      var presentGen = null;
      var explicitFallback = opts.fallback;
      var pattern = !!(opts.achievement &&
        (opts.achievement.completion || opts.achievement.discovery));
      var patternPlay = !!(opts.patternPlay && opts.patternPlay.core &&
        opts.patternPlay.core.length);
      var finished;
      if (!explicitFallback) {
        try {
          present(opts);
          presentGen = generation;
          /* Validate only the art the celebration's truth
           * depends on, by actual SVG reference resolution:
           * the primary actor (or, for a pattern stage, every
           * pattern token and the earned-stamp medallion).
           * Decorative elements — the prop, accent flakes,
           * seasonal particles — may be missing without
           * invalidating an otherwise successful celebration. */
          if (!stage) {
            explicitFallback = true;
          } else if (pattern || patternPlay) {
            var tokens = stage.querySelectorAll(
              '.qc-pattern-token, .qc-pattern-rosette');
            var medallion = stage.querySelector('.qc-achievement-stamp');
            explicitFallback = !tokens.length ||
              Array.from(tokens).some(function (item) {
                return !elementArtResolves(item);
              }) ||
              /* The earned-stamp medallion is part of the
               * stamp-pattern stage's truth only; the Pattern
               * Play stage carries no medallion by design (its
               * tokens are the whole truth). */
              (pattern && opts.achievement && opts.achievement.stamp &&
                (!medallion || !elementArtResolves(medallion)));
          } else {
            var actorEl = stage.querySelector('.qc-actor');
            var stampEl = stage.querySelector('.qc-achievement-stamp');
            explicitFallback = !elementArtResolves(actorEl) ||
              (stampEl && !elementArtResolves(stampEl));
          }
          finished = donePromise.then(function (status) { done = status; });
        } catch (error) {
          explicitFallback = true;
        }
      }
      var visibleFor = 0;
      var last = Date.now();
      var startedAt = last;
      var status = await new Promise(function (resolve) {
        function check() {
          var now = Date.now();
          if (visible(stage) && stage.classList.contains('qc-playing')) {
            visibleFor += Math.min(now - last, 65);
          } else {
            visibleFor = 0;
          }
          last = now;
          if (visibleFor >= 450) {
            resolve('presented');
          } else if (explicitFallback || done ||
              (stage && stage.classList.contains('qc-playing') && !stage.getBoundingClientRect().height) ||
              (now - startedAt > ((pattern || patternPlay) ? 25000 : 3800))) {
            resolve('fallback');
          } else {
            root.setTimeout(check, 50);
          }
        }
        check();
      });
      if (status === 'fallback') {
        /* The fallback beat belongs to this presentation: it is
         * created after cancelling the failed stage, held for
         * one foreground beat by its own handle, and cancelled
         * with the controller (clearStage) if the exercise is
         * superseded — in which case no receipt is acknowledged
         * for a beat the child never saw. */
        cancelStage();
        fallbackHandle = presentFallbackBeat(opts);
        stage = fallbackHandle.element;
        var fbStatus = await fallbackHandle.promise;
        if (fbStatus !== 'fallback') {
          return 'cancelled';
        }
        fallbackHandle = null;
      }
      acknowledge(status);
      if ((pattern || patternPlay) && finished) await finished;
      refreshDownCue();
      return status;
    }

    /* Theme switch mid-celebration: a compatible composition in
     * the other world, shown still — no dance/motif replay, no
     * reward. The guaranteed seasonal slot survives the switch. */
    function themeChanged(theme) {
      if (!stage || !current) return;
      if (current.pattern || current.patternPlay) {
        /* The pattern stage is theme-neutral truth: keep the
         * actual units, silence music, preserve seasonal slot. */
        generation++;
        var pGen = generation;
        if (startTimer) { root.clearTimeout(startTimer); startTimer = null; }
        cancelAudio();
        stage.classList.add('qc-still');
        stage.classList.add('qc-playing');
        if (!seasonalDone && !scheduleSeasonal(pGen, 700)) finishDone(pGen);
        return;
      }
      generation++;
      var gen = generation;
      if (startTimer) { root.clearTimeout(startTimer); startTimer = null; }
      cancelAudio();
      var dance = current.dance;
      var candidates = actorsForTheme(theme).filter(function (a) {
        return a.dances.indexOf(dance) !== -1;
      });
      var actor = candidates[0] || actorsForTheme(theme)[0];
      if (actor.dances.indexOf(dance) === -1) dance = actor.dances[0];
      var secondary = actor.secondaries[0];
      current = { actor: actor.id, theme: theme, secondary: secondary.art,
        role: secondary.role, dance: dance, motif: current.motif,
        personality: current.personality, durationMs: current.durationMs,
        combo: [actor.id, secondary.art, dance, current.motif].join('|') };
      selector.note(current);
      var fresh = buildStage(doc, current, { still: true, achievement: lastAchievement });
      repairActorArt(fresh);
      fresh.classList.add('qc-playing');
      stage.parentNode.replaceChild(fresh, stage);
      stage = fresh;
      if (!seasonalDone && !scheduleSeasonal(gen, 700)) finishDone(gen);
    }

    return {
      present: present,
      presentRequired: presentRequired,
      playCelebrationSong: playCelebrationSong,
      /* Resolves when this presentation is 100% finished:
       * performance plus the guaranteed seasonal slot (a final
       * celebration has no slot: performance plus the
       * celebration song, held by the one shared final gate).
       * Continuation does NOT wait for it: the receipt
       * (presentRequired) releases Next at performance start
       * for every kind, and this promise remains only for
       * callers that need the presentation's own end. */
      done: function () { return donePromise; },
      /* Resolves when the performance alone has run its
       * course — at a final celebration, without waiting
       * for the celebration song to end or stop. The
       * post-win screen's settle arms wait on this door:
       * the selection lands as the performance ends, and a
       * song still sounding simply plays over it. Each
       * present() mints a fresh promise; a superseded
       * presentation's resolves as it is cancelled, so a
       * waiter can tell its capture is stale by comparing
       * against the controller's current promise. */
      performanceDone: function () { return perfPromise; },
      /* Whether this controller grew its celebration seat
       * (the ownership gate above): a host whose seat stands
       * covers its pattern visit's own Sing on the merged
       * post-win screen, and asks this instead of assuming. */
      hasSing: function () { return !!celebSing; },
      cancel: cancel,
      cancelAudio: cancelAudio,
      themeChanged: themeChanged,
      current: function () { return current; },
      stage: function () { return stage; }
    };
  }

  var api = {
    get ACTORS() { return actors(); },
    DANCES: DANCES, MOTIFS: MOTIFS,
    actorById: actorById, motifById: motifById,
    actorsForTheme: actorsForTheme, motifsFor: motifsFor,
    motifBeats: motifBeats, motifDurationMs: motifDurationMs,
    motifEndMs: motifEndMs,
    motifEvents: motifEvents, allCompositions: allCompositions,
    seededRandom: seededRandom, createSelector: createSelector,
    lifecycle: lifecycle,
    setSeasonalAccent: setSeasonalAccent,
    getSeasonalAccent: getSeasonalAccent,
    scheduleMotif: scheduleMotif,
    scheduleSequence: scheduleSequence,
    LOOK_AGAIN_BEAT_MS: LOOK_AGAIN_BEAT_MS,
    LOOK_AGAIN_CYCLE_MS: LOOK_AGAIN_CYCLE_MS,
    seasonalDurationMs: seasonalDurationMs,
    buildStage: buildStage,
    buildPatternStage: buildPatternStage,
    buildPatternPlayStage: buildPatternPlayStage,
    buildFallback: buildFallbackStage,
    presentFallback: presentFallbackStage,
    planFraming: planFraming,
    scrollToCelebration: scrollToCelebration,
    mathEchoModel: mathEchoModel,
    buildMathEcho: buildMathEcho,
    buildSing: buildSing,
    seatSing: seatSing,
    createController: createController
  };
  root.QuestCelebration = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window === 'undefined' ? globalThis : window);
