// npm test. Rules engine of challenge 19 (Curb Check), plus lookups in the real map data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { checkCurb, checkSigns, combine, rushHourGap, withSpot } from '../challenges/19-curb-check/rules.js';
import { active, hoursToWindows, isHoliday, stay } from '../challenges/19-curb-check/when.js';
import { middle, oppositeCurb, pickCurb, readTile, tileX, tileY } from '../challenges/19-curb-check/curbs.js';
import { zoneAt } from '../challenges/19-curb-check/zone.js';

const TUE = new Date(2026, 5, 9, 11, 0); // Tuesday, June 9
const sign = (type, more = {}) => ({ type, covers: 'yes', hours: null, ...more });
const ctx = (more = {}) => ({ now: TUE, zone: 'in', scarborough: false, ...more });
const verdict = (signs, more) => checkSigns(signs, ctx(more)).verdict;
const WEEKDAYS = 31;

test('allowed: Except by Permit, alone and combined', () => {
  assert.equal(verdict([sign('permit')]), 'safe');
  assert.equal(verdict([sign('permit'), sign('payDisplay')]), 'safe');
  for (const minutes of [30, 60, 120]) assert.equal(verdict([sign('permit'), sign('timeLimit', { minutes })]), 'safe');
  assert.equal(verdict([sign('permit'), sign('h12')]), 'safe');
  assert.equal(verdict([sign('permit'), sign('payDisplay'), sign('timeLimit', { minutes: 60 })]), 'safe');
});

test('permit + Pay & Display needs no meter payment and no time limit', () => {
  const r = checkSigns([sign('permit'), sign('payDisplay'), sign('timeLimit', { minutes: 60 })], ctx());
  assert.equal(r.stay.meter, 'none');
  assert.equal(r.stay.minutes, Infinity);
});

test('strict bans win over a permit sign, in any order', () => {
  for (const ban of ['noStopping', 'noStanding', 'noParking', 'reserved', 'temporary']) {
    assert.equal(verdict([sign(ban)]), 'stop', ban);
    assert.equal(verdict([sign('permit'), sign(ban)]), 'stop', `permit + ${ban}`);
    assert.equal(verdict([sign(ban), sign('permit'), sign('payDisplay')]), 'stop', `${ban} + permit + pay`);
    assert.equal(verdict([sign(ban)], { scarborough: true }), 'stop', `${ban} in Scarborough`);
  }
});

test('a rush-hour ban counts outside rush hour too', () => {
  const rush = sign('noStopping', { hours: { days: WEEKDAYS, from: 960, to: 1080 } });
  for (const now of [new Date(2026, 6, 8, 17, 10), new Date(2026, 6, 7, 18, 44), new Date(2026, 6, 8, 12, 0), new Date(2026, 6, 11, 12, 0)]) {
    assert.equal(verdict([sign('permit'), rush], { now }), 'stop', String(now));
  }
});

test('paid parking and time limits without a permit sign', () => {
  assert.equal(verdict([sign('payDisplay')]), 'stop');
  assert.equal(verdict([sign('timeLimit', { minutes: 120 })]), 'stop');
  assert.equal(verdict([sign('payDisplay')], { scarborough: true }), 'stop');
});

test('south-west Scarborough: 12H, limits of an hour or more, unsigned streets', () => {
  assert.equal(verdict([sign('h12')], { scarborough: true }), 'safe');
  assert.equal(verdict([sign('h12')]), 'stop');
  assert.equal(verdict([sign('timeLimit', { minutes: 60 })], { scarborough: true }), 'safe');
  assert.equal(verdict([sign('timeLimit', { minutes: 30 })], { scarborough: true }), 'stop');
  assert.equal(verdict([sign('h12'), sign('payDisplay')], { scarborough: true }), 'stop');
  assert.equal(verdict([sign('none')], { scarborough: true }), 'safe');
  assert.equal(verdict([sign('none')]), 'caution');
});

test('verdicts that rest on an unconfirmed reading say so', () => {
  assert.equal(checkSigns([sign('none')], ctx()).toTest.length, 1);
  assert.equal(checkSigns([sign('h12')], ctx({ scarborough: true })).toTest.length, 1);
  assert.equal(checkSigns([sign('permit')], ctx()).toTest.length, 0);
});

test('alternate-side parking follows the date', () => {
  const alt = (half) => [sign('permit'), sign('altSide', { half })];
  const on = (m, d) => ({ now: new Date(2026, m - 1, d, 12) });
  assert.equal(verdict(alt('first'), on(6, 9)), 'stop');
  assert.equal(verdict(alt('second'), on(6, 9)), 'safe');
  assert.equal(verdict(alt('second'), on(6, 20)), 'stop');
  assert.equal(verdict(alt('first'), on(6, 20)), 'safe');
  assert.equal(verdict(alt('second'), on(6, 15)), 'caution', 'switches at midnight');
  assert.equal(verdict(alt('first'), on(6, 30)), 'caution', 'switches at midnight');
  assert.equal(verdict(alt(undefined), on(6, 9)), 'caution', 'half not picked');
  assert.equal(verdict([sign('altSide', { half: 'second' })], on(6, 9)), 'caution', 'no permit sign');
});

test('alternate-side season is Mar 31 to Nov 30', () => {
  const alt = (half) => [sign('permit'), sign('altSide', { half })];
  const on = (m, d) => ({ now: new Date(2026, m - 1, d, 12) });
  assert.equal(verdict(alt('second'), on(3, 31)), 'stop');
  assert.equal(verdict(alt('second'), on(11, 30)), 'stop');
  assert.equal(verdict(alt('first'), on(12, 1)), 'safe');
  assert.equal(verdict(alt('second'), on(12, 28)), 'safe');
  assert.equal(verdict(alt('second'), on(3, 29)), 'safe');
  assert.equal(verdict(alt('second'), on(3, 30)), 'caution', 'season starts tomorrow');
});

test('arrows and the FLEX Zone have to be confirmed for Safe', () => {
  assert.equal(verdict([sign('permit', { covers: 'unsure' })]), 'caution');
  assert.equal(verdict([sign('permit')], { zone: 'unknown' }), 'caution');
  assert.equal(verdict([sign('noStopping', { covers: 'unsure' })]), 'stop');
  assert.equal(verdict([sign('permit'), sign('noStopping', { covers: 'no' })]), 'safe');
  assert.equal(verdict([sign('noStopping', { covers: 'no' })]), 'caution');
  assert.equal(verdict([sign('noStopping', { covers: 'no' })], { scarborough: true }), 'caution');
});

test('nothing picked gives no verdict', () => assert.equal(checkSigns([], ctx()), null));

test('temporary stay: limit, meter and next restriction', () => {
  const rush = sign('noStopping', { hours: { days: WEEKDAYS, from: 960, to: 1080 } });
  const pay = sign('payDisplay', { hours: { days: 127, from: 480, to: 1260 } });
  const s = checkSigns([rush, pay], ctx({ now: new Date(2026, 5, 9, 15, 0) })).stay;
  assert.equal(s.minutes, 60);
  assert.equal(s.meter, 'on');
  assert.deepEqual(s.next.at, new Date(2026, 5, 9, 16, 0));
  assert.equal(checkSigns([rush], ctx({ now: new Date(2026, 5, 9, 16, 30) })).stay.minutes, 0);
  assert.equal(checkSigns([sign('none')], ctx()).stay.minutes, 180);
  assert.deepEqual(stay([{ c: 'PAID', w: { w: [[127, 540, 1260]] } }], new Date(2026, 5, 9, 7, 5)).meterFrom, new Date(2026, 5, 9, 9, 0));
});

test('time windows: past midnight and public holidays', () => {
  const night = { w: { w: hoursToWindows({ days: 64, from: 1320, to: 420 }) } }; // Sunday 10 p.m. to 7 a.m.
  assert.ok(active(night, new Date(2026, 5, 7, 23)));
  assert.ok(active(night, new Date(2026, 5, 8, 6)));
  assert.ok(!active(night, new Date(2026, 5, 7, 6)));
  assert.ok(isHoliday(new Date(2026, 6, 1)) && isHoliday(new Date(2026, 11, 28)) && !isHoliday(new Date(2026, 11, 29)));
  assert.ok(isHoliday(new Date(2026, 3, 3)), 'Good Friday');
  assert.ok(!active({ w: { w: [[31, 960, 1080]], xh: 1 } }, new Date(2026, 6, 1, 17)));
});

test('map data alone never says Safe', () => {
  const permit = { c: 'PERMIT', s: 'Permit', w: { w: [[127, 1, 420]] } };
  const paid = { c: 'PAID', s: 'Paid parking', mx: 180, w: { w: [[127, 480, 1260]] } };
  assert.equal(checkCurb([], ctx()).verdict, 'caution');
  assert.equal(checkCurb([], ctx({ scarborough: true })).verdict, 'caution');
  assert.equal(checkCurb([permit], ctx()).verdict, 'caution');
  assert.equal(checkCurb([permit, paid], ctx()).verdict, 'caution');
  assert.equal(checkCurb([paid], ctx()).verdict, 'stop');
  assert.equal(checkCurb([permit, { c: 'NO_STOPPING', w: { w: [[31, 960, 1080]] } }], ctx()).verdict, 'stop');
  assert.equal(checkCurb([{ c: 'UNKNOWN', s: 'No Stopping (Sched. XIV)', w: {} }], ctx()).verdict, 'stop');
});

test('seasonal curb rules count only around their season', () => {
  const winter = { c: 'NO_PARKING', k: 'seasonal', w: { w: [[127, 120, 360]], md: [1201, 331] } };
  assert.equal(checkCurb([winter], ctx()).verdict, 'caution');
  assert.equal(checkCurb([winter], ctx({ now: new Date(2026, 11, 28, 12) })).verdict, 'stop');
  assert.equal(checkCurb([winter], ctx({ now: new Date(2026, 10, 29, 12) })).verdict, 'stop', 'starts in 2 days');
});

test('a ban in the data that the driver missed turns Safe into Caution', () => {
  const safe = checkSigns([sign('permit')], ctx());
  const banned = checkCurb([{ c: 'NO_STOPPING', s: 'No Stopping', w: {} }], ctx());
  assert.equal(combine(safe, banned).verdict, 'caution');
  assert.ok(combine(safe, banned).stay.banned, 'the short-stay facts follow the data too');
  assert.equal(combine(safe, checkCurb([], ctx())).verdict, 'safe');
  assert.equal(combine(null, banned).verdict, 'stop');
  assert.equal(combine(checkSigns([sign('noStopping')], ctx()), checkCurb([], ctx())).verdict, 'stop');
});

// --- the real map data
const curbsAt = async (point) => {
  const name = `${tileX(point[0])}/${tileY(point[1])}`;
  return readTile(name, JSON.parse(await readFile(new URL(`../challenges/19-curb-check/data/tiles/${name}.json`, import.meta.url))));
};
const withoutFixes = (curb) => curb.rules.filter((r) => r.k !== 'correction' && r.k !== 'unplaced');

test('Queen St E, south side by Laing St: Do Not End at any hour', async () => {
  const curbs = await curbsAt([-79.32703, 43.66384]);
  for (const point of [[-79.32703, 43.66384], [-79.32677, 43.6639]]) {
    const curb = pickCurb(point, curbs);
    assert.deepEqual([curb.street, curb.compass], ['Queen Street East', 'south']);
    for (const now of [new Date(2026, 6, 8, 17, 10), new Date(2026, 6, 7, 18, 44), new Date(2026, 6, 8, 12), new Date(2026, 11, 7, 12)]) {
      assert.equal(checkCurb(curb.rules, ctx({ now })).verdict, 'stop');
    }
    assert.ok(rushHourGap(curb.rules));
    assert.equal(checkCurb(withoutFixes(curb), ctx()).verdict, 'stop', 'the gap in meter hours is enough');
    assert.equal(combine(checkSigns([sign('permit'), sign('payDisplay')], ctx()), checkCurb(curb.rules, ctx())).verdict, 'caution');
    assert.equal(oppositeCurb(curb, curbs).compass, 'north');
  }
});

test('Henry Lane Terrace: Do Not End on both sides', async () => {
  const curbs = await curbsAt([-79.36987, 43.64772]);
  const curb = pickCurb([-79.36987, 43.64772], curbs);
  assert.equal(curb.street, 'Henry Lane Terrace');
  for (const now of [new Date(2026, 2, 9, 9, 37), new Date(2026, 2, 8, 19, 30)]) {
    assert.equal(checkCurb(curb.rules, ctx({ now })).verdict, 'stop');
    assert.equal(checkCurb(oppositeCurb(curb, curbs).rules, ctx({ now })).verdict, 'stop');
  }
});

test('a tap far from any street picks nothing', async () => {
  assert.equal(pickCurb([-79.32703, 43.6], await curbsAt([-79.32703, 43.66384])), null);
});

test('FLEX Zone: outside it is always Do Not End', async () => {
  const { polygons } = JSON.parse(await readFile(new URL('../challenges/19-curb-check/flex-zone.json', import.meta.url)));
  assert.equal(zoneAt([-79.32703, 43.66384], polygons), 'in');
  assert.equal(zoneAt([-79.28, 43.6935], polygons), 'in', 'south-west Scarborough');
  assert.equal(zoneAt([-79.3832, 43.6532], polygons), 'out', 'City Hall');
  assert.equal(zoneAt([-79.4637, 43.6465], polygons), 'out', 'High Park');
  assert.equal(zoneAt(polygons[0][0][0], polygons), 'edge');
  const hole = polygons[0][1]; // a small block inside the zone that isn't part of it
  assert.notEqual(zoneAt([(hole[0][0] + hole[1][0] + hole[2][0]) / 3, (hole[0][1] + hole[1][1] + hole[2][1]) / 3], polygons), 'in');
  assert.equal(verdict([sign('permit')], { zone: 'out' }), 'stop');
  assert.equal(checkCurb([], ctx({ zone: 'out' })).verdict, 'stop');
});

test('green needs a reason: signs that add up to Safe, or parked here without a ticket', () => {
  const permitCurb = checkCurb([{ c: 'PERMIT', s: 'Permit', w: {} }], ctx());
  const bannedCurb = checkCurb([{ c: 'NO_STOPPING', s: 'No Stopping', w: { w: [[31, 960, 1080]] } }], ctx());
  const v = (spot, curb, more) => withSpot(spot, curb, ctx(more)).verdict;
  assert.equal(v(null, permitCurb), 'caution');
  assert.equal(v({ notes: 'Nice street' }, permitCurb), 'caution', 'notes or a photo prove nothing');
  assert.equal(v({ parkedOn: '2026-12-01' }, permitCurb), 'safe');
  assert.equal(v({ signs: [sign('permit')] }, permitCurb), 'safe');
  assert.equal(v({ signs: [sign('permit', { covers: 'unsure' })], parkedOn: '2026-12-01' }, permitCurb), 'caution');
  assert.equal(v({ parkedOn: '2026-12-01' }, bannedCurb), 'stop', 'tow zones need the sign check');
  assert.equal(v({ signs: [sign('permit')] }, bannedCurb), 'caution');
  assert.equal(v({ signs: [sign('permit')], overrule: true }, bannedCurb), 'safe');
  assert.equal(v({ signs: [sign('noStopping')], overrule: true }, bannedCurb), 'stop');
  assert.equal(v({ parkedOn: '2026-12-01' }, checkCurb([], ctx({ zone: 'out' })), { zone: 'out' }), 'stop');
});

test('a saved green spot is worked out again for today', () => {
  const alternates = { signs: [sign('permit'), sign('altSide', { half: 'first' })] };
  const on = (d) => ({ now: new Date(2026, 5, d, 12) });
  assert.equal(withSpot(alternates, checkCurb([], ctx(on(20))), ctx(on(20))).verdict, 'safe');
  assert.equal(withSpot(alternates, checkCurb([], ctx(on(9))), ctx(on(9))).verdict, 'stop');
  const rule = { c: 'NO_PARKING', w: { dom: [1, 15] } };
  assert.equal(withSpot({ parkedOn: '2026-05-20' }, checkCurb([rule], ctx(on(20))), ctx(on(20))).verdict, 'safe');
  assert.equal(withSpot({ parkedOn: '2026-05-20' }, checkCurb([rule], ctx(on(9))), ctx(on(9))).verdict, 'stop');
});

test('a curb is found again from the middle of its own line', async () => {
  for (const curb of (await curbsAt([-79.32703, 43.66384])).slice(0, 400)) assert.equal(pickCurb(middle(curb), [curb], 5), curb);
});
