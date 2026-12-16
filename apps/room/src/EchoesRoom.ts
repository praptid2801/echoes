/**
 * One game table. A thin, authoritative shell around the pure rules engine (@echoes/rules):
 * it owns identities, seats, timers, delivery and computer players. Every rule lives in the engine.
 *
 * Privacy: nothing is synced automatically. The public view goes to everyone, each phone gets
 * its own private view, and events with an `audience` reach only those players. The shared
 * screen only ever sees public information.
 *
 * Walking: the screen holds the painted routes, so it walks the active Drifter. The phone's
 * joystick is relayed to it, it reports where the Drifter stands, and the phone confirms the stop
 * as an ordinary `move` command that the engine checks.
 */
import { randomBytes, randomInt } from 'node:crypto';
import { networkInterfaces } from 'node:os';
import { Room, ServerError, type Client } from '@colyseus/core';
import type { Delayed } from '@colyseus/timer';
import {
  C2S,
  cleanName,
  cleanSteer,
  parseCmd,
  S2C,
  type AckMsg,
  type JoinOptions,
  type ReachMsg,
  type SeatMsg,
  type StandingMsg,
  type SteerRelay,
} from '@echoes/protocol';
import {
  addPlayer,
  botAcceptsTrade,
  botAction,
  botMove,
  botName,
  botPuzzleAnswer,
  botShiftChoice,
  botTroopVote,
  canStart,
  CHARACTER_IDS,
  chooseCharacter,
  createGame,
  dispatch,
  getPlayer,
  legalActions,
  privateView,
  publicView,
  removePlayer,
  startGame,
  system,
  type CharacterId,
  type Command,
  type GameConfig,
  type GameEvent,
  type GameState,
  type Result,
  type SystemCommand,
} from '@echoes/rules';

/** No vowels (no accidental words), no look-alikes. */
const CODE_LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';
const liveCodes = new Set<string>();
const secret = () => randomBytes(18).toString('base64url');

/** This computer's addresses on the local network, so the screen can show phones where to go. */
function lanAddresses(): string[] {
  // Wi-Fi first (en0 on a Mac), then other en* adapters; skip self-assigned 169.254.x addresses
  return Object.entries(networkInterfaces())
    .flatMap(([name, list]) => (list ?? []).map((a) => ({ name, ...a })))
    .filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'))
    .sort((x, y) => rank(x.name) - rank(y.name))
    .map((a) => a.address);
}
const rank = (name: string) => (name === 'en0' ? 0 : name.startsWith('en') ? 1 : 2);

export const LIMITS = {
  reconnectSec: Number(process.env.ECHOES_RECONNECT_SEC ?? 120),
  emptyTtlMs: 15 * 60_000,
  noScreenTtlMs: 60_000,
  maxLifetimeMs: 6 * 60 * 60_000,
  dedupe: 200,
  /** world views for players somewhere else (online play) */
  maxViewers: 8,
  /** pause before a computer player acts, so the table can follow it */
  botDelayMs: Number(process.env.ECHOES_BOT_DELAY_MS ?? 1600),
  /** after a computer player moves, let the screen finish walking it there */
  /** per step walked */
  botWalkMs: Number(process.env.ECHOES_BOT_WALK_MS ?? 3600),
};

type Seat = { role: 'screen' } | { role: 'viewer' } | { role: 'player'; playerId: string };
type Auth = { role: 'screen' } | { role: 'viewer' } | { role: 'player'; reclaim?: string; name?: string };

export interface CreateOptions {
  /** tests only (ECHOES_TEST=1): fixed seed and config */
  seed?: number;
  config?: Partial<GameConfig>;
}

export class EchoesRoom extends Room {
  maxClients = 16;
  /** phones throttle steering to ~10 a second; this only stops a real flood */
  maxMessagesPerSecond = 80;
  autoDispose = false;

  game!: GameState;
  private seats = new Map<string, Seat>(); // sessionId → seat
  private screenKey = secret();
  private playerKeys = new Map<string, string>(); // playerId → key
  private seen = new Map<string, string[]>(); // playerId → recent command ids
  private standing: StandingMsg | null = null;
  private timer: Delayed | null = null;
  private idle: Delayed | null = null;
  private botTimer: Delayed | null = null;
  private botMovedFor = '';
  now: () => number = () => Date.now();

  onCreate(options: CreateOptions = {}) {
    let code = '';
    do code = Array.from({ length: 4 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('');
    while (liveCodes.has(code));
    liveCodes.add(code);
    this.roomId = code;
    const test = process.env.ECHOES_TEST === '1';
    this.game = createGame(code, test && options.seed !== undefined ? options.seed : randomInt(2 ** 31), test ? options.config : undefined);
    this.setMetadata({ code });
    this.armIdle(LIMITS.noScreenTtlMs);
    this.clock.setTimeout(() => this.disconnect(), LIMITS.maxLifetimeMs);

    this.onMessage(C2S.pick, (client, msg) => {
      const pid = this.playerOf(client);
      if (!pid) return this.err(client, 'Only players pick characters.');
      const c = (msg as { character?: unknown })?.character;
      if (c !== null && !CHARACTER_IDS.includes(c as CharacterId)) return this.err(client, 'Unknown character.');
      this.apply(client, chooseCharacter(this.game, pid, c as CharacterId | null));
    });

    this.onMessage(C2S.start, (client) => {
      if (!this.seats.has(client.sessionId)) return;
      const why = canStart(this.game);
      if (why) return this.err(client, why);
      this.apply(client, startGame(this.game, this.now()));
    });

    this.onMessage(C2S.continue, (client) => {
      if (!this.isScreen(client)) return this.err(client, 'Only the shared screen moves on to the next chapter.');
      this.apply(client, system(this.game, { type: 'continueChapter' }, this.now()));
    });

    this.onMessage(C2S.addBot, (client) => {
      if (!this.isScreen(client)) return this.err(client, 'Only the shared screen adds computer players.');
      if (this.game.phase !== 'lobby') return this.err(client, 'Computer players join in the lobby.');
      const id = `bot_${randomBytes(4).toString('hex')}`;
      const r = addPlayer(this.game, id, botName(this.game.players.map((p) => p.name)));
      if (!r.ok) return this.err(client, r.error);
      getPlayer(this.game, id)!.bot = true;
      const free = CHARACTER_IDS.filter((c) => !this.game.players.some((o) => o.character === c));
      if (free.length) chooseCharacter(this.game, id, free[randomInt(free.length)]);
      this.sync();
    });

    this.onMessage(C2S.removeBot, (client, msg) => {
      if (!this.isScreen(client)) return;
      const pid = (msg as { playerId?: unknown })?.playerId;
      if (typeof pid !== 'string' || !getPlayer(this.game, pid)?.bot) return this.err(client, 'That is not a computer player.');
      this.apply(client, removePlayer(this.game, pid));
    });

    this.onMessage(C2S.cmd, (client, raw) => {
      const pid = this.playerOf(client);
      if (!pid) return this.err(client, 'Only players act.');
      const msg = parseCmd(raw);
      if (typeof msg === 'string') return this.err(client, msg);
      const seen = this.seen.get(pid) ?? [];
      if (seen.includes(msg.id)) return client.send(S2C.ack, { id: msg.id, ok: true } satisfies AckMsg);
      seen.push(msg.id);
      if (seen.length > LIMITS.dedupe) seen.shift();
      this.seen.set(pid, seen);
      const r = dispatch(this.game, pid, msg.cmd, this.now());
      client.send(S2C.ack, (r.ok ? { id: msg.id, ok: true } : { id: msg.id, ok: false, error: r.error }) satisfies AckMsg);
      if (r.ok) this.sync(r.events);
    });

    // joystick: only the active player, only before they have moved, only outside a puzzle
    this.onMessage(C2S.steer, (client, raw) => {
      const pid = this.playerOf(client);
      const t = this.game.turn;
      if (!pid || this.game.phase !== 'playing' || t?.playerId !== pid || t.moved || t.puzzle) return;
      const relay: SteerRelay = { playerId: pid, ...cleanSteer(raw) };
      for (const c of this.worldViews()) c.send(S2C.steer, relay);
    });

    // the screen reports where the active Drifter stands; that player's phone offers "Stop here"
    this.onMessage(C2S.standing, (client, raw) => {
      if (!this.isScreen(client)) return;
      const m = raw as Partial<StandingMsg> | null;
      if (typeof m?.playerId !== 'string' || (m.place !== null && typeof m.place !== 'string')) return;
      if (this.game.turn?.playerId !== m.playerId) return;
      this.standing = { playerId: m.playerId, place: m.place ?? null };
      for (const c of this.clientsOf(m.playerId)) c.send(S2C.standing, this.standing);
    });

    this.onMessage('*', (client) => this.err(client, 'Unknown message.'));
  }

  onAuth(_client: Client, options: JoinOptions) {
    const key = typeof options?.key === 'string' ? options.key : undefined;
    if (options?.role === 'screen') {
      const has = [...this.seats.values()].some((s) => s.role === 'screen');
      if (has && key !== this.screenKey) throw new ServerError(4003, 'This room already has a shared screen.');
      return { role: 'screen' } satisfies Auth;
    }
    if (options?.role === 'viewer') {
      if ([...this.seats.values()].filter((s) => s.role === 'viewer').length >= LIMITS.maxViewers)
        throw new ServerError(4008, 'Too many people are watching this table.');
      return { role: 'viewer' } satisfies Auth;
    }
    if (options?.role !== 'player') throw new ServerError(4000, 'Invalid join request.');
    if (key) {
      const pid = [...this.playerKeys].find(([, k]) => k === key)?.[0];
      if (pid && getPlayer(this.game, pid)) return { role: 'player', reclaim: pid } satisfies Auth;
    }
    if (this.game.phase !== 'lobby') throw new ServerError(4006, 'This game has already started.');
    const name = cleanName(options.name);
    if (!name) throw new ServerError(4000, 'Please enter a name.');
    if (this.game.players.length >= this.game.config.maxPlayers) throw new ServerError(4007, 'This table is full.');
    return { role: 'player', name } satisfies Auth;
  }

  onJoin(client: Client, _options: unknown, auth: Auth) {
    this.cancelIdle();
    if (auth.role === 'screen') {
      // a second screen tab (same key) replaces the first
      for (const [sid, s] of this.seats) if (s.role === 'screen' && sid !== client.sessionId) this.seats.delete(sid);
      this.seats.set(client.sessionId, { role: 'screen' });
      client.send(S2C.seat, { role: 'screen', code: this.roomId, key: this.screenKey } satisfies SeatMsg);
      if (process.env.NODE_ENV !== 'production') client.send(S2C.lan, lanAddresses());
      this.sync();
      return;
    }
    if (auth.role === 'viewer') {
      this.seats.set(client.sessionId, { role: 'viewer' });
      client.send(S2C.seat, { role: 'viewer', code: this.roomId } satisfies SeatMsg);
      this.sync();
      return;
    }
    let pid = auth.reclaim;
    if (pid) {
      // the newest device wins the seat
      for (const [sid, s] of this.seats) if (s.role === 'player' && s.playerId === pid) this.seats.delete(sid);
    } else {
      pid = `p_${randomBytes(5).toString('hex')}`;
      const r = addPlayer(this.game, pid, auth.name!);
      if (!r.ok) throw new ServerError(4000, r.error);
      this.playerKeys.set(pid, secret());
    }
    this.seats.set(client.sessionId, { role: 'player', playerId: pid });
    this.setConnected(pid, true);
    client.send(S2C.seat, { role: 'player', code: this.roomId, key: this.playerKeys.get(pid)!, playerId: pid } satisfies SeatMsg);
    this.sync();
  }

  async onDrop(client: Client) {
    const pid = this.playerOf(client);
    if (pid) {
      this.setConnected(pid, false);
      this.sync();
    }
    this.allowReconnection(client, LIMITS.reconnectSec);
  }

  onReconnect(client: Client) {
    const pid = this.playerOf(client);
    if (pid) this.setConnected(pid, true);
    this.sync();
  }

  onLeave(client: Client) {
    const seat = this.seats.get(client.sessionId);
    this.seats.delete(client.sessionId);
    if (seat?.role === 'player' && !this.clientsOf(seat.playerId).length) {
      if (this.game.phase === 'lobby') {
        removePlayer(this.game, seat.playerId);
        this.playerKeys.delete(seat.playerId);
      } else this.setConnected(seat.playerId, false);
      this.sync();
    }
    if (!this.clients.length) this.armIdle(LIMITS.emptyTtlMs);
  }

  onDispose() {
    liveCodes.delete(this.roomId);
  }

  // ───────────────────────────── delivery ─────────────────────────────

  private sync(events: GameEvent[] = []) {
    if (events.some((e) => e.kind === 'turnStarted' || e.kind === 'moved')) this.standing = null;
    const pub = publicView(this.game);
    const everyone = events.filter((e) => !e.audience);
    const t = this.game.turn;
    const reach: ReachMsg | null =
      this.game.phase === 'playing' && t ? { playerId: t.playerId, places: legalActions(this.game, t.playerId).reachable } : null;
    for (const client of this.clients) {
      const seat = this.seats.get(client.sessionId);
      if (!seat) continue;
      client.send(S2C.pub, pub);
      if (seat.role === 'player') {
        client.send(S2C.priv, privateView(this.game, seat.playerId));
        const mine = events.filter((e) => !e.audience || e.audience.includes(seat.playerId));
        if (mine.length) client.send(S2C.events, mine);
      } else {
        if (everyone.length) client.send(S2C.events, everyone);
        if (reach) client.send(S2C.reach, reach);
      }
    }
    this.schedule();
    this.driveBots();
  }

  private apply(client: Client, r: Result) {
    if (!r.ok) return this.err(client, r.error);
    this.sync(r.events);
  }

  private err(client: Client, message: string) {
    client.send(S2C.error, { message });
  }

  // ───────────────────────────── timers ─────────────────────────────

  private schedule() {
    this.timer?.clear();
    this.timer = null;
    const next = this.nextDeadline();
    if (next) this.timer = this.clock.setTimeout(() => this.fire(), Math.max(0, next.at - this.now()) + 25);
  }

  private nextDeadline(): { at: number; cmd: SystemCommand } | null {
    const g = this.game;
    if (g.phase === 'tideShift') {
      const sh = g.shifts[g.shifts.length - 1];
      return { at: sh.chosen ? sh.bargainUntil : Math.max(sh.bargainUntil, sh.pickDeadline), cmd: { type: 'shiftTimeout' } };
    }
    if (g.phase !== 'playing' || !g.turn) return null;
    const c: { at: number; cmd: SystemCommand }[] = [{ at: g.turn.deadline, cmd: { type: 'turnTimeout' } }];
    if (g.turn.puzzle) c.push({ at: g.turn.puzzle.deadline, cmd: { type: 'puzzleTimeout' } });
    return c.sort((a, b) => a.at - b.at)[0];
  }

  /** The timer's callback; tests call it directly with a fake clock. */
  fire() {
    const next = this.nextDeadline();
    if (!next) return;
    const r = system(this.game, next.cmd, this.now());
    if (r.ok) this.sync(r.events);
    else this.schedule();
  }

  // ───────────────────────────── computer players ─────────────────────────────

  private driveBots() {
    if (this.botTimer) return;
    const step = this.nextBotStep();
    if (!step) return;
    this.botTimer = this.clock.setTimeout(() => {
      this.botTimer = null;
      const now = this.nextBotStep();
      const steps = now?.() ?? 0;
      // let the screen finish walking the Drifter there before it acts
      if (steps) this.botTimer = this.clock.setTimeout(() => ((this.botTimer = null), this.driveBots()), LIMITS.botWalkMs * steps);
      else this.driveBots();
    }, LIMITS.botDelayMs);
  }

  /** The next thing a computer player should do; the step returns how many steps it walked. */
  private nextBotStep(): (() => number) | null {
    const g = this.game;
    const rand = Math.random;
    const isBot = (id: string) => !!getPlayer(g, id)?.bot;
    if (g.phase === 'tideShift') {
      const sh = g.shifts[g.shifts.length - 1];
      if (isBot(sh.shifterId) && !sh.chosen)
        return () => this.botDo(sh.shifterId, { type: 'chooseTide', ruleId: botShiftChoice(sh.options, rand) }, { type: 'chooseTide', ruleId: 'calm' });
    }
    const trade = g.trades.find((t) => isBot(t.to));
    if (trade) return () => this.botDo(trade.to, { type: 'respondTrade', tradeId: trade.id, accept: botAcceptsTrade(g, trade, rand) });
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
        return to ? this.botDo(id, { type: 'move', to }) : 0;
      };
    return () => (this.botDo(id, botAction(g, id, rand), { type: 'pass' }), 0);
  }

  /** Returns how many steps the Drifter walked (0 if it did not move). */
  private botDo(id: string, cmd: Command, fallback?: Command): number {
    let r = dispatch(this.game, id, cmd, this.now());
    if (!r.ok && fallback) r = dispatch(this.game, id, fallback, this.now());
    if (!r.ok) return 0;
    this.sync(r.events);
    const moved = r.events.find((e) => e.kind === 'moved');
    return moved?.kind === 'moved' ? moved.path.length : 0;
  }

  // ───────────────────────────── housekeeping ─────────────────────────────

  private setConnected(pid: string, on: boolean) {
    const p = getPlayer(this.game, pid);
    if (p) p.connected = on;
  }
  private isScreen(client: Client) {
    return this.seats.get(client.sessionId)?.role === 'screen';
  }
  private playerOf(client: Client): string | null {
    const s = this.seats.get(client.sessionId);
    return s?.role === 'player' ? s.playerId : null;
  }
  /** the shared screen and every viewer: whoever draws the world */
  private worldViews() {
    return this.clients.filter((c) => ['screen', 'viewer'].includes(this.seats.get(c.sessionId)?.role ?? ''));
  }
  private clientsOf(pid: string) {
    return this.clients.filter((c) => this.playerOf(c) === pid);
  }
  private armIdle(ms: number) {
    this.idle?.clear();
    this.idle = this.clock.setTimeout(() => this.disconnect(), ms);
  }
  private cancelIdle() {
    this.idle?.clear();
    this.idle = null;
  }
}
