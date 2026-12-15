/**
 * The places of the world: real landmarks in the owner's paintings, joined by walkable
 * routes. This replaces the old 7×7 grid. "Move up to 2 tiles" [RB] becomes "move up to
 * 2 steps along routes"; diagonals no longer apply.
 *
 * Layout follows the master image: the Heart on its high island in the centre, the
 * Dreaming Forest to the left, the Drowned Kingdom to the right. Each realm is two
 * zones, one per realm painting. Root Hollow ↔ Kelp Cave is the old root tunnel under
 * the water (zine p.2: "Their roots reached under the water").
 *
 * Every realm has 4 places of each of its 3 kinds (Explorer needs 3 kinds per realm).
 * Positions in the 3D scenes are added in Phase 1; this file is topology and names.
 */
import type { RealmId } from './realms';

export type ZoneId = 'heart' | 'forest-falls' | 'forest-pond' | 'kingdom-city' | 'kingdom-ruins';

export interface PlaceDef {
  id: string;
  name: string;
  realm: RealmId;
  kind: string;
  zone: ZoneId;
  /** ids of places one step away (links are listed once and made two-way below) */
  links: string[];
}

export const ZONES: Record<ZoneId, { name: string; painting: string }> = {
  heart: { name: 'The Heart', painting: 'heart/Floating Crystal Heart Shrine.png' },
  'forest-falls': { name: 'Falls of the Dreaming Forest', painting: 'forest/Enchanted Forest Bridge and Waterfalls.png' },
  'forest-pond': { name: 'Pond of the Dreaming Forest', painting: 'forest/Sunlit Woodland Pond with Lilies.png' },
  'kingdom-city': { name: 'The Crystal City', painting: 'underwater/Enchanted Underwater Crystal City.png' },
  'kingdom-ruins': { name: 'The Sunken Ruins', painting: 'underwater/Enchanted Underwater Ruins.png' },
};

export const HEART_PLACE = 'heart';

const P = (id: string, name: string, realm: RealmId, kind: string, zone: ZoneId, links: string[] = []): PlaceDef => ({
  id,
  name,
  realm,
  kind,
  zone,
  links,
});

const RAW: PlaceDef[] = [
  P(HEART_PLACE, 'The Heart Shrine', 'heart', 'heart', 'heart', ['f.bridge', 'f.path', 'k.bridge', 'k.steps']),

  // Dreaming Forest: kinds grove · waters · mushroom
  P('f.bridge', 'Mossy Arch Bridge', 'forest', 'waters', 'forest-falls', ['f.path', 'f.rapids']),
  P('f.path', 'Sunlit Path', 'forest', 'grove', 'forest-falls', ['f.glowcap', 'f.elder']),
  P('f.rapids', 'Crystal Rapids', 'forest', 'waters', 'forest-falls', ['f.falls', 'f.glowcap']),
  P('f.glowcap', 'Glowcap Hollow', 'forest', 'mushroom', 'forest-falls', ['f.elder', 'f.toadstool']),
  P('f.falls', 'Veil Falls', 'forest', 'waters', 'forest-falls', ['f.toadstool']),
  P('f.elder', 'The Elder Tree', 'forest', 'grove', 'forest-falls', ['f.arches']),
  P('f.toadstool', 'Toadstool Ring', 'forest', 'mushroom', 'forest-pond', ['f.lily']),
  P('f.arches', 'Ruined Arches', 'forest', 'grove', 'forest-pond', ['f.lily', 'f.roots']),
  P('f.lily', 'Lily Pond', 'forest', 'waters', 'forest-pond', ['f.mushbank']),
  P('f.roots', 'Root Hollow', 'forest', 'grove', 'forest-pond', ['f.fairy', 'k.cave']),
  P('f.mushbank', 'Mushroom Bank', 'forest', 'mushroom', 'forest-pond', ['f.fairy']),
  P('f.fairy', 'Fairy Ring', 'forest', 'mushroom', 'forest-pond'),

  // Drowned Kingdom: kinds reef · ruins · kelp
  P('k.bridge', 'Drowned Bridge', 'drowned', 'ruins', 'kingdom-city', ['k.steps', 'k.coral']),
  P('k.steps', 'Lantern Steps', 'drowned', 'ruins', 'kingdom-city', ['k.kelp', 'k.spire']),
  P('k.coral', 'Coral Garden', 'drowned', 'reef', 'kingdom-city', ['k.jelly', 'k.kelp']),
  P('k.kelp', 'Kelp Forest', 'drowned', 'kelp', 'kingdom-city', ['k.spire', 'k.hollow']),
  P('k.jelly', 'Jellyfish Drift', 'drowned', 'reef', 'kingdom-city', ['k.hollow']),
  P('k.spire', 'Crystal Spire', 'drowned', 'ruins', 'kingdom-city', ['k.archway']),
  P('k.hollow', 'Swaying Hollow', 'drowned', 'kelp', 'kingdom-ruins', ['k.terrace']),
  P('k.archway', 'Sunken Archway', 'drowned', 'ruins', 'kingdom-ruins', ['k.terrace', 'k.cave']),
  P('k.terrace', 'Coral Terrace', 'drowned', 'reef', 'kingdom-ruins', ['k.grotto']),
  P('k.cave', 'Kelp Cave', 'drowned', 'kelp', 'kingdom-ruins', ['k.reef']),
  P('k.grotto', 'Bubble Grotto', 'drowned', 'kelp', 'kingdom-ruins', ['k.reef']),
  P('k.reef', 'Crystal Reef', 'drowned', 'reef', 'kingdom-ruins'),
];

/** All places with two-way links. */
export const PLACES: PlaceDef[] = (() => {
  const byId = new Map(RAW.map((p) => [p.id, { ...p, links: [] as string[] }]));
  for (const p of RAW)
    for (const l of p.links) {
      const a = byId.get(p.id)!;
      const b = byId.get(l);
      if (!b) throw new Error(`Place ${p.id} links to unknown place ${l}`);
      if (!a.links.includes(l)) a.links.push(l);
      if (!b.links.includes(p.id)) b.links.push(p.id);
    }
  return [...byId.values()];
})();

const BY_ID = new Map(PLACES.map((p) => [p.id, p]));

export function placeDef(id: string): PlaceDef | undefined {
  return BY_ID.get(id);
}
