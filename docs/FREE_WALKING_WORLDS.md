# Free walking in the 3D worlds

The shared screen no longer shows a board. It shows a 3D floating island built in Unity
(`apps/world-unity`), where the Dreaming Forest, the Drowned Kingdom and the Heart are walkable
places. The plants, corals, creatures and Drifters are the team's own illustrations, standing in
the world like a pop-up book. The master painting is the sky behind the island.

## What changed for players

- **On your turn, you walk.** Your phone shows a joystick. Drag it and your Drifter walks
  through the world on the big screen; up walks into the screen. Places you can reach glow.
- **Stop here** makes the place under your Drifter your move for the turn. Then you act there
  (harvest, solve, restore, steal, block) or rest, exactly as before.
- **Walking back** to where you started cancels the walk, and you can act from your place.
- The phone's map still works: tapping a glowing place moves you there directly.
- Only the player whose turn it is walks. Everyone else watches, as before.

## What did not change (the rules)

Every rule in the rulebook is untouched. In particular:

- **Move range:** a turn's move still reaches up to 2 places (3 for the Wanderer), thorn walls
  still block, and entry tolls still apply. The server keeps a walking Drifter inside the
  places it could legally move to, and **Stop here** is the same `move` command as before,
  checked by the same rules engine.
- Turns, timers, Echoes, the Heart, Tide Shifts, missions, trading, puzzles and scoring.
- Each chapter's random layout of places. The island is rebuilt from it.

## Privacy

The 3D world only receives public information: the public view, the walking Drifter's position
and public events. The glowing walk area comes from public facts only (the board, thorn walls
and the walker's character). Tide cards never change move range, so the walk area cannot
reveal a hidden rule. Secret missions, held Tide cards and private Echo counts never reach the
shared screen.

## How it fits together

```
phone joystick ──steer {dx,dy} ~10/s──▶ server (TidesRoom)
                                          │ simulates the walk 20×/s inside the legal area
                                          │ (packages/shared/src/engine/walk.ts)
                    ◀──walk {x,y,area}─────┤ broadcast to every device
host page (React HUD) ─SendMessage─▶ Unity WebGL world (apps/client/public/world)
phone "Stop here" ──command move──▶ rules engine (unchanged validation)
```

- `packages/shared/src/engine/walk.ts`: the walk rules, as pure functions.
- `apps/server/src/TidesRoom.ts`: the `steer` message, the walk simulation and the `walk` broadcast.
- `apps/client/src/phone/Joystick.tsx` and `PhoneApp.tsx`: the joystick and **Stop here**.
- `apps/client/src/host/UnityWorld.tsx`: loads the Unity build. It falls back to the old
  board if the build is missing, so the game is always playable.
- `apps/world-unity`: the Unity 6 URP project, set up with gamekit's Claude commands and skills.
  Rebuild with the menu **Echoes > Build WebGL**, or headless:
  `Unity -batchmode -quit -projectPath apps/world-unity -buildTarget WebGL -executeMethod Echoes.EditorTools.Tools.BuildWebGL`.
