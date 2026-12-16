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
  raisins: ['#503134', '#684046', '#79504b']
};

// Replace the placeholder here. The viewer only calls setRecipe and update.
export function createCakeModel(THREE, platform) {
  const product = new THREE.Group();
  platform.add(product);
  const cakeMaterial = new THREE.MeshStandardMaterial({ color: '#fff0d9', roughness: .8 });
  const ghostMaterial = new THREE.MeshPhysicalMaterial({
    color: '#f5bc95', opacity: .31, transparent: true, roughness: .27,
    metalness: .06, side: THREE.DoubleSide, depthWrite: false
  });
  const cake = new THREE.Mesh(morphGeometry(THREE, cakeProfile), ghostMaterial);
  product.add(cake);
  const outline = new THREE.LineSegments(
    new THREE.WireframeGeometry(cake.geometry),
    new THREE.LineBasicMaterial({ color: '#a65b43', opacity: .12, transparent: true })
  );
  outline.renderOrder = 2;
  product.add(outline);

  const icing = new THREE.Mesh(
    morphGeometry(THREE, glazeProfile, true),
    new THREE.MeshStandardMaterial({ color: '#fff1db', roughness: .36, side: THREE.DoubleSide })
  );
  product.add(icing);

  const decoration = makeDecorations(THREE, product);
  const textures = new Map();
  let selected = {};
  let chosenShape = 0;
  let transition = { from: cake.morphTargetInfluences.slice(), elapsed: 720 };
  let cakeVisible = false;

  function createBatch(parent, capacity) {
    const body = new THREE.InstancedMesh(cake.geometry, cake.material, capacity);
    const glaze = new THREE.InstancedMesh(icing.geometry, icing.material, capacity);
    const garnishes = decoration.meshes.map(source =>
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
    return {
      update(transforms) {
        body.material = cake.material;
        body.count = transforms.length;
        glaze.visible = icing.visible;
        glaze.count = transforms.length;
        transforms.forEach((transform, index) => {
          body.setMatrixAt(index, transform);
          body.setMorphAt(index, cake);
          if (icing.visible) {
            glaze.setMatrixAt(index, transform);
            glaze.setMorphAt(index, icing);
          }
        });
        body.instanceMatrix.needsUpdate = true;
        body.morphTexture.needsUpdate = true;
        if (icing.visible) {
          glaze.instanceMatrix.needsUpdate = true;
          glaze.morphTexture.needsUpdate = true;
        }
        decoration.meshes.forEach((source, type) => {
          const garnish = garnishes[type];
          garnish.visible = source.visible;
          if (!source.visible) return;
          garnish.count = transforms.length * source.count;
          for (let index = 0; index < source.count; index++) {
            source.getMatrixAt(index, piece);
            transforms.forEach((transform, cakeIndex) => {
              matrix.multiplyMatrices(transform, piece);
              garnish.setMatrixAt(cakeIndex * source.count + index, matrix);
            });
          }
          if (!garnish.instanceColor) {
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
      selected = values;
      const shape = { brown: 1, rainbow: 2, bojo: 3 }[values.style] ?? 0;
      if (shape !== chosenShape) {
        transition = { from: cake.morphTargetInfluences.slice(), elapsed: 0 };
        chosenShape = shape;
      }
      const ghost = !values.base || !values.style;
      cakeVisible = !ghost;
      cake.material = ghost ? ghostMaterial : cakeMaterial;
      outline.visible = ghost && !values.style;
      icing.visible = !ghost && values.icing !== 'none';
      icing.material.color.set(values.icing === 'rose' ? '#f2a0a9' : '#fff1db');
      if (!ghost) {
        const textureKey = [values.style, values.base, values.flavour, values.filling].join('/');
        if (!textures.has(textureKey)) textures.set(textureKey, crumbTexture(THREE, values));
        const texture = textures.get(textureKey);
        cakeMaterial.map = texture.albedo;
        cakeMaterial.bumpMap = texture.bump;
        cakeMaterial.bumpScale = .085;
        cakeMaterial.color.set('#ffffff');
        cakeMaterial.needsUpdate = true;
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
      decoration.update(selected, cake.morphTargetInfluences);
      return time < 1;
    },
    setScale(value) {
      product.scale.setScalar(value);
    },
    height() {
      if (!cakeVisible) return 0;
      const height = cake.morphTargetInfluences.reduce((value, influence, index) =>
        value + influence * (shapes[index + 1].height - shapes[0].height), shapes[0].height);
      return product.scale.y * height;
    }
  };
}

function morphGeometry(THREE, profile, glaze = false) {
  const segments = 72;
  function geometryFor(shape) {
    const coordinates = [];
    const uv = [];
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
    paint.fillStyle = recipe.flavour === 'rum' ? '#7a382d1a' : '#7931091e';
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
  const seed = seededRandom(117);
  const geometry = new THREE.IcosahedronGeometry(1, 0);
  const group = {};
  for (const [type, palette] of Object.entries(extraColors)) {
    const count = { sprinkles: 105, nuts: 40, coconut: 76, raisins: 35 }[type];
    const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ roughness: .72 }), count);
    mesh.frustumCulled = false;
    parent.add(mesh);
    const pieces = Array.from({ length: count }, (_, index) => {
      mesh.setColorAt(index, new THREE.Color(palette[index % palette.length]));
      return { angle: seed() * Math.PI * 2, radius: .85 * Math.sqrt(seed()), turn: seed() * Math.PI, scale: .75 + seed() * .5 };
    });
    group[type] = { mesh, pieces };
  }
  const transform = new THREE.Object3D();
  return {
    meshes: Object.values(group).map(item => item.mesh),
    update(recipe, influences) {
      const ready = Boolean(recipe.base && recipe.style);
      const weights = [1 - influences.reduce((sum, value) => sum + value, 0), ...influences];
      const width = shapes.reduce((sum, shape, index) => sum + shape.width * weights[index], 0);
      const depth = shapes.reduce((sum, shape, index) => sum + shape.depth * weights[index], 0);
      const height = shapes.reduce((sum, shape, index) => sum + shape.height * weights[index], 0);
      for (const [type, { mesh, pieces }] of Object.entries(group)) {
        const isFilling = type === 'raisins';
        mesh.visible = ready && (isFilling ? recipe.filling === type && recipe.icing === 'none' : recipe.topping === type);
        if (!mesh.visible) continue;
        const dimensions = { sprinkles: [.051,.018,.02], nuts: [.079,.026,.043], coconut: [.062,.013,.024], raisins: [.042,.022,.035] }[type];
        pieces.forEach(({ angle, radius, turn, scale }, index) => {
          transform.position.set(Math.cos(angle) * radius * width, height * (recipe.icing === 'none' ? 1.025 : 1.065), Math.sin(angle) * radius * depth);
          transform.rotation.set(.16, turn, .12);
          transform.scale.set(...dimensions.map(dimension => dimension * scale));
          transform.updateMatrix();
          mesh.setMatrixAt(index, transform.matrix);
        });
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
  };
}
