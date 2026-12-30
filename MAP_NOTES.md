# ARERAJ RUNNER — Map notes (honesty sheet)

## What the owner supplied
- Starting point: **26.551044, 84.641535** — https://maps.app.goo.gl/yU3skfxdzSVFpUuL6
- Someshwarnath Mandir reference: https://maps.app.goo.gl/cBq3ryvgUhLNB62S9
- Two photographs of the real temple (pink compound, two golden domes, pond with ghat steps, market stalls opposite, red festive ropes/flags, tall light mast).
- Two YouTube audio references (see `src/audioManager.js`).

## What is modelled from verified references
- **Start arch** carries the supplied coordinates (26.551044°N, 84.641535°E).
- **Someshwarnath Mahadev Mandir complex** on the right side of the road at its landmark position on the route (~320 m into a run): pink compound wall and buildings, two golden domes with finials and a saffron pennant, entrance torana with Hindi/English temple board, red ropes and pennant strings, and the **temple pond (sarovar) with ghat steps between the road and the temple** — matching the owner's photos.
- **Market stalls opposite the temple**, as photographed.
- **Areraj main-road character**: tea stalls, sweet shops, kirana/photostat/mobile shops, a bhojanalay-style board, plaster houses with flat roofs and black water tanks, trees, electric poles, and green direction boards (Areraj, Motihari 28 km, Bettiah, Shri Someshwarnath Mandir 1 km, Areraj Chowk) — consistent with the real town ~28–30 km south-west of Motihari, East Champaran, Bihar.
- Background facts used: the temple is ~55 ft high, believed ~2,000 years old, a self-appeared Panchmukhi Shivalinga shrine drawing pilgrims for Shrawani Mela and Mahashivratri (Bihar Tourism / East Champaran district sources).

## What is NOT available — said plainly
- **No turn-by-turn GIS data** (building footprints, exact road bearings, junction order) for Areraj was available to the developer: the Google Maps short links could not be resolved from the development sandbox (outbound access is restricted to a small host allowlist), and no survey/OSM extract was supplied.
- Therefore the playable route is a **faithful straightened representation of Areraj's main pucca road + temple approach**, built from reusable sections. It is **not** a GPS-accurate replica of every lane in town, and sections beyond the Mandir are Areraj-style loops that keep the endless run going without pretending to be a specific named street.
- The Mandir event fires **once per run**, exactly when the player reaches the modelled temple location — never randomly, and it cannot re-trigger while the player is nearby. Repeating temple scenery in later loops is visual only.

## If better map data becomes available
Drop in (a) an OSM export or a traced road centreline for the Areraj Chowk → Mandir approach, (b) building heights/photos per frontage, and the segment generator in `src/environment.js` can be re-laid over the real centreline without changing gameplay code.
