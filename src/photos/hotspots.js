import * as THREE from 'three';

// Las 4 cámaras con foto: pieza del modelo de la NASA + dónde poner el punto dentro de su caja
// (fracción 0..1 en x, y, z del rover; z = 1 es la cara delantera, donde miran las lentes).
export const PHOTO_CAMERAS = [
  { key: 'mastcam', part: 'Mastcam_Z_cams', name: 'Mastcam-Z', what: 'Los "ojos" a color con zoom, arriba del mástil', anchor: [0.1, 0.85, 1] },
  { key: 'navcam', part: 'NavCams', name: 'Navcam', what: 'Las cámaras para planear por dónde manejar', anchor: [0.5, 0.2, 1] },
  { key: 'hazcam', part: 'hazcams_front', name: 'Hazcam delantera', what: 'Gran angular a ras del suelo, para no chocar', anchor: [0.5, 0.5, 1] },
  { key: 'watson', part: 'WATSON', name: 'WATSON', what: 'Lupa en la punta del brazo: rocas de cerca', anchor: [0.5, 0.5, 0.5] },
];

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.18, 'rgba(255,240,200,1)');
  r.addColorStop(0.45, 'rgba(255,190,110,0.45)');
  r.addColorStop(1, 'rgba(255,160,80,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** Puntos que brillan sobre las cámaras del rover; hover muestra el nombre, clic llama onPick(cam). */
export function createHotspots({ rover, camera, canvas, onPick }) {
  const tex = glowTexture();
  const tip = document.createElement('div');
  tip.id = 'spot-tip';
  document.body.append(tip);

  // Ancla de cada punto en coordenadas del rover (calculada una vez desde la caja de la pieza)
  rover.updateMatrixWorld(true);
  const toRover = rover.matrixWorld.clone().invert();
  const spots = PHOTO_CAMERAS.map((cam, i) => {
    const part = rover.getObjectByName(cam.part);
    const box = new THREE.Box3();
    part.traverse((m) => {
      if (!m.isMesh) return;
      m.geometry.computeBoundingBox();
      box.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld).applyMatrix4(toRover));
    });
    const anchor = new THREE.Vector3(...cam.anchor.map((f, k) => box.min.getComponent(k) + (box.max.getComponent(k) - box.min.getComponent(k)) * f));
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex, color: 0xffd9a0, transparent: true, depthTest: false, depthWrite: false,
      blending: THREE.AdditiveBlending, sizeAttenuation: false,
    }));
    sprite.renderOrder = 10; // siempre encima: se ven aunque la pieza quede detrás del rover
    sprite.userData = { cam, anchor, phase: i * 1.7 };
    return sprite;
  });
  const group = new THREE.Group();
  group.add(...spots);

  const screen = new THREE.Vector3();
  const toScreen = (s) => {
    screen.copy(s.position).project(camera);
    const r = canvas.getBoundingClientRect();
    return { x: r.left + (screen.x * 0.5 + 0.5) * r.width, y: r.top + (-screen.y * 0.5 + 0.5) * r.height, front: screen.z < 1 };
  };

  // El objetivo del clic es más grande que el punto (22 px) y gana el más cercano
  let hover = null;
  const pick = (x, y) => {
    let best = null, bestD = 22;
    for (const s of spots) {
      const p = toScreen(s);
      const d = Math.hypot(p.x - x, p.y - y);
      if (p.front && d < bestD) { best = s; bestD = d; }
    }
    return best;
  };
  canvas.addEventListener('pointermove', (e) => {
    hover = group.visible ? pick(e.clientX, e.clientY) : null;
    canvas.style.cursor = hover ? 'pointer' : '';
    if (hover) {
      const { cam } = hover.userData;
      tip.replaceChildren(Object.assign(document.createElement('b'), { textContent: cam.name }), document.createElement('br'), cam.what);
      tip.style.left = `${e.clientX}px`; tip.style.top = `${e.clientY}px`;
      tip.classList.add('on');
    } else tip.classList.remove('on');
  });
  canvas.addEventListener('pointerleave', () => { hover = null; tip.classList.remove('on'); });

  // Clic (no arrastre de cámara): poco movimiento entre bajar y subir el botón
  let down = null;
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
    const s = pick(e.clientX, e.clientY);
    if (s) { tip.classList.remove('on'); onPick(s.userData.cam); }
  });

  group.userData.update = (t) => {
    for (const s of spots) {
      s.position.copy(s.userData.anchor);
      rover.localToWorld(s.position);
      const pulse = 0.5 + 0.5 * Math.sin(t * 3 + s.userData.phase);
      const big = s === hover ? 1.5 : 1;
      s.scale.setScalar((0.026 + 0.012 * pulse) * big);
      s.material.opacity = 0.75 + 0.25 * pulse;
    }
  };

  // Para npm run check: dónde está cada punto en pantalla
  window.photoSpots = {
    keys: PHOTO_CAMERAS.map((c) => c.key),
    screen: (key) => toScreen(spots.find((s) => s.userData.cam.key === key)),
  };
  return group;
}
