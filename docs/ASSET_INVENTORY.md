# Asset inventory

Status key:
- **Supplied**: in the user's vector file `ZzW2qlbLTaRTbQ3XKiW8ql`, exported at 4× PNG with the background removed, in `apps/client/public/art/`.
- **Built**: made in code (3D geometry, shader or inline SVG), following the reference noted.

| Asset | Status | File / code | Reference |
|---|---|---|---|
| The Wanderer | Supplied | `art/drifter-wanderer.png` (14:1220) | 37:71 |
| The Trickster | Supplied | `art/drifter-trickster.png` (15:2054) | 37:67 |
| The Keeper | Supplied | `art/drifter-keeper.png` (14:1083) | 37:59 |
| The Collector | Supplied | `art/drifter-collector.png` (15:2637) | 37:67 |
| The Archivist | Supplied | `art/drifter-archivist.png` (14:1583) | 37:71 |
| Red mushroom-cap tree | Supplied | `art/forest-tree-red.png` (14:24) | 37:47 |
| Green windswept tree | Supplied | `art/forest-tree-green.png` (14:271) | 37:47 |
| Starry twisted tree | Supplied | `art/forest-tree-starry.png` (14:328) | 37:47 |
| Cyan-pink fern | Supplied | `art/forest-fern.png` (14:791) | 37:47 |
| Lily stalk | Supplied | `art/forest-lily.png` (14:599) | 37:47 |
| Pink coral | Supplied | `art/ocean-coral-pink.png` (15:6233) | 20:62 |
| Teal-orange coral | Supplied | `art/ocean-coral-teal.png` (15:6036) | 20:62 |
| Seaweed | Supplied | `art/ocean-seaweed.png` (15:6384) | 20:50 |
| Seven sea slugs | Supplied | `art/slug-*.png` (15:3210 … 15:5166) | 77:123 |
| Floating-island tile (top + rocky skirt) | Built: 3D geometry, toon shading | `host/Board3D.tsx` | 37:63, 10:18 |
| Heart orb, pedestal, standing stones | Built: 3D + iridescent shader | `host/Board3D.tsx` | 10:2, 10:6, 37:101 |
| Echo pearl | Built: 3D shader + SVG icon | `host/Board3D.tsx`, `ui/Icons.tsx` | 40:105 |
| Porcelain crackle (greyed tiles) | Built: procedural texture | `host/textures.ts` | 11:62 |
| Tide card back (mosaic) | Built: SVG pattern | `ui/TarotCard.tsx` | 11:70 |
| Tarot card frame | Built: CSS + SVG | `ui/TarotCard.tsx` | 20:46 |
| Ribbon banner | Built: SVG | `ui/Ribbon.tsx` | 37:29 |
| Sky, moons, mist, fireflies, bubbles, rays | Built: 3D | `host/Board3D.tsx` | 10:2, 10:6, 10:10, 20:17 |
| Thorn bramble (blocked tile) | Built: 3D | `host/Board3D.tsx` | 37:13 |
| Action icons | Built: inline SVG, two-tone | `ui/Icons.tsx` | 1:6, 11:58, 40:105 |
| Fonts | OFL packages | `@fontsource-variable/fraunces`, `@fontsource-variable/nunito` | (none on board) |

Not used, because they're references only and not supplied for shipping: all FigJam raster images (paintings, film stills, posters, photos).
