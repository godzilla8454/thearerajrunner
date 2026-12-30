# KING RUNNER — Android Performance Audit (Phase 1) + Repair Log

Device under test (owner-reported): **Motorola Moto E13** — Unisoc T606 (2×A75 + 6×A55),
**Mali-G57** GPU, Android Chrome, 60 Hz panel. Desktop Chrome runs fine; Android does not.
This document records the audit **before** code changes (measured where the sandbox allows,
honestly labelled where it does not), then the repairs applied for Phases 2–8.

## Method & honesty limits

- Headless counts were measured with the real vendored Three.js (Node): scene objects,
  triangles, texture/material inventory, build timings. The sandbox has **no GPU browser**,
  so no physical FPS/frame-time numbers for the Moto E13 could be captured here — those must
  be read on-device with the in-game 📊 monitor (`?perf=1`). Build timings on this desktop
  CPU are relative indicators only, not E13 timings.
- Code-path audit: main loop, `animateKing`, pools, input handlers, audio init, resize path.

## Findings (ranked by impact on Mali-G57-class hardware)

### 1. GPU load is misjudged for weak Mali GPUs — the #1 cause of low FPS
- The Auto tier chose its starting preset from UA/screen/deviceMemory/cores only
  (`isLowEnd()`). A Mali-G57 phone can report 8 cores and several GB of RAM and be
  classified "normal", starting at pixel-ratio cap 2.0 with 2048 PCFSoft shadows.
- Even when classified low-end, the starting point (PR 1.35, 1024 PCF shadows) plus
  **MeshStandardMaterial PBR on everything** (~44 materials, PMREM environment speculars)
  and a 52×52 m shadow-casting volume is heavy fill-rate + vertex work for a single-core-class
  Mali-G57. The governor *does* step down by measured FPS, but only during play, only
  every ~2 s, after a 2.5 s warm-up — so the first seconds (and the whole menu showcase)
  run at full cost and feel choppy.
- **Measured scene cost (after the previous optimization pass):** 302 objects / ≈26.9k
  triangles across 9 road segments; **237 segment meshes sit within fog range** (i.e. are
  drawn). Buildings were still 3–4 individual meshes each with *unique* `BoxGeometry`s
  (≈34 extra draws + shadow draws in range) — the largest remaining draw-call block.

### 2. Touch latency is structural (not just slow frames)
- Swipes fired on **`pointerup`** — the action executed only when the finger lifted, adding
  the full swipe duration (~100–200 ms perceived delay) before KING reacts.
- No pointer-id tracking: a second finger touching mid-swipe overwrote the gesture start.
  No `pointercancel` handling (OS interruption left stale state).

### 3. Boot pays for audio/video infrastructure before the first tap
- `audio.init()` probed local MP3s **and created two YouTube iframe players at boot** —
  network requests (`iframe_api`) and iframe main-thread work on a weak CPU, before any
  user gesture (autoplay is blocked anyway, so this work bought nothing at load time).

### 4. Resize churn on Android Chrome
- Every URL-bar show/hide fires `resize` → immediate canvas reallocations during play.

### 5. What is **not** a problem (evidence, so nobody "fixes" these blindly)
- **Textures:** 17 unique canvas textures, ≈5 MB GPU memory (12× 256², signs 512×208,
  arch 1024×144). Textures are not the bottleneck.
- **Physics:** fixed 1/120 s simulation steps fed by real delta-time; excess time is
  dropped (brief slow-down) instead of spiralling — movement is already refresh-rate
  independent, and KING's animation is rotation-damping with no per-frame allocations
  (grep-verified: no `new THREE.Vector*`/`clone()` in the hot loop).
- **Memory/GC:** vehicles/barriers/coins/power-ups/particles are pooled; segment meshes
  are prebuilt once and recycled by translation — no rebuild churn, no leak path found.
- **Loading:** all assets are procedural (zero downloads besides the ~600 KB Three.js
  module and the audio probes above); boot build phases already yield between steps.

## Repairs applied (Phases 2–7)

| # | Fix | Where |
|---|---|---|
| 1 | **Real GPU detection** via `WEBGL_debug_renderer_info` (true renderer string). Weak GPUs (Mali-G3x/G5x entry, Adreno ≤6xx entry, old PowerVR/GE) start Auto at PR cap 1.0 + 512 shadows + no antialias, then the governor steps *up* if headroom is real. Manual Low: PR 1.1 / 512 shadows. Governor level ≥3 also drops shadows to 512. | `src/main.js` |
| 2 | **Instanced buildings**: walls (per facade material), roofs, AC units, tanks are now collected per segment/side and emitted as `InstancedMesh` (unit-box scaled = identical UVs to the old unique boxes, identical seeded layout). Temple-side hiding preserved (per-side groups). | `src/environment.js` |
| 3 | **Touch**: swipes fire **mid-swipe on `pointermove`** at 22 px; pointer-id tracked (primary pointer only, multitouch-safe); `pointercancel` resets; tap/double-tap logic unchanged; `touch-action: none` was already set. | `src/main.js` |
| 4 | **Lazy audio**: local-file probes + YouTube players now start at the first user gesture (`unlock()`), not at boot. Synth covers instantly ("pending" → synth), swaps to local/YouTube when ready. | `src/audioManager.js` |
| 5 | **Resize debounce** (120 ms trailing) so URL-bar animations don't realloc the canvas mid-play. | `src/main.js` |
| 6 | **Panel**: adds rolling **1%-low FPS** (p95 frame time over the 180-frame ring) + detected GPU name — frame-time stability, not just average FPS. | `src/main.js` |

## Before → after (headless, same seeds/layouts)

- Previous pass: 384 → 302 objects, ≈40.8k → ≈26.9k triangles (9 segments).
- This pass: buildings instanced — measured **302 → 283 objects** (walls stay ≈1 draw per
  distinct facade material since segments mix 6 facade variants across 4 buildings; the
  savings are roofs/ACs/tanks collapsing to one draw each, **8 unique building box
  geometries per segment eliminated** in favour of one shared unit box, and the same
  collapse in the shadow pass, where casters now cost ~13 instanced draws per segment
  instead of ~20 mesh draws). Triangles unchanged (≈26.9k) — intentionally: this pass
  cut draw calls and GPU-tier misclassification, not visual geometry. KING, vehicles,
  both Mandir set pieces, music and gameplay unchanged.

## Verification (Phase 8) — what was actually tested here

- ✅ Model/KING-pose/sky-temple suites; full jsdom runtime suite (controls incl. keyboard,
  pause, governor step-down@30/step-up@120, temple 10.0 s, banking, game over);
  perf-panel suite (`?perf=1` shows measured FPS/frame times, toggle persists);
  bench re-run for before/after counts; HTTP 200 for app + `sw.js` + manifest.
- ⚠️ **Not measurable in this sandbox:** on-device average FPS, 1% lows, long tasks,
  memory and touch latency on the Moto E13 itself. On the phone, open the game with
  `?perf=1` appended (or Settings → Performance monitor) — it now also shows the
  detected GPU name and 1%-low FPS, which is the ground-truth check for this repair.
  Expected on E13 in Auto: starts lightweight (PR 1.0, 512 shadows), governor raises
  quality if the device holds >58 FPS, lowers it if it drops below ~50.
