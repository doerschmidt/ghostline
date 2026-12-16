// Rechnet die Linien-Umwandlung im Hintergrund, damit Regler flüssig bleiben.
import { convert } from './vectorize.js';

let img = null;

self.onmessage = e => {
  const m = e.data;
  if (m.type === 'image') { img = m.img; return; }
  if (m.type === 'run' && img) {
    try {
      self.postMessage({ id: m.id, ...convert(img, m.opts) });
    } catch (err) {
      self.postMessage({ id: m.id, error: String(err?.message || err) });
    }
  }
};
