/* Word Solve chant clips: which of the 3-sound bank's
 * clips exist and passed the Whisper verification gate
 * (scripts/generate-word-clips.py). A word with whole:true
 * chants from the canonical clips (audio/<voice>/word-<id>
 * [-seg].mp3); seg:true adds the stage-1 segmented part.
 * A 3-sound word ABSENT here failed the gate and is listed
 * in `silent`: its chant is visual-only, never a device
 * voice. Words outside the 3-sound bank are absent from
 * both — their chant still uses device speech until their
 * increment lands. Generated file; do not hand-edit. */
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
          "cup": {
                "seg": true,
                "whole": true
          },
          "dog": {
                "seg": true,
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
          "hen": {
                "seg": false,
                "whole": true
          },
          "kite": {
                "seg": false,
                "whole": true
          },
          "moon": {
                "seg": true,
                "whole": true
          },
          "pig": {
                "seg": false,
                "whole": true
          },
          "sun": {
                "seg": true,
                "whole": true
          }
    },
    silent: [] };
})(typeof self !== 'undefined' ? self : this);
