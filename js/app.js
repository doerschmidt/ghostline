// Einstieg und einfacher Router über den Hash:
//   #/                 Bibliothek
//   #/zeichnen/<id>    Zeichenansicht
//   #/import           Bild importieren
import { showLibrary } from './library.js';
import { showDraw } from './draw.js';
import { showImport } from './import.js';

const app = document.getElementById('app');
let cleanup = null;
let token = 0;

async function route() {
  const my = ++token;
  if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } cleanup = null; }
  const [view, arg] = location.hash.replace(/^#\/?/, '').split('/');
  const fresh = document.createElement('div');
  fresh.className = 'view';
  app.replaceChildren(fresh);
  let c;
  try {
    if (view === 'zeichnen' && arg) c = await showDraw(fresh, decodeURIComponent(arg));
    else if (view === 'import') c = await showImport(fresh);
    else c = await showLibrary(fresh);
  } catch (e) {
    console.error(e);
    fresh.textContent = 'Da ist etwas schiefgelaufen: ' + e.message;
  }
  if (my !== token) { c?.(); return; } // inzwischen weiternavigiert
  cleanup = c || null;
}

window.addEventListener('hashchange', route);
route();

// Offline-Fähigkeit; lokal beim Entwickeln aus, damit nichts Veraltetes hängen bleibt.
if ('serviceWorker' in navigator && !['localhost', '127.0.0.1'].includes(location.hostname)) {
  navigator.serviceWorker.register('sw.js').catch(e => console.warn('Service Worker:', e));
}
