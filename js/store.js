// Encrypted on-device storage.
// Every record is encrypted with AES-GCM using a key derived from the PIN (PBKDF2-SHA256).
// The derived key is remembered on this device as a non-extractable CryptoKey, so the app opens
// without asking for the PIN. The PIN itself is never stored; it is needed again only for
// encrypted backups, or if the device loses the remembered key.

const DB_NAME = 'physio';
const DB_VERSION = 1;
const ITERATIONS = 600000;
const CHECK_TEXT = 'physio-ok';

let dbp = null;
let key = null;

function openDb() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

async function tx(store, mode, fn) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    let result;
    Promise.resolve(fn(s)).then(r => { result = r; });
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

const reqP = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

const enc = new TextEncoder();
const dec = new TextDecoder();

export function b64(buf) {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export function unb64(str) {
  const s = atob(str);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export async function deriveKey(pin, salt, iterations = ITERATIONS) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function encryptWith(k, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, enc.encode(JSON.stringify(obj)));
  return { iv: b64(iv), ct: b64(ct) };
}
export async function decryptWith(k, box) {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, k, unb64(box.ct));
  return JSON.parse(dec.decode(pt));
}

export async function hasPin() {
  const meta = await tx('meta', 'readonly', s => reqP(s.get('lock')));
  return !!meta;
}

export async function pinLength() {
  const meta = await tx('meta', 'readonly', s => reqP(s.get('lock')));
  return meta?.len || 0;
}

export async function createPin(pin) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const k = await deriveKey(pin, salt);
  const check = await encryptWith(k, CHECK_TEXT);
  await tx('meta', 'readwrite', s => {
    s.put({ salt: b64(salt), iterations: ITERATIONS, check, len: pin.length }, 'lock');
    rememberKey(s, k);
  });
  key = k;
}

// Store the key in the meta store. A browser that cannot store it keeps asking for the PIN.
function rememberKey(meta, k) {
  try { meta.put(k, 'device'); } catch (e) { console.warn('Key not remembered', e); meta.delete('device'); }
}

// Open with the remembered key. Returns false if there is none or it doesn't fit the data.
export async function openRemembered() {
  try {
    const lock = await tx('meta', 'readonly', s => reqP(s.get('lock')));
    const k = await tx('meta', 'readonly', s => reqP(s.get('device')));
    if (!lock || !k || await decryptWith(k, lock.check) !== CHECK_TEXT) return false;
    key = k;
    return true;
  } catch { return false; }
}

export async function unlock(pin) {
  const meta = await tx('meta', 'readonly', s => reqP(s.get('lock')));
  if (!meta) throw new Error('No PIN set');
  const k = await deriveKey(pin, unb64(meta.salt), meta.iterations);
  try {
    const v = await decryptWith(k, meta.check);
    if (v !== CHECK_TEXT) return false;
  } catch { return false; }
  key = k;
  await tx('meta', 'readwrite', s => rememberKey(s, k)).catch(e => console.warn('Key not remembered', e));
  return true;
}

export function isUnlocked() { return !!key; }

export async function loadAll() {
  if (!key) throw new Error('locked');
  const rows = await tx('kv', 'readonly', s => new Promise((res, rej) => {
    const out = [];
    const r = s.openCursor();
    r.onsuccess = () => {
      const c = r.result;
      if (c) { out.push([c.key, c.value]); c.continue(); } else res(out);
    };
    r.onerror = () => rej(r.error);
  }));
  const data = {};
  for (const [k, box] of rows) data[k] = await decryptWith(key, box);
  return data;
}

export async function put(k, value) {
  if (!key) throw new Error('locked');
  const box = await encryptWith(key, value);
  await tx('kv', 'readwrite', s => s.put(box, k));
}

export async function putMany(entries) {
  if (!key) throw new Error('locked');
  const boxes = [];
  for (const [k, v] of entries) boxes.push([k, await encryptWith(key, v)]);
  await tx('kv', 'readwrite', s => { for (const [k, b] of boxes) s.put(b, k); });
}

export async function del(k) {
  await tx('kv', 'readwrite', s => s.delete(k));
}

// Re-encrypt everything under a new PIN.
export async function changePin(newPin, allData) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const k = await deriveKey(newPin, salt);
  const check = await encryptWith(k, CHECK_TEXT);
  const boxes = [];
  for (const [name, v] of Object.entries(allData)) boxes.push([name, await encryptWith(k, v)]);
  const db = await openDb();
  await new Promise((resolve, reject) => {
    const t = db.transaction(['meta', 'kv'], 'readwrite');
    const kv = t.objectStore('kv');
    kv.clear();
    for (const [n, b] of boxes) kv.put(b, n);
    t.objectStore('meta').put({ salt: b64(salt), iterations: ITERATIONS, check, len: newPin.length }, 'lock');
    rememberKey(t.objectStore('meta'), k);
    t.oncomplete = resolve;
    t.onerror = () => reject(t.error);
  });
  key = k;
}

// Replace all records (used by import).
export async function replaceAll(allData) {
  if (!key) throw new Error('locked');
  const boxes = [];
  for (const [name, v] of Object.entries(allData)) boxes.push([name, await encryptWith(key, v)]);
  await tx('kv', 'readwrite', s => { s.clear(); for (const [n, b] of boxes) s.put(b, n); });
}

export async function wipe() {
  const db = await openDb();
  await new Promise((resolve, reject) => {
    const t = db.transaction(['meta', 'kv'], 'readwrite');
    t.objectStore('meta').clear();
    t.objectStore('kv').clear();
    t.oncomplete = resolve;
    t.onerror = () => reject(t.error);
  });
  key = null;
}

// Backup files: optionally encrypted with a password (independent from the in-memory key).
export async function encryptBackup(password, data) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const k = await deriveKey(password, salt);
  const box = await encryptWith(k, data);
  return { format: 'physio-backup', version: 1, encrypted: true, salt: b64(salt), iterations: ITERATIONS, ...box };
}
export async function decryptBackup(password, file) {
  const k = await deriveKey(password, unb64(file.salt), file.iterations);
  return decryptWith(k, file);
}
