import './panel.css';
import * as THREE from 'three';
import { MISSION_OBJECTS, TelemetryAPI, traverseProvider, lightTimeProvider, formatValue, formatShort } from './telemetry.js';
import { createChart } from './chart.js';
import { solAt, earthMarsDistanceAU } from './lightTime.js';

// Panel de control de misión: una tarjeta por objeto de telemetría.
export function createMissionControl() {
  const telemetry = new TelemetryAPI();
  telemetry.addProvider(traverseProvider());
  telemetry.addProvider(lightTimeProvider());

  const root = document.createElement('aside');
  root.id = 'mission';
  root.innerHTML = `
    <div class="mc-head"><span class="mc-title">CONTROL DE MISIÓN</span><span class="mc-sol"></span></div>
    <div class="mc-sub">Datos reales de Perseverance (Percy) · <b>T</b> oculta el panel</div>`;
  document.body.append(root);
  const solEl = root.querySelector('.mc-sol');

  const state = window.mission = { values: {}, ready: false };
  const cards = {};
  let rover = null;

  for (const obj of MISSION_OBJECTS) {
    const card = document.createElement('section');
    card.className = 'mc-card';
    card.dataset.key = obj.key;
    card.innerHTML = `
      <div class="mc-row"><span class="mc-name">${obj.name}</span>${obj.live ? '<span class="mc-live">EN VIVO</span>' : ''}</div>
      <div class="mc-value">…</div>
      <div class="mc-provider">Proveedor: ${telemetry.providerName(obj)}</div>
      <div class="mc-chart"><canvas aria-label="${obj.name} durante toda la misión"></canvas></div>
      <div class="mc-meaning">Cargando datos…</div>
      <div class="mc-sim"></div>`;
    root.append(card);
    const chart = createChart(card.querySelector('canvas'), { format: (v) => formatShort(obj, v) });
    cards[obj.key] = { card, chart, history: [] };

    const show = (value) => {
      const c = cards[obj.key];
      const units = obj.format === 'duration' ? 's' : obj.units;
      c.card.querySelector('.mc-value').innerHTML = `${formatValue(obj, value)}<span class="mc-units">${units}</span>`;
      c.card.querySelector('.mc-meaning').textContent = obj.meaning(value, c.history);
      state.values[obj.key] = value;
      state.ready = MISSION_OBJECTS.every((o) => Number.isFinite(state.values[o.key]));
    };

    telemetry.request(obj).then((history) => {
      cards[obj.key].history = history;
      chart.setData(history);
      show(history.at(-1).value);
      if (obj.live) telemetry.subscribe(obj, (p) => { chart.append(p); show(p.value); });
    }).catch((err) => {
      card.querySelector('.mc-value').innerHTML = '<span class="mc-error">Sin datos</span>';
      card.querySelector('.mc-meaning').textContent = `No se pudo leer el proveedor (${err.message}).`;
      console.error(`Control de misión: ${obj.name}:`, err);
    });
  }

  const tick = () => { solEl.textContent = `SOL ${Math.floor(solAt(new Date()))} · JEZERO`; };
  tick(); setInterval(tick, 10000);

  // La distancia sí se ve correr en vivo (~10 km por segundo), a diferencia del tiempo de luz
  const kmFmt = new Intl.NumberFormat('es', { maximumFractionDigits: 0 });
  const distLine = cards.lightTime.card.querySelector('.mc-sim');
  const liveDist = () => { distLine.textContent = `▸ Distancia ahora: ${kmFmt.format(earthMarsDistanceAU(new Date()) * 149597870.7)} km`; };
  liveDist(); setInterval(liveDist, 1000);

  addEventListener('keydown', (e) => {
    if (e.code === 'KeyT' && !e.repeat) root.classList.toggle('hidden');
  });

  // Tu rover en la simulación, al lado del dato real
  const up = new THREE.Vector3();
  setInterval(() => {
    if (!rover) return;
    const s = rover.userData.state;
    cards.odometry.card.querySelector('.mc-sim').textContent = `▸ Tu rover en este juego: ${Math.round(s.odometer)} m`;
    up.set(0, 1, 0).applyQuaternion(rover.quaternion);
    const tilt = THREE.MathUtils.radToDeg(Math.acos(Math.min(1, up.y)));
    cards.tilt.card.querySelector('.mc-sim').textContent = `▸ Tu rover ahora: ${tilt.toFixed(1).replace('.', ',')}°`;
  }, 250);

  return { root, setRover: (r) => { rover = r; } };
}
