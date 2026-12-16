// Eigenes Bild hinzufügen: Weiß wird durchsichtig, die Linien bleiben, so wie sie sind.
import { h, icon, artEl, forgetArt } from './ui.js';
import { saveUser, handoff } from './store.js';

const MAX_SIDE = 1800; // genug für feine Ausmalbilder, ohne den Speicher zu sprengen

/** Graustufen → Deckkraft: dunkle Linien deckend, helles Papier durchsichtig. Ränder werden abgeschnitten. */
async function prepare(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * k)), hh = Math.max(1, Math.round(bmp.height * k));
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = hh;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, hh);
  ctx.drawImage(bmp, 0, 0, w, hh);
  bmp.close?.();

  const img = ctx.getImageData(0, 0, w, hh), d = img.data;
  let x0 = w, y0 = hh, x1 = -1, y1 = -1;
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const a = Math.round(Math.min(1, Math.max(0, (232 - lum) / 172)) * 255);
    d[i] = d[i + 1] = d[i + 2] = 0;
    d[i + 3] = a;
    if (a > 40) {
      const x = p % w, y = (p / w) | 0;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return null; // nur leeres Papier
  ctx.putImageData(img, 0, 0);

  const pad = Math.round(Math.max(w, hh) * 0.02);
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
  x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(hh - 1, y1 + pad);
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
  const out = document.createElement('canvas');
  out.width = cw; out.height = ch;
  out.getContext('2d').drawImage(canvas, x0, y0, cw, ch, 0, 0, cw, ch);
  const blob = await new Promise(r => out.toBlob(r, 'image/png'));
  return { blob, w: cw, h: ch };
}

function nameFrom(file) {
  const base = (file?.name || '').replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  return !base || /^(img|image|dsc|pxl|screenshot|bild|download)\b/i.test(base) || /^\d+$/.test(base) ? '' : base.slice(0, 40);
}

export async function showImport(root) {
  let current = null; // { blob, w, h, tempId }

  const fileIn = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: e => load(e.target.files[0]) });
  const choose = () => fileIn.click();

  const empty = h('div.import-empty', {},
    h('button.btn.big', { onclick: choose }, icon('plus', 22), 'Bild wählen'));
  const paper = h('div.paper');
  const nameIn = h('input.text', { type: 'text', maxLength: 40, placeholder: 'Wie heißt das Bild?', 'aria-label': 'Name' });
  const saveBtn = h('button.btn.big', { onclick: save }, icon('check', 22), 'Los geht’s');
  const editor = h('div.import-edit', { hidden: true },
    paper, nameIn, saveBtn,
    h('button.link', { onclick: choose }, 'Anderes Bild'));
  const oops = h('p.oops', { hidden: true }, 'Auf dem Bild ist nichts zu sehen. Probier ein anderes.');

  root.classList.add('page', 'importer');
  root.append(
    h('header.top', {},
      h('a.round', { href: '#/', 'aria-label': 'Zurück' }, icon('back')),
      h('h1', {}, 'Neues Bild')),
    empty, oops, editor, fileIn);

  async function load(file) {
    if (!file) return;
    fileIn.value = '';
    saveBtn.disabled = true;
    let res;
    try { res = await prepare(file); } catch { res = null; }
    oops.hidden = !!res;
    if (!res) return;
    if (current) forgetArt(current.tempId);
    current = { ...res, tempId: 'tmp' + Date.now() };
    paper.replaceChildren(artEl({ id: current.tempId, image: res.blob, w: res.w, h: res.h }));
    paper.style.aspectRatio = `${res.w} / ${res.h}`;
    nameIn.value = nameFrom(file);
    empty.hidden = true;
    editor.hidden = false;
    saveBtn.disabled = false;
  }

  async function save() {
    if (!current) return;
    saveBtn.disabled = true;
    const id = 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    try {
      await saveUser({ id, name: nameIn.value.trim() || 'Mein Bild', w: current.w, h: current.h, image: current.blob, created: Date.now() });
      location.hash = '#/zeichnen/' + id;
    } catch {
      saveBtn.disabled = false;
      oops.textContent = 'Speichern hat nicht geklappt. Ist der Speicher voll?';
      oops.hidden = false;
    }
  }

  // Bild wurde schon auf der Übersicht ausgewählt
  if (handoff.file) { const f = handoff.file; handoff.file = null; load(f); }

  return () => { if (current) forgetArt(current.tempId); };
}
