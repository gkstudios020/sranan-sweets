import * as THREE from 'three';

export function seededRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function cakeSurface(kind, surface) {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  const reliefCanvas = document.createElement('canvas');
  colorCanvas.width = colorCanvas.height = reliefCanvas.width = reliefCanvas.height = size;
  const colorContext = colorCanvas.getContext('2d');
  const reliefContext = reliefCanvas.getContext('2d');
  const color = colorContext.createImageData(size, size);
  const relief = reliefContext.createImageData(size, size);
  const random = seededRandom(kind === 'bojo' ? 781 : 6789);
  const darkCrust = surface === 'top' || surface === 'shell';

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const wave = Math.sin(17 * u + 2.8 * Math.cos(9 * v)) + .7 * Math.sin(14 * v + 10 * u);
      const grain = Math.sin(u * 137 + v * 52) * Math.sin(v * 109 - u * 63);
      const browning = THREE.MathUtils.smoothstep(wave, -.8, 1.8);
      const warpedX = u + .12 * Math.sin(8 * v + u * 4) + .09 * Math.cos(15 * v + 5 * u);
      const warpedY = v + .12 * Math.sin(u * 8 - 3 * v);
      const batter = Math.sin(22 * warpedX - 11 * warpedY + 2.1 * Math.sin(11 * warpedY))
        + .57 * Math.cos(22 * warpedY + 13 * warpedX) + .18 * wave + .11 * grain;
      const cocoa = THREE.MathUtils.smoothstep(batter, -.08, .39);
      const edge = Math.min(v, 1 - v, u * 1.4, (1 - u) * 1.4);
      const rim = 1 - THREE.MathUtils.smoothstep(edge + .006 * wave, .012, .038);
      const dapple = wave * 4 + grain * 7 + (random() - .5) * 24;
      const offset = (y * size + x) * 4;
      let rgb;
      if (darkCrust) {
        rgb = [
          203 - browning * 48,
          (kind === 'bojo' ? 132 : 111) - browning * 48,
          (kind === 'bojo' ? 57 : 38) - browning * 26
        ];
      } else if (kind === 'bojo') {
        rgb = [205 - rim * 48, 155 - rim * 63, 94 - rim * 66];
      } else {
        rgb = [238 - 142 * cocoa - 53 * rim, 200 - 151 * cocoa - 66 * rim, 133 - 103 * cocoa - 55 * rim];
      }
      for (let channel = 0; channel < 3; channel++) {
        color.data[offset + channel] = Math.max(12, rgb[channel] + dapple);
        relief.data[offset + channel] = 146 + wave * 16 + grain * 13 + (random() - .5) * 17;
      }
      color.data[offset + 3] = relief.data[offset + 3] = 255;
    }
  }

  colorContext.putImageData(color, 0, 0);
  reliefContext.putImageData(relief, 0, 0);
  const poreCount = kind === 'bojo' ? 2800 : 2100;
  for (let i = 0; i < poreCount; i++) {
    const x = random() * size;
    const y = random() * size;
    const width = .45 + Math.pow(random(), 3) * (kind === 'bojo' ? 3.3 : 7.5);
    const height = width * (.27 + random() * .6);
    const angle = random() * Math.PI;
    const flake = kind === 'bojo' && !darkCrust && i % 3 === 0;
    colorContext.beginPath();
    colorContext.ellipse(x, y, width, height, angle, 0, Math.PI * 2);
    colorContext.fillStyle = flake ? '#ffe9b890' : i % 5 === 0 ? '#3d190898' : '#53250e62';
    colorContext.fill();
    reliefContext.beginPath();
    reliefContext.ellipse(x, y, width, height, angle, 0, Math.PI * 2);
    reliefContext.fillStyle = flake ? '#dfdfdfbb' : '#34343492';
    reliefContext.fill();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  const bump = new THREE.CanvasTexture(reliefCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = bump.anisotropy = 4;
  return new THREE.MeshPhysicalNodeMaterial({
    map, roughness: darkCrust ? .65 : .89,
    clearcoat: darkCrust && kind === 'bojo' ? .12 : .015,
    clearcoatRoughness: .48,
    normalNode: THREE.TSL.bumpMap(THREE.TSL.texture(bump).r, kind === 'bojo' ? .46 : .40)
  });
}

function loafGeometry(width, height, depth, radius, kind) {
  const geometry = new THREE.BoxGeometry(width, height, depth, 40, 24, 28);
  const position = geometry.attributes.position;
  const inner = new THREE.Vector3(width / 2 - radius, height / 2 - radius, depth / 2 - radius);
  const point = new THREE.Vector3();
  const nearest = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i);
    nearest.set(
      THREE.MathUtils.clamp(point.x, -inner.x, inner.x),
      THREE.MathUtils.clamp(point.y, -inner.y, inner.y),
      THREE.MathUtils.clamp(point.z, -inner.z, inner.z)
    );
    point.sub(nearest).setLength(radius).add(nearest);
    const crown = Math.max(0, point.y * 2 / height);
    const ripple = Math.sin(point.x * 23 + point.z * 11) * Math.sin(point.z * 31 + point.x * 12);
    point.y += crown * (.009 * ripple + (kind === 'marble' ? .055 : .012) * (1 - Math.pow(point.x * 2 / width, 2)));
    point.x += .005 * Math.sin(point.y * 61 + point.z * 38);
    point.z += .004 * Math.sin(point.x * 62 + point.y * 75);
    position.setXYZ(i, point.x, point.y, point.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function makeTastingPlate() {
  const platter = new THREE.Group();
  const plateProfile = [
    [0, .025], [.49, .025], [.51, .01], [.63, .01], [.65, .025], [.79, .085],
    [.81, .105], [.795, .113], [.72, .085], [.61, .054], [.52, .05], [0, .05]
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const plate = new THREE.Mesh(new THREE.LatheGeometry(plateProfile, 72),
    new THREE.MeshPhysicalMaterial({ color: '#eddfbc', roughness: .38, clearcoat: .22, side: THREE.DoubleSide }));
  platter.add(plate);

  const cakes = {};
  for (const kind of ['bojo', 'marble']) {
    const bojo = kind === 'bojo';
    const crumb = cakeSurface(kind, 'crumb');
    const top = cakeSurface(kind, 'top');
    const shell = bojo ? crumb : cakeSurface(kind, 'shell');
    const height = bojo ? .41 : .57;
    const geometry = loafGeometry(bojo ? 1.01 : .97, height, bojo ? .79 : .49, bojo ? .045 : .066, kind);
    const piece = new THREE.Mesh(geometry, [shell, shell, top, top, crumb, crumb]);
    piece.position.y = height / 2 + .055;
    const serving = new THREE.Group();
    serving.add(piece);
    const random = seededRandom(bojo ? 202 : 223);
    const crumbs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0),
      new THREE.MeshStandardMaterial({ color: bojo ? '#ba793d' : '#bd8852', roughness: .93 }), 38);
    const pose = new THREE.Object3D();
    for (let i = 0; i < crumbs.count; i++) {
      const a = i * 2.4 + random() * .85;
      const r = .55 + random() * .15;
      const scale = .006 + random() ** 2 * .022;
      pose.position.set(Math.sin(a) * r, .066 + Math.max(0, r - .56) * .19, Math.cos(a) * r);
      pose.rotation.set(random() * 5, random() * 5, random() * 5);
      pose.scale.set(scale, scale * .58, scale * .79);
      pose.updateMatrix();
      crumbs.setMatrixAt(i, pose.matrix);
    }
    serving.add(crumbs);
    platter.add(serving);
    cakes[kind] = serving;
  }
  cakes.marble.visible = false;
  return { platter, select(kind) { cakes.bojo.visible = kind === 'bojo'; cakes.marble.visible = kind === 'marble'; } };
}
