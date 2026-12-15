import type { GameConfig } from '../config/game';
import type { CharacterId } from '../config/characters';
import type { DiscoveryEffect } from '../config/discoveries';
import type { MissionId } from '../config/missions';
import type { RealmId } from '@echoes/world';

export interface Thorn {
  by: string;
  /** the wall is removed at the end of this round */
  expiresAfterRound: number;
}

/** A place in the world (see @echoes/world) and its state this chapter. */
export interface Place {
  id: string;
  realm: RealmId;
  kind: string;
  /** damaged by harvesting */
  grey: boolean;
  /** a glowing Echo dot: harvestable */
  echo: boolean;
  /** SECRET until found */
  discovery: DiscoveryEffect | null;
  thorn: Thorn | null;
}

export interface PlayerStats {
  harvests: number;
  /** Echoes gained by harvesting inside the Drowned Kingdom (Deep Diver) */
  drownedHarvestEchoes: number;
  solves: number;
  puzzlesFailed: number;
  restores: number;
  steals: number;
  timesStolenFrom: number;
  blocks: number;
  /** blocks that cut into another player's reachable places (Gatekeeper) */
  blocksOnPlayers: number;
  trades: number;
  discoveries: number;
  /** "realm:kind" keys the player has stood on or passed through */
  visited: string[];
}

export interface Player {
  id: string;
  name: string;
  character: CharacterId | null;
  seat: number;
  connected: boolean;
  /** a computer player in a practice game */
  bot?: boolean;
  /** id of the place the player stands on */
  at: string;
  echoes: number;
  /** tiles restored this chapter */
  restored: number;
  /** tiles restored over the whole game (used when the Heart reaches 0) */
  restoredTotal: number;
  /** points earned from restores this chapter (recorded per restore) */
  restorePointsEarned: number;
  /** bloom bonus this chapter (public) */
  bonusPoints: number;
  /** Greedy Roots penalties this chapter (private) */
  penaltyPoints: number;
  /** final scores of finished chapters */
  bankedScore: number;
  missionId: MissionId | null;
  /** latched true once a progress mission is met */
  missionDone: boolean;
  /** guesses[i] = card id guessed for Tide Shift i ('calm' allowed), or null */
  guesses: (string | null)[];
  /** Tide card ids this player knows are in force (as Shifter, by a right guess, or a carving) */
  knownRules: string[];
  /** one-shot perks from Discoveries */
  perks: { restoreDiscount: number; solveBonus: number };
  lastStoleFrom: string | null;
  lastChatAt: number;
  stats: PlayerStats;
}

export type PuzzleType = 'jumble' | 'riddle' | 'logic' | 'memory' | 'troop';

/** What the solving player's phone receives. Never contains the answer. */
export type PuzzlePrompt =
  | { type: 'jumble'; letters: string[]; length: number; hint: string }
  | { type: 'riddle'; question: string; options: string[] }
  | { type: 'logic'; question: string; options: string[] }
  | { type: 'memory'; sequence: string[]; symbols: string[]; showMs: number }
  | { type: 'troop'; task: string };

export interface PendingPuzzle {
  id: string;
  type: PuzzleType;
  prompt: PuzzlePrompt;
  /** SECRET: server only. jumble: word; riddle/logic: option index; memory: joined sequence */
  answer: string;
  startedAt: number;
  deadline: number;
  /** troop task votes from other players: playerId -> yes/no */
  votes: Record<string, boolean>;
}

export interface Turn {
  playerId: string;
  moved: boolean;
  startedAt: number;
  /** when the turn auto-passes; the server may bring it forward if the player disconnects */
  deadline: number;
  puzzle: PendingPuzzle | null;
}

export interface TradeOffer {
  id: string;
  from: string;
  to: string;
  /** Echoes the sender gives */
  give: number;
  /** Echoes the sender asks for in return */
  want: number;
  note: string;
  createdAt: number;
}

export interface TideShift {
  /** 0 = after round 3, 1 = after round 6 */
  index: number;
  shifterId: string;
  /** SECRET (Shifter only): the Tide cards offered */
  options: string[];
  /** SECRET: chosen card id, CALM_TIDE.id, or null while choosing */
  chosen: string | null;
  bargainUntil: number;
  pickDeadline: number;
}

export interface ChatMessage {
  id: string;
  from: string;
  text: string;
  at: number;
}

export interface HeartChange {
  delta: number;
  reason: string;
  round: number;
  value: number;
  at: number;
}

export type GamePhase = 'lobby' | 'playing' | 'tideShift' | 'chapterEnd' | 'gameOver';

export interface ScoreBreakdown {
  playerId: string;
  echoes: number;
  echoPoints: number;
  echoesHalved: boolean;
  restored: number;
  restorePoints: number;
  missionId: MissionId | null;
  missionDone: boolean;
  missionPoints: number;
  correctGuesses: number;
  guessPoints: number;
  bloomPoints: number;
  penaltyPoints: number;
  chapterTotal: number;
  banked: number;
  total: number;
}

export interface ChapterResult {
  chapter: number;
  reason: 'rounds' | 'heartZero';
  heart: number;
  bloomed: boolean;
  /** winners of the game so far (empty if the world fell silent and nobody restored) */
  winners: string[];
  winCondition: 'heartZero' | 'highestScore';
  scores: ScoreBreakdown[];
  /** the Tide Shifts, revealed: who shifted and what they chose */
  shifts: { shifterId: string; chosen: string }[];
}

export interface Telemetry {
  gameStartedAt: number;
  chapterStartedAt: number;
  turnDurationsMs: number[];
  puzzleDurationsMs: number[];
  puzzleOutcomes: { type: PuzzleType; solved: boolean }[];
  actionCounts: Record<string, number>;
}

export interface GameState {
  roomCode: string;
  phase: GamePhase;
  config: GameConfig;
  chapter: number;
  round: number;
  places: Place[];
  heart: number;
  /** the world bloomed this chapter (bonus is given once) */
  bloomed: boolean;
  heartLog: HeartChange[];
  players: Player[];
  /** seat index of the first player each round */
  firstSeat: number;
  /** index into players of whose turn it is */
  turnIndex: number;
  turn: Turn | null;
  /** this chapter's Tide Shifts (SECRET contents) */
  shifts: TideShift[];
  trades: TradeOffer[];
  chat: ChatMessage[];
  usedPuzzleIds: string[];
  result: ChapterResult | null;
  rngState: number;
  idCounter: number;
  telemetry: Telemetry;
}

export type Command =
  | { type: 'move'; to: string }
  | { type: 'harvest' }
  | { type: 'solve'; puzzleType: PuzzleType }
  | { type: 'restore'; at: string }
  | { type: 'steal'; targetId: string }
  | { type: 'block'; at: string }
  | { type: 'pass' }
  | { type: 'puzzleAnswer'; answer: string }
  | { type: 'troopVote'; yes: boolean }
  | { type: 'offerTrade'; to: string; give: number; want: number; note?: string }
  | { type: 'respondTrade'; tradeId: string; accept: boolean }
  | { type: 'cancelTrade'; tradeId: string }
  | { type: 'guessRule'; shift: number; ruleId: string }
  | { type: 'chooseTide'; ruleId: string }
  | { type: 'chat'; text: string };

export type SystemCommand =
  | { type: 'turnTimeout' }
  | { type: 'puzzleTimeout' }
  | { type: 'shiftTimeout' }
  | { type: 'continueChapter' }
  | { type: 'endGame' };

/** Events drive animations and notifications. `audience` undefined = everyone. */
export type GameEvent = { audience?: string[] } & (
  | { kind: 'moved'; playerId: string; path: string[]; paid?: number }
  | { kind: 'harvested'; playerId: string; at: string; echoes: number }
  | { kind: 'heart'; delta: number; reason: string; value: number }
  | { kind: 'bloom' }
  | { kind: 'puzzleStarted'; playerId: string; puzzleType: PuzzleType; task?: string }
  | { kind: 'puzzleResolved'; playerId: string; puzzleType: PuzzleType; solved: boolean; echoes: number }
  | { kind: 'restored'; playerId: string; at: string; points: number }
  | { kind: 'stole'; playerId: string; targetId: string; amount: number }
  | { kind: 'blocked'; playerId: string; at: string }
  | { kind: 'passed'; playerId: string; auto: boolean }
  | { kind: 'discovery'; playerId: string; at: string; effect: string; detail?: string }
  | { kind: 'turnStarted'; playerId: string; round: number }
  | { kind: 'roundEnded'; round: number; tide: number }
  | { kind: 'thornsWithered'; at: string[] }
  | { kind: 'echoesDrifted'; moves: { from: string; to: string }[] }
  | { kind: 'hoardPenalty'; playerId: string; points: number }
  | { kind: 'shiftStarted'; shift: number; shifterId: string; bargainUntil: number; pickDeadline: number }
  | { kind: 'tideShift'; shift: number }
  | { kind: 'ruleRevealed'; playerId: string; ruleId: string; source: 'shifter' | 'guess' | 'carving' }
  | { kind: 'guessResult'; playerId: string; shift: number; correct: boolean }
  | { kind: 'tradeOffered'; trade: TradeOffer }
  | { kind: 'tradeResolved'; tradeId: string; from: string; to: string; accepted: boolean; give: number; want: number }
  | { kind: 'tradeCancelled'; tradeId: string }
  | { kind: 'ruleGuessed'; playerId: string; shift: number }
  | { kind: 'chat'; message: ChatMessage }
  | { kind: 'missionComplete'; playerId: string }
  /** anonymous public hint that someone's secret mission was fulfilled */
  | { kind: 'missionWhisper' }
  | { kind: 'chapterEnded'; result: ChapterResult }
  | { kind: 'chapterStarted'; chapter: number }
  | { kind: 'worldSilent' }
);

export type Result = { ok: true; events: GameEvent[] } | { ok: false; error: string };
