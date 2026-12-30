/* Word Solve — the chant and response PLANS: what the clip
 * channel plays, as data (split from reading-voices.js at
 * the size cap, 2026-12-29 — the same split its warming and
 * letter halves already made). A plan is a list of
 * [voice, clipId, kind] parts: the chant's shape (whole
 * word, the target sound's clip repeated, whole word), the
 * rival response (the gated praise, then the rival word's
 * own chant) and the correct response (the tapped letter's
 * name when the caller names one, the greater praise, then
 * the word's own chant). The builders are pure over the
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
  function hasPraise(reg) {
    return !!(reg && reg.phrases && reg.phrases['praise-almost']);
  }
  function hasGreatPraise(reg) {
    return !!(reg && reg.phrases && reg.phrases['praise-great']);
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
   * clip (all 26 stand vouched today; the check keeps the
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
  /* The response plan: the praise phrase (when vouched), then
   * the rival's chant, voices alternating from the lead. */
  function rivalPlan(reg, rivalId, girlLeads) {
    var lead = girlLeads ? 'girl' : 'boy';
    var other = lead === 'girl' ? 'boy' : 'girl';
    var plan = [];
    function push(id, kind) {
      plan.push([plan.length % 2 === 0 ? lead : other, id, kind]);
    }
    if (hasPraise(reg)) push('praise-almost', 'phrase');
    var entry = rivalEntry(reg, rivalId);
    if (entry) {
      push(rivalId, 'whole');
      var anchor = rivalAnchor(rivalId);
      if (anchor) pushSoundMiddle(push, anchor.sound, anchor.reps);
      push(rivalId, 'whole');
    }
    return plan;
  }
  /* The correct answer's plan (Matt, 2026-12-29): the greater
   * praise ("Great job. You're right."), then the word's own
   * chant anchored on the position just answered — the rival
   * plan's exact shape, one rung up. When the caller names
   * the letter the completing tap landed (encoding's picks
   * do; decoding's picture pick has no letter), that letter's
   * NAME leads the plan — the tap's own feedback, ahead of
   * the praise it earned. */
  function correctPlan(reg, wordObj, pos, girlLeads, nameKey) {
    var lead = girlLeads ? 'girl' : 'boy';
    var other = lead === 'girl' ? 'boy' : 'girl';
    var plan = [];
    function push(id, kind) {
      plan.push([plan.length % 2 === 0 ? lead : other, id, kind]);
    }
    pushNameLead(push, nameKey);
    if (hasGreatPraise(reg)) push('praise-great', 'phrase');
    push(wordObj.id, 'whole');
    var units = wordObj.units || [];
    var anchor = units[pos];
    if (anchor) {
      pushSoundMiddle(push, anchor.sound, soundReps(pos, units.length));
    }
    push(wordObj.id, 'whole');
    return plan;
  }

  window.ReadingPlans = { rivalEntry: rivalEntry,
    hasPraise: hasPraise, hasGreatPraise: hasGreatPraise,
    soundVouched: soundVouched, nameVouched: nameVouched,
    soundClipVoice: soundClipVoice,
    resolvePlanVoices: resolvePlanVoices, soundReps: soundReps,
    pushSoundMiddle: pushSoundMiddle, pushNameLead: pushNameLead,
    rivalPlan: rivalPlan, correctPlan: correctPlan };
})();
