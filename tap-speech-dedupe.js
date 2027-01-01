/* Tap speech dedupe — the ONE shared guard behind every
 * key-tap sound (Matt, 2026-12-31, from his own play on the
 * Super keypad and the Word keyboard).
 *
 * The split he named: tapping DIFFERENT keys is fine — each
 * tap cuts the previous sound and starts the new one (the
 * doors' standing supersession, unchanged). But tapping ONE
 * key as fast as possible restarted that key's sound from
 * zero on every tap — "sev-sev-sev-seven" — a noise machine
 * a child can run forever.
 *
 * The rule, implemented here once and consulted by every
 * speech door that serves a key tap (the QuestAudio
 * transport behind the arithmetic keypad, CountingVoices
 * behind the Count pad, the ReadingVoices letter channel
 * behind the Word keyboard — any other tap surface speaking
 * through one of those doors inherits it):
 *
 *   a key re-tapped while ITS OWN sound is still sounding
 *   does not restart the sound. A burst of taps during one
 *   playback produces exactly that one sound. The tap still
 *   registers as input and still answers visually at its own
 *   surface — only the sound retrigger is deduped, here, at
 *   the door, never in a pad's tap handler.
 *
 *   a DIFFERENT key's tap is untouched: it claims the guard
 *   for itself, which releases the previous key's claim (and
 *   fires its release waiters, so a deduped tap's done lands
 *   exactly when the sound it rode on ends or is cut), and
 *   the door cuts and speaks the new key exactly as before.
 *
 *   NOTHING is queued: no trailing or catch-up playback is
 *   ever scheduled. A fresh tap made after the sound ended
 *   claims again and speaks again, because the door releases
 *   its claim handle when its playback finishes.
 *
 * One guard instance per speech channel (each door creates
 * its own via create()); the identity a door claims is its
 * own clip identity for the tap (voice + fragment for the
 * number doors; the letter clip's kind + key for Word, whose
 * voices alternate across taps by design — the letter's
 * sound is the same sound in either voice, so the claim
 * ignores the alternating voice there). Claims are handles:
 * only the door call that took a claim can release it, so a
 * superseded playback's late settle can never release a
 * newer claim for the same key. A door whose page never
 * loaded this module simply has no guard and keeps the
 * pre-dedupe behaviour — the doors all treat the guard as
 * optional, exactly like their other optional surfaces.
 */
(function (root) {
  'use strict';

  function create() {
    var active = null; // the live claim handle {key}, or null
    var waiters = []; // {key, fn} — fired when key's claim ends

    function fire(key) {
      var mine = [];
      waiters = waiters.filter(function (w) {
        if (w.key === key) { mine.push(w.fn); return false; }
        return true;
      });
      mine.forEach(function (fn) {
        try { fn(); } catch (e) { /* a waiter's settle never breaks the door */ }
      });
    }

    return {
      /* Claim key for a new tap sound. Returns the claim
       * handle, or null when the SAME key's sound is already
       * claimed (sounding or starting): the caller dedupes —
       * no restart, no cut. A claim for a different key
       * supersedes: the previous key's waiters fire (its
       * sound is being cut by the caller's own supersession)
       * and the claim moves. */
      claim: function (key) {
        if (active && active.key === key) return null;
        if (active) fire(active.key);
        active = { key: key };
        return active;
      },
      /* Whether key's sound is the one currently claimed. */
      active: function (key) { return !!active && active.key === key; },
      /* The door releases its claim handle when its playback
       * finishes (naturally, or by a cut the door itself
       * performed): the next fresh tap of that key speaks
       * again. Releasing a handle that no longer holds the
       * claim is a no-op — its key's waiters already fired
       * when the claim moved. */
      release: function (handle) {
        if (!handle || active !== handle) return;
        active = null;
        fire(handle.key);
      },
      /* Drop the claim outright (a door-wide stop): its
       * key's waiters fire, and a later claim for the same
       * key starts fresh — the stopped playback's own late
       * release is then a no-op against its stale handle. */
      clear: function () {
        if (!active) return;
        var key = active.key;
        active = null;
        fire(key);
      },
      /* Fire fn when key's claim ends; at once if key does
       * not hold the claim now. A deduped tap chains its
       * done here, so it settles exactly when the sound it
       * rode on ends or is cut — never on a timer. */
      onRelease: function (key, fn) {
        if (!active || active.key !== key) { fn(); return; }
        waiters.push({ key: key, fn: fn });
      }
    };
  }

  var api = { create: create };
  root.TapSpeechDedupe = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window === 'undefined' ? globalThis : window);
