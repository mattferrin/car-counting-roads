/* Word Solve chant clips: which clips exist and passed
 * the Whisper verification gate
 * (scripts/generate-word-clips.py). `clips` is the
 * whole word bank: a word with whole:true chants from
 * its canonical whole-word clip
 * (audio/<voice>/word-<id>.mp3) — whole word, the
 * target sound's letter clip repeated, whole word
 * again (the middle is the letter channel's clip:
 * reading-letter-clips.js). The synthesizer is fed
 * only full words plus the isolated sound, never word
 * fragments, so there are no segmented clips. A bank
 * word ABSENT there failed the gate and is listed in
 * `silent`: its chant is visual-only, never a device
 * voice. `rivals` holds the non-bank rival words'
 * clips (the rival tap's chant) and `phrases` the
 * gated spoken phrases (the subjects' praise and
 * Word Solve's rival teaching lines), under the
 * same both-voices rule.
 * Generated file; do not hand-edit. */
(function (root) {
  'use strict';
  root.ReadingWordClips = {
    clips: {
          "bed": {
                "whole": true
          },
          "bus": {
                "whole": true
          },
          "cake": {
                "whole": true
          },
          "cat": {
                "whole": true
          },
          "crab": {
                "whole": true
          },
          "crayon": {
                "whole": true
          },
          "cup": {
                "whole": true
          },
          "dog": {
                "whole": true
          },
          "drum": {
                "whole": true
          },
          "duck": {
                "whole": true
          },
          "fish": {
                "whole": true
          },
          "frog": {
                "whole": true
          },
          "hammer": {
                "whole": true
          },
          "hen": {
                "whole": true
          },
          "kite": {
                "whole": true
          },
          "lemon": {
                "whole": true
          },
          "mango": {
                "whole": true
          },
          "melon": {
                "whole": true
          },
          "milk": {
                "whole": true
          },
          "moon": {
                "whole": true
          },
          "nest": {
                "whole": true
          },
          "pig": {
                "whole": true
          },
          "plane": {
                "whole": true
          },
          "plant": {
                "whole": true
          },
          "rabbit": {
                "whole": true
          },
          "robot": {
                "whole": true
          },
          "snake": {
                "whole": true
          },
          "sun": {
                "whole": true
          },
          "taco": {
                "whole": true
          },
          "train": {
                "whole": true
          }
    },
    rivals: {
          "city": {
                "whole": true
          }
    },
    phrases: {
          "almost": true,
          "almost-c-ka": true,
          "almost-c-ss": true,
          "almost-city": true,
          "almost-k-ka": true,
          "almost-kite": true,
          "praise-almost": true,
          "praise-good": true,
          "praise-great": true,
          "praise-right": true,
          "rel-one-less": true,
          "rel-one-more": true,
          "rel-swap": true,
          "rel-ten-less": true,
          "rel-ten-more": true,
          "tap": true,
          "tap-letter-a": true,
          "tap-letter-b": true,
          "tap-letter-c": true,
          "tap-letter-d": true,
          "tap-letter-e": true,
          "tap-letter-f": true,
          "tap-letter-g": true,
          "tap-letter-h": true,
          "tap-letter-i": true,
          "tap-letter-j": true,
          "tap-letter-k": true,
          "tap-letter-l": true,
          "tap-letter-m": true,
          "tap-letter-n": true,
          "tap-letter-o": true,
          "tap-letter-p": true,
          "tap-letter-q": true,
          "tap-letter-r": true,
          "tap-letter-s": true,
          "tap-letter-t": true,
          "tap-letter-u": true,
          "tap-letter-v": true,
          "tap-letter-w": true,
          "tap-letter-x": true,
          "tap-letter-y": true,
          "tap-letter-z": true
    },
    silent: [] };
})(typeof self !== 'undefined' ? self : this);
