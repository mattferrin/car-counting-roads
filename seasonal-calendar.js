/* Civil dates only. UTC is an integer day numbering system here, never
 * the zone used to decide which day the player sees. */
(function (root) {
  'use strict';
  const priority = Object.freeze([
    'christmas', 'halloween', 'lunar-new-year', 'new-year', 'valentines',
    'diwali', 'holi', 'mid-autumn', 'carnival', 'thanksgiving', 'nowruz',
    'songkran', 'childrens-day', 'onam', 'tanabata', 'day-of-the-dead',
    'festa-junina', 'midsummer', 'st-patricks'
  ]);
  // One MMDD per festival in key order, indexed by Gregorian year.
  const india = {"first":2024,"rows":["032509151101","031409051020","030408261108","032209121029","031109011017","030108221105","032009091026","030908301114","032709161102","031609071022","030508281110","032409141030","031209031018","030208241107","032109101027","031109011115","032908211104","031809081024","030708291112","032609161101","031409051020","030308251108"]}; // generated IST dates
  const indianKeys = ['holi', 'onam', 'diwali'];
  const indianRange = Object.freeze([india.first, india.first + india.rows.length - 1]);
  function unresolved(y) {
    const missing = india.rows[y - india.first] ? [] : indianKeys.slice();
    if (y < 2000 || y >= 2000 + years.length) missing.push('lunar-new-year', 'mid-autumn');
    return missing;
  }
  const day = (y, m, d) => Date.UTC(y, m - 1, d) / 86400000;
  const civil = n => new Date(n * 86400000).toISOString().slice(0, 10);
  const weekday = (n, target) => n + (target + 7 - new Date(n * 86400000).getUTCDay()) % 7;

  // Gregorian computus (Meeus/Jones/Butcher).
  function easter(y) {
    const floor = Math.floor;
    const a = y % 19, b = floor(y / 100), c = y % 100;
    const f = floor((b + 8) / 25);
    const h = (19*a + b - floor(b/4) - floor((b-f+1)/3) + 15) % 30;
    const l = (32 + 2*(b%4) + 2*floor(c/4) - h - c%4) % 7;
    return day(y, 3, 22 + h + l - 7*floor((a + 11*h + 22*l)/451));
  }

  // Hong Kong Observatory month lengths, lunar years 2000–2099.
  // Low nibble = repeated month (0 if none). From bit 4 onward,
  // chronological months including the leap month, 1 = 30 days, 0 = 29.
  const years = [
    0x6930, 0x152b4, 0x52b0, 0xa5b0, 0x155a2, 0x56a0, 0x1b557, 0xba40, 0xb490, 0x1a935,
    0xa950, 0x52d0, 0xaad4, 0xab50, 0x15aa9, 0x5d20, 0xda50, 0x1d4a6, 0xd4a0, 0xc950,
    0x152e4, 0x5560, 0xab50, 0x15b22, 0x6d20, 0xea56, 0x7250, 0x64b0, 0xc975, 0xcab0,
    0x55a0, 0xad63, 0xb690, 0x1752b, 0xb520, 0xb250, 0x1a4b6, 0xa4b0, 0x4ab0, 0x55b5,
    0x5ad0, 0xb6a0, 0x1b522, 0xd920, 0x1d257, 0xd250, 0xa550, 0x14ad5, 0x4b60, 0x5b50,
    0xdaa3, 0xec90, 0x1e928, 0xe920, 0xd260, 0xa566, 0xa570, 0x5560, 0x6d54, 0x7550,
    0x7490, 0xe933, 0x6930, 0x152b7, 0x52b0, 0xa5b0, 0x155a5, 0x56a0, 0xb650, 0x174a4,
    0xb4a0, 0x1a958, 0xa950, 0x52d0, 0xaad6, 0xab50, 0x5aa0, 0xba54, 0xda50, 0xd4a0,
    0x1c953, 0xc960, 0x194e7, 0x5560, 0xab50, 0x15b25, 0x6d20, 0xea50, 0xe4a4, 0x68b0,
    0xc978, 0x4ab0, 0x55b0, 0xad66, 0xb6a0, 0x7520, 0x17254, 0xb450, 0xa8b0, 0x149b2  ];
  function lunar(year, month, date) {
    const index = year - 2000;
    if (index < 0 || index >= years.length) return null;
    let n = day(2000, 2, 5);
    for (let i = 0; i <= index; i++) {
      const leap = years[i] & 15;
      const count = i < index ? 12 + Number(!!leap)
        : month - 1 + Number(leap > 0 && leap < month);
      for (let j = 0; j < count; j++) n += 29 + ((years[i] >> (4+j)) & 1);
    }
    return n + date - 1;
  }

  function annual(y) {
    const events = [];
    function add(id, start, length = 1) {
      if (start !== null) events.push({ id, start, end: start + length - 1 });
    }
    const row = india.rows[y - india.first];
    if (row) indianKeys.forEach((id, i) => {
      const start = i * 4;
      add(id, day(y, Number(row.slice(start, start+2)), Number(row.slice(start+2, start+4))));
    });
    add('new-year', day(y, 1, 1));
    add('lunar-new-year', lunar(y, 1, 1));
    add('carnival', easter(y) - 47);
    add('valentines', day(y, 2, 14));
    add('st-patricks', day(y, 3, 17));
    add('nowruz', day(y, 3, 20));
    add('songkran', day(y, 4, 13), 3);
    add('childrens-day', day(y, 5, 5));
    add('midsummer', weekday(day(y, 6, 20), 6));
    add('festa-junina', day(y, 6, 24));
    add('tanabata', day(y, 8, 6), 3);
    add('mid-autumn', lunar(y, 8, 15));
    add('halloween', day(y, 10, 31));
    add('day-of-the-dead', day(y, 11, 1), 2);
    add('thanksgiving', weekday(day(y, 11, 22), 4));
    add('christmas', day(y, 12, 25));
    return events;
  }

  function select(events, today) {
    let best;
    for (const event of events) {
      if (event.end < today) continue;
      const date = Math.max(today, event.start);
      const previous = best ? Math.max(today, best.start) : Infinity;
      if (date < previous || (date === previous &&
          priority.indexOf(event.id) < priority.indexOf(best.id))) best = event;
    }
    return best;
  }

  function schedule(y, m, d) {
    const today = day(y, m, d);
    if (!Number.isInteger(y) || y < 1583 || y > 9998 ||
        !Number.isInteger(m) || !Number.isInteger(d) ||
        new Date(today * 86400000).getUTCMonth() !== m - 1 || d < 1)
      throw new RangeError('Invalid civil date');
    const events = [y-1, y, y+1].flatMap(annual);
    const current = select(events, today);
    let transition = current.end + 1;
    for (const event of events) {
      if (event.start > today && event.start < transition &&
          select(events, event.start).id !== current.id) transition = event.start;
    }
    return { id: current.id, start: civil(current.start), end: civil(current.end),
      next: civil(transition), nextId: select(events, transition).id };
  }
  const api = Object.freeze({ priority, indianRange, unresolved, annual, select, schedule, civil });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SeasonalCalendar = api;
})(globalThis);
