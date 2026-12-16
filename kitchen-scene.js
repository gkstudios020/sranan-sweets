export function createKitchen(THREE) {
  const room = new THREE.Group();
  room.name = 'Keuken · vervangbare omgeving';
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const materials = {
    plaster: surface('#e9cdb6'),
    clay: surface('#b87765'),
    olive: surface('#898974'),
    walnut: surface('#765443'),
    wood: surface('#c59367'),
    stone: surface('#e7cdb5', .55),
    cream: surface('#fff1da', .41),
    linen: surface('#c98975'),
    brass: surface('#b38454', .44, .36),
    tile: surface('#d5b29a', .49),
    flour: surface('#dedac6'),
    steel: surface('#9c978e', .32, .45)
  };
  function surface(color, roughness = .82, metalness = 0) {
    return new THREE.MeshStandardMaterial({ color, roughness, metalness });
  }
  function box(parent, width, height, depth, x, y, z, material) {
    const mesh = new THREE.Mesh(unitBox, material);
    mesh.scale.set(width, height, depth);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }
  function pot(parent, profile, x, y, z, material) {
    const shape = new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), 28);
    const mesh = new THREE.Mesh(shape, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }
  function wall(x, z, angle) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = angle;
    room.add(group);
    box(group, 19.8, 8.25, .18, 0, 1.53, 0, materials.plaster);
    box(group, 19.8, .15, .16, 0, -2.57, .10, materials.walnut);
    return group;
  }
  const back = wall(0, -9.4, 0);
  const left = wall(-9.4, 0, Math.PI / 2);
  const right = wall(9.4, 0, -Math.PI / 2);
  const front = wall(0, 9.4, Math.PI);
  box(room, 19, .2, 19, 0, -2.74, 0, materials.walnut);
  const planks = ['#b68869', '#c29775', '#ac7d5c', '#ba8b64'].map(color => surface(color));
  for (let plank = 0; plank < 23; plank++) {
    box(room, .81, .035, 18.8, -9.1 + plank * .83, -2.624, 0, planks[plank % planks.length]);
  }

  function windowAt(parent, x, width) {
    const frame = materials.cream;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 192;
    const ctx = canvas.getContext('2d');
    const light = ctx.createLinearGradient(10, 0, 185, 192);
    light.addColorStop(0, '#fff0cc');
    light.addColorStop(.52, '#fff6db');
    light.addColorStop(1, '#b8bc94');
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, 192, 192);
    for (const [px, py, radius, color] of [
      [174, 170, 46, '#a2a979a0'], [25, 167, 47, '#c5c58b9c'],
      [145, 130, 23, '#bcc49d75'], [107, 200, 36, '#8895757c']
    ]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(px, py, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const pane = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
    box(parent, width, 3.05, .09, x, 1.94, .13, pane);
    for (const offset of [-width / 2, 0, width / 2]) {
      box(parent, .13, 3.16, .19, x + offset, 1.94, .20, frame);
    }
    for (const height of [.41, 1.95, 3.46]) {
      box(parent, width + .13, .12, .19, x, height, .20, frame);
    }
    box(parent, width + .38, .11, .38, x, .34, .27, materials.wood);
  }

  function cabinet(parent, x, units, color) {
    const width = units * 1.36;
    box(parent, width, 1.48, .98, x, -1.84, .64, materials.walnut);
    box(parent, width + .11, .12, 1.10, x, -1.04, .66, materials.stone);
    for (let i = 0; i < units; i++) {
      const door = x - width / 2 + (i + .5) * 1.36;
      box(parent, 1.31, 1.32, .11, door, -1.83, 1.18, color);
      box(parent, 1.11, 1.12, .025, door, -1.83, 1.245, color);
      box(parent, .35, .038, .09, door, -1.37, 1.305, materials.brass);
    }
  }

  function ledge(parent, x, y, width) {
    box(parent, width, .13, .55, x, y, .35, materials.wood);
  }
  function bowl(parent, x, y, z, size, material = materials.cream) {
    const mesh = pot(parent, [[0, 0], [.28, 0], [.47, .12], [.62, .31], [.63, .34], [.57, .34], [.49, .15], [.25, .05], [0, .05]], x, y, z, material);
    mesh.scale.setScalar(size);
    return mesh;
  }
  function canister(parent, x, y, z, size, material) {
    const profile = [[0, 0], [.30, 0], [.34, .06], [.34, .66], [.28, .71], [.30, .74], [0, .76]];
    const mesh = pot(parent, profile, x, y, z, material);
    mesh.scale.setScalar(size);
    const lid = pot(parent, [[0, 0], [.34, 0], [.34, .055], [0, .055]], x, y + size * .72, z, materials.wood);
    lid.scale.setScalar(size);
  }

  windowAt(back, -2.5, 4.65);
  windowAt(left, 1.2, 3.6);
  cabinet(back, -2.35, 6, materials.olive);
  cabinet(back, 4.52, 3, materials.olive);
  cabinet(right, -.9, 5, materials.clay);
  cabinet(front, 1.4, 5, materials.olive);
  ledge(back, 3.98, 1.55, 3.45);
  ledge(back, 3.98, 2.64, 3.45);
  ledge(right, -.7, 1.68, 3.9);
  ledge(front, 2.5, 1.75, 4.45);

  for (const [parent, x, y] of [[back, 3.98, 1.62], [back, 3.85, 2.71], [right, -.7, 1.75], [front, 2.5, 1.82]]) {
    for (let i = 0; i < 3; i++) {
      bowl(parent, x + i * .041, y + i * .11, .37, .88);
    }
    canister(parent, x - 1.04, y, .35, .63, materials.flour);
    canister(parent, x + 1.05, y, .35, .77, materials.clay);
  }
  for (const x of [-4.7, -4.13, 4.6, 5.29]) canister(back, x, -.98, .58, .7, materials.cream);
  box(right, 1.85, 1.12, .11, -1.55, -1.82, 1.265, surface('#403b37', .42));
  box(right, 1.62, .72, .042, -1.55, -1.88, 1.34, surface('#66554b', .26));
  box(right, 1.62, .045, .12, -1.55, -1.42, 1.37, materials.brass);

  const tableTop = box(room, 6.05, .205, 4.72, 0, -.289, 0, materials.wood);
  tableTop.name = 'Werkblad';
  box(room, 5.72, .20, 4.35, 0, -.48, 0, materials.walnut);
  for (const x of [-2.57, 2.57]) {
    for (const z of [-1.9, 1.9]) box(room, .28, 2.16, .28, x, -1.55, z, materials.wood);
  }
  box(room, 1.05, .018, 1.32, 2.15, -.17, 1.17, materials.linen).rotation.y = -.13;
  for (let i = 0; i < 6; i++) {
    box(room, .87, .003, .014, 2.16, -.158, .75 + i * .15, materials.cream).rotation.y = -.13;
  }
  bowl(room, 2.13, -.158, 1.05, .77);
  bowl(room, -2.15, -.184, -.77, .87, materials.clay);
  canister(room, -2.18, -.184, .49, .85, materials.flour);
  const board = box(room, 1.04, .049, .46, -2.03, -.16, 1.26, materials.walnut);
  board.rotation.y = -.26;
  for (const offset of [0, .21, .42]) {
    const spoon = box(room, .62, .035, .043, -2.15 + offset * .57, -.12, 1.19 + offset, materials.brass);
    spoon.rotation.y = -.36;
  }
  const packet = box(room, .41, .61, .10, 2.13, .12, -.77, materials.cream);
  packet.rotation.y = -.31;
  const print = document.createElement('canvas');
  print.width = 128;
  print.height = 164;
  const printContext = print.getContext('2d');
  printContext.fillStyle = '#e9b48b';
  printContext.fillRect(0, 0, 128, 164);
  printContext.strokeStyle = '#8d4a39';
  printContext.strokeRect(12, 12, 104, 140);
  printContext.textAlign = 'center';
  printContext.fillStyle = '#673829';
  printContext.font = 'bold 28px Georgia';
  printContext.fillText('GIST', 64, 89);
  const labelTexture = new THREE.CanvasTexture(print);
  labelTexture.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Mesh(new THREE.PlaneGeometry(.386, .586), new THREE.MeshBasicMaterial({ map: labelTexture, toneMapped: false }));
  label.rotation.y = packet.rotation.y;
  label.position.copy(packet.position).add(new THREE.Vector3(-.016, 0, .049));
  room.add(label);
  canister(room, 1.81, -.184, -1.51, 1.12, materials.cream);
  canister(room, 2.55, -.184, -1.64, .77, materials.clay);

  return room;
}
