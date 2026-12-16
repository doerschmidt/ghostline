// Kleine DOM-Helfer, Symbole und Bilder der Vorlagen.

/** Kurze Meldung unten am Rand, verschwindet von selbst. */
export function toast(text, ms = 4000) {
  document.querySelectorAll('.toast').forEach(t => t.remove());
  const el = document.createElement('p');
  el.className = 'toast';
  el.textContent = text;
  document.body.append(el);
  setTimeout(() => el.remove(), ms);
}

export const SVG_NS = 'http://www.w3.org/2000/svg';

/** Erzeugt ein HTML-Element: h('button.big', { onclick }, 'Text', kind) */
export function h(spec, attrs = {}, ...children) {
  const [tag, ...classes] = spec.split('.');
  const el = document.createElement(tag || 'div');
  if (classes.length) el.className = classes.join(' ');
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) el.append(c);
  return el;
}

function s(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}

// Eigene Strich-Symbole (24×24)
const ICONS = {
  back: 'M15 5l-7 7 7 7',
  plus: 'M12 5v14M5 12h14',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  unlock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 6.9-.9',
  torch: 'M13 3 6 13h5l-1 8 7-10h-5l1-8z',
  trash: 'M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 9.5a2.5 2.5 0 1 0 .01 0',
  check: 'M5 12l5 5 9-10',
  search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5 20 20',
  crop: 'M7 3v12a2 2 0 0 0 2 2h12M3 7h12a2 2 0 0 1 2 2v12',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 10a3.5 3.5 0 1 0 .01 0',
  share: 'M12 15V3M7 8l5-5 5 5M5 13v7h14v-7',
  play: 'M8 5v14l11-7z',
  rec: 'M12 6.5a5.5 5.5 0 1 0 .01 0Z',
  pause: 'M9 6v12M15 6v12',
  stop: 'M7 7h10v10H7Z',
  download: 'M12 3v12M7 10l5 5 5-5M5 15v5h14v-5',
  paste: 'M9 4h6v3H9zM9 5.5H6v15h12v-15h-3',
  wand: 'M4 20 15 9M14 4v3M12.5 5.5h3M19 9v3M17.5 10.5h3M18 3v2M17 4h2',
};

export function icon(name, size = 24) {
  const svg = s('svg', { viewBox: '0 0 24 24', width: size, height: size, class: 'icon', 'aria-hidden': 'true' });
  svg.append(s('path', { d: ICONS[name] }));
  return svg;
}

// Jede Vorlage wird als Bild-Maske angezeigt: Linien deckend, Papier durchsichtig.
// Eingebaute Vorlagen sind Vektorpfade, eigene Vorlagen ein gespeichertes PNG.
const urls = new Map();

export function artUrl(t) {
  if (urls.has(t.id)) return urls.get(t.id);
  let url;
  if (t.image) {
    url = URL.createObjectURL(t.image);
  } else {
    const paths = t.steps.flatMap(step => step.p).map(d => `<path d="${d}"/>`).join('');
    const sw = (Math.max(t.w, t.h) / 110).toFixed(2);
    url = 'data:image/svg+xml,' + encodeURIComponent(
      `<svg xmlns="${SVG_NS}" viewBox="0 0 ${t.w} ${t.h}" width="${t.w}" height="${t.h}" fill="none" stroke="#000" ` +
      `stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`);
  }
  urls.set(t.id, url);
  return url;
}

export function forgetArt(id) {
  const url = urls.get(id);
  if (url?.startsWith('blob:')) URL.revokeObjectURL(url);
  urls.delete(id);
}

/** Element, das die Vorlage in der Farbe --c zeigt. */
export function artEl(t, cls = 'art') {
  const el = h('div.' + cls);
  el.style.setProperty('--m', `url("${artUrl(t)}")`);
  return el;
}
