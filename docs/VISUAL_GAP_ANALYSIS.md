# Visual gap analysis

This compares the build as of commit `244403c` with the references in [VISUAL_REFERENCE_ANALYSIS.md](VISUAL_REFERENCE_ANALYSIS.md). Before-screenshots are in `design-validation/before/`.

**Summary:** the current game works, but its look was invented rather than taken from the board.

- It uses a navy "night sky" app theme, frosted-glass rectangles for every panel, and purple gradient buttons.
- The board is a grid of thin coloured slabs. On it sit generated boxes and cones, white glowing dots for Echoes, and capsule-shaped player tokens.
- None of the supplied art is used.
- Emoji stand in for icons.

Every screen needs rebuilding. Only the game logic, networking, layout of information and accessibility labels carry over.

## What can be kept

- All mechanics, the server, the protocol and the tests (none of this is visual).
- The information shown on each screen: which facts appear where on host and phone. Users understood it in testing.
- The component structure in `HostScreen.tsx` and `PhoneApp.tsx` (Intro, Lobby, TopBar, Leaderboard, HeartPanel, Feed, ShiftOverlay, EndScreen; phone tabs). Their markup and styling are rebuilt.
- The React Three Fiber scene setup, camera and token movement. The user chose to keep 3D.
- Story and How to Win text, which comes verbatim from the rule book.

## What must be removed everywhere

- The `.glass` frosted rectangle panels and their blur and shadow.
- The purple gradient `.btn`.
- The navy radial background (`--night-*` tokens).
- Generated props in `Board3D.tsx` (box ruins, cone trees, cylinder kelp, crystal-block Heart) and capsule tokens.
- Plain white additive glow sprites used as Echoes.
- Emoji in UI and narration (🌱 🌊 💜 and others).
- Abstract stroke emblems standing in for Drifters (`ui/Emblem.tsx`).

## Screen by screen

| # | Screen | Current implementation | Intended direction (refs) | What is wrong | Change / rebuild |
|---|---|---|---|---|---|
| 1 | Opening (landing) | Navy gradient, serif title, two purple buttons | Lavender dusk sky with pastel moons (10:2); title on a ribbon (37:29); Drifters as standees (1:10, vectors) | A generic dark web page with no world in it | Rebuild: painted sky backdrop, Drifter line-up, ribbon title, parchment buttons |
| 2 | Story intro | Text panels fading on navy | Painted world vignettes: Heart orb on pedestal (10:2), mist (10:6), forest (10:30) and ocean (32:9) moods | Text on a blank background; no imagery | Rebuild: each panel shows a scene built from the 3D world and the vectors, with text on parchment captions |
| 3 | How to Win | Glass card with bullet list | Parchment scroll (37:33), Echo pearl (40:105), Heart orb | Dashboard card | Rebuild as a parchment scroll with pearl and Heart illustrations |
| 4 | Create room | Landing button only | Same as landing | Just a button | Part of the landing rebuild |
| 5 | Join room (phone) | Dark form with inputs | Ribbon header, parchment form, lavender sky | Generic form | Restyle: parchment card, ribbon title, pearl button |
| 6 | Character selection (phone) | List of rows with abstract emblems | **Tarot cards** (20:46) with the **supplied Drifter art** | Abstract icons, no characters | Rebuild: five tarot cards (art, numeral, name, ability) |
| 7 | Player lobby (host) | Glass panels: code, player rows, how-to | Room code on a ribbon; joined Drifters standing as standees; parchment how-to | Three dashboard cards | Rebuild: Drifter standee line-up, ribbon code banner, parchment notes |
| 8 | Main game world | Thin flat slabs in 2 colours; boxes, cones and cylinders; white glow dots; capsule tokens; crystal-block Heart | Floating-island tiles with rocky skirts (37:63); supplied plants and creatures; pearl Echoes (40:105); Heart orb on pedestal in standing stones (10:2, 10:6); Drifter standees; lavender sky, mist, fireflies, rays | Generic grid; no supplied art; realms read only by colour; Heart unrecognisable | **Rebuild `Board3D.tsx`** entirely except the camera and movement plumbing |
| 9 | Phone controller | Navy, plain coloured mini-grid with dots, tab bar | Drifter portrait header, pearl Echo counter, tiles coloured as the world, thumb-reach action buttons | Generic app UI; grid colours don't match the world | Rebuild header, mini-map palette and action bar; restyle tabs |
| 10 | Puzzles | Plain dark panels | Parchment, porcelain-shard tiles for jumble letters (11:62) | Generic | Restyle: shards as letter tiles, parchment prompt |
| 11 | Trade | Form rows | Pearl counters, Drifter portraits, parchment offer slip | Generic form | Restyle |
| 12 | Tide Shift (host + phone) | Glass modal with a big countdown number | Tarot cards (20:46) with porcelain mosaic backs (11:70); ornate frame (37:17); standing-stone mist (10:6) | A modal dialog | Rebuild: three face-down tarot cards on host, real cards on the Shifter's phone, numeral and title |
| 13 | Round transitions | Banner text | Ribbon banner unrolling; tide wash over the board | Plain text | Ribbon animation and water-level change in 3D |
| 14 | Leaderboard | Glass card with rows | Portrait medallions with Drifter art, pearl counts | Dashboard list | Rebuild: medallion column on the board edge, no panel |
| 15 | End-game screen | Glass panel with rows | Tarot reveal of missions; Drifters as standees on a podium of island tiles | Generic results list | Rebuild |
| 16 | Next chapter | Button + text | Ribbon "Chapter II" banner over the world | Generic | Restyle |

## Board details

| Element | Now | Should be |
|---|---|---|
| Tile shape | 0.2-high square slab | Thick top (grass/water/sand) over a tapered rocky skirt (37:63); small gaps keep the grid readable |
| Realm identity | Green vs blue colour | Forest: grass tops, trees, fern, lily, fireflies. Ocean: water and sand tops, coral, seaweed, slugs, bubbles, rays |
| Greyed tile | Desaturated colour | Porcelain-crackle grey top (11:62), props faded and grey |
| Blocked tile | Brown cones | Thorn bramble ring with a ribbon "blocked" marker |
| Echo dot | White additive sprite | Iridescent pearl: white core, pink, yellow and cyan rim (40:105) |
| Heart | Crystal box with glow | Orb on a slender pedestal inside 6 standing stones (10:2, 10:6); size and glow track energy |
| Players | Capsule tokens | Drifter standees (the supplied art) on a coloured base ring |
| Sky | Navy with stars | Lavender to indigo dusk, pastel moons, mist (10:2, 10:6) |
| Camera | Slow drift, low angle | Fixed three-quarter view (37:21) so the whole grid reads |
