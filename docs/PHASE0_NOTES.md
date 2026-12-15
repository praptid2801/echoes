# Phase 0: foundations (done, awaiting sign-off)

## What exists now

| Package | What it is | Tests |
|---|---|---|
| `packages/world` (`@echoes/world`) | Realms, the 25 places, the routes between them, zones (one per painting), graph helpers. Pure data. | 7 |
| `packages/rules` (`@echoes/rules`) | The rules engine, ported from the earlier `packages/shared` onto the place graph. Configs, characters, missions, Tide cards, Discoveries, puzzles, scoring, views, bots, balance simulator. | 73 |

`npm run test:new` runs both (80 passing). `npm run typecheck:new` typechecks both. `npm run sim` runs the balance simulator.

The earlier code (`packages/shared`, `apps/*`) is untouched and still runs; it gets retired once the new server and screen replace it. A backup of the whole working tree from before Phase 0 is in `~/Developer/echoes-3d/backups/fresh-start-*/`.

## The map

The Heart Shrine is the hub. Each realm has 12 places in two zones (one per realm painting), with 4 places of each of its 3 kinds. Root Hollow ↔ Kelp Cave is a root tunnel under the water, so the realms also meet at the far end.

```mermaid
graph LR
  H((Heart Shrine))
  subgraph Forest falls
    fb[Mossy Arch Bridge · waters]
    fp[Sunlit Path · grove]
    fr[Crystal Rapids · waters]
    fg[Glowcap Hollow · mushroom]
    ff[Veil Falls · waters]
    fe[The Elder Tree · grove]
  end
  subgraph Forest pond
    ft[Toadstool Ring · mushroom]
    fa[Ruined Arches · grove]
    fl[Lily Pond · waters]
    fo[Root Hollow · grove]
    fm[Mushroom Bank · mushroom]
    fy[Fairy Ring · mushroom]
  end
  subgraph Crystal City
    kb[Drowned Bridge · ruins]
    ks[Lantern Steps · ruins]
    kc[Coral Garden · reef]
    kk[Kelp Forest · kelp]
    kj[Jellyfish Drift · reef]
    kp[Crystal Spire · ruins]
  end
  subgraph Sunken Ruins
    kh[Swaying Hollow · kelp]
    ka[Sunken Archway · ruins]
    kt[Coral Terrace · reef]
    kv[Kelp Cave · kelp]
    kg[Bubble Grotto · kelp]
    kr[Crystal Reef · reef]
  end
  H --- fb & fp & kb & ks
  fb --- fp & fr
  fp --- fg & fe
  fr --- ff & fg
  fg --- fe & ft
  ff --- ft
  fe --- fa
  ft --- fl
  fa --- fl & fo
  fl --- fm
  fo --- fy
  fm --- fy
  kb --- ks & kc
  ks --- kk & kp
  kc --- kj & kk
  kk --- kp & kh
  kj --- kh
  kp --- ka
  kh --- kt
  ka --- kt & kv
  kt --- kg
  kv --- kr
  kg --- kr
  fo --- kv
```

From the Heart, 10 places light up with a move of 2, 16 with the Wanderer's 3. The farthest place is 5 steps from the Heart.

## Decisions made in the port (please confirm)

1. **Tiles become places; range is counted in steps along routes.** "Diagonals" no longer apply. Move 2 (Wanderer 3), Block within 2, Restore on your place or one step away (the earlier build's decision), Steal at your place, Great Migration and Hidden Current go to a neighbouring place.
2. **25 places instead of 49 tiles**, and **Discoveries go from 6 to 3**, keeping the same share of the map.
3. **"The map reshuffles" each chapter** now means: every place is living with an Echo again, Discoveries are hidden somewhere new, everyone returns to the Heart. The places themselves are fixed by the paintings.
4. **The forest kind "waterfall" is now "waters"** ("Falls and Waters"), so the Lily Pond and the rapids belong to it. Other kinds are unchanged: grove, mushroom; reef, ruins, kelp.
5. Player-facing text says "place" and "steps" instead of "tile". The rulebook's Tide card wording follows ("Moving onto a Kingdom place costs 1 Echo").
6. One logic puzzle asked how many tiles you reach in one grid step. It was replaced with a Heart arithmetic question.

No other rule changed: all 73 earlier engine tests were carried over and pass on the new map.

## Balance: new map against the old grid (600 bot chapters per table size)

| | Old grid 3p / 4p / 5p | New map 3p / 4p / 5p |
|---|---|---|
| World fell silent | 11.0% / 12.8% / 16.7% | 13.5% / 15.3% / 17.8% |
| Chapter length (estimate) | 17.5 / 21.2 / 25.0 min | 17.6 / 21.5 / 25.3 min |
| Explorer mission completed | 19.5% / 18.8% / 17.7% | 7.6% / 7.4% / 4.7% |
| Deep Diver completed | 51.9% / 54.7% / 54.6% | 77.0% / 77.1% / 75.9% |

Character win shares are within a few points of the grid.

**What changed:**
- The map is more spread out, so the Explorer mission is harder.
- The Kingdom bridge is one step from the Heart, so Deep Diver is easier.
- The Heart falls silent slightly more often.

The bots don't chase missions, so these are signals to retune in Phase 4, not verdicts.

**Problems the old grid already had** (not caused by the port):
- Merchant, Tide Reader and Gatekeeper are almost never completed, because the bots don't trade, guess or block much.
- The Collector and the Keeper win most often.
- The world almost never blooms.
- Chapters run under the 25–30 minute target for 3–4 players.

These are on the list for the Phase 4 balance pass.
