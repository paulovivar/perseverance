import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createTerrain } from './terrain.js';
import { createRocks } from './rocks.js';
import { createSky } from './sky.js';
import { createMoons } from './moons.js';
import { createDust } from './dust.js';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // r187: PCFSoft eliminado; suavizamos con shadow.radius
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const HORIZON = new THREE.Color(0xd49a68); // caramelo polvoriento
scene.fog = new THREE.FogExp2(HORIZON, 0.0075);

const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 3000);
camera.position.set(0, 3.2, 20);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 3, -20);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.49;
controls.minDistance = 4;
controls.maxDistance = 120;
controls.update();

// Sol de tarde: bajo, a la izquierda, delante de la cámara (contraluz cinematográfico)
const sunDir = new THREE.Vector3(-0.55, 0.16, -1).normalize();
const sun = new THREE.DirectionalLight(0xffb27a, 3.2);
sun.position.copy(sunDir).multiplyScalar(150);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 1, far: 400 });
sun.shadow.radius = 4;
sun.shadow.blurSamples = 16;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);

scene.add(new THREE.HemisphereLight(0xe8b88a, 0x4a2414, 0.9));

scene.add(createSky(sunDir, HORIZON));
scene.add(createTerrain());
scene.add(createRocks());
const moons = createMoons(camera);
scene.add(moons);
const dust = createDust(camera);
scene.add(dust);

const timer = new THREE.Timer();
let frames = 0;
renderer.setAnimationLoop((now) => {
  timer.update(now);
  const dt = Math.min(timer.getDelta(), 0.1);
  const t = timer.getElapsed();
  controls.update();
  dust.userData.update(dt);
  moons.userData.update(t);
  renderer.render(scene, camera);
  if (++frames === 3) window.__sceneReady = true;
});

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
