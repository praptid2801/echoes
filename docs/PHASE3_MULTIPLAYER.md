# Phase 3: the table (multiplayer core)

One shared screen, phones as private controllers, one authoritative server. Built fresh on the
new rules engine; the old `apps/server`, `apps/client` and `packages/shared` are untouched.

## Run it

```bash
npm run dev:new        # room server :2570, shared screen :5320, phones :5321/play/
```

Open http://localhost:5320 on the big screen. Phones on the same Wi-Fi scan the QR code (it
points at this Mac's network address) or open `http://<mac-ip>:5321/play/` and type the code.
Three players are needed; the lobby's "Computer player" seat fills in for practice.
`http://localhost:5320/?spike` is still the single-player walking test from Phases 1–2.

```bash
npm run test:new       # rules, world, protocol, zones, and the room over real WebSockets
npm run e2e:table      # 1 screen + 3 phones (real browsers) play a whole chapter
```

## Pieces

| Package | What it is |
|---|---|
| `packages/protocol` | Message names, payload types and input validation shared by all three apps |
| `apps/room` | Colyseus room around `@echoes/rules`: seats, timers, delivery, computer players, `/health`. In production it also serves the built screen at `/` and the phone app at `/play` |
| `apps/phone` | Portrait controller, no 3D: join, choose a Drifter, walk (joystick, "Stop here", or a list), act, puzzles, judging, Tide choice, results, secret mission. About 140 KB of script, gzipped |
| `apps/screen` `src/game` | Lobby (code + QR), the painted world with every Drifter, Heart meter with reasons, players, turn banner, event feed, Tide Shift and results |

## Who decides what

- **The server owns every rule.** Phones send commands; the engine accepts or refuses them with
  a reason. Nothing is synced automatically. Everyone gets the public view, each phone only its
  own private view, and events reach only their audience. The screen never sees anything private
  (a test checks that a mission's name never reaches it).
- **The screen owns walking**, because it holds the painted routes:
  phone joystick → server (active player only, before they move) → screen walks the Drifter →
  screen reports where it stands → that phone offers "Stop at …" → `move` command → engine.
  A move picked from the list is walked by the screen along its path, across paintings.
- **Reconnecting.** Phones keep a seat key; a reload or a dropped connection takes the same seat
  back. The screen keeps its key for the tab, so a reload returns to the same table.
- **Repeats.** Commands carry an id, so a double tap or a resend is applied once.

## Phase 4 (full rules on the phone)

The phone has four tabs: **Play**, **Trade** (offers in and out, a new offer with a note),
**Tides** (rules you know, guessing each secret Tide Shift for points) and **Chat** (quick emoji
and text; it also shows on the big screen). Badges show what is waiting, and your turn always
brings you back to Play. During a Tide Shift the others can offer the shifter a trade straight
from the Play tab. The big screen's feed shows accepted trades, that someone guessed (never
whether they were right) and chat.

## Playing on one computer

On the big screen's lobby, type a name under **No phones? Play on this computer** and press Play.
Your controls open in a panel on the right, and computer players fill the seats up to three.
Walk with the arrow keys or WASD (Enter stops on a glowing place), click a glowing place in the
world, or tap a place under **Go straight to**. A rulebook card in the panel explains each step;
hide it with **Hide**. **New table** (top centre) starts again.

Rulebook alignment: restoring is only for the grey place you stand on (`restoreReach: 0`), as the
rulebook says ("Spend 2 Echoes on a grey tile").

## Online play (friends in different places)

- The host opens the game and shares the **Friends somewhere else?** link (`/?join=CODE`).
- A friend opens it on a laptop: their screen joins the table as a **viewer** (public information only, up to 8 per table), and they play from the panel beside it, exactly like playing on one computer.
- Anyone can also scan the QR code with a phone: the phone is a **controller** (stick to walk, round buttons to act). On the big screen or a friend's laptop, the world shows what happens.
- The host's tab must stay open: it is the shared screen that walks the Drifters for everyone.
- Fewer than 3 people: **Begin with N computer players** fills the empty seats.
