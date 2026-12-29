/* Word Solve — page controller.
 *
 * A first-class Solve page: words as the subject, so the page
 * wears the app's own chrome, presents its question in the
 * shared equation bar (renderEquation below) and celebrates
 * through the shared QuestCelebration system in the shared
 * banner. What is new stays here and in the reading engine
 * (reading-words/-rotation/-session/-decode.js). The flag
 * model is at the gate below: /test/ paths + a state link,
 * session only, never stored. The chant speaks from canonical
 * recordings for the whole bank (reading-voices.js: verified
 * clips, canonical-or-silent — the chant has no device-voice
 * channel); it is spoken only, never displayed; the shared
 * jingles play through the shared QuestAudio transport
 * (word-quest-celebration.js).
 *
 * No device voice speaks for a KEY either: decoding's free
 * key taps (letter sounds), encoding's minor-key taps and
 * wrong-pick feedback (letter names) and the stage-4 blend
 * all run on the canonical letter clips (reading-voices.js's
 * letter channel, vouched by reading-letter-clips.js) — a
 * letter the gate did not vouch for is silent. The
 * completion party speaks nothing at all. This controller
 * initiates no device speech of any kind. */
(function () {
  'use strict';

  var W = window.ReadingWords;
  var R = window.ReadingRotation;

  /* State-link parsing lives with the session setup it seeds
   * (reading-session.js): one parser, re-exported for the suites. */
  var parseScenario = window.ReadingSession.parseScenario;
  window.ReadingQuest = { parseScenario: parseScenario,
    SCENARIOS: window.ReadingSession.SCENARIOS };

  /* ---------- feature flag: `wordQuest` (default OFF) ----------
   * The product-wide flag lives in the shared product-flags.js —
   * the single source of truth, consulted by page and picker alike. */
  var WORD_QUEST_FLAG = 'wordQuest';
  var productFlags = (window.ProductFlags &&
    typeof window.ProductFlags.wordQuest === 'boolean')
    ? window.ProductFlags : { wordQuest: false };
  function flagOnForSession(spec) {
    // In the product this reads the flag; here the link overrides.
    return productFlags[WORD_QUEST_FLAG] || !!spec;
  }

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  var isTest = /^\/test\//.test(window.location.pathname || '');
  var spec = isTest
    ? parseScenario(window.location.hash || '', window.location.pathname)
    : null;
  if (!isTest || !flagOnForSession(spec)) {
    // Not playable here: the notice stands, the gate releases (the
    // page loaded fine — not this environment's game); nothing runs.
    document.querySelector('.page').hidden = true;
    $('test-only').hidden = false;
    if (window.__mathachooStartup) window.__mathachooStartup.ready();
    return;
  }

  /* Back is a plain JS-free anchor (exit inventory E4): its href
   * carries the session override fragment, so the picker keeps
   * the Word Solve card for this session. No script rewrites it. */

  /* ---------- sound ----------
   * The toggle follows the app's sound-button contract
   * (aria-pressed, the lt sound icons); the state is this
   * session's only — nothing is stored. */
  var soundOn = true;
  function updateSoundToggle() {
    var btn = $('sound-toggle');
    if (!btn) return;
    btn.setAttribute('aria-pressed', String(soundOn));
    btn.setAttribute('aria-label', soundOn ? 'Sound on' : 'Sound off');
    var use = btn.querySelector('use');
    if (use) use.setAttribute('href',
      soundOn ? '#lt-controls-sound-on' : '#lt-controls-sound-off');
  }
  $('sound-toggle').addEventListener('click', function () {
    soundOn = !soundOn;
    if (!soundOn) {
      if (voices && voices.stop) voices.stop();
      party.cancelAudio(); // the jingles stop with everything else
    }
    updateSoundToggle();
  });

  var chantToken = 0;
  /* The last chant's string, kept as DATA only (spoken, never
   * shown — Matt, 2026-12-28): how the suites observe it. */
  var lastChant = '';
  /* The per-key speech doors: letter NAMES (encoding's
   * minor-key taps and wrong-pick feedback) and letter SOUNDS
   * (decoding's free key taps), plus the stage-4 blend — all
   * canonical letter clips through the voices module, or
   * silence. No device voice ever speaks on this page: the
   * old device-speak helper is deleted with its last caller
   * (the key taps were its final use; the chant's device
   * channel retired with the second clip increment). */
  function speakName(letter) {
    if (voices && voices.speakLetter) {
      voices.speakLetter(chantToken, 'name', letter, null, null, null);
    }
  }
  function speakSound(sound) {
    if (voices && voices.speakLetter) {
      voices.speakLetter(chantToken, 'sound', sound, null, null, null);
    }
  }
  function speakBlend(wordObj) {
    if (voices && voices.speakBlend) {
      voices.speakBlend(chantToken, wordObj, null, null);
    }
  }
  function stopSpeech() {
    // The page's one speech stopper: the token invalidates pending
    // chant callbacks; sounding chant and letter clips cancel.
    chantToken++;
    if (voices && voices.stop) voices.stop();
  }

  /* ---------- exit stop-duties: the Solve choke point ----------
   * One pagehide handler performs every stop duty, in the twin
   * Solve controllers' shape (token++, stopSpeech, celebration
   * cancelAudio); hiding the page stops audio the same way. The
   * page has no programmatic exits — its destinations are the
   * exit inventory's plain anchors (Back, startup recovery). */
  window.addEventListener('pagehide', function () {
    stopSpeech();
    party.cancelAudio();
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { stopSpeech(); party.cancelAudio(); }
  });

  /* ---------- the shared celebration ----------
   * Completion presents through QuestCelebration, the app's one
   * celebration system, in the shared banner above the equation;
   * the binding is word-quest-celebration.js. */
  var party = window.WordQuestCelebration.create({
    banner: $('celebrate-banner'), cheer: $('cheer'), next: $('new-mystery'),
    soundOn: function () { return soundOn; },
    theme: currentTheme, reducedMotion: reducedMotion
  });
  function currentTheme() {
    return document.body.dataset.theme === 'mermaids' ? 'mermaids' : 'cars';
  }
  function reducedMotion() {
    return !!(window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  function hideCelebration() { party.cancel(); }
  function presentCelebration() { party.present(); }

  /* ---------- placement view (its own scenario, no game) ---------- */
  if (spec.scenario === 'placement') {
    // The REAL games.html, framed with the flag on for the session.
    $('placement').hidden = false;
    $('placement-frame').src = 'games.html#wordQuest=session';
    releaseGate();
    return;
  }

  /* ---------- the operation this session plays ----------
   * A decode* state link opens a DECODING session (Letters →
   * Sounds, encoding's exact inverse); every other link opens
   * encoding. The mode is fixed for the session. */
  var MODE = spec.scenario.indexOf('decode') === 0 ? 'decoding' : 'encoding';

  /* ---------- rotation + scenario seeding ---------- */
  var session = window.ReadingSession.create(spec, MODE);
  /* The chant's alternating voices (reading-voices.js) are part
   * of the game itself: every session's chants run through them. */
  var voices = window.ReadingVoices ? window.ReadingVoices.create({
    soundOn: function () { return soundOn; },
    chantToken: function () { return chantToken; },
    report: function (info) { window.ReadingQuest.chantVoices = info; }
  }) : null;
  /* The alphabet line lives in reading-alpha.js; it belongs
   * to the completion moment of every encoding encounter, so
   * the controller creates it for every session. It paints
   * only over a completed word — never during the question. */
  var alpha = window.ReadingAlpha ? window.ReadingAlpha.create({
    $: $, el: el,
    cur: function () { return cur; },
    mode: function () { return MODE; }
  }) : null;
  var rotation = session.rotation;
  /* Warm the active words' canonical chant clips ahead of
   * play (the math sprites' pattern): only the rotation's
   * three active words, never the whole bank. */
  if (voices && voices.warm) {
    voices.warm(rotation.active.map(function (w) { return w.id; }));
  }
  var stats = { encounters: 0, firstTaps: 0, nakedReads: 0 };

  /* ---------- encounter state ---------- */
  var cur = null; // {id, stage, word, pos, letterIdx, clean, wrong:Set, nakedStage}
  var shiftArmed = false;
  var capsOn = false;

  function targetPos(entry) {
    var len = W.wordById(entry.id).units.length;
    if (entry.stage === 1) return 0;
    if (entry.stage === 2) return len - 1;
    return Math.floor(len / 2); // stage 3: middle
  }

  function show(section) {
    ['encounter', 'naked'].forEach(function (id) { $(id).hidden = id !== section; });
    document.body.classList.toggle('wq-naked', section === 'naked');
    $('chant-replay').hidden =
      !(section === 'encounter' && MODE === 'encoding' && !!cur);
  }

  /* ---------- session state, as data ----------
   * The grown-up corner is GONE from the page (Matt, 2026-12-28):
   * these builders format live state as text for the suites. */
  function statText() {
    return 'Mode: ' + MODE +
      ' · Scenario: ' + spec.scenario +
      ' · Encounters completed: ' + stats.encounters +
      ' · First-tap completions: ' + stats.firstTaps +
      ' · Naked reads: ' + stats.nakedReads;
  }
  function rotationText() {
    var lines = rotation.active.map(function (w) {
      return w.id + ' · stage ' + w.stage + ' · streak ' + w.streak +
        ' · encounters ' + w.encounters + ' · first-taps ' + w.firstTaps +
        ' · counter ' + rotation.counters[w.id];
    });
    lines.push('retired: ' + (rotation.retired.join(', ') || '—'));
    lines.push('parked: ' + (rotation.parked.join(', ') || '—'));
    lines.push('last played: ' + (rotation.lastPlayed || '—'));
    return lines.join('\n');
  }
  function logText() { return rotation.log.slice(-14).join('\n'); }
  window.ReadingQuest.chantText = function () { return lastChant; };
  window.ReadingQuest.statText = statText;
  window.ReadingQuest.rotationText = rotationText;
  window.ReadingQuest.logText = logText;

  /* ---------- the question, as an equation ----------
   * One renderer for every encounter kind, painting into the
   * shared .equation element: known letters stand as plain spans,
   * the asked-for unit is the equation's own dashed ? box (.q),
   * later units in a whole-word encounter wait as ? boxes, and a
   * completed word reveals its answer in the box (.q.revealed).
   * Decoding paints its own spans into the same element. */
  function renderEquation(revealed) {
    var host = $('word-equation');
    host.textContent = '';
    if (!cur) return;
    var target = cur.stage === 5 ? -1
      : cur.stage === 4 ? cur.pos
      : targetPos({ id: cur.id, stage: cur.stage });
    cur.word.units.forEach(function (u, i) {
      var filled = cur['filled' + i] || '';
      var span;
      if (i === target && !revealed) {
        span = el('span', 'q', filled + '?'.repeat(u.g.length - filled.length));
      } else if (i === target && revealed) {
        span = el('span', 'q revealed', filled || u.g);
      } else if (cur.stage === 4 && i > cur.pos) {
        span = el('span', 'q', '?'.repeat(u.g.length));
      } else {
        span = el('span', null, filled || u.g);
      }
      host.appendChild(span);
    });
    host.setAttribute('aria-label', 'Word: ' + cur.word.word +
      (target >= 0 && !revealed ? ' — find the missing letter' : ''));
    if (alpha) alpha.renderLine();
  }

  /* ---------- normal encounter ---------- */
  function startEncounter(id) {
    var entry = rotation.entry(id);
    if (!entry) { nextTurn(); return; }
    if (entry.stage === 5) { window.ReadingNaked.start(nakedShared(), id); return; }
    if (MODE === 'decoding') { window.ReadingDecode.start(decodeShared(), entry); return; }
    var word = W.wordById(id);
    cur = { id: id, stage: entry.stage, word: word,
      pos: entry.stage === 4 ? 0 : targetPos(entry), letterIdx: 0,
      clean: true, wrong: {} };
    show('encounter');
    hideCelebration();
    $('decode-zone').hidden = true;
    $('pic-zone').hidden = false;
    $('scaffold-pic').hidden = true;
    $('pic-use').setAttribute('href', '#' + word.pic);
    $('captions').textContent = '';
    renderEquation(false);
    playChant();
  }

  function currentTarget() { return cur.word.units[cur.pos].g.charAt(cur.letterIdx || 0); }

  function playChant() {
    // Spoken only: the chant's text is recorded as data (lastChant), never rendered.
    lastChant = W.chantDisplay(cur.word, cur.pos);
    $('trio-zone').hidden = true;
    if (session.skipChant) {
      session.skipChant = false;
      revealChoices();
      return;
    }
    runChant(++chantToken, true);
  }

  /* The chant, spoken. There is no start gate, so if an
   * attempt never begins — its clips still acquiring when the
   * browser throttles the page — the chant stays pending and
   * the FIRST TAP ANYWHERE plays it (the pointerdown listener
   * below) — no "tap to start" element, ever. Choices stay
   * hidden until the chant plays. */
  var pendingChant = null;
  /* The one chant dispatch: the voices module's clip chant —
   * canonical clips, or a visual-only settle when the module
   * is absent or the word has no verified clips. The chant
   * has no device-speech path (retired 2026-12-28). */
  function chantWith(token, word, pos, done, begin) {
    if (voices && voices.speakChantFor) {
      voices.speakChantFor(token, word, pos, done, begin);
    } else { begin(); done(); }
  }
  /* The rival tap's answer, both operations: the voices module's
   * canonical rival response (praise, then the rival word's own
   * chant) — clips or silence, never the retired rival line. */
  function playRivalResponse(rivalId) {
    if (voices && voices.speakRivalResponse) {
      voices.speakRivalResponse(chantToken, rivalId, null, null);
    }
  }
  function runChant(token, armWatchdog) {
    var started = false, done = false;
    var finish = function () {
      done = true;
      if (token !== chantToken) return;
      pendingChant = null;
      revealChoices();
    };
    var begin = function () {
      started = true;
      // The narration-begins fade, the twins' own discipline:
      // the opening song yields the moment the chant starts.
      party.fadeOpening();
    };
    chantWith(token, cur.word, cur.pos, finish, begin);
    if (!armWatchdog) return;
    setTimeout(function () {
      if (started || done || token !== chantToken) return;
      // Never began: wait for the first tap to play it.
      pendingChant = { token: token };
    }, 1200);
  }
  document.addEventListener('pointerdown', function () {
    if (!pendingChant || !cur) return;
    var token = pendingChant.token;
    pendingChant = null;
    if (token !== chantToken) return;
    runChant(token, false);
  });

  /* There is no chant skip (Matt, 2026-12-28): only the Next
   * button skips, and Next belongs to the completed word; the
   * sound toggle covers the rest. The watchdog and first-tap
   * replay above are rescues, not controls, and stay. */
  $('chant-replay').addEventListener('click', function () { if (cur) playChant(); });

  function displayCase(letter) {
    return (capsOn || shiftArmed) ? letter.toUpperCase() : letter;
  }

  /* The keyboard IS the buttons: the full QWERTY surface in its true
   * layout; the three live choices blow up in place, every other letter
   * stays small (exploration only — it says its name, never a pick).
   * The choice set is a consecutive window, or — at a position with a
   * true rival — target + rival + one neighbour. */
  function revealChoices() {
    var letter = currentTarget();
    var rt = cur.letterIdx ? null : W.rivalTrio(cur.word, cur.pos, Math.random);
    var live;
    if (rt) {
      cur.rival = rt;
      live = rt.items.map(function (it) { return it.g; });
    } else {
      cur.rival = null;
      var win = W.pickWindow(letter, Math.random);
      cur.win = win;
      live = win.letters;
    }
    buildKeyboard(live);
    syncMods();
    $('trio-zone').hidden = false;
  }

  function buildKeyboard(live) {
    var kb = $('keyboard');
    // Rescue the two modifier keys before clearing the rows — a finished
    // board disabled them under its celebration; fresh boards revive them.
    kb.appendChild($('caps-btn'));
    kb.appendChild($('shift-btn'));
    $('caps-btn').disabled = false;
    $('shift-btn').disabled = false;
    kb.querySelectorAll('.wq-krow').forEach(function (r) { r.remove(); });
    W.ROWS.forEach(function (rowStr, r) {
      var rowEl = el('div', 'wq-krow');
      rowEl.dataset.row = rowStr;
      if (r === 1) rowEl.appendChild($('caps-btn'));
      if (r === 2) rowEl.appendChild($('shift-btn'));
      rowStr.split('').forEach(function (g, col) {
        var isLive = live.indexOf(g) >= 0;
        var b = el('button', isLive ? 'wq-key-live' : 'wq-key-small',
          displayCase(g));
        b.type = 'button';
        b.dataset.letter = g;
        b.dataset.row = rowStr;
        b.dataset.col = String(col);
        if (isLive) {
          b.addEventListener('click', function () { onPick(b, g); });
        } else {
          // Exploration only: say its name; never a pick or a lock.
          b.addEventListener('click', function () { speakName(g); });
        }
        rowEl.appendChild(b);
      });
      kb.appendChild(rowEl);
    });
  }

  function syncMods() {
    $('shift-btn').setAttribute('aria-pressed', String(shiftArmed));
    $('caps-btn').setAttribute('aria-pressed', String(capsOn));
    // Like iOS, EVERY letter label flips case (into its glyph span if any).
    $('keyboard').querySelectorAll('[data-letter]').forEach(function (b) {
      (b.querySelector('.wq-key-glyph') || b).textContent =
        displayCase(b.dataset.letter);
    });
  }

  /* Case keys are free (Matt, 2026-12-28, reversing the
   * prototype's press budget): case play is exploration, never
   * rationed, never affects correctness; if mashing ever
   * becomes a real problem, the fix is a parent off-switch. */
  $('shift-btn').addEventListener('click', function () {
    shiftArmed = !shiftArmed;
    syncMods();
  });
  $('caps-btn').addEventListener('click', function () {
    capsOn = !capsOn;
    syncMods();
  });

  function onPick(btn, letter) {
    if (btn.disabled) return;
    var wasShift = shiftArmed;
    if (shiftArmed) shiftArmed = false; // shift is consumed by the pick
    if (letter === currentTarget()) {
      cur['filled' + cur.pos] = (cur['filled' + cur.pos] || '') +
        (wasShift || capsOn ? letter.toUpperCase() : letter);
      if (cur['filled' + cur.pos].length < cur.word.units[cur.pos].g.length) {
        cur.letterIdx++;
        renderEquation(false);
        revealChoices();
      } else if (cur.stage === 4 && cur.pos < cur.word.units.length - 1) {
        cur.pos++; cur.letterIdx = 0;
        renderEquation(false);
        playChant();
      } else {
        renderEquation(true); // the finished word, revealed in its box
        completeEncounter(false);
      }
    } else {
      cur.clean = false;
      btn.disabled = true;
      btn.classList.add('locked');
      if (cur.rival && letter === cur.rival.rivalLetter) {
        // A wrong pick that still teaches a true fact: the
        // rival's moment is this tap (praise + its own chant).
        playRivalResponse(cur.rival.rivalId);
      } else {
        speakName(letter); // minimal feedback: the letter's name, softly
      }
    }
    syncMods();
  }

  function completeEncounter(nakedConverted) {
    var firstTap = cur.clean;
    var events = rotation.record(cur.id, { firstTap: firstTap, naked: false });
    stats.encounters++;
    if (firstTap) stats.firstTaps++;
    showParty(cur.word, firstTap, events, nakedConverted);
  }

  /* The decoding module's window into this controller: the
   * shared machinery both operations run on (one source),
   * handed over at the start of every decode encounter. */
  function decodeShared() {
    return { W: W, $: $, el: el, mode: MODE, targetPos: targetPos,
      speakSound: speakSound, speakBlend: speakBlend,
      show: show, syncMods: syncMods, playRivalResponse: playRivalResponse,
      noteChant: function (text) { lastChant = text; },
      playChantFor: function (word, pos, done) {
        chantWith(++chantToken, word, pos, done,
          function () { party.fadeOpening(); });
      },
      displayCase: displayCase, showParty: showParty,
      hideCelebration: hideCelebration,
      rotation: rotation, stats: stats,
      cur: function () { return cur; },
      setCur: function (v) { cur = v; },
      takeSkipTrace: function () {
        var v = session.skipTrace; session.skipTrace = false; return v;
      } };
  }

  function nakedShared() {
    return { W: W, $: $, show: show,
      noteChant: function (text) { lastChant = text; },
      renderEquation: renderEquation, playChant: playChant,
      showParty: showParty, hideCelebration: hideCelebration,
      rotation: rotation, stats: stats,
      cur: function () { return cur; },
      setCur: function (v) { cur = v; } };
  }

  /* ---------- the party (full, every time, IN CONTEXT) ----------
   * Completion never leaves the screen she is on, and it never
   * mentions the rival (Matt, 2026-12-28): the rival's moment
   * is its tap, in both operations. No visible celebratory
   * words at all — the cheer stays empty and hidden, as on the
   * Solve pages — and no spoken line either: the party's sound
   * is the shared celebration song, via the hook. (A parked
   * word's farewell used to be spoken here in the device
   * voice; it has no canonical clip, so it is silent.) */
  function showParty(word, firstTap, events, nakedRead) {
    $('cheer').textContent = '';
    $('cheer').hidden = true;
    if (nakedRead) {
      $('said-btn').disabled = true; $('notyet-btn').disabled = true;
      $('mic-btn').disabled = true;
    } else {
      // The finished board goes inert under its celebration.
      $('keyboard').querySelectorAll('button').forEach(function (b) {
        b.disabled = true;
      });
      $('decode-choices').querySelectorAll('button').forEach(function (b) {
        b.disabled = true;
      });
    }
    party.fadeOpening();
    presentCelebration();
  }

  $('new-mystery').addEventListener('click', function () {
    hideCelebration();
    nextTurn();
  });

  /* Every encounter opens with the app's opening song, attempted
   * through the shared transport the way Solve's startExerciseSong
   * attempts it: scoped to this turn's exercise id, so the song
   * sounds once per encounter and the chant fades it. */
  var turnSeq = 0;
  function nextTurn() {
    var pick = session.firstPick || rotation.next();
    session.firstPick = null;
    if (!pick) return;
    if (voices && voices.warm) {
      voices.warm(rotation.active.map(function (w) { return w.id; }));
    }
    if (pick.via === 'forced') rotation.forcePlay(pick.id);
    startEncounter(pick.id);
    party.playOpening('wq-' + (++turnSeq) + '-' + pick.id);
  }

  /* ---------- the initial gate ----------
   * The page starts behind the static initial-presentation gate
   * (.quest-initializing + inert .page), like every quest page;
   * the controller releases it as it renders the first activity. */
  function releaseGate() {
    document.body.classList.remove('quest-initializing');
    var page = document.querySelector('.page');
    if (page) page.removeAttribute('inert');
    if (window.__mathachooStartup) window.__mathachooStartup.ready();
  }

  /* ---------- boot: straight into the first exercise ----------
   * No start gate: entering lands directly on the first
   * exercise; the scenario's seeded case state applies as it
   * opens. */
  if (alpha) window.addEventListener('resize', alpha.renderLine);
  updateSoundToggle();
  party.warmJingles();
  if (session.startShift) shiftArmed = true;
  if (session.startCaps) capsOn = true;
  nextTurn();
  releaseGate();
})();
