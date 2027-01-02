/* Theme bundle — the shared celebration actors, at home in
 * both worlds (theme-consistency redesign, 2027-01-01).
 * World membership lives in the bundle files themselves:
 * theme-bundle-cars.js and theme-bundle-mermaids.js carry
 * their own actor lists; this file carries only the
 * world-neutral treasures. */
(function (root) {
  'use strict';
  var bundles = root.ThemeBundles = root.ThemeBundles || {};
  bundles.sharedActors = [
    { id: 'chest', art: 'celebrations/treasure-chest-closed', kind: 'treasure', label: 'treasure chest',
      secondaries: [
        { art: 'celebrations/coin', role: 'emerge' },
        { art: 'celebrations/gem', role: 'emerge' },
        { art: 'celebrations/sparkles', role: 'burst' },
        { art: 'celebrations/glowing-star', role: 'glow' },
        { art: 'celebrations/money-bag', role: 'prop' }],
      dances: ['bounce', 'wiggle', 'hop', 'duet', 'spin'],
      personalities: ['triumphant', 'magical', 'playful'] },
    { id: 'star', art: 'celebrations/star', kind: 'sky', label: 'smiling star',
      secondaries: [
        { art: 'celebrations/sparkles', role: 'burst' },
        { art: 'celebrations/heart', role: 'prop' },
        { art: 'celebrations/party', role: 'burst' },
        { art: 'celebrations/glowing-star', role: 'glow' }],
      dances: ['spin', 'bounce', 'float', 'sway', 'hop'],
      personalities: ['magical', 'playful', 'gentle'] },
    { id: 'gem', art: 'celebrations/gem', kind: 'treasure', label: 'gem',
      secondaries: [
        { art: 'celebrations/sparkles', role: 'burst' },
        { art: 'celebrations/glowing-star', role: 'glow' },
        { art: 'celebrations/coin', role: 'prop' },
        { art: 'celebrations/heart', role: 'prop' }],
      dances: ['float', 'spin', 'bounce', 'sway'],
      personalities: ['magical', 'gentle', 'triumphant'] },
    { id: 'party', art: 'celebrations/party', kind: 'sky', label: 'party popper',
      secondaries: [
        { art: 'celebrations/sparkles', role: 'burst' },
        { art: 'celebrations/burst', role: 'burst' },
        { art: 'celebrations/star', role: 'prop' },
        { art: 'celebrations/heart', role: 'prop' }],
      dances: ['bounce', 'wiggle', 'hop', 'spin'],
      personalities: ['playful', 'bouncy', 'triumphant'] },
  ];
})(typeof window === 'undefined' ? globalThis : window);
