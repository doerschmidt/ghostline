// Fotos der fertigen Zeichnungen: Vorschau, Teilen, Löschen.
import { h, icon } from './ui.js';
import { deletePhoto } from './store.js';

const dateText = ts => new Date(ts).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' });

function fileName(photo) {
  const base = (photo.name || 'bild').toLowerCase().replace(/[^a-z0-9äöüß]+/g, '-').replace(/^-|-$/g, '') || 'bild';
  const d = new Date(photo.created);
  return `${base}-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.jpg`;
}

/** Teilen-Menü des Handys (WhatsApp, Galerie …); wo das nicht geht, wird das Foto heruntergeladen. */
export async function sharePhoto(photo) {
  const file = new File([photo.image], fileName(photo), { type: photo.image.type || 'image/jpeg' });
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

/** Großansicht eines Fotos. onDeleted wird nach dem Löschen aufgerufen; ohne onDeleted kein Löschen-Knopf. */
export function openPhoto(photo, { onDeleted, title = photo.name, extra = null } = {}) {
  const url = URL.createObjectURL(photo.image);
  const close = () => { sheet.remove(); URL.revokeObjectURL(url); document.removeEventListener('keydown', onKey); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  const sheet = h('div.sheet', { onclick: e => { if (e.target === sheet) close(); } },
    h('div.sheet-card', {},
      h('img', { src: url, alt: photo.name }),
      h('div.sheet-title', {}, h('b', {}, title), h('span', {}, dateText(photo.created))),
      h('div.sheet-actions', {},
        h('button.btn', { onclick: () => sharePhoto(photo) }, icon('share', 20), 'Teilen'),
        onDeleted ? h('button.round.flat', {
          'aria-label': 'Foto löschen',
          onclick: async () => {
            if (!confirm('Foto löschen?')) return;
            await deletePhoto(photo.id);
            close();
            onDeleted();
          },
        }, icon('trash', 22)) : null,
        extra,
        h('button.btn.soft', { onclick: close }, 'Fertig'))));
  document.addEventListener('keydown', onKey);
  document.body.append(sheet);
  return close;
}

/** Karte für den Reiter „Fotos“. */
export function photoCard(photo, urls, onDeleted) {
  const url = URL.createObjectURL(photo.image);
  urls.push(url);
  return h('button.card.photo', { onclick: () => openPhoto(photo, { onDeleted }) },
    h('div.card-art', {}, h('img', { src: url, alt: '', loading: 'lazy' })),
    h('span.card-name', {}, photo.name, h('small', {}, dateText(photo.created))));
}
