import './panel.css';
import * as THREE from 'three';
import { MISSION_OBJECTS, TelemetryAPI, metadataProvider, traverseProvider, lightTimeProvider, formatShort, keyOf } from './telemetry.js';
import { createChart } from './chart.js';
import { solAt, earthMarsDistanceAU } from './lightTime.js';

// Panel de control de misión: una tarjeta por objeto de telemetría.
export function createMissionControl() {
  const telemetry = new TelemetryAPI();
  telemetry.addProvider(metadataProvider());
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
    const key = keyOf(obj);
    // Como el Plot de Open MCT: la unidad y el formato salen de los metadatos (hint range)
    const range = telemetry.getMetadata(obj).valuesForHints('range')[0];
    const formatter = telemetry.getValueFormatter(range);
    const live = telemetry.canSubscribe(obj);
    const card = document.createElement('section');
    card.className = 'mc-card';
    card.dataset.key = key;
    card.innerHTML = `
      <div class="mc-row"><span class="mc-name">${obj.name}</span>${live ? '<span class="mc-live">EN VIVO</span>' : ''}</div>
      <div class="mc-value">…</div>
      <div class="mc-provider">Proveedor: ${telemetry.providerName(obj)}</div>
      <div class="mc-chart"><canvas aria-label="${obj.name} durante toda la misión"></canvas></div>
      <div class="mc-meaning">Cargando datos…</div>
      <div class="mc-sim"></div>`;
    root.append(card);
    const chart = createChart(card.querySelector('canvas'), { format: (v) => formatShort(range, v) });
    cards[key] = { card, chart, history: [] };

    const show = (datum) => {
      const c = cards[key];
      const valueEl = c.card.querySelector('.mc-value');
      valueEl.textContent = formatter.format(datum);
      const unitEl = document.createElement('span');
      unitEl.className = 'mc-units';
      unitEl.textContent = range.unit;
      valueEl.append(unitEl);
      const value = formatter.parse(datum);
      c.card.querySelector('.mc-meaning').textContent = obj.meaning(value, c.history);
      state.values[key] = value;
      state.ready = MISSION_OBJECTS.every((o) => Number.isFinite(state.values[keyOf(o)]));
    };

    telemetry.request(obj).then((history) => {
      cards[key].history = history;
      chart.setData(history);
      show(history.at(-1));
      if (live) telemetry.subscribe(obj, (d) => { chart.append(d); show(d); });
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
