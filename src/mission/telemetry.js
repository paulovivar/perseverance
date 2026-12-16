// Telemetría con la forma de Open MCT (nasa/openmct, leído en el commit 1deac46):
//  - objetos de dominio: { identifier, type, name }                  (src/api/objects/ObjectAPI.js)
//  - metadatos: values[] con key, name, unit, format y hints         (example/generator/GeneratorMetadataProvider.js)
//      domain = eje del tiempo, range = valor que se grafica
//  - proveedores por capacidad: supportsMetadata/getMetadata,
//      supportsRequest/request(o, {start, end}), supportsSubscribe/subscribe   (src/api/telemetry/TelemetryAPI.js:167)
//  - datos sueltos: { utc, sol, value }                              (example/generator/generatorWorker.js:173)
import { lightTimeSeconds, solAt, dateOfSol } from './lightTime.js';

// Fuente: https://mars.nasa.gov/mmgis-maps/M20/Layers/json/M20_waypoints.json (vía proxy de Vite)
export const WAYPOINTS_URL = '/nasa/mmgis-maps/M20/Layers/json/M20_waypoints.json';
const MISSION_START = dateOfSol(0).getTime();

const nf = (digits) => new Intl.NumberFormat('es', { minimumFractionDigits: digits, maximumFractionDigits: digits });
/** Formatos registrados (como openmct.telemetry.addFormat, TelemetryAPI.js:904). */
const FORMATS = {
  utc: (ms) => new Date(ms).toISOString().slice(0, 10),
  sol: (s) => `Sol ${Math.floor(s)}`,
  km: (v) => nf(2).format(v),
  meters: (v) => nf(0).format(v),
  degrees: (v) => nf(1).format(v),
  duration: (s) => `${Math.floor(s / 60)} min ${nf(1).format(s % 60)}`,
};
/** Texto corto con unidad, para el tooltip de la gráfica. */
export const formatShort = (valueMeta, v) =>
  valueMeta.format === 'duration' ? `${nf(1).format(v / 60)} min` : `${FORMATS[valueMeta.format](v)} ${valueMeta.unit}`;

/** Objetos de dominio: qué se mide. La unidad y el formato viven en los metadatos, no aquí. */
export const MISSION_OBJECTS = [
  {
    identifier: { namespace: 'percy', key: 'odometry' }, type: 'percy.traverse', name: 'Distancia recorrida',
    field: 'dist_total_m', scale: 0.001,
    meaning: (v) => `Percy ha manejado ${FORMATS.km(v)} km sobre Marte: unas ${nf(0).format(v * 10)} canchas de fútbol en fila, a menos de 0,2 km/h.`,
  },
  {
    identifier: { namespace: 'percy', key: 'elevation' }, type: 'percy.traverse', name: 'Altura del terreno',
    field: 'elev_geoid', scale: 1,
    meaning: (v, h) => `Está ${FORMATS.meters(Math.abs(v))} m bajo el "nivel del mar" de Marte, pero ya subió ${FORMATS.meters(v - h[0].value)} m desde el fondo del cráter Jezero.`,
  },
  {
    identifier: { namespace: 'percy', key: 'tilt' }, type: 'percy.traverse', name: 'Inclinación',
    field: 'tilt', scale: 1,
    meaning: (v, h) => {
      const max = Math.max(...h.map((p) => p.value));
      const feel = v < 3 ? 'casi plano' : v < 10 ? 'una rampa suave' : v < 20 ? 'una cuesta empinada' : 'una pendiente muy peligrosa';
      return `Tras su último manejo el suelo era ${feel}. Lo más inclinado que ha pisado: ${FORMATS.degrees(max)}°.`;
    },
  },
  {
    identifier: { namespace: 'percy', key: 'lightTime' }, type: 'percy.lightTime', name: 'Tiempo de luz Tierra–Marte',
    meaning: (v) => `Una orden enviada ahora tarda ${nf(1).format(v / 60)} min en llegar a Percy, y otro tanto la respuesta. Por eso no se maneja con joystick: se le manda el plan del día.`,
  },
];
export const keyOf = (o) => o.identifier.key;

/** Proveedor de metadatos: la "ficha" de cada dato. */
const RANGE = {
  odometry: { unit: 'km', format: 'km' },
  elevation: { unit: 'm', format: 'meters' },
  tilt: { unit: '°', format: 'degrees' },
  lightTime: { unit: 's', format: 'duration' },
};
export function metadataProvider() {
  return {
    supportsMetadata: (o) => o.type?.startsWith('percy.'),
    getMetadata: (o) => ({
      values: [
        { key: 'utc', name: 'Fecha (UTC)', format: 'utc', hints: { domain: 1 } },
        { key: 'sol', name: 'Sol', format: 'sol', hints: { domain: 2 } }, // segundo dominio, como "yesterday" del generador
        { key: 'value', name: o.name, ...RANGE[keyOf(o)], hints: { range: 1 } },
      ],
    }),
  };
}

const inWindow = ({ start, end }) => (d) => d.utc >= start && d.utc <= end;

/** Proveedor: historial de manejos de la NASA (MMGIS). Una sola descarga para 3 objetos. */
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
    supportsRequest: (o) => o.type === 'percy.traverse',
    async request(o, options) {
      return (await load())
        .map((p) => ({ utc: dateOfSol(p.sol).getTime(), sol: p.sol, value: p[o.field] * o.scale }))
        .filter(inWindow(options));
    },
  };
}

/** Proveedor: tiempo de luz, calculado con efemérides (historial cada 5 soles + en vivo). */
export function lightTimeProvider() {
  const datum = (date) => ({ utc: date.getTime(), sol: solAt(date), value: lightTimeSeconds(date) });
  return {
    name: 'Cálculo en vivo · órbitas JPL (Standish)',
    supportsRequest: (o) => o.type === 'percy.lightTime',
    supportsSubscribe: (o) => o.type === 'percy.lightTime',
    async request(o, { start, end }) {
      const out = [];
      for (let sol = Math.ceil(solAt(new Date(start))); dateOfSol(sol).getTime() < end; sol += 5) out.push(datum(dateOfSol(sol)));
      out.push(datum(new Date(end)));
      return out;
    },
    subscribe(o, callback) {
      const tick = () => callback(datum(new Date()));
      tick();
      const id = setInterval(tick, 1000);
      return () => clearInterval(id); // como en Open MCT: subscribe devuelve la función para cancelar
    },
  };
}

/** Mini openmct.telemetry: mismas capacidades y reglas que src/api/telemetry/TelemetryAPI.js. */
export class TelemetryAPI {
  #lists = { supportsRequest: [], supportsSubscribe: [], supportsMetadata: [] };
  #subs = new Map();

  /** Como TelemetryAPI.js:167: se anota en cada lista que soporta; el último registrado gana. */
  addProvider(p) {
    for (const cap of Object.keys(this.#lists)) if (typeof p[cap] === 'function') this.#lists[cap].unshift(p);
  }
  #find(cap, o) { return this.#lists[cap].find((p) => p[cap](o)); }
  canSubscribe(o) { return Boolean(this.#find('supportsSubscribe', o)); }
  providerName(o) { return (this.#find('supportsRequest', o) ?? this.#find('supportsSubscribe', o))?.name; }

  /** Como getMetadata (TelemetryAPI.js:790) + valuesForHints (TelemetryMetadataManager.js:100). */
  getMetadata(o) {
    const md = this.#find('supportsMetadata', o).getMetadata(o);
    return {
      values: md.values,
      value: (key) => md.values.find((v) => v.key === key),
      valuesForHints: (hint) => md.values.filter((v) => v.hints?.[hint] !== undefined)
        .sort((a, b) => a.hints[hint] - b.hints[hint]),
    };
  }

  /** Como TelemetryValueFormatter.js:131: lee datum[key] y lo pasa por el formato registrado. */
  getValueFormatter(valueMeta) {
    const f = FORMATS[valueMeta.format] ?? String;
    return { format: (d) => f(d[valueMeta.key]), parse: (d) => d[valueMeta.key] };
  }

  /** Como request + standardizeRequestOptions (TelemetryAPI.js:470, :237): sin ventana = toda la misión. */
  async request(o, options = {}) {
    const p = this.#find('supportsRequest', o);
    if (!p) throw new Error(`Ningún proveedor sabe responder por "${o.name}"`);
    return p.request(o, { start: MISSION_START, end: Date.now(), ...options });
  }

  /** Como subscribe (TelemetryAPI.js:529): una sola suscripción al proveedor aunque haya varios oyentes. */
  subscribe(o, callback) {
    const key = keyOf(o);
    let sub = this.#subs.get(key);
    if (!sub) {
      const p = this.#find('supportsSubscribe', o);
      if (!p) return () => {};
      const callbacks = new Set();
      sub = { callbacks, stop: p.subscribe(o, (d) => callbacks.forEach((cb) => cb(d))) };
      this.#subs.set(key, sub);
    }
    sub.callbacks.add(callback);
    return () => {
      sub.callbacks.delete(callback);
      if (!sub.callbacks.size) { sub.stop(); this.#subs.delete(key); }
    };
  }
}
