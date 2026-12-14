/**
 * Central game configuration. Every number the rules use lives here (or in the
 * character / tide-rule configs) so balance changes never require code changes.
 *
 * Values marked [PDF] come straight from "The World Between Tides: version 2".
 * Values marked [DECISION] are not specified by the PDF; see docs/GAME_BALANCE.md.
 */
export interface GameConfig {
  /** [PDF] rounds per chapter */
  rounds: number;
  /** [DECISION] Heart value at the start of a new game */
  heartStart: number;
  /** [DECISION] Heart can never be healed above this */
  heartMax: number;
  /** [PDF] if the Heart ends below this, Echo points are halved (rounded down) */
  heartLowThreshold: number;
  /** [PDF] rising tide: Heart loss at the end of every round */
  tidePerRound: number;
  /** [PDF] rounds after which a Tide Shift happens */
  shiftAfterRounds: number[];

  /** [PDF] base move range (king moves, diagonals allowed) */
  moveRange: number;
  /** [PDF] Harvest */
  harvestEchoes: number;
  harvestHeartCost: number;
  /** [PDF] Solve */
  solveEchoes: number;
  /** [PDF] Restore */
  restoreCost: number;
  restoreHeart: number;
  restorePoints: number;
  /** [DECISION] 0 = only the tile you stand on, 1 = also adjacent tiles */
  restoreReach: number;
  /** [PDF] Steal */
  stealAmount: number;
  /** [PDF] Block: thorn wall may be placed within this many steps */
  blockRange: number;
  /** [PDF] hidden-rule guess cost and reward */
  guessCost: number;
  guessPoints: number;
  /** [PDF] secret mission bonus */
  missionPoints: number;

  /** [DECISION] players per room */
  minPlayers: number;
  maxPlayers: number;
  /** [DECISION] seconds before an idle turn auto-passes (0 = off) */
  turnTimeLimitSec: number;
  /** [DECISION] seconds a disconnected player's turn waits before auto-pass */
  disconnectedTurnGraceSec: number;
  /** [DECISION] board size (square) */
  boardSize: number;
}

export const DEFAULT_CONFIG: GameConfig = {
  rounds: 8,
  heartStart: 12,
  heartMax: 12,
  heartLowThreshold: 4,
  tidePerRound: 1,
  shiftAfterRounds: [3, 6],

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

  minPlayers: 2,
  maxPlayers: 5,
  turnTimeLimitSec: 120,
  disconnectedTurnGraceSec: 30,
  boardSize: 7,
};
