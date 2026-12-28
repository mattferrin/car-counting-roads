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
  var SCENARIOS = ['fresh', 'stage4', 'naked', 'shift', 'caps', 'rotation'];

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

  var isTest = /^\/test\//.test(window.location.pathname || '');
  if (!isTest) {
    document.getElementById('test-only').hidden = false;
    return;
  }
  var spec = parseScenario(window.location.hash || '', window.location.pathname);
  if (!spec) {
    document.getElementById('test-only').hidden = false;
    return;
  }
  document.getElementById('app').hidden = false;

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

  /* ---------- rotation + scenario seeding ---------- */
  var IDS = W.WORDS.map(function (w) { return w.id; });
  var rotation = R.create({ wordIds: IDS });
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
    rotation.seed(['cat', 'dog', 'sun']);
    firstPick = { id: 'cat', via: 'forced' };
    if (spec.scenario === 'shift') { skipChant = true; startShift = true; }
    if (spec.scenario === 'caps') { skipChant = true; startCaps = true; }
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
    ['start-overlay', 'encounter', 'naked', 'party'].forEach(function (id) {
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
    if (skipChant) { skipChant = false; revealChoices(); return; }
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

  function revealChoices() {
    var letter = currentTarget();
    var win = W.pickWindow(letter, Math.random);
    cur.win = win;
    var trio = $('trio');
    trio.textContent = '';
    win.letters.forEach(function (g) {
      var b = el('button', 'rq-opt', displayCase(g));
      b.type = 'button';
      b.dataset.letter = g;
      b.addEventListener('click', function () { onPick(b, g); });
      trio.appendChild(b);
    });
    var kb = $('kb-rows');
    kb.textContent = '';
    W.displayRows(letter).forEach(function (row) {
      var rowEl = el('div', 'rq-kb-row');
      row.split('').forEach(function (g) {
        var inWin = row === win.row && win.letters.indexOf(g) >= 0;
        rowEl.appendChild(el('span', 'rq-key' + (inWin ? ' win' : ''), g));
      });
      kb.appendChild(rowEl);
    });
    syncMods();
    $('trio-zone').hidden = false;
  }

  function syncMods() {
    $('shift-btn').setAttribute('aria-pressed', String(shiftArmed));
    $('caps-btn').setAttribute('aria-pressed', String(capsOn));
    // Re-case the visible trio when a modifier changes.
    var trio = $('trio');
    for (var i = 0; i < trio.children.length; i++) {
      var b = trio.children[i];
      b.textContent = displayCase(b.dataset.letter);
    }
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
      speak(letter, null); // minimal feedback: the letter's name, softly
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

  /* ---------- the party (full, every time) ---------- */
  function showParty(word, firstTap, events, nakedRead) {
    show('party');
    var stars = $('party-stars');
    stars.textContent = '';
    for (var i = 0; i < 7; i++) {
      var s = el('span', 'rq-star', '★');
      s.style.animationDelay = (i * 70) + 'ms';
      stars.appendChild(s);
    }
    $('party-word').textContent = word.word;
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
    $('party-line').textContent = bits.join(' ');
    speak(bits.join(' '), null);
    renderGrownup();
  }

  $('next-btn').addEventListener('click', function () { nextTurn(); });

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
