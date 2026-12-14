/**
 * The five Drifters [PDF p.3]. Abilities are expressed as rule overrides, so the
 * engine never branches on a character id; it only reads these numbers.
 */
export type CharacterId = 'collector' | 'wanderer' | 'keeper' | 'archivist' | 'trickster';

export interface CharacterOverrides {
  startEchoes?: number;
  moveRange?: number;
  restoreCost?: number;
  solveEchoes?: number;
  stealAmount?: number;
}

export interface CharacterDef {
  id: CharacterId;
  name: string;
  /** one-line ability text shown on selection cards and phones */
  ability: string;
  /** short flavour line */
  lore: string;
  /** primary colour (hex) used for the board token, trail and UI accents */
  color: string;
  /** secondary glow colour */
  glow: string;
  /** emblem glyph key (see client emblem set) */
  emblem: 'shell' | 'feather' | 'lantern' | 'book' | 'mask';
  overrides: CharacterOverrides;
}

export const CHARACTERS: Record<CharacterId, CharacterDef> = {
  collector: {
    id: 'collector',
    name: 'The Collector',
    ability: 'Starts with 3 Echoes',
    lore: 'Keeps every whisper the world lets fall, in shells strung at her hip.',
    color: '#E8A86B',
    glow: '#FFD9A8',
    emblem: 'shell',
    overrides: { startEchoes: 3 },
  },
  wanderer: {
    id: 'wanderer',
    name: 'The Wanderer',
    ability: 'Moves up to 3 tiles',
    lore: 'Rides the in-between currents where the realms fray at the edges.',
    color: '#6FD3C1',
    glow: '#B8FFF1',
    emblem: 'feather',
    overrides: { moveRange: 3 },
  },
  keeper: {
    id: 'keeper',
    name: 'The Keeper',
    ability: 'Restoring costs 1 Echo instead of 2',
    lore: 'Tends the old lanterns. Where she kneels, colour remembers itself.',
    color: '#9BD86A',
    glow: '#DDFFB8',
    emblem: 'lantern',
    overrides: { restoreCost: 1 },
  },
  archivist: {
    id: 'archivist',
    name: 'The Archivist',
    ability: 'Solving a puzzle gives 2 Echoes instead of 1',
    lore: 'Reads the riddles carved in coral and bark, and the world pays in kind.',
    color: '#9C8CFF',
    glow: '#D6CEFF',
    emblem: 'book',
    overrides: { solveEchoes: 2 },
  },
  trickster: {
    id: 'trickster',
    name: 'The Trickster',
    ability: 'Steals 2 Echoes instead of 1',
    lore: 'Smiles like the tide: generous, until it is not.',
    color: '#F07AB0',
    glow: '#FFC4E0',
    emblem: 'mask',
    overrides: { stealAmount: 2 },
  },
};

export const CHARACTER_IDS = Object.keys(CHARACTERS) as CharacterId[];
