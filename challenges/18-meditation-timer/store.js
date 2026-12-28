// The last setup lives in localStorage and the recorded words in IndexedDB,
// both in this browser only. Nothing leaves the device.

const KEY = 'sketchbook26-18-setup';
const DB = 'sketchbook26-18-meditation';
const STORE = 'voices';

export function loadSetup() {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
}
export function saveSetup(setup) {
  try { localStorage.setItem(KEY, JSON.stringify(setup)); } catch { /* private mode: keep going without saving */ }
}

let opening = null;
function open() {
  if (!opening) {
    opening = new Promise((resolve, reject) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    opening.catch(() => { opening = null; });
  }
  return opening;
}

async function run(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

// Voices are Float32Array samples, keyed by mark id.
export const getVoice = (id) => run('readonly', (s) => s.get(id));
export const putVoice = (id, samples) => run('readwrite', (s) => s.put(samples, id));
export const deleteVoice = (id) => run('readwrite', (s) => s.delete(id));
