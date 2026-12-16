// Bildersuche über Pixabay: nur jugendfreie Treffer (SafeSearch), Suche auf Deutsch.
import { PIXABAY_KEY } from './config.js';

const cache = new Map(); // Pixabay verlangt, Ergebnisse zwischenzuspeichern statt ständig neu zu fragen

export async function searchImages(query, page = 1, lines = true) {
  const q = query.trim().replace(/\s+/g, ' ').slice(0, 80);
  if (!q) return { hits: [], total: 0 };
  const key = `${q.toLowerCase()}|${page}|${lines}`;
  if (cache.has(key)) return cache.get(key);
  const url = new URL('https://pixabay.com/api/');
  url.search = new URLSearchParams({
    key: PIXABAY_KEY,
    q: lines ? `${q} ausmalbild` : q,
    lang: 'de',
    safesearch: 'true',
    per_page: '30',
    page: String(page),
  });
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Suche fehlgeschlagen (${res.status})`);
  const data = await res.json();
  const result = {
    total: data.totalHits || 0,
    hits: (data.hits || []).map(h => ({
      id: h.id,
      thumb: h.webformatURL.replace('_640.', '_340.'),
      full: h.largeImageURL || h.webformatURL,
      w: h.webformatWidth,
      h: h.webformatHeight,
      tags: h.tags,
    })),
  };
  cache.set(key, result);
  return result;
}

/** Lädt das große Bild als Datei, damit es wie ein eigenes Bild importiert werden kann. */
export async function downloadImage(hit, name) {
  const res = await fetch(hit.full);
  if (!res.ok) throw new Error(`Bild nicht ladbar (${res.status})`);
  const blob = await res.blob();
  return new File([blob], `${name || 'bild'}.${blob.type.split('/')[1] || 'jpg'}`, { type: blob.type });
}
