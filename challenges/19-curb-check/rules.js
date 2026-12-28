// Can a one-way FLEX trip end here? Two checks with the same kind of answer:
//   checkSigns(signs, ctx)  what the driver reads on the pole
//   checkCurb(rules, ctx)   what the City's by-law data says about a curb
// combine() puts them together, and withSpot() adds what the driver saved for a curb.
// Pure functions, no DOM: see tests/.
//
// The car sits idle after a trip ends and any ticket goes to the last driver, so a
// ban counts at every hour of the week, not just now.
//
// ctx: { now: Date, zone: 'in' | 'out' | 'unknown', scarborough: bool }
//   scarborough = the area east of Victoria Park Ave where the City lifts the
//   3-hour rule and posted limits of an hour or more for FLEX cars.
import { addDays, hoursToWindows, inSeason, onDate, stay } from './when.js';

export const SAFE = 'safe', CAUTION = 'caution', STOP = 'stop';
const WORST = [SAFE, CAUTION, STOP];
const worse = (a, b) => (WORST.indexOf(a) >= WORST.indexOf(b) ? a : b);

const GUIDE = 'Communauto FLEX parking guide';
const CITY = 'City of Toronto, free-floating car-share program';
const FLEX_MAP = 'Communauto FLEX Zone map';
const OUTSIDE = 'This is outside the FLEX Zone. A FLEX trip can only end inside it.';

export const RISK = {
  tow: 'No Stopping and No Standing cars get towed. Expect a fine of up to $300 and about $600 for the tow.',
  idle: 'A ticket hours after you leave is still yours: the last driver pays until someone else takes the car.',
};
// Readings of the rules nobody has confirmed on the street yet. The card repeats them
// each time a verdict leans on one.
export const TO_TEST = {
  map: 'The map never says “Safe” by itself. Tell us if a curb it warned about turned out fine.',
  unsigned: 'Unsigned streets: Communauto’s guide says 3 hours at most. Check whether FLEX cars get tickets here overnight.',
  scarboroughUnsigned: 'The City lifts the 3-hour rule for FLEX in this area. Check that your first few stays here go without a ticket.',
  scarboroughLimit: 'The City lifts posted limits of an hour or more for FLEX in this area. Check that your first few stays here go without a ticket.',
};

export const SIGN_TYPES = {
  permit: { name: 'Except by Permit' },
  noStopping: { name: 'No Stopping' },
  noStanding: { name: 'No Standing' },
  noParking: { name: 'No Parking' },
  payDisplay: { name: 'Pay & Display' },
  timeLimit: { name: 'Time limit' },
  h12: { name: '12H' },
  altSide: { name: 'Alternate side' },
  reserved: { name: 'Reserved spot' },
  temporary: { name: 'Temporary sign' },
  none: { name: 'No signs at all' },
};

// Alternate-side parking runs from Mar 31 to Nov 30.
export const ALT_SEASON = [331, 1130];
const HALF = { first: [1, 15], second: [16, 31] };
const altRule = (half) => ({ c: 'NO_PARKING', s: 'Alternate-side parking', w: { md: ALT_SEASON, dom: HALF[half] } });
const halfName = (half) => (half === 'first' ? 'the 1st to the 15th' : 'the 16th to the end of the month');

const SIGN_CODE = { noStopping: 'NO_STOPPING', noStanding: 'NO_STANDING', noParking: 'NO_PARKING', reserved: 'RESERVED', temporary: 'NO_PARKING', payDisplay: 'PAID', timeLimit: 'FREE_LIMIT', h12: 'FREE_LIMIT' };
const minutesOf = (s) => (s.type === 'h12' ? 720 : s.type === 'timeLimit' ? s.minutes || 60 : undefined);
function asRule(sign) {
  if (sign.type === 'altSide') return sign.half ? altRule(sign.half) : null;
  const c = SIGN_CODE[sign.type];
  return c && { c, s: SIGN_TYPES[sign.type].name, mx: minutesOf(sign), w: sign.hours ? { w: hoursToWindows(sign.hours) } : {} };
}

// signs: [{ type, covers: 'yes' | 'no' | 'unsure', hours: null | { days, from, to },
//           minutes (timeLimit), half: 'first' | 'second' (altSide: when this side is banned) }]
export function checkSigns(signs, ctx) {
  if (!signs.length) return null;
  const { now, zone, scarborough } = ctx;
  const covering = signs.filter((s) => s.covers !== 'no' && s.type !== 'none');
  const has = (type) => covering.some((s) => s.type === type);
  const permit = has('permit');
  const why = [], toTest = [];
  let verdict = SAFE;
  const say = (v, text, source) => { verdict = worse(verdict, v); why.push({ verdict: v, text, source }); };

  if (zone === 'out') say(STOP, OUTSIDE, FLEX_MAP);

  // 1. Bans. Nothing on the pole can undo these.
  if (has('noStopping')) say(STOP, 'A No Stopping sign covers this spot. It rules out ending a trip at any hour, even next to a permit sign.', GUIDE);
  if (has('noStanding')) say(STOP, 'A No Standing sign covers this spot. It rules out ending a trip at any hour, even next to a permit sign.', GUIDE);
  if (has('reserved')) say(STOP, 'Accessible, private, fire-route, laneway and station-based spots are off limits for ending a FLEX trip.', GUIDE);
  if (has('temporary')) say(STOP, 'A temporary restriction is posted. You can’t leave a FLEX car here, even if parking is allowed when you arrive.', GUIDE);
  if (has('noParking')) say(STOP, 'A No Parking sign without “Except by Permit” covers this spot, and the car would still be here when its hours start.', GUIDE);

  // 2. Alternate-side parking depends on the date.
  const alt = covering.find((s) => s.type === 'altSide');
  if (alt) {
    const season = { w: { md: ALT_SEASON } };
    if (!inSeason(season, now) && !inSeason(season, addDays(now, 1))) {
      why.push({ verdict: SAFE, text: 'Alternate-side parking is off from Dec 1 to Mar 30, so that sign doesn’t apply today.', source: GUIDE });
    } else if (!alt.half) say(CAUTION, 'Pick the half of the month when parking is banned on your side.', 'Your sign');
    else if (onDate(altRule(alt.half), now)) say(STOP, `Parking on this side is banned from ${halfName(alt.half)}, which includes today.`, 'Your sign');
    else if (onDate(altRule(alt.half), addDays(now, 1))) say(CAUTION, 'You’re on the right side today, but it switches at midnight and the car may still be here.', 'Your sign');
    else why.push({ verdict: SAFE, text: `You’re on the right side today. This side is banned from ${halfName(alt.half)}.`, source: 'Your sign' });
  }

  // 3. What lets a trip end here?
  if (permit) {
    const others = [has('payDisplay') && 'no need to pay the meter', (has('timeLimit') || has('h12')) && 'the posted time limit doesn’t stop you'].filter(Boolean);
    say(SAFE, `“Except by Permit” covers this spot, so a FLEX trip can end here${others.length ? `: ${others.join(', and ')}` : ''}.`, GUIDE);
  } else {
    if (has('payDisplay')) say(STOP, 'Pay & Display without an “Except by Permit” sign. The meter runs out and the car gets a ticket.', GUIDE);
    for (const s of covering.filter((x) => x.type === 'timeLimit' || x.type === 'h12')) {
      const mins = minutesOf(s);
      if (!scarborough) say(STOP, `A ${duration(mins)} limit without an “Except by Permit” sign. The car would outstay it. If you’re in south-west Scarborough, switch that on below.`, GUIDE);
      else if (mins < 60) say(STOP, `Limits under an hour still apply to FLEX cars, and this one is ${duration(mins)}.`, CITY);
      else { say(SAFE, `FLEX cars are exempt from this ${duration(mins)} limit in south-west Scarborough.`, CITY); toTest.push(TO_TEST.scarboroughLimit); }
    }
    if (alt && covering.length === 1) say(CAUTION, 'Alternate-side parking on its own isn’t on the list of places a FLEX trip can end. Look for “Except by Permit”.', GUIDE);
    if (!covering.length) {
      if (signs.some((s) => s.type !== 'none')) say(CAUTION, 'None of these signs point at your spot. Check the next pole in both directions before treating it as unsigned.', 'Arrow check');
      else if (scarborough) { say(SAFE, 'An unsigned street in south-west Scarborough. FLEX cars are exempt from the 3-hour rule here.', CITY); toTest.push(TO_TEST.scarboroughUnsigned); }
      else { say(CAUTION, 'On unsigned streets the guide allows 3 hours at most, and the car could sit longer. Look for a street with “Except by Permit”.', GUIDE); toTest.push(TO_TEST.unsigned); }
    }
  }

  // 4. Things only the driver can confirm.
  if (verdict !== STOP && covering.some((s) => s.covers !== 'yes')) say(CAUTION, 'Check the arrows: does every sign you picked cover your spot?', 'Arrow check');
  if (verdict !== STOP && zone !== 'in') say(CAUTION, 'Check the Communauto app: are you inside the FLEX Zone? Then switch it on below.', FLEX_MAP);

  const bySeverity = why.sort((a, b) => WORST.indexOf(b.verdict) - WORST.indexOf(a.verdict));
  const notes = ['You’re the check here: this is only as good as the signs you picked. Look at the poles in front of and behind the car.'];
  if (!covering.length) notes.push('If two FLEX cars are already on this block, try another one.');
  notes.push(...SPOT_NOTES);
  return {
    verdict, source: 'signs', why: bySeverity, notes, toTest: verdict === STOP ? [] : toTest,
    risk: risks(verdict, has('noStopping') || has('noStanding')),
    stay: stay(covering.map(asRule).filter(Boolean), now, { exempt: permit, noDefault: scarborough }),
  };
}

const SPOT_NOTES = ['Keep 3 m from a hydrant, 9 m from an intersection and 60 cm from a driveway.'];
const risks = (verdict, tow) => (tow ? [RISK.tow, RISK.idle] : verdict === SAFE ? [] : [RISK.idle]);

export function duration(mins) {
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60), m = mins % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

const BAN = {
  NO_STOPPING: 'No Stopping applies on this curb. It rules out ending a trip at any hour, because the car stays behind.',
  NO_STANDING: 'No Standing applies on this curb. It rules out ending a trip at any hour, because the car stays behind.',
  NO_PARKING: 'No Parking applies on this curb at some hours, and the car would still be here.',
  RESERVED: 'This curb is reserved for other vehicles.',
};
const UNUSABLE = {
  hydrant: 'Too close to a fire hydrant.', intersection: 'Too close to an intersection.',
  railway: 'Too close to a railway crossing.', cafeto: 'A curb-lane café takes this space.',
};
// By-law rules whose hours or place couldn't be read are still a warning.
const unreadCode = (r) => (/no stopping/i.test(r.s) ? 'NO_STOPPING' : /no standing/i.test(r.s) ? 'NO_STANDING'
  : /no parking/i.test(r.s) ? 'NO_PARKING' : /paid/i.test(r.s) ? 'PAID' : /zone|stand|bus|car-share/i.test(r.s) ? 'RESERVED' : null);

// A weekday meter that switches off for the afternoon rush and back on after it
// nearly always means rush-hour No Stopping.
export function rushHourGap(rules) {
  const windows = rules.filter((r) => r.c === 'PAID').flatMap((r) => (r.w && r.w.w) || []);
  const on = (min) => windows.some(([days, from, to]) => days & 1 && min >= from && min < to);
  return on(15 * 60 + 15) && !on(17 * 60) && on(19 * 60);
}

export function checkCurb(input, ctx) {
  const { now, zone, scarborough } = ctx;
  // A seasonal rule counts if it starts within the next three days.
  const rules = input
    .map((r) => (r.c === 'UNKNOWN' && unreadCode(r) ? { ...r, c: unreadCode(r), unread: true } : r))
    .filter((r) => inSeason(r, now) || inSeason(r, addDays(now, 3)));
  const why = [];
  let verdict = CAUTION; // map data alone never clears a curb
  const say = (v, text, rule) => {
    verdict = worse(verdict, v);
    if (!why.some((x) => x.text === text && x.detail === (rule && rule.t))) why.push({ verdict: v, text, source: rule && rule.s, detail: rule && rule.t });
  };
  const of = (...codes) => rules.filter((r) => codes.includes(r.c));
  const permit = of('PERMIT', 'PERMIT_POSSIBLE')[0];

  if (zone === 'out') { say(STOP, OUTSIDE); why[0].source = FLEX_MAP; }
  for (const c of ['NO_STOPPING', 'NO_STANDING']) for (const r of of(c)) say(STOP, BAN[c], r);
  for (const r of of('NO_PARKING')) {
    const alternates = r.w && (r.w.dom || r.w.m);
    if (r.k === 'unplaced') say(STOP, 'The City lists No Parking on this block. The map data can’t tell exactly where it starts and ends.', r);
    else if (!alternates) say(STOP, BAN.NO_PARKING, r);
    else if (onDate(r, now)) say(STOP, 'Alternate-side parking bans this side today.', r);
    else say(CAUTION, 'Alternate-side parking: this side is open today but banned on other dates.', r);
  }
  for (const r of of('UNUSABLE')) say(STOP, UNUSABLE[r.k] || 'Parking isn’t allowed at this exact spot.', r);
  for (const r of of('RESERVED')) say(STOP, BAN.RESERVED, r);
  if (!of('NO_STOPPING').length && rushHourGap(rules)) {
    say(STOP, 'Rush-hour No Stopping is likely: the meters here switch off from 4 to 6 p.m. on weekdays.', of('PAID')[0]);
  }
  const paid = of('PAID')[0];
  if (paid && !permit) say(STOP, 'Paid parking, and no sign of permit parking on this street.', paid);
  else if (paid) say(CAUTION, 'Paid parking. You can only end a trip here if an “Except by Permit” sign is on the same pole.', paid);
  for (const r of of('FREE_LIMIT')) {
    if (permit || (scarborough && r.mx >= 60)) say(CAUTION, `A ${duration(r.mx)} limit is posted. ${scarborough ? 'FLEX cars are exempt from limits of an hour or more in this area.' : 'It’s only fine with an “Except by Permit” sign.'}`, r);
    else say(STOP, `A ${duration(r.mx)} limit, and no sign of permit parking. The car would outstay it.`, r);
  }
  if (permit) say(CAUTION, 'This looks like a permit street. Find the “Except by Permit” sign and check nothing else is posted.', permit);
  for (const r of of('UNKNOWN', 'NOT_CITY')) say(CAUTION, r.c === 'NOT_CITY' ? 'This road isn’t in the City’s parking by-laws. It may be private.' : 'The data has a gap here. Main roads like this usually have signs.', r);
  if (!rules.length) say(CAUTION, 'No rule found for this curb. That can mean an unsigned street, or a rule missing from the data.');

  const notes = ['About 1 in 8 by-law rules couldn’t be placed on the map, so a curb can look open when it isn’t.'];
  if (permit) notes.push('Permit streets and hours are estimates, partly from past tickets. The sign decides.');
  if (paid) notes.push('Paid parking is from the City’s March 2026 by-law.');
  notes.push('The map can’t see construction, film shoots, snow bans or missing signs.', ...SPOT_NOTES);
  const tow = of('NO_STOPPING', 'NO_STANDING').length > 0 || rushHourGap(rules);
  return {
    verdict, source: 'map', why: why.sort((a, b) => WORST.indexOf(b.verdict) - WORST.indexOf(a.verdict)), notes,
    toTest: [TO_TEST.map, ...(!rules.length && !scarborough ? [TO_TEST.unsigned] : [])],
    risk: risks(verdict, tow),
    stay: stay(rules, now, { noDefault: scarborough }),
    ban: verdict === STOP ? why[0] : null, tow, outside: zone === 'out',
    wrongSideToday: of('NO_PARKING').some((r) => r.w && (r.w.dom || r.w.m) && onDate(r, now)),
  };
}

// The signs win over the map, except that a ban in the by-laws which the driver didn't
// report turns "Safe" into "look again".
export function combine(signs, curb) {
  if (!signs) return curb;
  if (!curb || signs.verdict !== SAFE || !curb.ban) return signs;
  return {
    ...signs, verdict: CAUTION, risk: curb.risk, stay: curb.stay,
    why: [{ verdict: CAUTION, text: `Look again. The City’s data disagrees: ${lowerFirst(curb.ban.text)}`, source: curb.ban.source, detail: curb.ban.detail }, ...signs.why],
  };
}
const lowerFirst = (s) => (/^No (Stopping|Standing|Parking)/.test(s) ? s : s[0].toLowerCase() + s.slice(1));

// What the driver saved for this curb. Two things can turn it green: signs they picked
// that add up to Safe, or having ended a trip here before without a ticket. Everything is
// worked out again for today, so an alternate-side switch still counts.
export function withSpot(spot, curb, ctx) {
  if (!spot) return curb;
  if (spot.signs && spot.signs.length) {
    const signs = checkSigns(spot.signs, ctx);
    if (signs.verdict === SAFE && spot.overrule && curb.ban) {
      return { ...signs, why: [...signs.why, { verdict: CAUTION, text: `The City’s data disagrees, but you looked again and the sign isn’t there: ${lowerFirst(curb.ban.text)}`, source: curb.ban.source, detail: curb.ban.detail }] };
    }
    return combine(signs, curb);
  }
  if (!spot.parkedOn || curb.outside) return curb;
  if (curb.tow || curb.wrongSideToday) {
    const text = curb.tow ? 'You parked here before without a ticket, but that isn’t enough where cars get towed. Check the sign to clear it.'
      : 'You parked here before without a ticket, but alternate-side parking bans this side today.';
    return { ...curb, why: [...curb.why, { verdict: CAUTION, text }] };
  }
  return { ...curb, verdict: SAFE, risk: [RISK.idle], toTest: [], why: [{ verdict: SAFE, text: 'You ended a trip here before and got no ticket.', source: 'Your record' }, ...curb.why] };
}
