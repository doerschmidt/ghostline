// Startseite: alle Vorlagen, Filter, Import und kurze Anleitung.
import { h, icon, thumbnail } from './ui.js';
import { BUILTIN, LEVELS } from './templates.js';
import { listUser, deleteUser, prefs } from './store.js';

const FILTERS = [
  ['alle', 'Alle'],
  ['1', 'Leicht'],
  ['2', 'Mittel'],
  ['3', 'Schwer'],
  ['meine', 'Meine'],
];

export async function showLibrary(root) {
  const user = await listUser().catch(() => []);
  let filter = prefs.get('filter', 'alle');

  const grid = h('div.grid');
  const chips = h('div.chips', { role: 'tablist' });

  function render() {
    chips.replaceChildren(...FILTERS.map(([key, label]) =>
      h('button.chip', {
        role: 'tab', 'aria-selected': String(key === filter),
        onclick: () => { filter = key; prefs.set('filter', key); render(); },
      }, label)));

    const list = filter === 'meine' ? user
      : filter === 'alle' ? [...BUILTIN, ...user]
      : [...BUILTIN, ...user].filter(t => String(t.difficulty) === filter);

    grid.replaceChildren(...list.map(card));
    if (filter === 'meine' && !user.length) {
      grid.append(h('div.empty',
        {}, h('p', {}, 'Noch keine eigenen Vorlagen.'),
        h('a.btn', { href: '#/import' }, icon('image', 20), 'Bild importieren')));
    }
  }

  function card(t) {
    const progress = prefs.get('prog:' + t.id, null);
    const el = h('a.card', { href: '#/zeichnen/' + encodeURIComponent(t.id) },
      h('div.card-art', {}, thumbnail(t)),
      h('div.card-meta', {},
        h('span.card-name', {}, t.name),
        h('span.card-sub', {},
          h('span.level', { 'data-level': t.difficulty, title: LEVELS[t.difficulty] }),
          `${t.category} · ${t.steps.length} Schritte`)),
      progress && progress.step > 0 && progress.step < t.steps.length
        ? h('span.badge', {}, `bei ${progress.step + 1}/${t.steps.length}`) : null,
    );
    if (!t.builtin) {
      el.append(h('button.card-del', {
        'aria-label': `${t.name} löschen`,
        onclick: async e => {
          e.preventDefault();
          if (!confirm(`„${t.name}“ wirklich löschen?`)) return;
          await deleteUser(t.id);
          prefs.remove('prog:' + t.id); prefs.remove('pos:' + t.id);
          user.splice(user.indexOf(t), 1);
          render();
        },
      }, icon('trash', 18)));
    }
    return el;
  }

  const intro = prefs.get('introSeen', false) ? null : h('section.intro', {},
    h('h2', {}, 'So geht’s'),
    h('ol', {},
      h('li', {}, 'Handy mit der Kamera nach unten auf ein Glas legen, Blatt darunter.'),
      h('li', {}, 'Vorlage wählen, mit zwei Fingern aufs Blatt schieben, dann ', icon('lock', 16), ' antippen.'),
      h('li', {}, 'Schritt für Schritt nachzeichnen. ', icon('next', 16), ' zeigt die nächsten Linien.')),
    h('button.btn.ghost', { onclick: e => { prefs.set('introSeen', true); e.target.closest('.intro').remove(); } },
      icon('check', 18), 'Verstanden'));

  root.classList.add('library');
  root.append(
    h('header.top', {},
      h('div.brand', {}, logo(), h('span', {}, 'Ghostline')),
      h('a.btn', { href: '#/import' }, icon('plus', 20), 'Bild')),
    intro,
    chips,
    grid,
    h('footer.foot', {}, 'Ohne Werbung. Ohne Abo. Alles bleibt auf diesem Gerät.'),
  );
  render();
}

function logo() {
  const img = h('img.logo', { src: 'icons/icon.svg', alt: '', width: 32, height: 32 });
  return img;
}
