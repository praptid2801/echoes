/**
 * The rules engine. Pure TypeScript with no I/O: the server owns one GameState per
 * room and calls these functions; tests and the balance simulator call them directly.
 *
 * Every function validates first and only then mutates. A failed validation returns
 * { ok: false, error } and leaves the state untouched.
 */
import { CHARACTERS, type CharacterId } from '../config/characters';
import { chapterDef } from '../config/chapters';
import { DEFAULT_CONFIG, type GameConfig } from '../config/game';
import { MISSION_IDS } from '../config/missions';
import { kindName, REALMS } from '../config/realms';
import { TIDE_RULES } from '../config/tideRules';
import { checkAnswer, drawPuzzle, PUZZLE_TYPES } from '../puzzles';
import { bestPath, chebyshev, generateBoard, posKey, reachable, samePos, tileAt } from './board';
import { missionProgress } from './missions';
import { randInt, seedFrom, shuffle } from './rng';
import { effectiveRules, startEchoes } from './rules';
import { scorePlayer, scoreWinners, silentWorldWinners } from './scoring';
import type {
  ChapterResult,
  Command,
  GameEvent,
  GameState,
  Player,
  PlayerStats,
  Pos,
  Result,
  SystemCommand,
} from './types';

const ok = (events: GameEvent[] = []): Result => ({ ok: true, events });
const fail = (error: string): Result => ({ ok: false, error });

const emptyStats = (): PlayerStats => ({
  harvests: 0,
  drownedHarvestEchoes: 0,
  solves: 0,
  puzzlesFailed: 0,
  restores: 0,
  steals: 0,
  timesStolenFrom: 0,
  blocks: 0,
  blocksOnPlayers: 0,
  trades: 0,
  visited: [],
});

// ───────────────────────────── setup / lobby ─────────────────────────────

export function createGame(roomCode: string, seed: string | number, config: Partial<GameConfig> = {}): GameState {
  const cfg = { ...DEFAULT_CONFIG, ...config };
  const state: GameState = {
    roomCode,
    phase: 'lobby',
    config: cfg,
    chapter: 1,
    round: 0,
    board: [],
    heartPos: { x: 0, y: 0 },
    heart: cfg.heartStart,
    heartLog: [],
    players: [],
    firstSeat: 0,
    turnIndex: 0,
    turn: null,
    dealtRules: [],
    activeShifts: 0,
    trades: [],
    usedPuzzleIds: [],
    result: null,
    rngState: seedFrom(seed),
    idCounter: 0,
    telemetry: {
      gameStartedAt: 0,
      chapterStartedAt: 0,
      turnDurationsMs: [],
      puzzleDurationsMs: [],
      puzzleOutcomes: [],
      actionCounts: {},
    },
  };
  const { board, heartPos } = generateBoard(state, cfg.boardSize);
  state.board = board;
  state.heartPos = heartPos;
  return state;
}

export function getPlayer(state: GameState, id: string): Player | undefined {
  return state.players.find((p) => p.id === id);
}

export function addPlayer(state: GameState, id: string, rawName: string): Result {
  if (state.phase !== 'lobby') return fail('This game has already started.');
  if (state.players.length >= state.config.maxPlayers) return fail('This room is full.');
  if (getPlayer(state, id)) return fail('Already joined.');
  const name = String(rawName ?? '').trim().replace(/\s+/g, ' ').slice(0, 16);
  if (!name) return fail('Please enter a name.');
  if (state.players.some((p) => p.name.toLowerCase() === name.toLowerCase()))
    return fail('Someone here already has that name.');
  state.players.push({
    id,
    name,
    character: null,
    seat: state.players.length,
    connected: true,
    x: state.heartPos.x,
    y: state.heartPos.y,
    echoes: 0,
    restored: 0,
    restoredTotal: 0,
    restorePointsEarned: 0,
    bankedScore: 0,
    missionId: null,
    missionDone: false,
    guesses: [],
    lastStoleFrom: null,
    stats: emptyStats(),
  });
  return ok();
}

export function removePlayer(state: GameState, id: string): Result {
  if (state.phase !== 'lobby') return fail('Players can only leave from the lobby.');
  state.players = state.players.filter((p) => p.id !== id);
  state.players.forEach((p, i) => (p.seat = i));
  return ok();
}

export function chooseCharacter(state: GameState, id: string, character: CharacterId | null): Result {
  if (state.phase !== 'lobby') return fail('Characters are chosen in the lobby.');
  const p = getPlayer(state, id);
  if (!p) return fail('Unknown player.');
  if (character !== null && !CHARACTERS[character]) return fail('Unknown character.');
  if (character && state.players.some((o) => o.id !== id && o.character === character))
    return fail(`${CHARACTERS[character].name} has already been chosen.`);
  p.character = character;
  return ok();
}

export function canStart(state: GameState): string | null {
  if (state.phase !== 'lobby') return 'The game has already started.';
  if (state.players.length < state.config.minPlayers)
    return `At least ${state.config.minPlayers} players are needed.`;
  const missing = state.players.filter((p) => !p.character);
  if (missing.length) return `Waiting for ${missing.map((p) => p.name).join(', ')} to choose a Drifter.`;
  return null;
}

/** Deal two secret Tide rules for the chapter, avoiding rules already used if possible. */
function dealRules(state: GameState, avoid: string[] = []) {
  const poolIds = chapterDef(state.chapter).tideRulePool ?? TIDE_RULES.map((r) => r.id);
  const fresh = poolIds.filter((id) => !avoid.includes(id));
  const source = fresh.length >= state.config.shiftAfterRounds.length ? fresh : poolIds;
  state.dealtRules = shuffle(state, source).slice(0, state.config.shiftAfterRounds.length);
  state.activeShifts = 0;
}

function dealMissions(state: GameState) {
  const deck = shuffle(state, MISSION_IDS);
  state.players.forEach((p, i) => {
    p.missionId = deck[i % deck.length];
    p.missionDone = false;
  });
}

function resetForChapter(state: GameState, p: Player) {
  p.x = state.heartPos.x;
  p.y = state.heartPos.y;
  p.echoes = startEchoes(state, p);
  p.restored = 0;
  p.restorePointsEarned = 0;
  p.guesses = state.config.shiftAfterRounds.map(() => null);
  p.lastStoleFrom = null;
  p.stats = emptyStats();
}

export function startGame(state: GameState, now: number): Result {
  const why = canStart(state);
  if (why) return fail(why);
  state.phase = 'playing';
  state.round = 1;
  state.heart = state.config.heartStart;
  state.players.forEach((p) => resetForChapter(state, p));
  dealMissions(state);
  dealRules(state);
  state.firstSeat = randInt(state, state.players.length);
  state.telemetry.gameStartedAt = now;
  state.telemetry.chapterStartedAt = now;
  const events: GameEvent[] = [{ kind: 'chapterStarted', chapter: state.chapter }];
  beginTurn(state, state.firstSeat, now, events);
  return ok(events);
}

// ───────────────────────────── turn flow ─────────────────────────────

function beginTurn(state: GameState, index: number, now: number, events: GameEvent[]) {
  state.turnIndex = index;
  const p = state.players[index];
  state.turn = { playerId: p.id, moved: false, startedAt: now, puzzle: null };
  events.push({ kind: 'turnStarted', playerId: p.id, round: state.round });
}

export function currentPlayer(state: GameState): Player | null {
  return state.turn ? getPlayer(state, state.turn.playerId) ?? null : null;
}

function count(state: GameState, action: string) {
  state.telemetry.actionCounts[action] = (state.telemetry.actionCounts[action] ?? 0) + 1;
}

function endTurn(state: GameState, now: number, events: GameEvent[], stole = false) {
  const p = currentPlayer(state);
  if (!p || state.phase !== 'playing') return;
  if (!stole) p.lastStoleFrom = null; // "can't steal from the same player two turns in a row"
  state.telemetry.turnDurationsMs.push(now - (state.turn?.startedAt ?? now));
  state.turn = null;
  const n = state.players.length;
  const next = (state.turnIndex + 1) % n;
  if (next === state.firstSeat) {
    endRound(state, now, events);
    if (state.phase !== 'playing') return;
  }
  beginTurn(state, next, now, events);
}

function endRound(state: GameState, now: number, events: GameEvent[]) {
  const tide = effectiveRules(state, null).tidePerRound;
  events.push({ kind: 'roundEnded', round: state.round, tide });
  changeHeart(state, -tide, 'The tide is rising', now, events);
  if (state.phase !== 'playing') return;

  const withered: Pos[] = [];
  for (const t of state.board)
    if (t.thorn && t.thorn.expiresAfterRound <= state.round) {
      t.thorn = null;
      withered.push({ x: t.x, y: t.y });
    }
  if (withered.length) events.push({ kind: 'thornsWithered', at: withered });

  if (state.config.shiftAfterRounds.includes(state.round) && state.activeShifts < state.dealtRules.length) {
    state.activeShifts++;
    events.push({ kind: 'tideShift', shift: state.activeShifts });
  }

  // Trade offers don't outlive the round they were made in.
  for (const t of state.trades) events.push({ kind: 'tradeCancelled', tradeId: t.id, audience: [t.from, t.to] });
  state.trades = [];

  if (state.round >= state.config.rounds) {
    finishChapter(state, 'rounds', now, events);
    return;
  }
  state.round++;
}

/** Applies a Heart change with its reason; ends the game if the Heart reaches 0. */
function changeHeart(state: GameState, delta: number, reason: string, now: number, events: GameEvent[]) {
  const before = state.heart;
  state.heart = Math.max(0, Math.min(state.config.heartMax, state.heart + delta));
  const actual = state.heart - before;
  state.heartLog.push({ delta: actual, reason, round: state.round, value: state.heart, at: now });
  if (state.heartLog.length > 60) state.heartLog.shift();
  events.push({ kind: 'heart', delta: actual, reason, value: state.heart });
  if (state.heart <= 0 && state.phase === 'playing') finishChapter(state, 'heartZero', now, events);
}

function finishChapter(state: GameState, reason: 'rounds' | 'heartZero', now: number, events: GameEvent[]) {
  const scores = state.players.map((p) => scorePlayer(state, p));
  const restoredTotals = Object.fromEntries(state.players.map((p) => [p.id, p.restoredTotal]));
  const winners = reason === 'heartZero' ? silentWorldWinners(state.players) : scoreWinners(scores, restoredTotals);
  const result: ChapterResult = {
    chapter: state.chapter,
    reason,
    heart: state.heart,
    winners,
    winCondition: reason === 'heartZero' ? 'heartZero' : 'highestScore',
    scores,
    revealedRules: state.dealtRules.slice(0, state.activeShifts),
  };
  state.result = result;
  state.turn = null;
  for (const t of state.trades) events.push({ kind: 'tradeCancelled', tradeId: t.id, audience: [t.from, t.to] });
  state.trades = [];
  state.phase = reason === 'heartZero' ? 'gameOver' : 'chapterEnd';
  if (reason === 'heartZero') events.push({ kind: 'worldSilent' });
  events.push({ kind: 'chapterEnded', result });
}

function checkMissions(state: GameState, p: Player, events: GameEvent[]) {
  if (p.missionDone) return;
  const prog = missionProgress(state, p);
  if (prog?.done) {
    p.missionDone = true;
    events.push({ kind: 'missionComplete', playerId: p.id, audience: [p.id] });
    events.push({ kind: 'missionWhisper' });
  }
}

// ───────────────────────────── player commands ─────────────────────────────

export function dispatch(state: GameState, playerId: string, cmd: Command, now: number): Result {
  const p = getPlayer(state, playerId);
  if (!p) return fail('Unknown player.');
  if (state.phase !== 'playing') return fail('The game is not in play.');
  if (!cmd || typeof cmd !== 'object') return fail('Invalid command.');

  // Commands allowed at any time during play
  switch (cmd.type) {
    case 'offerTrade':
      return offerTrade(state, p, cmd, now);
    case 'respondTrade':
      return respondTrade(state, p, cmd);
    case 'cancelTrade':
      return cancelTrade(state, p, cmd.tradeId);
    case 'guessRule':
      return guessRule(state, p, cmd.shift, cmd.ruleId);
    case 'troopVote':
      return troopVote(state, p, cmd.yes, now);
  }

  // Turn commands
  const turn = state.turn;
  if (!turn || turn.playerId !== p.id) return fail('It is not your turn.');
  if (turn.puzzle && cmd.type !== 'puzzleAnswer') return fail('Finish your puzzle first.');
  const rules = effectiveRules(state, p);
  const here = tileAt(state.board, state.config.boardSize, p)!;
  const events: GameEvent[] = [];

  switch (cmd.type) {
    case 'move': {
      if (turn.moved) return fail('You have already moved this turn.');
      const to = cmd.to;
      if (!to || !Number.isInteger(to.x) || !Number.isInteger(to.y)) return fail('Invalid tile.');
      if (samePos(to, p)) return fail('Choose a different tile, or act from where you stand.');
      const target = tileAt(state.board, state.config.boardSize, to);
      if (!target) return fail('That tile is off the board.');
      if (target.thorn) return fail('A thorn wall blocks that tile.');
      const visited = new Set(p.stats.visited);
      const path = bestPath(state.board, state.config.boardSize, p, to, rules.moveRange, visited);
      if (!path) return fail(`You can move up to ${rules.moveRange} tiles.`);
      for (const step of path) {
        const t = tileAt(state.board, state.config.boardSize, step)!;
        if (t.realm !== 'heart') visited.add(`${t.realm}:${t.kind}`);
      }
      p.stats.visited = [...visited];
      p.x = to.x;
      p.y = to.y;
      turn.moved = true;
      events.push({ kind: 'moved', playerId: p.id, path });
      checkMissions(state, p, events);
      return ok(events);
    }

    case 'harvest': {
      if (here.realm === 'heart') return fail('The Heart cannot be harvested.');
      if (here.grey) return fail('This tile is already grey. Restore it first.');
      if (rules.harvestBannedRealms.includes(here.realm))
        return fail('The tide will not let you harvest here.');
      p.echoes += rules.harvestEchoes;
      here.grey = true;
      p.stats.harvests++;
      if (here.realm === 'drowned') p.stats.drownedHarvestEchoes += rules.harvestEchoes;
      count(state, 'harvest');
      events.push({ kind: 'harvested', playerId: p.id, at: { x: here.x, y: here.y }, echoes: rules.harvestEchoes });
      changeHeart(state, -rules.harvestHeartCost, `${p.name} harvested`, now, events);
      if (state.phase !== 'playing') return ok(events);
      checkMissions(state, p, events);
      endTurn(state, now, events);
      return ok(events);
    }

    case 'solve': {
      if (!PUZZLE_TYPES.includes(cmd.puzzleType)) return fail('Unknown puzzle type.');
      const puzzle = drawPuzzle(state, cmd.puzzleType, now, chapterDef(state.chapter).puzzleTier);
      turn.puzzle = puzzle;
      count(state, 'solve');
      events.push({
        kind: 'puzzleStarted',
        playerId: p.id,
        puzzleType: puzzle.type,
        task: puzzle.prompt.type === 'troop' ? puzzle.prompt.task : undefined,
      });
      return ok(events);
    }

    case 'puzzleAnswer': {
      const puzzle = turn.puzzle;
      if (!puzzle) return fail('You have no puzzle open.');
      if (puzzle.type === 'troop') return fail('The other players judge a troop task.');
      // 2 s of grace for network latency
      const solved = now <= puzzle.deadline + 2000 && checkAnswer(puzzle, cmd.answer);
      resolvePuzzle(state, p, solved, now, events);
      return ok(events);
    }

    case 'restore': {
      const at = cmd.at;
      const target = at && tileAt(state.board, state.config.boardSize, at);
      if (!target) return fail('Choose a tile to restore.');
      if (chebyshev(target, p) > state.config.restoreReach)
        return fail(state.config.restoreReach ? 'You can restore your tile or one next to you.' : 'You can only restore the tile you stand on.');
      if (!target.grey) return fail('Only grey tiles can be restored.');
      if (p.echoes < rules.restoreCost)
        return fail(`Restoring costs ${rules.restoreCost} Echo${rules.restoreCost > 1 ? 'es' : ''}. You have ${p.echoes}.`);
      p.echoes -= rules.restoreCost;
      target.grey = false;
      p.restored++;
      p.restoredTotal++;
      p.restorePointsEarned += rules.restorePoints;
      p.stats.restores++;
      count(state, 'restore');
      events.push({ kind: 'restored', playerId: p.id, at: { x: target.x, y: target.y }, points: rules.restorePoints });
      changeHeart(state, state.config.restoreHeart, `${p.name} restored ${kindName(target.realm, target.kind)}`, now, events);
      checkMissions(state, p, events);
      endTurn(state, now, events);
      return ok(events);
    }

    case 'steal': {
      if (rules.stealDisabled) return fail('The tide stills your hands: stealing is impossible right now.');
      const target = getPlayer(state, cmd.targetId);
      if (!target || target.id === p.id) return fail('Choose another player.');
      if (!samePos(target, p)) return fail('You can only steal from a player on your tile.');
      if (p.lastStoleFrom === target.id) return fail(`You stole from ${target.name} last turn. Choose someone else.`);
      if (target.echoes <= 0) return fail(`${target.name} has no Echoes to steal.`);
      const amount = Math.min(rules.stealAmount, target.echoes);
      target.echoes -= amount;
      p.echoes += amount;
      p.lastStoleFrom = target.id;
      p.stats.steals++;
      target.stats.timesStolenFrom++;
      count(state, 'steal');
      events.push({ kind: 'stole', playerId: p.id, targetId: target.id, amount });
      checkMissions(state, p, events);
      endTurn(state, now, events, true);
      return ok(events);
    }

    case 'block': {
      if (rules.blockDisabled) return fail('Thorns will not grow under this tide.');
      const at = cmd.at;
      const target = at && tileAt(state.board, state.config.boardSize, at);
      if (!target) return fail('Choose a tile to block.');
      if (target.realm === 'heart') return fail('The Heart tile can never be blocked.');
      if (samePos(target, p)) return fail('You cannot block your own tile.');
      if (chebyshev(target, p) > state.config.blockRange)
        return fail(`You can block a tile up to ${state.config.blockRange} steps away.`);
      if (target.thorn) return fail('There is already a thorn wall there.');
      // Gatekeeper: it counts as blocking another player if the tile was in their reach.
      const blocksSomeone = state.players.some(
        (o) =>
          o.id !== p.id &&
          reachable(state.board, state.config.boardSize, o, effectiveRules(state, o).moveRange).has(posKey(target)),
      );
      target.thorn = { by: p.id, expiresAfterRound: state.round + 1 };
      p.stats.blocks++;
      if (blocksSomeone) p.stats.blocksOnPlayers++;
      count(state, 'block');
      events.push({ kind: 'blocked', playerId: p.id, at: { x: target.x, y: target.y } });
      checkMissions(state, p, events);
      endTurn(state, now, events);
      return ok(events);
    }

    case 'pass': {
      count(state, 'pass');
      events.push({ kind: 'passed', playerId: p.id, auto: false });
      endTurn(state, now, events);
      return ok(events);
    }
  }
  return fail('Unknown command.');
}

function resolvePuzzle(state: GameState, p: Player, solved: boolean, now: number, events: GameEvent[]) {
  const puzzle = state.turn?.puzzle;
  if (!puzzle) return;
  const reward = solved ? effectiveRules(state, p).solveEchoes : 0;
  p.echoes += reward;
  if (solved) p.stats.solves++;
  else p.stats.puzzlesFailed++;
  state.telemetry.puzzleDurationsMs.push(now - puzzle.startedAt);
  state.telemetry.puzzleOutcomes.push({ type: puzzle.type, solved });
  events.push({ kind: 'puzzleResolved', playerId: p.id, puzzleType: puzzle.type, solved, echoes: reward });
  state.turn!.puzzle = null;
  checkMissions(state, p, events);
  endTurn(state, now, events);
}

function troopVote(state: GameState, voter: Player, yes: boolean, now: number): Result {
  const puzzle = state.turn?.puzzle;
  if (!puzzle || puzzle.type !== 'troop') return fail('There is no troop task to judge.');
  if (state.turn!.playerId === voter.id) return fail('The others judge your troop task.');
  if (voter.id in puzzle.votes) return fail('You have already voted.');
  puzzle.votes[voter.id] = !!yes;
  const judges = state.players.filter((o) => o.id !== state.turn!.playerId && o.connected);
  const events: GameEvent[] = [];
  if (judges.every((j) => j.id in puzzle.votes)) {
    resolvePuzzle(state, getPlayer(state, state.turn!.playerId)!, troopPassed(puzzle.votes), now, events);
  }
  return ok(events);
}

/** Majority of votes cast says yes; a tie counts as success; no votes = fail. */
function troopPassed(votes: Record<string, boolean>): boolean {
  const v = Object.values(votes);
  const yes = v.filter(Boolean).length;
  return yes > 0 && yes * 2 >= v.length;
}

function offerTrade(state: GameState, p: Player, cmd: Extract<Command, { type: 'offerTrade' }>, now: number): Result {
  const to = getPlayer(state, cmd.to);
  if (!to || to.id === p.id) return fail('Choose another player to trade with.');
  const give = Number(cmd.give);
  const want = Number(cmd.want);
  if (![give, want].every((n) => Number.isInteger(n) && n >= 0 && n <= 99)) return fail('Invalid amounts.');
  if (give + want === 0) return fail('A trade must move at least one Echo.');
  if (give > p.echoes) return fail(`You only have ${p.echoes} Echoes.`);
  if (state.trades.some((t) => t.from === p.id)) return fail('You already have an offer waiting. Cancel it first.');
  const trade = {
    id: `t${++state.idCounter}`,
    from: p.id,
    to: to.id,
    give,
    want,
    note: String(cmd.note ?? '').slice(0, 80),
    createdAt: now,
  };
  state.trades.push(trade);
  return ok([{ kind: 'tradeOffered', trade, audience: [p.id, to.id] }]);
}

function respondTrade(state: GameState, p: Player, cmd: Extract<Command, { type: 'respondTrade' }>): Result {
  const trade = state.trades.find((t) => t.id === cmd.tradeId);
  if (!trade) return fail('That offer is no longer open.');
  if (trade.to !== p.id) return fail('Only the receiving player can answer this offer.');
  const from = getPlayer(state, trade.from)!;
  if (cmd.accept) {
    if (p.echoes < trade.want) return fail(`You need ${trade.want} Echoes to accept. You can still reject it.`);
    if (from.echoes < trade.give) return fail(`${from.name} no longer has ${trade.give} Echoes. You can reject it.`);
  }
  state.trades = state.trades.filter((t) => t.id !== trade.id);
  const events: GameEvent[] = [];
  if (cmd.accept) {
    from.echoes += trade.want - trade.give;
    p.echoes += trade.give - trade.want;
    from.stats.trades++;
    p.stats.trades++;
    count(state, 'trade');
    checkMissions(state, from, events);
    checkMissions(state, p, events);
  }
  events.unshift({
    kind: 'tradeResolved',
    tradeId: trade.id,
    from: trade.from,
    to: trade.to,
    accepted: !!cmd.accept,
    give: trade.give,
    want: trade.want,
  });
  return ok(events);
}

function cancelTrade(state: GameState, p: Player, tradeId: string): Result {
  const trade = state.trades.find((t) => t.id === tradeId);
  if (!trade || trade.from !== p.id) return fail('No such offer of yours.');
  state.trades = state.trades.filter((t) => t.id !== tradeId);
  return ok([{ kind: 'tradeCancelled', tradeId, audience: [trade.from, trade.to] }]);
}

function guessRule(state: GameState, p: Player, shift: number, ruleId: string): Result {
  if (!Number.isInteger(shift) || shift < 0 || shift >= state.activeShifts)
    return fail('That Tide Shift has not happened yet.');
  if (p.guesses[shift] != null) return fail('You have already guessed this shift.');
  if (!TIDE_RULES.some((r) => r.id === ruleId)) return fail('Unknown rule.');
  if (p.echoes < state.config.guessCost) return fail(`A guess costs ${state.config.guessCost} Echo.`);
  p.echoes -= state.config.guessCost;
  p.guesses[shift] = ruleId;
  count(state, 'guess');
  const events: GameEvent[] = [{ kind: 'ruleGuessed', playerId: p.id, shift }];
  return ok(events);
}

// ───────────────────────────── system commands ─────────────────────────────

export function system(state: GameState, cmd: SystemCommand, now: number): Result {
  const events: GameEvent[] = [];
  switch (cmd.type) {
    case 'turnTimeout': {
      const p = currentPlayer(state);
      if (!p || state.phase !== 'playing') return fail('No turn in progress.');
      if (state.turn!.puzzle) {
        resolvePuzzle(state, p, state.turn!.puzzle.type === 'troop' && troopPassed(state.turn!.puzzle.votes), now, events);
      } else {
        count(state, 'autoPass');
        events.push({ kind: 'passed', playerId: p.id, auto: true });
        endTurn(state, now, events);
      }
      return ok(events);
    }
    case 'puzzleTimeout': {
      const p = currentPlayer(state);
      const puzzle = state.turn?.puzzle;
      if (!p || !puzzle) return fail('No puzzle in progress.');
      if (now < puzzle.deadline) return fail('Time is not up yet.');
      resolvePuzzle(state, p, puzzle.type === 'troop' && troopPassed(puzzle.votes), now, events);
      return ok(events);
    }
    case 'continueChapter': {
      if (state.phase !== 'chapterEnd' || !state.result) return fail('There is no finished chapter to continue from.');
      for (const s of state.result.scores) {
        const p = getPlayer(state, s.playerId);
        if (p) p.bankedScore = s.total;
      }
      const previousRules = state.dealtRules;
      state.chapter++;
      state.round = 1;
      state.result = null;
      const { board, heartPos } = generateBoard(state, state.config.boardSize);
      state.board = board;
      state.heartPos = heartPos;
      state.players.forEach((p) => resetForChapter(state, p));
      dealMissions(state);
      dealRules(state, previousRules);
      // usedPuzzleIds is kept, so puzzles stay unique across chapters too
      state.phase = 'playing';
      state.telemetry.chapterStartedAt = now;
      events.push({ kind: 'chapterStarted', chapter: state.chapter });
      beginTurn(state, state.firstSeat, now, events);
      return ok(events);
    }
    case 'endGame': {
      if (state.phase !== 'chapterEnd') return fail('The chapter is not over.');
      state.phase = 'gameOver';
      return ok(events);
    }
  }
  return fail('Unknown system command.');
}

// ───────────────────────────── helpers for UIs and bots ─────────────────────────────

export interface ActionAvailability {
  ok: boolean;
  reason?: string;
}

export interface LegalActions {
  isMyTurn: boolean;
  canMove: boolean;
  reachable: Pos[];
  harvest: ActionAvailability;
  solve: ActionAvailability;
  restore: ActionAvailability & { targets: Pos[]; cost: number };
  steal: ActionAvailability & { targets: string[] };
  block: ActionAvailability & { targets: Pos[] };
}

/** What the player could do right now, with plain-language reasons when they can't. */
export function legalActions(state: GameState, playerId: string): LegalActions {
  const p = getPlayer(state, playerId);
  const none: ActionAvailability = { ok: false, reason: 'Not your turn' };
  const base: LegalActions = {
    isMyTurn: false,
    canMove: false,
    reachable: [],
    harvest: none,
    solve: none,
    restore: { ...none, targets: [], cost: 0 },
    steal: { ...none, targets: [] },
    block: { ...none, targets: [] },
  };
  if (!p || state.phase !== 'playing' || state.turn?.playerId !== p.id || state.turn.puzzle) return base;
  const size = state.config.boardSize;
  const r = effectiveRules(state, p);
  const here = tileAt(state.board, size, p)!;
  const reach = state.turn.moved
    ? []
    : [...reachable(state.board, size, p, r.moveRange).keys()]
        .map((k) => {
          const [x, y] = k.split(',').map(Number);
          return { x, y };
        })
        .filter((q) => !samePos(q, p));

  const harvest: ActionAvailability =
    here.realm === 'heart'
      ? { ok: false, reason: 'The Heart cannot be harvested' }
      : here.grey
        ? { ok: false, reason: 'This tile is already grey' }
        : r.harvestBannedRealms.includes(here.realm)
          ? { ok: false, reason: 'The tide forbids harvesting here' }
          : { ok: true };

  const restoreTargets = state.board
    .filter((t) => t.grey && chebyshev(t, p) <= state.config.restoreReach)
    .map((t) => ({ x: t.x, y: t.y }));
  const restore =
    !restoreTargets.length
      ? { ok: false, reason: 'No grey tile within reach', targets: [], cost: r.restoreCost }
      : p.echoes < r.restoreCost
        ? { ok: false, reason: `Needs ${r.restoreCost} Echoes`, targets: restoreTargets, cost: r.restoreCost }
        : { ok: true, targets: restoreTargets, cost: r.restoreCost };

  const stealTargets = state.players
    .filter((o) => o.id !== p.id && samePos(o, p) && o.echoes > 0 && p.lastStoleFrom !== o.id)
    .map((o) => o.id);
  const steal = r.stealDisabled
    ? { ok: false, reason: 'The tide forbids stealing', targets: [] }
    : stealTargets.length
      ? { ok: true, targets: stealTargets }
      : { ok: false, reason: 'Nobody on your tile to steal from', targets: [] };

  const blockTargets = r.blockDisabled
    ? []
    : state.board
        .filter((t) => t.realm !== 'heart' && !t.thorn && !samePos(t, p) && chebyshev(t, p) <= state.config.blockRange)
        .map((t) => ({ x: t.x, y: t.y }));
  const block = r.blockDisabled
    ? { ok: false, reason: 'Thorns will not grow under this tide', targets: [] }
    : { ok: blockTargets.length > 0, targets: blockTargets };

  return {
    isMyTurn: true,
    canMove: !state.turn.moved,
    reachable: reach,
    harvest,
    solve: { ok: true },
    restore,
    steal,
    block,
  };
}

export const REALM_NAMES = Object.fromEntries(Object.values(REALMS).map((r) => [r.id, r.name]));
