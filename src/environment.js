// ARERAJ RUNNER — recycling road environment.
// A straightened, reusable representation of Areraj's main pucca road:
// market shops with Hindi/English signboards, plaster houses, trees and
// electric poles, with the Someshwarnath Mandir + pond inserted at its
// real landmark position on the right. See MAP_NOTES.md for the honest
// limits of this reconstruction (no GIS survey data was available).
import * as THREE from 'three';
import { makeTextTexture, signPlane, freezeStatic, noiseTexture } from './models.js';

export const SEG_LEN = 20;
const SEG_COUNT = 9;

function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

// ---- facade textures (cached variants) -----------------------------------
function facadeTexture({ base, shop = null, floors = 2, cols = 3, shutter = false }) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  // subtle plaster noise
  g.fillStyle = 'rgba(0,0,0,0.05)';
  for (let i = 0; i < 700; i++) g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  // rain streaks running down from the window rows
  for (let i = 0; i < 14; i++) {
    g.fillStyle = 'rgba(70,58,40,' + (0.05 + Math.random() * 0.07).toFixed(3) + ')';
    g.fillRect(20 + Math.random() * 216, 60 + Math.random() * 60, 2 + Math.random() * 3, 40 + Math.random() * 70);
  }
  const rows = floors;
  for (let r = 0; r < rows; r++) {
    const y = 24 + r * (shop ? 62 : 78);
    if (shop && r === 0) continue;
    for (let col = 0; col < cols; col++) {
      const x = 22 + col * (212 / cols);
      g.fillStyle = '#f4efe2'; g.fillRect(x - 3, y - 3, 40, 46);
      g.fillStyle = '#26313d'; g.fillRect(x, y, 34, 40);
      g.fillStyle = 'rgba(140,220,255,0.65)'; g.fillRect(x + 3, y + 3, 12, 14);
    }
  }
  if (shop) {
    g.fillStyle = shop.bg || '#ffffff'; g.fillRect(0, 168, 256, 40);
    g.fillStyle = shop.fg || '#333'; g.font = 'bold 24px Arial'; g.textAlign = 'center';
    g.fillText(shop.text, 128, 195);
    if (shutter) { g.fillStyle = '#7d8894'; g.fillRect(20, 212, 216, 40); g.fillStyle = '#5d6771'; for (let y = 218; y < 252; y += 6) g.fillRect(20, y, 216, 2); }
    else { g.fillStyle = '#2b2118'; g.fillRect(98, 212, 60, 44); }
  } else {
    g.fillStyle = '#4a3626'; g.fillRect(108, 206, 40, 50);
  }
  // dirt rising from the ground + darker foot band (walls are never clean)
  const grd = g.createLinearGradient ? g.createLinearGradient(0, 256 - 78, 0, 256) : null;
  if (grd && grd.addColorStop) {
    grd.addColorStop(0, 'rgba(58,44,28,0)'); grd.addColorStop(1, 'rgba(58,44,28,0.42)');
    g.fillStyle = grd; g.fillRect(0, 256 - 78, 256, 78);
  }
  g.fillStyle = 'rgba(58,44,28,0.28)'; g.fillRect(0, 244, 256, 12);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
let _facades = null;
let _dashTex = null, _dashMat = null;
function facades() {
  if (_facades) return _facades;
  _facades = [
    facadeTexture({ base: '#d8c49c', floors: 2 }),
    facadeTexture({ base: '#dfbcc0', floors: 2 }),
    facadeTexture({ base: '#b7ccbf', floors: 3 }),
    facadeTexture({ base: '#dcc9a0', floors: 2 }),
    facadeTexture({ base: '#cdb69c', floors: 3 }),
    facadeTexture({ base: '#ffffff', floors: 2, shop: { text: 'चाय • TEA STALL', fg: '#8a3b12' } }),
    facadeTexture({ base: '#f2e8ce', floors: 2, shop: { text: 'HOTEL ARERAJ', bg: '#1565c0', fg: '#ffffff' } }),
    facadeTexture({ base: '#ffd9a0', floors: 1, shop: { text: 'मिठाई • SWEETS', bg: '#e8c877', fg: '#7a3b00' }, shutter: true }),
    facadeTexture({ base: '#b9c9cf', floors: 2, shop: { text: 'MOBILE SHOP', bg: '#26313d', fg: '#7fd4ff' } }),
    facadeTexture({ base: '#efe0c8', floors: 1, shop: { text: 'किराना STORE', fg: '#2e6b2e' }, shutter: true }),
    facadeTexture({ base: '#f6e7d4', floors: 1, shop: { text: 'पन • PAAN & TEA', fg: '#6a1f4d' } }),
    facadeTexture({ base: '#ffffff', floors: 3, shop: { text: 'SHRI SOMESHWAR BHOJANALAY', bg: '#fff3e0', fg: '#8a3b12' } }),
  ];
  return _facades;
}

const asphaltTex = noiseTexture({ size: 512, base: '#6d6a64', seed: 11, grain: 0.17, cracks: 9, wheelTracks: true, blotches: ['rgba(52,50,46,0.13)', 'rgba(150,144,130,0.10)', 'rgba(120,110,92,0.10)'] });
if (asphaltTex) asphaltTex.repeat.set(1, 6); // full road width x ~3.3 m of travel per tile
const grassTexA = noiseTexture({ size: 256, base: '#55663a', seed: 23, grain: 0.2, blotches: ['rgba(70,84,40,0.25)', 'rgba(122,110,66,0.18)', 'rgba(40,52,26,0.20)'] });
const grassTexB = noiseTexture({ size: 256, base: '#5d6f3e', seed: 37, grain: 0.2, blotches: ['rgba(96,110,58,0.22)', 'rgba(130,116,72,0.16)', 'rgba(48,60,30,0.20)'] });
if (grassTexA) grassTexA.repeat.set(10, 3);
if (grassTexB) grassTexB.repeat.set(10, 3);
const concreteTex = noiseTexture({ size: 256, base: '#b8ab90', seed: 41, grain: 0.14, blotches: ['rgba(105,92,68,0.14)', 'rgba(210,198,170,0.12)'] });
if (concreteTex) concreteTex.repeat.set(1, 10);
const leafTex = noiseTexture({ size: 256, base: '#466f38', seed: 53, grain: 0.26, blotches: ['rgba(30,52,20,0.28)', 'rgba(110,140,70,0.20)', 'rgba(140,150,80,0.12)'] });
if (leafTex) leafTex.repeat.set(2, 2);
const barkTex = noiseTexture({ size: 256, base: '#6b5138', seed: 67, grain: 0.2, streaks: true, blotches: ['rgba(46,34,20,0.25)', 'rgba(140,116,84,0.16)'] });
const MATS = {
  asphalt: new THREE.MeshStandardMaterial({ map: asphaltTex, bumpMap: asphaltTex, bumpScale: 0.5, roughness: 0.94, envMapIntensity: 0.45 }),
  lineW: new THREE.MeshStandardMaterial({ color: 0xe3ddca, roughness: 0.85, envMapIntensity: 0.4 }), // worn paint, never pure white
  lineY: new THREE.MeshStandardMaterial({ color: 0xc9a227, roughness: 0.85, envMapIntensity: 0.4 }),
  shoulder: new THREE.MeshStandardMaterial({ map: concreteTex, bumpMap: concreteTex, bumpScale: 0.3, color: 0xc9b992, roughness: 1, envMapIntensity: 0.4 }),
  walk: new THREE.MeshStandardMaterial({ map: concreteTex, bumpMap: concreteTex, bumpScale: 0.3, color: 0xb3a284, roughness: 1, envMapIntensity: 0.4 }),
  grassA: new THREE.MeshStandardMaterial({ map: grassTexA, bumpMap: grassTexA, bumpScale: 0.4, roughness: 1, envMapIntensity: 0.35 }),
  grassB: new THREE.MeshStandardMaterial({ map: grassTexB, bumpMap: grassTexB, bumpScale: 0.4, roughness: 1, envMapIntensity: 0.35 }),
  field: new THREE.MeshStandardMaterial({ map: grassTexB, color: 0xc2a35e, roughness: 1, envMapIntensity: 0.35 }), // dry harvested field tint over grass scan
  trunk: new THREE.MeshStandardMaterial({ map: barkTex, bumpMap: barkTex, bumpScale: 0.6, roughness: 1, envMapIntensity: 0.3 }),
  leafA: new THREE.MeshStandardMaterial({ map: leafTex, bumpMap: leafTex, bumpScale: 0.5, color: 0xb9c9a8, roughness: 1, envMapIntensity: 0.35 }),
  leafB: new THREE.MeshStandardMaterial({ map: leafTex, bumpMap: leafTex, bumpScale: 0.5, color: 0x9db894, roughness: 1, envMapIntensity: 0.35 }),
  pole: new THREE.MeshStandardMaterial({ color: 0x7d8894, roughness: 0.45, metalness: 0.85, envMapIntensity: 0.8 }),
  roof: new THREE.MeshStandardMaterial({ color: 0x9c5a44, roughness: 0.95, envMapIntensity: 0.4 }), // muted terracotta
};

// Perf: geometries/materials for repeated segment parts are built once and
// shared by every recycled segment (unit sphere scaled per use).
const GEO_ENV = {
  unitSphere: new THREE.SphereGeometry(1, 10, 7), // lean smooth sphere for leaves/clouds/clutter
  unitBox: new THREE.BoxGeometry(1, 1, 1), // scaled per-instance for walls/roofs/ACs (UVs identical to sized boxes)
  trunk: new THREE.CylinderGeometry(0.13, 0.2, 2.2, 8),
  elecPole: new THREE.CylinderGeometry(0.07, 0.09, 6.4, 8),
  poleCross: new THREE.BoxGeometry(0.08, 0.12, 1.7),
  signPole: new THREE.CylinderGeometry(0.06, 0.06, 2.6, 8),
  tank: new THREE.CylinderGeometry(0.55, 0.55, 0.8, 12),
  ground: new THREE.PlaneGeometry(70, SEG_LEN),
  road: new THREE.PlaneGeometry(9.2, SEG_LEN),
  shoulder: new THREE.BoxGeometry(1.7, 0.09, SEG_LEN),
  walk: new THREE.BoxGeometry(0.9, 0.16, SEG_LEN),
  edgeLine: new THREE.BoxGeometry(0.14, 0.02, SEG_LEN),
  dashStrip: new THREE.PlaneGeometry(0.17, SEG_LEN),
  drainCover: new THREE.BoxGeometry(0.62, 0.03, 0.48),
};
const _wallMats = new Map();
function wallMat(tex) {
  let m = _wallMats.get(tex);
  if (!m) { m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, envMapIntensity: 0.45 }); _wallMats.set(tex, m); }
  return m;
}
const _tankMat = new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.75, envMapIntensity: 0.5 });
const _acMat = new THREE.MeshStandardMaterial({ color: 0x9aa2a8, roughness: 0.5, metalness: 0.6, envMapIntensity: 0.7 });
// Festive pennant strings (pure decoration — shared geometry/materials, frozen
// with their segment like every other static mesh).
const _flagGeo = new THREE.ConeGeometry(0.24, 0.6, 3);
const _flagStringGeo = new THREE.CylinderGeometry(0.03, 0.03, 12.4, 6);
const _flagMats = [0xb8564a, 0xd97a3f, 0xc9a227, 0x5d8a5f, 0x4a7fa5, 0xc27a9b].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 1, envMapIntensity: 0.35 }));
const _flagStringMat = new THREE.MeshStandardMaterial({ color: 0x8a5a3a, roughness: 1 });
const _drainMat = new THREE.MeshStandardMaterial({ color: 0x3c4148, roughness: 0.55, metalness: 0.7, envMapIntensity: 0.7 });

function addBuilding(group, rand, side, z) {
  const f = facades(); const tex = f[Math.floor(rand() * f.length)];
  const w = 4 + rand() * 2.2, d = 4 + rand() * 1.6, h = 3 + rand() * 3.6;
  const x = side * (9.5 + w / 2 + rand() * 1.5);
  const doAC = rand() > 0.55;
  let acY = 0, acZ = 0;
  if (doAC) { acY = h * (0.5 + rand() * 0.25); acZ = z + (rand() - 0.5) * d * 0.55; }
  const doTank = rand() > 0.55;
  let tankX = 0, tankZ = 0;
  if (doTank) { tankX = x + (rand() - 0.5) * w * 0.5; tankZ = z + (rand() - 0.5) * d * 0.5; }
  if (_segFx) { // instanced at segment end — unit box scaled per instance (same UVs/layout as the old unique boxes)
    const fx = _bFx(group);
    const mat = wallMat(tex);
    if (!fx.walls.has(mat)) fx.walls.set(mat, []);
    fx.walls.get(mat).push([x, h / 2, z, w, h, d]);
    fx.roofs.push([x, h + 0.09, z, w + 0.25, 0.18, d + 0.25]);
    if (doAC) fx.acs.push([x - side * (w / 2 + 0.17), acY, acZ]);
    if (doTank) fx.tanks.push([tankX, h + 0.55, tankZ]);
    return true;
  }
  const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat(tex));
  wall.position.set(x, h / 2, z); wall.castShadow = true; wall.receiveShadow = true;
  group.add(wall);
  if (doAC) { // wall-mounted AC unit on the street face
    const ac = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.52, 0.78), _acMat);
    ac.position.set(x - side * (w / 2 + 0.17), acY, acZ);
    ac.castShadow = true; group.add(ac);
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.25, 0.18, d + 0.25), MATS.roof);
  roof.position.set(x, h + 0.09, z); roof.castShadow = true; group.add(roof);
  if (doTank) { // parapet water tank on some flat roofs (very Areraj rooftops!)
    const tank = new THREE.Mesh(GEO_ENV.tank, _tankMat);
    tank.position.set(tankX, h + 0.55, tankZ);
    tank.castShadow = true; group.add(tank);
  }
  return true;
}
// Per-segment instancing collector: while buildSegment runs, addTree/addPole
// record transforms instead of creating meshes; buildSegment then emits ONE
// InstancedMesh per part type (1 draw call each instead of ~17 meshes).
let _segFx = null;
const _fxDummy = new THREE.Object3D();
function _instancedInto(parent, geo, mat, list, place, castShadow, receiveShadow = false) {
  if (!list.length) return;
  const inst = new THREE.InstancedMesh(geo, mat, list.length);
  list.forEach((t, i) => { place(t); _fxDummy.updateMatrix(); inst.setMatrixAt(i, _fxDummy.matrix); });
  inst.instanceMatrix.needsUpdate = true;
  if (inst.computeBoundingSphere) inst.computeBoundingSphere(); // correct frustum culling for instances
  inst.castShadow = castShadow;
  inst.receiveShadow = receiveShadow;
  parent.add(inst);
}
function _bFx(group) { // per-side building collector (side groups keep temple-zone hiding working)
  let fx = _segFx.buildings.get(group);
  if (!fx) { fx = { walls: new Map(), roofs: [], acs: [], tanks: [] }; _segFx.buildings.set(group, fx); }
  return fx;
}
function addTree(group, rand, side, z) {
  const x = side * (7.4 + rand() * 1.2);
  const crownScale = 0.85 + rand() * 0.45;
  if (_segFx) _segFx.trunks.push([x, z]);
  else { const trunk = new THREE.Mesh(GEO_ENV.trunk, MATS.trunk); trunk.position.set(x, 1.1, z); trunk.castShadow = true; group.add(trunk); }
  // ragged crown: several uneven clumps so the outline is never a clean ball
  [[0, 3.15, 0, 1.35], [0.9, 2.6, 0.5, 0.95], [-0.75, 2.75, -0.45, 1.0], [0.25, 3.85, -0.2, 0.85], [-0.4, 2.35, 0.65, 0.7]].forEach(([ox, oy, oz, r], ci) => {
    const matA = (ci + (rand() > 0.5 ? 1 : 0)) % 2 === 1;
    const rr = r * crownScale * (0.9 + rand() * 0.25);
    const sx = rr * (0.9 + rand() * 0.3), sy = rr * (0.75 + rand() * 0.3), sz = rr * (0.9 + rand() * 0.3);
    const px = x + ox * side * crownScale + (rand() - 0.5) * 0.3;
    const py = oy * crownScale + (rand() - 0.5) * 0.3;
    const pz = z + oz + (rand() - 0.5) * 0.3;
    if (_segFx) _segFx[matA ? 'leafA' : 'leafB'].push([px, py, pz, sx, sy, sz]);
    else { const m = new THREE.Mesh(GEO_ENV.unitSphere, matA ? MATS.leafA : MATS.leafB); m.scale.set(sx, sy, sz); m.position.set(px, py, pz); m.castShadow = true; group.add(m); }
  });
}
function addPole(group, side, z) {
  const x = side * 6.1;
  if (_segFx) { _segFx.poles.push([x, z]); return; } // becomes 2 InstancedMeshes at segment end
  const p = new THREE.Mesh(GEO_ENV.elecPole, MATS.pole);
  p.position.set(x, 3.2, z); p.castShadow = true; group.add(p);
  const cross = new THREE.Mesh(GEO_ENV.poleCross, MATS.pole);
  cross.position.set(x, 5.9, z); group.add(cross);
}

function buildSegment(seed) {
  const rand = rng(seed * 7919 + 13);
  _segFx = { trunks: [], leafA: [], leafB: [], poles: [], buildings: new Map() };
  const g = new THREE.Group();
  const roadG = new THREE.Group(); g.add(roadG);
  const leftG = new THREE.Group(); g.add(leftG);
  const rightG = new THREE.Group(); g.add(rightG);

  // ground base
  const ground = new THREE.Mesh(GEO_ENV.ground, rand() > 0.5 ? MATS.grassA : MATS.grassB);
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.03; ground.receiveShadow = true; roadG.add(ground);
  // field patches far sides
  [-1, 1].forEach(side => {
    if (rand() > 0.45) {
      const f = new THREE.Mesh(new THREE.PlaneGeometry(10 + rand() * 8, SEG_LEN * 0.8), MATS.field);
      f.rotation.x = -Math.PI / 2; f.position.set(side * (17 + rand() * 4), -0.015, (rand() - 0.5) * 4);
      f.receiveShadow = true; (side < 0 ? leftG : rightG).add(f);
    }
  });
  // road
  const road = new THREE.Mesh(GEO_ENV.road, MATS.asphalt);
  road.rotation.x = -Math.PI / 2; road.position.y = 0.02; road.receiveShadow = true; roadG.add(road);
  // shoulders + pavements
  [-1, 1].forEach(side => {
    const sh = new THREE.Mesh(GEO_ENV.shoulder, MATS.shoulder);
    sh.position.set(side * 5.45, 0.045, 0); sh.receiveShadow = true; roadG.add(sh);
    const wk = new THREE.Mesh(GEO_ENV.walk, MATS.walk);
    wk.position.set(side * 6.7, 0.08, 0); wk.receiveShadow = true; roadG.add(wk);
  });
  // edge lines
  [-4.35, 4.35].forEach(x => {
    const ln = new THREE.Mesh(GEO_ENV.edgeLine, MATS.lineW);
    ln.position.set(x, 0.035, 0); roadG.add(ln);
  });
  // lane dashes at x = ±1.15 (lane centres -2.3 / 0 / 2.3) — one textured strip
  // per boundary (cheap on low-end GPUs vs. dozens of dash meshes)
  if (!_dashTex) {
    const c = document.createElement('canvas'); c.width = 32; c.height = 128;
    const g2 = c.getContext('2d');
    g2.clearRect(0, 0, 32, 128);
    g2.fillStyle = '#ffd21f'; g2.fillRect(4, 8, 24, 58);
    _dashTex = new THREE.CanvasTexture(c);
    _dashTex.wrapT = THREE.RepeatWrapping; _dashTex.repeat.set(1, SEG_LEN / 4);
    _dashTex.colorSpace = THREE.SRGBColorSpace;
  }
  if (!_dashMat) _dashMat = new THREE.MeshStandardMaterial({ map: _dashTex, transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -1 });
  [-1.15, 1.15].forEach(x => {
    const strip = new THREE.Mesh(GEO_ENV.dashStrip, _dashMat);
    strip.rotation.x = -Math.PI / 2; strip.position.set(x, 0.035, 0); strip.receiveShadow = true; roadG.add(strip);
  });

  // festive bunting across the road on some segments (high above play, pure colour)
  if (rand() > 0.45) {
    const bz = (rand() - 0.5) * SEG_LEN * 0.7;
    const str = new THREE.Mesh(_flagStringGeo, _flagStringMat);
    str.rotation.z = Math.PI / 2; str.position.set(0, 6.25, bz); roadG.add(str);
    for (let i = 0; i < 11; i++) {
      const fx = -5.75 + i * 1.15;
      const sag = Math.sin((i / 10) * Math.PI) * 0.38;
      const fl = new THREE.Mesh(_flagGeo, _flagMats[i % _flagMats.length]);
      fl.position.set(fx, 6.12 - sag, bz); fl.rotation.x = Math.PI; fl.scale.z = 0.3;
      fl.castShadow = false; roadG.add(fl);
    }
  }

  // ground clutter collected by the kerbs + undergrowth at walls (never on the road)
  const clutterGeo = GEO_ENV.unitSphere;
  const clutterXforms = []; // stones collected into ONE InstancedMesh per segment (1 draw call)
  [-1, 1].forEach(side => {
    for (let i = 0; i < 4; i++) {
      const sc = 0.1 + rand() * 0.22;
      clutterXforms.push({
        x: side * (5.9 + rand() * 1.5), y: 0.1, z: (rand() - 0.5) * SEG_LEN * 0.9,
        sx: sc, sy: sc * 0.42, sz: sc * (0.7 + rand() * 0.6), ry: rand() * Math.PI,
      });
    }
    for (let i = 0; i < 2; i++) { // low bushes masking trunk/wall feet
      const bu = new THREE.Mesh(clutterGeo, rand() > 0.5 ? MATS.leafA : MATS.leafB);
      const br = 0.55 + rand() * 0.45;
      bu.scale.set(br, br * 0.55, br * 0.85);
      bu.position.set(side * (7.1 + rand() * 1.3), 0.32, (rand() - 0.5) * SEG_LEN * 0.8);
      bu.castShadow = true; roadG.add(bu);
    }
    // drain cover plates on the shoulder
    if (rand() > 0.5) {
      const dr = new THREE.Mesh(GEO_ENV.drainCover, _drainMat);
      dr.position.set(side * 5.2, 0.1, (rand() - 0.5) * SEG_LEN * 0.7);
      dr.receiveShadow = true; roadG.add(dr);
    }
  });
  if (clutterXforms.length) {
    const inst = new THREE.InstancedMesh(clutterGeo, MATS.walk, clutterXforms.length);
    const dummy = new THREE.Object3D();
    clutterXforms.forEach((t, i) => {
      dummy.position.set(t.x, t.y, t.z); dummy.rotation.set(0, t.ry, 0); dummy.scale.set(t.sx, t.sy, t.sz);
      dummy.updateMatrix(); inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.computeBoundingSphere) inst.computeBoundingSphere(); // instances span the segment: cull correctly
    inst.receiveShadow = true; inst.castShadow = false;
    roadG.add(inst);
  }

  // buildings both sides (2 each, sometimes 1 + tree)
  const sides = [[-1, leftG], [1, rightG]];
  sides.forEach(([side, grp]) => {
    const n = rand() > 0.25 ? 2 : 1;
    for (let i = 0; i < n; i++) addBuilding(grp, rand, side, -SEG_LEN / 2 + 5 + i * 10 + (rand() - 0.5) * 3);
    if (rand() > 0.4) addTree(grp, rand, side, (rand() - 0.5) * SEG_LEN * 0.7);
    if (rand() > 0.7) addTree(grp, rand, side, (rand() - 0.5) * SEG_LEN * 0.7);
    if (rand() > 0.5) addPole(grp, side, (rand() - 0.5) * SEG_LEN * 0.6);
  });

  // occasional green direction board (Indian highway style)
  if (rand() > 0.72) {
    const side = rand() > 0.5 ? 1 : -1;
    const grp = side > 0 ? rightG : leftG;
    const pole = new THREE.Mesh(GEO_ENV.signPole, MATS.pole);
    pole.position.set(side * 6.9, 1.3, 0); grp.add(pole);
    const signs = [
      ['अरर्राज', 'ARERAJ 0 KM'], ['मोतिहारी 28', 'MOTIHARI →'], ['बेतिया', 'BETTIAH →'],
      ['सोमेश्वरनाथ मंदिर', '1 KM →'], ['ARERAJ CHOWK', 'MAIN ROAD'],
    ];
    const [l1, l2] = signs[Math.floor(rand() * signs.length)];
    signPlane(grp, 2.3, 0.95, [l1, l2], { w: 512, h: 208, bg: '#0a6b35', fg: '#ffffff', fontPx: 56 }, side * 6.9, 2.8, 0, 0); // faces approaching player (+Z)
  }
  if (_segFx) { // trees/poles as 5 instanced draws instead of ~17 meshes (same transforms)
    const at = (x, y, z, sx = 1, sy = 1, sz = 1) => { _fxDummy.rotation.set(0, 0, 0); _fxDummy.position.set(x, y, z); _fxDummy.scale.set(sx, sy, sz); };
    _instancedInto(roadG, GEO_ENV.trunk, MATS.trunk, _segFx.trunks, t => at(t[0], 1.1, t[1]), true);
    _instancedInto(roadG, GEO_ENV.unitSphere, MATS.leafA, _segFx.leafA, t => at(t[0], t[1], t[2], t[3], t[4], t[5]), true);
    _instancedInto(roadG, GEO_ENV.unitSphere, MATS.leafB, _segFx.leafB, t => at(t[0], t[1], t[2], t[3], t[4], t[5]), true);
    _instancedInto(roadG, GEO_ENV.elecPole, MATS.pole, _segFx.poles, t => at(t[0], 3.2, t[1]), true);
    _instancedInto(roadG, GEO_ENV.poleCross, MATS.pole, _segFx.poles, t => at(t[0], 5.9, t[1]), false);
    _segFx.buildings.forEach((fx, grp) => { // buildings per side: walls by facade material, roofs, ACs, tanks
      fx.walls.forEach((list, mat) => _instancedInto(grp, GEO_ENV.unitBox, mat, list, t => at(t[0], t[1], t[2], t[3], t[4], t[5]), true, true));
      _instancedInto(grp, GEO_ENV.unitBox, MATS.roof, fx.roofs, t => at(t[0], t[1], t[2], t[3], t[4], t[5]), true);
      _instancedInto(grp, GEO_ENV.unitBox, _acMat, fx.acs, t => at(t[0], t[1], t[2], 0.32, 0.52, 0.78), true);
      _instancedInto(grp, GEO_ENV.tank, _tankMat, fx.tanks, t => at(t[0], t[1], t[2]), true);
    });
    _segFx = null;
  }
  g.userData = { leftG, rightG };
  freezeStatic(g); // segment children never move locally — only the segment group travels
  return g;
}

export function buildStartArch() {
  const g = new THREE.Group();
  [-5.6, 5.6].forEach(x => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.9, 5.2, 0.9), new THREE.MeshStandardMaterial({ color: 0xf7f1e6, roughness: 0.9 }));
    p.position.set(x, 2.6, 0); p.castShadow = true; g.add(p);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.85, 0.9, 4), new THREE.MeshStandardMaterial({ color: 0xff6a1a, roughness: 0.8 }));
    cap.position.set(x, 5.6, 0); cap.rotation.y = Math.PI / 4; cap.castShadow = true; g.add(cap);
  });
  const beam = new THREE.Mesh(new THREE.BoxGeometry(12.4, 1.25, 0.7), new THREE.MeshStandardMaterial({ color: 0x0a6b35, roughness: 0.85 }));
  beam.position.set(0, 5.1, 0); beam.castShadow = true; g.add(beam);
  signPlane(g, 8.6, 1.05, ['ARERAJ RUNNER', 'अरर्राज • 26.551044°N 84.641535°E'], { w: 1024, h: 144, bg: '#0a6b35', fg: '#ffffff', accent: '#ffb52e', fontPx: 58 }, 0, 5.1, 0.37);
  signPlane(g, 8.6, 1.05, ['ARERAJ RUNNER', 'अरर्राज • 26.551044°N 84.641535°E'], { w: 1024, h: 144, bg: '#0a6b35', fg: '#ffffff', accent: '#ffb52e', fontPx: 58 }, 0, 5.1, -0.37, Math.PI);
  freezeStatic(g);
  return g;
}

export class Environment {
  constructor(scene) {
    this.segments = [];
    for (let i = 0; i < SEG_COUNT; i++) {
      const seg = buildSegment(i + 1);
      seg.position.z = 10 - i * SEG_LEN;
      scene.add(seg); this.segments.push(seg);
    }
    this.arch = buildStartArch();
    this.arch.position.set(0, 0, -16);
    scene.add(this.arch);
    this.archActive = true;
    // clouds
    this.clouds = [];
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xf4f7f9, roughness: 1, transparent: true, opacity: 0.92, emissive: 0xffffff, emissiveIntensity: 0.10, envMapIntensity: 0.5 });
    const crand = rng(4242);
    for (let i = 0; i < 9; i++) {
      const cl = new THREE.Group();
      const n = 3 + Math.floor(crand() * 3);
      for (let k = 0; k < n; k++) {
        const r = 2 + crand() * 2.2;
        const s = new THREE.Mesh(GEO_ENV.unitSphere, cloudMat);
        s.position.set(k * 2.6 - n, crand() * 0.8, (crand() - 0.5) * 2);
        s.scale.set(r, r * 0.55, r); // puffier cl.add(s);
      }
      freezeStatic(cl);
      cl.position.set((crand() - 0.5) * 90, 24 + crand() * 12, -30 - crand() * 110);
      scene.add(cl); this.clouds.push(cl);
    }
  }
  reset() {
    this.segments.forEach((seg, i) => { seg.position.z = 10 - i * SEG_LEN; seg.visible = true; seg.userData.rightG.visible = true; });
    this.arch.position.set(0, 0, -16); this.arch.visible = true; this.archActive = true;
  }
  /** templeZ: world z of active temple complex, or null. Hides right buildings that would sit in the pond. */
  update(dt, speed, templeZ = null, schoolZ = null, shrineZ = null) {
    let minZ = Infinity;
    for (const seg of this.segments) {
      seg.position.z += speed * dt;
      if (seg.position.z < minZ) minZ = seg.position.z;
    }
    for (const seg of this.segments) {
      if (seg.position.z - SEG_LEN / 2 > 20) seg.position.z = minZ - SEG_LEN;
      if (seg.position.z < minZ) minZ = seg.position.z;
      const cz = seg.position.z;
      // Skip whole subtrees that cannot be seen: farthest segment is beyond fog
      // range, and a segment fully behind the gameplay camera. visible=false
      // stops renderer traversal of ~35 meshes at a time (pure CPU saving).
      const wantVisible = cz > -140 && cz < 26;
      if (seg.visible !== wantVisible) seg.visible = wantVisible;
      // hide side buildings while a landmark occupies that stretch (temple complex right,
      // roadside shrine right, school left) so nothing overlaps the set pieces
      const wantRight = (templeZ === null || Math.abs(cz - templeZ) >= SEG_LEN + 16)
        && (shrineZ === null || Math.abs(cz - shrineZ) >= SEG_LEN + 16);
      if (seg.userData.rightG.visible !== wantRight) seg.userData.rightG.visible = wantRight;
      const wantLeft = schoolZ === null || Math.abs(cz - schoolZ) >= SEG_LEN + 20;
      if (seg.userData.leftG.visible !== wantLeft) seg.userData.leftG.visible = wantLeft;
    }
    if (this.archActive) {
      this.arch.position.z += speed * dt;
      if (this.arch.position.z > 22) { this.arch.visible = false; this.archActive = false; }
    }
    for (const cl of this.clouds) {
      cl.position.z += dt * 0.7;
      if (cl.position.z > 15) cl.position.z = -140;
    }
  }
}
