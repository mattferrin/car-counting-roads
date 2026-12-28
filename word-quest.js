/* Word Solve — page controller.
 *
 * A first-class Solve page: Word Solve is Solve with words as
 * the subject, so this page wears the app's own chrome (top
 * navigation, startup guard, brand footer), presents its
 * question in the shared equation bar (renderEquation below),
 * and celebrates through the shared QuestCelebration system in
 * the shared banner. What is genuinely new stays here and in
 * the reading engine (reading-words/-rotation/-session/
 * -decode.js): the keyboard, the chant, the rotation.
 *
 * Flag model: the game runs only on /test/ paths while the
 * `wordQuest` product flag is off; a state link turns the flag
 * on for this page's isolated, in-memory session only — never
 * stored, dies with the page, a reload starts over. Speech is
 * device speechSynthesis (the words have no canonical
 * recordings); where the finished game would sing a jingle,
 * the page SPEAKS a placeholder, as the prototype always has. */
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
    // Not playable here: the notice stands, the gate releases
    // (the page itself loaded fine — it is simply not this
    // environment's game), and nothing else on the page runs.
    document.querySelector('.page').hidden = true;
    $('test-only').hidden = false;
    if (window.__mathachooStartup) window.__mathachooStartup.ready();
    return;
  }

  /* Back is a plain JS-free anchor (exit inventory E4): its
   * href in the page carries the session override fragment, so
   * the picker keeps the Word Solve card for this session; the
   * fragment is inert wherever the flag itself shows the card.
   * No script ever rewrites it. */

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
    if (!soundOn && synth) synth.cancel();
    updateSoundToggle();
  });

  var chantToken = 0;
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
  function jinglePlaceholder(text) {
    // Spoken placeholder where a real jingle will go.
    return 'This would be a jingle: ' + text;
  }
  function stopSpeech() {
    // The page's one speech stopper: pending chant callbacks
    // are invalidated by the token, sounding speech cancels.
    chantToken++;
    if (synth) synth.cancel();
  }

  /* ---------- exit stop-duties: the Solve choke point ----------
   * One pagehide handler performs every stop duty, in the twin
   * Solve controllers' shape (token++, stopSpeech, celebration
   * cancelAudio); hiding the page stops speech and celebration
   * audio the same way. The page has no programmatic exits to
   * route through quest-planners.js — its destinations are the
   * exit inventory's plain anchors (Back, startup recovery),
   * which stay JS-free. */
  window.addEventListener('pagehide', function () {
    stopSpeech();
    party.cancelAudio();
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { stopSpeech(); party.cancelAudio(); }
  });

  /* ---------- the shared celebration ----------
   * Completion presents through QuestCelebration, the app's one
   * celebration system, in the shared banner above the equation
   * — the binding (controller creation, this page's WebAudio
   * context, the illustrated-fallback reserve) lives in
   * word-quest-celebration.js. */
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
    $('grownup').hidden = true;
    $('placement').hidden = false;
    $('placement-frame').src = 'games.html#wordQuest=session';
    releaseGate();
    return;
  }

  /* ---------- the operation this session plays ----------
   * A decode* state link opens a DECODING session (Letters →
   * Sounds, the exact inverse of encoding); every other link
   * opens encoding, as before. The mode is fixed for the page's
   * session: the two operations share this controller, the
   * keyboard, the rotation and the streak engines — one source,
   * opposite directions. */
  var MODE = spec.scenario.indexOf('decode') === 0 ? 'decoding' : 'encoding';

  /* ---------- rotation + scenario seeding ---------- */
  var session = window.ReadingSession.create(spec, MODE);
  /* The alpha experiment (alphabet line + alternating chant
   * voices) rides only the session its state link seeded —
   * every other session runs the plain flow, untouched. */
  var ALPHA = !!session.alpha;
  var rotation = session.rotation;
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

  function renderGrownup() {
    $('bank-list').textContent = W.bankListText();
    $('stat-line').textContent = 'Mode: ' + MODE +
      ' · Scenario: ' + spec.scenario +
      ' · Encounters completed: ' + stats.encounters +
      ' · First-tap completions: ' + stats.firstTaps +
      ' · Naked reads: ' + stats.nakedReads;
    var lines = rotation.active.map(function (w) {
      return w.id + ' · stage ' + w.stage + ' · streak ' + w.streak +
        ' · encounters ' + w.encounters + ' · first-taps ' + w.firstTaps +
        ' · counter ' + rotation.counters[w.id];
    });
    lines.push('retired: ' + (rotation.retired.join(', ') || '—'));
    lines.push('parked: ' + (rotation.parked.join(', ') || '—'));
    lines.push('last played: ' + (rotation.lastPlayed || '—'));
    $('rotation-state').textContent = lines.join('\n');
    $('event-log').textContent = rotation.log.slice(-14).join('\n');
  }

  /* ---------- the question, as an equation ----------
   * One renderer for every encounter kind, painting into the
   * shared .equation element: known letters stand as plain
   * spans, the unit being asked for is the equation's own
   * dashed ? box (.q — filled letters so far, then ?s), later
   * units in a whole-word encounter wait as ? boxes, and a
   * completed word reveals its answer in the box (.q.revealed,
   * the answer-pop). Decoding paints its own spans into the
   * same element (reading-decode.js). */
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
    renderAlphaLine();
  }

  /* ---------- alpha experiment: the alphabet crosses the word ----------
   * EXPERIMENT (scenario=alpha only, encoding): a faint a–z line
   * runs diagonally through the equation — lower-left to
   * upper-right — crossing exactly at the letter being asked
   * for, so she can see that letter inside the alphabet, with
   * its two neighbours beside it. The target letter stands at
   * full strength, the neighbours a step behind, the rest
   * faint; the word remains the main thing. Geometry is
   * measured from the real target box, like the decoding
   * trace. One variant, no settings, nothing stored. */
  var ALPHA_CELL = 16, ALPHA_TILT = -14;
  function renderAlphaLine() {
    var host = $('word-equation');
    var old = host.querySelector('.wq-alpha');
    if (old) old.remove();
    if (!ALPHA || MODE !== 'encoding' || !cur || cur.stage === 5) return;
    var targetSpan = host.querySelector('.q');
    if (!targetSpan) return;
    var idx = currentTarget().charCodeAt(0) - 97;
    if (idx < 0 || idx > 25) return;
    var wrap = el('div', 'wq-alpha');
    wrap.setAttribute('aria-hidden', 'true');
    var strip = el('div', 'wq-alpha-strip');
    'abcdefghijklmnopqrstuvwxyz'.split('').forEach(function (g, i) {
      strip.appendChild(el('span',
        i === idx ? 'wq-alpha-target'
          : Math.abs(i - idx) === 1 ? 'wq-alpha-near' : null, g));
    });
    wrap.appendChild(strip);
    host.appendChild(wrap);
    var cx = targetSpan.offsetLeft + targetSpan.offsetWidth / 2;
    var cy = targetSpan.offsetTop + targetSpan.offsetHeight / 2;
    var ox = (idx + 0.5) * ALPHA_CELL;
    strip.style.transformOrigin = ox + 'px 50%';
    strip.style.transform = 'translate(' + (cx - ox) + 'px,' +
      (cy - strip.offsetHeight / 2) + 'px) rotate(' + ALPHA_TILT + 'deg)';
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
    renderGrownup();
  }

  function currentTarget() { return cur.word.units[cur.pos].g.charAt(cur.letterIdx || 0); }

  function playChant() {
    var line = W.chantDisplay(cur.word, cur.pos);
    $('chant-line').textContent = line;
    $('chant-line').hidden = false;
    $('route-step').hidden = false;
    $('trio-zone').hidden = true;
    if (session.skipChant) {
      session.skipChant = false;
      revealChoices();
      return;
    }
    $('chant-skip').hidden = false;
    runChant(++chantToken, true);
  }

  /* ---------- alpha experiment: alternating chant voices ----------
   * EXPERIMENT (scenario=alpha only): the chant's repetitions
   * alternate voices — girl, guy, girl — the way Solve alternates
   * its two recorded voices on the answer. Device speech has no
   * canonical pair, so the two slots are filled from
   * speechSynthesis.getVoices() by name where the device offers
   * a recognisable female and a male voice; where it does not,
   * the slots fall back to the one voice at two pitches. Which
   * mode a chant actually used is reported on
   * window.ReadingQuest.alphaVoices, so a hearing test never
   * has to guess which one it heard. */
  var FEMALE_VOICE = /female|samantha|zira|aria|jenny|joanna|salli|kimberly|kendra|ivy|allison|ava|susan|serena|fiona|moira|tessa|veena|lekha|karen|catherine/i;
  var MALE_VOICE = /\bmale\b|david|daniel|alex|fred|tom|mark|guy|christopher|eric|brian|arthur|albert|bruce|james/i;
  function chantVoices() {
    var pick = { mode: 'pitch', girl: null, guy: null };
    if (!synth) { pick.mode = 'none'; return pick; }
    if (typeof synth.getVoices !== 'function') return pick; // pitch slots
    
    var voices = synth.getVoices() || [];
    var en = voices.filter(function (v) { return /^en([-_]|$)/i.test(v.lang || ''); });
    var pool = en.length ? en : voices;
    pool.forEach(function (v) {
      var name = v.name || '';
      if (!pick.girl && FEMALE_VOICE.test(name) && !MALE_VOICE.test(name)) pick.girl = v;
      else if (!pick.guy && MALE_VOICE.test(name) && !/female/i.test(name)) pick.guy = v;
    });
    if (pick.girl && pick.guy) pick.mode = 'named';
    return pick;
  }
  function speakChantParts(token, onend, onstart) {
    var pick = chantVoices();
    window.ReadingQuest.alphaVoices = { mode: pick.mode,
      girl: pick.girl ? pick.girl.name : null,
      guy: pick.guy ? pick.guy.name : null };
    if (!synth || !soundOn || pick.mode === 'none') {
      if (onstart) onstart();
      if (onend) onend();
      return;
    }
    var parts = W.chantParts(cur.word, cur.pos);
    var i = 0, begun = false;
    function next() {
      if (token !== chantToken) return; // stopped mid-chant: stay silent
      if (i >= parts.length) { if (onend) onend(); return; }
      var partIndex = i;
      i++;
      var slot = partIndex % 2; // girl, guy, girl
      var u = new SpeechSynthesisUtterance(parts[partIndex]);
      u.rate = 0.95;
      if (pick.mode === 'named') u.voice = slot ? pick.guy : pick.girl;
      else u.pitch = slot ? 0.85 : 1.15;
      u.onstart = function () {
        if (!begun) { begun = true; if (onstart) onstart(); }
      };
      var advanced = false;
      function advance() {
        if (advanced) return;
        advanced = true;
        /* The first part ending before it ever started is the
         * browser's hold being cancelled by the watchdog: the
         * chain dies here and the pending-chant path owns the
         * replay, exactly as in the plain flow. */
        if (!begun && partIndex === 0) return;
        next();
      }
      u.onend = advance;
      u.onerror = advance;
      synth.speak(u);
    }
    next();
  }

  /* The chant, spoken. Mobile browsers hold speechSynthesis
   * until a user gesture; there is no start gate to provide
   * one, so if this attempt never starts, the chant stays
   * pending and the FIRST TAP ANYWHERE plays it (the pointerdown
   * listener below) — no "tap to start" element, ever. Choices
   * stay hidden until the chant has played. */
  var pendingChant = null;
  function runChant(token, armWatchdog) {
    var started = false, done = false;
    var finish = function () {
      done = true;
      if (token !== chantToken) return;
      pendingChant = null;
      $('chant-skip').hidden = true;
      revealChoices();
    };
    var begin = function () { started = true; };
    if (ALPHA) speakChantParts(token, finish, begin);
    else speak(W.chantSpoken(cur.word, cur.pos), finish, begin);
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

  $('chant-skip').addEventListener('click', function () {
    chantToken++;
    if (synth) synth.cancel();
    $('chant-skip').hidden = true;
    revealChoices();
  });
  $('chant-replay').addEventListener('click', function () { if (cur) playChant(); });

  function displayCase(letter) {
    return (capsOn || shiftArmed) ? letter.toUpperCase() : letter;
  }

  /* The keyboard IS the buttons: the full QWERTY surface in its
   * true layout; the three live choices blow up in place, every
   * other letter stays small (exploration only — it says its
   * name, never a pick). The choice set is a consecutive window,
   * or — at a position with a true rival — target + rival +
   * one neighbour. */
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
    // Rescue the two modifier keys before clearing the rows —
    // a finished board disabled them under its celebration, so
    // every fresh keyboard hands them back live.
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
      show: show, renderGrownup: renderGrownup, syncMods: syncMods,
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
    return { W: W, $: $, show: show, renderGrownup: renderGrownup,
      renderEquation: renderEquation, playChant: playChant,
      showParty: showParty, hideCelebration: hideCelebration,
      rotation: rotation, stats: stats,
      cur: function () { return cur; },
      setCur: function (v) { cur = v; } };
  }

  /* ---------- the party (full, every time, IN CONTEXT) ----------
   * Completion never leaves the screen she is on: the board
   * stays visible, the shared celebration presents in the
   * banner above the equation, and the spoken party line —
   * jingle placeholders included — rides speech. */
  function showParty(word, firstTap, events, nakedRead) {
    var bits = [];
    var chant = W.chantDisplay(word, word.rival ? word.rival.pos : 0);
    bits.push(jinglePlaceholder(chant + '!'));
    if (cur && cur.decoding) {
      if (word.decodeRival) bits.push(word.decodeRival.line);
    } else if (word.rival) bits.push(word.rival.text);
    if (nakedRead) bits.push(jinglePlaceholder('You read ' + word.word.toUpperCase() + ' all by yourself!'));
    if (events.indexOf('promoted') >= 0) bits.push(jinglePlaceholder(
      word.word.toUpperCase() + ' moves up — a new sound to find!'));
    if (events.indexOf('retired') >= 0) bits.push(jinglePlaceholder(
      word.word.toUpperCase() + ' is mastered!'));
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
      $('chant-skip').hidden = true;
    }
    presentCelebration();
    speak(bits.join(' '), null);
    renderGrownup();
  }

  $('new-mystery').addEventListener('click', function () {
    hideCelebration();
    nextTurn();
  });

  function nextTurn() {
    var pick = session.firstPick || rotation.next();
    session.firstPick = null;
    if (!pick) return;
    if (pick.via === 'forced') rotation.forcePlay(pick.id);
    startEncounter(pick.id);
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
  if (ALPHA) window.addEventListener('resize', renderAlphaLine);
  updateSoundToggle();
  if (session.startShift) shiftArmed = true;
  if (session.startCaps) capsOn = true;
  nextTurn();
  releaseGate();
})();
