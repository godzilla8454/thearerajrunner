// ARERAJ RUNNER — original low-poly models built procedurally with Three.js primitives.
// No copied Subway Surfers / real-world copyrighted assets. Vehicles, Godzilla,
// the Someshwarnath Mandir complex and power-ups are all original constructions.
import * as THREE from 'three';

// ---------------------------------------------------------------- helpers
// Perf: materials AND geometries are cached/shared. Pooled vehicles, coins and
// barriers reuse identical dimensions constantly — sharing one BufferGeometry
// per size cuts GPU buffers, allocation/GC churn and first-render hitches.
const MAT = {};
function mat(color, opts = {}) {
  const rough = opts.roughness ?? 0.85, metal = opts.metalness ?? 0.0;
  const key = color + '|' + rough + '|' + metal + '|' + (opts.emissive || 0) + '|' + (opts.emissiveIntensity ?? 0.6) + '|' + (opts.flat ? 1 : 0);
  if (!MAT[key]) MAT[key] = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...(opts.emissive ? { emissive: opts.emissive, emissiveIntensity: opts.emissiveIntensity ?? 0.6 } : {}), ...(opts.flat ? { flatShading: true } : {}) });
  return MAT[key];
}
const GEO = new Map();
function cachedGeo(key, maker) {
  let g = GEO.get(key);
  if (!g) { g = maker(); GEO.set(key, g); }
  return g;
}
function box(parent, w, h, d, color, x = 0, y = 0, z = 0, opts = {}) {
  const geo = cachedGeo('b' + w + ',' + h + ',' + d, () => new THREE.BoxGeometry(w, h, d));
  const m = new THREE.Mesh(geo, opts.material || mat(color, opts));
  m.position.set(x, y, z); if (opts.rx) m.rotation.x = opts.rx; if (opts.ry) m.rotation.y = opts.ry; if (opts.rz) m.rotation.z = opts.rz;
  m.castShadow = opts.cast !== false; m.receiveShadow = true;
  parent.add(m); return m;
}
function cyl(parent, r1, r2, h, color, x = 0, y = 0, z = 0, opts = {}) {
  const seg = opts.seg || 14;
  const geo = cachedGeo('c' + r1 + ',' + r2 + ',' + h + ',' + seg, () => new THREE.CylinderGeometry(r1, r2, h, seg));
  const m = new THREE.Mesh(geo, opts.material || mat(color, opts));
  m.position.set(x, y, z); if (opts.rx) m.rotation.x = opts.rx; if (opts.ry) m.rotation.y = opts.ry; if (opts.rz) m.rotation.z = opts.rz;
  m.castShadow = opts.cast !== false; m.receiveShadow = true;
  parent.add(m); return m;
}
function sph(parent, r, color, x = 0, y = 0, z = 0, opts = {}) {
  const seg = opts.seg || 16, seg2 = opts.seg2 || 12;
  const geo = cachedGeo('s' + r + ',' + seg + ',' + seg2, () => new THREE.SphereGeometry(r, seg, seg2));
  const m = new THREE.Mesh(geo, opts.material || mat(color, opts));
  m.position.set(x, y, z); if (opts.scale) m.scale.set(...opts.scale);
  m.castShadow = opts.cast !== false; m.receiveShadow = true;
  parent.add(m); return m;
}

/**
 * Freeze the LOCAL matrices of a group's static descendants.
 * Only the group itself animates from then on, so the renderer skips composing
 * hundreds of local matrices every frame (they're baked once). Animated child
 * meshes can be excluded via the `except` Set. Used for vehicles, barriers,
 * coins, power-ups, temple and environment segments.
 */
export function freezeStatic(root, except = null) {
  root.traverse(o => {
    if (o.isMesh && (!except || !except.has(o))) {
      o.matrixAutoUpdate = false;
      o.updateMatrix();
    }
  });
}

export function makeTextTexture(lines, { w = 512, h = 160, bg = '#ffffff', fg = '#222222', accent = null, fontPx = 52 } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  if (accent) { g.fillStyle = accent; g.fillRect(0, 0, w, 14); g.fillRect(0, h - 14, w, 14); }
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  const n = lines.length;
  lines.forEach((line, i) => {
    const size = n > 1 && i > 0 ? fontPx * 0.62 : fontPx;
    g.font = `bold ${size}px Arial, sans-serif`;
    g.fillText(line, w / 2, h * ((i + 1) / (n + 1)));
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
export function signPlane(parent, w, h, lines, opts, x, y, z, ry = 0) {
  const tex = makeTextTexture(lines, opts);
  const geo = cachedGeo('p' + w.toFixed(2) + ',' + h.toFixed(2), () => new THREE.PlaneGeometry(w, h));
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
  m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = false; m.receiveShadow = true;
  parent.add(m); return m;
}

// striped barrier texture (orange/white diagonal)
let _stripeTex = null;
export function stripeTexture() {
  if (_stripeTex) return _stripeTex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#f5f0e6'; g.fillRect(0, 0, 256, 64);
  g.fillStyle = '#e85d1f';
  for (let x = -64; x < 300; x += 64) { g.beginPath(); g.moveTo(x, 64); g.lineTo(x + 32, 0); g.lineTo(x + 64, 0); g.lineTo(x + 32, 64); g.fill(); }
  _stripeTex = new THREE.CanvasTexture(c); _stripeTex.wrapS = THREE.RepeatWrapping; _stripeTex.colorSpace = THREE.SRGBColorSpace;
  return _stripeTex;
}

// ---------------------------------------------------------------- GODZILLA
// Original stylised Godzilla: dark green-grey hide, cream belly plates,
// teal dorsal plates (faces the camera — he runs away from it), clawed limbs, long tail.
export function buildGodzilla() {
  const HIDE = 0x355e52, HIDE_D = 0x26473e, BELLY = 0xe8dcc0, PLATE = 0x63c9b2;
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);

  // torso (slightly tapered cylinder, squashed front-back) — broad, powerful build
  const torso = cyl(body, 0.43, 0.53, 0.95, HIDE, 0, 1.48, 0, { seg: 18 });
  torso.scale.z = 0.82;
  const hips = sph(body, 0.48, HIDE, 0, 1.06, 0.02, { scale: [1.08, 0.8, 0.85] });
  // belly plates (front = -Z, direction of travel)
  for (let i = 0; i < 4; i++) {
    const p = box(body, 0.52 - i * 0.03, 0.16, 0.10, BELLY, 0, 1.82 - i * 0.22, -0.34 + i * 0.02);
    p.rotation.x = 0.12;
  }
  // chest
  sph(body, 0.42, HIDE, 0, 1.78, -0.05, { scale: [1.05, 0.85, 0.8] });

  // head
  const head = new THREE.Group(); head.position.set(0, 2.02, -0.06); body.add(head);
  sph(head, 0.40, HIDE, 0, 0.08, -0.08, { scale: [0.95, 0.88, 1.15] });
  box(head, 0.52, 0.34, 0.52, HIDE, 0, -0.02, -0.48); // snout
  sph(head, 0.27, HIDE, 0, -0.02, -0.70, { scale: [1.05, 0.72, 0.7] });
  // jaw
  const jaw = new THREE.Group(); jaw.position.set(0, -0.16, -0.18); head.add(jaw);
  box(jaw, 0.44, 0.12, 0.52, HIDE_D, 0, -0.04, -0.28);
  // teeth (upper row visible from front/below snout)
  for (let i = -2; i <= 2; i++) {
    const t = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.11, 6), mat(0xffffff));
    t.position.set(i * 0.09, -0.22, -0.78); t.rotation.x = Math.PI; head.add(t);
  }
  // mouth line under the snout (reads clearly from the front/menu camera)
  box(head, 0.42, 0.05, 0.06, 0x1c2b26, 0, -0.175, -0.82, { cast: false });
  // nostrils
  sph(head, 0.045, 0x182420, -0.11, 0.08, -0.88, { cast: false });
  sph(head, 0.045, 0x182420, 0.11, 0.08, -0.88, { cast: false });
  // eyes + heavy brows
  [-1, 1].forEach(s => {
    sph(head, 0.085, 0xffffff, s * 0.24, 0.18, -0.42, { cast: false });
    sph(head, 0.045, 0x14100c, s * 0.25, 0.18, -0.49, { cast: false });
    const brow = box(head, 0.26, 0.08, 0.10, HIDE_D, s * 0.24, 0.30, -0.42);
    brow.rotation.z = -s * 0.28; brow.rotation.x = -0.25;
    // small head spikes
    const sp = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 6), mat(PLATE, { emissive: 0x2a7a68, emissiveIntensity: 0.35 }));
    sp.position.set(s * 0.16, 0.42, 0.18); sp.rotation.x = 0.5; sp.castShadow = true; head.add(sp);
  });
  sph(head, 0.08, PLATE, 0, 0.44, 0.26, { scale: [0.8, 1.3, 0.5] });

  // dorsal plates down the back (+Z side, toward camera)
  const dorsals = [];
  const platePos = [
    [0, 1.98, 0.30, 0.16], [0, 1.80, 0.40, 0.20], [0, 1.60, 0.46, 0.23],
    [0, 1.40, 0.50, 0.24], [0, 1.20, 0.52, 0.22], [0, 1.08, 0.48, 0.19],
  ];
  platePos.forEach(([x, y, z, s]) => {
    // Lower plates (near hips) stay a touch smaller/tucked so they clear the
    // ground when Godzilla leans back into a slide (measured bounding box).
    const big = y > 1.15;
    const p = new THREE.Mesh(new THREE.ConeGeometry(s * (big ? 1.35 : 1.1), s * (big ? 2.15 : 1.9), 4), mat(PLATE, { emissive: 0x2f8a74, emissiveIntensity: 0.5, flat: true }));
    p.position.set(x, y, z); p.scale.z = 0.38; p.rotation.x = 0.35; p.rotation.y = Math.PI / 4;
    p.castShadow = true; body.add(p); dorsals.push(p);
  });
  // shoulder spikes continuing the dorsal row
  [-1, 1].forEach(side => {
    const sp = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.34, 4), mat(PLATE, { emissive: 0x2f8a74, emissiveIntensity: 0.45, flat: true }));
    sp.position.set(side * 0.44, 1.96, 0.16); sp.scale.z = 0.4; sp.rotation.x = 0.45; sp.rotation.y = Math.PI / 4;
    sp.castShadow = true; body.add(sp);
  });

  // arms (shoulder pivots)
  function arm(side) {
    const sh = new THREE.Group(); sh.position.set(side * 0.47, 1.78, -0.02); body.add(sh);
    const up = cyl(sh, 0.13, 0.11, 0.52, HIDE, side * 0.04, -0.26, 0); up.rotation.z = side * 0.12;
    sph(sh, 0.13, HIDE, side * 0.07, -0.54, -0.02);
    // hand + claws pointing forward
    box(sh, 0.20, 0.16, 0.24, HIDE_D, side * 0.07, -0.60, -0.08);
    [-1, 0, 1].forEach(i => {
      const cl = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.16, 6), mat(0xf3ead2));
      cl.position.set(side * 0.07 + i * 0.06, -0.62, -0.26); cl.rotation.x = -Math.PI / 2 + 0.35; sh.add(cl);
    });
    return sh;
  }
  const armL = arm(-1), armR = arm(1);

  // legs (hip pivots)
  function leg(side) {
    const hip = new THREE.Group(); hip.position.set(side * 0.24, 1.02, 0); body.add(hip);
    cyl(hip, 0.215, 0.155, 0.52, HIDE, side * 0.03, -0.26, 0, { seg: 14 });
    sph(hip, 0.15, HIDE_D, side * 0.04, -0.54, -0.02);
    // foot
    box(hip, 0.30, 0.15, 0.52, HIDE_D, side * 0.04, -0.94, -0.14);
    [-1, 0, 1].forEach(i => {
      const toe = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.20, 6), mat(0xf3ead2));
      toe.position.set(side * 0.04 + i * 0.09, -0.94, -0.46); toe.rotation.x = -Math.PI / 2; hip.add(toe);
    });
    return hip;
  }
  const legL = leg(-1), legR = leg(1);

  // tail: chained segments dragging behind (+Z) and down
  const tailSegs = [];
  let parent = body; let basePos = new THREE.Vector3(0, 1.12, 0.40);
  let r = 0.30;
  for (let i = 0; i < 6; i++) {
    const piv = new THREE.Group(); piv.position.copy(basePos); parent.add(piv);
    const seg = sph(piv, r, i % 2 ? HIDE_D : HIDE, 0, -0.03, 0.18, { scale: [0.9, 0.85, 1.5] });
    // mini dorsal plate on tail
    if (i < 5) {
      const p = new THREE.Mesh(new THREE.ConeGeometry(r * 0.62, r * 1.05, 4), mat(PLATE, { emissive: 0x2f8a74, emissiveIntensity: 0.4, flat: true }));
      p.position.set(0, r * 0.85, 0.16); p.scale.z = 0.4; p.rotation.x = 0.4; piv.add(p);
    }
    tailSegs.push(piv);
    parent = piv; basePos = new THREE.Vector3(0, -0.10, 0.34); r *= 0.82;
  }

  root.traverse(o => { if (o.isMesh) o.receiveShadow = false; });
  return { group: root, body, head, jaw, armL, armR, legL, legR, tailSegs, dorsals };
}

// ---- attachments ---------------------------------------------------------
export function buildHoverboard() {
  const g = new THREE.Group();
  box(g, 0.95, 0.09, 1.45, 0xff7a1a, 0, 0, 0);
  box(g, 0.80, 0.05, 1.25, 0x27324d, 0, 0.07, 0);
  // glowing edge strips
  [-0.49, 0.49].forEach(x => box(g, 0.05, 0.05, 1.35, 0x35e0ff, x, 0.01, 0, { emissive: 0x18b8dd, emissiveIntensity: 1.4, cast: false }));
  // hover fans at rear
  [-0.28, 0.28].forEach(x => {
    const fan = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.045, 8, 20), mat(0xffd23e, { emissive: 0xcc8f00, emissiveIntensity: 0.7 }));
    fan.position.set(x, -0.02, 0.62); fan.rotation.x = Math.PI / 2.6; g.add(fan);
  });
  // nose stripe
  box(g, 0.6, 0.04, 0.10, 0xffffff, 0, 0.10, -0.55, { cast: false });
  g.position.y = 0.16;
  freezeStatic(g); // only the board group itself bobs
  return g;
}

export function buildJetpack() {
  const g = new THREE.Group();
  box(g, 0.52, 0.72, 0.24, 0xd84315, 0, 0, 0);
  const flames = [];
  [-0.15, 0.15].forEach(x => {
    cyl(g, 0.11, 0.11, 0.62, 0xc0c8d0, x, 0.08, 0.16, { metalness: 0.6, roughness: 0.35 });
    sph(g, 0.11, 0xd84315, x, 0.42, 0.16);
    const noz = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.18, 10), mat(0x37474f, { metalness: 0.5 }));
    noz.position.set(x, -0.32, 0.16); noz.rotation.x = Math.PI; g.add(noz);
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.55, 8), new THREE.MeshStandardMaterial({ color: 0xff9a2a, emissive: 0xff6a00, emissiveIntensity: 2.2, transparent: true, opacity: 0.9 }));
    fl.position.set(x, -0.66, 0.16); fl.rotation.x = Math.PI; g.add(fl); flames.push(fl);
  });
  g.position.set(0, 1.52, 0.46);
  freezeStatic(g, new Set(flames)); // flames keep scaling every frame
  return { group: g, flames };
}

export function buildShieldBubble() {
  const g = new THREE.Group();
  const s = new THREE.Mesh(new THREE.SphereGeometry(1.55, 24, 16),
    new THREE.MeshStandardMaterial({ color: 0x4db8ff, transparent: true, opacity: 0.18, roughness: 0.1, metalness: 0.1, depthWrite: false, side: THREE.DoubleSide }));
  s.position.y = 1.25; s.scale.y = 1.08; g.add(s);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.045, 8, 40),
    new THREE.MeshStandardMaterial({ color: 0x9fdcff, emissive: 0x2a90dd, emissiveIntensity: 1.2, transparent: true, opacity: 0.85 }));
  rim.position.y = 1.25; rim.rotation.x = Math.PI / 2; g.add(rim);
  g.userData.rim = rim;
  return g;
}

export function buildTempleAura() {
  const g = new THREE.Group();
  const ringMat = new THREE.MeshStandardMaterial({ color: 0xffc93e, emissive: 0xffa500, emissiveIntensity: 1.8, transparent: true, opacity: 0.9 });
  const r1 = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.05, 8, 44), ringMat);
  r1.position.y = 1.15; r1.rotation.x = Math.PI / 2.3; g.add(r1);
  const r2 = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.04, 8, 40), ringMat.clone());
  r2.position.y = 1.9; r2.rotation.x = Math.PI / 2.8; g.add(r2);
  const halo = new THREE.Mesh(new THREE.SphereGeometry(1.7, 20, 14),
    new THREE.MeshBasicMaterial({ color: 0xffd76a, transparent: true, opacity: 0.10, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.position.y = 1.25; g.add(halo);
  const light = new THREE.PointLight(0xffb52e, 0, 9); light.position.y = 1.6; g.add(light);
  g.userData = { r1, r2, halo, light };
  return g;
}

// ---------------------------------------------------------------- VEHICLES
// Front (+Z) faces the player: oncoming / parked Indian traffic on the Areraj road.
function wheel(parent, x, y, z, r = 0.34, w = 0.22) {
  const t = cyl(parent, r, r, w, 0x1b1e24, x, y, z, { rz: Math.PI / 2, seg: 14 });
  cyl(parent, r * 0.5, r * 0.5, w + 0.02, 0xb9c0c9, x, y, z, { rz: Math.PI / 2, seg: 12, metalness: 0.5, roughness: 0.4 });
  return t;
}
let _plateTex = null, _plateMat = null;
function plate(parent, y, z, w = 0.62) {
  if (!_plateMat) {
    _plateTex = makeTextTexture(['BR 05 ARERAJ'], { w: 256, h: 80, bg: '#f7f7f2', fg: '#1c2733', fontPx: 44 });
    _plateMat = new THREE.MeshStandardMaterial({ map: _plateTex, roughness: 0.6 });
  }
  const geo = cachedGeo('p' + w.toFixed(2) + ',' + (w * 0.3).toFixed(2), () => new THREE.PlaneGeometry(w, w * 0.3));
  const m = new THREE.Mesh(geo, _plateMat);
  m.position.set(0, y, z); m.castShadow = false; parent.add(m); return m;
}
function headlights(parent, y, z, spread = 0.62, w = 0.34) {
  [-spread, spread].forEach(x => box(parent, w, 0.16, 0.06, 0xfff2b8, x, y, z, { emissive: 0xffe98a, emissiveIntensity: 1.1, cast: false }));
}

export function buildVehicle(type, color = 0xffffff) {
  const g = new THREE.Group();
  const dims = {};
  if (type === 'car') {
    box(g, 1.82, 0.55, 3.7, color, 0, 0.62, 0);                       // lower body
    box(g, 1.70, 0.16, 0.5, color, 0, 0.42, 1.95);                    // front bumper
    const cab = box(g, 1.60, 0.52, 1.85, 0x22384a, 0, 1.12, 0.18);    // glasshouse
    box(g, 1.64, 0.10, 1.95, color, 0, 1.42, 0.18);                   // roof
    box(g, 1.62, 0.20, 0.10, 0x11171f, 0, 0.78, 1.86, { cast: false }); // grille
    headlights(g, 0.72, 1.88, 0.62, 0.36);
    plate(g, 0.48, 2.04, 0.58);
    [-0.82, 0.82].forEach(x => { wheel(g, x, 0.34, 1.25); wheel(g, x, 0.34, -1.25); });
    Object.assign(dims, { w: 1.95, d: 4.1, h: 1.5 });
  } else if (type === 'bus') {
    box(g, 2.25, 2.35, 7.2, color, 0, 1.78, 0);
    box(g, 2.28, 0.35, 7.24, 0xe8552a, 0, 1.05, 0);                   // stripe
    box(g, 2.05, 0.85, 0.08, 0x1b2c3d, 0, 2.15, 3.62, { cast: false }); // windshield
    signPlane(g, 1.7, 0.34, ['MOTIHARI ↔ ARERAJ'], { w: 512, h: 96, bg: '#1c2733', fg: '#ffd23e', fontPx: 46 }, 0, 2.78, 3.63);
    // side windows
    for (let i = 0; i < 5; i++) [-1.14, 1.14].forEach(x => {
      const wplane = box(g, 0.04, 0.62, 1.05, 0x22384a, x, 2.25, -2.6 + i * 1.32, { cast: false });
    });
    headlights(g, 0.85, 3.64, 0.78, 0.4);
    plate(g, 0.5, 3.66, 0.7);
    box(g, 2.3, 0.4, 0.25, 0x37414d, 0, 0.55, 3.68);
    [-0.95, 0.95].forEach(x => { wheel(g, x, 0.45, 2.4, 0.45, 0.3); wheel(g, x, 0.45, -2.4, 0.45, 0.3); });
    Object.assign(dims, { w: 2.4, d: 7.7, h: 3.0 });
  } else if (type === 'truck') {
    // cab at front (+Z), cargo box behind
    box(g, 2.15, 1.55, 1.9, color, 0, 1.35, 2.35);
    box(g, 1.95, 0.75, 0.08, 0x1b2c3d, 0, 1.85, 3.32, { cast: false }); // windshield
    box(g, 2.2, 0.5, 0.3, 0x2b333d, 0, 0.5, 3.35);
    signPlane(g, 1.5, 0.3, ['ARERAJ GOODS'], { w: 512, h: 96, bg: '#ffb52e', fg: '#4a2400', fontPx: 48 }, 0, 1.18, 3.32);
    headlights(g, 0.82, 3.34, 0.75, 0.38);
    plate(g, 0.5, 3.52, 0.66);
    const cargo = box(g, 2.3, 2.5, 4.6, 0xe8e2d2, 0, 1.95, -1.35);
    box(g, 2.34, 0.18, 4.64, 0xc8542a, 0, 3.18, -1.35);
    // cargo side text facing road edges
    [-1.17, 1.17].forEach(x => signPlane(g, 2.8, 0.55, ['॥ श्री ॥', 'KEEP DISTANCE'], { w: 512, h: 160, bg: '#e8e2d2', fg: '#8a3b12', fontPx: 44 }, x, 2.1, -1.3, x > 0 ? Math.PI / 2 : -Math.PI / 2));
    [-0.95, 0.95].forEach(x => { wheel(g, x, 0.48, 2.5, 0.48, 0.32); wheel(g, x, 0.48, -1.6, 0.48, 0.32); wheel(g, x, 0.48, -2.9, 0.48, 0.32); });
    Object.assign(dims, { w: 2.45, d: 7.4, h: 3.3 });
  } else if (type === 'bolero') {
    // Boxy Mahindra Bolero-style utility vehicle: flat upright front, slab sides.
    box(g, 1.95, 1.35, 4.3, color, 0, 1.02, 0);
    box(g, 1.98, 0.5, 4.34, 0x2b333d, 0, 0.52, 0);                    // lower cladding
    box(g, 1.8, 0.62, 0.08, 0x1b2c3d, 0, 1.42, 2.16, { cast: false }); // windshield (upright)
    // vertical grille slats
    for (let i = -2; i <= 2; i++) box(g, 0.09, 0.52, 0.06, 0xb9c0c9, i * 0.17, 0.95, 2.18, { cast: false, metalness: 0.5 });
    [-0.72, 0.72].forEach(x => { // round headlamps
      const hl = cyl(g, 0.16, 0.16, 0.08, 0xfff2b8, x, 1.02, 2.18, { rx: Math.PI / 2, emissive: 0xffe98a, emissiveIntensity: 1.1, cast: false });
    });
    plate(g, 0.55, 2.22, 0.64);
    // window band + roof rails
    [-0.99, 0.99].forEach(x => box(g, 0.04, 0.5, 2.6, 0x22384a, x, 1.45, -0.5, { cast: false }));
    [-0.6, 0.6].forEach(x => box(g, 0.08, 0.08, 2.8, 0x8a949e, x, 1.78, -0.4, { metalness: 0.5 }));
    box(g, 1.9, 0.1, 3.2, color, 0, 1.74, -0.5);
    [-0.85, 0.85].forEach(x => { wheel(g, x, 0.4, 1.45, 0.4, 0.28); wheel(g, x, 0.4, -1.45, 0.4, 0.28); });
    Object.assign(dims, { w: 2.1, d: 4.6, h: 1.85 });
  } else { // scorpio — sleeker SUV
    box(g, 1.92, 0.85, 4.45, color, 0, 0.82, 0);
    const cab = box(g, 1.72, 0.68, 2.5, 0x1e2e40, 0, 1.55, -0.35);
    box(g, 1.76, 0.1, 2.6, color, 0, 1.94, -0.35);                    // roof
    box(g, 1.6, 0.5, 0.08, 0x1b2c3d, 0, 1.5, 0.98, { cast: false });   // windshield raked
    // chrome vertical grille
    box(g, 0.85, 0.55, 0.07, 0x141a21, 0, 0.95, 2.24, { cast: false });
    for (let i = -2; i <= 2; i++) box(g, 0.07, 0.5, 0.05, 0xd6dde5, i * 0.16, 0.95, 2.28, { cast: false, metalness: 0.7, roughness: 0.3 });
    [-0.68, 0.68].forEach(x => box(g, 0.42, 0.18, 0.06, 0xeaf4ff, x, 1.08, 2.26, { emissive: 0xbfe0ff, emissiveIntensity: 1.0, cast: false }));
    plate(g, 0.52, 2.28, 0.64);
    box(g, 1.95, 0.35, 0.2, 0x2b333d, 0, 0.42, 2.26);
    [-0.82, 0.82].forEach(x => { wheel(g, x, 0.42, 1.5, 0.42, 0.3); wheel(g, x, 0.42, -1.5, 0.42, 0.3); });
    Object.assign(dims, { w: 2.05, d: 4.8, h: 2.0 });
  }
  g.userData.dims = dims;
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
  freezeStatic(g); // wheels/body are rigid — only the vehicle group moves (or spins when smashed)
  return g;
}

// ---------------------------------------------------------------- BARRIERS
let _stripeMat = null;
function stripeMat() {
  if (!_stripeMat) _stripeMat = new THREE.MeshStandardMaterial({ map: stripeTexture(), roughness: 0.8 });
  return _stripeMat;
}
export function buildLowBarrier() {
  const g = new THREE.Group();
  const plank = new THREE.Mesh(cachedGeo('b2.05,0.5,0.12', () => new THREE.BoxGeometry(2.05, 0.5, 0.12)), stripeMat());
  plank.position.y = 0.62; plank.castShadow = true; g.add(plank);
  [-0.85, 0.85].forEach(x => {
    const leg1 = box(g, 0.09, 1.0, 0.09, 0x5a4632, x, 0.45, 0.22); leg1.rotation.x = 0.35;
    const leg2 = box(g, 0.09, 1.0, 0.09, 0x5a4632, x, 0.45, -0.22); leg2.rotation.x = -0.35;
  });
  g.userData.dims = { w: 2.05, d: 0.6, h: 0.9 };
  freezeStatic(g);
  return g;
}
export function buildOverheadBarrier() {
  const g = new THREE.Group();
  [-1.02, 1.02].forEach(x => cyl(g, 0.07, 0.07, 3.0, 0x6b4a2f, x, 1.5, 0, { seg: 8 }));
  const banner = new THREE.Mesh(cachedGeo('b2.2,0.8,0.1', () => new THREE.BoxGeometry(2.2, 0.8, 0.10)), stripeMat());
  banner.position.y = 2.26; banner.castShadow = true; g.add(banner); // bottom edge at 1.86 m — fitted to Godzilla's slide pose (measured head-top ≈1.78 m)
  signPlane(g, 1.9, 0.55, ['⚠ झुको • DUCK ⚠'], { w: 512, h: 144, bg: '#ffb52e', fg: '#5a2c00', fontPx: 54 }, 0, 2.26, 0.06);
  g.userData.dims = { w: 2.2, d: 0.5, h: 2.7, clearance: 1.86 };
  freezeStatic(g);
  return g;
}

// ---------------------------------------------------------------- COIN
let _coinGeo = null, _coinMat = null, _coinFaceGeo = null, _coinFaceMat = null;
export function buildCoin() {
  const g = new THREE.Group();
  if (!_coinGeo) {
    _coinGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.09, 20);
    _coinMat = new THREE.MeshStandardMaterial({ color: 0xffc933, metalness: 0.75, roughness: 0.28, emissive: 0x8a5f00, emissiveIntensity: 0.35 });
    const coinTex = makeTextTexture(['₹'], { w: 128, h: 128, bg: '#ffc933', fg: '#8a5f00', fontPx: 84 });
    _coinFaceGeo = new THREE.CircleGeometry(0.30, 20);
    _coinFaceMat = new THREE.MeshStandardMaterial({ map: coinTex, roughness: 0.4, metalness: 0.4 });
  }
  const disc = new THREE.Mesh(_coinGeo, _coinMat);
  disc.rotation.x = Math.PI / 2; disc.castShadow = false; g.add(disc);
  [-0.055, 0.055].forEach((z, i) => {
    const face = new THREE.Mesh(_coinFaceGeo, _coinFaceMat);
    face.position.z = z; if (i === 0) face.rotation.y = Math.PI; face.castShadow = false; g.add(face);
  });
  freezeStatic(g); // the coin GROUP spins
  return g;
}

// ---------------------------------------------------------------- POWER-UPS
const PU_LABELS = {
  jetpack: ['JETPACK', '#d84315'], magnet: ['MAGNET', '#c62828'], shield: ['SHIELD', '#1565c0'],
  sneakers: ['SUPER JUMP', '#2e7d32'], multiplier: ['x2 COINS', '#ef8f00'], hoverboard: ['HOVERBOARD', '#6a3df0'],
};
export function buildPowerup(type) {
  const g = new THREE.Group();
  const gold = (m) => m;
  if (type === 'jetpack') {
    box(g, 0.5, 0.68, 0.26, 0xd84315, 0, 0, 0);
    [-0.14, 0.14].forEach(x => { cyl(g, 0.10, 0.10, 0.58, 0xc0c8d0, x, 0.05, 0.18, { metalness: 0.6 }); sph(g, 0.10, 0xff7043, x, 0.38, 0.18); });
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.4, 8), mat(0xff9a2a, { emissive: 0xff6a00, emissiveIntensity: 1.6 }));
    fl.position.y = -0.55; fl.rotation.x = Math.PI; g.add(fl);
  } else if (type === 'magnet') {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.12, 10, 22, Math.PI), mat(0xe53935, { roughness: 0.4 }));
    arc.rotation.z = Math.PI; arc.castShadow = true; g.add(arc);
    [-0.34, 0.34].forEach(x => box(g, 0.22, 0.20, 0.22, 0xd6dde5, x, -0.32, 0, { metalness: 0.6, roughness: 0.3 }));
  } else if (type === 'shield') {
    const sh = cyl(g, 0.36, 0.42, 0.14, 0x1e88e5, 0, 0, 0, { rx: Math.PI / 2, seg: 20 });
    sph(g, 0.15, 0xbbdefb, 0, 0, 0.10, { scale: [1, 1, 0.55] });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.40, 0.045, 8, 24), mat(0x9fdcff, { emissive: 0x2a90dd, emissiveIntensity: 0.8 }));
    g.add(rim);
  } else if (type === 'sneakers') {
    [-0.20, 0.20].forEach(x => {
      box(g, 0.30, 0.12, 0.72, 0xffffff, x, -0.18, 0);
      box(g, 0.30, 0.24, 0.5, 0x43a047, x, 0.0, 0.06);
      box(g, 0.30, 0.16, 0.24, 0x2e7d32, x, -0.02, -0.34);
      box(g, 0.32, 0.07, 0.72, 0xff5722, x, -0.27, 0);
    });
  } else if (type === 'multiplier') {
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 0.46 : 0.20, a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const px = Math.cos(a) * r, py = Math.sin(a) * r;
      i === 0 ? shape.moveTo(px, py) : shape.lineTo(px, py);
    }
    shape.closePath();
    const star = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false }),
      mat(0xffc933, { metalness: 0.6, roughness: 0.3, emissive: 0x8a5f00, emissiveIntensity: 0.4 }));
    star.position.z = -0.06; star.castShadow = true; g.add(star);
    signPlane(g, 0.62, 0.4, ['x2'], { w: 160, h: 112, bg: '#ffc933', fg: '#6b4700', fontPx: 72 }, 0, 0, 0.08);
  } else if (type === 'hoverboard') {
    const b = buildHoverboard(); b.position.y = 0; g.add(b);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.05, 8, 28), mat(0x8e6bff, { emissive: 0x5e35d6, emissiveIntensity: 1.0 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = -0.05; g.add(ring);
  }
  // golden halo ring + label
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.045, 8, 32),
    new THREE.MeshStandardMaterial({ color: 0xffd23e, emissive: 0xcc9200, emissiveIntensity: 1.2 }));
  halo.rotation.x = Math.PI / 2.4; halo.position.y = -0.42; g.add(halo);
  const [label, lcolor] = PU_LABELS[type] || ['POWER-UP', '#333'];
  const lp = signPlane(g, 1.55, 0.38, [label], { w: 384, h: 96, bg: '#ffffff', fg: lcolor, accent: lcolor, fontPx: 46 }, 0, 0.85, 0.12);
  lp.castShadow = false;
  g.userData.halo = halo;
  freezeStatic(g, new Set([halo])); // halo keeps spinning; the rest is rigid
  return g;
}

// ---------------------------------------------------------------- SOMESHWARNATH MANDIR
// Based on the owner's reference photos: pink temple compound, two golden domes,
// entrance arch, red festive ropes/flags, temple pond with ghat steps in front,
// market stalls opposite. Placed on the RIGHT (+X) of the road; pond between
// road and temple, exactly as photographed. Origin = road centre at temple z.
export function buildSomeshwarnathTemple() {
  const g = new THREE.Group();
  const PINK = 0xf2a7bc, PINK_D = 0xe28aa5, GOLD = 0xf2b32c, WHITE = 0xf7f1e6;

  // --- pond (sarovar) with ghat steps, between road and temple
  const pond = new THREE.Mesh(new THREE.PlaneGeometry(24, 17), new THREE.MeshStandardMaterial({ color: 0x5f8f7a, roughness: 0.15, metalness: 0.35 }));
  pond.rotation.x = -Math.PI / 2; pond.position.set(17.5, 0.06, 0); pond.receiveShadow = true; g.add(pond);
  for (let i = 0; i < 3; i++) box(g, 1.1, 0.22, 17.5, 0xd8cfbc, 6.2 + i * 1.05, 0.12 + i * 0.18, 0); // steps down to water
  box(g, 24.6, 0.18, 17.6, 0xcfc4ab, 17.5, -0.05, 0, { cast: false }); // pond rim base (top below waterline)

  // --- pink compound wall behind pond
  box(g, 1.2, 2.3, 34, PINK, 30.5, 1.15, 0);
  box(g, 1.7, 0.3, 34.4, WHITE, 30.5, 2.45, 0);
  // wall buttresses / pillars
  for (let z = -15; z <= 15; z += 6) box(g, 1.7, 2.6, 1.0, PINK_D, 30.5, 1.3, z);

  // --- main shrine block with big golden dome (left/first dome in photos)
  const main = new THREE.Group(); main.position.set(36, 0, -8); g.add(main);
  box(main, 7, 4.6, 8, PINK, 0, 2.3, 0);
  box(main, 7.6, 0.5, 8.6, WHITE, 0, 4.85, 0);
  box(main, 7.7, 0.35, 8.7, GOLD, 0, 5.25, 0);
  cyl(main, 2.5, 2.9, 1.1, GOLD, 0, 5.95, 0, { seg: 20 });
  const dome1 = sph(main, 2.5, GOLD, 0, 6.7, 0, { scale: [1, 0.95, 1] });
  dome1.material = mat(GOLD, { metalness: 0.75, roughness: 0.28, emissive: 0x6b4700, emissiveIntensity: 0.25 });
  const fin1 = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.3, 10), mat(GOLD, { metalness: 0.7, roughness: 0.3 }));
  fin1.position.set(0, 9.4, 0); main.add(fin1);
  // flag pole + saffron pennant
  cyl(main, 0.045, 0.045, 2.6, 0x8a6a3a, 0, 10.6, 0, { seg: 8 });
  const flag = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.5, 4), mat(0xff7a1a));
  flag.position.set(0.75, 11.5, 0); flag.rotation.z = -Math.PI / 2; flag.scale.z = 0.15; main.add(flag);
  // entrance porch facing road (-X)
  box(main, 1.4, 3.0, 2.6, PINK_D, -4.1, 1.5, 0);
  box(main, 0.3, 2.2, 1.4, 0x3a2415, -4.85, 1.1 + 0.4, 0);
  signPlane(main, 3.4, 0.8, ['॥ श्री सोमेश्वरनाथ महादेव ॥'], { w: 640, h: 128, bg: '#7a1f1f', fg: '#ffe9a8', fontPx: 46 }, -4.95, 3.6, 0, -Math.PI / 2);
  // windows
  [-2.2, 0, 2.2].forEach(z => box(main, 0.1, 1.0, 1.1, 0x2b2118, -3.55, 3.2, z, { cast: false }));

  // --- second smaller golden dome shrine (right in photos)
  const shrine2 = new THREE.Group(); shrine2.position.set(35, 0, 10); g.add(shrine2);
  box(shrine2, 6, 3.8, 6, PINK, 0, 1.9, 0);
  box(shrine2, 6.5, 0.4, 6.5, WHITE, 0, 4.0, 0);
  cyl(shrine2, 1.9, 2.3, 0.9, GOLD, 0, 4.6, 0, { seg: 18 });
  const dome2 = sph(shrine2, 1.95, GOLD, 0, 5.3, 0, { scale: [1, 0.95, 1] });
  dome2.material = dome1.material;
  const fin2 = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.0, 10), mat(GOLD, { metalness: 0.7 }));
  fin2.position.set(0, 7.5, 0); shrine2.add(fin2);

  // --- pink side buildings (flat-roof blocks in photos)
  const sideB = new THREE.Group(); sideB.position.set(34, 0, 19); g.add(sideB);
  box(sideB, 7, 3.6, 11, PINK, 0, 1.8, 0);
  box(sideB, 7.5, 0.3, 11.5, WHITE, 0, 3.75, 0);
  for (let i = 0; i < 4; i++) box(sideB, 0.1, 0.8, 1.0, 0x2b2118, -3.55, 2.2, -3.6 + i * 2.4, { cast: false });
  signPlane(sideB, 3.2, 0.7, ['SOMESHWAR DHARAMSHALA'], { w: 640, h: 128, bg: '#ffffff', fg: '#7a1f1f', fontPx: 44 }, -3.62, 3.1, 0, -Math.PI / 2);
  const sideA = new THREE.Group(); sideA.position.set(35, 0, -19); g.add(sideA);
  box(sideA, 6, 3.2, 9, PINK, 0, 1.6, 0);
  box(sideA, 6.4, 0.3, 9.4, WHITE, 0, 3.35, 0);

  // --- entrance torana arch in the wall (gap implied; arch spans over entrance path)
  const arch = new THREE.Group(); arch.position.set(29.8, 0, 1); g.add(arch);
  [-2.4, 2.4].forEach(z => box(arch, 1.1, 4.6, 1.1, 0x2b2118, 0, 2.3, z));
  box(arch, 1.3, 1.1, 6.4, 0x2b2118, 0, 5.0, 0);
  signPlane(arch, 4.6, 0.85, ['श्री सोमेश्वरनाथ मंदिर • ARERAJ'], { w: 768, h: 128, bg: '#2b2118', fg: '#ffd76a', fontPx: 46 }, -0.68, 5.0, 0, -Math.PI / 2);
  sph(arch, 0.3, GOLD, 0, 5.85, -2.4); sph(arch, 0.3, GOLD, 0, 5.85, 2.4);

  // --- red festive ropes + pennant strings across the compound (seen in photos)
  for (let i = 0; i < 3; i++) {
    const z0 = -12 + i * 11;
    const rope = cyl(g, 0.045, 0.045, 12, 0xc62828, 26, 5.6 - i * 0.4, z0 + 4.5, { rz: 0.5, cast: false });
    rope.rotation.x = 0.9;
    for (let k = 0; k < 6; k++) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.55, 3), mat(k % 2 ? 0xff7a1a : 0xffd23e));
      f.position.set(23.5 + k * 0.9, 5.15 - i * 0.4 - Math.sin(k) * 0.2, z0 + 1 + k * 0.75);
      f.rotation.x = Math.PI; f.scale.z = 0.25; g.add(f);
    }
  }
  // tall light mast behind temple (in photos)
  cyl(g, 0.09, 0.12, 11, 0x707a84, 27, 5.5, -3, { seg: 8, cast: false });
  box(g, 1.4, 0.35, 0.35, 0x49525c, 27, 11, -3);

  // --- market stalls on the LEFT opposite the temple (photo: stall row by pond steps)
  for (let i = 0; i < 5; i++) {
    const stall = new THREE.Group(); stall.position.set(-7.6, 0, -11 + i * 5.2); stall.rotation.y = Math.PI / 2; g.add(stall);
    box(stall, 3.2, 0.9, 1.6, 0x8a6a45, 0, 0.45, 0);
    [-1.4, 1.4].forEach(x => box(stall, 0.09, 2.2, 0.09, 0x5a4632, x, 1.1, 0.6));
    const awn = box(stall, 3.6, 0.08, 2.0, i % 2 ? 0xe8552a : 0x2e7d8c, 0, 2.25, 0.2); awn.rotation.x = 0.22;
    // colourful goods
    for (let k = 0; k < 4; k++) sph(stall, 0.17, [0xffb52e, 0xe53935, 0x43a047, 0x8e6bff][k], -1.1 + k * 0.7, 1.05, 0.2, { cast: false });
  }

  // trees behind compound
  [[33, -26], [38, 24], [29, 26], [40, -16]].forEach(([x, z]) => {
    cyl(g, 0.22, 0.3, 3.2, 0x6b4a2f, x, 1.6, z, { seg: 8 });
    sph(g, 1.9, 0x4e7a3a, x, 4.2, z, { scale: [1, 0.85, 1] });
    sph(g, 1.4, 0x5d8a45, x + 1.2, 3.6, z + 0.6);
  });

  g.traverse(o => { if (o.isMesh) o.receiveShadow = true; });
  freezeStatic(g); // 122 static meshes — only the temple group itself travels
  return g;
}
