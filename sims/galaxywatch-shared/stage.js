// The watch's stage: a pale cool studio, a soft key light with shadows on a catcher under the straps, a PMREM room
// for the steel to reflect. frame(state, cam) poses the watch, redraws its screen and draws one frame.
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {drawScreen} from './screen.js';
import {buildWatch} from './watch.js';

const V3 = THREE.Vector3;
export const COL = {bg: '#e8ebee', shadow: '#4a5868'};

export function createWatchStage({canvas}) {
  const renderer = new THREE.WebGLRenderer({canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance'});
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.localClippingEnabled = true;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(COL.bg);
  scene.fog = new THREE.Fog(COL.bg, 30, 60);
  const camera = new THREE.PerspectiveCamera(26, 16 / 9, 0.1, 200);

  {
    // a lit studio room for the steel to reflect: softboxes overhead and at the sides, a darker floor
    const room = new RoomEnvironment();
    const strip = (w, h, pos, k) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({color: new THREE.Color(1, 1, 1).multiplyScalar(k), side: THREE.DoubleSide}));
      m.position.copy(pos);
      m.lookAt(0, 0, 0);
      room.add(m);
    };
    strip(1.2, 9, new V3(-6, 2, 3), 9);
    strip(1.2, 9, new V3(6, 3, -2), 6);
    strip(8, 0.8, new V3(0, 7, 4), 7);
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(room, 0.02).texture;
    scene.environmentIntensity = 0.85;
    pm.dispose();
  }
  const sun = new THREE.DirectionalLight('#ffffff', 2.4);
  sun.position.set(-4, 12, 6);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30});
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 6;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight('#ffffff', '#b9c2cc', 0.7));

  const shade = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({color: COL.shadow, opacity: 0.22, polygonOffset: true, polygonOffsetFactor: -4}));
  shade.rotation.x = -Math.PI / 2;
  shade.position.y = -4.6;
  shade.receiveShadow = true;
  scene.add(shade);

  const watch = buildWatch();
  scene.add(watch.root);

  const size = {w: 1600, h: 900};
  const resize = (w, h, pr) => {
    size.w = w;
    size.h = h;
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  // st: the watch state (see watch.update) plus the screen state; cam: {tx, ty, tz, az, el, d} in radians and cm
  const frame = (st, cam) => {
    watch.update(st);
    drawScreen(watch.screenCanvas, st);
    watch.screenTex.needsUpdate = true;
    camera.position.set(cam.tx + cam.d * Math.cos(cam.el) * Math.sin(cam.az), cam.ty + cam.d * Math.sin(cam.el), cam.tz + cam.d * Math.cos(cam.el) * Math.cos(cam.az));
    camera.lookAt(cam.tx, cam.ty, cam.tz);
    camera.updateMatrixWorld();
    renderer.render(scene, camera);
  };
  const pv = new V3();
  const project = (p) => {
    pv.copy(p).project(camera);
    if (pv.z > 1) return null;
    return [(pv.x * 0.5 + 0.5) * size.w, (-pv.y * 0.5 + 0.5) * size.h];
  };
  const setQuality = ({shadow}) => {
    if (shadow) {
      sun.shadow.mapSize.set(shadow, shadow);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
  };
  return {renderer, scene, camera, watch, resize, frame, project, size, setQuality};
}
