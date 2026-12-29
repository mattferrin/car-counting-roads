/* Word Solve chant clips: which clips exist and passed
 * the Whisper verification gate
 * (scripts/generate-word-clips.py). `clips` is the
 * whole word bank: a word with whole:true chants from
 * the canonical clips (audio/<voice>/word-<id>[-seg].mp3);
 * seg:true adds the stage-1 segmented part. A bank
 * word ABSENT there failed the gate and is listed in
 * `silent`: its chant is visual-only, never a device
 * voice. The 4-5-sound words ship whole-only for now
 * (Matt's pivot, 2026-12-28: the synthesizer is fed
 * full words plus the isolated sound, never word
 * fragments); the letter-sound rework adds their
 * sound-repeat middles. `rivals` holds the non-bank
 * rival words' clips (the rival tap's chant) and
 * `phrases` the gated spoken phrases (the rival tap's
 * praise), under the same both-voices rule.
 * Generated file; do not hand-edit. */
(function (root) {
  'use strict';
  root.ReadingWordClips = {
    clips: {
          "bed": {
                "seg": true,
                "whole": true
          },
          "bus": {
                "seg": false,
                "whole": true
          },
          "cake": {
                "seg": true,
                "whole": true
          },
          "cat": {
                "seg": true,
                "whole": true
          },
          "crab": {
                "seg": false,
                "whole": true
          },
          "crayon": {
                "seg": false,
                "whole": true
          },
          "cup": {
                "seg": true,
                "whole": true
          },
          "dog": {
                "seg": true,
                "whole": true
          },
          "drum": {
                "seg": false,
                "whole": true
          },
          "duck": {
                "seg": true,
                "whole": true
          },
          "fish": {
                "seg": true,
                "whole": true
          },
          "frog": {
                "seg": false,
                "whole": true
          },
          "hammer": {
                "seg": false,
                "whole": true
          },
          "hen": {
                "seg": false,
                "whole": true
          },
          "kite": {
                "seg": true,
                "whole": true
          },
          "lemon": {
                "seg": false,
                "whole": true
          },
          "mango": {
                "seg": false,
                "whole": true
          },
          "melon": {
                "seg": false,
                "whole": true
          },
          "milk": {
                "seg": false,
                "whole": true
          },
          "moon": {
                "seg": true,
                "whole": true
          },
          "nest": {
                "seg": false,
                "whole": true
          },
          "pig": {
                "seg": false,
                "whole": true
          },
          "plane": {
                "seg": false,
                "whole": true
          },
          "plant": {
                "seg": false,
                "whole": true
          },
          "rabbit": {
                "seg": false,
                "whole": true
          },
          "robot": {
                "seg": false,
                "whole": true
          },
          "snake": {
                "seg": false,
                "whole": true
          },
          "sun": {
                "seg": true,
                "whole": true
          },
          "taco": {
                "seg": false,
                "whole": true
          },
          "train": {
                "seg": false,
                "whole": true
          }
    },
    rivals: {
          "city": {
                "seg": true,
                "whole": true
          }
    },
    phrases: {
          "praise-almost": true
    },
    silent: [] };
})(typeof self !== 'undefined' ? self : this);
