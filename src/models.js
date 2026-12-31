// ARERAJ RUNNER — original low-poly models built procedurally with Three.js primitives.
// No copied Subway Surfers / real-world copyrighted assets. Vehicles, KING,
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
  if (!MAT[key]) MAT[key] = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, envMapIntensity: 0.55, ...(opts.emissive ? { emissive: opts.emissive, emissiveIntensity: opts.emissiveIntensity ?? 0.6 } : {}), ...(opts.flat ? { flatShading: true } : {}) });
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
  g.fillStyle = '#d96a26';
  for (let x = -64; x < 300; x += 64) { g.beginPath(); g.moveTo(x, 64); g.lineTo(x + 32, 0); g.lineTo(x + 64, 0); g.lineTo(x + 32, 64); g.fill(); }
  _stripeTex = new THREE.CanvasTexture(c); _stripeTex.wrapS = THREE.RepeatWrapping; _stripeTex.colorSpace = THREE.SRGBColorSpace;
  return _stripeTex;
}

// ---- procedural surfaces: canvas "scans" drawn in code (no downloads, works
// offline on Cloudflare). Multi-octave blotches + per-pixel grain; used as
// colour + bump at real-world scale (road tile ≈3 m, plaster ≈2 m).
function _rng(seed) { let a = seed >>> 0 || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export function noiseTexture({ size = 256, base = '#8a8a86', blotches = null, grain = 0.16, seed = 7, cracks = 0, wheelTracks = false, streaks = false } = {}) {
  try {
    const rand = _rng(seed);
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d'); if (!g) return null;
    g.fillStyle = base; g.fillRect(0, 0, size, size);
    const cols = blotches || ['rgba(0,0,0,0.10)', 'rgba(255,255,255,0.08)'];
    for (let i = 0; i < 46; i++) {
      const x = rand() * size, y = rand() * size, r = 18 + rand() * size * 0.32;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, cols[Math.floor(rand() * cols.length)]); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    if (wheelTracks) { // darker, smoother wheel lanes + dusty edges creeping in
      [0.25, 0.5, 0.75].forEach(u => {
        const gr = g.createLinearGradient(size * u - 26, 0, size * u + 26, 0);
        gr.addColorStop(0, 'rgba(28,28,26,0)'); gr.addColorStop(0.5, 'rgba(28,28,26,0.20)'); gr.addColorStop(1, 'rgba(28,28,26,0)');
        g.fillStyle = gr; g.fillRect(size * u - 26, 0, 52, size);
      });
      [[0, 54], [size - 54, size]].forEach(([a, b]) => {
        const gr = g.createLinearGradient(a, 0, b, 0);
        gr.addColorStop(0, 'rgba(150,130,95,0.35)'); gr.addColorStop(1, 'rgba(150,130,95,0)');
        g.fillStyle = gr; g.fillRect(a, 0, b - a, size);
      });
    }
    if (streaks) { // vertical weather streaks (bark / stained plaster)
      for (let i = 0; i < 60; i++) {
        g.fillStyle = 'rgba(40,32,22,' + (0.05 + rand() * 0.12).toFixed(3) + ')';
        g.fillRect(rand() * size, rand() * size * 0.4, 1 + rand() * 3, size * (0.3 + rand() * 0.7));
      }
    }
    try { // fine per-pixel grain (the "scan" tooth)
      const img = g.getImageData(0, 0, size, size), d = img.data, amt = Math.round(grain * 255);
      for (let i = 0; i < d.length; i += 4) { const n = (rand() - 0.5) * amt; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
      g.putImageData(img, 0, 0);
    } catch (e) {}
    if (cracks) {
      g.strokeStyle = 'rgba(35,33,30,0.5)';
      for (let i = 0; i < cracks; i++) {
        g.lineWidth = 0.8 + rand(); g.beginPath();
        let x = rand() * size, y = rand() * size; g.moveTo(x, y);
        for (let k = 0; k < 6; k++) { x += (rand() - 0.5) * 38; y += (rand() - 0.5) * 38; g.lineTo(x, y); }
        g.stroke();
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = 4; // grazing-angle ground stays stable (cheap, no extra draws)
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  } catch (e) { return null; }
}
export function fabricBumpTexture() {
  try {
    const rand = _rng(99), size = 128;
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d'); if (!g) return null;
    g.fillStyle = '#808080'; g.fillRect(0, 0, size, size);
    for (let i = 0; i < size; i += 2) {
      g.fillStyle = (i / 2) % 2 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.10)';
      g.fillRect(i, 0, 1, size); g.fillRect(0, i, size, 1);
    }
    for (let i = 0; i < 900; i++) { g.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)'; g.fillRect(rand() * size, rand() * size, 1.5, 1.5); }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); t.anisotropy = 4;
    return t;
  } catch (e) { return null; }
}
let _shadowTex = null;
export function radialShadowTexture() {
  if (_shadowTex) return _shadowTex;
  try {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 2, 64, 64, 64);
    gr.addColorStop(0, 'rgba(0,0,0,0.62)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.32)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    _shadowTex = new THREE.CanvasTexture(c);
  } catch (e) { _shadowTex = null; }
  return _shadowTex;
}
// car paint (clearcoat lacquer) + dark reflective glass, cached by colour
const _paintMats = new Map();
function paintMat(color) {
  let m = _paintMats.get(color);
  if (!m) { m = new THREE.MeshPhysicalMaterial({ color, metalness: 0.45, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 0.85 }); _paintMats.set(color, m); }
  return m;
}
const _glassMat = new THREE.MeshPhysicalMaterial({ color: 0x11161f, metalness: 0.1, roughness: 0.07, envMapIntensity: 1.3 });

// ---------------------------------------------------------------- KING
// Original stylised action hero "KING": realistic adult proportions (~1.84 m),
// detailed face and modern faded hairstyle, navy/gold streetwear jacket,
// charcoal cargo trousers and chunky sneakers. Articulated shoulders, elbows,
// hips and knees so the run/jump/land/slide/idle poses read naturally.
// The body group origin sits at pelvis height (KING_BODY_Y) so torso leans
// pivot like a real spine instead of swinging around the feet.
export const KING_BODY_Y = 0.96;
export function buildKing() {
  const SKIN = 0xb97a52, HAIR = 0x17130f, BEARD = 0x2a2019;
  const JACKET = 0x232c3d, JACKET_D = 0x171d29, SHIRT = 0xf2ead9, GOLD = 0xffb52e;
  const PANTS = 0x252b33, PANTS_D = 0x171c22, WHITE = 0xf5f2ea, ORANGE = 0xff6a1a;
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = KING_BODY_Y;
  root.add(body);

  // ---- pelvis / waist ----------------------------------------------------
  sph(body, 0.19, PANTS, 0, 0.02, 0, { scale: [1.05, 0.72, 0.82] });
  box(body, 0.34, 0.11, 0.24, PANTS, 0, 0.05, 0);
  box(body, 0.36, 0.07, 0.26, 0x111111, 0, 0.105, 0);                    // belt
  box(body, 0.10, 0.045, 0.02, GOLD, 0, 0.105, -0.135, { cast: false }); // buckle (front)
  box(body, 0.16, 0.045, 0.02, GOLD, 0, 0.105, 0.135, { cast: false });  // back plate

  // ---- torso: premium jacket ---------------------------------------------
  const waist = cyl(body, 0.175, 0.20, 0.28, JACKET, 0, 0.22, 0, { seg: 18 });
  waist.scale.z = 0.76;
  const chest = sph(body, 0.225, JACKET, 0, 0.43, -0.01, { scale: [1.18, 1.0, 0.78] });
  sph(body, 0.21, JACKET_D, 0, 0.53, 0.01, { scale: [1.35, 0.55, 0.8] }); // shoulder yoke
  const shirtV = box(body, 0.20, 0.30, 0.045, SHIRT, 0, 0.43, -0.16);      // tee under jacket
  shirtV.rotation.x = 0.1;
  box(body, 0.035, 0.44, 0.02, GOLD, 0, 0.40, -0.185, { cast: false });    // gold zipper line
  // reflective back stripes + geometric crown emblem (the camera-facing side)
  box(body, 0.34, 0.05, 0.03, GOLD, 0, 0.50, 0.172, { cast: false, emissive: 0x8a5f00, emissiveIntensity: 0.5 });
  box(body, 0.34, 0.035, 0.03, ORANGE, 0, 0.30, 0.168, { cast: false, emissive: 0x7a2c00, emissiveIntensity: 0.4 });
  box(body, 0.17, 0.035, 0.025, GOLD, 0, 0.355, 0.185, { cast: false });   // crown base
  [-0.06, 0, 0.06].forEach((x, i) => box(body, 0.028, i === 1 ? 0.085 : 0.06, 0.025, GOLD, x, 0.40, 0.185, { cast: false }));
  // collar + neck
  const collar = cyl(body, 0.105, 0.13, 0.10, JACKET_D, 0, 0.60, 0.01, { seg: 16 });
  collar.scale.z = 0.8;
  cyl(body, 0.055, 0.065, 0.10, SKIN, 0, 0.64, 0, { seg: 12 }); // neck

  // ---- head: detailed face + modern hairstyle ----------------------------
  const head = new THREE.Group();
  head.position.set(0, 0.65, 0);
  body.add(head);
  sph(head, 0.112, SKIN, 0, 0.085, 0, { scale: [0.92, 1.08, 0.98] });          // skull
  sph(head, 0.095, SKIN, 0, 0.0, -0.018, { scale: [0.9, 0.82, 0.9] });          // jaw/chin
  sph(head, 0.10, BEARD, 0, 0.005, -0.022, { scale: [0.88, 0.66, 0.76], cast: false }); // trimmed beard
  let eyeL = null, eyeR = null;
  [-1, 1].forEach(side => {
    sph(head, 0.028, SKIN, side * 0.104, 0.082, 0.005, { scale: [0.55, 1, 0.8] }); // ears
    // eyes (white + iris), angled brows — captured so the idle can blink
    const ew = sph(head, 0.019, 0xffffff, side * 0.042, 0.105, -0.100, { scale: [1.25, 0.72, 0.45], cast: false });
    ew.userData.baseScaleY = ew.scale.y;
    if (side < 0) eyeL = ew; else eyeR = ew;
    sph(head, 0.010, 0x1a120c, side * 0.042, 0.105, -0.112, { cast: false });
    const brow = box(head, 0.054, 0.012, 0.012, HAIR, side * 0.044, 0.137, -0.102, { cast: false });
    brow.rotation.z = -side * 0.16; brow.rotation.x = -0.18;
    // faded sideburns blending into the beard
    box(head, 0.022, 0.085, 0.05, HAIR, side * 0.096, 0.055, -0.03, { cast: false });
  });
  // nose + mouth over the beard line
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.05, 8), mat(SKIN));
  nose.position.set(0, 0.062, -0.118); nose.rotation.x = -Math.PI / 2 + 0.25; head.add(nose);
  box(head, 0.054, 0.011, 0.012, 0x6d3a2d, 0, 0.020, -0.104, { cast: false });   // mouth
  // hairstyle: sculpted cap + textured swept top + fringe (fade on the sides)
  sph(head, 0.118, HAIR, 0, 0.158, 0.018, { scale: [1.0, 0.72, 1.02] });
  [-0.055, -0.02, 0.02, 0.055].forEach((x, i) => {
    const tuft = box(head, 0.04, 0.035, 0.11, HAIR, x, 0.225 - Math.abs(i - 1.5) * 0.008, -0.01);
    tuft.rotation.x = -0.35 - i * 0.04; tuft.rotation.z = (i - 1.5) * 0.12;
  });
  const fringe = box(head, 0.17, 0.04, 0.045, HAIR, 0, 0.185, -0.088);
  fringe.rotation.x = -0.3;
  [-1, 1].forEach(side => box(head, 0.024, 0.10, 0.13, HAIR, side * 0.098, 0.13, 0.012, { cast: false })); // low fade

  // ---- arms: shoulder pivot -> elbow pivot -> hand ------------------------
  function arm(side) {
    const sh = new THREE.Group();
    sh.position.set(side * 0.245, 0.52, 0);
    body.add(sh);
    sph(sh, 0.085, JACKET, side * 0.015, 0.01, 0, { scale: [1.1, 0.9, 0.95] }); // shoulder pad
    const up = cyl(sh, 0.058, 0.05, 0.30, JACKET, side * 0.025, -0.16, 0, { seg: 12 });
    up.rotation.z = side * 0.08;
    const elbow = new THREE.Group();
    elbow.position.set(side * 0.045, -0.30, 0);
    sh.add(elbow);
    sph(elbow, 0.052, JACKET_D, 0, 0, 0);
    cyl(elbow, 0.047, 0.040, 0.18, JACKET_D, 0, -0.10, 0, { seg: 12 });        // forearm sleeve
    cyl(elbow, 0.043, 0.040, 0.05, GOLD, 0, -0.205, 0, { seg: 12, cast: false }); // cuff band
    cyl(elbow, 0.038, 0.034, 0.09, SKIN, 0, -0.26, 0, { seg: 12 });            // wrist/forearm skin
    sph(elbow, 0.045, SKIN, 0, -0.325, -0.005, { scale: [0.85, 1.15, 0.9] });  // hand
    box(elbow, 0.055, 0.07, 0.035, SKIN, 0, -0.335, -0.035, { cast: false });  // fingers block
    return { sh, elbow };
  }
  const aL = arm(-1), aR = arm(1);

  // ---- legs: hip pivot -> knee pivot -> sneaker ---------------------------
  function leg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.105, -0.01, 0);
    body.add(hip);
    sph(hip, 0.095, PANTS, side * 0.01, -0.03, 0, { scale: [1, 1.15, 0.95] });
    cyl(hip, 0.085, 0.065, 0.42, PANTS, side * 0.012, -0.23, 0, { seg: 14 });  // thigh
    const pocket = box(hip, 0.04, 0.15, 0.14, PANTS_D, side * 0.088, -0.24, 0.01); // cargo pocket
    pocket.rotation.z = side * 0.05;
    const knee = new THREE.Group();
    knee.position.set(side * 0.015, -0.45, 0);
    hip.add(knee);
    sph(knee, 0.062, PANTS, 0, 0, -0.008, { scale: [1, 0.85, 0.9] });
    cyl(knee, 0.062, 0.048, 0.40, PANTS, side * 0.004, -0.21, 0.005, { seg: 14 }); // shin
    box(knee, 0.10, 0.05, 0.10, PANTS_D, 0, -0.40, 0.01);                          // ankle cuff
    // chunky sneaker: white sole, navy/orange upper, pale toe cap
    box(knee, 0.105, 0.045, 0.29, WHITE, side * 0.005, -0.455, -0.055);
    box(knee, 0.095, 0.075, 0.26, JACKET, side * 0.005, -0.405, -0.045);
    box(knee, 0.096, 0.045, 0.10, ORANGE, side * 0.005, -0.415, -0.145, { cast: false });
    sph(knee, 0.05, WHITE, side * 0.005, -0.42, -0.185, { scale: [0.95, 0.55, 0.8] });
    return { hip, knee };
  }
  const lL = leg(-1), lR = leg(1);

  // realistic cloth/skin/hair response: woven bump on garments, matte skin/hair
  {
    const fabric = fabricBumpTexture();
    const cloth = (color, rough, bumpScale) => new THREE.MeshStandardMaterial({ color, roughness: rough, bumpMap: fabric, bumpScale, envMapIntensity: 0.45 });
    const byHex = new Map();
    const pick = hex => {
      if (!byHex.has(hex)) {
        let m = null;
        if (hex === JACKET) m = cloth(JACKET, 0.92, 0.5);
        else if (hex === JACKET_D) m = cloth(JACKET_D, 0.95, 0.5);
        else if (hex === PANTS) m = cloth(PANTS, 0.95, 0.8);
        else if (hex === PANTS_D) m = cloth(PANTS_D, 0.95, 0.8);
        else if (hex === SKIN) m = new THREE.MeshStandardMaterial({ color: SKIN, roughness: 0.55, envMapIntensity: 0.5 });
        else if (hex === HAIR || hex === BEARD) m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.88, envMapIntensity: 0.4 });
        else if (hex === GOLD) m = new THREE.MeshStandardMaterial({ color: GOLD, metalness: 0.8, roughness: 0.35, envMapIntensity: 0.9 });
        else if (hex === WHITE) m = new THREE.MeshStandardMaterial({ color: WHITE, roughness: 0.55, envMapIntensity: 0.6 });
        else if (hex === ORANGE) m = new THREE.MeshStandardMaterial({ color: ORANGE, roughness: 0.5, envMapIntensity: 0.6 });
        byHex.set(hex, m);
      }
      return byHex.get(hex);
    };
    root.traverse(o => { if (o.isMesh && o.material && o.material.color) { const m = pick(o.material.color.getHex()); if (m) o.material = m; } });
  }
  // soft contact shade grounding KING on the road (fades/shrinks as he jumps)
  const contactShadow = new THREE.Mesh(new THREE.CircleGeometry(0.34, 20),
    new THREE.MeshBasicMaterial({ map: radialShadowTexture(), transparent: true, depthWrite: false }));
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.015;
  contactShadow.scale.set(1, 1.7, 1);
  contactShadow.renderOrder = 2;
  root.add(contactShadow);

  root.traverse(o => { if (o.isMesh) o.receiveShadow = false; });
  return {
    group: root, body, head, contactShadow, eyeL, eyeR,
    armL: aL.sh, armR: aR.sh, elbowL: aL.elbow, elbowR: aR.elbow,
    legL: lL.hip, legR: lR.hip, kneeL: lL.knee, kneeR: lR.knee,
  };
}

// ---- KING outfit skins (Store) -------------------------------------------
// Recolours by each part's ORIGINAL hex (tagged on first application), so any
// sequence of switches works. Materials are cloned before mutation because a
// few outfit materials come from the shared module cache.
export const KING_SKIN_PALETTES = {
  king:  { jacket: 0x232c3d, jacketD: 0x171d29, pants: 0x252b33, pantsD: 0x171c22, shirt: 0xf2ead9, trim: 0xffb52e, accent: 0xff6a1a, shoe: 0xf5f2ea },
  blue:  { jacket: 0x1e4f9e, jacketD: 0x14335f, pants: 0x1b2f52, pantsD: 0x101c33, shirt: 0xd9ecff, trim: 0x67e8f9, accent: 0x38bdf8, shoe: 0xe8f4ff },
  black: { jacket: 0x232326, jacketD: 0x121214, pants: 0x1c1c20, pantsD: 0x111113, shirt: 0x45454d, trim: 0xffb52e, accent: 0xff4757, shoe: 0xd8d8dc },
};
const _KING_ROLE_BY_HEX = {
  0x232c3d: 'jacket', 0x171d29: 'jacketD', 0x252b33: 'pants', 0x171c22: 'pantsD',
  0xf2ead9: 'shirt', 0xffb52e: 'trim', 0xff6a1a: 'accent', 0xf5f2ea: 'shoe',
};
export function applyKingSkin(king, skinId) {
  const pal = KING_SKIN_PALETTES[skinId] || KING_SKIN_PALETTES.king;
  const owned = new Set();
  king.group.traverse(o => {
    if (!o.isMesh || !o.material || !o.material.color) return;
    const m = o.material;
    if (m.userData.baseHex === undefined) m.userData.baseHex = m.color.getHex();
    if (_KING_ROLE_BY_HEX[m.userData.baseHex] && !m.userData.skinOwned) {
      const cl = m.clone();
      cl.userData.baseHex = m.userData.baseHex;
      cl.userData.skinOwned = true;
      o.material = cl;
    }
    if (o.material.userData.skinOwned) owned.add(o.material);
  });
  owned.forEach(m => {
    const role = _KING_ROLE_BY_HEX[m.userData.baseHex];
    const c = new THREE.Color(pal[role]);
    m.color.copy(c);
    if (m.emissive && m.emissiveIntensity > 0) m.emissive.copy(c).multiplyScalar(0.45);
  });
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
  g.position.set(0, 0.52, 0.30); // backpack sits on KING's torso (body origin = pelvis)
  freezeStatic(g, new Set(flames)); // flames keep scaling every frame
  return { group: g, flames };
}

export function buildShieldBubble() {
  const g = new THREE.Group();
  const s = new THREE.Mesh(new THREE.SphereGeometry(1.38, 24, 16),
    new THREE.MeshStandardMaterial({ color: 0x4db8ff, transparent: true, opacity: 0.18, roughness: 0.1, metalness: 0.1, depthWrite: false, side: THREE.DoubleSide }));
  s.position.y = 0.98; s.scale.y = 1.18; g.add(s);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.045, 8, 40),
    new THREE.MeshStandardMaterial({ color: 0x9fdcff, emissive: 0x2a90dd, emissiveIntensity: 1.2, transparent: true, opacity: 0.85 }));
  rim.position.y = 0.98; rim.rotation.x = Math.PI / 2; g.add(rim);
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
  g.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = false;
    const hex = o.material && o.material.color ? o.material.color.getHex() : 0;
    if (hex === color) o.material = paintMat(color); // lacquered body panels
    else if (hex === 0x22384a || hex === 0x1b2c3d || hex === 0x1e2e40) o.material = _glassMat; // dark reflective glass
  });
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
  banner.position.y = 2.26; banner.castShadow = true; g.add(banner); // bottom edge at 1.86 m — KING (1.84 m) ducks/slides safely beneath it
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
    _coinMat = new THREE.MeshStandardMaterial({ color: 0xe8bc3a, metalness: 0.75, roughness: 0.3, emissive: 0x8a5f00, emissiveIntensity: 0.3, envMapIntensity: 0.9 });
    const coinTex = makeTextTexture(['₹'], { w: 128, h: 128, bg: '#e8bc3a', fg: '#8a5f00', fontPx: 84 });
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
// ---- periodic roadside landmarks (school / shrine appearances) -----------
// Compact, recognisable set pieces built once and reused by the spawn system
// in main.js. Fronts face the road (+X for the school on the left verge,
// -X for the shrine on the right verge); main.js positions the group.
export function buildSchoolLandmark() {
  const g = new THREE.Group();
  const CREAM = 0xe6d3a3, PLINTH = 0x9a8a72, TRIM = 0x2b5aa8, DARKWIN = 0x22344d;
  box(g, 11, 0.08, 14, 0xb8a888, 1.2, 0.04, 0, { cast: false }); // sandy yard
  box(g, 5.6, 0.5, 10.6, PLINTH, 0, 0.25, 0);                    // plinth
  box(g, 5, 6.2, 10, CREAM, 0, 3.6, 0);                          // main block
  box(g, 5.5, 0.35, 10.5, TRIM, 0, 6.85, 0);                     // blue roof slab
  box(g, 5.5, 0.16, 10.5, 0xf2ead9, 0, 0.62, 0);                 // string course
  [2.1, 4.5].forEach(y => [-4, -2, 0, 2, 4].forEach(z => box(g, 0.08, 1.15, 1.25, DARKWIN, 2.53, y, z, { cast: false })));
  box(g, 0.1, 2.3, 1.5, 0x3a2a1c, 2.53, 1.65, 0, { cast: false }); // doorway
  [-1.15, 1.15].forEach(z => cyl(g, 0.11, 0.13, 2.6, 0xf2ead9, 3.7, 1.8, z, { seg: 10 })); // porch pillars
  box(g, 2.3, 0.22, 3.1, TRIM, 3.3, 3.2, 0);                     // porch slab
  signPlane(g, 7.2, 1.15, ['राजकीय विद्यालय अरर्राज', 'GOVT. SCHOOL • ARERAJ'], { w: 768, h: 128, bg: '#1b3a6b', fg: '#ffffff', accent: '#ffb52e', fontPx: 52 }, 2.56, 5.85, 0, Math.PI / 2);
  // boundary wall + gate pillars (front, gap in the middle)
  [-3.9, 3.9].forEach(z => box(g, 0.25, 0.95, 4.6, PLINTH, 4.8, 0.48, z));
  [-1.35, 1.35].forEach(z => box(g, 0.55, 1.45, 0.55, CREAM, 4.8, 0.72, z));
  box(g, 0.3, 0.18, 3.2, TRIM, 4.8, 1.5, 0);                     // gate beam
  // flag pole with tricolour in the yard
  cyl(g, 0.045, 0.06, 7.2, 0x8a8f94, 3.9, 3.6, -4.3, { seg: 8 });
  [[0xff9933, 6.75], [0xf5f2ea, 6.45], [0x2e9e4f, 6.15]].forEach(([c, y]) => box(g, 0.03, 0.28, 0.95, c, 3.9, y, -3.8, { cast: false }));
  box(g, 0.035, 0.12, 0.3, 0x22344d, 3.9, 6.45, -3.8, { cast: false }); // chakra hint
  // two yard trees
  [-5.6, 5.6].forEach(z => {
    cyl(g, 0.09, 0.14, 1.9, 0x6b4a2f, 4.1, 0.95, z, { seg: 8 });
    sph(g, 0.95, 0x4b6b34, 4.1, 2.5, z, { scale: [1, 0.85, 1] });
    sph(g, 0.62, 0x5a7d3d, 4.0, 3.15, z + 0.3, { scale: [1, 0.85, 1] });
  });
  freezeStatic(g);
  return g;
}
export function buildTempleLandmark() {
  const g = new THREE.Group();
  const PINK = 0xcf8a94, PINK_D = 0xa85f6d, CREAM = 0xf0e2c8, GOLD = 0xd9a441;
  box(g, 5.2, 0.3, 6.2, PINK_D, 0, 0.15, 0, { cast: false });   // courtyard slab
  box(g, 4.2, 0.35, 5.2, PINK, 0, 0.45, 0);                     // plinth steps
  box(g, 3.8, 0.3, 4.6, PINK_D, 0, 0.75, 0);
  box(g, 3, 2.3, 3.6, PINK, 0, 2.05, 0);                       // sanctum block
  box(g, 3.3, 0.22, 3.9, CREAM, 0, 3.3, 0);                    // cornice
  box(g, 0.1, 1.75, 1.05, 0x2b1d16, -1.53, 1.8, 0, { cast: false }); // doorway (road face -X)
  [-1.35, 1.35].forEach(z => cyl(g, 0.09, 0.11, 2.1, CREAM, -2.15, 1.95, z, { seg: 10 })); // porch pillars
  box(g, 1.5, 0.18, 3.3, PINK_D, -2.05, 3.05, 0);              // porch roof
  cyl(g, 0.03, 0.15, 0.24, GOLD, -2.05, 2.8, 0, { seg: 10, cast: false }); // hanging bell
  // marigold garland over the door
  for (let i = 0; i <= 6; i++) {
    const z = -0.9 + i * 0.3;
    const y = 2.62 + Math.sin((i / 6) * Math.PI) * 0.32;
    sph(g, 0.075, i % 2 ? 0xffb52e : 0xff7a1a, -1.66, y, z, { cast: false });
  }
  // tapering shikhara + golden kalash + red dhvaja flag
  box(g, 2.2, 0.95, 2.8, CREAM, 0, 3.85, 0);
  box(g, 1.6, 0.85, 2.2, PINK, 0, 4.7, 0);
  box(g, 1.05, 0.75, 1.6, CREAM, 0, 5.45, 0);
  sph(g, 0.78, GOLD, 0, 5.95, 0, { scale: [1, 0.88, 1] });
  cyl(g, 0.03, 0.17, 0.55, GOLD, 0, 6.75, 0, { seg: 10 });
  cyl(g, 0.02, 0.02, 0.85, 0x8a8f94, 0, 7.3, 0, { seg: 6, cast: false });
  box(g, 0.03, 0.34, 0.72, 0xd83a2e, 0, 7.55, 0.38, { cast: false }); // dhvaja
  signPlane(g, 1.9, 0.52, ['श्री मंदिर'], { w: 384, h: 112, bg: '#8a1f2d', fg: '#ffe9b0', fontPx: 76 }, -1.56, 2.95, 0, -Math.PI / 2);
  freezeStatic(g);
  return g;
}

export function buildSomeshwarnathTemple() {
  const g = new THREE.Group();
  const PINK = 0xe3a1b2, PINK_D = 0xd68ca2, GOLD = 0xd9a52e, WHITE = 0xf3ead9; // weathered temple pink/gold

  // --- pond (sarovar) with ghat steps, between road and temple
  const pond = new THREE.Mesh(new THREE.PlaneGeometry(24, 17), new THREE.MeshStandardMaterial({ color: 0x517f78, roughness: 0.07, metalness: 0.55, emissive: 0x0d4d44, emissiveIntensity: 0.15, envMapIntensity: 1.25 }));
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

  // plaster-scan variation on the pink/white walls (dedicated clones)
  {
    const plasterTex = noiseTexture({ size: 256, base: '#f4eee6', seed: 31, grain: 0.10, blotches: ['rgba(120,100,70,0.10)', 'rgba(255,255,255,0.10)'] });
    if (plasterTex) {
      plasterTex.repeat.set(3, 3);
      const pm = {};
      g.traverse(o => {
        if (o.isMesh && o.material && o.material.color) {
          const hex = o.material.color.getHex();
          if (hex === PINK || hex === PINK_D || hex === WHITE) {
            if (!pm[hex]) pm[hex] = new THREE.MeshStandardMaterial({ color: hex, map: plasterTex, roughness: 0.92, envMapIntensity: 0.5 });
            o.material = pm[hex];
          }
        }
      });
    }
  }
  g.traverse(o => { if (o.isMesh) o.receiveShadow = true; });
  freezeStatic(g); // 122 static meshes — only the temple group itself travels
  return g;
}

// ---------------------------------------------------------------- SOMESHWARNATH MANDIR — CELESTIAL SKY APPEARANCE
// A miniature, glowing replica of the same Someshwarnath Mandir complex that
// KING passes on the road (pink shrines, twin golden domes with kalash
// finials, the white multi-storey block and pond terrace from the owner's
// photos), presented as a divine vision floating above the horizon during
// the temple approach. Facing the player (+Z) so it reads from the chase
// camera. All temple materials are dedicated (not the shared cache) so the
// whole vision can fade in/out cleanly; local matrices are frozen — only the
// root group, rays, halo ring, clouds and particles animate.
export function buildSomeshwarnathSkyTemple() {
  const root = new THREE.Group();
  const temple = new THREE.Group();
  root.add(temple);

  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: o.roughness ?? 0.75, metalness: o.metalness ?? 0.05, ...(o.map ? { map: o.map } : {}), ...(o.emissive ? { emissive: o.emissive, emissiveIntensity: o.emissiveIntensity ?? 0.6 } : {}) });
  const plasterSky = noiseTexture({ size: 256, base: '#f4eee6', seed: 47, grain: 0.09, blotches: ['rgba(120,100,70,0.08)', 'rgba(255,255,255,0.10)'] }); if (plasterSky) plasterSky.repeat.set(2, 2);
  const PINK = std(0xe3a1b2, { map: plasterSky }), PINK_D = std(0xd68ca2, { map: plasterSky }), CREAM = std(0xf3ead9, { roughness: 0.85, map: plasterSky });
  const GOLD = std(0xf6bd3a, { metalness: 0.75, roughness: 0.25, emissive: 0x7a4d00, emissiveIntensity: 0.35 });
  const DARK = std(0x2b2118, { roughness: 0.6 });
  const GLOW = std(0x8a5f00, { emissive: 0xffb52e, emissiveIntensity: 1.3, roughness: 0.4 });
  const POND = std(0x5f9a8f, { metalness: 0.5, roughness: 0.12, emissive: 0x0d4d44, emissiveIntensity: 0.3 });
  const RED = std(0xc62828), SAFFRON = std(0xff7a1a), GREEN = std(0x55803d, { roughness: 0.95 });
  const sb = (parent, w, h, d, m, x, y, z, o = {}) => box(parent, w, h, d, 0xffffff, x, y, z, { ...o, material: m });
  const sc = (parent, r1, r2, h, m, x, y, z, o = {}) => cyl(parent, r1, r2, h, 0xffffff, x, y, z, { ...o, material: m });
  const ss = (parent, r, m, x, y, z, o = {}) => sph(parent, r, 0xffffff, x, y, z, { ...o, material: m });

  // stepped plinth + reflective pond terrace across the front (photo: pond before the mandir)
  sb(temple, 18, 1.0, 10, PINK_D, 0, 0.5, 0);
  sb(temple, 16, 0.8, 8.6, PINK, 0, 1.35, 0);
  sb(temple, 14, 0.7, 7.2, CREAM, 0, 2.05, 0);
  sb(temple, 11, 0.22, 1.9, POND, 0, 2.45, 3.1, { cast: false });
  sb(temple, 11.4, 0.14, 0.3, GOLD, 0, 2.5, 4.15, { cast: false });

  // main shrine with the big golden dome (left in photos)
  const main = new THREE.Group(); main.position.set(-3.4, 2.4, -0.8); temple.add(main);
  sb(main, 6.4, 4.2, 5, PINK, 0, 2.1, 0);
  sb(main, 7.0, 0.45, 5.6, CREAM, 0, 4.4, 0);
  sb(main, 7.1, 0.32, 5.7, GOLD, 0, 4.78, 0);
  sc(main, 2.1, 2.45, 1.0, GOLD, 0, 5.45, 0, { seg: 20 });
  const dome1 = ss(main, 2.15, GOLD, 0, 6.3, 0, { scale: [1, 0.95, 1] });
  const fin1 = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.15, 10), GOLD);
  fin1.position.set(0, 8.6, 0); fin1.castShadow = false; main.add(fin1);
  sc(main, 0.045, 0.045, 2.2, GOLD, 0, 9.4, 0, { seg: 8, cast: false });
  const pennant = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.5, 4), SAFFRON);
  pennant.position.set(0.7, 10.2, 0); pennant.rotation.z = -Math.PI / 2; pennant.scale.z = 0.15; pennant.castShadow = false; main.add(pennant);
  sb(main, 1.3, 2.8, 1.3, PINK_D, 0, 1.4, 2.85);                       // entrance porch
  sb(main, 1.1, 2.0, 0.16, DARK, 0, 1.0, 3.55, { cast: false });      // doorway
  signPlane(main, 3.8, 0.8, ['॥ श्री सोमेश्वरनाथ महादेव ॥'], { w: 640, h: 128, bg: '#7a1f1f', fg: '#ffe9a8', fontPx: 46 }, 0, 3.6, 3.56);
  [-2.1, 0, 2.1].forEach(x => sb(main, 0.9, 1.05, 0.1, x === 0 ? DARK : GLOW, x, 3.0, 2.53, { cast: false }));

  // second golden-dome shrine (right in photos)
  const shrine2 = new THREE.Group(); shrine2.position.set(4.8, 2.4, -1.0); temple.add(shrine2);
  sb(shrine2, 5, 3.4, 4.2, PINK, 0, 1.7, 0);
  sb(shrine2, 5.5, 0.4, 4.7, CREAM, 0, 3.6, 0);
  sc(shrine2, 1.7, 2.0, 0.85, GOLD, 0, 4.25, 0, { seg: 18 });
  ss(shrine2, 1.8, GOLD, 0, 5.0, 0, { scale: [1, 0.95, 1] });
  const fin2 = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.95, 10), GOLD);
  fin2.position.set(0, 7.0, 0); fin2.castShadow = false; shrine2.add(fin2);
  [-1.4, 0, 1.4].forEach(x => sb(shrine2, 0.8, 0.95, 0.1, x === 0 ? GLOW : DARK, x, 2.2, 2.13, { cast: false }));

  // white multi-storey block (left of the photos) with its own small dome
  const whiteB = new THREE.Group(); whiteB.position.set(-8.6, 2.4, -1.4); temple.add(whiteB);
  sb(whiteB, 4.6, 5.6, 4, CREAM, 0, 2.8, 0);
  sb(whiteB, 5.0, 0.35, 4.4, PINK, 0, 5.75, 0);
  [-1.25, 0, 1.25].forEach(x => [1.7, 3.3].forEach((y, r) => sb(whiteB, 0.85, 1.05, 0.1, (r === 1 && x === 0) ? GLOW : DARK, x, y, 2.03, { cast: false })));
  sc(whiteB, 1.0, 1.35, 1.0, CREAM, 0, 6.4, 0, { seg: 16 });
  const wcone = new THREE.Mesh(new THREE.ConeGeometry(1.35, 1.6, 16), CREAM);
  wcone.position.set(0, 7.7, 0); wcone.castShadow = false; whiteB.add(wcone);
  ss(whiteB, 0.2, GOLD, 0, 8.7, 0, { cast: false });

  // pink side building (right in photos)
  const sideB = new THREE.Group(); sideB.position.set(8.6, 2.4, -1.2); temple.add(sideB);
  sb(sideB, 4.2, 3.1, 3.6, PINK, 0, 1.55, 0);
  sb(sideB, 4.6, 0.32, 4.0, CREAM, 0, 3.25, 0);
  [-1.1, 0, 1.1].forEach((x, i) => sb(sideB, 0.8, 0.9, 0.1, i === 1 ? GLOW : DARK, x, 1.9, 1.83, { cast: false }));

  // entrance torana arch in front of the shrines, gold finials on its pillars
  const arch = new THREE.Group(); arch.position.set(0.6, 2.4, 2.6); temple.add(arch);
  [-2.0, 2.0].forEach(x => {
    sb(arch, 0.7, 3.8, 0.7, DARK, x, 1.9, 0);
    ss(arch, 0.34, GOLD, x, 4.05, 0, { cast: false });
  });
  sb(arch, 4.9, 0.75, 0.8, DARK, 0, 3.95, 0);
  signPlane(arch, 4.2, 0.7, ['श्री सोमेश्वरनाथ मंदिर • ARERAJ'], { w: 768, h: 128, bg: '#2b2118', fg: '#ffd76a', fontPx: 44 }, 0, 3.95, 0.44);

  // festive pennant strings across the front (red/orange ropes in the photos)
  [-1, 1].forEach(sgn => {
    sc(temple, 0.07, 0.09, 5.2, GOLD, sgn * 7.6, 4.9, 3.4, { seg: 8, cast: false });
  });
  for (let i = 0; i < 9; i++) {
    const x = -7.6 + i * 1.9;
    const sag = Math.sin((i / 8) * Math.PI) * 0.55;
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.6, 3), [RED, SAFFRON, GOLD][i % 3]);
    f.position.set(x, 7.45 - sag, 3.4); f.rotation.x = Math.PI; f.scale.z = 0.25; f.castShadow = false; temple.add(f);
  }
  sc(temple, 0.035, 0.035, 15.6, RED, 0, 7.55, 3.4, { rz: Math.PI / 2, seg: 6, cast: false });

  // trees flanking the complex (photo: trees behind the pond)
  [[-10.5, -3.2], [10.6, -3.4]].forEach(([x, z]) => {
    sc(temple, 0.18, 0.26, 2.6, std(0x6b4a2f), x, 4.6, z, { seg: 8, cast: false });
    ss(temple, 1.5, GREEN, x, 6.6, z, { scale: [1, 0.85, 1], cast: false });
    ss(temple, 1.05, GREEN, x + 1.0, 5.9, z + 0.5, { cast: false });
  });

  // collect every temple material so the vision can fade as one
  const mats = [];
  temple.traverse(o => {
    if (o.isMesh) {
      o.castShadow = false; o.receiveShadow = false;
      (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => {
        if (m && !mats.includes(m)) {
          m.transparent = true;
          if (m.userData.baseOpacity === undefined) m.userData.baseOpacity = m.opacity ?? 1;
          mats.push(m);
        }
      });
    }
  });
  freezeStatic(temple); // rigid miniature — only the root group moves

  // soft golden halo behind the temple + an orbiting bead ring around the domes
  const haloMat = new THREE.MeshBasicMaterial({ color: 0xffc95e, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const halo = new THREE.Mesh(new THREE.SphereGeometry(7.6, 24, 16), haloMat);
  halo.position.set(0, 4.6, -3.6); halo.scale.set(1.3, 1.0, 0.32); halo.renderOrder = 2; root.add(halo);
  const ringGroup = new THREE.Group(); ringGroup.position.set(0.4, 5.6, -0.4); root.add(ringGroup);
  const beadGeo = new THREE.SphereGeometry(0.17, 8, 6);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const bead = new THREE.Mesh(beadGeo, haloMat);
    bead.position.set(Math.cos(a) * 6.6, Math.sin(a) * 4.4, 0);
    ringGroup.add(bead);
  }
  ringGroup.renderOrder = 3;

  // volumetric-feel god rays: additive tilted cones falling from the domes
  const rayMat = new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const rayGeo = new THREE.ConeGeometry(1.15, 13, 12, 1, true);
  const rays = [];
  [[-4.2, -1, 0.30, 0.07], [-1.6, 0.6, 0.12, -0.08], [1.2, -0.6, -0.08, 0.10], [4.3, 0, -0.28, -0.04], [0.2, 1.6, 0.0, 0.18], [-7.5, 0.5, 0.42, 0.12]].forEach(([x, z, rz, rx]) => {
    const ray = new THREE.Mesh(rayGeo, rayMat);
    ray.position.set(x, 0.4, z); ray.rotation.z = rz; ray.rotation.x = rx;
    ray.renderOrder = 4; root.add(ray); rays.push(ray);
  });

  // cloud bank cradling the base + a few distant companion clouds
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0, roughness: 1, depthWrite: false });
  const clouds = new THREE.Group(); root.add(clouds);
  const cloudGeoShared = new THREE.SphereGeometry(1, 14, 10);
  [[-6.5, -0.6, 1.5, 0], [-3.4, -1.1, 0.5, 0], [0, -1.3, 1.8, 0], [3.6, -1.0, -0.4, 0], [6.8, -0.5, 1.4, 0],
   [-2, 0.2, 3.2, 0], [2.4, 0.1, 3.4, 0], [-9.5, 2.6, -3, 1], [9.8, 3.0, -2.6, 1], [-5.5, 5.2, -4.5, 1], [6.2, 6.0, -4.2, 1]
  ].forEach(([x, y, z, far]) => {
    const c = new THREE.Mesh(cloudGeoShared, cloudMat);
    const s = far ? 2.6 : 1.7;
    c.position.set(x, y, z); c.scale.set(s * 1.7, s * 0.52, s * 1.05);
    c.castShadow = false; c.receiveShadow = false; c.renderOrder = 1;
    clouds.add(c);
  });

  // drifting golden motes (one Points draw call; the group slowly rotates)
  let seed = 1234567;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const N = 80, pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const a = rnd() * Math.PI * 2, r = 2 + rnd() * 8;
    pos[i * 3] = Math.cos(a) * r;
    pos[i * 3 + 1] = -1.5 + rnd() * 11;
    pos[i * 3 + 2] = Math.sin(a) * r * 0.55;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const particleMat = new THREE.PointsMaterial({ color: 0xffd76a, size: 0.22, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  const particles = new THREE.Points(pGeo, particleMat);
  particles.position.set(0, 2, 0); particles.renderOrder = 5; particles.frustumCulled = false;
  root.add(particles);

  return { group: root, temple, mats, goldMat: GOLD, rays, rayMat, haloMat, ringGroup, clouds, cloudMat, particles, particleMat };
}
