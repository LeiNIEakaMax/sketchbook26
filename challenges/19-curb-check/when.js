// When does a rule apply? Holidays and time windows are ported from ParkFreeTO's
// web/engine.js (MIT, see parkfree-to-LICENSE.txt).
//
// A rule's `w` object holds: w: [[days, from, to]] with days as a bit mask
// (Monday = 1 … Sunday = 64) and minutes of the day; md: [from, to] as MMDD;
// dom: [from, to] days of the month; m: months bit mask; dr: [from, to] ISO dates;
// xh: not on public holidays; hs: holidays count as Sunday.

const DAY = 1440;
const cache = new Map();

const nthWeekday = (y, m, weekday, n) =>
  new Date(y, m, 1 + ((weekday - new Date(y, m, 1).getDay() + 7) % 7) + 7 * (n - 1));

function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4,
    f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30,
    i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7,
    m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return new Date(y, Math.floor(n / 31) - 1, (n % 31) + 1);
}

const key = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

function holidays(y) {
  if (cache.has(y)) return cache.get(y);
  const observed = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + ({ 6: 2, 0: 1 }[d.getDay()] || 0));
  const good = easter(y); good.setDate(good.getDate() - 2);
  const victoria = new Date(y, 4, 24);
  while (victoria.getDay() !== 1) victoria.setDate(victoria.getDate() - 1);
  // Christmas and Boxing Day move together when they touch a weekend.
  const [xmas, boxing] = { 5: [25, 28], 6: [27, 28], 0: [26, 27] }[new Date(y, 11, 25).getDay()] || [25, 26];
  const set = new Set([
    observed(new Date(y, 0, 1)), nthWeekday(y, 1, 1, 3), good, victoria, observed(new Date(y, 6, 1)),
    nthWeekday(y, 7, 1, 1), nthWeekday(y, 8, 1, 1), nthWeekday(y, 9, 1, 2),
    new Date(y, 11, xmas), new Date(y, 11, boxing),
  ].map(key));
  cache.set(y, set);
  return set;
}
export const isHoliday = (d) => holidays(d.getFullYear()).has(key(d));

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const addMinutes = (d, n) => new Date(d.getTime() + n * 60000);
export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes());

// Is the rule in force on this date, whatever its days of the week and hours?
export function inSeason(rule, d) {
  const w = rule.w || {}, date = iso(d);
  if (rule.eff && date < rule.eff) return false;
  if (rule.exp && date > rule.exp) return false;
  if (w.dr && (date < w.dr[0] || date > w.dr[1])) return false;
  if (w.md) {
    const x = (d.getMonth() + 1) * 100 + d.getDate(), [a, b] = w.md;
    if (a <= b ? x < a || x > b : x < a && x > b) return false;
  }
  return true;
}
// The same, including the day of the month (alternate-side rules).
export function onDate(rule, d) {
  const w = rule.w || {};
  if (!inSeason(rule, d)) return false;
  if (w.m && !((w.m >> d.getMonth()) & 1)) return false;
  return !(w.dom && (d.getDate() < w.dom[0] || d.getDate() > w.dom[1]));
}
export function active(rule, d) {
  const w = rule.w || {};
  if (!onDate(rule, d)) return false;
  let day = (d.getDay() + 6) % 7;
  if (isHoliday(d)) { if (w.xh) return false; if (w.hs) day = 6; }
  const now = d.getHours() * 60 + d.getMinutes();
  return (w.w || [[127, 0, DAY]]).some(([days, from, to]) => ((days >> day) & 1) && now >= from && now < to);
}

// Hours typed in for a sign → windows. An end before the start runs past midnight.
export function hoursToWindows({ days, from, to }) {
  if (from === to) return [[days, 0, DAY]];
  if (from < to) return [[days, from, to]];
  const nextDay = ((days << 1) & 127) | (days >> 6);
  return [[days, from, DAY], ...(to > 0 ? [[nextDay, 0, to]] : [])];
}

const BANS = new Set(['NO_STOPPING', 'NO_STANDING', 'NO_PARKING', 'RESERVED', 'UNUSABLE']);
const DEFAULT_LIMIT = 180; // Toronto's general limit where nothing is posted

// Staying with the car booked: how long from now, is the meter on, what's next?
// `exempt` lifts meters and time limits (a permit sign covers the spot).
export function stay(rules, now, { exempt = false, noDefault = false } = {}) {
  const banned = rules.filter((r) => BANS.has(r.c) && active(r, now));
  const paid = exempt ? [] : rules.filter((r) => r.c === 'PAID');
  const limitAt = (d) => {
    if (exempt) return Infinity;
    const posted = rules.filter((r) => (r.c === 'FREE_LIMIT' || r.c === 'PAID') && r.mx && active(r, d)).map((r) => r.mx);
    return posted.length ? Math.min(...posted) : noDefault ? Infinity : DEFAULT_LIMIT;
  };
  const first = addMinutes(now, 15 - (now.getMinutes() % 15));
  first.setSeconds(0, 0);
  let next = null, meterFrom = null;
  const meterOn = paid.some((r) => active(r, now));
  for (let i = 0; i < 7 * 96 && !(next && (meterFrom || meterOn || !paid.length)); i++) {
    const at = addMinutes(first, i * 15);
    if (!next) {
      const rule = rules.find((r) => BANS.has(r.c) && active(r, at) && !banned.includes(r));
      if (rule) next = { at, rule };
    }
    if (!meterFrom && !meterOn && paid.some((r) => active(r, at))) meterFrom = at;
  }
  const untilNext = next ? Math.round((next.at - now) / 60000) : Infinity;
  return {
    banned: banned[0] || null,
    minutes: banned.length ? 0 : Math.min(limitAt(now), untilNext),
    meter: !paid.length ? 'none' : meterOn ? 'on' : 'off',
    meterFrom, next,
  };
}
