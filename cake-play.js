import { createKitchenViewer } from './cake-viewer.js?v=maker';
import { cleanSculpt } from './cake-sculpt.js';
import { cleanCreation, listCreations, profileLink, readSharedCake, saveCreation, shareUrl } from './cake-play-data.js';

const byId = id => document.getElementById(id);
const form = byId('play-controls');
const stage = byId('play-stage');
const controls = ['style', 'icing', 'topping', 'candles', 'filling'];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const challenges = [
  'Maak een taartmonster met één hoge schouder en een regen van spikkels.',
  'Maak een scheve verjaardagstaart die eruitziet alsof hij danst.',
  'Vorm een denkbeeldige vulkaan met chocoladebruin glazuur en kersen.',
  'Trek één kant omhoog en maak van je taart een gekke golf.',
  'Ontwerp een taart voor een astronaut met twee ongelijke oren.'
];
const undoSteps = [];
let mode = 'shape';
let lastChallenge = -1;
let grab;
let viewer;
let storedId;
let imported;
let selected = cleanCreation({}, cakeOptions);
let shape = selected.shape;
const notice = message => { byId('play-status').textContent = message; };

for (const field of controls) {
  for (const [value, label] of Object.entries(cakeOptions[field])) {
    form.elements[field].add(new Option(label, value));
  }
}
try {
  const localId = new URLSearchParams(location.search).get('edit');
  imported = readSharedCake(location.hash, cakeOptions);
  if (imported) selected = imported;
  else if (localId) {
    const saved = listCreations().find(entry => entry.id === localId);
    if (!saved) throw new Error('Deze cake staat niet in de galerij van deze browser.');
    selected = cleanCreation(saved.creation, cakeOptions);
    storedId = saved.id;
  }
} catch {
  notice('Deze cake kon niet worden geopend. Je kunt hier een nieuwe maken.');
}
shape = selected.shape;
byId('cake-title').value = selected.title;
byId('cake-signature').value = selected.signature;
byId('cake-profile').value = selected.profile;
if (imported) {
  byId('received').hidden = false;
  form.hidden = true;
  byId('signature-fields').hidden = true;
  byId('profile-editor').hidden = true;
  byId('save-cake').hidden = true;
  byId('shape-mode').disabled = true;
  byId('reset-shape').disabled = true;
  byId('sign-title').textContent = 'Deel deze cake';
  byId('received-credit').textContent = imported.signature
    ? (imported.title || 'Fantasiecake') + ' van ' + imported.signature
    : imported.title || 'Gedeelde fantasiecake';
  if (imported.profile) {
    byId('received-profile').href = imported.profile;
    byId('received-profile').hidden = false;
  }
}
function draw() {
  for (const field of controls) form.elements[field].value = selected.recipe[field];
  byId('play-height').value = String(Math.round(shape.height * 100));
  byId('height-value').textContent = byId('play-height').value + '%';
  viewer?.setRecipe({ ...selected.recipe, size: 'medium' });
  viewer?.setSculpt(shape);
}

function snapshot() {
  return { recipe: { ...selected.recipe }, shape: cleanSculpt(shape) };
}
function remember(state = snapshot()) {
  undoSteps.push(state);
  if (undoSteps.length > 30) undoSteps.shift();
  byId('undo').disabled = false;
}
function setMode(value) {
  mode = value;
  byId('shape-mode').setAttribute('aria-pressed', mode === 'shape');
  byId('orbit-mode').setAttribute('aria-pressed', mode === 'orbit');
  byId('sculpt-help').textContent = mode === 'shape'
    ? 'Sleep de zijkant uit of trek een stukje omhoog. Kies Draaien om de achterkant te bekijken.'
    : 'Sleep om de cake van alle kanten te bekijken. Kies Vormen om hem verder te kneden.';
}
function newChallenge() {
  lastChallenge = (lastChallenge + 1 + Math.floor(Math.random() * (challenges.length - 1))) % challenges.length;
  byId('challenge-text').textContent = challenges[lastChallenge];
}
newChallenge();
if (imported) setMode('orbit');
draw();
form.addEventListener('submit', event => event.preventDefault());
for (const field of controls) {
  form.elements[field].addEventListener('change', event => {
    remember();
    selected.recipe[field] = event.target.value;
    draw();
  });
}

byId('shape-mode').onclick = () => setMode('shape');
byId('orbit-mode').onclick = () => setMode('orbit');
byId('undo').onclick = () => {
  const previous = undoSteps.pop();
  if (!previous) return;
  selected.recipe = previous.recipe;
  shape = previous.shape;
  byId('undo').disabled = !undoSteps.length;
  draw();
};
byId('reset-shape').onclick = () => {
  remember();
  shape = cleanSculpt();
  draw();
};
byId('new-challenge').onclick = newChallenge;
byId('surprise').onclick = () => {
  remember();
  const randomChoice = key => {
    const choices = Object.keys(cakeOptions[key]).filter(value => value !== 'none');
    return choices[Math.floor(Math.random() * choices.length)];
  };
  for (const field of ['style','icing','topping']) selected.recipe[field] = randomChoice(field);
  selected.recipe.candles = Math.random() > .52 ? 'birthday' : 'none';
  shape = cleanSculpt({
    width: shape.width.map(() => Math.random() * .75 - .32),
    lift: shape.lift.map(() => Math.random() * .63 - .2),
    height: .86 + Math.random() * .47
  });
  draw();
};
byId('play-height').addEventListener('input', event => {
  shape = cleanSculpt({ ...shape, height: Number(event.target.value) / 100 });
  byId('height-value').textContent = event.target.value + '%';
  viewer?.setSculpt(shape);
});
byId('play-height').addEventListener('change', () => {
  if (heightBefore && heightBefore.height !== shape.height) remember({ recipe: { ...selected.recipe }, shape: heightBefore });
  heightBefore = cleanSculpt(shape);
});
let heightBefore = cleanSculpt(shape);
byId('play-height').addEventListener('focus', () => { heightBefore = cleanSculpt(shape); });
byId('play-height').addEventListener('pointerdown', () => { heightBefore = cleanSculpt(shape); });
byId('remix').onclick = () => {
  imported = null;
  byId('received').hidden = true;
  form.hidden = false;
  byId('signature-fields').hidden = false;
  byId('profile-editor').hidden = false;
  byId('save-cake').hidden = false;
  byId('shape-mode').disabled = false;
  byId('reset-shape').disabled = false;
  byId('sign-title').textContent = 'Geef je cake een naam';
  byId('cake-title').value = '';
  byId('cake-signature').value = '';
  byId('cake-profile').value = '';
  history.replaceState(null, '', location.pathname);
  setMode('shape');
  byId('shape-mode').focus();
  notice('Je werkt nu aan je eigen versie. De gedeelde cake blijft zoals hij was.');
};

function currentCreation() {
  const profile = byId('cake-profile').value.trim();
  if (profile && !profileLink(profile)) {
    byId('cake-profile').closest('details').open = true;
    byId('cake-profile').focus();
    throw new Error('Vul een geldige openbare link naar je makersprofiel in of laat dit veld leeg.');
  }
  return cleanCreation({
    title: byId('cake-title').value,
    signature: byId('cake-signature').value,
    profile,
    recipe: selected.recipe,
    shape
  }, cakeOptions);
}

function picture(creation, width) {
  if (!viewer) return null;
  const source = viewer.captureFrame();
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = Math.round(width * .86);
  const c = canvas.getContext('2d');
  const height = Math.round(width * .68);
  const fitted = Math.min(width / source.width, height / source.height);
  const sw = source.width * fitted;
  const sh = source.height * fitted;
  c.fillStyle = '#f6dfce';
  c.fillRect(0, 0, width, canvas.height);
  c.drawImage(source, (width - sw) / 2, (height - sh) / 2, sw, sh);
  c.fillStyle = '#662d59';
  c.fillRect(0, height, width, canvas.height - height);
  c.fillStyle = '#fff5e5';
  c.font = `bold ${Math.round(width * .054)}px Georgia`;
  c.fillText(creation.title || 'Mijn fantasiecake', width * .045, height + width * .067, width * .91);
  c.font = `${Math.round(width * .027)}px system-ui`;
  const credit = creation.signature ? 'Van ' + creation.signature + ' · ' : '';
  c.fillText(credit + 'Cake Maker van Sranan Sweets', width * .045, height + width * .115, width * .91);
  c.fillText('gkstudios020.github.io/sranan-sweets', width * .045, height + width * .152, width * .91);
  return canvas;
}

byId('save-cake').onclick = () => {
  try {
    const creation = currentCreation();
    const preview = picture(creation, 350)?.toDataURL('image/jpeg', .72);
    storedId = saveCreation(creation, preview, storedId);
    notice('Je cake staat in Mijn galerij.');
  } catch (error) {
    notice((/makersprofiel|galerij is vol/.test(error.message)) ? error.message : 'Opslaan lukt niet in deze browser. Je kunt de cake nog delen met een link.');
  }
};

const share = byId('share-dialog');
let sharing;
byId('share-cake').onclick = () => {
  try {
    const creation = currentCreation();
    const url = shareUrl(creation);
    const title = creation.title || 'Mijn fantasiecake';
    const text = title + ' gemaakt in Cake Maker van Sranan Sweets!';
    sharing = { creation, title, text, url };
    byId('share-link').value = url;
    byId('share-whatsapp').href = 'https://wa.me/?' + new URLSearchParams({ text: text + ' ' + url });
    byId('share-x').href = 'https://x.com/intent/tweet?' + new URLSearchParams({ text, url });
    byId('native-share').hidden = typeof navigator.share !== 'function';
    byId('download-card').disabled = !viewer;
    byId('share-status').textContent = '';
    share.showModal();
  } catch (error) {
    notice(error.message);
  }
};
byId('copy-link').onclick = async () => {
  try {
    await navigator.clipboard.writeText(sharing.url);
    byId('share-status').textContent = 'Link gekopieerd.';
  } catch {
    byId('share-link').focus();
    byId('share-link').select();
    byId('share-status').textContent = 'De link is geselecteerd. Kopieer hem in je browser.';
  }
};
byId('native-share').onclick = async () => {
  try {
    await navigator.share({ title: sharing.title, text: sharing.text, url: sharing.url });
  } catch (error) {
    if (error.name !== 'AbortError') byId('share-status').textContent = 'Kies een deelknop hieronder of kopieer de link.';
  }
};
byId('download-card').onclick = () => {
  const image = picture(sharing.creation, 1080);
  image?.toBlob(blob => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'sranan-sweets-cake-maker.png';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }, 'image/png');
};

try {
  const THREE = await import('./vendor/three/three.module.min.js');
  viewer = createKitchenViewer(THREE, byId('play-canvas'), {
    reducedMotion,
    sculpt: {
      enabled: () => mode === 'shape',
      start(index) { grab = { index, initial: snapshot() }; },
      move(widthDelta, liftDelta) {
        const { index, initial } = grab;
        const next = cleanSculpt(initial.shape);
        next.width[index] += widthDelta;
        next.lift[index] += liftDelta;
        if (byId('symmetry').checked) {
          const opposite = (index + 4) % 8;
          next.width[opposite] += widthDelta;
          next.lift[opposite] += liftDelta;
        }
        shape = cleanSculpt(next);
        byId('play-stage').dataset.sculpted = String(JSON.stringify(shape) !== JSON.stringify(cleanSculpt()));
        viewer.setSculpt(shape);
      },
      end() {
        if (grab && JSON.stringify(grab.initial.shape) !== JSON.stringify(shape)) remember(grab.initial);
        grab = null;
      }
    },
    onFilm() {},
    onDepthFailure() {}
  });
  viewer.setSteam(.14);
  stage.classList.add('ready');
  byId('play-fallback').hidden = true;
  draw();
} catch {
  byId('play-fallback').textContent = 'De 3D-keuken is niet beschikbaar op dit apparaat. Je kunt je ontwerp wel bewaren en delen.';
}
