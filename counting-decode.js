/* Count Solve — DECODING encounters (Number → Cars), the
 * exact inverse of the encoding encounter in count-quest.js.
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
 * - The ANSWER is a quantity, carried by a group of cars:
 *   three groups — the target, its true rival (a real number
 *   she plausibly means: off by one, a digit swap, off by a
 *   ten), and one other. The groups sit in counting order at
 *   stages 1–2 and scattered from stage 3, the same stage
 *   ladder encoding climbs.
 * - A rival tap is answered at the tap ("Almost!" and the
 *   true fact, then the rival's own chant) and the choice
 *   stays live; a plain
 *   wrong tap is simply not accepted — nothing said, nothing
 *   locked, the Power of Ten rule, as in Word Solve decoding.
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
    S.noteChant(''); // no chant exists before the answer
    /* The numeral is one group, not a left-reading problem:
     * it sits centred in the bar, asking and answered alike. */
    var host = S.$('count-equation');
    host.classList.add('cq-eq-centred');
    host.textContent = '';
    host.appendChild(S.el('span', null, String(value)));
    host.setAttribute('aria-label', 'Number: ' + value + ' — find this many');
    buildDecodeChoices();
    /* The spoken name, at the scaffolded stages only: the
     * question said aloud, never counted out. */
    if (entry.stage <= 2) S.speakPromptName(value);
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
      b.setAttribute('aria-label', item.value + ' cars');
      b.appendChild(S.carGroup(item.value, cur.stage <= 2, 'mini'));
      b.addEventListener('click', function () { onDecodePick(b, item); });
      host.appendChild(b);
    });
    S.$('decode-zone').hidden = false;
  }

  function onDecodePick(btn, item) {
    if (btn.disabled || S.cur().done || S.resultLocked()) return;
    if (item.role === 'target') { finishDecode(); return; }
    if (item.role === 'rival') {
      /* The rival's moment is the tap itself: "Almost!",
       * the true fact, then the rival number's own chant,
       * affirming the true count she just made. No
       * completion, no permanent
       * lock, no state change beyond the streak's
       * cleanliness — but the choices DO lock for the
       * response's own lifetime (the controller's tap-result
       * lock, released by the speech door's done), with this
       * chip wearing the emphasis, so the response is heard
       * whole before the next tap can land. */
      S.cur().clean = false;
      S.beginResult({ chipEl: btn });
      S.playRivalResponse(item.value, S.endResult);
      return;
    }
    /* A plain-wrong group is simply NOT ACCEPTED: nothing is
     * said, nothing greys or locks, and she chooses again. */
  }

  /* The reward, in place: the correct answer's response
   * arrives — "Good job! You're right.", then the number's
   * own counted sequence — and only when it ends does the
   * shared party present, so the celebration song follows
   * the sequence, never under it (the praise ladder, both
   * operations, one shape). */
  function finishDecode() {
    if (S.cur().done) return;
    S.cur().done = true;
    S.noteChant(S.Bank.chantText(S.cur().value));
    var firstTap = S.cur().clean;
    var events = S.rotation.record(S.cur().id,
      { firstTap: firstTap, naked: false });
    S.stats.encounters++;
    if (firstTap) S.stats.firstTaps++;
    S.playCorrectFor(S.cur().value, function () {
      S.showParty(firstTap, events);
    });
  }

  window.CountingDecode = { start: start };
})();
