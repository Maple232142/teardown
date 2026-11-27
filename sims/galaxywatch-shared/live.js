// The watch as a page you drive. Three modes (bezel, heart rate, charging), five views, five display toggles, the
// bezel turned a detent at a time by buttons or [ ], orbit by drag and zoom on the wheel. Left alone it plays SCRIPT as
// an auto tour with a cursor; any click, drag, wheel or key hands control over, 25 s of quiet hands it back.
import {warmUp} from '../kit/warm.js';
import {bpmAt, ppg, pulse, beatPhase, socAt, STEP} from './kin.js';
import {createConsole, DISPLAY, MODES, VIEWS} from './console.js';
import {createWatchStage} from './stage.js';

const W = 1600;
const H = 900;
const IDLE = 25;
const D2R = Math.PI / 180;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smoother = (x) => {
  const u = clamp(x, 0, 1);
  return u * u * u * (u * (u * 6 - 15) + 10);
};
const ss = (a, b, t) => smoother((t - a) / (b - a));
const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;

// ------------------------------------------------------------ the tour
export const SCRIPT = [
  {t: 0, mode: 'bezel'},
  {t: 0.01, view: 'hero'},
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

const modeAt = (t) => SCRIPT.filter((e) => e.mode && e.t <= t).pop();
const viewAt = (t) => SCRIPT.filter((e) => e.view && e.t <= t).pop();
const displayAt = (t) => {
  const out = Object.fromEntries(DISPLAY.map((k) => [k, {on: 0, t: -9}]));
  for (const e of SCRIPT) if (e.display && e.t <= t) out[e.display] = {on: out[e.display].on ? 0 : 1, t: e.t};
  return out;
};
const tourBezel = (t) => SCRIPT.reduce((a, e) => (e.turn && e.t <= t + 1 ? a + e.turn * STEP * ss(e.t, e.t + 0.32, t) : a), 0);

const CALLS = [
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

const CSS = `
html,body{background:#e8ebee;overflow:hidden}
#app{position:absolute!important;inset:auto!important;left:0;top:0;width:${W}px;height:${H}px;transform-origin:0 0}
#gl{touch-action:none;cursor:grab}
#gl.drag{cursor:grabbing}
.bt{pointer-events:auto;cursor:pointer}
.bt:hover{filter:brightness(.96)}
.tourchip{position:absolute;left:806px;top:104px;transform:translateX(-50%);display:flex;align-items:center;gap:7px;height:22px;padding:0 11px;border:1px solid #dde3e9;border-radius:4px;background:rgba(250,251,252,.95);color:#1d2329;font:700 9px 'JetBrains Mono',monospace;letter-spacing:1.2px;white-space:nowrap;cursor:pointer;pointer-events:auto}
.tourchip i{display:block;width:6px;height:6px;border-radius:50%;background:#2f6df6}
.tourchip.on i{animation:blink 1.2s steps(2) infinite}
@keyframes blink{50%{opacity:.15}}
.turn{position:fixed;left:0;right:0;bottom:18px;text-align:center;font:600 12px/1.4 'JetBrains Mono',monospace;letter-spacing:1px;color:#7d8894;display:none}
@media (orientation:portrait) and (max-width:820px){.turn{display:block}}
`;

export function runLive() {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const app = document.getElementById('app');
  const canvas = document.createElement('canvas');
  canvas.id = 'gl';
  app.appendChild(canvas);
  const st = createWatchStage({canvas});
  const ui = createConsole(app);

  const TIERS = [
    {shadow: 2048, pr: 2},
    {shadow: 1024, pr: 1.25},
  ];
  const light = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 700;
  let tier = light ? 1 : 0;
  let scale = 1;
  const fit = () => {
    scale = Math.min(innerWidth / W, innerHeight / H);
    app.style.transform = `translate(${(innerWidth - W * scale) / 2}px, ${(innerHeight - H * scale) / 2}px) scale(${scale})`;
    st.resize(W, H, clamp((devicePixelRatio || 1) * scale, 0.75, TIERS[tier].pr));
  };
  const applyTier = () => {
    st.setQuality(TIERS[tier]);
    fit();
  };
  applyTier();
  addEventListener('resize', fit);
  const tourChip = document.createElement('div');
  tourChip.className = 'tourchip';
  ui.root.appendChild(tourChip);
  const note = document.createElement('div');
  note.className = 'turn';
  note.textContent = 'Xoay ngang điện thoại để xem đầy đủ';
  document.body.appendChild(note);

  // ------------------------------------------------------------ state
  let T = 0;
  let mode = 'bezel';
  let modeT = 0;
  let view = 'hero';
  let disp = Object.fromEntries(DISPLAY.map((k) => [k, {on: 0, t: -9}]));
  const off = {az: 0, el: 0, k: 1};
  const cam = {...VIEW_FN.hero};
  let bezelTarget = 0;
  let bezel = 0;
  let orbitAz = 0;
  let ring = {t: -9, x: 0, y: 0};
  const hist = new Array(180).fill(0);
  let histAcc = 0;
  const eased = (k, dur = 0.7) => {
    const d = disp[k];
    const x = ss(d.t, d.t + dur, T);
    return d.on ? x : 1 - x;
  };
  const pulseBtn = (k) => (ring = {t: T, x: ui.spots[k][0], y: ui.spots[k][1]});

  const AP = {on: true, t0: 0, base: 0};
  let lastInput = 0;
  const startTour = () => {
    AP.on = true;
    AP.t0 = T;
    AP.base = bezel;
    Object.assign(off, {az: 0, el: 0, k: 1});
  };
  const takeOver = () => {
    lastInput = T;
    if (!AP.on) return;
    AP.on = false;
    bezelTarget = Math.round(bezel / STEP) * STEP;
  };
  tourChip.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    lastInput = T;
    if (AP.on) takeOver();
    else startTour();
  });
  addEventListener('pointerdown', (e) => {
    if (e.target !== tourChip) takeOver();
  });

  // ------------------------------------------------------------ controls
  const setMode = (m) => {
    if (m !== mode) modeT = T;
    mode = m;
  };
  for (const m of MODES)
    ui.btn[m].addEventListener('click', () => {
      takeOver();
      pulseBtn(m);
      setMode(m);
    });
  for (const v of VIEWS)
    ui.btn[v].addEventListener('click', () => {
      takeOver();
      pulseBtn(v);
      view = v;
      Object.assign(off, {az: 0, el: 0, k: 1});
    });
  for (const k of DISPLAY)
    ui.btn[k].addEventListener('click', () => {
      takeOver();
      pulseBtn(k);
      disp[k] = {on: disp[k].on ? 0 : 1, t: T};
      if (k === 'orbit') orbitAz = 0;
    });
  const turn = (n) => {
    takeOver();
    pulseBtn(n > 0 ? 'right' : 'left');
    if (mode !== 'bezel') setMode('bezel');
    bezelTarget += n * STEP;
  };
  ui.btn.left.addEventListener('click', () => turn(-1));
  ui.btn.right.addEventListener('click', () => turn(1));
  addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const key = e.key.toLowerCase();
    const v = {1: 'hero', 2: 'face', 3: 'bezelv', 4: 'under', 5: 'side'}[key];
    if (v) ui.btn[v].click();
    else if (key === '[' || key === 'arrowleft') turn(-1);
    else if (key === ']' || key === 'arrowright') turn(1);
    else if (key === 'b') ui.btn.bezel.click();
    else if (key === 'h') ui.btn.heart.click();
    else if (key === 'c') ui.btn.charge.click();
    else if (key === 'e') ui.btn.exploded.click();
    else if (key === 'x') ui.btn.xray.click();
    else if (key === 's') ui.btn.section.click();
    else if (key === 'l') ui.btn.labels.click();
    else return;
    e.preventDefault();
  });
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => {
    drag = {x: e.clientX, y: e.clientY};
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('drag');
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    off.az -= ((e.clientX - drag.x) / scale) * 0.3;
    off.el = clamp(off.el + ((e.clientY - drag.y) / scale) * 0.2, -60, 70);
    drag = {x: e.clientX, y: e.clientY};
    lastInput = T;
  });
  const endDrag = () => {
    drag = null;
    canvas.classList.remove('drag');
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      takeOver();
      off.k = clamp(off.k * Math.exp(e.deltaY * 0.0012), 0.35, 2.2);
    },
    {passive: false},
  );

  // the tour's cursor: glides to the button of the next beat, presses on it
  const beatKey = (e) => (e.mode ? e.mode : e.view ? e.view : e.display ? e.display : e.turn > 0 ? 'right' : 'left');
  const tourCursor = (c) => {
    const ev = SCRIPT.filter((e) => e.t > 0.1);
    const ni = ev.findIndex((e) => e.t > c);
    const next = ev[ni < 0 ? ev.length - 1 : ni];
    const prev = ni > 0 ? ev[ni - 1] : null;
    const p0 = prev ? ui.spots[beatKey(prev)] : [806, 620];
    const p1 = ui.spots[beatKey(next)];
    const t0 = prev ? prev.t + 0.25 : 0;
    const k = ss(Math.max(t0, next.t - 1.1), next.t - 0.12, c);
    const x = p0[0] + (p1[0] - p0[0]) * k;
    const y = p0[1] + (p1[1] - p0[1]) * k;
    const since = prev ? c - prev.t : 9;
    const rk = Math.max(0, 1 - since / 0.55);
    return {x, y, press: since < 0.14, ring: rk, ringX: p0[0], ringY: p0[1]};
  };

  // ------------------------------------------------------------ the frame
  startTour();
  let last = performance.now();
  const perf = {n: 0, sum: 0, age: 0};
  const frame = (now) => {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    T += dt;
    if (tier < TIERS.length - 1) {
      perf.age += dt;
      perf.sum += dt;
      perf.n++;
      if (perf.age > 2 && perf.n >= 30) {
        if (perf.sum / perf.n > 0.024) {
          tier++;
          applyTier();
        }
        Object.assign(perf, {n: 0, sum: 0, age: 0});
      }
    }

    let tgt;
    let cursor;
    let chargeMin;
    let dir = 0;
    if (AP.on) {
      const c = (T - AP.t0) % DURATION;
      const m = modeAt(c);
      mode = m.mode;
      modeT = T - (c - m.t);
      view = viewAt(c).view;
      disp = displayAt(c);
      for (const k of DISPLAY) disp[k].t += T - c;
      const nb = AP.base + tourBezel(c);
      dir = Math.sign(nb - bezel);
      bezel = nb;
      bezelTarget = bezel;
      cursor = tourCursor(c);
    } else {
      if (T - lastInput > IDLE) startTour();
      const k = 1 - Math.exp(-dt / 0.07);
      const nb = bezel + (bezelTarget - bezel) * k;
      dir = Math.abs(bezelTarget - bezel) > 0.3 ? Math.sign(bezelTarget - bezel) : 0;
      bezel = nb;
      const rk = Math.max(0, 1 - (T - ring.t) / 0.55);
      cursor = {x: -99, y: -99, press: false, ring: rk, ringX: ring.x, ringY: ring.y};
    }
    if (Math.abs(dir) < 1 || Math.abs(bezel - bezelTarget) < 0.05) dir = AP.on ? dir : 0;
    tgt = {...VIEW_FN[view]};
    const explode = eased('exploded', 0.9);
    orbitAz += disp.orbit.on ? 14 * dt : 0;
    tgt.az += off.az + (disp.orbit.on ? orbitAz : 0);
    tgt.el = clamp(tgt.el + off.el, -70, 86);
    tgt.d *= off.k * (1 + 0.3 * explode * (view === 'hero' || view === 'side' ? 1 : 0.6));
    tgt.ty += 0.25 * explode;
    const k = 1 - Math.exp(-dt / (AP.on ? 0.22 : 0.35));
    cam.az += wrap(tgt.az - cam.az) * k;
    for (const key of ['tx', 'ty', 'tz', 'el', 'd']) cam[key] += (tgt[key] - cam[key]) * k;

    histAcc += dt;
    while (histAcc > 1 / 60) {
      histAcc -= 1 / 60;
      hist.push(bezel);
      hist.shift();
    }
    const heart = mode === 'heart' ? ss(modeT, modeT + 0.6, T) : 0;
    const charge = mode === 'charge' ? ss(modeT, modeT + 0.6, T) : 0;
    chargeMin = mode === 'charge' ? T - modeT : 0;
    const soc = socAt(chargeMin);
    const p = ppg(T);
    // red and IR take turns with green (SpO2 sampling), half the time
    const spo2 = Math.floor(T * 1.5) % 2 ? 1 : 0.15;
    const detent = Math.round(bezel / STEP);
    const ha = Math.abs(Math.cos(((bezel / 30) * 2 * Math.PI)));
    const ws = {
      t: T,
      bezel,
      detent,
      explode,
      xray: eased('xray'),
      section: eased('section'),
      strap: 1 - charge,
      heart,
      charge,
      blood: p.blood,
      spo2,
      soc,
      bpm: bpmAt(T),
      mode,
      hallGlow: mode === 'bezel' ? 0.3 + 1.2 * ha : 0,
    };
    st.frame(ws, {...cam, az: cam.az * D2R, el: cam.el * D2R});

    // labels: projected anchors, pushed apart down each side
    const lab = eased('labels', 0.5);
    const calls = [];
    for (const c of CALLS) {
      const want = (c.modes.includes(mode) && (explode < 0.5 || c.layer)) || (c.layer && explode > 0.5);
      if (!want || lab < 0.02) continue;
      const at = st.project(st.watch.anchors[c.k]());
      if (!at) continue;
      const w = Math.max(c.name.length * 7.4 + 14, c.sub.length * 5.6);
      const right = at[0] > 806;
      calls.push({...c, at, w, right, y: at[1] - 30, o: lab});
    }
    for (const side of [true, false]) {
      const g = calls.filter((c) => c.right === side).sort((a, b) => a.y - b.y);
      for (let i = 0; i < g.length; i++) {
        g[i].y = clamp(g[i].y, 130, 700);
        if (i && g[i].y < g[i - 1].y + 36) g[i].y = g[i - 1].y + 36;
      }
    }
    for (const c of calls) {
      const lx = c.right ? clamp(c.at[0] + 80, 340, 1290 - c.w) : clamp(c.at[0] - 80 - c.w, 340, 1290 - c.w);
      c.label = [lx, c.y];
    }

    const ppgHist = [];
    for (let i = 0; i <= 120; i++) ppgHist.push(pulse(beatPhase(T - 3 + (i / 120) * 3)));
    ui.update({
      ...ws,
      dir,
      view,
      display: Object.fromEntries(DISPLAY.map((x) => [x, disp[x].on])),
      hist,
      ppgHist,
      chargeMin,
      callouts: calls,
      cursor,
    });
    if (tourChip.classList.contains('on') !== AP.on || !tourChip.firstChild) {
      tourChip.classList.toggle('on', AP.on);
      tourChip.innerHTML = AP.on ? '<i></i>TOUR TỰ ĐỘNG · BẤM ĐỂ TỰ ĐIỀU KHIỂN' : '▶ CHẠY LẠI TOUR';
    }
    if (!window.SIM_SHOWN) {
      window.SIM_SHOWN = true;
      dispatchEvent(new Event('simframe'));
    }
    requestAnimationFrame(frame);
  };
  st.frame({t: 0, bezel: 0, detent: 0, explode: 0, xray: 0, section: 0, strap: 1, heart: 0, charge: 0, blood: 0, spo2: 0, soc: 0.2, bpm: 72, mode: 'bezel'}, {...cam, az: cam.az * D2R, el: cam.el * D2R});
  warmUp(st.renderer, st.camera, [{scene: st.scene}])
    .catch(() => {})
    .then(() => requestAnimationFrame(frame));
  window.LIVE = {
    st,
    startTour,
    takeOver,
    seek: (c) => (AP.t0 = T - c),
    get T() {
      return T;
    },
  };
}
