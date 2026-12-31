// Everything the app needs from outside: storage on this device (IndexedDB), plant naming
// (the Claude API, with the person's own key), and the backup file. Nothing is sent anywhere
// except the photo being named, which goes to api.anthropic.com.
const platform = (() => {
  const DB = 'nature-log', KEY = 'nature-log-claude-key', MODEL = 'claude-opus-5-6';
  let opening;
  const open = () => opening ??= new Promise((ok, no) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { for (const s of ['finds', 'trees', 'photos']) r.result.createObjectStore(s); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
  const mapError = (e) => (e?.name === 'QuotaExceededError' ? { code: 'quota_exceeded', message: e.message } : e);
  // Resolves only when the transaction has committed, so "Saved" is never shown too early.
  async function write(stores, work) {
    const db = await open();
    return new Promise((ok, no) => {
      const t = db.transaction(stores, 'readwrite');
      t.oncomplete = () => ok();
      t.onabort = t.onerror = () => no(mapError(t.error));
      work((s) => t.objectStore(s));
    });
  }
  async function all(store) {
    const db = await open();
    return new Promise((ok, no) => {
      const out = [], r = db.transaction(store).objectStore(store).openCursor();
      r.onsuccess = () => { const c = r.result; if (!c) return ok(out); out.push([c.key, c.value]); c.continue(); };
      r.onerror = () => no(r.error);
    });
  }

  // Photos are kept as bytes, not Blobs, because older iOS versions can lose stored Blobs.
  const urls = new Map();
  const show = (id, p) => { if (!urls.has(id)) urls.set(id, URL.createObjectURL(new Blob([p.bytes], { type: p.type }))); };
  const photos = {
    async upload(blob) {
      const id = crypto.randomUUID(), p = { bytes: await blob.arrayBuffer(), type: blob.type || 'image/jpeg' };
      await write(['photos'], (s) => s('photos').put(p, id));
      show(id, p);
      return { id };
    },
    async delete(id) {
      await write(['photos'], (s) => s('photos').delete(id));
      URL.revokeObjectURL(urls.get(id)); urls.delete(id);
    },
    url: (id) => urls.get(id) || '',
  };

  const listeners = {};
  const emit = async (name) => {
    const rows = await all(name);
    listeners[name]?.({ docs: rows.map(([id, d]) => ({ id, data: () => d })), metadata: { fromCache: false } });
  };
  const list = (name) => ({
    doc: (id = crypto.randomUUID()) => ({
      id,
      set: async (d) => { await write([name], (s) => s(name).put(d, id)); await emit(name); },
      delete: async () => { await write([name], (s) => s(name).delete(id)); await emit(name); },
    }),
    onSnapshot(next, fail) { listeners[name] = next; emit(name).catch(fail); },
  });
  async function store() {
    for (const [id, p] of await all('photos')) show(id, p);
    return { finds: list('finds'), trees: list('trees') };
  }

  // ---------- naming ----------
  const key = {
    get: () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } },
    set: (v) => { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); },
  };
  const base64 = (blob) => new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1));
    r.onerror = () => no(r.error);
    r.readAsDataURL(blob);
  });
  async function name(prompt, blob, signal) {
    if (!key.get()) throw { code: 'no_key' };
    if (navigator.onLine === false) throw { code: 'offline' };
    const { default: Anthropic } = await import('./vendor/anthropic.mjs');
    // The key is the person's own and stays on this device, which is what this flag is for.
    const client = new Anthropic({ apiKey: key.get(), dangerouslyAllowBrowser: true });
    try {
      const data = await base64(blob);
      const m = await client.beta.messages.stream({
        model: MODEL,
        max_tokens: 16000,
        output_config: { effort: 'medium' },
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        messages: [{ role: 'user', content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } },
          { type: 'text', text: prompt }] }],
      }, { signal }).finalMessage();
      if (m.stop_reason === 'refusal') throw { code: 'refused' };
      const text = m.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
      try { return JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)); } catch { throw { code: 'invalid_json' }; }
    } catch (e) {
      if (e.code) throw e;
      if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) throw { code: 'bad_key' };
      if (e instanceof Anthropic.RateLimitError) throw { code: 'rate_limited' };
      if (e instanceof Anthropic.APIConnectionError) throw { code: 'offline' };
      if (e instanceof Anthropic.BadRequestError && /credit|billing/i.test(e.message)) throw { code: 'no_credit' };
      throw { code: 'upstream_error', message: e.message };
    }
  }

  // ---------- backup ----------
  const FORMAT = 'nature-log-backup';
  async function backup() {
    const out = { format: FORMAT, version: 1, savedAt: new Date().toISOString(), finds: {}, trees: {}, photos: {} };
    for (const s of ['finds', 'trees']) for (const [id, d] of await all(s)) out[s][id] = d;
    for (const [id, p] of await all('photos')) out.photos[id] = { type: p.type, data: await base64(new Blob([p.bytes])) };
    return new File([JSON.stringify(out)], `nature-log-${out.savedAt.slice(0, 10)}.json`, { type: 'application/json' });
  }
  const isRecord = (o) => o && typeof o === 'object' && !Array.isArray(o);
  // Adds what the file holds. Entries with the same id are replaced; nothing else is touched.
  async function restore(file) {
    let d;
    try { d = JSON.parse(await file.text()); } catch { throw { code: 'not_backup' }; }
    if (d?.format !== FORMAT || ![d.finds, d.trees, d.photos].every(isRecord)) throw { code: 'not_backup' };
    const pics = Object.entries(d.photos).filter(([, p]) => /^image\/(jpeg|png|webp)$/.test(p?.type)).map(([id, p]) => {
      const bin = atob(p.data), bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return [id, { bytes: bytes.buffer, type: p.type }];
    });
    const finds = Object.entries(d.finds).filter(([, f]) => isRecord(f) && typeof f.latin === 'string');
    const trees = Object.entries(d.trees).filter(([, t]) => isRecord(t) && typeof t.name === 'string');
    await write(['finds', 'trees', 'photos'], (s) => {
      for (const [id, p] of pics) s('photos').put(p, id);
      for (const [id, f] of finds) s('finds').put(f, id);
      for (const [id, t] of trees) s('trees').put(t, id);
    });
    for (const [id, p] of pics) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); show(id, p); }
    await emit('trees'); await emit('finds');
    return finds.length;
  }

  const installed = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  const persist = () => navigator.storage?.persist?.().catch(() => false);
  if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  return { store, photos, key, name, backup, restore, installed, persist };
})();
