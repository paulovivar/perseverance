import * as THREE from 'three';
import { noise2 } from './noise.js';

function lumpyMoon(radius, stretch, seed) {
  const geo = new THREE.IcosahedronGeometry(radius, 4);
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const n = noise2(v.x * 2 + seed, v.y * 2 + v.z) * 0.12 + noise2(v.x * 6, v.z * 6 + seed) * 0.05;
    v.multiplyScalar(radius * (1 + n));
    v.x *= stretch;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

// Fobos (grande, alargado) y Deimos (pequeño). Tamaño exagerado para la toma.
export function createMoons(camera) {
  const group = new THREE.Group();
  const mat = (c) => new THREE.MeshStandardMaterial({
    color: c, roughness: 1, flatShading: true, fog: false,
    emissive: 0x8a7464, emissiveIntensity: 0.55,
  });
  const phobos = new THREE.Mesh(lumpyMoon(9, 1.35, 1.3), mat(0xc8b4a4));
  const deimos = new THREE.Mesh(lumpyMoon(4.5, 1.15, 7.7), mat(0xd0bcac));
  const place = (m, dir, dist) => m.position.copy(dir.normalize().multiplyScalar(dist));
  place(phobos, new THREE.Vector3(0.40, 0.20, -1), 500);
  place(deimos, new THREE.Vector3(0.12, 0.27, -1), 520);
  phobos.rotation.set(0.3, 0.8, 0.2);
  group.add(phobos, deimos);
  group.userData.update = (t) => {
    phobos.rotation.y = 0.8 + t * 0.02;
    group.position.copy(camera.position); // siempre a "distancia infinita"
  };
  return group;
}
