/**
 * What each screen is allowed to see.
 *
 * publicView  → broadcast to every client (main screen and all phones).
 * privateView → sent only to that one player's phone.
 *
 * Never in publicView: missions, trade offers, puzzle prompts, rule guesses, the
 * Shifter's cards or choice, Tide cards in force, Discovery locations, penalties.
 * Puzzle answers appear in neither view.
 */
import { CHARACTERS } from '../config/characters';
import type { RealmId } from '../config/realms';
import { chapterDef } from '../config/chapters';
import { MISSIONS } from '../config/missions';
import { CALM_TIDE, TIDE_RULES, tideCardName } from '../config/tideRules';
import { PUZZLE_INFO } from '../puzzles';
import { getPlayer, legalActions, resolvedShiftCount, type LegalActions } from './game';
import { correctGuesses, missionProgress, type MissionProgress } from './missions';
import { ruleById } from './rules';
import { visibleScore } from './scoring';
import type {
  ChapterResult,
  ChatMessage,
  GamePhase,
  GameState,
  HeartChange,
  PuzzlePrompt,
  PuzzleType,
  TradeOffer,
} from './types';

export interface PublicTile {
  x: number;
  y: number;
  realm: RealmId;
  kind: string;
  grey: boolean;
  echo: boolean;
  thorn: boolean;
}

export interface PublicPlayer {
  id: string;
  name: string;
  character: string | null;
  seat: number;
  connected: boolean;
  bot: boolean;
  x: number;
  y: number;
  echoes: number;
  restored: number;
  score: number;
}

export interface PublicView {
  roomCode: string;
  phase: GamePhase;
  chapter: number;
  chapterTitle: string;
  round: number;
  rounds: number;
  heart: number;
  heartMax: number;
  heartLowThreshold: number;
  bloomed: boolean;
  heartLog: HeartChange[];
  tideEveryRounds: number;
  boardSize: number;
  board: PublicTile[];
  heartPos: { x: number; y: number };
  players: PublicPlayer[];
  turnOrder: string[];
  turn: null | {
    playerId: string;
    moved: boolean;
    startedAt: number;
    deadline: number;
    turnLimitMs: number;
    puzzle: null | {
      type: PuzzleType;
      name: string;
      deadline: number;
      /** troop tasks are played at the table, so the task is public */
      task?: string;
      votesCast: number;
      judges: number;
    };
  };
  shiftRounds: number[];
  shiftsHappened: number;
  /** the Tide Shift in progress (who shifts is public; what they hold is not) */
  shift: null | { index: number; shifterId: string; bargainUntil: number; pickDeadline: number; chosen: boolean };
  chat: ChatMessage[];
  result: (ChapterResult & { shiftNames: string[]; shiftTexts: string[] }) | null;
}

export function publicView(state: GameState): PublicView {
  const t = state.turn;
  const p = t?.puzzle;
  const live = state.phase === 'tideShift' ? state.shifts[state.shifts.length - 1] : null;
  return {
    roomCode: state.roomCode,
    phase: state.phase,
    chapter: state.chapter,
    chapterTitle: chapterDef(state.chapter).title,
    round: state.round,
    rounds: state.config.rounds,
    heart: state.heart,
    heartMax: state.config.heartMax,
    heartLowThreshold: state.config.heartLowThreshold,
    bloomed: state.bloomed,
    heartLog: state.heartLog.slice(-8),
    tideEveryRounds: state.config.tideEveryRounds,
    boardSize: state.config.boardSize,
    board: state.board.map((b) => ({
      x: b.x,
      y: b.y,
      realm: b.realm,
      kind: b.kind,
      grey: b.grey,
      echo: b.echo,
      thorn: !!b.thorn,
    })),
    heartPos: state.heartPos,
    players: state.players.map((pl) => ({
      id: pl.id,
      name: pl.name,
      character: pl.character,
      seat: pl.seat,
      connected: pl.connected,
      bot: !!pl.bot,
      x: pl.x,
      y: pl.y,
      echoes: pl.echoes,
      restored: pl.restored,
      score: visibleScore(pl),
    })),
    turnOrder: state.players.map((_, i) => state.players[(state.firstSeat + i) % state.players.length].id),
    turn: t
      ? {
          playerId: t.playerId,
          moved: t.moved,
          startedAt: t.startedAt,
          deadline: t.deadline,
          turnLimitMs: state.config.turnTimeLimitSec * 1000,
          puzzle: p
            ? {
                type: p.type,
                name: PUZZLE_INFO[p.type].name,
                deadline: p.deadline,
                task: p.prompt.type === 'troop' ? p.prompt.task : undefined,
                votesCast: Object.keys(p.votes).length,
                judges: state.players.filter((o) => o.id !== t.playerId && o.connected).length,
              }
            : null,
        }
      : null,
    shiftRounds: state.config.shiftAfterRounds,
    shiftsHappened: resolvedShiftCount(state),
    shift: live
      ? {
          index: live.index,
          shifterId: live.shifterId,
          bargainUntil: live.bargainUntil,
          pickDeadline: live.pickDeadline,
          chosen: !!live.chosen,
        }
      : null,
    chat: state.chat.slice(-12),
    result: state.result
      ? {
          ...state.result,
          shiftNames: state.result.shifts.map((s) => tideCardName(s.chosen)),
          shiftTexts: state.result.shifts.map((s) => ruleById(s.chosen)?.ruleText ?? CALM_TIDE.ruleText),
        }
      : null,
  };
}

export interface TideCardView {
  id: string;
  name: string;
  ruleText: string;
}

export interface PrivateView {
  playerId: string;
  name: string;
  character: string | null;
  echoes: number;
  mission: null | {
    id: string;
    name: string;
    text: string;
    progress: MissionProgress | null;
    done: boolean;
    judgedAtEnd: boolean;
  };
  /** your character's numbers (never includes hidden Tide effects) */
  abilities: { moveRange: number; harvestEchoes: number; solveEchoes: number; restoreCost: number; stealAmount: number };
  perks: { restoreDiscount: number; solveBonus: number };
  legal: LegalActions;
  /** your open puzzle, if it is your turn and you are solving */
  puzzle: null | { prompt: PuzzlePrompt; deadline: number; name: string };
  /** a troop task you are being asked to judge */
  judge: null | { solverId: string; task: string; voted: boolean; deadline: number };
  tradesIn: TradeOffer[];
  tradesOut: TradeOffer[];
  /** you are the Tide Shifter right now: your cards */
  shifting: null | { index: number; options: TideCardView[]; chosen: string | null; bargainUntil: number; pickDeadline: number };
  /** per shift: your guess and whether it was right (null = not guessed) */
  guesses: ({ ruleId: string; name: string; correct: boolean } | null)[];
  /** shifts you can still guess (resolved, not yours, not guessed) */
  guessableShifts: number[];
  guessOptions: TideCardView[];
  guessCost: number;
  guessPointsEarned: number;
  /** Tide cards you know are in force */
  knownRules: TideCardView[];
  /** shifts you chose */
  shiftedByYou: number[];
  lastStoleFrom: string | null;
}

const card = (id: string): TideCardView =>
  id === CALM_TIDE.id
    ? { id, name: CALM_TIDE.name, ruleText: CALM_TIDE.ruleText }
    : { id, name: ruleById(id)?.name ?? id, ruleText: ruleById(id)?.ruleText ?? '' };

export function privateView(state: GameState, playerId: string): PrivateView | null {
  const p = getPlayer(state, playerId);
  if (!p) return null;
  const t = state.turn;
  const mine = t?.playerId === p.id ? t.puzzle : null;
  const troop = t?.puzzle?.type === 'troop' && t.playerId !== p.id ? t.puzzle : null;
  const def = p.missionId ? MISSIONS[p.missionId] : null;
  const ch = p.character ? CHARACTERS[p.character].overrides : {};
  const c = state.config;
  const live = state.phase === 'tideShift' ? state.shifts[state.shifts.length - 1] : null;
  const resolved = resolvedShiftCount(state);
  return {
    playerId: p.id,
    name: p.name,
    character: p.character,
    echoes: p.echoes,
    mission: def
      ? {
          id: def.id,
          name: def.name,
          text: def.describe(def.target),
          progress: missionProgress(state, p),
          done: p.missionDone,
          judgedAtEnd: def.judgedAtEnd,
        }
      : null,
    abilities: {
      moveRange: ch.moveRange ?? c.moveRange,
      harvestEchoes: c.harvestEchoes,
      solveEchoes: ch.solveEchoes ?? c.solveEchoes,
      restoreCost: ch.restoreCost ?? c.restoreCost,
      stealAmount: ch.stealAmount ?? c.stealAmount,
    },
    perks: p.perks,
    legal: legalActions(state, p.id),
    puzzle: mine ? { prompt: mine.prompt, deadline: mine.deadline, name: PUZZLE_INFO[mine.type].name } : null,
    judge:
      troop && troop.prompt.type === 'troop'
        ? { solverId: t!.playerId, task: troop.prompt.task, voted: p.id in troop.votes, deadline: troop.deadline }
        : null,
    tradesIn: state.trades.filter((x) => x.to === p.id),
    tradesOut: state.trades.filter((x) => x.from === p.id),
    shifting:
      live && live.shifterId === p.id
        ? {
            index: live.index,
            options: live.options.map(card),
            chosen: live.chosen,
            bargainUntil: live.bargainUntil,
            pickDeadline: live.pickDeadline,
          }
        : null,
    guesses: p.guesses.map((g, i) =>
      g == null ? null : { ruleId: g, name: card(g).name, correct: state.shifts[i]?.chosen === g },
    ),
    guessableShifts: state.shifts
      .slice(0, resolved)
      .map((s, i) => i)
      .filter((i) => state.shifts[i].shifterId !== p.id && p.guesses[i] == null),
    guessOptions: [...TIDE_RULES.map((r) => card(r.id)), card(CALM_TIDE.id)],
    guessCost: c.guessCost,
    guessPointsEarned: correctGuesses(state, p) * c.guessPoints,
    knownRules: p.knownRules.map(card),
    shiftedByYou: state.shifts.filter((s) => s.shifterId === p.id).map((s) => s.index),
    lastStoleFrom: p.lastStoleFrom,
  };
}

export const characterName = (id: string | null) =>
  id && id in CHARACTERS ? CHARACTERS[id as keyof typeof CHARACTERS].name : '';
