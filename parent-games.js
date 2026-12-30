/* The settings Games list (gate only): the parents' own
 * per-game toggles, over the derived eligibility. Parents
 * choose subjects AND games (Matt, 2026-12-29, restoring the
 * toggles an earlier simplification removed): each game has a
 * stored on/off toggle — the config's modes, guided = Solve
 * and free = Explore, written here and nowhere else in the
 * settings surface — while ELIGIBILITY stays derived from the
 * picker capability registry ∩ the enabled subjects, computed
 * by solve-session.js (gameStatus). A game whose subjects are
 * all off is unavailable: its row dulls, names what it needs
 * ("Needs Numbers", generated from the same registry), and its
 * toggle is disabled — the stored toggle is a curtain, not a
 * reset, and returns as the parent left it when the subjects
 * come back. Two guards share the subjects' at-the-toggle
 * refusal pattern: the last on-and-available game cannot be
 * turned off ("One game stays on."), and a subject change that
 * would leave no game on is refused at the subject toggle by
 * word-quest-settings.js through this module's emptiesPlay.
 * The child picker derives from the same two inputs and hides
 * an off game entirely; settings keeps the row visible so a
 * parent can see why a game is not in play and what would
 * bring it back.
 *
 * This module also owns the Subjects row chips and the one
 * canonical Solve description (its text follows the category
 * masters live). */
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

  function renderSolveDescription(cats) {
    if (!solveDesc) return;
    /* The description is DERIVED from the registry, like
     * every other label on this surface: the titles of the
     * subjects whose masters are on, in registry order,
     * joined by the registry's own list format — one subject
     * reads "<Title> in one game.", a mix reads "<Titles>,
     * mixed in one game.", and no subject on hides the line.
     * (The hand-written table it replaces named the mix
     * "Numbers and Words" — a stale name once Counting became
     * a subject of its own and joined the plan; the derived
     * line names whichever subjects are actually on.) */
    var SS = root.SolveSession;
    /* The one enabled-subjects derivation (solve-session.js
     * enabledSubjectMeta): the picker card's subtitle reads
     * its nouns from the same filtered list this description
     * reads its titles from. */
    var titles = (SS && SS.enabledSubjectMeta ? SS.enabledSubjectMeta(cats) : [])
      .map(function (m) { return m.title; });
    var numbery = !!(cats.arithmetic || cats.counting);
    solveDesc.hidden = !titles.length;
    if (solveBadge) {
      /* The badge kinds are the number/word artwork only; a
       * mix with no number or word subject has no badge. */
      solveBadge.hidden = solveDesc.hidden || (!numbery && !cats.words);
      if (!solveBadge.hidden && root.SubjectBadges) solveBadge.innerHTML =
        root.SubjectBadges.svg(numbery
          ? (cats.words ? 'mixed' : 'numbers') : 'letters', false);
    }
    if (solveDesc.hidden) return;
    solveDesc.textContent = titles.length === 1
      ? titles[0] + ' in one game. Every tap helps reach the answer.'
      : SS.joinList(titles, 'and') +
        ', mixed in one game. Every tap helps reach the answer.';
  }

  /* The game toggles: the config's modes are the parents'
   * stored per-game choice (each game's registry declaration
   * names its mode key), read fresh on every render and
   * written only by a toggle's own change below — never
   * derived from the subjects, never rewritten by a render. */
  function gameToggles() {
    var SS = root.SolveSession;
    if (!SS || !SS.togglesFromModes) return {};
    try {
      var QP = root.QuestProfiles;
      var loaded = QP.loadConfig(root.location.pathname);
      return SS.togglesFromModes(loaded.config.modes);
    } catch (e) { return SS.togglesFromModes(null); }
  }
  function writeGameToggle(id, on) {
    var SS = root.SolveSession;
    var QP = root.QuestProfiles;
    if (!SS || !QP) return;
    var game = null;
    SS.GAMES.forEach(function (g) { if (g.id === id) game = g; });
    if (!game || !game.mode) return;
    try {
      var loaded = QP.loadConfig(root.location.pathname);
      loaded.config.modes[game.mode] = on;
      QP.saveConfig(root.location.pathname, loaded.profileName, loaded.config);
    } catch (e) { /* the row re-renders from the record, as saved */ }
  }

  /* One switch per game row — the panel's one switch control
   * (.parent-switch-input, the category masters' own) — plus
   * the last-game refusal note under it, inside the row: the
   * note sits at the toggle that was touched, and showing it
   * is the only thing a refusal changes. The rows are static
   * markup; the controls are built here, from the registry,
   * so a game added to the registry gains its toggle with its
   * row and no second wiring. */
  var gameNotes = {};
  function buildGameControls() {
    if (!root.SolveSession) return;
    root.SolveSession.GAMES.forEach(function (game) {
      var r = row(game.id);
      if (!r) return;
      var input = el('input', 'parent-switch-input');
      input.type = 'checkbox';
      input.setAttribute('data-game-toggle', game.id);
      input.setAttribute('aria-label', game.title + ' on or off');
      input.addEventListener('change', function () {
        onGameToggle(game.id, input);
      });
      r.appendChild(input);
      var note = el('p', 'parent-game-note parent-group-note', 'One game stays on.');
      note.setAttribute('data-game-note', game.id);
      note.hidden = true;
      r.appendChild(note);
      gameNotes[game.id] = note;
    });
  }
  function onGameToggle(id, input) {
    var SS = root.SolveSession;
    if (!SS) return;
    var cats = lastCategories || readCategories();
    var toggles = gameToggles();
    var status = SS.gameStatus(cats, toggles);
    var mine = null;
    status.forEach(function (g) { if (g.id === id) mine = g; });
    if (!mine) return;
    if (input.checked && !mine.available) {
      /* An unavailable game cannot be turned on; its switch
       * is disabled in that state, so this is only the
       * belt-and-braces path — the stored toggle stands. */
      input.checked = mine.gameOn;
      return;
    }
    if (!input.checked && !SS.canTurnGameOff(cats, toggles, id)) {
      /* The last on-and-available game stays on, refused at
       * its own toggle with the reason beside it. */
      input.checked = true;
      refuseAt(gameNotes[id]);
      return;
    }
    writeGameToggle(id, input.checked);
    render(cats);
    /* The range floor reads the modes (parent-settings.js's
     * solveOn); a game flip changes them under its draft, so
     * it re-reads the record, exactly as a subject flip asks. */
    if (root.ParentSettings && root.ParentSettings.refresh) {
      root.ParentSettings.refresh();
    }
  }
  function readCategories() {
    var store = root.WordQuestSettings;
    return (store && store.read) ? store.read().categories
      : { numbers: true, words: false };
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
    var rowNote = el('p', 'parent-chip-note parent-group-note', 'One subject stays on.');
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

  /* Render every game's row from the two inputs in force:
   * the categories (eligibility) and the stored toggles. A row
   * reads On when the game will actually show in play; Off
   * when the parent turned it off though it could show; and
   * "Needs …" when its subjects are off, whatever its toggle
   * says. Called by word-quest-settings.js on boot and on
   * every category change — the categories' one render path —
   * and by the game toggles' own changes above. */
  var lastCategories = null;
  function render(categories) {
    if (!root.SolveSession) return;
    lastCategories = categories;
    var toggles = gameToggles();
    var status = root.SolveSession.gameStatus(categories, toggles);
    status.forEach(function (g) {
      var r = row(g.id);
      if (!r) return;
      var state = r.querySelector('[data-game-state]');
      if (state) state.textContent = g.on ? 'On' : !g.available
        ? 'Needs ' + root.SolveSession.joinList(g.missing, 'or') : 'Off';
      r.classList.toggle('parent-game-off', !g.on);
      var input = r.querySelector('[data-game-toggle]');
      if (input) {
        input.checked = g.gameOn;
        input.disabled = !g.available;
      }
      if (g.id === 'solve' && independentWrap) independentWrap.hidden = !g.on;
    });
    renderSolveDescription(categories);
  }
  buildGameControls();

  /* At least one subject stays on (Matt, 2026-12-29): turning
   * off the last enabled subject is refused at the toggle that
   * was touched — the note sits under the subjects row / under
   * the card header, outside the toggle itself — and the
   * record never changes. The rule itself is
   * the registry's (SolveSession.isLastEnabled), counting the
   * declared subjects, however many there are. */
  function refuseAt(note, text) {
    if (!note) return;
    if (text) note.textContent = text;
    /* The one notice behaviour is the kit's (showNotice) —
     * this stays as the settings modules' asking of it. */
    if (root.SettingsUIKit && root.SettingsUIKit.showNotice) {
      root.SettingsUIKit.showNotice(note);
      return;
    }
    note.hidden = false;
    if (note._noticeTimer) clearTimeout(note._noticeTimer);
    note._noticeTimer = setTimeout(function () { note.hidden = true; }, 5000);
  }
  function hideRefusals(scope) {
    Array.prototype.slice.call(scope.querySelectorAll(
      '[data-chip-note], [data-cat-note], [data-game-note], [data-group-note]'))
      .forEach(function (n) { n.hidden = true; });
  }
  function isLast(cats, id) {
    return !!(root.SolveSession && root.SolveSession.isLastEnabled &&
      root.SolveSession.isLastEnabled(cats, id));
  }
  /* The cross-layer guard, asked by word-quest-settings.js
   * before it writes a subject change: would turning this
   * subject off leave no game on, given the parents' game
   * toggles as they stand? The registry rule itself is
   * SolveSession.subjectOffLeavesNoGame; this is its
   * settings-side asking, with the toggles read from the
   * record. */
  function emptiesPlay(cats, id) {
    return !!(root.SolveSession && root.SolveSession.subjectOffLeavesNoGame &&
      root.SolveSession.subjectOffLeavesNoGame(cats, gameToggles(), id));
  }

  root.ParentGames = { render: render, buildChips: buildChips,
    renderChips: renderChips, refuseAt: refuseAt,
    hideRefusals: hideRefusals, isLast: isLast,
    gameToggles: gameToggles, emptiesPlay: emptiesPlay };
})(typeof window === 'undefined' ? globalThis : window);
