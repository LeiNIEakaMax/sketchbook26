#!/usr/bin/env node
// Turns the Notion "Winter Running Layering Log" CSV export into the demo's
// sample data:  node scripts/import-notion.mjs [csv]  →  src/data/sample.json
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = join(dirname(fileURLToPath(import.meta.url)), '..');
const csvPath = process.argv[2] || join(here, 'data/notion-runs.csv');

function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows;
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
}

const list = (s) => s.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const ADDON_ZONE = { beanie: 'head', cap: 'head', gloves: 'hands', '2nd gloves': 'hands', 'neck warmer': 'neck' };
const RATING = {
  'under dressed': 1, 'slightly under': 2, 'just right': 3, 'slightly over': 4, 'over dress': 5, 'over dressed': 5,
};
const CONDITION = { clear: 'clear', sunny: 'sunny', cloudy: 'cloudy', rain: 'rain', windy: 'windy', snowy: 'snow', 'light snow': 'light snow' };
const EFFORT = { easy: 'easy', tempo: 'tempo', lsd: 'LSD', hill: 'hill', trail: 'trail' };

const types = new Map(); // id → { id, name, zone }
const gear = new Map();  // id → { id, name, typeId }
function gearFor(name, zone) {
  const typeId = `t-${slug(name)}`;
  if (!types.has(typeId)) types.set(typeId, { id: typeId, name, zone });
  const gearId = `g-${slug(name)}`;
  if (!gear.has(gearId)) gear.set(gearId, { id: gearId, name: cap(name), typeId });
  return gearId;
}

const rows = parseCsv(await readFile(csvPath, 'utf8'));
const runs = [];
for (const r of rows) {
  if (!r.Date || !r.upper) continue; // empty rows
  const d = new Date(r.Date + ' 12:00');
  const pad = (n) => String(n).padStart(2, '0');
  const start = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T12:00`;
  const g = [
    ...list(r.upper).map((x) => gearFor(x, 'upper')),
    ...list(r.bottom).map((x) => gearFor(x, 'legs')),
    ...list(r['Add-on']).map((x) => gearFor(x, ADDON_ZONE[x] || 'head')),
  ];
  const ratings = {};
  const up = RATING[r['👕 rating'].toLowerCase()];
  const lg = RATING[r['👖 rating'].toLowerCase()];
  if (up) ratings.upper = up;
  if (lg) ratings.legs = lg;
  runs.push({
    id: `r-${start.slice(0, 10)}-${slug(r.Name) || 'run'}`,
    name: r.Name,
    start,
    effort: EFFORT[r['Run type'].toLowerCase()] || r['Run type'].toLowerCase(),
    weather: {
      temp: Number(r['temp (C)']),
      feels: Number(r['feels (C)']),
      conditions: [...new Set(list(r.weather).map((c) => CONDITION[c] || c))],
      isDay: true,
      edited: [],
    },
    gear: g,
    ratings,
    note: r.Note,
    status: 'done',
  });
}
runs.sort((a, b) => b.start.localeCompare(a.start));

const out = { types: [...types.values()], gear: [...gear.values()], runs };
await writeFile(join(here, 'src/data/sample.json'), JSON.stringify(out, null, 2) + '\n');
console.log(`${runs.length} runs, ${types.size} types, ${gear.size} gear → src/data/sample.json`);
