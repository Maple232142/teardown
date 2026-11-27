// The watch built from code, 1 unit = 1 cm, face up along +y, the strap axis along z. Layers from the back:
// the BioActive sensor dome, the charging coil, the battery, the case with its two keys and lugs, the main board with
// the SoC and the two Hall sensors on the rim, the AMOLED panel, the sapphire glass, the rotating bezel with its ring of
// magnets. update(s) poses it: bezel angle, exploded spread, x-ray, section, the screen, the LEDs, the coil.
import * as THREE from 'three';
import {PERIOD, W} from './kin.js';

const V3 = THREE.Vector3;
const D2R = Math.PI / 180;
export const R_CASE = W.caseD / 20; // 2.3
export const R_DISP = W.displayD / 20; // 1.7
export const HALL_ANG = [0, PERIOD / 4]; // deg from +z toward +x
export const WRIST = {r: 3.0, y: -0.36 - 3.0};

const lathe = (prof, seg = 128) => new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), seg);

/** A flat strap swept along a curve in the y-z plane: width along x, thickness along the curve's normal. */
function ribbon(curve, width, thick, n = 80) {
  const pos = [];
  const nor = [];
  const uvs = [];
  const P = [];
  const N = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const p = curve.getPointAt(u);
    const t = curve.getTangentAt(u);
    const nn = new V3().crossVectors(t, new V3(1, 0, 0)).normalize();
    P.push(p);
    N.push(nn);
  }
  const hw = width / 2;
  const ht = thick / 2;
  const corner = (i, sx, sn) => new V3(sx * hw, 0, 0).add(P[i]).addScaledVector(N[i], sn * ht);
  const quad = (a, b, c, d, nrm, u0 = 0, u1 = 1) => {
    for (const v of [a, b, c, a, c, d]) pos.push(v.x, v.y, v.z);
    for (const [x, y] of [[0, u0], [1, u0], [1, u1], [0, u0], [1, u1], [0, u1]]) uvs.push(x, y);
    for (let k = 0; k < 6; k++) nor.push(nrm.x, nrm.y, nrm.z);
  };
  for (let i = 0; i < n; i++) {
    const j = i + 1;
    const nm = N[i].clone().add(N[j]).normalize();
    quad(corner(i, -1, 1), corner(i, 1, 1), corner(j, 1, 1), corner(j, -1, 1), nm, i / n, j / n);
    quad(corner(i, 1, -1), corner(i, -1, -1), corner(j, -1, -1), corner(j, 1, -1), nm.clone().negate(), i / n, j / n);
    quad(corner(i, 1, 1), corner(i, 1, -1), corner(j, 1, -1), corner(j, 1, 1), new V3(1, 0, 0));
    quad(corner(i, -1, -1), corner(i, -1, 1), corner(j, -1, 1), corner(j, -1, -1), new V3(-1, 0, 0));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return g;
}

// fine noise rows: as a roughness and bump map on a revolved part they read as circular brushing
function brushTexture(rows = 1024, seed = 7) {
  const cv = document.createElement('canvas');
  cv.width = 4;
  cv.height = rows;
  const g = cv.getContext('2d');
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  let walk = 0;
  for (let y = 0; y < rows; y++) {
    walk = walk * 0.6 + (r() - 0.5) * 0.4;
    const v = Math.round(128 + 70 * walk + 40 * (r() - 0.5));
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(0, y, 4, 1);
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
// leather-like grain for the strap
function grainTexture(n = 256, seed = 11) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const g = cv.getContext('2d');
  const img = g.createImageData(n, n);
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const cell = new Float32Array(32 * 32).map(() => r());
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const cx = Math.floor((x / n) * 32);
      const cy = Math.floor((y / n) * 32);
      const fx = (x / n) * 32 - cx - 0.5;
      const fy = (y / n) * 32 - cy - 0.5;
      const pit = Math.max(0, 1 - Math.hypot(fx, fy) * 2.2) * cell[cy * 32 + cx];
      const v = Math.round(150 - 90 * pit + 30 * (r() - 0.5));
      const i = (y * n + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
/** Revolve a profile [[r, y, teeth?], ...] about y with uv (u around, v along the profile). rfn(theta, flag) adds to r. */
function revolve(prof, seg, rfn = null) {
  const pos = [];
  const uv = [];
  const idx = [];
  const len = [0];
  for (let j = 1; j < prof.length; j++) len.push(len[j - 1] + Math.hypot(prof[j][0] - prof[j - 1][0], prof[j][1] - prof[j - 1][1]));
  const L = len[len.length - 1] || 1;
  for (let i = 0; i <= seg; i++) {
    const th = (i / seg) * Math.PI * 2;
    for (let j = 0; j < prof.length; j++) {
      const [r0, y, f] = prof[j];
      const r = r0 + (rfn && f ? rfn(th, f) : 0);
      pos.push(r * Math.sin(th), y, r * Math.cos(th));
      uv.push(i / seg, len[j] / L);
    }
  }
  const n = prof.length;
  for (let i = 0; i < seg; i++)
    for (let j = 0; j < n - 1; j++) {
      const a = i * n + j;
      const b = (i + 1) * n + j;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function buildWatch() {
  const root = new THREE.Group();
  const clip = new THREE.Plane(new V3(-1, 0, 0), 50);
  const clips = [clip];
  const mats = [];
  const M = (o, xray = false, Ctor = THREE.MeshStandardMaterial) => {
    const m = new Ctor({clippingPlanes: clips, clipShadows: true, side: THREE.DoubleSide, ...o});
    m.userData.xray = xray;
    m.userData.baseOpacity = m.opacity;
    mats.push(m);
    return m;
  };
  const P = (o, xray = false) => M(o, xray, THREE.MeshPhysicalMaterial);
  const brush = brushTexture();
  brush.repeat.set(1, 3);
  // the Classic's case: 316L stainless steel, brushed flanks and top, polished chamfers
  const brushed = P({color: '#d6d9dd', metalness: 1, roughness: 0.34, roughnessMap: brush, bumpMap: brush, bumpScale: 0.35, anisotropy: 0.75, envMapIntensity: 1.0}, true);
  const polished = P({color: '#e8eaed', metalness: 1, roughness: 0.08, envMapIntensity: 1.15}, true);
  const steel = brushed;
  const ink = M({color: '#17191c', metalness: 0.3, roughness: 0.45}, true);
  const black = M({color: '#16181b', metalness: 0.2, roughness: 0.55});
  const pcb = M({color: '#1d3b2f', metalness: 0.1, roughness: 0.6});
  const chip = M({color: '#2a2c30', metalness: 0.4, roughness: 0.4});
  const gold = M({color: '#c8a050', metalness: 0.9, roughness: 0.35});
  const copper = M({color: '#b86a3c', metalness: 0.9, roughness: 0.4, emissive: '#ff7a2a', emissiveIntensity: 0});
  const cell = M({color: '#8fa1b3', metalness: 0.6, roughness: 0.5});
  const backGlass = P({color: '#15171b', metalness: 0.0, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05});
  const grain = grainTexture();
  grain.repeat.set(3, 18);
  const rubber = P({color: '#141518', metalness: 0, roughness: 0.72, bumpMap: grain, bumpScale: 0.6, envMapIntensity: 0.45});
  const magN = M({color: '#d8463a', metalness: 0.3, roughness: 0.4});
  const magS = M({color: '#3a6fd8', metalness: 0.3, roughness: 0.4});
  const hallMat = M({color: '#111', metalness: 0.2, roughness: 0.4, emissive: '#2f6df6', emissiveIntensity: 0});
  const glass = new THREE.MeshPhysicalMaterial({color: '#e9f0f6', metalness: 0, roughness: 0.02, transparent: true, opacity: 0.1, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.6, depthWrite: false, clippingPlanes: clips, side: THREE.DoubleSide});

  const add = (parent, geo, mat, f) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    f?.(m);
    parent.add(m);
    return m;
  };
  const layer = (name) => {
    const g = new THREE.Group();
    g.name = name;
    root.add(g);
    return g;
  };

  // ------------------------------------------------------------ the case: brushed flank, polished chamfers, lugs, keys
  const L = {};
  L.case = layer('case');
  add(L.case, revolve([[2.12, 0.06], [2.22, 0.13], [2.28, 0.26], [2.3, 0.42], [2.28, 0.6], [2.22, 0.72]], 192), brushed);
  add(L.case, revolve([[1.8, 0.0], [2.02, 0.0], [2.12, 0.06]], 128), polished);
  add(L.case, revolve([[2.22, 0.72], [2.17, 0.79], [2.1, 0.8]], 128), polished);
  add(L.case, revolve([[2.1, 0.8], [1.86, 0.8], [1.8, 0.74], [1.8, 0.0]], 96), brushed);
  // lugs: one swept piece each, sloping from the case flank down to the strap pin, edges softened by a bevel
  {
    const sh = new THREE.Shape();
    sh.moveTo(1.6, 0.06);
    sh.lineTo(2.25, 0.08);
    sh.quadraticCurveTo(2.66, 0.1, 2.8, 0.26);
    sh.quadraticCurveTo(2.87, 0.42, 2.74, 0.48);
    sh.quadraticCurveTo(2.38, 0.6, 2.02, 0.74);
    sh.lineTo(1.6, 0.76);
    sh.closePath();
    const lugGeo = new THREE.ExtrudeGeometry(sh, {depth: 0.32, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 5, curveSegments: 32});
    lugGeo.computeVertexNormals();
    for (const sz of [-1, 1])
      for (const sx of [-1, 1]) {
        const g = new THREE.Group();
        g.scale.z = sz;
        L.case.add(g);
        add(g, lugGeo, brushed, (m) => {
          m.rotation.y = -Math.PI / 2;
          m.position.x = sx * 1.08 + 0.16;
        });
      }
  }
  // keys on the right side at 2 and 4 o'clock (Back above, Home below): two identical round keys, a brushed barrel
  // with a polished chamfer and a slightly domed face, seated in a dark gap ring cut into the flank
  {
    const gap = M({color: '#0d0e10', metalness: 0.4, roughness: 0.6});
    const keyFace = P({color: '#dcdfe3', metalness: 1, roughness: 0.24, envMapIntensity: 1.05}, true);
    const barrel = new THREE.CylinderGeometry(0.2, 0.2, 0.2, 72, 1, true);
    const chamfer = new THREE.CylinderGeometry(0.182, 0.2, 0.022, 72, 1, true);
    const R = 0.75;
    const th = Math.asin(0.182 / R);
    const dome = new THREE.SphereGeometry(R, 72, 6, 0, Math.PI * 2, 0, th);
    const ring = new THREE.CylinderGeometry(0.232, 0.232, 0.05, 72);
    const Y = new V3(0, 1, 0);
    for (const a of [60, 120]) {
      const dir = new V3(Math.sin(a * D2R), 0, Math.cos(a * D2R));
      const k = new THREE.Group();
      k.position.copy(dir).multiplyScalar(2.27).setY(0.42);
      k.quaternion.setFromUnitVectors(Y, dir);
      L.case.add(k);
      add(k, ring, gap, (m) => (m.position.y = 0.0));
      add(k, barrel, brushed, (m) => (m.position.y = 0.03));
      add(k, chamfer, polished, (m) => (m.position.y = 0.141));
      add(k, dome, keyFace, (m) => (m.position.y = 0.152 - R * Math.cos(th)));
    }
  }
  // the two Hall sensors on the rim, under the bezel
  const halls = HALL_ANG.map((a) =>
    add(L.case, new THREE.BoxGeometry(0.16, 0.08, 0.12), hallMat, (m) => {
      m.position.set(2.04 * Math.sin(a * D2R), 0.84, 2.04 * Math.cos(a * D2R));
      m.rotation.y = a * D2R;
    }),
  );

  // ------------------------------------------------------------ the bezel: serrated grip, brushed slope, printed ticks
  L.bezel = layer('bezel');
  const bezelSpin = new THREE.Group();
  L.bezel.add(bezelSpin);
  const TEETH = 120;
  const tooth = (th) => {
    const c = Math.cos(th * TEETH);
    return -0.03 * (1 - THREE.MathUtils.smoothstep(c, -0.2, 0.2));
  };
  add(bezelSpin, revolve([[2.18, 0.86], [2.25, 0.872], [2.27, 0.885, 1], [2.29, 0.905, 1], [2.3, 0.93, 1], [2.3, 0.985, 1], [2.29, 1.01, 1], [2.27, 1.035, 1], [2.25, 1.05], [2.22, 1.065]], TEETH * 12, tooth), polished);
  add(bezelSpin, revolve([[2.22, 1.065], [2.19, 1.115], [2.0, 1.155], [1.9, 1.152]], 256), brushed);
  add(bezelSpin, revolve([[1.9, 1.152], [1.85, 1.12], [1.84, 0.86], [2.18, 0.86]], 128), polished);
  {
    const o = new THREE.Object3D();
    const ti = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), ink, 60);
    const slope = Math.atan2(0.04, 0.19);
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      const big = i % 5 === 0;
      const len = big ? 0.15 : 0.07;
      const rr = 2.17 - len / 2;
      o.position.set(rr * Math.sin(a), 1.123 + (2.19 - rr) * 0.21 + 0.004, rr * Math.cos(a));
      o.rotation.set(0, a, 0);
      o.rotateX(-slope);
      o.scale.set(big ? 0.034 : 0.016, 0.006, len);
      o.updateMatrix();
      ti.setMatrixAt(i, o.matrix);
    }
    bezelSpin.add(ti);
  }
  for (let i = 0; i < W.magnets; i++) {
    const a = ((i + 0.5) / W.magnets) * Math.PI * 2 - (PERIOD / 4) * D2R;
    add(bezelSpin, new THREE.BoxGeometry(0.2, 0.08, 0.14), i % 2 ? magS : magN, (m) => {
      m.position.set(2.04 * Math.sin(a), 0.94, 2.04 * Math.cos(a));
      m.rotation.y = a;
    });
  }

  // ------------------------------------------------------------ glass and the display
  L.glass = layer('glass');
  add(L.glass, new THREE.CylinderGeometry(1.84, 1.84, 0.07, 96), glass, (m) => {
    m.position.y = 1.06;
    m.castShadow = false;
  });
  L.display = layer('display');
  const screenCanvas = document.createElement('canvas');
  screenCanvas.width = screenCanvas.height = 512;
  const screenTex = new THREE.CanvasTexture(screenCanvas);
  screenTex.colorSpace = THREE.SRGBColorSpace;
  screenTex.anisotropy = 4;
  const screenMat = new THREE.MeshBasicMaterial({map: screenTex, toneMapped: false, clippingPlanes: clips});
  add(L.display, new THREE.CylinderGeometry(R_DISP + 0.06, R_DISP + 0.06, 0.06, 96), black, (m) => (m.position.y = 0.96));
  const screen = add(L.display, new THREE.CircleGeometry(R_DISP, 96), screenMat, (m) => {
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = Math.PI;
    m.position.y = 0.992;
    m.castShadow = false;
  });
  screen.rotation.set(-Math.PI / 2, 0, 0);

  // ------------------------------------------------------------ main board
  L.board = layer('board');
  add(L.board, new THREE.CylinderGeometry(1.62, 1.62, 0.07, 64), pcb, (m) => (m.position.y = 0.68));
  const soc = add(L.board, new THREE.BoxGeometry(0.95, 0.1, 0.95), chip, (m) => m.position.set(-0.2, 0.76, 0.1));
  add(L.board, new THREE.BoxGeometry(0.5, 0.08, 0.42), chip, (m) => m.position.set(0.75, 0.75, -0.35));
  add(L.board, new THREE.BoxGeometry(0.38, 0.07, 0.3), chip, (m) => m.position.set(0.7, 0.75, 0.55));
  add(L.board, new THREE.BoxGeometry(0.3, 0.06, 0.55), gold, (m) => m.position.set(-1.05, 0.745, -0.6));
  for (let i = 0; i < 14; i++) add(L.board, new THREE.BoxGeometry(0.08, 0.05, 0.05), gold, (m) => m.position.set(-1.1 + (i % 7) * 0.12, 0.74, 0.95 + Math.floor(i / 7) * 0.12));

  // ------------------------------------------------------------ battery and the charging coil
  L.battery = layer('battery');
  add(L.battery, new THREE.CylinderGeometry(1.45, 1.45, 0.34, 64), cell, (m) => (m.position.y = 0.4));
  add(L.battery, new THREE.BoxGeometry(0.6, 0.03, 0.3), gold, (m) => m.position.set(0, 0.585, 1.25));
  L.coil = layer('coil');
  for (let i = 0; i < 9; i++) add(L.coil, new THREE.TorusGeometry(0.48 + i * 0.09, 0.03, 8, 96), copper, (m) => {
    m.rotation.x = Math.PI / 2;
    m.position.y = 0.12;
  });
  add(L.coil, new THREE.CylinderGeometry(1.32, 1.32, 0.03, 64), M({color: '#2a2a2a', roughness: 0.9}), (m) => (m.position.y = 0.08));

  // ------------------------------------------------------------ the BioActive sensor back
  L.back = layer('back');
  add(L.back, lathe([[0.001, -0.34], [0.6, -0.33], [1.15, -0.27], [1.55, -0.12], [1.85, 0.0], [1.8, 0.03], [0.001, 0.03]]), backGlass);
  // four electrode arcs (ECG / BIA)
  for (let i = 0; i < 4; i++) {
    const g = new THREE.TorusGeometry(1.32, 0.05, 6, 32, Math.PI / 3.2);
    add(L.back, g, polished, (m) => {
      m.rotation.x = Math.PI / 2;
      m.rotation.z = (i * Math.PI) / 2 + Math.PI / 8;
      m.position.y = -0.2;
      m.scale.set(1, 1, 0.5);
    });
  }
  // LEDs: green ×2, red, infrared in the middle; 8 photodiodes in a ring
  const ledMat = (c) => new THREE.MeshBasicMaterial({color: c, toneMapped: false, clippingPlanes: clips});
  const leds = [
    {c: '#2bff7a', p: [-0.14, 0.0]},
    {c: '#2bff7a', p: [0.14, 0.0]},
    {c: '#ff3a3a', p: [0.0, 0.14]},
    {c: '#b43aff', p: [0.0, -0.14]},
  ].map(({c, p}) => {
    const mat = ledMat(c);
    const m = add(L.back, new THREE.CylinderGeometry(0.06, 0.06, 0.03, 24), mat, (mm) => mm.position.set(p[0], -0.345, p[1]));
    m.userData.col = new THREE.Color(c);
    return m;
  });
  const pdMat = M({color: '#283a5a', metalness: 0.5, roughness: 0.2, emissive: '#3d7bff', emissiveIntensity: 0});
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    add(L.back, new THREE.BoxGeometry(0.16, 0.02, 0.16), pdMat, (m) => {
      m.position.set(0.62 * Math.sin(a), -0.33, 0.62 * Math.cos(a));
      m.rotation.y = a;
    });
  }

  // ------------------------------------------------------------ straps around the wrist
  L.straps = layer('straps');
  for (const sz of [-1, 1]) {
    const pts = [new V3(0, 0.3, sz * 2.62), new V3(0, -0.3, sz * 2.78)];
    for (let a = 48; a <= 104; a += 8) pts.push(new V3(0, WRIST.y + 3.2 * Math.cos(a * D2R), sz * 3.2 * Math.sin(a * D2R)));
    add(L.straps, ribbon(new THREE.CatmullRomCurve3(pts), 1.68, 0.24), rubber);
  }

  // ------------------------------------------------------------ the wrist (heart rate mode): skin and an artery
  const wrist = new THREE.Group();
  root.add(wrist);
  const skinMat = new THREE.MeshStandardMaterial({color: '#e8a88f', roughness: 0.7, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide});
  add(wrist, new THREE.CylinderGeometry(WRIST.r, WRIST.r, 7, 96, 1, true), skinMat, (m) => {
    m.rotation.z = Math.PI / 2;
    m.position.y = WRIST.y;
    m.castShadow = false;
  });
  const arteryMat = new THREE.MeshStandardMaterial({color: '#c4213a', roughness: 0.5, emissive: '#c4213a', emissiveIntensity: 0, transparent: true, opacity: 0});
  const artery = add(wrist, new THREE.CylinderGeometry(0.16, 0.16, 7, 32), arteryMat, (m) => {
    m.rotation.z = Math.PI / 2;
    m.position.y = -1.05;
    m.castShadow = false;
  });
  // the light cones from the LEDs into the skin and back to the photodiodes
  const beamMat = new THREE.MeshBasicMaterial({color: '#2bff7a', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide});
  const beam = add(root, new THREE.ConeGeometry(0.75, 0.75, 48, 1, true), beamMat, (m) => {
    m.position.y = -0.73;
    m.castShadow = false;
  });
  // the charger puck under the watch (charge mode)
  const puck = new THREE.Group();
  root.add(puck);
  const puckMat = new THREE.MeshStandardMaterial({color: '#cfd5db', roughness: 0.5, metalness: 0.1, transparent: true, opacity: 0});
  add(puck, lathe([[0.001, -0.55], [1.4, -0.55], [1.5, -0.5], [1.5, -0.42], [1.3, -0.37], [0.001, -0.37]], 64), puckMat);
  add(puck, new THREE.CylinderGeometry(0.06, 0.06, 2.4, 12), puckMat, (m) => {
    m.rotation.z = Math.PI / 2;
    m.position.set(2.6, -0.48, 0);
  });
  const fieldMat = new THREE.MeshBasicMaterial({color: '#ffb066', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide});
  const fields = [0, 1, 2].map(() => add(puck, new THREE.TorusGeometry(0.9, 0.012, 6, 96), fieldMat, (m) => (m.rotation.x = Math.PI / 2)));

  // assembled and exploded heights of each layer
  const EXP = {back: -2.9, coil: -2.05, battery: -1.15, case: 0, board: 0.8, display: 1.5, glass: 2.1, bezel: 2.8, straps: 0};

  const anchors = {
    bezel: () => new V3(-1.6, 1.05 + EXP.bezel * st.e, 1.6),
    magnet: () => new V3(2.04 * Math.sin(-0.2), 0.94 + EXP.bezel * st.e, 2.04 * Math.cos(-0.2)),
    hall: () => new V3(0.15, 0.84, 2.04),
    glass: () => new V3(-1.2, 1.1 + EXP.glass * st.e, -1.0),
    display: () => new V3(1.1, 1.0 + EXP.display * st.e, -0.6),
    soc: () => new V3(-0.2, 0.8 + EXP.board * st.e, 0.1),
    battery: () => new V3(1.45, 0.4 + EXP.battery * st.e, 0.2),
    coil: () => new V3(-1.0, 0.12 + EXP.coil * st.e, 0.6),
    sensor: () => new V3(0, -0.34 + EXP.back * st.e, 0.25),
    keys: () => new V3(2.42 * Math.sin(60 * D2R), 0.42, 2.42 * Math.cos(60 * D2R)),
    artery: () => new V3(1.6, -1.05, 0),
  };
  const st = {e: 0};

  // s: {bezel (deg), explode, xray, section, mode weights heart/charge, glow (ppg blood), coilGlow, soc tex draw fn}
  const update = (s) => {
    st.e = s.explode;
    for (const [k, g] of Object.entries(L)) g.position.y = EXP[k] * s.explode;
    bezelSpin.rotation.y = -s.bezel * D2R;
    L.straps.visible = s.explode < 0.6 && s.strap > 0.02;
    L.straps.scale.setScalar(Math.max(0.001, s.strap));
    for (const m of mats) {
      const x = m.userData.xray ? s.xray : 0;
      m.transparent = x > 0.01;
      m.opacity = 1 - 0.85 * x;
      m.depthWrite = x < 0.5;
    }
    clip.constant = s.section > 0.001 ? 0.0 + (1 - s.section) * 6 : 50;
    // heart rate: skin, artery pulsing with the blood volume, LEDs and the light cone
    const h = s.heart;
    skinMat.opacity = 0.32 * h * (1 - s.explode);
    arteryMat.opacity = 0.9 * h * (1 - s.explode);
    arteryMat.emissiveIntensity = 0.5 * s.blood * h;
    artery.scale.set(1, 1, 1);
    artery.scale.x = 1 + 0.35 * s.blood;
    artery.scale.z = 1 + 0.35 * s.blood;
    wrist.visible = h > 0.01 && s.explode < 0.95;
    beamMat.opacity = h * (0.12 + 0.12 * (1 - s.blood)) * (1 - s.explode);
    beam.visible = beamMat.opacity > 0.005;
    leds.forEach((l, i) => {
      const on = i < 2 ? h : i === 2 ? h * (s.spo2 ?? 0) : h * (s.spo2 ?? 0);
      l.material.color.copy(l.userData.col).multiplyScalar(0.15 + 1.6 * on);
    });
    pdMat.emissiveIntensity = h * (0.4 + 0.8 * (1 - s.blood));
    // charging: coil glow, field rings rising out of the puck
    const c = s.charge;
    copper.emissiveIntensity = c * (0.25 + 0.2 * Math.sin(s.t * 6));
    puckMat.opacity = c * (1 - s.explode * 0.7);
    puck.visible = c > 0.01;
    puck.position.y = EXP.back * s.explode - 0.0;
    fields.forEach((f, i) => {
      const u = (s.t * 0.8 + i / 3) % 1;
      f.position.y = -0.37 + u * (0.5 - EXP.back * s.explode * 0.0);
      f.scale.setScalar(0.7 + 0.6 * u);
      fieldMat.opacity = c * 0.35;
    });
    // Hall sensors light with their field strength
    hallMat.emissiveIntensity = s.hallGlow ?? 0;
  };
  return {root, update, screenCanvas, screenTex, anchors, soc, halls, clip, L};
}
