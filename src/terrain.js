import * as THREE from 'three';
import { fbm, noise2 } from './noise.js';

const WIND = new THREE.Vector2(0.8, 0.6).normalize();
const smooth = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };

// Altura del terreno: llanura cerca del origen (para el rover) y dunas alrededor.
export function heightAt(x, z) {
  const r = Math.hypot(x, z);
  // Coordenada a lo largo del viento, deformada por ruido -> crestas sinuosas
  const warp = fbm(x * 0.01, z * 0.01, 3) * 30;
  const d = x * WIND.x + z * WIND.y + warp;
  // Perfil asimétrico de duna: subida suave, caída abrupta (cara de avalancha)
  const p = (d * 0.045) % 1;
  const f = p < 0 ? p + 1 : p;
  const profile = f < 0.75 ? Math.pow(f / 0.75, 1.6) : Math.pow((1 - f) / 0.25, 1.3);
  const duneMask = 0.5 + 0.5 * noise2(x * 0.006 + 3.1, z * 0.006 - 1.7);
  const dunes = profile * (3 + 6 * duneMask);
  const rolling = fbm(x * 0.004, z * 0.004, 4) * 14 + Math.max(0, r - 150) * 0.12;
  const small = fbm(x * 0.15, z * 0.15, 3) * 0.25;
  const plain = smooth(12, 45, r);
  return (dunes + rolling) * plain + small + fbm(x * 0.03, z * 0.03, 2) * 0.8 * (1 - plain);
}

export function createTerrain() {
  const size = 700, seg = 384;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const dark = new THREE.Color(0x6e2f17), mid = new THREE.Color(0xa4532a), light = new THREE.Color(0xd08a50);
  const c = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);
    const t = THREE.MathUtils.clamp(h / 10 + 0.35 + fbm(x * 0.08, z * 0.08, 3) * 0.35, 0, 1);
    c.copy(dark).lerp(mid, Math.min(t * 1.6, 1)).lerp(light, Math.max(t - 0.55, 0) * 1.6);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}
