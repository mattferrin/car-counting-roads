/* Game-selection wiring (games.html): the 20/50/100 capacity pickers on
 * the chooser cards rewrite the card's Play links to the chosen
 * capacity. Addition Play links point at addition-play.html;
 * Subtraction Play links at cancellation-garage.html. Moved verbatim
 * out of game.js when the chooser left index.html for games.html —
 * the board page has no chooser, and game.js no longer wires one.
 * Loads after play-capacity.js; defer keeps it after the DOM parses. */
(function (root) {
  'use strict';
  if (!root.document) return;
  var doc = root.document;
  doc.querySelectorAll('.home-capacity').forEach(function (element) {
    root.PlayCapacity.create(element, {
      value: 20,
      onChange: function (value) {
        var card = element.closest('.choose-game');
        card.querySelectorAll('[data-counting="true"],[data-garage="true"]').forEach(function (a) {
          a.href = (a.dataset.garage === 'true' ? 'cancellation-garage.html' : 'addition-play.html')
            + '?theme=' + (a.classList.contains('mermaids') ? 'mermaids' : 'cars') + '&max=' + value;
        });
      }
    });
  });
})(typeof window === 'undefined' ? globalThis : window);
