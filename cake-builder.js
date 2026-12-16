import { createKitchenViewer } from './cake-viewer.js?v=bojo';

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
const show3D = document.querySelector('#show-3d');
const caption = document.querySelector('#preview-caption');
const visualName = document.querySelector('#visual-name');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let viewer;

function selections() {
  const values = Object.fromEntries(new FormData(form));
  visualName.textContent = values.style
    ? form.elements.style.selectedOptions[0].textContent
    : 'Jouw cake';
  document.querySelectorAll('[data-icon]').forEach(icon => {
    icon.dataset.value = values[icon.dataset.icon];
  });
  const size = customSize(values.size);
  document.querySelector('#visual-size').textContent = size.name;
  stage.style.setProperty('--cake-scale', size.scale);
  stage.dataset.style = values.style;
  stage.dataset.icing = values.icing;
  stage.dataset.topping = values.topping;
  viewer?.setRecipe(values);
  return values;
}

function setPreview(visible) {
  layout.classList.toggle('simple', !visible);
  show3D.hidden = visible;
  viewer?.setVisible(visible);
  if (!visible) show3D.focus();
  else toggle.focus();
}

form.addEventListener('change', selections);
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
    const THREE = await import('./three.module.min.js');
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
    viewer.setSteam(Number(steam.value) / 100);
    mount.tabIndex = 0;
    stage.classList.add('ready');
  } catch {
    caption.textContent = 'Vereenvoudigd voorbeeld. Alle opties werken ook zonder WebGL.';
  }
}
loadPreview();

