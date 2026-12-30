# KING RUNNER — Three.js Migration Plan & Audit

This document records the migration process for the existing game (Steps 1–2 of the
migration brief), the architecture that resulted, and how each requirement is met.
The game was already a genuine Three.js endless runner, so the migration **preserves**
the working systems and only adapts/replaces what the brief actually required —
no blind rewrite.

## Step 1 — Audit of the existing source (before this pass)

| File | Size | Role |
|---|---|---|
| `index.html` | 249 lines | All screens (loading, menu, HUD, pause, game over, settings, how-to, about, reset) + import map |
| `style.css` | 159 lines | Mobile-first portrait UI, safe areas, film vignette |
| `src/main.js` | ~1,420 lines | Engine: renderer/camera/lights, fixed-step loop, pools, spawning, collisions, power-ups, hoverboard, temple event + sky reveal, KING animation, input (touch + keyboard), HUD, adaptive governor |
| `src/models.js` | ~930 lines | Procedural models: KING, vehicles, barriers, coin, power-ups, ground Mandir, celestial sky Mandir, attachments; shared geometry/material caches, procedural canvas surfaces |
| `src/environment.js` | ~380 lines | 9 recycling Areraj road segments, start arch, clouds, facade textures, temple-zone clearing |
| `src/audioManager.js` | ~350 lines | MP3 probe → YouTube embed → labelled synth; independent saved volumes, ducking, speed-wind bed |
| `src/profile.js` | 90 lines | Guest ID + localStorage persistence (coins/score/distance/settings), reset |
| `lib/three.module.min.js` | vendored | Three.js **r160** (ES module build) + MIT licence |

**Engine verdict:** rendering was already 100% Three.js/WebGL (`WebGLRenderer`,
`requestAnimationFrame`, delta-time, fixed 1/120 s simulation steps). There was no
2D/Canvas rendering system to replace — the "migration" therefore became a
verification + gap-closing pass, not a re-platforming.

## Step 2 — Migration plan: preserve / adapt / replace

### Preserved unchanged (already Three.js-native and working)
- **Gameplay core** (`src/main.js`): 3-lane endless running, speed curve, jump/slide
  physics, lane movement, distance/score/coin tracking, spawning, collisions with
  measured vehicle/barrier dimensions, game-over/restart, checkpoint banking.
  Endless-only is the game's original identity (no levels by design; progression =
  speed ramp + repeating Areraj blocks + temple every 850 m after the first at 320 m).
- **KING** (`buildKing` in `src/models.js`): realistic-proportion human hero with
  articulated shoulders/elbows/hips/knees; run/jump/landing/slide/idle/crash/
  jetpack/hoverboard animations driven by `animateKing`, now including lane-change
  turn yaw. (Godzilla was fully removed in an earlier migration step; grep-verified.)
- **Someshwarnath Mandir square**: ground complex at its real route position
  (pink shrines, twin golden domes, pond/ghats, torana arch, market stalls from the
  owner's photos) triggering the exact 10 s blessing event, **plus** the celestial
  sky appearance (floating replica, god rays, halo, clouds, golden motes) that
  reveals during the approach and dissolves after passing.
- **Environment**: recycling segments, procedural asphalt/grass/concrete/leaf/bark
  canvas surfaces at real-world scale, gradient sky dome + PMREM image-based light,
  Champaran ridge backdrop, distance fog, warm low sun with shadows, dust motes.
- **Power-ups/hoverboard/audio/saves/UI**: jetpack, magnet, shield, super jump,
  multiplier, hoverboard (pool-based), audio chain with independent saved volumes,
  guest persistence — all unchanged.
- **Performance**: object pools for vehicles/barriers/coins/power-ups/particles,
  shared geometry/material caches, frozen local matrices, segment culling,
  render-skip while paused/game-over, refresh-aware governor (detects panel Hz,
  caps at the 120 FPS target, never forces rates hardware can't sustain).

### Adapted in this pass
- **Graphics quality tiers**: Settings now offers **Auto / High / Medium / Low**
  (was Auto/High/Low). Medium = 1.5 pixel-ratio cap + 1024 shadows + PCF; the
  adaptive governor steps resolution/shadows around whichever tier is chosen.
- **InstancedMesh dressing**: kerb stones per road segment are now a single
  `InstancedMesh` per segment (1 draw call) instead of individual meshes;
  all other repeats already shared geometries/materials.
- **Title branding**: title screen is now **KING RUNNER** with the game keeping its
  Areraj Runner identity in the tagline, loading screen, and document title.
- **Load-error watchdog**: if the module bundle can't start within 9 s, the loading
  screen says so instead of spinning forever (asset-loading error handling).

### Replaced (earlier migration steps, for the record)
- The original creature character → KING (human) with a fitted collision box.
- Flat-colour/candy materials → procedural canvas scans + clearcoat paint + PMREM sky.
- Per-frame variable-step gameplay → fixed 1/120 s simulation steps fed by real
  frame delta (identical behaviour at 30/60/120 FPS).

### Explicitly not done (and why)
- **No Three.js version bump / addons**: the vendored r160 build keeps the project
  dependency-free and offline-safe for Cloudflare Pages. Nothing in the game needs
  r182-only APIs; bloom-style effects are faked with additive materials/sprites.
- **No external model/texture downloads**: every asset is procedural original art
  (owner's photos informed the Mandir/road design). No paid APIs, no backend.

## Architecture (final)

```
index.html ── import map ──> lib/three.module.min.js (Three.js r160, vendored)
     │
     ├─ src/main.js        renderer, camera, lights, loop (rAF + fixed 1/120 s steps),
     │                     pools, spawning, collisions, power-ups, temple events,
     │                     KING animation, input, HUD, quality governor
     ├─ src/models.js      KING + vehicles + barriers + coin + power-ups + both
     │                     Mandirs; geometry/material caches; canvas surfaces
     ├─ src/environment.js recycling Areraj segments, arch, clouds, facades
     ├─ src/audioManager.js local MP3 → YouTube embed → synth; volumes; wind bed
     └─ src/profile.js      guest ID + localStorage saves/settings/reset
```

## Verification (Steps 6–8)

Run headlessly in this sandbox (no GPU browser available — screenshots need a real
device, see README caveats):

- Syntax check on all modules; static DOM-id cross-check (JS ↔ HTML).
- Real-Three.js model suite: KING parts/proportions, vehicle dimension & frozen-matrix
  checks, barriers/coin/power-ups, ground Mandir (122 meshes, pond right), celestial
  sky Mandir (67 meshes, dedicated fade materials), environment build/update/recycle.
- KING pose measurements: standing height/feet, slide clearance vs the 1.86 m banner,
  landing/jump/hoverboard grounding.
- Full-game jsdom runtime suite with a stubbed renderer: boot → menu → PLAY, lane/
  jump/land/slide, hoverboard, pause/resume, quality governor (step-down at 30 FPS,
  step-up at 120 FPS), sky-Mandir reveal, ground-temple event (exactly 10.0 s
  invincibility, expiry, audio stop), checkpoint saving, collision → Game Over banking.
- HTTP smoke test: all assets 200; missing optional `audio/*.mp3` correctly falls back.

Frame-rate honesty: the governor targets **up to 120 FPS** on capable 120 Hz hardware
and steps down automatically (pixel ratio → shadow size → shadows off) on weaker
devices. No fixed FPS is promised on unsupported hardware.
