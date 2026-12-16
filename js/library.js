// Startseite: alle Vorlagen und eigene Bilder.
import { h, icon, artEl, forgetArt } from './ui.js';
import { BUILTIN } from './templates.js';
import { listUser, deleteUser, prefs, handoff } from './store.js';

const FILTERS = [['alle', 'Alle'], ['1', 'Leicht'], ['2', 'Mittel'], ['3', 'Schwer'], ['meine', 'Meine']];
const PASTELS = ['#ffe1d3', '#d9f2ea', '#e4e1ff', '#fff0bf', '#ffd9e6', '#d8ecff'];

export async function showLibrary(root) {
  const user = await listUser().catch(() => []);
  let filter = prefs.get('filter', 'alle');
  if (!FILTERS.some(([k]) => k === filter)) filter = 'alle';

  // Bild direkt auswählen, ohne Umweg über eine leere Seite
  const fileIn = h('input', {
    type: 'file', accept: 'image/*', hidden: true,
    onchange: e => { handoff.file = e.target.files[0] || null; if (handoff.file) location.hash = '#/import'; },
  });

  const grid = h('div.grid');
  const chips = h('div.chips', { role: 'tablist' });

  function render() {
    chips.replaceChildren(...FILTERS.map(([key, label]) =>
      h('button.chip', {
        role: 'tab', 'aria-selected': String(key === filter),
        onclick: () => { filter = key; prefs.set('filter', key); render(); },
      }, label)));

    const list = filter === 'meine' ? user
      : filter === 'alle' ? [...user, ...BUILTIN]
      : BUILTIN.filter(t => String(t.difficulty) === filter);

    grid.replaceChildren(...list.map(card));
    if (filter === 'meine' && !user.length) {
      grid.append(h('button.card.add', { onclick: () => fileIn.click() },
        h('div.card-art', {}, icon('plus', 40)), h('span.card-name', {}, 'Bild hinzufügen')));
    }
  }

  function card(t) {
    const art = h('div.card-art', { style: `--tile:${PASTELS[hash(t.id) % PASTELS.length]}` }, artEl(t, 'card-img'));
    const el = h('a.card', { href: '#/zeichnen/' + encodeURIComponent(t.id) },
      art,
      h('span.card-name', {}, t.name,
        t.difficulty ? h('span.dots', { 'aria-label': ['', 'leicht', 'mittel', 'schwer'][t.difficulty] },
          ...[1, 2, 3].map(n => h('i', { class: n <= t.difficulty ? 'on' : '' }))) : null));
    if (!t.builtin) {
      el.append(h('button.card-del', {
        'aria-label': `${t.name} löschen`,
        onclick: async e => {
          e.preventDefault();
          if (!confirm(`„${t.name}“ löschen?`)) return;
          await deleteUser(t.id);
          forgetArt(t.id);
          prefs.remove('pos:' + t.id);
          user.splice(user.indexOf(t), 1);
          render();
        },
      }, icon('trash', 18)));
    }
    return el;
  }

  root.classList.add('page', 'library');
  root.append(
    h('header.top', {},
      h('div.brand', {}, h('img.logo', { src: 'icons/icon.svg', alt: '', width: 36, height: 36 }), 'Ghostline'),
      h('button.round.accent', { 'aria-label': 'Eigenes Bild hinzufügen', onclick: () => fileIn.click() }, icon('plus'))),
    chips, grid, fileIn);
  render();
}

function hash(str) {
  let x = 0;
  for (const c of str) x = (x * 31 + c.charCodeAt(0)) >>> 0;
  return x;
}
