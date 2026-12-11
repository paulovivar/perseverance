import * as THREE from 'three';
import { rng } from './noise.js';

// Partículas de polvo flotando con el viento alrededor de la cámara.
export function createDust(camera) {
  const count = 2500, box = 60;
  const rand = rng(7);
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (rand() - 0.5) * box;
    pos[i * 3 + 1] = rand() * 12;
    pos[i * 3 + 2] = (rand() - 0.5) * box;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  // Textura circular suave para que cada mota no se vea como un cuadrado
  const cv = document.createElement('canvas'); cv.width = cv.height = 32;
  const ctx = cv.getContext('2d');
  const grd = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grd; ctx.fillRect(0, 0, 32, 32);
  const mat = new THREE.PointsMaterial({
    map: new THREE.CanvasTexture(cv), color: 0xe8b088, size: 0.09, transparent: true, opacity: 0.55, depthWrite: false,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.userData.update = (dt) => {
    const p = geo.attributes.position;
    const cx = camera.position.x, cz = camera.position.z;
    for (let i = 0; i < count; i++) {
      let x = p.getX(i) + dt * 1.6, z = p.getZ(i) + dt * 1.1;
      let y = p.getY(i) + Math.sin(i + x * 0.3) * dt * 0.15;
      if (x - cx > box / 2) x -= box; if (x - cx < -box / 2) x += box;
      if (z - cz > box / 2) z -= box; if (z - cz < -box / 2) z += box;
      if (y > 12) y = 0; if (y < 0) y = 12;
      p.setXYZ(i, x, y, z);
    }
    p.needsUpdate = true;
  };
  return points;
}
