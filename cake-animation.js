const clamp = value => Math.max(0, Math.min(1, value));
const smooth = value => value * value * (3 - 2 * value);

export const icingColors = {
  vanilla: '#fff1db', rose: '#f2a0a9', cocoa: '#8f5643', lilac: '#b59bdd', mint: '#9dc5a3'
};

export function createCrumbBlend(THREE, material) {
  const previous = { value: null };
  const amount = { value: 1 };
  let scratch;
  let elapsed = Infinity;
  material.onBeforeCompile = shader => {
    shader.uniforms.previousCrumb = previous;
    shader.uniforms.crumbBlend = amount;
    shader.fragmentShader = 'uniform sampler2D previousCrumb;\nuniform float crumbBlend;\n' +
      shader.fragmentShader.replace('#include <map_fragment>', `
        #ifdef USE_MAP
          vec4 oldCrumb = texture2D(previousCrumb, vMapUv);
          vec4 newCrumb = texture2D(map, vMapUv);
          diffuseColor *= mix(oldCrumb, newCrumb, crumbBlend);
        #endif
      `);
  };

  function snapshot() {
    const next = material.map.image;
    const canvas = document.createElement('canvas');
    canvas.width = next.width;
    canvas.height = next.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(previous.value.image, 0, 0);
    ctx.globalAlpha = amount.value;
    ctx.drawImage(next, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  return {
    set(texture) {
      if (texture.albedo === material.map) return;
      const source = material.map && amount.value < 1 ? snapshot() : material.map;
      scratch?.dispose();
      scratch = source && source !== material.map ? source : undefined;
      previous.value = source || texture.albedo;
      if (!material.map) {
        material.bumpMap = texture.bump;
        material.bumpScale = .085;
        material.needsUpdate = true;
      }
      material.map = texture.albedo;
      elapsed = source ? 0 : Infinity;
      amount.value = source ? 0 : 1;
    },
    update(delta) {
      elapsed += delta;
      amount.value = smooth(clamp(elapsed / 520));
      return amount.value < 1;
    }
  };
}

export function createGlazeMotion(THREE, icing, parent) {
  const material = icing.material;
  const coverage = { value: 0 };
  const ripple = { value: 0 };
  const colorTravel = { value: 1 };
  const paint = new THREE.MeshStandardMaterial({ roughness: .37 });
  const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 7), paint, 7);
  drops.frustumCulled = false;
  parent.add(drops);
  const pose = new THREE.Object3D();
  const fromColor = material.color.clone();
  const toColor = material.color.clone();
  let selected = 'none';
  let fromCoverage = 0;
  let elapsed = Infinity;

  material.onBeforeCompile = shader => {
    shader.uniforms.glazeCoverage = coverage;
    shader.uniforms.glazeRipple = ripple;
    shader.uniforms.oldGlaze = { value: fromColor };
    shader.uniforms.glazeColorTravel = colorTravel;
    shader.vertexShader = 'attribute float coatPosition;\nvarying float coatProgress;\nuniform float glazeRipple;\n' +
      shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\ncoatProgress = coatPosition;')
        .replace('#include <morphtarget_vertex>',
          '#include <morphtarget_vertex>\ntransformed.y += glazeRipple * sin(9.0 * coatPosition) * sin(9.0 * coatPosition);');
    shader.fragmentShader = 'varying float coatProgress;\nuniform float glazeCoverage;\nuniform vec3 oldGlaze;\nuniform float glazeColorTravel;\n' +
      shader.fragmentShader.replace('#include <clipping_planes_fragment>', `
        #include <clipping_planes_fragment>
        if (coatProgress > glazeCoverage) discard;
      `).replace('#include <color_fragment>', `
        #include <color_fragment>
        float tintTravel = smoothstep(0.0, 0.30, glazeColorTravel - coatProgress * 0.69);
        diffuseColor.rgb = mix(oldGlaze, diffuseColor.rgb, tintTravel);
      `);
  };

  return {
    drops,
    coverage: () => clamp(coverage.value),
    set(value) {
      if (value === selected) return;
      selected = value;
      fromCoverage = coverage.value;
      fromColor.lerp(material.color, colorTravel.value);
      if (value !== 'none') toColor.set(icingColors[value] ?? icingColors.vanilla);
      elapsed = 0;
    },
    update(delta, surface) {
      elapsed += delta;
      const removing = selected === 'none';
      const pouring = !removing && fromCoverage < .95;
      const time = clamp(elapsed / (removing ? 600 : pouring ? 1010 : 680));
      const wet = pouring ? smooth(clamp((time - .16) / .84)) : smooth(time);
      coverage.value = THREE.MathUtils.lerp(fromCoverage, removing ? 0 : 1.01, wet);
      icing.visible = coverage.value > .001;
      if (!removing) {
        colorTravel.value = fromCoverage < .02 ? 1 : smooth(time);
        material.color.copy(toColor);
      }
      ripple.value = Math.sin(time * Math.PI) * .046;
      paint.color.copy(material.color);
      drops.visible = time > 0 && time < 1 && (pouring || removing);
      if (drops.visible) {
        for (let index = 0; index < drops.count; index++) {
          const stagger = index / drops.count;
          const fall = pouring ? clamp((time * 2.45 - stagger * .8)) : clamp((time - stagger * .25) / .75);
          const nozzle = stagger * .40 + time * 5.2;
          const travel = pouring ? fall ** 2 : fall;
          const distance = pouring ? .12 + .22 * wet : .25 + 1.23 * travel;
          const y = pouring ? surface + 1.55 * (1 - travel) : surface + .38 * Math.sin(travel * Math.PI) - (surface + .05) * travel ** 2;
          const flow = pouring ? .68 + .32 * Math.sin(Math.PI * fall) : 1;
          const size = fall > 0 && fall < 1 ? flow : 0;
          pose.position.set(Math.cos(nozzle) * distance, y, Math.sin(nozzle) * distance);
          pose.scale.set(.07 * size, (pouring ? .29 : .09) * size, .065 * size);
          pose.rotation.set(0, 0, pouring ? -.16 : travel * 3);
          pose.updateMatrix();
          drops.setMatrixAt(index, pose.matrix);
        }
        drops.instanceMatrix.needsUpdate = true;
      }
      return time < 1;
    }
  };
}
