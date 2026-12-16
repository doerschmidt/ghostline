// Zeichenansicht: Kamerabild vom Blatt, Vorlage darüber, Schritt für Schritt.
import { h, s, icon, toast } from './ui.js';
import { getTemplate, prefs } from './store.js';

export const COLORS = { pink: '#ff2d78', blau: '#1d6bff', gruen: '#00a86b', schwarz: '#111111' };
const MODES = [['schritte', 'Schritte'], ['striche', 'Striche'], ['alles', 'Alles']];

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
const angle = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);

export async function showDraw(root, id) {
  const t = await getTemplate(id);
  if (!t) { location.replace('#/'); return; }

  // Alle Striche in Zeichenreihenfolge, mit Schrittnummer
  const flat = [];
  t.steps.forEach((step, si) => step.p.forEach(d => flat.push({ d, si })));
  const firstOfStep = t.steps.map((_, si) => Math.max(0, flat.findIndex(f => f.si === si)));

  const saved = prefs.get('prog:' + id, { step: 0, stroke: 0 });
  const st = {
    mode: prefs.get('mode', 'schritte'),
    step: clamp(saved.step | 0, 0, t.steps.length - 1),
    stroke: clamp(saved.stroke | 0, 0, flat.length - 1),
    opacity: prefs.get('opacity', 0.9),
    color: prefs.get('color', 'pink'),
    locked: false,
  };
  if (!MODES.some(([k]) => k === st.mode)) st.mode = 'schritte';
  const pos = { tx: 0, ty: 0, s: 1, r: 0, ...prefs.get('pos:' + id, {}) };

  // ---------- Aufbau ----------
  const video = h('video', { playsInline: true, muted: true, autoplay: true });
  const svg = s('svg', { viewBox: `0 0 ${t.w} ${t.h}`, class: 'art' });
  const paths = flat.map(f => { const p = s('path', { d: f.d, pathLength: '1' }); svg.append(p); return p; });
  const overlay = h('div.overlay', {}, svg);
  const nocam = h('div.nocam', { hidden: true });
  const stage = h('div.stage', {}, video, nocam, overlay);

  const stepTitle = h('span.step-title');
  const lockBtn = h('button.round', { 'aria-label': 'Vorlage fixieren', onclick: toggleLock }, icon('unlock'));
  const panelBtn = h('button.round', { 'aria-label': 'Einstellungen', onclick: () => togglePanel() }, icon('sliders'));
  const top = h('div.bar.bar-top', {},
    h('a.round', { href: '#/', 'aria-label': 'Zur Übersicht' }, icon('back')),
    h('div.title', {}, h('span.name', {}, t.name), stepTitle),
    lockBtn, panelBtn);

  const prevBtn = h('button.nav', { 'aria-label': 'Zurück', onclick: prev }, icon('prev', 30));
  const nextBtn = h('button.nav.primary', { 'aria-label': 'Weiter', onclick: next }, icon('next', 30));
  const counter = h('div.counter', { 'aria-live': 'polite' });
  const bottom = h('div.bar.bar-bottom', {}, prevBtn, counter, nextBtn);

  const modeSeg = h('div.seg', {}, ...MODES.map(([k, label]) =>
    h('button', { 'data-k': k, onclick: () => setMode(k) }, label)));
  const opacityIn = h('input', {
    type: 'range', min: '15', max: '100', value: String(Math.round(st.opacity * 100)), 'aria-label': 'Deckkraft',
    oninput: e => { st.opacity = e.target.value / 100; prefs.set('opacity', st.opacity); paint(); },
  });
  const swatches = h('div.swatches', {}, ...Object.entries(COLORS).map(([k, c]) =>
    h('button.swatch', { 'data-k': k, style: `--c:${c}`, 'aria-label': `Farbe ${k}`, onclick: () => { st.color = k; prefs.set('color', k); paint(); updatePanel(); } })));
  const torchBtn = h('button.pill', { hidden: true, onclick: toggleTorch }, icon('torch', 20), 'Licht');
  const camLockBtn = h('button.pill', { hidden: true, onclick: toggleCamLock }, icon('focus', 20), 'Bild fixieren');
  const resetBtn = h('button.pill', { onclick: resetPos }, icon('center', 20), 'Mitte');
  const panel = h('div.panel', { hidden: true },
    h('div.row', {}, h('span.label', {}, 'Modus'), modeSeg),
    h('div.row', {}, h('span.label', {}, 'Deckkraft'), opacityIn),
    h('div.row', {}, h('span.label', {}, 'Farbe'), swatches),
    h('div.row.tools', {}, torchBtn, camLockBtn, resetBtn));

  const finish = h('div.finish', { hidden: true },
    h('div.finish-card', {},
      h('h2', {}, 'Fertig!'),
      h('p', {}, `${t.name} ist geschafft. Stark.`),
      h('div.finish-actions', {},
        h('button.btn.ghost', { onclick: restart }, 'Nochmal'),
        h('a.btn', { href: '#/' }, 'Zur Übersicht'))));

  root.classList.add('draw');
  root.append(stage, top, bottom, panel, finish);

  // ---------- Darstellung ----------
  let base = { w: 0, h: 0, k: 1, min: 1, cx: 0, cy: 0 };
  function layout() {
    const r = stage.getBoundingClientRect();
    const k = Math.min(r.width * 0.84 / t.w, r.height * 0.7 / t.h);
    base = { w: t.w * k, h: t.h * k, k, min: Math.min(r.width, r.height), cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
    overlay.style.width = base.w + 'px';
    overlay.style.height = base.h + 'px';
    applyTransform();
  }
  function applyTransform() {
    overlay.style.transform =
      `translate(-50%, -50%) translate(${pos.tx * base.min}px, ${pos.ty * base.min}px) rotate(${pos.r}rad) scale(${pos.s})`;
    svg.style.setProperty('--sw', (3 / (base.k * pos.s)).toFixed(3)); // immer etwa 3 px breit
  }

  function paint(animate = false) {
    svg.style.setProperty('--c', COLORS[st.color] || COLORS.pink);
    overlay.style.opacity = st.opacity;
    paths.forEach((p, i) => {
      const f = flat[i];
      let cls;
      if (st.mode === 'alles') cls = 'cur';
      else if (st.mode === 'schritte') cls = f.si < st.step ? 'done' : f.si === st.step ? 'cur' : 'off';
      else cls = i < st.stroke ? 'done' : i === st.stroke ? 'cur' : 'off';
      p.setAttribute('class', cls);
      p.style.animationDelay = '';
    });
    if (animate && st.mode !== 'alles') {
      void svg.getBoundingClientRect(); // Animation neu starten
      paths.filter(p => p.getAttribute('class') === 'cur').forEach((p, k) => {
        p.classList.add('anim');
        p.style.animationDelay = (k * 0.3) + 's';
      });
    }
    if (st.mode === 'schritte') {
      counter.textContent = `Schritt ${st.step + 1} / ${t.steps.length}`;
      stepTitle.textContent = t.steps[st.step].t || '';
    } else if (st.mode === 'striche') {
      counter.textContent = `Strich ${st.stroke + 1} / ${flat.length}`;
      stepTitle.textContent = t.steps[flat[st.stroke].si].t || '';
    } else {
      counter.textContent = 'Ganzes Bild';
      stepTitle.textContent = '';
    }
    const idx = st.mode === 'schritte' ? st.step : st.stroke;
    prevBtn.disabled = st.mode === 'alles' || idx === 0;
    nextBtn.disabled = st.mode === 'alles';
  }

  function updatePanel() {
    modeSeg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === st.mode)));
    swatches.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === st.color)));
  }

  function togglePanel(force) {
    panel.hidden = force ?? !panel.hidden;
    panelBtn.classList.toggle('on', !panel.hidden);
  }

  // ---------- Ablauf ----------
  const saveProgress = () => prefs.set('prog:' + id, { step: st.step, stroke: st.stroke });

  function next() {
    if (st.mode === 'schritte') {
      if (st.step >= t.steps.length - 1) return done();
      st.step++;
    } else if (st.mode === 'striche') {
      if (st.stroke >= flat.length - 1) return done();
      st.stroke++;
    } else return;
    saveProgress();
    paint(true);
  }

  function prev() {
    if (st.mode === 'schritte' && st.step > 0) st.step--;
    else if (st.mode === 'striche' && st.stroke > 0) st.stroke--;
    else return;
    saveProgress();
    paint(true);
  }

  function setMode(k) {
    if (k === st.mode) return;
    if (k === 'striche') st.stroke = st.mode === 'schritte' ? firstOfStep[st.step] : st.stroke;
    if (k === 'schritte' && st.mode === 'striche') st.step = flat[st.stroke].si;
    st.mode = k;
    prefs.set('mode', k);
    saveProgress();
    updatePanel();
    paint(true);
  }

  function done() {
    prefs.remove('prog:' + id);
    finish.hidden = false;
  }

  function restart() {
    st.step = 0; st.stroke = 0;
    finish.hidden = true;
    paint(true);
  }

  function toggleLock() {
    st.locked = !st.locked;
    lockBtn.replaceChildren(icon(st.locked ? 'lock' : 'unlock'));
    lockBtn.classList.toggle('on', st.locked);
    lockBtn.setAttribute('aria-label', st.locked ? 'Vorlage lösen' : 'Vorlage fixieren');
    root.classList.toggle('locked', st.locked);
    pointers.clear();
    toast(st.locked ? 'Vorlage fixiert' : 'Vorlage lässt sich wieder verschieben');
  }

  function resetPos() {
    Object.assign(pos, { tx: 0, ty: 0, s: 1, r: 0 });
    prefs.remove('pos:' + id);
    applyTransform();
  }

  // ---------- Gesten: ein Finger verschiebt, zwei Finger zoomen und drehen ----------
  const pointers = new Map();
  let g0 = null;
  const snapshot = () => { g0 = { pos: { ...pos }, pts: new Map([...pointers].map(([k, v]) => [k, { ...v }])) }; };

  stage.addEventListener('pointerdown', e => {
    if (st.locked) return;
    if (!panel.hidden) togglePanel(false);
    stage.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    snapshot();
  });
  stage.addEventListener('pointermove', e => {
    if (!pointers.has(e.pointerId) || !g0) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const ids = [...g0.pts.keys()].filter(k => pointers.has(k));
    if (!ids.length) return;
    const m = base.min;
    if (ids.length === 1) {
      const a0 = g0.pts.get(ids[0]), a1 = pointers.get(ids[0]);
      pos.tx = g0.pos.tx + (a1.x - a0.x) / m;
      pos.ty = g0.pos.ty + (a1.y - a0.y) / m;
    } else {
      const [i, j] = ids;
      const p0 = g0.pts.get(i), q0 = g0.pts.get(j), p1 = pointers.get(i), q1 = pointers.get(j);
      const c0 = mid(p0, q0), c1 = mid(p1, q1);
      const newS = clamp(g0.pos.s * dist(p1, q1) / Math.max(10, dist(p0, q0)), 0.15, 8);
      const k = newS / g0.pos.s;
      const da = angle(p1, q1) - angle(p0, q0);
      // Der Punkt unter den Fingern bleibt unter den Fingern.
      const ox = base.cx + g0.pos.tx * m, oy = base.cy + g0.pos.ty * m;
      const vx = (ox - c0.x) * k, vy = (oy - c0.y) * k;
      const cos = Math.cos(da), sin = Math.sin(da);
      pos.tx = (c1.x + vx * cos - vy * sin - base.cx) / m;
      pos.ty = (c1.y + vx * sin + vy * cos - base.cy) / m;
      pos.s = newS;
      pos.r = g0.pos.r + da;
    }
    applyTransform();
  });
  const endPointer = e => {
    if (!pointers.delete(e.pointerId)) return;
    snapshot();
    prefs.set('pos:' + id, pos);
  };
  stage.addEventListener('pointerup', endPointer);
  stage.addEventListener('pointercancel', endPointer);
  stage.addEventListener('wheel', e => {
    e.preventDefault();
    if (st.locked) return;
    pos.s = clamp(pos.s * Math.exp(-e.deltaY * 0.0015), 0.15, 8);
    applyTransform();
    prefs.set('pos:' + id, pos);
  }, { passive: false });

  // ---------- Kamera ----------
  let stream = null, track = null, caps = {}, closed = false, torchOn = false, camLocked = false;

  function noCamera(msg) {
    nocam.hidden = false;
    nocam.textContent = msg;
    root.classList.add('no-camera');
  }

  async function startCamera() {
    if (!navigator.mediaDevices?.getUserMedia) return noCamera('Dieser Browser gibt die Kamera nicht frei.');
    try {
      const ms = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
      });
      if (closed) { ms.getTracks().forEach(tr => tr.stop()); return; }
      stream = ms;
      video.srcObject = ms;
      await video.play().catch(() => {});
      track = ms.getVideoTracks()[0];
      caps = track.getCapabilities?.() || {};
      torchBtn.hidden = !caps.torch;
      camLockBtn.hidden = !(caps.exposureMode?.includes('manual') || caps.focusMode?.includes('manual'));
    } catch (e) {
      noCamera(e.name === 'NotAllowedError'
        ? 'Die Kamera ist nicht erlaubt. Bitte in den Browser-Einstellungen für diese Seite freigeben.'
        : 'Keine Kamera gefunden. Die Vorlage kannst du trotzdem ansehen.');
    }
  }

  async function toggleTorch() {
    try {
      await track.applyConstraints({ advanced: [{ torch: !torchOn }] });
      torchOn = !torchOn;
      torchBtn.classList.toggle('on', torchOn);
    } catch { toast('Das Licht lässt sich hier nicht schalten'); }
  }

  // Belichtung, Schärfe und Weißabgleich festhalten, damit das Bild nicht pumpt, wenn die Hand ins Bild kommt.
  async function toggleCamLock() {
    const on = !camLocked, mode = on ? 'manual' : 'continuous';
    const cur = track.getSettings(), c = {};
    if (caps.exposureMode?.includes(mode)) {
      c.exposureMode = mode;
      if (on && cur.exposureTime && caps.exposureTime) c.exposureTime = cur.exposureTime;
    }
    if (caps.focusMode?.includes(mode)) {
      c.focusMode = mode;
      if (on && cur.focusDistance != null && caps.focusDistance) c.focusDistance = cur.focusDistance;
    }
    if (caps.whiteBalanceMode?.includes(mode)) {
      c.whiteBalanceMode = mode;
      if (on && cur.colorTemperature && caps.colorTemperature) c.colorTemperature = cur.colorTemperature;
    }
    try {
      await track.applyConstraints({ advanced: [c] });
      camLocked = on;
      camLockBtn.classList.toggle('on', on);
      toast(on ? 'Kamerabild fixiert' : 'Kamera wieder automatisch');
    } catch { toast('Geht mit dieser Kamera leider nicht'); }
  }

  // ---------- Bildschirm anlassen, Tasten, Größe ----------
  let wake = null;
  async function keepAwake() {
    try {
      if ('wakeLock' in navigator && document.visibilityState === 'visible') wake = await navigator.wakeLock.request('screen');
    } catch { /* nicht schlimm */ }
  }
  const onVisible = () => { if (document.visibilityState === 'visible') keepAwake(); };
  // Auch Bluetooth-Blätterer (senden Pfeil- oder Bildtasten) funktionieren
  const onKey = e => {
    if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); next(); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); prev(); }
  };
  const onResize = () => layout();

  document.addEventListener('visibilitychange', onVisible);
  document.addEventListener('keydown', onKey);
  window.addEventListener('resize', onResize);

  layout();
  updatePanel();
  paint(true);
  keepAwake();
  startCamera();

  return () => {
    closed = true;
    stream?.getTracks().forEach(tr => tr.stop());
    wake?.release().catch(() => {});
    document.removeEventListener('visibilitychange', onVisible);
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', onResize);
  };
}
