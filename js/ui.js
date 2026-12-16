// Kleine DOM-Helfer, Symbole und Vorschaubilder.

export const SVG_NS = 'http://www.w3.org/2000/svg';

/** Erzeugt ein HTML-Element: h('button.big', { onclick }, 'Text', kind) */
export function h(spec, attrs = {}, ...children) {
  const [tag, ...classes] = spec.split('.');
  const el = document.createElement(tag || 'div');
  if (classes.length) el.className = classes.join(' ');
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) el.append(c);
  return el;
}

export function s(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}

// Eigene Strich-Symbole (24×24)
const ICONS = {
  back: 'M15 5l-7 7 7 7',
  prev: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  plus: 'M12 5v14M5 12h14',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  unlock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 6.9-.9',
  sliders: 'M4 7h9M17 7h3M15 5v4M4 17h3M11 17h9M9 15v4',
  torch: 'M13 3 6 13h5l-1 8 7-10h-5l1-8z',
  focus: 'M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3M12 10a2 2 0 1 0 .01 0',
  center: 'M12 3v4M12 17v4M3 12h4M17 12h4M12 10a2 2 0 1 0 .01 0',
  trash: 'M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15.5 8.5a1.5 1.5 0 1 0 .01 0',
  close: 'M6 6l12 12M18 6 6 18',
  check: 'M5 12l5 5 9-10',
  help: 'M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.5',
};

export function icon(name, size = 24) {
  const svg = s('svg', { viewBox: '0 0 24 24', width: size, height: size, class: 'icon', 'aria-hidden': 'true' });
  svg.append(s('path', { d: ICONS[name] }));
  return svg;
}

/** Vorschaubild einer Vorlage (alle Striche). */
export function thumbnail(t) {
  const svg = s('svg', { viewBox: `0 0 ${t.w} ${t.h}`, class: 'thumb', preserveAspectRatio: 'xMidYMid meet' });
  const g = s('g');
  for (const step of t.steps) for (const d of step.p) g.append(s('path', { d }));
  svg.append(g);
  return svg;
}

let toastTimer;
export function toast(text, ms = 1800) {
  let el = document.querySelector('.toast');
  if (!el) { el = h('div.toast', { role: 'status' }); document.body.append(el); }
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}
