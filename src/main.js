// ============================================================
// ARERAJ RUNNER 👑 — KING, the action-hero endless runner through real Areraj, Bihar.
// Start: 26.551044, 84.641535 (owner-supplied). Landmark: Someshwarnath Mandir.
// Only Endless Run. Only KING. No levels / missions / bikes.
// Stack: HTML + CSS + JS + Three.js (vendored in lib/). Guest-only saves.
// ============================================================
import * as THREE from 'three';
import { GuestProfile } from './profile.js';
import { AudioManager } from './audioManager.js';
import {
  buildKing, applyKingSkin, KING_BODY_Y, buildHoverboard, buildJetpack, buildShieldBubble, buildTempleAura, buildSomeshwarnathSkyTemple, buildSchoolLandmark, buildTempleLandmark,
  buildVehicle, buildLowBarrier, buildOverheadBarrier, buildCoin, buildPowerup,
  buildSomeshwarnathTemple,
} from './models.js';
import { Environment } from './environment.js';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }; // smoothstep for cinematic fades
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (cur, target, lambda, dt) => lerp(cur, target, 1 - Math.exp(-lambda * dt));
const rand = (a, b) => a + Math.random() * (b - a);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const raf = () => new Promise(r => requestAnimationFrame(r));

const LANE_X = [-2.3, 0, 2.3];
const SPAWN_Z = -132;
const TEMPLE_FIRST_AT = 320;      // metres — Someshwarnath Mandir position on the route
const TEMPLE_REPEAT_EVERY = 850;  // looped Areraj-style blocks beyond it
const SKY_TEMPLE_LEAD = 250;      // metres before the Mandir that its celestial sky appearance begins
const SKY_TEMPLE_EXIT = 90;       // metres past the Mandir over which the sky vision gracefully dissolves
const START_SPEED = 11, MAX_SPEED = 30;
// Fixed simulation step: physics/gameplay always advance in 1/120 s ticks
// (accumulated from the real frame delta), so speed, jump arcs, timers and
// collisions play identically on 30/60/120 Hz displays. Rendering still
// happens once per requestAnimationFrame — i.e. at the display's own refresh
// rate (target up to 120 FPS) — and simply draws the latest simulation state.
const SIM_STEP = 1 / 120, SIM_MAX_FRAME = 0.1, SIM_MAX_STEPS = 12;

// ------------------------------------------------------------------ profile / audio
const profile = new GuestProfile();
let audio;
function setAudioStatus(txt) {
  const s = '🎵 ' + txt;
  if ($('audio-source-menu')) $('audio-source-menu').textContent = s;
  if ($('audio-source-settings')) $('audio-source-settings').textContent = s;
}
audio = new AudioManager(profile, setAudioStatus);

// ------------------------------------------------------------------ three setup
const container = $('scene-container');
// ---- Real GPU tier (Android repair) ---------------------------------------
// UA/memory heuristics misjudge weak GPUs (Mali-G57 phones report 8 cores).
// Ask the GPU itself via WEBGL_debug_renderer_info (throws away the probe
// context immediately). Weak mobile GPUs start Auto lighter; the governor
// still steps UP when measured headroom is real. Never force-fed either way.
const _gpu = (() => {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return { str: '', weak: false, short: 'GPU ?' };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const str = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : (gl.getParameter(gl.RENDERER) || ''));
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    const weak = /Mali-(G3\d|G5\d|T\d)|Adreno [3-6]\d\d|PowerVR (GE8|GX7|SGX)/i.test(str);
    const m = str.match(/Mali-G\d+|Mali-T\d+|Adreno \d+|PowerVR [A-Za-z0-9]+/i);
    return { str, weak, short: m ? m[0] : 'GPU ?' };
  } catch (e) { return { str: '', weak: false, short: 'GPU ?' }; }
})();
const _bootLow = profile.settings.quality === 'low' || profile.settings.quality === 'medium' || (profile.settings.quality === 'auto' && (isLowEnd() || _gpu.weak));
const renderer = new THREE.WebGLRenderer({ antialias: !_bootLow, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
// PCFSoft on strong devices; cheaper PCF on known low-end (set once at creation)
renderer.shadowMap.type = (profile.settings.quality === 'low' || profile.settings.quality === 'medium' || (profile.settings.quality === 'auto' && isLowEnd()))
  ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15; // measured daylight range; ACES filmic roll-off
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xa9c9d9);
scene.fog = new THREE.Fog(0xb6c8cf, 42, 128); // hazy depth layers (near road sharp, far silhouettes pale)
// Image-based light from a procedural equirect sky (gradient + soft clouds +
// sun blob painted on a canvas, PMREM'd): the same sky lights every material.
try {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const g2 = c.getContext('2d');
  const grad = g2.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#6fa8c8'); grad.addColorStop(0.42, '#a9c9d9'); grad.addColorStop(0.52, '#e6d9bd');
  grad.addColorStop(0.58, '#8a7a5c'); grad.addColorStop(1, '#6e6250');
  g2.fillStyle = grad; g2.fillRect(0, 0, 1024, 512);
  const crand = (() => { let a = 4242; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; })();
  for (let i = 0; i < 46; i++) { // soft cloud smudges in the upper sky
    const x = crand() * 1024, y = 30 + crand() * 180, r = 24 + crand() * 70;
    const cg = g2.createRadialGradient(x, y, 0, x, y, r);
    cg.addColorStop(0, 'rgba(255,255,255,0.20)'); cg.addColorStop(1, 'rgba(255,255,255,0)');
    g2.fillStyle = cg; g2.beginPath(); g2.arc(x, y, r, 0, 7); g2.fill();
  }
  const sg = g2.createRadialGradient(164, 150, 2, 164, 150, 90); // sun blob (front-left of the run)
  sg.addColorStop(0, 'rgba(255,246,220,0.95)'); sg.addColorStop(0.25, 'rgba(255,236,190,0.45)'); sg.addColorStop(1, 'rgba(255,236,190,0)');
  g2.fillStyle = sg; g2.fillRect(40, 40, 250, 220);
  const skyTex = new THREE.CanvasTexture(c);
  skyTex.mapping = THREE.EquirectangularReflectionMapping;
  skyTex.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(skyTex).texture;
  pmrem.dispose();
} catch (e) { /* procedural sky light is best-effort dressing */ }
// Gradient sky dome (vivid azure zenith → soft mid-blue → warm golden horizon),
// drawn behind everything; one cheap draw keeps the whole sky in a bright,
// saturated daylight palette at any camera angle.
{
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color(0x2e7cb8) },
      mid: { value: new THREE.Color(0xa9c9d9) },
      horizon: { value: new THREE.Color(0xe6d9bd) },
    },
    vertexShader: 'varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 horizon; varying vec3 vPos;' +
      'void main(){ float h = normalize(vPos).y;' +
      ' vec3 col = mix(horizon, mid, smoothstep(0.0, 0.28, h));' +
      ' col = mix(col, top, smoothstep(0.22, 0.75, h));' +
      ' col = mix(col, horizon * 0.92, smoothstep(0.0, -0.25, h));' +
      ' gl_FragColor = vec4(col, 1.0); }',
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(175, 24, 12), skyMat);
  skyDome.frustumCulled = false; skyDome.renderOrder = -10;
  scene.add(skyDome);
  // soft sun glow high ahead-left (pure backdrop dressing; canvas-guarded)
  try {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g2 = c.getContext('2d');
    const grad = g2.createRadialGradient(64, 64, 2, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,244,200,1)');
    grad.addColorStop(0.35, 'rgba(255,220,150,0.55)');
    grad.addColorStop(1, 'rgba(255,210,120,0)');
    g2.fillStyle = grad; g2.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const mkGlow = (scale, opacity) => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      sp.scale.set(scale, scale, 1); sp.position.set(-42, 52, -145); scene.add(sp);
    };
    mkGlow(44, 0.42); mkGlow(15, 0.55); // glow stays for the sun only, never the walls
  } catch (e) { /* backdrop glow is optional dressing */ }
}

const camera = new THREE.PerspectiveCamera(66, 1, 0.1, 190); // far plane tightened: hills/clouds are the farthest content
camera.position.set(3, 2.4, 6);

const hemi = new THREE.HemisphereLight(0xbdd5e6, 0xb49b78, 0.75); // weak sky fill; the sun does the work
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d8, 3.0); // one strong low sun, ahead-left: bright side, dark side, long shadows toward the viewer
sun.position.set(-22, 27, -34);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -26; sun.shadow.camera.right = 26;
sun.shadow.camera.top = 30; sun.shadow.camera.bottom = -22;
sun.shadow.camera.near = 2; sun.shadow.camera.far = 80;
sun.shadow.bias = -0.0006;
sun.target.position.set(0, 0, -6);
scene.add(sun); scene.add(sun.target);

// distant Champaran hills (static far backdrop, both ends for menu/play views)
{
  const hillMat = new THREE.MeshStandardMaterial({ color: 0x718c7c, roughness: 1, envMapIntensity: 0.35 });
  const hillMat2 = new THREE.MeshStandardMaterial({ color: 0x7d9784, roughness: 1, envMapIntensity: 0.35 });
  [[-38, -118, 34, 13], [4, -126, 44, 17], [44, -112, 30, 11], [-30, 96, 36, 12], [26, 104, 40, 15]].forEach(([x, z, w, h], i) => {
    const hill = new THREE.Mesh(new THREE.ConeGeometry(w, h, 7), i % 2 ? hillMat : hillMat2);
    hill.position.set(x, h / 2 - 1, z); hill.scale.z = 0.45;
    hill.matrixAutoUpdate = false; hill.updateMatrix(); // static backdrop
    scene.add(hill);
  });
}

// ------------------------------------------------------------------ actors
const king = buildKing();
applyKingSkin(king, (profile.data.store && profile.data.store.selectedSkin) || 'king'); // saved Store skin
scene.add(king.group);
const hoverboardMesh = buildHoverboard(); hoverboardMesh.visible = false; king.group.add(hoverboardMesh);
const jetpack = buildJetpack(); jetpack.group.visible = false; king.body.add(jetpack.group);
const shieldBubble = buildShieldBubble(); shieldBubble.visible = false; king.group.add(shieldBubble);
const templeAura = buildTempleAura(); templeAura.visible = false; king.group.add(templeAura);

const environment = new Environment(scene);
const temple = buildSomeshwarnathTemple();
temple.visible = false;
scene.add(temple);
// Celestial Someshwarnath Mandir: a glowing miniature replica that reveals in
// the sky during the approach (≈250 m out), hovers above the horizon while
// KING reaches the real Mandir, then rises and dissolves as he passes.
// Purely cinematic — no gameplay effect, hidden outside the temple window.
const skyTemple = buildSomeshwarnathSkyTemple();
skyTemple.group.visible = false;
scene.add(skyTemple.group);

// ------------------------------------------------------------------ pools
function makePool(key, factory, prewarm) {
  const free = [], active = [];
  for (let i = 0; i < prewarm; i++) free.push(factory(i));
  return {
    free, active,
    obtain() { const m = free.pop() || factory(active.length + free.length); scene.add(m); active.push(m); return m; },
    release(m) {
      const i = active.indexOf(m); if (i >= 0) active.splice(i, 1);
      scene.remove(m); free.push(m);
      // reset transforms that animations may have changed
      m.rotation.set(0, 0, 0); m.position.y = 0;
      m.traverse(o => { if (o.isMesh && o.material && o.material.transparent) o.material.opacity = o.material.userData.baseOpacity ?? o.material.opacity; });
    },
    releaseAll() { [...active].forEach(this.release); },
  };
}
const VEHICLE_COLORS = [0xf2f2ee, 0x7a2e2a, 0x2e4a66, 0xb8b4a8, 0x6b7a84, 0x3a3f45, 0x8a8f94]; // real-world car colours (white/red/navy/beige/grey), lacquer does the richness
const vehiclePools = {};
['car', 'bus', 'truck', 'bolero', 'scorpio'].forEach((t, ti) => {
  const n = (t === 'bus' || t === 'truck') ? 2 : (t === 'car' ? 5 : 3);
  vehiclePools[t] = makePool(t, i => buildVehicle(t, VEHICLE_COLORS[(i + ti * 2) % VEHICLE_COLORS.length]), n);
});
const lowPool = makePool('low', () => buildLowBarrier(), 5);
const overPool = makePool('over', () => buildOverheadBarrier(), 5);
const coinPool = makePool('coin', () => buildCoin(), 48); // factory tops up on demand; 90 prewarm was wasted boot time/memory
const powerPools = {};
['jetpack', 'magnet', 'shield', 'sneakers', 'multiplier', 'hoverboard'].forEach(t => {
  powerPools[t] = makePool(t, () => buildPowerup(t), 2);
});

// particles (pooled small boxes)
const particles = [];
for (let i = 0; i < 90; i++) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.11),
    new THREE.MeshBasicMaterial({ color: 0xffc933 }));
  m.visible = false; scene.add(m);
  particles.push({ mesh: m, vel: new THREE.Vector3(), life: 0, maxLife: 1, spin: 0 });
}
let particleCursor = 0; // rotating freelist cursor (avoids rescanning from 0 every burst)
function burst(x, y, z, color, n = 12, power = 5) {
  let spawned = 0;
  for (let scan = 0; scan < particles.length && spawned < n; scan++) {
    const p = particles[particleCursor];
    particleCursor = (particleCursor + 1) % particles.length;
    if (p.life > 0) continue;
    spawned++;
    p.life = p.maxLife = rand(0.35, 0.75);
    p.mesh.visible = true;
    p.mesh.material.color.setHex(color);
    p.mesh.position.set(x, y, z);
    p.mesh.scale.setScalar(rand(0.7, 1.7));
    p.vel.set(rand(-1, 1) * power, rand(0.2, 1) * power * 1.2, rand(-1, 1) * power);
    p.spin = rand(-10, 10);
  }
}
// sunlit dust motes hanging in the air around the player (one Points draw)
const DUST_N = 130;
const dustPos = new Float32Array(DUST_N * 3);
const dustVel = new Float32Array(DUST_N * 3);
for (let i = 0; i < DUST_N; i++) {
  dustPos[i * 3] = rand(-7, 7); dustPos[i * 3 + 1] = rand(0.2, 5.5); dustPos[i * 3 + 2] = rand(-20, 5);
  dustVel[i * 3] = rand(-0.06, 0.06); dustVel[i * 3 + 1] = rand(0.02, 0.09); dustVel[i * 3 + 2] = rand(-0.03, 0.03);
}
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
const dustPoints = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xffe9c4, size: 0.055, transparent: true, opacity: 0.5, depthWrite: false, sizeAttenuation: true }));
dustPoints.frustumCulled = false;
scene.add(dustPoints);
function updateDust(dt, worldSpeed) {
  const arr = dustGeo.attributes.position.array;
  for (let i = 0; i < DUST_N; i++) {
    let x = arr[i * 3] + dustVel[i * 3] * dt;
    let y = arr[i * 3 + 1] - dustVel[i * 3 + 1] * dt;
    let z = arr[i * 3 + 2] + (dustVel[i * 3 + 2] + worldSpeed * 0.92) * dt; // air streams past as KING runs
    if (x < G.playerX - 8) x += 16; else if (x > G.playerX + 8) x -= 16;
    if (y < 0.12) y += 5.2; else if (y > 5.6) y -= 5.4;
    if (z > 5) z -= 25; else if (z < -20) z += 25;
    arr[i * 3] = x; arr[i * 3 + 1] = y; arr[i * 3 + 2] = z;
  }
  dustGeo.attributes.position.needsUpdate = true;
}
function updateParticles(dt) {
  for (const p of particles) {
    if (p.life <= 0) continue;
    p.life -= dt;
    if (p.life <= 0) { p.mesh.visible = false; continue; }
    p.vel.y -= 14 * dt;
    p.mesh.position.addScaledVector(p.vel, dt);
    p.mesh.rotation.x += p.spin * dt; p.mesh.rotation.y += p.spin * 0.7 * dt;
    const s = clamp(p.life / p.maxLife, 0, 1);
    p.mesh.scale.setScalar(Math.max(0.05, s * 1.4));
  }
}

// ------------------------------------------------------------------ game state
let state = 'loading'; // loading | menu | playing | paused | dying | gameover
const G = {
  time: 0, distance: 0, score: 0, coinsRun: 0,
  speed: START_SPEED, lane: 1, playerX: 0, playerY: 0, vy: 0, grounded: true,
  slideTimer: 0, landTimer: 0, graceTimer: 0, dieTimer: 0,
  effects: { jetpack: 0, magnet: 0, shield: 0, sneakers: 0, multiplier: 0 },
  boardStock: 1, boardActive: false, boardTimer: 0, boardCooldownUntil: (profile.data.store && profile.data.store.hoverboardCooldownUntil) || 0,
  templeInvincible: 0, templeTriggeredThisRun: false,
  nextObstacleAt: 45, nextCoinAt: 22, nextPowerAt: 150, nextSkyCoinAt: 0,
  nextTempleAt: TEMPLE_FIRST_AT, templeActive: false, templeTriggeredHere: false,
  skyTempleActive: false, skyTempleAt: TEMPLE_FIRST_AT, skyTempleVis: 0, skyAnnounced: false,
  animTime: 0, shake: 0, hintShown: false, coinPop: 0,
  // live-checkpoint banking (coins/distance saved during the run, never double-counted)
  bankedCoins: 0, bankedDistance: 0, runStartBest: 0, bankedThisRun: false, checkpointTimer: 0,
};
const obstacles = []; // {mesh,kind,lane,dims,extra,smashed,smashT,hitDone}
const coins = [];     // {mesh,lane,y}
const powerups = [];  // {mesh,type,lane,y,baseY,phase}

const EFFECT_KEYS = ['jetpack', 'magnet', 'shield', 'sneakers', 'multiplier']; // avoid Object.keys() per frame
// KING collision half-width, matched to the human proportions: shoulders
// ≈0.25 m from centre, swinging hands ≈0.35 m — 0.34 m is the core body box.
const PLAYER_HALF_WIDTH = 0.34;
const effSpeed = () => G.effects.jetpack > 0 ? Math.max(G.speed, 22) : G.speed;
const isSliding = () => G.slideTimer > 0;
const isInvincible = () => G.templeInvincible > 0 || G.graceTimer > 0;

// ------------------------------------------------------------------ UI helpers
let toastTimer = null;
function toast(msg, ms = 1800) {
  const el = $('toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}
let announceTimer = null;
function announce(msg, ms = 1500) {
  const el = $('announce'); el.textContent = msg; el.classList.remove('hidden');
  clearTimeout(announceTimer); announceTimer = setTimeout(() => el.classList.add('hidden'), ms);
}
function show(id, on = true) { $(id).classList.toggle('hidden', !on); }
function fmt(n) { return Math.floor(n).toLocaleString('en-IN'); }

function refreshProfileUI() {
  $('menu-best').textContent = fmt(profile.highScore);
  $('menu-coins').textContent = fmt(profile.coins);
  $('menu-distance').textContent = fmt(profile.totalDistance) + ' m';
  $('menu-guest-id').textContent = profile.id;
  $('settings-guest-id').textContent = profile.id;
  $('settings-best').textContent = fmt(profile.highScore);
  $('settings-coins').textContent = fmt(profile.coins);
  $('settings-distance').textContent = fmt(profile.totalDistance) + ' m';
  $('go-guest-id').textContent = profile.id;
  refreshPowerupBar();
}

const PU_META = {
  jetpack: { name: '🚀 JETPACK', cls: 'jetpack', dur: 5 },
  magnet: { name: '🧲 MAGNET', cls: 'magnet', dur: 9 },
  shield: { name: '🛡️ SHIELD', cls: 'shield', dur: 15 },
  sneakers: { name: '👟 SUPER JUMP', cls: 'sneakers', dur: 9 },
  multiplier: { name: '✖️2 MULTIPLIER', cls: 'multiplier', dur: 12 },
};
let chipTimer = 0;
const chipEls = {};
const hudCache = { score: -1, dist: -1, coins: -1 };
function syncChips(dt) {
  chipTimer -= dt;
  if (chipTimer > 0) return;
  chipTimer = 0.08;
  const wrap = $('power-chips');
  const want = [];
  if (G.effects.jetpack > 0) want.push('jetpack');
  if (G.effects.magnet > 0) want.push('magnet');
  if (G.effects.shield > 0) want.push('shield');
  if (G.effects.sneakers > 0) want.push('sneakers');
  if (G.effects.multiplier > 0) want.push('multiplier');
  for (const k of Object.keys(chipEls)) if (!want.includes(k)) { chipEls[k].root.remove(); delete chipEls[k]; }
  for (const k of want) {
    if (!chipEls[k]) {
      const d = document.createElement('div');
      d.className = 'chip ' + PU_META[k].cls;
      d.innerHTML = `<div class="chip-name"><span>${PU_META[k].name}</span><span class="chip-t"></span></div><div class="chip-bar"><div class="chip-fill"></div></div>`;
      wrap.appendChild(d);
      // cache sub-element refs once — no querySelector churn at 12 Hz
      chipEls[k] = { root: d, fill: d.querySelector('.chip-fill'), time: d.querySelector('.chip-t'), lastText: '', lastScale: -1 };
    }
    const chip = chipEls[k];
    const remain = G.effects[k], maxv = PU_META[k].dur;
    const scale = clamp(remain / maxv, 0, 1);
    if (Math.abs(scale - chip.lastScale) > 0.004) { chip.fill.style.transform = `scaleX(${scale})`; chip.lastScale = scale; }
    const txt = remain.toFixed(1) + 's';
    if (txt !== chip.lastText) { chip.time.textContent = txt; chip.lastText = txt; }
  }
  // board button
  const _cdLeft = boardCooldownLeft();
  const _boardAvail = hoverboardCount() + G.boardStock;
  $('board-count').textContent = G.boardActive ? '▶' : (_cdLeft > 0 ? Math.ceil(_cdLeft) + 's' : _boardAvail);
  $('btn-board').classList.toggle('disabled', _cdLeft > 0 || _boardAvail <= 0);
  $('board-bar-fill').style.width = G.boardActive ? (G.boardTimer / 20 * 100) + '%' : (_cdLeft > 0 ? ((1 - _cdLeft / BOARD_COOLDOWN_S) * 100) + '%' : '0%');
  $('board-bar-fill').classList.toggle('cooldown', !G.boardActive && _cdLeft > 0);
}

// ------------------------------------------------------------------ spawning
function spawnObstacle(kind, lane, z, extra = 0) {
  let mesh, dims;
  if (kind === 'low') { mesh = lowPool.obtain(); }
  else if (kind === 'overhead') { mesh = overPool.obtain(); }
  else { mesh = vehiclePools[kind].obtain(); }
  dims = mesh.userData.dims;
  mesh.position.set(LANE_X[lane], 0, z);
  mesh.rotation.set(0, 0, 0);
  obstacles.push({ mesh, kind, lane, dims, extra, smashed: false, smashT: 0, counted: false });
  return lane;
}
function spawnRow() {
  const difficulty = clamp(G.distance / 2600, 0, 1);
  const roll = Math.random();
  const lanes = [0, 1, 2].sort(() => Math.random() - 0.5);
  let blocked = [];
  if (roll < 0.16) { // low barriers — jump!
    const k = Math.random() < 0.4 + difficulty * 0.3 ? 2 : 1;
    blocked = lanes.slice(0, k);
    blocked.forEach(l => spawnObstacle('low', l, SPAWN_Z));
  } else if (roll < 0.32) { // overhead banners — slide!
    const k = Math.random() < 0.35 + difficulty * 0.3 ? 2 : 1;
    blocked = lanes.slice(0, k);
    blocked.forEach(l => spawnObstacle('overhead', l, SPAWN_Z));
  } else { // vehicles — always leave at least one free lane
    const k = (Math.random() < 0.25 + difficulty * 0.4) ? 2 : 1;
    blocked = lanes.slice(0, k);
    blocked.forEach(l => {
      const r = Math.random();
      const type = r < 0.32 ? 'car' : r < 0.44 ? 'bus' : r < 0.56 ? 'truck' : r < 0.78 ? 'bolero' : 'scorpio';
      const moving = Math.random() < 0.38;
      spawnObstacle(type, l, SPAWN_Z, moving ? rand(2.2, 4.6) : 0);
    });
  }
  // gap to next row scales with speed so it stays fair at top speed
  const gap = Math.max(lerp(27, 20, difficulty) + rand(0, 9), G.speed * 0.95);
  G.nextObstacleAt = G.distance + gap;
  return blocked;
}
function spawnCoinLine(lane, z, count = 6, y = 0.95, arc = false) {
  for (let i = 0; i < count; i++) {
    const mesh = coinPool.obtain();
    const yy = arc ? y + Math.sin((i / Math.max(1, count - 1)) * Math.PI) * 1.5 : y;
    mesh.position.set(LANE_X[lane], yy, z - i * 1.7);
    mesh.rotation.set(0, rand(0, 3), 0);
    coins.push({ mesh, lane, y: yy });
  }
}
function spawnPowerup(lane, z) {
  const table = [['jetpack', 3], ['magnet', 4], ['shield', 4], ['sneakers', 4], ['multiplier', 3]];
  if (G.boardStock < 2) table.push(['hoverboard', 2]);
  let total = table.reduce((s, [, w]) => s + w, 0), r = Math.random() * total, type = 'magnet';
  for (const [t, w] of table) { r -= w; if (r <= 0) { type = t; break; } }
  const mesh = powerPools[type].obtain();
  mesh.position.set(LANE_X[lane], 1.25, z);
  powerups.push({ mesh, type, lane, phase: rand(0, 6) });
}

// ------------------------------------------------------------------ reset / flow
function clearField() {
  obstacles.forEach(o => {
    if (['low'].includes(o.kind)) lowPool.release(o.mesh);
    else if (o.kind === 'overhead') overPool.release(o.mesh);
    else vehiclePools[o.kind].release(o.mesh);
  });
  obstacles.length = 0;
  coins.forEach(c => coinPool.release(c.mesh)); coins.length = 0;
  powerups.forEach(p => powerPools[p.type].release(p.mesh)); powerups.length = 0;
}
/** Persist this run's coins/distance/high-score deltas into the guest profile.
    Safe to call any time: only the not-yet-banked delta is added, so a run's
    earnings are counted exactly once whether it ends by crash, restart or Home. */
function checkpointLive() {
  const dc = G.coinsRun - G.bankedCoins;
  if (dc > 0) { profile.data.coins += dc; G.bankedCoins = G.coinsRun; }
  const dd = Math.floor(G.distance) - G.bankedDistance;
  if (dd > 0) { profile.data.totalDistance += dd; G.bankedDistance = Math.floor(G.distance); }
  const s = Math.floor(G.score);
  if (s > profile.data.highScore) profile.data.highScore = s;
  profile.save();
}
function finishBank() {
  checkpointLive();
  if (!G.bankedThisRun) { profile.data.gamesPlayed += 1; G.bankedThisRun = true; profile.save(); }
  return { isNewBest: Math.floor(G.score) > G.runStartBest && G.score > 0 };
}

function resetRun() {
  clearField();
  resetLandmarks();
  Object.assign(G, {
    distance: 0, score: 0, coinsRun: 0, speed: START_SPEED,
    lane: 1, playerX: 0, playerY: 0, vy: 0, grounded: true,
    slideTimer: 0, landTimer: 0, graceTimer: 0, shake: 0,
    boardStock: 1, boardActive: false, boardTimer: 0, boardCooldownUntil: (profile.data.store && profile.data.store.hoverboardCooldownUntil) || 0,
    templeInvincible: 0, templeTriggeredThisRun: false,
    nextObstacleAt: 48, nextCoinAt: 26, nextPowerAt: 170, nextSkyCoinAt: 0,
    nextTempleAt: TEMPLE_FIRST_AT, templeActive: false, templeTriggeredHere: false,
  skyTempleActive: false, skyTempleAt: TEMPLE_FIRST_AT, skyTempleVis: 0, skyAnnounced: false,
    bankedCoins: 0, bankedDistance: 0, runStartBest: profile.highScore, bankedThisRun: false, checkpointTimer: 0,
  });
  G.effects = { jetpack: 0, magnet: 0, shield: 0, sneakers: 0, multiplier: 0 };
  temple.visible = false; temple.position.set(0, 0, SPAWN_Z);
  skyTemple.group.visible = false;
  hoverboardMesh.visible = false;
  jetpack.group.visible = false;
  shieldBubble.visible = false;
  templeAura.visible = false;
  templeAura.userData.light.intensity = 0;
  $('gold-flash').classList.remove('on');
  show('temple-banner', false);
  king.body.rotation.set(0, 0, 0); king.body.position.y = KING_BODY_Y;
  king.group.position.set(0, 0, 0);
  [king.head, king.armL, king.armR, king.elbowL, king.elbowR, king.legL, king.legR, king.kneeL, king.kneeR].forEach(part => part.rotation.set(0, 0, 0));
  environment.reset();
  // opening coins + a friendly first power-up, like a real Areraj welcome,
  // plus early traffic so the action starts within seconds
  spawnCoinLine(1, -34, 6);
  spawnObstacle('car', 0, -56);
  spawnCoinLine(2, -64, 5);
  spawnObstacle('low', 1, -82);
  spawnPowerup(1, -96);
  spawnObstacle('bolero', 2, -112);
}

function startRun() {
  if (state !== 'paused') resetRun();
  state = 'playing';
  show('menu', false); show('pause-menu', false); show('gameover', false);
  show('settings-modal', false); show('howto-modal', false); show('about-modal', false); show('reset-modal', false);
  show('hud', true);
  audio.unlock();
  audio.startBGM();
  if (!G.hintShown) { G.hintShown = true; $('hint').style.opacity = '1'; setTimeout(() => { $('hint').style.opacity = '0.25'; }, 7000); }
  $('hint').style.transition = 'opacity 1s';
  toast('👑 Run, KING, run! — Areraj awaits', 2200);
}
function pauseGame() {
  if (state !== 'playing') return;
  checkpointLive();
  state = 'paused';
  $('pause-score').textContent = fmt(G.score);
  $('pause-distance').textContent = fmt(G.distance) + ' m';
  show('pause-menu', true);
  try { audio.setWind(0); } catch (e) {}
  audio.pauseBGM();
}
function resumeGame() {
  if (state !== 'paused') return;
  state = 'playing';
  show('pause-menu', false); show('settings-modal', false);
  audio.resumeBGM();
}
function goHome() {
  if (state === 'playing' || state === 'paused' || state === 'dying') finishBank();
  state = 'menu';
  stopTempleEvent(false);
  resetLandmarks();
  audio.stopMahadev();
  audio.stopBGM();
  Object.keys(chipEls).forEach(k => chipEls[k].root.remove()); for (const k in chipEls) delete chipEls[k];
  resetRun();
  refreshProfileUI();
  show('hud', false); show('pause-menu', false); show('gameover', false); show('settings-modal', false);
  show('menu', true);
}
function gameOver(ob) {
  if (state !== 'playing') return;
  state = 'dying'; G.dieTimer = 0.95; G.shake = 1;
  burst(G.playerX, 1.2, -0.5, 0xe8552a, 18, 6);
  burst(G.playerX, 1.2, -0.5, 0xffc933, 12, 4);
  announce('💥 CRASH!', 900);
  try { audio.setWind(0); } catch (e) {}
  audio.pauseBGM();
  setTimeout(() => {
    if (state !== 'dying') return;
    state = 'gameover';
    audio.stopBGM();
    const { isNewBest } = finishBank();
    $('go-score').textContent = fmt(G.score);
    $('go-distance').textContent = fmt(G.distance) + ' m';
    $('go-coins-run').textContent = fmt(G.coinsRun);
    $('go-best').textContent = fmt(profile.highScore);
    $('go-coins-total').textContent = fmt(profile.coins);
    show('new-best', isNewBest && G.score > 0);
    show('hud', false);
    show('gameover', true);
    refreshProfileUI();
    if (state !== 'gameover') return;
    // leave the crashed KING posed behind the panel; reset on next run
  }, 950);
}

// ------------------------------------------------------------------ temple sky appearance (cinematic, non-interactive)
/** Drive the celestial Mandir vision from run distance: smoothstep reveal
 *  over the first 45% of the 250 m lead-in, a steady hold while KING
 *  approaches and passes the real Mandir, then a gentle rise-and-dissolve
 *  over SKY_TEMPLE_EXIT metres. Outside 'playing' it simply fades out. */
function updateSkyTemple(dt) {
  const sky = skyTemple;
  let reveal = 1, exit = 0, vis = G.skyTempleVis;
  if (G.skyTempleActive && state === 'playing') {
    reveal = smooth(1 - (G.skyTempleAt - G.distance) / (SKY_TEMPLE_LEAD * 0.45));
    exit = smooth((G.distance - G.skyTempleAt) / SKY_TEMPLE_EXIT);
    vis = reveal * (1 - exit);
    G.skyTempleVis = vis;
    if (exit >= 1) G.skyTempleActive = false;
  } else {
    // inactive / paused-out / dying: dissolve whatever remains, then hide
    G.skyTempleVis = Math.max(0, G.skyTempleVis - dt * 0.8);
    vis = G.skyTempleVis;
  }
  sky.group.visible = vis > 0.01;
  if (!sky.group.visible) return;
  const bob = Math.sin(G.time * 0.7) * 0.3;
  sky.group.position.set(
    8.5 + (1 - reveal) * 3.0 - exit * 1.5,
    12.5 + (1 - reveal) * 4.0 + exit * 4.5 + bob,
    -44 + exit * 5);
  sky.group.scale.setScalar(0.66 + 0.24 * reveal); // majestic but never cropping awkwardly on portrait phones
  sky.group.rotation.y = -0.32 + Math.sin(G.time * 0.18) * 0.035;
  for (const m of sky.mats) m.opacity = (m.userData.baseOpacity ?? 1) * vis;
  sky.goldMat.emissiveIntensity = 0.32 + 0.16 * vis + 0.07 * Math.sin(G.time * 2.1);
  sky.rayMat.opacity = 0.13 * vis * (0.85 + 0.15 * Math.sin(G.time * 1.4));
  sky.haloMat.opacity = 0.30 * vis;
  sky.cloudMat.opacity = 0.55 * vis;
  sky.particleMat.opacity = 0.9 * vis;
  sky.particles.rotation.y += dt * 0.06;
  sky.ringGroup.rotation.z += dt * 0.22;
  sky.clouds.position.x = Math.sin(G.time * 0.11) * 0.5;
}

// ------------------------------------------------------------------ temple event
function triggerTempleEvent() {
  G.templeInvincible = 10;           // exactly 10 seconds
  G.templeTriggeredThisRun = true;   // once per run — never re-triggers while nearby
  G.shake = Math.max(G.shake, 0.35);
  templeAura.visible = true;
  templeAura.userData.light.intensity = 22;
  $('gold-flash').classList.add('on');
  show('temple-banner', true);
  announce('🔱 HAR HAR MAHADEV!', 1800);
  toast("🔱 Someshwarnath Mandir! Mahadev's blessing: 10s invincible!", 2600);
  audio.playMahadev();               // exact owner-supplied clip (looped to fill 10s), BGM ducks
  burst(G.playerX, 2.2, -0.4, 0xffc933, 26, 6);
}
function stopTempleEvent(resumeMusic = true) {
  if (G.templeInvincible <= 0 && !templeAura.visible) return;
  G.templeInvincible = 0;
  templeAura.visible = false;
  templeAura.userData.light.intensity = 0;
  $('gold-flash').classList.remove('on');
  show('temple-banner', false);
  audio.stopMahadev();               // restores BGM volume
  if (resumeMusic && state === 'playing') audio.resumeBGM();
}

// ------------------------------------------------------------------ collisions / pickups
function smashObstacle(o) {
  o.smashed = true; o.smashT = 0;
  const y = o.kind === 'overhead' ? 1.9 : 1.0;
  burst(o.mesh.position.x, y, o.mesh.position.z, o.kind === 'low' || o.kind === 'overhead' ? 0xe87a2a : 0xffc933, 14, 6);
}
function handleHit(o) {
  if (isInvincible()) { smashObstacle(o); return; }
  if (G.effects.jetpack > 0 && G.playerY > 3.4) return; // flying over everything
  if (G.effects.shield > 0) {
    G.effects.shield = 0; shieldBubble.visible = false;
    G.graceTimer = 1.4;
    smashObstacle(o);
    announce('🛡️ SHIELD SAVED YOU!', 1200);
    toast('Shield broke — 1.4s grace!', 1600);
    burst(G.playerX, 1.3, -0.4, 0x42b8ff, 18, 6);
    return;
  }
  if (G.boardActive) {
    endBoardUse();
    G.graceTimer = 1.4;
    smashObstacle(o);
    announce('🛹 HOVERBOARD SAVED YOU!', 1200);
    toast('Hoverboard broke!', 1600);
    burst(G.playerX, 0.4, -0.3, 0x9f7bff, 16, 5);
    return;
  }
  gameOver(o);
}
function checkObstacleCollision(o) {
  if (o.smashed || o.counted) return;
  const halfD = o.dims.d / 2 + 0.55;
  if (Math.abs(o.mesh.position.z) > halfD) {
    if (o.mesh.position.z > halfD + 0.6) o.counted = true;
    return;
  }
  if (Math.abs(o.mesh.position.x - G.playerX) > o.dims.w / 2 + PLAYER_HALF_WIDTH) return;
  if (G.effects.jetpack > 0 && G.playerY > 3.4) return;
  if (o.kind === 'low') {
    if (G.playerY < 0.82) handleHit(o); // must jump (feet above the plank)
  } else if (o.kind === 'overhead') {
    if (!isSliding()) handleHit(o);     // must slide (clearance 1.35m)
  } else { // vehicle — a well-timed jump can clear a low car roof; buses/trucks stay tall
    if (G.playerY < o.dims.h + 0.12) handleHit(o);
  }
}
function triggerPowerup(type) {
  switch (type) {
    case 'jetpack':
      G.effects.jetpack = PU_META.jetpack.dur;
      jetpack.group.visible = true;
      announce('🚀 JETPACK!', 1100); toast('Flying! Grab the sky coins 🪙', 1800); break;
    case 'magnet':
      G.effects.magnet = PU_META.magnet.dur;
      announce('🧲 COIN MAGNET!', 1100); break;
    case 'shield':
      G.effects.shield = PU_META.shield.dur; shieldBubble.visible = true;
      announce('🛡️ SHIELD!', 1100); break;
    case 'sneakers':
      G.effects.sneakers = PU_META.sneakers.dur;
      announce('👟 SUPER JUMP!', 1100); break;
    case 'multiplier':
      G.effects.multiplier = PU_META.multiplier.dur;
      announce('✖️2 MULTIPLIER!', 1100); break;
    case 'hoverboard':
      G.boardStock = Math.min(2, G.boardStock + 1);
      announce('🛹 +1 HOVERBOARD!', 1100);
      toast('Press BOARD whenever you need it', 1800); break;
  }
}
function collectPowerup(p) {
  const mult = G.effects.multiplier > 0 ? 2 : 1;
  triggerPowerup(p.type);
  burst(p.mesh.position.x, 1.3, 0, 0xffd23e, 12, 4);
  G.score += 25 * mult;
}
function activateBoard() {
  if (state !== 'playing' || G.boardActive) return;
  const cd = boardCooldownLeft();
  if (cd > 0) { toast('🛹 Hoverboard recharging — ' + Math.ceil(cd) + 's', 1200); return; }
  const st = profile.data.store;
  if (hoverboardCount() > 0) { // purchased use: exactly one consumed per ride
    st.hoverboardCount--;
    profile.save();
  } else if (G.boardStock > 0) { // earned purple-board pickup (existing mechanic)
    G.boardStock--;
  } else {
    toast('🛹 No hoverboard — buy one in the Store for 🪙200!', 1400);
    return;
  }
  G.boardActive = true; G.boardTimer = 20;
  hoverboardMesh.visible = true;
  announce('🛹 HOVERBOARD!', 900);
  burst(G.playerX, 0.3, 0, 0x35e0ff, 10, 3);
}

// ------------------------------------------------------------------ player actions
function moveLane(dir) {
  if (state !== 'playing') return;
  const next = clamp(G.lane + dir, 0, 2);
  if (next !== G.lane) { G.lane = next; G.slideTimer = Math.min(G.slideTimer, 0.15); }
}
function doJump() {
  if (state !== 'playing') return;
  if (G.effects.jetpack > 0) return;
  if (G.grounded) {
    G.vy = G.effects.sneakers > 0 ? 15.0 : 11.8;
    G.grounded = false; G.slideTimer = 0; G.landTimer = 0;
    burst(G.playerX, 0.15, 0.3, 0xd9c9a3, 5, 1.6);
  }
}
function doSlide() {
  if (state !== 'playing') return;
  if (G.effects.jetpack > 0) return;
  if (!G.grounded) G.vy = -27; // slam down fast
  G.slideTimer = 0.78;
}

// ------------------------------------------------------------------ input
let pDown = null, lastTapAt = 0;
const SWIPE_MIN = 22; // px — fires mid-swipe on pointermove (finger still down), not on lift
function _fireSwipe(dx, dy) {
  if (state !== 'playing') return;
  if (Math.abs(dx) > Math.abs(dy)) moveLane(dx > 0 ? 1 : -1);
  else if (dy < 0) doJump();
  else doSlide();
}
container.addEventListener('pointerdown', e => {
  if (pDown) return; // primary pointer only — a second finger never hijacks the gesture
  pDown = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), fired: false };
  audio.unlock();
});
container.addEventListener('pointermove', e => {
  if (!pDown || e.pointerId !== pDown.id || pDown.fired) return;
  const dx = e.clientX - pDown.x, dy = e.clientY - pDown.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) > SWIPE_MIN) { pDown.fired = true; _fireSwipe(dx, dy); }
});
container.addEventListener('pointerup', e => {
  if (!pDown || e.pointerId !== pDown.id) return;
  const dx = e.clientX - pDown.x, dy = e.clientY - pDown.y;
  const wasFired = pDown.fired;
  const dtMs = performance.now() - pDown.t;
  pDown = null;
  if (!wasFired && Math.max(Math.abs(dx), Math.abs(dy)) > SWIPE_MIN) { _fireSwipe(dx, dy); return; } // sparse-move fallback
  if (wasFired || state !== 'playing') return;
  if (dtMs < 320) { // tap → double-tap = hoverboard
    const now = performance.now();
    if (now - lastTapAt < 330) { activateBoard(); lastTapAt = 0; }
    else lastTapAt = now;
  }
});
container.addEventListener('pointercancel', e => { if (pDown && e.pointerId === pDown.id) pDown = null; });
container.addEventListener('contextmenu', e => e.preventDefault());

window.addEventListener('keydown', e => {
  const k = e.key;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(k)) e.preventDefault();
  if (e.repeat) return;
  if (state === 'loading') return;
  if ((k === 'Enter' || k === ' ') && (state === 'menu' || state === 'gameover')) { startRun(); return; }
  if (k === 'p' || k === 'P' || k === 'Escape') {
    if (state === 'playing') pauseGame(); else if (state === 'paused') resumeGame();
    return;
  }
  if (state !== 'playing') return;
  switch (k) {
    case 'ArrowLeft': case 'a': case 'A': moveLane(-1); break;
    case 'ArrowRight': case 'd': case 'D': moveLane(1); break;
    case 'ArrowUp': case 'w': case 'W': case ' ': doJump(); break;
    case 'ArrowDown': case 's': case 'S': doSlide(); break;
    case 'h': case 'H': activateBoard(); break;
    case 'm': case 'M': toggleBgmMute(); break;
  }
});
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'playing') pauseGame(); });

// ------------------------------------------------------------------ roadside landmarks (school + shrine appearances)
// Independent timers: school every 60-90s of play, shrine every 120-180s,
// each re-rolled after firing. Timers tick only inside updatePlaying (fixed
// steps), so pausing freezes them and resuming continues them. Each landmark
// is built once, reused for every appearance, emerges from the fog ahead and
// scrolls past; side buildings hide while it occupies a stretch (see
// Environment.update) so nothing overlaps. Both defer while the Someshwarnath
// Mandir complex owns the road.
const _rollSchool = () => 60 + Math.random() * 30;
const _rollTemple = () => 120 + Math.random() * 60;
const landmarks = {
  school: { group: buildSchoolLandmark(), active: false, timer: _rollSchool(), x: -14 },
  temple: { group: buildTempleLandmark(), active: false, timer: _rollTemple(), x: 13 },
};
landmarks.school.group.visible = false;
landmarks.temple.group.visible = false;
scene.add(landmarks.school.group);
scene.add(landmarks.temple.group);
function resetLandmarks() {
  for (const key of Object.keys(landmarks)) {
    const L = landmarks[key];
    L.active = false;
    L.group.visible = false;
    L.timer = key === 'school' ? _rollSchool() : _rollTemple();
  }
}
function _spawnLandmark(key, L) {
  L.active = true;
  L.group.visible = true;
  L.group.position.set(L.x, 0, -150); // emerges from the fog, then scrolls past KING
  if (key === 'school') {
    audio.playSchoolSting(); // owner-supplied audio/school.mp3, exactly once, never overlaps itself
    toast('🏫 School ahead!', 2200);
  } else {
    toast('🛕 Temple ahead!', 2200);
  }
}
function updateLandmarks(dt, speed) {
  for (const key of Object.keys(landmarks)) {
    const L = landmarks[key];
    if (!L.active && state === 'playing') {
      L.timer -= dt;
      if (L.timer <= 0) {
        if (G.templeActive) L.timer = 5; // Mandir complex owns this stretch — retry shortly
        else { _spawnLandmark(key, L); L.timer = key === 'school' ? _rollSchool() : _rollTemple(); }
      }
    }
    if (L.active) {
      L.group.position.z += speed * dt;
      if (L.group.position.z > 30) { L.active = false; L.group.visible = false; }
    }
  }
}

// ------------------------------------------------------------------ coin store
// Earned coins only — no real money, no payments, no gambling. Purchases are
// permanent (guest profile), deducted exactly once, and blocked with a clear
// message when the balance is too low.
const STORE_SKINS = [
  { id: 'king', name: 'Classic KING', price: 0, icon: '👑', desc: 'The default Areraj hero outfit. Always yours, always free.' },
  { id: 'blue', name: 'Blue Godzilla Skin', price: 1000, icon: '💙', desc: 'Electric-blue outfit, cyan trim — a Godzilla-inspired power look on KING.' },
  { id: 'black', name: 'Black Godzilla Skin', price: 1000, icon: '🖤', desc: 'Stealth-black outfit, gold trim, crimson accent. Pure night-runner style.' },
];
const STORE_HOVERBOARD = { name: 'Hoverboard', price: 200, icon: '🛹', desc: 'One purchase = one 20-second ride. After each ride the board recharges for 20s — buy another to ride again.' };
const STORE_POWERUPS = [
  { type: 'jetpack', name: 'Jetpack', icon: '🚀', price: 500, desc: 'Fly above the traffic and grab sky coins.' },
  { type: 'magnet', name: 'Coin Magnet', icon: '🧲', price: 300, desc: 'Pulls nearby coins straight to KING.' },
  { type: 'shield', name: 'Shield', icon: '🛡️', price: 350, desc: 'Survive one crash while it lasts.' },
  { type: 'sneakers', name: 'Super Jump', icon: '👟', price: 250, desc: 'Jump much higher and farther.' },
  { type: 'multiplier', name: 'Coin Multiplier', icon: '✖️2', price: 400, desc: 'Double coins for a while.' },
];
let storeCat = 'skins';
let storeSel = 'skin:king';

function _storeMsg(txt, ok) {
  const el = $('store-msg');
  if (el) { el.textContent = txt; el.classList.toggle('bad', !ok); }
}
function _notEnough(name, price) {
  _storeMsg('❌ Not enough coins — ' + name + ' costs 🪙' + price + ' and you have 🪙' + profile.coins + '. Run to earn more!', false);
  toast('🪙 Not enough coins!', 1200);
}
function buySkinItem(id) {
  const sk = STORE_SKINS.find(x => x.id === id);
  if (!sk) return;
  const st = profile.data.store;
  if (st.ownedSkins.includes(id)) { selectSkinItem(id); return; }
  if (profile.coins < sk.price) { _notEnough(sk.name, sk.price); return; }
  if (!profile.spendCoins(sk.price)) { _notEnough(sk.name, sk.price); return; }
  st.ownedSkins.push(id);
  profile.save();
  _storeMsg('✅ Purchased ' + sk.name + '! It is yours forever.', true);
  toast('✅ ' + sk.name + ' unlocked!', 1500);
  refreshProfileUI();
  renderStoreItems();
  const m = previewMeta('skin:' + id);
  showStorePreview('skin:' + id, m.label, m.emoji);
}
function selectSkinItem(id) {
  const st = profile.data.store;
  if (!st.ownedSkins.includes(id)) return;
  st.selectedSkin = id;
  profile.save();
  applyKingSkin(king, id);
  const sk = STORE_SKINS.find(x => x.id === id);
  _storeMsg('👑 ' + (sk ? sk.name : id) + ' equipped — look behind this panel!', true);
  renderStoreItems();
}
const BOARD_COOLDOWN_S = 20;
function hoverboardCount() {
  const st = profile.data.store;
  return Math.max(0, Math.floor((st && st.hoverboardCount) || 0));
}
function boardCooldownLeft() {
  const until = G.boardCooldownUntil || 0;
  return until > 0 ? Math.max(0, (until - Date.now()) / 1000) : 0;
}
function startBoardCooldown() {
  const until = Date.now() + BOARD_COOLDOWN_S * 1000;
  G.boardCooldownUntil = until;
  const st = profile.data.store;
  if (st) { st.hoverboardCooldownUntil = until; profile.save(); }
}
function endBoardUse() { // ride over (expired or smashed): hide board, start recharge
  G.boardActive = false; G.boardTimer = 0; hoverboardMesh.visible = false;
  startBoardCooldown();
}
function buyHoverboardItem() {
  if (profile.coins < STORE_HOVERBOARD.price) { _notEnough(STORE_HOVERBOARD.name, STORE_HOVERBOARD.price); return; }
  if (!profile.spendCoins(STORE_HOVERBOARD.price)) { _notEnough(STORE_HOVERBOARD.name, STORE_HOVERBOARD.price); return; }
  const st = profile.data.store;
  st.hoverboardCount = hoverboardCount() + 1; // exactly ONE use per purchase — never duplicated
  profile.save();
  _storeMsg('✅ Hoverboard purchased — 1 use added (inventory ×' + st.hoverboardCount + '). Tap BOARD in-game!', true);
  toast('🛹 Hoverboard +1 use!', 1500);
  refreshProfileUI();
  renderStoreItems();
}
function buyPowerupItem(type) {
  const pu = STORE_POWERUPS.find(x => x.type === type);
  if (!pu) return;
  if (profile.coins < pu.price) { _notEnough(pu.name, pu.price); return; }
  if (!profile.spendCoins(pu.price)) { _notEnough(pu.name, pu.price); return; }
  const st = profile.data.store;
  st.powerups[type] = (st.powerups[type] || 0) + 1;
  profile.save();
  _storeMsg('✅ Purchased ' + pu.name + '! Tap its HUD button during a run to use it.', true);
  toast('🎒 ' + pu.name + ' added to inventory!', 1500);
  refreshProfileUI();
  renderStoreItems();
}
function refreshPowerupBar() {
  const st = profile.data.store;
  if (!st || !st.powerups) return;
  let any = false;
  STORE_POWERUPS.forEach(pu => {
    const n = st.powerups[pu.type] || 0;
    const countEl = $('pu-count-' + pu.type);
    if (countEl) countEl.textContent = n;
    const btn = $('pu-' + pu.type);
    if (btn) { btn.classList.toggle('empty', n <= 0); }
    if (n > 0) any = true;
  });
  const bar = $('powerup-bar');
  if (bar) bar.classList.toggle('hidden', !any);
}
function useInventoryPowerup(type) {
  if (state !== 'playing') return;
  const st = profile.data.store;
  if (!st || (st.powerups[type] || 0) <= 0) return;
  st.powerups[type]--;
  profile.save();
  refreshPowerupBar();
  triggerPowerup(type);
  burst(G.playerX, 1.2, 0, 0xffd23e, 10, 3);
}
function previewMeta(key) {
  if (key.startsWith('skin:')) {
    const sk = STORE_SKINS.find(x => x.id === key.slice(5)) || STORE_SKINS[0];
    return { label: sk.name, emoji: sk.icon };
  }
  if (key === 'hoverboard') return { label: STORE_HOVERBOARD.name, emoji: STORE_HOVERBOARD.icon };
  const pu = STORE_POWERUPS.find(x => x.type === key.slice(3));
  return pu ? { label: pu.name, emoji: pu.icon } : { label: '', emoji: '👑' };
}
function _defaultSelForCat() {
  if (storeCat === 'hoverboard') return 'hoverboard';
  if (storeCat === 'powerups') return 'pu:jetpack';
  return 'skin:' + ((profile.data.store && profile.data.store.selectedSkin) || 'king');
}
function setStoreCat(cat) {
  storeCat = cat;
  document.querySelectorAll('.store-tab').forEach(t => t.classList.toggle('active', t.dataset.cat === cat));
  storeSel = _defaultSelForCat();
  renderStoreItems();
  const m = previewMeta(storeSel);
  showStorePreview(storeSel, m.label, m.emoji);
}
function renderStoreItems() {
  const wrap = $('store-items');
  if (!wrap) return;
  const bal = profile.coins;
  const st = profile.data.store;
  let html = '';
  if (storeCat === 'skins') {
    STORE_SKINS.forEach(sk => {
      const owned = st.ownedSkins.includes(sk.id);
      const selected = st.selectedSkin === sk.id;
      const afford = bal >= sk.price;
      html += '<div class="store-card' + (storeSel === 'skin:' + sk.id ? ' sel' : '') + '" data-previewkey="skin:' + sk.id + '">'
        + '<div class="sc-icon">' + sk.icon + '</div><div class="sc-name">' + sk.name + '</div>'
        + '<div class="sc-desc">' + sk.desc + '</div>'
        + '<div class="sc-status">' + (owned ? (selected ? '👑 SELECTED' : '✓ OWNED') : (sk.price === 0 ? 'FREE' : '🪙 ' + sk.price)) + '</div>'
        + '<div class="sc-btns">'
        + (!owned ? '<button class="btn btn-saffron btn-small' + (afford ? '' : ' dim') + '" data-buy-skin="' + sk.id + '">Buy 🪙' + sk.price + '</button>' : '')
        + (owned && !selected ? '<button class="btn btn-gold btn-small" data-select-skin="' + sk.id + '">Select</button>' : '')
        + (owned && selected ? '<button class="btn btn-ghost btn-small" disabled>Selected 👑</button>' : '')
        + '</div></div>';
    });
  } else if (storeCat === 'hoverboard') {
    const n = hoverboardCount();
    const cd = boardCooldownLeft();
    const afford = bal >= STORE_HOVERBOARD.price;
    html += '<div class="store-card sel" data-previewkey="hoverboard">'
      + '<div class="sc-icon">' + STORE_HOVERBOARD.icon + '</div><div class="sc-name">' + STORE_HOVERBOARD.name + '</div>'
      + '<div class="sc-desc">' + STORE_HOVERBOARD.desc + '</div>'
      + '<div class="sc-status">🎒 Uses: ×' + n + ' &nbsp;•&nbsp; 🪙 ' + STORE_HOVERBOARD.price + (cd > 0 ? ' &nbsp;•&nbsp; ⏳ recharging ' + Math.ceil(cd) + 's' : '') + '</div>'
      + '<div class="sc-btns"><button class="btn btn-saffron btn-small' + (afford ? '' : ' dim') + '" data-buy-board="1">Buy 1 use 🪙' + STORE_HOVERBOARD.price + '</button></div></div>';
  } else {
    STORE_POWERUPS.forEach(pu => {
      const n = st.powerups[pu.type] || 0;
      const afford = bal >= pu.price;
      html += '<div class="store-card' + (storeSel === 'pu:' + pu.type ? ' sel' : '') + '" data-previewkey="pu:' + pu.type + '">'
        + '<div class="sc-icon">' + pu.icon + '</div><div class="sc-name">' + pu.name + '</div>'
        + '<div class="sc-desc">' + pu.desc + '</div>'
        + '<div class="sc-status">🎒 Inventory: ×' + n + ' &nbsp;•&nbsp; 🪙 ' + pu.price + '</div>'
        + '<div class="sc-btns"><button class="btn btn-saffron btn-small' + (afford ? '' : ' dim') + '" data-buy-pu="' + pu.type + '">Buy 🪙' + pu.price + '</button></div></div>';
    });
  }
  wrap.innerHTML = html;
  const balEl = $('store-balance');
  if (balEl) balEl.textContent = bal;
}
function onStoreItemsClick(e) {
  const buySkinB = e.target.closest('[data-buy-skin]');
  if (buySkinB) { buySkinItem(buySkinB.dataset.buySkin); return; }
  const selSkinB = e.target.closest('[data-select-skin]');
  if (selSkinB) { selectSkinItem(selSkinB.dataset.selectSkin); return; }
  const buyBoardB = e.target.closest('[data-buy-board]');
  if (buyBoardB) { buyHoverboardItem(); return; }
  const buyPuB = e.target.closest('[data-buy-pu]');
  if (buyPuB) { buyPowerupItem(buyPuB.dataset.buyPu); return; }
  const card = e.target.closest('[data-previewkey]');
  if (card) {
    storeSel = card.dataset.previewkey;
    renderStoreItems();
    const m = previewMeta(storeSel);
    showStorePreview(storeSel, m.label, m.emoji);
  }
}
// ---- 3D store preview (own tiny renderer, created once, reused) ----------
let storePreview = null;
function ensureStorePreview() {
  if (storePreview) return storePreview.ok;
  storePreview = { ok: false, items: new Map(), raf: 0, current: null, lastT: 0 };
  try {
    const canvas = $('store-preview');
    if (!canvas || typeof THREE.WebGLRenderer !== 'function') return false;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.15));
    const dir = new THREE.DirectionalLight(0xffffff, 2.2);
    dir.position.set(2, 3, 3);
    scene.add(dir);
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 60);
    storePreview.renderer = renderer;
    storePreview.scene = scene;
    storePreview.camera = camera;
    storePreview.ok = true;
    return true;
  } catch (e) { return false; }
}
function _previewItem(key) {
  if (storePreview.items.has(key)) return storePreview.items.get(key);
  let obj = null;
  if (key.startsWith('skin:')) { const k = buildKing(); applyKingSkin(k, key.slice(5)); obj = k.group; }
  else if (key === 'hoverboard') obj = buildHoverboard();
  else if (key.startsWith('pu:')) obj = buildPowerup(key.slice(3));
  const wrap = new THREE.Group();
  wrap.add(obj);
  const bb = new THREE.Box3().setFromObject(obj);
  const c = bb.getCenter(new THREE.Vector3());
  const szv = bb.getSize(new THREE.Vector3());
  obj.position.sub(c); // centre the item on the origin for framing
  wrap.userData.radius = Math.max(szv.x, szv.y, szv.z) * 0.5 || 0.5;
  wrap.visible = false;
  storePreview.scene.add(wrap);
  storePreview.items.set(key, wrap);
  return wrap;
}
function _stopPreviewLoop() {
  if (storePreview && storePreview.raf) { cancelAnimationFrame(storePreview.raf); storePreview.raf = 0; }
}
function _startPreviewLoop() {
  if (!storePreview || !storePreview.ok || storePreview.raf) return;
  const step = (t) => {
    storePreview.raf = requestAnimationFrame(step);
    const dt = storePreview.lastT ? Math.min(0.05, (t - storePreview.lastT) / 1000) : 0.016;
    storePreview.lastT = t;
    if (storePreview.current) storePreview.current.rotation.y += dt * 1.4;
    try { storePreview.renderer.render(storePreview.scene, storePreview.camera); }
    catch (e) { _stopPreviewLoop(); }
  };
  storePreview.raf = requestAnimationFrame(step);
}
function showStorePreview(key, label, emoji) {
  const nameEl = $('store-preview-name');
  if (nameEl) nameEl.textContent = label;
  const cv = $('store-preview');
  const fb = $('store-preview-fallback');
  if (!ensureStorePreview()) {
    if (cv) cv.classList.add('hidden');
    if (fb) { fb.textContent = emoji; fb.classList.remove('hidden'); }
    return;
  }
  const wrap = _previewItem(key);
  storePreview.items.forEach(w => { w.visible = false; });
  wrap.visible = true;
  wrap.rotation.y = 0.6;
  storePreview.current = wrap;
  const r = wrap.userData.radius;
  storePreview.camera.position.set(r * 0.85, r * 0.8 + 0.15, r * 3.3 + 0.7);
  storePreview.camera.lookAt(0, 0, 0);
  if (cv) cv.classList.remove('hidden');
  if (fb) fb.classList.add('hidden');
  const resize = () => {
    const w = (cv && cv.clientWidth) || 280, h = (cv && cv.clientHeight) || 176;
    storePreview.renderer.setSize(w, h, false);
    storePreview.camera.aspect = w / h;
    storePreview.camera.updateProjectionMatrix();
  };
  resize();
  requestAnimationFrame(resize);
  _startPreviewLoop();
}
function openStore() {
  show('store-modal', true);
  _storeMsg('', true);
  renderStoreItems();
  const m = previewMeta(storeSel);
  showStorePreview(storeSel, m.label, m.emoji);
}
function closeStore() {
  show('store-modal', false);
  _stopPreviewLoop();
}

// ------------------------------------------------------------------ UI wiring
function toggleBgmMute() {
  const muted = !profile.settings.bgmMuted;
  audio.setBgmVolume(profile.settings.bgmVolume, muted);
  syncAudioUI();
}
function syncAudioUI() {
  $('rng-bgm').value = profile.settings.bgmVolume;
  $('bgm-vol-label').textContent = profile.settings.bgmVolume + '%';
  $('chk-bgm-mute').checked = profile.settings.bgmMuted;
  $('rng-mah').value = profile.settings.mahadevVolume;
  $('mah-vol-label').textContent = profile.settings.mahadevVolume + '%';
  $('chk-mah-mute').checked = profile.settings.mahadevMuted;
  $('btn-mute-hud').textContent = (profile.settings.bgmMuted || profile.settings.bgmVolume === 0) ? '🔇' : '🔊';
}
function wireUI() {
  refreshProfileUI(); syncAudioUI();
  const perfChk = $('chk-perf');
  if (perfChk) { perfChk.checked = !!profile.settings.perfPanel; perfChk.onchange = () => { profile.setSetting('perfPanel', perfChk.checked); _perfPanelAcc = 0.5; }; }
  const storeBtn = $('btn-store');
  if (storeBtn) storeBtn.onclick = () => { audio.unlock(); openStore(); };
  const storeClose = $('btn-store-close');
  if (storeClose) storeClose.onclick = closeStore;
  const storeBack = $('btn-store-back');
  if (storeBack) storeBack.onclick = closeStore;
  document.querySelectorAll('.store-tab').forEach(t => { t.onclick = () => setStoreCat(t.dataset.cat); });
  const storeItemsEl = $('store-items');
  if (storeItemsEl) storeItemsEl.addEventListener('click', onStoreItemsClick);
  document.querySelectorAll('.pu-btn').forEach(b => {
    b.addEventListener('pointerdown', e => e.stopPropagation());
    b.addEventListener('click', e => { e.stopPropagation(); audio.unlock(); useInventoryPowerup(b.dataset.pu); });
  });
  refreshPowerupBar();
  $('sel-quality').value = profile.settings.quality;
  $('btn-play').onclick = () => { audio.unlock(); startRun(); };
  $('btn-restart-go').onclick = () => { audio.unlock(); startRun(); };
  $('btn-restart-pause').onclick = () => { finishBank(); refreshProfileUI(); state = 'menu'; startRun(); };
  $('btn-resume').onclick = resumeGame;
  $('btn-home-pause').onclick = goHome;
  $('btn-home-go').onclick = goHome;
  $('btn-pause').onclick = e => { e.stopPropagation(); pauseGame(); };
  $('btn-mute-hud').onclick = e => { e.stopPropagation(); audio.unlock(); toggleBgmMute(); };
  $('btn-board').onclick = e => { e.stopPropagation(); audio.unlock(); activateBoard(); };
  $('btn-howto').onclick = () => show('howto-modal', true);
  $('btn-howto-close').onclick = () => show('howto-modal', false);
  $('btn-about').onclick = () => show('about-modal', true);
  $('btn-about-close').onclick = () => show('about-modal', false);
  const openSettings = () => { syncAudioUI(); refreshProfileUI(); show('settings-modal', true); };
  $('btn-settings-menu').onclick = openSettings;
  $('btn-settings-pause').onclick = openSettings;
  $('btn-settings-close').onclick = () => { show('settings-modal', false); };
  $('btn-preview-mah').onclick = () => { audio.unlock(); audio.previewMahadev(6); toast('🔔 Mahadev preview (6s)…', 1500); };
  $('rng-bgm').addEventListener('input', e => { audio.unlock(); audio.setBgmVolume(+e.target.value, +e.target.value === 0 ? profile.settings.bgmMuted : profile.settings.bgmMuted); syncAudioUI(); });
  $('chk-bgm-mute').addEventListener('change', e => { audio.setBgmVolume(profile.settings.bgmVolume, e.target.checked); syncAudioUI(); });
  $('rng-mah').addEventListener('input', e => { audio.setMahadevVolume(+e.target.value); syncAudioUI(); });
  $('chk-mah-mute').addEventListener('change', e => { audio.setMahadevVolume(profile.settings.mahadevVolume, e.target.checked); syncAudioUI(); });
  $('sel-quality').addEventListener('change', e => { profile.setSetting('quality', e.target.value); applyQuality(); });
  $('btn-reset').onclick = () => show('reset-modal', true);
  $('btn-reset-cancel').onclick = () => show('reset-modal', false);
  $('btn-reset-confirm').onclick = () => {
    profile.resetProgress();
    show('reset-modal', false);
    refreshProfileUI();
    const b = $('btn-reset'); const old = b.textContent;
    b.textContent = '✅ Progress reset!'; setTimeout(() => b.textContent = old, 2000);
  };
}

// ------------------------------------------------------------------ quality
function isLowEnd() {
  const ua = navigator.userAgent || '';
  const smallScreen = Math.min(screen.width, screen.height) < 500;
  const mem = navigator.deviceMemory || 8;
  const cores = navigator.hardwareConcurrency || 8;
  return /Android/i.test(ua) && (smallScreen || mem <= 3 || cores <= 4);
}
// ---- Adaptive quality governor -------------------------------------------
// Actual-frame-rate driven: strong devices keep full pixel ratio + 2048
// shadows; struggling devices step down resolution, then shadow size, then
// shadows off — and step back up when headroom returns. This is what holds
// ~60 FPS on low-end Android without statically downgrading the visuals.
const perf = { level: 0, basePR: 1, baseShadow: 2048, frames: 0, elapsed: 0, runTime: 0, cooldown: 0, goodWindows: 0, fps: 0, detectedHz: 0, targetFps: 120 };
function applyPerfLevel(level) {
  perf.level = clamp(level, 0, 4);
  const pr = perf.level === 0 ? perf.basePR
    : perf.level === 1 ? Math.max(1, perf.basePR * 0.85)
    : perf.level === 2 ? Math.max(1, perf.basePR * 0.7) : 1;
  if (typeof renderer.setPixelRatio === 'function') renderer.setPixelRatio(pr);
  sun.castShadow = perf.level < 4;
  if (perf.level < 4) {
    const size = perf.level >= 3 ? Math.min(perf.baseShadow, 512) : perf.level >= 2 ? Math.min(perf.baseShadow, 1024) : perf.baseShadow;
    if (sun.shadow.mapSize.x !== size) {
      sun.shadow.mapSize.set(size, size);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    }
  }
  onResize();
}
function applyQuality() {
  // Low / Medium / High tiers (Auto picks by device class); the governor then
  // steps pixel ratio and shadow size around whichever tier was chosen.
  const q = profile.settings.quality;
  const dpr = window.devicePixelRatio || 1;
  const autoLow = q === 'auto' && (isLowEnd() || _gpu.weak);
  if (q === 'low') { perf.basePR = Math.min(dpr, 1.1); perf.baseShadow = 512; }
  else if (q === 'medium') { perf.basePR = Math.min(dpr, 1.5); perf.baseShadow = 1024; }
  else if (autoLow) { perf.basePR = Math.min(dpr, 1.0); perf.baseShadow = 512; }
  else { perf.basePR = Math.min(dpr, 2); perf.baseShadow = 2048; }
  dustPoints.visible = q !== 'low' && !autoLow; // LOW / weak-Auto: no dust particles
  perf.runTime = 0; perf.cooldown = 0; perf.goodWindows = 0; perf.frames = 0; perf.elapsed = 0;
  applyPerfLevel(0);
  if (q === 'auto' && _gpu.weak) applyPerfLevel(1); // weak Mali/Adreno start one step down; governor earns it back
}
// ---- Rolling frame-time measurement + developer perf panel ----------------
// Preallocated ring buffer (no per-frame allocation). The panel reads REAL
// values only: smoothed FPS from measured frame times, and Three.js
// renderer.info (draw calls / triangles / geometries / textures / programs)
// from the last completed render. Nothing is faked or hardcoded.
const FS_N = 180;
const _frameTimes = new Float32Array(FS_N);
let _fsIdx = 0, _fsCount = 0, _fsSum = 0;
function pushFrameMs(ms) {
  if (_fsCount >= FS_N) _fsSum -= _frameTimes[_fsIdx]; else _fsCount++;
  _frameTimes[_fsIdx] = ms; _fsSum += ms; _fsIdx = (_fsIdx + 1) % FS_N;
}
const _fsScratch = new Float32Array(FS_N);
function frameStats() {
  if (!_fsCount) return { avg: 0, worst: 0, p95: 0 };
  let worst = 0;
  for (let i = 0; i < FS_N; i++) { const v = _frameTimes[i]; if (v > worst) worst = v; }
  _fsScratch.set(_frameTimes);
  const sorted = _fsScratch.subarray(0, _fsCount).sort(); // typed arrays sort numerically
  const p95 = sorted[Math.min(_fsCount - 1, Math.floor(_fsCount * 0.95))] || 0;
  return { avg: _fsSum / _fsCount, worst, p95 };
}
const perfPanelEl = $('perf-panel');
let _perfPanelAcc = 0, _perfPanelShown = false;
function _fmtTris(n) { return n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(n); }
function updatePerfPanel(dt) {
  const on = !!profile.settings.perfPanel;
  if (on !== _perfPanelShown) { _perfPanelShown = on; if (perfPanelEl) perfPanelEl.classList.toggle('hidden', !on); }
  if (!on || !perfPanelEl) return;
  _perfPanelAcc += dt;
  if (_perfPanelAcc < 0.5) return; // DOM writes at 2 Hz max — no layout churn in the hot loop
  _perfPanelAcc = 0;
  const fs = frameStats();
  const fps = fs.avg > 0 ? Math.round(1000 / fs.avg) : 0;
  const info = renderer.info || {};
  const rd = info.render || {}, mem = info.memory || {};
  const progs = Array.isArray(info.programs) ? info.programs.length : 0;
  const tier = String(profile.settings.quality || 'auto').toUpperCase();
  perfPanelEl.textContent =
    '📊 ' + fps + ' FPS • ' + fs.avg.toFixed(1) + 'ms avg • worst ' + fs.worst.toFixed(0) + 'ms • 1%low ~' + (fs.p95 > 0 ? Math.round(1000 / fs.p95) : 0) + ' FPS\n' +
    'tier ' + tier + ' • draws ' + (rd.calls || 0) + ' • tris ' + _fmtTris(rd.triangles || 0) + '\n' +
    'geo ' + (mem.geometries || 0) + ' • tex ' + (mem.textures || 0) + ' • programs ' + progs + '\n' +
    'gpu ' + _gpu.short + (_gpu.weak ? ' (weak tier)' : '') + ' • panel ' + (perf.detectedHz || '?') + 'Hz (game target 120)';
}
function updateGovernor(rawDt) {
  // Sample every rAF callback (menu included) so the display refresh rate is
  // detected automatically — up to the 120 Hz target. requestAnimationFrame
  // already fires at the panel's refresh rate; we never force a rate the
  // hardware cannot sustain, the governor below only trades pixel
  // ratio/shadows for a *stable* frame rate.
  if (!(rawDt > 0) || rawDt > 0.25) { // ignore tab-switch / huge hitch samples
    perf.frames = 0; perf.elapsed = 0;
    if (state !== 'playing') perf.runTime = 0;
    return;
  }
  perf.frames++; perf.elapsed += rawDt;
  if (perf.elapsed < 1) return;
  const windowSec = perf.elapsed;
  const fps = perf.frames / windowSec;
  perf.frames = 0; perf.elapsed = 0;
  perf.fps = fps;
  if (fps >= 50) { // snap to a standard refresh rate when close (60/120/144/240…)
    const standards = [60, 75, 90, 120, 144, 165, 240, 360];
    let best = standards[0], bestDiff = Infinity;
    for (const hz of standards) { const d = Math.abs(hz - fps); if (d < bestDiff) { bestDiff = d; best = hz; } }
    perf.detectedHz = Math.min(120, bestDiff / fps <= 0.12 ? best : Math.round(fps));
  }
  if (state !== 'playing') { perf.runTime = 0; perf.goodWindows = 0; return; }
  perf.runTime += windowSec;
  if (perf.runTime < 2.5) return;                    // warm-up: load-in, first coins, etc.
  if (perf.cooldown > 0) { perf.cooldown--; return; } // at most one step / 2 s
  // Step down only below a stable-smooth floor (≈50 FPS at any refresh rate —
  // a high-refresh panel rendering a stable rate is left at full quality),
  // and back up after sustained headroom. Never forces 120 on hardware that can't.
  if (fps < 50 && perf.level < 4) {
    applyPerfLevel(perf.level + 1);
    perf.cooldown = 1; perf.goodWindows = 0;
  } else if (fps > 58) {
    perf.goodWindows++;
    if (perf.goodWindows >= 3 && perf.level > 0) {
      applyPerfLevel(perf.level - 1);
      perf.goodWindows = 0; perf.cooldown = 1;
    }
  } else perf.goodWindows = 0;
}

// ------------------------------------------------------------------ resize
let needsRender = true, frameCount = 0; // paused/game-over frames skip the GPU entirely
function onResize() {
  needsRender = true;
  const w = container.clientWidth || window.innerWidth;
  const h = container.clientHeight || window.innerHeight;
  renderer.setSize(w, h, false);
  const aspect = w / h;
  camera.aspect = aspect;
  camera.fov = aspect < 0.75 ? 74 : aspect < 1.1 ? 66 : aspect < 1.6 ? 58 : 52;
  camera.updateProjectionMatrix();
}
let _resizeTimer = null;
window.addEventListener('resize', () => { // trailing debounce: URL-bar animations must not realloc mid-play
  if (_resizeTimer) clearTimeout(_resizeTimer);
  _resizeTimer = setTimeout(onResize, 120);
});

// ------------------------------------------------------------------ animation (procedural)
function animateKing(dt, worldSpeed) {
  const g = king;
  const BY = KING_BODY_Y;
  G.animTime += dt * (state === 'menu' || state === 'loading' ? 0.55 : 1.1 + Math.sqrt(Math.max(0, worldSpeed)) * 1.05);
  const t = G.animTime;
  const jet = G.effects.jetpack > 0 && state === 'playing';
  const sliding = isSliding() && state === 'playing' && !jet;
  const airborne = !G.grounded && state === 'playing' && !jet;

  if (state === 'dying' || state === 'gameover') {
    g.body.rotation.x = damp(g.body.rotation.x, -1.18, 7, dt);       // crumples forward
    g.body.position.y = damp(g.body.position.y, BY - 0.46, 7, dt);
    g.head.rotation.x = damp(g.head.rotation.x, 0.3, 7, dt);
    g.head.rotation.y = damp(g.head.rotation.y, 0, 7, dt);
    g.armL.rotation.x = damp(g.armL.rotation.x, -2.0, 7, dt);
    g.armR.rotation.x = damp(g.armR.rotation.x, -1.3, 7, dt);
    g.armL.rotation.z = damp(g.armL.rotation.z, -0.5, 7, dt);
    g.armR.rotation.z = damp(g.armR.rotation.z, 0.5, 7, dt);
    g.elbowL.rotation.x = damp(g.elbowL.rotation.x, 0.5, 7, dt);
    g.elbowR.rotation.x = damp(g.elbowR.rotation.x, 0.3, 7, dt);
    g.legL.rotation.x = damp(g.legL.rotation.x, 0.3, 7, dt);
    g.legR.rotation.x = damp(g.legR.rotation.x, -0.25, 7, dt);
    g.kneeL.rotation.x = damp(g.kneeL.rotation.x, -0.5, 7, dt);
    g.kneeR.rotation.x = damp(g.kneeR.rotation.x, -0.25, 7, dt);
    return;
  }

  if (state === 'menu' || state === 'loading') {
    // Idle showcase: breathing, weight shift, relaxed arms, glancing around.
    const br = Math.sin(G.time * 1.7);
    if (g.eyeL && g.eyeR) { const bf = (G.time % 3.4) < 0.12 ? 0.18 : 1; g.eyeL.scale.y = g.eyeL.userData.baseScaleY * bf; g.eyeR.scale.y = g.eyeR.userData.baseScaleY * bf; }
    g.body.position.x = damp(g.body.position.x, Math.sin(G.time * 0.55) * 0.025, 6, dt); // weight shifts hip to hip
    g.body.rotation.y = damp(g.body.rotation.y, 0, 6, dt);
    g.body.rotation.x = damp(g.body.rotation.x, -0.03, 6, dt);
    g.body.rotation.z = damp(g.body.rotation.z, Math.sin(G.time * 0.55) * 0.02, 6, dt);
    g.body.position.y = damp(g.body.position.y, BY + br * 0.009, 8, dt);
    g.armL.rotation.x = damp(g.armL.rotation.x, -0.05 + br * 0.035, 6, dt);
    g.armR.rotation.x = damp(g.armR.rotation.x, -0.05 - br * 0.035, 6, dt);
    g.armL.rotation.z = damp(g.armL.rotation.z, -0.10, 6, dt);
    g.armR.rotation.z = damp(g.armR.rotation.z, 0.10, 6, dt);
    g.elbowL.rotation.x = damp(g.elbowL.rotation.x, 0.22 + br * 0.04, 6, dt);
    g.elbowR.rotation.x = damp(g.elbowR.rotation.x, 0.22 - br * 0.04, 6, dt);
    g.legL.rotation.x = damp(g.legL.rotation.x, 0.03, 6, dt);
    g.legR.rotation.x = damp(g.legR.rotation.x, -0.03, 6, dt);
    g.kneeL.rotation.x = damp(g.kneeL.rotation.x, -0.06, 6, dt);
    g.kneeR.rotation.x = damp(g.kneeR.rotation.x, -0.10 - Math.max(0, Math.sin(G.time * 2.3)) * 0.10, 6, dt); // casual foot tap
    g.head.rotation.x = damp(g.head.rotation.x, 0.02, 6, dt);
    g.head.rotation.y = damp(g.head.rotation.y, Math.sin(G.time * 0.45) * 0.15, 4, dt);
  } else if (jet) {
    g.body.rotation.x = damp(g.body.rotation.x, -0.06, 8, dt);
    g.body.position.y = damp(g.body.position.y, BY + 0.02, 8, dt);
    g.legL.rotation.x = damp(g.legL.rotation.x, 0.25, 10, dt);
    g.legR.rotation.x = damp(g.legR.rotation.x, -0.08, 10, dt);
    g.kneeL.rotation.x = damp(g.kneeL.rotation.x, -0.5, 10, dt);
    g.kneeR.rotation.x = damp(g.kneeR.rotation.x, -0.3, 10, dt);
    g.armL.rotation.x = damp(g.armL.rotation.x, -1.15, 10, dt); // hands up gripping straps
    g.armR.rotation.x = damp(g.armR.rotation.x, -1.15, 10, dt);
    g.armL.rotation.z = damp(g.armL.rotation.z, -0.18, 10, dt);
    g.armR.rotation.z = damp(g.armR.rotation.z, 0.18, 10, dt);
    g.elbowL.rotation.x = damp(g.elbowL.rotation.x, 0.55, 10, dt);
    g.elbowR.rotation.x = damp(g.elbowR.rotation.x, 0.55, 10, dt);
    g.head.rotation.x = damp(g.head.rotation.x, -0.08, 8, dt);
    g.head.rotation.y = damp(g.head.rotation.y, 0, 8, dt);
    // Deterministic flicker (time-based) so flame motion is identical at any Hz
    jetpack.flames.forEach((f, i) => {
      f.scale.y = 1.05 + 0.28 * Math.sin(t * 43 + i * 2.4) + 0.12 * Math.sin(t * 71 + i * 1.3);
      f.scale.x = f.scale.z = 0.95 + 0.14 * Math.sin(t * 37 + i * 1.7);
    });
  } else if (sliding) {
    // Low baseball slide: torso reclined back, one leg extended forward,
    // trailing knee bent, one arm planted back — head clears the 1.86 m banner.
    g.body.rotation.x = damp(g.body.rotation.x, 0.78, 14, dt);
    g.body.position.y = damp(g.body.position.y, BY - 0.34, 14, dt);
    g.legL.rotation.x = damp(g.legL.rotation.x, 1.18, 14, dt);
    g.kneeL.rotation.x = damp(g.kneeL.rotation.x, -0.12, 14, dt);
    g.legR.rotation.x = damp(g.legR.rotation.x, 0.32, 14, dt);
    g.kneeR.rotation.x = damp(g.kneeR.rotation.x, -1.15, 14, dt);
    g.armL.rotation.x = damp(g.armL.rotation.x, -0.55, 12, dt);
    g.elbowL.rotation.x = damp(g.elbowL.rotation.x, 0.25, 12, dt);
    g.armL.rotation.z = damp(g.armL.rotation.z, -0.28, 12, dt);
    g.armR.rotation.x = damp(g.armR.rotation.x, 0.45, 12, dt);
    g.elbowR.rotation.x = damp(g.elbowR.rotation.x, 0.5, 12, dt);
    g.armR.rotation.z = damp(g.armR.rotation.z, 0.20, 12, dt);
    g.head.rotation.x = damp(g.head.rotation.x, -0.60, 12, dt);
    g.head.rotation.y = damp(g.head.rotation.y, 0, 12, dt);
    if (Math.random() < dt * 18) burst(G.playerX + rand(-0.3, 0.3), 0.1, 0.6, 0xd9c9a3, 1, 1.2); // rate-independent: ~18 dust/s at any Hz
  } else if (airborne) {
    const rising = G.vy > 0;
    g.body.rotation.x = damp(g.body.rotation.x, rising ? -0.17 : 0.09, 10, dt);
    g.body.position.y = damp(g.body.position.y, BY + 0.03, 10, dt);
    g.legL.rotation.x = damp(g.legL.rotation.x, 0.82, 10, dt);   // lead leg tucked
    g.kneeL.rotation.x = damp(g.kneeL.rotation.x, -1.0, 10, dt);
    g.legR.rotation.x = damp(g.legR.rotation.x, -0.48, 10, dt);  // trail leg extended
    g.kneeR.rotation.x = damp(g.kneeR.rotation.x, -0.45, 10, dt);
    g.armL.rotation.x = damp(g.armL.rotation.x, -1.55, 10, dt);
    g.armR.rotation.x = damp(g.armR.rotation.x, -1.25, 10, dt);
    g.armL.rotation.z = damp(g.armL.rotation.z, -0.5, 10, dt);
    g.armR.rotation.z = damp(g.armR.rotation.z, 0.5, 10, dt);
    g.elbowL.rotation.x = damp(g.elbowL.rotation.x, 0.45, 10, dt);
    g.elbowR.rotation.x = damp(g.elbowR.rotation.x, 0.35, 10, dt);
    g.head.rotation.x = damp(g.head.rotation.x, -0.06, 10, dt);
    g.head.rotation.y = damp(g.head.rotation.y, 0, 10, dt);
  } else if (G.landTimer > 0 && state === 'playing') {
    // Landing absorption for ~0.22 s: knees bend, torso pitches forward, arms counter-swing.
    const onBoard = G.boardActive;
    g.body.rotation.x = damp(g.body.rotation.x, -0.36, 16, dt);
    g.body.position.y = damp(g.body.position.y, BY - 0.10, 16, dt);
    g.legL.rotation.x = damp(g.legL.rotation.x, onBoard ? 0.25 : 0.42, 16, dt);
    g.legR.rotation.x = damp(g.legR.rotation.x, onBoard ? -0.15 : -0.35, 16, dt);
    g.kneeL.rotation.x = damp(g.kneeL.rotation.x, onBoard ? -0.35 : -0.85, 16, dt);
    g.kneeR.rotation.x = damp(g.kneeR.rotation.x, onBoard ? -0.3 : -0.6, 16, dt);
    g.armL.rotation.x = damp(g.armL.rotation.x, 0.4, 14, dt);
    g.armR.rotation.x = damp(g.armR.rotation.x, -0.25, 14, dt);
    g.armL.rotation.z = damp(g.armL.rotation.z, -0.25, 14, dt);
    g.armR.rotation.z = damp(g.armR.rotation.z, 0.25, 14, dt);
    g.elbowL.rotation.x = damp(g.elbowL.rotation.x, 0.35, 14, dt);
    g.elbowR.rotation.x = damp(g.elbowR.rotation.x, 0.35, 14, dt);
    g.head.rotation.x = damp(g.head.rotation.x, 0.12, 14, dt);
    g.head.rotation.y = damp(g.head.rotation.y, 0, 14, dt);
  } else {
    // running — opposite arm/leg swing, knee lift on the swing-through, elbows held bent
    const ph = t * 2, s = Math.sin(ph);
    g.body.rotation.x = damp(g.body.rotation.x, -0.14, 10, dt);
    g.body.position.y = damp(g.body.position.y, BY + Math.abs(Math.sin(ph)) * 0.045 - 0.012, 20, dt);
    if (G.boardActive && state === 'playing') {
      g.body.rotation.x = damp(g.body.rotation.x, -0.05, 10, dt);
      g.body.position.y = damp(g.body.position.y, BY + 0.16 + Math.sin(G.time * 9) * 0.02, 12, dt); // feet ride the board
      g.legL.rotation.x = damp(g.legL.rotation.x, 0.18, 10, dt);
      g.legR.rotation.x = damp(g.legR.rotation.x, -0.18, 10, dt);
      g.kneeL.rotation.x = damp(g.kneeL.rotation.x, -0.14, 10, dt);
      g.kneeR.rotation.x = damp(g.kneeR.rotation.x, -0.20, 10, dt);
      g.armL.rotation.x = damp(g.armL.rotation.x, Math.sin(t) * 0.22 - 0.1, 8, dt);
      g.armR.rotation.x = damp(g.armR.rotation.x, -Math.sin(t) * 0.22 - 0.1, 8, dt);
      g.armL.rotation.z = damp(g.armL.rotation.z, -0.38, 8, dt);
      g.armR.rotation.z = damp(g.armR.rotation.z, 0.38, 8, dt);
      g.elbowL.rotation.x = damp(g.elbowL.rotation.x, 0.3, 8, dt);
      g.elbowR.rotation.x = damp(g.elbowR.rotation.x, 0.3, 8, dt);
    } else {
      const amp = state === 'playing' ? 0.95 : 0.6;
      g.body.rotation.y = damp(g.body.rotation.y, Math.sin(ph) * 0.05, 8, dt); // shoulders counter-turn against the hips
      if (g.eyeL && g.eyeR) { g.eyeL.scale.y = g.eyeL.userData.baseScaleY; g.eyeR.scale.y = g.eyeR.userData.baseScaleY; }
      g.legL.rotation.x = s * amp;
      g.legR.rotation.x = -s * amp;
      g.kneeL.rotation.x = -0.28 - 0.9 * Math.max(0, Math.sin(ph + 0.7));
      g.kneeR.rotation.x = -0.28 - 0.9 * Math.max(0, Math.sin(ph + Math.PI + 0.7));
      g.armL.rotation.x = -s * amp * 0.82 - 0.06;
      g.armR.rotation.x = s * amp * 0.82 - 0.06;
      g.armL.rotation.z = damp(g.armL.rotation.z, -0.10, 10, dt);
      g.armR.rotation.z = damp(g.armR.rotation.z, 0.10, 10, dt);
      g.elbowL.rotation.x = 0.95 + 0.22 * Math.max(0, s);
      g.elbowR.rotation.x = 0.95 + 0.22 * Math.max(0, -s);
    }
    g.head.rotation.x = damp(g.head.rotation.x, -0.02 + Math.sin(ph * 2) * 0.025, 10, dt);
    g.head.rotation.y = damp(g.head.rotation.y, 0, 10, dt);
  }
  // lane-change lean (playing only — idle sets its own gentle sway above)
  if (state === 'playing') {
    g.body.rotation.z = damp(g.body.rotation.z, clamp((LANE_X[G.lane] - G.playerX) * 0.16, -0.3, 0.3), 10, dt);
    const running = G.grounded && !jet && !sliding && G.landTimer <= 0;
    const turnYaw = clamp((LANE_X[G.lane] - G.playerX) * 0.14, -0.22, 0.22); // turns into the lane change
    const yawTarget = ((running && !G.boardActive) ? Math.sin(G.animTime * 2) * 0.05 : 0) + turnYaw;
    g.body.rotation.y = damp(g.body.rotation.y, yawTarget, 10, dt);
  }
  // shield bubble pulse / temple aura spin (unchanged power-up FX)
  if (shieldBubble.visible) {
    shieldBubble.userData.rim.rotation.z += dt * 1.4;
    const sc = 1 + Math.sin(G.time * 5) * 0.03; shieldBubble.scale.set(sc, sc, sc);
  }
  if (templeAura.visible) {
    templeAura.userData.r1.rotation.z += dt * 2.4;
    templeAura.userData.r2.rotation.z -= dt * 3.1;
    templeAura.userData.halo.material.opacity = 0.08 + Math.sin(G.time * 6) * 0.035;
    templeAura.userData.light.intensity = 20 + Math.sin(G.time * 7) * 5;
  }
  // hoverboard hover bob
  if (hoverboardMesh.visible) hoverboardMesh.position.y = 0.16 + Math.sin(G.time * 9) * 0.035;
}

// ------------------------------------------------------------------ update loop
let windTimer = 0;
function updatePlaying(dt) {
  // timers
  for (const k of EFFECT_KEYS) {
    if (G.effects[k] > 0) {
      G.effects[k] -= dt;
      if (G.effects[k] <= 0) {
        G.effects[k] = 0;
        if (k === 'jetpack') { jetpack.group.visible = false; toast('🚀 Jetpack landed!', 1200); }
        if (k === 'shield') { shieldBubble.visible = false; toast('🛡️ Shield faded', 1200); }
        if (k === 'magnet') toast('🧲 Magnet off', 1000);
        if (k === 'sneakers') toast('👟 Super Jump ended', 1000);
        if (k === 'multiplier') toast('✖️2 ended', 1000);
      }
    }
  }
  if (G.graceTimer > 0) G.graceTimer -= dt;
  if (G.slideTimer > 0) G.slideTimer -= dt;
  if (G.landTimer > 0) G.landTimer -= dt;
  windTimer -= dt;
  if (windTimer <= 0) { windTimer = 0.25; try { audio.setWind(clamp((effSpeed() - 7) / 20, 0, 1)); } catch (e) {} }
  if (G.boardActive) {
    if (G.boardCooldownUntil && Date.now() >= G.boardCooldownUntil) {
      G.boardCooldownUntil = 0;
      if (profile.data.store) { profile.data.store.hoverboardCooldownUntil = 0; profile.save(); }
    }
    G.boardTimer -= dt;
    if (G.boardTimer <= 0) {
      endBoardUse();
      toast('🛹 Hoverboard expired — recharging 20s', 1400);
    }
  }
  if (G.templeInvincible > 0) {
    G.templeInvincible -= dt;
    const remain = Math.max(0, G.templeInvincible);
    $('temple-bar-fill').style.width = (remain / 10 * 100) + '%';
    $('temple-time').textContent = remain.toFixed(1) + 's';
    if (G.templeInvincible <= 0) { stopTempleEvent(true); toast('🔱 Blessing ended — take care!', 1600); }
  }

  // speed + distance + score
  G.speed = Math.min(MAX_SPEED, G.speed + dt * 0.16);
  const sp = effSpeed();
  G.distance += sp * dt;
  const mult = G.effects.multiplier > 0 ? 2 : 1;
  G.score += sp * dt * mult;

  // lane movement
  const targetX = LANE_X[G.lane];
  G.playerX = damp(G.playerX, targetX, 11, dt);

  // vertical physics / jetpack
  const jet = G.effects.jetpack > 0;
  if (jet) {
    G.playerY = damp(G.playerY, 5.7 + Math.sin(G.time * 2.2) * 0.22, 3.2, dt);
    G.vy = 0; G.grounded = false;
  } else if (!G.grounded) {
    G.vy -= 26 * dt;
    G.playerY += G.vy * dt;
    if (G.playerY <= 0) {
      G.playerY = 0; G.vy = 0; G.grounded = true;
      G.landTimer = 0.22; // landing crouch (unless slam-sliding, which takes pose priority)
      burst(G.playerX, 0.12, 0.2, 0xd9c9a3, 4, 1.4);
    }
  }
  king.group.position.set(G.playerX, G.playerY, 0);
  if (king.contactShadow) {
    const hgt = clamp(G.playerY, 0, 6);
    king.contactShadow.material.opacity = 0.9 / (1 + hgt * 0.7);
    const csz = 1 + hgt * 0.08;
    king.contactShadow.scale.set(csz, csz * 1.7, 1);
  }

  // spawning by distance
  if (G.distance >= G.nextObstacleAt) spawnRow();
  if (G.distance >= G.nextCoinAt) {
    const arc = Math.random() < 0.25;
    spawnCoinLine(Math.floor(rand(0, 3)), SPAWN_Z, Math.floor(rand(5, 9)), 0.95, arc);
    G.nextCoinAt = G.distance + rand(14, 26);
  }
  if (G.distance >= G.nextPowerAt) {
    const freeLanes = [0, 1, 2].filter(l => !obstacles.some(o => o.lane === l && o.mesh.position.z < -110 && !o.smashed));
    spawnPowerup(freeLanes.length ? pick(freeLanes) : 1, SPAWN_Z - 4);
    G.nextPowerAt = G.distance + rand(230, 400);
  }
  if (jet && G.distance >= G.nextSkyCoinAt) {
    spawnCoinLine(G.lane, SPAWN_Z, 7, 6.55);
    G.nextSkyCoinAt = G.distance + 16;
  }

  // celestial sky appearance begins well before the Mandir (cinematic only)
  if (!G.skyTempleActive && !G.skyAnnounced && G.distance >= G.nextTempleAt - SKY_TEMPLE_LEAD) {
    G.skyTempleActive = true; G.skyTempleAt = G.nextTempleAt; G.skyAnnounced = true;
    toast('🔱 The Someshwarnath Mandir graces the sky…', 2800);
  } else if (!G.skyTempleActive && G.skyAnnounced && G.distance >= G.nextTempleAt - SKY_TEMPLE_LEAD && G.distance < G.nextTempleAt) {
    G.skyTempleActive = true; G.skyTempleAt = G.nextTempleAt; // repeat visits after the first loop
  }
  updateSkyTemple(dt);

  // temple scheduling: geometry appears ahead; event fires exactly as player reaches it
  if (!G.templeActive && G.distance >= G.nextTempleAt - 112) {
    G.templeActive = true; G.templeTriggeredHere = false;
    temple.visible = true;
    temple.position.set(0, 0, SPAWN_Z - 6);
  }
  if (G.templeActive) {
    temple.position.z += sp * dt;
    if (!G.templeTriggeredHere && temple.position.z >= -2) {
      G.templeTriggeredHere = true;
      if (!G.templeTriggeredThisRun) triggerTempleEvent();
    }
    if (temple.position.z > 38) {
      G.templeActive = false; temple.visible = false;
      G.nextTempleAt += TEMPLE_REPEAT_EVERY;
    }
  }

  updateLandmarks(dt, sp);
  environment.update(dt, sp, G.templeActive ? temple.position.z : null, landmarks.school.active ? landmarks.school.group.position.z : null, landmarks.temple.active ? landmarks.temple.group.position.z : null);

  // obstacles
  for (let i = obstacles.length - 1; i >= 0; i--) {
    const o = obstacles[i];
    o.mesh.position.z += (sp + o.extra) * dt;
    if (o.smashed) {
      o.smashT += dt;
      const dir = o.mesh.position.x >= G.playerX ? 1 : -1;
      o.mesh.position.x += dir * dt * 7;
      o.mesh.position.y = Math.abs(Math.sin(o.smashT * 7)) * 0.8 * Math.max(0, 1 - o.smashT);
      o.mesh.rotation.z += dt * 5 * dir;
      o.mesh.rotation.x -= dt * 2.5;
      if (o.smashT > 0.85) o.mesh.position.y = -3;
    } else {
      checkObstacleCollision(o);
      if (state !== 'playing') break;
    }
    if (o.mesh.position.z > 16) {
      if (o.kind === 'low') lowPool.release(o.mesh);
      else if (o.kind === 'overhead') overPool.release(o.mesh);
      else vehiclePools[o.kind].release(o.mesh);
      obstacles.splice(i, 1);
    }
  }
  if (state !== 'playing') return;

  // coins
  const magnet = G.effects.magnet > 0;
  for (let i = coins.length - 1; i >= 0; i--) {
    const c = coins[i];
    c.mesh.position.z += sp * dt;
    c.mesh.rotation.y += dt * 4.2;
    if (magnet && c.mesh.position.z > -10 && c.mesh.position.z < 2 && Math.abs(c.mesh.position.y - (G.playerY + 1.1)) < 4) {
      c.mesh.position.x = damp(c.mesh.position.x, G.playerX, 9, dt);
      c.mesh.position.y = damp(c.mesh.position.y, G.playerY + 1.1, 9, dt);
    }
    const nearZ = c.mesh.position.z > -0.8 && c.mesh.position.z < 0.9;
    const nearX = Math.abs(c.mesh.position.x - G.playerX) < 0.92;
    const nearY = Math.abs(c.mesh.position.y - (G.playerY + 1.1)) < 1.35;
    if (nearZ && nearX && nearY) {
      const val = G.effects.multiplier > 0 ? 2 : 1;
      G.coinsRun += val; G.score += 10 * val;
      G.coinPop = 1;
      burst(c.mesh.position.x, c.mesh.position.y, 0, 0xffd23e, 3, 1.6);
      coinPool.release(c.mesh); coins.splice(i, 1);
      continue;
    }
    if (c.mesh.position.z > 14) { coinPool.release(c.mesh); coins.splice(i, 1); }
  }

  // power-ups
  for (let i = powerups.length - 1; i >= 0; i--) {
    const p = powerups[i];
    p.mesh.position.z += sp * dt;
    p.mesh.position.y = 1.25 + Math.sin(G.time * 3 + p.phase) * 0.14;
    p.mesh.rotation.y = Math.sin(G.time * 1.8 + p.phase) * 0.35;
    if (p.mesh.userData.halo) { p.mesh.userData.halo.rotation.z += dt * 2; }
    const nearZ = p.mesh.position.z > -0.9 && p.mesh.position.z < 1.0;
    const nearX = Math.abs(p.mesh.position.x - G.playerX) < 1.05;
    const nearY = Math.abs(p.mesh.position.y - (G.playerY + 1.1)) < 1.6;
    if (nearZ && nearX && nearY) {
      collectPowerup(p);
      powerPools[p.type].release(p.mesh); powerups.splice(i, 1);
      continue;
    }
    if (p.mesh.position.z > 14) { powerPools[p.type].release(p.mesh); powerups.splice(i, 1); }
  }

  // live checkpoint: progress survives a refresh / Home / restart mid-run
  G.checkpointTimer -= dt;
  if (G.checkpointTimer <= 0) { G.checkpointTimer = 1.5; checkpointLive(); }

  // HUD numbers — only touch the DOM (and locale-format) when the integer changes
  const si = Math.floor(G.score), di = Math.floor(G.distance);
  if (si !== hudCache.score) { $('hud-score').textContent = fmt(si); hudCache.score = si; }
  if (di !== hudCache.dist) { $('hud-distance').textContent = fmt(di) + ' m'; hudCache.dist = di; }
  if (G.coinsRun !== hudCache.coins) { $('hud-coins').textContent = fmt(G.coinsRun); hudCache.coins = G.coinsRun; }
  syncChips(dt);
}

function updateCamera(dt) {
  let tx, ty, tz, lx, ly, lz;
  if (state === 'menu' || state === 'loading') {
    const a = Math.sin(G.time * 0.22) * 0.65;
    tx = Math.sin(a) * 4.6; ty = 1.85 + Math.sin(G.time * 0.4) * 0.22; tz = Math.cos(a) * -4.8 - 0.4;
    lx = 0; ly = 1.15; lz = 0;
  } else if (state === 'dying' || state === 'gameover') {
    tx = G.playerX * 0.5; ty = 3.8; tz = 6.8; lx = G.playerX; ly = 0.8; lz = -3;
  } else {
    const jet = G.effects.jetpack > 0;
    // Aspect-aware framing: portrait phones pull the camera in so KING
    // fills a similar share of the screen as on desktop (vertical FOV is
    // larger in portrait, which otherwise shrinks him).
    const aspectPull = camera.aspect < 0.8 ? -1.05 : camera.aspect < 1.2 ? -0.45 : 0;
    tx = G.playerX * 0.55;
    ty = jet ? 8.4 : 4.45 + aspectPull * 0.35 + G.playerY * 0.3;
    tz = jet ? 9.2 : 6.7 + aspectPull;
    lx = G.playerX * 0.82; ly = (jet ? 6.2 : 1.35 + G.playerY * 0.6); lz = -9;
    // gentle cinematic lift toward the celestial Mandir while it graces the sky
    const sv = G.skyTempleVis || 0;
    if (sv > 0.01) { const k = jet ? 0.35 : 1; lx += 1.15 * sv * k; ly += 1.05 * sv * k; ty += 0.18 * sv * k; }
  }
  const k = state === 'menu' ? 2.2 : 5.2;
  camera.position.x = damp(camera.position.x, tx, k, dt);
  camera.position.y = damp(camera.position.y, ty, k, dt);
  camera.position.z = damp(camera.position.z, tz, k, dt);
  // tiny idle sway + crash shake
  let sx = 0, sy = 0;
  if (state === 'playing') { sx = Math.sin(G.time * 0.9) * 0.06; sy = Math.cos(G.time * 1.3) * 0.04; }
  if (G.shake > 0.01) {
    // Time-based pseudo-noise (same shake character at 30–120 Hz, no per-frame RNG)
    sx += (Math.sin(G.time * 91.7) + Math.sin(G.time * 47.3) * 0.6) * G.shake * 0.16;
    sy += (Math.sin(G.time * 83.1 + 2.0) + Math.cos(G.time * 53.9) * 0.6) * G.shake * 0.14;
    G.shake = Math.max(0, G.shake - dt * 1.6);
  }
  camera.lookAt(lx + sx, ly + sy, lz);
  if (state === 'playing') camera.rotateZ(Math.sin(G.time * 0.8) * 0.006); // a camera held by someone, never quite still
}

// ------------------------------------------------------------------ main loop
let lastNow = performance.now();
let simAcc = 0; // fixed-step accumulator (see SIM_STEP)
let useSetAnimationLoop = false; // renderer.setAnimationLoop when available (XR-friendly, vsync-aligned)
function animate(now) {
  if (!useSetAnimationLoop) requestAnimationFrame(animate);
  const rawDt = (now - lastNow) / 1000;
  let dt = Math.min(SIM_MAX_FRAME, rawDt); // render/animation delta (clamped anti-spiral)
  lastNow = now;
  frameCount++;
  if (rawDt > 0 && rawDt < 0.25) pushFrameMs(rawDt * 1000);
  updatePerfPanel(rawDt > 0 && rawDt < 1 ? rawDt : 0);
  updateGovernor(rawDt);
  if (state === 'paused') {
    if (needsRender) { renderer.render(scene, camera); needsRender = false; }
    return;
  }
  if (state === 'gameover') {
    // Frozen scene behind the panel: keep the camera settling, but only
    // actually draw ~once a second (or immediately after a resize).
    updateCamera(dt);
    if (needsRender || frameCount % 60 === 0) { renderer.render(scene, camera); needsRender = false; }
    return;
  }
  if (typeof document !== 'undefined' && document.hidden) return; // never render an invisible tab
  G.time += dt;

  if (state === 'playing') {
    // Fixed-step simulation: advance gameplay in exact 1/120 s ticks fed by
    // the real frame delta, so physics/timers/collisions are identical at
    // 30, 60 and 120 FPS (one tick per frame on a 120 Hz panel, several
    // ticks on slower panels). Excess time beyond the step cap is dropped
    // instead of spiralling (standard anti-spiral guard).
    simAcc += dt;
    let steps = 0;
    while (simAcc >= SIM_STEP && steps < SIM_MAX_STEPS && state === 'playing') {
      updatePlaying(SIM_STEP);
      simAcc -= SIM_STEP;
      steps++;
    }
    if (state !== 'playing' || steps >= SIM_MAX_STEPS) simAcc = 0;
  } else if (state === 'dying') {
    G.dieTimer -= dt;
    const sp = effSpeed() * 0.25;
    updateLandmarks(dt, sp);
  environment.update(dt, sp, G.templeActive ? temple.position.z : null, landmarks.school.active ? landmarks.school.group.position.z : null, landmarks.temple.active ? landmarks.temple.group.position.z : null);
    if (G.templeActive) temple.position.z += sp * dt;
    updateSkyTemple(dt); // divine vision dissolves as the run ends
  } else if (state === 'menu' || state === 'loading') {
    environment.update(dt, 0.35, null); // near-still showcase backdrop: KING idles in the menu
    environment.arch.visible = false; // the arch passes overhead at run start, not through the menu camera
    king.group.position.set(0, 0, 0);
  }

  const worldSpeed = state === 'playing' ? effSpeed() : (state === 'dying' ? effSpeed() * 0.25 : 0.35);
  animateKing(dt, worldSpeed);
  updateParticles(dt);
  updateDust(dt, worldSpeed);
  updateCamera(dt);
  renderer.render(scene, camera);
  needsRender = false;
}

// ------------------------------------------------------------------ boot
async function boot() {
  const setLoad = (pct, txt) => { $('load-fill').style.width = pct + '%'; if (txt) $('load-text').textContent = txt; };
  try {
    const loc = (typeof window !== 'undefined' && window.location) ? window.location : location;
    if (new URLSearchParams(loc.search || '').get('perf') === '1') profile.setSetting('perfPanel', true);
  } catch (e) {}
  wireUI();
  applyQuality();
  onResize();
  setLoad(25, 'Waking up KING…');
  await raf();
  audio.init().catch(() => {}); // probes local mp3s, then YouTube embed, then synth fallback
  setLoad(55, 'Building Areraj main road…');
  await raf();
  environment.reset();
  setLoad(80, 'Placing Someshwarnath Mandir…');
  await raf();
  resetRun();
  scene.traverse(o => { if (o.isMesh && o.material && o.material.envMapIntensity !== undefined) o.material.envMapIntensity = Math.min(o.material.envMapIntensity, 0.85); });
  setLoad(100, 'Ready!');
  refreshProfileUI();
  await raf();
  state = 'menu';
  show('loading', false);
  show('menu', true);
  // Precompile every shader once up front so the first reveal/vehicle swap
  // never hitches on a cold program compile.
  if (typeof renderer.compile === 'function') { try { renderer.compile(scene, camera); } catch (e) { /* first-frame compile remains as fallback */ } }
  if (typeof renderer.setAnimationLoop === 'function') { useSetAnimationLoop = true; renderer.setAnimationLoop(animate); }
  else requestAnimationFrame(animate);
  // debug/testing handle (no cheat features exposed in UI)
  window.__ARERAJ__ = { get state() { return state; }, G, profile, audio, startRun, activateBoard, triggerTempleEvent, doJump, doSlide, moveLane, temple, obstacles, coins, powerups, perf, king, skyTemple, simStep: SIM_STEP, landmarks, environment, boardCooldownLeft, hoverboardCount, buyHoverboardItem, gpu: _gpu.str, gpuShort: _gpu.short, weakGPU: _gpu.weak, updateGovernor, applyPerfLevel };
}
boot().catch(err => {
  console.error(err);
  $('load-text').textContent = '⚠️ Failed to load: ' + err.message + ' — please reload.';
});
