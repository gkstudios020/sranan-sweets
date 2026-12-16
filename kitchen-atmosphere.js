const presets = {
  day: { sky:'#fff0da', ground:'#875849', key:'#ffe3b9', rim:'#ffd6bc', light:2.05, fill:1.52, edge:.87, exposure:1.22 },
  evening: { sky:'#ddc4d2', ground:'#634741', key:'#ffb26c', rim:'#f7bf8d', light:1.25, fill:.89, edge:1.3, exposure:1.03 },
  disco: { sky:'#e1bcff', ground:'#643e78', key:'#ff9cba', rim:'#84bbff', light:1.6, fill:1.05, edge:1.8, exposure:1.07 },
  baby: { sky:'#ffe8eb', ground:'#a16d7e', key:'#ffd9e7', rim:'#bbe0e2', light:1.75, fill:1.5, edge:1.28, exposure:1.2 },
  birthday: { sky:'#ffe4b1', ground:'#a15b66', key:'#ffca77', rim:'#ffa4bb', light:2.0, fill:1.3, edge:1.42, exposure:1.14 }
};

export function createAtmosphere(THREE, renderer, scene, shell) {
  const hemisphere = new THREE.HemisphereLight();
  const key = new THREE.DirectionalLight();
  key.position.set(-4, 6, 3);
  const rim = new THREE.DirectionalLight();
  rim.position.set(3, 3, -4);
  scene.add(hemisphere, key, rim);

  const decorations = new THREE.Group();
  shell.add(decorations);
  decorations.visible = false;
  const flags = new THREE.Shape();
  flags.moveTo(-.25, 0);
  flags.lineTo(.25, 0);
  flags.lineTo(0, -.38);
  flags.closePath();
  const flagGeometry = new THREE.ShapeGeometry(flags);
  const flagMaterials = ['#daa168','#b25750','#507459','#e8a8b7'].map(color =>
    new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide }));
  const cable = [];
  for (let index = 0; index < 12; index++) {
    const x = -4.7 + index * .85;
    const y = 2.85 + x * x * .027;
    const part = new THREE.Mesh(flagGeometry, flagMaterials[index % flagMaterials.length]);
    part.position.set(x,y,-7.7);
    part.rotation.z = Math.atan(x * .054);
    decorations.add(part);
    cable.push(new THREE.Vector3(x,y,-7.7));
  }
  decorations.add(new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(cable),
    new THREE.LineBasicMaterial({ color:'#b38363' })
  ));

  const current = { ...presets.day };
  let mode = 'day';
  let remaining = 0;
  let previousExposure = presets.day.exposure;
  let from = snapshot(presets.day);

  const lightColors = ['sky','ground','key','rim'];
  const mixed = new THREE.Color();
  const target = new THREE.Color();
  const fields = { sky:hemisphere.color, ground:hemisphere.groundColor, key:key.color, rim:rim.color };
  function snapshot(preset) {
    return { ...preset };
  }
  function apply(t, time, still) {
    const selected = presets[mode];
    for (const name of lightColors) {
      target.set(selected[name]);
      if (mode === 'disco' && (name === 'rim' || name === 'key')) {
        const hue = (time * .07 + (name === 'rim' ? .53 : .89)) % 1;
        if (!still) target.setHSL(hue, .68, .69);
      }
      fields[name].copy(mixed.set(from[name]).lerp(target,t));
      current[name] = '#' + fields[name].getHexString();
    }
    for (const property of ['light','fill','edge']) current[property] = THREE.MathUtils.lerp(from[property],selected[property],t);
    key.intensity = current.light;
    hemisphere.intensity = current.fill;
    rim.intensity = current.edge;
    renderer.toneMappingExposure = THREE.MathUtils.lerp(previousExposure,selected.exposure,t);
  }
  apply(1,0,true);
  return {
    set(modeName) {
      if (!presets[modeName] || modeName === mode) return;
      from = snapshot(current);
      previousExposure = renderer.toneMappingExposure;
      mode = modeName;
      remaining = 760;
      decorations.visible = mode === 'baby' || mode === 'birthday';
    },
    update(delta,time,still) {
      if (remaining > 0) remaining = still ? 0 : Math.max(0,remaining-delta);
      const fraction = 1 - remaining / 760;
      apply(fraction * fraction * (3 - 2*fraction),time,still);
      return remaining > 0 || (mode === 'disco' && !still);
    }
  };
}
