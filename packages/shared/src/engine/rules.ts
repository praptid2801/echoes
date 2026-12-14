import { CHARACTERS } from '../config/characters';
import { TIDE_RULES, type TideRuleDef } from '../config/tideRules';
import type { RealmId } from '../config/realms';
import type { GameState, Player } from './types';

/** The numbers that actually apply to one player right now. */
export interface EffectiveRules {
  moveRange: number;
  harvestEchoes: number;
  harvestHeartCost: number;
  harvestToHeart: number;
  solveEchoes: number;
  restoreCost: number;
  restorePoints: number;
  stealAmount: number;
  puzzleTimeMultiplier: number;
  enterCosts: { realm: RealmId; echoes: number }[];
  echoMigration: boolean;
  hoardLimit: { above: number; penalty: number } | null;
  tradeBannedRealms: RealmId[];
  emojiOnlyRealms: RealmId[];
}

export function ruleById(id: string): TideRuleDef | undefined {
  return TIDE_RULES.find((r) => r.id === id);
}

/** Tide cards currently in force (SECRET: never broadcast these mid-chapter). */
export function activeRules(state: GameState): TideRuleDef[] {
  return state.shifts
    .map((s) => (s.chosen ? ruleById(s.chosen) : undefined))
    .filter((r): r is TideRuleDef => !!r);
}

/**
 * Base config → character ability → active Tide cards. Character abilities replace
 * the base value; Tide cards then adjust the result for everyone.
 */
export function effectiveRules(state: GameState, player: Player | null): EffectiveRules {
  const c = state.config;
  const o = player?.character ? CHARACTERS[player.character].overrides : {};
  const e: EffectiveRules = {
    moveRange: o.moveRange ?? c.moveRange,
    harvestEchoes: c.harvestEchoes,
    harvestHeartCost: c.harvestHeartCost,
    harvestToHeart: 0,
    solveEchoes: o.solveEchoes ?? c.solveEchoes,
    restoreCost: o.restoreCost ?? c.restoreCost,
    restorePoints: c.restorePoints,
    stealAmount: o.stealAmount ?? c.stealAmount,
    puzzleTimeMultiplier: 1,
    enterCosts: [],
    echoMigration: false,
    hoardLimit: null,
    tradeBannedRealms: [],
    emojiOnlyRealms: [],
  };
  for (const r of activeRules(state)) {
    const m = r.modifiers;
    e.harvestEchoes += m.harvestEchoesDelta ?? 0;
    e.harvestHeartCost += m.harvestHeartCostDelta ?? 0;
    e.harvestToHeart += m.harvestToHeart ?? 0;
    e.puzzleTimeMultiplier *= m.puzzleTimeMultiplier ?? 1;
    if (m.enterCost) e.enterCosts.push(m.enterCost);
    e.echoMigration ||= !!m.echoMigration;
    if (m.hoardLimit) e.hoardLimit = m.hoardLimit;
    e.tradeBannedRealms.push(...(m.tradeBannedRealms ?? []));
    e.emojiOnlyRealms.push(...(m.emojiOnlyRealms ?? []));
  }
  e.harvestToHeart = Math.min(e.harvestToHeart, e.harvestEchoes);
  return e;
}

export function startEchoes(_state: GameState, player: Player): number {
  return player.character ? CHARACTERS[player.character].overrides.startEchoes ?? 0 : 0;
}
