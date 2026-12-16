const slots = Array.from({ length: 20 }, (_, index) => ({
  x: index % 5 - 2,
  z: Math.floor(index / 5) - 1
})).sort((a, b) => a.x ** 2 + a.z ** 2 - b.x ** 2 - b.z ** 2 || Math.abs(a.z) - Math.abs(b.z) || b.x - a.x || a.z - b.z);

export function createCakeLayout() {
  const capacity = slots.length;
  const items = slots.map((slot, index) => ({ ...slot, index, state: index === 0 ? 'ready' : 'off', y: 0 }));
  let requested = 1;

  function setQuantity(quantity) {
    requested = Math.max(1, Math.min(capacity, Math.trunc(Number(quantity)) || 1));
    for (const item of items) {
      if (item.index < requested && (item.state === 'off' || item.state === 'out')) {
        item.state = 'in';
        item.elapsed = 0;
        item.delay = 280 + (item.index - 1) * 32;
        item.from = item.y > 0 ? item.y : 4.7;
        item.y = item.from;
      } else if (item.index >= requested && item.state !== 'off' && item.state !== 'out') {
        item.state = 'out';
        item.elapsed = 0;
        item.from = item.y;
      }
    }
  }

  return {
    items,
    setQuantity,
    update(delta, still) {
      let count = requested;
      let moving = false;
      for (const item of items) {
        if (item.state !== 'in' && item.state !== 'out') continue;
        item.elapsed += still ? 3000 : delta;
        if (item.state === 'in') {
          const time = Math.max(0, (item.elapsed - item.delay) / 620);
          if (time < 1) item.y = item.from * (1 - time ** 2);
          else item.y = Math.max(0, Math.sin(Math.min(1, (time - 1) / .31) * Math.PI) * .12);
          if (time >= 1.31) item.state = 'ready';
        } else {
          const time = Math.min(1, item.elapsed / 440);
          item.y = item.from + 5.1 * time ** 2;
          if (time === 1) {
            item.state = 'off';
            item.y = 0;
          }
        }
        if (item.state !== 'off') count = Math.max(count, item.index + 1);
        moving ||= item.state === 'in' || item.state === 'out';
      }
      const occupied = items.slice(0, count);
      const left = Math.min(...occupied.map(item => item.x));
      const right = Math.max(...occupied.map(item => item.x));
      const near = Math.min(...occupied.map(item => item.z));
      const far = Math.max(...occupied.map(item => item.z));
      return {
        count, moving,
        centerX: (left + right) / 2, centerZ: (near + far) / 2,
        spanX: right - left, spanZ: far - near,
        crowdScale: count === 1 ? 1 : Math.min(.89, 1.48 / Math.sqrt(count))
      };
    }
  };
}
