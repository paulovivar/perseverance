// Telemetría al estilo Open MCT:
//  - cada dato es un "objeto" con metadatos (key, name, units, format) y un proveedor;
//  - los proveedores implementan supportsRequest/request (historial) y
//    supportsSubscribe/subscribe (tiempo real), y se registran en la API.
import { lightTimeSeconds, solAt, dateOfSol } from './lightTime.js';

// Fuente: https://mars.nasa.gov/mmgis-maps/M20/Layers/json/M20_waypoints.json (vía proxy de Vite)
export const WAYPOINTS_URL = '/nasa/mmgis-maps/M20/Layers/json/M20_waypoints.json';

const nf = (digits) => new Intl.NumberFormat('es', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const FORMATS = {
  km: (v) => nf(2).format(v),
  meters: (v) => nf(0).format(v),
  degrees: (v) => nf(1).format(v),
  duration: (s) => `${Math.floor(s / 60)} min ${nf(1).format(s % 60)}`,
  durationShort: (s) => `${nf(1).format(s / 60)} min`,
};

/** Objetos de telemetría: qué se mide, en qué unidad y quién lo provee. */
export const MISSION_OBJECTS = [
  {
    key: 'odometry', name: 'Distancia recorrida', units: 'km', format: 'km',
    source: 'traverse', field: 'dist_total_m', scale: 0.001,
    meaning: (v) => `Percy ha manejado ${FORMATS.km(v)} km sobre Marte: unas ${nf(0).format(v * 10)} canchas de fútbol en fila, a menos de 0,2 km/h.`,
  },
  {
    key: 'elevation', name: 'Altura del terreno', units: 'm', format: 'meters',
    source: 'traverse', field: 'elev_geoid', scale: 1,
    meaning: (v, h) => {
      const climb = v - h[0].value;
      return `Está ${FORMATS.meters(Math.abs(v))} m bajo el "nivel del mar" de Marte, pero ya subió ${FORMATS.meters(climb)} m desde el fondo del cráter Jezero.`;
    },
  },
  {
    key: 'tilt', name: 'Inclinación', units: '°', format: 'degrees',
    source: 'traverse', field: 'tilt', scale: 1,
    meaning: (v, h) => {
      const max = Math.max(...h.map((p) => p.value));
      const feel = v < 3 ? 'casi plano' : v < 10 ? 'una rampa suave' : v < 20 ? 'una cuesta empinada' : 'una pendiente muy peligrosa';
      return `Tras su último manejo el suelo era ${feel}. Lo más inclinado que ha pisado: ${FORMATS.degrees(max)}°.`;
    },
  },
  {
    key: 'lightTime', name: 'Tiempo de luz Tierra–Marte', units: 's', format: 'duration',
    source: 'lightTime', live: true,
    meaning: (v) => `Una orden enviada ahora tarda ${FORMATS.durationShort(v)} en llegar a Percy, y otro tanto la respuesta. Por eso no se maneja con joystick: se le manda el plan del día.`,
  },
];
export const formatValue = (obj, v) => FORMATS[obj.format](v);
export const formatShort = (obj, v) => (obj.format === 'duration' ? FORMATS.durationShort(v) : `${FORMATS[obj.format](v)} ${obj.units}`);

/** Proveedor: historial de manejos de la NASA (MMGIS). Una sola descarga para 3 datos. */
export function traverseProvider() {
  let cache;
  const load = () => (cache ??= fetch(WAYPOINTS_URL).then((r) => {
    if (!r.ok) throw new Error(`NASA respondió ${r.status}`);
    return r.json();
  }).then((json) => json.features.map((f) => f.properties)
    // Registros intermedios traen dist_total_m = 0 (dato incompleto): se descartan
    .filter((p, i) => i === 0 || p.dist_total_m > 0)
    .sort((a, b) => a.sol - b.sol || a.dist_total_m - b.dist_total_m)));
  return {
    name: 'NASA/JPL · historial de manejos (MMGIS)',
    supportsRequest: (o) => o.source === 'traverse',
    async request(o) {
      return (await load()).map((p) => ({ sol: p.sol, value: p[o.field] * o.scale }));
    },
  };
}

/** Proveedor: tiempo de luz, calculado con efemérides (historial cada 5 soles + en vivo). */
export function lightTimeProvider() {
  return {
    name: 'Cálculo en vivo · órbitas JPL (Standish)',
    supportsRequest: (o) => o.source === 'lightTime',
    supportsSubscribe: (o) => o.source === 'lightTime',
    async request() {
      const now = solAt(new Date()), out = [];
      for (let sol = 0; sol < now; sol += 5) out.push({ sol, value: lightTimeSeconds(dateOfSol(sol)) });
      out.push({ sol: now, value: lightTimeSeconds(new Date()) });
      return out;
    },
    subscribe(o, callback) {
      const tick = () => { const d = new Date(); callback({ sol: solAt(d), value: lightTimeSeconds(d) }); };
      tick();
      const id = setInterval(tick, 1000);
      return () => clearInterval(id);
    },
  };
}

/** Mini API de telemetría (misma forma que openmct.telemetry). */
export class TelemetryAPI {
  providers = [];
  addProvider(p) { this.providers.push(p); }
  #find(o, cap) { return this.providers.find((p) => p[cap]?.(o)); }
  providerName(o) { return (this.#find(o, 'supportsRequest') ?? this.#find(o, 'supportsSubscribe'))?.name; }
  request(o) { return this.#find(o, 'supportsRequest').request(o); }
  subscribe(o, cb) { return this.#find(o, 'supportsSubscribe')?.subscribe(o, cb) ?? (() => {}); }
}
