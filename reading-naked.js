/* Word Solve — the NAKED WORD (capstone), shared by both
 * operations: a retired word arrives with nothing — no
 * picture, no chant, no blanks — and she reads it aloud (the
 * mic where the browser allows, the grown-up's word where it
 * doesn't). Success is recorded as a naked read; a miss fades
 * the scaffolds back in, picture first, then the chant and a
 * normal stage-4 encounter whose finish counts as scaffolded.
 * The controller (word-quest.js) owns the shared machinery and
 * hands this module its context (S) at every naked encounter,
 * exactly as it does for decoding (reading-decode.js).
 * Loaded before the controller. */
(function () {
  'use strict';
  var S = null; // the controller's shared context, set by start()
  var bound = false;
  var nakedLevel = 0;

  function start(shared, id) {
    S = shared;
    if (!bound) {
      bound = true;
      S.$('said-btn').addEventListener('click', nakedSuccess);
      S.$('notyet-btn').addEventListener('click', onNotYet);
      S.$('mic-btn').addEventListener('click', onMic);
    }
    S.setCur(window.ReadingSession.encounterState(id, 5, S.W.wordById(id)));
    nakedLevel = 0;
    /* The naked word stands alone — no guide prompt from
     * any earlier encounter may stand over it. */
    var guidePrompt = S.$('decode-prompt');
    if (guidePrompt) guidePrompt.hidden = true;
    S.show('naked');
    S.hideCelebration();
    S.$('said-btn').disabled = false; S.$('notyet-btn').disabled = false;
    S.$('mic-btn').disabled = false;
    S.$('captions').textContent = '';
    S.$('scaffold-pic').hidden = true;
    /* The question card's own picture (#pic-zone) belongs
     * to the encounter surface: a normal encounter leaves
     * it standing, and the naked word must stand with
     * NOTHING — no picture — so the naked start puts it
     * away too, whatever stood before. (The scaffold
     * picture above is this surface's own, and it alone
     * may fade in, on a "Not yet".) */
    S.$('pic-zone').hidden = true;
    S.$('scaffold-use').setAttribute('href', '#' + S.cur().word.pic);
    S.renderEquation(false);
  }

  function nakedSuccess() {
    var word = S.cur().word;
    var events = S.recordCompletion(S.cur().id, { firstSubmit: true, naked: true });
    S.renderEquation(true);
    /* The capstone's committed answer, reported through
     * the shared commit contract (solve-party.js): it
     * has no praise chain (the child read the word aloud
     * herself), so the commit declares no praise and
     * presents at once — with its celebration song
     * scoped to its own encounter, like every commit's. */
    if (window.SolveParty) S.celebrateCommitted({ exerciseId: 'wq-' + word.id, praise: null,
      present: function () { S.showParty(word, true, events, true); } });
    else S.showParty(word, true, events, true);
  }

  function onNotYet() {
    nakedLevel++;
    if (nakedLevel === 1) {
      // Scaffold layer 1: the picture fades in.
      S.$('scaffold-pic').hidden = false;
      S.$('captions').textContent = 'Here is a picture hint.';
    } else {
      // Scaffold layer 2: the chant, then a normal stage-4
      // encounter takes over; its finish is recorded as
      // scaffolded (not naked) and the word returns to stage 4.
      var id = S.cur().id;
      S.show('encounter');
      S.hideCelebration();
      S.$('decode-zone').hidden = true;
      S.$('pic-zone').hidden = false;
      S.setCur(window.ReadingSession.encounterState(id, 4, S.W.wordById(id), {
        letterIdx: 0, clean: false }));
      S.$('pic-use').setAttribute('href', '#' + S.cur().word.pic);
      S.$('captions').textContent = '';
      S.renderEquation(false);
      S.playChant();
    }
  }

  function onMic() {
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      S.$('captions').textContent =
        'No speech recognition in this browser — use “She said it”.';
      return;
    }
    var rec = new SR();
    rec.lang = 'en-US';
    rec.interimResults = false;
    S.$('mic-btn').classList.add('listening');
    rec.onresult = function (ev) {
      var heard = ev.results[0][0].transcript.trim().toLowerCase();
      S.$('captions').textContent = 'I heard: ' + heard;
      if (heard.indexOf(S.cur().word.word) >= 0) nakedSuccess();
    };
    rec.onend = function () { S.$('mic-btn').classList.remove('listening'); };
    rec.onerror = rec.onend;
    try { rec.start(); } catch (e) { rec.onend(); }
  }

  window.ReadingNaked = { start: start };
})();
