/**
 * Computer players for practice games. Bots play by the same rules as people: they only
 * send ordinary commands through `dispatch`. They are deliberately human-ish, not optimal.
 *
 * One caveat: bots run on the server, so they *could* see hidden information. They only
 * read what a player would know (the board, their own Echoes, legal actions), except for
 * the puzzle answer, which they get right ~65% of the time to imitate a person solving it.
 */
import { CALM_TIDE } from '../config/tideRules';
import { legalActions, getPlayer } from './game';
import type { Command, GameState, Pos, TradeOffer } from './types';

export type Rand = () => number;

const BOT_NAMES = ['Moss', 'Wren', 'Coral', 'Fern', 'Kelp', 'Lumen', 'Brook'];
export const PUZZLE_SUCCESS = 0.65;

export function botName(taken: string[]): string {
  return BOT_NAMES.map((n) => `Bot ${n}`).find((n) => !taken.some((t) => t.toLowerCase() === n.toLowerCase())) ?? `Bot ${taken.length + 1}`;
}

const dist = (a: Pos, b: Pos) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

function lean(state: GameState) {
  // a balanced Drifter who gets nervous when the Heart is low
  const low = state.heart <= 3;
  return { harvest: low ? 0.25 : 0.6, restore: low ? 1 : 0.7, steal: 0.3, block: 0.05 };
}

/** Where to walk this turn, or null to stay. */
export function botMove(state: GameState, id: string, rand: Rand): Pos | null {
  const p = getPlayer(state, id);
  const la = legalActions(state, id);
  if (!p || !la.canMove || !la.reachable.length) return null;
  const l = lean(state);
  const tile = (q: Pos) => state.board.find((b) => b.x === q.x && b.y === q.y)!;
  const greyNear = (q: Pos) => state.board.some((b) => b.grey && dist(b, q) <= state.config.restoreReach);
  const score = (q: Pos) => {
    const b = tile(q);
    let s = rand() * 0.5;
    if (b.echo && !b.grey && b.realm !== 'heart') s += 2 * l.harvest;
    if (p.echoes >= Math.max(la.restore.cost, 1) && greyNear(q)) s += 3 * l.restore;
    if (state.players.some((o) => o.id !== id && o.x === q.x && o.y === q.y && o.echoes > 0)) s += 2 * l.steal;
    return s;
  };
  const best = la.reachable.reduce((a, b) => (score(b) > score(a) ? b : a));
  return score(best) > 0.6 ? best : null;
}

/** The one action for this turn (after moving). */
export function botAction(state: GameState, id: string, rand: Rand): Command {
  const la = legalActions(state, id);
  const l = lean(state);
  if (la.restore.ok && rand() < l.restore) return { type: 'restore', at: la.restore.targets[0] };
  if (la.steal.ok && rand() < l.steal) return { type: 'steal', targetId: la.steal.targets[0] };
  if (la.harvest.ok && rand() < l.harvest) return { type: 'harvest' };
  if (la.block.ok && rand() < l.block) return { type: 'block', at: la.block.targets[Math.floor(rand() * la.block.targets.length)] };
  const types = ['jumble', 'riddle', 'logic', 'memory'] as const; // bots can't perform troop tasks at a table
  return { type: 'solve', puzzleType: types[Math.floor(rand() * types.length)] };
}

export function botPuzzleAnswer(state: GameState, rand: Rand): string {
  const pz = state.turn?.puzzle;
  if (!pz) return '';
  return rand() < PUZZLE_SUCCESS ? pz.answer : '__unsure__';
}

/** As the Tide Shifter: sometimes calm, otherwise one of the dealt cards. */
export function botShiftChoice(options: string[], rand: Rand): string {
  return rand() < 0.3 || !options.length ? CALM_TIDE.id : options[Math.floor(rand() * options.length)];
}

/** Gifts are welcome; fair swaps sometimes; lopsided asks are refused. */
export function botAcceptsTrade(state: GameState, t: TradeOffer, rand: Rand): boolean {
  const me = getPlayer(state, t.to);
  if (!me || t.want > me.echoes) return false;
  if (t.want === 0) return true;
  if (t.give >= t.want) return rand() < 0.6;
  return rand() < 0.1;
}

/** Judging a human's troop task: generous, like most tables. */
export const botTroopVote = (rand: Rand) => rand() < 0.85;
