/* The seven createJingle songs — the single enumeration.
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
 * lets-find-out-why-a-major while its key and claim are find-out-why.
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
    ['find-out-why', 'lets-find-out-why-a-major'],
    ['look-again', 'look-again'],
    /* "Now We Go Up, Now We Go Down" (2026-12-26): the inverse
     * pair's song, carried as ONE file — the whole original
     * recording, addition half first. Everything the inverse
     * exercises sing is a slice or an arrangement of this one
     * recording, derived from its decoded buffer in the
     * transport (quest-audio.js): the two direction phrases,
     * the two stage labels, the two whole stage segments, and
     * the full song in either order (the reversed order is a
     * render of the same samples, never a second file). The
     * four per-clip files this entry replaces were extracts of
     * this same recording; the one file is the single source,
     * so a cue can never drift from the song it was cut from.
     * The -d stem (2026-12-27) is the D-major recording: the
     * same performance pitch-shifted up a whole step at the
     * same tempo (Matt's pick over the C-major original), so
     * every interval of the one map still lands exactly; the
     * stem is bumped, per the discipline above, because the
     * recording under it changed. */
    ['now-we-go-up-down', 'now-we-go-up-down-single-d'],
    /* "Make a Ten" (2026-12-28): the Power of Ten lesson's
     * song, carried as ONE file — the whole first pass of the
     * recording, addition half first. Everything the lesson
     * sings is a slice of this one recording, derived from
     * its decoded buffer in the transport (quest-audio.js):
     * one piece per lesson question per operation (the tap
     * that answers the question sings its piece), and the
     * full song from the lesson's speak button. The pieces
     * were never separate files — the one file is the single
     * source, so a piece can never drift from the song it
     * was cut from. */
    ['make-a-ten', 'make-a-ten']
  ];
  var songs = ENTRIES.map(function (pair) {
    var key = pair[0];
    var stem = pair[1];
    return {
      key: key,
      stem: stem,
      url: 'audio/' + stem + '.mp3',
      claim: 'mathachoo:' + key + '-played:'
    };
  });
  /* The frame songs (2026-12-31, Matt's direction): every
   * exercise kind OPENS with its opening song and CLOSES
   * with its closing song, named here — the one declared
   * place a per-kind song choice lives. Today every kind
   * names the standard pair (find-out-why to open,
   * look-again to close), the guided Power of Ten lesson
   * included: its start withheld the opening song until
   * this decision (the withholding dated to PR #67; the
   * end was never withheld — a lesson's win has always
   * sung the standard closing song). A future customised
   * frame is a one-line change to a kind's entry here;
   * the two triggers (the deal's opening attempt in
   * quest-song-dance.js, each controller's celebration
   * song binding) read through frameFor and dispatch on
   * the named key, which is where a new key's player is
   * wired. There is deliberately no settings surface for
   * this. Kinds: 'standard' — ordinary exercises and
   * Power follow-up practice; 'power' — the guided
   * Power of Ten lesson. */
  songs.FRAME = {
    standard: { opening: 'find-out-why', closing: 'look-again' },
    power: { opening: 'find-out-why', closing: 'look-again' }
  };
  songs.frameFor = function (kind) {
    return songs.FRAME[kind] || songs.FRAME.standard;
  };
  return songs;
});
