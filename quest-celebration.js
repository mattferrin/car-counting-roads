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
 * its randomness is a private seeded stream. Decorative
 * performance never blocks the next problem; starting one cancels
 * obsolete animation and already-scheduled audio cleanly.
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
  var ACTORS = [
    /* cars theme */
    { id: 'truck', theme: 'cars', art: 'truck', kind: 'vehicle', label: 'monster truck',
      secondaries: [
        { art: 'worlds/speed-puff', role: 'trail' },
        { art: 'worlds/flag', role: 'destination' },
        { art: 'celebrations/sparkles', role: 'burst' },
        { art: 'celebrations/burst', role: 'burst' }],
      dances: ['wheelie', 'bounce', 'dash', 'hop', 'wiggle'],
      personalities: ['playful', 'bouncy', 'adventurous'] },
    { id: 'car', theme: 'cars', art: 'worlds/car', kind: 'vehicle', label: 'car',
      secondaries: [
        { art: 'worlds/speed-puff', role: 'trail' },
        { art: 'worlds/flag', role: 'destination' },
        { art: 'celebrations/star', role: 'prop' },
        { art: 'celebrations/sparkles', role: 'burst' }],
      dances: ['dash', 'bounce', 'sway', 'hop', 'duet'],
      personalities: ['playful', 'bouncy', 'triumphant'] },
    { id: 'taxi', theme: 'cars', art: 'worlds/taxi', kind: 'vehicle', label: 'taxi',
      secondaries: [
        { art: 'worlds/speed-puff', role: 'trail' },
        { art: 'worlds/flag', role: 'destination' },
        { art: 'celebrations/sparkles', role: 'burst' },
        { art: 'celebrations/coin', role: 'emerge' }],
      dances: ['dash', 'sway', 'bounce', 'wiggle', 'duet'],
      personalities: ['playful', 'bouncy', 'triumphant'] },
    { id: 'rocket', theme: 'cars', art: 'worlds/rocket', kind: 'sky', label: 'rocket',
      secondaries: [
        { art: 'worlds/flame', role: 'trail' },
        { art: 'celebrations/glowing-star', role: 'glow' },
        { art: 'celebrations/sparkles', role: 'burst' },
        { art: 'celebrations/burst', role: 'burst' }],
      dances: ['launch', 'float', 'spin', 'sway'],
      personalities: ['adventurous', 'triumphant', 'magical'] },
    /* mermaids theme */
    { id: 'dolphin', theme: 'mermaids', art: 'worlds/dolphin', kind: 'water', label: 'dolphin',
      secondaries: [
        { art: 'worlds/water', role: 'trail' },
        { art: 'worlds/bubbles', role: 'rise' },
        { art: 'worlds/shell', role: 'prop' },
        { art: 'celebrations/sparkles', role: 'burst' }],
      dances: ['leap', 'glide', 'spin', 'bounce', 'duet'],
      personalities: ['playful', 'gentle', 'bouncy'] },
    { id: 'whale', theme: 'mermaids', art: 'worlds/whale', kind: 'water', label: 'whale',
      secondaries: [
        { art: 'worlds/bubbles', role: 'rise' },
        { art: 'worlds/water', role: 'trail' },
        { art: 'celebrations/star', role: 'prop' },
        { art: 'celebrations/heart', role: 'prop' }],
      dances: ['glide', 'sway', 'float', 'bounce'],
      personalities: ['gentle', 'magical', 'playful'] },
    { id: 'octopus', theme: 'mermaids', art: 'worlds/octopus', kind: 'water', label: 'octopus',
      secondaries: [
        { art: 'worlds/shell', role: 'prop' },
        { art: 'worlds/bubbles', role: 'rise' },
        { art: 'celebrations/gem', role: 'prop' },
        { art: 'celebrations/heart', role: 'prop' }],
      dances: ['wiggle', 'sway', 'bounce', 'spin', 'duet'],
      personalities: ['playful', 'bouncy', 'gentle'] },
    { id: 'mermaid', theme: 'mermaids', art: 'mermaid', kind: 'water', label: 'mermaid',
      secondaries: [
        { art: 'worlds/bubbles', role: 'rise' },
        { art: 'worlds/shell', role: 'prop' },
        { art: 'celebrations/sparkles', role: 'burst' },
        { art: 'celebrations/gem', role: 'prop' }],
      dances: ['glide', 'sway', 'spin', 'leap', 'duet'],
      personalities: ['gentle', 'magical', 'playful'] },
    /* theme-neutral treasures, at home in both worlds */
    { id: 'chest', theme: 'both', art: 'celebrations/treasure-chest-closed', kind: 'treasure', label: 'treasure chest',
      secondaries: [
        { art: 'celebrations/coin', role: 'emerge' },
        { art: 'celebrations/gem', role: 'emerge' },
        { art: 'celebrations/sparkles', role: 'burst' },
        { art: 'celebrations/glowing-star', role: 'glow' },
        { art: 'celebrations/money-bag', role: 'prop' }],
      dances: ['bounce', 'wiggle', 'hop', 'duet', 'spin'],
      personalities: ['triumphant', 'magical', 'playful'] },
    { id: 'star', theme: 'both', art: 'celebrations/star', kind: 'sky', label: 'smiling star',
      secondaries: [
        { art: 'celebrations/sparkles', role: 'burst' },
        { art: 'celebrations/heart', role: 'prop' },
        { art: 'celebrations/party', role: 'burst' },
        { art: 'celebrations/glowing-star', role: 'glow' }],
      dances: ['spin', 'bounce', 'float', 'sway', 'hop'],
      personalities: ['magical', 'playful', 'gentle'] },
    { id: 'gem', theme: 'both', art: 'celebrations/gem', kind: 'treasure', label: 'gem',
      secondaries: [
        { art: 'celebrations/sparkles', role: 'burst' },
        { art: 'celebrations/glowing-star', role: 'glow' },
        { art: 'celebrations/coin', role: 'prop' },
        { art: 'celebrations/heart', role: 'prop' }],
      dances: ['float', 'spin', 'bounce', 'sway'],
      personalities: ['magical', 'gentle', 'triumphant'] },
    { id: 'party', theme: 'both', art: 'celebrations/party', kind: 'sky', label: 'party popper',
      secondaries: [
        { art: 'celebrations/sparkles', role: 'burst' },
        { art: 'celebrations/burst', role: 'burst' },
        { art: 'celebrations/star', role: 'prop' },
        { art: 'celebrations/heart', role: 'prop' }],
      dances: ['bounce', 'wiggle', 'hop', 'spin'],
      personalities: ['playful', 'bouncy', 'triumphant'] }
  ];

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

  function actorById(id) {
    for (var i = 0; i < ACTORS.length; i++) if (ACTORS[i].id === id) return ACTORS[i];
    return null;
  }
  function motifById(id) {
    for (var i = 0; i < MOTIFS.length; i++) if (MOTIFS[i].id === id) return MOTIFS[i];
    return null;
  }
  function actorsForTheme(theme) {
    return ACTORS.filter(function (a) { return a.theme === theme || a.theme === 'both'; });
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
  function motifDurationMs(motif) { return Math.round(motifBeats(motif) * motif.stepMs); }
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
    var events = motif.notes.map(function (n) {
      return { freq: degreeFreq(motif, n[0]), atMs: Math.round(n[1] * motif.stepMs),
        durMs: Math.round(n[2] * motif.stepMs * 1.15), kind: 'note' };
    });
    var landAt = Math.round((motifBeats(motif) - 1) * motif.stepMs);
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
    ACTORS.forEach(function (actor) {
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
      theme = theme === 'mermaids' ? 'mermaids' : 'cars';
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
    return { next: next, recent: recent,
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
   * completion, it never traps the child. */
  var seasonalAccent = null;
  function setSeasonalAccent(accent) { seasonalAccent = accent || null; }
  function getSeasonalAccent() { return seasonalAccent; }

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

  /* ---------------- stage rendering ---------------- */
  var TRUCK = '<svg viewBox="0 0 90 60" width="90" height="60" focusable="false" aria-hidden="true">' +
    '<use href="#car-gold" x="2" y="0" width="86" height="51"></use>' +
    '<path d="M24 44 H66" stroke="#433257" stroke-width="8"></path>' +
    '<circle cx="24" cy="44" r="14" fill="#212934" stroke="#654f69" stroke-width="3"></circle>' +
    '<circle cx="66" cy="44" r="14" fill="#212934" stroke="#654f69" stroke-width="3"></circle>' +
    '<circle cx="24" cy="44" r="5" fill="#c7dcf8"></circle>' +
    '<circle cx="66" cy="44" r="5" fill="#c7dcf8"></circle></svg>';
  var MERMAID = '<svg viewBox="0 0 460 266" width="104" height="60" focusable="false" aria-hidden="true">' +
    '<use href="#mermaid-teal"></use></svg>';

  function actorHtml(actor) {
    if (actor.art === 'truck') return TRUCK;
    if (actor.art === 'mermaid') return MERMAID;
    var LT = root.LittleTreasures;
    return LT && LT.has(actor.art) ? LT.html(actor.art, 'qc-actor-icon') : '';
  }
  function propHtml(art) {
    var LT = root.LittleTreasures;
    return LT && LT.has(art) ? LT.html(art, 'qc-prop-icon') : '';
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
    stage.appendChild(prop);
    stage.appendChild(actorEl);
    return stage;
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
    var audioHandles = [];
    var current = null;
    var startTimer = null;
    var seasonalTimer = null;
    var seasonalDone = false;
    var lifeGen = null;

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
    function clearStage() {
      if (startTimer) { root.clearTimeout(startTimer); startTimer = null; }
      if (seasonalTimer) { root.clearTimeout(seasonalTimer); seasonalTimer = null; }
      cancelAudio();
      if (stage && stage.parentNode) stage.parentNode.removeChild(stage);
      stage = null;
      current = null;
      seasonalDone = false;
    }
    function cancel() {
      generation++;
      clearStage();
    }

    function runningContext() {
      if (!hooks.soundOn || !hooks.soundOn() || !hooks.audioContext) {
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
        : (ctx.resume ? Promise.resolve(ctx.resume()).catch(function () {})
                      : Promise.resolve());
      return Promise.race([unlock,
        new Promise(function (res) { root.setTimeout(res, 800); })])
        .then(function () {
          return ctx.state === 'running' ? ctx : null;
        });
    }

    /* The guaranteed seasonal slot: the holiday's full music,
     * exactly once, at its own deliberate time. */
    function scheduleSeasonal(gen, delayMs) {
      var accent = getSeasonalAccent();
      if (!accent || !accent.notes || !accent.notes.length || seasonalDone) return;
      if (seasonalTimer) root.clearTimeout(seasonalTimer);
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
        runningContext().then(function (ctx) {
          if (!ctx || gen !== generation || epoch !== audioEpoch) return;
          audioHandles.push(scheduleSequence(ctx, accent.notes,
            accent.stepMs || 160, { volume: 0.07 }));
        });
      }, delayMs);
    }

    /* Present the decorative performance for a completed win.
     * opts: { kind, theme, ready (promise for collection/pattern/
     * fusion presentation), priority (pattern/fusion must finish
     * first), personality, lifeGen }. Continuation controls are
     * already live; this never gates them. Returns the
     * composition, or null when this win kind gets no stage
     * (Super chest keeps its own payoff; its seasonal slot is
     * still scheduled, after collection and the chest cheer). */
    function present(opts) {
      opts = opts || {};
      cancel();
      var gen = generation;
      lifeGen = opts.lifeGen != null ? opts.lifeGen : null;
      var ready = opts.ready && typeof opts.ready.then === 'function'
        ? opts.ready : Promise.resolve();
      if (opts.kind === 'super') {
        Promise.race([ready.catch(function () {}),
          new Promise(function (res) { root.setTimeout(res, 30000); })])
          .then(function () {
            if (gen !== generation) return;
            /* After the chest cheer tail (~1.75s), never inside it. */
            scheduleSeasonal(gen, 1950);
          });
        return null;
      }
      var theme = opts.theme === 'mermaids' ? 'mermaids' : 'cars';
      var composition = selector.next(theme, { personality: opts.personality });
      current = composition;
      var accent = getSeasonalAccent();
      var still = !!(hooks.reducedMotion && hooks.reducedMotion());
      stage = buildStage(doc, composition, {
        still: still,
        accentIcons: accent && accent.icons
      });
      /* While pattern/fusion is the focal point, the stage does
       * not compete for space or attention; it appears when its
       * own beat begins. */
      if (opts.priority) stage.classList.add('qc-waiting');
      hooks.banner.appendChild(stage);

      var started = false;
      function start() {
        if (started || gen !== generation || !stage) return;
        started = true;
        var epoch = audioEpoch;
        /* Dance and music share one start: resolve the audio
         * context first (bounded unlock), then reveal + play
         * together. A suspended context means a silent dance,
         * never music bursting in late against it. */
        runningContext().then(function (ctx) {
          if (gen !== generation || !stage) return;
          lifecycle.mark('performance', lifeGen);
          stage.classList.remove('qc-waiting');
          stage.classList.add('qc-playing');
          if (ctx && epoch === audioEpoch) {
            audioHandles.push(scheduleMotif(ctx,
              motifById(composition.motif), {
                volume: opts.kind === 'power' ? 0.075 : 0.09
              }));
          }
          /* Victory motif first — including its cadence tail —
           * a breath, then the holiday music in full. Two
           * musical things, different times, neither cancelling
           * the other. */
          scheduleSeasonal(gen,
            motifEndMs(motifById(composition.motif)) + 280);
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
        if (gen !== generation) return;
        startTimer = root.setTimeout(start, still ? 60 : 220);
      });
      return composition;
    }

    /* Theme switch mid-celebration: a compatible composition in
     * the other world, shown still — no dance/motif replay, no
     * reward. The guaranteed seasonal slot survives the switch. */
    function themeChanged(theme) {
      if (!stage || !current) return;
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
      var fresh = buildStage(doc, current, { still: true });
      fresh.classList.add('qc-playing');
      stage.parentNode.replaceChild(fresh, stage);
      stage = fresh;
      if (!seasonalDone) scheduleSeasonal(gen, 700);
    }

    return {
      present: present,
      cancel: cancel,
      cancelAudio: cancelAudio,
      themeChanged: themeChanged,
      current: function () { return current; },
      stage: function () { return stage; }
    };
  }

  var api = {
    ACTORS: ACTORS, DANCES: DANCES, MOTIFS: MOTIFS,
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
    seasonalDurationMs: seasonalDurationMs,
    buildStage: buildStage,
    createController: createController
  };
  root.QuestCelebration = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
