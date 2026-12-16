import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { heightAt } from './terrain.js';

// Piezas del modelo de la NASA que son cámaras (nombres tal como los deja GLTFLoader).
const CAMERA_PARTS = /mastcam|navcam|hazcam|look_camera|watson|^lens$/i;
const NOT_CAMERA = /cover|wiring|bracket/i;

const REAL_WIDTH = 2.7; // m, Perseverance mide 3 x 2,7 x 2,2 m (el modelo ya viene en metros)
const MAX_SPEED = 3;     // m/s (el real va a ~0,04 m/s; acelerado para la clase)
const TURN_RATE = 0.9;   // rad/s

// Separa las 6 ruedas (vienen juntas en "Wheels_objs", repartidas en varias submallas
// por material) en 6 grupos, cada uno con su eje en el centro de la rueda.
// Agrupa triángulos por lado (x) y por fila delantera/media/trasera (z, k-means 1D).
function splitWheels(root) {
  root.updateMatrixWorld(true);
  const toRoot = new THREE.Matrix4();
  const inv = root.matrixWorld.clone().invert();
  const parts = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    const geo = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone());
    geo.applyMatrix4(toRoot.multiplyMatrices(inv, o.matrixWorld)); // a coordenadas de Wheels_objs
    parts.push({ geo, material: o.material });
  });

  const cents = []; // [parte, triángulo, x, z]
  for (let pi = 0; pi < parts.length; pi++) {
    const pos = parts[pi].geo.attributes.position;
    for (let t = 0; t < pos.count / 3; t++) {
      let x = 0, z = 0;
      for (let k = 0; k < 3; k++) { x += pos.getX(t * 3 + k) / 3; z += pos.getZ(t * 3 + k) / 3; }
      cents.push([pi, t, x, z]);
    }
  }
  let zmin = Infinity, zmax = -Infinity, xmid = 0;
  for (const c of cents) { zmin = Math.min(zmin, c[3]); zmax = Math.max(zmax, c[3]); xmid += c[2] / cents.length; }
  const centers = [zmin, (zmin + zmax) / 2, zmax];
  const nearest = (z) => { let b = 0; for (let k = 1; k < 3; k++) if (Math.abs(z - centers[k]) < Math.abs(z - centers[b])) b = k; return b; };
  for (let it = 0; it < 12; it++) {
    const sum = [0, 0, 0], n = [0, 0, 0];
    for (const c of cents) { const b = nearest(c[3]); sum[b] += c[3]; n[b]++; }
    for (let k = 0; k < 3; k++) if (n[k]) centers[k] = sum[k] / n[k];
  }
  // wheel -> parte -> lista de triángulos
  const buckets = Array.from({ length: 6 }, () => parts.map(() => []));
  for (const [pi, t, x, z] of cents) buckets[nearest(z) * 2 + (x > xmid ? 1 : 0)][pi].push(t);

  const wheels = [];
  for (const perPart of buckets) {
    const geos = [];
    const box = new THREE.Box3();
    perPart.forEach((tris, pi) => {
      if (!tris.length) return;
      const src = parts[pi].geo, g = new THREE.BufferGeometry();
      for (const name of Object.keys(src.attributes)) {
        const a = src.attributes[name], size = a.itemSize;
        const arr = new Float32Array(tris.length * 3 * size);
        tris.forEach((t, i) => { for (let v = 0; v < 3; v++) for (let s = 0; s < size; s++) arr[(i * 3 + v) * size + s] = a.getComponent(t * 3 + v, s); });
        g.setAttribute(name, new THREE.BufferAttribute(arr, size, a.normalized));
      }
      g.computeBoundingBox();
      box.union(g.boundingBox);
      geos.push([g, parts[pi].material]);
    });
    if (!geos.length) continue;
    const center = box.getCenter(new THREE.Vector3());
    const wheel = new THREE.Group();
    wheel.name = `wheel_${wheels.length}`;
    wheel.position.copy(center);
    // 'YXZ': primero rueda sobre su eje (X) y luego ese eje se orienta (Y) para doblar
    wheel.rotation.order = 'YXZ';
    for (const [g, mat] of geos) {
      g.translate(-center.x, -center.y, -center.z);
      const m = new THREE.Mesh(g, mat);
      m.castShadow = m.receiveShadow = true;
      wheel.add(m);
    }
    wheel.userData.radius = (box.max.y - box.min.y) / 2;
    wheels.push(wheel);
  }
  root.clear();
  root.add(...wheels);
  return wheels;
}

// El rover visto desde arriba: dos círculos (adelante y atrás) cubren su forma alargada
const BODY_CIRCLES = [{ off: 0.75, r: 1.2 }, { off: -0.75, r: 1.2 }];

export async function createRover({ colliders = [] } = {}) {
  const draco = new DRACOLoader().setDecoderPath('/draco/');
  const gltf = await new GLTFLoader().setDRACOLoader(draco).loadAsync('/models/perseverance.glb');
  draco.dispose();
  const model = gltf.scene;

  const cameras = [];
  model.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true;
    // Aluminio del modelo = metal casi espejo: refleja el suelo oscuro y se ve negro.
    // Lo dejamos como aluminio cepillado (más rugoso, algo menos metálico).
    if (o.isMesh && o.material.name === 'aluminum' && !o.material.userData.brushed) {
      o.material.roughness = 0.55;
      o.material.metalness = 0.55;
      o.material.userData.brushed = true;
    }
    if (CAMERA_PARTS.test(o.name) && !NOT_CAMERA.test(o.name)) cameras.push(o);
  });
  console.log('Cámaras del rover:', cameras.map((c) => c.name).join(', '));

  const wheelsObj = model.getObjectByName('Wheels_objs');
  const wheels = wheelsObj ? splitWheels(wheelsObj) : [];

  // Tamaño real: escalar por el ancho (rueda a rueda) y apoyar las ruedas en y = 0
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const scale = REAL_WIDTH / size.x;
  model.scale.setScalar(scale);
  box.setFromObject(model);
  const c = box.getCenter(new THREE.Vector3());
  model.position.set(-c.x, -box.min.y, -c.z);
  const real = box.getSize(new THREE.Vector3());
  console.log(`Rover: ${real.x.toFixed(2)} m ancho x ${real.z.toFixed(2)} m largo x ${real.y.toFixed(2)} m alto (escala ${scale.toFixed(3)})`);

  const rover = new THREE.Group();
  rover.name = 'Perseverance';
  rover.add(model);
  rover.updateMatrixWorld(true);

  // Separación de las huellas = distancia lateral entre ruedas
  let track = 1.1;
  if (wheels.length === 6) {
    const xs = wheels.map((w) => rover.worldToLocal(w.getWorldPosition(new THREE.Vector3())).x);
    track = (Math.max(...xs) - Math.min(...xs)) / 2;
  }
  const wheelRadius = wheels.length ? wheels[0].userData.radius * model.getObjectByName('Wheels_objs').getWorldScale(new THREE.Vector3()).y : 0.26;
  console.log(`Ruedas separadas: ${wheels.length}, radio ${wheelRadius.toFixed(2)} m, huella a ±${track.toFixed(2)} m`);

  // --- Conducción ---
  const keys = new Set();
  addEventListener('keydown', (e) => keys.add(e.code));
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());

  const state = { speed: 0, heading: Math.PI, wheelAngle: 0, odometer: 0 }; // mira hacia -Z (al sol)
  const fwd = new THREE.Vector3(), left = new THREE.Vector3(), up = new THREE.Vector3();
  const m = new THREE.Matrix4(), q = new THREE.Quaternion();
  const p = rover.position;

  function placeOnTerrain(alpha) {
    fwd.set(Math.sin(state.heading), 0, Math.cos(state.heading));
    left.set(fwd.z, 0, -fwd.x);
    const L = 1.4, W = track;
    const hF = heightAt(p.x + fwd.x * L, p.z + fwd.z * L), hB = heightAt(p.x - fwd.x * L, p.z - fwd.z * L);
    const hL = heightAt(p.x + left.x * W, p.z + left.z * W), hR = heightAt(p.x - left.x * W, p.z - left.z * W);
    p.y = (hF + hB + hL + hR) / 4;
    const z = new THREE.Vector3(fwd.x * 2 * L, hF - hB, fwd.z * 2 * L).normalize();
    const x = new THREE.Vector3(left.x * 2 * W, hL - hR, left.z * 2 * W).normalize();
    up.crossVectors(z, x).normalize();
    x.crossVectors(up, z).normalize();
    q.setFromRotationMatrix(m.makeBasis(x, up, z));
    rover.quaternion.slerp(q, alpha);
  }
  placeOnTerrain(1);

  // Empuja al rover fuera de cualquier roca que toque; devuelve true si hubo choque
  function collide() {
    let hit = false;
    const fx = Math.sin(state.heading), fz = Math.cos(state.heading);
    for (const c of BODY_CIRCLES) {
      const cx = p.x + fx * c.off, cz = p.z + fz * c.off;
      for (const rock of colliders) {
        const dx = cx - rock.x, dz = cz - rock.z, min = c.r + rock.r;
        const d2 = dx * dx + dz * dz;
        if (d2 >= min * min) continue;
        const d = Math.sqrt(d2) || 1e-4, push = min - d;
        p.x += (dx / d) * push;
        p.z += (dz / d) * push;
        hit = true;
      }
    }
    return hit;
  }

  rover.userData = {
    cameras, colliders, bodyCircles: BODY_CIRCLES, wheels, track, state,
    update(dt) {
      const throttle = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      const steer = (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) - (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0);
      const target = throttle * (throttle > 0 ? MAX_SPEED : MAX_SPEED * 0.5);
      state.speed += (target - state.speed) * Math.min(1, dt * 2.5);
      state.heading += steer * TURN_RATE * dt;
      p.x += Math.sin(state.heading) * state.speed * dt;
      p.z += Math.cos(state.heading) * state.speed * dt;
      if (collide()) state.speed *= -0.25; // choque: rebote suave
      state.odometer += Math.abs(state.speed * dt);
      placeOnTerrain(Math.min(1, dt * 8));
      // Ruedas. Cada rueda se mueve con la velocidad de su punto del rover:
      //   v = avance + giro × posición = (ω·z, 0, velocidad − ω·x)   (en ejes del rover, +Z adelante)
      // Las 4 de las esquinas se ORIENTAN según v (como el Perseverance real; las 2 del medio son fijas)
      // y todas RUEDAN según la parte de v que va en su dirección.
      state.wheelAngle += (state.speed * dt) / wheelRadius;
      const omega = steer * TURN_RATE;
      for (const w of wheels) {
        const x = w.position.x * scale, z = w.position.z * scale;
        const vx = omega * z, vz = state.speed - omega * x;
        const corner = Math.abs(z) > 0.5;
        if (corner && Math.hypot(vx, vz) > 0.05) {
          // atan (no atan2): ángulo entre −90° y 90°; para ir "al revés" la rueda rueda hacia atrás
          const target = Math.atan(vx / vz);
          w.rotation.y += (target - w.rotation.y) * Math.min(1, dt * 6); // los motores de dirección no son instantáneos
        } else if (corner && throttle === 0 && steer === 0) {
          w.rotation.y += (0 - w.rotation.y) * Math.min(1, dt * 3);       // en reposo vuelven a quedar rectas
        }
        const roll = vx * Math.sin(w.rotation.y) + vz * Math.cos(w.rotation.y);
        w.rotation.x += (roll * dt) / wheelRadius;
      }
    },
  };
  return rover;
}
