import { cleanCreation, listCreations, removeCreation, shareUrl } from './cake-play-data.js';

const list = document.querySelector('#creation-list');
const status = document.querySelector('#gallery-status');

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

function render() {
  list.replaceChildren();
  let entries;
  try { entries = listCreations(); }
  catch {
    status.textContent = 'De opgeslagen cakes konden niet worden gelezen.';
    return;
  }
  if (!entries.length) {
    status.textContent = 'Je galerij is nog leeg. Bewaar een cake vanuit Cake Maker om hem hier terug te vinden.';
    return;
  }
  status.textContent = '';
  for (const entry of entries) {
    const creation = cleanCreation(entry.creation, cakeOptions);
    const card = node('article', 'play-card');
    const title = creation.title || 'Naamloze fantasiecake';
    if (/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(entry.preview)) {
      const img = node('img');
      img.alt = '';
      img.src = entry.preview;
      card.append(img);
    } else {
      const art = node('div', 'play-card-art', '🎂');
      art.setAttribute('aria-hidden', 'true');
      card.append(art);
    }
    card.append(node('h2', '', title));
    if (creation.signature) card.append(node('p', '', 'Van ' + creation.signature));
    const actions = node('div', 'play-actions');
    const open = node('a', 'button', 'Open ontwerp');
    open.href = 'cake-maker.html?' + new URLSearchParams({ edit: entry.id });
    const share = node('a', 'play-tool', 'Deelbare versie ↗');
    share.href = shareUrl(creation);
    const remove = node('button', 'play-tool', 'Verwijder');
    remove.type = 'button';
    remove.onclick = () => {
      if (!confirm('Verwijder ' + title + ' uit je galerij? Gedeelde links blijven werken.')) return;
      try { removeCreation(entry.id); render(); }
      catch { status.textContent = 'Deze cake kon niet worden verwijderd.'; }
    };
    actions.append(open, share, remove);
    card.append(actions);
    list.append(card);
  }
}
render();
addEventListener('storage', render);
