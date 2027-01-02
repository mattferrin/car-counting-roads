/* Word Solve letter clips: which letter SOUNDS (the
 * decoding keyboard's key taps) and letter NAMES (the
 * encoding keyboard's minor-key taps and wrong-pick
 * feedback) exist as canonical clips and passed the
 * Whisper verification gate
 * (scripts/generate-letter-clips.py). A sound or name
 * listed true plays from audio/<voice>/letter-<kind>-
 * <key>.mp3 in the two canonical voices; one listed
 * under a voice name ("boy") is vouched for that
 * voice alone, and every slot the alternation deals
 * it resolves to that voice's clip; one listed in
 * silentSounds / silentNames failed the gate and its
 * tap is SILENT — device speech is never substituted.
 * Generated file; do not hand-edit. */
(function (root) {
  'use strict';
  root.ReadingLetterClips = {
    sounds: {
          "ah": true,
          "aw": true,
          "ay": "boy",
          "bbb": true,
          "buh": true,
          "duh": true,
          "eh": true,
          "er": true,
          "eye": true,
          "fff": true,
          "guh": true,
          "huh": true,
          "juh": true,
          "ks": true,
          "kuh": true,
          "lll": true,
          "mmm": true,
          "ng": true,
          "nnn": true,
          "oh": true,
          "ooo": true,
          "puh": true,
          "rrr": true,
          "shh": true,
          "sss": true,
          "tuh": true,
          "uh": true,
          "vvv": true,
          "wuh": true,
          "yuh": true,
          "zzz": true
    },
    names: {
          "a": "boy",
          "b": true,
          "c": true,
          "d": true,
          "e": true,
          "f": true,
          "g": true,
          "h": true,
          "i": true,
          "j": true,
          "k": true,
          "l": true,
          "m": true,
          "n": true,
          "o": true,
          "p": true,
          "q": true,
          "r": true,
          "s": true,
          "t": true,
          "u": true,
          "v": true,
          "w": true,
          "x": true,
          "y": true,
          "z": true
    },
    silentSounds: ["ih", "kwuh"],
    silentNames: [] };
})(typeof self !== 'undefined' ? self : this);
