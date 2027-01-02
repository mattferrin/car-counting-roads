/* Theme bundle — one world's data, by role: the mermaid world.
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
  bundles.mermaids = {
    id: 'mermaids',
    label: "Aliya's Mermaid World",
    nouns: { thing: 'mermaid', things: 'mermaids', thingsTitle: 'Mermaids' },
    symOnes: { id: 'mermaid-teal', viewBox: '0 0 460 266' },
    symTens: { id: 'mermaid-pink', viewBox: '0 0 460 266' },
    symAccent: { id: 'mermaid-teal', viewBox: '0 0 460 266' },
    colorOnes: 'Teal', colorTens: 'Pink',
    scene: '<svg class="scene" viewBox="0 0 162 220" preserveAspectRatio="none" aria-hidden="true"><g stroke="#d9bd7a" stroke-width="2" fill="none" opacity="0.8"><path d="M0 190 Q 40 182 81 190 T 162 190"/><path d="M0 200 Q 40 192 81 200 T 162 200"/><path d="M0 210 Q 40 202 81 210 T 162 210"/></g><g fill="#ffb3c8"><path d="M18 92 l3 6 6 1 -4 5 1 6 -6 -3 -6 3 1 -6 -4 -5 6 -1z"/><path d="M142 128 l3 6 6 1 -4 5 1 6 -6 -3 -6 3 1 -6 -4 -5 6 -1z"/></g><g fill="#fff" opacity="0.85"><circle cx="130" cy="60" r="3.5"/><circle cx="140" cy="78" r="2.5"/><circle cx="26" cy="150" r="3"/><circle cx="36" cy="166" r="2.2"/></g><g fill="#ff9a3d"><path d="M148 88 l2.5 5 5 1 -3.5 4 1 5 -5 -2.5 -5 2.5 1 -5 -3.5 -4 5 -1z"/></g><g fill="#e85a9b"><circle cx="14" cy="60" r="4"/><circle cx="14" cy="60" r="1.6" fill="#fff"/></g></svg>',
    navArt: { kind: 'img', ref: 'art/classic-e-mermaid.png' },
    pickerArt: { kind: 'img', ref: 'art/classic-e-mermaid.png' },
    actors: [
      { id: 'dolphin', art: 'worlds/dolphin', kind: 'water', label: 'dolphin',
      secondaries: [
        { art: 'worlds/water', role: 'trail' },
        { art: 'worlds/bubbles', role: 'rise' },
        { art: 'worlds/shell', role: 'prop' },
        { art: 'celebrations/sparkles', role: 'burst' }],
      dances: ['leap', 'glide', 'spin', 'bounce', 'duet'],
      personalities: ['playful', 'gentle', 'bouncy'] },
      { id: 'whale', art: 'worlds/whale', kind: 'water', label: 'whale',
      secondaries: [
        { art: 'worlds/bubbles', role: 'rise' },
        { art: 'worlds/water', role: 'trail' },
        { art: 'celebrations/star', role: 'prop' },
        { art: 'celebrations/heart', role: 'prop' }],
      dances: ['glide', 'sway', 'float', 'bounce'],
      personalities: ['gentle', 'magical', 'playful'] },
      { id: 'octopus', art: 'worlds/octopus', kind: 'water', label: 'octopus',
      secondaries: [
        { art: 'worlds/shell', role: 'prop' },
        { art: 'worlds/bubbles', role: 'rise' },
        { art: 'celebrations/gem', role: 'prop' },
        { art: 'celebrations/heart', role: 'prop' }],
      dances: ['wiggle', 'sway', 'bounce', 'spin', 'duet'],
      personalities: ['playful', 'bouncy', 'gentle'] },
      { id: 'mermaid', art: 'mermaid', kind: 'water', label: 'mermaid',
      secondaries: [
        { art: 'worlds/bubbles', role: 'rise' },
        { art: 'worlds/shell', role: 'prop' },
        { art: 'celebrations/sparkles', role: 'burst' },
        { art: 'celebrations/gem', role: 'prop' }],
      dances: ['glide', 'sway', 'spin', 'leap', 'duet'],
      personalities: ['gentle', 'magical', 'playful'] },
    ]
  };
})(typeof window === 'undefined' ? globalThis : window);
