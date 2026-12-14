/**
 * What each screen is allowed to see.
 *
 * publicView  → broadcast to every client (main screen and all phones).
 * privateView → sent only to that one player's phone.
 *
 * Secrets that must never appear in publicView: missions, trade offers, puzzle
 * prompts/answers, rule guesses and which Tide rules are active. Puzzle answers
 * appear in neither view.
 */
import { CHARACTERS } from '../config/characters';
import { chapterDef } from '../config/chapters';
import { MISSIONS } from '../config/missions';
import { TIDE_RULES } from '../config/tideRules';
import { PUZZLE_INFO } from '../puzzles';
import { getPlayer, legalActions, type LegalActions } from './game';
import { missionProgress, type MissionProgress } from './missions';
import { effectiveRules, ruleById, type EffectiveRules } from './rules';
import { visibleScore } from './scoring';
import type { ChapterResult, GamePhase, HeartChange, PuzzlePrompt, PuzzleType, TradeOffer } from './types';

export interface PublicTile {
  x: number;
  y: number;
  realm: string;
  kind: string;
  grey: boolean;
  thorn: boolean;
}

export interface PublicPlayer {
  id: string;
  name: string;
  character: string | null;
  seat: number;
  connected: boolean;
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
  heartLog: HeartChange[];
  boardSize: number;
  board: PublicTile[];
  heartPos: { x: number; y: number };
  players: PublicPlayer[];
  turnOrder: string[];
  turn: null | {
    playerId: string;
    moved: boolean;
    startedAt: number;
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
  result: (ChapterResult & { revealedRuleTexts: string[] }) | null;
}

export function publicView(state: import('./types').GameState): PublicView {
  const t = state.turn;
  const p = t?.puzzle;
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
    heartLog: state.heartLog.slice(-8),
    boardSize: state.config.boardSize,
    board: state.board.map((b) => ({ x: b.x, y: b.y, realm: b.realm, kind: b.kind, grey: b.grey, thorn: !!b.thorn })),
    heartPos: state.heartPos,
    players: state.players.map((pl) => ({
      id: pl.id,
      name: pl.name,
      character: pl.character,
      seat: pl.seat,
      connected: pl.connected,
      x: pl.x,
      y: pl.y,
      echoes: pl.echoes,
      restored: pl.restored,
      score: visibleScore(pl),
    })),
    turnOrder: state.players
      .map((_, i) => state.players[(state.firstSeat + i) % state.players.length].id),
    turn: t
      ? {
          playerId: t.playerId,
          moved: t.moved,
          startedAt: t.startedAt,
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
    shiftsHappened: state.activeShifts,
    result: state.result
      ? {
          ...state.result,
          revealedRuleTexts: state.result.revealedRules.map((id) => ruleById(id)?.revealText ?? id),
        }
      : null,
  };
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
  rules: EffectiveRules;
  legal: LegalActions;
  /** your open puzzle, if it is your turn and you are solving */
  puzzle: null | { prompt: PuzzlePrompt; deadline: number; name: string };
  /** a troop task you are being asked to judge */
  judge: null | { solverId: string; task: string; voted: boolean; deadline: number };
  tradesIn: TradeOffer[];
  tradesOut: TradeOffer[];
  /** shift index → your guessed rule id (null = not guessed yet) */
  guesses: (string | null)[];
  guessOptions: { id: string; label: string }[];
  guessCost: number;
  lastStoleFrom: string | null;
}

export function privateView(state: import('./types').GameState, playerId: string): PrivateView | null {
  const p = getPlayer(state, playerId);
  if (!p) return null;
  const t = state.turn;
  const mine = t?.playerId === p.id ? t.puzzle : null;
  const troop = t?.puzzle?.type === 'troop' && t.playerId !== p.id ? t.puzzle : null;
  const def = p.missionId ? MISSIONS[p.missionId] : null;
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
    rules: effectiveRules(state, p),
    legal: legalActions(state, p.id),
    puzzle: mine ? { prompt: mine.prompt, deadline: mine.deadline, name: PUZZLE_INFO[mine.type].name } : null,
    judge:
      troop && troop.prompt.type === 'troop'
        ? { solverId: t!.playerId, task: troop.prompt.task, voted: p.id in troop.votes, deadline: troop.deadline }
        : null,
    tradesIn: state.trades.filter((x) => x.to === p.id),
    tradesOut: state.trades.filter((x) => x.from === p.id),
    guesses: p.guesses,
    guessOptions: TIDE_RULES.map((r) => ({ id: r.id, label: r.guessLabel })),
    guessCost: state.config.guessCost,
    lastStoleFrom: p.lastStoleFrom,
  };
}

export const characterName = (id: string | null) => (id && id in CHARACTERS ? CHARACTERS[id as keyof typeof CHARACTERS].name : '');
