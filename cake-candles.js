export const candleSlots = [[-.37, .08], [0, -.19], [.37, .08]];
const waxColors = ['#d76f83', '#5a9a88', '#ae8ac4'];

export function createCandleMotion(THREE, parent) {
  const count = candleSlots.length;
  const make = (geometry, color, instances, glow = false) => {
    const material = glow
      ? new THREE.MeshBasicMaterial({ color })
      : new THREE.MeshStandardMaterial({ color, roughness: .48 });
    const mesh = new THREE.InstancedMesh(geometry, material, instances);
    mesh.frustumCulled = false;
    mesh.visible = false;
    parent.add(mesh);
    return mesh;
  };
  const wax = make(new THREE.CylinderGeometry(.040, .046, .42, 12), '#ffffff', count);
  const stripes = make(new THREE.CylinderGeometry(.044, .044, .023, 12), '#fff3d4', count * 3);
  const wick = make(new THREE.CylinderGeometry(.009, .011, .06, 8), '#50302b', count);
  const flame = make(new THREE.SphereGeometry(1, 10, 8).scale(.041, .093, .032), '#ffad46', count, true);
  const core = make(new THREE.SphereGeometry(1, 8, 6).scale(.028, .059, .023), '#fff8b2', count, true);
  const meshes = [wax, stripes, wick, flame, core];
  waxColors.forEach((color, i) => wax.setColorAt(i, new THREE.Color(color)));
  if (wax.instanceColor) wax.instanceColor.needsUpdate = true;

  let wanted = false;
  const motion = candleSlots.map(() => ({ start: 0, progress: 0, elapsed: Infinity }));
  const stand = new THREE.Object3D();
  const part = new THREE.Object3D();
  const matrix = new THREE.Matrix4();

  function place(mesh, index, height, size = 1, lean = 0) {
    part.position.set(0, height, 0);
    part.scale.setScalar(size);
    part.rotation.set(0, 0, lean);
    part.updateMatrix();
    matrix.multiplyMatrices(stand.matrix, part.matrix);
    mesh.setMatrixAt(index, matrix);
  }

  return {
    meshes,
    set(on) {
      if (wanted === on) return;
      wanted = on;
      for (const [index, candle] of motion.entries()) {
        candle.start = candle.progress;
        candle.elapsed = wanted ? -index * 105 : -index * 65;
      }
    },
    update(delta, width, depth, surface) {
      let active = false;
      let visible = false;
      const goal = wanted ? 1 : 0;
      for (const [index, candle] of motion.entries()) {
        candle.elapsed += delta;
        const t = Math.min(1, Math.max(0, candle.elapsed / (wanted ? 560 : 345)));
        const ease = wanted ? t * t : 1 - (1 - t) ** 2;
        candle.progress = THREE.MathUtils.lerp(candle.start, goal, ease);
        active ||= t < 1;
        const progress = candle.progress;
        const appearing = progress > .001;
        visible ||= appearing;
        const [x, z] = candleSlots[index];
        const bounce = wanted ? .09 * Math.sin(Math.PI * 3 * t) ** 2 * t ** 3 * (1 - t) : 0;
        stand.position.set(x * width, surface + (1 - progress) * 1.08 + bounce, z * depth);
        stand.rotation.set(0, 0, (index - 1) * (1 - progress) * .55);
        stand.scale.setScalar(appearing ? Math.min(1, progress * 5) : 0);
        stand.updateMatrix();
        place(wax, index, .19);
        for (let band = 0; band < 3; band++) place(stripes, index * 3 + band, .095 + band * .115);
        place(wick, index, .42);
        const spark = Math.max(0, (progress - .88) / .12);
        place(flame, index, .525, spark, .09 + index * .06);
        place(core, index, .506, spark, .07 + index * .06);
      }
      for (const mesh of meshes) {
        mesh.visible = visible;
        mesh.instanceMatrix.needsUpdate = true;
      }
      return active;
    }
  };
}
