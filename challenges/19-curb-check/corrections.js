// Curb rules known to be missing from the map data. Add one per block: match the
// street, side and cross streets as the app shows them, and leave `side` out for both.
const WEEKDAY_4_TO_6 = { w: [[31, 960, 1080]], xh: 1 };

const CORRECTIONS = [
  {
    street: 'Queen Street East', side: 'south', from: 'Laing St', to: 'Hiltz Ave',
    rule: { c: 'NO_STOPPING', k: 'correction', s: 'Correction to the map data', t: 'Rush-hour No Stopping is enforced on this block. Hours are assumed to match the next block: 4 to 6 p.m., Monday to Friday.', w: WEEKDAY_4_TO_6 },
  },
  {
    street: 'Henry Lane Terrace', from: 'George St S', to: 'George St S',
    rule: { c: 'NO_PARKING', k: 'unplaced', s: 'No Parking (Sched. XIII)', t: 'Henry Lane Terrace: George Street South (north intersection) and the west branch of Henry Lane Terrace. Anytime', w: {} },
  },
];

export const correctionsFor = (curb) => CORRECTIONS
  .filter((c) => c.street === curb.street && (!c.side || c.side === curb.compass) && c.from === curb.from && c.to === curb.to)
  .map((c) => c.rule);
