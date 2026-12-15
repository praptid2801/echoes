/**
 * The chapter's map state on top of the fixed world (replaces the old grid board).
 * The realms, places and routes are fixed by the art; what a new chapter reshuffles
 * is which places hide Discoveries [PDF: "the map reshuffles"], and every place is
 * living again with an Echo.
 */
import { HEART_PLACE, PLACES, placesWithin, shortestRoutes, stepsBetween } from '@echoes/world';
import { DISCOVERIES, type DiscoveryEffect } from '../config/discoveries';
import { nextRandom, shuffle, type RngHost } from './rng';
import type { GameState, Place } from './types';

/** Weighted random Discovery effect. */
export function drawDiscovery(rng: RngHost): DiscoveryEffect {
  const total = DISCOVERIES.reduce((a, d) => a + d.weight, 0);
  let roll = nextRandom(rng) * total;
  for (const d of DISCOVERIES) if ((roll -= d.weight) < 0) return d.id;
  return DISCOVERIES[0].id;
}

/**
 * Fresh map for a chapter: every realm place is living with an Echo; `discoveries`
 * places hide a Discovery, never right next to the Heart (so the first moves don't
 * all hit one).
 */
export function generatePlaces(rng: RngHost, discoveries = 0): Place[] {
  const places: Place[] = PLACES.map((d) => ({
    id: d.id,
    realm: d.realm,
    kind: d.kind,
    grey: false,
    echo: d.realm !== 'heart',
    discovery: null,
    thorn: null,
  }));
  const spots = shuffle(
    rng,
    places.filter((p) => p.realm !== 'heart' && stepsBetween(p.id, HEART_PLACE) >= 2),
  );
  for (const p of spots.slice(0, discoveries)) p.discovery = drawDiscovery(rng);
  return places;
}

export function placeAt(state: GameState, id: string): Place | undefined {
  return state.places.find((p) => p.id === id);
}

const thornCheck = (state: GameState) => (id: string) => !!placeAt(state, id)?.thorn;

/** Places reachable in up to `range` steps, never entering a thorn wall. Start included at 0. */
export function reachable(state: GameState, from: string, range: number): Map<string, number> {
  return placesWithin(from, range, thornCheck(state));
}

/**
 * The route taken to `to`: among all shortest routes, the one that passes through the
 * most place kinds the player has not visited yet (so moving is never worse for the
 * Explorer mission than it could be). Returns places after the start, ending at `to`.
 */
export function bestPath(state: GameState, from: string, to: string, range: number, visited: Set<string>): string[] | null {
  const routes = shortestRoutes(from, to, range, thornCheck(state));
  if (!routes.length) return null;
  let best = routes[0];
  let bestScore = -1;
  for (const route of routes) {
    const seen = new Set<string>();
    let score = 0;
    for (const id of route) {
      const p = placeAt(state, id)!;
      const key = `${p.realm}:${p.kind}`;
      if (p.realm !== 'heart' && !visited.has(key) && !seen.has(key)) score++;
      seen.add(key);
    }
    if (score > bestScore) {
      bestScore = score;
      best = route;
    }
  }
  return best;
}

export { stepsBetween };
