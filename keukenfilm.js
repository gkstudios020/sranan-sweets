import { createKitchen } from './kitchen-scene.js?v=tafel';
import { createCakeModel, extraColors } from './cake-model.js?v=maker';
import { icingColors } from './cake-animation.js?v=assortiment';
import { createSteam } from './cake-steam.js';

const shots = [
  { start: 0, end: 3.8, title: 'Beslag in de vorm', description: 'Van de mengkom gaat het beslag in de bakvorm.' },
  { start: 3.8, end: 7.7, title: 'De oven in', description: 'De vorm schuift de verwarmde oven in.' },
  { start: 7.7, end: 12, title: 'De afwerking', description: '' }
];
const demo = { base:'classic', style:'rainbow', flavour:'plain', filling:'none', icing:'rose', topping:'sprinkles', candles:'none' };
const params = new URLSearchParams(location.search);
const order = read().orders.find(entry => entry.id === params.get('order'));
const savedRow = order?.rows[Number(params.get('cake'))];
const savedCake = savedRow?.recipe;
const configured = cakeRecipe(Object.fromEntries(params));
const filmSize = customSize(configured ? params.get('size') : savedRow?.size);
const recipe = configured || (savedCake && cakeRecipe(savedCake)) || demo;
const recipeName = cakeOptions.style[recipe.style];
const finish = ['icing', 'topping', 'candles'].flatMap(key => recipe[key] === 'none' ? [] : [cakeOptions[key][recipe[key]]]);
shots[2].description = finish.length ? 'De afwerking van je ' + recipeName.toLowerCase() + ' met ' + new Intl.ListFormat('nl').format(finish).toLowerCase() + '.' : 'Je ' + recipeName.toLowerCase() + ' blijft puur, zonder glazuur of topping.';
const $film = id => document.getElementById(id);
$film('film-intro').textContent = configured || savedCake
  ? recipeName + ' · ' + (savedRow?.size === 0 ? 'Standaard' : filmSize.name) + '.'
  : recipeName + ' · een kijkje in de keuken.';
const mount = $film('film-canvas');
const playButton = $film('film-play');
const progress = $film('film-progress');
const chapters = Array.from(document.querySelectorAll('[data-shot]'));
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let viewer;
let shotIndex = -1;
let elapsed = 0;
let frame = 0;
let last;

function showTime(time) {
  const index = shots.findLastIndex(shot => time >= shot.start);
  const shot = shots[index];
  if (index !== shotIndex) {
    shotIndex = index;
    $film('shot-number').textContent = (index + 1) + ' / ' + shots.length;
    $film('shot-title').textContent = shot.title;
    $film('shot-description').textContent = shot.description;
    chapters.forEach((button, item) => button.setAttribute('aria-pressed', String(item === index)));
  }
  progress.value = time;
  const fraction = Math.min(1, (time - shot.start) / (shot.end - shot.start));
  viewer?.draw(index, reducedMotion.matches ? .92 : fraction);
}

function pause() {
  cancelAnimationFrame(frame);
  frame = 0;
  playButton.textContent = elapsed >= 12 ? 'Speel opnieuw' : elapsed > 0 ? 'Speel verder' : 'Speel de film';
}

function tick(timestamp) {
  elapsed = Math.min(12, elapsed + (last === undefined ? 0 : (timestamp - last) / 1000));
  last = timestamp;
  showTime(elapsed);
  if (elapsed < 12) frame = requestAnimationFrame(tick);
  else pause();
}

playButton.onclick = () => {
  if (frame) { pause(); return; }
  if (elapsed >= 12) elapsed = 0;
  last = undefined;
  playButton.textContent = 'Pauzeer';
  frame = requestAnimationFrame(tick);
};
chapters.forEach((button, index) => {
  button.onclick = () => {
    elapsed = shots[index].start;
    pause();
    showTime(elapsed);
    if (!reducedMotion.matches) viewer?.draw(index, .74);
  };
});
document.addEventListener('visibilitychange', () => { if (document.hidden && frame) pause(); });
showTime(0);
try {
  const THREE = await import('./vendor/three/three.module.min.js');
  viewer = createFilm(THREE);
  playButton.hidden = false;
  progress.hidden = false;
  showTime(0);
} catch {
  $film('film-note').textContent = 'De 3D-weergave is hier niet beschikbaar. Via de drie stappen lees je hoe de cake wordt gemaakt.';
}

function createFilm(THREE) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.13;
  mount.appendChild(renderer.domElement);
  const camera = new THREE.PerspectiveCamera(29, 1, .1, 40);
  const scene = new THREE.Scene();
  scene.add(createKitchen(THREE));
  scene.add(new THREE.HemisphereLight('#fff0d4', '#953e26', 1.9));
  const key = new THREE.DirectionalLight('#fff2d6', 2.45);
  key.position.set(-4, 6, 3);
  scene.add(key);

  function material(color, roughness = .62, metalness = 0) {
    return new THREE.MeshStandardMaterial({ color, roughness, metalness });
  }
  function mesh(parent, geometry, paint, x, y, z) {
    const item = new THREE.Mesh(geometry, paint);
    item.position.set(x, y, z);
    parent.add(item);
    return item;
  }
  function box(parent, width, height, depth, paint, x, y, z) {
    return mesh(parent, new THREE.BoxGeometry(width,height,depth),paint,x,y,z);
  }
  function lathe(profile, steps = 64) {
    return new THREE.LatheGeometry(profile.map(([r,y]) => new THREE.Vector2(r,y)),steps);
  }
  const steel = material('#74615b',.36,.42);
  const batter = material({brown:'#ad6349',rainbow:'#eeb893',yellow:'#f1ba6d',bojo:'#e2a568',pandan:'#a6a762',prune:'#815345',ginger:'#b47c48'}[recipe.style] || '#e7ac68', .39);
  const ceramic = material('#d5917d', .42);
  const cakePan = lathe([[0,0],[.94,0],[.98,.025],[1.04,.36],[1.06,.40],[1.01,.41],[.98,.36],[.9,.05],[0,.05]]);
  const pourSetup = new THREE.Group();
  scene.add(pourSetup);
  mesh(pourSetup,cakePan,steel,0,-.17,0);
  const fill = mesh(pourSetup,new THREE.CylinderGeometry(.96,.91,.20,64),batter,0,-.115,0);
  const bowl = new THREE.Group();
  pourSetup.add(bowl);
  mesh(bowl,lathe([[0,0],[.29,0],[.52,.11],[.68,.37],[.70,.57],[.65,.57],[.59,.36],[.44,.14],[.23,.055],[0,.055]]),ceramic,0,0,0);
  mesh(bowl,new THREE.CylinderGeometry(.55,.41,.13,48),batter,0,.32,0);
  const streamCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-.14,1.22,0), new THREE.Vector3(-.10,.88,0), new THREE.Vector3(.025,.48,0), new THREE.Vector3(.06,.13,0)
  ]);
  const stream = mesh(pourSetup,new THREE.TubeGeometry(streamCurve,20,.05,12,false),batter,0,0,0);

  const oven = new THREE.Group();
  oven.position.set(6.25,-1.23,1.32);
  oven.rotation.y = -Math.PI / 2;
  scene.add(oven);
  const outer = material('#594846',.43);
  const inside = material('#75473a',.67);
  const hot = new THREE.MeshStandardMaterial({color:'#fca95f',emissive:'#ff813d',emissiveIntensity:2});
  box(oven,3.04,.23,1.89,outer,0,.92,0);
  box(oven,3.04,.16,1.89,outer,0,-.82,0);
  box(oven,.15,1.61,1.88,outer,-1.445,0,0);
  box(oven,.15,1.61,1.88,outer,1.445,0,0);
  box(oven,2.77,1.56,.1,inside,0,0,-.91);
  box(oven,2.55,.09,1.70,inside,0,-.40,0);
  box(oven,2.42,.022,.035,hot,0,.62,-.54);
  const ovenLight = new THREE.PointLight('#ff8c43',5.3,4);
  ovenLight.position.set(0,.59,-.34);
  oven.add(ovenLight);
  for (let rack = 0; rack < 10; rack++) box(oven,.021,.022,1.74,steel,-1.13 + rack * .25,-.345,0);
  const ovenPan = mesh(oven,cakePan,steel,0,-.32,0);
  ovenPan.scale.setScalar(.81);
  mesh(ovenPan,new THREE.CylinderGeometry(.9,.89,.16,48),batter,0,.14,0);
  const door = new THREE.Group();
  door.position.set(0,-.72,.97);
  oven.add(door);
  box(door,3.01,1.58,.11,outer,0,.79,0);
  box(door,2.48,1.02,.04,material('#463332',.3),0,.76,.065);
  box(door,2.68,.057,.12,steel,0,1.43,.11);

  const finishing = new THREE.Group();
  scene.add(finishing);
  mesh(finishing,lathe([[0,-.18],[1.35,-.18],[1.74,-.13],[1.86,-.04],[1.85,.012],[1.65,-.01],[1.35,-.035],[0,-.035]]),material('#fff3db',.34),0,0,0);
  const cake = createCakeModel(THREE,finishing);
  const sceneScale = filmSize.scale;
  cake.setScale(sceneScale);
  const plate = finishing.children[0];
  const plateScale = 1 + Math.max(0, sceneScale - 1) * .80;
  plate.scale.set(plateScale, 1, plateScale);
  const steam = createSteam(THREE,finishing);
  const shower = new THREE.Group();
  finishing.add(shower);
  const decorationColors = extraColors[recipe.topping] ?? ['#fff0d8'];
  const grains = Array.from({length:24},(_,index) => {
    const angle = index * 2.399963;
    const distance = .94 * Math.sqrt((index+1)/24);
    const grain = mesh(shower,new THREE.BoxGeometry(.08,.034,.038),material(decorationColors[index % decorationColors.length]),
      Math.cos(angle)*distance,0,Math.sin(angle)*distance);
    grain.rotation.y = angle;
    return grain;
  });
  const icingPaint = material(icingColors[recipe.icing] ?? icingColors.vanilla, .35);
  const icingDrizzle = mesh(finishing,new THREE.CylinderGeometry(.05,.037,.66,16),icingPaint,.13,1.55,0);

  let lastFrame = [0,0];
  let lastFinish = '';
  const position = new THREE.Vector3();
  const aim = new THREE.Vector3();
  const smooth = value => {
    const bounded = Math.min(1,Math.max(0,value));
    return bounded * bounded * (3 - 2*bounded);
  };

  function draw(index,time) {
    lastFrame = [index,time];
    pourSetup.visible = index === 0;
    oven.visible = index === 1;
    finishing.visible = index === 2;
    if (index === 0) {
      bowl.position.set(-.69,.99 + .13 * smooth(time),0);
      bowl.rotation.z = -.12 - 1.10 * smooth(time / .35) + .58 * smooth((time-.75)/.25);
      stream.visible = time > .20 && time < .84;
      stream.scale.set(1 + .09 * Math.sin(time*29),1,1);
      const volume = .1 + .9 * smooth((time-.21)/.62);
      fill.scale.y = volume;
      fill.position.y = -.115 + .10 * volume;
      position.set(2.85 - time*.40,2.88,5.25-time*.55);
      aim.set(0,.58,0);
    } else if (index === 1) {
      ovenPan.position.z = 1.55 - 1.57 * smooth((time-.08)/.63);
      door.rotation.x = 1.48 - 1.48 * smooth((time-.64)/.36);
      position.copy(oven.localToWorld(new THREE.Vector3(2.15-time*.62,1.53,4.3-time*.4)));
      aim.copy(oven.localToWorld(new THREE.Vector3(0,.06,.24)));
    } else {
      const icing = time >= .33 ? recipe.icing : 'none';
      const topping = time >= .63 ? recipe.topping : 'none';
      const candles = time >= .82 ? recipe.candles : 'none';
      const state = icing + '/' + topping + '/' + candles;
      if (state !== lastFinish) {
        cake.setRecipe({...recipe, icing, topping, candles});
        lastFinish = state;
      }
      cake.update(Infinity);
      steam.update(time * 4, .65, cake.height(), reducedMotion.matches);
      icingDrizzle.visible = recipe.icing !== 'none' && time > .16 && time < .46;
      icingDrizzle.position.x = .33 * Math.sin(time * 10) * sceneScale;
      icingDrizzle.position.y = cake.height() + .52;
      shower.visible = recipe.topping !== 'none' && time > .49 && time < .73;
      grains.forEach((grain, item) => {
        grain.position.y = cake.height() + Math.max(.03, 1.41 - (time-.49)*5.5 + (item % 8) * .046);
        grain.rotation.z = time * 5 + item;
      });
      position.set(3.1-time*1.6,2.95-time*.55,5.7-time*.46);
      const framing = 1 + (sceneScale - 1) * .40;
      position.multiplyScalar(framing);
      aim.set(0,.62 + (sceneScale - 1) * .38,0);
    }
    camera.position.copy(position);
    camera.lookAt(aim);
    renderer.render(scene,camera);
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = mount;
    if (!width || !height) return;
    camera.aspect = width/height;
    camera.fov = width < 550 ? 39 : 30;
    camera.updateProjectionMatrix();
    renderer.setSize(width,height,false);
    draw(...lastFrame);
  }
  new ResizeObserver(resize).observe(mount);
  resize();
  return {draw};
}
