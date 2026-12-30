// ARERAJ RUNNER — recycling road environment.
// A straightened, reusable representation of Areraj's main pucca road:
// market shops with Hindi/English signboards, plaster houses, trees and
// electric poles, with the Someshwarnath Mandir + pond inserted at its
// real landmark position on the right. See MAP_NOTES.md for the honest
// limits of this reconstruction (no GIS survey data was available).
import * as THREE from 'three';
import { makeTextTexture, signPlane, freezeStatic } from './models.js';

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
  for (let i = 0; i < 120; i++) g.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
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
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
let _facades = null;
let _dashTex = null, _dashMat = null;
function facades() {
  if (_facades) return _facades;
  _facades = [
    facadeTexture({ base: '#f7d774', floors: 2 }),
    facadeTexture({ base: '#ffb3c7', floors: 2 }),
    facadeTexture({ base: '#a5e8d5', floors: 3 }),
    facadeTexture({ base: '#ffe08a', floors: 2 }),
    facadeTexture({ base: '#ffc98f', floors: 3 }),
    facadeTexture({ base: '#ffffff', floors: 2, shop: { text: 'चाय • TEA STALL', fg: '#8a3b12' } }),
    facadeTexture({ base: '#f2e8ce', floors: 2, shop: { text: 'HOTEL ARERAJ', bg: '#1565c0', fg: '#ffffff' } }),
    facadeTexture({ base: '#ffd9a0', floors: 1, shop: { text: 'मिठाई • SWEETS', bg: '#ffc93e', fg: '#7a3b00' }, shutter: true }),
    facadeTexture({ base: '#bfe6f5', floors: 2, shop: { text: 'MOBILE SHOP', bg: '#26313d', fg: '#7fd4ff' } }),
    facadeTexture({ base: '#efe0c8', floors: 1, shop: { text: 'किराना STORE', fg: '#2e6b2e' }, shutter: true }),
    facadeTexture({ base: '#f6e7d4', floors: 1, shop: { text: 'पन • PAAN & TEA', fg: '#6a1f4d' } }),
    facadeTexture({ base: '#ffffff', floors: 3, shop: { text: 'SHRI SOMESHWAR BHOJANALAY', bg: '#fff3e0', fg: '#8a3b12' } }),
  ];
  return _facades;
}

const MATS = {
  asphalt: new THREE.MeshStandardMaterial({ color: 0x46505c, roughness: 0.92 }),
  lineW: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 }),
  lineY: new THREE.MeshStandardMaterial({ color: 0xffc21c, roughness: 0.7, emissive: 0x664d00, emissiveIntensity: 0.35 }),
  shoulder: new THREE.MeshStandardMaterial({ color: 0xe6cf9e, roughness: 1 }),
  walk: new THREE.MeshStandardMaterial({ color: 0xd8c39a, roughness: 1 }),
  grassA: new THREE.MeshStandardMaterial({ color: 0x69b34c, roughness: 1 }),
  grassB: new THREE.MeshStandardMaterial({ color: 0x7fc85a, roughness: 1 }),
  field: new THREE.MeshStandardMaterial({ color: 0xd9b95e, roughness: 1 }),
  trunk: new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 1 }),
  leafA: new THREE.MeshStandardMaterial({ color: 0x2f9e44, roughness: 1 }),
  leafB: new THREE.MeshStandardMaterial({ color: 0x43b04f, roughness: 1 }),
  pole: new THREE.MeshStandardMaterial({ color: 0x8b98a5, roughness: 0.65, metalness: 0.4 }),
  roof: new THREE.MeshStandardMaterial({ color: 0xc65b3a, roughness: 1 }) // terracotta rooftops,
};

// Perf: geometries/materials for repeated segment parts are built once and
// shared by every recycled segment (unit sphere scaled per use).
const GEO_ENV = {
  unitSphere: new THREE.SphereGeometry(1, 12, 9),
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
};
const _wallMats = new Map();
function wallMat(tex) {
  let m = _wallMats.get(tex);
  if (!m) { m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }); _wallMats.set(tex, m); }
  return m;
}
const _tankMat = new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.7 });
// Festive pennant strings (pure decoration — shared geometry/materials, frozen
// with their segment like every other static mesh).
const _flagGeo = new THREE.ConeGeometry(0.24, 0.6, 3);
const _flagStringGeo = new THREE.CylinderGeometry(0.03, 0.03, 12.4, 6);
const _flagMats = [0xe83a30, 0xff7a1a, 0xffc21c, 0x20b26b, 0x1f9be0, 0xff6fb5].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 }));
const _flagStringMat = new THREE.MeshStandardMaterial({ color: 0x8a5a3a, roughness: 1 });

function addBuilding(group, rand, side, z) {
  const f = facades(); const tex = f[Math.floor(rand() * f.length)];
  const w = 4 + rand() * 2.2, d = 4 + rand() * 1.6, h = 3 + rand() * 3.6;
  const x = side * (9.5 + w / 2 + rand() * 1.5);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat(tex));
  wall.position.set(x, h / 2, z); wall.castShadow = true; wall.receiveShadow = true;
  group.add(wall);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.25, 0.18, d + 0.25), MATS.roof);
  roof.position.set(x, h + 0.09, z); roof.castShadow = true; group.add(roof);
  // parapet water tank on some flat roofs (very Areraj rooftops!)
  if (rand() > 0.55) {
    const tank = new THREE.Mesh(GEO_ENV.tank, _tankMat);
    tank.position.set(x + (rand() - 0.5) * w * 0.5, h + 0.55, z + (rand() - 0.5) * d * 0.5);
    tank.castShadow = true; group.add(tank);
  }
  return true;
}
function addTree(group, rand, side, z) {
  const x = side * (7.4 + rand() * 1.2);
  const trunk = new THREE.Mesh(GEO_ENV.trunk, MATS.trunk);
  trunk.position.set(x, 1.1, z); trunk.castShadow = true; group.add(trunk);
  const r1 = 1.35 + rand() * 0.5;
  const s1 = new THREE.Mesh(GEO_ENV.unitSphere, rand() > 0.5 ? MATS.leafA : MATS.leafB);
  s1.scale.setScalar(r1);
  s1.position.set(x, 3.0 + rand() * 0.5, z); s1.castShadow = true; group.add(s1);
  const s2 = new THREE.Mesh(GEO_ENV.unitSphere, MATS.leafB);
  s2.scale.setScalar(0.9);
  s2.position.set(x + side * 0.9, 2.5, z + 0.5); s2.castShadow = true; group.add(s2);
}
function addPole(group, side, z) {
  const x = side * 6.1;
  const p = new THREE.Mesh(GEO_ENV.elecPole, MATS.pole);
  p.position.set(x, 3.2, z); p.castShadow = true; group.add(p);
  const cross = new THREE.Mesh(GEO_ENV.poleCross, MATS.pole);
  cross.position.set(x, 5.9, z); group.add(cross);
}

function buildSegment(seed) {
  const rand = rng(seed * 7919 + 13);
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
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.96, emissive: 0xffffff, emissiveIntensity: 0.28 }); // bright puffy clouds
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
  update(dt, speed, templeZ = null) {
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
      // hide right-side buildings while the temple pond occupies that stretch
      const wantRight = templeZ === null || Math.abs(cz - templeZ) >= SEG_LEN + 16;
      if (seg.userData.rightG.visible !== wantRight) seg.userData.rightG.visible = wantRight;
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
