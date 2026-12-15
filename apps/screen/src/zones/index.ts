import { forestFalls } from './forestFalls';
import { forestPond } from './forestPond';
import { heart } from './heart';
import { kingdomCity } from './kingdomCity';
import { kingdomRuins } from './kingdomRuins';
import type { ZoneDef } from './types';

export const ZONE_DEFS: Record<string, ZoneDef> = Object.fromEntries(
  [heart, forestFalls, forestPond, kingdomCity, kingdomRuins].map((z) => [z.id, z]),
);
