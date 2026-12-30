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
 * The session's shape is Solve's own: the exercise, then —
 * after every counted win — the shared session's pattern
 * step, hosted exactly as Word Solve hosts it
 * (count-quest-pattern.js over solve-pattern-host.js: the
 * same PowerTen instance over the same shared session, the
 * same pattern entry, the same victory ledger and counter).
 * This page carries no pattern presentation of its own: its
 * former forked strip/palette/Undo-Redo over the pure model
 * was removed on Matt's 2026-12-29 device verdict (not
 * unified enough — undo in the wrong place, a different
 * forward button, no undo-back in the build, pattern elements
 * mid-page and leaking over other states).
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
    endResult(); // a stop ends any tap result: its lock goes with it
    if (voices && voices.stop) voices.stop();
  }

  /* ---------- the tap-result lock ----------
   * The lock holds for ONE result only: the correct
   * answer's sequence ("Good job! You're right." + the
   * number's chant). While it plays, the inputs are
   * disabled and the tapped key or chip wears the result
   * emphasis, so the celebration is heard whole; the
   * lock is the sequence's own lifetime, never a fixed
   * delay — it releases from the speech door's done.
   * The pad derives disabled state and emphasis from
   * this one state on every render (the board-done
   * pattern); the decoding chips are synced in place.
   * A WRONG pick never takes it (Matt's near-miss
   * correction, 2026-12-29): its whole feedback is the
   * picked number's name, spoken unlocked through
   * speakWrongName below — every input stays live, and
   * the next tap cuts it at the door and lands. (Round
   * one held the pad for wrong results too, the pile-up
   * fix; that protection is the correct sequence's
   * alone now — a wrong name is feedback, not a result
   * to sit through.) */
  var resultLock = null; // { digit } on the pad, { chipEl } in decoding
  function beginResult(mark) {
    resultLock = mark;
    syncResultLock();
  }
  function endResult() {
    if (!resultLock) return;
    resultLock = null;
    syncResultLock();
  }
  function syncResultLock() {
    if (cur && cur.decoding) {
      var chips = document.querySelectorAll('.cq-chip');
      Array.prototype.forEach.call(chips, function (chip) {
        chip.disabled = !!resultLock;
        chip.classList.toggle('cq-result',
          !!(resultLock && resultLock.chipEl === chip));
      });
    } else if (cur) {
      buildPad();
    }
    var replay = $('chant-replay');
    if (replay) replay.disabled = !!resultLock;
  }

  /* ---------- wrong-pick feedback ----------
   * A wrong pick's name, tracked only so a later tap
   * that starts no utterance of its own (an intermediate
   * correct digit) can still cut it at the door: every
   * speaking tap supersedes it there by construction,
   * so this flag is the silent tap's cut, nothing more.
   * The generation guards the race where a superseded
   * name's done lands after its replacement started.
   * No input is ever disabled by this. */
  var feedbackGen = 0;
  var feedbackSounding = false;
  function speakWrongName(value) {
    var gen = ++feedbackGen;
    feedbackSounding = true;
    speakDigitName(value, function () {
      if (gen === feedbackGen) feedbackSounding = false;
    });
  }
  function cutFeedback() {
    if (!feedbackSounding) return;
    feedbackGen++;
    feedbackSounding = false;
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

  /* ---------- the shared Solve session: Pattern in the mix ----------
   * The page's binding to the shared session's Pattern
   * strand lives in count-quest-pattern.js (the host over
   * the shared session, the win settlement, the pattern
   * entry): counting completions settle there at the party,
   * and the pattern step that follows a counted win is
   * presented and left through it from the Next handler
   * below. Absent the binding, the page plays as before. */
  var patternHost = window.CountQuestPattern ? window.CountQuestPattern.create({
    eqbar: document.querySelector('.eqbar'), $: $, doc: document,
    soundOn: function () { return soundOn; },
    reducedMotion: solveParty.reducedMotion,
    /* The strip Undo's return visit: available while one of
     * this page's own exercises is in progress, and the
     * encounter steps aside for it exactly as it does for a
     * post-win visit. Leaving it resumes this exercise. */
    returnAvailable: function () {
      return !!cur && !cur.complete;
    },
    onReturnVisit: function () {
      $('encounter').hidden = true;
      $('chant-replay').hidden = true;
    }
  }) : null;

  /* The chant's voices alternate per encounter, the word
   * chant's discipline: this encounter's whole number speaks
   * in voice A, its counted steps in voice B. */
  var encountersStarted = 0;
  function voiceA() { return encountersStarted % 2 === 0 ? 'boy' : 'girl'; }
  function voiceB() { return voiceA() === 'boy' ? 'girl' : 'boy'; }

  var carGroup = window.CountingCars.create({
    el: el, theme: currentTheme }).carGroup;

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
    lines.push('resting: ' + (rotation.resting.map(function (w) {
      return w.id; }).join(', ') || '—'));
    lines.push('parked: ' + (rotation.parked.join(', ') || '—'));
    lines.push('last played: ' + (rotation.lastPlayed || '—'));
    return lines.join('\n');
  };
  window.CountingQuest.patternText = function () {
    var state = patternHost ? patternHost.sessionState() : null;
    var a = PP.analyze(state && state.patternPlay
      ? state.patternPlay : PP.createState());
    return 'icons: ' + (a.icons.join(', ') || '—') +
      ' · proposal: ' + (a.proposal ? a.proposal.core.join(', ') : '—') +
      ' · stash: ' + (a.stash || '—') +
      ' · cycles: ' + a.completedCycles;
  };

  /* ---------- views ---------- */
  function show(section) {
    $('encounter').hidden = section !== 'encounter';
    $('chant-replay').hidden = !(section === 'encounter' &&
      MODE === 'encoding' && !!cur);
  }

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
  function speakDigitName(d, done) {
    if (voices && voices.speakName) {
      voices.speakName(chantToken, d, voiceA(), done);
    } else if (done) done();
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
      /* The pattern being built rides this exercise at the
       * top, as it does a Solve exercise. */
      if (patternHost) patternHost.presentExercise();
      return;
    }
    var value = Number(id);
    cur = { id: id, value: value, stage: entry.stage,
      digits: Bank.digitsOf(value), pos: 0, filled: '',
      /* The entry mode is the answer's own shape (Matt,
       * 2026-12-29): a one-digit answer takes direct
       * tap-commit, exactly as it always has; a multi-digit
       * answer takes STAGED entry — the digits compose in
       * the equation, a backspace edits, a check submits —
       * because per-digit commit judges each digit the
       * moment it lands and retires a "wrong" digit for the
       * whole exercise, so a digit the answer still needs
       * at a later position (the 0 of 60, after any earlier
       * tap on 0) was permanently refused and the exercise
       * could not be completed at all. The mode is declared
       * by the answer's digit count — never a toggle, never
       * a setting. */
      staged: Bank.digitsOf(value).length > 1, entry: '',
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
    /* The pattern being built rides this exercise at the
     * top, as it does a Solve exercise. */
    if (patternHost) patternHost.presentExercise();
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
      party.fadeMusic();
    });
  }

  /* Hear again is AUDIO ONLY (the word page's rule): it
   * replays the chant and touches nothing else. */
  $('chant-replay').addEventListener('click', function () {
    if (!cur || MODE !== 'encoding' || resultLock) return;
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
    } else if (cur.staged) {
      /* Staged entry's display: the composed digits stand
       * where they were typed, the places still to come
       * stay question marks — the same spans the per-digit
       * board showed, filled by composition instead. */
      cur.digits.forEach(function (d, i) {
        if (i < cur.entry.length) {
          host.appendChild(el('span', null, cur.entry.charAt(i)));
        } else host.appendChild(el('span', 'q', '?'));
      });
    } else {
      cur.digits.forEach(function (d, i) {
        if (i < cur.pos) host.appendChild(el('span', null, d));
        else host.appendChild(el('span', 'q', '?'));
      });
    }
    host.setAttribute('aria-label', 'Number: ' + cur.value +
      (revealed ? '' : ' — find the missing digit'));
  }

  /* The digit pad: the numpad grid built by buildPad below.
   * The live choices blow up in place — the target digit at
   * this position, the rival's digit there when the rival
   * path is still open, and one near digit — and every other
   * digit stays small and tappable for exploration, the
   * keyboard's own grammar carried to digits. */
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

  function digitKey(d, isLive) {
    var b = el('button', isLive ? 'cq-key-live' : 'cq-key-small');
    if (d === '0') b.classList.add('cq-key-wide');
    b.type = 'button';
    b.dataset.digit = d;
    b.textContent = d;
    return b;
  }

  function buildPad() {
    var pad = $('digit-pad');
    pad.textContent = '';
    pad.classList.toggle('cq-board-done', !!cur.complete);
    /* One number-entry layout everywhere (Matt, 2026-12-29):
     * standalone digits — no letters beside them — use the
     * numpad grid in calculator order (7-8-9 on top), wide
     * zero at the bottom-left, the app's ONE keypad language
     * (its geometry is single-source in number-pad.css,
     * shared with the arithmetic answer keypad). No format
     * toggle exists, on the page or in settings. What the
     * answer's shape changes is only the entry MODE: one
     * digit commits per tap (below); more digits stage
     * (buildStagedPad). The pad's layout never changes. */
    if (cur.staged) { buildStagedPad(pad); return; }
    var live = liveSet();
    ['789', '456', '123'].forEach(function (rowStr) {
      var rowEl = el('div', 'cq-drow');
      rowStr.split('').forEach(function (d) {
        var b = digitKey(d, !!live[d]);
        if (resultLock && resultLock.digit === d) {
          b.classList.add('cq-result');
        }
        if (cur.locked[d] || cur.complete || resultLock) {
          b.disabled = true;
          if (cur.locked[d]) b.classList.add('locked');
        }
        b.addEventListener('click', function () { onDigit(b, d); });
        rowEl.appendChild(b);
      });
      pad.appendChild(rowEl);
    });
    var bottom = el('div', 'cq-drow cq-drow-bottom');
    var zero = digitKey('0', !!live['0']);
    if (resultLock && resultLock.digit === '0') {
      zero.classList.add('cq-result');
    }
    if (cur.locked['0'] || cur.complete || resultLock) {
      zero.disabled = true;
      if (cur.locked['0']) zero.classList.add('locked');
    }
    zero.addEventListener('click', function () { onDigit(zero, '0'); });
    bottom.appendChild(zero);
    pad.appendChild(bottom);
  }

  /* Staged entry's pad: the same grid, the same zero in
   * the same corner — every digit a compose key at full
   * size (any digit may be composed, so the live/small
   * positional grammar does not apply), and the bottom
   * row completed by the two action keys in the keypad
   * language's seats: backspace, then the check. In
   * direct mode those keys are not rendered at all —
   * hidden, never disabled (the app's rule for a control
   * that cannot apply). */
  function buildStagedPad(pad) {
    ['789', '456', '123'].forEach(function (rowStr) {
      var rowEl = el('div', 'cq-drow');
      rowStr.split('').forEach(function (d) {
        var b = digitKey(d, true);
        wireStagedDigit(b, d);
        rowEl.appendChild(b);
      });
      pad.appendChild(rowEl);
    });
    var bottom = el('div', 'cq-drow cq-drow-bottom');
    var zero = digitKey('0', true);
    wireStagedDigit(zero, '0');
    bottom.appendChild(zero);
    bottom.appendChild(actionKey('back', '#lt-controls-delete',
      'Delete last digit', onStagedBack));
    bottom.appendChild(actionKey('ok', '#lt-controls-check',
      'Guess this answer', onStagedOk));
    pad.appendChild(bottom);
  }
  function wireStagedDigit(b, d) {
    if (cur.complete || resultLock) b.disabled = true;
    b.addEventListener('click', function () { onStagedDigit(d); });
  }
  function actionKey(action, icon, label, handler) {
    var b = el('button', 'cq-key-live cq-key-act');
    b.type = 'button';
    b.dataset.action = action;
    b.setAttribute('aria-label', label);
    b.innerHTML = '<svg class="lt-icon" aria-hidden="true" ' +
      'focusable="false"><use href="' + icon + '"></use></svg>';
    if (cur.complete || resultLock) b.disabled = true;
    if (action === 'ok') {
      /* The check lights only once there is a number to
       * check — the answer keypad's own rule (its check is
       * disabled while its entry is empty). */
      if (!cur.entry) b.disabled = true;
      if (resultLock && resultLock.ok) b.classList.add('cq-result');
    }
    b.addEventListener('click', handler);
    return b;
  }

  function onStagedDigit(d) {
    if (cur.complete || resultLock) return;
    cutFeedback();
    /* A full composition ignores further digits, as a
     * calculator's display does — nothing is judged yet. */
    if (cur.entry.length >= cur.digits.length) return;
    /* A leading zero is replaced, not kept — the answer
     * keypad's rule ("0" then "5" is 5). */
    cur.entry = cur.entry === '0' ? d : cur.entry + d;
    renderEquation(false);
    buildPad();
  }
  function onStagedBack() {
    if (cur.complete || resultLock || !cur.entry) return;
    cur.entry = cur.entry.slice(0, -1);
    renderEquation(false);
    buildPad();
  }
  function onStagedOk() {
    if (cur.complete || resultLock || !cur.entry) return;
    cutFeedback();
    if (Number(cur.entry) === cur.value) {
      renderEquation(true);
      completeEncounter();
      return;
    }
    /* A wrong staged submission earns exactly what a
     * wrong tap earns (Matt's near-miss correction,
     * 2026-12-29): the composed number speaks its own name
     * once, nothing locks, and the composition STANDS —
     * the child backspaces, edits or clears and tries
     * again. Only the first-try credit is spent. */
    cur.clean = false;
    speakWrongName(Number(cur.entry));
    buildPad();
  }

  function onDigit(btn, d) {
    if (btn.disabled || cur.complete || resultLock) return;
    /* A tap that starts no utterance of its own still
     * cuts a wrong pick's sounding name at the door;
     * speaking taps supersede it there by construction. */
    cutFeedback();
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
    } else {
      /* A wrong pick — the rival's digit included — earns
       * NO ceremony (Matt's near-miss correction,
       * 2026-12-29): no "Almost!", no fact, no chant of
       * its own, and no lock. The picked digit speaks its
       * own name once, unlocked, and the key alone retires
       * (the ordinary wrong-tap rule). Word Solve's rival
       * letter really makes its sound — true partial
       * knowledge; a digit either is the count or isn't. */
      cur.clean = false;
      cur.locked[d] = true;
      buildPad();
      speakWrongName(Number(d));
    }
  }

  function completeEncounter() {
    if (cur.complete) return;
    cur.complete = true;
    /* The one result the tap-result lock holds for: the
     * correct answer's sequence — the final digit wears
     * the emphasis in direct mode, the check key in staged
     * mode, releasing at the sequence's done. */
    beginResult(cur.staged ? { ok: true }
      : { digit: cur.digits[cur.digits.length - 1] });
    buildPad(); // the finished board goes inert under its party
    var firstTap = cur.clean;
    var events = rotation.record(cur.id, { firstTap: firstTap, naked: false });
    stats.encounters++;
    if (firstTap) stats.firstTaps++;
    correctWith(++chantToken, cur.value, function () {
      endResult();
      showParty(firstTap, events);
    }, function () { party.fadeMusic(); });
  }

  /* ---------- the decoding module's window into this
   * controller: the shared machinery both operations run
   * on, handed over at the start of every decode encounter. */
  function decodeShared() {
    return { Bank: Bank, $: $, el: el, mode: MODE, theme: currentTheme,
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
      speakWrongName: speakWrongName,
      beginResult: beginResult,
      endResult: endResult,
      resultLocked: function () { return !!resultLock; },
      playCorrectFor: function (value, done) {
        correctWith(++chantToken, value, done,
          function () { party.fadeMusic(); });
      },
      showParty: showParty,
      rotation: rotation, stats: stats,
      cur: function () { return cur; },
      setCur: function (v) { cur = v; } };
  }

  /* ---------- the party (full, every time, IN CONTEXT) ----------
   * The win settles into the shared Solve session first —
   * the shared ledger counts it, the standing pattern stash
   * lands on it, a completing landing makes this party the
   * pattern celebration (the binding in
   * count-quest-pattern.js does the settling) — then the
   * shared party presents on this same screen. No visible
   * celebratory words: the cheer stays empty and hidden, as
   * on every Solve page. The pattern step that follows the
   * win is owed to the Next handler. */
  function showParty(firstTap, events) {
    $('cheer').textContent = '';
    $('cheer').hidden = true;
    if (cur) cur.complete = true;
    if (MODE === 'encoding') buildPad();
    var patternCompletion = patternHost ? patternHost.settle() : null;
    exercisesDone++;
    party.fadeMusic();
    party.present(patternCompletion);
  }

  $('new-mystery').addEventListener('click', function () {
    if (patternHost && patternHost.inVisit()) {
      /* Leaving the pattern screen settles the visit through
       * the shared door the Solve pages leave it by; the
       * counting rotation then resumes exactly where it
       * left off — the interlude never touches it. A return
       * visit (from the strip Undo) resumes the exercise it
       * came from instead of dealing the next one. */
      var wasReturn = patternHost.leaveVisit() === 'return';
      hideCelebration();
      if (wasReturn) { show('encounter'); return; }
      beginTurn();
      return;
    }
    hideCelebration();
    /* The pattern step follows every counted win — its
     * cadence in Solve, unchanged: when the last completion
     * planned a visit, Next presents it (the shared pattern
     * entry over the same shared session) instead of the
     * next exercise, and the encounter steps aside. */
    if (patternHost && patternHost.presentVisit()) {
      $('encounter').hidden = true;
      $('chant-replay').hidden = true;
      return;
    }
    if (patternHost) patternHost.clearDue();
    beginTurn();
  });

  /* ---------- turns ----------
   * Every turn opens directly on its exercise; the pattern
   * step belongs to the win before it, never to the turn. */
  function beginTurn() {
    /* The transition stop: every exercise change funnels
     * through here, and whatever the outgoing exercise was
     * still saying ends before the next one is dealt — no
     * sound crosses the transition (the shared exit duties
     * in solve-party.js do the same at the page boundary,
     * and the speech door's supersede covers an incoming
     * exercise whose first sound would otherwise have had
     * to wait for the old one to finish). */
    stopSpeech();
    var pick = session.firstPick || rotation.next();
    session.firstPick = null;
    if (!pick) return;
    if (pick.via === 'forced') rotation.forcePlay(pick.id);
    startEncounter(pick.id);
    party.playOpening('cq-' + (++encountersStarted) + '-' + pick.id);
  }

  function releaseGate() {
    document.body.classList.remove('quest-initializing');
    var page = document.querySelector('.page');
    if (page) page.removeAttribute('inert');
    if (window.__mathachooStartup) window.__mathachooStartup.ready();
  }

  /* ---------- boot: straight into the first exercise ---------- */
  soundToggle.update();
  party.warmJingles();
  beginTurn();
  releaseGate();
})();
