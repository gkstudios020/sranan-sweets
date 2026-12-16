export function createKitchen(THREE, { play = false } = {}) {
  const room = new THREE.Group();
  room.name = 'Keuken · vervangbare omgeving';
  const shell = new THREE.Group();
  const table = new THREE.Group();
  const leftProps = new THREE.Group();
  const rightProps = new THREE.Group();
  room.add(shell, table, leftProps, rightProps);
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
    shell.add(group);
    box(group, 19.8, 8.25, .18, 0, 1.53, 0, materials.plaster);
    box(group, 19.8, .15, .16, 0, -2.57, .10, materials.walnut);
    return group;
  }
  const back = wall(0, -9.4, 0);
  const left = wall(-9.4, 0, Math.PI / 2);
  const right = wall(9.4, 0, -Math.PI / 2);
  const front = wall(0, 9.4, Math.PI);
  box(shell, 19, .2, 19, 0, -2.74, 0, materials.walnut);
  const planks = ['#b68869', '#c29775', '#ac7d5c', '#ba8b64'].map(color => surface(color));
  for (let plank = 0; plank < 23; plank++) {
    box(shell, .81, .035, 18.8, -9.1 + plank * .83, -2.624, 0, planks[plank % planks.length]);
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

  // Two small accents share the warm clay and rainforest palette of the website.
  const fern = surface('#37694e', .82);
  const leafGreen = surface('#698655', .72);
  const stem = surface('#405e3c');
  function plant(parent, x, y, z, scale) {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.scale.setScalar(scale);
    parent.add(group);
    pot(group, [[0,0],[.26,0],[.31,.1],[.36,.53],[.33,.58],[.28,.58],[.26,.46],[0,.46]], 0,0,0,materials.clay);
    const leafShape = new THREE.Shape();
    leafShape.moveTo(0,0);
    leafShape.bezierCurveTo(-.39,.14,-.38,.66,0,.98);
    leafShape.bezierCurveTo(.36,.63,.36,.19,0,0);
    const leafGeometry = new THREE.ShapeGeometry(leafShape,12);
    const leafColors = [fern,leafGreen].map(paint => { const leaf = paint.clone(); leaf.side = THREE.DoubleSide; return leaf; });
    for (let branch = 0; branch < 7; branch++) {
      const turn = branch * Math.PI * .83;
      const spray = new THREE.Group();
      spray.rotation.y = turn;
      group.add(spray);
      const stalk = box(spray,.033,.74,.032,0,.77,.07,stem);
      stalk.rotation.x = .27;
      const leaf = new THREE.Mesh(leafGeometry,leafColors[branch % leafColors.length]);
      leaf.position.set(0,1.08-branch*.031,.18);
      leaf.rotation.x = .45 + (branch%3)*.20;
      leaf.scale.setScalar(.78 + (branch%3)*.12);
      spray.add(leaf);
    }
  }
  plant(back, -.15, -.96, .65, .77);
  plant(left, 4.65, -2.62, .76, 1.18);

  function wallPrint(parent, x, y) {
    box(parent,1.56,1.89,.09,x,y,.15,materials.walnut);
    const paper = document.createElement('canvas');
    paper.width = 160;
    paper.height = 195;
    const brush = paper.getContext('2d');
    brush.fillStyle = '#f9e1ba';
    brush.fillRect(0,0,160,195);
    brush.fillStyle = '#b7524b';
    brush.beginPath();
    brush.arc(114,58,27,0,Math.PI*2);
    brush.fill();
    brush.strokeStyle = '#506745';
    brush.lineWidth = 3;
    brush.beginPath();
    brush.moveTo(42,180);
    brush.quadraticCurveTo(63,103,112,29);
    brush.stroke();
    for (const [px,py,angle,color] of [[61,126,-.82,'#315943'],[79,98,.62,'#688454'],[90,75,-.78,'#315943'],[108,51,.55,'#789363']]) {
      brush.save();
      brush.translate(px,py);
      brush.rotate(angle);
      brush.fillStyle = color;
      brush.beginPath();
      brush.ellipse(0,-20,11,29,0,0,Math.PI*2);
      brush.fill();
      brush.restore();
    }
    const map = new THREE.CanvasTexture(paper);
    map.colorSpace = THREE.SRGBColorSpace;
    const print = new THREE.Mesh(new THREE.PlaneGeometry(1.40,1.71), new THREE.MeshBasicMaterial({map,toneMapped:false}));
    print.position.set(x,y,.207);
    parent.add(print);
  }
  if (play) {
    const art = document.createElement('canvas');
    art.width = 720;
    art.height = 380;
    const brush = art.getContext('2d');
    brush.fillStyle = '#fff0d9';
    brush.fillRect(0, 0, 720, 380);
    brush.strokeStyle = '#d5a076';
    brush.lineWidth = 5;
    brush.strokeRect(21, 21, 678, 338);
    brush.textAlign = 'center';
    brush.fillStyle = '#78463e';
    brush.font = 'bold 84px Georgia';
    brush.fillText('Sranan Sweets', 360, 190);
    brush.fillStyle = '#986654';
    brush.font = 'italic 40px Georgia';
    brush.fillText('De smaak van thuis', 360, 263);
    const logo = new Image();
    const texture = new THREE.CanvasTexture(art);
    texture.colorSpace = THREE.SRGBColorSpace;
    logo.onload = () => {
      brush.drawImage(logo, 328, 43, 64, 64);
      texture.needsUpdate = true;
    };
    logo.src = document.querySelector('link[rel="icon"]')?.href ?? '';
    const print = new THREE.MeshBasicMaterial({ map: texture });
    for (const [wall, x, y] of [[back, .98, 2.10], [front, -3.72, 1.65]]) {
      box(wall, 2.59, 1.43, .14, x, y, .28, materials.walnut);
      box(wall, 2.39, 1.25, .055, x, y, .38, print);
    }
  }
    wallPrint(back, -6.25, 1.63);
  wallPrint(front, -3.2, 1.46);

  const lampPaint = surface('#b96a46',.54);
  const bulbPaint = new THREE.MeshStandardMaterial({ color:'#f8c783', emissive:'#ed762a', emissiveIntensity:.75 });
  for (const x of [-2.5,2.1]) {
    box(shell,.03,1.10,.03,x,4.35,-3.15,materials.walnut);
    pot(shell,[[.54,0],[.52,.10],[.32,.37],[.08,.48],[0,.48]],x,3.55,-3.15,lampPaint);
    const diffuser = new THREE.Mesh(new THREE.SphereGeometry(.17,16,10),bulbPaint);
    diffuser.position.set(x,3.53,-3.15);
    shell.add(diffuser);
    const lamp = new THREE.PointLight('#ffc185',13,9,2);
    lamp.position.set(x,3.41,-3.15);
    shell.add(lamp);
  }

  const tableTop = box(table, 6.35, .205, 5.0, 0, -.289, 0, materials.wood);
  tableTop.name = 'Werkblad';
  const apron = box(table, 5.72, .20, 4.35, 0, -.48, 0, materials.walnut);
  const legs = [];
  for (const x of [-2.57, 2.57]) {
    for (const z of [-1.9, 1.9]) legs.push(box(table, .28, 2.16, .28, x, -1.55, z, materials.wood));
  }
  box(rightProps, 1.05, .018, 1.32, 2.58, -.17, 1.65, materials.linen).rotation.y = -.13;
  const textile = [materials.cream, fern, materials.cream, materials.clay, materials.cream, fern];
  for (let i = 0; i < textile.length; i++) {
    box(rightProps, .87, .003, i % 2 ? .052 : .017, 2.59, -.158, 1.21 + i * .15, textile[i]).rotation.y = -.13;
  }
  bowl(rightProps, 2.60, -.158, 1.68, .71);
  bowl(leftProps, -2.57, -.184, -1.32, .78, materials.clay);
  canister(leftProps, -2.64, -.184, .53, .78, materials.flour);
  const board = box(leftProps, 1.04, .049, .46, -2.55, -.16, 1.53, materials.walnut);
  board.rotation.y = -.26;
  for (const offset of [0, .21, .42]) {
    const spoon = box(leftProps, .62, .035, .043, -2.67 + offset * .57, -.12, 1.46 + offset, materials.brass);
    spoon.rotation.y = -.36;
  }
  const packet = box(rightProps, .41, .61, .10, 2.13, .12, -.77, materials.cream);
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
  rightProps.add(label);
  canister(rightProps, 1.81, -.184, -1.51, 1.12, materials.cream);
  canister(rightProps, 2.55, -.184, -1.64, .77, materials.clay);

  room.userData.shell = shell;
  room.userData.reshape = (width, depth, cameraDistance) => {
    tableTop.scale.x = width;
    tableTop.scale.z = depth;
    apron.scale.x = width - .63;
    apron.scale.z = depth - .65;
    for (const leg of legs) {
      leg.position.x = Math.sign(leg.position.x) * (width / 2 - .605);
      leg.position.z = Math.sign(leg.position.z) * (depth / 2 - .60);
    }
    const slide = (width - 6.35) / 2;
    leftProps.position.x = -slide;
    rightProps.position.x = slide;
    const spread = Math.max(1, (cameraDistance + 1.0) / 8.9);
    shell.scale.set(spread, 1 + (spread - 1) * .46, spread);
    shell.position.y = 2.64 * (shell.scale.y - 1);
  };

  return room;
}
