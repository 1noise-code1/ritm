/* 3D-сцена «Ритма»: ноутбук и телефон, живые iframe через CSS3D, свет в стиле студии. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CSS3DRenderer, CSS3DObject } from 'three/addons/renderers/CSS3DRenderer.js';
import { drawPoster } from './posters.js';

const PI = Math.PI;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const sm = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

function rrShape(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -PI / 2, 0);
  s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, PI / 2);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, PI / 2, PI);
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, PI, PI * 1.5);
  return s;
}
function rrGeo(w, h, r) {            // скруглённый прямоугольник с UV 0..1
  const g = new THREE.ShapeGeometry(rrShape(w, h, r), 10), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
  return g;
}
function slab(w, h, depth, r, bv, segs = 4) {   // плита со скруглёнными углами и фаской по кромке; толщина вдоль z, центр в нуле
  const g = new THREE.ExtrudeGeometry(rrShape(w - 2 * bv, h - 2 * bv, Math.max(0.004, r - bv)), {
    depth: depth - 2 * bv, bevelEnabled: true, bevelThickness: bv, bevelSize: bv, bevelOffset: 0, bevelSegments: segs, curveSegments: 14
  });
  g.translate(0, 0, -(depth - 2 * bv) / 2); return g;
}
function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

/* ---------- клавиатура: карта цвета и рельефа ---------- */
function keyboardMaps() {
  const PX = 600, W = Math.round(2.7 * PX), H = Math.round(1.0 * PX);
  const col = mkCanvas(W, H), bump = mkCanvas(W, H), cc = col.getContext('2d'), bc = bump.getContext('2d');
  cc.fillStyle = '#0b0c0e'; cc.fillRect(0, 0, W, H);
  bc.fillStyle = '#000'; bc.fillRect(0, 0, W, H);
  const rows = [
    { h: 0.5, k: ['esc', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12', '\u23fb'].map((t) => [t, 1]) },
    { h: 1, k: [...'`1234567890-='].map((t) => [t, 1]).concat([['delete', 2]]) },
    { h: 1, k: [['tab', 1.5]].concat([...'ЙЦУКЕНГШЩЗХЪ'].map((t) => [t, 1]), [['\\', 1.5]]) },
    { h: 1, k: [['caps', 1.75]].concat([...'ФЫВАПРОЛДЖЭ'].map((t) => [t, 1]), [['return', 2.25]]) },
    { h: 1, k: [['shift', 2.25]].concat([...'ЯЧСМИТЬБЮ.'].map((t) => [t, 1]), [['shift', 2.75]]) },
    { h: 1, k: [['fn', 1], ['ctrl', 1], ['opt', 1], ['cmd', 1.25], ['', 5.5], ['cmd', 1.25], ['opt', 1], ['\u25c2', 1], ['\u25b4\u25be', 1], ['\u25b8', 1]] }
  ];
  const totalH = rows.reduce((s, r) => s + r.h, 0), gapY = 16, ux = (W - 44) / 15, uy = (H - 44 - gapY * 5) / totalH;
  let y = 22;
  rows.forEach((r) => {
    const sum = r.k.reduce((s, q) => s + q[1], 0); let x = 22;
    const kh = r.h * uy;
    r.k.forEach(([t, wk]) => {
      const kw = (wk / sum) * 15 * ux;
      cc.beginPath(); cc.roundRect(x + 5, y, kw - 10, kh, 10);
      cc.fillStyle = '#1b1d21'; cc.fill();
      bc.beginPath(); bc.roundRect(x + 5, y, kw - 10, kh, 10); bc.fillStyle = '#fff'; bc.fill();
      if (t) {
        cc.fillStyle = 'rgba(206,211,222,.5)'; cc.font = `500 ${Math.round(Math.min(26, kh * 0.3))}px Inter, system-ui, sans-serif`;
        cc.textBaseline = 'middle';
        if (wk > 1.2 || t.length > 1) { cc.textAlign = wk > 1.2 && t.length > 2 ? 'left' : 'center'; cc.font = `500 ${Math.round(kh * 0.17)}px Inter, system-ui, sans-serif`; cc.fillText(t, cc.textAlign === 'left' ? x + 18 : x + kw / 2, y + kh * (cc.textAlign === 'left' ? 0.74 : 0.5)); }
        else { cc.textAlign = 'center'; cc.fillText(t, x + kw / 2, y + kh / 2); }
      }
      x += kw;
    });
    y += kh + gapY;
  });
  const bump2 = mkCanvas(W, H), b2 = bump2.getContext('2d');
  if ('filter' in b2) b2.filter = 'blur(4px)';
  b2.drawImage(bump, 0, 0);
  const tex = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return { map: tex(col, true), bump: tex(bump2, false) };
}

function brushedTexture() {
  const c = mkCanvas(256, 256), x = c.getContext('2d'), im = x.createImageData(256, 256);
  for (let j = 0; j < 256; j++) {
    const line = 96 + Math.random() * 14 + (j % 41 === 0 ? 8 : 0);
    for (let i = 0; i < 256; i++) { const o = (j * 256 + i) * 4; im.data[o] = 0; im.data[o + 1] = line + Math.random() * 5; im.data[o + 2] = 255; im.data[o + 3] = 255; }
  }
  x.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 4); t.anisotropy = 8; return t;
}

function blobTexture(rgb, a) {
  const c = mkCanvas(128, 128), x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (let i = 0; i <= 10; i++) { const t = i / 10; g.addColorStop(t, `rgba(${rgb},${(a * Math.exp(-t * t * 4.5) * (1 - t * t * t)).toFixed(4)})`); }
  x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function markTexture() {
  const c = mkCanvas(256, 256), x = c.getContext('2d');
  x.strokeStyle = '#E0352A'; x.lineWidth = 22; x.lineCap = x.lineJoin = 'round';
  x.beginPath(); x.moveTo(40, 150); x.lineTo(84, 150); x.lineTo(114, 62); x.lineTo(156, 190); x.lineTo(186, 106); x.lineTo(216, 106); x.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

const GLARE = {
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `varying vec2 vUv; uniform float uShift;
    void main(){
      float d = vUv.x * 0.78 + vUv.y * 0.62;
      float band = exp(-pow((d - uShift) * 5.0, 2.0)) * 0.55 + exp(-pow((d - uShift - 0.22) * 14.0, 2.0)) * 0.22;
      float sheen = smoothstep(0.0, 1.0, vUv.y) * 0.18 * (1.0 - vUv.x * 0.6);
      float ag = (band + sheen) * 0.085;
      vec2 e = abs(vUv - 0.5) * 2.0;
      float av = pow(max(e.x, e.y), 5.0) * 0.30;
      float a = ag + av;
      gl_FragColor = vec4(vec3(ag / max(a, 0.0001)), a);
    }`
};

export async function start(o) {
  const { canvas, cssHost, lite, reduce, noadapt, getState, urls, onReady } = o;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  if (!renderer.getContext()) throw new Error('no context');
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.setClearColor(0x000000, 0);
  if (!lite) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; }

  const FOV = lite ? 36 : 24, HALF = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 80);

  /* ---------- студийный свет (PMREM) ---------- */
  const pm = new THREE.PMREMGenerator(renderer), envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x0a0a0b);
  const box = (w, h, x, y, z, k, tint) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(tint || 0xffffff).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); envScene.add(m);
  };
  box(4.2, 15, -8, 3, 5, 22);            // левый большой софтбокс
  box(3.4, 15, 8.5, 3, 4, 18);           // правый софтбокс
  box(13, 7, 0, 11, 2, 7);               // верхний большой бокс
  box(1.2, 14, 5, 1, -9, 6, 0xcfe0ff);   // холодная контровая полоса
  box(1.2, 14, -5, 1, -9, 5, 0xcfe0ff);
  box(12, 1.4, 0, -7, 4, 0.5);
  box(3, 14, -4, 1, 9, 1, 0x000000);     // чёрные флаги дают краю металла контраст
  box(3, 14, 5.5, 1, 9, 1, 0x000000);
  scene.environment = pm.fromScene(envScene, 0.02).texture;
  scene.environmentIntensity = 1.0;
  envScene.traverse((x) => { x.geometry?.dispose(); x.material?.dispose(); });
  pm.dispose();

  const key = new THREE.DirectionalLight(0xffffff, 0.9); key.position.set(-3.5, 6.5, 5.5);
  if (!lite) { key.castShadow = true; key.shadow.mapSize.set(1024, 1024); const sc = key.shadow.camera; sc.left = -5; sc.right = 5; sc.top = 5; sc.bottom = -5; sc.near = 1; sc.far = 20; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; key.shadow.radius = 4; }
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xa9c4ff, 2.0); rim.position.set(4.5, 2.6, -5); scene.add(rim);

  /* ---------- материалы ---------- */
  const brush = brushedTexture();
  const alu = new THREE.MeshPhysicalMaterial({ color: 0xb8bbc0, metalness: 1, roughness: 1, roughnessMap: brush, clearcoat: 0.06, clearcoatRoughness: 0.5 });
  const aluDark = new THREE.MeshPhysicalMaterial({ color: 0x6a6e76, metalness: 1, roughness: 1, roughnessMap: brush, clearcoat: 0.1 });
  const glassBlack = new THREE.MeshPhysicalMaterial({ color: 0x050608, metalness: 0, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.04 });
  const titan = new THREE.MeshPhysicalMaterial({ color: 0x8d8a85, metalness: 1, roughness: 0.34, clearcoat: 0.25, clearcoatRoughness: 0.4 });
  const backGlass = new THREE.MeshPhysicalMaterial({ color: 0x1c1d20, metalness: 0.1, roughness: 0.5, clearcoat: 0.4, clearcoatRoughness: 0.3 });
  const holeMat = new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0, blending: THREE.NoBlending, depthWrite: true });
  const mesh = (g, m, shadow = true) => { const x = new THREE.Mesh(g, m); x.castShadow = shadow && !lite; x.receiveShadow = !lite; return x; };
  const SEG = lite ? 3 : 5;

  const world = new THREE.Group(); scene.add(world);

  /* ---------- ноутбук ---------- */
  const lap = new THREE.Group(); world.add(lap);
  const LW = 3.1, LD = 2.15, BH = 0.075, DW = 2.96, DH = 1.85;
  const base = mesh(slab(LW, LD, BH, 0.12, 0.022), alu); base.rotation.x = PI / 2; base.position.y = BH / 2; lap.add(base);
  const km = keyboardMaps();
  const kbd = mesh(new THREE.PlaneGeometry(2.7, 1.0), new THREE.MeshStandardMaterial({ map: km.map, bumpMap: km.bump, bumpScale: 1.3, roughness: 0.6, metalness: 0.05 }), false);
  kbd.rotation.x = -PI / 2; kbd.position.set(0, BH + 0.0015, -0.47); kbd.receiveShadow = false; lap.add(kbd);
  const tp = mesh(new RoundedBoxGeometry(1.5, 0.004, 0.8, 3, 0.02), new THREE.MeshPhysicalMaterial({ color: 0xa9adb3, metalness: 1, roughness: 0.3, clearcoat: 0.1 }), false);
  tp.position.set(0, BH + 0.001, 0.58); lap.add(tp);
  const hinge = mesh(new THREE.CylinderGeometry(0.026, 0.026, 2.5, 20), aluDark, false); hinge.rotation.z = PI / 2; hinge.position.set(0, BH + 0.012, -LD / 2 + 0.03); lap.add(hinge);

  const lidPivot = new THREE.Group(); lidPivot.position.set(0, BH + 0.014, -LD / 2 + 0.05); lap.add(lidPivot);
  const LH = 1.98, LT = 0.046, LY = 0.03;
  const lid = mesh(slab(LW, LH, LT, 0.1, 0.014), alu); lid.position.y = LH / 2 + LY; lidPivot.add(lid);
  const lidFront = LT / 2;
  const bez = new THREE.Mesh(rrGeo(LW - 0.014, LH - 0.014, 0.088), glassBlack); bez.position.set(0, LH / 2 + LY, lidFront + 0.0006); lidPivot.add(bez);
  const SCY = LY + 0.062 + DH / 2;
  const lapScreen = new THREE.Group(); lapScreen.position.set(0, SCY, lidFront + 0.0016); lidPivot.add(lapScreen);
  const cam1 = new THREE.Mesh(new THREE.CircleGeometry(0.012, 16), new THREE.MeshBasicMaterial({ color: 0x1a1d22 })); cam1.position.set(0, LY + LH - 0.031, lidFront + 0.0016); lidPivot.add(cam1);
  const logo = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4), new THREE.MeshStandardMaterial({ map: markTexture(), transparent: true, metalness: 0.4, roughness: 0.35, emissive: 0xE0352A, emissiveIntensity: 0.1 }));
  logo.rotation.y = PI; logo.position.set(0, LY + LH / 2, -lidFront - 0.0012); lidPivot.add(logo);
  const ring = (w, h, r, c) => { const m = new THREE.Mesh(rrGeo(w + 0.008, h + 0.008, r + 0.004), new THREE.MeshBasicMaterial({ color: c, toneMapped: false })); m.position.z = -0.0003; m.renderOrder = 0; return m; };
  lapScreen.add(ring(DW, DH, 0.014, 0x2b2d32));
  const lapHole = new THREE.Mesh(rrGeo(DW, DH, 0.014), holeMat); lapHole.renderOrder = 1; lapScreen.add(lapHole);
  const glareMat = () => new THREE.ShaderMaterial({ ...GLARE, uniforms: { uShift: { value: 0.5 } }, transparent: true, depthWrite: false, toneMapped: false });
  const lapGlareMat = glareMat();
  const lapGlare = new THREE.Mesh(rrGeo(DW, DH, 0.014), lapGlareMat); lapGlare.position.z = 0.0012; lapGlare.renderOrder = 3; lapScreen.add(lapGlare);

  lap.position.set(-0.45, 0.006, -0.25); lap.rotation.y = 0.0;

  /* ---------- телефон: тонкие рамки, титановая кромка, динамический остров ---------- */
  const ph = new THREE.Group(); world.add(ph);
  const PW = 0.74, BZ = 0.0185, SW = PW - 2 * BZ, SH = SW * 844 / 390, PH = SH + 2 * BZ, PT = 0.074, PR = PW * 0.13;
  const phBody = mesh(slab(PW, PH, PT, PR, 0.01), titan); ph.add(phBody);
  const phBack = new THREE.Mesh(rrGeo(PW - 0.016, PH - 0.016, PR - 0.008), backGlass); phBack.rotation.y = PI; phBack.position.z = -PT / 2 - 0.0008; ph.add(phBack);
  const island = mesh(new RoundedBoxGeometry(0.3, 0.3, 0.02, 3, 0.07), glassBlack, false); island.position.set(0.15, PH / 2 - 0.17, -PT / 2 - 0.0105); ph.add(island);
  [[0.07, PH / 2 - 0.095], [0.07, PH / 2 - 0.245], [0.22, PH / 2 - 0.17]].forEach(([x, y]) => {
    const rg = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.016, 28), aluDark, false); rg.rotation.x = PI / 2; rg.position.set(x, y, -PT / 2 - 0.024); ph.add(rg);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.037, 0.018, 28), new THREE.MeshPhysicalMaterial({ color: 0x07090d, roughness: 0.04, metalness: 0.6, clearcoat: 1 })); lens.rotation.x = PI / 2; lens.position.set(x, y, -PT / 2 - 0.025); ph.add(lens);
  });
  [[-1, 0.3, 0.09], [-1, 0.17, 0.09], [-1, 0.45, 0.04], [1, 0.27, 0.17]].forEach(([sd, y, h]) => { const b = mesh(new RoundedBoxGeometry(0.008, h, 0.022, 2, 0.003), titan, false); b.position.set(sd * (PW / 2 + 0.0005), y, 0); ph.add(b); });
  const phGlass = new THREE.Mesh(rrGeo(PW - 0.012, PH - 0.012, PR - 0.006), glassBlack); phGlass.position.z = PT / 2 + 0.0006; ph.add(phGlass);
  const phScreen = new THREE.Group(); phScreen.position.z = PT / 2 + 0.0016; ph.add(phScreen);
  const SR = PR - BZ;
  phScreen.add(ring(SW, SH, SR, 0x14151a));
  const phHole = new THREE.Mesh(rrGeo(SW, SH, SR), holeMat); phHole.renderOrder = 1; phScreen.add(phHole);
  const pill = new THREE.Mesh(rrGeo(0.2, 0.058, 0.029), new THREE.MeshBasicMaterial({ color: 0x000000 })); pill.position.set(0, SH / 2 - 0.044, 0.0008); phScreen.add(pill);
  const phGlareMat = glareMat();
  const phGlare = new THREE.Mesh(rrGeo(SW, SH, SR), phGlareMat); phGlare.position.z = 0.0012; phGlare.renderOrder = 3; phScreen.add(phGlare);
  ph.position.set(2.6, 0.8, 1.45);
  const PH_TILT = 0.16;

  /* ---------- экраны: iframe (десктоп) или постеры (лёгкий режим) ---------- */
  let cssR = null, frames = [];
  if (!lite) {
    cssR = new CSS3DRenderer({ element: cssHost });
    const mk = (src, w, h, rad, title) => {
      const el = document.createElement('div'); el.className = 'cssobj'; el.style.cssText = `width:${w}px;height:${h}px;border-radius:${rad}px;overflow:hidden;background:#0E0F13`;
      const f = document.createElement('iframe'); f.src = src; f.title = title; f.setAttribute('loading', 'eager'); f.allow = 'clipboard-write';
      f.style.cssText = `width:${w}px;height:${h}px;border:0;display:block;background:#0E0F13`;
      el.appendChild(f); return new CSS3DObject(el);
    };
    const a = mk(urls.crm, 1280, 800, 6, 'CRM «Ритм»'); a.scale.setScalar(DW / 1280); lapScreen.add(a);
    const b = mk(urls.app, 390, 844, Math.round(SR / (SW / 390)), 'Mini App «Ритм»'); b.scale.setScalar(SW / 390); phScreen.add(b);
    frames = [{ obj: a, grp: lapScreen }, { obj: b, grp: phScreen }];
  } else {
    const tex = (kind, w, h) => { const t = new THREE.CanvasTexture(drawPoster(kind, w, h)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
    const m1 = new THREE.Mesh(rrGeo(DW, DH, 0.014), new THREE.MeshBasicMaterial({ map: tex('crm', 1024, 640), toneMapped: false })); m1.position.z = 0.0004; lapScreen.add(m1);
    const m2 = new THREE.Mesh(rrGeo(SW, SH, SR), new THREE.MeshBasicMaterial({ map: tex('app', 390, 844), toneMapped: false })); m2.position.z = 0.0004; phScreen.add(m2);
    lapHole.visible = phHole.visible = false;
  }

  /* ---------- пол: мягкая контактная тень на бумаге ---------- */
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.55, color: 0x000000 }));
  floor.rotation.x = -PI / 2; floor.receiveShadow = true; floor.renderOrder = -1; if (!lite) scene.add(floor);
  const blobMat = new THREE.MeshBasicMaterial({ map: blobTexture('0,0,0', 0.7), transparent: true, depthWrite: false });
  const lapBlob = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 4.2), blobMat); lapBlob.rotation.x = -PI / 2; lapBlob.position.set(-0.45, 0.003, -0.15); lapBlob.renderOrder = -1; scene.add(lapBlob);
  const phBlob = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), blobMat); phBlob.rotation.x = -PI / 2; phBlob.position.set(2.6, 0.003, 1.5); phBlob.renderOrder = -1; scene.add(phBlob);

  /* ---------- ключевые кадры ---------- */
  lap.updateMatrixWorld(true);
  const YAW0 = -0.25, LID_OPEN = -0.3;                   // наклон крышки назад (рад), 0 = вертикально
  lidPivot.rotation.x = LID_OPEN; world.updateMatrixWorld(true);
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  function aim(grp, dist, az, el, up = 0) {   // точка перед экраном: вдоль нормали, со сдвигом по азимуту и высоте
    const c = grp.getWorldPosition(new THREE.Vector3()), n = V(0, 0, 1).applyQuaternion(grp.getWorldQuaternion(new THREE.Quaternion()));
    n.applyAxisAngle(V(0, 1, 0), az); const r = V().crossVectors(V(0, 1, 0), n).normalize(); n.applyAxisAngle(r, -el);
    return { pos: c.clone().addScaledVector(n, dist), target: c.clone().add(V(0, up, 0)) };
  }
  ph.rotation.set(-PH_TILT, YAW0, 0, 'YXZ'); ph.updateMatrixWorld(true);
  const kPhone = aim(phScreen, 4.1, 0.42, 0.03);
  const KEYS = [
    { pos: V(3.8, 2.8, 14.2), target: V(0.75, 0.7, -0.2), pan: [0.2, -0.02], yaw: YAW0 },                    // 09:00 hero
    { ...kPhone, pan: [0.22, 0.0], yaw: YAW0 },                                                              // 09:58 телефон
    { pos: V(1.8, 2.4, 16.4), target: V(0.55, 0.8, 0.3), pan: [-0.2, -0.02], yaw: YAW0 },                       // 10:02 ноутбук + телефон
    { pos: V(0.8, 1.8, 9.6), target: V(0.8, 0.85, -0.2), pan: [0, 0.07], yaw: -0.12 }                        // возьмите управление
  ];
  const kp = lite ? [
    { pos: V(3.2, 3.4, 17.4), target: V(0.65, 0.7, -0.2), pan: [0, 0.27], yaw: YAW0 },
    { ...aim(phScreen, 4.4, 0.1, 0.02), pan: [0, 0.0], yaw: YAW0 },
    { pos: V(1.0, 2.3, 19.5), target: V(0.7, 0.8, 0.3), pan: [0, 0.1], yaw: YAW0 },
    { pos: V(0.8, 1.7, 15.5), target: V(0.8, 0.85, -0.2), pan: [0, -0.1], yaw: -0.12 }
  ] : KEYS;
  ph.position.y = PH / 2 * Math.cos(PH_TILT) + 0.01;

  /* ---------- размеры, качество ---------- */
  const dprCap = Math.min(window.devicePixelRatio || 1, lite ? 1.5 : 1.75);
  const dprList = [dprCap]; [1.5, 1.25, 1].forEach((d) => { if (d < dprCap - 0.01) dprList.push(d); }); if (dprList[dprList.length - 1] !== 1) dprList.push(1);
  let dprStep = 0, W = 1, H = 1, aspect = 1;
  function resize() {
    W = innerWidth; H = innerHeight; aspect = W / H;
    camera.aspect = aspect; camera.updateProjectionMatrix();
    renderer.setPixelRatio(dprList[dprStep]); renderer.setSize(W, H, false);
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    cssR?.setSize(W, H);
  }
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(resize, 100); });
  resize();

  /* ---------- цикл ---------- */
  const mouse = { x: 0, y: 0, cx: 0, cy: 0 };
  addEventListener('pointermove', (e) => { mouse.x = e.clientX / innerWidth - 0.5; mouse.y = e.clientY / innerHeight - 0.5; }, { passive: true });
  const pa = V(), pos = V(), tgt = V(), right = V(), upv = V(), tmp = V(), tmp2 = V();
  let uCur = 0, last = performance.now(), intro = reduce ? 1 : 0, time = 0, yawCur = -0.25, ms = 16, frames_ = 0, accW = 0, accN = 0, ready = false;
  const adapt = !noadapt;

  function frame(now) {
    requestAnimationFrame(frame);
    const st = getState(), raw = Math.max(0.001, (now - last) / 1000), dt = Math.min(0.1, raw); last = now; time += dt;
    if (st.vis < 0.01 || document.hidden) return;

    const target = st.u;
    uCur += (target - uCur) * (1 - Math.exp(-dt * (reduce ? 30 : 3.4)));
    if (Math.abs(target - uCur) < 0.0004) uCur = target;
    if (intro < 1) intro = Math.min(1, intro + dt / 1.9);
    const i0 = Math.min(KEYS.length - 2, Math.floor(uCur)), t = uCur - i0, A = kp[i0], B = kp[i0 + 1];
    pos.lerpVectors(A.pos, B.pos, t); tgt.lerpVectors(A.target, B.target, t);
    // на узких экранах отъезжаем, чтобы влезла ширина
    const kfit = lite ? 1 : Math.max(1, 1.55 / aspect);
    if (kfit > 1) { tmp.copy(pos).sub(tgt).multiplyScalar(kfit); pos.copy(tgt).add(tmp); }
    const panX = A.pan[0] + (B.pan[0] - A.pan[0]) * t, panY = A.pan[1] + (B.pan[1] - A.pan[1]) * t;
    const ph_ = 2 * pos.distanceTo(tgt) * HALF;
    mouse.cx += (mouse.x - mouse.cx) * (1 - Math.exp(-dt * 3)); mouse.cy += (mouse.y - mouse.cy) * (1 - Math.exp(-dt * 3));
    const par = reduce || lite || st.live ? 0 : (uCur < 1 ? 0.55 : 0.18);
    camera.position.copy(pos); camera.up.set(0, 1, 0); camera.lookAt(tgt); camera.updateMatrixWorld();
    right.setFromMatrixColumn(camera.matrixWorld, 0); upv.setFromMatrixColumn(camera.matrixWorld, 1);
    const sx = -panX * aspect * ph_ + mouse.cx * par * 1.1, sy = panY * ph_ - mouse.cy * par * 0.5;
    camera.position.addScaledVector(right, sx).addScaledVector(upv, sy);
    camera.lookAt(tmp2.copy(tgt).addScaledVector(right, sx).addScaledVector(upv, sy));
    camera.updateMatrixWorld();

    // позы моделей
    const open = 1 - Math.pow(1 - intro, 3);
    lidPivot.rotation.x = -1.5 + (LID_OPEN + 1.5) * open + (reduce ? 0 : Math.sin(time * 0.8) * 0.004 * open);
    const yawT = A.yaw + (B.yaw - A.yaw) * t; yawCur += (yawT - yawCur) * (1 - Math.exp(-dt * 4));
    ph.rotation.set(-PH_TILT, yawCur, 0, 'YXZ');
    ph.position.y = PH / 2 * Math.cos(PH_TILT) + 0.01 + (reduce || st.live ? 0 : Math.sin(time * 1.1) * 0.012);
    world.updateMatrixWorld(true);

    // блик зависит от угла обзора
    const sh = (g, m) => { const n = tmp.set(0, 0, 1).applyQuaternion(g.getWorldQuaternion(new THREE.Quaternion())); const d = tmp2.copy(camera.position).sub(g.getWorldPosition(new THREE.Vector3())).normalize(); const az = Math.atan2(d.x, d.z) - Math.atan2(n.x, n.z); m.uniforms.uShift.value = 0.55 + az * 0.9 + (reduce ? 0 : Math.sin(time * 0.5) * 0.03); };
    sh(lapScreen, lapGlareMat); sh(phScreen, phGlareMat);

    // скрываем iframe, когда экран смотрит от камеры
    for (const f of frames) {
      const n = tmp.set(0, 0, 1).applyQuaternion(f.grp.getWorldQuaternion(new THREE.Quaternion()));
      const d = tmp2.copy(camera.position).sub(f.grp.getWorldPosition(new THREE.Vector3()));
      f.obj.element.style.visibility = n.dot(d) > 0 ? 'visible' : 'hidden';
    }

    renderer.render(scene, camera); cssR?.render(scene, camera);
    if (o.onProject) {
      const pr = (g, x, y) => { pa.set(x, y, 0); g.localToWorld(pa); pa.project(camera); return [(pa.x * 0.5 + 0.5) * W, (-pa.y * 0.5 + 0.5) * H]; };
      o.onProject(pr(phScreen, -SW / 2 + 0.01, 0.28), pr(lapScreen, DW / 2 - 0.03, 0.3));
    }
    if (!ready) { ready = true; onReady?.(); }

    // адаптивное качество
    frames_++; ms += (dt * 1000 - ms) * 0.08;
    if (adapt && frames_ > 90) { accW += raw; accN++; if (accN >= 45) { const avg = accW / accN * 1000; accW = accN = 0; if (avg > 30 && dprStep < dprList.length - 1) { dprStep++; resize(); } } }
  }
  requestAnimationFrame(frame);
  return { renderer, camera };
}
