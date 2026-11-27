// What the AMOLED shows, drawn into a 512 px canvas each frame from the same state that poses the watch:
// BEZEL — eight app tiles on a ring, the selected one follows the decoded detent; HEART — the live BPM and the
// PPG trace; CHARGE — the cell's state of charge as an arc. Black pixels are off pixels on an OLED.
import {beatPhase, pulse, SPO2} from './kin.js';

export const APPS = [
  ['Nhịp tim', '#ff4d5e'],
  ['Giấc ngủ', '#7a6bff'],
  ['Bước chân', '#2fd27a'],
  ['Tin nhắn', '#2f9bff'],
  ['Nhạc', '#ff7a2f'],
  ['Bản đồ', '#25c4b0'],
  ['Thời tiết', '#ffc531'],
  ['Bấm giờ', '#c9ced6'],
];
export const appAt = (detent) => ((detent % APPS.length) + APPS.length) % APPS.length;

export function drawScreen(cv, s) {
  const g = cv.getContext('2d');
  const W = cv.width;
  const c = W / 2;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, W);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const font = (w, px) => `${w} ${px}px Inter, system-ui, sans-serif`;
  const mode = s.mode;
  if (mode === 'bezel') {
    const sel = appAt(s.detent);
    const R = 178;
    for (let i = 0; i < APPS.length; i++) {
      // the ring itself turns with the bezel, so the selected tile sits at 12 o'clock
      const a = ((i - s.bezel / 15) / APPS.length) * Math.PI * 2 - Math.PI / 2;
      const x = c + R * Math.cos(a);
      const y = c + R * Math.sin(a);
      const on = i === sel;
      g.beginPath();
      g.arc(x, y, on ? 42 : 32, 0, Math.PI * 2);
      g.fillStyle = on ? APPS[i][1] : '#1c1f24';
      g.fill();
      g.beginPath();
      g.arc(x, y, on ? 14 : 11, 0, Math.PI * 2);
      g.fillStyle = on ? '#000' : APPS[i][1];
      g.fill();
    }
    g.fillStyle = '#fff';
    g.font = font(700, 50);
    g.fillText(APPS[sel][0], c, c - 8);
    g.fillStyle = '#8a929c';
    g.font = font(500, 24);
    g.fillText(`nấc ${((s.detent % 24) + 24) % 24} / 24`, c, c + 40);
  } else if (mode === 'heart') {
    const beat = pulse(beatPhase(s.t));
    g.fillStyle = '#ff4d5e';
    g.save();
    g.translate(c, 130);
    g.scale(1 + 0.12 * beat, 1 + 0.12 * beat);
    g.beginPath();
    g.moveTo(0, 22);
    g.bezierCurveTo(-46, -8, -26, -44, 0, -20);
    g.bezierCurveTo(26, -44, 46, -8, 0, 22);
    g.fill();
    g.restore();
    g.fillStyle = '#fff';
    g.font = font(700, 120);
    g.fillText(String(Math.round(s.bpm)), c, 245);
    g.fillStyle = '#8a929c';
    g.font = font(600, 26);
    g.fillText('nhịp / phút', c, 318);
    // the trace: the last 3 s of the green channel
    g.strokeStyle = '#2bff7a';
    g.lineWidth = 5;
    g.beginPath();
    for (let i = 0; i <= 80; i++) {
      const tt = s.t - 3 + (i / 80) * 3;
      const v = pulse(beatPhase(tt));
      const x = 96 + (i / 80) * 320;
      const y = 400 - v * 46;
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.stroke();
    g.fillStyle = '#8a929c';
    g.font = font(600, 22);
    g.fillText(`SpO₂ ${SPO2}%`, c, 450);
  } else {
    const soc = s.soc;
    g.lineCap = 'round';
    g.lineWidth = 26;
    g.strokeStyle = '#1c1f24';
    g.beginPath();
    g.arc(c, c, 200, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = '#2fd27a';
    g.beginPath();
    g.arc(c, c, 200, -Math.PI / 2, -Math.PI / 2 + soc * Math.PI * 2);
    g.stroke();
    g.fillStyle = '#fff';
    g.font = font(700, 120);
    g.fillText(`${Math.round(soc * 100)}%`, c, c);
    g.fillStyle = '#8a929c';
    g.font = font(600, 26);
    g.fillText('đang sạc không dây', c, c + 90);
    g.fillStyle = '#2fd27a';
    g.beginPath();
    g.moveTo(c + 8, c - 150);
    g.lineTo(c - 22, c - 98);
    g.lineTo(c - 2, c - 98);
    g.lineTo(c - 10, c - 62);
    g.lineTo(c + 22, c - 116);
    g.lineTo(c + 2, c - 116);
    g.closePath();
    g.fill();
  }
}
