# Visual design system

Every value here is traced to a reference node (see [VISUAL_REFERENCE_ANALYSIS.md](VISUAL_REFERENCE_ANALYSIS.md)). Colours were sampled from the reference images. Tokens live in `apps/client/src/styles.css`; 3D colours live in `apps/client/src/ui/palette.ts`, which both the board and the UI import.

## Colour

### World light (heart section 10:2, 10:6)
| Token | Hex | Source | Use |
|---|---|---|---|
| `--sky-high` | `#2b2650` | 10:2 shadow `#262136`, lifted | Top of sky, deepest UI ground |
| `--sky-mid` | `#5b5779` | 10:2 | Mid sky |
| `--sky-low` | `#9aa0e8` | 10:6 | Horizon, mist |
| `--mist` | `#b7c2fd` | 10:6 | Fog, soft highlights |
| `--violet` | `#85598f` | 10:2 | Shadows on cliffs, secondary accents |
| `--moon` | `#d6ced5` | 10:2 | Pastel moons |

### Parchment and ink (tarot 20:46, map 37:33, ribbons 37:29)
| Token | Hex | Use |
|---|---|---|
| `--parchment` | `#f3ead6` | Cards, ribbons, scrolls |
| `--parchment-deep` | `#dfcba9` | Card frame, ribbon folds |
| `--card-mint` | `#ecf5dd` | Inner card ground (tarot) |
| `--ink` | `#2a2340` | Text on parchment |
| `--ink-soft` | `#6b5d74` | Secondary text on parchment (40:105 sample) |
| `--rosewood` | `#94746e` | Card linework, numerals |

### Dreaming Forest (10:30, 37:13)
`--forest-deep #1b3b2f`, `--forest #2f5441`, `--forest-leaf #448151`, `--forest-lime #87a96e`, `--forest-pale #c6d8a6`, `--hibiscus #e9608a` (pink accent), `--firefly #ffe58a`.

### Drowned Kingdom (20:21, 32:9, 20:17)
`--ocean-abyss #04182d`, `--ocean-deep #063a5b`, `--ocean #167f86`, `--ocean-glow #43d0cc`, `--ocean-pale #8bd6df`, `--coral #f0607a`, `--coral-orange #f59a5b`, `--lantern #ffc979`.

### Echoes (40:105, 11:58)
`--pearl #fdf6e4` (core), `--pearl-rose #fcc1db`, `--pearl-lilac #c1b2df`, `--pearl-aqua #9be9ec`, `--pearl-gold #f9e3a0`. An Echo is always drawn as a pearl: white core, rose, aqua and gold rim. It is never a flat purple dot.

### Porcelain (11:62, 11:70)
`--glaze #90a8a1`, `--glaze-deep #7b8f86`, `--bisque #d0c6b7`, `--china #ebe4d8`, `--cobalt #2f4f9a`. Used for greyed (dead) tiles, Tide card backs and puzzle letter tiles.

### The Heart (10:2 orb, 40:113 bloom)
`--heart-core #f2fbff`, `--heart-glow #7cc1dd`, `--heart-bloom #43d0cc`. When dim: `--heart-dim #8484c6`.

### Feedback
`--good #87a96e` (forest lime), `--warn #f59a5b` (coral orange), `--bad #e9608a` (hibiscus). These come from the world palettes, not new hues.

## Typography
The board specifies no typefaces, so these are the closest matches, both self-hosted under the SIL Open Font License:

| Role | Face | Why |
|---|---|---|
| Display: titles, card names, ribbons | **Fraunces** (variable, soft optical size) | Its soft "wonky" storybook serif matches the hand-lettered map ribbons (37:29) and the zine. Tarot titles (20:46) use it in spaced capitals. |
| UI: body, buttons, numbers | **Nunito** (variable) | Rounded terminals echo the soft flat-vector shapes of the vectors and posters (10:42, 77:123); very legible on phones. |

| Style | Face / weight | Size (host / phone) | Notes |
|---|---|---|---|
| Title | Fraunces 700, SOFT 100 | 64 / 34 px | Landing, chapter banners |
| Heading | Fraunces 650 | 30 / 22 px | Panel titles, turn banner |
| Tarot label | Fraunces 600, uppercase, letter-spacing 0.14em, underlined | 15 / 13 px | Card titles, ribbons (20:46) |
| Body | Nunito 500 | 17 / 16 px | Text |
| Small | Nunito 600 | 14 / 13 px | Hints, captions |
| Numeral | Fraunces 700, tabular | 28 / 22 px | Echo counts, timers |

## Shape, spacing and borders
- **Spacing scale:** 4, 8, 12, 16, 24, 32, 48 px.
- **Cards (tarot 20:46):**
  - 3:4.6 portrait, 14 px outer radius.
  - Cream frame 8 px (`--parchment-deep`), with a 1.5 px `--rosewood` inner rule inset 5 px.
  - Mint or illustrated inner ground.
  - Roman numeral top centre; spaced-caps title below the frame, underlined.
- **Ribbons (37:29):**
  - Cream band with V-notched tails folding behind in `--parchment-deep`.
  - Ink text in Fraunces.
  - Built as one reusable SVG component (`ui/Ribbon.tsx`).
- **Scrolls / parchment panels (37:33):**
  - Cream ground with soft paper grain (CSS noise), 10 px radius, rough edge via mask.
  - Used only where reading is needed: How to Win, mission, puzzle prompt.
- **No glass rectangles.** HUD items over the 3D world have no box. They are ribbons, medallions and orbs placed on the screen edges, with a dark vignette for contrast (10:34, 20:21).
- **Medallions:**
  - Circular Drifter portraits, 3 px ring in the Drifter's colour.
  - Parchment back plate.
  - Used in the leaderboard, phone header and events.

## Textures and materials
- **Paper grain:** a 2% SVG `feTurbulence` noise overlay on parchment (grain is visible in 10:26 and 11:58).
- **Porcelain crackle:** a procedural Voronoi crack overlay on greyed tiles, plus card backs in sage glaze with cobalt and rose shard pattern (11:62, 11:70).
- **3D tiles:**
  - Toon shading (3-step ramp) plus inverted-hull outlines in `--ink` at 0.6 opacity.
  - Matches the cel shading in 10:2 and 37:13.

## Lighting
- **Key light:** warm lavender-white from above-left. Hemisphere: sky `--sky-low`, ground `--forest-deep` / `--ocean-abyss`.
- **Point lights from world objects only:** the Heart orb (cyan-white), fireflies (gold), lanterns and coral (warm).
- **Fog:** `--sky-mid` to `--mist`, which makes the far edge of the board dissolve into lavender (10:6).

## Icons
- Flat-vector shapes in the world palettes, two tones, no outlines.
- Built as inline SVG in `ui/Icons.tsx`: Echo pearl, Heart orb, move, harvest (cupped hand + pearl), restore (lotus, after 1:6), solve (four-point sparkle, after 11:58), steal (open hand), block (thorn), trade (two pearls), tide (wave).
- **No emoji anywhere.**

## Buttons and interaction states
| Variant | Default | Hover / focus | Pressed | Disabled |
|---|---|---|---|---|
| Primary (pearl) | Pearl gradient `--pearl` → `--pearl-rose`, ink text, rosewood 1.5 px rule | Lift 2 px, aqua rim glow | Press 1 px, darker rim | 45% opacity, no rim |
| Secondary (parchment) | Parchment, ink text | Rim turns `--hibiscus` | Pressed | Faded |
| Danger | Parchment with `--bad` text | — | — | — |
| Action tile (phone) | Icon + label on parchment, 64 px min height | Ring in the realm colour | — | Greyed porcelain look |
| Focus ring | 3 px `--ocean-glow` outline, 2 px offset (all controls) | | | |

## Motion
- **Easing:** `cubic-bezier(.2,.8,.2,1)` for entrances; spring for 3D tokens.
- **Durations:** UI 180–260 ms; ribbons unroll 450 ms; cards flip 600 ms; Heart pulse 2.4 s.
- **Harvest:** the pearl rises off the tile, then flies to the Drifter with a star sparkle (11:58).
- **Restore:** a lotus burst plus colour washing back across the tile (porcelain cracks fade).
- **Tide rising:** ocean water plane rises, fog thickens briefly.
- **Tide Shift:**
  - Mist rolls in around the standing stones.
  - Three cards deal face-down on the host; the chosen card flips to show its face.
- `prefers-reduced-motion` turns off camera drift, floating and flips (instant state changes).
