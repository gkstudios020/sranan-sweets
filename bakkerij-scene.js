import * as THREE from 'three';
import { GLTFLoader } from './vendor/three-r187/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from './vendor/three-r187/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from './vendor/three-r187/addons/libs/meshopt_decoder.module.js';
import { makeTastingPlate, seededRandom } from './bakkerij-cakes.js';

const asset = new URL('./assets/bakkerij/', import.meta.url);

const material = (color, roughness = .85) => new THREE.MeshStandardMaterial({ color, roughness });
const boxGeometry = new THREE.BoxGeometry(1, 1, 1);

function box(parent, mat, size, position, shadow = false) {
  const mesh = new THREE.Mesh(boxGeometry, mat);
  mesh.scale.set(...size);
  mesh.position.set(...position);
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function batchBoxes(scene) {
  const parents = [];
  scene.traverse(object => { if (!object.isMesh) parents.push(object); });
  for (const parent of parents) {
    const groups = new Map();
    for (const mesh of parent.children) {
      if (mesh.geometry !== boxGeometry || mesh.isInstancedMesh) continue;
      const key = mesh.material.id + ':' + mesh.castShadow;
      const group = groups.get(key) ?? [];
      group.push(mesh);
      groups.set(key, group);
    }
    for (const group of groups.values()) {
      if (group.length < 2) continue;
      const batch = new THREE.InstancedMesh(boxGeometry, group[0].material, group.length);
      batch.castShadow = group[0].castShadow;
      batch.receiveShadow = true;
      for (const [index, mesh] of group.entries()) {
        mesh.updateMatrix();
        batch.setMatrixAt(index, mesh.matrix);
        parent.remove(mesh);
      }
      batch.instanceMatrix.needsUpdate = true;
      parent.add(batch);
    }
  }
}

function canvasTexture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function paintedSign(parent, pos, size, subtitle) {
  const texture = canvasTexture(768, 256, ctx => {
    ctx.fillStyle = '#f6e5bb';
    ctx.fillRect(0, 0, 768, 256);
    ctx.strokeStyle = '#a05544';
    ctx.lineWidth = 3;
    ctx.strokeRect(17, 15, 734, 225);
    ctx.strokeRect(24, 22, 720, 211);
    ctx.fillStyle = '#283e2c';
    ctx.textAlign = 'center';
    ctx.font = 'bold 82px Georgia';
    ctx.fillText('Sranan Sweets', 384, 124);
    ctx.fillStyle = '#8d4a36';
    ctx.font = '28px Georgia';
    ctx.fillText(subtitle, 384, 186);
  });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(...size), new THREE.MeshStandardMaterial({ map: texture, roughness: .85 }));
  sign.position.set(...pos);
  parent.add(sign);
}

function textureMaterial(prefix, tint) {
  const loader = new THREE.TextureLoader();
  const load = (suffix, space) => {
    const texture = loader.load(new URL(prefix + suffix + '.jpg', asset).href);
    if (space) texture.colorSpace = space;
    texture.anisotropy = 4;
    return texture;
  };
  return new THREE.MeshStandardMaterial({
    color: tint, map: load('-diff', THREE.SRGBColorSpace),
    roughnessMap: load('-rough'), roughness: 1,
    normalMap: load('-nor_gl'), normalScale: new THREE.Vector2(.47, .47)
  });
}

function surfaceShadow(parent, x, y, z, width, depth, opacity) {
  const texture = canvasTexture(96, 96, ctx => {
    const gradient = ctx.createRadialGradient(48, 48, 0, 48, 48, 47);
    gradient.addColorStop(0, '#26160ada');
    gradient.addColorStop(.55, '#26160a73');
    gradient.addColorStop(1, '#26160a00');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 96, 96);
  });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), new THREE.MeshBasicMaterial({
    map: texture, transparent: true, depthWrite: false, opacity
  }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(x, y, z);
  parent.add(shadow);
}

function flagstone(parent) {
  const random = seededRandom(127);
  const xCount = 22;
  const zCount = 11;
  const stones = new THREE.InstancedMesh(boxGeometry, material('#ffffff'), xCount * zCount);
  const pose = new THREE.Object3D();
  const tint = new THREE.Color();
  let i = 0;
  for (let z = 0; z < zCount; z++) {
    for (let x = 0; x < xCount; x++) {
      pose.position.set((x - 11) * .44 + (z % 2) * .22, -.035 + random() * .009, .7 + z * .29);
      pose.scale.set(.431, .06, .281);
      pose.rotation.y = (random() - .5) * .024;
      pose.updateMatrix();
      stones.setMatrixAt(i, pose.matrix);
      tint.setHSL(.077 + random() * .03, .17 + random() * .075, .49 + random() * .11, THREE.SRGBColorSpace);
      stones.setColorAt(i++, tint);
    }
  }
  stones.receiveShadow = true;
  parent.add(stones);
}

function windowFrame(parent, x, y, z, width, height, rim, glass) {
  box(parent, rim, [width + .13, height + .13, .15], [x, y, z], true);
  box(parent, glass, [width - .04, height - .04, .025], [x, y, z + .084]);
  box(parent, rim, [.046, height, .028], [x, y, z + .112]);
  box(parent, rim, [width, .046, .028], [x, y + .14, z + .112]);
  box(parent, rim, [width + .25, .085, .26], [x, y - height / 2, z + .05]);
}

function shopShell(scene) {
  const cream = material('#f4d8ab');
  const green = material('#335c50');
  const darkGreen = material('#23483e');
  const terracotta = material('#ac6248');
  const roof = material('#504a42');
  const variedBoards = ['#7a9c87', '#87a992', '#7da490', '#779c87', '#82a58e'].map(color => material(color));
  const plaster = material('#e7cda9');
  const glass = new THREE.MeshStandardMaterial({
    color: '#596353', emissive: '#694f32', emissiveIntensity: .28, metalness: .23, roughness: .23
  });
  const wood = textureMaterial('shutter', '#a8ab81');
  const house = new THREE.Group();
  scene.add(house);

  for (let board = 0; board < 19; board++) {
    const y = .18 + board * .178;
    for (const x of [-2.255, 2.255]) {
      box(house, variedBoards[board % variedBoards.length], [2.91, .174, .18], [x, y, -.08], true);
    }
    if (y > 2.65) {
      box(house, variedBoards[board % variedBoards.length], [1.62, .174, .18], [0, y, -.08], true);
    }
  }
  for (const x of [-3.76, 3.76]) box(house, cream, [.14, 3.5, .15], [x, 1.75, -.016], true);
  for (const x of [-2.22, 2.22]) {
    windowFrame(house, x, 1.75, .04, 1.47, 1.55, cream, glass);
    for (const sign of [-1, 1]) {
      const shutter = box(house, wood, [.38, 1.55, .082], [x + sign * .98, 1.75, .15], true);
      shutter.rotation.y = sign * .13;
      for (const y of [1.29, 2.22]) box(house, darkGreen, [.37, .042, .025], [x + sign * .98, y, .207]);
    }
  }

  box(house, cream, [1.91, .14, .25], [0, 2.66, .032], true);
  for (const x of [-.86, .86]) box(house, cream, [.13, 2.69, .26], [x, 1.35, .038], true);
  box(house, terracotta, [7.6, .13, .31], [0, 3.51, .01], true);
  box(house, roof, [8.36, .12, 1.47], [0, 3.48, .24], true).rotation.x = .18;
  box(house, cream, [8.32, .09, .11], [0, 3.35, .98], true);
  for (const x of [-3.43, 3.43]) {
    box(house, cream, [.13, 3.35, .13], [x, 1.68, .84], true);
    box(house, terracotta, [.2, .14, .2], [x, .1, .84], true);
  }
  for (let board = 0; board < 8; board++) {
    const y = 3.55 + board * .143;
    const width = 7.59 * (1 - (y - 3.48) / 1.33);
    box(house, variedBoards[board % variedBoards.length], [width, .142, .14], [0, y, -.21], true);
  }
  for (const sign of [-1, 1]) {
    const pitch = box(house, roof, [4.23, .19, 7.24], [sign * 1.97, 4.12, -3.27], true);
    pitch.rotation.z = -sign * .34;
  }
  for (let tile = -14; tile <= 14; tile++) {
    const x = tile * .273;
    box(house, roof, [.038, .065, 1.43], [x, 3.535, .24], true).rotation.x = .18;
  }
  box(house, darkGreen, [2.91, .68, .14], [0, 3.06, .125], true);
  paintedSign(house, [0, 3.06, .207], [2.78, .62], 'Surinaamse familiebakkerij');

  const door = new THREE.Group();
  door.position.set(-.785, .15, .02);
  house.add(door);
  box(door, green, [1.54, 2.43, .106], [.77, 1.215, 0], true);
  for (const y of [.57, 1.7]) {
    box(door, darkGreen, [1.27, .88, .044], [.77, y, .06], true);
    box(door, y > 1 ? glass : green, [1.15, .77, .027], [.77, y, .088]);
  }
  for (const x of [.58, .96]) box(door, green, [.038, .8, .026], [x, 1.7, .109]);
  const brass = new THREE.MeshStandardMaterial({ color: '#c88946', roughness: .34, metalness: .67 });
  for (const z of [-.1, .1]) {
    const handle = new THREE.Mesh(new THREE.SphereGeometry(.052, 20, 12), brass);
    handle.position.set(1.37, 1.13, z);
    door.add(handle);
  }

  box(house, material('#96745d'), [7.5, .16, 1.12], [0, .073, .45], true);
  box(house, terracotta, [2.34, .075, .34], [0, .034, 1.15], true);
  box(scene, material('#a6a18a'), [40, .1, 32], [0, -.11, -1]);
  box(scene, material('#7b8072'), [40, .055, 13], [0, -.07, 10.1]);
  flagstone(scene);

  box(house, plaster, [7.44, .13, 6.35], [0, .087, -3.28]);
  box(house, plaster, [7.55, 3.49, .15], [0, 1.77, -6.5]);
  for (const x of [-3.77, 3.77]) box(house, plaster, [.15, 3.49, 6.54], [x, 1.77, -3.3]);
  box(house, material('#d9b795'), [7.57, .15, 6.55], [0, 3.5, -3.3]);
  return { door, cream, plaster };
}

function addKitchen(scene, cream) {
  const oak = textureMaterial('counter', '#ffe1bb');
  const cabinets = material('#456156');
  const stone = material('#d1b998');
  const brass = new THREE.MeshStandardMaterial({ color: '#bb8d53', roughness: .48, metalness: .59 });
  const black = material('#342d29', .56);
  box(scene, cabinets, [3.58, .88, 1.29], [0, .59, -4.29], true);
  box(scene, oak, [3.76, .12, 1.46], [0, 1.09, -4.29], true);
  for (let i = -2; i <= 2; i++) {
    const x = i * .685;
    box(scene, cabinets, [.63, .71, .1], [x, .58, -3.60], true);
    box(scene, brass, [.19, .026, .055], [x, .83, -3.52]);
  }

  box(scene, cabinets, [6.82, .9, .53], [0, .6, -6.11], true);
  box(scene, stone, [6.91, .08, .68], [0, 1.08, -6.03]);
  const tiles = ['#f0d7b4', '#e7caad', '#e9cfae', '#e9d8bd'].map(color => material(color, .53));
  for (let row = 0; row < 3; row++) {
    for (let column = 0; column < 16; column++) {
      box(scene, tiles[(row + column * 3) % tiles.length], [.373, .171, .029],
        [(column - 7.5) * .383, 1.19 + row * .18, -6.404]);
    }
  }
  box(scene, black, [.92, .78, .058], [-1.23, .61, -5.807]);
  box(scene, brass, [.67, .033, .082], [-1.23, .88, -5.76]);
  box(scene, cabinets, [.66, .4, .037], [-1.23, .59, -5.767]);
  windowFrame(scene, -.63, 2.32, -6.375, 2.18, 1.28, cream, material('#9eac87', .42));
  box(scene, oak, [2.64, .09, .42], [1.84, 1.91, -6.17], true);
  box(scene, oak, [2.64, .09, .42], [1.84, 2.51, -6.17], true);
  paintedSign(scene, [2.06, 2.95, -6.367], [1.83, .51], 'De smaak van thuis');
  for (let i = 0; i < 5; i++) {
    const y = i < 3 ? 2.05 : 2.64;
    const jar = new THREE.Mesh(new THREE.CylinderGeometry(.102, .095, .23, 24), i % 2 ? stone : cream);
    jar.position.set(1.04 + (i % 3) * .35, y, -6.1);
    scene.add(jar);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(.106, .106, .033, 24), brass);
    lid.position.copy(jar.position).y += .12;
    scene.add(lid);
  }

  const tasting = makeTastingPlate();
  tasting.platter.position.set(0, 1.152, -3.86);
  tasting.platter.rotation.y = -.26;
  scene.add(tasting.platter);
  surfaceShadow(scene, 0, 1.151, -3.86, 1.86, 1.65, .56);

  const fill = new THREE.PointLight('#ffdfaa', 13, 8, 2);
  fill.position.set(-1.35, 2.85, -3.18);
  const bounce = new THREE.PointLight('#fff0ce', 9, 6, 2);
  bounce.position.set(1.3, 2.33, -4.8);
  scene.add(fill, bounce);
  return tasting;
}

function addStreetBackdrop(scene) {
  const random = seededRandom(8650);
  const bark = material('#756547');
  const greens = ['#54783f', '#3f6846', '#668650', '#77935b'].map(color => material(color));
  const crown = new THREE.IcosahedronGeometry(1, 2);
  for (const sign of [-1, 1]) {
    const house = new THREE.Group();
    house.position.set(sign * 7.5, 0, -2.35);
    scene.add(house);
    box(house, material(sign > 0 ? '#d29176' : '#cbb68c'), [5.1, 3.6, 4.7], [0, 1.8, 0], true);
    const trim = material('#edd2aa');
    const glass = material('#5e6e60', .46);
    for (const x of [-1.6, 0, 1.6]) windowFrame(house, x, 2.08, 2.34, .85, 1.35, trim, glass);
    for (const x of [-1.34, 1.34]) box(house, material('#69574d'), [2.91, .13, 5.2],
      [x, 4.05, 0], true).rotation.z = -Math.sign(x) * .31;
    for (let i = 0; i < 5; i++) {
      const x = sign * (4.72 + random() * 7.2);
      const z = -7 - random() * 4.1;
      const trunkHeight = 2.15 + random() * 2;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.13, .25, trunkHeight, 9), bark);
      trunk.position.set(x, trunkHeight / 2, z);
      scene.add(trunk);
      for (let branch = 0; branch < 4; branch++) {
        const leaves = new THREE.Mesh(crown, greens[(i + branch) % greens.length]);
        leaves.position.set(x + (branch - 1.5) * .59, trunkHeight + random() * 1.8, z + (random() - .5) * 2);
        leaves.scale.set(1.24 + random(), .89 + random(), 1.43 + random());
        scene.add(leaves);
      }
    }
  }
}

function placeAsset(scene, model, height, xyz, angle) {
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model);
  const center = bounds.getCenter(new THREE.Vector3());
  const scale = height / (bounds.max.y - bounds.min.y);
  model.scale.multiplyScalar(scale);
  model.position.sub(new THREE.Vector3(center.x, bounds.min.y, center.z).multiplyScalar(scale));
  const stand = new THREE.Group();
  stand.position.set(...xyz);
  stand.rotation.y = angle;
  stand.add(model);
  model.traverse(object => {
    if (!object.isMesh) return;
    object.castShadow = true;
    object.receiveShadow = true;
  });
  scene.add(stand);
}

async function furnish(scene, renderer) {
  const ktx = new KTX2Loader().setTranscoderPath(new URL('./vendor/three-r187/addons/libs/basis/', import.meta.url).href);
  ktx.detectSupport(renderer);
  const loader = new GLTFLoader().setKTX2Loader(ktx).setMeshoptDecoder(MeshoptDecoder);
  const models = await Promise.allSettled([
    loader.loadAsync(new URL('banana.glb', asset).href),
    loader.loadAsync(new URL('ceramic_pot_1k.gltf', asset).href)
  ]);
  if (models[0].status === 'fulfilled') {
    const plant = models[0].value.scene;
    placeAsset(scene, plant.clone(), 3.08, [-3.45, -.05, 1.24], .56);
    placeAsset(scene, plant, 3.32, [3.56, -.05, 1.15], -1.65);
  }
  if (models[1].status === 'fulfilled') {
    placeAsset(scene, models[1].value.scene, .39, [.97, 1.15, -4.64], .7);
  }
  for (const model of models) {
    if (model.status === 'rejected') console.warn('Bakery prop could not be loaded', model.reason);
  }
  ktx.dispose();
}

export async function makeBakery(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#aebfb2');
  scene.fog = new THREE.Fog('#aebfb2', 17, 43);
  const hemisphere = new THREE.HemisphereLight('#fff3dd', '#9c7860', 1.76);
  const sunlight = new THREE.DirectionalLight('#fff0cb', 2.65);
  sunlight.position.set(-6, 9, 7);
  sunlight.target.position.set(0, 1, -2);
  sunlight.castShadow = true;
  Object.assign(sunlight.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: .5, far: 30 });
  sunlight.shadow.mapSize.set(1024, 1024);
  sunlight.shadow.bias = -.00022;
  sunlight.shadow.normalBias = .045;
  scene.add(hemisphere, sunlight, sunlight.target);
  const { door, cream } = shopShell(scene);
  addStreetBackdrop(scene);
  const tasting = addKitchen(scene, cream);
  batchBoxes(scene);
  await furnish(scene, renderer);
  return { scene, door, tasting };
}
