/* Word Solve — the chant channel's letter-clip half, split
 * from reading-voices.js at the size cap (2026-12-29): the
 * per-key speech and the stage-4 blend, as plans over the
 * channel's plan machinery, handed in at create() — the
 * loader, the manifests and the voice resolution stay the
 * channel's own, so a plan built here resolves exactly
 * like a chant's. Loaded before reading-voices.js, like
 * reading-voice-warm.js.
 *
 * The unification rules this half lives by (2026-12-29):
 * the vouched gates are the plan builders' own
 * (reading-plans.js — soundVouched / nameVouched), never a
 * second read of the letter manifest; the blend is built
 * through the one alternating plan builder (buildPlan), so
 * its voices alternate by plan position like every other
 * plan's; and the lead comes from the channel's ONE
 * alternation state (shared.takeLead) — this half keeps no
 * flip-flop of its own. */
(function () {
  'use strict';

  /* The plan builders are the gates' and the builder's one
   * source; bound lazily, at call time, like the letter
   * manifest's own readers — this module loads before
   * reading-plans.js, and nothing speaks until the page
   * has booted. */
  function plans() { return window.ReadingPlans || null; }

  /* The tap dedupe dance, ONE body under both claiming
   * tap entries of this channel (speakLetter and
   * speakWord — the same rule on the same door, never
   * two copies): tap dedupe (Matt, 2026-12-31) — a
   * re-tap of a key while its own clip is still sounding
   * does not restart it: the shared tap guard's claim
   * for this clip is still held, so no new chain starts
   * (a new chain is what would cut the sounding clip at
   * the channel's door); the tap's end chains to the
   * claim's release, settling when the sounding clip
   * ends or is cut. Returns { deduped: true } for such a
   * re-tap (the caller starts nothing), else
   * { deduped: false, claim } with a fresh claim the
   * caller hands to releaseTap when its chain ends. The
   * claim names the clip, not the voice: the channel
   * alternates voices across taps by design, and the
   * clip is the same clip in either voice — and a
   * deduped tap does not consume the alternation (the
   * callers run takeLead only on a claim that starts a
   * sound). The tap still previews/selects at the
   * keyboard, exactly as always — only the retrigger
   * dedupes. A different key claims in its turn and cuts
   * in at the channel exactly as before; a fresh tap
   * after the clip ends claims again, because the
   * chain's own end releases the handle. */
  function claimTap(shared, tapKey, onstart, onend) {
    var guard = shared.tapGuard;
    if (guard && guard.active(tapKey)) {
      if (onstart) onstart();
      if (onend) guard.onRelease(tapKey, function () { onend(false); });
      return { deduped: true, claim: null };
    }
    return { deduped: false, claim: guard ? guard.claim(tapKey) : null };
  }
  function releaseTap(shared, claim) {
    if (shared.tapGuard) shared.tapGuard.release(claim);
  }

  /* The per-key speech, on the clip channel's plan machinery:
   * a letter SOUND (decoding's key taps) or NAME (encoding's
   * minor-key taps, wrong-pick feedback) as a one-clip plan.
   * The letter manifest is the only authority, read through
   * the plan builders' gates: an unvouched key is silent,
   * device speech never substituted. Voices alternate across
   * taps unless the caller pins one. */
  function createLetterChannel(shared) {
    function canPlay() {
      return typeof fetch === 'function' &&
        !!(window.AudioContext || window.webkitAudioContext);
    }
    function speakLetter(token, kind, key, voice, onend, onstart) {
      /* Tap-originated speech: while a narration hold
       * stands on the channel (narration-hold.js — the
       * correct and rival responses hold the voice), a
       * key tap yields at the door: it settles at once,
       * sounds nothing, queues nothing and claims no
       * dedupe slot; the tap still previews/selects at
       * the keyboard, exactly as always. */
      if (shared.narration.held()) { if (onend) onend(false); return; }
      var P = plans();
      var vouched = P && (kind === 'sound'
        ? P.soundVouched(key) : P.nameVouched(key));
      if (!vouched || !canPlay()) {
        shared.visualChant(onend, onstart); // unvouched: silent
        return;
      }
      /* Tap dedupe (claimTap, above): a re-tap of this
       * key while its own clip still sounds claims
       * nothing and starts no chain. */
      var tap = claimTap(shared, 'letter-' + kind + '-' + key, onstart, onend);
      if (tap.deduped) return;
      var v = voice || (shared.takeLead() ? 'girl' : 'boy');
      /* The tap takes its fresh token HERE, at the sound
       * point (2027-01-02): the page passes the standing
       * token in, so a tap that yields above (a narration
       * hold standing) never moves the page token the held
       * narration's step guard reads — the yield costs the
       * narration nothing. A tap that will sound bumps
       * first, so its chain cuts whatever one-shot is
       * sounding (tap-to-tap pre-emption) and its own step
       * guard reads its own token. The bump the page once
       * did at the call site could not tell the two apart. */
      var tk = shared.bumpToken ? shared.bumpToken() : token;
      shared.startClipChant(tk,
        [[v, 'letter-' + kind + '-' + key, 'phrase']], function (interrupted) {
          releaseTap(shared, tap.claim);
          if (onend) onend(interrupted);
        }, onstart);
    }
    /* A whole word, as a one-clip plan (decoding's picture
     * taps: tapping a choice picture HEARS its word — the
     * preview's sound, never an answer). The word manifest
     * is the only authority, read through the plan builders'
     * own entry resolver — a bank word's entry, or the
     * rivals section for a non-bank rival (KITE, CITY: a
     * rival picture's tap must hear its word too) — and a
     * word without a verified entry is silent, device
     * speech never substituted. */
    function speakWord(token, wordId, onend, onstart) {
      /* Tap-originated speech (a choice picture's tap):
       * the speakLetter yield — while a narration hold
       * stands it settles at once and sounds nothing. */
      if (shared.narration.held()) { if (onend) onend(false); return; }
      var P = plans();
      var entry = P ? P.rivalEntry(shared.registry(), wordId) : null;
      if (!entry || !canPlay()) {
        shared.visualChant(onend, onstart); // unvouched: silent
        return;
      }
      /* Tap dedupe, the claimTap rule on the same door:
       * a picture re-tapped while its word is still
       * sounding does not restart the word. */
      var tap = claimTap(shared, 'word-' + wordId, onstart, onend);
      if (tap.deduped) return;
      var v = shared.takeLead() ? 'girl' : 'boy';
      var tk = shared.bumpToken ? shared.bumpToken() : token; // the speakLetter rule: the fresh token is taken at the sound point
      shared.startClipChant(tk, [[v, wordId, 'whole']],
        function (interrupted) {
          releaseTap(shared, tap.claim);
          if (onend) onend(interrupted);
        }, onstart);
    }
    /* One vouched phrase, in a caller-pinned voice (the
     * stage-4 guide's instruction: "Tap letter C" in the teaching
     * voice). The word manifest is the only authority, read
     * through the plan builders' phrase gate: an unvouched
     * phrase is silent, device speech never substituted —
     * the guide's written instruction stands either way, and
     * the caller's end still fires, so its sequence (the
     * gap, the next step) never waits on a missing clip. */
    function speakPhrase(token, phraseId, voice, onend, onstart) {
      var P = plans();
      if (!P || !P.hasPhrase(shared.registry(), phraseId) || !canPlay()) {
        shared.visualChant(onend, onstart); // unvouched: silent
        return;
      }
      shared.narration.supersede(); // a begin through the door: it supersedes any held narration (narration-hold.js)
      shared.startClipChant(token, [[voice, phraseId, 'phrase']],
        onend, onstart);
    }
    /* The stage-4 guide's per-step feedback, as ONE plan so
     * its parts can never cut each other: the tapped letter's
     * sound in the TEACHING voice, then the congratulations
     * ("Good job!" — the vouched praise-good phrase) in the
     * PRAISE voice, the other canonical voice, so the child
     * learns which voice teaches and which celebrates (Matt,
     * 2026-12-31: the congratulations and the tapping
     * instruction are separate voices). A part the gates left
     * silent earns no place in the plan; an empty plan is the
     * visual settle, and the end still fires. */
    function speakGuidedTap(token, soundKey, teachVoice, praiseVoice,
        onend, onstart) {
      /* Tap-originated feedback: the speakLetter yield —
       * while a narration hold stands (the guide's own
       * blend or replay, a response from the chant
       * channel) it settles at once and sounds nothing. */
      if (shared.narration.held()) { if (onend) onend(false); return; }
      var P = plans();
      var plan = [];
      if (P && P.soundVouched(soundKey)) {
        plan.push([teachVoice, 'letter-sound-' + soundKey, 'phrase']);
      }
      /* No praise voice named, no praise in the plan: the
       * guide names none on the final step, whose praise
       * belongs to the completion it hands over to. */
      if (praiseVoice && P && P.hasPhrase(shared.registry(), 'praise-good')) {
        plan.push([praiseVoice, 'praise-good', 'phrase']);
      }
      if (!plan.length || !canPlay()) {
        shared.visualChant(onend, onstart);
        return;
      }
      shared.startClipChant(token, plan, onend, onstart);
    }
    /* The stage-4 blend, as clips: each unit's sound clip in
     * turn (an unvouched sound earns no part — pushSoundMiddle
     * applies the gate), then the whole word, all through the
     * one plan builder, so the whole word takes the NEXT
     * alternating voice after the last sound, on even-unit
     * words too (the hand-rolled blend once pushed it in a
     * fixed voice and repeated the previous part's). */
    function speakBlend(token, wordObj, onend, onstart) {
      var reg = shared.registry();
      var entry = reg && reg.clips ? reg.clips[wordObj.id] : null;
      var P = plans();
      if (!entry || !P || !canPlay()) {
        shared.visualChant(onend, onstart);
        return;
      }
      var plan = P.buildPlan(shared.takeLead(), function (push) {
        (wordObj.units || []).forEach(function (u) {
          P.pushSoundMiddle(push, u.sound, 1);
        });
        push(wordObj.id, 'whole');
      });
      /* The blend is the completed sequence's payoff —
       * narration: it supersedes and holds the voice
       * until its chain settles (narration-hold.js). */
      shared.startClipChant(token, plan,
        shared.narration.narrate(onend), onstart);
    }
    /* Hear again on the guide's screen: the replay of the
     * CURRENT instruction. While no tap-letter-<letter>
     * phrase stands vouched, the instruction itself cannot
     * sound (Matt's device, 2027-01-01: the seat made no
     * sound, however often tapped) — so the replay sounds
     * the current letter's SOUND in the teaching voice
     * instead: the step's given content, named in writing
     * on the card, whose sound is what the step teaches.
     * A Hear again seat is never dead. The vouched phrase
     * is consulted FIRST, so the day the tap clips land
     * the replay speaks the instruction itself with no
     * change here. The guide's ISSUED instruction is not
     * this door: it stays phrase-or-silent (speakPhrase). */
    function speakReplay(token, letter, soundKey, voice, onend, onstart) {
      var P = plans();
      var pid = P && P.tapInstructionId ? P.tapInstructionId(letter) : null;
      /* Hear again is a BEGIN through this door (the
       * arrival rule): its replay supersedes a held
       * narration — one release for the old — and holds
       * the voice for its own sounding, never queued
       * behind the bound and never dropped (narration-
       * hold.js). */
      if (pid && P.hasPhrase(shared.registry(), pid) && canPlay()) {
        shared.startClipChant(token, [[voice, pid, 'phrase']],
          shared.narration.narrate(onend), onstart);
        return;
      }
      if (P && P.soundVouched(soundKey) && canPlay()) {
        shared.startClipChant(token, [[voice, 'letter-sound-' + soundKey, 'phrase']],
          shared.narration.narrate(onend), onstart);
        return;
      }
      shared.visualChant(onend, onstart);
    }
    return { speakLetter: speakLetter, speakBlend: speakBlend,
      speakWord: speakWord, speakPhrase: speakPhrase,
      speakGuidedTap: speakGuidedTap, speakReplay: speakReplay };
  }

  window.ReadingLetterChannel = { create: createLetterChannel };
})();
