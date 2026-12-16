// Tiempo de luz Tierra–Marte calculado en vivo con los elementos orbitales aproximados
// de JPL ("Approximate Positions of the Planets", E. M. Standish, válidos 1800–2050).
// [a (UA), e, I (°), L (°), ϖ (°), Ω (°)] y su variación por siglo juliano.
const ELEMENTS = {
  earth: [[1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0],
          [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0]],
  mars:  [[1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891],
          [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343]],
};
const RAD = Math.PI / 180;
const LIGHT_SECONDS_PER_AU = 499.004784;

function heliocentric([base, rate], T) {
  const [a, e, I, L, wbar, O] = base.map((v, i) => v + rate[i] * T);
  let M = ((L - wbar) % 360 + 540) % 360 - 180; // anomalía media en [-180, 180)
  M *= RAD;
  let E = M + e * Math.sin(M);
  for (let k = 0; k < 8; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); // Kepler (Newton)
  const x = a * (Math.cos(E) - e), y = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const w = (wbar - O) * RAD, o = O * RAD, i = I * RAD;
  const cw = Math.cos(w), sw = Math.sin(w), co = Math.cos(o), so = Math.sin(o), ci = Math.cos(i), si = Math.sin(i);
  return [
    (cw * co - sw * so * ci) * x + (-sw * co - cw * so * ci) * y,
    (cw * so + sw * co * ci) * x + (-sw * so + cw * co * ci) * y,
    sw * si * x + cw * si * y,
  ];
}

/** Distancia Tierra–Marte (UA) en una fecha. */
export function earthMarsDistanceAU(date) {
  const T = (date.getTime() / 86400000 + 2440587.5 - 2451545) / 36525; // siglos desde J2000
  const e = heliocentric(ELEMENTS.earth, T), m = heliocentric(ELEMENTS.mars, T);
  return Math.hypot(m[0] - e[0], m[1] - e[1], m[2] - e[2]);
}

/** Segundos que tarda la luz (o una orden por radio) en ir de la Tierra a Marte. */
export const lightTimeSeconds = (date) => earthMarsDistanceAU(date) * LIGHT_SECONDS_PER_AU;

// Calendario de la misión: sol 0 = aterrizaje (18-feb-2021 20:55 UTC, ~15:53 hora local de Jezero)
const LANDING = Date.UTC(2021, 1, 18, 20, 55);
const SOL_MS = 88775244; // un día marciano: 24 h 39 min 35 s
const LANDING_FRACTION = 0.662;
export const solAt = (date) => (date.getTime() - LANDING) / SOL_MS + LANDING_FRACTION;
export const dateOfSol = (sol) => new Date(LANDING + (sol - LANDING_FRACTION) * SOL_MS);
