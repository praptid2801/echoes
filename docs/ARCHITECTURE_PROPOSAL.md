# Echoes: architecture proposal (fresh implementation)

Status: **awaiting owner approval**. Nothing is built yet.
Sources read: `FRESH_START_HANDOFF.md`, the rulebook PDF (wins on conflicts), the design doc v2, the master image and the six realm paintings. The ideation deck was not opened (background only).

---

## 0. The core problem, stated honestly

The owner wants two things that pull against each other:

1. The realms must **look exactly like the reference paintings**, using the master image **directly**.
2. Players must **roam freely in 3D**.

A painting is one view from one camera. The previous attempt tried to rebuild the paintings as a 3D world out of flat SVG cut-outs on procedural terrain. It looked like neither the paintings nor a real 3D game. A hand-modelled rebuild was rejected as "wonky".

**My answer: painted 2.5D dioramas (the "HD-2D" approach).** Each realm is built *from its own paintings*: the paintings are split into depth layers and projected onto real 3D geometry, so the camera sees the actual painted pixels. Live 3D elements sit inside them: water, waterfalls, light shafts, particles, the Heart crystal, Echo orbs, thorn walls and the Drifters. The camera moves freely **within a cone around the painting's original viewpoint** (dolly, pan, follow, a limited orbit), which is where projected art stays correct. Drifters walk anywhere on the painted paths, bridges and plazas.

This trades a fully seamless open world for fidelity to the owner's art. That is the trade the owner's own feedback points to. A visual spike (Phase 1) proves it on one realm before anything else is built.

---

## 1. Proposed game architecture

**Recommendation: one web stack, no Unity at runtime.**

```
apps/server   Node + Colyseus     authoritative game room, walking sim, private views, timers
apps/screen   React + three.js    shared screen: story intro, 3D realms, Heart meter, leaderboard
              (React Three Fiber)
apps/phone    React (mobile web)  private controller: joystick, actions, puzzles, trades, tide
packages/rules                    pure TypeScript rules engine (ported, see below)
packages/world                    realm data: places, links, walk paths, camera rails (shared by server + screen)
tools/art     Python + Blender    reproducible pipeline: paintings → depth layers → glTF dioramas
```

One repo, one language, one server, one Render web service. Screen and phone can be one Vite app with two routes or two entry points (decided in Phase 0).

### Why not Unity (independent evaluation)

| Factor | Unity 6 (WebGL or desktop) | three.js in the browser |
|---|---|---|
| Phones | Must be web anyway; Unity adds a second codebase and a bridge | Same stack as the screen |
| Hosting on Render | WebGL build 50 MB+; desktop build means a download | Static files + one Node service |
| Visual iteration | Rebuild of minutes per change (the main failure last time) | Hot reload in under a second; side-by-side compare loop is cheap |
| What the look needs | Projected painted layers, shaders, bloom, particles | All available (three.js postprocessing, custom shaders) |
| Rules engine | Rewrite in C# or bridge to TS | Reuse the tested TS engine directly |

Unity's lighting and editor are better for *modelled* 3D worlds, but this look comes from the paintings, not from lighting. The handoff also records that the Unity layering made iteration slow and fragile.

**If the owner still wants Unity** (for example for the course brief), the fallback is a **Unity desktop build for the shared screen only**, talking to the same Node server over WebSocket (no WebGL embed, no React wrapper). Phones and server stay web. It costs about one extra phase and gives up public web hosting of the screen.

### Tools

- **Blender (with MCP):** offline only. Builds the projected depth meshes, bakes textures, exports glTF. Scripted in `tools/art/` so every realm can be rebuilt from the paintings with one command.
- **Depth Anything V2** (already installed locally): depth maps for each painting.
- **gamekit-cli:** a Unity project scaffolder plus Claude slash-commands for Unity. Useful only if we use Unity. Not part of the recommended stack.
- **Playwright:** automated multi-phone playthroughs and screenshots for visual review.

### What is reused from the previous attempt (inspected, not assumed)

| Part | Verdict |
|---|---|
| `packages/shared` rules engine, configs, missions, Tide cards, puzzles, scoring, bots (3.1k lines, **73/73 tests pass**) | **Port it.** The logic is solid and tagged by rule source. Its geometry is tied to a 7×7 grid (`Pos{x,y}`, Chebyshev distance), so the board layer is replaced with a place graph; everything else carries over with its tests. |
| Colyseus server, React client, three.js `Board3D`, Unity project, free-walk layer | **Not reused.** Rebuilt clean. |
| Master depth map (`~/Developer/echoes-3d/textures/master_disparity.npy`) | Reuse as a starting point for the overview. |
| Rasterised SVG pieces and Drifter pieces | Evaluate in Phase 1 for Drifters and props. |
| `apps/client/src/story.ts` | Reuse the text. |

---

## 2. Development workflow

1. **Phase gates.** Each phase ends with something playable or viewable, a short demo note, and owner sign-off before the next phase. No commits, pushes or deploys unless asked.
2. **Visual loop (the fix for last time):** every visual pass is rendered from fixed cameras and saved as a **side-by-side sheet next to the reference painting** (`design-validation/`). I judge it against the reference before showing it. Nothing is shown that I would reject myself.
3. **Rules first, in tests:** every rule change goes through `packages/rules` with a test that cites the rulebook line.
4. **Data-driven world:** places, links, kinds and camera rails live in data files, so tuning the map does not touch code.
5. **Backups** before any destructive step. The old implementation is moved to an `archive/` branch or folder only with approval, never deleted.

### Phases

| Phase | Deliverable | Gate |
|---|---|---|
| 0. Foundations | Clean repo layout, ported rules engine on a place graph, tests green | Tests pass; mechanics mapping approved |
| **1. Visual spike** | **Dreaming Forest** as a painted diorama with water, light, one Drifter walking the paths, camera rails | **Side-by-side with the forest paintings. Owner approves the look before anything else.** |
| 2. All realms | Heart sanctuary, Drowned Kingdom, master-image overview, fly-overs between realms | Side-by-side review of all three |
| 3. Multiplayer core | Server room, phone join, character pick, turns, walking, all 5 actions, Heart meter with reasons | 3 phones play a full chapter on LAN |
| 4. Full rules | Puzzles, trades, missions, Discoveries, Tide Shifts, guesses, scoring, chapters | Bot and Playwright full-game runs |
| 5. Story and polish | Animated zine intro, "How to win", end screen and real-world reveal, audio, juice | Owner playtest |
| 6. Ship | Performance pass, Render deploy, verified public URL | Owner approval to publish (it publishes the owner's art) |

---

## 3. Constructing the three connected realms

### Layout (from the master image)
Three floating sky islands: **Dreaming Forest** front-left, **the Heart** top-centre, **Drowned Kingdom** front-right, joined by stone bridges and waterfalls. The Heart is the hub; both realms connect to it, and to each other by the lower bridge.

### The overview: the master image, used directly
The master is projected onto its depth mesh as the **world map**. The game opens on it, shows where every Drifter is, and the camera flies across it from realm to realm. It is also the "where am I" view between turns.

### Each realm: a painted diorama
For each realm, the pipeline in `tools/art/` does:
1. **Depth** for each painting (Depth Anything V2).
2. **Layer split** into 3–5 depth bands (sky/far, mid, near, foreground framing), with the gaps behind foreground objects filled (OpenCV inpainting plus cleanup; the limited camera cone keeps gaps small).
3. **Projection** of each band onto displaced geometry in Blender, baked to textures, exported as glTF.
4. **Walkable area**: a hand-authored navigation mesh that follows the painting's real paths: the forest's stone path, arched bridge and pond banks; the Heart's steps and shrine plaza; the Kingdom's bridge, plazas and city steps.
5. **Live layer** in real 3D on top:
   - Forest: flowing water shader, animated waterfalls, sun shafts, fireflies, swaying foliage.
   - Heart: a real faceted pink crystal heart with gold orbit rings and bloom, floating crystals, petals.
   - Kingdom: caustics, light shafts, bubbles, drifting jellyfish, swaying kelp, fish schools.

Each realm uses both of its paintings: one as the main stage, the other as a second zone of the same realm (the forest bridge and waterfalls, then the lily pond) linked by a walkable path.

### Drifters and props
Drifters are large, readable 2D-in-3D characters (billboards with outline and glow, in the HD-2D style), so they match the painted world and are easy to spot. Echo orbs, grey damage, thorn walls and the active-player ring are real 3D effects placed at each place.

### Places in the world, not a grid
- Each realm has named **places** that are real landmarks in its painting, for example *Mossy Bridge*, *Lily Pond*, *Waterfall Ledge*, *Heart Shrine*, *Sunken Archway*, *Coral Garden*, *Crystal Spire*.
- About **24–28 places** in all (the old grid had 49; the paintings support fewer, more readable places). Final count tuned with the balance simulator so a game still takes 25–30 minutes.
- Each realm has at least 3 **kinds** of place (needed by the Explorer mission).
- Places are linked by walkable routes. **Distance is counted in links ("steps"), not grid squares.**

---

## 4. Implementing the original mechanics

All rules come from the rulebook; the engine is server-authoritative and pure (no rendering code).

| Rule | Implementation |
|---|---|
| Move up to 2 (Wanderer 3) | All places within 2 links light up as glowing landing rings. On your turn your Drifter walks freely with the phone joystick; you can only **stop** on a lit place. |
| Harvest / Solve / Restore / Steal / Block | Phone action buttons after you stop. Ported from the tested engine. |
| Grey places, Echo dots, Discoveries | State per place, shown in 3D (desaturated ground decal, orbs, hidden until stepped on). |
| Block | Thorn wall for **1 round** (rulebook). Heart place can never be blocked. "Within 2 steps" = within 2 links. |
| Steal limit | Not from the same player two turns in a row. |
| Heart | Starts 6, max 12. Harvest −1, Restore +1, **Tide −1 every 2 rounds** (rulebook). Bloom at 12 (+2 all); silence at 0 (most-restored wins). Big meter on screen with the reason for every change ("−1 Riya harvested"). |
| Characters | The five abilities, data-driven. |
| Missions | Dealt privately; checked by the engine. |
| Tide Shifts | After rounds 3 and 6; shifter rule (most restored, tie → fewer Echoes); 3 cards + Calm Tide on the shifter's phone; 30 s bargaining; secret enforcement; guesses (1 Echo, +2, revealed only to the guesser). All 8 cards enforced. |
| Trades | Offer from any phone at any time, confirm on the other phone. |
| Puzzles | Timed: jumble, riddle, logic, memory, troop; no repeats in a game; The Dimming Glow halves timers. |
| Scoring and chapters | As the rulebook; after 8 rounds, continue: scores and Heart carry over, map reshuffles (Echoes, grey places, Discoveries; the realms themselves stay), new missions and Tide cards. |

**Interpretations needing approval:** "tiles" become places and "diagonals" no longer apply (range is counted in links). No other mechanic changes.

---

## 5. Multiplayer and phone controllers

- **Colyseus room**, server-authoritative. The screen is a client with the `screen` role; each phone is a `player`.
- **Join:** the screen shows a 4-letter code and a QR code; phones open the URL, enter code and name, pick a character.
- **Private state** is sent per client only (missions, chosen Tide card, guess results, puzzle answers never broadcast). The public state carries only what the screen shows. Tested explicitly.
- **Walking:** the phone joystick sends steer input at about 20 Hz; the server moves the Drifter along the navigation mesh and broadcasts positions; the screen interpolates. Only the active player can walk.
- **Reconnect:** each phone keeps a seat token; reloading the page or a dropped connection returns you to your seat.
- **Practice mode:** bots can fill seats (useful for testing and solo demos).
- **Phone UI:** portrait, large touch targets, works on iOS Safari and Android Chrome, no install.

---

## 6. Testing and validation

| Layer | How |
|---|---|
| Rules | Ported 73 tests plus new place-graph tests; every rule cites its rulebook line. |
| Balance | Bot simulator runs hundreds of chapters: game length, Heart outcomes, Harvest vs Solve, Steal/Block impact (the doc's open questions). |
| Server | Room tests with fake clients, including **privacy tests** that assert no private field reaches another client. |
| End to end | Playwright drives one screen and 3–5 phones through a full chapter, including trades and both Tide Shifts. |
| Visual | Fixed-camera screenshots of each realm beside its reference painting in `design-validation/`; reviewed before each showing. |
| Performance | 60 fps on a laptop integrated GPU at 1080p; first load under about 25 MB; phone page under 1 MB. |
| Real devices | LAN playtest with real phones before deploy. |
| Deploy | Render URL checked end to end before it is called hosted. |

---

## Decisions for the owner

1. **Engine:** web (three.js) as recommended, or the Unity-desktop-screen fallback?
2. **Places instead of tiles:** movement range counted in links between landmarks.
3. **The visual approach:** painted 2.5D dioramas with a free camera inside a limited cone, proven on the Dreaming Forest in Phase 1 before the rest is built.
