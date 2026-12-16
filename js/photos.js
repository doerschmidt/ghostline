// Fotos der fertigen Zeichnungen (mit Zeitraffer, falls aufgenommen): Vorschau, Teilen, Löschen.
import { h, icon } from './ui.js';
import { deletePhoto } from './store.js';

const dateText = ts => new Date(ts).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' });

function fileName(photo, blob) {
  const base = (photo.name || 'bild').toLowerCase().replace(/[^a-z0-9äöüß]+/g, '-').replace(/^-|-$/g, '') || 'bild';
  const d = new Date(photo.created);
  const ext = blob.type.includes('mp4') ? 'mp4' : blob.type.includes('webm') ? 'webm' : 'jpg';
  return `${base}-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.${ext}`;
}

/** Teilen-Menü des Handys (WhatsApp, Galerie …); wo das nicht geht, wird die Datei heruntergeladen. */
export async function shareFile(photo, blob) {
  const file = new File([blob], fileName(photo, blob), { type: blob.type || 'image/jpeg' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: photo.name }); } catch { /* abgebrochen */ }
    return;
  }
  const a = h('a', { href: URL.createObjectURL(file), download: file.name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

/**
 * Großansicht eines Fotos. pending: Promise auf das Zeitraffer-Video, das gerade noch entsteht.
 * onDeleted wird nach dem Löschen aufgerufen; ohne onDeleted kein Löschen-Knopf.
 */
export function openPhoto(photo, { onDeleted, title = photo.name, pending = null } = {}) {
  const urls = [];
  const url = blob => { const u = URL.createObjectURL(blob); urls.push(u); return u; };
  let video = photo.video || null;
  let showing = 'foto';

  const media = h('div.sheet-media');
  const fotoBtn = h('button', { 'data-k': 'foto', onclick: () => show('foto') }, 'Foto');
  const videoBtn = h('button', { 'data-k': 'video', onclick: () => show('video') }, 'Zeitraffer');
  const seg = h('div.seg', { hidden: !video && !pending }, fotoBtn, videoBtn);

  function show(k) {
    if (k === 'video' && !video) return;
    showing = k;
    seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === k)));
    media.replaceChildren(k === 'video'
      ? h('video', { src: url(video), autoplay: true, muted: true, loop: true, playsInline: true, controls: true })
      : h('img', { src: url(photo.image), alt: photo.name }));
  }

  const close = () => {
    sheet.remove();
    urls.forEach(u => URL.revokeObjectURL(u));
    document.removeEventListener('keydown', onKey);
  };
  const onKey = e => { if (e.key === 'Escape') close(); };
  const sheet = h('div.sheet', { onclick: e => { if (e.target === sheet) close(); } },
    h('div.sheet-card', {},
      media,
      seg,
      h('div.sheet-title', {}, h('b', {}, title), h('span', {}, dateText(photo.created))),
      h('div.sheet-actions', {},
        h('button.btn', { onclick: () => shareFile(photo, showing === 'video' ? video : photo.image) }, icon('share', 20), 'Teilen'),
        onDeleted ? h('button.round.flat', {
          'aria-label': 'Foto löschen',
          onclick: async () => {
            if (!confirm('Foto löschen?')) return;
            await deletePhoto(photo.id);
            close();
            onDeleted();
          },
        }, icon('trash', 22)) : null,
        h('button.btn.soft', { onclick: close }, 'Fertig'))));

  if (!video && pending) {
    videoBtn.disabled = true;
    videoBtn.textContent = 'Zeitraffer …';
    pending.then(v => {
      if (!sheet.isConnected) return;
      if (!v) { seg.hidden = true; return; }
      video = photo.video = v;
      videoBtn.disabled = false;
      videoBtn.textContent = 'Zeitraffer';
      show('video');
    });
  }

  show(video ? 'video' : 'foto');
  document.addEventListener('keydown', onKey);
  document.body.append(sheet);
  return close;
}

/** Karte für den Reiter „Fotos“. */
export function photoCard(photo, urls, onDeleted) {
  const url = URL.createObjectURL(photo.image);
  urls.push(url);
  return h('button.card.photo', { onclick: () => openPhoto(photo, { onDeleted }) },
    h('div.card-art', {},
      h('img', { src: url, alt: '', loading: 'lazy' }),
      photo.video ? h('span.badge', { 'aria-label': 'mit Zeitraffer' }, icon('play', 16)) : null),
    h('span.card-name', {}, photo.name, h('small', {}, dateText(photo.created))));
}
