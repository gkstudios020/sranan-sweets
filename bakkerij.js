const stage = document.querySelector('.visit-stage');
const still = document.querySelector('.visit-still');
const canvas = document.querySelector('.visit-canvas');
const enter = document.querySelector('#enter');
const leave = document.querySelector('#leave');
const locationLabel = document.querySelector('#location');
const status = document.querySelector('#status');
const counter = document.querySelector('#counter');
const description = document.querySelector('#cake-description');
const product = document.querySelector('#product-link');
const cakeName = document.querySelector('#cake-name');
const buttons = [...document.querySelectorAll('[data-cake]')];
const rotate = [document.querySelector('#rotate-left'), document.querySelector('#rotate-right')];
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const exteriorStill = still.getAttribute('src');
const cakes = {
  bojo: { name: 'Bojo', description: 'Cassave en kokos, met een goudbruin gebakken korst.', page: 'product-bojo.html', photo: 'assets/product-bojo.webp' },
  marble: { name: 'Marmercake', description: 'Luchtige vanillecake met cacaokrullen door het snijvlak.', page: 'product-marmercake.html', photo: 'assets/product-marmercake.jpg' }
};

let experience;
let selected = 'bojo';
let inside = false;
let moving = false;
let angle = -.26;

function selectCake(kind) {
  selected = kind;
  const cake = cakes[kind];
  cakeName.textContent = cake.name;
  description.textContent = cake.description;
  product.href = cake.page;
  product.firstChild.nodeValue = 'Bekijk ' + cake.name + ' ';
  for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.cake === kind));
  if (experience) {
    experience.tasting.select(kind);
    draw();
  } else if (inside) {
    still.src = cake.photo;
    still.alt = cake.name;
  }
}

function showPlace() {
  stage.dataset.phase = inside ? 'inside' : 'outside';
  locationLabel.textContent = inside ? 'Aan het keukenblad' : 'Voor de bakkerij';
  counter.hidden = !inside;
  enter.hidden = inside;
  if (experience) {
    status.textContent = inside ? 'Veeg over de cake of gebruik de draaiknoppen.' : '';
  } else {
    still.src = inside ? cakes[selected].photo : exteriorStill;
    still.alt = inside ? cakes[selected].name : '';
    status.textContent = 'Bekijk de cakes in foto’s. De 3D-weergave is hier niet beschikbaar.';
  }
}

function draw() {
  if (!experience) return;
  experience.tasting.platter.rotation.y = angle;
  experience.renderer.render(experience.scene, experience.camera);
}

function pose(amount) {
  const { THREE, camera, door } = experience;
  const clamp = THREE.MathUtils.clamp;
  const pathT = clamp((amount - .17) / .83, 0, 1);
  const approach = THREE.MathUtils.smoothstep(pathT, 0, 1);
  const turn = THREE.MathUtils.smoothstep(approach, .63, 1);
  const narrow = Math.min(1, camera.aspect);
  const streetDistance = 8.6 + (1 - narrow) * 3.2;
  camera.position.set(
    .77 * (1 - approach) ** 4 + .32 * turn,
    THREE.MathUtils.lerp(1.82, 2.05, turn),
    THREE.MathUtils.lerp(streetDistance, -1.78, approach)
  );
  camera.lookAt(
    -.07 * (1 - approach),
    THREE.MathUtils.lerp(1.89, 1.33, turn),
    THREE.MathUtils.lerp(-.04, -3.88, turn)
  );
  camera.fov = THREE.MathUtils.lerp(42 + (1 - narrow) * 7, 44 + (1 - narrow) * 9, turn);
  camera.updateProjectionMatrix();
  door.rotation.y = 1.68 * THREE.MathUtils.smoothstep(amount, 0, .47);
}

let progress = 0;
async function walk(walkInside) {
  if (moving || walkInside === inside) return;
  moving = true;
  stage.dataset.phase = 'walking';
  enter.hidden = true;
  counter.hidden = true;
  status.textContent = walkInside ? 'Je loopt naar de keuken…' : 'Je loopt naar buiten…';
  if (experience && !reduceMotion.matches) {
    const start = performance.now();
    const duration = walkInside ? 2700 : 2100;
    await new Promise(resolve => {
      function tick(now) {
        const part = Math.min(1, (now - start) / duration);
        progress = walkInside ? part : 1 - part;
        pose(progress);
        draw();
        if (part < 1) requestAnimationFrame(tick);
        else resolve();
      }
      requestAnimationFrame(tick);
    });
  }
  inside = walkInside;
  moving = false;
  progress = inside ? 1 : 0;
  if (experience) {
    pose(progress);
    draw();
  }
  showPlace();
  (inside ? buttons.find(button => button.dataset.cake === selected) : enter).focus({ preventScroll: true });
}

function resize() {
  if (!experience) return;
  const { camera, renderer } = experience;
  const { width, height } = stage.getBoundingClientRect();
  if (width <= 0 || height <= 0) return;
  const scale = width < 600 ? 1.35 : 1.6;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, scale));
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  pose(progress);
  draw();
}

let pointer = null;
canvas.addEventListener('pointerdown', event => {
  if (!inside || moving || event.button !== 0 || !event.isPrimary) return;
  pointer = { id: event.pointerId, x: event.clientX };
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', event => {
  if (!pointer || pointer.id !== event.pointerId) return;
  angle += (event.clientX - pointer.x) * .013;
  pointer.x = event.clientX;
  draw();
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  canvas.addEventListener(type, event => {
    if (pointer?.id === event.pointerId) pointer = null;
  });
}
rotate.forEach((button, index) => button.addEventListener('click', () => {
  angle += index === 0 ? -.38 : .38;
  draw();
}));
buttons.forEach(button => button.addEventListener('click', () => selectCake(button.dataset.cake)));
enter.addEventListener('click', () => walk(true));
leave.addEventListener('click', () => walk(false));

async function initialize() {
  let renderer;
  try {
    const [THREE, { makeBakery }] = await Promise.all([
      import('three'),
      import('./bakkerij-scene.js')
    ]);
    const forceWebGL = new URLSearchParams(location.search).has('webgl');
    renderer = new THREE.WebGPURenderer({ canvas, antialias: true, alpha: false, forceWebGL });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = .92;
    await renderer.init();
    const camera = new THREE.PerspectiveCamera(42, 1, .07, 52);
    const bakery = await makeBakery(renderer);
    experience = { ...bakery, THREE, camera, renderer };
    stage.dataset.renderer = renderer.backend.isWebGPUBackend ? 'webgpu' : 'webgl2';
    canvas.hidden = false;
    resize();
    still.hidden = true;
    new ResizeObserver(resize).observe(stage);
  } catch (error) {
    console.warn('3D bakery is unavailable', error);
    experience = null;
    canvas.hidden = true;
    still.hidden = false;
    if (renderer?.initialized) renderer.dispose();
    for (const button of rotate) button.hidden = true;
  } finally {
    enter.disabled = false;
    showPlace();
  }
}
initialize();
