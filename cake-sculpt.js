export const pointCount = 8;
const fullTurn = Math.PI * 2;
const bounded = (value, min, max, fallback = 0) =>
  Number.isFinite(value) ? Math.round(Math.max(min, Math.min(max, value)) * 100) / 100 : fallback;

export function cleanSculpt(value = {}) {
  const shape = value ?? {};
  return {
    width: Array.from({ length: pointCount }, (_, index) => bounded(shape.width?.[index], -.46, .52)),
    lift: Array.from({ length: pointCount }, (_, index) => bounded(shape.lift?.[index], -.38, .52)),
    height: bounded(shape.height, .65, 1.48, 1)
  };
}

function smooth(value) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

export function sculptPoint(point, shape) {
  const angle = (Math.atan2(point.z, point.x) + fullTurn) % fullTurn;
  const sector = angle * pointCount / fullTurn;
  const index = Math.floor(sector);
  const neighbor = (index + 1) % pointCount;
  const t = smooth(sector - index);
  const shapeLift = shape.lift[index] * (1 - t) + shape.lift[neighbor] * t;
  const shapeWidth = shape.width[index] * (1 - t) + shape.width[neighbor] * t;
  const radius = Math.hypot(point.x, point.z);
  const width = 1 + shapeWidth * (.25 + .75 * smooth(point.y / .82));
  point.y *= shape.height + shapeLift * smooth((radius - .1) / 1.06);
  point.x *= width;
  point.z *= width;
  return point;
}

export function addSculptToMaterial(material, shape) {
  const previous = material.onBeforeCompile;
  const cacheKey = previous.toString();
  const width = { value: shape.width };
  const lift = { value: shape.lift };
  const height = { value: shape.height };
  material.customProgramCacheKey = () => cacheKey + ':sculpt';
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    shader.uniforms.sculptWidth = width;
    shader.uniforms.sculptLift = lift;
    shader.uniforms.sculptHeight = height;
    shader.vertexShader = `
      uniform float sculptWidth[8];
      uniform float sculptLift[8];
      uniform float sculptHeight;
      vec3 sculptCakePosition(vec3 p) {
        float angle = length(p.xz) < .00001 ? 0.0 : atan(p.z, p.x);
        float sector = mod(angle + 6.28318530718, 6.28318530718) * 1.27323954474;
        int i = min(7, int(floor(sector)));
        int j = (i + 1) % 8;
        float t = smoothstep(0.0, 1.0, fract(sector));
        float w = mix(sculptWidth[i], sculptWidth[j], t);
        float h = mix(sculptLift[i], sculptLift[j], t);
        float r = length(p.xz);
        float stretch = 1.0 + w * (.25 + .75 * smoothstep(0.0, .82, p.y));
        return vec3(p.x * stretch, p.y * (sculptHeight + h * smoothstep(.1, 1.16, r)), p.z * stretch);
      }
    ` + shader.vertexShader.replace('#include <morphtarget_vertex>',
      '#include <morphtarget_vertex>\ntransformed = sculptCakePosition(transformed);');
  };
  return next => {
    width.value = next.width;
    lift.value = next.lift;
    height.value = next.height;
  };
}
