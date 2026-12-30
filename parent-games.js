/* The settings Games list (gate only): derived status, never
 * toggles. Each game's row state is a pure function of the
 * picker capability registry ∩ the enabled subjects, computed
 * by solve-session.js (gameStatus): a game is "On" when any
 * subject it supports is enabled; otherwise its row dulls and
 * names what it needs ("Needs Numbers"), the missing subjects
 * generated from the same registry — no per-game exceptions,
 * no stored per-game state that could contradict the subjects.
 * The child picker derives the same way and hides an off game
 * entirely; settings keeps the row visible so a parent can see
 * why a game is not in play and what would bring it back.
 *
 * This module also owns the Subjects row chips and the one
 * canonical Solve description (its text follows the category
 * masters live), and persists the derived modes mirror
 * (modes.guided = Solve on, modes.free = Explore on) into the
 * parent configuration: the gameplay pages still read modes,
 * and this is their one writer now that the toggles are gone. */
(function (root) {
  'use strict';
  var doc = root.document;
  if (!doc) return;
  var panel = doc.querySelector('.parent-settings');
  var modes = panel && panel.querySelector('.parent-modes');
  if (!modes) return;

  function el(tag, cls, text) {
    var n = doc.createElement(tag);
    if (cls) n.className = cls; if (text != null) n.textContent = text;
    return n;
  }
  function badgeEl(kind) {
    var s = el('span', 'wq-badge');
    s.setAttribute('aria-hidden', 'true');
    if (root.SubjectBadges) s.innerHTML = root.SubjectBadges.svg(kind, false);
    return s;
  }
  function row(id) { return modes.querySelector('[data-game-row="' + id + '"]'); }

  var solveRow = row('solve');
  var solveDesc = solveRow ? solveRow.querySelector('small') : null;
  var solveBadge = null;
  var gStrong = solveRow ? solveRow.querySelector('strong') : null;
  if (gStrong) { solveBadge = badgeEl('mixed'); gStrong.appendChild(solveBadge); }
  var exploreRow = row('explore');
  var fStrong = exploreRow ? exploreRow.querySelector('strong') : null;
  if (fStrong) fStrong.appendChild(badgeEl('numbers'));
  var independentWrap = panel.querySelector('.parent-independent');

  var SOLVE_TEXT = {
    both: 'Numbers and Words, mixed in one game. Every tap helps reach the answer.',
    numbers: 'Every move helps solve the problem.',
    words: 'Words in one game. Every tap helps reach the answer.' };

  function renderSolveDescription(cats) {
    if (!solveDesc) return;
    solveDesc.hidden = !cats.numbers && !cats.words;
    if (solveBadge) {
      solveBadge.hidden = solveDesc.hidden;
      if (!solveBadge.hidden && root.SubjectBadges) solveBadge.innerHTML =
        root.SubjectBadges.svg(cats.numbers
          ? (cats.words ? 'mixed' : 'numbers') : 'letters', false);
    }
    if (solveDesc.hidden) return;
    solveDesc.textContent = cats.numbers
      ? (cats.words ? SOLVE_TEXT.both : SOLVE_TEXT.numbers) : SOLVE_TEXT.words;
  }

  /* The derived modes mirror: the config's modes follow the
   * subjects, written here and nowhere else. */
  function persistDerivedModes(status) {
    var QP = root.QuestProfiles;
    if (!QP || !status) return;
    var derived = {};
    status.forEach(function (g) {
      if (g.id === 'solve') derived.guided = g.on;
      if (g.id === 'explore') derived.free = g.on;
    });
    if (derived.guided == null || derived.free == null) return;
    try {
      var loaded = QP.loadConfig(root.location.pathname);
      if (loaded.config.modes.guided !== derived.guided ||
          loaded.config.modes.free !== derived.free) {
        loaded.config.modes = derived;
        QP.saveConfig(root.location.pathname, loaded.profileName, loaded.config);
      }
    } catch (e) { /* the rows still render; the mirror heals next render */ }
  }

  /* The Subjects row: one chip per subject the registry
   * declares (solve-session.js subjectMeta), rendered by
   * iterating the declarations — a subject added to the
   * registry appears here with no settings-side edit. Each
   * chip is the subject's primary control at the top of the
   * panel; onToggle writes the subject's category. Every
   * chip is the same stacked pill — name over state, no
   * medallion (the pair medallion lives on the category card
   * headers below; Shapes has none, and the chips must be
   * uniform and narrow enough to share one row at phone
   * width — Matt, 2026-12-29). */
  var chipsRowEl = null;
  function buildChips(metas, onToggle) {
    chipsRowEl = el('div', 'parent-subject-chips');
    chipsRowEl.setAttribute('data-subject-chips', '');
    metas.forEach(function (meta) {
      var chip = el('button', 'parent-subject-chip');
      chip.type = 'button';
      chip.setAttribute('data-subject-chip', meta.id);
      chip.setAttribute('aria-pressed', 'false');
      chip.setAttribute('aria-label', meta.title + ' on or off');
      chip.appendChild(el('span', 'parent-chip-name', meta.title));
      var chipState = el('span', 'parent-chip-state', 'Off');
      chipState.setAttribute('data-chip-state', meta.id); chip.appendChild(chipState);
      chip.addEventListener('click', function () { onToggle(meta.id); });
      chipsRowEl.appendChild(chip);
    });
    /* The last-subject refusal lands at the toggles: ONE note
     * for the whole row, on its own line under the chips —
     * never inside a chip, so showing it cannot change any
     * chip's size (Matt, 2026-12-29: the note rendered inside
     * the Shapes chip, inflating it). Shown only when a
     * turn-off is refused (word-quest-settings.js owns the
     * showing, via refuseAt). */
    var rowNote = el('p', 'parent-chip-note', 'One subject stays on.');
    rowNote.setAttribute('data-chip-note', '');
    rowNote.hidden = true;
    chipsRowEl.appendChild(rowNote);
    return chipsRowEl;
  }
  function renderChips(categories) {
    if (!chipsRowEl) return;
    Array.prototype.slice.call(chipsRowEl.querySelectorAll('[data-subject-chip]'))
      .forEach(function (chip) {
        var on = !!categories[chip.dataset.subjectChip];
        chip.setAttribute('aria-pressed', on ? 'true' : 'false');
        var state = chip.querySelector('[data-chip-state]');
        if (state) state.textContent = on ? 'On' : 'Off';
      });
  }

  /* Render every game's derived status from the categories in
   * force. Called by word-quest-settings.js on boot and on
   * every category change — the categories' one render path. */
  function render(categories) {
    if (!root.SolveSession) return;
    var status = root.SolveSession.gameStatus(categories);
    status.forEach(function (g) {
      var r = row(g.id);
      if (!r) return;
      var state = r.querySelector('[data-game-state]');
      if (state) state.textContent = g.on ? 'On'
        : 'Needs ' + root.SolveSession.joinList(g.missing, 'or');
      r.classList.toggle('parent-game-off', !g.on);
      if (g.id === 'solve' && independentWrap) independentWrap.hidden = !g.on;
    });
    renderSolveDescription(categories);
    persistDerivedModes(status);
  }

  /* At least one subject stays on (Matt, 2026-12-29): turning
   * off the last enabled subject is refused at the toggle that
   * was touched — the note sits under the subjects row / under
   * the card header, outside the toggle itself — and the
   * record never changes. The rule itself is
   * the registry's (SolveSession.isLastEnabled), counting the
   * declared subjects, however many there are. */
  function refuseAt(note) {
    if (!note) return;
    note.hidden = false;
    if (note._refuseTimer) clearTimeout(note._refuseTimer);
    note._refuseTimer = setTimeout(function () { note.hidden = true; }, 5000);
  }
  function hideRefusals(scope) {
    Array.prototype.slice.call(scope.querySelectorAll(
      '[data-chip-note], [data-cat-note]')).forEach(function (n) {
        n.hidden = true;
      });
  }
  function isLast(cats, id) {
    return !!(root.SolveSession && root.SolveSession.isLastEnabled &&
      root.SolveSession.isLastEnabled(cats, id));
  }

  root.ParentGames = { render: render, buildChips: buildChips,
    renderChips: renderChips, refuseAt: refuseAt,
    hideRefusals: hideRefusals, isLast: isLast };
})(typeof window === 'undefined' ? globalThis : window);
