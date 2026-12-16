import { createCrumbBlend, createGlazeMotion } from './cake-animation.js?v=animatie';

const shapes = [
  { width: 1.26, depth: 1.26, height: .86, power: 1, flute: .035 },
  { width: 1.57, depth: .87, height: 1.08, power: .50, flute: .018 },
  { width: 1.22, depth: 1.22, height: 1.25, power: .90, flute: .015 },
  { width: 1.54, depth: 1.04, height: .58, power: .29, flute: .006 }
];
const cakeProfile = [[.82, 0], [.96, .07], [1, .24], [1, .54], [.996, .72], [.99, .87], [.94, .98], [.84, 1], [.55, 1.014], [.25, 1.018], [.001, 1.02]];
const glazeProfile = [[.997, .76], [1.01, .87], [1.005, .95], [.955, 1.005], [.84, 1.034], [.55, 1.051], [.25, 1.055], [.001, 1.058]];
const extraColors = {
  sprinkles: ['#ffcc6c', '#ec6975', '#74abc4', '#91b872', '#d999c1', '#fff3d4'],
  nuts: ['#b77844', '#e4b782', '#885337'],
  coconut: ['#fff8df', '#f4dec2'],
  raisins: ['#503134', '#684046', '#79504b'],
  cinnamon: ['#a55b39', '#c17a4f', '#df9b6b'],
  rum: ['#c17838', '#dfaa63', '#efc887']
};

// Replace the placeholder here. The viewer only calls setRecipe and update.
export function createCakeModel(THREE, platform) {
  const product = new THREE.Group();
  platform.add(product);
  const animated = new THREE.Group();
  product.add(animated);
  const cakeMaterial = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .8 });
  const ghostMaterial = new THREE.MeshPhysicalMaterial({
    color: '#f5bc95', opacity: .31, transparent: true, roughness: .27,
    metalness: .06, side: THREE.DoubleSide, depthWrite: false
  });
  const cake = new THREE.Mesh(morphGeometry(THREE, cakeProfile), ghostMaterial);
  animated.add(cake);
  const outline = new THREE.LineSegments(
    new THREE.WireframeGeometry(cake.geometry),
    new THREE.LineBasicMaterial({ color: '#a65b43', opacity: .12, transparent: true })
  );
  outline.renderOrder = 2;
  animated.add(outline);

  const icing = new THREE.Mesh(
    morphGeometry(THREE, glazeProfile, true),
    new THREE.MeshStandardMaterial({ color: '#fff1db', roughness: .36, side: THREE.DoubleSide })
  );
  animated.add(icing);

  const decoration = makeDecorations(THREE, animated);
  const glazeMotion = createGlazeMotion(THREE, icing, animated);
  const crumbBlend = createCrumbBlend(THREE, cakeMaterial);
  const effects = [...decoration.meshes, glazeMotion.drops];
  const textures = new Map();
  let selected = {};
  let chosenShape = 0;
  let bodyElapsed = Infinity;
  let transition = { from: cake.morphTargetInfluences.slice(), elapsed: 720 };
  let cakeVisible = false;

  function createBatch(parent, capacity) {
    const body = new THREE.InstancedMesh(cake.geometry, cake.material, capacity);
    const glaze = new THREE.InstancedMesh(icing.geometry, icing.material, capacity);
    const garnishes = effects.map(source =>
      new THREE.InstancedMesh(source.geometry, source.material, capacity * source.count));
    for (const mesh of [body, glaze, ...garnishes]) {
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      parent.add(mesh);
    }
    body.setMorphAt(0, cake);
    glaze.setMorphAt(0, icing);
    const piece = new THREE.Matrix4();
    const matrix = new THREE.Matrix4();
    const poses = Array.from({ length: capacity }, () => new THREE.Matrix4());
    return {
      update(transforms) {
        body.material = cake.material;
        body.count = transforms.length;
        glaze.visible = icing.visible;
        glaze.count = transforms.length;
        transforms.forEach((transform, index) => {
          const pose = poses[index].multiplyMatrices(transform, animated.matrix);
          body.setMatrixAt(index, pose);
          body.setMorphAt(index, cake);
          if (icing.visible) {
            glaze.setMatrixAt(index, pose);
            glaze.setMorphAt(index, icing);
          }
        });
        body.instanceMatrix.needsUpdate = true;
        body.morphTexture.needsUpdate = true;
        if (icing.visible) {
          glaze.instanceMatrix.needsUpdate = true;
          glaze.morphTexture.needsUpdate = true;
        }
        effects.forEach((source, type) => {
          const garnish = garnishes[type];
          garnish.visible = source.visible;
          if (!source.visible) return;
          garnish.count = transforms.length * source.count;
          for (let index = 0; index < source.count; index++) {
            source.getMatrixAt(index, piece);
            transforms.forEach((_, cakeIndex) => {
              matrix.multiplyMatrices(poses[cakeIndex], piece);
              garnish.setMatrixAt(cakeIndex * source.count + index, matrix);
            });
          }
          if (source.instanceColor && !garnish.instanceColor) {
            const color = new THREE.Color();
            for (let index = 0; index < capacity * source.count; index++) {
              source.getColorAt(index % source.count, color);
              garnish.setColorAt(index, color);
            }
            garnish.instanceColor.needsUpdate = true;
          }
          garnish.instanceMatrix.needsUpdate = true;
        });
      }
    };
  }

  return {
    createBatch,
    setRecipe(values) {
      const ghost = !values.base || !values.style;
      if (['style', 'base', 'flavour', 'filling', 'size'].some(key => selected[key] !== values[key])) {
        bodyElapsed = 0;
      }
      const shape = { brown: 1, rainbow: 2, bojo: 3 }[values.style] ?? 0;
      if (shape !== chosenShape) {
        transition = { from: cake.morphTargetInfluences.slice(), elapsed: 0 };
        chosenShape = shape;
      }
      cakeVisible = !ghost;
      cake.material = ghost ? ghostMaterial : cakeMaterial;
      outline.visible = ghost && !values.style;
      glazeMotion.set(ghost ? 'none' : values.icing || 'none');
      decoration.setRecipe(values, selected);
      selected = values;
      if (!ghost) {
        const textureKey = [values.style, values.base, values.flavour, values.filling].join('/');
        if (!textures.has(textureKey)) textures.set(textureKey, crumbTexture(THREE, values));
        crumbBlend.set(textures.get(textureKey));
      }
    },
    update(deltaMs) {
      transition.elapsed += deltaMs;
      const time = Math.min(transition.elapsed / 720, 1);
      const envelope = 1 - time;
      const easing = time === 1 ? 1 : 1 - envelope ** 3 * Math.cos(time * Math.PI * 2.45);
      cake.morphTargetInfluences.forEach((value, index) => {
        const target = chosenShape === index + 1 ? 1 : 0;
        const next = THREE.MathUtils.lerp(transition.from[index], target, easing);
        cake.morphTargetInfluences[index] = next;
        icing.morphTargetInfluences[index] = next;
      });
      bodyElapsed += deltaMs;
      const bodyTime = Math.min(bodyElapsed / 620, 1);
      const pulse = Math.sin(bodyTime * Math.PI * 3) * (1 - bodyTime) ** 2 * .18;
      animated.scale.set(1 - pulse * .47, 1 + pulse, 1 - pulse * .47);
      animated.updateMatrix();
      const weights = [1 - cake.morphTargetInfluences.reduce((sum, influence) => sum + influence, 0), ...cake.morphTargetInfluences];
      const width = shapes.reduce((sum, shape, index) => sum + shape.width * weights[index], 0);
      const depth = shapes.reduce((sum, shape, index) => sum + shape.depth * weights[index], 0);
      const height = shapes.reduce((sum, shape, index) => sum + shape.height * weights[index], 0);
      const glazeActive = glazeMotion.update(deltaMs, height * 1.055);
      const piecesActive = decoration.update(deltaMs, width, depth, height, glazeMotion.coverage());
      const crumbActive = crumbBlend.update(deltaMs);
      return time < 1 || bodyTime < 1 || glazeActive || piecesActive || crumbActive;
    },
    setScale(value) {
      product.scale.setScalar(value);
    },
    height() {
      if (!cakeVisible) return 0;
      const height = cake.morphTargetInfluences.reduce((value, influence, index) =>
        value + influence * (shapes[index + 1].height - shapes[0].height), shapes[0].height);
      return product.scale.y * animated.scale.y * height;
    }
  };
}

function morphGeometry(THREE, profile, glaze = false) {
  const segments = 72;
  function geometryFor(shape) {
    const coordinates = [];
    const uv = [];
    const coat = [];
    const indices = [];
    profile.forEach(([radius, level], ring) => {
      for (let segment = 0; segment <= segments; segment++) {
        const turn = segment / segments;
        const angle = turn * 2 * Math.PI;
        const cosine = Math.cos(angle);
        const sine = Math.sin(angle);
        const edgeWeight = Math.min(radius * radius, 1);
        const waves = 1 + shape.flute * Math.cos(angle * 10) * edgeWeight;
        const drip = glaze && ring < 3
          ? (.052 + .061 * Math.cos(angle * 7) ** 2 + .048 * Math.sin(angle * 4)) * (1 - ring / 3)
          : 0;
        coordinates.push(
          shape.width * Math.sign(cosine) * Math.abs(cosine) ** shape.power * radius * waves,
          shape.height * (level - drip) + .008 * Math.cos(angle * 7) * edgeWeight,
          shape.depth * Math.sign(sine) * Math.abs(sine) ** shape.power * radius * waves
        );
        uv.push(turn, Math.min(1, level));
        if (glaze) coat.push((1 - ring / (profile.length - 1)) * (.96 + .04 * Math.cos(angle * 5)));
        if (ring < profile.length - 1 && segment < segments) {
          const index = ring * (segments + 1) + segment;
          const next = index + segments + 1;
          indices.push(index, next, index + 1, index + 1, next, next + 1);
        }
      }
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(coordinates, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    if (glaze) geometry.setAttribute('coatPosition', new THREE.Float32BufferAttribute(coat, 1));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  }
  const [basis, ...targets] = shapes.map(geometryFor);
  basis.morphAttributes.position = targets.map(shape => shape.getAttribute('position'));
  basis.morphAttributes.normal = targets.map(shape => shape.getAttribute('normal'));
  return basis;
}

function seededRandom(seed) {
  return () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function crumbTexture(THREE, recipe) {
  const albedo = document.createElement('canvas');
  const bump = document.createElement('canvas');
  albedo.width = bump.width = 512;
  albedo.height = bump.height = 256;
  const paint = albedo.getContext('2d');
  const relief = bump.getContext('2d');
  const palette = recipe.style === 'bojo'
    ? ['#a46238', '#cd8c46', '#edbd76', '#e9b46b', '#a76a3d']
    : recipe.style === 'rainbow'
    ? ['#e199bd', '#e9b55f', '#df8068', '#9eb17b', '#a885ba']
    : recipe.style === 'brown'
      ? ['#a96940', '#bf7d4a', '#ad683f', '#9c5730', '#814623']
      : recipe.base === 'glutenfree'
        ? ['#f3ca84', '#e4ab58', '#d89040', '#e9ae60', '#b97133']
        : ['#f4cc81', '#e6ab55', '#d88c3f', '#e2a554', '#b66b2b'];
  const gradient = paint.createLinearGradient(0, 0, 0, 256);
  if (recipe.style === 'rainbow') {
    palette.forEach((color, index) => {
      gradient.addColorStop(index / palette.length, color);
      gradient.addColorStop((index + .88) / palette.length, color);
    });
  } else {
    palette.forEach((color, index) => gradient.addColorStop(index / (palette.length - 1), color));
  }
  paint.fillStyle = gradient;
  paint.fillRect(0, 0, 512, 256);
  relief.fillStyle = '#aaa';
  relief.fillRect(0, 0, 512, 256);
  if (recipe.flavour !== 'plain') {
    paint.fillStyle = { rum: '#b4643233', cinnamon: '#8a3d2040', both: '#71361c4d' }[recipe.flavour] || 'transparent';
    paint.fillRect(0, 0, 512, 256);
  }
  const random = seededRandom(42);
  for (let index = 0; index < 7400; index++) {
    const x = random() * 512;
    const y = random() * 256;
    const grain = .25 + random() ** 3 * 2.3;
    paint.fillStyle = random() < .61 ? '#5d2f151e' : '#fff2c43f';
    relief.fillStyle = random() < .6 ? '#62626255' : '#eeeeee66';
    paint.fillRect(x, y, grain * 1.3, grain);
    relief.fillRect(x, y, grain * 1.3, grain);
  }
  if (recipe.filling === 'raisins') {
    for (let index = 0; index < 30; index++) {
      const x = random() * 512;
      const y = 18 + random() * 218;
      paint.fillStyle = '#50312a88';
      paint.beginPath();
      paint.ellipse(x, y, 2 + random() * 3, 1 + random() * 3, random() * 3, 0, Math.PI * 2);
      paint.fill();
    }
  }
  const albedoMap = new THREE.CanvasTexture(albedo);
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  return { albedo: albedoMap, bump: new THREE.CanvasTexture(bump) };
}

function makeDecorations(THREE, parent) {
  const random = seededRandom(117);
  const geometry = new THREE.IcosahedronGeometry(1, 0);
  const types = {
    sprinkles: { count: 105, size: [.061, .022, .024] },
    nuts: { count: 40, size: [.083, .032, .046] },
    coconut: { count: 76, size: [.074, .015, .034] },
    raisins: { count: 35, size: [.060, .032, .046] },
    cinnamon: { count: 26, size: [.035, .028, .025], transient: true },
    rum: { count: 18, size: [.039, .077, .039], transient: true }
  };
  const groups = Object.entries(types).map(([type, config]) => {
    const { count } = config;
    const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({
      roughness: type === 'rum' ? .35 : .72
    }), count);
    mesh.frustumCulled = false;
    mesh.visible = false;
    parent.add(mesh);
    const palette = extraColors[type];
    const pieces = Array.from({ length: count }, (_, index) => {
      mesh.setColorAt(index, new THREE.Color(palette[index % palette.length]));
      return {
        angle: random() * Math.PI * 2,
        radius: .81 * Math.sqrt(random()),
        turn: random() * Math.PI,
        scale: .80 + random() * .52,
        delay: random(),
        height: .83 + random() * .93,
        progress: 1, from: 0, to: 0, pose: { side: 0, vertical: 0, turn: 0, size: 0 }
      };
    });
    return { type, config, mesh, pieces, on: false };
  });
  const transform = new THREE.Object3D();
  const amount = value => Math.max(0, Math.min(1, value));

  function start(group, motion) {
    for (const piece of group.pieces) {
      piece.motion = motion;
      piece.from = piece.pose;
      piece.progress = 0;
      piece.time = -piece.delay * (motion === 'out' ? 100 : 290);
    }
  }

  return {
    meshes: groups.map(group => group.mesh),
    setRecipe(recipe, previous) {
      const ready = Boolean(recipe.base && recipe.style);
      const wasReady = Boolean(previous.base && previous.style);
      for (const group of groups) {
        const { type, config } = group;
        if (config.transient) {
          const applies = flavour => flavour === type || flavour === 'both';
          if (ready && (!wasReady || recipe.flavour !== previous.flavour)) {
            if (applies(recipe.flavour)) start(group, 'mix');
            else if (applies(previous.flavour)) start(group, 'unmix');
          }
          continue;
        }
        const on = ready && (type === 'raisins'
          ? recipe.filling === type && (!recipe.icing || recipe.icing === 'none')
          : recipe.topping === type);
        if (on === group.on) continue;
        start(group, on ? 'in' : 'out');
        group.on = on;
      }
    },
    update(delta, width, depth, height, glaze) {
      let active = false;
      for (const { type, config, mesh, pieces, on } of groups) {
        if (!on && !pieces.some(piece => piece.progress < 1)) {
          mesh.visible = false;
          continue;
        }
        let visible = false;
        for (const [index, piece] of pieces.entries()) {
          if (piece.progress < 1) {
            piece.time += delta;
            const incoming = piece.motion === 'in' || piece.motion === 'mix';
            const duration = incoming ? 680 : 510;
            const t = amount(piece.time / duration);
            piece.progress = t;
            active ||= t < 1;
            const source = piece.from;
            if (piece.time >= 0) {
              if (piece.motion === 'in') {
                const air = Math.max(0, 1 - (t / .76) ** 2);
                const bounce = t > .76 ? Math.sin(Math.PI * (t - .76) / .24) * .17 : 0;
                piece.pose = {
                  side: (source.size ? source.side : .28) * air,
                  vertical: (source.size ? source.vertical : piece.height) * air + bounce,
                  turn: (source.size ? source.turn : -4.7) * (1 - t),
                  size: 1
                };
              } else if (piece.motion === 'out') {
                piece.pose = {
                  side: THREE.MathUtils.lerp(source.side, .94 - piece.radius, t),
                  vertical: source.vertical * (1 - t) + .60 * Math.sin(Math.PI * t) - (height + .25) * t ** 3,
                  turn: source.turn + t * 5.2,
                  size: t < 1 ? source.size : 0
                };
              } else {
                const inward = piece.motion === 'mix';
                const spiral = inward ? t : 1 - t;
                piece.pose = {
                  side: .30 * (1 - spiral),
                  vertical: piece.height * (1 - spiral) ** 2 - .24 * spiral ** 3,
                  turn: (inward ? 1 : -1) * spiral * 6,
                  size: t > 0 && t < 1 ? 1 : 0
                };
              }
            }
          }
          const pose = piece.pose;
          visible ||= pose.size > 0;
          const angle = piece.angle + pose.turn * (config.transient ? .32 : .045);
          const radius = Math.max(0, piece.radius + pose.side);
          const surface = height * (type === 'raisins' ? 1.027 : 1.029 + .048 * glaze);
          transform.position.set(Math.cos(angle) * radius * width, surface + pose.vertical, Math.sin(angle) * radius * depth);
          transform.rotation.set(.16 + pose.turn, piece.turn + pose.turn, .12 + pose.turn * .6);
          const size = piece.scale * pose.size;
          transform.scale.set(config.size[0] * size, config.size[1] * size, config.size[2] * size);
          transform.updateMatrix();
          mesh.setMatrixAt(index, transform.matrix);
        }
        mesh.visible = visible;
        mesh.instanceMatrix.needsUpdate = true;
      }
      return active;
    }
  };
}
