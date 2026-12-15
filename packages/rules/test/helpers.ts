import {
  addPlayer,
  chooseCharacter,
  createGame,
  getPlayer,
  placeAt,
  startGame,
  type CharacterId,
  type GameConfig,
  type GameState,
  type Place,
  type Result,
} from '../src';

export const T0 = 1_000_000;

/**
 * A started game with the given characters (players p0, p1, ...). Tests default to
 * no hidden Discoveries (so moves are predictable) and allow 2-player setups; tests
 * about those rules override this.
 */
export function setup(chars: CharacterId[], config: Partial<GameConfig> = {}, seed = 'test'): GameState {
  const s = createGame('TEST', seed, { minPlayers: 2, discoveryTiles: 0, ...config });
  chars.forEach((c, i) => {
    expectOk(addPlayer(s, `p${i}`, `Player${i}`));
    expectOk(chooseCharacter(s, `p${i}`, c));
  });
  expectOk(startGame(s, T0));
  return s;
}

export function expectOk(r: Result): Extract<Result, { ok: true }> {
  if (!r.ok) throw new Error(`Expected ok, got error: ${r.error}`);
  return r;
}

/** Make it `id`'s turn without going through other players. */
export function giveTurn(s: GameState, id: string) {
  const i = s.players.findIndex((p) => p.id === id);
  s.turnIndex = i;
  // Make this player the round's first seat, so ending their turn never ends the
  // round (which would add tide damage and confuse single-action assertions).
  s.firstSeat = i;
  s.turn = { playerId: id, moved: false, startedAt: T0, deadline: T0 + 120_000, puzzle: null };
}

/** Stand a player on a place (by id or the place itself). */
export function stand(s: GameState, id: string, where: string | Place) {
  getPlayer(s, id)!.at = typeof where === 'string' ? where : where.id;
}

export function spot(s: GameState, id: string): Place {
  const p = placeAt(s, id);
  if (!p) throw new Error(`no place ${id}`);
  return p;
}

export function findPlace(s: GameState, pred: (t: Place) => boolean): Place {
  const t = s.places.find(pred);
  if (!t) throw new Error('no matching place');
  return t;
}

/** Put Tide cards in force directly (shifter p-last, already resolved). */
export function setRules(s: GameState, ids: string[], shifterId = s.players[s.players.length - 1].id) {
  s.shifts = ids.map((chosen, index) => ({ index, shifterId, options: [chosen], chosen, bargainUntil: 0, pickDeadline: 0 }));
}

/** Everyone passes until the phase changes or `rounds` rounds have ended. */
export function passRounds(s: GameState, rounds: number, now = T0) {
  for (let r = 0; r < rounds && s.phase === 'playing'; r++)
    for (let i = 0; i < s.players.length && s.phase === 'playing'; i++)
      expectOk(dispatchPass(s, now));
}

import { dispatch } from '../src';
function dispatchPass(s: GameState, now: number) {
  return dispatch(s, s.turn!.playerId, { type: 'pass' }, now);
}
