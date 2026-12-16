'use strict';

const artwork = document.querySelector('[data-parallax]');
const quiet = matchMedia('(prefers-reduced-motion: reduce)');
const demoInfo = document.querySelector('#bestellen');
if (demoInfo) {
  function revealDemoInfo() {
    if (location.hash === '#bestellen') demoInfo.open = true;
  }
  revealDemoInfo();
  addEventListener('hashchange', revealDemoInfo);
}
let artFrame = 0;
let artworkVisible = false;

function moveArtwork() {
  artFrame = 0;
  if (!artworkVisible || quiet.matches) return;
  const rectangle = artwork.getBoundingClientRect();
  const center = rectangle.top + rectangle.height / 2;
  const travel = (center - innerHeight / 2) / ((innerHeight + rectangle.height) / 2);
  artwork.style.setProperty('--forest-shift', Math.round(Math.max(-1, Math.min(1, travel)) * 29) + 'px');
}

function scheduleArtwork() {
  if (!artFrame && artworkVisible && !quiet.matches) artFrame = requestAnimationFrame(moveArtwork);
}

if (artwork && 'IntersectionObserver' in window) {
  new IntersectionObserver(([entry]) => {
    artworkVisible = entry.isIntersecting;
    scheduleArtwork();
  }).observe(artwork);
  addEventListener('scroll', scheduleArtwork, { passive: true });
  addEventListener('resize', scheduleArtwork);
  quiet.addEventListener('change', () => {
    if (quiet.matches) artwork.style.removeProperty('--forest-shift');
    else scheduleArtwork();
  });
}
