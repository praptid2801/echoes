# Realm review: the Dreaming Forest (Phase 1), the Drowned Kingdom and the Heart (Phase 2)

The look must be approved before more is built. This page says what to open and what to judge.

## Open it

```bash
npm run dev --workspace apps/screen
```

Then open <http://localhost:5320>.

**Controls**

| Key | Action |
| --- | --- |
| Arrows or WASD | Walk (steering is relative to the screen) |
| T | Walk to the next place |
| C | Switch between the painter's view and the follow camera |
| R | Split screen against the original painting |
| L | Show or hide labels |
| 1–5 | Change Drifter |

Walk off the Glowcap path or Veil Falls to go down into the pond. Walk up the pond's waterfall or along the great branch to come back.

**Useful links**

- Falls zone, painter's view: <http://localhost:5320/?zone=forest-falls&cam=painter>
- Pond zone: <http://localhost:5320/?zone=forest-pond>
- Routes drawn on the ground: add `&routes=1`

## Review sheets

`node e2e/realm-review.mjs <zone>` regenerates these into `design-validation/realms/<zone>/`. It also prints each route's length and flags any leap in depth. They are local only and never committed. Phase 1's sheets are in `design-validation/phase1/`.

| Zone | Reference against painter view | Follow camera at every place |
| --- | --- | --- |
| Falls | `design-validation/phase1/forest-falls/compare.png` | `…/forest-falls/places.png` |
| Pond | `design-validation/phase1/forest-pond/compare.png` | `…/forest-pond/places.png` |

Painter's view against the original painting, as mean absolute difference: falls **7.9/255** and pond **4.7/255**. What differs is hairline outlines at depth edges and the live water glints.

## What is live

| Element | What it does |
| --- | --- |
| Painting | The original painting is used directly, given depth: a small parallax as the camera follows. The frame never shows past the painting's edge. |
| Water | Ripples and glints on the water; streaks on the falls. The still pond gets a quieter setting. |
| Foliage | Leaves sway. |
| Light | Sun shafts, drifting motes, and pulsing crystals (falls) or lotus glows (pond). |
| Drifter | Walks along the painted paths and bridge and across the stepping stones. Routes are exactly the world map's links, and a test enforces this. |
| Range | Gold rings show the places within 2 steps. |

## Decisions for the owner

1. **Pond place names do not match the pond painting.** The world uses Toadstool Ring, Ruined Arches, Mushroom Bank and Fairy Ring, but the painting shows a lily pool with stones, a great branch and a small waterfall. There are two options:
   - Keep the names as they are.
   - Rename them to fit the art, for example Falls Ledge, Great Branch, Mossy Bank and Lily Ring. The place *kinds*, which missions use, would stay unchanged.
2. **Drifter size.** Drifters are drawn up to 1.7× larger when far away so they stay readable from a sofa. Should they be bigger or smaller?
3. **Walking pace.** No single leg takes more than about 4 seconds, so long paths are glided along briskly.

## Phase 2: every realm is painted and walkable

| Zone | Painting | Places |
| --- | --- | --- |
| `heart` | Floating Crystal Heart Shrine | The Heart Shrine (the glowing pool); four ways out |
| `kingdom-city` | Enchanted Underwater Crystal City | Drowned Bridge, Lantern Steps, Crystal Spire (cathedral door), Kelp Forest, Coral Garden, Jellyfish Drift |
| `kingdom-ruins` | Enchanted Underwater Ruins | Swaying Hollow, Coral Terrace, Sunken Archway, Bubble Grotto, Crystal Reef, Kelp Cave |

**New live effects**

- *Underwater:* caustic light on every surface, rising bubbles, swaying kelp, coral and jellyfish, blue shafts, and a rippling surface overhead.
- *Heart:* the crystal heart pulses, with pink light shafts, motes and the shrine's waterfalls.

**Walking between realms.** Every exit leads to the matching place in the next painting. A full loop runs Heart → city → ruins → root tunnel → pond → falls → Heart, each crossing taking 3–7 seconds.

**Movement rules**

- Auto-walk takes the fewest steps, the way the rules count range.
- Underwater, Drifters swim across open water and glide in depth instead of leaping behind the paint.

**Checks**

- Tests: every place is painted exactly once; the routes equal the map's links; every exit has a way back.
- `tools/art/check_places.py` confirms no place hides the Drifter behind nearer paint.

**Rebuilding the art.** `tools/art/build_realms.sh [zone …]` rebuilds every diorama from the paintings.
