// The math of the watch: dimensions in mm, the rotating bezel (detents, magnets, two Hall sensors in quadrature),
// the optical heart-rate sensor (a PPG pulse, red/IR ratio for SpO2) and wireless charging. No three.js in here.
//
// Dimensions are the published Galaxy Watch8 Classic figures (46 mm case); the Watch9 Classic is modelled on the same
// layout. The detent count, magnet count and sensor spacing are model parameters, chosen so the numbers agree:
// 24 detents of 15°, 24 alternating magnets (one N/S period = 30°), Hall B a quarter period (7.5°) after Hall A.

export const W = {
  caseD: 46.0, // mm
  caseH: 10.6,
  displayD: 34.0, // 1.34 in
  displayPx: 438,
  battery: 445, // mAh
  detents: 24,
  magnets: 24,
  soc: 'Exynos W1000',
  nm: 3,
  cores: 5,
  ram: 2,
  rom: 64,
};
export const STEP = 360 / W.detents; // 15° per click
export const PERIOD = 720 / W.magnets; // 30° per N/S pair
export const HALL_B = PERIOD / 4; // 7.5° quarter period
export const PPI = Math.round(W.displayPx / (W.displayD / 25.4));

const D2R = Math.PI / 180;

/** Normalised field at the two Hall sensors for bezel angle a (deg): A = cos, B = -sin of the magnet phase (B sits a quarter period ahead). */
export const hall = (a) => {
  const ph = (a / PERIOD) * 2 * Math.PI;
  return {a: Math.cos(ph), b: -Math.sin(ph)};
};
/** Quadrature decode: every quarter period is one edge, two edges are one 15° detent. Sign gives the direction. */
export const decode = (a) => {
  const edges = Math.round(a / (PERIOD / 4));
  return {edges, detent: Math.round(edges / 2)};
};

// ------------------------------------------------------------ PPG
/** One heartbeat of blood volume, phase 0..1: the systolic rise, the peak, the dicrotic notch, the decay. */
export const pulse = (ph) => {
  const p = ph - Math.floor(ph);
  const g = (x, m, s) => Math.exp(-((x - m) * (x - m)) / (2 * s * s));
  return Math.min(1, 1.0 * g(p, 0.16, 0.06) + 0.38 * g(p, 0.42, 0.08) + 0.1 * g(p, 0.7, 0.12));
};
/** Heart rate (bpm) over time: resting with a slow breathing sway. */
export const bpmAt = (t) => 72 + 3 * Math.sin(t * 0.21) + 1.5 * Math.sin(t * 0.73);
/** Beat phase at time t, integrated from bpmAt in closed form (the sway terms integrate exactly). */
export const beatPhase = (t) => (72 * t + (3 / 0.21) * (1 - Math.cos(t * 0.21)) + (1.5 / 0.73) * (1 - Math.cos(t * 0.73))) / 60;
/** Light the photodiode sees: DC from tissue plus the AC part that blood absorbs. More blood, less light back. */
export const ppg = (t) => {
  const v = pulse(beatPhase(t));
  return {blood: v, green: 1 - 0.18 * v, red: 1 - 0.022 * v, ir: 1 - 0.042 * v};
};
// SpO2 from the ratio of ratios R = (AC/DC red) / (AC/DC IR), the common empirical line 110 - 25 R
export const R_RATIO = 0.022 / 0.042;
export const SPO2 = Math.round(110 - 25 * R_RATIO);

// ------------------------------------------------------------ charging
// Qi-style inductive link: about 2.5 W into the cell at 3.85 V nominal ≈ 0.65 A. 445 mAh from 20 % to 100 % at a
// tapering current. Shown sped up: one simulated minute per real second.
export const CHARGE_W = 2.5;
export const socAt = (min) => {
  // constant current to 80 %, then taper
  const cc = (0.8 - 0.2) / ((CHARGE_W / 3.85) * 1000 / W.battery / 60); // minutes to 80 %
  if (min <= cc) return 0.2 + 0.6 * (min / cc);
  return 1 - 0.2 * Math.exp(-(min - cc) / 22);
};

export const deg = (r) => r / D2R;
export const rad = (d) => d * D2R;
