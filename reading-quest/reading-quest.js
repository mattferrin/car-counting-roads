/* Word Quest (prototype) — page controller.
 *
 * Test-only surface: the game starts only on /test/ paths, and
 * only through a direct link (nothing in the product links here).
 * All state lives in memory — the fragment seeds it once, nothing
 * is written to any storage, and a reload starts over.
 *
 * Spoken words and chants use device speechSynthesis. Where the
 * finished game would sing a jingle, the prototype SPEAKS a
 * placeholder that says what the jingle would be and do:
 * "This would be a jingle: ..." — placeholders, clearly labelled,
 * never real music.
 */
(function () {
  'use strict';

  var W = window.ReadingWords;
  var R = window.ReadingRotation;

  /* ---------- state-link parsing (fragment, /test/ only) ---------- */
  var SCENARIOS = ['fresh', 'stage4', 'naked', 'shift', 'caps', 'rotation',
    'rival', 'placement'];

  function validPair(key, value) {
    if (key === 'v') return value === '1';
    if (key === 'kind') return value === 'reading';
    if (key === 'scenario') return SCENARIOS.indexOf(value) >= 0;
    return false;
  }

  function parseScenario(hash, pathname) {
    if (!/^\/test\//.test(pathname || '')) return null;
    if (!hash || hash === '#') return { scenario: 'fresh' };
    var params = new URLSearchParams(hash.slice(1));
    var seen = {};
    var scenario = null;
    for (var entry of params.entries()) {
      if (seen[entry[0]] || !validPair(entry[0], entry[1])) return null;
      seen[entry[0]] = true;
      if (entry[0] === 'scenario') scenario = entry[1];
    }
    return (seen.v && seen.kind && scenario) ? { scenario: scenario } : null;
  }

  window.ReadingQuest = { parseScenario: parseScenario, SCENARIOS: SCENARIOS };

  /* ---------- feature flag: `wordQuest` (default OFF) ----------
   * The product-wide flag for this game lives in the shared
   * product-flags.js at the repo root — the single source of
   * truth, consulted by this page and by games.html's card
   * wiring (word-quest-card.js) alike. It is OFF, so Word Quest
   * is unreachable from any product UI. A direct state link on
   * /test/ turns the flag on for THIS page's isolated, in-memory
   * session only: the override is a local variable, never
   * written to storage, and dies with the page — the real app
   * never sees the flag flip. In the product the game is part
   * of Solve: with the flag on, word-quest-card.js adds its
   * Solve card to games.html's .choose-games, inside the Solve
   * group after the cancellation-quest card and before the
   * free-play Explore card (the placement scenario frames the
   * real page with exactly that, via the same session override
   * on /test/). */
  var WORD_QUEST_FLAG = 'wordQuest';
  var productFlags = (window.ProductFlags &&
    typeof window.ProductFlags.wordQuest === 'boolean')
    ? window.ProductFlags : { wordQuest: false };
  function flagOnForSession(spec) {
    // In the product this reads productFlags[WORD_QUEST_FLAG].
    // Here, a valid /test/ state link is the session override.
    return productFlags[WORD_QUEST_FLAG] || !!spec;
  }

  var isTest = /^\/test\//.test(window.location.pathname || '');
  if (!isTest) {
    document.getElementById('test-only').hidden = false;
    return;
  }
  var spec = parseScenario(window.location.hash || '', window.location.pathname);
  if (!flagOnForSession(spec)) {
    document.getElementById('test-only').hidden = false;
    return;
  }
  document.getElementById('app').hidden = false;

  /* Back goes to game selection — the real quests' top-nav Back
   * is a plain games.html link, and this chip mirrors it. But a
   * session that exists only because of a state link never went
   * through Play, so it holds no entry marker and a plain
   * games.html arrival would bounce to the gate (the landing
   * page) — the bug Matt hit. Carry the session override across
   * instead: the picker then renders as the incorporated view
   * (flag on for the session, Word Quest in Solve) and
   * word-quest-card.js records the entry as it does so. With
   * the product flag on, the ordinary link stands. */
  if (!productFlags[WORD_QUEST_FLAG]) {
    var backChip = document.querySelector('.rq-back');
    if (backChip) {
      backChip.setAttribute('href', '../games.html#wordQuest=session');
    }
  }

  /* ---------- helpers ---------- */
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  var synth = ('speechSynthesis' in window) ? window.speechSynthesis : null;
  var chantToken = 0;
  function speak(text, onend) {
    if (!synth) { if (onend) onend(); return; }
    var u = new SpeechSynthesisUtterance(text);
    u.rate = 0.95;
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

  /* ---------- placement view (its own scenario, no game) ---------- */
  if (spec.scenario === 'placement') {
    // The REAL Pick-a-game screen (games.html), framed live with
    // the flag switched on for the frame's session only, via
    // word-quest-card.js's /test/ session override — Word Quest
    // sits inside the Solve group, as a Solve card. The real
    // screen runs with the flag off and has no such card.
    $('start-overlay').hidden = true;
    $('grownup').hidden = true;
    $('placement').hidden = false;
    $('placement-frame').src = '../games.html#wordQuest=session';
    return;
  }

  /* ---------- rotation + scenario seeding ---------- */
  var IDS = W.WORDS.map(function (w) { return w.id; });
  /* Parental Settings' Words block (word-quest-settings.js)
   * writes session settings; this page is their other reader.
   * The bank and the starting stage shape only the ordinary
   * rotation — the pinned scenarios (stage4 / naked / rotation)
   * restore their exact states and ignore them. The chant
   * preference applies to every encounter. No record (an
   * ordinary state-link visit) means the clean defaults. */
  var wqSettings = (window.WordQuestSettings && window.WordQuestSettings.read)
    ? window.WordQuestSettings.read() : null;
  var pinnedScenario = ['stage4', 'naked', 'rotation']
    .indexOf(spec.scenario) >= 0;
  var bank = (!pinnedScenario && wqSettings) ? wqSettings.words : IDS;
  var startStage = (!pinnedScenario && wqSettings) ? wqSettings.startStage : 1;
  var chantAutoplay = !wqSettings || wqSettings.chant !== false;
  var rotation = R.create({ wordIds: bank, startStage: startStage });
  var stats = { encounters: 0, firstTaps: 0, nakedReads: 0 };
  var firstPick = null;       // {id, via} forced by the state link
  var skipChant = false;
  var startShift = false, startCaps = false;

  function entryState(id, stage, streak, encounters, firstTaps) {
    return { id: id, stage: stage, streak: streak,
      encounters: encounters, firstTaps: firstTaps, read: false };
  }

  if (spec.scenario === 'stage4') {
    rotation.restore({
      active: [entryState('cat', 1, 0, 0, 0), entryState('dog', 1, 0, 0, 0),
        entryState('pig', 4, 1, 5, 3)],
      counters: { cat: 2, dog: 1, pig: 0 }, retired: [], parked: [],
      lastPlayed: 'pig', debutId: null, log: ['seed stage4 scenario'] });
    firstPick = { id: 'pig', via: 'forced' };
  } else if (spec.scenario === 'naked') {
    rotation.restore({
      active: [entryState('cat', 1, 0, 0, 0), entryState('dog', 1, 0, 0, 0),
        entryState('sun', 5, 0, 9, 6)],
      counters: { cat: 2, dog: 1, sun: 0 }, retired: ['sun'], parked: [],
      lastPlayed: 'sun', debutId: null, log: ['seed naked scenario'] });
    firstPick = { id: 'sun', via: 'forced' };
  } else if (spec.scenario === 'rotation') {
    rotation.restore({
      active: [entryState('cat', 2, 1, 4, 2), entryState('dog', 1, 0, 3, 1),
        entryState('sun', 3, 2, 6, 4)],
      counters: { cat: 3, dog: 1, sun: 2 }, retired: [], parked: [],
      lastPlayed: 'dog', debutId: null,
      log: ['seed rotation scenario — cat is at counter 3, rescue due'] });
    // First pick comes from rotation.next(): the rescue.
  } else {
    rotation.seed(bank);
    firstPick = { id: bank[0], via: 'forced' };
    if (spec.scenario === 'shift') { skipChant = true; startShift = true; }
    if (spec.scenario === 'caps') { skipChant = true; startCaps = true; }
    if (spec.scenario === 'rival') { skipChant = true; }
  }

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
    ['start-overlay', 'encounter', 'naked'].forEach(function (id) {
      $(id).hidden = id !== section;
    });
    $('chant-replay').hidden = section !== 'encounter';
  }

  function renderGrownup() {
    $('stat-line').textContent =
      'Scenario: ' + spec.scenario +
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

  /* ---------- normal encounter ---------- */
  function startEncounter(id) {
    var entry = rotation.entry(id);
    if (!entry) { nextTurn(); return; }
    if (entry.stage === 5) { startNaked(id); return; }
    var word = W.wordById(id);
    cur = { id: id, stage: entry.stage, word: word,
      pos: entry.stage === 4 ? 0 : targetPos(entry),
      clean: true, wrong: {} };
    show('encounter');
    $('celebrate').hidden = true;
    $('caps-btn').disabled = false;
    $('shift-btn').disabled = false;
    $('scaffold-pic').hidden = true;
    $('pic-use').setAttribute('href', '#' + word.pic);
    $('feedback').textContent = '';
    renderSlots();
    playChant();
    renderGrownup();
  }

  function currentTarget() {
    return cur.word.units[cur.pos].g;
  }

  function renderSlots() {
    var host = $('slots');
    host.textContent = '';
    cur.word.units.forEach(function (u, i) {
      var isTarget = cur.stage === 4 ? i === cur.pos
        : i === targetPos({ id: cur.id, stage: cur.stage });
      var filled = cur.stage === 4 ? i < cur.pos : !isTarget;
      var slot = el('div', 'rq-slot' +
        (isTarget && !cur['filled' + i] ? ' miss' : '') +
        (cur['filled' + i] ? ' filled' : '') +
        (isTarget ? ' current' : ''));
      slot.textContent = cur['filled' + i] || (filled ? u.g : '?');
      host.appendChild(slot);
    });
  }

  function playChant() {
    var line = W.chantDisplay(cur.word, cur.pos);
    $('chant-line').textContent = line;
    $('trio-zone').hidden = true;
    if (skipChant || !chantAutoplay) {
      skipChant = false;
      revealChoices();
      return;
    }
    $('chant-skip').hidden = false;
    var token = ++chantToken;
    speak(W.chantSpoken(cur.word, cur.pos), function () {
      if (token !== chantToken) return;
      $('chant-skip').hidden = true;
      revealChoices();
    });
  }

  $('chant-skip').addEventListener('click', function () {
    chantToken++;
    if (synth) synth.cancel();
    $('chant-skip').hidden = true;
    revealChoices();
  });
  $('chant-replay').addEventListener('click', function () {
    if (cur) playChant();
  });

  function displayCase(letter) {
    return (capsOn || shiftArmed) ? letter.toUpperCase() : letter;
  }

  /* The keyboard IS the buttons. The full QWERTY surface renders
   * in its true layout; the three live choices blow up in place
   * where they live, and every other letter stays small —
   * tapping a small key only says its name (exploration, never
   * a pick). The choice set is a consecutive keyboard window,
   * or — where the position has a true rival — target + rival +
   * one same-row neighbour. Either way the live keys sit at
   * their real keyboard positions on the one surface. */
  function revealChoices() {
    var letter = currentTarget();
    var rt = W.rivalTrio(cur.word, cur.pos, Math.random);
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
    // Rescue the two modifier keys before clearing the rows.
    kb.appendChild($('caps-btn'));
    kb.appendChild($('shift-btn'));
    kb.querySelectorAll('.rq-krow').forEach(function (r) { r.remove(); });
    W.ROWS.forEach(function (rowStr, r) {
      var rowEl = el('div', 'rq-krow');
      rowEl.dataset.row = rowStr;
      if (r === 1) rowEl.appendChild($('caps-btn'));
      if (r === 2) rowEl.appendChild($('shift-btn'));
      rowStr.split('').forEach(function (g, col) {
        var isLive = live.indexOf(g) >= 0;
        var b = el('button', isLive ? 'rq-opt' : 'rq-key-small',
          displayCase(g));
        b.type = 'button';
        b.dataset.letter = g;
        b.dataset.row = rowStr;
        b.dataset.col = String(col);
        if (isLive) {
          b.addEventListener('click', function () { onPick(b, g); });
        } else {
          // Exploration only: say the letter's name, softly.
          // Never a pick, never locks, never touches the round.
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
    // Like the iOS keyboard, EVERY letter label flips case to
    // show the armed state — live and small keys alike.
    $('keyboard').querySelectorAll('[data-letter]').forEach(function (b) {
      b.textContent = displayCase(b.dataset.letter);
    });
  }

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
      cur['filled' + cur.pos] = wasShift || capsOn
        ? letter.toUpperCase() : letter;
      if (cur.stage === 4 && cur.pos < cur.word.units.length - 1) {
        cur.pos++;
        renderSlots();
        playChant();
      } else {
        completeEncounter(false);
      }
    } else {
      cur.clean = false;
      btn.disabled = true;
      btn.classList.add('locked');
      if (cur.rival && letter === cur.rival.rivalLetter) {
        // The rival is a wrong pick for THIS word, but what it
        // says is true — it earns its one line, nothing more.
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

  /* ---------- the party (full, every time, IN CONTEXT) ----------
   * Completion never leaves the screen she is on: the word, the
   * picture, the slots and the keyboard all stay visible, and
   * the celebration — star burst + banner + Next — plays over
   * them, the way the existing game celebrates in place. */
  function showParty(word, firstTap, events, nakedRead) {
    var onNaked = nakedRead === true;
    var stars = $(onNaked ? 'naked-stars' : 'party-stars');
    stars.textContent = '';
    for (var i = 0; i < 7; i++) {
      var s = el('span', 'rq-star', '★');
      s.style.animationDelay = (i * 70) + 'ms';
      stars.appendChild(s);
    }
    var bits = [];
    var chant = W.chantDisplay(word, word.rival ? word.rival.pos : 0);
    bits.push(jinglePlaceholder(chant + '!'));
    if (word.rival) bits.push(word.rival.text);
    if (nakedRead) bits.push(jinglePlaceholder('You read ' +
      word.word.toUpperCase() + ' all by yourself!'));
    if (events.indexOf('promoted') >= 0) bits.push(jinglePlaceholder(
      word.word.toUpperCase() + ' moves up — a new sound to find!'));
    if (events.indexOf('retired') >= 0) bits.push(jinglePlaceholder(
      word.word.toUpperCase() + ' is mastered!'));
    if (events.indexOf('parked') >= 0) bits.push(
      word.word.toUpperCase() + ' will rest and come back another day.');
    $(onNaked ? 'naked-line' : 'party-line').textContent = bits.join(' ');
    if (onNaked) {
      $('said-btn').disabled = true;
      $('notyet-btn').disabled = true;
      $('mic-btn').disabled = true;
    } else {
      // The finished board goes inert under its celebration.
      $('keyboard').querySelectorAll('button').forEach(function (b) {
        b.disabled = true;
      });
      $('chant-skip').hidden = true;
    }
    $(onNaked ? 'naked-celebrate' : 'celebrate').hidden = false;
    speak(bits.join(' '), null);
    renderGrownup();
  }

  $('next-btn').addEventListener('click', function () { nextTurn(); });
  $('naked-next-btn').addEventListener('click', function () { nextTurn(); });

  function nextTurn() {
    var pick = firstPick || rotation.next();
    firstPick = null;
    if (!pick) return;
    if (pick.via === 'forced') rotation.forcePlay(pick.id);
    startEncounter(pick.id);
  }

  /* ---------- naked word (capstone) ---------- */
  var nakedLevel = 0;
  function startNaked(id) {
    cur = { id: id, stage: 5, word: W.wordById(id), pos: 0,
      clean: true, wrong: {} };
    nakedLevel = 0;
    show('naked');
    $('naked-celebrate').hidden = true;
    $('said-btn').disabled = false;
    $('notyet-btn').disabled = false;
    $('mic-btn').disabled = false;
    $('naked-word').textContent = cur.word.word;
    $('naked-heard').textContent = '';
    $('scaffold-pic').hidden = true;
    $('scaffold-use').setAttribute('href', '#' + cur.word.pic);
    renderGrownup();
  }

  function nakedSuccess() {
    var events = rotation.record(cur.id, { firstTap: true, naked: true });
    stats.encounters++;
    stats.firstTaps++;
    stats.nakedReads++;
    showParty(cur.word, true, events, true);
  }

  $('said-btn').addEventListener('click', nakedSuccess);
  $('notyet-btn').addEventListener('click', function () {
    nakedLevel++;
    if (nakedLevel === 1) {
      // Scaffold layer 1: the picture fades in.
      $('scaffold-pic').hidden = false;
      $('naked-heard').textContent = 'Here is a picture hint.';
    } else {
      // Scaffold layer 2: the chant, then a normal stage-4
      // encounter takes over and completes the normal way.
      var id = cur.id;
      show('encounter');
      $('celebrate').hidden = true;
      $('caps-btn').disabled = false;
      $('shift-btn').disabled = false;
      var entry = rotation.entry(id);
      cur = { id: id, stage: 4, word: W.wordById(id), pos: 0,
        clean: false, wrong: {} };
      $('pic-use').setAttribute('href', '#' + cur.word.pic);
      $('feedback').textContent = '';
      renderSlots();
      playChant();
      // This completion is recorded by completeEncounter as a
      // scaffolded (not naked) finish; rotation.record sends the
      // word back to stage-4 work.
      if (entry) { /* entry stays stage 5 until record() runs */ }
    }
  });

  $('mic-btn').addEventListener('click', function () {
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      $('naked-heard').textContent =
        'No speech recognition in this browser — use “She said it”.';
      return;
    }
    var rec = new SR();
    rec.lang = 'en-US';
    rec.interimResults = false;
    $('mic-btn').classList.add('listening');
    rec.onresult = function (ev) {
      var heard = ev.results[0][0].transcript.trim().toLowerCase();
      $('naked-heard').textContent = 'I heard: ' + heard;
      if (heard.indexOf(cur.word.word) >= 0) nakedSuccess();
    };
    rec.onend = function () { $('mic-btn').classList.remove('listening'); };
    rec.onerror = rec.onend;
    try { rec.start(); } catch (e) { rec.onend(); }
  });

  /* ---------- boot ---------- */
  $('start-btn').addEventListener('click', function () {
    if (startShift) shiftArmed = true;
    if (startCaps) capsOn = true;
    nextTurn();
  });
  renderGrownup();
})();
