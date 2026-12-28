// The driver's own record of a spot: signs, "parked here before", notes and a photo of
// the sign. Kept in this browser's IndexedDB and never sent anywhere.
//
// spot: { id, street, compass, at: [lon, lat], signs, signsOn, overrule, parkedOn, notes, photo: Blob }
import { middle, pickCurb } from './curbs.js';

const spots = new Map();
let db = null;

const done = (request) => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
const store = (mode) => db.transaction('spots', mode).objectStore('spots');

export async function openSpots() {
  const request = indexedDB.open('curb-check', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('spots', { keyPath: 'id' });
  db = await done(request);
  for (const spot of await done(store('readonly').getAll())) spots.set(spot.id, spot);
}

// A map data update can split curbs differently, so spots are matched by place, not by id.
const isAt = (spot, curb) => spot.street === curb.street && spot.compass === curb.compass && pickCurb(spot.at, [curb], 5) === curb;
export const spotFor = (curb) => [...spots.values()].find((s) => isAt(s, curb)) || null;
export const newSpot = (curb) => ({ id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`, street: curb.street, compass: curb.compass, at: middle(curb) });

const isEmpty = (s) => !s.signs && !s.parkedOn && !s.notes && !s.photo;
export async function saveSpot(spot) {
  if (!db) throw new Error('Storage is off');
  // In memory first, so two quick changes to a new spot don't make two spots.
  const before = spots.get(spot.id);
  if (isEmpty(spot)) spots.delete(spot.id); else spots.set(spot.id, spot);
  try { await done(isEmpty(spot) ? store('readwrite').delete(spot.id) : store('readwrite').put(spot)); } catch (error) {
    if (before) spots.set(spot.id, before); else spots.delete(spot.id);
    throw error;
  }
  navigator.storage?.persist?.().catch(() => {}); // ask the browser not to clear it
}

// Phone photos are several MB; 1600 px is plenty to read a sign.
export async function shrinkPhoto(file, max = 1600) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
    if (!blob) throw new Error('Could not read the photo');
    return blob;
  } finally { URL.revokeObjectURL(url); }
}
