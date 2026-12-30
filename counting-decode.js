/* Count Solve — DECODING encounters (Number → the world's
 * objects), the exact inverse of the encoding encounter in
 * count-quest.js.
 * The two operations share one page, one rotation and one
 * streak engine: the controller (count-quest.js) owns the
 * shared machinery and hands this module a context object (S)
 * at the start of every decode encounter; everything that is
 * decoding's own lives here. Loaded before the controller.
 *
 * - The numeral is GIVEN, standing alone in the equation bar
 *   — no quantity and no counted chant before the answer;
 *   both arrive only as the reward. At stages 1–2 the
 *   numeral's NAME is spoken once (she may not read digits
 *   yet, and the name is the question, not the answer); from
 *   stage 3 she reads the numeral herself.
 * - The ANSWER is a quantity, carried by a group of the
 *   world's objects (cars, or mermaids under that theme):
 *   three groups — the target, its true rival (a real number
 *   she plausibly means: off by one, a digit swap, off by a
 *   ten), and one other. The groups sit in counting order at
 *   stages 1–2 and scattered from stage 3, the same stage
 *   ladder encoding climbs.
 * - A wrong tap — the rival included — is answered at the
 *   tap with the picked quantity's own number name, once,
 *   and nothing else: no "Almost!", no fact, no chant of
 *   its own, no lock, and the choice stays live (Matt's
 *   near-miss correction, 2026-12-29 — a quantity either
 *   is the count or it isn't; there is no partial
 *   knowledge to honour the way a rival letter's sound is
 *   honoured in Word Solve decoding).
 */
(function () {
  'use strict';
  var S = null; // the controller's shared context, set by start()

  function start(shared, entry) {
    S = shared;
    startDecodeEncounter(entry);
  }

  function startDecodeEncounter(entry) {
    var value = Number(entry.id);
    S.setCur({ id: entry.id, value: value, stage: entry.stage,
      clean: true, decoding: true, complete: false, done: false });
    S.show('encounter');
    S.hideCelebration();
    S.$('chant-replay').hidden = true; // no chant exists to replay yet
    S.$('digit-zone').hidden = true;
    S.$('quantity-zone').hidden = true;
    S.$('question-box').hidden = true; // encoding's box; decoding's question is the numeral
    S.noteChant(''); // no chant exists before the answer
    /* The numeral is one group, not a left-reading problem:
     * it sits centred in the bar, asking and answered alike.
     * Its question line stands directly over it in the bar —
     * "Find this many:" — the parallel of encoding's boxed
     * "How many?": prompt line and question content in one
     * visual region, the content where this operation keeps
     * it. */
    S.$('eq-prompt').hidden = false;
    var host = S.$('count-equation');
    host.classList.add('cq-eq-centred');
    host.textContent = '';
    host.appendChild(S.el('span', null, String(value)));
    host.setAttribute('aria-label', 'Number: ' + value + ' — find this many');
    buildDecodeChoices();
    /* The spoken name, at the scaffolded stages only: the
     * question said aloud, never counted out. On the arrival
     * turn it is deferred: the arrival module runs it behind
     * the opening song, through the shared framing gate. A
     * completion-seeded arrival (the ribbon link) skips it:
     * the exercise completes at boot, and a question spoken
     * over a finished exercise would be noise. */
    if (entry.stage <= 2 && !S.questionDeferred() &&
        !(S.skipPrompt && S.skipPrompt())) S.speakPromptName(value);
  }

  function buildDecodeChoices() {
    var cur = S.cur();
    var trio = S.Bank.trioFor(cur.value, S.span(), Math.random);
    cur.trio = trio;
    /* Presentation order is a draw, never the build order. */
    var items = trio.slice();
    for (var i = items.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = items[i]; items[i] = items[j]; items[j] = t;
    }
    var host = S.$('decode-choices');
    host.textContent = '';
    items.forEach(function (item) {
      var b = S.el('button', 'cq-chip');
      b.type = 'button';
      b.dataset.value = String(item.value);
      b.dataset.role = item.role;
      b.setAttribute('aria-label', item.value + ' ' +
        (S.theme && S.theme() === 'mermaids' ? 'mermaids' : 'cars'));
      b.appendChild(S.carGroup(item.value, cur.stage <= 2, 'mini'));
      b.addEventListener('click', function () { onDecodePick(b, item); });
      host.appendChild(b);
    });
    S.$('decode-zone').hidden = false;
  }

  function onDecodePick(btn, item) {
    if (btn.disabled || S.cur().done || S.resultLocked()) return;
    if (item.role === 'target') { finishDecode(btn); return; }
    /* A wrong quantity — the rival included — earns NO
     * ceremony (Matt's near-miss correction, 2026-12-29):
     * no "Almost!", no fact, no chant of its own, and no
     * lock. The picked quantity speaks its own number
     * name once, unlocked: every choice stays live while
     * it sounds, and the next tap — above all the
     * target — cuts it at the speech door and lands. No
     * state changes beyond the streak's cleanliness. */
    S.cur().clean = false;
    S.speakWrongName(item.value);
  }

  /* The reward, in place: the correct answer's response
   * arrives — "Good job! You're right.", then the number's
   * own counted sequence — and only when it ends does the
   * shared party present, so the celebration song follows
   * the sequence, never under it (the praise ladder, both
   * operations, one shape). The tap-result lock holds for
   * this sequence alone: the choices disable and the
   * target chip wears the emphasis until the sequence's
   * own done releases it, ahead of the party. */
  function finishDecode(btn) {
    if (S.cur().done) return;
    S.cur().done = true;
    S.beginResult({ chipEl: btn });
    S.noteChant(S.Bank.chantText(S.cur().value));
    var firstTap = S.cur().clean;
    var events = S.rotation.record(S.cur().id,
      { firstTap: firstTap, naked: false });
    S.stats.encounters++;
    if (firstTap) S.stats.firstTaps++;
    S.playCorrectFor(S.cur().value, function () {
      S.endResult();
      S.showParty(firstTap, events);
    });
  }

  window.CountingDecode = { start: start };
})();
