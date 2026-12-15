/**
 * Distances over the place graph. "Steps" are links between places.
 */
import { PLACES, placeDef } from './places';

/** Every place within `range` steps, never entering a place `blocked` says is closed. Start included at 0. */
export function placesWithin(from: string, range: number, blocked: (id: string) => boolean = () => false): Map<string, number> {
  const dist = new Map<string, number>([[from, 0]]);
  let layer = [from];
  for (let step = 1; step <= range; step++) {
    const next: string[] = [];
    for (const id of layer)
      for (const n of placeDef(id)?.links ?? []) {
        if (dist.has(n) || blocked(n)) continue;
        dist.set(n, step);
        next.push(n);
      }
    layer = next;
  }
  return dist;
}

/** Shortest number of steps between two places, ignoring walls. Infinity if unknown. */
export function stepsBetween(a: string, b: string): number {
  if (a === b) return 0;
  return placesWithin(a, PLACES.length).get(b) ?? Infinity;
}

/**
 * All shortest routes from `from` to `to` (within `range`, avoiding blocked places).
 * Each route lists the places after the start, ending at `to`.
 */
export function shortestRoutes(
  from: string,
  to: string,
  range: number,
  blocked: (id: string) => boolean = () => false,
): string[][] {
  const dist = placesWithin(from, range, blocked);
  const target = dist.get(to);
  if (target === undefined) return [];
  if (target === 0) return [[]];
  const toEnd = placesWithin(to, target, blocked);
  const routes: string[][] = [];
  const walk = (id: string, path: string[]) => {
    if (path.length === target) {
      if (id === to) routes.push(path.slice());
      return;
    }
    for (const n of placeDef(id)!.links) {
      if (blocked(n)) continue;
      // stay on a shortest route
      if ((toEnd.get(n) ?? Infinity) > target - path.length - 1) continue;
      path.push(n);
      walk(n, path);
      path.pop();
    }
  };
  walk(from, []);
  return routes;
}

export function neighbours(id: string): string[] {
  return placeDef(id)?.links ?? [];
}
