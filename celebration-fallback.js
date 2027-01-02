/* Celebration Fallback — the shared, self-contained illustrated
 * celebration used whenever the normal celebration stage cannot
 * prove it rendered: missing sprite registry, a missing SVG
 * symbol, a missing celebration controller, or a stalled beat.
 *
 * Self-contained on purpose: the artwork below is derived from
 * the canonical Little Treasures SVGs (art/little-treasures/)
 * and inlined here, so this module makes no runtime asset
 * requests and never depends on the sprite registry, the
 * LittleTreasures global, or quest-celebration.js. It is loaded
 * before every consumer on both quest pages.
 *
 * Truthfulness: the artwork shown is exactly the achievement
 * the caller passes in — the earned stamp, or the pattern's
 * actual stamp sequence with the discovery/completion
 * distinction preserved. No achievement is ever invented; with
 * no specific achievement the artwork is a neutral smiling
 * star celebration and claims no stamp.
 *
 * Presentation receipts: present() resolves 'fallback' only
 * after the element has spent a foreground beat in the page
 * (visibility-aware), and cancel() removes the element, its
 * timer and its listener and resolves 'cancelled', so a stale
 * fallback can never acknowledge a presentation it did not show
 * or outlive the exercise that owns it. */
(function (root) {
  'use strict';
  if (root.CelebrationFallback) return;

  /* Inlined Little Treasures artwork: { viewBox, body } per name,
   * body markup copied from the canonical .svg files. Gradient
   * and clip ids inside a body are re-suffixed per rendered
   * instance so multiple inline copies never collide. */
  var ART = {"star":{"viewBox":"0 0 64 64","body":"<defs><linearGradient id=\"g\" x1=\".18\" y1=\"0\" x2=\".84\" y2=\"1\" gradientUnits=\"objectBoundingBox\"><stop stop-color=\"#fff6b7\"/><stop offset=\".55\" stop-color=\"#ffc647\"/><stop offset=\"1\" stop-color=\"#ed8d1a\"/></linearGradient></defs><path d=\"M32 6 C34 6 35.1 7.8 36.6 11.2 L42.4 23.2 55.8 25.1 C61.3 25.9 61.9 29.9 57.8 33.7 L48 43 50.5 56.1 C51.5 61.1 47.9 63 43.4 60.5 L32 54.1 20.6 60.5 C16.1 63 12.5 61.1 13.5 56.1 L16 43 6.2 33.7 C2.1 29.9 2.7 25.9 8.2 25.1 L21.6 23.2 27.4 11.2 C28.9 7.8 30 6 32 6Z\" transform=\"translate(0 -2) scale(1 .96)\" fill=\"url(#g)\" stroke=\"#955015\" stroke-width=\"2.7\" stroke-linejoin=\"round\"/><path d=\"M12 29 25 27 31 14\" fill=\"none\" stroke=\"#fffce0\" stroke-width=\"3.4\" stroke-linecap=\"round\" opacity=\".93\"/><path d=\"M20 52 32 46 44 52\" fill=\"none\" stroke=\"#df8b23\" stroke-width=\"2.3\" stroke-linecap=\"round\" opacity=\".65\"/><ellipse cx=\"24.9\" cy=\"35\" rx=\"4.05\" ry=\"5.05\" fill=\"#623421\"/><ellipse cx=\"39.1\" cy=\"35\" rx=\"4.05\" ry=\"5.05\" fill=\"#623421\"/><ellipse cx=\"23.6\" cy=\"33.3\" rx=\"1.5\" ry=\"1.7\" fill=\"#fff9df\"/><ellipse cx=\"37.8\" cy=\"33.3\" rx=\"1.5\" ry=\"1.7\" fill=\"#fff9df\"/><circle cx=\"26.5\" cy=\"37\" r=\".65\" fill=\"#ffcb86\"/><circle cx=\"40.7\" cy=\"37\" r=\".65\" fill=\"#ffcb86\"/><ellipse cx=\"19.3\" cy=\"41\" rx=\"3.5\" ry=\"2\" fill=\"#f58b76\" opacity=\".79\"/><ellipse cx=\"44.7\" cy=\"41\" rx=\"3.5\" ry=\"2\" fill=\"#f58b76\" opacity=\".79\"/><path d=\"M28.2 42 Q32 46.7 35.8 42\" fill=\"none\" stroke=\"#733b22\" stroke-width=\"2.35\" stroke-linecap=\"round\"/><path d=\"M16 27 24 25\" stroke=\"#fffdf0\" stroke-width=\"1.6\" stroke-linecap=\"round\" opacity=\".55\"/>"},"regroup":{"viewBox":"0 0 64 64","body":"<defs><linearGradient id=\"wood\" x1=\"0.15\" y1=\"0\" x2=\"0.85\" y2=\"1\"><stop offset=\"0\" stop-color=\"#fff1bc\"/><stop offset=\"0.48\" stop-color=\"#eeb969\"/><stop offset=\"1\" stop-color=\"#b96d30\"/></linearGradient><linearGradient id=\"rail\" x1=\"0.15\" y1=\"0\" x2=\"0.85\" y2=\"1\"><stop offset=\"0\" stop-color=\"#fff8d0\"/><stop offset=\"0.55\" stop-color=\"#ffd18a\"/><stop offset=\"1\" stop-color=\"#d58b45\"/></linearGradient><linearGradient id=\"water\" x1=\"0.15\" y1=\"0\" x2=\"0.85\" y2=\"1\"><stop offset=\"0\" stop-color=\"#bbfff0\"/><stop offset=\"0.48\" stop-color=\"#53d3d6\"/><stop offset=\"1\" stop-color=\"#2686ac\"/></linearGradient></defs><path d=\"M4 47 C12 43 20 46 26 46 S40 43 47 46 S56 45 60 47 L60 52 Q55 59 32 59 Q9 59 4 52Z\" fill=\"url(#water)\" stroke=\"#276d8a\" stroke-width=\"1.6\"/><path d=\"M9 51Q15 49 22 51 M27 55Q32 53 38 55 M44 51Q50 49 55 51\" stroke=\"#d6ffff\" stroke-width=\"1.8\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M7 41 Q32 9 57 41 L57 51 47 51 C44 33 20 33 17 51 H7Z\" fill=\"url(#wood)\" stroke=\"#754723\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><path d=\"M9 43 Q32 15 55 43\" fill=\"none\" stroke=\"#9b5f2d\" stroke-width=\"2.3\"/><path d=\"M9 33 Q32 3 55 33\" fill=\"none\" stroke=\"#744725\" stroke-width=\"7\" stroke-linecap=\"round\"/><path d=\"M9 32 Q32 2 55 32\" fill=\"none\" stroke=\"url(#rail)\" stroke-width=\"4.2\" stroke-linecap=\"round\"/><g stroke=\"#744725\" stroke-width=\"5\" stroke-linecap=\"round\"><path d=\"M9 33V43M20 22V31M32 17V25M44 22V31M55 33V43\"/></g><g stroke=\"#f5c57d\" stroke-width=\"2.7\" stroke-linecap=\"round\"><path d=\"M9 33V41M20 22V29M32 17V23M44 22V29M55 33V41\"/></g><path d=\"M12 37Q23 26 32 26\" stroke=\"#fff3cc\" stroke-width=\"2\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M11 48H16M48 48H53\" stroke=\"#f9d790\" stroke-width=\"1.8\" stroke-linecap=\"round\"/>"},"hundred":{"viewBox":"0 0 64 64","body":"<defs><linearGradient id=\"g\" x1=\".18\" y1=\"0\" x2=\".84\" y2=\"1\" gradientUnits=\"objectBoundingBox\"><stop stop-color=\"#eee3ff\"/><stop offset=\".55\" stop-color=\"#a68af1\"/><stop offset=\"1\" stop-color=\"#6747b3\"/></linearGradient><linearGradient id=\"c\" x1=\".18\" y1=\"0\" x2=\".84\" y2=\"1\" gradientUnits=\"objectBoundingBox\"><stop stop-color=\"#fff5c0\"/><stop offset=\".55\" stop-color=\"#ffca50\"/><stop offset=\"1\" stop-color=\"#ee8e27\"/></linearGradient></defs><path d=\"M32 3 53 10 60 25 57 48 44 60H20L7 48 4 25 11 10Z\" fill=\"url(#g)\" stroke=\"#49307f\" stroke-width=\"2.8\" stroke-linejoin=\"round\"/><path d=\"M11 23 16 15 31 8 48 14\" fill=\"none\" stroke=\"#f7efff\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M13 44 21 54H43L52 44\" fill=\"none\" stroke=\"#6046a1\" stroke-width=\"2\"/><path d=\"M15 24 24 32 32 17 40 32 49 24 45 45H19Z\" fill=\"url(#c)\" stroke=\"#704315\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><path d=\"M20 40H44\" stroke=\"#fff5b0\" stroke-width=\"2.4\" stroke-linecap=\"round\"/><circle cx=\"15\" cy=\"23\" r=\"3\" fill=\"#fff3a5\" stroke=\"#835019\" stroke-width=\"1.5\"/><circle cx=\"32\" cy=\"17\" r=\"3\" fill=\"#fff3a5\" stroke=\"#835019\" stroke-width=\"1.5\"/><circle cx=\"49\" cy=\"23\" r=\"3\" fill=\"#fff3a5\" stroke=\"#835019\" stroke-width=\"1.5\"/><path d=\"m32 32 4 4-4 4-4-4Z\" fill=\"#f18ab2\" stroke=\"#8c3e78\" stroke-width=\"1\"/>"},"power":{"viewBox":"0 0 64 64","body":"<defs><linearGradient id=\"g\" x1=\".18\" y1=\"0\" x2=\".84\" y2=\"1\" gradientUnits=\"objectBoundingBox\"><stop stop-color=\"#6e72d8\"/><stop offset=\".55\" stop-color=\"#3b388f\"/><stop offset=\"1\" stop-color=\"#25204d\"/></linearGradient><linearGradient id=\"b\" x1=\".18\" y1=\"0\" x2=\".84\" y2=\"1\" gradientUnits=\"objectBoundingBox\"><stop stop-color=\"#fff9c5\"/><stop offset=\".55\" stop-color=\"#ffdb4b\"/><stop offset=\"1\" stop-color=\"#f3a21c\"/></linearGradient></defs><path d=\"M32 3 55 13 61 34 50 54 32 62 14 54 3 34 9 13Z\" fill=\"url(#g)\" stroke=\"#30234d\" stroke-width=\"2.7\" stroke-linejoin=\"round\"/><path d=\"M11 23 14 17 32 9 50 17\" fill=\"none\" stroke=\"#bdb9ff\" stroke-width=\"2.5\" stroke-linecap=\"round\"/><path d=\"M35 9 17 34 Q15 37 19 37H29L26 54Q25 58 28 56L48 30Q50 27 46 27H35L38 12Q39 7 35 9Z\" fill=\"url(#b)\" stroke=\"#ffed94\" stroke-width=\"1.6\" stroke-linejoin=\"round\"/><path d=\"m10 36 4 4-4 4-4-4ZM51 15l3 3-3 3-3-3Z\" fill=\"#fff0a3\"/><path d=\"M34 15 23 31\" stroke=\"#fffbe1\" stroke-width=\"2.3\" stroke-linecap=\"round\"/>"},"transfer":{"viewBox":"0 0 64 64","body":"<defs><linearGradient id=\"sky\" x1=\"0.15\" y1=\"0\" x2=\"0.85\" y2=\"1\"><stop offset=\"0\" stop-color=\"#e0fbff\"/><stop offset=\"0.42\" stop-color=\"#68c6e5\"/><stop offset=\"1\" stop-color=\"#2771aa\"/></linearGradient><linearGradient id=\"bolt\" x1=\"0.15\" y1=\"0\" x2=\"0.85\" y2=\"1\"><stop offset=\"0\" stop-color=\"#fffbd1\"/><stop offset=\"0.5\" stop-color=\"#ffdb65\"/><stop offset=\"1\" stop-color=\"#f1a02a\"/></linearGradient></defs><circle cx=\"32\" cy=\"32\" r=\"28.6\" fill=\"url(#sky)\" stroke=\"#225d89\" stroke-width=\"2.6\"/><circle cx=\"32\" cy=\"32\" r=\"24.4\" fill=\"none\" stroke=\"#d0f4ff\" stroke-width=\"1.2\" opacity=\".7\"/><path d=\"M9 27Q11 17 20 12Q26 9 32 9\" fill=\"none\" stroke=\"#f4feff\" stroke-width=\"2.8\" stroke-linecap=\"round\"/><path d=\"M35 9 16 34 Q15 36 19 36 H28 L25 52 Q24 55 27 54 L45 29 Q47 26 43 26 H34 L38 12 Q39 8 35 9Z\" fill=\"url(#bolt)\" stroke=\"#995d1c\" stroke-width=\"1.9\" stroke-linejoin=\"round\"/><path d=\"M33 15 22 30\" fill=\"none\" stroke=\"#fffbe0\" stroke-width=\"2.5\" stroke-linecap=\"round\"/><path d=\"M38 49 Q49 46 53 34\" fill=\"none\" stroke=\"#1c5d8b\" stroke-width=\"7.5\" stroke-linecap=\"round\"/><path d=\"M38 49 Q49 46 53 34\" fill=\"none\" stroke=\"#f4ffff\" stroke-width=\"4.5\" stroke-linecap=\"round\"/><path d=\"M46 36 54 29 58 39\" fill=\"#f4ffff\" stroke=\"#1c5d8b\" stroke-width=\"1.65\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>"},"chest":{"viewBox":"0 0 64 64","body":"<defs><linearGradient id=\"wood\" x1=\".18\" y1=\"0\" x2=\".84\" y2=\"1\" gradientUnits=\"objectBoundingBox\"><stop stop-color=\"#d28a50\"/><stop offset=\".55\" stop-color=\"#9f4d35\"/><stop offset=\"1\" stop-color=\"#733329\"/></linearGradient><linearGradient id=\"gold\" x1=\".18\" y1=\"0\" x2=\".84\" y2=\"1\" gradientUnits=\"objectBoundingBox\"><stop stop-color=\"#fff4a2\"/><stop offset=\".55\" stop-color=\"#fbc34d\"/><stop offset=\"1\" stop-color=\"#d7841e\"/></linearGradient></defs><path d=\"M5 31Q5 11 20 10H44Q59 11 59 31L57 51Q56 56 51 57H13Q8 56 7 51Z\" fill=\"url(#wood)\" stroke=\"#542e2d\" stroke-width=\"2.8\"/><path d=\"M6 30H58V35H6Z\" fill=\"url(#gold)\" stroke=\"#8a4c21\" stroke-width=\"1.6\"/><path d=\"M14 14 20 11V56H14ZM44 11 50 14V56H44Z\" fill=\"url(#gold)\" stroke=\"#8a4c21\" stroke-width=\"1.6\"/><path d=\"M9 47H55\" stroke=\"#6c392b\" stroke-width=\"1.7\" opacity=\".7\"/><path d=\"M9 25Q10 15 20 15H43Q53 15 55 23\" fill=\"none\" stroke=\"#ffe1a2\" stroke-width=\"2.1\" stroke-linecap=\"round\"/><rect x=\"24\" y=\"28\" width=\"16\" height=\"19\" rx=\"5\" fill=\"url(#gold)\" stroke=\"#8a4c21\" stroke-width=\"2\"/><circle cx=\"32\" cy=\"35\" r=\"2.8\" fill=\"#5d3628\"/><path d=\"M32 37V41\" stroke=\"#5d3628\" stroke-width=\"2.6\" stroke-linecap=\"round\"/><path d=\"M28 31H35\" stroke=\"#fff9cf\" stroke-width=\"1.8\" stroke-linecap=\"round\"/><circle cx=\"17\" cy=\"49\" r=\"1.7\" fill=\"#fff0a4\"/><circle cx=\"47\" cy=\"49\" r=\"1.7\" fill=\"#fff0a4\"/>"},"shell":{"viewBox":"0 0 64 64","body":"<defs><linearGradient id=\"shell\" x1=\"0.15\" y1=\"0\" x2=\"0.85\" y2=\"1\"><stop offset=\"0\" stop-color=\"#fff0f8\"/><stop offset=\"0.43\" stop-color=\"#eaa5d4\"/><stop offset=\"1\" stop-color=\"#9b66b0\"/></linearGradient><linearGradient id=\"inside\" x1=\"0.15\" y1=\"0\" x2=\"0.85\" y2=\"1\"><stop offset=\"0\" stop-color=\"#a668a4\"/><stop offset=\"0.55\" stop-color=\"#764477\"/><stop offset=\"1\" stop-color=\"#502e65\"/></linearGradient><linearGradient id=\"base\" x1=\"0.15\" y1=\"0\" x2=\"0.85\" y2=\"1\"><stop offset=\"0\" stop-color=\"#ffcee3\"/><stop offset=\"0.55\" stop-color=\"#df92c4\"/><stop offset=\"1\" stop-color=\"#a762ad\"/></linearGradient><radialGradient id=\"pearl\" cx=\".31\" cy=\".22\" r=\".77\"><stop stop-color=\"#fffef4\"/><stop offset=\".5\" stop-color=\"#fff7d9\"/><stop offset=\".77\" stop-color=\"#e1ddff\"/><stop offset=\"1\" stop-color=\"#b1b4e8\"/></radialGradient></defs><path d=\"M5 32 C-1 23 6 12 15 15 C14 6 24 2 32 9 C40 2 50 6 49 15 C58 12 65 23 59 32 C65 42 55 47 48 48 H16 C9 47 -1 42 5 32Z\" fill=\"url(#shell)\" stroke=\"#784778\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><path d=\"M7 33Q32 17 57 33L52 45H12Z\" fill=\"url(#inside)\" stroke=\"#874d85\" stroke-width=\"1.5\"/><path d=\"M32 11V24M17 17 25 26M47 17 39 26M8 25 19 29M56 25 45 29\" fill=\"none\" stroke=\"#b46ba9\" stroke-width=\"2.1\" stroke-linecap=\"round\"/><path d=\"M22 12 Q25 8 29 12M10 20Q13 16 16 20M40 12Q44 8 47 14\" fill=\"none\" stroke=\"#fff2fa\" stroke-width=\"2.3\" stroke-linecap=\"round\"/><circle cx=\"32\" cy=\"36\" r=\"14\" fill=\"url(#pearl)\" stroke=\"#9676b2\" stroke-width=\"1.8\"/><ellipse cx=\"27\" cy=\"30.5\" rx=\"4\" ry=\"3\" transform=\"rotate(-34 27 30.5)\" fill=\"#fff\" opacity=\".9\"/><path d=\"M6 38Q14 44 21 42Q32 48 43 42Q50 44 58 38C61 47 52 54 44 55Q32 62 20 55C12 54 3 47 6 38Z\" fill=\"url(#base)\" stroke=\"#784778\" stroke-width=\"2.4\" stroke-linejoin=\"round\"/><path d=\"M11 44Q16 49 24 49M40 49Q48 49 53 44M32 49V55\" fill=\"none\" stroke=\"#f9d9ec\" stroke-width=\"2.2\" stroke-linecap=\"round\"/>"},"pattern":{"viewBox":"0 0 64 64","body":"<defs><linearGradient id=\"teal\" x1=\"0.15\" y1=\"0\" x2=\"0.85\" y2=\"1\"><stop offset=\"0\" stop-color=\"#b7fbef\"/><stop offset=\"0.5\" stop-color=\"#47cab8\"/><stop offset=\"1\" stop-color=\"#258d98\"/></linearGradient><linearGradient id=\"amber\" x1=\"0.15\" y1=\"0\" x2=\"0.85\" y2=\"1\"><stop offset=\"0\" stop-color=\"#fff3b1\"/><stop offset=\"0.5\" stop-color=\"#ffc75d\"/><stop offset=\"1\" stop-color=\"#dd8f38\"/></linearGradient><linearGradient id=\"center\" x1=\"0.15\" y1=\"0\" x2=\"0.85\" y2=\"1\"><stop offset=\"0\" stop-color=\"#fff9da\"/><stop offset=\"0.65\" stop-color=\"#f6d278\"/><stop offset=\"1\" stop-color=\"#d99a41\"/></linearGradient></defs><g transform=\"rotate(0 32 32)\"><path d=\"M32 32 C24 25 21 19 24 12 Q27 6 32 3 Q37 6 40 12 C43 19 40 25 32 32Z\" fill=\"url(#teal)\" stroke=\"#176d75\" stroke-width=\"1.8\" stroke-linejoin=\"round\"/><path d=\"M27 14Q28 10 32 7\" fill=\"none\" stroke=\"#fff7d9\" stroke-opacity=\".85\" stroke-width=\"2\" stroke-linecap=\"round\"/></g><g transform=\"rotate(60 32 32)\"><path d=\"M32 32 C24 25 21 19 24 12 Q27 6 32 3 Q37 6 40 12 C43 19 40 25 32 32Z\" fill=\"url(#amber)\" stroke=\"#9b6328\" stroke-width=\"1.8\" stroke-linejoin=\"round\"/><path d=\"M27 14Q28 10 32 7\" fill=\"none\" stroke=\"#fff7d9\" stroke-opacity=\".85\" stroke-width=\"2\" stroke-linecap=\"round\"/></g><g transform=\"rotate(120 32 32)\"><path d=\"M32 32 C24 25 21 19 24 12 Q27 6 32 3 Q37 6 40 12 C43 19 40 25 32 32Z\" fill=\"url(#teal)\" stroke=\"#176d75\" stroke-width=\"1.8\" stroke-linejoin=\"round\"/><path d=\"M27 14Q28 10 32 7\" fill=\"none\" stroke=\"#fff7d9\" stroke-opacity=\".85\" stroke-width=\"2\" stroke-linecap=\"round\"/></g><g transform=\"rotate(180 32 32)\"><path d=\"M32 32 C24 25 21 19 24 12 Q27 6 32 3 Q37 6 40 12 C43 19 40 25 32 32Z\" fill=\"url(#amber)\" stroke=\"#9b6328\" stroke-width=\"1.8\" stroke-linejoin=\"round\"/><path d=\"M27 14Q28 10 32 7\" fill=\"none\" stroke=\"#fff7d9\" stroke-opacity=\".85\" stroke-width=\"2\" stroke-linecap=\"round\"/></g><g transform=\"rotate(240 32 32)\"><path d=\"M32 32 C24 25 21 19 24 12 Q27 6 32 3 Q37 6 40 12 C43 19 40 25 32 32Z\" fill=\"url(#teal)\" stroke=\"#176d75\" stroke-width=\"1.8\" stroke-linejoin=\"round\"/><path d=\"M27 14Q28 10 32 7\" fill=\"none\" stroke=\"#fff7d9\" stroke-opacity=\".85\" stroke-width=\"2\" stroke-linecap=\"round\"/></g><g transform=\"rotate(300 32 32)\"><path d=\"M32 32 C24 25 21 19 24 12 Q27 6 32 3 Q37 6 40 12 C43 19 40 25 32 32Z\" fill=\"url(#amber)\" stroke=\"#9b6328\" stroke-width=\"1.8\" stroke-linejoin=\"round\"/><path d=\"M27 14Q28 10 32 7\" fill=\"none\" stroke=\"#fff7d9\" stroke-opacity=\".85\" stroke-width=\"2\" stroke-linecap=\"round\"/></g><circle cx=\"32\" cy=\"32\" r=\"13.8\" fill=\"url(#center)\" stroke=\"#825a35\" stroke-width=\"2\"/><circle cx=\"32\" cy=\"32\" r=\"10.8\" fill=\"none\" stroke=\"#fff8dd\" stroke-width=\"1.5\"/><path d=\"M25.8 32.4 30.1 36.7 38.8 27.5\" fill=\"none\" stroke=\"#256c65\" stroke-width=\"3.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>"},"sparkles":{"viewBox":"0 0 64 64","body":"<defs><linearGradient id=\"gold\" x1=\"0.16\" y1=\"0\" x2=\"0.85\" y2=\"1\"><stop stop-color=\"#fff6be\"/><stop offset=\".48\" stop-color=\"#ffc85c\"/><stop offset=\"1\" stop-color=\"#d98426\"/></linearGradient><linearGradient id=\"rose\" x1=\"0.16\" y1=\"0\" x2=\"0.85\" y2=\"1\"><stop stop-color=\"#ffe1f1\"/><stop offset=\".48\" stop-color=\"#f49ac5\"/><stop offset=\"1\" stop-color=\"#bd5d9b\"/></linearGradient><linearGradient id=\"teal\" x1=\"0.16\" y1=\"0\" x2=\"0.85\" y2=\"1\"><stop stop-color=\"#c6fff0\"/><stop offset=\".48\" stop-color=\"#57d2c1\"/><stop offset=\"1\" stop-color=\"#258f9a\"/></linearGradient></defs><path d=\"M23 16 Q27.14 30.4 41 34 Q27.14 37.6 23 52 Q18.86 37.6 5 34 Q18.86 30.4 23 16Z\" fill=\"url(#gold)\" stroke=\"#97511c\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" /><path d=\"M23 22.84 L19.76 32.2\" fill=\"none\" stroke=\"#fff9e1\" stroke-width=\"1.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" opacity=\"0.9\"/><path d=\"M46 4 Q48.53 12.8 57 15 Q48.53 17.2 46 26 Q43.47 17.2 35 15 Q43.47 12.8 46 4Z\" fill=\"url(#teal)\" stroke=\"#206875\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" /><path d=\"M46 8.18 L44.02 13.9\" fill=\"none\" stroke=\"#fff9e1\" stroke-width=\"1.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" opacity=\"0.9\"/><path d=\"M49 37 Q51.07 44.2 58 46 Q51.07 47.8 49 55 Q46.93 47.8 40 46 Q46.93 44.2 49 37Z\" fill=\"url(#rose)\" stroke=\"#783c75\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" /><path d=\"M49 40.42 L47.38 45.1\" fill=\"none\" stroke=\"#fff9e1\" stroke-width=\"1.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" opacity=\"0.9\"/><ellipse cx=\"8\" cy=\"12\" rx=\"2.5\" ry=\"2.5\" fill=\"url(#gold)\" stroke=\"#97511c\" stroke-width=\"1.1\" />"},"party":{"viewBox":"0 0 64 64","body":"<defs><linearGradient id=\"gold\" x1=\"0.16\" y1=\"0\" x2=\"0.85\" y2=\"1\"><stop stop-color=\"#fff6be\"/><stop offset=\".48\" stop-color=\"#ffc85c\"/><stop offset=\"1\" stop-color=\"#d98426\"/></linearGradient><linearGradient id=\"teal\" x1=\"0.16\" y1=\"0\" x2=\"0.85\" y2=\"1\"><stop stop-color=\"#c6fff0\"/><stop offset=\".48\" stop-color=\"#57d2c1\"/><stop offset=\"1\" stop-color=\"#258f9a\"/></linearGradient><linearGradient id=\"blue\" x1=\"0.16\" y1=\"0\" x2=\"0.85\" y2=\"1\"><stop stop-color=\"#d4f5ff\"/><stop offset=\".48\" stop-color=\"#72c9f5\"/><stop offset=\"1\" stop-color=\"#3477bd\"/></linearGradient><linearGradient id=\"purple\" x1=\"0.16\" y1=\"0\" x2=\"0.85\" y2=\"1\"><stop stop-color=\"#ede2ff\"/><stop offset=\".48\" stop-color=\"#b59af1\"/><stop offset=\"1\" stop-color=\"#7656ba\"/></linearGradient></defs><path d=\"M11 54L24 23Q28 18 33 23L45 39Q48 44 42 46L11 59Q6 61 11 54Z\" fill=\"url(#purple)\" stroke=\"#49357f\" stroke-width=\"2.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" /><path d=\"M15 45L30 48 22 52 12 51Z\" fill=\"#ffce66\" stroke=\"#a15f36\" stroke-width=\"1.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" /><path d=\"M20 34L40 42 33 46 17 40Z\" fill=\"#ffce66\" stroke=\"#a15f36\" stroke-width=\"1.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" /><ellipse cx=\"34\" cy=\"32\" rx=\"12\" ry=\"5\" fill=\"url(#gold)\" stroke=\"#97511c\" stroke-width=\"2\" transform=\"rotate(50 34 32)\"/><path d=\"M34 18Q39 3 50 9Q57 14 46 22\" fill=\"none\" stroke=\"#319a9a\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" opacity=\"1\"/><path d=\"M41 30Q55 23 58 34\" fill=\"none\" stroke=\"#d65b8d\" stroke-width=\"3.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" opacity=\"1\"/><path d=\"M23 3 Q24.61 8.6 30 10 Q24.61 11.4 23 17 Q21.39 11.4 16 10 Q21.39 8.6 23 3Z\" fill=\"url(#gold)\" stroke=\"#97511c\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" /><path d=\"M23 5.66 L21.74 9.3\" fill=\"none\" stroke=\"#fff9e1\" stroke-width=\"1.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" opacity=\"0.9\"/><path d=\"M55 6 Q56.38 10.8 61 12 Q56.38 13.2 55 18 Q53.62 13.2 49 12 Q53.62 10.8 55 6Z\" fill=\"url(#blue)\" stroke=\"#244e80\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" /><path d=\"M55 8.280000000000001 L53.92 11.4\" fill=\"none\" stroke=\"#fff9e1\" stroke-width=\"1.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" opacity=\"0.9\"/><ellipse cx=\"53\" cy=\"49\" rx=\"3\" ry=\"3\" fill=\"url(#teal)\" stroke=\"#206875\" stroke-width=\"1.2\" />"},"gem":{"viewBox":"0 0 64 64","body":"<defs><linearGradient id=\"blue\" x1=\"0.16\" y1=\"0\" x2=\"0.85\" y2=\"1\"><stop stop-color=\"#d4f5ff\"/><stop offset=\".48\" stop-color=\"#72c9f5\"/><stop offset=\"1\" stop-color=\"#3477bd\"/></linearGradient><linearGradient id=\"cream\" x1=\"0.16\" y1=\"0\" x2=\"0.85\" y2=\"1\"><stop stop-color=\"#ffffff\"/><stop offset=\".48\" stop-color=\"#fff1cf\"/><stop offset=\"1\" stop-color=\"#e4bd91\"/></linearGradient></defs><path d=\"M13 9H51L61 25 32 59 3 25Z\" fill=\"url(#blue)\" stroke=\"#244e80\" stroke-width=\"2.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" /><path d=\"M13 9L23 25 3 25Z\" fill=\"#a7f0ff\" stroke=\"#387eaa\" stroke-width=\"1.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" /><path d=\"M51 9L41 25H61Z\" fill=\"#7eb9f4\" stroke=\"#387eaa\" stroke-width=\"1.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" /><path d=\"M23 25L32 59 41 25Z\" fill=\"#a4e4ff\" stroke=\"#387eaa\" stroke-width=\"1.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" /><path d=\"M13 9L23 25 32 9 41 25 51 9\" fill=\"none\" stroke=\"#e5fcff\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" /><path d=\"M9 24H53\" fill=\"none\" stroke=\"#fff9e1\" stroke-width=\"2.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" opacity=\"0.9\"/><path d=\"M48 4 Q49.84 10.4 56 12 Q49.84 13.6 48 20 Q46.16 13.6 40 12 Q46.16 10.4 48 4Z\" fill=\"url(#cream)\" stroke=\"#9a6b57\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" /><path d=\"M48 7.04 L46.56 11.2\" fill=\"none\" stroke=\"#fff9e1\" stroke-width=\"1.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" opacity=\"0.9\"/>"},"heart":{"viewBox":"0 0 64 64","body":"<defs><linearGradient id=\"gold\" x1=\"0.16\" y1=\"0\" x2=\"0.85\" y2=\"1\"><stop stop-color=\"#fff6be\"/><stop offset=\".48\" stop-color=\"#ffc85c\"/><stop offset=\"1\" stop-color=\"#d98426\"/></linearGradient><linearGradient id=\"cream\" x1=\"0.16\" y1=\"0\" x2=\"0.85\" y2=\"1\"><stop stop-color=\"#ffffff\"/><stop offset=\".48\" stop-color=\"#fff1cf\"/><stop offset=\"1\" stop-color=\"#e4bd91\"/></linearGradient></defs><path d=\"M32 16 C23 2 5 8 5 24 C5 39 24 53 32 59 C40 53 59 39 59 24 C59 8 41 2 32 16Z\" fill=\"url(#gold)\" stroke=\"#97511c\" stroke-width=\"2.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" /><path d=\"M12 25Q10 14 23 14\" fill=\"none\" stroke=\"#fff9e1\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" opacity=\"0.9\"/><path d=\"M32 53Q45 45 51 36\" fill=\"none\" stroke=\"#dd842c\" stroke-width=\"2.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" opacity=\".65\"/><path d=\"M48 14 Q49.38 18.8 54 20 Q49.38 21.2 48 26 Q46.62 21.2 42 20 Q46.62 18.8 48 14Z\" fill=\"url(#cream)\" stroke=\"#9a6b57\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" /><path d=\"M48 16.28 L46.92 19.4\" fill=\"none\" stroke=\"#fff9e1\" stroke-width=\"1.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" opacity=\"0.9\"/>"}};

  var STAMP_ART = { star: 'star', regroup: 'regroup',
    hundred: 'hundred', power: 'power', transfer: 'transfer',
    chest: 'chest', shell: 'shell', pattern: 'pattern' };

  var instance = 0;
  function svgFor(name, className) {
    var art = ART[name];
    if (!art) return '';
    instance++;
    var suffix = '-cf' + instance;
    var body = art.body
      .replace(/id="([^"]+)"/g, 'id="$1' + suffix + '"')
      .replace(/url\(#([^)]+)\)/g, 'url(#$1' + suffix + ')')
      .replace(/href="#([^"]+)"/g, 'href="#$1' + suffix + '"');
    return '<svg class="' + (className || '') + '" viewBox="' +
      art.viewBox + '" aria-hidden="true" focusable="false">' +
      body + '</svg>';
  }
  function stampSvg(stamp, className) {
    return svgFor(STAMP_ART[stamp] || 'star', className);
  }

  /* Sink resolution (Phase B, 2026-12-25): achievement.stamp and
   * pattern core entries are concatenated into data-stamp
   * attributes and the screen-reader label by the builders below,
   * so they are resolved through STAMP_ART at the sink itself —
   * a known stamp passes through unchanged, an unknown stamp
   * resolves to 'star' where a stamp must be named and is dropped
   * from pattern cores. No caller-supplied string reaches the
   * markup unresolved. */
  function resolveStamp(stamp) {
    return STAMP_ART[stamp] ? stamp : 'star';
  }
  function resolveCore(core) {
    if (!Array.isArray(core)) return [];
    return core.filter(function (s) { return !!STAMP_ART[s]; });
  }

  /* The label is a nonvisible screen-reader description only:
   * celebrations are entirely nonverbal on screen, so this text
   * is rendered in a visually-hidden span (see .qc-fallback-label
   * in quest-celebration.css) inside the role="status" stage,
   * where assistive technology still announces it. It is never
   * displayed to the child. */
  function labelFor(achievement) {
    if (achievement && achievement.completion) return 'Pattern complete!';
    if (achievement && achievement.discovery) return 'Pattern discovered!';
    if (achievement && achievement.stamp && STAMP_ART[achievement.stamp]) {
      return 'You earned a ' + achievement.stamp + ' stamp!';
    }
    return 'You did it!';
  }

  function tokenHtml(stamp, delay) {
    return '<span class="qc-fallback-token" data-stamp="' +
      resolveStamp(stamp) +
      '" style="animation-delay:' + delay + 's">' +
      stampSvg(stamp, 'qc-fallback-icon') + '</span>';
  }

  /* Build (but do not insert) the fallback stage element. */
  function build(doc, opts) {
    opts = opts || {};
    var achievement = opts.achievement || null;
    var pattern = achievement &&
      (achievement.completion || achievement.discovery);
    var subject = pattern &&
      (achievement.completion || achievement.discovery);
    var el = doc.createElement('div');
    /* Sink resolution first: only STAMP_ART-known stamps and core
     * entries are named anywhere in this element (dataset, data-stamp
     * attributes, label). An unknown stamp names nothing. */
    var stamp = achievement && STAMP_ART[achievement.stamp]
      ? achievement.stamp : null;
    var core = resolveCore(subject && subject.core);
    var wide = false;
    if (pattern) {
      var coreLen = core.length;
      wide = (achievement.completion ? 3 : 2) * coreLen +
        (achievement.completion ? 1 : 0) + (stamp ? 1 : 0) > 6;
    }
    el.className = 'qc-stage qc-static-fallback qc-fallback-celebration' +
      ' qc-theme-' + ((opts.theme === 'mermaids' || opts.theme === 'cars')
        ? opts.theme
        : (root.ThemeRuntime && root.ThemeRuntime.theme()) || 'cars') +
      (wide ? ' qc-fallback-wide' : '') +
      (opts.still ? ' qc-fallback-still qc-still' : '');
    el.setAttribute('role', 'status');
    el.dataset.fallbackCelebration = 'true';
    if (stamp) {
      el.dataset.achievementStamp = stamp;
    }
    var html = '<span class="qc-fallback-art">';
    if (pattern) {
      el.dataset.patternPhase = achievement.completion
        ? 'completion' : 'discovery';
      el.dataset.achievementCore = core.join(',');
      if (stamp) {
        html += '<span class="qc-fallback-stamp" data-stamp="' +
          stamp + '">' +
          stampSvg(stamp, 'qc-fallback-icon') + '</span>';
      }
      var reps = achievement.completion ? 3 : 2;
      for (var u = 0; u < reps; u++) {
        html += '<span class="qc-fallback-unit">';
        for (var i = 0; i < core.length; i++) {
          html += tokenHtml(core[i], (u * 0.45 + i * 0.12).toFixed(2));
        }
        html += '</span>';
      }
      if (achievement.completion) {
        html += '<span class="qc-fallback-plus" aria-hidden="true">+</span>' +
          tokenHtml('pattern', '1.50');
      }
    } else if (stamp) {
      html += '<span class="qc-fallback-accent">' +
        svgFor('sparkles', 'qc-fallback-icon') + '</span>' +
        '<span class="qc-fallback-stamp" data-stamp="' +
        stamp + '">' +
        stampSvg(stamp, 'qc-fallback-icon') + '</span>' +
        '<span class="qc-fallback-accent">' +
        svgFor('party', 'qc-fallback-icon') + '</span>';
    } else {
      /* Neutral celebration: no stamp is claimed or implied. */
      el.dataset.achievementStamp = '';
      html += '<span class="qc-fallback-accent">' +
        svgFor('sparkles', 'qc-fallback-icon') + '</span>' +
        '<span class="qc-fallback-stamp qc-fallback-neutral">' +
        svgFor('star', 'qc-fallback-icon') + '</span>' +
        '<span class="qc-fallback-accent">' +
        svgFor('heart', 'qc-fallback-icon') + '</span>';
    }
    html += '</span><span class="qc-fallback-label">' +
      labelFor(achievement) + '</span>';
    el.innerHTML = html;
    return el;
  }

  /* Insert the fallback in the established celebration location
   * and hold it for one foreground beat. The returned handle's
   * promise resolves 'fallback' after that beat, or 'cancelled'
   * if cancel() runs first; cancel() also removes the element.
   * Timers and the visibility listener belong to this handle
   * alone and are always released with it. */
  function present(doc, opts) {
    opts = opts || {};
    var win = doc.defaultView || root;
    var el = build(doc, opts);
    var banner = opts.banner;
    if (banner) {
      var anchor = opts.before || null;
      if (anchor && anchor.parentNode === banner) {
        banner.insertBefore(el, anchor);
      } else {
        banner.appendChild(el);
      }
    }
    /* If the celebration location sits outside the viewport,
     * the fallback rides in the established fixed in-view
     * position for its beat instead of playing unseen. */
    try {
      var rect = el.getBoundingClientRect();
      var viewH = win.innerHeight || 0;
      if (rect && rect.height > 0 && viewH &&
          (rect.bottom <= 0 || rect.top >= viewH)) {
        el.classList.add('qc-fallback-in-view');
      }
    } catch (e) {}
    var settled = false;
    var timer = null;
    var resolvePromise;
    var promise = new Promise(function (resolve) {
      resolvePromise = resolve;
    });
    function cleanup() {
      if (timer) { win.clearTimeout(timer); timer = null; }
      doc.removeEventListener('visibilitychange', onVisibility);
    }
    function finish(status) {
      if (settled) return;
      settled = true;
      cleanup();
      resolvePromise(status);
    }
    function startHold() {
      if (settled || doc.hidden) return;
      if (timer) win.clearTimeout(timer);
      timer = win.setTimeout(function () {
        timer = null;
        finish('fallback');
      }, opts.holdMs != null ? opts.holdMs : 500);
    }
    function onVisibility() {
      if (doc.hidden) {
        if (timer) { win.clearTimeout(timer); timer = null; }
      } else {
        startHold();
      }
    }
    doc.addEventListener('visibilitychange', onVisibility);
    startHold();
    return {
      element: el,
      promise: promise,
      cancel: function () {
        if (el.parentNode) el.parentNode.removeChild(el);
        finish('cancelled');
      }
    };
  }

  root.CelebrationFallback = {
    ART: ART,
    STAMP_ART: STAMP_ART,
    resolveStamp: resolveStamp,
    resolveCore: resolveCore,
    svgFor: svgFor,
    stampSvg: stampSvg,
    labelFor: labelFor,
    build: build,
    present: present
  };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = root.CelebrationFallback;
  }
})(typeof self !== 'undefined' ? self : this);
