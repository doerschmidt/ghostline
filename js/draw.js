// Zeichenansicht: Kamerabild vom Blatt, die ganze Vorlage darüber.
import { h, icon, artEl, toast } from './ui.js';
import { getTemplate, prefs, markRecent, savePhoto } from './store.js';
import { acquireCamera, releaseCamera } from './camera.js';
import { openPhoto } from './photos.js';
import { createRecorder, renderTimelapse, canTimelapse } from './timelapse.js';

const COLORS = ['#ff3d7f', '#2a6dff', '#13a874', '#1d1b22'];

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
const angle = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);

export async function showDraw(root, id) {
  const t = await getTemplate(id);
  if (!t) { location.replace('#/'); return; }
  markRecent(id);

  const st = {
    opacity: clamp(prefs.get('opacity', 0.85), 0.15, 1),
    color: clamp(prefs.get('colorIndex', 0) | 0, 0, COLORS.length - 1),
    locked: false,
  };
  const pos = { tx: 0, ty: 0, s: 1, r: 0, ...prefs.get('pos:' + id, {}) };

  // ---------- Aufbau ----------
  // Ohne Bedienelemente, Bild-im-Bild und Streaming, damit kein Play/Pause auftaucht
  const video = h('video', {
    playsInline: true, muted: true, autoplay: true, controls: false,
    disablePictureInPicture: true, disableRemotePlayback: true, tabIndex: -1,
  });
  const art = artEl(t);
  const overlay = h('div.overlay', {}, art);
  const nocam = h('div.nocam', { hidden: true }, 'Keine Kamera. Bitte im Browser erlauben.');
  const stage = h('div.stage', {}, video, nocam, overlay);

  const lockBtn = h('button.round', { 'aria-label': 'Festhalten', onclick: toggleLock }, icon('unlock'));
  const photoBtn = h('button.round', { hidden: true, 'aria-label': 'Foto vom Blatt', onclick: takePhoto }, icon('camera'));
  const recBtn = h('button.round.rec-btn', { hidden: true, 'aria-label': 'Zeitraffer aufnehmen', onclick: () => setRec(rec === 'on' ? 'paused' : 'on') }, icon('rec'));
  const stopBtn = h('button.round.stop-btn', { hidden: true, 'aria-label': 'Aufnahme beenden', onclick: () => finishRec(true) }, icon('stop'));
  const recInfo = h('div.rec-info', { hidden: true });
  const top = h('div.bar.bar-top', {},
    h('a.round', { href: '#/', 'aria-label': 'Zurück' }, icon('back')),
    h('div.bar-group', {}, recBtn, stopBtn, photoBtn, lockBtn));

  const opacityIn = h('input', {
    type: 'range', min: '15', max: '100', value: String(Math.round(st.opacity * 100)), 'aria-label': 'Deutlichkeit',
    oninput: e => { st.opacity = e.target.value / 100; prefs.set('opacity', st.opacity); paint(); },
  });
  const colorBtn = h('button.color', { 'aria-label': 'Farbe wechseln', onclick: nextColor });
  const torchBtn = h('button.round.flat', { hidden: true, 'aria-label': 'Licht', onclick: toggleTorch }, icon('torch'));
  const dock = h('div.dock', {}, icon('eye', 22), opacityIn, colorBtn, torchBtn);

  root.classList.add('draw');
  root.append(stage, top, recInfo, dock);

  // ---------- Darstellung ----------
  let base = { min: 1, cx: 0, cy: 0 };
  // Die Vorlage passt in den freien Bereich zwischen oberer Leiste und unterem Regler (auch quer)
  function layout() {
    const r = stage.getBoundingClientRect();
    const freeTop = top.getBoundingClientRect().bottom - r.top + 8;
    const freeBottom = dock.getBoundingClientRect().top - r.top - 8;
    const freeH = Math.max(80, freeBottom - freeTop);
    const k = Math.min(r.width * 0.86 / t.w, freeH * 0.94 / t.h);
    const cy = freeTop + freeH / 2;
    base = { min: Math.min(r.width, r.height), cx: r.left + r.width / 2, cy: r.top + cy };
    overlay.style.top = cy + 'px';
    overlay.style.width = t.w * k + 'px';
    overlay.style.height = t.h * k + 'px';
    applyTransform();
  }
  function applyTransform() {
    overlay.style.transform =
      `translate(-50%, -50%) translate(${pos.tx * base.min}px, ${pos.ty * base.min}px) rotate(${pos.r}rad) scale(${pos.s})`;
  }
  function paint() {
    const c = COLORS[st.color];
    art.style.setProperty('--c', c);
    colorBtn.style.setProperty('--c', c);
    overlay.style.opacity = st.opacity;
  }
  function nextColor() {
    st.color = (st.color + 1) % COLORS.length;
    prefs.set('colorIndex', st.color);
    paint();
  }

  function toggleLock() {
    st.locked = !st.locked;
    lockBtn.replaceChildren(icon(st.locked ? 'lock' : 'unlock'));
    lockBtn.classList.toggle('on', st.locked);
    lockBtn.setAttribute('aria-label', st.locked ? 'Loslassen' : 'Festhalten');
    root.classList.toggle('locked', st.locked);
    pointers.clear();
    holdCamera(st.locked); // Belichtung und Schärfe gleich mit festhalten
  }

  function resetPos() {
    Object.assign(pos, { tx: 0, ty: 0, s: 1, r: 0 });
    prefs.remove('pos:' + id);
    applyTransform();
  }

  // ---------- Gesten: ein Finger verschiebt, zwei Finger zoomen und drehen, Doppeltipp zentriert ----------
  const pointers = new Map();
  let g0 = null, lastTap = { t: 0, x: 0, y: 0 };
  const snapshot = () => { g0 = { pos: { ...pos }, pts: new Map([...pointers].map(([k, v]) => [k, { ...v }])) }; };

  stage.addEventListener('pointerdown', e => {
    if (st.locked) return;
    const now = performance.now();
    if (!pointers.size && now - lastTap.t < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30) {
      resetPos();
      lastTap.t = 0;
      return;
    }
    lastTap = { t: now, x: e.clientX, y: e.clientY };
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
  let track = null, caps = {}, closed = false, torchOn = false;
  const recorder = createRecorder(video);

  async function startCamera() {
    if (!navigator.mediaDevices?.getUserMedia) return noCamera();
    try {
      const ms = await acquireCamera();
      if (closed) return;
      video.srcObject = ms;
      await video.play().catch(() => {});
      track = ms.getVideoTracks()[0];
      caps = track.getCapabilities?.() || {};
      torchBtn.hidden = !caps.torch;
      photoBtn.hidden = false;
      recBtn.hidden = !canTimelapse();
      nocam.hidden = true;
      root.classList.remove('no-camera');
    } catch {
      noCamera();
    }
  }

  function noCamera() {
    nocam.hidden = false;
    root.classList.add('no-camera');
  }

  async function toggleTorch() {
    try {
      await track.applyConstraints({ advanced: [{ torch: !torchOn }] });
      torchOn = !torchOn;
      torchBtn.classList.toggle('on', torchOn);
    } catch { /* Licht nicht schaltbar */ }
  }

  // Foto vom Blatt, ohne die Vorlage darüber; landet im Reiter „Fotos“
  async function takePhoto() {
    if (!video.videoWidth) return;
    const c = document.createElement('canvas');
    c.width = video.videoWidth;
    c.height = video.videoHeight;
    c.getContext('2d').drawImage(video, 0, 0);
    root.classList.add('flash');
    setTimeout(() => root.classList.remove('flash'), 300);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9));
    if (!blob) return;
    const photo = { id: 'f' + Date.now().toString(36), created: Date.now(), name: t.name, templateId: id, image: blob };
    let saved = true;
    try { await savePhoto(photo); } catch { saved = false; }
    openPhoto(photo, { title: saved ? 'Gespeichert in Fotos' : 'Nicht gespeichert (Speicher voll?)' });
  }

  // ---------- Zeitraffer: Aufnehmen, Pause, Stopp ----------
  let rec = 'idle', recMs = 0, recSince = 0, tick = 0; // rec: idle | on | paused

  function setRec(state) {
    if (state === 'on' && rec !== 'on') { recorder.start(); recSince = Date.now(); }
    if (state !== 'on' && rec === 'on') { recorder.stop(); recMs += Date.now() - recSince; recSince = 0; }
    rec = state;
    recBtn.replaceChildren(icon(state === 'on' ? 'pause' : 'rec'));
    recBtn.setAttribute('aria-label', state === 'on' ? 'Aufnahme anhalten' : state === 'paused' ? 'Aufnahme fortsetzen' : 'Zeitraffer aufnehmen');
    stopBtn.hidden = recInfo.hidden = state === 'idle';
    root.classList.toggle('rec', state === 'on');
    recInfo.classList.toggle('paused', state === 'paused');
    clearInterval(tick);
    if (state !== 'idle') { showTime(); tick = setInterval(showTime, 1000); }
  }

  function showTime() {
    const s = Math.floor((recMs + (recSince ? Date.now() - recSince : 0)) / 1000);
    recInfo.textContent = (rec === 'paused' ? 'Pause · ' : '') + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }

  /**
   * Stopp: Schlussfoto + Video bauen und in „Fotos“ speichern. show = Ergebnis gleich anzeigen;
   * sonst (Zurück, Seite verlassen) läuft es im Hintergrund weiter und meldet sich mit einer kurzen Nachricht.
   */
  async function finishRec(show) {
    if (rec === 'idle') return;
    let still = null;
    if (video.videoWidth) { // sofort, solange die Kamera noch da ist
      still = document.createElement('canvas');
      still.width = video.videoWidth;
      still.height = video.videoHeight;
      still.getContext('2d').drawImage(video, 0, 0);
    }
    const frames = recorder.frames.splice(0);
    setRec('idle');
    recMs = 0;
    if (!still) return;
    if (show) { root.classList.add('flash'); setTimeout(() => root.classList.remove('flash'), 300); }
    const blob = await new Promise(r => still.toBlob(r, 'image/jpeg', 0.9));
    if (!blob) return;
    const photo = { id: 'f' + Date.now().toString(36), created: Date.now(), name: t.name, templateId: id, image: blob };
    let saved = true;
    try { await savePhoto(photo); } catch { saved = false; }
    const pending = frames.length >= 3
      ? renderTimelapse(frames, blob).then(async v => {
        if (v && saved) await savePhoto({ ...photo, video: v }).catch(() => {});
        return v;
      }).catch(() => null)
      : Promise.resolve(null);
    if (show) {
      openPhoto(photo, { title: saved ? 'Gespeichert in Fotos' : 'Nicht gespeichert (Speicher voll?)', pending });
      return;
    }
    toast('Zeitraffer wird gespeichert …', 20000);
    const v = await pending;
    if (/^#?\/?$/.test(location.hash)) window.dispatchEvent(new HashChangeEvent('hashchange')); // Übersicht zeigt „Fotos“
    toast(v && saved ? 'Zeitraffer gespeichert, unter „Fotos“.' : 'Foto gespeichert, unter „Fotos“.');
  }

  // Damit das Bild nicht pumpt, wenn die Hand ins Bild kommt. Geht nicht mit jeder Kamera.
  async function holdCamera(on) {
    if (!track) return;
    const mode = on ? 'manual' : 'continuous', cur = track.getSettings(), c = {};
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
    if (Object.keys(c).length) await track.applyConstraints({ advanced: [c] }).catch(() => {});
  }

  // ---------- Bildschirm anlassen, Größe ----------
  let wake = null;
  async function keepAwake() {
    try {
      if ('wakeLock' in navigator && document.visibilityState === 'visible') wake = await navigator.wakeLock.request('screen');
    } catch { /* nicht schlimm */ }
  }
  const onVisible = () => {
    if (document.visibilityState !== 'visible') return;
    keepAwake();
    if (track?.readyState !== 'live') startCamera(); // Kamera war im Hintergrund aus
  };
  const onResize = () => layout();
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('resize', onResize);

  layout();
  paint();
  keepAwake();
  startCamera();

  return () => {
    closed = true;
    finishRec(false); // Zurück während der Aufnahme = Stopp, nichts geht verloren
    recorder.stop();
    if (torchOn) track?.applyConstraints({ advanced: [{ torch: false }] }).catch(() => {});
    if (st.locked) holdCamera(false);
    video.srcObject = null;
    releaseCamera();
    wake?.release().catch(() => {});
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('resize', onResize);
  };
}
