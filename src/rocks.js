import * as THREE from 'three';
import { noise2, rng } from './noise.js';
import { heightAt } from './terrain.js';

function rockGeometry(seed) {
  const geo = new THREE.IcosahedronGeometry(1, 3);
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = noise2(v.x * 1.7 + seed, v.y * 1.7 + v.z * 1.3) * 0.28 + noise2(v.x * 4 + seed, v.z * 4) * 0.08;
    v.multiplyScalar(1 + n);
    if (v.y < -0.2) v.y = -0.2 + (v.y + 0.2) * 0.3; // base plana, asentada
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

export function createRocks() {
  const group = new THREE.Group();
  // Círculos de colisión (en el plano XZ) de las rocas grandes; las piedras chicas se pisan
  const colliders = [];
  const rand = rng(42);
  const mat = new THREE.MeshStandardMaterial({ color: 0x8a4a30, roughness: 0.9, flatShading: true });
  const dummy = new THREE.Object3D();

  for (let g = 0; g < 4; g++) {
    const count = 160;
    const mesh = new THREE.InstancedMesh(rockGeometry(g * 17.3), mat, count);
    mesh.castShadow = mesh.receiveShadow = true;
    for (let i = 0; i < count; i++) {
      // Más rocas cerca de la cámara, algunas grandes lejos
      const r = 6 + Math.pow(rand(), 1.6) * 180;
      const a = rand() * Math.PI * 2;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const big = r > 35 && rand() < 0.08;
      const s = big ? 1.5 + rand() * 2.5 : 0.1 + Math.pow(rand(), 3) * 0.9;
      dummy.position.set(x, heightAt(x, z) - s * 0.15, z);
      dummy.rotation.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
      dummy.scale.set(s * (0.8 + rand() * 0.6), s * (0.5 + rand() * 0.5), s * (0.8 + rand() * 0.6));
      if (s > 0.3) colliders.push({ x, z, r: Math.max(dummy.scale.x, dummy.scale.z) });
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    group.add(mesh);
  }
  group.userData.colliders = colliders;
  return group;
}
