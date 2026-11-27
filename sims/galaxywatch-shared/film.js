// The watch's tour as a pure function of time: the SCRIPT of operator moves, the camera for each view with eased
// cuts, the display toggles, the bezel's detents, the cursor, the labels. The live page plays this script as its auto
// tour; the film renders it frame by frame (render(t) holds no state) for capture.mjs, and score.py reads the same
// beats from ../galaxywatch-film/timeline.json.
import {runSim} from '../kit/runtime.js';
import {beatPhase, bpmAt, ppg, pulse, socAt, STEP} from './kin.js';
import {createConsole, DISPLAY} from './console.js';
import {createWatchStage} from './stage.js';

export const SCRIPT = [
  {t: 0, mode: 'bezel'},
  {t: 0, view: 'hero'},
  {t: 1.4, display: 'labels'},
  {t: 2.6, turn: 1},
  {t: 3.3, turn: 1},
  {t: 4.0, turn: 1},
  {t: 5.4, view: 'bezelv'},
  {t: 6.4, display: 'xray'},
  {t: 7.6, turn: -1},
  {t: 8.3, turn: -1},
  {t: 9.0, turn: -1},
  {t: 10.6, display: 'xray'},
  {t: 11.2, view: 'face'},
  {t: 12.2, turn: 1},
  {t: 12.9, turn: 1},
  {t: 14.6, mode: 'heart'},
  {t: 15.3, view: 'side'},
  {t: 19.0, display: 'section'},
  {t: 23.0, display: 'section'},
  {t: 23.6, view: 'under'},
  {t: 26.4, view: 'hero'},
  {t: 27.0, display: 'exploded'},
  {t: 31.5, display: 'exploded'},
  {t: 32.2, mode: 'charge'},
  {t: 32.8, view: 'side'},
  {t: 33.6, display: 'section'},
  {t: 34.4, display: 'orbit'},
  {t: 39.3, display: 'section'},
  {t: 39.7, display: 'orbit'},
  {t: 40.2, display: 'labels'},
];
export const DURATION = 41.5;

export const VIEW_FN = {
  hero: {tx: 0, ty: -0.7, tz: 0, az: 32, el: 24, d: 21},
  face: {tx: 0, ty: 0.9, tz: 0.35, az: 0, el: 84, d: 19},
  bezelv: {tx: 0.3, ty: 0.8, tz: 1.5, az: 20, el: 30, d: 11},
  under: {tx: 0, ty: -0.6, tz: 0, az: 38, el: -26, d: 15},
  side: {tx: 0, ty: -0.9, tz: 0, az: 88, el: 8, d: 17},
};

export const CALLS = [
  {k: 'bezel', name: 'BEZEL XOAY', sub: '24 nấc · 15° mỗi nấc', modes: ['bezel'], layer: true},
  {k: 'magnet', name: 'NAM CHÂM N/S', sub: '24 viên · chu kỳ 30°', modes: ['bezel']},
  {k: 'hall', name: 'CẢM BIẾN HALL A/B', sub: 'lệch nhau 7.5°', modes: ['bezel']},
  {k: 'keys', name: 'PHÍM HOME / BACK', sub: 'nút bấm vật lý', modes: ['bezel']},
  {k: 'display', name: 'AMOLED 1.34"', sub: '438 × 438 · luôn bật', modes: [], layer: true},
  {k: 'glass', name: 'KÍNH SAPPHIRE', sub: 'thấp hơn mép bezel', modes: [], layer: true},
  {k: 'soc', name: 'EXYNOS W1000', sub: '5 nhân · 3 nm · 2 GB', modes: [], layer: true},
  {k: 'sensor', name: 'BIOACTIVE', sub: 'PPG · ECG · BIA · nhiệt độ', modes: ['heart'], layer: true},
  {k: 'artery', name: 'ĐỘNG MẠCH', sub: 'phồng lên mỗi nhịp tim', modes: ['heart']},
  {k: 'coil', name: 'CUỘN SẠC', sub: 'cảm ứng từ · ~2.5 W', modes: ['charge'], layer: true},
  {k: 'battery', name: 'PIN 445 mAh', sub: 'Li-ion', modes: ['charge'], layer: true},
];

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smoother = (x) => {
  const u = clamp(x, 0, 1);
  return u * u * u * (u * (u * 6 - 15) + 10);
};
export const ss = (a, b, t) => smoother((t - a) / (b - a));
const D2R = Math.PI / 180;

// ------------------------------------------------------------ the script, read at time t
export const modeAt = (t) => SCRIPT.filter((e) => e.mode && e.t <= t).pop();
export const viewAt = (t) => SCRIPT.filter((e) => e.view && e.t <= t).pop();
/** {key: {on, t}}: whether each toggle is on at t and when it last flipped. */
export const displayAt = (t) => {
  const out = Object.fromEntries(DISPLAY.map((k) => [k, {on: 0, t: -9}]));
  for (const e of SCRIPT) if (e.display && e.t <= t) out[e.display] = {on: out[e.display].on ? 0 : 1, t: e.t};
  return out;
};
export const easedAt = (d, t, dur = 0.7) => {
  const x = ss(d.t, d.t + dur, t);
  return d.on ? x : 1 - x;
};
/** The bezel angle: every turn beat moves it one detent per step, eased over 0.32 s like the detent spring. */
export const tourBezel = (t) => SCRIPT.reduce((a, e) => (e.turn && e.t <= t + 1 ? a + e.turn * STEP * ss(e.t, e.t + 0.32, t) : a), 0);
/** Degrees the orbit has turned by t: 14°/s while it is on. */
const orbitAt = (t) => {
  let on = null;
  let acc = 0;
  for (const e of SCRIPT) {
    if (e.display !== 'orbit' || e.t > t) continue;
    if (on === null) on = e.t;
    else {
      acc += e.t - on;
      on = null;
    }
  }
  if (on !== null) acc += t - on;
  return 14 * acc;
};
/** Camera at film time t: the current view, eased in from the last over 1.4 s, a slow drift, the orbit. */
export const camAt = (t, explode) => {
  const views = SCRIPT.filter((e) => e.view);
  let i = 0;
  while (i < views.length - 1 && views[i + 1].t <= t) i++;
  const at = (k) => ({...VIEW_FN[views[k].view], az: VIEW_FN[views[k].view].az + 1.2 * (t - views[k].t)});
  let o = at(i);
  if (i > 0) {
    const k = ss(views[i].t, views[i].t + 1.4, t);
    if (k < 1) {
      const a = at(i - 1);
      const b = o;
      o = {};
      for (const key in b) o[key] = key === 'az' ? a.az + ((((b.az - a.az + 540) % 360) - 180) * k) : a[key] + (b[key] - a[key]) * k;
    }
  }
  o.az += orbitAt(t);
  o.d *= 1 + 0.3 * explode * (views[i].view === 'hero' || views[i].view === 'side' ? 1 : 0.6);
  o.ty += 0.25 * explode;
  return o;
};

// ------------------------------------------------------------ one frame's state, shared by the film and the live page
/**
 * T: seconds of the clock that drives the heartbeat; mode, modeT (when the mode began); bezel (deg); dir; hist (the
 * last 3 s of bezel angles); disp: eased display weights {explode, xray, section, labels}.
 */
export function frameState({T, mode, modeT, bezel, dir, hist, disp}) {
  const heart = mode === 'heart' ? ss(modeT, modeT + 0.6, T) : 0;
  const charge = mode === 'charge' ? ss(modeT, modeT + 0.6, T) : 0;
  const chargeMin = mode === 'charge' ? T - modeT : 0;
  const p = ppg(T);
  const ha = Math.abs(Math.cos((bezel / 30) * 2 * Math.PI));
  const ws = {
    t: T,
    bezel,
    detent: Math.round(bezel / STEP),
    explode: disp.explode,
    xray: disp.xray,
    section: disp.section,
    strap: 1 - charge,
    heart,
    charge,
    blood: p.blood,
    // red and IR take turns with green (SpO2 sampling)
    spo2: Math.floor(T * 1.5) % 2 ? 1 : 0.15,
    soc: socAt(chargeMin),
    bpm: bpmAt(T),
    mode,
    hallGlow: mode === 'bezel' ? 0.3 + 1.2 * ha : 0,
  };
  const ppgHist = [];
  for (let i = 0; i <= 120; i++) ppgHist.push(pulse(beatPhase(T - 3 + (i / 120) * 3)));
  return {ws, extra: {dir, hist, ppgHist, chargeMin}};
}

/** Labels: projected anchors, pushed apart down each side of the model, kept inside the stage between the panels. */
export function layoutLabels(st, mode, explode, lab) {
  const calls = [];
  for (const c of CALLS) {
    const want = (c.modes.includes(mode) && (explode < 0.5 || c.layer)) || (c.layer && explode > 0.5);
    if (!want || lab < 0.02) continue;
    const at = st.project(st.watch.anchors[c.k]());
    if (!at) continue;
    const w = Math.max(c.name.length * 7.4 + 14, c.sub.length * 5.6);
    calls.push({...c, at, w, right: at[0] > 806, y: at[1] - 30, o: lab});
  }
  for (const side of [true, false]) {
    const g = calls.filter((c) => c.right === side).sort((a, b) => a.y - b.y);
    for (let i = 0; i < g.length; i++) {
      g[i].y = clamp(g[i].y, 130, 700);
      if (i && g[i].y < g[i - 1].y + 36) g[i].y = g[i - 1].y + 36;
    }
  }
  for (const c of calls) c.label = [c.right ? clamp(c.at[0] + 80, 340, 1290 - c.w) : clamp(c.at[0] - 80 - c.w, 340, 1290 - c.w), c.y];
  return calls;
}

/** The operator's cursor: glides to the button of the next beat, presses on it, rings where it pressed. */
export function makeCursor(ui) {
  const beatKey = (e) => (e.mode ? e.mode : e.view ? e.view : e.display ? e.display : e.turn > 0 ? 'right' : 'left');
  const ev = SCRIPT.filter((e) => e.t > 0.1);
  return (c) => {
    const ni = ev.findIndex((e) => e.t > c);
    const next = ev[ni < 0 ? ev.length - 1 : ni];
    const prev = ni > 0 ? ev[ni - 1] : ni < 0 ? ev[ev.length - 1] : null;
    const p0 = prev ? ui.spots[beatKey(prev)] : [806, 620];
    const p1 = ui.spots[beatKey(next)];
    const t0 = prev ? prev.t + 0.25 : 0;
    const k = ni < 0 ? 0 : ss(Math.max(t0, next.t - 1.1), next.t - 0.12, c);
    const since = prev ? c - prev.t : 9;
    return {x: p0[0] + (p1[0] - p0[0]) * k, y: p0[1] + (p1[1] - p0[1]) * k, press: since < 0.14, ring: Math.max(0, 1 - since / 0.55), ringX: p0[0], ringY: p0[1]};
  };
}

// ------------------------------------------------------------ the film
export const DEFAULTS = {duration: DURATION, fps: 60, theme: 'light', hud: {enabled: false, title: 'galaxywatch', subtitle: ''}, director: {enabled: false}, watermark: ''};

export function makeFilm() {
  return async ({canvas, capture}) => {
    const st = createWatchStage({canvas});
    const resize = () => st.resize(1600, 900, capture ? devicePixelRatio || 1 : Math.min(devicePixelRatio || 1, 2));
    resize();
    const ui = createConsole(document.getElementById('app'));
    const cursorAt = makeCursor(ui);
    return {
      resize,
      render(t) {
        const m = modeAt(t);
        const d = displayAt(t);
        const disp = {explode: easedAt(d.exploded, t, 0.9), xray: easedAt(d.xray, t), section: easedAt(d.section, t), labels: easedAt(d.labels, t, 0.5)};
        const bezel = tourBezel(t);
        const hist = [];
        for (let i = 0; i < 180; i++) hist.push(tourBezel(t - (179 - i) / 60));
        const dir = Math.sign(Math.round((bezel - tourBezel(t - 0.05)) * 100));
        const {ws, extra} = frameState({T: t, mode: m.mode, modeT: m.t, bezel, dir, hist, disp});
        const cam = camAt(t, disp.explode);
        st.frame(ws, {...cam, az: cam.az * D2R, el: cam.el * D2R});
        ui.update({
          ...ws,
          ...extra,
          view: viewAt(t).view,
          display: Object.fromEntries(DISPLAY.map((x) => [x, d[x].on])),
          callouts: layoutLabels(st, m.mode, disp.explode, disp.labels),
          cursor: cursorAt(t),
        });
        return {};
      },
    };
  };
}

export const run = () => runSim(DEFAULTS, makeFilm());
