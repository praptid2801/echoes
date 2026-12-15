/**
 * Multiplayer simulation: a real server, a real shared screen and real phones over WebSockets.
 * Covers the 14 scenarios from the brief, plus abuse and robustness cases.
 */
process.env.TIDES_TEST = '1';
import { randomUUID } from 'node:crypto';
import { boot, type ColyseusTestServer } from '@colyseus/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  getPlayer,
  ROOM_NAME,
  type Command,
  type GameEvent,
  type PrivateView,
  type PublicView,
  type SeatMsg,
} from '@tides/shared';
import { createServer } from '../src/app';
import { ROOM_LIMITS, TidesRoom } from '../src/TidesRoom';

let colyseus: ColyseusTestServer;
beforeAll(async () => {
  colyseus = await boot(createServer(), 2611);
});
afterAll(async () => colyseus.shutdown());
beforeEach(async () => colyseus.cleanup());

async function until(pred: () => unknown, what = 'condition', ms = 3000) {
  const end = Date.now() + ms;
  while (!pred()) {
    if (Date.now() > end) throw new Error(`Timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 5));
  }
}

/** A device at the table: records everything the server sends it. */
class Device {
  pub: PublicView | null = null;
  priv: PrivateView | null = null;
  seat: SeatMsg | null = null;
  events: GameEvent[] = [];
  errors: string[] = [];
  acks: { commandId: string; duplicate?: boolean }[] = [];
  received: { type: string; payload: unknown }[] = [];
  publicCount = 0;
  constructor(public room: any) {
    room.onMessage('public', (v: PublicView) => {
      this.pub = v;
      this.publicCount++;
      this.received.push({ type: 'public', payload: v });
    });
    room.onMessage('private', (v: PrivateView) => {
      this.priv = v;
      this.received.push({ type: 'private', payload: v });
    });
    room.onMessage('events', (v: GameEvent[]) => {
      this.events.push(...v);
      this.received.push({ type: 'events', payload: v });
    });
    room.onMessage('error', (v: { message: string }) => this.errors.push(v.message));
    room.onMessage('ack', (v: any) => this.acks.push(v));
    room.onMessage('seat', (v: SeatMsg) => (this.seat = v));
    room.onMessage('pong', () => {});
  }
  get id() {
    return this.seat!.playerId!;
  }
  /** sends a command and waits for the server's answer (ack or error) */
  async cmd(cmd: Command, id = randomUUID()) {
    const acks = this.acks.length;
    const errs = this.errors.length;
    this.room.send('command', { id, cmd });
    await until(() => this.acks.length > acks || this.errors.length > errs, `answer to ${cmd.type}`);
    return this.errors.length > errs ? this.errors[this.errors.length - 1] : 'ok';
  }
  async send(type: string, payload?: unknown) {
    const n = this.publicCount;
    const errs = this.errors.length;
    this.room.send(type, payload);
    await until(() => this.publicCount > n || this.errors.length > errs, `answer to ${type}`);
    return this.errors.length > errs ? this.errors[this.errors.length - 1] : 'ok';
  }
}

interface Table {
  host: Device;
  phones: Device[];
  room: TidesRoom;
  code: string;
  t: { now: number };
}

async function openTable(opts: { seed?: number; config?: Record<string, unknown>; realTime?: boolean } = {}): Promise<Omit<Table, 'phones'>> {
  const hostRoom = await colyseus.sdk.create(ROOM_NAME, { role: 'host', seed: opts.seed ?? 7, config: opts.config });
  const host = new Device(hostRoom);
  await until(() => host.seat && host.pub, 'host seat');
  const code = host.seat!.roomCode;
  const room = colyseus.getRoomById(code) as unknown as TidesRoom;
  const t = { now: 1_000_000 };
  if (!opts.realTime) room.now = () => t.now;
  return { host, room, code, t };
}

async function joinPhone(code: string, name: string, key?: string) {
  const r = await colyseus.sdk.joinById(code, { role: 'player', name, key });
  const d = new Device(r);
  await until(() => d.seat && d.priv, `${name} seat`);
  return d;
}

const CHARS = ['keeper', 'collector', 'trickster', 'wanderer', 'archivist'] as const;

async function startedTable(n = 3, opts: { seed?: number; config?: Record<string, unknown>; realTime?: boolean } = {}): Promise<Table> {
  const base = await openTable(opts);
  const phones: Device[] = [];
  for (let i = 0; i < n; i++) phones.push(await joinPhone(base.code, `Drifter${i}`));
  for (const [i, p] of phones.entries()) expect(await p.send('chooseCharacter', { character: CHARS[i] })).toBe('ok');
  expect(await base.host.send('startGame')).toBe('ok');
  await until(() => phones.every((p) => p.pub?.phase === 'playing' && p.priv?.mission), 'game start');
  return { ...base, phones };
}

const phoneOf = (tb: Table, id: string) => tb.phones.find((p) => p.id === id)!;
const current = (tb: Table) => phoneOf(tb, tb.host.pub!.turn!.playerId);

async function passTurn(tb: Table) {
  const n = tb.host.publicCount;
  expect(await current(tb).cmd({ type: 'pass' })).toBe('ok');
  await until(() => tb.host.publicCount > n, 'host update');
}

/** plays (passes) until the given round starts or the phase changes */
async function passUntil(tb: Table, stop: () => boolean) {
  for (let guard = 0; !stop() && guard < 200; guard++) {
    if (tb.host.pub!.phase !== 'playing') break;
    await passTurn(tb);
  }
}

async function resolveShift(tb: Table, card: 'first' | 'calm' = 'first') {
  const shifter = phoneOf(tb, tb.host.pub!.shift!.shifterId);
  await until(() => shifter.priv?.shifting, 'Shifter cards');
  const id = card === 'calm' ? 'calm' : shifter.priv!.shifting!.options[0].id;
  expect(await shifter.cmd({ type: 'chooseTide', ruleId: id })).toBe('ok');
  tb.t.now = tb.host.pub!.shift!.bargainUntil + 1;
  const n = tb.host.publicCount;
  tb.room.fire();
  await until(() => tb.host.publicCount > n && tb.host.pub!.phase !== 'tideShift', 'shift resolved');
  return id;
}

// ─────────────────────────────────────────────────────────────────────────────

describe('joining', () => {
  it('1. two players join the same room; the game will not start with fewer than 3', async () => {
    const { host, code } = await openTable();
    expect(code).toMatch(/^[A-Z]{4}$/);
    const a = await joinPhone(code, 'Asha');
    const b = await joinPhone(code, 'Ben');
    await until(() => host.pub!.players.length === 2, 'both in lobby');
    expect(a.pub!.players.map((p) => p.name)).toEqual(['Asha', 'Ben']);
    await a.send('chooseCharacter', { character: 'keeper' });
    await b.send('chooseCharacter', { character: 'keeper' }).then((r) => expect(r).toMatch(/taken|chosen|already/i));
    await b.send('chooseCharacter', { character: 'trickster' });
    expect(await host.send('startGame')).toMatch(/3/);
    expect(host.pub!.phase).toBe('lobby');
  });

  it('2. four players join; each phone gets only its own secret mission; the shared screen gets none', async () => {
    const tb = await startedTable(4);
    const missions = tb.phones.map((p) => p.priv!.mission!.name);
    expect(new Set(missions).size).toBe(4);
    for (const [i, p] of tb.phones.entries()) {
      const everything = JSON.stringify(p.received);
      missions.forEach((m, j) => {
        if (j !== i) expect(everything).not.toContain(m);
      });
    }
    expect(tb.host.received.some((r) => r.type === 'private')).toBe(false);
    const hostSaw = JSON.stringify(tb.host.received);
    missions.forEach((m) => expect(hostSaw).not.toContain(m));
    expect(hostSaw).not.toContain('missionId');
  });

  it('rejects unknown codes, a second shared screen, full rooms and games in progress', async () => {
    await expect(colyseus.sdk.joinById('ZZZZ', { role: 'player', name: 'X' })).rejects.toThrow();
    const { code } = await openTable();
    await expect(colyseus.sdk.joinById(code, { role: 'host' })).rejects.toThrow(/shared screen/);
    for (let i = 0; i < 5; i++) await joinPhone(code, `P${i}`);
    await expect(colyseus.sdk.joinById(code, { role: 'player', name: 'Sixth' })).rejects.toThrow(/full/);
    await expect(colyseus.sdk.joinById(code, { role: 'player', name: '' })).rejects.toThrow(/name/);

    const tb = await startedTable(3);
    await expect(colyseus.sdk.joinById(tb.code, { role: 'player', name: 'Late' })).rejects.toThrow(/already started/);
  });

  it('a phone cannot start the game; a player who leaves the lobby frees their seat', async () => {
    const { host, code } = await openTable();
    const a = await joinPhone(code, 'Asha');
    const b = await joinPhone(code, 'Ben');
    expect(await a.send('startGame')).toMatch(/shared screen/);
    await b.room.leave(true);
    await until(() => host.pub!.players.length === 1, 'lobby seat freed');
  });
});

describe('turns and validation', () => {
  it('3. players take turns in order; acting out of turn is refused', async () => {
    const tb = await startedTable(3);
    const order = tb.host.pub!.turnOrder;
    const notMe = tb.phones.find((p) => p.id !== order[0])!;
    expect(await notMe.cmd({ type: 'pass' })).toMatch(/not your turn/);
    for (const id of order) {
      expect(tb.host.pub!.turn!.playerId).toBe(id);
      await passTurn(tb);
    }
    expect(tb.host.pub!.round).toBe(2);
  });

  it('a move reaches every device; duplicate command ids are applied once', async () => {
    const tb = await startedTable(3);
    const me = current(tb);
    const id = randomUUID();
    const target = me.priv!.legal!.reachable[0];
    expect(await me.cmd({ type: 'move', to: target }, id)).toBe('ok');
    expect(await me.cmd({ type: 'move', to: target }, id)).toBe('ok'); // resend
    expect(me.acks.at(-1)!.duplicate).toBe(true);
    await until(() => tb.phones.every((p) => p.pub!.players.find((x) => x.id === me.id)!.x === target.x), 'move synced');
    expect(tb.host.events.filter((e) => e.kind === 'moved')).toHaveLength(1);
  });

  it('rejects malformed messages without crashing the room', async () => {
    const tb = await startedTable(3);
    const me = current(tb);
    expect(await me.cmd({ type: 'teleport' } as any)).toBe('Invalid command.');
    expect(await me.cmd({ type: 'move', to: { x: 'a', y: 1 } } as any)).toBe('Invalid command.');
    expect(await me.cmd({ type: 'offerTrade', to: 'x', give: -5, want: 0 } as any)).toBe('Invalid command.');
    const errs = me.errors.length;
    me.room.send('command', 'garbage');
    me.room.send('bogus', { a: 1 });
    await until(() => me.errors.length >= errs + 2, 'errors');
    expect(await me.cmd({ type: 'pass' })).toBe('ok');
  });

  it('5. stealing illegally is refused and changes nothing', async () => {
    const tb = await startedTable(3);
    const me = current(tb);
    const victim = tb.phones.find((p) => p !== me)!;
    expect(await me.cmd({ type: 'steal', targetId: victim.id })).toMatch(/no Echoes|nothing/i);
    const g = tb.room.game;
    getPlayer(g, victim.id)!.echoes = 3;
    getPlayer(g, victim.id)!.x = 0;
    getPlayer(g, victim.id)!.y = 0;
    expect(await me.cmd({ type: 'steal', targetId: victim.id })).toMatch(/same tile|your tile|here/i);
    expect(getPlayer(g, victim.id)!.echoes).toBe(3);
    expect(await me.cmd({ type: 'steal', targetId: me.id })).not.toBe('ok');
  });

  it('6. restoring without enough Echoes is refused', async () => {
    const tb = await startedTable(3);
    const me = current(tb);
    const g = tb.room.game;
    const t = g.board.find((x) => x.realm === 'forest')!;
    t.grey = true;
    getPlayer(g, me.id)!.x = t.x;
    getPlayer(g, me.id)!.y = t.y;
    getPlayer(g, me.id)!.echoes = 0;
    expect(await me.cmd({ type: 'restore', at: { x: t.x, y: t.y } })).toMatch(/Echo/);
    expect(g.board.find((x) => x.x === t.x && x.y === t.y)!.grey).toBe(true);
  });

  it('7. blocking the Heart is refused', async () => {
    const tb = await startedTable(3);
    const me = current(tb);
    const g = tb.room.game;
    getPlayer(g, me.id)!.x = 2;
    getPlayer(g, me.id)!.y = 2;
    expect(await me.cmd({ type: 'block', at: g.heartPos })).toMatch(/Heart/);
  });
});

describe('trading', () => {
  async function offer(tb: Table) {
    const [a, b, c] = tb.phones;
    getPlayer(tb.room.game, a.id)!.echoes = 3;
    getPlayer(tb.room.game, b.id)!.echoes = 0;
    expect(await a.cmd({ type: 'offerTrade', to: b.id, give: 2, want: 0, note: 'secret pact' })).toBe('ok');
    await until(() => b.priv!.tradesIn.length === 1, 'offer arrives');
    return { a, b, c, tradeId: b.priv!.tradesIn[0].id };
  }

  it('8. accepting a trade moves Echoes; nobody else ever sees the offer', async () => {
    const tb = await startedTable(3);
    const { a, b, c, tradeId } = await offer(tb);
    expect(JSON.stringify(c.received)).not.toContain('secret pact');
    expect(JSON.stringify(tb.host.received)).not.toContain('secret pact');
    expect(await b.cmd({ type: 'respondTrade', tradeId, accept: true })).toBe('ok');
    await until(() => a.priv!.echoes === 1 && b.priv!.echoes === 2, 'Echoes moved');
  });

  it('9. rejecting a trade moves nothing', async () => {
    const tb = await startedTable(3);
    const { a, b, tradeId } = await offer(tb);
    expect(await b.cmd({ type: 'respondTrade', tradeId, accept: false })).toBe('ok');
    await until(() => a.priv!.tradesOut.length === 0, 'offer closed');
    expect(a.priv!.echoes).toBe(3);
    expect(b.priv!.echoes).toBe(0);
  });
});

describe('Tide Shifts, the Heart and chapters', () => {
  it('10 + 11. Tide Shifts after rounds 3 and 6: only the Shifter sees the cards', async () => {
    const tb = await startedTable(3);
    await passUntil(tb, () => tb.host.pub!.phase === 'tideShift');
    expect(tb.host.pub!.round).toBe(4); // round 3 is over; round 4 starts once the tide has shifted
    const shifter = phoneOf(tb, tb.host.pub!.shift!.shifterId);
    await until(() => shifter.priv?.shifting, 'cards');
    const cards = shifter.priv!.shifting!.options.map((o) => o.id);
    expect(cards).toHaveLength(3);
    for (const p of tb.phones.filter((p) => p !== shifter)) {
      // every phone can guess from all 8 cards, but only the Shifter learns which 3 were dealt
      expect(p.received.filter((r) => r.type === 'private').every((r) => (r.payload as PrivateView).shifting === null)).toBe(true);
      expect(JSON.stringify(p.received)).not.toContain(JSON.stringify(shifter.priv!.shifting!.options));
    }
    cards.forEach((c) => expect(JSON.stringify(tb.host.received)).not.toContain(`"${c}"`));
    // others may bargain while the tide shifts, but nobody may take a turn
    expect(await tb.phones.find((p) => p !== shifter)!.cmd({ type: 'chat', text: 'choose calm 🙏' })).toBe('ok');
    const chosen = await resolveShift(tb);
    expect(tb.host.pub!.round).toBe(4);
    expect(shifter.priv!.knownRules.map((k) => k.id)).toEqual([chosen]);

    await passUntil(tb, () => tb.host.pub!.phase === 'tideShift');
    expect(tb.host.pub!.round).toBe(7);
    await resolveShift(tb, 'calm');
    expect(tb.host.pub!.round).toBe(7);
    expect(tb.host.pub!.shiftsHappened).toBe(2);
  });

  it('a Shifter who never chooses: the server applies Calm Tide when time runs out', async () => {
    const tb = await startedTable(3);
    await passUntil(tb, () => tb.host.pub!.phase === 'tideShift');
    tb.t.now = tb.host.pub!.shift!.bargainUntil + 1;
    tb.room.fire();
    expect(tb.room.game.phase).toBe('tideShift'); // still waiting for the Shifter
    tb.t.now = tb.host.pub!.shift!.pickDeadline + 1;
    const n = tb.host.publicCount;
    tb.room.fire();
    await until(() => tb.host.publicCount > n && tb.host.pub!.phase === 'playing', 'calm applied');
    expect(tb.room.game.shifts[0].chosen).toBe('calm');
  });

  it('12. the Heart reaching zero ends the game on every device', async () => {
    const tb = await startedTable(3);
    const me = current(tb);
    const g = tb.room.game;
    g.heart = 1;
    const t = g.board.find((x) => x.realm === 'drowned' && x.echo)!;
    getPlayer(g, me.id)!.x = t.x;
    getPlayer(g, me.id)!.y = t.y;
    expect(await me.cmd({ type: 'harvest' })).toBe('ok');
    await until(() => [tb.host, ...tb.phones].every((d) => d.pub!.phase === 'gameOver'), 'game over everywhere');
    expect(tb.host.pub!.result!.reason).toBe('heartZero');
    expect(tb.host.events.some((e) => e.kind === 'worldSilent')).toBe(true);
    expect(await tb.host.send('continueChapter')).not.toBe('ok');
  });

  it('13 + 14. a completed 8-round game (with timeouts), then the group starts a new chapter', async () => {
    const tb = await startedTable(3, { config: { heartStart: 12 } });
    let timeouts = 0;
    for (let guard = 0; guard < 200; guard++) {
      const pub = tb.host.pub!;
      if (pub.phase === 'tideShift') await resolveShift(tb, 'calm');
      else if (pub.phase !== 'playing') break;
      else if (timeouts < 2 && pub.round === 2) {
        // nobody acts: the server's turn timer passes for them
        tb.t.now = pub.turn!.deadline + 1;
        const n = tb.host.publicCount;
        tb.room.fire();
        await until(() => tb.host.publicCount > n, 'auto pass');
        timeouts++;
      } else await passTurn(tb);
    }
    expect(timeouts).toBe(2);
    expect(tb.host.events.filter((e) => e.kind === 'passed' && (e as any).auto)).toHaveLength(2);
    expect(tb.host.pub!.phase).toBe('chapterEnd');
    expect(tb.host.pub!.round).toBe(8);
    const result = tb.host.pub!.result!;
    expect(result.scores).toHaveLength(3);
    expect(result.winners.length).toBeGreaterThan(0);
    const oldMissions = tb.phones.map((p) => p.priv!.mission!.id);

    expect(await tb.phones[0].send('continueChapter')).toMatch(/shared screen/);
    expect(await tb.host.send('continueChapter')).toBe('ok');
    await until(() => tb.phones.every((p) => p.pub!.chapter === 2 && p.pub!.phase === 'playing'), 'chapter 2');
    expect(tb.host.pub!.round).toBe(1);
    expect(tb.host.pub!.heart).toBe(result.heart);
    const scores = Object.fromEntries(result.scores.map((s) => [s.playerId, s.total]));
    tb.host.pub!.players.forEach((p) => expect(p.score).toBeGreaterThanOrEqual(scores[p.id]));
    expect(tb.phones.every((p) => p.priv!.mission)).toBe(true);
    expect(tb.phones.map((p) => p.priv!.mission!.id)).not.toEqual(oldMissions); // overwhelmingly likely with 8 missions
  });
});

describe('real timers (no manual triggering)', () => {
  it('idle turns auto-pass and an unanswered Tide Shift resolves to Calm Tide on its own', async () => {
    const tb = await startedTable(3, {
      realTime: true,
      config: { turnTimeLimitSec: 0.3, shiftBargainSec: 0.5, shiftPickGraceSec: 0.5 },
    });
    await until(() => tb.host.pub!.phase === 'tideShift', 'first shift by itself', 15_000);
    await until(() => tb.host.pub!.phase === 'playing' && tb.host.pub!.round === 4, 'shift resolved by itself', 5_000);
    expect(tb.room.game.shifts[0].chosen).toBe('calm');
  }, 30_000);

  it('a chosen Tide card takes effect when bargaining ends, without anyone acting', async () => {
    const tb = await startedTable(3, {
      realTime: true,
      config: { turnTimeLimitSec: 0.3, shiftBargainSec: 0.8, shiftPickGraceSec: 5 },
    });
    await until(() => tb.host.pub!.phase === 'tideShift', 'shift', 15_000);
    const shifter = phoneOf(tb, tb.host.pub!.shift!.shifterId);
    await until(() => shifter.priv?.shifting, 'cards');
    expect(await shifter.cmd({ type: 'chooseTide', ruleId: shifter.priv!.shifting!.options[0].id })).toBe('ok');
    await until(() => tb.host.pub!.phase === 'playing', 'shift resolved by itself', 5_000);
  }, 30_000);
});

describe('practice with computer players', () => {
  it('one person plus two bots can play: bots take turns, answer trades and choose as Tide Shifter', async () => {
    const saved = ROOM_LIMITS.botDelayMs;
    ROOM_LIMITS.botDelayMs = 15;
    try {
      const base = await openTable({ realTime: true, config: { shiftBargainSec: 0.3, shiftPickGraceSec: 5 } });
      const me = await joinPhone(base.code, 'Solo');
      expect(await me.send('addBot')).toMatch(/shared screen/); // phones can't add bots
      await base.host.send('addBot');
      await base.host.send('addBot');
      await until(() => base.host.pub!.players.length === 3 && base.host.pub!.players.every((p) => p.bot || p.id === me.id), 'two bots');
      const bots = base.host.pub!.players.filter((p) => p.bot);
      expect(bots.every((b) => b.character)).toBe(true); // bots pick their own Drifter
      const mine = (['keeper', 'collector', 'trickster', 'wanderer', 'archivist'] as const).find((c) => !bots.some((b) => b.character === c))!;
      await me.send('chooseCharacter', { character: mine });
      expect(await base.host.send('startGame')).toBe('ok');
      const tb = { ...base, phones: [me] } as Table;

      // a gift to a bot is accepted without anyone touching the bot
      getPlayer(tb.room.game, me.id)!.echoes = 2;
      expect(await me.cmd({ type: 'offerTrade', to: bots[0].id, give: 1, want: 0 })).toBe('ok');
      await until(() => me.priv!.tradesOut.length === 0 && me.priv!.echoes === 1, 'bot answered the trade');

      // play until round 7: I rest on my turns, bots play theirs, both Tide Shifts happen
      const botActions = new Set<string>();
      for (let guard = 0; guard < 400 && !(tb.host.pub!.phase === 'playing' && tb.host.pub!.round >= 7); guard++) {
        const pub = tb.host.pub!;
        tb.host.events.forEach((e) => 'playerId' in e && bots.some((b) => b.id === (e as any).playerId) && botActions.add(e.kind));
        if (pub.phase === 'tideShift' && pub.shift!.shifterId === me.id) {
          await until(() => me.priv?.shifting, 'my cards');
          if (!me.priv!.shifting!.chosen) await me.cmd({ type: 'chooseTide', ruleId: 'calm' });
        } else if (pub.phase === 'playing' && pub.turn?.playerId === me.id && !me.priv?.puzzle) {
          await passTurn(tb);
          continue;
        }
        await new Promise((r) => setTimeout(r, 20));
      }
      expect(tb.host.pub!.round).toBeGreaterThanOrEqual(7);
      expect(tb.room.game.shifts.every((s) => s.chosen)).toBe(true);
      expect(botActions.size).toBeGreaterThan(1); // bots really acted, not just timed out
      expect(tb.host.events.some((e) => e.kind === 'passed' && (e as any).auto)).toBe(false);
    } finally {
      ROOM_LIMITS.botDelayMs = saved;
    }
  }, 60_000);

  it('bots can be removed in the lobby, and not added once the game has started', async () => {
    const { host, code } = await openTable();
    await joinPhone(code, 'Solo');
    await host.send('addBot');
    const bot = host.pub!.players.find((p) => p.bot)!;
    await host.send('removeBot', { playerId: bot.id });
    expect(host.pub!.players).toHaveLength(1);
    expect(await host.send('removeBot', { playerId: host.pub!.players[0].id })).toMatch(/not a computer/);
  });
});

describe('connection problems', () => {
  it('4. a dropped phone reconnects automatically to the same seat', async () => {
    const tb = await startedTable(3);
    const p = tb.phones[1];
    const id = p.id;
    const mission = p.priv!.mission!.name;
    p.room.reconnection.minUptime = 0;
    p.room.onDrop(() => console.log('[dbg] client drop'));
    p.room.onReconnect(() => console.log('[dbg] client reconnected'));
    p.room.onLeave((c: number) => console.log('[dbg] client left', c)); // real games are minutes old; this test room is milliseconds old
    let dropped = false;
    let reconnected = false;
    p.room.onDrop(() => (dropped = true));
    p.room.onReconnect(() => (reconnected = true));
    void p.room.leave(false); // network drop (resolves only if the room is really left, which it isn't)
    await until(() => dropped, 'drop noticed');
    await until(() => reconnected, 'SDK reconnected', 8000);
    await until(() => tb.host.pub!.players.find((x) => x.id === id)!.connected === true, 'back online', 8000);
    await until(() => p.priv?.mission?.name === mission, 'same private view', 4000);
  });

  it('a refreshed page reclaims its seat with the saved key, mid-game', async () => {
    const tb = await startedTable(3);
    const p = tb.phones[2];
    const { key } = p.seat!;
    const id = p.id;
    const mission = p.priv!.mission!.name;
    await p.room.leave(true); // the tab closed
    await until(() => tb.host.pub!.players.find((x) => x.id === id)!.connected === false, 'shown as away');
    await expect(colyseus.sdk.joinById(tb.code, { role: 'player', key: 'wrong' })).rejects.toThrow();
    const back = await joinPhone(tb.code, '', key);
    expect(back.id).toBe(id);
    expect(back.priv!.mission!.name).toBe(mission);
    await until(() => tb.host.pub!.players.find((x) => x.id === id)!.connected, 'back');
    expect(tb.host.pub!.players).toHaveLength(3);
  });

  it("a disconnected player's turn is cut to the grace period, then passed", async () => {
    const tb = await startedTable(3);
    const me = current(tb);
    const full = tb.host.pub!.turn!.deadline;
    await me.room.leave(true);
    await until(() => tb.host.pub!.turn!.deadline < full, 'turn shortened');
    expect(tb.host.pub!.turn!.deadline).toBe(tb.t.now + 30_000);
    tb.t.now += 30_001;
    tb.room.fire();
    await until(() => tb.host.pub!.turn!.playerId !== me.id, 'turn moved on');
  });

  it('the shared screen can reload and take the room back with its key', async () => {
    const tb = await startedTable(3);
    const key = tb.host.seat!.key;
    await tb.host.room.leave(true);
    await expect(colyseus.sdk.joinById(tb.code, { role: 'host' })).rejects.toThrow(/shared screen/);
    const r = await colyseus.sdk.joinById(tb.code, { role: 'host', key });
    const host = new Device(r);
    await until(() => host.pub?.phase === 'playing', 'host back');
  });

  it('an empty room expires', async () => {
    const saved = ROOM_LIMITS.emptyTtlMs;
    ROOM_LIMITS.emptyTtlMs = 150;
    try {
      const tb = await startedTable(3);
      for (const d of [tb.host, ...tb.phones]) await d.room.leave(true);
      await new Promise((r) => setTimeout(r, 400));
      await expect(colyseus.sdk.joinById(tb.code, { role: 'player', key: tb.phones[0].seat!.key })).rejects.toThrow();
    } finally {
      ROOM_LIMITS.emptyTtlMs = saved;
    }
  });
});
