// Sichern und Laden: alle eigenen Vorlagen und Fotos (mit Zeitraffer) in einer JSON-Datei.
// Damit lassen sich Bilder aufheben oder auf ein anderes Gerät bringen. Laden ergänzt nur, es überschreibt nichts.
import { listUser, saveUser, listPhotos, savePhoto } from './store.js';
import { h } from './ui.js';

const BLOB_KEYS = ['image', 'video'];

const toDataUrl = blob => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(r.result);
  r.onerror = () => reject(r.error);
  r.readAsDataURL(blob);
});

async function encode(item) {
  const out = { ...item };
  for (const k of BLOB_KEYS) if (item[k] instanceof Blob) out[k] = await toDataUrl(item[k]);
  return out;
}

async function decode(item) {
  const out = { ...item };
  for (const k of BLOB_KEYS) {
    if (typeof item[k] === 'string' && item[k].startsWith('data:')) out[k] = await (await fetch(item[k])).blob();
  }
  return out;
}

/** Erstellt die Sicherungsdatei und gibt sie zum Teilen oder Herunterladen. Ergebnis: Anzahl Vorlagen/Fotos. */
export async function exportAll() {
  const [vorlagen, fotos] = await Promise.all([listUser(), listPhotos()]);
  const data = {
    app: 'ghostline', version: 1, created: Date.now(),
    vorlagen: await Promise.all(vorlagen.map(encode)),
    fotos: await Promise.all(fotos.map(encode)),
  };
  const d = new Date();
  const name = `ghostline-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
  const file = new File([JSON.stringify(data)], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Ghostline-Sicherung' }); }
    catch (e) { if (e.name === 'AbortError') return null; download(file); }
  } else {
    download(file);
  }
  return { vorlagen: vorlagen.length, fotos: fotos.length };
}

function download(file) {
  const a = h('a', { href: URL.createObjectURL(file), download: file.name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

/** Liest eine Sicherung ein. Was es schon gibt (gleiche Kennung), bleibt unverändert. */
export async function importFile(file) {
  let data;
  try { data = JSON.parse(await file.text()); } catch { data = null; }
  if (data?.app !== 'ghostline' || !Array.isArray(data.vorlagen)) throw new Error('keine Sicherung');
  const haveT = new Set((await listUser()).map(t => t.id));
  const haveP = new Set((await listPhotos()).map(p => p.id));
  let vorlagen = 0, fotos = 0;
  for (const t of data.vorlagen) {
    if (!t?.id || haveT.has(t.id) || !(t.image || t.steps)) continue;
    await saveUser(await decode(t));
    vorlagen++;
  }
  for (const p of data.fotos || []) {
    if (!p?.id || haveP.has(p.id) || !p.image) continue;
    await savePhoto(await decode(p));
    fotos++;
  }
  return { vorlagen, fotos };
}
