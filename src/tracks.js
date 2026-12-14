import * as THREE from 'three';
import { heightAt } from './terrain.js';

// Huellas: dos tiras de "sellos" con dibujo de banda de rodadura, en un InstancedMesh circular.
export function createTracks(max = 4000) {
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64;
  const ctx = cv.getContext('2d');
  const grd = ctx.createLinearGradient(0, 0, 64, 0);
  // Blanco con alfa: el color lo pone el material (tinte) y la forma la transparencia
  grd.addColorStop(0, 'rgba(255,255,255,0)'); grd.addColorStop(0.2, 'rgba(255,255,255,0.5)');
  grd.addColorStop(0.8, 'rgba(255,255,255,0.5)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grd; ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  for (let y = 0; y < 64; y += 16) ctx.fillRect(10, y, 44, 6); // tacos de la rueda
  const tex = new THREE.CanvasTexture(cv);

  const geo = new THREE.PlaneGeometry(0.42, 0.4).rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({
    color: 0x3a160a, map: tex, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, roughness: 1,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, max);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;

  const last = new THREE.Vector3(Infinity, 0, 0);
  const dummy = new THREE.Object3D(), side = new THREE.Vector3();
  let next = 0;

  mesh.userData.update = (rover) => {
    const p = rover.position;
    if (last.distanceTo(p) < 0.38) return;
    last.copy(p);
    const { heading } = rover.userData.state;
    side.set(Math.cos(heading), 0, -Math.sin(heading)).multiplyScalar(rover.userData.track);
    for (const s of [1, -1]) {
      const x = p.x + side.x * s, z = p.z + side.z * s;
      dummy.position.set(x, heightAt(x, z) + 0.02, z);
      dummy.quaternion.copy(rover.quaternion);
      dummy.updateMatrix();
      mesh.setMatrixAt(next, dummy.matrix);
      next = (next + 1) % max;
      mesh.count = Math.min(mesh.count + 1, max);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  return mesh;
}
