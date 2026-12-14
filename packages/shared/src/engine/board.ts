import { PLAYABLE_REALMS, REALMS, type RealmId } from '../config/realms';
import { nextRandom, shuffle, type RngHost } from './rng';
import type { Pos, Tile } from './types';

export const DIRS: Pos[] = [
  { x: -1, y: -1 }, { x: 0, y: -1 }, { x: 1, y: -1 },
  { x: -1, y: 0 },                   { x: 1, y: 0 },
  { x: -1, y: 1 },  { x: 0, y: 1 },  { x: 1, y: 1 },
];

export const samePos = (a: Pos, b: Pos) => a.x === b.x && a.y === b.y;
export const posKey = (p: Pos) => `${p.x},${p.y}`;
/** King-move distance: diagonals count as one step. */
export const chebyshev = (a: Pos, b: Pos) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

export function inBounds(size: number, p: Pos) {
  return p.x >= 0 && p.y >= 0 && p.x < size && p.y < size;
}

export function tileAt(board: Tile[], size: number, p: Pos): Tile | undefined {
  return inBounds(size, p) ? board[p.y * size + p.x] : undefined;
}

/**
 * Builds a board: the Heart in the centre and three realms as equal-sized
 * sectors around it (like slices of a round island), with slightly jittered
 * borders so every layout feels hand-drawn. Every realm touches the Heart.
 * Each realm gets all three of its kinds of space, spread evenly. A new seed
 * gives a new layout (used when a chapter reshuffles the map).
 */
export function generateBoard(rng: RngHost, size: number): { board: Tile[]; heartPos: Pos } {
  const c = Math.floor(size / 2);
  const heartPos = { x: c, y: c };
  const owner = new Map<string, RealmId>();
  owner.set(posKey(heartPos), 'heart');

  const realms = shuffle(rng, PLAYABLE_REALMS);
  const rotation = nextRandom(rng) * Math.PI * 2;
  const mirror = nextRandom(rng) < 0.5 ? -1 : 1;
  const cells: { p: Pos; angle: number }[] = [];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      if (x === c && y === c) continue;
      const a = Math.atan2(y - c, (x - c) * mirror) + rotation;
      cells.push({ p: { x, y }, angle: ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) });
    }
  cells.sort((a, b) => a.angle - b.angle);
  const per = cells.length / realms.length;
  cells.forEach((cell, i) => owner.set(posKey(cell.p), realms[Math.min(realms.length - 1, Math.floor(i / per))]));

  // Deal kinds evenly within each realm.
  const kindsFor: Record<string, string[]> = {};
  for (const r of realms) {
    const total = [...owner.values()].filter((v) => v === r).length;
    const ids = REALMS[r].kinds.map((k) => k.id);
    const bag: string[] = [];
    for (let i = 0; i < total; i++) bag.push(ids[i % ids.length]);
    kindsFor[r] = shuffle(rng, bag);
  }

  const board: Tile[] = [];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const realm = owner.get(posKey({ x, y }))!;
      board.push({
        x,
        y,
        realm,
        kind: realm === 'heart' ? 'heart' : kindsFor[realm].pop()!,
        grey: false,
        thorn: null,
      });
    }
  return { board, heartPos };
}

/**
 * Every tile reachable in up to `range` king moves, never entering a thorn wall.
 * Returns a map of tile key -> shortest step count. The start tile is included at 0.
 */
export function reachable(board: Tile[], size: number, from: Pos, range: number): Map<string, number> {
  const dist = new Map<string, number>([[posKey(from), 0]]);
  let layer: Pos[] = [from];
  for (let step = 1; step <= range; step++) {
    const nextLayer: Pos[] = [];
    for (const p of layer)
      for (const d of DIRS) {
        const n = { x: p.x + d.x, y: p.y + d.y };
        const t = tileAt(board, size, n);
        if (!t || t.thorn || dist.has(posKey(n))) continue;
        dist.set(posKey(n), step);
        nextLayer.push(n);
      }
    layer = nextLayer;
  }
  return dist;
}

/**
 * The path taken to `to`: among all shortest routes, the one that passes through the
 * most tile kinds the player has not visited yet (so moving is never worse for the
 * Explorer mission than it could be). Returns tiles after the start, ending at `to`.
 */
export function bestPath(
  board: Tile[],
  size: number,
  from: Pos,
  to: Pos,
  range: number,
  visited: Set<string>,
): Pos[] | null {
  const dist = reachable(board, size, from, range);
  const target = dist.get(posKey(to));
  if (target === undefined) return null;
  if (target === 0) return [];
  let best: Pos[] | null = null;
  let bestScore = -1;
  const walk = (p: Pos, path: Pos[]) => {
    if (path.length === target) {
      if (!samePos(p, to)) return;
      const seen = new Set<string>();
      let score = 0;
      for (const q of path) {
        const t = tileAt(board, size, q)!;
        const key = `${t.realm}:${t.kind}`;
        if (t.realm !== 'heart' && !visited.has(key) && !seen.has(key)) score++;
        seen.add(key);
      }
      if (score > bestScore) {
        bestScore = score;
        best = path.slice();
      }
      return;
    }
    for (const d of DIRS) {
      const n = { x: p.x + d.x, y: p.y + d.y };
      const t = tileAt(board, size, n);
      if (!t || t.thorn) continue;
      // stay on a shortest route
      if (chebyshev(n, to) > target - path.length - 1) continue;
      path.push(n);
      walk(n, path);
      path.pop();
    }
  };
  walk(from, []);
  return best;
}
