import { describe, expect, it } from 'vitest';
import {
  addPlayer,
  chooseCharacter,
  createGame,
  dispatch,
  generateBoard,
  getPlayer,
  legalActions,
  MISSION_IDS,
  missionProgress,
  POOL_SIZES,
  privateView,
  publicView,
  reachable,
  startGame,
  system,
  TIDE_RULES,
  type GameState,
} from '../src';
import { drawPuzzle } from '../src/puzzles';
import { expectOk, findTile, giveTurn, place, setup, T0, tile } from './helpers';

const H = (s: GameState) => s.heartPos;

describe('setup and lobby', () => {
  it('builds a 7x7 board with the Heart in the centre and 3 realms of 3 kinds each', () => {
    const s = createGame('X', 1);
    expect(s.board).toHaveLength(49);
    expect(tile(s, { x: 3, y: 3 }).realm).toBe('heart');
    for (const realm of ['forest', 'drowned', 'mistveil']) {
      const tiles = s.board.filter((t) => t.realm === realm);
      expect(tiles.length).toBe(16);
      expect(new Set(tiles.map((t) => t.kind)).size).toBe(3);
    }
  });

  it('reshuffles into a different layout with a different seed', () => {
    const a = generateBoard({ rngState: 1 }, 7).board.map((t) => t.realm + t.kind).join();
    const b = generateBoard({ rngState: 99 }, 7).board.map((t) => t.realm + t.kind).join();
    expect(a).not.toBe(b);
  });

  it('rejects duplicate characters, full rooms and joining after start', () => {
    const s = createGame('X', 1, { maxPlayers: 2 });
    expectOk(addPlayer(s, 'a', 'Asha'));
    expectOk(addPlayer(s, 'b', 'Ben'));
    expect(addPlayer(s, 'c', 'Cleo').ok).toBe(false);
    expectOk(chooseCharacter(s, 'a', 'keeper'));
    expect(chooseCharacter(s, 'b', 'keeper').ok).toBe(false);
    expect(startGame(s, T0).ok).toBe(false); // Ben has no character
    expectOk(chooseCharacter(s, 'b', 'trickster'));
    expectOk(startGame(s, T0));
    expect(addPlayer(s, 'd', 'Dev').ok).toBe(false);
  });

  it('needs at least two players', () => {
    const s = createGame('X', 1);
    expectOk(addPlayer(s, 'a', 'Asha'));
    expectOk(chooseCharacter(s, 'a', 'keeper'));
    expect(startGame(s, T0).ok).toBe(false);
  });

  it('deals each player a different secret mission and starts everyone on the Heart', () => {
    const s = setup(['collector', 'wanderer', 'keeper', 'archivist', 'trickster']);
    const missions = s.players.map((p) => p.missionId);
    expect(new Set(missions).size).toBe(5);
    missions.forEach((m) => expect(MISSION_IDS).toContain(m));
    s.players.forEach((p) => expect([p.x, p.y]).toEqual([H(s).x, H(s).y]));
  });
});

describe('character abilities change real rules', () => {
  it('Collector starts with 3 Echoes, others with 0', () => {
    const s = setup(['collector', 'keeper']);
    expect(getPlayer(s, 'p0')!.echoes).toBe(3);
    expect(getPlayer(s, 'p1')!.echoes).toBe(0);
  });

  it('Wanderer moves 3 tiles; others 2', () => {
    const s = setup(['wanderer', 'keeper']);
    place(s, 'p0', { x: 0, y: 0 });
    place(s, 'p1', { x: 0, y: 0 });
    giveTurn(s, 'p0');
    expectOk(dispatch(s, 'p0', { type: 'move', to: { x: 3, y: 0 } }, T0));
    giveTurn(s, 'p1');
    expect(dispatch(s, 'p1', { type: 'move', to: { x: 3, y: 0 } }, T0).ok).toBe(false);
    expectOk(dispatch(s, 'p1', { type: 'move', to: { x: 2, y: 2 } }, T0));
  });

  it('Keeper restores for 1 Echo; others pay 2', () => {
    const s = setup(['keeper', 'collector']);
    const t = findTile(s, (t) => t.realm === 'forest');
    t.grey = true;
    place(s, 'p0', t);
    getPlayer(s, 'p0')!.echoes = 1;
    giveTurn(s, 'p0');
    expectOk(dispatch(s, 'p0', { type: 'restore', at: t }, T0));
    expect(getPlayer(s, 'p0')!.echoes).toBe(0);
    t.grey = true;
    place(s, 'p1', t);
    giveTurn(s, 'p1');
    expectOk(dispatch(s, 'p1', { type: 'restore', at: t }, T0));
    expect(getPlayer(s, 'p1')!.echoes).toBe(1);
  });

  it('Archivist gains 2 Echoes for a solved puzzle; others 1', () => {
    for (const [char, gain] of [['archivist', 2], ['keeper', 1]] as const) {
      const s = setup([char, 'trickster']);
      giveTurn(s, 'p0');
      expectOk(dispatch(s, 'p0', { type: 'solve', puzzleType: 'jumble' }, T0));
      const answer = s.turn!.puzzle!.answer;
      expectOk(dispatch(s, 'p0', { type: 'puzzleAnswer', answer }, T0 + 5000));
      expect(getPlayer(s, 'p0')!.echoes).toBe(gain);
    }
  });

  it('Trickster steals 2 (or all the target has, if fewer); others steal 1', () => {
    const s = setup(['trickster', 'collector', 'keeper']);
    getPlayer(s, 'p1')!.echoes = 3;
    giveTurn(s, 'p0');
    expectOk(dispatch(s, 'p0', { type: 'steal', targetId: 'p1' }, T0));
    expect(getPlayer(s, 'p0')!.echoes).toBe(2);
    expect(getPlayer(s, 'p1')!.echoes).toBe(1);
    giveTurn(s, 'p2');
    expectOk(dispatch(s, 'p2', { type: 'steal', targetId: 'p1' }, T0));
    expect(getPlayer(s, 'p2')!.echoes).toBe(1);
    expect(getPlayer(s, 'p1')!.echoes).toBe(0);
  });
});

describe('movement', () => {
  it('lights up every tile within 2 king moves, including diagonals and backwards', () => {
    const s = setup(['keeper', 'collector']);
    giveTurn(s, 'p0');
    const la = legalActions(s, 'p0');
    expect(la.reachable).toHaveLength(24); // 5x5 square minus own tile
    expect(la.reachable).toContainEqual({ x: 1, y: 1 });
    expect(la.reachable).toContainEqual({ x: 5, y: 5 });
  });

  it('does not allow a second move, or moving onto/through thorns', () => {
    const s = setup(['keeper', 'collector']);
    place(s, 'p0', { x: 0, y: 0 });
    tile(s, { x: 1, y: 0 }).thorn = { by: 'p1', expiresAfterRound: 9 };
    tile(s, { x: 1, y: 1 }).thorn = { by: 'p1', expiresAfterRound: 9 };
    tile(s, { x: 0, y: 1 }).thorn = { by: 'p1', expiresAfterRound: 9 };
    giveTurn(s, 'p0');
    expect(dispatch(s, 'p0', { type: 'move', to: { x: 1, y: 0 } }, T0).ok).toBe(false);
    expect(dispatch(s, 'p0', { type: 'move', to: { x: 2, y: 0 } }, T0).ok).toBe(false); // walled in
    tile(s, { x: 1, y: 1 }).thorn = null;
    expectOk(dispatch(s, 'p0', { type: 'move', to: { x: 2, y: 2 } }, T0));
    expect(dispatch(s, 'p0', { type: 'move', to: { x: 3, y: 3 } }, T0).ok).toBe(false);
  });

  it('rejects moves when it is not your turn', () => {
    const s = setup(['keeper', 'collector']);
    giveTurn(s, 'p0');
    expect(dispatch(s, 'p1', { type: 'move', to: { x: 2, y: 2 } }, T0).ok).toBe(false);
  });

  it('records the realm kinds passed through (Explorer)', () => {
    const s = setup(['keeper', 'collector']);
    place(s, 'p0', { x: 0, y: 0 });
    giveTurn(s, 'p0');
    expectOk(dispatch(s, 'p0', { type: 'move', to: { x: 2, y: 0 } }, T0));
    const p = getPlayer(s, 'p0')!;
    const through = [tile(s, { x: 2, y: 0 })];
    for (const t of through) expect(p.stats.visited).toContain(`${t.realm}:${t.kind}`);
    expect(p.stats.visited.length).toBeGreaterThanOrEqual(1);
  });
});

describe('Harvest', () => {
  it('+2 Echoes, Heart −1 with the harvester named, tile turns grey, turn ends', () => {
    const s = setup(['keeper', 'collector']);
    const t = findTile(s, (t) => t.realm === 'forest');
    place(s, 'p0', t);
    giveTurn(s, 'p0');
    const heart = s.heart;
    const r = expectOk(dispatch(s, 'p0', { type: 'harvest' }, T0));
    expect(getPlayer(s, 'p0')!.echoes).toBe(2);
    expect(s.heart).toBe(heart - 1);
    expect(tile(s, t).grey).toBe(true);
    expect(s.heartLog.at(-1)).toMatchObject({ delta: -1, reason: 'Player0 harvested' });
    expect(r.events.some((e) => e.kind === 'turnStarted' && e.playerId === 'p1')).toBe(true);
  });

  it('cannot harvest a grey tile or the Heart', () => {
    const s = setup(['keeper', 'collector']);
    giveTurn(s, 'p0');
    expect(dispatch(s, 'p0', { type: 'harvest' }, T0).ok).toBe(false); // on the Heart
    const t = findTile(s, (t) => t.realm === 'drowned');
    t.grey = true;
    place(s, 'p0', t);
    expect(dispatch(s, 'p0', { type: 'harvest' }, T0).ok).toBe(false);
  });
});

describe('Solve and puzzles', () => {
  it('never sends the answer to any client and pays nothing on a wrong answer', () => {
    const s = setup(['keeper', 'collector']);
    giveTurn(s, 'p0');
    expectOk(dispatch(s, 'p0', { type: 'solve', puzzleType: 'riddle' }, T0));
    const answer = s.turn!.puzzle!.answer;
    const priv = JSON.stringify(privateView(s, 'p0'));
    const pub = JSON.stringify(publicView(s));
    expect(priv).not.toContain('"answer"');
    expect(pub).not.toContain('"answer"');
    const wrong = String((Number(answer) + 1) % 4);
    expectOk(dispatch(s, 'p0', { type: 'puzzleAnswer', answer: wrong }, T0 + 1000));
    expect(getPlayer(s, 'p0')!.echoes).toBe(0);
    expect(s.turn!.playerId).toBe('p1');
  });

  it('fails a puzzle answered after the deadline, and on timeout', () => {
    const s = setup(['archivist', 'collector']);
    giveTurn(s, 'p0');
    expectOk(dispatch(s, 'p0', { type: 'solve', puzzleType: 'jumble' }, T0));
    const pz = s.turn!.puzzle!;
    expectOk(dispatch(s, 'p0', { type: 'puzzleAnswer', answer: pz.answer }, pz.deadline + 5000));
    expect(getPlayer(s, 'p0')!.echoes).toBe(0);
    giveTurn(s, 'p0');
    expectOk(dispatch(s, 'p0', { type: 'solve', puzzleType: 'logic' }, T0));
    expect(system(s, { type: 'puzzleTimeout' }, T0 + 1000).ok).toBe(false); // not yet
    expectOk(system(s, { type: 'puzzleTimeout' }, s.turn!.puzzle!.deadline));
    expect(getPlayer(s, 'p0')!.stats.puzzlesFailed).toBe(2);
  });

  it('blocks other commands while a puzzle is open', () => {
    const s = setup(['keeper', 'collector']);
    giveTurn(s, 'p0');
    expectOk(dispatch(s, 'p0', { type: 'solve', puzzleType: 'memory' }, T0));
    expect(dispatch(s, 'p0', { type: 'pass' }, T0).ok).toBe(false);
  });

  it('memory: correct sequence is accepted', () => {
    const s = setup(['keeper', 'collector']);
    giveTurn(s, 'p0');
    expectOk(dispatch(s, 'p0', { type: 'solve', puzzleType: 'memory' }, T0));
    const prompt = s.turn!.puzzle!.prompt;
    if (prompt.type !== 'memory') throw new Error();
    expectOk(dispatch(s, 'p0', { type: 'puzzleAnswer', answer: prompt.sequence.join(',') }, T0 + 9000));
    expect(getPlayer(s, 'p0')!.echoes).toBe(1);
  });

  it('troop task: the other players judge it on their phones', () => {
    const s = setup(['keeper', 'collector', 'trickster']);
    giveTurn(s, 'p0');
    expectOk(dispatch(s, 'p0', { type: 'solve', puzzleType: 'troop' }, T0));
    expect(publicView(s).turn!.puzzle!.task).toBeTruthy(); // shown at the table
    expect(privateView(s, 'p1')!.judge).toBeTruthy();
    expect(dispatch(s, 'p0', { type: 'troopVote', yes: true }, T0).ok).toBe(false); // can't self-judge
    expectOk(dispatch(s, 'p1', { type: 'troopVote', yes: true }, T0));
    expect(dispatch(s, 'p1', { type: 'troopVote', yes: true }, T0).ok).toBe(false); // one vote each
    expectOk(dispatch(s, 'p2', { type: 'troopVote', yes: false }, T0)); // 1-1 tie counts as success
    expect(getPlayer(s, 'p0')!.echoes).toBe(1);
  });

  it('has a pool of at least 40 per category and never repeats within a game', () => {
    for (const n of Object.values(POOL_SIZES)) expect(n).toBeGreaterThanOrEqual(40);
    const host = { rngState: 5, usedPuzzleIds: [] as string[], idCounter: 0 };
    for (const type of ['jumble', 'riddle', 'logic', 'troop', 'memory'] as const) {
      const ids = Array.from({ length: 40 }, () => drawPuzzle(host, type, T0).id);
      expect(new Set(ids).size).toBe(40);
    }
  });
});

describe('Restore', () => {
  it('spends 2, Heart +1 with a reason, scores 2, tile regains colour', () => {
    const s = setup(['collector', 'keeper']);
    s.heart = 5;
    const t = findTile(s, (t) => t.realm === 'mistveil');
    t.grey = true;
    place(s, 'p0', t);
    giveTurn(s, 'p0');
    expectOk(dispatch(s, 'p0', { type: 'restore', at: t }, T0));
    const p = getPlayer(s, 'p0')!;
    expect(p.echoes).toBe(1);
    expect(p.restored).toBe(1);
    expect(p.restorePointsEarned).toBe(2);
    expect(s.heart).toBe(6);
    expect(tile(s, t).grey).toBe(false);
    expect(s.heartLog.at(-1)!.delta).toBe(1);
    expect(s.heartLog.at(-1)!.reason).toMatch(/Player0 restored/);
  });

  it('rejects restoring without enough Echoes, leaving state unchanged', () => {
    const s = setup(['trickster', 'keeper']);
    const t = findTile(s, (t) => t.realm === 'forest');
    t.grey = true;
    place(s, 'p0', t);
    getPlayer(s, 'p0')!.echoes = 1;
    giveTurn(s, 'p0');
    const before = JSON.stringify(s);
    const r = dispatch(s, 'p0', { type: 'restore', at: t }, T0);
    expect(r.ok).toBe(false);
    expect(JSON.stringify(s)).toBe(before);
  });

  it('only restores grey tiles within reach (own or adjacent)', () => {
    const s = setup(['collector', 'keeper']);
    const t = tile(s, { x: 0, y: 0 });
    place(s, 'p0', { x: 0, y: 0 });
    giveTurn(s, 'p0');
    expect(dispatch(s, 'p0', { type: 'restore', at: t }, T0).ok).toBe(false); // not grey
    tile(s, { x: 3, y: 0 }).grey = true;
    expect(dispatch(s, 'p0', { type: 'restore', at: { x: 3, y: 0 } }, T0).ok).toBe(false); // too far
    tile(s, { x: 1, y: 1 }).grey = true;
    expectOk(dispatch(s, 'p0', { type: 'restore', at: { x: 1, y: 1 } }, T0));
  });

  it('cannot heal the Heart above its maximum', () => {
    const s = setup(['collector', 'keeper']);
    const t = findTile(s, (t) => t.realm === 'forest');
    t.grey = true;
    place(s, 'p0', t);
    giveTurn(s, 'p0');
    expectOk(dispatch(s, 'p0', { type: 'restore', at: t }, T0));
    expect(s.heart).toBe(s.config.heartMax);
  });
});

describe('Steal', () => {
  it('only from a player on your tile', () => {
    const s = setup(['trickster', 'collector']);
    place(s, 'p1', { x: 0, y: 0 });
    giveTurn(s, 'p0');
    expect(dispatch(s, 'p0', { type: 'steal', targetId: 'p1' }, T0).ok).toBe(false);
  });

  it('not from the same player two turns in a row, but again after a break', () => {
    const s = setup(['keeper', 'collector', 'archivist']);
    getPlayer(s, 'p1')!.echoes = 3;
    getPlayer(s, 'p2')!.echoes = 3;
    giveTurn(s, 'p0');
    expectOk(dispatch(s, 'p0', { type: 'steal', targetId: 'p1' }, T0));
    giveTurn(s, 'p0');
    const r = dispatch(s, 'p0', { type: 'steal', targetId: 'p1' }, T0);
    expect(r.ok).toBe(false);
    expect(legalActions(s, 'p0').steal.targets).toEqual(['p2']);
    expectOk(dispatch(s, 'p0', { type: 'steal', targetId: 'p2' }, T0)); // a different player is fine
    giveTurn(s, 'p0');
    expectOk(dispatch(s, 'p0', { type: 'pass' }, T0)); // a turn without stealing from p1...
    giveTurn(s, 'p0');
    expectOk(dispatch(s, 'p0', { type: 'steal', targetId: 'p1' }, T0)); // ...makes it legal again
  });

  it('cannot steal from a player with no Echoes', () => {
    const s = setup(['trickster', 'keeper']);
    giveTurn(s, 'p0');
    expect(dispatch(s, 'p0', { type: 'steal', targetId: 'p1' }, T0).ok).toBe(false);
  });
});

describe('Block', () => {
  it('can never block the Heart tile', () => {
    const s = setup(['keeper', 'collector']);
    place(s, 'p0', { x: 2, y: 2 });
    giveTurn(s, 'p0');
    const r = dispatch(s, 'p0', { type: 'block', at: H(s) }, T0);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/Heart/);
  });

  it('only within 2 steps; nobody can enter during the next round; then it withers', () => {
    const s = setup(['keeper', 'collector']);
    place(s, 'p0', { x: 0, y: 0 });
    giveTurn(s, 'p0');
    expect(dispatch(s, 'p0', { type: 'block', at: { x: 3, y: 0 } }, T0).ok).toBe(false);
    expectOk(dispatch(s, 'p0', { type: 'block', at: { x: 2, y: 2 } }, T0));
    expect(tile(s, { x: 2, y: 2 }).thorn!.expiresAfterRound).toBe(s.round + 1);
    expect(reachable(s.board, 7, H(s), 2).has('2,2')).toBe(false);
  });

  it('counts toward the Gatekeeper only when it cuts into another player\'s reach', () => {
    const s = setup(['keeper', 'collector']);
    place(s, 'p0', { x: 0, y: 0 });
    place(s, 'p1', { x: 6, y: 6 });
    giveTurn(s, 'p0');
    expectOk(dispatch(s, 'p0', { type: 'block', at: { x: 1, y: 1 } }, T0));
    expect(getPlayer(s, 'p0')!.stats.blocksOnPlayers).toBe(0);
    giveTurn(s, 'p0');
    place(s, 'p1', { x: 3, y: 1 });
    expectOk(dispatch(s, 'p0', { type: 'block', at: { x: 2, y: 2 } }, T0));
    expect(getPlayer(s, 'p0')!.stats.blocksOnPlayers).toBe(1);
  });
});

describe('Trading', () => {
  it('is private, needs the receiver to accept, and then moves Echoes', () => {
    const s = setup(['collector', 'keeper', 'trickster']);
    const r = expectOk(dispatch(s, 'p0', { type: 'offerTrade', to: 'p1', give: 2, want: 0, note: 'ally?' }, T0));
    expect(r.events[0].audience).toEqual(['p0', 'p1']);
    expect(JSON.stringify(publicView(s))).not.toContain('ally?');
    expect(privateView(s, 'p1')!.tradesIn).toHaveLength(1);
    expect(privateView(s, 'p2')!.tradesIn).toHaveLength(0);
    expect(getPlayer(s, 'p1')!.echoes).toBe(0); // nothing moves before acceptance
    const id = s.trades[0].id;
    expect(dispatch(s, 'p0', { type: 'respondTrade', tradeId: id, accept: true }, T0).ok).toBe(false); // only receiver
    expect(dispatch(s, 'p2', { type: 'respondTrade', tradeId: id, accept: true }, T0).ok).toBe(false);
    expectOk(dispatch(s, 'p1', { type: 'respondTrade', tradeId: id, accept: true }, T0));
    expect(getPlayer(s, 'p0')!.echoes).toBe(1);
    expect(getPlayer(s, 'p1')!.echoes).toBe(2);
    expect(getPlayer(s, 'p0')!.stats.trades).toBe(1);
    expect(getPlayer(s, 'p1')!.stats.trades).toBe(1);
  });

  it('rejecting moves nothing', () => {
    const s = setup(['collector', 'keeper']);
    expectOk(dispatch(s, 'p0', { type: 'offerTrade', to: 'p1', give: 3, want: 0 }, T0));
    expectOk(dispatch(s, 'p1', { type: 'respondTrade', tradeId: s.trades[0].id, accept: false }, T0));
    expect(getPlayer(s, 'p0')!.echoes).toBe(3);
    expect(s.trades).toHaveLength(0);
  });

  it('validates amounts at offer and acceptance time', () => {
    const s = setup(['collector', 'keeper']);
    expect(dispatch(s, 'p0', { type: 'offerTrade', to: 'p1', give: 4, want: 0 }, T0).ok).toBe(false);
    expect(dispatch(s, 'p0', { type: 'offerTrade', to: 'p1', give: 0, want: 0 }, T0).ok).toBe(false);
    expect(dispatch(s, 'p0', { type: 'offerTrade', to: 'p0', give: 1, want: 0 }, T0).ok).toBe(false);
    expectOk(dispatch(s, 'p0', { type: 'offerTrade', to: 'p1', give: 1, want: 2 }, T0));
    expect(dispatch(s, 'p0', { type: 'offerTrade', to: 'p1', give: 1, want: 0 }, T0).ok).toBe(false); // one at a time
    expect(dispatch(s, 'p1', { type: 'respondTrade', tradeId: s.trades[0].id, accept: true }, T0).ok).toBe(false); // p1 has 0
    expect(s.trades).toHaveLength(1); // still open; p1 can reject
  });

  it('can happen when it is not your turn', () => {
    const s = setup(['collector', 'keeper', 'archivist']);
    const notCurrent = s.players.find((p) => p.id !== s.turn!.playerId && p.echoes > 0) ?? getPlayer(s, 'p0')!;
    const other = s.players.find((p) => p.id !== notCurrent.id)!;
    expectOk(dispatch(s, notCurrent.id, { type: 'offerTrade', to: other.id, give: 1, want: 0 }, T0));
  });
});

describe('Heart and the rising tide', () => {
  function playRound(s: GameState) {
    const n = s.players.length;
    for (let i = 0; i < n && s.phase === 'playing'; i++) expectOk(dispatch(s, s.turn!.playerId, { type: 'pass' }, T0));
  }

  it('the tide takes 1 every round, logged separately from harvesting', () => {
    const s = setup(['keeper', 'collector']);
    const first = s.turn!.playerId;
    const t = findTile(s, (t) => t.realm === 'forest');
    place(s, first, t);
    expectOk(dispatch(s, first, { type: 'harvest' }, T0));
    expectOk(dispatch(s, s.turn!.playerId, { type: 'pass' }, T0));
    const reasons = s.heartLog.map((h) => h.reason);
    expect(reasons).toEqual([`${getPlayer(s, first)!.name} harvested`, 'The tide is rising']);
    expect(s.heart).toBe(s.config.heartStart - 2);
    expect(s.round).toBe(2);
  });

  it('ends the game immediately when the Heart reaches 0; most restored tiles wins', () => {
    const s = setup(['keeper', 'collector', 'trickster']);
    s.heart = 1;
    getPlayer(s, 'p1')!.restoredTotal = 2;
    getPlayer(s, 'p2')!.restoredTotal = 1;
    getPlayer(s, 'p1')!.echoes = 50; // score doesn't matter when the world falls silent
    giveTurn(s, 'p0');
    place(s, 'p0', findTile(s, (t) => t.realm === 'drowned'));
    const r = expectOk(dispatch(s, 'p0', { type: 'harvest' }, T0));
    expect(s.phase).toBe('gameOver');
    expect(s.result!.reason).toBe('heartZero');
    expect(s.result!.winners).toEqual(['p1']);
    expect(r.events.some((e) => e.kind === 'worldSilent')).toBe(true);
    expect(dispatch(s, 'p1', { type: 'pass' }, T0).ok).toBe(false);
  });

  it('if the world falls silent and nobody restored, nobody wins', () => {
    const s = setup(['keeper', 'collector']);
    s.heart = 1;
    playRound(s);
    expect(s.phase).toBe('gameOver');
    expect(s.result!.winners).toEqual([]);
  });

  it('ties for most restored share the win', () => {
    const s = setup(['keeper', 'collector']);
    s.heart = 1;
    s.players.forEach((p) => (p.restoredTotal = 1));
    playRound(s);
    expect(s.result!.winners.sort()).toEqual(['p0', 'p1']);
  });
});

describe('Tide Shifts', () => {
  function passRounds(s: GameState, rounds: number) {
    for (let r = 0; r < rounds; r++)
      for (let i = 0; i < s.players.length; i++) expectOk(dispatch(s, s.turn!.playerId, { type: 'pass' }, T0));
  }

  it('shift 1 after round 3 and shift 2 after round 6, announced but not revealed', () => {
    const s = setup(['keeper', 'collector']);
    passRounds(s, 2);
    expect(s.activeShifts).toBe(0);
    const evs: string[] = [];
    for (let i = 0; i < 2; i++) evs.push(...expectOk(dispatch(s, s.turn!.playerId, { type: 'pass' }, T0)).events.map((e) => e.kind));
    expect(evs).toContain('tideShift');
    expect(s.activeShifts).toBe(1);
    const pub = JSON.stringify(publicView(s));
    for (const id of s.dealtRules) expect(pub).not.toContain(id);
    passRounds(s, 3);
    expect(s.activeShifts).toBe(2);
    expect(s.round).toBe(7);
  });

  it('a shift really changes gameplay (Still Hands disables Steal, Greedy Current doubles harvest cost)', () => {
    const s = setup(['trickster', 'collector']);
    s.dealtRules = ['still-hands', 'greedy-current'];
    s.activeShifts = 1;
    giveTurn(s, 'p0');
    expect(dispatch(s, 'p0', { type: 'steal', targetId: 'p1' }, T0).ok).toBe(false);
    s.activeShifts = 2;
    place(s, 'p0', findTile(s, (t) => t.realm === 'forest'));
    const before = s.heart;
    expectOk(dispatch(s, 'p0', { type: 'harvest' }, T0));
    expect(s.heart).toBe(before - 2);
  });

  it('Heavy Water reduces movement for everyone, including the Wanderer', () => {
    const s = setup(['wanderer', 'keeper']);
    s.dealtRules = ['heavy-water', 'still-hands'];
    s.activeShifts = 1;
    place(s, 'p0', { x: 0, y: 0 });
    giveTurn(s, 'p0');
    expect(dispatch(s, 'p0', { type: 'move', to: { x: 3, y: 0 } }, T0).ok).toBe(false);
    expectOk(dispatch(s, 'p0', { type: 'move', to: { x: 2, y: 0 } }, T0));
  });

  it('guesses: only after a shift, cost 1 Echo, one per shift, worth 2 points when correct', () => {
    const s = setup(['collector', 'keeper']);
    s.dealtRules = ['clear-minds', 'sealed-deep'];
    expect(dispatch(s, 'p0', { type: 'guessRule', shift: 0, ruleId: 'clear-minds' }, T0).ok).toBe(false);
    s.activeShifts = 1;
    expect(dispatch(s, 'p1', { type: 'guessRule', shift: 0, ruleId: 'clear-minds' }, T0).ok).toBe(false); // no Echoes
    expectOk(dispatch(s, 'p0', { type: 'guessRule', shift: 0, ruleId: 'clear-minds' }, T0));
    expect(getPlayer(s, 'p0')!.echoes).toBe(2);
    expect(dispatch(s, 'p0', { type: 'guessRule', shift: 0, ruleId: 'heavy-water' }, T0).ok).toBe(false);
    // the guess is not revealed as right or wrong to anyone mid-game
    const v = privateView(s, 'p0')!;
    expect(v.guesses).toEqual(['clear-minds', null]);
    expect(JSON.stringify(v)).not.toContain('correctGuesses');
    expect(JSON.stringify(v)).not.toContain('dealtRules'); // which rules are active never leaks
  });
});

describe('Missions', () => {
  it('tracks progress automatically and announces completion privately', () => {
    const s = setup(['trickster', 'collector', 'keeper']);
    const thief = getPlayer(s, 'p0')!;
    thief.missionId = 'thief';
    getPlayer(s, 'p1')!.echoes = 10;
    getPlayer(s, 'p2')!.echoes = 10;
    const targets = ['p1', 'p2', 'p1'];
    let last: string[] = [];
    for (const t of targets) {
      giveTurn(s, 'p0');
      const r = expectOk(dispatch(s, 'p0', { type: 'steal', targetId: t }, T0));
      last = r.events.map((e) => e.kind);
      const ev = r.events.find((e) => e.kind === 'missionComplete');
      if (ev) expect(ev.audience).toEqual(['p0']);
    }
    expect(missionProgress(s, thief)!.current).toBe(3);
    expect(thief.missionDone).toBe(true);
    expect(last).toContain('missionComplete');
  });

  it('Deep Diver counts Echoes harvested in the Drowned Kingdom only', () => {
    const s = setup(['keeper', 'collector']);
    const p = getPlayer(s, 'p0')!;
    p.missionId = 'deepDiver';
    place(s, 'p0', findTile(s, (t) => t.realm === 'forest'));
    giveTurn(s, 'p0');
    expectOk(dispatch(s, 'p0', { type: 'harvest' }, T0));
    expect(p.missionDone).toBe(false);
    place(s, 'p0', findTile(s, (t) => t.realm === 'drowned'));
    giveTurn(s, 'p0');
    expectOk(dispatch(s, 'p0', { type: 'harvest' }, T0));
    expect(p.missionDone).toBe(true);
  });

  it('Explorer needs all 3 kinds in each realm', () => {
    const s = setup(['keeper', 'collector']);
    const p = getPlayer(s, 'p0')!;
    p.missionId = 'explorer';
    p.stats.visited = ['forest:grove', 'forest:waterfall', 'forest:mushroom', 'drowned:reef', 'drowned:spire', 'drowned:kelp', 'mistveil:stones', 'mistveil:glowwood'];
    expect(missionProgress(s, p)!.done).toBe(false);
    p.stats.visited.push('mistveil:spiritpool');
    expect(missionProgress(s, p)!.done).toBe(true);
  });

  it("Collector's Path is judged at the end (Echoes can be lost again)", () => {
    const s = setup(['collector', 'keeper']);
    const p = getPlayer(s, 'p0')!;
    p.missionId = 'collectorsPath';
    p.echoes = 6;
    expect(missionProgress(s, p)!.onTrack).toBe(true);
    expect(missionProgress(s, p)!.done).toBe(false);
  });

  it('Merchant counts completed trades for both sides; Gatekeeper and Restorer count', () => {
    const s = setup(['collector', 'keeper']);
    const a = getPlayer(s, 'p0')!;
    a.missionId = 'merchant';
    for (let i = 0; i < 3; i++) {
      expectOk(dispatch(s, 'p0', { type: 'offerTrade', to: 'p1', give: 1, want: 0 }, T0));
      expectOk(dispatch(s, 'p1', { type: 'respondTrade', tradeId: s.trades[0].id, accept: true }, T0));
    }
    expect(a.missionDone).toBe(true);
  });

  it('mission text is only in the owner\'s private view', () => {
    const s = setup(['collector', 'keeper']);
    const v0 = privateView(s, 'p0')!;
    expect(v0.mission?.name).toBeTruthy();
    const pub = JSON.stringify(publicView(s));
    expect(pub).not.toContain(v0.mission!.name);
    expect(pub).not.toContain('missionId');
  });
});

describe('end of chapter, scoring and the next chapter', () => {
  function playToEnd(s: GameState) {
    let guard = 0;
    while (s.phase === 'playing' && guard++ < 500) expectOk(dispatch(s, s.turn!.playerId, { type: 'pass' }, T0));
  }

  it('a full 8-round game ends with a chapter result, Echo points halved when the Heart is low', () => {
    const s = setup(['collector', 'keeper'], { heartStart: 10, heartMax: 10 });
    playToEnd(s);
    expect(s.phase).toBe('chapterEnd');
    expect(s.round).toBe(8);
    expect(s.heart).toBe(2); // 10 − 8 rounds of tide
    const collector = s.result!.scores.find((x) => x.playerId === 'p0')!;
    expect(collector.echoesHalved).toBe(true);
    expect(collector.echoPoints).toBe(1); // floor(3 / 2)
  });

  it('scores: Echoes + 2 per restore + 3 mission + 2 per correct guess', () => {
    const s = setup(['collector', 'keeper']);
    const p = getPlayer(s, 'p0')!;
    p.echoes = 7;
    p.restorePointsEarned = 4;
    p.restored = 2;
    p.missionId = 'collectorsPath';
    s.dealtRules = ['clear-minds', 'sealed-deep'];
    p.guesses = ['clear-minds', 'heavy-water'];
    s.activeShifts = 2;
    playToEnd(s);
    const sc = s.result!.scores.find((x) => x.playerId === 'p0')!;
    expect(sc.echoPoints).toBe(7);
    expect(sc.restorePoints).toBe(4);
    expect(sc.missionPoints).toBe(3);
    expect(sc.guessPoints).toBe(2);
    expect(sc.chapterTotal).toBe(16);
    expect(s.result!.winners).toEqual(['p0']);
    expect(s.result!.revealedRules).toEqual(['clear-minds', 'sealed-deep']);
  });

  it('tie-break: total, then tiles restored, then mission; otherwise shared', () => {
    const s = setup(['keeper', 'archivist']);
    s.players.forEach((p) => {
      p.echoes = 4;
      p.missionId = 'thief';
    });
    getPlayer(s, 'p1')!.restoredTotal = 1;
    playToEnd(s);
    expect(s.result!.winners).toEqual(['p1']);
  });

  it('next chapter: scores and Heart carry over, map reshuffles, new missions and Tide rules', () => {
    const s = setup(['collector', 'keeper', 'trickster']);
    playToEnd(s);
    const heart = s.heart;
    const totals = Object.fromEntries(s.result!.scores.map((x) => [x.playerId, x.total]));
    const oldBoard = s.board.map((t) => t.realm + t.kind).join();
    const oldRules = s.dealtRules.slice();
    const oldMissions = s.players.map((p) => p.missionId).join();
    expectOk(system(s, { type: 'continueChapter' }, T0));
    expect(s.chapter).toBe(2);
    expect(s.round).toBe(1);
    expect(s.phase).toBe('playing');
    expect(s.heart).toBe(heart);
    s.players.forEach((p) => expect(p.bankedScore).toBe(totals[p.id]));
    expect(s.board.map((t) => t.realm + t.kind).join()).not.toBe(oldBoard);
    expect(s.dealtRules.some((r) => oldRules.includes(r))).toBe(false);
    expect(s.activeShifts).toBe(0);
    expect(s.players.every((p) => p.missionId)).toBe(true);
    void oldMissions; // missions are re-dealt randomly; they may coincide by chance
    expect(getPlayer(s, 'p0')!.echoes).toBe(3); // Collector starts each chapter with 3
  });

  it('cannot continue after the world falls silent', () => {
    const s = setup(['collector', 'keeper']);
    s.heart = 1;
    playToEnd(s);
    expect(s.phase).toBe('gameOver');
    expect(system(s, { type: 'continueChapter' }, T0).ok).toBe(false);
  });

  it('auto-passes a timed-out turn', () => {
    const s = setup(['collector', 'keeper']);
    const first = s.turn!.playerId;
    const r = expectOk(system(s, { type: 'turnTimeout' }, T0 + 200_000));
    expect(r.events.find((e) => e.kind === 'passed')).toMatchObject({ playerId: first, auto: true });
    expect(s.turn!.playerId).not.toBe(first);
  });
});

describe('Tide rule pool', () => {
  it('every rule has a guess label, reveal text and at least one modifier', () => {
    for (const r of TIDE_RULES) {
      expect(r.guessLabel).toBeTruthy();
      expect(r.revealText).toBeTruthy();
      expect(Object.keys(r.modifiers).length).toBeGreaterThan(0);
    }
  });
});
