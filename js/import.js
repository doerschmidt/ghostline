// Bild importieren: Bild wählen, automatisch in Linien umwandeln, Details einstellen, speichern.
import { h, s, icon, toast } from './ui.js';
import { saveUser } from './store.js';
import { detectMode } from './vectorize.js';
import { LEVELS } from './templates.js';

const MAX_SIDE = 640; // größere Bilder bringen kaum mehr Linien, kosten aber Rechenzeit

const difficultyOf = n => (n < 30 ? 1 : n < 90 ? 2 : 3);

function cleanName(file) {
  const base = (file || '').replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  return !base || /^(img|image|dsc|pxl|screenshot|bild)\b/i.test(base) || /^\d+$/.test(base) ? '' : base.slice(0, 40);
}

export async function showImport(root) {
  const worker = new Worker(new URL('./vectorize-worker.js', import.meta.url), { type: 'module' });
  let job = 0, result = null, imgUrl = null, mode = 'zeichnung', detail = 50, timer = 0;

  const fileIn = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: e => load(e.target.files[0]) });
  const pick = h('section.pick', {},
    h('button.btn.big', { onclick: () => fileIn.click() }, icon('image', 22), 'Bild auswählen'),
    h('p.hint', {}, 'Am besten klappen Ausmalbilder, Comics und Strichzeichnungen. Fotos gehen auch, werden aber unruhiger.'));

  const origImg = h('img.orig', { alt: '' });
  const art = s('svg', { class: 'preview-art' });
  const busy = h('div.busy', { hidden: true }, 'Rechne …');
  const stage = h('div.preview', {}, origImg, art, busy);
  const info = h('p.info');
  const modeSeg = h('div.seg', {},
    h('button', { 'data-k': 'zeichnung', onclick: () => setMode('zeichnung') }, 'Zeichnung'),
    h('button', { 'data-k': 'foto', onclick: () => setMode('foto') }, 'Foto'));
  const detailIn = h('input', {
    type: 'range', min: '0', max: '100', value: '50', 'aria-label': 'Details',
    oninput: e => { detail = +e.target.value; schedule(); },
  });
  const origToggle = h('label.check', {},
    h('input', { type: 'checkbox', onchange: e => stage.classList.toggle('with-orig', e.target.checked) }), 'Original zeigen');
  const nameIn = h('input.text', { type: 'text', maxLength: 40, placeholder: 'Name der Vorlage', 'aria-label': 'Name' });
  const saveBtn = h('button.btn.big', { onclick: save, disabled: true }, icon('check', 22), 'Speichern & zeichnen');

  const editor = h('section.editor', { hidden: true },
    stage, info,
    h('div.row', {}, h('span.label', {}, 'Art'), modeSeg),
    h('div.row', {}, h('span.label', {}, 'Details'), h('span.range', {}, h('small', {}, 'wenig'), detailIn, h('small', {}, 'viel'))),
    h('div.row', {}, origToggle),
    h('div.row', {}, nameIn),
    saveBtn,
    h('button.btn.ghost', { onclick: () => fileIn.click() }, 'Anderes Bild'));

  root.classList.add('importer');
  root.append(
    h('header.top', {},
      h('a.round', { href: '#/', 'aria-label': 'Zurück' }, icon('back')),
      h('h1', {}, 'Bild importieren')),
    pick, editor, fileIn);

  function updateSeg() {
    modeSeg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === mode)));
  }

  function setMode(k) { mode = k; updateSeg(); run(); }

  async function load(file) {
    if (!file) return;
    let bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch { toast('Dieses Bild lässt sich nicht öffnen'); return; }
    const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * k)), hh = Math.max(1, Math.round(bmp.height * k));
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = hh;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, hh); // durchsichtige Stellen = weißes Papier
    ctx.drawImage(bmp, 0, 0, w, hh);
    bmp.close?.();
    const data = ctx.getImageData(0, 0, w, hh);

    if (imgUrl) URL.revokeObjectURL(imgUrl);
    imgUrl = URL.createObjectURL(file);
    origImg.src = imgUrl;
    art.setAttribute('viewBox', `0 0 ${w} ${hh}`);
    stage.style.aspectRatio = `${w} / ${hh}`;
    mode = detectMode(data);
    updateSeg();
    nameIn.value = cleanName(file.name);
    fileIn.value = '';
    worker.postMessage({ type: 'image', img: data });
    pick.hidden = true;
    editor.hidden = false;
    run();
  }

  function schedule() { clearTimeout(timer); timer = setTimeout(run, 120); }

  function run() {
    busy.hidden = false;
    saveBtn.disabled = true;
    worker.postMessage({ type: 'run', id: ++job, opts: { mode, detail } });
  }

  worker.onmessage = e => {
    const m = e.data;
    if (m.id !== job) return; // veraltetes Ergebnis
    busy.hidden = true;
    if (m.error) { info.textContent = 'Fehler bei der Umwandlung: ' + m.error; return; }
    result = m;
    render();
  };
  worker.onerror = e => { busy.hidden = true; info.textContent = 'Fehler bei der Umwandlung: ' + (e.message || 'unbekannt'); };

  function render() {
    art.replaceChildren();
    const n = result.steps.length;
    result.steps.forEach((step, i) => {
      // Farbverlauf zeigt die Reihenfolge: zuerst Türkis, zum Schluss Pink
      const g = s('g', { stroke: `hsl(${170 + 160 * (n > 1 ? i / (n - 1) : 0)} 90% 62%)` });
      for (const d of step.p) g.append(s('path', { d }));
      art.append(g);
    });
    const c = result.strokeCount;
    if (!c) {
      info.textContent = 'Keine Linien gefunden. Stell die Details höher oder probier „Foto“.';
      saveBtn.disabled = true;
      return;
    }
    info.textContent = `${c} Striche in ${n} Schritten · ${LEVELS[difficultyOf(c)]}` +
      (c > 400 ? ' · ziemlich viel, vielleicht Details runterdrehen' : '');
    saveBtn.disabled = false;
  }

  async function save() {
    if (!result) return;
    const id = 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const tpl = {
      id,
      name: nameIn.value.trim() || 'Mein Bild',
      category: 'Meine',
      difficulty: difficultyOf(result.strokeCount),
      w: result.w,
      h: result.h,
      steps: result.steps,
      created: Date.now(),
      builtin: false,
    };
    try {
      await saveUser(tpl);
      location.hash = '#/zeichnen/' + id;
    } catch (e) {
      toast('Speichern hat nicht geklappt: ' + e.message, 3500);
    }
  }

  return () => {
    clearTimeout(timer);
    worker.terminate();
    if (imgUrl) URL.revokeObjectURL(imgUrl);
  };
}
