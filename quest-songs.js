/* The nine createJingle songs — the single enumeration.
 *
 * Every place that needs the song set builds from this table:
 * quest-clip-preload.js (early fetch + decode, by stem) and
 * quest-audio.js (the transport's jingle instances, by url and
 * claim), and the test suites derive their lists from it too.
 * Adding a song is adding one entry here; a song added anywhere
 * else is not a song the game knows. song-list.test.cjs fails
 * if a consumer or a suite restates this enumeration.
 *
 * Each entry: key (the song's identity — its createJingle
 * fetch name), stem (its file stem under audio/), and the two
 * values derived from them, url and claim, computed here so
 * they are never spelled out a second time. Two stems are NOT
 * their song's key, which is exactly how a hand-kept name list
 * and a hand-kept claim list used to drift: Ten in One's file
 * is ten-in-one-smooth, and Let's Find Out Why's file is
 * lets-find-out-why while its key and claim are find-out-why.
 * Order is the preload/transport declaration order.
 *
 * The song names carry no content hash, so force-cache comes
 * with the sprites' discipline in reverse: replacing a song
 * under the same name is not a deploy, it needs its stem
 * bumped (a new URL), exactly as a regenerated sprite gets a
 * new hashed name. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory();
  } else root.QuestSongs = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var ENTRIES = [
    ['ten-in-one', 'ten-in-one-smooth'],
    ['still-ten', 'still-ten'],
    ['here-to-stay', 'here-to-stay'],
    ['find-out-why', 'lets-find-out-why'],
    ['look-again', 'look-again'],
    /* The inverse pair's four stage cues (2026-12-26): each
     * inverse stage sings its direction phrase before its first
     * counted move ("Now we go up" / "Now we go down") and its
     * label once at its introduction ("Addition goes up" /
     * "Subtraction goes down"). They are ordinary createJingle
     * songs on the shared transport — same claims, warming and
     * interruption discipline as the five above; the stage-to-
     * clip mapping is declared in quest-audio.js, and no other
     * exercise type ever triggers them. Key and stem agree for
     * all four. */
    ['now-we-go-up', 'now-we-go-up'],
    ['now-we-go-down', 'now-we-go-down'],
    ['addition-goes-up', 'addition-goes-up'],
    ['subtraction-goes-down', 'subtraction-goes-down']
  ];
  return ENTRIES.map(function (pair) {
    var key = pair[0];
    var stem = pair[1];
    return {
      key: key,
      stem: stem,
      url: 'audio/' + stem + '.mp3',
      claim: 'mathachoo:' + key + '-played:'
    };
  });
});
