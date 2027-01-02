/* Word Solve — the chant and response PLANS: what the clip
 * channel plays, as data (split from reading-voices.js at
 * the size cap, 2026-12-29 — the same split its warming and
 * letter halves already made). A plan is a list of
 * [voice, clipId, kind] parts: the chant's shape (whole
 * word, the target sound's clip repeated, whole word), the
 * rival response (the almost line — the teaching line that
 * names the rival letter and the sound it shares — then
 * the rival word's own chant) and the correct response
 * (the tapped letter's name when the caller names one,
 * "Good job! You're right.", then the word's own chant).
 * Praise lives ONLY in the correct response (Matt,
 * 2026-12-29: his daughter preferred the rival's old
 * "Good job — almost!" to the correct answer's praise and
 * gravitated to the almost-answer to hear it, so "Good
 * job" moved to the correct answer and the rival's praise
 * was removed outright). The builders are pure over the
 * manifests — the letter gate (reading-letter-clips.js)
 * and the word clips (reading-word-clips.js) are the only
 * authorities: a sound the gate left silent earns no
 * middle, a name it left silent earns no lead, and a part
 * vouched for one voice alone resolves to that voice in
 * every slot it is dealt (resolvePlanVoices). The channel
 * (reading-voices.js) owns loading and playback; this
 * module owns the shapes. Loaded before reading-voices.js,
 * like reading-voice-warm.js and reading-letter-channel.js. */
(function () {
  'use strict';

  /* The rival word's clip entry: a bank word's own entry,
   * or the manifest's rivals section for a non-bank rival. */
  function rivalEntry(reg, rivalId) {
    if (reg && reg.clips && reg.clips[rivalId]) {
      return reg.clips[rivalId];
    }
    if (reg && reg.rivals && reg.rivals[rivalId]) {
      return reg.rivals[rivalId];
    }
    return null;
  }
  /* A spoken phrase counts only when the word manifest
   * vouches for it (both voices passed the gate) — the
   * phrase gate, twin of the sound and name gates below. */
  function hasPhrase(reg, id) {
    return !!(reg && reg.phrases && id && reg.phrases[id]);
  }
  /* The stage-4 guide's instruction phrase id for one
   * letter: "Tap letter C" is a whole spoken sentence per letter,
   * a phrase clip like Shape Solve's tap-shape sentences —
   * it counts only when the word manifest vouches for it
   * (hasPhrase), exactly like every other phrase. The
   * line names the letter with its title (Matt,
   * 2027-01-01): "Tap letter C", never bare "Tap C" —
   * the tap itself supplies the sound. The guide speaks
   * it only when the canonical generation path
   * (scripts/generate-word-clips.py) has produced and
   * gated it, and is silent — never a substitute voice —
   * until then. The written instruction always stands. */
  function tapInstructionId(letter) {
    return letter ? 'tap-letter-' + letter : null;
  }
  /* The encoding rival's teaching line, from the rival
   * letter and the sound it shares with the target: the
   * bank's rival pairs are C<->K on /k/ and S->C on /s/
   * (reading-words.js), and the line ids name the letter
   * and the sound's spoken form (ka / ss). A pair outside
   * the table earns no line — the rival chant still
   * sounds, the plan simply opens with it. */
  function almostLineFor(letter, sound) {
    var tail = { kuh: 'ka', sss: 'ss' }[sound];
    if (!letter || !tail) return null;
    return 'almost-' + letter + '-' + tail;
  }
  /* The letter channel's authority: a sound counts only when
   * the letter manifest vouches for its clip. A sound it left
   * silent earns NO middle in a chant — never a substitute. */
  function soundVouched(sound) {
    var reg = window.ReadingLetterClips;
    return !!(reg && reg.sounds && reg.sounds[sound]);
  }
  /* The name gate, the sound gate's twin: a letter name
   * counts only when the letter manifest vouches for its
   * clip (all 26 stand vouched today — a's entry names the
   * boy alone, his the one true take; the check keeps the
   * doctrine uniform — canonical-or-silent, never a
   * substitute). */
  function nameVouched(key) {
    var reg = window.ReadingLetterClips;
    return !!(reg && reg.names && reg.names[key]);
  }
  /* A manifest entry that NAMES a voice (a string instead of
   * true) vouches for that voice alone: the planned voice
   * resolves to it, whichever slot the alternation dealt.
   * Both-voice entries (true) resolve to the planned voice,
   * untouched. */
  function clipVoice(table, key, planned) {
    var reg = window.ReadingLetterClips;
    var t = reg ? reg[table] : null;
    var v = t ? t[key] : null;
    return typeof v === 'string' ? v : planned;
  }
  function soundClipVoice(sound, planned) {
    return clipVoice('sounds', sound, planned);
  }
  /* Every plan the channel plays passes this one door: a
   * letter part whose sound (or name) is vouched for a
   * single voice is rewritten to that voice, so a boy-only
   * sound sounds in the boy's clip in BOTH alternation
   * slots — by construction, for chants, blends and key
   * taps alike, with no per-sound case anywhere else. */
  function resolvePlanVoices(plan) {
    return plan.map(function (part) {
      var m = /^letter-(sound|name)-(.+)$/.exec(part[1]);
      if (!m) return part;
      var v = clipVoice(m[1] === 'sound' ? 'sounds' : 'names',
        m[2], part[0]);
      return v === part[0] ? part : [v, part[1], part[2]];
    });
  }
  /* How many times a chant repeats its target sound: twice
   * at the word's edges (first or last sound), three times
   * in the middle, where the sound is easier to lose. */
  function soundReps(pos, count) {
    return (pos === 0 || pos === count - 1) ? 2 : 3;
  }
  /* Push a chant's middle onto a plan: the anchor sound's
   * letter clip, repeated — or nothing, when the gate left
   * that sound silent (the chant is then whole / whole). */
  function pushSoundMiddle(push, sound, reps) {
    if (!sound || !soundVouched(sound)) return;
    for (var i = 0; i < reps; i++) push('letter-sound-' + sound, 'phrase');
  }
  /* Push a tapped letter's NAME onto a plan as its lead:
   * encoding's uniform tap feedback (Matt, 2026-12-29 — no
   * silent taps). A choice tap's name is composed as the
   * FIRST part of the plan the tap sets off — the completion
   * sequence, or the next unit's chant — so the channel's
   * one-chain discipline carries it: it sounds exactly once,
   * ahead of what follows, never under it and never through
   * a parallel stopper. (A fire-and-forget name on the old
   * token would be finished in the same tick by the follow-on
   * plan's chain replacement — the tap would stay silent,
   * the very defect being fixed.) An unvouched name earns no
   * lead, as an unvouched sound earns no middle. The SOUND
   * is never the lead: a name does not give the sound away —
   * that many-to-many gap is the game — so first-tap credit
   * keeps measuring knowledge. */
  function pushNameLead(push, nameKey) {
    if (!nameKey || !nameVouched(nameKey)) return;
    push('letter-name-' + nameKey, 'phrase');
  }
  /* The decoding rival's teaching line names the rival
   * WORD (its own form of the encoding line above): the
   * line ids live in the word manifest's phrases, composed
   * by the generator for exactly the bank's rival words. */
  function almostWordLineFor(rivalId) {
    return rivalId ? 'almost-' + rivalId : null;
  }
  /* ONE plan builder for every plan the channel plays: the
   * plan is a list of parts in two alternating voices from
   * the caller's lead, and the fill callback pushes its
   * parts through the one alternating pusher — so the
   * alternation rule (strict voice alternation by plan
   * position) has exactly one implementation, and a part's
   * voice can never be hand-derived from a unit index or a
   * fixed slot (the blend's even-unit parity slip: its
   * whole word was pushed in a hard-coded voice and repeated
   * the previous part's voice on every even-unit word). */
  function buildPlan(leadGirl, fill) {
    var lead = leadGirl ? 'girl' : 'boy';
    var other = lead === 'girl' ? 'boy' : 'girl';
    var plan = [];
    function push(id, kind) {
      plan.push([plan.length % 2 === 0 ? lead : other, id, kind]);
    }
    fill(push);
    return plan;
  }
  /* The rival word's anchor: its FIRST sound (a rival earns
   * its place by it — KITE and CAT are bank words; CITY rides
   * the target's decodeRival data), an edge sound, repeated twice. */
  function rivalAnchor(rivalId) {
    var W = window.ReadingWords;
    if (!W) return null;
    var w = W.wordById ? W.wordById(rivalId) : null;
    if (w && w.units && w.units.length) {
      return { sound: w.units[0].sound, reps: 2 };
    }
    var words = W.WORDS || [];
    for (var i = 0; i < words.length; i++) {
      var dr = words[i].decodeRival;
      if (dr && dr.id === rivalId) return { sound: dr.sound, reps: 2 };
    }
    return null;
  }
  /* The rival's response plan: the almost line (when the
   * caller names one and it is vouched), then the rival's
   * chant, voices alternating from the lead. NO praise
   * sounds here, ever — praise is the correct answer's
   * alone (the rebalance in the header). An unvouched line
   * drops out and the chant still sounds. */
  function rivalPlan(reg, rivalId, girlLeads, lineId) {
    return buildPlan(girlLeads, function (push) {
      if (hasPhrase(reg, lineId)) push(lineId, 'phrase');
      var entry = rivalEntry(reg, rivalId);
      if (entry) {
        push(rivalId, 'whole');
        var anchor = rivalAnchor(rivalId);
        if (anchor) pushSoundMiddle(push, anchor.sound, anchor.reps);
        push(rivalId, 'whole');
      }
    });
  }
  /* The correct answer's plan (Matt, 2026-12-29): the praise
   * ("Good job! You're right." — the familiar "Good job"
   * lives here now, sliced from the vouched rival-era take;
   * the rebalance in the header), then the word's own chant
   * anchored on the position just answered — the rival
   * plan's exact shape, with the praise the rival lacks.
   * When the caller names the letter the completing tap
   * landed (encoding's picks do; decoding's picture pick
   * has no letter), that letter's NAME leads the plan —
   * the tap's own feedback, ahead of the praise it earned. */
  function correctPlan(reg, wordObj, pos, girlLeads, nameKey) {
    return buildPlan(girlLeads, function (push) {
      pushNameLead(push, nameKey);
      if (hasPhrase(reg, 'praise-good')) push('praise-good', 'phrase');
      if (hasPhrase(reg, 'praise-right')) push('praise-right', 'phrase');
      push(wordObj.id, 'whole');
      var units = wordObj.units || [];
      var anchor = units[pos];
      if (anchor) {
        pushSoundMiddle(push, anchor.sound, soundReps(pos, units.length));
      }
      push(wordObj.id, 'whole');
    });
  }

  /* The encounter chant's plan: whole word, the target
   * sound's clip repeated (soundReps; omitted when that
   * sound is silent), whole word again — voices
   * alternating from the caller's lead (the channel's
   * one alternation state, flipped per chant by its
   * takeLead). A stage-4 advance's landed letter leads
   * with its name (pushNameLead). */
  function chantPlan(wordObj, pos, girlLeads, nameKey) {
    return buildPlan(girlLeads, function (push) {
      pushNameLead(push, nameKey);
      push(wordObj.id, 'whole');
      var units = wordObj.units || [];
      var anchor = units[pos];
      if (anchor) {
        pushSoundMiddle(push, anchor.sound, soundReps(pos, units.length));
      }
      push(wordObj.id, 'whole');
    });
  }

  window.ReadingPlans = { rivalEntry: rivalEntry,
    hasPhrase: hasPhrase, tapInstructionId: tapInstructionId,
    almostLineFor: almostLineFor,
    almostWordLineFor: almostWordLineFor, buildPlan: buildPlan,
    soundVouched: soundVouched, nameVouched: nameVouched,
    soundClipVoice: soundClipVoice,
    resolvePlanVoices: resolvePlanVoices, soundReps: soundReps,
    pushSoundMiddle: pushSoundMiddle, pushNameLead: pushNameLead,
    chantPlan: chantPlan, rivalPlan: rivalPlan, correctPlan: correctPlan };
})();
