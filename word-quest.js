/* Word Solve — page controller.
 *
 * A first-class Solve page: Word Solve is Solve with words as the
 * subject, so this page wears the app's own chrome (top navigation,
 * startup guard, brand footer), presents its question in the shared
 * equation bar (renderEquation below), and celebrates through the
 * shared QuestCelebration system in the shared banner. What is new
 * stays here and in the reading engine (reading-words/-rotation/
 * -session/-decode.js): the keyboard, the chant, the rotation.
 *
 * Flag model: the game runs only on /test/ paths while the
 * `wordQuest` product flag is off; a state link turns the flag on
 * for this page's isolated, in-memory session only — never stored,
 * dies with the page, a reload starts over. The chant speaks from
 * canonical recordings for the 3-sound bank (reading-voices.js:
 * verified clips, canonical-or-silent); words outside the bank
 * still use device speechSynthesis until their increment lands.
 * The chant is spoken only, never displayed; the app's shared
 * opening/closing jingles play through the shared QuestAudio
 * transport (word-quest-celebration.js). */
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
   * carries the session override fragment, so the picker keeps the
   * Word Solve card for this session; the fragment is inert wherever
   * the flag itself shows the card. No script ever rewrites it. */

  /* ---------- sound ----------
   * The page's voice is speech; the toggle follows the app's
   * sound-button contract (aria-pressed, the lt sound icons).
   * The state is this session's only — nothing is stored. */
  var soundOn = true;
  var synth = ('speechSynthesis' in window) ? window.speechSynthesis : null;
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
      if (synth) synth.cancel();
      if (voices && voices.stop) voices.stop();
      party.cancelAudio(); // the jingles stop with everything else
    }
    updateSoundToggle();
  });

  var chantToken = 0;
  /* The last chant's string, kept as DATA only (spoken, never shown
   * — Matt, 2026-12-28): how the suites observe it; decoding records
   * through the same noteChant slot. */
  var lastChant = '';
  function speak(text, onend, onstart) {
    if (!synth || !soundOn) {
      if (onstart) onstart();
      if (onend) onend();
      return;
    }
    var u = new SpeechSynthesisUtterance(text);
    u.rate = 0.95;
    if (onstart) u.onstart = onstart;
    if (onend) {
      var done = false;
      u.onend = function () { if (!done) { done = true; onend(); } };
      u.onerror = function () { if (!done) { done = true; onend(); } };
    }
    synth.speak(u);
  }
  function stopSpeech() {
    // The page's one speech stopper: the token invalidates pending
    // chant callbacks; sounding speech and chant clips cancel.
    chantToken++;
    if (synth) synth.cancel();
    if (voices && voices.stop) voices.stop();
  }

  /* ---------- exit stop-duties: the Solve choke point ----------
   * One pagehide handler performs every stop duty, in the twin Solve
   * controllers' shape (token++, stopSpeech, celebration cancelAudio);
   * hiding the page stops speech and celebration audio the same way.
   * The page has no programmatic exits — its destinations are the exit
   * inventory's plain anchors (Back, startup recovery), JS-free. */
  window.addEventListener('pagehide', function () {
    stopSpeech();
    party.cancelAudio();
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { stopSpeech(); party.cancelAudio(); }
  });

  /* ---------- the shared celebration ----------
   * Completion presents through QuestCelebration, the app's one
   * celebration system, in the shared banner above the equation —
   * the binding (controller creation, this page's WebAudio context,
   * the illustrated-fallback reserve) is word-quest-celebration.js. */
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
   * A decode* state link opens a DECODING session (Letters → Sounds,
   * the exact inverse of encoding); every other link opens encoding.
   * The mode is fixed for the session: the two operations share this
   * controller, the keyboard, the rotation and the streak engines. */
  var MODE = spec.scenario.indexOf('decode') === 0 ? 'decoding' : 'encoding';

  /* ---------- rotation + scenario seeding ---------- */
  var session = window.ReadingSession.create(spec, MODE);
  /* The chant's alternating voices (reading-voices.js) are
   * part of the game itself, not an experiment: every
   * session's chants run through them. The module pattern is
   * reading-decode.js / reading-naked.js's — the controller
   * creates each module once and hands it live state. */
  var voices = window.ReadingVoices ? window.ReadingVoices.create({
    synth: function () { return synth; },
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
   * The grown-up corner is GONE from the page (Matt,
   * 2026-12-28): these builders format the live state as
   * plain text for the suites. Nothing here touches the DOM. */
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
   * One renderer for every encounter kind, painting into the shared
   * .equation element: known letters stand as plain spans, the unit
   * being asked for is the equation's own dashed ? box (.q — filled
   * letters so far, then ?s), later units in a whole-word encounter
   * wait as ? boxes, and a completed word reveals its answer in the
   * box (.q.revealed, the answer-pop). Decoding paints its own spans
   * into the same element (reading-decode.js). */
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

  /* The chant, spoken. Mobile browsers hold speechSynthesis until
   * a user gesture; there is no start gate to provide one, so if this
   * attempt never starts, the chant stays pending and the FIRST TAP
   * ANYWHERE plays it (the pointerdown listener below) — no "tap to
   * start" element, ever. Choices stay hidden until the chant plays. */
  var pendingChant = null;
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
    if (voices && voices.speakChantFor) {
      voices.speakChantFor(token, cur.word, cur.pos, finish, begin);
    } else if (voices) {
      voices.speakChant(token, W.chantParts(cur.word, cur.pos), finish, begin);
    } else speak(W.chantSpoken(cur.word, cur.pos), finish, begin);
    if (!armWatchdog || !synth) return;
    setTimeout(function () {
      if (started || done || token !== chantToken) return;
      // Held by the browser: cancel and wait for the first tap.
      synth.cancel();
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

  /* There is no chant skip (Matt, 2026-12-28): nothing in the app
   * skips a chant except the Next button, and Next belongs to the
   * completed word — while the chant plays there is no way to cut it
   * short, and the sound toggle covers the rest. The watchdog above
   * and the first-tap replay are rescues, not controls, and stay. */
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
          b.addEventListener('click', function () { speak(g, null); });
        }
        rowEl.appendChild(b);
      });
      kb.appendChild(rowEl);
    });
  }

  function syncMods() {
    $('shift-btn').setAttribute('aria-pressed', String(shiftArmed));
    $('caps-btn').setAttribute('aria-pressed', String(capsOn));
    // Like iOS, EVERY letter label flips case with the armed state.
    $('keyboard').querySelectorAll('[data-letter]').forEach(function (b) {
      b.textContent = displayCase(b.dataset.letter);
    });
  }

  /* Case keys are free (Matt, 2026-12-28, reversing the
   * prototype's press budget): playing with case is
   * exploration, never rationed, and case never affects
   * correctness. If mashing ever becomes a real problem in
   * observed play, the fix is a parent off-switch. */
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
        // The rival is a wrong pick here, but its line is true.
        speak(cur.rival.line, null);
      } else {
        speak(letter, null); // minimal feedback: the letter's name, softly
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
   * shared machinery both operations run on (one source — the
   * keyboard's case handling, the celebration, the rotation),
   * handed over at the start of every decode encounter. */
  function decodeShared() {
    return { W: W, $: $, el: el, speak: speak, mode: MODE, targetPos: targetPos,
      show: show, syncMods: syncMods,
      noteChant: function (text) { lastChant = text; },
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
   * Completion never leaves the screen she is on. The banner's cheer
   * carries the party's own line only (the rival's story, a parked
   * word's farewell): no chant text — the chant is spoken only — and
   * no placeholder, the celebration singing the closing jingle
   * through the binding's celebrationSong hook instead. */
  function showParty(word, firstTap, events, nakedRead) {
    var bits = [];
    if (cur && cur.decoding) {
      if (word.decodeRival) bits.push(word.decodeRival.line);
    } else if (word.rival) bits.push(word.rival.text);
    if (events.indexOf('parked') >= 0) bits.push(word.word.toUpperCase() + ' will rest and come back another day.');
    $('cheer').textContent = bits.join(' ');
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
    if (bits.length) speak(bits.join(' '), null);
  }

  $('new-mystery').addEventListener('click', function () {
    hideCelebration();
    nextTurn();
  });

  /* Every encounter opens with the app's opening song,
   * attempted through the shared transport the way Solve's
   * startExerciseSong attempts it: scoped to this turn's
   * exercise id, so the song can sound once per encounter and
   * the chant's first sound fades it (runChant's begin). */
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
