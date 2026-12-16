// Speicher auf dem Gerät: eigene Vorlagen und Fotos in IndexedDB, Einstellungen in localStorage.
import { BUILTIN } from './templates.js';

const DB = 'ghostline', VORLAGEN = 'vorlagen', FOTOS = 'fotos';
let dbPromise;
let blocked = false;

/**
 * Öffnet die Datenbank. Läuft woanders (anderer Tab, App im Hintergrund) noch eine ältere Version, blockiert sie
 * das Update: dann nicht ewig warten, sondern Fehler melden ('gl-db-blocked') und weitermachen, sobald der Weg frei
 * ist ('gl-db-ready').
 */
function db() {
  if (blocked) return Promise.reject(new Error('blocked'));
  return (dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 2);
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains(VORLAGEN)) d.createObjectStore(VORLAGEN, { keyPath: 'id' });
      if (!d.objectStoreNames.contains(FOTOS)) d.createObjectStore(FOTOS, { keyPath: 'id' });
    };
    const giveUp = () => {
      if (blocked) return;
      blocked = true;
      dbPromise = null;
      window.dispatchEvent(new Event('gl-db-blocked'));
      reject(new Error('blocked'));
    };
    req.onblocked = giveUp;
    // Steht die Anfrage hinter einer anderen in der Schlange, kommt nicht einmal „blocked“: dann nach Zeit aufgeben
    const timer = setTimeout(giveUp, 2500);
    req.onsuccess = () => {
      clearTimeout(timer);
      const d = req.result;
      // Eine neuere Version will ran: Platz machen statt sie zu blockieren
      d.onversionchange = () => { d.close(); dbPromise = null; };
      if (blocked) {
        blocked = false;
        dbPromise = Promise.resolve(d);
        window.dispatchEvent(new Event('gl-db-ready'));
      }
      resolve(d);
    };
    req.onerror = () => { clearTimeout(timer); dbPromise = null; reject(req.error); };
  }));
}

function run(store, mode, fn) {
  return db().then(d => new Promise((resolve, reject) => {
    const tx = d.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  }));
}

const newestFirst = list => (list || []).sort((a, b) => (b.created || 0) - (a.created || 0));

export const listUser = async () => newestFirst(await run(VORLAGEN, 'readonly', st => st.getAll()));
export const saveUser = t => run(VORLAGEN, 'readwrite', st => st.put(t));
export const deleteUser = id => run(VORLAGEN, 'readwrite', st => st.delete(id));

export async function getTemplate(id) {
  return BUILTIN.find(t => t.id === id) || run(VORLAGEN, 'readonly', st => st.get(id));
}

/** Fotos der fertigen Bilder: { id, created, name, templateId, image (Blob) } */
export const listPhotos = async () => newestFirst(await run(FOTOS, 'readonly', st => st.getAll()));
export const savePhoto = p => run(FOTOS, 'readwrite', st => st.put(p));
export const deletePhoto = id => run(FOTOS, 'readwrite', st => st.delete(id));

/** Übergabe einer gerade gewählten oder geteilten Bilddatei (mit Namensvorschlag oder Hinweis) an den Import. */
export const handoff = { file: null, name: '', message: '' };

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
