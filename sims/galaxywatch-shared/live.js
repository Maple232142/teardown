// The watch as a page you drive. Three modes (bezel, heart rate, charging), five views, five display toggles, the
// bezel turned a detent at a time by buttons or [ ], orbit by drag and zoom on the wheel. Left alone it plays SCRIPT as
// an auto tour with a cursor; any click, drag, wheel or key hands control over, 25 s of quiet hands it back.
import {warmUp} from '../kit/warm.js';
import {STEP} from './kin.js';
import {createConsole, DISPLAY, MODES, VIEWS} from './console.js';
import {displayAt, DURATION, frameState, layoutLabels, makeCursor, modeAt, ss, tourBezel, VIEW_FN, viewAt} from './film.js';
import {createWatchStage} from './stage.js';

const W = 1600;
const H = 900;
const IDLE = 25;
const D2R = Math.PI / 180;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;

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

  const tourCursor = makeCursor(ui);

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
    const dispW = {explode, xray: eased('xray'), section: eased('section'), labels: eased('labels', 0.5)};
    const {ws, extra} = frameState({T, mode, modeT, bezel, dir, hist, disp: dispW});
    st.frame(ws, {...cam, az: cam.az * D2R, el: cam.el * D2R});
    ui.update({
      ...ws,
      ...extra,
      view,
      display: Object.fromEntries(DISPLAY.map((x) => [x, disp[x].on])),
      callouts: layoutLabels(st, mode, explode, dispW.labels),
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
