#!/usr/bin/env node
// Builds the static curb data for challenge 19 (Curb Check):
//   node scripts/build-curb-data.mjs <path to a clone of github.com/abedinio/parkfree-to>
//
// Reads ParkFreeTO's compiled map tiles and address index (MIT code, City of
// Toronto open data) and writes challenges/19-curb-check/data/: Toronto only,
// with just the fields the app uses. The tiles are used rather than its CurbLR
// export because the export leaves out the "no rule found" markers.
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = process.argv[2];
if (!src) { console.error('Usage: node scripts/build-curb-data.mjs <parkfree-to folder>'); process.exit(1); }
const web = join(resolve(src), 'web', 'data');
const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'challenges', '19-curb-check', 'data');

const inToronto = ([lon, lat]) => lon > -79.65 && lon < -79.1 && lat > 43.57 && lat < 43.87;
// ParkFreeTO also covers neighbouring cities; their rules carry these marks.
const elsewhere = (r) => r.city || /^city_|^no_rule_regional$|^limit_exemption$/.test(r.k || '') ||
  /private or provincial|in our by-law data/.test(r.t || '');

// Rules the City publishes but ParkFreeTO couldn't place on a curb, on blocks
// where many tickets show that a rule exists (docs/validation_hotspots.csv).
function parseCsv(text) {
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) rows.push([...row, cell]);
  const [head, ...body] = rows;
  return body.filter((r) => r.length === head.length).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}
const unplaced = new Map();
for (const h of parseCsv(await readFile(join(resolve(src), 'docs', 'validation_hotspots.csv'), 'utf8'))) {
  if (h.label !== 'EXPLAINED_UNLOCATED' || h.family !== 'signed_prohibition') continue;
  const [schedule, street, where, when] = h.unlocated_rule.split(' | ');
  const kind = { '950-13': ['NO_PARKING', 'No Parking (Sched. XIII)'], '950-14': ['NO_STOPPING', 'No Stopping (Sched. XIV)'],
    '950-16': ['NO_STANDING', 'No Standing (Sched. XVI)'] }[schedule];
  if (kind) unplaced.set(`${parseInt(h.cid, 10)}-${h.side}`, { c: kind[0], k: 'unplaced', s: kind[1], t: `${street}: ${where}. ${when}` });
}

await rm(out, { recursive: true, force: true });
let tiles = 0, curbs = 0, bytes = 0, added = 0;
for (const x of await readdir(join(web, 'tiles', '14'))) {
  for (const name of await readdir(join(web, 'tiles', '14', x))) {
    const tile = JSON.parse(await readFile(join(web, 'tiles', '14', x, name), 'utf8'));
    const r = {}, f = [];
    for (const [, cid, side, compass, street, ids, line, , , from, to] of tile.f) {
      const rules = ids ? String(ids).split(',') : [];
      if (!inToronto(line) || rules.some((id) => elsewhere(tile.r[id]))) continue;
      for (const id of rules) {
        const q = tile.r[id];
        r[id] ??= { c: q.c, k: q.k, s: q.src, t: q.t, w: q.w, mx: q.mx, eff: q.eff, exp: q.exp };
      }
      const extra = unplaced.get(`${cid}-${side}`);
      if (extra) { r[`u${cid}${side}`] = extra; rules.push(`u${cid}${side}`); added++; }
      f.push([side, compass, street, rules.join(','), line, from, to]);
    }
    if (!f.length) continue;
    const json = JSON.stringify({ r, f });
    await mkdir(join(out, 'tiles', x), { recursive: true });
    await writeFile(join(out, 'tiles', x, name), json);
    tiles++; curbs += f.length; bytes += json.length;
  }
}

// Address index, one file per first letter or digit; x.json lists intersections.
await mkdir(join(out, 'search'), { recursive: true });
for (const name of await readdir(join(web, 'search'))) {
  if (name === 'x_gtha.json') continue;
  const all = JSON.parse(await readFile(join(web, 'search', name), 'utf8'));
  const keep = {};
  for (const [key, value] of Object.entries(all)) {
    if (name === 'x.json' && Array.isArray(value) && typeof value[0] === 'number') { if (inToronto(value)) keep[key] = value; continue; }
    if (Array.isArray(value)) continue; // house-number ranges: other cities
    keep[key] = value;
  }
  const json = JSON.stringify(keep);
  await writeFile(join(out, 'search', name === 'x.json' ? 'intersections.json' : name), json);
  bytes += json.length;
}
const { built } = JSON.parse(await readFile(join(web, 'meta.json'), 'utf8'));
await writeFile(join(out, 'meta.json'), JSON.stringify({ built: built.slice(0, 10) }) + '\n');
console.log(`${tiles} tiles, ${curbs} curbs, ${added} curbs with an unplaced rule, ${(bytes / 1e6).toFixed(1)} MB. Data built ${built}.`);
