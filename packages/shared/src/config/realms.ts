/**
 * Realms and their kinds of space. Only "the Drowned Kingdom" is named in the PDF;
 * the other names and all space kinds were proposed in planning and approved.
 */
export type RealmId = 'forest' | 'drowned' | 'mistveil' | 'heart';

export interface SpaceKindDef {
  id: string;
  name: string;
}

export interface RealmDef {
  id: RealmId;
  name: string;
  /** base colour for the realm (living) */
  color: string;
  /** accent / glow colour */
  accent: string;
  kinds: SpaceKindDef[];
}

export const REALMS: Record<Exclude<RealmId, 'heart'>, RealmDef> = {
  forest: {
    id: 'forest',
    name: 'Whispering Forest',
    color: '#2F9E6A',
    accent: '#B6F36B',
    kinds: [
      { id: 'grove', name: 'Ancient Grove' },
      { id: 'waterfall', name: 'Veil Falls' },
      { id: 'mushroom', name: 'Mushroom Ring' },
    ],
  },
  drowned: {
    id: 'drowned',
    name: 'Drowned Kingdom',
    color: '#1C8FB0',
    accent: '#6FF2FF',
    kinds: [
      { id: 'reef', name: 'Coral Reef' },
      { id: 'spire', name: 'Sunken Spire' },
      { id: 'kelp', name: 'Kelp Cave' },
    ],
  },
  mistveil: {
    id: 'mistveil',
    name: 'Mistveil',
    color: '#7A5BC7',
    accent: '#E6B8FF',
    kinds: [
      { id: 'stones', name: 'Standing Stones' },
      { id: 'glowwood', name: 'Glow-woods' },
      { id: 'spiritpool', name: 'Spirit Pool' },
    ],
  },
};

export const PLAYABLE_REALMS = ['forest', 'drowned', 'mistveil'] as const;

export const HEART_REALM: RealmDef = {
  id: 'heart',
  name: 'The Heart',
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
