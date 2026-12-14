/**
 * Tide Shift rule pool.
 *
 * ⚠️ PLACEHOLDER POOL. The PDF says the Tide Shift rules "stay the same as before"
 * (version 1), and the version 1 rule book has not been supplied yet. These rules
 * exist only so the shift / enforce / guess / reveal pipeline can be built and tested.
 * Replace them with the rule book's cards; the engine needs no other change.
 *
 * A rule changes gameplay only through `modifiers`, which the engine folds into the
 * effective rules (see engine/rules.ts). To add a new kind of effect, add a field to
 * TideModifiers and read it in effectiveRules().
 */
import type { RealmId } from './realms';

export interface TideModifiers {
  moveRangeDelta?: number;
  harvestEchoesDelta?: number;
  harvestHeartCostDelta?: number;
  solveEchoesDelta?: number;
  restoreCostDelta?: number;
  restorePointsDelta?: number;
  stealDisabled?: boolean;
  blockDisabled?: boolean;
  tidePerRoundDelta?: number;
  harvestBannedRealms?: RealmId[];
}

export interface TideRuleDef {
  id: string;
  /** what players pick from when guessing (worded as an observation) */
  guessLabel: string;
  /** the full rule, revealed at the end of the chapter */
  revealText: string;
  modifiers: TideModifiers;
  /** true until the real rule book replaces it */
  placeholder: boolean;
}

export const TIDE_RULES: TideRuleDef[] = [
  {
    id: 'greedy-current',
    guessLabel: 'Harvesting wounds the Heart more deeply',
    revealText: 'The Greedy Current: every Harvest now costs the Heart 2.',
    modifiers: { harvestHeartCostDelta: 1 },
    placeholder: true,
  },
  {
    id: 'heavy-water',
    guessLabel: 'Everyone moves one tile less',
    revealText: 'Heavy Water: every Drifter moves 1 tile less (minimum 1).',
    modifiers: { moveRangeDelta: -1 },
    placeholder: true,
  },
  {
    id: 'still-hands',
    guessLabel: 'Stealing no longer works',
    revealText: 'Still Hands: Steal is impossible while this tide holds.',
    modifiers: { stealDisabled: true },
    placeholder: true,
  },
  {
    id: 'clear-minds',
    guessLabel: 'Puzzles pay an extra Echo',
    revealText: 'Clear Minds: solving a puzzle gives 1 extra Echo.',
    modifiers: { solveEchoesDelta: 1 },
    placeholder: true,
  },
  {
    id: 'sealed-deep',
    guessLabel: 'The Drowned Kingdom cannot be harvested',
    revealText: 'The Sealed Deep: no Harvest is possible in the Drowned Kingdom.',
    modifiers: { harvestBannedRealms: ['drowned'] },
    placeholder: true,
  },
  {
    id: 'grateful-roots',
    guessLabel: 'Restoring scores an extra point',
    revealText: 'Grateful Roots: every restored tile scores 1 extra point.',
    modifiers: { restorePointsDelta: 1 },
    placeholder: true,
  },
];
