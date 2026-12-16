// Startseite: Suche, zuletzt benutzte, eigene und alle Vorlagen.
import { h, icon, artEl, forgetArt, toast } from './ui.js';
import { BUILTIN } from './templates.js';
import { listUser, deleteUser, listPhotos, prefs, handoff, forgetRecent } from './store.js';
import { photoCard } from './photos.js';
import { searchImages, downloadImage } from './pixabay.js';

const TABS = [['zuletzt', 'Zuletzt'], ['meine', 'Meine'], ['alle', 'Alle'], ['fotos', 'Fotos']];
const PASTELS = ['#e4e1ff', '#d9f2ea', '#ffe3ec', '#fff3c4', '#dcefff', '#efe0ff'];

export async function showLibrary(root) {
  const user = await listUser().catch(() => []);
  const photos = await listPhotos().catch(() => []);
  const urls = [];
  const all = [...user, ...BUILTIN];
  const byId = new Map(all.map(t => [t.id, t]));
  const recent = () => prefs.get('recent', []).map(id => byId.get(id)).filter(Boolean);

  let tab = prefs.get('tab', null);
  const tabs = () => TABS.filter(([k]) => k !== 'fotos' || photos.length);
  if (!tabs().some(([k]) => k === tab)) tab = recent().length ? 'zuletzt' : 'alle';
  let query = '';
  let searchToken = 0, searchTimer = 0, page = 1;

  const fileIn = h('input', {
    type: 'file', accept: 'image/*', hidden: true,
    onchange: e => openImport(e.target.files[0], ''),
  });

  const searchIn = h('input.search-in', {
    type: 'search', placeholder: 'Suchen …', enterKeyHint: 'search', 'aria-label': 'Suchen',
    oninput: e => { query = e.target.value; clearTimeout(searchTimer); searchTimer = setTimeout(render, 350); },
    onkeydown: e => { if (e.key === 'Enter') { clearTimeout(searchTimer); e.target.blur(); render(); } },
  });
  const chips = h('div.chips', { role: 'tablist' });
  const content = h('div.content');

  function openImport(file, name) {
    if (!file) return;
    handoff.file = file;
    handoff.name = name;
    location.hash = '#/import';
  }

  // Einfügen: auf dem iPhone gibt es kein Teilen an Web-Apps, also Bild kopieren und hier einfügen
  const NO_IMAGE = 'Kein Bild zum Einfügen. Halte ein Bild gedrückt und tippe auf „Kopieren“.';
  async function pasteImage() {
    try {
      for (const item of await navigator.clipboard.read()) {
        const type = item.types.find(ty => ty.startsWith('image/'));
        if (type) return openImport(new File([await item.getType(type)], '', { type }), '');
      }
      toast(NO_IMAGE);
    } catch {
      toast(NO_IMAGE);
    }
  }
  const onPaste = e => {
    const file = [...(e.clipboardData?.files || [])].find(f => f.type.startsWith('image/'));
    if (!file) return; // Text gehört ins Suchfeld
    e.preventDefault();
    openImport(file, '');
  };
  document.addEventListener('paste', onPaste);

  function render() {
    const q = query.trim().toLowerCase();
    chips.hidden = !!q;
    if (q) return renderSearch(q);
    if (!tabs().some(([k]) => k === tab)) tab = 'alle';
    chips.replaceChildren(...tabs().map(([key, label]) =>
      h('button.chip', {
        role: 'tab', 'aria-selected': String(key === tab),
        onclick: () => { tab = key; prefs.set('tab', key); render(); },
      }, label)));
    if (tab === 'fotos') {
      urls.splice(0).forEach(u => URL.revokeObjectURL(u));
      content.replaceChildren(h('div.grid', {}, ...photos.map(p => photoCard(p, urls, () => { photos.splice(photos.indexOf(p), 1); render(); }))));
      return;
    }
    const list = tab === 'zuletzt' ? recent() : tab === 'meine' ? user : all;
    const grid = h('div.grid', {}, ...list.map(card));
    if (tab === 'meine') grid.append(addCard());
    content.replaceChildren(grid);
    if (tab === 'zuletzt' && !list.length) content.append(h('p.quiet', {}, 'Hier landet, was ihr zuletzt gezeichnet habt.'));
  }

  function renderSearch(q) {
    const mine = all.filter(t => t.name.toLowerCase().includes(q));
    const web = h('div.grid');
    const more = h('button.link', { hidden: true, onclick: () => loadWeb(q, ++page, web, more) }, 'Mehr anzeigen');
    page = 1;
    content.replaceChildren(
      ...(mine.length ? [h('div.grid', {}, ...mine.map(card))] : []), // replaceChildren würde null als Text schreiben
      h('h2.section', {}, 'Aus dem Internet'),
      web, more,
      h('p.credit', {}, 'Bilder von ', h('a', { href: 'https://pixabay.com/', target: '_blank', rel: 'noopener' }, 'Pixabay')),
      // Bekannte Figuren (Grinch, Disney …) gibt es auf Pixabay nicht: dann bei Google suchen und das Bild an Ghostline teilen
      h('a.btn.soft.google', {
        href: 'https://www.google.com/search?tbm=isch&safe=active&q=' + encodeURIComponent(q + ' ausmalbild'),
        target: '_blank', rel: 'noopener',
      }, icon('search', 20), 'Bei Google suchen'));
    loadWeb(q, 1, web, more);
  }

  // Pixabay lässt unbekannte Wörter einfach weg und zeigt dann Beliebiges: nur Treffer behalten, deren
  // Schlagwörter alle Suchwörter enthalten (Wortanfang genügt, damit „drache“ auch „drachen“ findet).
  function relevant(hit, q) {
    const tags = hit.tags.toLowerCase();
    return q.split(/\s+/).filter(w => w.length > 2)
      .every(w => tags.includes(w.slice(0, Math.max(4, w.length - 2))));
  }

  async function loadWeb(q, p, web, more) {
    const my = ++searchToken;
    more.hidden = true;
    const spinner = h('p.quiet', {}, 'Suche …');
    web.after(spinner);
    try {
      const res = await searchImages(q, p);
      if (my !== searchToken) return;
      const hits = res.hits.filter(hit => relevant(hit, q));
      web.append(...hits.map(hit => webCard(hit, q)));
      if (!web.children.length) spinner.after(h('p.quiet', {}, 'Dazu gibt’s hier leider nichts.'));
      more.hidden = !hits.length || p * 30 >= res.total;
    } catch {
      if (my === searchToken) spinner.after(h('p.quiet', {}, 'Keine Verbindung zum Internet.'));
    } finally {
      spinner.remove();
    }
  }

  function webCard(hit, q) {
    const el = h('button.card.web', {
      'aria-label': hit.tags,
      onclick: async () => {
        if (el.classList.contains('loading')) return;
        el.classList.add('loading');
        try {
          openImport(await downloadImage(hit, q), q.charAt(0).toUpperCase() + q.slice(1));
        } catch {
          el.classList.remove('loading');
          el.classList.add('failed');
        }
      },
    }, h('div.card-art', {}, h('img', { src: hit.thumb, alt: '', loading: 'lazy' })));
    return el;
  }

  function card(t) {
    const el = h('a.card', { href: '#/zeichnen/' + encodeURIComponent(t.id) },
      h('div.card-art', { style: `--tile:${PASTELS[hash(t.id) % PASTELS.length]}` }, artEl(t, 'card-img')),
      h('span.card-name', {}, t.name));
    if (!t.builtin) {
      el.append(h('button.card-del', {
        'aria-label': `${t.name} löschen`,
        onclick: async e => {
          e.preventDefault();
          if (!confirm(`„${t.name}“ löschen?`)) return;
          await deleteUser(t.id);
          forgetArt(t.id);
          forgetRecent(t.id);
          prefs.remove('pos:' + t.id);
          user.splice(user.indexOf(t), 1);
          all.splice(all.indexOf(t), 1);
          byId.delete(t.id);
          render();
        },
      }, icon('trash', 18)));
    }
    return el;
  }

  function addCard() {
    return h('button.card.add', { onclick: () => fileIn.click() },
      h('div.card-art', {}, icon('plus', 40)), h('span.card-name', {}, 'Bild hinzufügen'));
  }

  root.classList.add('page', 'library');
  root.append(
    h('header.top', {},
      h('div.brand', {}, h('img.logo', { src: 'icons/icon.svg', alt: '', width: 36, height: 36 }), 'Ghostline'),
      h('div.bar-group', {},
        navigator.clipboard?.read ? h('button.round', { 'aria-label': 'Kopiertes Bild einfügen', onclick: pasteImage }, icon('paste')) : null,
        h('button.round.accent', { 'aria-label': 'Eigenes Bild hinzufügen', onclick: () => fileIn.click() }, icon('plus')))),
    h('label.search', {}, icon('search', 20), searchIn),
    chips, content, fileIn);
  render();
  return () => {
    document.removeEventListener('paste', onPaste);
    urls.forEach(u => URL.revokeObjectURL(u));
  };
}

function hash(str) {
  let x = 0;
  for (const c of str) x = (x * 31 + c.charCodeAt(0)) >>> 0;
  return x;
}
