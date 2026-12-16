// Speicher auf dem Gerät: eigene Vorlagen in IndexedDB, Einstellungen in localStorage.
import { BUILTIN } from './templates.js';

const DB = 'ghostline', STORE = 'vorlagen';
let dbPromise;

function db() {
  return (dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));
}

function run(mode, fn) {
  return db().then(d => new Promise((resolve, reject) => {
    const tx = d.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  }));
}

export async function listUser() {
  const all = (await run('readonly', st => st.getAll())) || [];
  return all.sort((a, b) => (b.created || 0) - (a.created || 0));
}

export const saveUser = t => run('readwrite', st => st.put(t));
export const deleteUser = id => run('readwrite', st => st.delete(id));

export async function getTemplate(id) {
  return BUILTIN.find(t => t.id === id) || run('readonly', st => st.get(id));
}

/** Übergabe einer gerade gewählten Bilddatei (und eines Namensvorschlags) an den Import. */
export const handoff = { file: null, name: '' };

/** Zuletzt benutzte Vorlagen, neueste zuerst. */
export function markRecent(id) {
  const list = prefs.get('recent', []).filter(x => x !== id);
  list.unshift(id);
  prefs.set('recent', list.slice(0, 24));
}

export function forgetRecent(id) {
  prefs.set('recent', prefs.get('recent', []).filter(x => x !== id));
}

export const prefs = {
  get(key, fallback) {
    try { const v = localStorage.getItem('gl:' + key); return v == null ? fallback : JSON.parse(v); }
    catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem('gl:' + key, JSON.stringify(value)); } catch { /* Speicher voll: egal */ }
  },
  remove(key) { localStorage.removeItem('gl:' + key); },
};
