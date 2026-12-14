import {
  addPlayer,
  chooseCharacter,
  createGame,
  getPlayer,
  startGame,
  tileAt,
  type CharacterId,
  type GameConfig,
  type GameState,
  type Pos,
  type Result,
} from '../src';

export const T0 = 1_000_000;

/** A started game with the given characters (players p0, p1, ...). */
export function setup(chars: CharacterId[], config: Partial<GameConfig> = {}, seed = 'test'): GameState {
  const s = createGame('TEST', seed, config);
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
  s.turn = { playerId: id, moved: false, startedAt: T0, puzzle: null };
}

export function place(s: GameState, id: string, pos: Pos) {
  const p = getPlayer(s, id)!;
  p.x = pos.x;
  p.y = pos.y;
}

export function tile(s: GameState, pos: Pos) {
  return tileAt(s.board, s.config.boardSize, pos)!;
}

/** First tile of a realm (not the Heart). */
export function findTile(s: GameState, pred: (t: ReturnType<typeof tile>) => boolean) {
  const t = s.board.find(pred);
  if (!t) throw new Error('no matching tile');
  return t;
}
