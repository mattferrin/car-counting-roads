/* Shared seasonal lifecycle. Downloaded scripts return inert data on their
 * own element. Only a still-current load may touch the registry or game. */
(function () {
  'use strict';
  if (!window.SeasonalCalendar || window.HolidayFX) return;
  const packs = new Map();
  for (const tag of document.querySelectorAll('meta[data-pack]')) {
    const { pack, kind, src, integrity } = tag.dataset;
    if (!packs.has(pack)) packs.set(pack, {});
    packs.get(pack)[kind] = { src, integrity };
  }
  const implemented = id => ['style', 'sprite', 'effects'].every(kind => packs.get(id)?.[kind]);
  /* The palette's settle signal (2026-12-31): the pattern step's
   * picker may only reveal once the seasonal lifecycle has SETTLED
   * for this page — a pack active, no pack due, or a load failed —
   * never while a pack is still loading, or the holiday row would
   * pop in above the core tray mid-visit. This loader is the only
   * writer of body[data-seasonal-state]; the pattern surface's
   * existing MutationObserver watches it beside data-holiday.
   * Same-value writes are skipped so the periodic wake below does
   * not churn renders. */
  function setSeasonalState(value) {
    if (document.body && document.body.dataset.seasonalState !== value)
      document.body.dataset.seasonalState = value;
  }
  const clock = () => window.seasonalNow ? window.seasonalNow() : new Date(Date.now());
  const calendar = date => SeasonalCalendar.schedule(date.getFullYear(), date.getMonth()+1, date.getDate());
  let current = null;
  let wake;

  function load(job, kind) {
    const asset = packs.get(job.id)[kind];
    const style = kind === 'style';
    const node = document.createElement(style ? 'link' : 'script');
    job.nodes.push(node);
    return new Promise((resolve, reject) => {
      node.onload = () => resolve(node);
      node.onerror = reject;
      node.integrity = asset.integrity;
      if (style) {
        node.rel = 'stylesheet';
        node.media = 'not all';
        node.href = asset.src;
      } else node.src = asset.src;
      document.head.appendChild(node);
    });
  }

  function clear(job) {
    clearTimeout(job.timeout);
    job.nodes.forEach(node => {
      node.onload = node.onerror = null;
      node.remove();
    });
    if (job.effects) job.effects.init(null);
    if (job.subset) LittleTreasures.unregister(job.subset);
  }

  async function activate(job) {
    function fail() {
      if (current !== job || job.status !== 'loading') return;
      job.status = 'failed';
      setSeasonalState('failed');
      clear(job);
    }
    job.timeout = setTimeout(fail, 15000);
    try {
      const [style, sprite, effects] = await Promise.all(
        ['style', 'sprite', 'effects'].map(kind => load(job, kind)));
      if (job !== current || job.status !== 'loading') return;
      if (calendar(clock()).id !== job.id) return refresh();
      const art = sprite.artwork;
      if (art?.id !== 'holiday-' + job.id || !art.names.length ||
          !effects.effects?.init || !window.LittleTreasures?.unregister) return fail();
      clearTimeout(job.timeout);
      job.subset = art.id;
      LittleTreasures.register(art.id, art.sprite, art.names);
      style.media = 'all';
      job.effects = effects.effects;
      if (!job.effects.init(job.id)) return fail();
      job.status = 'active';
      setSeasonalState('active');
    } catch (_) { fail(); }
  }

  function refresh(event) {
    const date = clock();
    const result = calendar(date);
    const id = implemented(result.id) && !document.getElementById('seasonal-form') ? result.id : null;
    // Reconnect is a fresh opportunity, even when the civil date did
    // not change. Never retry on the periodic clock check or replace
    // an in-flight or active pack.
    const retry = event?.type === 'online' && current?.status === 'failed';
    if (retry || id !== (current?.id || null)) {
      if (current) clear(current);
      current = id ? { id, nodes: [], status: 'loading' } : null;
      if (current) activate(current);
    }
    setSeasonalState(!current ? 'none' : current.status);
    // Recompute from civil midnight (23/25 hour days). Browsers have no
    // portable time-zone-change event, so bound foreground drift as well.
    const midnight = new Date(date);
    midnight.setHours(24, 0, 0, 0);
    clearTimeout(wake);
    wake = setTimeout(refresh, Math.max(1, Math.min(30000, midnight - date)));
    return result;
  }
  window.HolidayFX = { refresh, implemented, get status() { return current?.status || 'default'; } };
  for (const event of ['online', 'pageshow', 'focus', 'timechange', 'timezonechange'])
    window.addEventListener(event, refresh);
  for (const event of ['visibilitychange', 'resume']) document.addEventListener(event, refresh);
  refresh();
})();
