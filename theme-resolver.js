/* Theme Resolver — the ONE first-paint theme resolution for every
 * page. The page assembler (scripts/assemble-pages.cjs) inlines this
 * file's bytes verbatim into each page's first-paint slot (the
 * <!--theme-resolver--> token); source pages carry no resolution
 * logic of their own, and no deferred script participates, so the
 * world is settled before anything can paint.
 *
 * The rules (theme-consistency redesign, 2027-01-01):
 *  - Parental Settings is the only source of truth for the world:
 *    this resolver reads config.theme from the parent configuration
 *    record (quest-config:<env>:default) and nothing else. It never
 *    reads ?theme=, never reads a stored session theme
 *    (aq-theme/cq-theme are dead), and never invents a world.
 *  - A valid configured world paints: window.__theme names it and
 *    <body data-theme> carries it for the palette hooks.
 *  - No answer (absent record, corrupt JSON, unknown world) means
 *    NO world is served: window.__theme is null, no data-theme is
 *    painted, and every page except the gate forwards to the gate
 *    (index.html), where the adult chooses a world in Parental
 *    Settings. "No answer" never means cars again.
 *  - The gate itself never forwards (it IS the destination); it
 *    reads window.__theme to decide whether Play may serve a world.
 *  - State-link entry marker: on /test/, a validated-shape state
 *    link (#v=1&kind=…&scenario=… / &shape=…) records the session
 *    entry marker exactly as the per-page scripts used to, so a
 *    direct state-link arrival is entered for this session; the
 *    receiving controller re-validates the fragment in full.
 *    The marker is session bookkeeping, never a theme input.
 */
try {
  var _p = 'default';
  window.__questProfile = _p;
  var _env = location.pathname.indexOf('/test/') !== -1 ? '/test/' : '/';
  var _theme = null;
  try {
    var _cfg = JSON.parse(localStorage.getItem(
      'quest-config:' + _env + ':' + _p) || 'null');
    if (_cfg && (_cfg.theme === 'cars' || _cfg.theme === 'mermaids')) {
      _theme = _cfg.theme;
    }
  } catch (e) {}
  window.__theme = _theme;
  if (_theme) {
    document.body.dataset.theme = _theme;
    /* First-paint symbol refs for the resolved world only, for
     * the startup surfaces that paint before any deferred script
     * (the bundles) can load. This table is part of the
     * resolver's declared vocabulary — the same confinement the
     * design gives the source-of-truth files — and the guard's
     * exception registry names it; every later surface consumes
     * the bundles by role instead. */
    window.__themeSyms = _theme === 'mermaids'
      ? { ones: '#mermaid-teal', tens: '#mermaid-pink', accent: '#mermaid-teal' }
      : { ones: '#car-blue', tens: '#car-gold', accent: '#car-gold' };
  } else {
    var _isGate = /(^|\/)index\.html$/.test(location.pathname) ||
      location.pathname.charAt(location.pathname.length - 1) === '/';
    if (!_isGate) {
      window.__themeForward = 'index.html';
      try { location.replace('index.html'); } catch (e) {}
    }
  }
  if (_env === '/test/' &&
      /^#v=1&kind=[a-z]+&(scenario|shape)=/.test(location.hash || '')) {
    try {
      sessionStorage.setItem('mathachoo:entered:' + _env, '1');
    } catch (e) {}
  }
} catch (e) {}
