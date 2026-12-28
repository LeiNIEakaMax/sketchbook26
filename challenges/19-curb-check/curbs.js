// Map data: which tiles cover a view, what a tile holds, and which side of which
// street a tap means. No DOM.
import { correctionsFor } from './corrections.js';

const N = 2 ** 14;
export const tileX = (lon) => Math.floor(((lon + 180) / 360) * N);
export const tileY = (lat) => Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * N);

export function tilesFor([west, south, east, north]) {
  const out = [];
  for (let x = tileX(west); x <= tileX(east); x++) for (let y = tileY(north); y <= tileY(south); y++) out.push(`${x}/${y}`);
  return out;
}

// Tile rows are [side L/R of the line, compass side, street, rule ids, flat coordinates, cross street, cross street].
export function readTile(name, { r, f }) {
  return f.map(([side, compass, street, ids, line, from, to], i) => {
    const curb = { id: `${name}/${i}`, side, compass, street, line, from, to };
    curb.rules = [...(ids ? ids.split(',').map((id) => r[id]) : []), ...correctionsFor(curb)];
    return curb;
  });
}

const M_LAT = 111320;
// Nearest point of a curb's street line, in metres, and which side of it the tap is on.
function measure([lon, lat], line) {
  const mLon = M_LAT * Math.cos((lat * Math.PI) / 180);
  let best = null;
  for (let i = 0; i + 3 < line.length; i += 2) {
    const ax = (line[i] - lon) * mLon, ay = (line[i + 1] - lat) * M_LAT;
    const dx = (line[i + 2] - lon) * mLon - ax, dy = (line[i + 3] - lat) * M_LAT - ay;
    const len = dx * dx + dy * dy;
    const t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
    const d = Math.hypot(ax + t * dx, ay + t * dy);
    if (!best || d < best.d) best = { d, side: dx * -ay - dy * -ax >= 0 ? 'L' : 'R' };
  }
  return best;
}

// Both sides of a street share one centre line, so the nearest line picks the street
// and the side of it that was tapped picks the curb.
export function pickCurb(point, curbs, reach = 30) {
  let best = null;
  for (const curb of curbs) {
    const m = measure(point, curb.line);
    if (m.d > reach) continue;
    const score = m.d + (m.side === curb.side ? 0 : 1000);
    if (!best || score < best.score) best = { score, curb };
  }
  return best && best.curb;
}

// A point on the curb's street line, away from its ends.
export function middle({ line }) {
  const at = Math.floor(line.length / 4) * 2;
  const [ax, ay, bx, by] = line.slice(at - 2, at + 2);
  return [(ax + bx) / 2, (ay + by) / 2];
}

// The curb across the street from this one.
export function oppositeCurb(curb, curbs) {
  return pickCurb(middle(curb), curbs.filter((c) => c.street === curb.street && c.side !== curb.side), 40);
}
