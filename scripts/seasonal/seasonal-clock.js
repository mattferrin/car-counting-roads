/* Injected only into the test slice. Never change Date or gameplay clocks. */
(function () {
  'use strict';
  const key = 'mathachoo:/test/:seasonalOffsetMs';
  function valid(date) {
    return date.getFullYear() >= 1583 && date.getFullYear() <= 9998;
  }
  function now() {
    const real = Date.now();
    try {
      const raw = localStorage.getItem(key);
      if (/^-?\d+$/.test(raw) && Number.isSafeInteger(+raw)) {
        const date = new Date(real + Number(raw));
        if (valid(date)) return date;
      }
    } catch (_) {}
    return new Date(real);
  }
  window.seasonalNow = now;
  addEventListener('storage', event => {
    if (event.key === key || event.key === null) window.HolidayFX?.refresh();
  });
  const form = document.getElementById('seasonal-form');
  if (!form) return;
  const input = form.querySelector('input');
  const stamp = date => [date.getFullYear(), date.getMonth()+1, date.getDate(),
    date.getHours(), date.getMinutes(), date.getSeconds()]
    .map((n, i) => ['', '-', '-', 'T', ':', ':'][i] + String(n).padStart(2, '0')).join('');
  input.value = stamp(now());
  function render() {
    const date = now();
    const fx = window.HolidayFX;
    if (!fx) return;
    const { id, next, nextId } = fx.refresh();
    const year = date.getFullYear();
    const missing = SeasonalCalendar.unresolved(year);
    const coverage = 'Indian holidays ' + SeasonalCalendar.indianRange.join('–') + '. ';
    document.getElementById('coverage').textContent = coverage + (missing.length
      ? 'Omitted in ' + year + ' — ' + missing.join(', ') : 'All calendars available in ' + year + '.');
    document.getElementById('effective').textContent = date.toLocaleString();
    document.getElementById('scheduled').textContent = id;
    document.getElementById('decoration').textContent = fx.implemented(id) ? 'Pack available' : 'Default appearance';
    document.getElementById('transition').textContent = next + ' 00:00 → ' + nextId;
  }
  function save(reset) {
    const status = form.querySelector('[role=status]');
    const date = new Date(input.value);
    if (!reset && (!valid(date) || stamp(date) !== (input.value.length === 16 ? input.value + ':00' : input.value))) {
      status.textContent = 'Choose a valid local time.';
      return;
    }
    try {
      if (reset) localStorage.removeItem(key);
      else localStorage.setItem(key, String(date.getTime() - Date.now()));
      status.textContent = reset ? 'Using device time.' : 'Test clock applied.';
      input.value = stamp(now());
    } catch (_) { status.textContent = 'Could not save the clock setting.'; }
    render();
  }
  form.onsubmit = event => { event.preventDefault(); save(false); };
  form.querySelector('[type=button]').onclick = () => save(true);
  addEventListener('DOMContentLoaded', render);
  setInterval(render, 1000);
})();
