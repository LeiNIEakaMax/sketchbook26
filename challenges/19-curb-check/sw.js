// Offline support. App files come from the network when it answers quickly, else from
// the cache, so a rule fix reaches the phone on the next visit. Map tiles, the address
// index and the libraries are kept once used; bump DATA when any of those change.
const APP = 'curb-check-app';
const DATA = 'curb-check-data-2026-12-06';
const SHELL = ['./', 'app.js', 'card.js', 'corrections.js', 'curbs.js', 'rules.js', 'search.js', 'signs.js', 'spots.js', 'when.js', 'zone.js', 'flex-zone.json', 'style.css',
  'manifest.webmanifest', 'icons/icon-192.png', 'parkfree-to-LICENSE.txt'];
const KEEP = ['vendor/maplibre-gl.mjs', 'vendor/maplibre-gl-worker.mjs', 'vendor/maplibre-gl.css', 'fonts/overpass.woff2', 'data/meta.json'];

self.addEventListener('install', (e) => {
  e.waitUntil(Promise.all([
    caches.open(APP).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))),
    caches.open(DATA).then((c) => c.addAll(KEEP)),
  ]).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('curb-check-') && k !== APP && k !== DATA).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const base = new URL('./', self.location).pathname;
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(base)) return;
  const path = url.pathname.slice(base.length);
  e.respondWith(/^(data|vendor|fonts)\//.test(path) ? cacheFirst(e.request) : networkFirst(e));
});

async function cacheFirst(request) {
  const cache = await caches.open(DATA);
  const hit = await cache.match(request, { ignoreSearch: true }); // the map asks for its worker with ?v=
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}
async function networkFirst(e) {
  const cache = await caches.open(APP);
  const key = /^(index\.html)?$/.test(new URL(e.request.url).pathname.slice(base.length)) ? './' : e.request;
  const fresh = fetch(e.request).then(async (r) => { if (r.ok && !r.redirected) await cache.put(key, r.clone()); return r; });
  e.waitUntil(fresh.catch(() => {}));
  const cached = await cache.match(key, { ignoreSearch: true });
  if (!cached) return fresh;
  const slow = new Promise((resolve) => setTimeout(resolve, 2500, cached));
  return Promise.race([fresh.catch(() => cached), slow]);
}
