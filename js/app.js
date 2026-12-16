// Einstieg und einfacher Router über den Hash:
//   #/                 Bibliothek
//   #/zeichnen/<id>    Zeichenansicht
//   #/import           Bild importieren
//   #/geteilt          aus einer anderen App geteiltes Bild übernehmen (siehe sw.js)
import { showLibrary } from './library.js';
import { showDraw } from './draw.js';
import { showImport } from './import.js';
import { handoff } from './store.js';

const app = document.getElementById('app');
let cleanup = null;
let token = 0;

async function route() {
  const my = ++token;
  document.querySelectorAll('.toast').forEach(t => t.remove());
  if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } cleanup = null; }
  const [view, arg] = location.hash.replace(/^#\/?/, '').split('/');
  const fresh = document.createElement('div');
  fresh.className = 'view';
  app.replaceChildren(fresh);
  let c;
  try {
    if (view === 'zeichnen' && arg) c = await showDraw(fresh, decodeURIComponent(arg));
    else if (view === 'geteilt') {
      history.replaceState(null, '', '#/import');
      await takeShared();
      c = await showImport(fresh);
    }
    else if (view === 'import') c = await showImport(fresh);
    else c = await showLibrary(fresh);
  } catch (e) {
    console.error(e);
    fresh.textContent = 'Da ist etwas schiefgelaufen: ' + e.message;
  }
  if (my !== token) { c?.(); return; } // inzwischen weiternavigiert
  cleanup = c || null;
}

/** Holt das vom Service Worker abgelegte geteilte Bild (oder den geteilten Link) für den Import. */
async function takeShared() {
  if (!('caches' in window)) return;
  const cache = await caches.open('ghostline-geteilt');
  const res = await cache.match('geteilt');
  if (!res) return;
  await cache.delete('geteilt');
  const type = res.headers.get('content-type') || '';
  if (type.startsWith('image/')) {
    const blob = await res.blob();
    handoff.file = new File([blob], decodeURIComponent(res.headers.get('x-name') || ''), { type });
    return;
  }
  // Nur ein Link geteilt: klappt, wenn er direkt auf ein Bild zeigt und der Server es erlaubt
  const link = (await res.text()).match(/https?:\/\/\S+/)?.[0];
  try {
    const r = link && await fetch(link);
    const blob = r?.ok && await r.blob();
    if (blob?.type.startsWith('image/')) { handoff.file = new File([blob], '', { type: blob.type }); return; }
  } catch { /* gesperrt oder kein Bild */ }
  handoff.message = 'Das hat nicht geklappt. Teile das Bild selbst (lange draufdrücken), nicht den Link.';
}

// Ältere Ghostline noch woanders offen → Hinweis, eingebaute Vorlagen gehen trotzdem
const blockedNote = document.createElement('p');
blockedNote.className = 'blocked-note';
blockedNote.textContent = 'Ghostline ist noch in einem anderen Fenster offen. Bitte dort schließen, dann sind deine Bilder wieder da.';
window.addEventListener('gl-db-blocked', () => document.body.append(blockedNote));
window.addEventListener('gl-db-ready', () => { blockedNote.remove(); route(); });

// Browser-Gesten abfangen, damit nichts verrutscht oder aufpoppt (ergänzt das CSS, v. a. für iPhone/iPad)
const editable = t => t instanceof Element && t.closest('input, textarea, [contenteditable]');
document.addEventListener('gesturestart', e => e.preventDefault());              // Zwei-Finger-Zoom (Safari)
document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
document.addEventListener('dblclick', e => { if (!editable(e.target)) e.preventDefault(); });
document.addEventListener('contextmenu', e => { if (!editable(e.target)) e.preventDefault(); }); // langes Drücken
document.addEventListener('dragstart', e => { if (!editable(e.target)) e.preventDefault(); });

window.addEventListener('hashchange', route);
route();

// Offline-Fähigkeit; lokal beim Entwickeln aus, damit nichts Veraltetes hängen bleibt.
if ('serviceWorker' in navigator && !['localhost', '127.0.0.1'].includes(location.hostname)) {
  navigator.serviceWorker.register('sw.js').catch(e => console.warn('Service Worker:', e));
}
