export function createSteam(THREE, parent) {
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const paint = canvas.getContext('2d');
  const puff = paint.createRadialGradient(48,48,1,48,48,47);
  puff.addColorStop(0,'rgba(255,249,230,.36)');
  puff.addColorStop(.4,'rgba(255,247,233,.24)');
  puff.addColorStop(1,'rgba(255,246,231,0)');
  paint.fillStyle = puff;
  paint.fillRect(0,0,size,size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const wisps = Array.from({length:15},(_,index) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map:texture, transparent:true, depthWrite:false, opacity:0, toneMapped:false
    }));
    sprite.renderOrder = 5;
    parent.add(sprite);
    return {sprite, offset: index / 15, lane: index % 3};
  });
  return {
    update(seconds, amount, height, still = false) {
      wisps.forEach(({sprite,offset,lane}) => {
        sprite.visible = offset < amount && amount > 0;
        if (!sprite.visible) return;
        const age = ((still ? .8 : seconds) * .63 + offset) % 1;
        const scale = .26 + age * .44;
        sprite.scale.set(scale, scale * 1.45, 1);
        sprite.position.set(
          (lane - 1) * .27 + Math.sin(age * 5 + lane) * (.10 + age*.17),
          height + .07 + age * (1.04 + amount*.42),
          Math.cos(age * 3 + lane) * (.13 + age*.18)
        );
        sprite.material.opacity = Math.sin(age*Math.PI)**1.4 * (.53 + amount*.33);
        sprite.material.rotation = Math.sin(age * 4 + lane) * .37;
      });
    }
  };
}
