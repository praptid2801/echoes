/**
 * Tide cards [RB "Inside panel 3"]. A card changes gameplay only through its
 * `modifiers`, which the engine folds into the effective rules (engine/rules.ts).
 * To add a card with a new kind of effect: add a field to TideModifiers, read it in
 * effectiveRules(), and enforce it where the action is validated.
 *
 * Interpretations of the rule book's one-line rules are noted per card and in
 * docs/GAME_BALANCE.md.
 */
import type { RealmId } from '@echoes/world';

export interface TideModifiers {
  harvestEchoesDelta?: number;
  harvestHeartCostDelta?: number;
  /** Echoes from each harvest that go to the Heart instead of the player (+1 Heart each) */
  harvestToHeart?: number;
  /** multiply puzzle time limits */
  puzzleTimeMultiplier?: number;
  /** Echo cost to end a move on a tile of this realm */
  enterCost?: { realm: RealmId; echoes: number };
  /** Echo dots drift to a neighbouring tile at the end of every round */
  echoMigration?: boolean;
  /** at the end of every round, lose `penalty` points if holding more than `above` Echoes */
  hoardLimit?: { above: number; penalty: number };
  /** no trading while either player stands in these realms */
  tradeBannedRealms?: RealmId[];
  /** players standing in these realms can only chat in emoji */
  emojiOnlyRealms?: RealmId[];
}

export interface TideRuleDef {
  id: string;
  /** card name, e.g. "The Silent Forest" */
  name: string;
  /** the rule as printed in the rule book */
  ruleText: string;
  modifiers: TideModifiers;
}

/** The "change nothing" choice [RB]. It is a valid guess too. */
export const CALM_TIDE = { id: 'calm', name: 'Calm Tide', ruleText: 'Nothing changes.' } as const;

export const TIDE_RULES: TideRuleDef[] = [
  {
    id: 'silent-forest',
    name: 'The Silent Forest',
    ruleText: 'Players in the forest can only chat in emoji',
    // Enforced on the in-game table chat (phones).
    modifiers: { emojiOnlyRealms: ['forest'] },
  },
  {
    id: 'hungry-tide',
    name: 'The Hungry Tide',
    ruleText: 'Moving onto a Kingdom place costs 1 Echo',
    // Interpretation: ending a move on a Drowned Kingdom tile costs 1 Echo; with none, you can't.
    modifiers: { enterCost: { realm: 'drowned', echoes: 1 } },
  },
  {
    id: 'great-migration',
    name: 'The Great Migration',
    ruleText: 'Echoes drift to a new place every round',
    modifiers: { echoMigration: true },
  },
  {
    id: 'greedy-roots',
    name: 'The Greedy Roots',
    ruleText: 'Holding more than 6 Echoes costs 1 point each round',
    modifiers: { hoardLimit: { above: 6, penalty: 1 } },
  },
  {
    id: 'broken-current',
    name: 'The Broken Current',
    ruleText: 'No trading in Kingdom places',
    // Interpretation: blocked if either the sender or the receiver stands on a Kingdom tile.
    modifiers: { tradeBannedRealms: ['drowned'] },
  },
  {
    id: 'shared-heart',
    name: 'The Shared Heart',
    ruleText: 'Every harvest gives 1 Echo to the Heart (+1)',
    // Interpretation: 1 of the harvested Echoes goes to the Heart (player +1, Heart +1 back).
    modifiers: { harvestToHeart: 1 },
  },
  {
    id: 'hollow-bargain',
    name: 'The Hollow Bargain',
    ruleText: 'Harvest gives 4 Echoes, but the Heart loses 2',
    modifiers: { harvestEchoesDelta: 2, harvestHeartCostDelta: 1 },
  },
  {
    id: 'dimming-glow',
    name: 'The Dimming Glow',
    ruleText: 'Puzzle timers are halved',
    modifiers: { puzzleTimeMultiplier: 0.5 },
  },
];

export function tideCardName(id: string): string {
  if (id === CALM_TIDE.id) return CALM_TIDE.name;
  return TIDE_RULES.find((r) => r.id === id)?.name ?? id;
}
