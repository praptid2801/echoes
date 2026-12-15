/**
 * One game table. The room is a thin, authoritative shell around the pure rules engine:
 * it owns identities, timers and delivery. Every rule lives in @tides/shared.
 *
 * Privacy model: nothing is synced automatically. The public view goes to everyone;
 * each phone receives its own private view; events carrying an `audience` only reach
 * those players. The shared screen (host) only ever sees public information.
 */
import { randomBytes, randomInt } from 'node:crypto';
import { Room, ServerError, type Client } from '@colyseus/core';
import type { Delayed } from '@colyseus/timer';
import {
  addPlayer,
  botAcceptsTrade,
  botAction,
  botMove,
  botName,
  botPuzzleAnswer,
  botShiftChoice,
  botTroopVote,
  C2S,
  CHARACTER_IDS,
  chooseCharacter,
  createGame,
  dispatch,
  getPlayer,
  privateView,
  publicView,
  removePlayer,
  S2C,
  startGame,
  system,
  type Command,
  type GameConfig,
  type GameEvent,
  type GameState,
  type Result,
  type SeatMsg,
  type SystemCommand,
} from '@tides/shared';
import { cleanName, parseCharacter, parseCommandMsg } from './validate';

/** Letters only, no vowels (no accidental words) and no look-alikes. */
const CODE_LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';
const activeCodes = new Set<string>();

export const ROOM_LIMITS = {
  /** automatic reconnection window (phone locked, wifi blip, page reload) */
  reconnectSec: Number(process.env.TIDES_RECONNECT_SEC ?? 120),
  /** an empty room (everyone gone) is closed after this */
  emptyTtlMs: Number(process.env.TIDES_EMPTY_TTL_MS ?? 15 * 60_000),
  /** a room nobody hosts is closed after this */
  noHostTtlMs: 60_000,
  /** a room never lives longer than this */
  maxLifetimeMs: 6 * 60 * 60_000,
  /** remembered command ids per player, for double-tap / resend protection */
  dedupeWindow: 200,
  /** pause before each computer-player step, so people can follow what it does */
  botDelayMs: Number(process.env.TIDES_BOT_DELAY_MS ?? 1600),
};

type Seat = { role: 'host' } | { role: 'player'; playerId: string };

function newCode(): string {
  for (let attempt = 0; attempt < 10_000; attempt++) {
    const code = Array.from({ length: 4 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('');
    if (!activeCodes.has(code)) return code;
  }
  throw new Error('No free room codes.');
}

const secret = () => randomBytes(18).toString('base64url');

export interface CreateOptions {
  /** test-only: fixed seed and config overrides (ignored unless TIDES_TEST=1) */
  seed?: number;
  config?: Partial<GameConfig>;
}

export class TidesRoom extends Room {
  maxClients = 12;
  maxMessagesPerSecond = 25;
  autoDispose = false;
  patchRate = null;

  game!: GameState;
  private seats = new Map<string, Seat>(); // sessionId -> seat
  private hostKey = secret();
  private hostSession: string | null = null;
  private playerKeys = new Map<string, string>(); // playerId -> key
  private seenCommands = new Map<string, string[]>(); // playerId -> recent command ids
  private timer: Delayed | null = null;
  private idleTimer: Delayed | null = null;
  private botTimer: Delayed | null = null;
  /** turn key for which a bot has already decided whether to move */
  private botMovedFor = '';
  private botRand = () => Math.random();
  /** test hook: a fake clock */
  now: () => number = () => Date.now();

  onCreate(options: CreateOptions = {}) {
    const code = newCode();
    activeCodes.add(code);
    this.roomId = code;
    const testing = process.env.TIDES_TEST === '1';
    const seed = testing && options.seed !== undefined ? options.seed : randomInt(2 ** 31);
    this.game = createGame(code, seed, testing ? options.config : undefined);
    this.maxClients = 1 + this.game.config.maxPlayers + 4; // spare slots for reconnect races
    this.setMetadata({ code });
    this.armIdle(ROOM_LIMITS.noHostTtlMs);
    this.clock.setTimeout(() => this.disconnect(), ROOM_LIMITS.maxLifetimeMs);

    this.onMessage(C2S.ping, (client) => client.send(S2C.pong, { t: Date.now() }));

    this.onMessage(C2S.chooseCharacter, (client, msg) => {
      const pid = this.playerOf(client);
      if (!pid) return this.err(client, 'Only players choose characters.');
      const parsed = parseCharacter(msg);
      if ('error' in parsed) return this.err(client, parsed.error);
      this.apply(client, chooseCharacter(this.game, pid, parsed.character));
    });

    this.onMessage(C2S.startGame, (client) => {
      if (!this.isHost(client)) return this.err(client, 'Only the shared screen can start the game.');
      this.apply(client, startGame(this.game, this.now()));
    });

    this.onMessage(C2S.continueChapter, (client) => {
      if (!this.isHost(client)) return this.err(client, 'Only the shared screen can continue.');
      this.apply(client, system(this.game, { type: 'continueChapter' }, this.now()));
    });

    this.onMessage(C2S.endGame, (client) => {
      if (!this.isHost(client)) return this.err(client, 'Only the shared screen can end the game.');
      this.apply(client, system(this.game, { type: 'endGame' }, this.now()));
    });

    this.onMessage(C2S.addBot, (client) => {
      if (!this.isHost(client)) return this.err(client, 'Only the shared screen can add computer players.');
      if (this.game.phase !== 'lobby') return this.err(client, 'Computer players can only join in the lobby.');
      const id = `bot_${randomBytes(4).toString('hex')}`;
      const r = addPlayer(this.game, id, botName(this.game.players.map((p) => p.name)));
      if (!r.ok) return this.err(client, r.error);
      getPlayer(this.game, id)!.bot = true;
      const free = CHARACTER_IDS.filter((c) => !this.game.players.some((o) => o.character === c));
      if (free.length) chooseCharacter(this.game, id, free[randomInt(free.length)]);
      this.sync();
    });

    this.onMessage(C2S.removeBot, (client, msg) => {
      if (!this.isHost(client)) return this.err(client, 'Only the shared screen can remove computer players.');
      const pid = typeof msg?.playerId === 'string' ? msg.playerId : '';
      if (!getPlayer(this.game, pid)?.bot) return this.err(client, 'That is not a computer player.');
      this.apply(client, removePlayer(this.game, pid));
    });

    this.onMessage(C2S.command, (client, raw) => {
      const pid = this.playerOf(client);
      if (!pid) return this.err(client, 'Only players can act.');
      const msg = parseCommandMsg(raw);
      if (typeof msg === 'string') return this.err(client, msg);
      const seen = this.seenCommands.get(pid) ?? [];
      if (seen.includes(msg.id)) return client.send(S2C.ack, { commandId: msg.id, duplicate: true });
      seen.push(msg.id);
      if (seen.length > ROOM_LIMITS.dedupeWindow) seen.shift();
      this.seenCommands.set(pid, seen);
      const r = dispatch(this.game, pid, msg.cmd, this.now());
      if (!r.ok) return this.err(client, r.error, msg.id);
      client.send(S2C.ack, { commandId: msg.id });
      this.sync(r.events);
    });

    this.onMessage('*', (client) => this.err(client, 'Unknown message.'));
  }

  // ───────────────────────────── joining ─────────────────────────────

  onAuth(_client: Client, options: any) {
    const role = options?.role;
    const key = typeof options?.key === 'string' ? options.key : undefined;
    if (role === 'host') {
      if (this.hostSession && this.hostSession !== 'dropped') throw new ServerError(4003, 'This room already has a shared screen.');
      if (this.hostSession === 'dropped' && key !== this.hostKey) throw new ServerError(4003, 'This room already has a shared screen.');
      return { role: 'host' };
    }
    if (role !== 'player') throw new ServerError(4000, 'Invalid join request.');
    if (!this.hostSession) throw new ServerError(4004, 'Room not found.');
    if (key) {
      const pid = [...this.playerKeys.entries()].find(([, k]) => k === key)?.[0];
      const p = pid ? getPlayer(this.game, pid) : undefined;
      if (p) {
        if (p.connected) throw new ServerError(4005, 'You are already connected from another device.');
        return { role: 'player', reclaim: p.id };
      }
    }
    if (this.game.phase !== 'lobby') throw new ServerError(4006, 'This game has already started.');
    const name = cleanName(options?.name).trim();
    if (!name) throw new ServerError(4000, 'Please enter a name.');
    if (this.game.players.length >= this.game.config.maxPlayers) throw new ServerError(4007, 'This room is full.');
    return { role: 'player', name };
  }

  onJoin(client: Client, _options: unknown, auth: { role: 'host' } | { role: 'player'; reclaim?: string; name?: string }) {
    this.cancelIdle();
    if (auth.role === 'host') {
      this.hostSession = client.sessionId;
      this.seats.set(client.sessionId, { role: 'host' });
      this.sendSeat(client, { role: 'host', playerId: null, key: this.hostKey, roomCode: this.roomId });
      client.send(S2C.public, publicView(this.game));
      return;
    }
    let pid = auth.reclaim;
    if (pid) {
      getPlayer(this.game, pid)!.connected = true;
    } else {
      pid = `p_${randomBytes(6).toString('hex')}`;
      const r = addPlayer(this.game, pid, auth.name ?? '');
      if (!r.ok) throw new ServerError(4000, r.error);
      this.playerKeys.set(pid, secret());
    }
    this.seats.set(client.sessionId, { role: 'player', playerId: pid });
    this.sendSeat(client, { role: 'player', playerId: pid, key: this.playerKeys.get(pid)!, roomCode: this.roomId });
    this.sync();
  }

  onDrop(client: Client) {
    const seat = this.seats.get(client.sessionId);
    if (!seat) return;
    if (seat.role === 'host') this.hostSession = 'dropped';
    else this.setConnected(seat.playerId, false);
    this.sync();
    this.allowReconnection(client, ROOM_LIMITS.reconnectSec);
    this.checkEmpty();
  }

  onReconnect(client: Client) {
    const seat = this.seats.get(client.sessionId);
    if (!seat) return;
    this.cancelIdle();
    if (seat.role === 'host') {
      this.hostSession = client.sessionId;
      client.send(S2C.public, publicView(this.game));
      return;
    }
    this.setConnected(seat.playerId, true);
    this.sync();
  }

  onLeave(client: Client) {
    const seat = this.seats.get(client.sessionId);
    this.seats.delete(client.sessionId);
    if (!seat) return;
    if (seat.role === 'host') {
      if (this.hostSession === client.sessionId || this.hostSession === 'dropped') this.hostSession = 'dropped';
    } else if (this.game.phase === 'lobby') {
      removePlayer(this.game, seat.playerId);
      this.playerKeys.delete(seat.playerId);
    } else {
      // mid-game: the seat is kept; the phone can come back with its key
      this.setConnected(seat.playerId, false);
    }
    this.sync();
    this.checkEmpty();
  }

  onDispose() {
    this.botTimer?.clear();
    activeCodes.delete(this.roomId);
  }

  // ───────────────────────────── delivery ─────────────────────────────

  private sync(events: GameEvent[] = []) {
    this.shortenAbsentTurn();
    const pub = publicView(this.game);
    const publicEvents = events.filter((e) => !e.audience);
    for (const client of this.clients) {
      const seat = this.seats.get(client.sessionId);
      if (!seat) continue;
      client.send(S2C.public, pub);
      if (seat.role === 'player') {
        client.send(S2C.private, privateView(this.game, seat.playerId));
        const mine = events.filter((e) => !e.audience || e.audience.includes(seat.playerId));
        if (mine.length) client.send(S2C.events, mine);
      } else if (publicEvents.length) {
        client.send(S2C.events, publicEvents);
      }
    }
    this.schedule();
    this.driveBots();
  }

  // ───────────────────────────── computer players ─────────────────────────────

  /** One pending bot step at a time; each step re-reads the game when it fires. */
  private driveBots() {
    if (this.botTimer || !this.nextBotStep()) return;
    this.botTimer = this.clock.setTimeout(() => {
      this.botTimer = null;
      const step = this.nextBotStep();
      if (step) step();
      this.driveBots();
    }, ROOM_LIMITS.botDelayMs);
  }

  private nextBotStep(): (() => void) | null {
    const g = this.game;
    const rand = this.botRand;
    const isBot = (id: string) => !!getPlayer(g, id)?.bot;
    if (g.phase === 'tideShift') {
      const sh = g.shifts[g.shifts.length - 1];
      if (isBot(sh.shifterId) && !sh.chosen)
        return () => this.botDo(sh.shifterId, { type: 'chooseTide', ruleId: botShiftChoice(sh.options, rand) }, { type: 'chooseTide', ruleId: 'calm' });
    }
    const trade = g.trades.find((t) => isBot(t.to));
    if (trade)
      return () =>
        this.botDo(trade.to, { type: 'respondTrade', tradeId: trade.id, accept: botAcceptsTrade(g, trade, rand) }, { type: 'respondTrade', tradeId: trade.id, accept: false });
    if (g.phase !== 'playing' || !g.turn) return null;
    const turn = g.turn;
    const pz = turn.puzzle;
    if (pz?.type === 'troop' && !isBot(turn.playerId)) {
      const judge = g.players.find((p) => p.bot && p.id !== turn.playerId && !(p.id in pz.votes));
      if (judge) return () => this.botDo(judge.id, { type: 'troopVote', yes: botTroopVote(rand) });
    }
    if (!isBot(turn.playerId)) return null;
    const id = turn.playerId;
    if (pz) return () => this.botDo(id, { type: 'puzzleAnswer', answer: botPuzzleAnswer(g, rand) });
    const key = `${id}:${turn.startedAt}:${g.round}`;
    if (!turn.moved && this.botMovedFor !== key)
      return () => {
        this.botMovedFor = key;
        const to = botMove(g, id, rand);
        if (to) this.botDo(id, { type: 'move', to });
      };
    return () => this.botDo(id, botAction(g, id, rand), { type: 'pass' });
  }

  /** Runs a bot command; if a hidden rule refuses it, falls back to a safe one. */
  private botDo(id: string, cmd: Command, fallback?: Command) {
    let r = dispatch(this.game, id, cmd, this.now());
    if (!r.ok && fallback) r = dispatch(this.game, id, fallback, this.now());
    if (r.ok) this.sync(r.events);
  }

  private apply(client: Client, r: Result) {
    if (!r.ok) return this.err(client, r.error);
    this.sync(r.events);
  }

  private err(client: Client, message: string, commandId?: string) {
    client.send(S2C.error, { message, commandId });
  }

  private sendSeat(client: Client, seat: SeatMsg) {
    client.send(S2C.seat, seat);
  }

  // ───────────────────────────── timers ─────────────────────────────

  /** Arms one timer for the next thing that can expire: a puzzle, a turn or a Tide Shift. */
  private schedule() {
    this.timer?.clear();
    this.timer = null;
    const next = this.nextDeadline();
    if (!next) return;
    const wait = Math.max(0, next.at - this.now()) + 25;
    this.timer = this.clock.setTimeout(() => this.fire(), wait);
  }

  private nextDeadline(): { at: number; cmd: SystemCommand } | null {
    const g = this.game;
    if (g.phase === 'tideShift') {
      const sh = g.shifts[g.shifts.length - 1];
      return { at: sh.chosen ? sh.bargainUntil : Math.max(sh.bargainUntil, sh.pickDeadline), cmd: { type: 'shiftTimeout' } };
    }
    if (g.phase !== 'playing' || !g.turn) return null;
    const candidates: { at: number; cmd: SystemCommand }[] = [{ at: g.turn.deadline, cmd: { type: 'turnTimeout' } }];
    if (g.turn.puzzle) candidates.push({ at: g.turn.puzzle.deadline, cmd: { type: 'puzzleTimeout' } });
    return candidates.sort((a, b) => a.at - b.at)[0];
  }

  /** Called by the timer; also callable from tests with a fake clock. */
  fire() {
    const next = this.nextDeadline();
    if (!next) return;
    const r = system(this.game, next.cmd, this.now());
    if (r.ok) this.sync(r.events);
    else this.schedule();
  }

  /** A disconnected player's turn is cut short, so the table is never stuck waiting. */
  private shortenAbsentTurn() {
    const t = this.game.turn;
    if (!t || this.game.phase !== 'playing') return;
    const p = getPlayer(this.game, t.playerId);
    if (!p || p.connected) return;
    const cap = this.now() + this.game.config.disconnectedTurnGraceSec * 1000;
    if (t.deadline > cap) t.deadline = cap;
  }

  // ───────────────────────────── housekeeping ─────────────────────────────

  private setConnected(pid: string, connected: boolean) {
    const p = getPlayer(this.game, pid);
    if (p) p.connected = connected;
  }

  private isHost(client: Client) {
    return this.seats.get(client.sessionId)?.role === 'host';
  }

  private playerOf(client: Client): string | null {
    const seat = this.seats.get(client.sessionId);
    return seat?.role === 'player' ? seat.playerId : null;
  }

  private checkEmpty() {
    const anyoneHere = [...this.seats.keys()].some((sid) => this.clients.some((c) => c.sessionId === sid));
    if (!anyoneHere) this.armIdle(ROOM_LIMITS.emptyTtlMs);
  }

  private armIdle(ms: number) {
    this.idleTimer?.clear();
    this.idleTimer = this.clock.setTimeout(() => this.disconnect(), ms);
  }

  private cancelIdle() {
    this.idleTimer?.clear();
    this.idleTimer = null;
  }
}
