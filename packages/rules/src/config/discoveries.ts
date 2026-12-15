/**
 * Discovery events [RB: "some tiles hide a Discovery, a surprise event when you
 * step on them"]. The rule book doesn't list them, so this pool was designed for the
 * game (approved approach) and is fully editable. A Discovery triggers when a player
 * ends a move on its tile, then disappears. Effects are implemented in engine/game.ts.
 */
export type DiscoveryEffect =
  | 'echoCache'
  | 'heartSpring'
  | 'current'
  | 'carving'
  | 'lantern'
  | 'whirlpool'
  | 'seedPod'
  | 'quietShell';

export interface DiscoveryDef {
  id: DiscoveryEffect;
  name: string;
  /** shown on the main screen and the finder's phone */
  text: string;
  /** relative draw weight */
  weight: number;
}

export const DISCOVERIES: DiscoveryDef[] = [
  { id: 'echoCache', name: 'Echo Cache', text: 'A hollow full of light. +1 Echo.', weight: 3 },
  { id: 'heartSpring', name: 'Heart Spring', text: 'A spring that feeds the Heart. Heart +1.', weight: 2 },
  { id: 'current', name: 'Hidden Current', text: 'A current sweeps you to a neighbouring place.', weight: 2 },
  {
    id: 'carving',
    name: 'Ancient Carving',
    text: 'The carving shows you one Tide card in force (only you). If the tide is calm, it gives you 1 Echo instead.',
    weight: 1,
  },
  { id: 'lantern', name: 'Lost Lantern', text: 'Your next Restore costs 1 Echo less.', weight: 2 },
  { id: 'whirlpool', name: 'Whirlpool', text: 'A whirlpool pulls 1 Echo from you.', weight: 1 },
  {
    id: 'seedPod',
    name: 'Seed Pod',
    text: 'A seed bursts open: the nearest grey place blooms again (Heart +1). If none are grey, +1 Echo.',
    weight: 1,
  },
  { id: 'quietShell', name: 'Quiet Shell', text: 'Your next solved puzzle gives 1 extra Echo.', weight: 2 },
];
