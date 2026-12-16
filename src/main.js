import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createTerrain } from './terrain.js';
import { createRocks } from './rocks.js';
import { createSky } from './sky.js';
import { createMoons } from './moons.js';
import { createDust } from './dust.js';
import { createRover } from './rover.js';
import { createTracks } from './tracks.js';
import { heightAt } from './terrain.js';
import { createMissionControl } from './mission/panel.js';
import { createHotspots } from './photos/hotspots.js';
import { createPhotoViewer } from './photos/viewer.js';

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
camera.position.set(2.8, 2.3, 6); // detrás del rover, mirando al atardecer (cerca: se ven los puntos de las cámaras)

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1.4, -5);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.49;
controls.minDistance = 3;
controls.maxDistance = 120;
controls.update();

// Sol de tarde: bajo, a la izquierda, delante de la cámara (contraluz cinematográfico)
const sunDir = new THREE.Vector3(-0.55, 0.16, -1).normalize();
const sun = new THREE.DirectionalLight(0xffb27a, 3.2);
sun.position.copy(sunDir).multiplyScalar(150);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 400 });
sun.shadow.radius = 4;
sun.shadow.blurSamples = 16;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);

scene.add(new THREE.HemisphereLight(0xe8b88a, 0x4a2414, 0.9));

scene.add(createSky(sunDir, HORIZON));

// Reflejos: un environment map hecho con el mismo cielo, para que los metales del rover
// reflejen el atardecer en vez de verse negros.
{
  const envScene = new THREE.Scene();
  envScene.add(createSky(sunDir, HORIZON));
  const ground = new THREE.Mesh(new THREE.CircleGeometry(800, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xb8703f }));
  ground.position.y = -5;
  envScene.add(ground);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(envScene, 0.02).texture;
  scene.environmentIntensity = 0.8;
  pmrem.dispose();
}
scene.add(createTerrain());
const rocks = createRocks();
scene.add(rocks);
const moons = createMoons(camera);
scene.add(moons);
const dust = createDust(camera);
scene.add(dust);

// Rover: se carga en segundo plano; el paisaje ya se ve mientras tanto
const mission = createMissionControl();
const tracks = createTracks();
scene.add(tracks);
window.tracks = tracks;
let rover = null;
const viewer = createPhotoViewer();
let spots = null;
createRover({ colliders: rocks.userData.colliders }).then((r) => {
  rover = r;
  scene.add(rover);
  prevRover.copy(rover.position);
  window.rover = rover; // para explorar desde la consola
  mission.setRover(rover);
  // Puntos brillantes sobre las cámaras: clic = foto real de esa cámara
  spots = createHotspots({ rover, camera, canvas: renderer.domElement, onPick: (cam) => viewer.open(cam) });
  scene.add(spots);
});

// Cámara que sigue: se desplaza lo mismo que el rover, pero puedes seguir orbitando con el ratón
const prevRover = new THREE.Vector3();
const delta = new THREE.Vector3();
function follow() {
  delta.subVectors(rover.position, prevRover);
  prevRover.copy(rover.position);
  camera.position.add(delta);
  controls.target.add(delta);
  controls.target.y += (rover.position.y + 1.4 - controls.target.y) * 0.1;
  const ground = heightAt(camera.position.x, camera.position.z) + 0.8;
  if (camera.position.y < ground) camera.position.y = ground;
  // El sol (y su caja de sombras) acompaña al rover
  sun.target.position.copy(rover.position);
  sun.position.copy(rover.position).addScaledVector(sunDir, 150);
}

const timer = new THREE.Timer();
let frames = 0;
renderer.setAnimationLoop((now) => {
  timer.update(now);
  if (viewer.isOpen()) return; // foto abierta: el juego se pausa (la escena queda tapada)
  const dt = Math.min(timer.getDelta(), 0.1);
  const t = timer.getElapsed();
  if (rover) {
    rover.userData.update(dt);
    spots?.userData.update(t);
    tracks.userData.update(rover);
    follow();
  }
  controls.update();
  dust.userData.update(dt);
  moons.userData.update(t);
  renderer.render(scene, camera);
  if (rover && ++frames === 3) window.__sceneReady = true;
});

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
