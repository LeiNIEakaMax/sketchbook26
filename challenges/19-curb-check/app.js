import * as maplibregl from './vendor/maplibre-gl.mjs';
import { checkCurb, checkSigns, combine, SAFE, SIGN_TYPES, withSpot } from './rules.js';
import { middle, oppositeCurb, pickCurb, readTile, tilesFor } from './curbs.js';
import { outside, zoneAt } from './zone.js';
import { newSpot, openSpots, saveSpot, shrinkPhoto, spotFor } from './spots.js';
import { esc, TITLE, verdictBody, verdictHead } from './card.js';
import { face } from './signs.js';
import { search } from './search.js';

const $ = (id) => document.getElementById(id);
const DOWNTOWN = [-79.3832, 43.6532];
const CURB_ZOOM = 15;

const state = {
  time: null, // null = now
  curb: null,
  signs: [],
  inZone: false, // the driver's answer, used where the boundary can't decide
  scarborough: false,
};
const now = () => state.time || new Date();
let flexZone = null;
const zoneOf = (curb) => (curb && flexZone ? (curb.zone ??= zoneAt(middle(curb), flexZone.polygons)) : 'edge');
function ctx(curb = state.curb) {
  const zone = zoneOf(curb);
  return { now: now(), zone: zone !== 'edge' ? zone : state.inZone ? 'in' : 'unknown', scarborough: state.scarborough && inScarborough(curb) };
}
const inScarborough = (curb) => !curb || middle(curb)[0] > -79.297; // could be east of Victoria Park Ave
// Every other curb uses the answers saved with it; the picked one uses what's on screen.
function resultFor(curb) {
  const spot = spotFor(curb), c = ctx(curb);
  if (spot?.signs) { if (c.zone === 'unknown' && spot.inZone) c.zone = 'in'; c.scarborough = !!spot.scarborough; }
  return withSpot(spot, checkCurb(curb.rules, c), c);
}
function edited() {
  const spot = spotFor(state.curb);
  if (!spot?.signs) return state.signs.length > 0;
  return JSON.stringify([state.signs, state.inZone, state.scarborough]) !== JSON.stringify([spot.signs, !!spot.inZone, !!spot.scarborough]);
}
function currentResult() {
  const c = ctx(), signs = checkSigns(state.signs, c);
  if (!state.curb) return signs;
  const curb = checkCurb(state.curb.rules, c);
  if (!edited()) return withSpot(spotFor(state.curb), curb, c);
  return signs ? combine(signs, curb) : curb;
}
const placeName = (c) => `${c.street}, ${c.compass} side`;

// ---------------------------------------------------------------- map
const BLANK = { version: 8, sources: {}, layers: [{ id: 'ground', type: 'background', paint: { 'background-color': '#eef0f2' } }] };
let map = null, curbs = [], markers = {};
const tiles = new Map();

async function basemap() {
  try {
    const r = await fetch('https://tiles.openfreemap.org/styles/positron', { signal: AbortSignal.timeout(6000) });
    if (r.ok) return await r.json();
  } catch { /* offline: the curbs still draw on a blank ground */ }
  return BLANK;
}

async function startMap() {
  map = new maplibregl.Map({
    container: 'map', style: await basemap(), center: DOWNTOWN, zoom: 13, maxZoom: 20, dragRotate: false, pitchWithRotate: false,
    maxBounds: [[-79.75, 43.5], [-79.0, 43.92]], attributionControl: false,
  });
  map.touchZoomRotate.disableRotation();
  map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');
  map.on('load', () => {
    const offset = (n) => ['interpolate', ['exponential', 2], ['zoom'], 15, ['*', ['get', 'dir'], 2.5], 19, ['*', ['get', 'dir'], n]];
    const labels = map.getStyle().layers.find((l) => l.type === 'symbol')?.id; // street names stay on top
    if (flexZone) {
      map.addSource('outside', { type: 'geojson', data: outside(flexZone.polygons) });
      map.addLayer({ id: 'outside', type: 'fill', source: 'outside', paint: { 'fill-color': '#5b626b', 'fill-opacity': 0.45 } }, labels);
      map.addLayer({ id: 'boundary', type: 'line', source: 'outside', paint: { 'line-color': '#000', 'line-width': 2.5 } }, labels);
    }
    map.addSource('curbs', { type: 'geojson', data: collection([]) });
    map.addSource('picked', { type: 'geojson', data: collection([]) });
    map.addLayer({ id: 'curb-stop', type: 'line', source: 'curbs', minzoom: CURB_ZOOM, filter: ['==', ['get', 'v'], 'stop'],
      paint: { 'line-color': '#c8102e', 'line-width': ['interpolate', ['linear'], ['zoom'], 15, 2, 19, 7], 'line-offset': offset(16) } }, labels);
    map.addLayer({ id: 'curb-caution', type: 'line', source: 'curbs', minzoom: CURB_ZOOM, filter: ['==', ['get', 'v'], 'caution'],
      paint: { 'line-color': '#d99a00', 'line-width': ['interpolate', ['linear'], ['zoom'], 15, 2, 19, 7], 'line-offset': offset(16), 'line-dasharray': [2, 1] } }, labels);
    map.addLayer({ id: 'curb-safe', type: 'line', source: 'curbs', minzoom: CURB_ZOOM, filter: ['==', ['get', 'v'], 'safe'],
      paint: { 'line-color': '#00703c', 'line-width': ['interpolate', ['linear'], ['zoom'], 15, 4, 19, 11], 'line-offset': offset(16) } }, labels);
    map.addLayer({ id: 'picked', type: 'line', source: 'picked', layout: { 'line-cap': 'round' },
      paint: { 'line-color': '#000', 'line-width': ['interpolate', ['linear'], ['zoom'], 15, 6, 19, 14], 'line-offset': offset(16) } }, labels);
    map.on('moveend', loadCurbs);
    loadCurbs();
  });
  map.on('click', (e) => {
    $('results').hidden = true;
    if (map.getZoom() < CURB_ZOOM) { map.easeTo({ center: e.lngLat, zoom: 17 }); return; }
    const reach = Math.max(25, 40 * (156543 * Math.cos(e.lngLat.lat * Math.PI / 180) / 2 ** map.getZoom() / 2)); // 40 px on screen, or 25 m
    select(pickCurb([e.lngLat.lng, e.lngLat.lat], curbs, reach));
  });
}

const collection = (list) => ({ type: 'FeatureCollection', features: list });
function feature(curb, props) {
  const coordinates = [];
  for (let i = 0; i < curb.line.length; i += 2) coordinates.push([curb.line[i], curb.line[i + 1]]);
  return { type: 'Feature', properties: { dir: curb.side === 'R' ? 1 : -1, ...props }, geometry: { type: 'LineString', coordinates } };
}

async function tile(name) {
  if (!tiles.has(name)) {
    const load = fetch(`data/tiles/${name}.json`).then((r) => {
      if (r.status === 404) return []; // outside Toronto or no streets
      if (!r.ok) throw new Error(r.status);
      return r.json().then((t) => readTile(name, t));
    });
    tiles.set(name, load);
    load.catch(() => tiles.delete(name));
  }
  return tiles.get(name);
}

let loading = 0;
async function loadCurbs() {
  if (map.getZoom() < CURB_ZOOM) { curbs = []; renderSheet(); return; }
  const turn = ++loading;
  const b = map.getBounds();
  const loaded = await Promise.allSettled(tilesFor([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]).map(tile));
  if (turn !== loading) return; // the map moved again
  state.dataFailed = loaded.some((r) => r.status === 'rejected');
  curbs = loaded.flatMap((r) => r.value || []);
  drawCurbs();
  if (!state.curb) renderSheet();
}
function drawCurbs() {
  if (!map || !map.getSource('curbs')) return;
  map.getSource('curbs').setData(collection(curbs.filter((c) => zoneOf(c) !== 'out').map((c) => feature(c, { v: resultFor(c).verdict }))));
  map.getSource('picked').setData(collection(state.curb ? [feature(state.curb)] : []));
}

function select(curb) {
  if ((curb && curb.id) !== (state.curb && state.curb.id)) { // another pole
    const spot = curb && spotFor(curb);
    state.signs = structuredClone(spot?.signs || []);
    if (spot?.signs) { state.inZone = !!spot.inZone; state.scarborough = !!spot.scarborough; }
  }
  flushNote();
  state.curb = curb;
  problem = '';
  if (map.getSource('picked')) map.getSource('picked').setData(collection(curb ? [feature(curb)] : []));
  renderSheet();
  $('sheetBody').scrollTop = 0;
  if (!curb) return;
  // Keep the picked curb clear of the sheet.
  const i = Math.floor(curb.line.length / 4) * 2;
  const at = map.project([curb.line[i], curb.line[i + 1]]);
  const ceiling = 90, floor = innerHeight - $('sheet').offsetHeight - 80;
  if (at.y < ceiling || at.y > floor) map.panBy([0, at.y - (ceiling + floor) / 2]);
}

function goTo(at, kind) {
  for (const m of Object.values(markers)) m.remove();
  const el = document.createElement('div');
  el.className = kind;
  markers = { [kind]: new maplibregl.Marker({ element: el }).setLngLat(at).addTo(map) };
  select(null);
  map.jumpTo({ center: at, zoom: 17.5, padding: { top: 80, bottom: $('sheet').offsetHeight, left: 0, right: 0 } });
}

// ---------------------------------------------------------------- map sheet
const OUTSIDE = 'You’re outside the FLEX Zone. You can’t end a trip here.';
let message = '', problem = '';
function renderSheet() {
  const body = $('sheetBody'), curb = state.curb;
  body.classList.toggle('picked', !!curb);
  $('closeCurb').hidden = !curb;
  if (!curb) $('sheetBar').hidden = true;
  if (curb) {
    const open = [...body.querySelectorAll('.why details')].map((d) => d.open && d.textContent);
    const result = currentResult();
    body.innerHTML = `${verdictHead(result)}
      <div class="place"><div><b>${esc(placeName(curb))}</b><span>${esc(between(curb))}</span></div>
        <button type="button" class="pill" data-do="flip">Other side</button></div>
      <button type="button" class="big" data-do="signs">${state.signs.length ? 'Change the signs' : 'Check the sign'}</button>
      ${recordHtml(curb)}
      ${verdictBody(result, now())}`;
    $('sheetBar').className = result.verdict;
    $('sheetBar').textContent = TITLE[result.verdict];
    for (const d of body.querySelectorAll('.why details')) d.open = open.includes(d.textContent);
  } else {
    const close = map && map.getZoom() >= CURB_ZOOM;
    const [head, text] = message === OUTSIDE ? ['Outside the FLEX Zone', 'You can’t end a trip here. The dark line on the map is the edge of the zone.']
      : state.dataFailed && close && !curbs.length
      ? ['No curb data here right now', 'You may be offline. The sign check still works.']
      : close ? ['Tap your side of the street', '']
        : ['Where’s the car?', 'Use Near me or search, then tap your side of the street.'];
    body.innerHTML = `<h2>${head}</h2>${text ? `<p>${text}</p>` : ''}${message && message !== OUTSIDE ? `<p class="alert">${esc(message)}</p>` : ''}
      <button type="button" class="big" data-do="signs">Check the sign</button>`;
  }
  document.documentElement.style.setProperty('--sheet', `${$('sheet').offsetHeight}px`);
}

// ---------------------------------------------------------------- the driver's record of a spot
const day = (iso) => new Date(`${iso}T12:00`).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' });
const today = () => localInput(new Date()).slice(0, 10);
const photoUrls = new WeakMap();
function photoUrl(blob) {
  if (!photoUrls.has(blob)) photoUrls.set(blob, URL.createObjectURL(blob));
  return photoUrls.get(blob);
}
const photoButton = (label) => `<label class="pill">${label}<input class="sr" type="file" accept="image/*" data-photo></label>`;
const problemHtml = () => (problem ? `<p class="alert" role="alert">${esc(problem)}</p>` : '');

function recordHtml(curb) {
  const spot = spotFor(curb);
  return `<div class="record">
    <h3>Your record</h3>
    ${problemHtml()}
    ${spot?.signs ? `<p>${currentResult().verdict === SAFE && !edited() ? 'Marked safe: you checked the signs' : 'Signs saved'} on ${day(spot.signsOn)}.</p>` : ''}
    ${spot?.parkedOn ? `<p>Parked here before, no ticket. Added ${day(spot.parkedOn)}.</p>` : ''}
    <div class="row">
      <button type="button" class="pill" data-do="parked">${spot?.parkedOn ? 'Undo “parked here”' : 'I parked here, no ticket'}</button>
      ${photoButton(spot?.photo ? 'New photo' : 'Photo of the sign')}
    </div>
    ${spot?.photo ? `<img class="photo" src="${photoUrl(spot.photo)}" alt="Your photo of the sign"><button type="button" class="link" data-do="dropPhoto">Delete photo</button>` : ''}
    <label for="notes">Notes</label>
    <textarea id="notes" rows="2" placeholder="Only saved on this phone">${esc(spot?.notes || '')}</textarea>
    ${spot?.signs ? '<button type="button" class="link" data-do="dropSigns">Forget the saved signs</button>' : ''}
  </div>`;
}

async function updateSpot(changes, curb = state.curb) {
  problem = '';
  try { await saveSpot({ ...(spotFor(curb) || newSpot(curb)), ...changes }); } catch {
    problem = 'Couldn’t save on this phone. Private browsing or full storage can block it.';
    return false;
  }
  drawCurbs();
  return true;
}
async function takePhoto(input) {
  const [file] = input.files, curb = state.curb;
  if (!file || !curb) return;
  let ok = false;
  try { ok = await updateSpot({ photo: await shrinkPhoto(file) }, curb); } catch { problem = 'That photo couldn’t be read. Try another one.'; }
  if (state.curb !== curb) return;
  renderSheet();
  if (!$('signView').hidden) renderSigns();
  else if (ok) openSigns(); // read the signs off the photo
}
for (const id of ['sheetBody', 'signView']) $(id).addEventListener('change', (e) => { if (e.target.matches('[data-photo]')) takePhoto(e.target); });

// Notes save as you type.
let noteTimer, pendingNote = null;
function flushNote() {
  clearTimeout(noteTimer);
  if (!pendingNote) return;
  const { curb, notes } = pendingNote;
  pendingNote = null;
  return updateSpot({ notes }, curb).then((ok) => { if (!ok && curb === state.curb) renderSheet(); });
}
$('sheetBody').addEventListener('input', (e) => {
  if (e.target.id !== 'notes') return;
  pendingNote = { curb: state.curb, notes: e.target.value.trim() };
  clearTimeout(noteTimer);
  noteTimer = setTimeout(flushNote, 400);
});
addEventListener('pagehide', flushNote);

$('closeCurb').addEventListener('click', () => select(null));
// Once the verdict scrolls away, a slim bar keeps it in view beside the close button.
$('sheetBody').addEventListener('scroll', () => { $('sheetBar').hidden = !state.curb || $('sheetBody').scrollTop < 60; });
const between = (c) => (c.from && c.to ? (c.from === c.to ? `By ${c.from}` : `${c.from} to ${c.to}`) : c.from || c.to ? `By ${c.from || c.to}` : '');

$('sheetBody').addEventListener('click', async (e) => {
  const action = e.target.closest('[data-do]')?.dataset.do;
  if (action === 'signs') openSigns();
  if (action === 'parked') { await flushNote(); await updateSpot({ parkedOn: spotFor(state.curb)?.parkedOn ? null : today() }); renderSheet(); }
  if (action === 'dropPhoto') { await updateSpot({ photo: null }); renderSheet(); }
  if (action === 'dropSigns') { if (await updateSpot({ signs: null, signsOn: null, overrule: false })) state.signs = []; renderSheet(); }
  if (action === 'flip') {
    const other = oppositeCurb(state.curb, curbs);
    if (other) select(other);
    else { e.target.textContent = 'No other side'; e.target.disabled = true; }
  }
});

$('near').addEventListener('click', () => {
  const button = $('near');
  const done = (text) => { message = text; button.removeAttribute('aria-busy'); if (text) select(null); };
  if (!map) return;
  if (!navigator.geolocation) { done('This browser can’t share your location. Search for the address instead.'); return; }
  button.setAttribute('aria-busy', 'true');
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      done('');
      const at = [coords.longitude, coords.latitude];
      if (at[0] < -79.65 || at[0] > -79.1 || at[1] < 43.57 || at[1] > 43.87) { done('You’re outside Toronto. This app only covers the city.'); return; }
      if (coords.accuracy > 40) message = `Your location is only good to about ${Math.round(coords.accuracy)} m. Check the street name.`;
      if (flexZone && zoneAt(at, flexZone.polygons) === 'out') message = OUTSIDE;
      goTo(at, 'you');
    },
    (err) => done(err.code === 1 ? 'Location is off for this site. Turn it on in your browser settings, or search for the address.' : 'Couldn’t find your location. Search for the address, or go straight to the sign check.'),
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 5000 },
  );
});

let searching = 0;
async function runSearch(goFirst) {
  const turn = ++searching, q = $('q').value;
  if (q.trim().length < 3) { $('results').hidden = true; return; }
  let found = [], failed = false;
  try { found = await search(q); } catch { failed = true; }
  if (turn !== searching) return;
  if (goFirst && found.length) { choose(found[0]); return; }
  const list = $('results');
  list.replaceChildren(...found.map((f) => {
    const li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button'; b.textContent = f.label; b.onclick = () => choose(f);
    li.append(b);
    return li;
  }));
  if (!found.length) list.innerHTML = `<li><p>${failed ? 'Search needs a connection the first time. Try again when you’re online.' : 'No match. Try “100 Queen St W” or “Queen and Bay”.'}</p></li>`;
  list.hidden = false;
}
function choose(found) {
  $('results').hidden = true;
  $('q').value = found.label;
  $('q').blur();
  message = '';
  if (map) goTo(found.at, 'found');
}
let typing;
$('q').addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(runSearch, 180); });
$('q').addEventListener('focus', () => $('q').select());
$('search').addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(typing); runSearch(true); });

// ---------------------------------------------------------------- sign check
const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const HAS_HOURS = ['noStopping', 'noStanding', 'noParking', 'payDisplay', 'timeLimit', 'temporary'];
const LIMITS = [15, 30, 60, 120, 180];
const clock = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const option = (label, on, attrs, name) => `<button type="button" aria-pressed="${on}" ${attrs}${name ? ` aria-label="${name}"` : ''}>${label}</button>`;
const ask = (legend, options, cls = '') => `<fieldset class="ask"><legend>${legend}</legend><div class="seg ${cls}">${options}</div></fieldset>`;

function onPole(s, i) {
  if (s.type === 'none') return '';
  const set = (key, value) => `data-i="${i}" data-set="${key}" data-value="${value}"`;
  let html = `<h3>${esc(SIGN_TYPES[s.type].name)}</h3>`;
  html += ask('Do its arrows cover your spot?', [['yes', 'Yes'], ['no', 'No'], ['unsure', 'Not sure']].map(([v, l]) => option(l, s.covers === v, set('covers', v))).join(''));
  if (s.type === 'timeLimit') html += ask('How long?', LIMITS.map((m) => option(m < 60 ? `${m} min` : `${m / 60} h`, s.minutes === m, set('minutes', m))).join(''));
  if (s.type === 'altSide') html += ask('When is parking banned on your side?', [['first', '1st to 15th'], ['second', '16th to end']].map(([v, l]) => option(l, s.half === v, set('half', v))).join(''));
  if (HAS_HOURS.includes(s.type)) {
    html += ask('Hours on the sign', option('All times', !s.hours, set('hours', 'all')) + option('Set hours', !!s.hours, set('hours', 'set')));
    if (s.hours) {
      html += `<div class="seg days" role="group" aria-label="Days">${DAYS.map((d, n) => option(d, !!((s.hours.days >> n) & 1), set('day', n), DAY_NAMES[n])).join('')}</div>
        <div class="times"><input type="time" aria-label="From" data-i="${i}" data-time="from" value="${clock(s.hours.from)}"> to <input type="time" aria-label="To" data-i="${i}" data-time="to" value="${clock(s.hours.to)}"></div>`;
    }
  }
  return `<div class="onpole">${face[s.type](s)}${html}</div>`;
}

const toggle = (key, title, note) => `<button type="button" class="switch" role="switch" aria-checked="${state[key]}" data-toggle="${key}"><span><b>${title}</b><small>${note}</small></span><i></i></button>`;
const localInput = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T${clock(d.getHours() * 60 + d.getMinutes())}`;

function renderSigns() {
  const focus = document.activeElement?.closest('#signView [data-key], #signView [data-set], #signView [data-toggle], #signView [data-time]');
  const key = focus && Object.entries(focus.dataset).map(([k, v]) => `[data-${k}="${v}"]`).join('');
  $('signPlace').textContent = state.curb ? placeName(state.curb) : 'Works without a location, and offline.';
  const photo = state.curb && spotFor(state.curb)?.photo;
  $('signPhoto').innerHTML = !state.curb ? '' : `${photo ? `<img class="photo" src="${photoUrl(photo)}" alt="Your photo of the sign">` : ''}<div class="row">${photoButton(photo ? 'New photo' : 'Photo of the sign')}</div>`;
  $('trayTitle').textContent = photo ? 'Tap every sign in your photo' : 'Tap every sign on the pole';
  $('tray').innerHTML = Object.entries(SIGN_TYPES).map(([type, t]) =>
    `<button type="button" data-key="${type}" aria-pressed="${state.signs.some((s) => s.type === type)}">${face[type]()}<span>${esc(t.name)}</span></button>`).join('');
  $('pole').innerHTML = state.signs.map(onPole).join('');
  $('clearSigns').hidden = !state.signs.length;
  $('confirm').innerHTML = `<h2>Where and when</h2>
    ${zoneOf(state.curb) === 'edge' ? toggle('inZone', 'I’m inside the FLEX Zone', state.curb && flexZone ? 'This street is right on the edge. Check the map in the Communauto app' : 'Check the map in the Communauto app') : ''}
    ${!inScarborough(state.curb) ? '' : toggle('scarborough', 'I’m in south-west Scarborough', 'Victoria Park Ave to Birchmount Rd, north of the C.N. Railway')}
    <div class="when"><label for="when">Time</label><input id="when" type="datetime-local" value="${localInput(now())}">${state.time ? '<button type="button" id="useNow">Use now</button>' : ''}</div>`;
  renderSignVerdict();
  if (key) $('signView').querySelector(key)?.focus({ preventScroll: true });
}
function renderSignVerdict() {
  const result = state.signs.length ? currentResult() : null;
  $('signVerdict').innerHTML = result ? verdictHead(result) + saveHtml(result) + verdictBody(result, now()) : '';
  const dock = $('dock');
  dock.hidden = !result;
  if (result) { dock.className = result.verdict; dock.innerHTML = `${TITLE[result.verdict]}<small>See why</small>`; }
}
function saveHtml(result) {
  if (!state.curb) return '<p class="hint">To save this answer, pick the curb on the map first.</p>';
  if (!edited()) return `<p class="hint">Saved on this phone.</p>`;
  const fromSigns = checkSigns(state.signs, ctx()).verdict;
  const label = result.verdict === SAFE ? 'Mark this spot safe' : fromSigns === SAFE ? 'I looked again, mark it safe' : 'Save these signs';
  return `${problemHtml()}<button type="button" class="big" data-save="${fromSigns === SAFE && result.verdict !== SAFE ? 'overrule' : 'signs'}">${label}</button>`;
}
function changed({ time = false } = {}) { renderSigns(); renderSheet(); if (time) drawCurbs(); }

$('signView').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const { key, set, value, i, toggle: flip, save } = b.dataset;
  if (save) {
    updateSpot({ signs: structuredClone(state.signs), signsOn: today(), overrule: save === 'overrule', inZone: state.inZone, scarborough: state.scarborough })
      .then(() => { renderSignVerdict(); renderSheet(); });
  } else if (key) {
    const at = state.signs.findIndex((s) => s.type === key);
    if (at >= 0) state.signs.splice(at, 1);
    else if (key === 'none') state.signs = [{ type: 'none', covers: 'yes' }];
    else {
      state.signs = state.signs.filter((s) => s.type !== 'none');
      state.signs.push({ type: key, covers: 'unsure', hours: null, ...(key === 'timeLimit' && { minutes: 60 }) });
    }
    changed();
  } else if (set) {
    const s = state.signs[i];
    if (set === 'minutes') s.minutes = Number(value);
    else if (set === 'hours') s.hours = value === 'all' ? null : s.hours || { days: 31, from: 420, to: 1080 };
    else if (set === 'day') s.hours.days = (s.hours.days ^ (1 << value)) || s.hours.days;
    else s[set] = value;
    changed();
  } else if (flip) { state[flip] = !state[flip]; changed({ time: true }); }
  else if (b.id === 'useNow') { state.time = null; changed({ time: true }); }
  else if (b.id === 'clearSigns') { state.signs = []; changed(); $('signView').scrollTop = 0; }
  else if (b.id === 'dock') $('signVerdict').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
});
$('signView').addEventListener('change', (e) => {
  const { time, i } = e.target.dataset;
  if (time && e.target.value) {
    const [h, m] = e.target.value.split(':').map(Number);
    state.signs[i].hours[time] = h * 60 + m;
    renderSignVerdict(); renderSheet();
  } else if (e.target.id === 'when') { state.time = e.target.value ? new Date(e.target.value) : null; changed({ time: true }); }
});
// The dock is a shortcut to the full verdict, so it steps aside once that is on screen.
new IntersectionObserver(([entry]) => { $('dock').style.visibility = entry.isIntersecting ? 'hidden' : ''; }, { rootMargin: '0px 0px -120px' }).observe($('signVerdict'));

// ---------------------------------------------------------------- screens (the phone's back gesture closes them)
function openSigns() {
  history.pushState({ screen: 'signs' }, '');
  show('signs');
}
function show(screen) {
  $('signView').hidden = screen !== 'signs';
  $('mapView').inert = !!screen;
  if (screen === 'signs') { renderSigns(); $('signView').scrollTop = 0; }
  if (screen === 'info') $('info').showModal(); else if ($('info').open) $('info').close();
}
$('openInfo').addEventListener('click', () => { history.pushState({ screen: 'info' }, ''); show('info'); });
$('info').addEventListener('cancel', (e) => { e.preventDefault(); history.back(); });
for (const b of document.querySelectorAll('[data-close]')) b.addEventListener('click', () => history.back());
addEventListener('popstate', (e) => show(e.state?.screen));
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('signView').hidden) history.back(); });

// ---------------------------------------------------------------- start
if (history.state?.screen) history.replaceState(null, '');
renderSheet();
// The boundary and saved spots come first, so the map draws right the first time.
Promise.allSettled([
  fetch('flex-zone.json').then((r) => r.json()).then((z) => { flexZone = z; $('zoneDate').textContent = `Copied ${day(z.fetched)}.`; }),
  openSpots(),
]).then(startMap).catch(() => {
  $('sheetBody').innerHTML = `<h2>The map can’t load</h2><p>The sign check works without it.</p><button type="button" class="big" data-do="signs">Check the sign</button>`;
});
fetch('data/meta.json').then((r) => r.json()).then((m) => {
  $('built').textContent = `Data built ${new Date(`${m.built}T12:00`).toLocaleDateString('en-CA', { dateStyle: 'long' })}.`;
}).catch(() => {});
// "Now" moves on: refresh every minute and when the app comes back to the front.
const tick = () => {
  if (state.time || document.hidden) return;
  if (state.curb && document.activeElement?.id !== 'notes') { const top = $('sheetBody').scrollTop; renderSheet(); $('sheetBody').scrollTop = top; }
  if (!$('signView').hidden && state.signs.length) renderSignVerdict();
};
setInterval(tick, 60000);
document.addEventListener('visibilitychange', tick);
if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js');
