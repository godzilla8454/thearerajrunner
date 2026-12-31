# KING RUNNER 👑 — ARERAJ RUNNER

**A complete, playable 3D endless runner** (title screen: **KING RUNNER**; formerly billed as ARERAJ RUNNER) — KING, the action hero, sprinting down the real Areraj main road in Motihari, Bihar, dodging Indian traffic, collecting coins, and receiving Mahadev's blessing at the **Someshwarnath Mandir**.

- **Start:** 26.551044, 84.641535 (Areraj) · **Landmark:** Someshwarnath Mahadev Mandir & its pond
- **Platforms:** Android Chrome first (portrait, swipe), PC browsers too (keyboard)
- **Stack:** HTML + CSS + JavaScript + **Three.js** (vendored in `lib/` — no CDN, no build step)
- **Hosting:** GitHub + **Cloudflare Pages** (static, deploy-ready)

> Endless Run only. No levels, no missions, no story mode. KING is the permanent main playable character (two locked “COMING SOON” cards only). **No motorcycles/bikes anywhere.**

## ▶ Play locally

Any static server works (module imports need `http(s)://`, not `file://`):

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

## ☁️ Deploy on Cloudflare Pages

1. Push this repo to GitHub.
2. Cloudflare dashboard → **Workers & Pages → Create → Pages → Connect to Git →** select `thearerajrunner`.
3. Build settings: **Build command:** *(leave empty)* · **Build output directory:** `/`
4. Deploy. `index.html` at the root is served automatically; Three.js is vendored, so there are no dependencies to install and nothing to build.

## 🎮 Controls

| Action | Mobile | PC |
|---|---|---|
| Move lane | Swipe ◀ ▶ | ← → / A D |
| Jump | Swipe ▲ | ↑ / W / Space |
| Slide | Swipe ▼ | ↓ / S |
| Hoverboard | BOARD button / double-tap | H |
| Pause | ⏸️ button | P / Esc |
| Mute music | 🔊 button | M |

## ✨ What's in the game

- **KING** — original procedural 3D action hero (the permanent main playable character; the previous creature character has been completely removed): ~1.84 m realistic proportions, detailed face with eyes/brows/nose/mouth/beard, modern faded hairstyle with textured top, navy-and-gold jacket with crown emblem, charcoal cargo trousers and chunky sneakers. Fully articulated shoulders/elbows/hips/knees drive smooth idle (breathing, weight shift, glances), run cycle with knee lift and opposite arm swing, jump, landing crouch, baseball slide, crash, jetpack and hoverboard-balancing poses, plus lane-change lean. Collision half-width (0.34 m) is matched to the human body, and the slide/jump/landing poses were measured headlessly to sit correctly on the road and clear the overhead banner.
- **Real Areraj**: start arch with the supplied coordinates, market shops with Hindi/English boards (चाय, मिठाई, किराना, HOTEL ARERAJ…), plaster houses, direction boards (Motihari 28 km, Bettiah…), trees and poles. See [`MAP_NOTES.md`](MAP_NOTES.md) for exactly what is verified vs. reconstructed.
- **Someshwarnath Mandir event**: pink temple + golden domes + pond with ghats on the right, modelled from the owner's photos. On reaching it: **Har Har Mahadev audio plays, golden aura + banner, and exactly 10 seconds of invincibility** (smash through traffic), once per run.
- **🏫 School + 🛕 roadside temple appearances** — independent appearance timers during play: the **school** (recognizable Govt. School Areraj block with Hindi/English signboard, gate, tricolour flag) appears every **60–90 s**, the roadside **temple shrine** (pink sanctum, shikhara, golden kalash, dhvaja flag, marigold garland) every **120–180 s**; each interval is re-rolled after every appearance. Both emerge from the fog, scroll past, hide the roadside buildings on their side while passing (no overlaps), defer politely while the Someshwarnath Mandir complex owns the road, freeze while paused, and are built once/frozen/reused (no per-spawn allocation). The school sting plays **once, exactly at spawn**, from owner-supplied `audio/school.mp3` if present (guarded against overlap; **no substitute sound** is ever used — see `audio/README.txt`). The celestial sky-Mandir sequence and the 10-second blessing are unchanged.
- **Celestial Mandir sky appearance (cinematic reveal)**: ~250 m before the Mandir, a glowing miniature replica of the same Someshwarnath complex (twin golden domes, white multi-storey block, torana arch, pond terrace, festive bunting) gradually materialises floating high above the horizon — wrapped in soft golden halo light, six volumetric-feel god-ray cones, drifting golden motes, an orbiting bead ring and a cradling cloud bank. It hovers in the sky throughout the approach (with a subtle cinematic camera lift toward it), then rises and dissolves gracefully as KING passes. Purely visual: gameplay is never interrupted, the vision only exists during the temple window, its meshes are frozen with dedicated fade materials (the ground temple is unaffected), and particles/rays cost just a few draw calls — so the up-to-120 FPS target and low-end performance are preserved.
- **Traffic obstacles**: cars, buses, trucks, **Mahindra Bolero**, **Mahindra Scorpio** (stationary + oncoming), plus jump-over striped barriers and slide-under overhead banners. A free lane is always left open.
- **Hoverboard**: start with 1 (max 2), 20-second duration, one free crash, break/expire feedback, purple board pickups.
- **Power-ups (only the five specified)**: 🚀 Jetpack (5 s, sky coins) · 🧲 Coin Magnet (9 s) · 🛡️ Shield (15 s / one hit) · 👟 Super Jump (9 s) · ✖️2 Coin Multiplier (12 s) — each with HUD countdown chips.
- **Guest player**: auto-generated **Guest ID** (shown in menu/settings/game-over), coins / best score / total distance / settings auto-saved in `localStorage`, restored after refresh, **Reset Progress** with confirmation. No login/signup/password/Google sign-in. Progress lives only on this browser/device — clearing data or switching device can lose it (stated in-game). No cross-device sync is promised.

## 🎵 Audio (owner-supplied references)

| Track | Reference | Behaviour |
|---|---|---|
| Background music | https://youtu.be/PJpA7YoGBlc | Loops during gameplay; independent volume slider + mute, saved |
| Mahadev special | https://youtu.be/QACrHYlxB3A | Plays at the Mandir event (the supplied clip is 5 s, so it loops across the 10 s blessing), BGM ducks then resumes; independent volume + mute + preview |

**How it's wired (no downloading/ripping of YouTube audio):**
1. If the owner places authorized files at **`audio/bgm.mp3`** / **`audio/mahadev.mp3`**, those play (see `audio/README.txt`).
2. Otherwise the game streams the **exact supplied videos through YouTube's official embed player** (subject to the uploader's embed settings).
3. If neither is available (offline/blocked), a clearly-labelled **synthesized placeholder** plays so the game is never silent. The current in-game audio source line always tells the player which of the three is active.

⚠️ The BGM reference is a third-party upload of a game theme. The embed player is YouTube's own playback path; for a public commercial release, replace it with a recording you have rights to (drop it in `audio/`) — the Game Director should confirm rights for any track used.

## 🗂️ Project structure

```
index.html          UI screens: loading, menu, HUD, pause, game over, settings, how-to, about, reset
style.css           Mobile-first styling (portrait 9:16, safe areas)
src/main.js         Game loop, physics, spawning, collisions, temple event, input, camera
src/models.js       KING, vehicles, barriers, coins, power-ups, hoverboard, Mandir (all procedural)
src/environment.js  Recycling Areraj road segments, shops/houses, start arch, clouds
src/audioManager.js Local-file → YouTube embed → synth-placeholder audio, volumes, ducking
src/profile.js      Guest ID + localStorage save/load/reset
lib/three.module.min.js  Three.js r160 (vendored, MIT — see lib/THREE-LICENSE.txt)
audio/              Optional owner-supplied mp3 overrides (see audio/README.txt)
MAP_NOTES.md        Map honesty sheet: verified references vs. missing GIS data
MIGRATION_PLAN.md   Three.js migration audit, plan, architecture and verification checklist
ANDROID_PERF_AUDIT.md Android (Moto E13/Mali-G57) audit report + repair log
sw.js               Service worker: offline precache of the app shell
manifest.webmanifest Installable-app manifest (KING RUNNER, portrait)
icons/icon-512.png  App icon
```

## 🔊 Volumes & saves
Music and Mahadev volumes (and mutes) persist in the guest profile. Quality setting: **Auto / High / Medium / Low** — Auto caps resolution & shadows on low-end Android; the governor then steps around your tier.

📋 Migration audit & plan (what was preserved/adapted/replaced, architecture, verification): see [`MIGRATION_PLAN.md`](MIGRATION_PLAN.md).

## ⚡ Performance optimizations
Visuals and features are unchanged; the work targets CPU/GPU load so low-end Android holds a steadier frame rate:
- **Realistic graphics grade** (following the owner's “make it realistic” script — 28 of its 100 upgrades adapted to this game's vendored-Three r160, no-build architecture; all surfaces/sky are procedural canvas work, so Cloudflare hosting needs no downloads): one strong low sun ahead-left with long shadows toward the camera (1), soft image-based sky light from a procedural equirect canvas via PMREM (11), hazy depth fog (14/18) over layered Champaran ridges (22), asphalt/grass/concrete/leaf/bark/plaster scans drawn in code at real-world scale — wheel-worn lanes, cracks, dusty edges, ragged ground, dirt rising on walls, rain streaks (21/23/31/32/38), clearcoat car paint and dark reflective glass (35), woven cloth bump and matte skin/hair on KING with blinking idle eyes, weight-shift and counter-rotating run (37/61/62/68/70), ragged multi-clump tree crowns (26), kerb clutter, undergrowth and drain covers (27/28/53), AC units on facades (54), contact-shade blob grounding KING that softens as he jumps (7), sunlit dust motes streaming past (71), a subtle held-camera micro-roll and CSS film vignette with a warm-amber/one-family grade (85/87/88), and a speed-following wind bed in the audio (92/94). The saturated cartoon palette from the previous experiment is gone — real-world colours are dull: muted grass, sunlit grey asphalt, worn paint lines, weathered temple pink. Gameplay, physics, spawning, collisions, camera framing, KING's rig/animations, both Mandir set pieces, saves and fairness are unchanged; dressing reuses shared geometries/materials with frozen matrices and no extra lights, preserving the up-to-120 FPS target and the adaptive governor (90).
- **Up-to-120 FPS target** — rendering runs via `renderer.setAnimationLoop` (vsync-aligned, `requestAnimationFrame` fallback) at the display's own refresh rate (target up to 120 FPS on supported devices), while gameplay/physics advance in exact **1/120 s fixed simulation steps** fed by the real frame delta. Speed, jump arcs, timers and collisions therefore play identically at 30/60/120 FPS. The governor auto-detects the panel refresh rate (capped at the 120 target) and only trades pixel ratio/shadows for a *stable* frame rate — 120 FPS is a target on capable hardware, never forced on hardware that can't sustain it, so low-end Android stays smooth at a steadier lower rate. Frame-rate-dependent effects (dust spawn rate, flame flicker, camera shake) are time-based.
- **🛒 Coin Store (earned coins only — no real money)** — main-menu Store button: 👑 Skins (Classic KING free; **Blue Godzilla Skin** and **Black Godzilla Skin**, 1,000 coins each — Godzilla-inspired blue/black outfit variants on KING, rotating 3D previews, Buy/Select, permanent ownership), 🛹 Hoverboard (200 coins = exactly **one** 20-second ride per purchase; inventory of uses is saved and shown on the BOARD button, each activation consumes one use — purchased uses first, then earned purple pickup boards — and every finished/smashed ride starts a visible **20-second recharge cooldown** that blocks activation and is itself saved by timestamp, so closing the game mid-cooldown restores the exact remaining time; cooldown grants nothing, you must buy another use), ⚡ Power-ups (Jetpack 500, Coin Magnet 300, Shield 350, Super Jump 250, Coin Multiplier 400 — buys stack into a persistent inventory shown as tap-to-use HUD buttons with counts). Every purchase deducts the exact price once, blocks with a clear “Not enough coins” message when short, and ownership/balance/inventory save in the existing guest profile (Reset Progress clears the store too). No payments, no gambling, no extra categories.
- **Adaptive quality governor** — measures real FPS during play and steps pixel ratio down (2.0 → 1.0), then shadow map size (2048 → 1024), then shadows off, only when the device actually struggles; it steps back up when headroom returns. Known low-end devices also start with cheaper PCF shadows and a 1.35 pixel-ratio cap.
- **Performance pass (measured headlessly, real Three.js counts)** — road-segment trees/poles/kerb stones are now `InstancedMesh` (5 draws where ~17 meshes stood), leaf/cloud spheres leaner (10×7), antialiasing off on Low/low-end boots, dust particles dropped on the Low preset, instance bounding spheres computed for correct frustum culling, all shaders precompiled once at boot (no first-reveal hitch), zero per-frame allocations in the hot loop (preallocated frame-time ring, change-cached HUD writes), and rendering fully pauses for hidden tabs. **Before → after (9 road segments): 384 → 302 scene objects (−21%), ≈40.8k → ≈26.9k triangles (−34%)** — same look, same KING, same Mandir set pieces. Honest limits: no physical-device FPS was measured in the build sandbox (no GPU/browser download); verify on your phone with the monitor below.
- **📊 Developer performance monitor** — Settings → “Performance monitor” (persisted), or append `?perf=1` to the URL. Shows real smoothed FPS, avg/worst frame time and **1%-low FPS** (rolling 180-frame ring), quality tier, draw calls, triangles, geometries, textures, shader programs and the **detected GPU name** from `renderer.info`/WebGL. DOM updates at most 2×/second.
- **Android repair (Moto E13 class)** — see [`ANDROID_PERF_AUDIT.md`](ANDROID_PERF_AUDIT.md). Auto now detects the real GPU (`WEBGL_debug_renderer_info`): weak Mali/Adreno GPUs start at PR 1.0 + 512 shadows and the governor earns quality back only when measured headroom is real. Touch swipes fire **mid-swipe** (pointermove, primary-pointer tracked, multitouch-safe), local/YouTube audio loads lazily at the first tap instead of at boot, buildings are instanced per segment (302→283 objects, 8 unique geometries/segment eliminated), and canvas resizing is debounced against Android URL-bar churn.
- **Offline-ready (PWA shell)** — `sw.js` precaches the app shell (HTML/CSS/JS modules, vendored Three.js, icon) cache-first, and `manifest.webmanifest` makes KING RUNNER installable on Android. After the first load the game runs fully offline; a future Android APK/TWA can wrap the same static build. Bump the cache name in `sw.js` when app files change.
- **Shared geometries & materials** — every repeated box/cylinder/sphere/plane size is built once and reused across pooled vehicles, coins, barriers, power-ups, temple and road segments (≈750 pooled/environment meshes share ~177 unique geometries, uploaded to the GPU once instead of per instance — no first-spawn hitches).
- **Frozen local matrices** — static children of vehicles, barriers, coins, power-ups, the temple, road segments, arch and clouds no longer compose matrices every frame; only their parent groups move.
- **Zero-allocation hot paths** — pooled obstacles/coins/power-ups/particles (rotating freelist cursor), cached HUD text (DOM touched only when values change), cached power-up chip element refs with `scaleX` bars, no per-frame `Object.keys`/locale formatting.
- **Culling** — road segments beyond fog range or fully behind the camera skip scene traversal entirely; tighter far plane (190); reduced boot prewarm (coins/power-ups top up on demand from the shared-geometry factories).
- **No wasted draws** — paused and game-over screens stop rendering the 3D scene (one refresh after resize), instead of redrawing a frozen frame 60×/s.

## 🧪 Testing (actually run during development)
- ✅ Syntax-checked all JS modules; cross-checked every DOM id used in JS exists in `index.html`.
- ✅ Node logic tests: Guest ID format, coin/score/distance banking, persistence across a simulated reload, settings persistence, reset-keeps-ID.
- ✅ Executed every model builder headlessly with real Three.js: KING (parts, proportions and measured pose bounds), the celestial sky Mandir (67 meshes, dedicated fade materials, rays/halo/clouds/particles; ground temple unchanged at 122 meshes), car/bus/truck/Bolero/Scorpio, barriers, coin, all six power-up/board models, the Mandir (122 meshes, pond on the right), and the full environment (update/recycle/reset cycles).
- ✅ Full-game runtime simulation (jsdom + stubbed renderer, autopilot player): boot→menu→PLAY, distance/speed, lane change, jump/land, slide, hoverboard activation, pause/resume, **temple event fires with invincibility = 10.0 s and expires correctly**, banner shown, Mahadev audio state stops, mid-run checkpoint saving to localStorage, collision → GAME OVER panel, run banked exactly once.
- ✅ Served locally: all assets return HTTP 200; missing `audio/*.mp3` correctly 404s into the embed/synth fallback.
- ✅ **Re-run after the performance pass:** all model-builder tests (plus new checks — geometry sharing between vehicle instances, frozen matrices on vehicles/coins/power-ups/segments) and the full autopilot runtime suite (boot, controls, hoverboard, pause, temple 10 s event, checkpoint saving, collision→game-over banking) pass unchanged.
- ⚠️ Not exercisable in the dev sandbox (outbound hosts restricted): real-device WebGL rendering/performance and the live YouTube embed playback — please confirm those in the preview on your phone. The audio source line in Settings always shows which backend is active (local file / YouTube embed / synth placeholder).
