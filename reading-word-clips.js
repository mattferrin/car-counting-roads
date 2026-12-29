/* Word Solve chant clips: which of the word bank's
 * clips exist and passed the Whisper verification gate
 * (scripts/generate-word-clips.py). A word with whole:true
 * chants from the canonical clips (audio/<voice>/word-<id>
 * [-seg].mp3); seg:true adds the stage-1 segmented part.
 * seg:true is the first increment's fragment form, still
 * shipped for those words only; the 4–5-sound words ship
 * whole-only until the letter-sound rework replaces
 * every chant's middle with the isolated sound repeated
 * (Matt's pivot, 2026-12-28 — fragments are never fed
 * to the synthesizer for the shipped form).
 * A bank word ABSENT here failed the gate and is listed
 * in `silent`: its chant is visual-only, never a device
 * voice — the chant has no device channel at all.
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
                "seg": false,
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
    silent: [] };
})(typeof self !== 'undefined' ? self : this);
