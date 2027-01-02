/* Theme bundle — one world's data, by role: the car world.
 * (theme-consistency redesign, 2027-01-01). This file is one
 * of the only places world literals may live: every surface
 * consumes the world through these roles (object symbols by
 * role, nouns, scene, celebration actors, nav/picker art)
 * and render helpers take role keys, never symbol ids.
 * The bundle is data only; ThemeRuntime (theme-runtime.js)
 * is the logic that resolves and serves it. */
(function (root) {
  'use strict';
  var bundles = root.ThemeBundles = root.ThemeBundles || {};
  bundles.cars = {
    id: 'cars',
    label: "Ayan's Car World",
    nouns: { thing: 'car', things: 'cars', thingsTitle: 'Cars' },
    symOnes: { id: 'car-blue', viewBox: '0 0 44 26' },
    symTens: { id: 'car-gold', viewBox: '0 0 44 26' },
    symAccent: { id: 'car-gold', viewBox: '0 0 44 26' },
    colorOnes: 'Blue', colorTens: 'Gold',
    scene: '<svg class="scene" viewBox="0 0 162 220" preserveAspectRatio="none" aria-hidden="true"><path d="M81 0 C 30 45 140 80 81 120 C 30 155 120 185 81 220" fill="none" stroke="#e8c98a" stroke-width="14" stroke-linecap="round" opacity="0.55"/><path d="M81 0 C 30 45 140 80 81 120 C 30 155 120 185 81 220" fill="none" stroke="#d9b36c" stroke-width="2" stroke-dasharray="7 9" opacity="0.7"/><g fill="#ff8fb3"><circle cx="12" cy="96" r="3"/><circle cx="150" cy="70" r="3"/><circle cx="140" cy="150" r="3"/></g><g fill="#fff"><circle cx="12" cy="96" r="1.2"/><circle cx="150" cy="70" r="1.2"/><circle cx="140" cy="150" r="1.2"/></g><g fill="#7fc96b"><circle cx="24" cy="130" r="3"/><circle cx="138" cy="104" r="3"/></g></svg>',
    navArt: { kind: 'use', ref: '#car-gold', viewBox: '0 0 44 26' },
    pickerArt: { kind: 'use', ref: '#car-gold', viewBox: '0 0 44 26' },
    actors: [
      { id: 'truck', art: 'truck', kind: 'vehicle', label: 'monster truck',
      secondaries: [
        { art: 'worlds/speed-puff', role: 'trail' },
        { art: 'worlds/flag', role: 'destination' },
        { art: 'celebrations/sparkles', role: 'burst' },
        { art: 'celebrations/burst', role: 'burst' }],
      dances: ['wheelie', 'bounce', 'dash', 'hop', 'wiggle'],
      personalities: ['playful', 'bouncy', 'adventurous'] },
      { id: 'car', art: 'worlds/car', kind: 'vehicle', label: 'car',
      secondaries: [
        { art: 'worlds/speed-puff', role: 'trail' },
        { art: 'worlds/flag', role: 'destination' },
        { art: 'celebrations/star', role: 'prop' },
        { art: 'celebrations/sparkles', role: 'burst' }],
      dances: ['dash', 'bounce', 'sway', 'hop', 'duet'],
      personalities: ['playful', 'bouncy', 'triumphant'] },
      { id: 'taxi', art: 'worlds/taxi', kind: 'vehicle', label: 'taxi',
      secondaries: [
        { art: 'worlds/speed-puff', role: 'trail' },
        { art: 'worlds/flag', role: 'destination' },
        { art: 'celebrations/sparkles', role: 'burst' },
        { art: 'celebrations/coin', role: 'emerge' }],
      dances: ['dash', 'sway', 'bounce', 'wiggle', 'duet'],
      personalities: ['playful', 'bouncy', 'triumphant'] },
      { id: 'rocket', art: 'worlds/rocket', kind: 'sky', label: 'rocket',
      secondaries: [
        { art: 'worlds/flame', role: 'trail' },
        { art: 'celebrations/glowing-star', role: 'glow' },
        { art: 'celebrations/sparkles', role: 'burst' },
        { art: 'celebrations/burst', role: 'burst' }],
      dances: ['launch', 'float', 'spin', 'sway'],
      personalities: ['adventurous', 'triumphant', 'magical'] },
    ]
  };
})(typeof window === 'undefined' ? globalThis : window);
