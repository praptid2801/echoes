# Echoes

*Collect Echoes, restore the planet.*

A shared-screen multiplayer game for 3–5 players. One laptop or TV shows the world in 3D; each player's phone is a private controller (secret mission, trades, puzzles, the Tide Shifter's cards).

Collect Echoes, keep the Heart alive, and decide: will you take, or will you restore?

## Play locally

Requires Node.js 22.20 or newer.

```bash
npm install
npm run dev
```

- Shared screen: open http://localhost:5317 and choose **Host on this screen**.
- Phones (same Wi-Fi): open `http://<your-computer's-local-IP>:5317/play` and enter the 4-letter room code.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Game server (port 2567) + client with hot reload (port 5317) |
| `npm test` | Rules engine and multiplayer server tests (real sockets) |
| `npm run e2e` | Browser playthrough: 1 shared screen + 3 phones in Chrome (needs `npm run dev` running) |
| `npm run sim -- 800` | Balance simulation with bots; see `docs/BALANCE_SIM.md` |
| `npm run build` / `npm start` | Production build, then one server for the whole game |
| `npm run typecheck` | TypeScript checks for every package |

## How it is built

- `packages/shared`: the rules engine. Pure, deterministic TypeScript. Every rule value lives in `src/config/`.
- `apps/server`: Colyseus room. Room codes, private delivery to each phone, validation, reconnection and timers. The server is the only authority.
- `apps/client`: React. The shared screen is a React Three Fiber diorama; the phone is a light 2D interface.

Rules follow the rule book in `references/`. All art is original and procedural; no third-party images are shipped.
