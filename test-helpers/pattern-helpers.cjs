'use strict';
/* Shared helpers for the Pattern Play model suites
 * (pattern-play.test.cjs, pattern-stash.test.cjs): the
 * palette icon shorthands, a deterministic cycling rand,
 * and the state builders every model section starts from.
 * One source, so the two suites can never drift apart. */
const PP = require('../pattern-play.js');

const S = 'celebrations/star', H = 'celebrations/heart',
  G = 'celebrations/gem', C = 'worlds/car', R = 'worlds/rocket',
  D = 'worlds/dolphin', O = 'worlds/octopus', W = 'worlds/whale',
  F = 'worlds/flame', SH = 'worlds/shell';
const clone = value => value === undefined ? undefined
  : JSON.parse(JSON.stringify(value));
/* Deterministic rand: cycles through the given values. */
function randOf(values) {
  let i = 0;
  return () => values[i++ % values.length];
}
const NO_RAND = randOf([0.13, 0.57, 0.91, 0.33]);

function stateWith(core, source) {
  const state = PP.createState();
  state.proposal = { core: core.slice(), source: source || 'generated' };
  state.path = source === 'adapted' ? 'own' : 'proposal';
  return state;
}
function placeAll(state, icons, rand) {
  const results = [];
  for (const icon of icons) results.push(PP.place(state, icon, rand || NO_RAND));
  return results;
}

module.exports = {
  S, H, G, C, R, D, O, W, F, SH,
  clone, randOf, NO_RAND, stateWith, placeAll
};
