import { createKitchenViewer } from './cake-viewer.js?v=plakken';

const form = document.querySelector('#cake-builder');
const stage = document.querySelector('#cake-stage');
const layout = document.querySelector('#cake-layout');
const mount = document.querySelector('#cake-canvas');
const turn = document.querySelector('#turn-cake');
const toggle = document.querySelector('#toggle-3d');
const film = document.querySelector('#film-cake');
const depth = document.querySelector('#depth-cake');
const status = document.querySelector('#scene-status');
const steam = document.querySelector('#steam-amount');
const steamValue = document.querySelector('#steam-value');
const kitchenMood = document.querySelector('#kitchen-mood');
const show3D = document.querySelector('#show-3d');
const caption = document.querySelector('#preview-caption');
const visualName = document.querySelector('#visual-name');
const stageControls = document.querySelector('#stage-controls');
const previewSettings = document.querySelector('#preview-settings');
const mobileOptions = document.querySelector('#mobile-preview-options');
const optionsPanel = document.querySelector('#cake-options-panel');
const compactViewport = matchMedia('(max-width: 760px)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let viewer;

const presetStyle = new URLSearchParams(location.search).get('soort');
if (Object.hasOwn(cakeOptions.style, presetStyle)) {
  form.elements.style.value = presetStyle;
  form.elements.base.value = 'classic';
}
if (new URLSearchParams(location.search).get('formaat') === 'plakken') form.elements.size.value = 'slices';

const choiceTitles = {
  none: 'Geen',
  plain: 'Geen',
  vanilla: 'Crème',
  rose: 'Roze',
  cocoa: 'Chocolade',
  lilac: 'Lila',
  mint: 'Mintgroen',
  birthday: 'Verjaardag',
  chocolate: 'Chocolade'
};

function activateChoiceButtons(group) {
  const name = group.dataset.choices;
  const source = group.querySelector('select');
  const label = group.querySelector('label');
  const buttons = document.createElement('div');
  buttons.className = 'recipe-buttons';
  buttons.setAttribute('role', 'group');
  buttons.setAttribute('aria-labelledby', label.id);
  const options = [...source.options];
  const empty = options.find(option => ['', 'none', 'plain'].includes(option.value));
  for (const option of options) {
    const button = document.createElement('button');
    const clearing = option === empty;
    button.type = 'button';
    button.className = 'recipe-choice-button';
    button.dataset.choice = option.value;
    if (clearing) button.dataset.clear = '';
    button.setAttribute('aria-label', clearing && option.value === '' ? 'Geen ' + label.textContent.toLowerCase() : option.textContent);
    button.disabled = option.disabled;
    const icon = document.createElement('span');
    icon.className = 'choice-icon';
    icon.dataset.icon = name;
    icon.dataset.value = option.value;
    icon.setAttribute('aria-hidden', 'true');
    const title = document.createElement('span');
    title.textContent = clearing ? 'Geen' : (choiceTitles[option.value] ?? option.textContent);
    button.append(icon, title);
    buttons.append(button);
  }

  function showSelected() {
    for (const button of buttons.children) {
      button.setAttribute('aria-pressed', String(source.value === button.dataset.choice));
    }
  }

  buttons.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const next = empty && source.value === button.dataset.choice ? empty.value : button.dataset.choice;
    if (next === source.value) return;
    source.value = next;
    source.dispatchEvent(new Event('input', { bubbles: true }));
    source.dispatchEvent(new Event('change', { bubbles: true }));
  });
  source.addEventListener('change', showSelected);
  form.addEventListener('reset', () => queueMicrotask(showSelected));
  group.append(buttons);
  showSelected();
  return { group, source, label, buttons, required: source.required };
}

const choiceGroups = [...document.querySelectorAll('[data-choices]')].map(activateChoiceButtons);
const interfaceControl = document.querySelector('#cake-interface');
const interfaceButtons = [...interfaceControl.querySelectorAll('[data-interface]')];
const interfaceKey = 'sranan-cake-interface';
let interfaceMode = 'icons';

try {
  if (localStorage.getItem(interfaceKey) === 'menus') interfaceMode = 'menus';
} catch {}

function setInterface(mode) {
  interfaceMode = mode;
  const showIcons = mode === 'icons';
  for (const { group, source, label, buttons, required } of choiceGroups) {
    // The form always keeps the same controls and recipe values.
    source.hidden = showIcons;
    source.required = !showIcons && required;
    buttons.hidden = !showIcons;
    group.classList.toggle('has-choice-buttons', showIcons);
    if (showIcons) label.removeAttribute('for');
    else label.htmlFor = source.id;
  }
  for (const button of interfaceButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.interface === mode));
  }
}

setInterface(interfaceMode);
interfaceControl.hidden = false;
for (const button of interfaceButtons) {
  button.addEventListener('click', () => {
    setInterface(button.dataset.interface);
    try { localStorage.setItem(interfaceKey, interfaceMode); } catch {}
  });
}

function arrangePreview() {
  const compact = compactViewport.matches;
  layout.classList.toggle('has-compact-preview', compact);
  if (compact) {
    mobileOptions.append(stageControls, previewSettings);
    optionsPanel.tabIndex = 0;
  } else {
    stage.append(stageControls);
    stage.closest('.cake-visual').append(previewSettings);
    optionsPanel.removeAttribute('tabindex');
  }
  mobileOptions.hidden = !compact || layout.classList.contains('simple');
}

compactViewport.addEventListener('change', arrangePreview);
arrangePreview();

function selections() {
  const values = Object.fromEntries(new FormData(form));
  visualName.textContent = values.style
    ? form.elements.style.selectedOptions[0].textContent
    : 'Jouw cake';
  const size = customSize(values.size);
  stage.style.setProperty('--cake-scale', size.scale);
  stage.dataset.style = values.style;
  stage.dataset.icing = values.icing;
  stage.dataset.topping = values.topping;
  stage.dataset.candles = values.candles;
  viewer?.setRecipe(values);
  updateQuantity();
  return values;
}

function setPreview(visible) {
  layout.classList.toggle('simple', !visible);
  show3D.hidden = visible;
  mobileOptions.hidden = !visible || !compactViewport.matches;
  viewer?.setVisible(visible);
  if (!visible) show3D.focus();
  else if (compactViewport.matches) mobileOptions.querySelector('summary').focus();
  else toggle.focus();
}

function updateQuantity() {
  const field = form.elements.quantity;
  const raw = field.value;
  const count = orderQuantity(raw);
  if (raw !== '' && Number(raw) !== count) field.value = count;
  const sliced = form.elements.size.value === 'slices';
  document.querySelector('#cake-quantity-label').textContent = sliced ? 'Aantal doosjes' : 'Aantal cakes';
  document.querySelector('#cake-quantity-note').textContent =
    (raw !== '' && Number(raw) > maxQuantity ? 'Aantal aangepast naar 20. ' : '')
    + (sliced ? count * slicesPerPack + ' plakken · maximaal 20 doosjes.' : 'Maximaal 20 per samenstelling.');
  document.querySelector('#visual-size').firstChild.textContent = sliced
    ? count + (count === 1 ? ' doosje · ' : ' doosjes · ')
    : customSize(form.elements.size.value).name + ' · ';
  document.querySelector('#visual-count').textContent = sliced
    ? count * slicesPerPack + ' plakken'
    : count + (count === 1 ? ' cake' : ' cakes');
  viewer?.setQuantity(count);
}
form.addEventListener('change', () => {
  document.querySelector('#cake-message').textContent = '';
  selections();
});
form.elements.quantity.addEventListener('input', updateQuantity);
kitchenMood.addEventListener('change', () => viewer?.setAtmosphere(kitchenMood.value));
steam.oninput = () => {
  steamValue.textContent = steam.value + '%';
  viewer?.setSteam(Number(steam.value) / 100);
  try { localStorage.setItem('sranan-steam-level', steam.value); } catch {}
};
try {
  const savedSteam = localStorage.getItem('sranan-steam-level');
  if (savedSteam !== null) steam.value = savedSteam;
} catch {}
steamValue.textContent = steam.value + '%';
turn.onclick = () => viewer?.turn();
film.onclick = () => viewer?.toggleFilm();
depth.onclick = async () => {
  const enabled = depth.getAttribute('aria-pressed') !== 'true';
  depth.disabled = true;
  try {
    await viewer.setDepth(enabled);
    depth.setAttribute('aria-pressed', String(enabled));
    status.textContent = enabled ? 'Scherptediepte aan.' : 'Scherptediepte uit.';
  } catch {
    showDepthFailure();
  } finally {
    depth.disabled = false;
  }
};

function showDepthFailure() {
  depth.setAttribute('aria-pressed', 'false');
  status.textContent = 'Scherptediepte is niet beschikbaar in deze browser.';
}
toggle.onclick = () => setPreview(false);
show3D.onclick = () => setPreview(true);
toggle.hidden = false;
selections();

async function loadPreview() {
  try {
    const THREE = await import('./vendor/three/three.module.min.js');
    viewer = createKitchenViewer(THREE, mount, {
      reducedMotion,
      onFilm(active, message) {
        film.setAttribute('aria-pressed', String(active));
        status.textContent = message;
      },
      onDepthFailure: showDepthFailure
    });
    viewer.setVisible(!layout.classList.contains('simple'));
    selections();
    turn.hidden = false;
    film.hidden = false;
    depth.hidden = false;
    steam.closest('label').hidden = false;
    document.querySelector('#kitchen-lighting').hidden = false;
    viewer.setAtmosphere(kitchenMood.value);
    viewer.setSteam(Number(steam.value) / 100);
    mount.tabIndex = 0;
    stage.classList.add('ready');
  } catch {
    caption.textContent = 'Je kunt je cake ook samenstellen met de keuzelijsten.';
  }
}
loadPreview();

