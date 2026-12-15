/**
 * Realms [RB map + zine]. Kind ids carried over from the earlier build, except the forest's
 * 'waterfall' kind, renamed 'waters' so the Lily Pond and the rapids belong to it too.
 *
 * Realms: the Dreaming Forest and the Drowned Kingdom, meeting at
 * the Heart in the centre. Space kinds were proposed in planning and approved.
 */
export type RealmId = 'forest' | 'drowned' | 'heart';

export interface SpaceKindDef {
  id: string;
  name: string;
}

export interface RealmDef {
  id: RealmId;
  name: string;
  /** short name used in rules text ("Kingdom tile") */
  shortName: string;
  /** base colour for the realm (living) */
  color: string;
  /** accent / glow colour */
  accent: string;
  kinds: SpaceKindDef[];
}

export const REALMS: Record<Exclude<RealmId, 'heart'>, RealmDef> = {
  forest: {
    id: 'forest',
    name: 'Dreaming Forest',
    shortName: 'Forest',
    color: '#2F9E6A',
    accent: '#B6F36B',
    kinds: [
      { id: 'grove', name: 'Ancient Grove' },
      { id: 'waters', name: 'Falls and Waters' },
      { id: 'mushroom', name: 'Mushroom Ring' },
    ],
  },
  drowned: {
    id: 'drowned',
    name: 'Drowned Kingdom',
    shortName: 'Kingdom',
    color: '#1C8FB0',
    accent: '#6FF2FF',
    kinds: [
      { id: 'reef', name: 'Coral Reef' },
      { id: 'ruins', name: 'Sunken Ruins' },
      { id: 'kelp', name: 'Kelp Cave' },
    ],
  },
};

export const PLAYABLE_REALMS = ['forest', 'drowned'] as const;

export const HEART_REALM: RealmDef = {
  id: 'heart',
  name: 'The Heart',
  shortName: 'Heart',
  color: '#F3E7FF',
  accent: '#FFFFFF',
  kinds: [{ id: 'heart', name: 'The Heart' }],
};

export function realmDef(id: RealmId): RealmDef {
  return id === 'heart' ? HEART_REALM : REALMS[id];
}

export function kindName(realm: RealmId, kind: string): string {
  return realmDef(realm).kinds.find((k) => k.id === kind)?.name ?? kind;
}
