import { createKitchen } from './kitchen-scene.js?v=maker';
import { createCakeModel } from './cake-model.js?v=maker';
import { createSteam } from './cake-steam.js';
import { createCakeLayout } from './cake-layout.js';
import { pointCount } from './cake-sculpt.js';
import { createAtmosphere } from './kitchen-atmosphere.js';

export function createKitchenViewer(THREE, mount, settings) {
  const context = document.createElement('canvas').getContext('webgl2', { alpha: true, antialias: true });
  if (!context) throw new Error('WebGL 2 ontbreekt');
  const renderer = new THREE.WebGLRenderer({ canvas: context.canvas, context, alpha: true, antialias: true });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.22;
  mount.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, .1, 45);
  const target = new THREE.Vector3(0, .48, 0);
  const play = settings.sculpt;
  const kitchen = createKitchen(THREE, { play: Boolean(play) });
  scene.add(kitchen);
  const atmosphere = createAtmosphere(THREE, renderer, scene, kitchen.userData.shell);
  const platform = new THREE.Group();
  scene.add(platform);
  const layout = createCakeLayout();
  const limit = layout.items.length;
  const plate = new THREE.InstancedMesh(
    new THREE.LatheGeometry([
      new THREE.Vector2(0, -.17), new THREE.Vector2(1.48, -.17),
      new THREE.Vector2(1.72, -.145), new THREE.Vector2(1.87, -.08),
      new THREE.Vector2(1.88, -.025), new THREE.Vector2(1.83, .005),
      new THREE.Vector2(1.68, -.018), new THREE.Vector2(1.47, -.032),
      new THREE.Vector2(0, -.032)
    ], 60),
    new THREE.MeshStandardMaterial({ color: '#fff2dd', roughness: .36, side: THREE.DoubleSide }),
    limit
  );
  plate.frustumCulled = false;
  plate.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  platform.add(plate);

  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = shadowCanvas.height = 128;
  const shadowContext = shadowCanvas.getContext('2d');
  const radial = shadowContext.createRadialGradient(64, 64, 22, 64, 64, 64);
  radial.addColorStop(0, '#814d33aa');
  radial.addColorStop(.63, '#814d3355');
  radial.addColorStop(1, '#814d3300');
  shadowContext.fillStyle = radial;
  shadowContext.fillRect(0, 0, 128, 128);
  const shadowMap = new THREE.CanvasTexture(shadowCanvas);
  const shadow = new THREE.InstancedMesh(new THREE.PlaneGeometry(5.1, 5.1), new THREE.MeshBasicMaterial({
    map: shadowMap, transparent: true, depthWrite: false
  }), limit);
  shadow.frustumCulled = false;
  shadow.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(shadow);

  const master = new THREE.Group();
  const cake = createCakeModel(THREE, master, { sculpt: Boolean(play) });
  const cakes = cake.createBatch(platform, limit * (play ? 1 : 3));
  const transforms = layout.items.map(() => new THREE.Matrix4());
  const transform = new THREE.Object3D();
  const steamAnchor = new THREE.Group();
  platform.add(steamAnchor);
  const steam = createSteam(THREE, steamAnchor);
  const defaultAzimuth = play ? .18 : .48;
  const defaultElevation = play ? .25 : .33;
  let radius = 7.7;
  let cakeScale = 1;
  let centerX = 0;
  let centerZ = 0;
  let spanX = 0;
  let spanZ = 0;
  let overview = 0;
  let sliced = false;
  let sliceBlend = 0;
  const portions = [];
  let frameSize = { scale: 1, distance: 7.7 };
  const revolution = Math.PI * 2;
  const filmDuration = 12000;
  let azimuth = defaultAzimuth;
  let elevation = defaultElevation;
  let film = null;
  let frame = 0;
  let lastFrame = 0;
  let visible = true;
  let inView = true;
  let width = 0;
  let height = 0;
  let depthEffect;
  let depthEnabled = false;
  let pointer;
  let steamLevel = .65;
  let requestedQuantity = 1;
  let sceneDirty = true;

  function requestRender() {
    if (!frame && visible && inView && width && height && !document.hidden) {
      lastFrame = 0;
      frame = requestAnimationFrame(render);
    }
  }

  function resize() {
    sceneDirty = true;
    width = mount.clientWidth;
    height = mount.clientHeight;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.fov = width / height > 1.25 ? 33 : 37;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    depthEffect?.resize(width, height);
    requestRender();
  }

  function setCamera() {
    const angle = Math.min(elevation + overview, 1.08);
    const horizontal = radius * Math.cos(angle);
    camera.position.set(
      target.x + Math.sin(azimuth) * horizontal,
      target.y + Math.sin(angle) * radius,
      target.z + Math.cos(azimuth) * horizontal
    );
    camera.lookAt(target);
  }

  function render(now) {
    frame = 0;
    if (!visible || !inView || document.hidden) return;
    if (film) {
      film.start ??= now;
      const progress = Math.min((now - film.start) / filmDuration, 1);
      const ease = progress * progress * (3 - 2 * progress);
      azimuth = film.azimuth + revolution * ease;
      const arc = .086 * Math.sin(Math.PI * progress) ** 2;
      elevation = THREE.MathUtils.clamp(film.elevation + arc, .12, .91);
      if (progress === 1) stopFilm('Filmrondje klaar.');
    }
    const still = settings.reducedMotion.matches;
    const delta = Math.min(60, Math.max(14, now - (lastFrame || now)));
    lastFrame = now;
    const morphing = cake.update(still ? Infinity : delta);
    const arrangement = layout.update(delta, still);
    const easing = still ? 1 : 1 - Math.exp(-delta / 145);
    const approach = (value, goal) => Math.abs(goal - value) < .002 ? goal : THREE.MathUtils.lerp(value, goal, easing);
    const goalScale = frameSize.scale * arrangement.crowdScale;
    const goalOverview = arrangement.count > 1 ? Math.min(.38, arrangement.count * .047) : 0;
    const sliceGoal = sliced ? 1 : 0;
    sliceBlend = approach(sliceBlend, sliceGoal);
    cakeScale = approach(cakeScale, goalScale);
    centerX = approach(centerX, arrangement.centerX);
    centerZ = approach(centerZ, arrangement.centerZ);
    spanX = approach(spanX, arrangement.spanX);
    spanZ = approach(spanZ, arrangement.spanZ);
    overview = approach(overview, goalOverview);

    const servingRadius = (play ? 2.45 : 1.88) * Math.max(cakeScale, cakeScale ** .85);
    const platterScale = servingRadius / 1.88;
    const cell = servingRadius * 2 + .49;
    const tableWidth = Math.max(6.35, spanX * cell + servingRadius * 2 + 3.32);
    const tableDepth = Math.max(5, spanZ * cell + servingRadius * 2 + 1.22);
    const distance = arrangement.count === 1 && spanX === 0 && spanZ === 0
      ? frameSize.distance + (play ? .5 : 0)
      : Math.max(frameSize.distance, Math.hypot(spanX * cell / 2 + servingRadius, spanZ * cell / 2 + servingRadius)
        / Math.sin(Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * Math.min(camera.aspect, 1))) * 1.08);
    radius = approach(radius, distance);
    target.y = .48 + (cakeScale - 1) * .44;
    camera.far = Math.max(45, radius * 2.8);
    camera.updateProjectionMatrix();
    kitchen.userData.reshape(tableWidth, tableDepth, radius);

    const resizing = sliceBlend !== sliceGoal || cakeScale !== goalScale || radius !== distance || centerX !== arrangement.centerX
      || centerZ !== arrangement.centerZ || spanX !== arrangement.spanX || spanZ !== arrangement.spanZ || overview !== goalOverview;
    if (sceneDirty || morphing || arrangement.moving || resizing) {
      sceneDirty = resizing || morphing || arrangement.moving;
      plate.count = arrangement.count;
      shadow.count = arrangement.count;
      for (let index = 0; index < arrangement.count; index++) {
        const item = layout.items[index];
        const shown = item.state !== 'off';
        const scale = shown ? cakeScale : .00001;
        const x = (item.x - centerX) * cell;
        const z = (item.z - centerZ) * cell;
        transform.rotation.set(0,0,0);
        transform.position.set(x,item.y,z);
        transform.scale.setScalar(scale);
        transform.updateMatrix();
        transforms[index].copy(transform.matrix);
        transform.scale.set(platterScale * (shown ? 1 : .00001), 1, platterScale * (shown ? 1 : .00001));
        transform.updateMatrix();
        plate.setMatrixAt(index,transform.matrix);
        transform.rotation.x = -Math.PI / 2;
        transform.position.y = -.183;
        transform.scale.setScalar(Math.max(.00001, shown ? platterScale * Math.max(.22, 1 - item.y / 5.1) : 0));
        transform.updateMatrix();
        shadow.setMatrixAt(index,transform.matrix);
        if (index === 0) steamAnchor.position.set(x,0,z);
      }
      plate.instanceMatrix.needsUpdate = true;
      shadow.instanceMatrix.needsUpdate = true;
      if (sliceBlend > 0) {
        for (let index = 0; index < arrangement.count * 3; index++) {
          const slot = Math.floor(index / 3);
          const cut = index % 3 - 1;
          transform.position.setFromMatrixPosition(transforms[slot]);
          const scale = layout.items[slot].state === 'off' ? .00001 : cakeScale;
          const spread = Math.min(1, sliceBlend * 1.65);
          transform.position.x += cut * scale * .72 * spread;
          transform.position.z += cut * scale * .15 * spread;
          transform.rotation.set(0, -.52 * sliceBlend, 0);
          const reveal = cut === 0 ? 1 : Math.max(.00001, THREE.MathUtils.smoothstep(sliceBlend, .62, 1));
          transform.scale.set(
            THREE.MathUtils.lerp(1, .12, sliceBlend) * scale * reveal,
            THREE.MathUtils.lerp(1, .69, sliceBlend) * scale * reveal,
            THREE.MathUtils.lerp(1, .63, sliceBlend) * scale * reveal
          );
          transform.updateMatrix();
          portions[index] ??= new THREE.Matrix4();
          portions[index].copy(transform.matrix);
        }
      }
      cakes.update(sliceBlend > 0 ? portions.slice(0, arrangement.count * 3) : transforms.slice(0, arrangement.count));
    }
    const cakeHeight = cake.height() * cakeScale * THREE.MathUtils.lerp(1, .69, sliceBlend);
    steam.update(now / 1000, cakeHeight ? steamLevel : 0, cakeHeight, still);
    const lightMoving = atmosphere.update(delta, now / 1000, still);
    setCamera();
    if (depthEnabled) {
      try {
        depthEffect.render(radius - .25);
      } catch {
        depthEnabled = false;
        renderer.setRenderTarget(null);
        settings.onDepthFailure();
        renderer.render(scene, camera);
      }
    } else {
      renderer.render(scene, camera);
    }
    if (morphing || resizing || arrangement.moving || lightMoving || film || (cakeHeight && steamLevel > 0 && !still)) {
      frame = requestAnimationFrame(render);
    }
  }

  function stopFilm(message = 'Filmmodus gestopt.') {
    if (!film) return;
    film = null;
    azimuth %= revolution;
    settings.onFilm(false, message);
  }

  function orbit(horizontal, vertical) {
    stopFilm();
    azimuth = (azimuth + horizontal) % revolution;
    elevation = THREE.MathUtils.clamp(elevation + vertical, .12, .91);
    requestRender();
  }

  const screenPoint = new THREE.Vector3();
  function sculptHandle(x, y, bounds) {
    const level = Math.min(1.05, cake.height() * .63);
    function project(px, py, pz) {
      screenPoint.set(px, py, pz).project(camera);
      return {
        x: bounds.left + (screenPoint.x + 1) * bounds.width / 2,
        y: bounds.top + (1 - screenPoint.y) * bounds.height / 2
      };
    }
    const center = project(0, level, 0);
    const scale = Math.min(bounds.width, bounds.height);
    if (Math.hypot((x - center.x), (y - center.y) * 1.25) > scale * .40) return null;
    let best;
    for (let index = 0; index < pointCount; index++) {
      const angle = index * revolution / pointCount;
      const facing = Math.sin(azimuth) * Math.cos(angle) + Math.cos(azimuth) * Math.sin(angle);
      if (facing < -.22) continue;
      const side = project(Math.cos(angle) * 1.28, level, Math.sin(angle) * 1.28);
      const distance = Math.hypot(x - side.x, (y - side.y) * .5);
      if (!best || distance < best.distance) {
        const outward = side.x < center.x ? -1 : 1;
        best = { index, distance, outward, scale };
      }
    }
    return best;
  }

  const canvas = renderer.domElement;
  canvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    if (event.pointerType === 'mouse') mount.focus({ preventScroll: true });
    const handle = play?.enabled() ? sculptHandle(event.clientX, event.clientY, canvas.getBoundingClientRect()) : null;
    if (play?.enabled() && !handle) return;
    if (handle) {
      stopFilm();
      play.start(handle.index);
    }
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, handle };
    canvas.setPointerCapture(event.pointerId);
    mount.classList.add('grabbing');
  });
  canvas.addEventListener('pointermove', event => {
    if (event.pointerId !== pointer?.id) return;
    if (pointer.handle) {
      const { outward, scale } = pointer.handle;
      play.move((event.clientX - pointer.x) * outward * 3.2 / scale, (pointer.y - event.clientY) * 2.2 / scale);
    } else {
      orbit((pointer.x - event.clientX) * .009, (event.clientY - pointer.y) * .007);
      pointer.x = event.clientX;
      pointer.y = event.clientY;
    }
  });
  canvas.addEventListener('lostpointercapture', event => {
    if (event.pointerId !== pointer?.id) return;
    if (pointer.handle) play.end();
    pointer = undefined;
    mount.classList.remove('grabbing');
  });

  mount.addEventListener('keydown', event => {
    const directions = { ArrowLeft: [-.14, 0], ArrowRight: [.14, 0], ArrowUp: [0, .12], ArrowDown: [0, -.12] };
    const direction = directions[event.key];
    if (!direction) return;
    event.preventDefault();
    orbit(...direction);
  });

  function cancelFrame() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  }

  new ResizeObserver(resize).observe(mount);
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    if (inView) requestRender();
    else {
      stopFilm();
      cancelFrame();
    }
  }).observe(mount);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stopFilm();
      cancelFrame();
    } else requestRender();
  });
  resize();

  return {
    setRecipe(values) {
      sliced = !play && values.size === 'slices';
      cake.setRecipe(values);
      frameSize = customSize(values.size);
      sceneDirty = true;
      requestRender();
    },
    setSculpt(value) {
      cake.setSculpt(value);
      sceneDirty = true;
      requestRender();
    },
    captureFrame() {
      renderer.render(scene, camera);
      return canvas;
    },
    setQuantity(value) {
      const quantity = Math.min(limit, Math.max(1, Math.trunc(value)));
      if (quantity === requestedQuantity) return;
      requestedQuantity = quantity;
      layout.setQuantity(quantity);
      sceneDirty = true;
      requestRender();
    },
    setAtmosphere(value) {
      atmosphere.set(value);
      requestRender();
    },
    setVisible(value) {
      visible = value;
      if (visible) resize();
      else {
        stopFilm();
        cancelFrame();
      }
    },
    turn() {
      orbit(Math.PI / 4, 0);
    },
    toggleFilm() {
      if (film) {
        stopFilm();
      } else {
        film = { azimuth, elevation };
        settings.onFilm(true, 'De camera draait één rondje om de cake.');
        requestRender();
      }
    },
    setSteam(value) {
      steamLevel = value;
      requestRender();
    },
    async setDepth(value) {
      if (value && !depthEffect) {
        const { createDepthEffect } = await import('./cake-dof.js');
        depthEffect = createDepthEffect(renderer, scene, camera);
        if (width && height) depthEffect.resize(width, height);
      }
      depthEnabled = value;
      requestRender();
    }
  };
}
