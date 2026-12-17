import { EffectComposer } from './vendor/three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from './vendor/three/addons/postprocessing/RenderPass.js';
import { BokehPass } from './vendor/three/addons/postprocessing/BokehPass.js';
import { OutputPass } from './vendor/three/addons/postprocessing/OutputPass.js';

export function createDepthEffect(renderer, scene, camera) {
  if (!renderer.extensions.has('EXT_color_buffer_float')) {
    throw new Error('Scherptediepte is niet beschikbaar op deze GPU');
  }
  const composer = new EffectComposer(renderer);
  const bokeh = new BokehPass(scene, camera, { aperture: .008, maxblur: .018 });
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bokeh);
  composer.addPass(new OutputPass());

  return {
    resize(width, height) {
      composer.setPixelRatio(width < 480 ? .95 : 1.15);
      composer.setSize(width, height);
    },
    render(focus) {
      bokeh.uniforms.focus.value = focus;
      composer.render();
    }
  };
}
