import { describe, expect, it } from 'vitest';
import {
  addPlayer,
  chooseCharacter,
  chooseShifter,
  createGame,
  dispatch,
  DISCOVERIES,
  generatePlaces,
  getPlayer,
  HEART_PLACE,
  PLACES,
  REALMS,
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
import { expectOk, findPlace, giveTurn, passRounds, setRules, setup, spot, stand, T0 } from './helpers';

const H = HEART_PLACE;

describe('setup and lobby', () => {
  it('builds the world: the Heart in the centre, 2 realms of 12 places with 4 of each of 3 kinds, all glowing', () => {
    const s = createGame('X', 1);
    expect(s.places).toHaveLength(25);
    expect(spot(s, H).realm).toBe('heart');
    expect(spot(s, H).echo).toBe(false);
    for (const realm of ['forest', 'drowned'] as const) {
      const places = s.places.filter((t) => t.realm === realm);
      expect(places.length).toBe(12);
      for (const k of REALMS[realm].kinds) expect(places.filter((t) => t.kind === k.id)).toHaveLength(4);
      expect(places.every((t) => t.echo)).toBe(true);
    }
    expect(s.places.filter((t) => t.discovery).length).toBe(s.config.discoveryTiles);
  });

  it('every route is two-way, the world is connected, and the Heart touches both realms', () => {
    for (const p of PLACES) for (const l of p.links) expect(PLACES.find((q) => q.id === l)!.links).toContain(p.id);
    const all = new Set([H]);
    const queue = [H];
    while (queue.length) {
      const cur = queue.shift();
      for (const l of PLACES.find((q) => q.id === cur)!.links)
        if (!all.has(l)) {
          all.add(l);
          queue.push(l);
        }
    }
    expect(all.size).toBe(PLACES.length);
    const heartRealms = new Set(PLACES.find((q) => q.id === H)!.links.map((l) => PLACES.find((q) => q.id === l)!.realm));
    expect([...heartRealms].sort()).toEqual(['drowned', 'forest']);
  });

  it('hides Discoveries in different places with a different seed, never next to the Heart', () => {
    const a = generatePlaces({ rngState: 1 }, 3);
    const b = generatePlaces({ rngState: 99 }, 3);
    const where = (ps: typeof a) => ps.filter((t) => t.discovery).map((t) => t.id).join();
    expect(where(a)).not.toBe(where(b));
    const nextToHeart = PLACES.find((q) => q.id === H)!.links;
    for (const ps of [a, b]) for (const t of ps.filter((t) => t.discovery)) expect(nextToHeart).not.toContain(t.id);
  });

  it('[RB] needs 3 to 5 players', () => {
    const s = createGame('X', 1);
    for (const [i, c] of (['keeper', 'trickster'] as const).entries()) {
      expectOk(addPlayer(s, `p${i}`, `P${i}`));
      expectOk(chooseCharacter(s, `p${i}`, c));
    }
    expect(startGame(s, T0).ok).toBe(false);
    expectOk(addPlayer(s, 'p2', 'P2'));
    expectOk(chooseCharacter(s, 'p2', 'collector'));
    expectOk(startGame(s, T0));
    const full = createGame('Y', 1);
    for (let i = 0; i < 5; i++) expectOk(addPlayer(full, `p${i}`, `P${i}`));
    expect(addPlayer(full, 'p5', 'P5').ok).toBe(false);
  });

  it('rejects duplicate characters and joining after start', () => {
    const s = createGame('X', 1, { minPlayers: 2 });
    expectOk(addPlayer(s, 'a', 'Asha'));
    expectOk(addPlayer(s, 'b', 'Ben'));
    expectOk(chooseCharacter(s, 'a', 'keeper'));
    expect(chooseCharacter(s, 'b', 'keeper').ok).toBe(false);
    expect(startGame(s, T0).ok).toBe(false); // Ben has no character
    expectOk(chooseCharacter(s, 'b', 'trickster'));
    expectOk(startGame(s, T0));
    expect(addPlayer(s, 'd', 'Dev').ok).toBe(false);
  });

  it('[RB] the Heart starts at 6 of 12; everyone starts on the Heart with a different secret mission', () => {
    const s = setup(['collector', 'wanderer', 'keeper', 'archivist', 'trickster']);
    expect(s.heart).toBe(6);
    expect(s.config.heartMax).toBe(12);
    const missions = s.players.map((p) => p.missionId);
    expect(new Set(missions).size).toBe(5);
    missions.forEach((m) => expect(MISSION_IDS).toContain(m));
    s.players.forEach((p) => expect(p.at).toBe(H));
  });
});

describe('character abilities change real rules', () => {
  it('Collector starts with 3 Echoes, others with 0', () => {
    const s = setup(['collector', 'keeper']);
    expect(getPlayer(s, 'p0')!.echoes).toBe(3);
    expect(getPlayer(s, 'p1')!.echoes).toBe(0);
  });

  it('Wanderer moves 3 steps; others 2', () => {
    const s = setup(['wanderer', 'keeper']);
    giveTurn(s, 'p0');
    expectOk(dispatch(s, 'p0', { type: 'move', to: 'f.falls' }, T0)); // Heart → bridge → rapids → falls
    giveTurn(s, 'p1');
    expect(dispatch(s, 'p1', { type: 'move', to: 'f.falls' }, T0).ok).toBe(false);
    expectOk(dispatch(s, 'p1', { type: 'move', to: 'f.rapids' }, T0));
  });

  it('Keeper restores for 1 Echo; others pay 2', () => {
    const s = setup(['keeper', 'collector']);
    const t = findPlace(s, (t) => t.realm === 'forest');
    t.grey = true;
    stand(s, 'p0', t);
    getPlayer(s, 'p0')!.echoes = 1;
    giveTurn(s, 'p0');
    expectOk(dispatch(s, 'p0', { type: 'restore', at: t.id }, T0));
    expect(getPlayer(s, 'p0')!.echoes).toBe(0);
    t.grey = true;
    stand(s, 'p1', t);
    giveTurn(s, 'p1');
    expectOk(dispatch(s, 'p1', { type: 'restore', at: t.id }, T0));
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
  it('lights up every place within 2 steps along routes, in both realms and backwards', () => {
    const s = setup(['keeper', 'collector']);
    giveTurn(s, 'p0');
    expect(legalActions(s, 'p0').reachable.sort()).toEqual(
      ['f.bridge', 'f.path', 'f.rapids', 'f.glowcap', 'f.elder', 'k.bridge', 'k.steps', 'k.coral', 'k.kelp', 'k.spire'].sort(),
    );
    stand(s, 'p0', 'f.glowcap');
    expect(legalActions(s, 'p0').reachable).toContain(H); // back towards the Heart
  });

  it('does not allow a second move, or moving onto/through thorns', () => {
    const s = setup(['keeper', 'collector']);
    stand(s, 'p0', 'f.falls'); // links: rapids, toadstool
    for (const id of ['f.rapids', 'f.toadstool']) spot(s, id).thorn = { by: 'p1', expiresAfterRound: 9 };
    giveTurn(s, 'p0');
    expect(dispatch(s, 'p0', { type: 'move', to: 'f.rapids' }, T0).ok).toBe(false);
    expect(dispatch(s, 'p0', { type: 'move', to: 'f.glowcap' }, T0).ok).toBe(false); // walled in
    spot(s, 'f.rapids').thorn = null;
    expectOk(dispatch(s, 'p0', { type: 'move', to: 'f.glowcap' }, T0));
    expect(dispatch(s, 'p0', { type: 'move', to: 'f.elder' }, T0).ok).toBe(false);
  });

  it('rejects moves when it is not your turn, and to unknown places', () => {
    const s = setup(['keeper', 'collector']);
    giveTurn(s, 'p0');
    expect(dispatch(s, 'p1', { type: 'move', to: 'f.path' }, T0).ok).toBe(false);
    expect(dispatch(s, 'p0', { type: 'move', to: 'nowhere' }, T0).ok).toBe(false);
    expect(dispatch(s, 'p0', { type: 'move', to: { x: 1, y: 1 } as never }, T0).ok).toBe(false);
  });

  it('records the realm kinds passed through and stopped on (Explorer)', () => {
    const s = setup(['keeper', 'collector']);
    giveTurn(s, 'p0');
    expectOk(dispatch(s, 'p0', { type: 'move', to: 'f.rapids' }, T0)); // via the bridge
    expect(getPlayer(s, 'p0')!.stats.visited).toEqual(['forest:waters']);
    // Bridge → Glowcap Hollow goes via the Sunlit Path (grove) or the Crystal Rapids (waters):
    // the route through a kind not yet visited is taken.
    stand(s, 'p1', 'f.bridge');
    getPlayer(s, 'p1')!.stats.visited = ['forest:grove'];
    giveTurn(s, 'p1');
    expectOk(dispatch(s, 'p1', { type: 'move', to: 'f.glowcap' }, T0));
    expect(getPlayer(s, 'p1')!.stats.visited.sort()).toEqual(['forest:grove', 'forest:mushroom', 'forest:waters']);
  });
});

describe('Harvest and Echo dots', () => {
  it('+2 Echoes, Heart −1 with the harvester named, tile turns grey and loses its dot, turn ends', () => {
    const s = setup(['keeper', 'collector']);
    const t = findPlace(s, (t) => t.realm === 'forest');
    stand(s, 'p0', t);
    giveTurn(s, 'p0');
    const heart = s.heart;
    const r = expectOk(dispatch(s, 'p0', { type: 'harvest' }, T0));
    expect(getPlayer(s, 'p0')!.echoes).toBe(2);
    expect(s.heart).toBe(heart - 1);
    expect(t.grey).toBe(true);
    expect(t.echo).toBe(false);
    expect(s.heartLog.at(-1)).toMatchObject({ delta: -1, reason: 'Player0 harvested' });
    expect(r.events.some((e) => e.kind === 'turnStarted' && e.playerId === 'p1')).toBe(true);
  });

  it('cannot harvest a grey tile, a tile without a dot, or the Heart', () => {
    const s = setup(['keeper', 'collector']);
    giveTurn(s, 'p0');
    expect(dispatch(s, 'p0', { type: 'harvest' }, T0).ok).toBe(false); // on the Heart
    const t = findPlace(s, (t) => t.realm === 'drowned');
    stand(s, 'p0', t);
    t.echo = false;
    expect(dispatch(s, 'p0', { type: 'harvest' }, T0).ok).toBe(false);
    t.echo = true;
    t.grey = true;
    expect(dispatch(s, 'p0', { type: 'harvest' }, T0).ok).toBe(false);
  });
});

describe('Solve and puzzles', () => {
  it('never sends the answer to any client and pays nothing on a wrong answer', () => {
    const s = setup(['keeper', 'collector']);
    giveTurn(s, 'p0');
    expectOk(dispatch(s, 'p0', { type: 'solve', puzzleType: 'riddle' }, T0));
    const answer = s.turn!.puzzle!.answer;
    expect(JSON.stringify(privateView(s, 'p0'))).not.toContain('"answer"');
    expect(JSON.stringify(publicView(s))).not.toContain('"answer"');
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
  it('spends 2, Heart +1 with a reason, scores 2, tile regains colour and its Echo dot', () => {
    const s = setup(['collector', 'keeper']);
    const t = findPlace(s, (t) => t.realm === 'drowned');
    t.grey = true;
    t.echo = false;
    stand(s, 'p0', t);
    giveTurn(s, 'p0');
    expectOk(dispatch(s, 'p0', { type: 'restore', at: t.id }, T0));
    const p = getPlayer(s, 'p0')!;
    expect(p.echoes).toBe(1);
    expect(p.restored).toBe(1);
    expect(p.restorePointsEarned).toBe(2);
    expect(s.heart).toBe(7);
    expect(t.grey).toBe(false);
    expect(t.echo).toBe(true);
    expect(s.heartLog.at(-1)!.delta).toBe(1);
    expect(s.heartLog.at(-1)!.reason).toMatch(/Player0 restored/);
  });

  it('rejects restoring without enough Echoes, leaving state unchanged', () => {
    const s = setup(['trickster', 'keeper']);
    const t = findPlace(s, (t) => t.realm === 'forest');
    t.grey = true;
    stand(s, 'p0', t);
    getPlayer(s, 'p0')!.echoes = 1;
    giveTurn(s, 'p0');
    const before = JSON.stringify(s);
    expect(dispatch(s, 'p0', { type: 'restore', at: t.id }, T0).ok).toBe(false);
    expect(JSON.stringify(s)).toBe(before);
  });

  it('[RB] only restores the grey place you stand on', () => {
    const s = setup(['collector', 'keeper']);
    stand(s, 'p0', 'f.lily');
    giveTurn(s, 'p0');
    expect(dispatch(s, 'p0', { type: 'restore', at: 'f.lily' }, T0).ok).toBe(false); // not grey
    spot(s, 'f.arches').grey = true; // next to the pond: not where you stand
    expect(dispatch(s, 'p0', { type: 'restore', at: 'f.arches' }, T0).ok).toBe(false);
    expect(legalActions(s, 'p0').restore.targets).toEqual([]);
    spot(s, 'f.lily').grey = true;
    expect(legalActions(s, 'p0').restore.targets).toEqual(['f.lily']);
    expectOk(dispatch(s, 'p0', { type: 'restore', at: 'f.lily' }, T0));
  });
});

describe('Steal', () => {
  it('only from a player at your place', () => {
    const s = setup(['trickster', 'collector']);
    getPlayer(s, 'p1')!.echoes = 3;
    stand(s, 'p1', 'f.path');
    giveTurn(s, 'p0');
    expect(dispatch(s, 'p0', { type: 'steal', targetId: 'p1' }, T0).ok).toBe(false);
  });

  it('[PDF] not from the same player two turns in a row, but again after a break', () => {
    const s = setup(['keeper', 'collector', 'archivist']);
    getPlayer(s, 'p1')!.echoes = 3;
    getPlayer(s, 'p2')!.echoes = 3;
    giveTurn(s, 'p0');
    expectOk(dispatch(s, 'p0', { type: 'steal', targetId: 'p1' }, T0));
    giveTurn(s, 'p0');
    expect(dispatch(s, 'p0', { type: 'steal', targetId: 'p1' }, T0).ok).toBe(false);
    expect(legalActions(s, 'p0').steal.targets).toEqual(['p2']);
    expectOk(dispatch(s, 'p0', { type: 'steal', targetId: 'p2' }, T0));
    giveTurn(s, 'p0');
    expectOk(dispatch(s, 'p0', { type: 'pass' }, T0));
    giveTurn(s, 'p0');
    expectOk(dispatch(s, 'p0', { type: 'steal', targetId: 'p1' }, T0));
  });

  it('cannot steal from a player with no Echoes', () => {
    const s = setup(['trickster', 'keeper']);
    giveTurn(s, 'p0');
    expect(dispatch(s, 'p0', { type: 'steal', targetId: 'p1' }, T0).ok).toBe(false);
  });
});

describe('Block', () => {
  it('[PDF] can never block the Heart', () => {
    const s = setup(['keeper', 'collector']);
    stand(s, 'p0', 'f.path');
    giveTurn(s, 'p0');
    expect(legalActions(s, 'p0').block.targets).not.toContain(H);
    const r = dispatch(s, 'p0', { type: 'block', at: H }, T0);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/Heart/);
  });

  it('only within 2 steps; nobody can enter for a round; then it withers', () => {
    const s = setup(['keeper', 'collector']);
    stand(s, 'p0', 'f.falls');
    giveTurn(s, 'p0');
    expect(dispatch(s, 'p0', { type: 'block', at: 'f.path' }, T0).ok).toBe(false); // 3 steps away
    expectOk(dispatch(s, 'p0', { type: 'block', at: 'f.bridge' }, T0)); // 2 steps away
    expect(reachable(s, H, 2).has('f.bridge')).toBe(false);
    expect(reachable(s, H, 2).has('f.rapids')).toBe(false); // only reachable in 2 via the bridge
    passRounds(s, 2);
    expect(spot(s, 'f.bridge').thorn).toBeNull();
  });

  it("counts toward the Gatekeeper only when it cuts into another player's reach", () => {
    const s = setup(['keeper', 'collector']);
    stand(s, 'p0', 'f.lily');
    stand(s, 'p1', 'k.reef');
    giveTurn(s, 'p0');
    expectOk(dispatch(s, 'p0', { type: 'block', at: 'f.mushbank' }, T0));
    expect(getPlayer(s, 'p0')!.stats.blocksOnPlayers).toBe(0);
    giveTurn(s, 'p0');
    stand(s, 'p1', 'k.cave'); // the root tunnel puts Root Hollow in reach
    expectOk(dispatch(s, 'p0', { type: 'block', at: 'f.roots' }, T0));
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
    expect(dispatch(s, 'p0', { type: 'respondTrade', tradeId: id, accept: true }, T0).ok).toBe(false);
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
    expect(dispatch(s, 'p1', { type: 'respondTrade', tradeId: s.trades[0].id, accept: true }, T0).ok).toBe(false);
    expect(s.trades).toHaveLength(1); // still open; p1 can reject
  });

  it('can happen when it is not your turn', () => {
    const s = setup(['collector', 'keeper', 'archivist']);
    const other = s.players.find((p) => p.id !== 'p0')!;
    giveTurn(s, other.id);
    expectOk(dispatch(s, 'p0', { type: 'offerTrade', to: other.id, give: 1, want: 0 }, T0));
  });
});

describe('Heart, rising tide and bloom [RB]', () => {
  it('the tide takes 1 every 2 rounds, logged separately from harvesting', () => {
    const s = setup(['keeper', 'collector']);
    const first = s.turn!.playerId;
    stand(s, first, findPlace(s, (t) => t.realm === 'forest'));
    expectOk(dispatch(s, first, { type: 'harvest' }, T0));
    expectOk(dispatch(s, s.turn!.playerId, { type: 'pass' }, T0));
    expect(s.round).toBe(2);
    expect(s.heartLog.map((h) => h.reason)).toEqual([`${getPlayer(s, first)!.name} harvested`]);
    passRounds(s, 1);
    expect(s.heartLog.map((h) => h.reason)).toEqual([`${getPlayer(s, first)!.name} harvested`, 'The tide is rising']);
    expect(s.heart).toBe(6 - 2);
  });

  it('reaching 12: the world blooms and everyone gets 2 bonus points, once', () => {
    const s = setup(['collector', 'keeper', 'trickster']);
    s.heart = 11;
    const t = findPlace(s, (t) => t.realm === 'forest');
    t.grey = true;
    stand(s, 'p0', t);
    giveTurn(s, 'p0');
    const r = expectOk(dispatch(s, 'p0', { type: 'restore', at: t.id }, T0));
    expect(r.events.some((e) => e.kind === 'bloom')).toBe(true);
    expect(s.heart).toBe(12);
    s.players.forEach((p) => expect(p.bonusPoints).toBe(2));
    s.heart = 11;
    t.grey = true;
    giveTurn(s, 'p0');
    getPlayer(s, 'p0')!.echoes = 2;
    expectOk(dispatch(s, 'p0', { type: 'restore', at: t.id }, T0));
    s.players.forEach((p) => expect(p.bonusPoints).toBe(2));
  });

  it('ends the game immediately when the Heart reaches 0; most restored tiles wins', () => {
    const s = setup(['keeper', 'collector', 'trickster']);
    s.heart = 1;
    getPlayer(s, 'p1')!.restoredTotal = 2;
    getPlayer(s, 'p2')!.restoredTotal = 1;
    getPlayer(s, 'p1')!.echoes = 50; // score doesn't matter when the world falls silent
    giveTurn(s, 'p0');
    stand(s, 'p0', findPlace(s, (t) => t.realm === 'drowned'));
    const r = expectOk(dispatch(s, 'p0', { type: 'harvest' }, T0));
    expect(s.phase).toBe('gameOver');
    expect(s.result!.reason).toBe('heartZero');
    expect(s.result!.winners).toEqual(['p1']);
    expect(r.events.some((e) => e.kind === 'worldSilent')).toBe(true);
    expect(dispatch(s, 'p1', { type: 'pass' }, T0).ok).toBe(false);
  });

  it('if the world falls silent and nobody restored, nobody wins; ties share', () => {
    const s = setup(['keeper', 'collector']);
    s.heart = 1;
    passRounds(s, 2);
    expect(s.phase).toBe('gameOver');
    expect(s.result!.winners).toEqual([]);
    const t = setup(['keeper', 'collector']);
    t.heart = 1;
    t.players.forEach((p) => (p.restoredTotal = 1));
    passRounds(t, 2);
    expect(t.result!.winners.sort()).toEqual(['p0', 'p1']);
  });
});

describe('Tide Shifts [RB]', () => {
  it('after round 3 the top restorer becomes the Shifter, sees 3 cards, and everyone else bargains for 30 s', () => {
    const s = setup(['keeper', 'collector', 'trickster']);
    getPlayer(s, 'p2')!.restored = 1;
    passRounds(s, 3);
    expect(s.phase).toBe('tideShift');
    const pub = publicView(s);
    expect(pub.shift!.shifterId).toBe('p2');
    expect(pub.shift!.bargainUntil).toBe(T0 + 30_000);
    const priv = privateView(s, 'p2')!;
    expect(priv.shifting!.options).toHaveLength(3);
    expect(privateView(s, 'p0')!.shifting).toBeNull();
    for (const o of priv.shifting!.options) expect(JSON.stringify(pub)).not.toContain(o.id); // cards are secret
    expect(dispatch(s, 'p0', { type: 'pass' }, T0).ok).toBe(false); // turns are paused...
    expectOk(dispatch(s, 'p1', { type: 'offerTrade', to: 'p2', give: 2, want: 0, note: 'pick calm' }, T0)); // ...bribes are not
    expectOk(dispatch(s, 'p0', { type: 'chat', text: 'please be kind' }, T0));
  });

  it('Shifter tie-break: fewer Echoes', () => {
    const s = setup(['keeper', 'collector', 'trickster']);
    s.players.forEach((p) => (p.restored = 1));
    s.players.forEach((p, i) => (p.echoes = 5 - i));
    expect(chooseShifter(s).id).toBe('p2');
  });

  it('the Shifter picks a card (or Calm Tide); it applies after bargaining; both stay until the end', () => {
    const s = setup(['keeper', 'collector', 'trickster']);
    passRounds(s, 3);
    const shifter = s.shifts[0].shifterId;
    const card = s.shifts[0].options[0];
    const other = s.players.find((p) => p.id !== shifter)!.id;
    expect(dispatch(s, other, { type: 'chooseTide', ruleId: card }, T0).ok).toBe(false);
    expect(dispatch(s, shifter, { type: 'chooseTide', ruleId: 'not-offered' }, T0).ok).toBe(false);
    expectOk(dispatch(s, shifter, { type: 'chooseTide', ruleId: card }, T0 + 1000));
    expect(s.phase).toBe('tideShift'); // bargaining window still open
    expect(system(s, { type: 'shiftTimeout' }, T0 + 5000).ok).toBe(false);
    const r = expectOk(system(s, { type: 'shiftTimeout' }, T0 + 30_000));
    expect(r.events.some((e) => e.kind === 'tideShift')).toBe(true);
    expect(s.phase).toBe('playing');
    expect(s.round).toBe(4);
    expect(privateView(s, shifter)!.knownRules.map((k) => k.id)).toEqual([card]);
    expect(privateView(s, other)!.knownRules).toEqual([]);
    passRounds(s, 3);
    expect(s.phase).toBe('tideShift');
    expect(s.shifts[1].options).not.toContain(card); // a card can't be dealt twice in a chapter
    const shifter2 = s.shifts[1].shifterId;
    expectOk(dispatch(s, shifter2, { type: 'chooseTide', ruleId: 'calm' }, T0 + 31_000));
    expect(s.phase).toBe('playing');
    passRounds(s, 2);
    expect(s.result!.shifts.map((x) => x.chosen)).toEqual([card, 'calm']);
  });

  it('if the Shifter never chooses, the tide stays calm', () => {
    const s = setup(['keeper', 'collector', 'trickster']);
    passRounds(s, 3);
    expect(system(s, { type: 'shiftTimeout' }, T0 + 31_000).ok).toBe(false); // waiting for Shifter
    expectOk(system(s, { type: 'shiftTimeout' }, T0 + 60_000));
    expect(s.shifts[0].chosen).toBe('calm');
  });

  it('guess: once per shift, costs 1 Echo, right = 2 points and the rule revealed to you only', () => {
    const s = setup(['collector', 'keeper', 'trickster']);
    setRules(s, ['hollow-bargain'], 'p2');
    expect(dispatch(s, 'p2', { type: 'guessRule', shift: 0, ruleId: 'hollow-bargain' }, T0).ok).toBe(false); // own shift
    expect(dispatch(s, 'p1', { type: 'guessRule', shift: 0, ruleId: 'hollow-bargain' }, T0).ok).toBe(false); // no Echo
    expect(dispatch(s, 'p0', { type: 'guessRule', shift: 1, ruleId: 'calm' }, T0).ok).toBe(false); // not happened
    const r = expectOk(dispatch(s, 'p0', { type: 'guessRule', shift: 0, ruleId: 'hollow-bargain' }, T0));
    expect(r.events.find((e) => e.kind === 'guessResult')).toMatchObject({ correct: true, audience: ['p0'] });
    expect(getPlayer(s, 'p0')!.echoes).toBe(2);
    const v = privateView(s, 'p0')!;
    expect(v.guessPointsEarned).toBe(2);
    expect(v.knownRules.map((k) => k.id)).toEqual(['hollow-bargain']);
    expect(dispatch(s, 'p0', { type: 'guessRule', shift: 0, ruleId: 'calm' }, T0).ok).toBe(false); // once per shift
  });

  it('a wrong guess costs the Echo and reveals nothing', () => {
    const s = setup(['collector', 'keeper']);
    setRules(s, ['dimming-glow'], 'p1');
    const r = expectOk(dispatch(s, 'p0', { type: 'guessRule', shift: 0, ruleId: 'calm' }, T0));
    expect(r.events.find((e) => e.kind === 'guessResult')).toMatchObject({ correct: false });
    expect(privateView(s, 'p0')!.knownRules).toEqual([]);
  });
});

describe('Tide cards change real gameplay [RB]', () => {
  const onTile = (s: GameState, id: string, realm: 'forest' | 'drowned') => {
    const t = findPlace(s, (t) => t.realm === realm && t.echo && !t.grey);
    stand(s, id, t);
    return t;
  };

  it('The Hollow Bargain: harvest gives 4, Heart −2', () => {
    const s = setup(['keeper', 'collector']);
    setRules(s, ['hollow-bargain']);
    onTile(s, 'p0', 'forest');
    giveTurn(s, 'p0');
    expectOk(dispatch(s, 'p0', { type: 'harvest' }, T0));
    expect(getPlayer(s, 'p0')!.echoes).toBe(4);
    expect(s.heart).toBe(4);
  });

  it('The Shared Heart: 1 harvested Echo goes back to the Heart', () => {
    const s = setup(['keeper', 'collector']);
    setRules(s, ['shared-heart']);
    onTile(s, 'p0', 'forest');
    giveTurn(s, 'p0');
    expectOk(dispatch(s, 'p0', { type: 'harvest' }, T0));
    expect(getPlayer(s, 'p0')!.echoes).toBe(1);
    expect(s.heart).toBe(6);
    expect(s.heartLog.slice(-2).map((h) => h.delta)).toEqual([-1, 1]);
  });

  it('The Hungry Tide: ending a move on a Kingdom tile costs 1 Echo (none = cannot enter)', () => {
    const s = setup(['keeper', 'collector']);
    setRules(s, ['hungry-tide']);
    const k = 'k.bridge';
    const f = 'f.bridge';
    giveTurn(s, 'p0');
    expect(dispatch(s, 'p0', { type: 'move', to: k }, T0).ok).toBe(false);
    expectOk(dispatch(s, 'p0', { type: 'move', to: f }, T0)); // forest is free
    giveTurn(s, 'p1');
    expectOk(dispatch(s, 'p1', { type: 'move', to: k }, T0));
    expect(getPlayer(s, 'p1')!.echoes).toBe(2);
  });

  it('The Broken Current: no trading when either player stands on a Kingdom tile', () => {
    const s = setup(['collector', 'keeper']);
    setRules(s, ['broken-current']);
    stand(s, 'p1', findPlace(s, (t) => t.realm === 'drowned'));
    expect(dispatch(s, 'p0', { type: 'offerTrade', to: 'p1', give: 1, want: 0 }, T0).ok).toBe(false);
    stand(s, 'p1', findPlace(s, (t) => t.realm === 'forest'));
    expectOk(dispatch(s, 'p0', { type: 'offerTrade', to: 'p1', give: 1, want: 0 }, T0));
    stand(s, 'p1', findPlace(s, (t) => t.realm === 'drowned'));
    expect(dispatch(s, 'p1', { type: 'respondTrade', tradeId: s.trades[0].id, accept: true }, T0).ok).toBe(false);
  });

  it('The Silent Forest: players in the forest can only chat in emoji', () => {
    const s = setup(['collector', 'keeper']);
    setRules(s, ['silent-forest']);
    stand(s, 'p0', findPlace(s, (t) => t.realm === 'forest'));
    expect(dispatch(s, 'p0', { type: 'chat', text: 'help me' }, T0).ok).toBe(false);
    expectOk(dispatch(s, 'p0', { type: 'chat', text: '🌊🙏' }, T0));
    expectOk(dispatch(s, 'p1', { type: 'chat', text: 'from the Heart I can talk' }, T0));
  });

  it('The Greedy Roots: holding more than 6 Echoes costs 1 point each round, privately', () => {
    const s = setup(['collector', 'keeper']);
    setRules(s, ['greedy-roots']);
    getPlayer(s, 'p0')!.echoes = 7;
    getPlayer(s, 'p1')!.echoes = 6;
    passRounds(s, 1);
    expect(getPlayer(s, 'p0')!.penaltyPoints).toBe(1);
    expect(getPlayer(s, 'p1')!.penaltyPoints).toBe(0);
  });

  it('The Great Migration: Echo dots drift to a new tile every round', () => {
    const s = setup(['collector', 'keeper']);
    setRules(s, ['great-migration']);
    for (const t of s.places.filter((t) => t.realm !== 'heart').slice(0, 20)) t.echo = false; // room to drift
    const before = s.places.map((t) => t.echo).join();
    const dots = s.places.filter((t) => t.echo).length;
    passRounds(s, 1);
    expect(s.places.map((t) => t.echo).join()).not.toBe(before);
    expect(s.places.filter((t) => t.echo).length).toBe(dots);
  });

  it('The Dimming Glow: puzzle timers are halved', () => {
    const s = setup(['collector', 'keeper']);
    setRules(s, ['dimming-glow']);
    giveTurn(s, 'p0');
    expectOk(dispatch(s, 'p0', { type: 'solve', puzzleType: 'riddle' }, T0));
    expect(s.turn!.puzzle!.deadline - T0).toBe(20_000);
  });

  it('every card in the rule book exists', () => {
    expect(TIDE_RULES.map((r) => r.name)).toEqual([
      'The Silent Forest',
      'The Hungry Tide',
      'The Great Migration',
      'The Greedy Roots',
      'The Broken Current',
      'The Shared Heart',
      'The Hollow Bargain',
      'The Dimming Glow',
    ]);
  });
});

describe('Discoveries', () => {
  function discover(effect: (typeof DISCOVERIES)[number]['id'], prep?: (s: GameState) => void) {
    const s = setup(['collector', 'keeper']);
    const t = spot(s, 'f.rapids');
    t.discovery = effect;
    prep?.(s);
    giveTurn(s, 'p0');
    const r = expectOk(dispatch(s, 'p0', { type: 'move', to: 'f.rapids' }, T0));
    expect(t.discovery).toBeNull();
    expect(r.events.some((e) => e.kind === 'discovery')).toBe(true);
    return { s, p: getPlayer(s, 'p0')! };
  }

  it('Echo Cache gives 1 Echo; Whirlpool takes 1', () => {
    expect(discover('echoCache').p.echoes).toBe(4);
    expect(discover('whirlpool').p.echoes).toBe(2);
  });

  it('Heart Spring heals the Heart with a reason', () => {
    const { s } = discover('heartSpring');
    expect(s.heart).toBe(7);
    expect(s.heartLog.at(-1)!.reason).toMatch(/Heart Spring/);
  });

  it('Lost Lantern makes the next restore 1 cheaper; Quiet Shell adds 1 to the next puzzle', () => {
    expect(discover('lantern').p.perks.restoreDiscount).toBe(1);
    expect(discover('quietShell').p.perks.solveBonus).toBe(1);
  });

  it('Ancient Carving shows an active Tide card privately (or gives 1 Echo when calm)', () => {
    expect(discover('carving').p.echoes).toBe(4);
    const { p } = discover('carving', (s) => setRules(s, ['dimming-glow'], 'p1'));
    expect(p.knownRules).toEqual(['dimming-glow']);
  });

  it('Seed Pod regrows the nearest grey tile; Hidden Current moves you', () => {
    const { s } = discover('seedPod', (s) => {
      spot(s, 'k.reef').grey = true; // far
      spot(s, 'f.falls').grey = true; // nearest to the rapids
    });
    expect(spot(s, 'f.falls').grey).toBe(false);
    expect(spot(s, 'k.reef').grey).toBe(true);
    const { p } = discover('current');
    expect(p.at).not.toBe('f.rapids');
    expect(PLACES.find((q) => q.id === 'f.rapids')!.links).toContain(p.at);
  });

  it('Discovery locations never reach any client', () => {
    const s = createGame('X', 3);
    expect(JSON.stringify(publicView(s))).not.toContain('discovery');
  });
});

describe('Missions', () => {
  it('tracks progress automatically and announces completion privately', () => {
    const s = setup(['trickster', 'collector', 'keeper']);
    const thief = getPlayer(s, 'p0')!;
    thief.missionId = 'thief';
    getPlayer(s, 'p1')!.echoes = 10;
    getPlayer(s, 'p2')!.echoes = 10;
    let last: string[] = [];
    for (const t of ['p1', 'p2', 'p1']) {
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
    stand(s, 'p0', findPlace(s, (t) => t.realm === 'forest'));
    giveTurn(s, 'p0');
    expectOk(dispatch(s, 'p0', { type: 'harvest' }, T0));
    expect(p.missionDone).toBe(false);
    stand(s, 'p0', findPlace(s, (t) => t.realm === 'drowned'));
    giveTurn(s, 'p0');
    expectOk(dispatch(s, 'p0', { type: 'harvest' }, T0));
    expect(p.missionDone).toBe(true);
  });

  it('Explorer needs all 3 kinds in each of the 2 realms', () => {
    const s = setup(['keeper', 'collector']);
    const p = getPlayer(s, 'p0')!;
    p.missionId = 'explorer';
    p.stats.visited = ['forest:grove', 'forest:waters', 'forest:mushroom', 'drowned:reef', 'drowned:ruins'];
    expect(missionProgress(s, p)!.done).toBe(false);
    p.stats.visited.push('drowned:kelp');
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

  it('Tide Reader completes on the second right guess', () => {
    const s = setup(['collector', 'keeper', 'trickster']);
    const p = getPlayer(s, 'p0')!;
    p.missionId = 'tideReader';
    setRules(s, ['dimming-glow', 'calm'], 'p2');
    expectOk(dispatch(s, 'p0', { type: 'guessRule', shift: 0, ruleId: 'dimming-glow' }, T0));
    expect(p.missionDone).toBe(false);
    expectOk(dispatch(s, 'p0', { type: 'guessRule', shift: 1, ruleId: 'calm' }, T0));
    expect(p.missionDone).toBe(true);
  });

  it('Merchant counts completed trades', () => {
    const s = setup(['collector', 'keeper']);
    const a = getPlayer(s, 'p0')!;
    a.missionId = 'merchant';
    for (let i = 0; i < 3; i++) {
      expectOk(dispatch(s, 'p0', { type: 'offerTrade', to: 'p1', give: 1, want: 0 }, T0));
      expectOk(dispatch(s, 'p1', { type: 'respondTrade', tradeId: s.trades[0].id, accept: true }, T0));
    }
    expect(a.missionDone).toBe(true);
  });

  it("mission text is only in the owner's private view", () => {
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
    while ((s.phase === 'playing' || s.phase === 'tideShift') && guard++ < 500) {
      if (s.phase === 'tideShift') {
        const sh = s.shifts.at(-1)!;
        expectOk(dispatch(s, sh.shifterId, { type: 'chooseTide', ruleId: 'calm' }, sh.bargainUntil));
      } else expectOk(dispatch(s, s.turn!.playerId, { type: 'pass' }, T0));
    }
  }

  it('a full 8-round game: 2 Tide Shifts, tide −4, Echo points halved when the Heart ends below 4', () => {
    const s = setup(['collector', 'keeper', 'trickster']);
    playToEnd(s);
    expect(s.phase).toBe('chapterEnd');
    expect(s.round).toBe(8);
    expect(s.shifts).toHaveLength(2);
    expect(s.heart).toBe(2); // 6 − 4 tides
    const collector = s.result!.scores.find((x) => x.playerId === 'p0')!;
    expect(collector.echoesHalved).toBe(true);
    expect(collector.echoPoints).toBe(1); // floor(3 / 2)
  });

  it('scores: Echoes + 2 per restore + 3 mission + 2 per right guess + bloom − penalties', () => {
    const s = setup(['collector', 'keeper'], { shiftAfterRounds: [] });
    s.heart = 10;
    const p = getPlayer(s, 'p0')!;
    p.echoes = 7;
    p.restorePointsEarned = 4;
    p.restored = 2;
    p.missionId = 'collectorsPath';
    p.bonusPoints = 2;
    p.penaltyPoints = 1;
    setRules(s, ['hollow-bargain', 'dimming-glow'], 'p1');
    p.guesses = ['calm', 'dimming-glow'];
    passRounds(s, 8);
    const sc = s.result!.scores.find((x) => x.playerId === 'p0')!;
    expect(sc.echoPoints).toBe(7);
    expect(sc.restorePoints).toBe(4);
    expect(sc.missionPoints).toBe(3);
    expect(sc.guessPoints).toBe(2);
    expect(sc.bloomPoints).toBe(2);
    expect(sc.penaltyPoints).toBe(1);
    expect(sc.chapterTotal).toBe(17);
    expect(s.result!.winners).toEqual(['p0']);
  });

  it('tie-break: total, then tiles restored, then mission; otherwise shared', () => {
    const s = setup(['keeper', 'archivist'], { shiftAfterRounds: [] });
    s.heart = 10;
    s.players.forEach((p) => {
      p.echoes = 4;
      p.missionId = 'thief';
    });
    getPlayer(s, 'p1')!.restoredTotal = 1;
    passRounds(s, 8);
    expect(s.result!.winners).toEqual(['p1']);
  });

  it('[RB] next chapter: scores carry over, the Heart starts again at heartStart, map reshuffles, new missions and fresh Tide cards', () => {
    const s = setup(['collector', 'keeper', 'trickster'], { heartStart: 10 });
    playToEnd(s);
    const heart = s.heart;
    const totals = Object.fromEntries(s.result!.scores.map((x) => [x.playerId, x.total]));
    spot(s, 'f.lily').grey = true;
    spot(s, 'f.lily').echo = false;
    expectOk(system(s, { type: 'continueChapter' }, T0));
    expect(s.chapter).toBe(2);
    expect(s.round).toBe(1);
    expect(s.phase).toBe('playing');
    expect(s.heart).toBe(10); // heartStart, whatever it ended at
    s.players.forEach((p) => expect(p.bankedScore).toBe(totals[p.id]));
    expect(s.places.some((t) => t.grey)).toBe(false); // the map is fresh again
    expect(s.places.filter((t) => t.realm !== 'heart').every((t) => t.echo)).toBe(true);
    expect(s.players.every((p) => p.at === H)).toBe(true);
    expect(s.shifts).toEqual([]);
    expect(s.players.every((p) => p.missionId && p.knownRules.length === 0)).toBe(true);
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
