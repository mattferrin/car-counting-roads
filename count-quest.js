/* Count Solve — page controller.
 *
 * A first-class Solve page: numbers as the subject, declared
 * to the shared machinery the way Word Solve declares words.
 * The page wears the app's own chrome, presents its question
 * in the shared equation bar and celebrates through the shared
 * QuestCelebration system (word-quest-celebration.js, the one
 * binding) with the app's own opening and closing songs —
 * nothing here has a song, a celebration or a speech channel
 * of its own. The chant speaks from the canonical number
 * recordings (counting-voices.js: the Quests' whole-number
 * sprites, canonical-or-silent — no device voice exists on
 * this page); it is spoken only, never displayed.
 *
 * The session's shape is Solve's own: a pattern step before
 * every exercise (the pattern-play.js model, the same pure
 * model the Quests ride — the pick is stashed, rides the
 * exercise, and lands as the win's +1 face when it completes),
 * then the exercise. The top-right counter counts completed
 * exercises; a pattern pick counts only when its exercise
 * completes, exactly as in the Quests.
 *
 * The entry model is Word Solve's: the page boots on any
 * arrival — a well-formed /test/ state link seeds its
 * session; anything else plays the ordinary session the
 * Parental Settings describe. There is no flag.
 */
(function () {
  'use strict';

  var Bank = window.CountingBank;
  var PP = window.PatternPlay;

  var parseScenario = window.CountingSession.parseScenario;
  window.CountingQuest = { parseScenario: parseScenario,
    SCENARIOS: window.CountingSession.SCENARIOS };

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  /* Entry: a validated /test/ state link seeds the session;
   * every other arrival plays the ordinary session — the
   * operation the parent left on (decoding when encoding is
   * off and decoding on; encoding otherwise). */
  function ordinarySpec() {
    var settings = (window.WordQuestSettings && window.WordQuestSettings.read)
      ? window.WordQuestSettings.read() : null;
    var ops = settings && settings.countOperations;
    return { scenario: (ops && !ops.encoding && ops.decoding) ? 'decode' : 'fresh' };
  }
  var spec = parseScenario(window.location.hash || '',
    window.location.pathname || '') || ordinarySpec();

  /* ---------- sound (session only, the shared toggle) ---------- */
  var soundToggle = window.SolveSound.create({
    button: function () { return $('sound-toggle'); },
    voices: function () { return voices; },
    party: function () { return party; }
  });
  function soundOn() { return soundToggle.on(); }

  var chantToken = 0;
  var lastChant = ''; // the last chant's string, as DATA (spoken, never shown)
  function stopSpeech() {
    chantToken++;
    if (voices && voices.stop) voices.stop();
  }

  /* ---------- the shared celebration + exit duties ---------- */
  var solveParty = window.SolveParty.create({
    banner: $('celebrate-banner'), cheer: $('cheer'), next: $('new-mystery'),
    soundOn: soundOn, stopSpeech: stopSpeech
  });
  var party = solveParty.party;
  var currentTheme = solveParty.currentTheme;
  function hideCelebration() { solveParty.hideCelebration(); }

  /* ---------- the operation this session plays ---------- */
  var MODE = spec.scenario.indexOf('decode') === 0 ? 'decoding' : 'encoding';

  /* ---------- session, voices, pattern ---------- */
  var session = window.CountingSession.create(spec, MODE);
  var rotation = session.rotation;
  var voices = window.CountingVoices ? window.CountingVoices.create({
    soundOn: soundOn,
    chantToken: function () { return chantToken; },
    report: function (info) { window.CountingQuest.chantVoices = info; }
  }) : null;
  if (voices && voices.warm) voices.warm();
  var stats = { encounters: 0, firstTaps: 0 };
  var exercisesDone = 0;
  var patternState = PP.createState();
  PP.ensureProposal(patternState, Math.random);

  /* The chant's voices alternate per encounter, the word
   * chant's discipline: this encounter's whole number speaks
   * in voice A, its counted steps in voice B. */
  var encountersStarted = 0;
  function voiceA() { return encountersStarted % 2 === 0 ? 'boy' : 'girl'; }
  function voiceB() { return voiceA() === 'boy' ? 'girl' : 'boy'; }

  /* ---------- small seeded rng (arrangements are stable
   * per encounter, so a state the suites describe is the
   * state that renders) ---------- */
  function mulberry32(seed) {
    var state = seed >>> 0;
    return function () {
      state = (state + 0x6D2B79F5) >>> 0;
      var t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- cars ----------
   * One quantity of cars, built once for every surface that
   * shows one (the encoding given, decoding's three choices).
   * Hue is place value, the app's colour rule: tens gold,
   * ones blue (mermaids: tens pink, ones teal). Counting
   * order rides each car as data-count (its rank in the
   * counted sequence, 1..n): in counting order the cars stand
   * in tens rows; scattered, the same ranks are dealt across
   * the group by the encounter's seeded draw, so the counted
   * light-up still counts the cars in a true sequence. */
  function carSymbol(tens) {
    if (currentTheme() === 'mermaids') {
      return tens ? '#mermaid-pink' : '#mermaid-teal';
    }
    return tens ? '#car-gold' : '#car-blue';
  }
  function oneCar(tens, rank) {
    var wrap = el('span', 'cq-car');
    wrap.dataset.count = String(rank);
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'cq-car-svg');
    svg.setAttribute('aria-hidden', 'true');
    var use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', carSymbol(tens));
    svg.appendChild(use);
    wrap.appendChild(svg);
    return wrap;
  }
  function carGroup(value, arranged, mini, seedKey) {
    var host = el('div', 'cq-cars' + (mini ? ' cq-cars-mini' : ''));
    var tensCount = Math.floor(value / 10), onesCount = value % 10;
    /* ranks[k] = the counting rank of the k-th displayed car. */
    var ranks = [];
    var i;
    for (i = 1; i <= value; i++) ranks.push(i);
    if (!arranged && value > 1) {
      var rand = mulberry32((seedKey || value) * 31 + value);
      for (i = ranks.length - 1; i > 0; i--) {
        var j = Math.floor(rand() * (i + 1));
        var t = ranks[i]; ranks[i] = ranks[j]; ranks[j] = t;
      }
    }
    var display = [];
    for (i = 0; i < tensCount * 10; i++) display.push(true);
    for (i = 0; i < onesCount; i++) display.push(false);
    if (arranged) {
      var pos = 0;
      for (var g = 0; g < tensCount; g++) {
        var frame = el('div', 'cq-tenframe');
        for (var k = 0; k < 10; k++, pos++) {
          frame.appendChild(oneCar(true, ranks[pos]));
        }
        host.appendChild(frame);
      }
      if (onesCount) {
        var onesRow = el('div', 'cq-onesrow');
        for (var m = 0; m < onesCount; m++, pos++) {
          onesRow.appendChild(oneCar(false, ranks[pos]));
        }
        host.appendChild(onesRow);
      }
      if (!value) host.appendChild(el('span', 'cq-zero', '0'));
    } else {
      display.forEach(function (tens, idx) {
        host.appendChild(oneCar(tens, ranks[idx]));
      });
      if (!value) host.appendChild(el('span', 'cq-zero', '0'));
    }
    return host;
  }

  /* ---------- session state, as data (for the suites) ---------- */
  window.CountingQuest.chantText = function () { return lastChant; };
  window.CountingQuest.statText = function () {
    return 'Mode: ' + MODE +
      ' · Scenario: ' + spec.scenario +
      ' · Encounters completed: ' + stats.encounters +
      ' · First-tap completions: ' + stats.firstTaps +
      ' · Exercises done: ' + exercisesDone;
  };
  window.CountingQuest.rotationText = function () {
    var lines = rotation.active.map(function (w) {
      return w.id + ' · stage ' + w.stage + ' · streak ' + w.streak +
        ' · encounters ' + w.encounters + ' · first-taps ' + w.firstTaps +
        ' · counter ' + rotation.counters[w.id];
    });
    lines.push('retired: ' + (rotation.retired.join(', ') || '—'));
    lines.push('parked: ' + (rotation.parked.join(', ') || '—'));
    lines.push('last played: ' + (rotation.lastPlayed || '—'));
    return lines.join('\n');
  };
  window.CountingQuest.patternText = function () {
    var a = PP.analyze(patternState);
    return 'icons: ' + (a.icons.join(', ') || '—') +
      ' · proposal: ' + (a.proposal ? a.proposal.core.join(', ') : '—') +
      ' · stash: ' + (a.stash || '—') +
      ' · cycles: ' + a.completedCycles;
  };

  /* ---------- views ---------- */
  function show(section) {
    ['pattern-step', 'encounter'].forEach(function (id) {
      $(id).hidden = id !== section;
    });
    $('chant-replay').hidden = !(section === 'encounter' &&
      MODE === 'encoding' && !!cur);
  }

  /* ---------- the pattern step ----------
   * Before every exercise: the strip (what she has placed,
   * the proposal ghosted ahead, the stash dashed at the end
   * while its exercise runs) and the palette to pick from.
   * One pick per step; Undo and Redo edit the pattern only,
   * never the counter — the model's own rule. */
  var pendingPick = null;
  var visitSeq = 0;

  function iconUse(icon) {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'cq-pattern-svg');
    svg.setAttribute('aria-hidden', 'true');
    var use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#lt-' + icon.replace('/', '-'));
    svg.appendChild(use);
    return svg;
  }

  function renderPattern() {
    var a = PP.analyze(patternState);
    var strip = $('pattern-strip');
    strip.textContent = '';
    a.icons.forEach(function (icon) {
      var s = el('span', 'cq-pattern-icon');
      s.appendChild(iconUse(icon));
      strip.appendChild(s);
    });
    if (a.proposal) {
      var ghosts = [];
      if (!a.icons.length) {
        ghosts = a.proposal.core.concat(a.proposal.core);
      } else {
        var run = a.runLength % a.proposal.core.length;
        for (var i = 0; i < a.proposal.core.length; i++) {
          ghosts.push(a.proposal.core[(run + i) % a.proposal.core.length]);
        }
      }
      ghosts.forEach(function (icon) {
        var s = el('span', 'cq-pattern-icon cq-pattern-ghost');
        s.appendChild(iconUse(icon));
        strip.appendChild(s);
      });
    }
    if (a.stash) {
      var st = el('span', 'cq-pattern-icon cq-pattern-stash');
      st.appendChild(iconUse(a.stash));
      strip.appendChild(st);
    }
    var palette = $('pattern-palette');
    palette.textContent = '';
    PP.PALETTE.forEach(function (icon) {
      var b = el('button', 'cq-pattern-pick');
      b.type = 'button';
      b.dataset.icon = icon;
      b.setAttribute('aria-label', 'Pattern: ' +
        (PP.PALETTE_LABELS[icon] || icon));
      b.appendChild(iconUse(icon));
      b.addEventListener('click', function () { onPatternPick(icon); });
      palette.appendChild(b);
    });
    $('pattern-undo').disabled = !(a.stash || a.icons.length || a.stashHeld);
    $('pattern-redo').disabled = !(a.stashHeld || a.redoIcon);
  }

  function showPatternStep() {
    show('pattern-step');
    hideCelebration();
    renderPattern();
  }

  function onPatternPick(icon) {
    if (!pendingPick) return;
    if (!PP.stashPick(patternState, icon, 'cq-visit-' + visitSeq)) return;
    var pick = pendingPick;
    pendingPick = null;
    startEncounter(pick.id);
    party.playOpening('cq-' + (++encountersStarted) + '-' + pick.id);
  }

  $('pattern-undo').addEventListener('click', function () {
    if (patternState.stash) PP.stashUndo(patternState);
    else if (patternState.icons.length) PP.undo(patternState);
    renderPattern();
  });
  $('pattern-redo').addEventListener('click', function () {
    if (patternState.stashHeld) PP.stashRedo(patternState);
    else if (patternState.redoIcon) PP.redo(patternState);
    renderPattern();
  });

  /* ---------- encounter state ---------- */
  var cur = null;

  /* The chant dispatch: the voices module's clip chant —
   * canonical recordings, or the paced visual count when the
   * sprites are not in hand. No audio capability at all
   * settles at once, the word page's module-absent path. */
  function chantWith(token, value, done, begin) {
    if (voices && voices.capable && voices.capable()) {
      voices.speakChantFor(token, value, voiceA(), voiceB(), {
        begin: begin, done: done,
        onStep: function (v) { lightCars(v); }
      });
    } else { begin(); done(); }
  }
  function correctWith(token, value, done, begin) {
    if (voices && voices.capable && voices.capable()) {
      voices.speakCorrectResponse(token, value, voiceA(), voiceB(), {
        begin: begin, done: done,
        onStep: function (v) { lightCars(v); }
      });
    } else { begin(); done(); }
  }
  function playRivalResponse(rivalValue) {
    if (voices && voices.speakRivalResponse) {
      voices.speakRivalResponse(chantToken, rivalValue, voiceA(), voiceB(), {});
    }
  }
  function speakDigitName(d) {
    if (voices && voices.speakName) {
      voices.speakName(chantToken, d, voiceA(), null);
    }
  }

  function lightCars(upto) {
    if (!cur || !cur.carEls) return;
    cur.carEls.forEach(function (carEl) {
      if (Number(carEl.dataset.count) <= upto) {
        carEl.classList.add('cq-car-lit');
      }
    });
  }
  function unlightCars() {
    if (!cur || !cur.carEls) return;
    cur.carEls.forEach(function (carEl) {
      carEl.classList.remove('cq-car-lit');
    });
  }

  /* ---------- encoding encounter ---------- */
  function startEncounter(id) {
    var entry = rotation.entry(id);
    if (!entry) { beginTurn(); return; }
    if (MODE === 'decoding') {
      window.CountingDecode.start(decodeShared(), entry);
      return;
    }
    var value = Number(id);
    cur = { id: id, value: value, stage: entry.stage,
      digits: Bank.digitsOf(value), pos: 0, filled: '',
      clean: true, locked: {}, complete: false,
      rival: Bank.rivalFor(value, session.span, Math.random),
      carEls: [] };
    show('encounter');
    hideCelebration();
    $('decode-zone').hidden = true;
    $('digit-zone').hidden = false;
    $('quantity-zone').hidden = false;
    var qz = $('quantity-zone');
    qz.textContent = '';
    var group = carGroup(value, entry.stage <= 2, false,
      value * 8 + entry.stage);
    qz.appendChild(group);
    cur.carEls = Array.prototype.slice.call(
      group.querySelectorAll('.cq-car'));
    renderEquation(false);
    buildPad();
    $('captions').textContent = '';
    if (entry.stage <= 3) playChant();
    else lastChant = '';
  }

  function playChant() {
    lastChant = Bank.chantText(cur.value);
    unlightCars();
    runChant(++chantToken);
  }
  function runChant(token) {
    chantWith(token, cur.value, function () {}, function () {
      party.fadeOpening();
    });
  }

  /* Hear again is AUDIO ONLY (the word page's rule): it
   * replays the chant and touches nothing else. */
  $('chant-replay').addEventListener('click', function () {
    if (!cur || MODE !== 'encoding') return;
    lastChant = Bank.chantText(cur.value);
    unlightCars();
    runChant(++chantToken);
  });

  function renderEquation(revealed) {
    var host = $('count-equation');
    host.classList.remove('cq-eq-centred');
    host.textContent = '';
    if (!cur) return;
    if (revealed) {
      host.appendChild(el('span', 'q revealed', String(cur.value)));
    } else {
      cur.digits.forEach(function (d, i) {
        if (i < cur.pos) host.appendChild(el('span', null, d));
        else host.appendChild(el('span', 'q', '?'));
      });
    }
    host.setAttribute('aria-label', 'Number: ' + cur.value +
      (revealed ? '' : ' — find the missing digit'));
  }

  /* The digit pad: two true rows, 1–5 over 6–0. The live
   * choices blow up in place — the target digit at this
   * position, the rival's digit there when the rival path is
   * still open, and one near digit — and every other digit
   * stays small and tappable for exploration, the keyboard's
   * own grammar carried to digits. */
  function liveSet() {
    if (cur.complete || cur.pos >= cur.digits.length) return {};
    var target = cur.digits[cur.pos];
    var set = {};
    set[target] = true;
    if (rivalDigit() != null) set[rivalDigit()] = true;
    var td = Number(target);
    var others = [(td + 2) % 10, (td + 8) % 10, (td + 1) % 10, (td + 9) % 10];
    for (var i = 0; i < others.length; i++) {
      if (!set[String(others[i])]) { set[String(others[i])] = true; break; }
    }
    return set;
  }
  /* The rival's digit at this position, when the entered
   * prefix still matches the rival's own: the rival path is
   * open only while both numbers share the digits so far. */
  function rivalDigit() {
    if (cur.rival == null) return null;
    var rd = Bank.digitsOf(cur.rival);
    if (rd.length !== cur.digits.length) return null;
    if (rd.slice(0, cur.pos).join('') !== cur.filled) return null;
    if (rd[cur.pos] === cur.digits[cur.pos]) return null;
    return rd[cur.pos];
  }

  function buildPad() {
    var pad = $('digit-pad');
    pad.textContent = '';
    pad.classList.toggle('cq-board-done', !!cur.complete);
    var live = liveSet();
    ['12345', '67890'].forEach(function (rowStr) {
      var rowEl = el('div', 'cq-drow');
      rowStr.split('').forEach(function (d) {
        var isLive = !!live[d];
        var b = el('button', isLive ? 'cq-key-live' : 'cq-key-small');
        b.type = 'button';
        b.dataset.digit = d;
        b.textContent = d;
        if (cur.locked[d] || cur.complete) {
          b.disabled = true;
          if (cur.locked[d]) b.classList.add('locked');
        }
        b.addEventListener('click', function () { onDigit(b, d); });
        rowEl.appendChild(b);
      });
      pad.appendChild(rowEl);
    });
  }

  function onDigit(btn, d) {
    if (btn.disabled || cur.complete) return;
    if (d === cur.digits[cur.pos]) {
      cur.filled += d;
      cur.pos++;
      if (cur.pos >= cur.digits.length) {
        renderEquation(true);
        completeEncounter();
      } else {
        renderEquation(false);
        buildPad();
      }
    } else if (rivalDigit() === d) {
      /* A wrong pick that still teaches a true fact: the
       * rival's moment is this tap (praise + its own chant). */
      cur.clean = false;
      cur.locked[d] = true;
      playRivalResponse(cur.rival);
      buildPad();
    } else {
      cur.clean = false;
      cur.locked[d] = true;
      speakDigitName(Number(d)); // the digit's name, softly
      buildPad();
    }
  }

  function completeEncounter() {
    if (cur.complete) return;
    cur.complete = true;
    buildPad(); // the finished board goes inert under its party
    var firstTap = cur.clean;
    var events = rotation.record(cur.id, { firstTap: firstTap, naked: false });
    stats.encounters++;
    if (firstTap) stats.firstTaps++;
    correctWith(++chantToken, cur.value, function () {
      showParty(firstTap, events);
    }, function () { party.fadeOpening(); });
  }

  /* ---------- the decoding module's window into this
   * controller: the shared machinery both operations run
   * on, handed over at the start of every decode encounter. */
  function decodeShared() {
    return { Bank: Bank, $: $, el: el, mode: MODE,
      span: function () { return session.span; },
      carGroup: function (value, arranged, mini) {
        return carGroup(value, arranged, mini === 'mini',
          value * 8 + (cur ? cur.stage : 1));
      },
      show: show, hideCelebration: hideCelebration,
      noteChant: function (text) { lastChant = text; },
      speakPromptName: function (value) {
        if (voices && voices.speakName) {
          voices.speakName(chantToken, value, voiceA(), null);
        }
      },
      playRivalResponse: playRivalResponse,
      playCorrectFor: function (value, done) {
        correctWith(++chantToken, value, done,
          function () { party.fadeOpening(); });
      },
      showParty: showParty,
      rotation: rotation, stats: stats,
      cur: function () { return cur; },
      setCur: function (v) { cur = v; } };
  }

  /* ---------- the party (full, every time, IN CONTEXT) ----------
   * The win lands its pattern pick and counts its exercise
   * first — the pick was stashed before the exercise, and a
   * completed exercise is what a pick counts toward — then
   * the shared party presents on this same screen. No visible
   * celebratory words: the cheer stays empty and hidden, as
   * on every Solve page. */
  function showParty(firstTap, events) {
    $('cheer').textContent = '';
    $('cheer').hidden = true;
    if (cur) cur.complete = true;
    if (MODE === 'encoding') buildPad();
    var landed = PP.landStash(patternState, Math.random);
    exercisesDone++;
    $('exercise-count').textContent = String(exercisesDone);
    renderPattern();
    if (landed && landed.completion) {
      /* A completed pattern collects and a fresh proposal is
       * already dealt by the model; the strip the party
       * presents over is the new cycle's. */
      renderPattern();
    }
    party.fadeOpening();
    party.present();
  }

  $('new-mystery').addEventListener('click', function () {
    hideCelebration();
    beginTurn();
  });

  /* ---------- turns ----------
   * Every turn opens at the pattern step; the exercise it
   * belongs to is already drawn (the scheduler serves it
   * independently — the symbol never chooses it). */
  function beginTurn() {
    var pick = session.firstPick || rotation.next();
    session.firstPick = null;
    if (!pick) return;
    if (pick.via === 'forced') rotation.forcePlay(pick.id);
    pendingPick = pick;
    visitSeq++;
    showPatternStep();
  }

  function releaseGate() {
    document.body.classList.remove('quest-initializing');
    var page = document.querySelector('.page');
    if (page) page.removeAttribute('inert');
    if (window.__mathachooStartup) window.__mathachooStartup.ready();
  }

  /* ---------- boot: straight into the pattern step ---------- */
  soundToggle.update();
  party.warmJingles();
  beginTurn();
  releaseGate();
})();
