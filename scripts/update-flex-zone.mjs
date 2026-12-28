#!/usr/bin/env node
// Refreshes the FLEX Zone boundary used by challenge 19 (Curb Check):
//   node scripts/update-flex-zone.mjs
//
// Communauto's own maps read this address. It needs no login, but it doesn't let
// other websites read it from a browser, so the app carries a copy.
import { writeFile } from 'node:fs/promises';

const URL_ZONES = 'https://www.reservauto.net/WCF/Reservauto/Zone/ZonesService.svc/GetLSIZones';
const TORONTO = 105; // cityID

const response = await fetch(URL_ZONES);
if (!response.ok) throw new Error(`Communauto answered ${response.status}`);
const { features } = await response.json();
const zone = features.find((f) => f.properties.cityID === TORONTO && f.properties.name === 'Toronto');
if (!zone) throw new Error('No Toronto zone in the answer. Has it been renamed?');
const polygons = zone.geometry.coordinates.map((rings) => rings.map((ring) => ring.map(([x, y]) => [+x.toFixed(6), +y.toFixed(6)])));
const out = new URL('../challenges/19-curb-check/flex-zone.json', import.meta.url);
await writeFile(out, JSON.stringify({ fetched: new Date().toISOString().slice(0, 10), polygons }) + '\n');
console.log(`Saved the Toronto FLEX Zone: ${polygons.flat(2).length} points.`);
