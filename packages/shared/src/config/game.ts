/**
 * Central game configuration. Every number the rules use lives here (or in the
 * character / tide-card / discovery configs) so balance changes never need code changes.
 *
 * Sources, in order of precedence (decided with the team):
 *  [RB]  "Rulebook and zine content" (newest; wins on conflicts)
 *  [PDF] "The World Between Tides: version 2"
 *  [DECISION] not specified by either; see docs/GAME_BALANCE.md
 */
export interface GameConfig {
  /** [RB][PDF] rounds per chapter */
  rounds: number;
  /** [RB] the Heart starts at 6 out of 12 */
  heartStart: number;
  heartMax: number;
  /** [RB][PDF] if the Heart ends below this, Echo points are halved (rounded down) */
  heartLowThreshold: number;
  /** [RB] the rising tide takes `tideAmount` every `tideEveryRounds` rounds */
  tideAmount: number;
  tideEveryRounds: number;
  /** [RB] Heart reaching heartMax: the world blooms, everyone scores this (once per chapter) */
  bloomBonus: number;
  /** [RB][PDF] rounds after which a Tide Shift happens */
  shiftAfterRounds: number[];
  /** [RB] Tide cards the Tide Shifter is offered */
  shiftCardChoices: number;
  /** [RB] seconds everyone else has to bribe, beg or bargain with the Shifter */
  shiftBargainSec: number;
  /** [DECISION] extra seconds the Shifter has to choose after bargaining; then Calm Tide */
  shiftPickGraceSec: number;

  /** [RB][PDF] base move range (king moves, diagonals allowed) */
  moveRange: number;
  harvestEchoes: number;
  harvestHeartCost: number;
  solveEchoes: number;
  restoreCost: number;
  restoreHeart: number;
  restorePoints: number;
  /** [DECISION] 0 = only the tile you stand on, 1 = also adjacent tiles */
  restoreReach: number;
  stealAmount: number;
  /** [RB][PDF] thorn wall: placed within this many steps */
  blockRange: number;
  /** [RB][PDF] hidden-rule guess cost and reward */
  guessCost: number;
  guessPoints: number;
  /** [RB][PDF] secret mission bonus */
  missionPoints: number;

  /** [DECISION] hidden Discovery tiles per board */
  discoveryTiles: number;
  /** [RB] players per room */
  minPlayers: number;
  maxPlayers: number;
  /** [DECISION] seconds before an idle turn auto-passes (0 = off) */
  turnTimeLimitSec: number;
  /** [DECISION] seconds a disconnected player's turn waits before auto-pass */
  disconnectedTurnGraceSec: number;
  /** [DECISION] board size (square) */
  boardSize: number;
  /** [DECISION] table chat */
  chatMaxLength: number;
  chatCooldownMs: number;
}

export const DEFAULT_CONFIG: GameConfig = {
  rounds: 8,
  heartStart: 6,
  heartMax: 12,
  heartLowThreshold: 4,
  tideAmount: 1,
  tideEveryRounds: 2,
  bloomBonus: 2,
  shiftAfterRounds: [3, 6],
  shiftCardChoices: 3,
  shiftBargainSec: 30,
  shiftPickGraceSec: 30,

  moveRange: 2,
  harvestEchoes: 2,
  harvestHeartCost: 1,
  solveEchoes: 1,
  restoreCost: 2,
  restoreHeart: 1,
  restorePoints: 2,
  restoreReach: 1,
  stealAmount: 1,
  blockRange: 2,
  guessCost: 1,
  guessPoints: 2,
  missionPoints: 3,

  discoveryTiles: 6,
  minPlayers: 3,
  maxPlayers: 5,
  turnTimeLimitSec: 120,
  disconnectedTurnGraceSec: 30,
  boardSize: 7,
  chatMaxLength: 80,
  chatCooldownMs: 1200,
};
