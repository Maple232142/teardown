// The watch console at 1600 x 900: the title, the bezel panel (detent, angle, a top view of the magnet ring, the two
// Hall traces), the optical sensor panel (BPM, the green trace, SpO2, the LEDs), the overview, the mode switch, views,
// display toggles, the signal path along the bottom and labels with leaders into the model. update(s) redraws it.
import {HALL_B, PERIOD, PPI, SPO2, STEP, W, hall} from './kin.js';
import {APPS, appAt} from './screen.js';

export const C = {ink: '#1d2329', mute: '#7d8894', faint: '#cfd6dd', line: '#dde3e9', panel: 'rgba(250,251,252,.95)', ac: '#2f6df6', green: '#14a35a', red: '#d8463a', s: '#3a6fd8', soft: '#e6ebf0'};
export const MODES = ['bezel', 'heart', 'charge'];
export const MODE_LABEL = {bezel: 'BEZEL', heart: 'NHỊP TIM', charge: 'SẠC'};
export const VIEWS = ['hero', 'face', 'bezelv', 'under', 'side'];
export const VIEW_LABEL = {hero: 'TỔNG THỂ', face: 'MẶT', bezelv: 'CẬN BEZEL', under: 'MẶT ĐÁY', side: 'CẠNH'};
export const DISPLAY = ['labels', 'exploded', 'xray', 'section', 'orbit'];
export const DISPLAY_LABEL = {labels: 'NHÃN', exploded: 'TÁCH LỚP', xray: 'X-QUANG', section: 'MẶT CẮT', orbit: 'XOAY VÒNG'};

const CSS = `
#app{font-family:Inter,system-ui,sans-serif;color:${C.ink};-webkit-font-smoothing:antialiased;font-variant-numeric:tabular-nums}
.ui{position:absolute;inset:0;pointer-events:none}
.mo{font-family:'JetBrains Mono',ui-monospace,monospace}
.cp{position:absolute;background:${C.panel};border:1px solid ${C.line};border-radius:6px;box-shadow:0 2px 10px rgba(40,60,90,.07)}
.ph{position:absolute;display:flex;align-items:center;gap:9px;font:700 10.5px 'JetBrains Mono',monospace;letter-spacing:1.6px}
.ph i{display:block;width:3px;height:13px;background:${C.ac}}
.pn{position:absolute;font:500 9.5px 'JetBrains Mono',monospace;color:${C.mute};letter-spacing:1px}
.sm{font:500 9px 'JetBrains Mono',monospace;letter-spacing:1.4px;color:${C.mute};text-transform:uppercase;white-space:nowrap}
.bt{position:absolute;height:23px;padding:0 9px;display:flex;align-items:center;justify-content:center;border:1px solid ${C.faint};border-radius:4px;background:#fff;font:700 9.2px 'JetBrains Mono',monospace;letter-spacing:1.1px;color:${C.ink};white-space:nowrap}
.call{position:absolute;white-space:nowrap}
.call b{display:flex;align-items:center;gap:6px;font:700 10px 'JetBrains Mono',monospace;letter-spacing:1.1px;color:${C.ink}}
.call b i{display:block;width:6px;height:6px;background:${C.ac}}
.call span{display:block;font:500 8.6px 'JetBrains Mono',monospace;letter-spacing:.6px;color:${C.mute};margin-top:2px}
.cur{position:absolute;left:0;top:0;z-index:50;filter:drop-shadow(0 1px 2px rgba(0,0,0,.3))}
.ring{position:absolute;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;border:1.5px solid ${C.ac};opacity:0;z-index:49}
.chain{position:absolute;height:30px;display:flex;align-items:center;justify-content:center;border:1px solid ${C.faint};border-radius:4px;background:#fff;font:700 8.8px 'JetBrains Mono',monospace;letter-spacing:.8px;white-space:nowrap}
`;
const el = (h) => {
  const d = document.createElement('div');
  d.innerHTML = h.trim();
  return d.firstElementChild;
};

// what runs, step by step, in each mode
const CHAIN = {
  bezel: ['NAM CHÂM', 'CẢM BIẾN HALL A/B', 'GIẢI MÃ CẦU PHƯƠNG', 'EXYNOS W1000', 'ONE UI WATCH', 'AMOLED'],
  heart: ['LED XANH/ĐỎ/IR', 'DA + MẠCH MÁU', 'PHOTODIODE ×8', 'MCU CẢM BIẾN', 'EXYNOS W1000', 'SAMSUNG HEALTH'],
  charge: ['ĐẾ SẠC', 'TỪ TRƯỜNG AC', 'CUỘN THU', 'CHỈNH LƯU + PMIC', 'PIN 445 mAh', 'AMOLED'],
};
const EXPLAIN = {
  bezel: 'Bezel mang 24 nam châm N/S xen kẽ. Hai cảm biến Hall đặt lệch ¼ chu kỳ nên tín hiệu A, B cho biết cả số nấc lẫn chiều xoay.',
  heart: 'LED xanh chiếu vào da. Mỗi nhịp tim, máu dồn vào mạch hấp thụ thêm ánh sáng, photodiode nhận ít hơn: đỉnh tín hiệu là một nhịp.',
  charge: 'Cuộn dây trong đế tạo từ trường xoay chiều. Cuộn thu trong đồng hồ cảm ứng ra dòng điện, PMIC chỉnh lưu và nạp vào pin.',
};

export function createConsole(app) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const ui = el(`<div class="ui"></div>`);
  app.appendChild(ui);
  const add = (h) => {
    const n = el(h);
    ui.appendChild(n);
    return n;
  };
  const panel = (x, y, w, h, title, n) => {
    add(`<div class="cp" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px"></div>`);
    add(`<div class="ph" style="left:${x + 14}px;top:${y + 13}px"><i></i>${title}</div>`);
    add(`<div class="pn" style="right:${1600 - x - w + 14}px;top:${y + 15}px">${n}</div>`);
  };

  // ------------------------------------------------------------ header
  add(`<div style="position:absolute;left:0;top:0;width:160px;height:89px;background:${C.ac}"></div>`);
  add(`<svg style="position:absolute;left:30px;top:22px" width="46" height="46" viewBox="0 0 46 46"><circle cx="23" cy="23" r="19" fill="none" stroke="#fff" stroke-width="3"/><circle cx="23" cy="23" r="12" fill="none" stroke="#fff" stroke-width="1.4" stroke-dasharray="2 2.4"/><path d="M23 23V14M23 23l6 3" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>`);
  add(`<div class="mo" style="position:absolute;left:88px;top:35px;color:#fff;font-size:15px;font-weight:600;letter-spacing:3px">W9C</div>`);
  add(`<div class="sm" style="position:absolute;left:182px;top:22px;letter-spacing:2.2px">ĐỒNG HỒ THÔNG MINH · MÔ HÌNH CƠ CHẾ</div>`);
  add(`<div style="position:absolute;left:181px;top:37px;font-size:33px;font-weight:700;letter-spacing:-.6px;line-height:1">Galaxy Watch9 Classic <span style="color:${C.ac};font-weight:400">/</span></div>`);
  add(`<div class="mo" style="position:absolute;left:182px;top:77px;font-size:11px;letter-spacing:1.8px;color:#55606b">BEZEL XOAY · CẢM BIẾN BIOACTIVE · SẠC KHÔNG DÂY</div>`);
  add(`<div class="sm" style="position:absolute;left:1090px;top:49px;letter-spacing:2.2px;font-size:9.4px">${W.caseD} MM · THÉP KHÔNG GỈ</div>`);
  add(`<div style="position:absolute;left:1418px;top:34px;color:${C.ac};font-size:39px;font-weight:700;letter-spacing:-.8px;line-height:1">${W.detents}</div>`);
  add(`<div style="position:absolute;left:1478px;top:33px;width:1px;height:44px;background:${C.faint}"></div>`);
  add(`<div class="sm" style="position:absolute;left:1492px;top:34px;line-height:14px;letter-spacing:2px">NẤC<br>MỖI<br>VÒNG</div>`);

  const btn = {};
  // ------------------------------------------------------------ 01 bezel
  panel(28, 112, 282, 330, 'VÒNG BEZEL', '01');
  const bzN = add(`<div style="position:absolute;left:42px;top:146px;font-size:40px;font-weight:700;line-height:1"></div>`);
  const bzSub = add(`<div class="sm" style="position:absolute;left:44px;top:190px"></div>`);
  const bzApp = add(`<div class="mo" style="position:absolute;right:${1600 - 296}px;top:150px;font-size:11px;font-weight:700;text-align:right"></div>`);
  const bzDir = add(`<div class="sm" style="position:absolute;right:${1600 - 296}px;top:168px;text-align:right"></div>`);
  const ringSvg = add(`<svg style="position:absolute;left:42px;top:208px" width="110" height="110"></svg>`);
  add(`<div class="sm" style="position:absolute;left:162px;top:214px;line-height:15px">${W.magnets} NAM CHÂM<br><span style="color:${C.red}">■ N</span> &nbsp;<span style="color:${C.s}">■ S</span><br>CHU KỲ ${PERIOD}°<br>HALL B +${HALL_B}°</div>`);
  btn.left = add(`<div class="bt" style="left:162px;top:286px;width:62px">◀ TRÁI</div>`);
  btn.right = add(`<div class="bt" style="left:230px;top:286px;width:66px">PHẢI ▶</div>`);
  add(`<div style="position:absolute;left:42px;top:326px;width:254px;height:1px;background:${C.line}"></div>`);
  add(`<div class="sm" style="position:absolute;left:42px;top:334px">TÍN HIỆU HALL · 3 S</div>`);
  const hallSvg = add(`<svg style="position:absolute;left:42px;top:350px" width="254" height="80"></svg>`);

  // ------------------------------------------------------------ 02 optical sensor
  panel(28, 456, 282, 270, 'CẢM BIẾN QUANG HỌC', '02');
  const bpm = add(`<div style="position:absolute;left:42px;top:490px;font-size:40px;font-weight:700;line-height:1"></div>`);
  add(`<div class="sm" style="position:absolute;left:44px;top:534px">NHỊP / PHÚT · PPG XANH</div>`);
  add(`<div style="position:absolute;right:${1600 - 296}px;top:492px;font-size:22px;font-weight:700;text-align:right">${SPO2}%</div>`);
  add(`<div class="sm" style="position:absolute;right:${1600 - 296}px;top:520px;text-align:right">SPO₂ · ĐỎ / IR</div>`);
  const ppgSvg = add(`<svg style="position:absolute;left:42px;top:556px" width="254" height="86"></svg>`);
  add(`<div style="position:absolute;left:42px;top:652px;width:254px;height:1px;background:${C.line}"></div>`);
  const ledRow = add(`<div style="position:absolute;left:42px;top:662px;width:254px;height:54px"></div>`);

  // ------------------------------------------------------------ 03 overview
  panel(1313, 112, 258, 232, 'TỔNG QUAN', '03');
  const spec = [
    ['VỎ', `${W.caseD} mm`],
    ['MÀN HÌNH', `1.34" · ${W.displayPx}² · ${PPI} ppi`],
    ['CHIP', `${W.soc} · ${W.cores} nhân ${W.nm} nm`],
    ['BỘ NHỚ', `${W.ram} GB RAM · ${W.rom} GB`],
    ['PIN', `${W.battery} mAh · sạc Qi`],
    ['HĐH', 'Wear OS · One UI Watch'],
    ['CHUẨN', '5ATM · IP68'],
  ];
  spec.forEach(([k, v], i) => {
    const y = 148 + i * 23;
    add(`<div class="sm" style="position:absolute;left:1327px;top:${y + 1}px">${k}</div>`);
    add(`<div class="mo" style="position:absolute;right:${1600 - 1557}px;top:${y}px;font-size:10px;font-weight:600">${v}</div>`);
  });
  add(`<div class="sm" style="position:absolute;left:1327px;top:315px;font-size:8px;color:#9aa4ae">SỐ LIỆU THAM CHIẾU: WATCH8 CLASSIC</div>`);

  // ------------------------------------------------------------ 04 mode, 05 views, 06 display
  panel(1313, 358, 258, 82, 'CHẾ ĐỘ', '04');
  add(`<div style="position:absolute;left:1327px;top:395px;width:230px;height:30px;border-radius:5px;background:${C.soft}"></div>`);
  MODES.forEach((m, i) => (btn[m] = add(`<div class="bt" style="left:${1330 + i * 75}px;top:398px;width:73px;height:24px;border:none;background:transparent">${MODE_LABEL[m]}</div>`)));
  const btnRow = (keys, labels, x0, y, wmax = 232) => {
    let x = x0;
    let yy = y;
    for (const k of keys) {
      const w = Math.round(labels[k].length * 7.0 + 20);
      if (x + w > x0 + wmax) {
        x = x0;
        yy += 31;
      }
      btn[k] = add(`<div class="bt" style="left:${x}px;top:${yy}px;width:${w}px">${labels[k]}</div>`);
      x += w + 6;
    }
  };
  panel(1313, 454, 258, 112, 'GÓC NHÌN', '05');
  btnRow(VIEWS, VIEW_LABEL, 1327, 491);
  panel(1313, 580, 258, 112, 'HIỂN THỊ', '06');
  btnRow(DISPLAY, DISPLAY_LABEL, 1327, 617);

  // ------------------------------------------------------------ 07 signal path
  panel(400, 752, 800, 112, 'ĐƯỜNG TÍN HIỆU', '07');
  const explain = add(`<div style="position:absolute;left:414px;top:784px;width:772px;font-size:12px;line-height:1.4;color:#3b4650"></div>`);
  const chainBox = add(`<div style="position:absolute;left:414px;top:822px;width:772px;height:30px"></div>`);
  const socBar = add(`<div class="mo" style="position:absolute;right:${1600 - 1186}px;top:765px;font-size:10px;font-weight:700;color:${C.green}"></div>`);

  // ------------------------------------------------------------ footer
  add(`<div class="sm" style="position:absolute;left:27px;top:882px;letter-spacing:2px">MÔ HÌNH THỦ TỤC · MỘT ĐẦU VÀO MỖI CƠ CHẾ · KHÔNG PHẢI ẢNH THẬT</div>`);
  add(`<div class="sm" style="position:absolute;right:28px;top:882px;letter-spacing:2px">KÉO ĐỂ XOAY · CUỘN ĐỂ PHÓNG · [ ] XOAY BEZEL</div>`);

  // ------------------------------------------------------------ labels, the pointer
  const callSvg = add(`<svg style="position:absolute;inset:0;overflow:visible" width="1600" height="900"></svg>`);
  const callG = add(`<div style="position:absolute;inset:0"></div>`);
  const ring = add(`<div class="ring"></div>`);
  const cur = add(`<div class="cur"><svg width="22" height="22" viewBox="0 0 34 34"><path d="M4 3 L30 13.5 L17.5 17.5 L13.5 30 Z" fill="#111" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/></svg></div>`);
  const centre = (n) => {
    const r = n.getBoundingClientRect();
    const a = app.getBoundingClientRect();
    const k = a.width / 1600 || 1;
    return [(r.left - a.left + r.width / 2) / k, (r.top - a.top + r.height / 2) / k];
  };
  const spots = Object.fromEntries(Object.entries(btn).map(([k, n]) => [k, centre(n)]));
  const pointer = (c) => {
    cur.style.display = c.x < 0 ? 'none' : 'block';
    cur.style.transform = `translate(${(c.x - 3).toFixed(2)}px, ${(c.y - 2).toFixed(2)}px) scale(${c.press ? 0.88 : 1})`;
    ring.style.left = `${c.ringX}px`;
    ring.style.top = `${c.ringY}px`;
    ring.style.opacity = String(c.ring * 0.85);
    ring.style.transform = `scale(${(0.35 + 0.9 * (1 - c.ring)).toFixed(3)})`;
  };
  let lastMode = '';

  return {
    spots,
    btn,
    root: ui,
    update(s) {
      // 01 bezel
      const dn = ((s.detent % W.detents) + W.detents) % W.detents;
      bzN.innerHTML = `${String(dn).padStart(2, '0')}<span style="font-size:16px;color:${C.mute};font-weight:500"> / ${W.detents}</span>`;
      bzSub.textContent = `GÓC ${(((s.bezel % 360) + 360) % 360).toFixed(1)}° · ${STEP}° MỖI NẤC`;
      bzApp.innerHTML = `<span style="color:${APPS[appAt(s.detent)][1]}">●</span> ${APPS[appAt(s.detent)][0].toUpperCase()}`;
      bzDir.textContent = s.dir > 0 ? 'XOAY PHẢI ↻' : s.dir < 0 ? 'XOAY TRÁI ↺' : 'ĐỨNG YÊN';
      {
        let h = `<circle cx="55" cy="55" r="44" fill="none" stroke="${C.faint}" stroke-width="12"/>`;
        for (let i = 0; i < W.magnets; i++) {
          const a = ((i * 360) / W.magnets - s.bezel) * (Math.PI / 180);
          const x = 55 + 44 * Math.sin(a);
          const y = 55 - 44 * Math.cos(a);
          h += `<rect x="${(x - 4).toFixed(1)}" y="${(y - 4).toFixed(1)}" width="8" height="8" rx="1.5" fill="${i % 2 ? C.s : C.red}" transform="rotate(${((a * 180) / Math.PI).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})"/>`;
        }
        // Hall A at 12 o'clock, B a quarter period clockwise
        for (const [k, ang] of [['A', 0], ['B', HALL_B]]) {
          const a = (ang * Math.PI) / 180;
          const x = 55 + 30 * Math.sin(a);
          const y = 55 - 30 * Math.cos(a);
          h += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4" fill="${C.ac}"/><text x="${(x + (k === 'A' ? -11 : 6)).toFixed(1)}" y="${(y + 12).toFixed(1)}" font-size="8" font-family="JetBrains Mono" font-weight="700" fill="${C.ac}">${k}</text>`;
        }
        h += `<text x="55" y="62" text-anchor="middle" font-size="9" font-family="JetBrains Mono" fill="${C.mute}">NHÌN TRÊN</text>`;
        ringSvg.innerHTML = h;
      }
      {
        const n = s.hist.length;
        const X = (i) => (i / Math.max(1, n - 1)) * 254;
        const line = (f, y0, col) => `<path d="${s.hist.map((a, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${(y0 - f(a) * 13).toFixed(1)}`).join('')}" fill="none" stroke="${col}" stroke-width="1.5"/>`;
        let h = `<line x1="0" x2="254" y1="20" y2="20" stroke="${C.line}"/><line x1="0" x2="254" y1="58" y2="58" stroke="${C.line}"/>`;
        h += `<text x="0" y="9" font-size="8" font-family="JetBrains Mono" fill="${C.mute}">A</text><text x="0" y="47" font-size="8" font-family="JetBrains Mono" fill="${C.mute}">B</text>`;
        h += line((a) => hall(a).a, 20, C.ac) + line((a) => hall(a).b, 58, '#7ea4ff');
        // a tick at every detent crossed
        for (let i = 1; i < n; i++) {
          const d0 = Math.round(s.hist[i - 1] / STEP);
          const d1 = Math.round(s.hist[i] / STEP);
          if (d0 !== d1) h += `<line x1="${X(i).toFixed(1)}" x2="${X(i).toFixed(1)}" y1="2" y2="76" stroke="${C.ink}" stroke-width=".7" stroke-dasharray="2 2"/>`;
        }
        hallSvg.innerHTML = h;
      }
      // 02 PPG
      bpm.textContent = String(Math.round(s.bpm));
      {
        const n = s.ppgHist.length;
        const X = (i) => (i / Math.max(1, n - 1)) * 254;
        const p = s.ppgHist.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${(74 - v * 60).toFixed(1)}`).join('');
        const on = s.heart > 0.5;
        ppgSvg.innerHTML = `<line x1="0" x2="254" y1="74" y2="74" stroke="${C.line}"/><path d="${p}" fill="none" stroke="${on ? C.green : C.faint}" stroke-width="1.8"/><text x="254" y="8" text-anchor="end" font-size="8" font-family="JetBrains Mono" fill="${C.mute}">MÁU TRONG MẠCH ↑ = ÁNH SÁNG VỀ ↓</text>`;
        const leds = [['XANH ×2', '#1fbf66', s.heart], ['ĐỎ', '#e0413a', s.heart * s.spo2], ['HỒNG NGOẠI', '#9b4be0', s.heart * s.spo2], ['PD ×8', C.ac, s.heart]];
        ledRow.innerHTML = leds.map(([n, c, v], i) => `<div style="position:absolute;left:${i * 64}px;top:4px;width:58px"><div style="width:12px;height:12px;border-radius:50%;background:${c};opacity:${(0.18 + 0.82 * v).toFixed(2)};box-shadow:0 0 ${(v * 10).toFixed(0)}px ${c}"></div><div class="sm" style="margin-top:8px;font-size:8px;letter-spacing:.8px">${n}</div></div>`).join('');
      }
      // mode, views, display buttons
      const onBtn = (k, on) => {
        btn[k].style.background = on ? C.ac : '#fff';
        btn[k].style.color = on ? '#fff' : C.ink;
        btn[k].style.borderColor = on ? C.ac : C.faint;
      };
      for (const k of MODES) {
        const on = s.mode === k;
        btn[k].style.background = on ? C.ac : 'transparent';
        btn[k].style.color = on ? '#fff' : '#6c7782';
        btn[k].style.borderRadius = '4px';
      }
      for (const k of VIEWS) onBtn(k, s.view === k);
      for (const k of DISPLAY) onBtn(k, !!s.display[k]);
      // 07 signal path: the step that carries the signal right now is lit
      if (s.mode !== lastMode) {
        lastMode = s.mode;
        explain.textContent = EXPLAIN[s.mode];
      }
      {
        const steps = CHAIN[s.mode];
        const w = (772 - (steps.length - 1) * 18) / steps.length;
        const lit = Math.floor((s.t * 2.2) % steps.length);
        chainBox.innerHTML = steps
          .map((n, i) => {
            const on = i === lit;
            const arrow = i < steps.length - 1 ? `<svg style="position:absolute;left:${((i + 1) * (w + 18) - 15).toFixed(1)}px;top:10px" width="12" height="10"><path d="M0 5h8M5 1l4 4-4 4" fill="none" stroke="${C.mute}" stroke-width="1.3"/></svg>` : '';
            return `<div class="chain" style="left:${(i * (w + 18)).toFixed(1)}px;top:0;width:${w.toFixed(1)}px;background:${on ? C.ac : '#fff'};color:${on ? '#fff' : C.ink};border-color:${on ? C.ac : C.faint}">${n}</div>${arrow}`;
          })
          .join('');
        socBar.textContent = s.mode === 'charge' ? `PIN ${Math.round(s.soc * 100)}% · ${s.chargeMin.toFixed(0)} PHÚT MÔ PHỎNG` : '';
      }
      // labels
      let lh = '';
      let ch = '';
      for (const c of s.callouts) {
        if (c.o < 0.02 || !c.at) continue;
        const [ax, ay] = c.at;
        const [lx, ly] = c.label;
        const right = lx > ax;
        const ex = right ? lx - 6 : lx + c.w + 6;
        lh += `<polyline points="${ax.toFixed(1)},${ay.toFixed(1)} ${ex.toFixed(1)},${(ly + 6).toFixed(1)}" fill="none" stroke="${C.ac}" stroke-width=".9" opacity="${c.o.toFixed(2)}"/><circle cx="${ax.toFixed(1)}" cy="${ay.toFixed(1)}" r="2.6" fill="${C.ac}" opacity="${c.o.toFixed(2)}"/>`;
        ch += `<div class="call" style="left:${lx.toFixed(1)}px;top:${(ly - 1).toFixed(1)}px;opacity:${c.o.toFixed(2)}"><b><i></i>${c.name}</b><span>${c.sub}</span></div>`;
      }
      callSvg.innerHTML = lh;
      callG.innerHTML = ch;
      pointer(s.cursor);
    },
    pointer,
  };
}
