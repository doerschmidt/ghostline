// Offline-Cache. Bei jeder Änderung an den Dateien VERSION hochzählen.
const VERSION = 'ghostline-v12';
const SHARE = 'ghostline-geteilt'; // Ablage für Bilder, die aus anderen Apps geteilt wurden
const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'js/app.js',
  'js/ui.js',
  'js/store.js',
  'js/templates.js',
  'js/library.js',
  'js/draw.js',
  'js/import.js',
  'js/photos.js',
  'js/timelapse.js',
  'js/backup.js',
  'js/camera.js',
  'js/config.js',
  'js/pixabay.js',
  'js/vectorize.js',
  'js/vectorize-worker.js',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/maskable-512.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== SHARE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method === 'POST' && url.origin === location.origin && url.pathname.endsWith('/teilen')) {
    e.respondWith(receiveShare(e.request));
    return;
  }
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request)));
});


// Teilen aus anderen Apps (Web Share Target): Bild zwischenlagern, dann die App öffnen.
async function receiveShare(request) {
  try {
    const form = await request.formData();
    const file = form.getAll('image').find(f => f && f.size);
    const text = [form.get('url'), form.get('text')].filter(Boolean).join(' ');
    const cache = await caches.open(SHARE);
    await cache.put('geteilt', file
      ? new Response(file, { headers: { 'content-type': file.type || 'image/jpeg', 'x-name': encodeURIComponent(file.name || '') } })
      : new Response(text, { headers: { 'content-type': 'text/plain' } }));
  } catch { /* dann eben ohne Bild */ }
  return Response.redirect('./#/geteilt', 303);
}