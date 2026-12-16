// Eigenes Bild hinzufügen: zuschneiden, Hintergrund entfernen, dann 1:1 (Weiß durchsichtig) oder als Linien.
import { h, icon, artEl, forgetArt } from './ui.js';
import { saveUser, handoff } from './store.js';
import { detectMode } from './vectorize.js';

const MAX_SIDE = 1800; // Original: genug für feine Ausmalbilder, ohne den Speicher zu sprengen
const WORK_SIDE = 900; // Linien: Arbeitsgröße der Umwandlung
const FULL = { x: 0, y: 0, w: 1, h: 1 };

function canvas(w, hh) {
  const c = document.createElement('canvas');
  c.width = w; c.height = hh;
  return c;
}

/** Lädt das Bild auf weißem Papier in eine Leinwand (höchstens MAX_SIDE Pixel). */
async function loadColor(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const c = canvas(Math.max(1, Math.round(bmp.width * k)), Math.max(1, Math.round(bmp.height * k)));
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  return c;
}

/**
 * Hintergrund entfernen: Flächen, die vom Bildrand aus mit ähnlicher Farbe erreichbar sind, werden weiß.
 * Funktioniert bei ruhigen Hintergründen (Papier, Tisch, Himmel), nicht bei wildem Durcheinander.
 */
function clearBackground({ width: w, height: hh, data: d }, tol = 70) {
  const seed = new Int32Array(w * hh).fill(-1);
  const queue = new Int32Array(w * hh);
  let qh = 0, qt = 0;
  const push = (i, s) => { if (seed[i] === -1) { seed[i] = s; queue[qt++] = i; } };
  for (let x = 0; x < w; x++) { push(x, x); push((hh - 1) * w + x, (hh - 1) * w + x); }
  for (let y = 0; y < hh; y++) { push(y * w, y * w); push(y * w + w - 1, y * w + w - 1); }
  const near = (i, s) => Math.abs(d[i * 4] - d[s * 4]) + Math.abs(d[i * 4 + 1] - d[s * 4 + 1]) + Math.abs(d[i * 4 + 2] - d[s * 4 + 2]) < tol;
  while (qh < qt) {
    const i = queue[qh++], s = seed[i], x = i % w;
    if (x > 0 && seed[i - 1] === -1 && near(i - 1, s)) push(i - 1, s);
    if (x < w - 1 && seed[i + 1] === -1 && near(i + 1, s)) push(i + 1, s);
    if (i >= w && seed[i - w] === -1 && near(i - w, s)) push(i - w, s);
    if (i < w * (hh - 1) && seed[i + w] === -1 && near(i + w, s)) push(i + w, s);
  }
  for (let i = 0; i < seed.length; i++) if (seed[i] !== -1) d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255;
}

/** Ausschnitt → durchsichtiges Original (Ränder abgeschnitten) und farbiges Arbeitsbild für die Linien. */
async function process(color, crop, removeBg) {
  const sx = Math.round(crop.x * color.width), sy = Math.round(crop.y * color.height);
  const sw = Math.max(1, Math.round(crop.w * color.width)), sh = Math.max(1, Math.round(crop.h * color.height));
  const src = color.getContext('2d', { willReadFrequently: true }).getImageData(sx, sy, sw, sh);
  if (removeBg) clearBackground(src);
  const cut = canvas(sw, sh);
  cut.getContext('2d').putImageData(src, 0, 0);

  // Graustufen → Deckkraft: dunkle Linien deckend, helles Papier durchsichtig
  const img = new ImageData(new Uint8ClampedArray(src.data), sw, sh), d = img.data;
  let x0 = sw, y0 = sh, x1 = -1, y1 = -1;
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const a = Math.round(Math.min(1, Math.max(0, (232 - lum) / 172)) * 255);
    d[i] = d[i + 1] = d[i + 2] = 0;
    d[i + 3] = a;
    if (a > 40) {
      const x = p % sw, y = (p / sw) | 0;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return null; // nur leeres Papier
  const pad = Math.round(Math.max(sw, sh) * 0.02);
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
  x1 = Math.min(sw - 1, x1 + pad); y1 = Math.min(sh - 1, y1 + pad);
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1;

  const alpha = canvas(sw, sh);
  alpha.getContext('2d').putImageData(img, 0, 0);
  const out = canvas(cw, ch);
  out.getContext('2d').drawImage(alpha, x0, y0, cw, ch, 0, 0, cw, ch);
  const blob = await new Promise(r => out.toBlob(r, 'image/png'));

  // Kleine Bilder werden fürs Arbeitsbild vergrößert, damit die Linien nicht zerfransen
  const k = Math.min(3, WORK_SIDE / Math.max(cw, ch));
  const ww = Math.max(1, Math.round(cw * k)), wh = Math.max(1, Math.round(ch * k));
  const work = canvas(ww, wh);
  const wctx = work.getContext('2d', { willReadFrequently: true });
  wctx.imageSmoothingQuality = 'high';
  wctx.drawImage(cut, x0, y0, cw, ch, 0, 0, ww, wh);
  const workData = wctx.getImageData(0, 0, ww, wh);
  return { original: { blob, w: cw, h: ch }, work: workData, kind: detectMode(workData) };
}

/** Zuschneide-Rahmen über dem Bild: Ecken ziehen oder ganzen Rahmen verschieben. */
function cropper(color, start, onDone) {
  const crop = { ...start };
  const handles = ['nw', 'ne', 'sw', 'se'].map(c => h('span.handle', { 'data-c': c }));
  const box = h('div.crop-box', {}, ...handles);
  const pic = h('img', { src: color.toDataURL('image/jpeg', 0.85), alt: '' });
  const area = h('div.crop', {}, pic, box);
  const place = () => Object.assign(box.style, {
    left: crop.x * 100 + '%', top: crop.y * 100 + '%', width: crop.w * 100 + '%', height: crop.h * 100 + '%',
  });
  let drag = null;
  box.addEventListener('pointerdown', e => {
    e.preventDefault();
    box.setPointerCapture(e.pointerId);
    drag = { c: e.target.dataset.c || 'move', x: e.clientX, y: e.clientY, from: { ...crop } };
  });
  box.addEventListener('pointermove', e => {
    if (!drag) return;
    const r = area.getBoundingClientRect();
    const dx = (e.clientX - drag.x) / r.width, dy = (e.clientY - drag.y) / r.height, f = drag.from, MIN = 0.06;
    if (drag.c === 'move') {
      crop.x = Math.min(1 - f.w, Math.max(0, f.x + dx));
      crop.y = Math.min(1 - f.h, Math.max(0, f.y + dy));
    } else {
      let x0 = f.x, y0 = f.y, x1 = f.x + f.w, y1 = f.y + f.h;
      if (drag.c.includes('w')) x0 = Math.min(x1 - MIN, Math.max(0, x0 + dx));
      if (drag.c.includes('e')) x1 = Math.max(x0 + MIN, Math.min(1, x1 + dx));
      if (drag.c.includes('n')) y0 = Math.min(y1 - MIN, Math.max(0, y0 + dy));
      if (drag.c.includes('s')) y1 = Math.max(y0 + MIN, Math.min(1, y1 + dy));
      Object.assign(crop, { x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
    }
    place();
  });
  const end = () => { drag = null; };
  box.addEventListener('pointerup', end);
  box.addEventListener('pointercancel', end);
  place();
  return h('div.crop-edit', {},
    area,
    h('div.row2', {},
      h('button.btn.soft', { onclick: () => { Object.assign(crop, FULL); place(); } }, 'Ganzes Bild'),
      h('button.btn', { onclick: () => onDone(crop) }, icon('check', 20), 'Fertig')));
}

function nameFrom(file) {
  const base = (file?.name || '').replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  return !base || /^(img|image|dsc|pxl|screenshot|bild|download)\b/i.test(base) || /^\d+$/.test(base) ? '' : base.slice(0, 40);
}

export async function showImport(root) {
  const worker = new Worker(new URL('./vectorize-worker.js', import.meta.url), { type: 'module' });
  let color = null;          // geladenes Bild
  let crop = { ...FULL };
  let removeBg = false;
  let src = null;            // Ergebnis von process()
  let style = 'original';
  let styleChosen = false;   // hat jemand selbst umgeschaltet?
  let detail = 50;
  let lines = null;          // letzte Umwandlung { w, h, steps }
  let job = 0, timer = 0, previewId = null;

  const fileIn = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: e => load(e.target.files[0], '') });
  const choose = () => fileIn.click();

  const empty = h('div.import-empty', {}, h('button.btn.big', { onclick: choose }, icon('plus', 22), 'Bild wählen'));
  const busy = h('div.busy', { hidden: true });
  const paper = h('div.paper');
  const paperWrap = h('div.paper-wrap', {}, paper, busy);
  const styleSeg = h('div.seg', {},
    h('button', { 'data-k': 'original', onclick: () => { styleChosen = true; setStyle('original'); } }, 'Original'),
    h('button', { 'data-k': 'linien', onclick: () => { styleChosen = true; setStyle('linien'); } }, 'Linien'));
  const detailIn = h('input', {
    type: 'range', min: '0', max: '100', value: '50', 'aria-label': 'Wie viele Linien',
    oninput: e => { detail = +e.target.value; clearTimeout(timer); timer = setTimeout(run, 150); },
  });
  const detailRow = h('div.detail', { hidden: true }, h('small', {}, 'wenig'), detailIn, h('small', {}, 'viel'));
  const bgBtn = h('button.pill', { onclick: toggleBg }, icon('wand', 20), 'Hintergrund weg');
  const tools = h('div.tools', {},
    h('button.pill', { onclick: openCrop }, icon('crop', 20), 'Zuschneiden'),
    bgBtn);
  const nameIn = h('input.text', { type: 'text', maxLength: 40, placeholder: 'Wie heißt das Bild?', 'aria-label': 'Name' });
  const saveBtn = h('button.btn.big', { onclick: save }, icon('check', 22), 'Los geht’s');
  const editor = h('div.import-edit', { hidden: true },
    paperWrap, tools, styleSeg, detailRow, nameIn, saveBtn,
    h('button.link', { onclick: choose }, 'Anderes Bild'));
  const cropHost = h('div', { hidden: true });
  const oops = h('p.oops', { hidden: true });

  root.classList.add('page', 'importer');
  root.append(
    h('header.top', {},
      h('a.round', { href: '#/', 'aria-label': 'Zurück' }, icon('back')),
      h('h1', {}, 'Neues Bild')),
    empty, oops, editor, cropHost, fileIn);

  function say(text) { oops.textContent = text || ''; oops.hidden = !text; }

  function show(t) {
    if (previewId) forgetArt(previewId);
    previewId = 'tmp' + Date.now() + Math.random();
    paper.replaceChildren(artEl({ ...t, id: previewId }));
    paper.style.aspectRatio = `${t.w} / ${t.h}`;
  }

  function setStyle(k) {
    style = k;
    styleSeg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === k)));
    detailRow.hidden = k !== 'linien';
    if (k === 'original') {
      busy.hidden = true;
      saveBtn.disabled = false;
      show({ image: src.original.blob, w: src.original.w, h: src.original.h });
    } else {
      if (lines) show(lines);
      run();
    }
  }

  function run() {
    if (!src || style !== 'linien') return;
    busy.hidden = false;
    saveBtn.disabled = true;
    worker.postMessage({ type: 'run', id: ++job, opts: { mode: src.kind, detail } });
  }

  worker.onmessage = e => {
    const m = e.data;
    if (m.id !== job || style !== 'linien') return;
    busy.hidden = true;
    if (m.error || !m.strokeCount) { saveBtn.disabled = true; return; }
    lines = { w: m.w, h: m.h, steps: m.steps };
    show(lines);
    saveBtn.disabled = false;
  };

  /** Ausschnitt und Hintergrund neu berechnen, dann Vorschau aktualisieren. */
  async function rebuild() {
    saveBtn.disabled = true;
    busy.hidden = false;
    let res;
    try { res = await process(color, crop, removeBg); } catch { res = null; }
    busy.hidden = true;
    if (!res) { say('Auf dem Bild ist nichts zu sehen. Probier einen anderen Ausschnitt.'); return; }
    say('');
    src = res;
    lines = null;
    worker.postMessage({ type: 'image', img: res.work });
    setStyle(styleChosen ? style : res.kind === 'foto' ? 'linien' : 'original');
  }

  function toggleBg() {
    removeBg = !removeBg;
    bgBtn.classList.toggle('on', removeBg);
    rebuild();
  }

  function openCrop() {
    editor.hidden = true;
    cropHost.hidden = false;
    cropHost.replaceChildren(cropper(color, crop, c => {
      crop = { ...c };
      cropHost.hidden = true;
      cropHost.replaceChildren();
      editor.hidden = false;
      rebuild();
    }));
  }

  async function load(file, name) {
    if (!file) return;
    fileIn.value = '';
    try { color = await loadColor(file); } catch { say('Dieses Bild lässt sich nicht öffnen.'); return; }
    crop = { ...FULL };
    removeBg = false;
    bgBtn.classList.remove('on');
    styleChosen = false;
    nameIn.value = name || nameFrom(file);
    empty.hidden = true;
    cropHost.hidden = true;
    editor.hidden = false;
    await rebuild();
  }

  async function save() {
    if (!src) return;
    saveBtn.disabled = true;
    const id = 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const base = { id, name: nameIn.value.trim() || 'Mein Bild', created: Date.now() };
    const tpl = style === 'linien' && lines
      ? { ...base, w: lines.w, h: lines.h, steps: lines.steps }
      : { ...base, w: src.original.w, h: src.original.h, image: src.original.blob };
    try {
      await saveUser(tpl);
      location.hash = '#/zeichnen/' + id;
    } catch {
      saveBtn.disabled = false;
      say('Speichern hat nicht geklappt. Ist der Speicher voll?');
    }
  }

  // Bild wurde schon in der Übersicht ausgewählt oder in der Suche angetippt
  if (handoff.file) {
    const { file, name } = handoff;
    handoff.file = null; handoff.name = '';
    load(file, name);
  } else if (handoff.message) {
    say(handoff.message);
  }
  handoff.message = '';

  return () => {
    clearTimeout(timer);
    worker.terminate();
    if (previewId) forgetArt(previewId);
  };
}
