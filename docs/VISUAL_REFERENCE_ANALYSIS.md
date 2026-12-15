# Visual reference analysis

Sources (both inspected section by section on 2026-12-15 through the Figma connector):

- **FigJam board "FINAL - GAME DES (IDEATION)"**, file `7173fLCUDloNZwukYO8MYH`. Its sections are heart, map references, forest, ocean, echoes, tile shards, vector elements and user testing.
- **Figma file "game final vectors"**, file `ZzW2qlbLTaRTbQ3XKiW8ql`. It holds 20 vectorised game elements, supplied as the game's actual assets.

Node ids are given so every claim can be checked on the board. Colours were sampled from the reference images (median-cut, 7 colours each), not chosen by eye.

## Overall visual language

The board describes one illustrated world:

- **One illustrated style.** Every reference is 2D illustration: cel-shaded animation backgrounds, flat-vector posters and painted concept art. There is no photorealism and no "tech" UI.
- **Lavender is the light.** Skies, mist, distant cliffs and the Heart's surroundings sit in lavender and periwinkle (`#9aa0e8`, `#8687b4`, `#a9b1f8`), with violet in the shadows.
- **Two realms with clearly separate palettes.**
  - Forest: deep green to lime with pink flowers.
  - Ocean: deep navy to cyan with coral pink and orange.
  - They meet at the Heart.
- **Light comes from glowing things inside the world:** orbs, fireflies, light shafts and lanterns. Light is never a UI glow around rectangles.
- **Depth comes from layering:** leaves, coral and cave arches frame the view in front of a brighter centre.
- **Pieces of the world are physical:** floating-island tiles with rocky undersides, porcelain shards and tarot cards with cream frames.

## Section by section

### Heart (the world around the Heart)

| Node | What is shown | What makes it distinctive | Palette (sampled) | Textures / materials | Shapes & composition | Lighting & atmosphere | Translation into the game | Influences |
|---|---|---|---|---|---|---|---|---|
| 10:2 | Cel-shaded valley: lavender cliffs, turquoise water, a glowing orb on a slender pedestal bridge, a pale-gold spired palace, pastel moons | The orb on a stalk is the focal point. Soft pastel planets in a lavender sky | `#8687b4 #5b5779 #85598f #7cc1dd #d6ced5 #262136` | Flat cel fills, minimal line, soft gradients only in the sky | Tall vertical cliffs frame a central bright gap | Warm backlight; the orb glows cyan-white | **The Heart is an orb on a slender pedestal** at the centre of the board; pastel moons in the sky | Board centre, sky, intro |
| 10:6 | Misty violet field with tall carved standing stones | A ring of monoliths with diamond glyphs, dissolving into fog | `#9aa0e8 #a9b1f8 #8484c6 #44425a #302d38` | Rough stone, volumetric mist | Monoliths spaced around a glowing gap | Diffuse lavender fog, cool light at centre | **A ring of standing stones around the Heart tile**, plus lavender ground mist | Board centre, Tide Shift moment |
| 10:10 | Violet forest at night, fireflies, glowing teal mushrooms, a light trail | Purple trunks rather than brown; yellow firefly points | `#16102d #6b6697 #1f1f43 #47477a #704d8d` | Painted bark, cel shading | Twisting trunks arch over a path | Small warm point lights in a cool scene | **Fireflies over the forest realm**; the forest's night side | Forest realm, greyed forest tiles |
| 37:78 | Six stills of pink and purple coral castles | Architecture made of coral and shells, lit windows | Magenta, violet, cyan | Coral, shell, warm windows | Spires clustered on reefs | Underwater blue light, warm interiors | Ocean landmark mood (Drowned Kingdom) | Ocean realm, end screen |
| 37:82 | Aquamarine underwater castle with bubbles | A monochrome cyan palace | Cyan, aquamarine | Painted, translucent | Central spire mass | Bright caustic light from above | Bubbles rising over ocean tiles | Ocean realm |

### Map references (board layout)

| Node | What is shown | Distinctive | Palette | Materials | Shapes | Lighting | Translation | Influences |
|---|---|---|---|---|---|---|---|---|
| 10:18 | Vertical level maps of stacked floating islands with winding paths | Chunky floating landmasses with visible cliff faces | Saturated green and blue vs red and orange | Low-poly painted | S-curve path | Bright daylight | **Tiles as chunky floating-island blocks** | Board tiles |
| 10:22 | Floating islands joined by waterfalls and bridges in clouds | Islands float, waterfalls pour off their edges | Lavender sky, green tops, pink blossom | Painted stylised 3D | Clustered islands around a centre | Soft daylight, cloud wisps | **The board floats above a misty sky; water pours off ocean edges** | Board, background |
| 37:33 | Flat-vector unfolded parchment map | Paper map with a winding path and river | Teal ground, cream paper | Paper | Grid-free organic map | Flat | Parchment cream for UI scrolls and banners | Lobby, How to Win |
| 10:42, 10:46 | Sketch to flat-vector forest poster; animal poster with swatch strip | Layered flat-vector shapes, limited palette | Lime, forest green, teal, cream | Flat vector | Vertical layering | Flat | Flat-vector shape language for UI icons | Icons |
| 37:29 | Storybook hex map with **ribbon-banner place labels** | Labels on curled ribbons | Grass greens, sea blue, cream ribbons | Ink outline, flat colour | Ribbons follow the land | Flat | **Ribbon banners for realm labels and the round track** | Host HUD, realm labels |
| 86:127 | "Vector map elements" sheet | Ink-outlined stylised mountains and trees | Olive, grey, cream paper | Ink and wash | Map props | Flat | Supports the ribbon and parchment UI | UI ornaments |
| 37:17 | Cross-section map in a purple ornamented frame, glowing core | Dark violet with an ornate frame, a glowing pink heart at the bottom | Violet, teal, pink glow | Ornate frame | Framed vertical map | Glowing core | Ornate frame motif for the Tide Shift overlay | Tide Shift |
| 37:21 | Low-poly island diorama with docks | A tiny world seen from above at three-quarters | Coral sand, teal sea | Low-poly 3D | Central island, radial docks | Warm sun | **Three-quarter camera on a diorama** | Board camera |
| 37:25 | Illustrated continent map with pin icons | Square pin markers with icons above places | Greens, sea blue, cream | Flat illustrated | Pins above regions | Flat | Pins and markers for move targets | Board, phone mini-map |

### Forest (the Dreaming Forest)

| Node | What is shown | Distinctive | Palette | Materials | Shapes | Lighting | Translation | Influences |
|---|---|---|---|---|---|---|---|---|
| 10:26 | Jungle waterfall, leopard, deer, glowing mushrooms | Big monstera leaves frame the scene | Dark teal, lime, gold | Flat vector, grain | Frame of foreground leaves | Misty light behind the waterfall | Foreground leaf framing on the host screen edges | Host screen frame |
| 10:30 | Jungle with pink hibiscus, white birds, waterfall | **Pink hibiscus against greens** | `#1b3b2f #2f5441 #448151 #87a96e #c6d8a6` + pink | Flat vector | Dense layered foliage | Soft diffuse | Forest palette: deep green to lime, pink accent | Forest tiles, UI accents |
| 37:93, 37:97 | Painted redwood forests with waterfalls and rivers | Pink-violet light in the mist | Moss green, violet haze | Painterly | Tall trunks, central water | Volumetric light shafts | Light shafts over the forest | Forest atmosphere |
| 10:34 | Kayak in a sea cave toward a sunlit jungle | Cave arch frames a bright view | `#0c191b #4ed6c8 #163839 #d1ecb4 #20958e` | Flat vector | Dark frame, bright centre | Strong diagonal shafts | Dark vignette framing on the host screen | Host composition |
| 10:38 | Waterfall with a dark bird and pink-lilac water | Lavender and pink water | Teal, lavender, lilac | Risograph grain | Diagonal wing | Flat | Lilac highlights in water | Water colour |
| 20:2 | Top-down pond with lily pads under a branch | Dappled shade, lily pads | Deep teal-green | Painterly | Top-down | Dappled | Forest water tiles (Moonpool) | Forest pond tiles |
| 37:13 | Glowing mushroom forest path, crystals, ruins | Glowing mushrooms, cyan crystals, mossy ruins | Navy, teal, pink, cyan | Cel-shaded 2D | Winding path | Bioluminescent | Ruins and crystals as forest kinds | Forest tiles |
| 37:89 | Cliffs of palms and many waterfalls | Waterfalls everywhere | Green, ochre cliff, cyan pool | Cel animation | Wall of falls | Bright | Waterfall from the island edge | Board edge |

### Ocean (the Drowned Kingdom)

| Node | What is shown | Distinctive | Palette | Materials | Shapes | Lighting | Translation | Influences |
|---|---|---|---|---|---|---|---|---|
| 20:6 | Painted underwater ruins with fish schools | Teal monochrome, orange coral floor | Teal, cyan, orange | Gouache | Ruin arch | Cool diffuse | Fish-school motion | Ocean atmosphere |
| 20:17 | Flat-vector reef with light rays | Pink coral at the sides, a sandy clearing | Cyan, teal, coral pink | Flat vector | Framed clearing | Rays from above | Light rays and pink coral | Ocean tiles |
| 20:21 | Paper-cut layered ocean tunnel | **Layered paper silhouettes** | `#04182d #062944 #167f86 #063a5b #43d0cc` | Paper cut | Concentric layers | Glow at the far end | Dark layered vignette on the ocean side | Ocean framing |
| 20:25, 20:29 | Painterly kelp and shark; cave opening with coral | Dark silhouette frame, bright core | Deep teal to cyan | Painterly, vector | Frame | Glow from above | Seaweed on ocean tiles | Ocean props |
| 20:42 | Flat silhouette reef layers | Simple layered silhouettes | Cyan to navy | Flat | Horizontal layers | Flat | Phone background for ocean UI | Phone |
| 32:2 | Painted sea cave with god rays | Turquoise light through arches | Blue, turquoise, warm sand | Painterly | Arches | God rays | Ocean lighting | Ocean tiles |
| 32:9 | Drowned crystal city: spires, arches, lanterns, jellyfish | Crystal spires, a mossy stone bridge, lanterns | `#3b93bb #34c3eb #08283c #8bd6df #0e547c` | Glass crystal, moss | City around a bridge | Rays, warm lanterns | **Drowned Kingdom identity**: crystal shards and warm lantern points | Ocean ruins tiles |

### Echoes

| Node | What is shown | Distinctive | Palette | Materials | Shapes | Lighting | Translation | Influences |
|---|---|---|---|---|---|---|---|---|
| 11:50 | White moon with a violet blob halo and specks | Flat soft blobs | Violet, white | Flat | Circle + blobs | Glow | Simple flat Echo icon for UI | Icons |
| 11:54 | Fractal light sphere | Nested translucent spheres | Pastel multicolour | Glass | Concentric | Inner light | Echo orb inner swirl | Board Echoes |
| 11:58 | Candle with a prismatic flame and star sparkle | **Four-point star sparkle** | Cream, rose, orange, blue | Grain | Teardrop + star | Warm | Star sparkle on harvest and restore | Effects |
| 37:101 | A flower inside a glass bubble in a hand | Life held inside an orb | Pink, aqua, violet | Glass bubble | Sphere | Soft | The Heart orb contains a bloom | Heart |
| 40:105 | Iridescent pearl orb | **White core, prismatic pink, yellow and cyan rim** | `#fdf6e4 #fcc1db #c1b2df` | Pearl, opal | Sphere | Soft halo | **The Echo look**: pearl orbs on tiles and in the UI | Board, all UI counters |
| 40:109 | Cyan spirit-flame creature | Echoes as spirits | `#9be9ec #4b85b3 #294c86` | Cel flame | Swirl | Glow | Restore spirit wisp effect | Effects |
| 40:113 | Electric cyan energy orb | Energy filaments | Cyan, white | Energy | Sphere | Bloom | Heart at full energy / bloom | Heart bloom |

### Tile shards

| Node | What is shown | Distinctive | Palette | Materials | Shapes | Lighting | Translation | Influences |
|---|---|---|---|---|---|---|---|---|
| 11:62 | Porcelain mosaic: sage crackle glaze and floral china | Crackle glaze | `#90a8a1 #d0c6b7 #a58d72 #7b8f86 #ebe4d8` | Glazed ceramic, grout | Irregular shards | Flat | **Greyed (dead) tiles crack like porcelain**; card backs | Greyed tiles, Tide cards |
| 11:66 | Ink drawings of patterned shards | Line-art ornament | Black, paper | Ink | Shard silhouettes | Flat | Ornament linework for card borders | Tide cards |
| 11:70 | Blue-and-white plus floral shard mosaic | Willow pattern blues | Cobalt, white, rose | Ceramic | Shards | Flat | Mosaic card back pattern | Tide card back |
| 12:91 | Ocean creatures arranged in a teal-to-magenta gradient | Colour arranged by depth | Teal to orange to magenta | Flat illustrated | Stacked bands | Flat | Supports the slug palette | Ocean creatures |
| 20:46 | Tarot cards (Priestess, Empress, Emperor, Pontiff) | **Cream frame, roman numeral, spaced-caps underlined title** | `#dfcba9 #ecf5dd #94746e` + card colours | Printed card, grain | Portrait card | Flat | **Tide cards, Drifter cards, mission card** | Tide Shift, character select, mission |
| 73:234, 73:235 | Gold line-art mermaid; glowing mermaid in a forest | Figures drawn in light | Gold on taupe; gold on dark green | Light, line | Flowing | Glow | Story-intro illustration mood (figures of light) | Intro |

### Vector elements (game pieces)

| Node | What is shown | Translation |
|---|---|---|
| 20:50, 20:62 | Watercolour seaweed, coral clip art | Source of the coral and seaweed vectors |
| 37:51 | Sand and coral fragments sheet | Ocean tile scatter |
| 37:55 | Map tileset: lake, mushrooms, mountains, compass | Mushroom-blossom forest mass, compass rose motif |
| 37:47 | "Glowing island" plants: large and small | **Source of the forest vectors** (red, green and starry trees, fern, lily) |
| 37:59 | Coral crabs | Source of the Keeper hermit crab |
| **37:63** | **Isometric floating-island tiles** (grass, water, lava, stone, ice, sand) with rocky undersides | **The tile model**: thick top slab + rocky skirt |
| 37:67, 37:71 | Flower fairies and dryads | Source of four Drifters |
| 77:123, 79:127 | Sea slugs (nudibranchs) on a dark ground | Source of the slug vectors; dark navy ground suits the ocean |
| 1:2, 1:6 | Orchid icons, gradient lotus icon | Pink/blue gradient flower used for restore and bloom |
| 1:10 | Photo of a physical board with standee figures | **Figures as standees** on the board, which suits sprite planes in 3D |

### Supplied vector assets (file `ZzW2qlbLTaRTbQ3XKiW8ql`)

| Node | Asset | Game use |
|---|---|---|
| 14:1220 | Dandelion fairy with staff | **The Wanderer** |
| 15:2054 | Winged pink fairy | **The Trickster** |
| 14:1083 | Hermit crab in teal shell | **The Keeper** |
| 15:2637 | Flower-gown lady, yellow petals | **The Collector** |
| 14:1583 | Leaf-dress dryad, pink hair | **The Archivist** |
| 14:24 / 14:271 / 14:328 | Red mushroom-cap tree / green windswept tree / starry twisted tree | Forest props (grove, glade, ruins) |
| 14:791 / 14:599 | Cyan-pink fern on rock / lily stalk | Forest small props (moonpool edge, glade) |
| 15:6233 / 15:6036 / 15:6384 | Pink coral / teal-orange coral / seaweed | Ocean props (reef, kelp, cave) |
| 15:3210 … 15:5166 | Seven sea slugs | Ocean creatures living on ocean tiles |

### User testing (what to keep)

- Testers liked the aesthetic and interface: "Retained the aesthetic and visual elements that received positive feedback" (48:386).
- Testers asked:
  - "Make the different terrain areas more visible in the board layout" (48:397).
  - "Preferred the previous grid layout" (48:393).
  - "Make the Heart counter easier to understand" (48:397).
- **So:** keep a clear 7×7 grid, make the realms unmistakable, and make the Heart readable at a glance.

## Reference-to-implementation table

| Reference | What the board asks for | Where it appears in the game |
|---|---|---|
| Heart orb on pedestal (10:2), standing stones (10:6), flower in bubble (37:101) | The Heart is a living orb on a slender stem inside a ring of misty stones; brightness shows energy | Board centre tile; Heart meter on host and phone |
| Lavender sky and mist (10:2, 10:6) | Lavender dusk sky with pastel moons, low mist | 3D background, intro, landing |
| Floating-island tiles (37:63, 10:18, 10:22) | Thick grass or water tops on rocky cliff skirts, floating | Every board tile |
| Ribbon banners (37:29) | Curled ribbon labels | Realm labels, round track, phone headers |
| Forest palette and props (10:30, 37:47, 37:13) | Green to lime, pink accents, fireflies, glowing flora | Forest realm tiles and props |
| Ocean palette and props (20:21, 32:9, 20:17) | Navy to cyan, coral pink, rays, bubbles, slugs | Ocean realm tiles, props and creatures |
| Echo pearl (40:105) + star sparkle (11:58) | Iridescent pearl orbs, white core; four-point sparkle | Echo dots on tiles, counters, harvest effect |
| Porcelain crackle (11:62, 11:70) | Grey tiles crack like glazed porcelain | Greyed (dead) tiles; Tide card backs |
| Tarot cards (20:46) | Cream frame, numeral, illustration, spaced-caps title | Tide cards, Drifter selection, mission card, end-screen cards |
| Flower fairies, dryads, crab (37:67, 37:71, 37:59 → vectors) | The five Drifters | Character select, board, leaderboard, phone header, events, end screen |
| Sea slugs (77:123 → vectors) | Ocean life | Roaming on ocean tiles |
| Standee photo (1:10) | Figures stand upright on the board | Drifters as upright sprite standees |
| Dark layered framing (10:34, 20:21) | Dark foreground frame around a bright world | Host screen vignette |
| User testing (48:393, 48:397) | Readable grid, distinct terrain, clear Heart | Camera angle, tile gaps, Heart meter |
