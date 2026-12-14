import { CHARACTERS } from '../config/characters';
import { TIDE_RULES, type TideModifiers, type TideRuleDef } from '../config/tideRules';
import type { RealmId } from '../config/realms';
import type { GameState, Player } from './types';

/** The numbers that actually apply to one player right now. */
export interface EffectiveRules {
  moveRange: number;
  harvestEchoes: number;
  harvestHeartCost: number;
  solveEchoes: number;
  restoreCost: number;
  restorePoints: number;
  stealAmount: number;
  stealDisabled: boolean;
  blockDisabled: boolean;
  tidePerRound: number;
  harvestBannedRealms: RealmId[];
}

export function ruleById(id: string): TideRuleDef | undefined {
  return TIDE_RULES.find((r) => r.id === id);
}

/** Tide rules currently in force (secret: never send these ids to clients mid-chapter). */
export function activeRules(state: GameState): TideRuleDef[] {
  return state.dealtRules
    .slice(0, state.activeShifts)
    .map(ruleById)
    .filter((r): r is TideRuleDef => !!r);
}

function combinedModifiers(state: GameState): Required<TideModifiers> {
  const m: Required<TideModifiers> = {
    moveRangeDelta: 0,
    harvestEchoesDelta: 0,
    harvestHeartCostDelta: 0,
    solveEchoesDelta: 0,
    restoreCostDelta: 0,
    restorePointsDelta: 0,
    stealDisabled: false,
    blockDisabled: false,
    tidePerRoundDelta: 0,
    harvestBannedRealms: [],
  };
  for (const r of activeRules(state)) {
    const x = r.modifiers;
    m.moveRangeDelta += x.moveRangeDelta ?? 0;
    m.harvestEchoesDelta += x.harvestEchoesDelta ?? 0;
    m.harvestHeartCostDelta += x.harvestHeartCostDelta ?? 0;
    m.solveEchoesDelta += x.solveEchoesDelta ?? 0;
    m.restoreCostDelta += x.restoreCostDelta ?? 0;
    m.restorePointsDelta += x.restorePointsDelta ?? 0;
    m.stealDisabled ||= !!x.stealDisabled;
    m.blockDisabled ||= !!x.blockDisabled;
    m.tidePerRoundDelta += x.tidePerRoundDelta ?? 0;
    m.harvestBannedRealms.push(...(x.harvestBannedRealms ?? []));
  }
  return m;
}

/**
 * Base config → character ability → active Tide rules. Character abilities replace
 * the base value; Tide rules then adjust the result for everyone.
 */
export function effectiveRules(state: GameState, player: Player | null): EffectiveRules {
  const c = state.config;
  const o = player?.character ? CHARACTERS[player.character].overrides : {};
  const m = combinedModifiers(state);
  return {
    moveRange: Math.max(1, (o.moveRange ?? c.moveRange) + m.moveRangeDelta),
    harvestEchoes: Math.max(0, c.harvestEchoes + m.harvestEchoesDelta),
    harvestHeartCost: Math.max(0, c.harvestHeartCost + m.harvestHeartCostDelta),
    solveEchoes: Math.max(0, (o.solveEchoes ?? c.solveEchoes) + m.solveEchoesDelta),
    restoreCost: Math.max(1, (o.restoreCost ?? c.restoreCost) + m.restoreCostDelta),
    restorePoints: Math.max(0, c.restorePoints + m.restorePointsDelta),
    stealAmount: Math.max(0, o.stealAmount ?? c.stealAmount),
    stealDisabled: m.stealDisabled,
    blockDisabled: m.blockDisabled,
    tidePerRound: Math.max(0, c.tidePerRound + m.tidePerRoundDelta),
    harvestBannedRealms: m.harvestBannedRealms,
  };
}

export function startEchoes(state: GameState, player: Player): number {
  return player.character ? CHARACTERS[player.character].overrides.startEchoes ?? 0 : 0;
}
